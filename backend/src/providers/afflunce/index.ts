import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { v4 as uuidv4 } from 'uuid';
import { saveFile } from '../../storage/index.js';

const BASE = 'https://afflunce.ai';

// Endpoint slug → Afflunce model id + type
const ENDPOINT_MAP: Record<string, { model: string; type: 'video' | 'motion' | 'image' }> = {
  // Seedance video models (T2V + I2V + image+text-to-video all unified in Afflunce)
  'afflunce-seedance-2-pro':       { model: 'dreamina-seedance-2-0-260128',      type: 'video' },
  'afflunce-seedance-2-fast':      { model: 'dreamina-seedance-2-0-fast-260128', type: 'video' },
  'afflunce-seedance-1-5-pro':     { model: 'seedance-1-5-pro-251215',           type: 'video' },
  // DreamActor — face-replace in motion templates
  'afflunce-dreamactor':           { model: 'dreamactor-m2-0',                   type: 'motion' },
  // Seedream — synchronous image gen (2K)
  'afflunce-seedream-5':           { model: 'seedream-5-0-260128',               type: 'image' },
};

// Track pending jobs so we know how to poll them
const pendingJobs = new Map<string, { type: 'video' | 'motion' | 'image'; afflunceId: string }>();

// Map our local rehosted URL → original Afflunce S3 URL.
// This lets us feed Afflunce-generated outputs back into other Afflunce models.
// Persisted in-memory only (acceptable since Afflunce S3 URLs are long-lived).
const publicUrlMap = new Map<string, string>();

export class AfflunceAdapter implements ProviderAdapter {
  name = 'afflunce';

  supports(endpoint: string): boolean {
    return endpoint in ENDPOINT_MAP;
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const mapping = ENDPOINT_MAP[endpoint];
    if (!mapping) throw new Error(`Unknown Afflunce endpoint: ${endpoint}`);
    const { _providerModel, ...rest } = payload;

    // Resolve any image_url / images_list / face_image_url / video_url into Afflunce asset_ids
    const assetIds: number[] = [];
    const refUrls: string[] = [];
    if (rest.face_image_url) refUrls.push(this.resolvePublic(rest.face_image_url));
    if (rest.image_url) refUrls.push(this.resolvePublic(rest.image_url));
    if (Array.isArray(rest.images_list)) refUrls.push(...rest.images_list.map((u: string) => this.resolvePublic(u)));
    if (Array.isArray(rest.reference_images)) refUrls.push(...rest.reference_images.map((u: string) => this.resolvePublic(u)));
    if (rest.video_url) refUrls.push(this.resolvePublic(rest.video_url));

    // Surface a clear error if any URL is still localhost (means we don't have a public mirror)
    const stillLocal = refUrls.find(u => /^https?:\/\/(localhost|127\.|0\.0\.|192\.168\.|10\.)/.test(u));
    if (stillLocal && refUrls.length > 0) {
      throw new Error(
        `Afflunce can't fetch from localhost. The image "${stillLocal}" is on your local backend ` +
        `but Afflunce needs a public URL. Either: (1) generate the input image via Afflunce models ` +
        `(Seedream 5.0, Seedance) so it has a public S3 URL, or (2) upload it directly to a public bucket first.`
      );
    }

    for (const url of refUrls) {
      try {
        const id = await this.uploadAssetFromUrl(url, this.guessAssetType(url));
        if (id) assetIds.push(id);
      } catch (e: any) {
        console.error(`[Afflunce] Asset upload failed for ${url}: ${e.message}`);
      }
    }

    if (mapping.type === 'image') {
      // Synchronous image generation (Seedream 5.0)
      const r = await this.afflunceFetch('/api/v1/images', 'POST', {
        prompt: rest.prompt || '',
        ...(assetIds.length && { asset_ids: assetIds }),
      });
      const url = r?.image?.output_url;
      if (!url) throw new Error('Seedream returned no output_url');
      // Re-host on local backend so frontend URLs remain self-contained
      const localUrl = await this.rehostUrl(url);
      return {
        providerJobId: `afflunce-image-${r.image.id}`,
        immediateResult: { outputs: [localUrl] },
      };
    }

    if (mapping.type === 'motion') {
      // DreamActor — needs at least 1 image (face) + 1 video (motion template)
      if (assetIds.length < 2) {
        throw new Error('DreamActor needs both an image (face) and a video (motion template) — pass image_url + video_url');
      }
      const body: Record<string, any> = {
        asset_ids: assetIds,
        ...(rest.prompt && { prompt: rest.prompt }),
        ...(rest.duration && { duration: Math.min(30, Math.max(1, rest.duration)) }),
        ...(rest.resolution && { resolution: rest.resolution }),
      };
      const r = await this.afflunceFetch('/api/v1/motion', 'POST', body);
      const id = r?.motion?.id;
      if (!id) throw new Error('Afflunce motion returned no id');
      const jobId = uuidv4();
      pendingJobs.set(jobId, { type: 'motion', afflunceId: String(id) });
      return { providerJobId: jobId };
    }

    // type === 'video' — Seedance
    const body: Record<string, any> = {
      model: mapping.model,
      ...(rest.prompt && { prompt: rest.prompt }),
      ...(assetIds.length && { asset_ids: assetIds }),
      ...(rest.duration && { duration: rest.duration }),
      ...(rest.resolution && { resolution: rest.resolution }),
      ...(rest.aspect_ratio && { aspect_ratio: rest.aspect_ratio }),
      ...(rest.generate_audio !== undefined && { generate_audio: !!rest.generate_audio }),
    };
    const r = await this.afflunceFetch('/api/v1/videos', 'POST', body);
    const id = r?.video?.id;
    if (!id) throw new Error('Afflunce video returned no id');
    const jobId = uuidv4();
    pendingJobs.set(jobId, { type: 'video', afflunceId: String(id) });
    return { providerJobId: jobId };
  }

