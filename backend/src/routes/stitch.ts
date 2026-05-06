import { FastifyInstance } from 'fastify';
import ffmpegPath from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { saveFile } from '../storage/index.js';
import { createJob, updateJob, getJob } from '../jobs/store.js';

if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath as unknown as string);

interface StitchClip {
  url: string;             // video clip URL
  duration?: number;       // seconds (else inferred)
  transitionOut?: string;  // "Cut" | "Fade" | "Dissolve" | "Cross-Fade"
}

interface StitchPayload {
  clips: StitchClip[];
  voiceoverUrl?: string;
  musicUrl?: string;
  musicVolume?: number;       // 0..1, default 0.25
  voiceoverVolume?: number;   // 0..1, default 1
  titleCard?: { text: string; subtitle?: string; durationMs: number; bg?: string; fg?: string };
  endCard?: { text: string; subtitle?: string; durationMs: number; bg?: string; fg?: string };
  colorGrade?: string;        // "tech" | "luxury" | "minimal" | "outdoor" | "moody" | "vibrant" | none
  formats?: string[];         // ["16:9", "9:16", "1:1"]
}

// Color grade FFmpeg filter strings
const GRADE_FILTERS: Record<string, string> = {
  tech:     'eq=contrast=1.1:saturation=0.85:brightness=0.02,colorbalance=bs=0.15',
  luxury:   'eq=contrast=1.05:saturation=1.05:brightness=0.01,colorbalance=rs=0.1:gs=0.05:bs=-0.05',
  minimal:  'eq=contrast=1.05:saturation=0.7:brightness=0.05',
  outdoor:  'eq=contrast=1.1:saturation=1.15:brightness=0.02,colorbalance=rs=0.1:gs=0.05',
  moody:    'eq=contrast=1.2:saturation=0.85:brightness=-0.05,colorbalance=bs=0.1',
  vibrant:  'eq=contrast=1.15:saturation=1.4:brightness=0.05',
};

const FORMAT_DIMS: Record<string, { w: number; h: number }> = {
  '16:9': { w: 1920, h: 1080 },
  '9:16': { w: 1080, h: 1920 },
  '1:1':  { w: 1080, h: 1080 },
  '4:5':  { w: 1080, h: 1350 },
};

export async function stitchRoutes(app: FastifyInstance) {
  app.post<{ Body: StitchPayload }>(
    '/api/v1/stitch/commercial',
    async (request, reply) => {
      const payload = request.body;
      if (!payload?.clips?.length) return reply.status(400).send({ error: 'No clips provided' });

      const jobId = uuidv4();
      createJob(jobId, 'stitch', 'commercial');
      updateJob(jobId, { status: 'processing' });

      // Run async
      runStitchPipeline(jobId, payload).catch((err) => {
        console.error(`[Stitch] Job ${jobId} failed:`, err);
        updateJob(jobId, { status: 'failed', error: err.message });
      });

      return reply.send({ request_id: jobId, status: 'processing' });
    }
  );
}

