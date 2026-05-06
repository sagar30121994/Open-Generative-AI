import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { v4 as uuidv4 } from 'uuid';
import { saveFile } from '../../storage/index.js';

const GOOGLE_ENDPOINTS = [
  'google-imagen4', 'google-imagen4-fast', 'google-imagen4-ultra',
  'veo3-text-to-video', 'veo3-fast-text-to-video',
  'veo3.1-text-to-video', 'veo3.1-lite-text-to-video', 'veo3.1-fast-text-to-video',
  'veo3-image-to-video', 'veo3-fast-image-to-video',
  'veo3.1-image-to-video', 'veo3.1-lite-image-to-video', 'veo3.1-fast-image-to-video',
  'veo3.1-reference-to-video',
  // Nano Banana — Gemini 2.5 Flash Image (character consistency, multi-image input)
  'nano-banana', 'nano-banana-edit',
  'nano-banana-pro', 'nano-banana-pro-edit',
];

// Correct model names from Google's API
const MODEL_MAP: Record<string, { model: string; method: 'predict' | 'predictLongRunning' | 'gemini' }> = {
  'google-imagen4':              { model: 'imagen-4.0-generate-001', method: 'predict' },
  'google-imagen4-fast':         { model: 'imagen-4.0-fast-generate-001', method: 'predict' },
  'google-imagen4-ultra':        { model: 'imagen-4.0-ultra-generate-001', method: 'predict' },
  // Nano Banana — Gemini 2.5 Flash Image (text-to-image + multi-image editing)
  'nano-banana':                 { model: 'gemini-2.5-flash-image', method: 'gemini' },
  'nano-banana-edit':            { model: 'gemini-2.5-flash-image', method: 'gemini' },
  'nano-banana-pro':             { model: 'gemini-3-pro-image-preview', method: 'gemini' },
  'nano-banana-pro-edit':        { model: 'gemini-3-pro-image-preview', method: 'gemini' },
  'veo3-text-to-video':          { model: 'veo-3.0-generate-001', method: 'predictLongRunning' },
  'veo3-fast-text-to-video':     { model: 'veo-3.0-fast-generate-001', method: 'predictLongRunning' },
  'veo3.1-text-to-video':        { model: 'veo-3.1-generate-preview', method: 'predictLongRunning' },
  'veo3.1-lite-text-to-video':   { model: 'veo-3.1-lite-generate-preview', method: 'predictLongRunning' },
  'veo3.1-fast-text-to-video':   { model: 'veo-3.1-fast-generate-preview', method: 'predictLongRunning' },
  'veo3-image-to-video':         { model: 'veo-3.0-generate-001', method: 'predictLongRunning' },
  'veo3-fast-image-to-video':    { model: 'veo-3.0-fast-generate-001', method: 'predictLongRunning' },
  'veo3.1-image-to-video':       { model: 'veo-3.1-generate-preview', method: 'predictLongRunning' },
  'veo3.1-lite-image-to-video':  { model: 'veo-3.1-lite-generate-preview', method: 'predictLongRunning' },
  'veo3.1-fast-image-to-video':  { model: 'veo-3.1-fast-generate-preview', method: 'predictLongRunning' },
  'veo3.1-reference-to-video':   { model: 'veo-3.1-generate-preview', method: 'predictLongRunning' },
};

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

// Store pending Veo operations for polling
const pendingOps = new Map<string, { operationName: string; isVideo: boolean }>();

export class GoogleAdapter implements ProviderAdapter {
  name = 'google';

  supports(endpoint: string): boolean {
    return GOOGLE_ENDPOINTS.includes(endpoint);
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const mapping = MODEL_MAP[endpoint];
    if (!mapping) throw new Error(`No Google model mapping for: ${endpoint}`);

    if (mapping.method === 'predict') {
      return this.submitImagen(mapping.model, payload);
    }
    if (mapping.method === 'gemini') {
      return this.submitNanoBanana(mapping.model, payload);
    }
    return this.submitVeo(mapping.model, endpoint, payload);
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const pending = pendingOps.get(providerJobId);
    if (!pending) return { status: 'failed', error: 'Operation not found' };

    try {
      const response = await fetch(
        `${BASE}/${pending.operationName}?key=${env.google}`
      );

      if (!response.ok) {
        const text = await response.text();
        if (response.status >= 500) return { status: 'processing' };
        return { status: 'failed', error: `Google poll error: ${response.status} - ${text.slice(0, 200)}` };
      }

      const data = await response.json() as any;

      if (data.done) {
        pendingOps.delete(providerJobId);

        if (data.error) {
          return { status: 'failed', error: data.error.message || 'Google generation failed' };
        }

        // Extract video URLs from response
        const videos = data.response?.generateVideoResponse?.generatedSamples ||
                       data.response?.generatedSamples || [];

        const outputs: string[] = [];
        for (const sample of videos) {
          if (sample.video?.uri) {
            outputs.push(sample.video.uri);
          }
        }

        if (outputs.length > 0) {
          return { status: 'completed', outputs };
        }

        return { status: 'failed', error: 'No video generated in response' };
      }

      return { status: 'processing' };
    } catch (err: any) {
      return { status: 'failed', error: err.message };
    }
  }