  async poll(providerJobId: string): Promise<PollResult> {
    // Image jobs are synchronous, but allow direct poll by stored id
    if (providerJobId.startsWith('afflunce-image-')) {
      return { status: 'completed' }; // already returned via immediateResult
    }

    const meta = pendingJobs.get(providerJobId);
    if (!meta) return { status: 'failed', error: 'Job not found' };

    const path = meta.type === 'motion'
      ? `/api/v1/motion/${meta.afflunceId}`
      : `/api/v1/videos/${meta.afflunceId}`;

    try {
      const r = await this.afflunceFetch(path, 'GET');
      const obj = r?.video || r?.motion;
      if (!obj) return { status: 'processing' };
      const st = (obj.status || '').toLowerCase();

      if (st === 'completed' || st === 'success' || st === 'succeeded') {
        const url = obj.output_url || obj.video_url || obj.url;
        if (!url) return { status: 'failed', error: 'Completed but no output_url' };
        const localUrl = await this.rehostUrl(url);
        pendingJobs.delete(providerJobId);
        return { status: 'completed', outputs: [localUrl] };
      }

      if (st === 'failed' || st === 'error' || st === 'rejected') {
        pendingJobs.delete(providerJobId);
        return { status: 'failed', error: obj.error_message || obj.error || 'Generation failed' };
      }

      return { status: 'processing' };
    } catch (err: any) {
      // Transient errors → keep polling
      return { status: 'processing' };
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async afflunceFetch(path: string, method: string, body?: any): Promise<any> {
    if (!env.afflunce) throw new Error('AFFLUNCE_API_KEY not configured');
    const r = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Authorization': `Bearer ${env.afflunce}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    const text = await r.text();
    let data: any;
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    if (!r.ok || data?.success === false) {
      throw new Error(`Afflunce ${method} ${path}: ${r.status} - ${data?.error || text.slice(0, 200)}`);
    }
    return data;
  }

  // Upload a public URL as an Afflunce asset, then poll until status is "active"
  private async uploadAssetFromUrl(url: string, asset_type: string): Promise<number | null> {
    // Afflunce can't fetch from localhost — re-host first if needed (skip; assume public URL)
    const r = await this.afflunceFetch('/api/v1/assets', 'POST', { url, asset_type });
    const id = r?.asset?.id;
    if (!id) return null;

    // Poll for activation (max ~60s)
    for (let i = 0; i < 30; i++) {
      const status = r?.asset?.status;
      if (status === 'active') return id;
      if (status === 'rejected') throw new Error(`Asset rejected: ${r?.asset?.error_message || 'unknown'}`);
      await new Promise((res) => setTimeout(res, 2000));
      const check = await this.afflunceFetch(`/api/v1/assets/${id}`, 'GET');
      if (check?.asset?.status === 'active') return id;
      if (check?.asset?.status === 'rejected') throw new Error(`Asset rejected: ${check?.asset?.error_message || 'unknown'}`);
    }
    return id; // give up polling but return id
  }

  private guessAssetType(url: string): 'Image' | 'Video' | 'Audio' {
    const lower = url.toLowerCase().split('?')[0];
    if (/\.(mp4|webm|mov|m4v)$/.test(lower)) return 'Video';
    if (/\.(mp3|wav|m4a|ogg)$/.test(lower)) return 'Audio';
    return 'Image';
  }

  // Re-host external (S3) URLs locally so frontend doesn't break on CORS / signed-URL expiry.
  // Also remembers the original public URL so we can re-use it when calling Afflunce again.
  private async rehostUrl(externalUrl: string): Promise<string> {
    try {
      const r = await fetch(externalUrl);
      if (!r.ok) return externalUrl;
      const buf = Buffer.from(await r.arrayBuffer());
      const ext = (r.headers.get('content-type') || '').includes('video') ? 'mp4'
                : (r.headers.get('content-type') || '').includes('png') ? 'png' : 'jpg';
      const filename = `afflunce-${uuidv4()}.${ext}`;
      const localUrl = await saveFile(buf, filename);
      publicUrlMap.set(localUrl, externalUrl);   // remember original
      return localUrl;
    } catch {
      return externalUrl;
    }
  }

  // If the caller passed a localhost URL we generated earlier, swap to the original public URL
  // so Afflunce can fetch it.
  private resolvePublic(url: string): string {
    return publicUrlMap.get(url) || url;
  }
}