async function runStitchPipeline(jobId: string, payload: StitchPayload) {
  const tempDir = path.join(process.cwd(), 'data', 'stitch', jobId);
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    // Step 1: download clips locally
    const localClips: { path: string; duration: number }[] = [];
    for (let i = 0; i < payload.clips.length; i++) {
      const clip = payload.clips[i];
      const localPath = path.join(tempDir, `clip-${i}.mp4`);
      await downloadFile(clip.url, localPath);
      localClips.push({ path: localPath, duration: clip.duration || 5 });
    }

    // Step 2: download voiceover + music if present
    const voiceoverPath = payload.voiceoverUrl ? path.join(tempDir, 'voice.mp3') : null;
    const musicPath = payload.musicUrl ? path.join(tempDir, 'music.mp3') : null;
    if (voiceoverPath) await downloadFile(payload.voiceoverUrl!, voiceoverPath);
    if (musicPath) await downloadFile(payload.musicUrl!, musicPath);

    // Step 3: build title + end cards (simple solid color + drawtext)
    const titleCardPath = payload.titleCard ? path.join(tempDir, 'title.mp4') : null;
    const endCardPath   = payload.endCard   ? path.join(tempDir, 'end.mp4')   : null;
    if (titleCardPath && payload.titleCard)
      await buildCardClip(titleCardPath, payload.titleCard, 1920, 1080);
    if (endCardPath && payload.endCard)
      await buildCardClip(endCardPath, payload.endCard, 1920, 1080);

    // Step 4: master concat — title + clips + end
    const masterPath = path.join(tempDir, 'master.mp4');
    const inputList = [
      ...(titleCardPath ? [titleCardPath] : []),
      ...localClips.map(c => c.path),
      ...(endCardPath ? [endCardPath] : []),
    ];

    await concatVideos(inputList, masterPath, payload.colorGrade);

    // Step 5: mix audio (voiceover + ducked music)
    const finalMasterPath = path.join(tempDir, 'final-master.mp4');
    if (voiceoverPath || musicPath) {
      await mixAudio(masterPath, finalMasterPath, voiceoverPath, musicPath, payload.voiceoverVolume ?? 1.0, payload.musicVolume ?? 0.25);
    } else {
      fs.copyFileSync(masterPath, finalMasterPath);
    }

    // Step 6: export each requested format
    const formats = payload.formats?.length ? payload.formats : ['16:9'];
    const outputs: Record<string, string> = {};

    for (const fmt of formats) {
      const dims = FORMAT_DIMS[fmt];
      if (!dims) continue;
      const fmtKey = fmt.replace(':', 'x');
      const fmtPath = path.join(tempDir, `final-${fmtKey}.mp4`);
      await reframeVideo(finalMasterPath, fmtPath, dims.w, dims.h);

      // Save into shared upload storage
      const buf = fs.readFileSync(fmtPath);
      const url = await saveFile(buf, `commercial-${jobId}-${fmtKey}.mp4`);
      outputs[fmt] = url;
    }

    updateJob(jobId, { status: 'completed', outputs: Object.values(outputs) });
  } finally {
    // cleanup temp
    setTimeout(() => {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    }, 60_000);
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function downloadFile(url: string, dest: string): Promise<void> {
  // If it's a localhost URL we can read from disk faster
  const localUploadsDir = path.resolve(env.uploadDir);
  const baseUrl = env.uploadBaseUrl.replace(/\/$/, '');
  if (url.startsWith(baseUrl)) {
    const filename = url.replace(baseUrl + '/', '');
    const localPath = path.join(localUploadsDir, filename);
    if (fs.existsSync(localPath)) {
      fs.copyFileSync(localPath, dest);
      return;
    }
  }

  const r = await fetch(url);
  if (!r.ok) throw new Error(`Failed to download ${url}: ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(dest, buf);
}

async function buildCardClip(outputPath: string, card: { text: string; subtitle?: string; durationMs: number; bg?: string; fg?: string }, w: number, h: number) {
  const seconds = (card.durationMs || 1500) / 1000;
  const bg = card.bg || 'black';
  const fg = card.fg || 'white';
  const text = card.text.replace(/'/g, "'\\\\''").replace(/:/g, '\\:');
  const subtitle = (card.subtitle || '').replace(/'/g, "'\\\\''").replace(/:/g, '\\:');

  let drawText = `drawtext=text='${text}':fontsize=72:fontcolor=${fg}:x=(w-text_w)/2:y=(h-text_h)/2`;
  if (subtitle) {
    drawText += `,drawtext=text='${subtitle}':fontsize=36:fontcolor=${fg}:x=(w-text_w)/2:y=(h-text_h)/2+90`;
  }

  return new Promise<void>((resolve, reject) => {
    ffmpeg()
      .input(`color=c=${bg}:s=${w}x${h}:d=${seconds}`)
      .inputOptions(['-f', 'lavfi'])
      .videoFilters(drawText)
      .outputOptions([
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-r', '30',
        '-t', String(seconds),
      ])
      .output(outputPath)
      .on('end', () => resolve())
      .on('error', (e) => reject(e))
      .run();
  });
}

async function concatVideos(inputs: string[], outputPath: string, colorGrade?: string) {
  // Re-encode each clip to consistent params, then concat
  // Simpler approach: use concat demuxer with normalized inputs
  const tempDir = path.dirname(outputPath);
  const normalized: string[] = [];

  for (let i = 0; i < inputs.length; i++) {
    const norm = path.join(tempDir, `norm-${i}.mp4`);
    await new Promise<void>((resolve, reject) => {
      const cmd = ffmpeg(inputs[i])
        .videoFilters(`scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black${colorGrade && GRADE_FILTERS[colorGrade] ? ',' + GRADE_FILTERS[colorGrade] : ''}`)
        .outputOptions([
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-crf', '20',
          '-pix_fmt', 'yuv420p',
          '-r', '30',
          '-c:a', 'aac', '-b:a', '128k',
          '-ar', '44100',
        ])
        .output(norm)
        .on('end', () => resolve())
        .on('error', reject);
      cmd.run();
    });
    normalized.push(norm);
  }

  // Build concat list file
  const concatList = path.join(tempDir, 'concat.txt');
  fs.writeFileSync(concatList, normalized.map(p => `file '${p}'`).join('\n'));

  await new Promise<void>((resolve, reject) => {
    ffmpeg()
      .input(concatList)
      .inputOptions(['-f', 'concat', '-safe', '0'])
      .outputOptions(['-c', 'copy'])
      .output(outputPath)
      .on('end', () => resolve())
      .on('error', reject)
      .run();
  });
}

async function mixAudio(videoPath: string, outputPath: string, voiceoverPath: string | null, musicPath: string | null, vVol: number, mVol: number) {
  return new Promise<void>((resolve, reject) => {
    const cmd = ffmpeg().input(videoPath);
    let filterParts: string[] = [];
    let audioInputs = 0;

    if (voiceoverPath) {
      cmd.input(voiceoverPath);
      audioInputs++;
    }
    if (musicPath) {
      cmd.input(musicPath);
      audioInputs++;
    }

    if (voiceoverPath && musicPath) {
      // Mix: voice at vVol, music at mVol with sidechain ducking under voice
      filterParts.push(`[1:a]volume=${vVol}[vo]`);
      filterParts.push(`[2:a]volume=${mVol}[mu]`);
      filterParts.push(`[mu][vo]sidechaincompress=threshold=0.05:ratio=8:attack=20:release=400[ducked]`);
      filterParts.push(`[ducked][vo]amix=inputs=2:duration=longest:dropout_transition=0[mixed]`);
      cmd.complexFilter(filterParts, ['mixed'])
        .outputOptions([
          '-map', '0:v',
          '-map', '[mixed]',
          '-c:v', 'copy',
          '-c:a', 'aac', '-b:a', '192k',
          '-shortest',
        ]);
    } else if (voiceoverPath) {
      filterParts.push(`[1:a]volume=${vVol}[vo]`);
      cmd.complexFilter(filterParts, ['vo'])
        .outputOptions([
          '-map', '0:v',
          '-map', '[vo]',
          '-c:v', 'copy',
          '-c:a', 'aac', '-b:a', '192k',
          '-shortest',
        ]);
    } else if (musicPath) {
      filterParts.push(`[1:a]volume=${mVol}[mu]`);
      cmd.complexFilter(filterParts, ['mu'])
        .outputOptions([
          '-map', '0:v',
          '-map', '[mu]',
          '-c:v', 'copy',
          '-c:a', 'aac', '-b:a', '192k',
          '-shortest',
        ]);
    }

    cmd.output(outputPath)
      .on('end', () => resolve())
      .on('error', reject)
      .run();
  });
}

async function reframeVideo(inputPath: string, outputPath: string, w: number, h: number) {
  return new Promise<void>((resolve, reject) => {
    ffmpeg(inputPath)
      .videoFilters(`scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`)
      .outputOptions([
        '-c:v', 'libx264',
        '-preset', 'fast',
        '-crf', '20',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k',
      ])
      .output(outputPath)
      .on('end', () => resolve())
      .on('error', reject)
      .run();
  });
}
