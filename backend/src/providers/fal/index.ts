import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { getEndpointMapping } from '../registry.js';

const FAL_BASE = 'https://queue.fal.run';
const FAL_STATUS_BASE = 'https://queue.fal.run';

export class FalAdapter implements ProviderAdapter {
  name = 'fal';

  supports(endpoint: string): boolean {
    const mapping = getEndpointMapping(endpoint);
    return mapping?.provider === 'fal';
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const mapping = getEndpointMapping(endpoint);
    if (!mapping) throw new Error(`No Fal mapping for endpoint: ${endpoint}`);

    const falModel = mapping.model;
    const input = this.mapPayload(endpoint, payload);

    const response = await fetch(`${FAL_BASE}/${falModel}`, {
      method: 'POST',
      headers: {
        'Authorization': `Key ${env.fal}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ input }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Fal API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;

    // Fal returns request_id for async jobs
    if (data.request_id) {
      return { providerJobId: `${falModel}::${data.request_id}` };
    }

    // Some endpoints return results directly
    const outputs = this.extractOutputs(data);
    if (outputs.length > 0) {
      return {
        providerJobId: 'immediate',
        immediateResult: { outputs },
      };
    }

    throw new Error('No request_id or outputs from Fal');
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const [falModel, requestId] = providerJobId.split('::');
    if (!falModel || !requestId) {
      return { status: 'failed', error: 'Invalid provider job ID' };
    }

    const response = await fetch(
      `${FAL_STATUS_BASE}/${falModel}/requests/${requestId}/status`,
      {
        headers: { 'Authorization': `Key ${env.fal}` },
      }
    );

    if (!response.ok) {
      if (response.status >= 500) return { status: 'processing' };
      const text = await response.text();
      return { status: 'failed', error: `Fal poll error: ${response.status} - ${text.slice(0, 100)}` };
    }

    const data = await response.json() as any;

    if (data.status === 'COMPLETED') {
      // Fetch the actual result
      const resultResp = await fetch(
        `${FAL_STATUS_BASE}/${falModel}/requests/${requestId}`,
        {
          headers: { 'Authorization': `Key ${env.fal}` },
        }
      );
      const result = await resultResp.json() as any;
      const outputs = this.extractOutputs(result);
      return { status: 'completed', outputs };
    }

    if (data.status === 'FAILED') {
      return { status: 'failed', error: data.error || 'Generation failed' };
    }

    return { status: 'processing' };
  }

  private mapPayload(endpoint: string, payload: Record<string, any>): Record<string, any> {
    const input: Record<string, any> = {};

    // NSFW/safety control
    if (payload.enable_safety_checker === false || payload.content_rating === 'mature' || payload.content_rating === 'explicit') {
      input.enable_safety_checker = false;
    }
    const { _providerModel, ...rest } = payload;

    if (rest.prompt) input.prompt = rest.prompt;
    if (rest.negative_prompt) input.negative_prompt = rest.negative_prompt;
    if (rest.seed !== undefined && rest.seed !== -1) input.seed = rest.seed;
    if (rest.guidance_scale) input.guidance_scale = rest.guidance_scale;
    if (rest.steps) input.num_inference_steps = rest.steps;

    // Image inputs
    if (rest.image_url) input.image_url = rest.image_url;
    if (rest.images_list?.length) input.image_url = rest.images_list[0];

    // Video/audio inputs
    if (rest.video_url) input.video_url = rest.video_url;
    if (rest.audio_url) input.audio_url = rest.audio_url;

    // Aspect ratio
    if (rest.aspect_ratio) input.aspect_ratio = rest.aspect_ratio;

    // Dimensions
    if (rest.width) input.width = rest.width;
    if (rest.height) input.height = rest.height;

    // Duration
    if (rest.duration) input.duration = rest.duration;

    // Strength for I2I
    if (rest.strength !== undefined) input.strength = rest.strength;

    // Resolution
    if (rest.resolution) input.resolution = rest.resolution;

    // Quality
    if (rest.quality) input.quality = rest.quality;

    // Mode
    if (rest.mode) input.mode = rest.mode;

    // Request ID for extend
    if (rest.request_id) input.request_id = rest.request_id;

    return input;
  }

  private extractOutputs(data: any): string[] {
    // Fal returns various output formats
    if (data.images?.length) {
      return data.images.map((img: any) => img.url || img).filter(Boolean);
    }
    if (data.video?.url) return [data.video.url];
    if (data.output?.url) return [data.output.url];
    if (data.url) return [data.url];
    if (data.outputs?.length) return data.outputs;
    if (typeof data.output === 'string') return [data.output];
    return [];
  }
}