  private async submitImagen(model: string, payload: Record<string, any>): Promise<SubmitResult> {
    const parameters: Record<string, any> = {
      aspectRatio: payload.aspect_ratio || '1:1',
      personGeneration: 'allow_all',
    };

    const instances = [{ prompt: payload.prompt || '' }];

    const response = await fetch(
      `${BASE}/models/${model}:predict?key=${env.google}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instances, parameters }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Google Imagen API error: ${response.status} - ${text.slice(0, 300)}`);
    }

    const data = await response.json() as any;
    const predictions = data.predictions || [];
    const outputs: string[] = [];

    for (const pred of predictions) {
      if (pred.bytesBase64Encoded) {
        const buffer = Buffer.from(pred.bytesBase64Encoded, 'base64');
        const filename = `${uuidv4()}.png`;
        const url = await saveFile(buffer, filename);
        outputs.push(url);
      }
    }

    if (outputs.length === 0) {
      throw new Error('No images generated. ' + JSON.stringify(data).slice(0, 200));
    }

    return {
      providerJobId: uuidv4(),
      immediateResult: { outputs },
    };
  }

  /**
   * Nano Banana — Gemini 2.5 Flash Image
   * Supports text-to-image AND multi-image input (character reference editing).
   * When `image_url` or `images_list` is provided, the image(s) are sent inline
   * as visual context — the model preserves identity/style while applying the prompt.
   */
  private async submitNanoBanana(model: string, payload: Record<string, any>): Promise<SubmitResult> {
    const parts: any[] = [];

    // Collect reference images (for character consistency)
    const refImages: string[] = [];
    if (payload.image_url) refImages.push(payload.image_url);
    if (Array.isArray(payload.images_list)) refImages.push(...payload.images_list);
    if (Array.isArray(payload.reference_images)) refImages.push(...payload.reference_images);

    // Fetch and inline each reference image
    for (const imgUrl of refImages) {
      try {
        const r = await fetch(imgUrl);
        if (!r.ok) continue;
        const buf = Buffer.from(await r.arrayBuffer());
        const mime = r.headers.get('content-type') || 'image/png';
        parts.push({
          inlineData: {
            mimeType: mime.includes('png') || mime.includes('jpeg') || mime.includes('webp') ? mime : 'image/png',
            data: buf.toString('base64'),
          },
        });
      } catch (e) {
        // Skip failed image fetches
      }
    }

    // Add the text prompt
    parts.push({ text: payload.prompt || 'Generate an image' });

    const response = await fetch(
      `${BASE}/models/${model}:generateContent?key=${env.google}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['IMAGE'],
          },
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Nano Banana API error: ${response.status} - ${text.slice(0, 300)}`);
    }

    const data = await response.json() as any;
    const outputs: string[] = [];

    // Extract generated images from response
    const candidates = data.candidates || [];
    for (const cand of candidates) {
      const candParts = cand.content?.parts || [];
      for (const p of candParts) {
        if (p.inlineData?.data) {
          const buffer = Buffer.from(p.inlineData.data, 'base64');
          const ext = p.inlineData.mimeType?.includes('jpeg') ? 'jpg' : 'png';
          const filename = `${uuidv4()}.${ext}`;
          const url = await saveFile(buffer, filename);
          outputs.push(url);
        }
      }
    }

    if (outputs.length === 0) {
      throw new Error('No images returned from Nano Banana. Response: ' + JSON.stringify(data).slice(0, 300));
    }

    return {
      providerJobId: uuidv4(),
      immediateResult: { outputs },
    };
  }

  private async submitVeo(model: string, endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const jobId = uuidv4();

    const parameters: Record<string, any> = {
      aspectRatio: payload.aspect_ratio || '16:9',
      personGeneration: 'allow_all',
    };

    // Veo 3.0 supports 4-8 seconds
    if (payload.duration) {
      const dur = Math.max(4, Math.min(8, payload.duration));
      parameters.durationSeconds = dur;
    } else {
      parameters.durationSeconds = 8;
    }

    const instance: Record<string, any> = {
      prompt: payload.prompt || '',
    };

    // Image-to-video: include the image reference
    if (payload.image_url && endpoint.includes('image-to-video')) {
      instance.image = { imageUri: payload.image_url };
    }

    const response = await fetch(
      `${BASE}/models/${model}:predictLongRunning?key=${env.google}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [instance],
          parameters,
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Google Veo API error: ${response.status} - ${text.slice(0, 300)}`);
    }

    const data = await response.json() as any;

    if (data.name) {
      // Long-running operation - store for polling
      pendingOps.set(jobId, { operationName: data.name, isVideo: true });
      return { providerJobId: jobId };
    }

    throw new Error('No operation name returned from Veo: ' + JSON.stringify(data).slice(0, 200));
  }
}
