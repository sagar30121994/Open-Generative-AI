import Replicate from 'replicate';
import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { REPLICATE_MODEL_MAP } from './model-map.js';

export class ReplicateAdapter implements ProviderAdapter {
  name = 'replicate';
  private client: Replicate;

  constructor() {
    this.client = new Replicate({ auth: env.replicate });
  }

  supports(endpoint: string): boolean {
    return endpoint in REPLICATE_MODEL_MAP;
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const modelInfo = REPLICATE_MODEL_MAP[endpoint];
    if (!modelInfo) throw new Error(`No Replicate mapping for endpoint: ${endpoint}`);

    const input = this.mapPayload(endpoint, payload);

    const prediction = await this.client.predictions.create({
      model: modelInfo.model as `${string}/${string}`,
      input,
    });

    return { providerJobId: prediction.id };
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const prediction = await this.client.predictions.get(providerJobId);

    if (prediction.status === 'succeeded') {
      const outputs = this.extractOutputs(prediction.output);
      return { status: 'completed', outputs };
    }

    if (prediction.status === 'failed' || prediction.status === 'canceled') {
      return { status: 'failed', error: prediction.error?.toString() || 'Prediction failed' };
    }

    return { status: 'processing' };
  }

  private mapPayload(endpoint: string, payload: Record<string, any>): Record<string, any> {
    const input: Record<string, any> = {};
    const { _providerModel, ...rest } = payload;

    // Common mappings
    if (rest.prompt) input.prompt = rest.prompt;
    if (rest.negative_prompt) input.negative_prompt = rest.negative_prompt;
    if (rest.seed !== undefined && rest.seed !== -1) input.seed = rest.seed;
    if (rest.guidance_scale) input.guidance_scale = rest.guidance_scale;
    if (rest.steps) input.num_inference_steps = rest.steps;

    // ── PuLID Face DNA — identity preservation ──
    // PuLID expects `main_face_image` instead of generic `image`
    if (endpoint === 'flux-pulid') {
      if (rest.face_image_url || rest.image_url) {
        input.main_face_image = rest.face_image_url || rest.image_url;
      }
      // PuLID-specific tunables
      if (rest.id_weight !== undefined) input.id_weight = rest.id_weight;
      else input.id_weight = 1.05; // default — strong identity preservation
      if (rest.true_cfg !== undefined) input.true_cfg = rest.true_cfg;
      if (rest.aspect_ratio) input.aspect_ratio = rest.aspect_ratio;
      if (rest.width) input.width = rest.width;
      if (rest.height) input.height = rest.height;
      // Remove standard image input
      return input;
    }

    // Image input (standard models)
    if (rest.image_url) input.image = rest.image_url;
    if (rest.images_list?.length) input.image = rest.images_list[0];

    // Video input
    if (rest.video_url) input.video = rest.video_url;
    if (rest.audio_url) input.audio = rest.audio_url;

    // Aspect ratio
    if (rest.aspect_ratio) input.aspect_ratio = rest.aspect_ratio;

    // Resolution/dimensions
    if (rest.width) input.width = rest.width;
    if (rest.height) input.height = rest.height;

    // Strength for I2I
    if (rest.strength !== undefined) input.strength = rest.strength;

    // LoRA support — black-forest-labs/flux-dev-lora uses hf_loras
    if (rest.model_id) {
      // model_id can be array [{model: "civitai:xxx", weight: 1}] or string
      if (Array.isArray(rest.model_id)) {
        input.hf_loras = rest.model_id.map((l: any) => l.model || l);
        const weights = rest.model_id.map((l: any) => l.weight ?? 1);
        if (weights.some((w: number) => w !== 1)) input.lora_scales = weights;
      } else {
        input.hf_loras = [rest.model_id];
      }
      input.extra_lora = rest.model_id;
    }

    // Duration for video
    if (rest.duration) input.duration = rest.duration;

    return input;
  }

  private extractOutputs(output: any): string[] {
    if (typeof output === 'string') return [output];
    if (Array.isArray(output)) {
      return output.map((item: any) => typeof item === 'string' ? item : item?.url || String(item));
    }
    if (output?.url) return [output.url];
    return [String(output)];
  }
}
