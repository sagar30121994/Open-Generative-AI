import { FastifyInstance } from 'fastify';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { saveFile } from '../storage/index.js';

if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath as unknown as string);
if (ffprobeStatic?.path) ffmpeg.setFfprobePath(ffprobeStatic.path);

interface ExtractFrameBody {
  url: string;       // video URL (any reachable, including localhost /uploads)
  position?: 'first' | 'last' | number; // 'last' (default), 'first', or seconds offset
}

export async function videoRoutes(app: FastifyInstance) {
  // Extract a frame from a video. Used for last-frame chaining (I2V continuity).
  app.post<{ Body: ExtractFrameBody }>(
    '/api/v1/video/extract-frame',
    async (request, reply) => {
      const { url, position = 'last' } = request.body || ({} as ExtractFrameBody);
      if (!url) return reply.status(400).send({ error: 'url is required' });

      const tempDir = path.join(process.cwd(), 'data', 'frames', uuidv4());
      fs.mkdirSync(tempDir, { recursive: true });
      const inputPath = path.join(tempDir, 'in.mp4');
      const outPath = path.join(tempDir, 'frame.jpg');

      try {
        // 1. Download (or copy from local /uploads if same backend)
        const baseUrl = env.uploadBaseUrl.replace(/\/$/, '');
        if (url.startsWith(baseUrl)) {
          const filename = url.replace(baseUrl + '/', '');
          const localPath = path.join(path.resolve(env.uploadDir), filename);
          if (fs.existsSync(localPath)) {
            fs.copyFileSync(localPath, inputPath);
          } else {
            return reply.status(404).send({ error: `Local upload not found: ${filename}` });
          }
        } else {
          const r = await fetch(url);
          if (!r.ok) return reply.status(502).send({ error: `Failed to fetch video: ${r.status}` });
          fs.writeFileSync(inputPath, Buffer.from(await r.arrayBuffer()));
        }

        // 2. Build the appropriate ffmpeg call.
        // For 'last' we use -sseof (seek-from-end) which doesn't need duration probing.
        // For 'first' or numeric we use -ss (seek-from-start).
        await new Promise<void>((resolve, reject) => {
          let cmd = ffmpeg(inputPath);
          if (position === 'last') {
            cmd = cmd.inputOptions(['-sseof', '-1']);
          } else if (typeof position === 'number') {
            cmd = cmd.seekInput(position);
          }
          cmd
            .outputOptions(['-update', '1', '-q:v', '2', '-frames:v', '1'])
            .output(outPath)
            .on('end', () => resolve())
            .on('error', reject)
            .run();
        });

        if (!fs.existsSync(outPath)) {
          return reply.status(500).send({ error: 'Frame extraction produced no output' });
        }

        const buf = fs.readFileSync(outPath);
        const filename = `frame-${uuidv4()}.jpg`;
        const publicUrl = await saveFile(buf, filename);
        return reply.send({ url: publicUrl, position });
      } catch (err: any) {
        return reply.status(500).send({ error: err?.message || String(err) });
      } finally {
        setTimeout(() => {
          try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
        }, 5000);
      }
    }
  );
}
