import OpenAI from 'openai';
import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { v4 as uuidv4 } from 'uuid';

const OPENAI_ENDPOINTS = [
  'gpt4o-text-to-image', 'gpt4o-image-to-image', 'gpt4o-edit',
  'gpt-image-1.5', 'gpt-image-1.5-edit',
  'openai-sora', 'openai-sora-2-text-to-video', 'openai-sora-2-pro-text-to-video',
  'openai-sora-2-image-to-video', 'openai-sora-2-pro-image-to-video',
];

export class OpenAIAdapter implements ProviderAdapter {
  name = 'openai';
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({ apiKey: env.openai });
  }

  supports(endpoint: string): boolean {
    return OPENAI_ENDPOINTS.includes(endpoint);
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    if (endpoint.includes('sora')) {
      return this.submitSora(endpoint, payload);
    }
    return this.submitImage(endpoint, payload);
  }

  async poll(_providerJobId: string): Promise<PollResult> {
    // OpenAI images are synchronous, so this is only called for Sora
    // Sora polling would go here when API is available
    return { status: 'processing' };
  }

  private async submitImage(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const isEdit = endpoint.includes('edit') || endpoint.includes('image-to-image');
    const size = this.mapAspectRatioToSize(payload.aspect_ratio || '1:1');

    if (isEdit && payload.image_url) {
      const response = await this.client.images.edit({
        model: 'gpt-image-1',
        image: payload.image_url,
        prompt: payload.prompt || 'Edit this image',
        size: size as any,
      });

      const outputs = response.data.map(img => img.url || img.b64_json || '').filter(Boolean);
      return {
        providerJobId: uuidv4(),
        immediateResult: { outputs },
      };
    }

    const response = await this.client.images.generate({
      model: 'gpt-image-1',
      prompt: payload.prompt || '',
      size: size as any,
      quality: payload.quality === 'high' ? 'high' : 'auto',
      n: 1,
    });

    const outputs = response.data.map(img => img.url || img.b64_json || '').filter(Boolean);
    return {
      providerJobId: uuidv4(),
      immediateResult: { outputs },
    };
  }

  private async submitSora(_endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    // OpenAI Sora video generation
    const response = await (this.client as any).videos.generate({
      model: 'sora',
      prompt: payload.prompt || '',
      size: this.mapAspectRatioToVideoSize(payload.aspect_ratio || '16:9'),
      duration: payload.duration || 5,
      n: 1,
    });

    // Sora returns a generation ID for polling
    return { providerJobId: response.id || uuidv4() };
  }

  private mapAspectRatioToSize(ar: string): string {
    const map: Record<string, string> = {
      '1:1': '1024x1024',
      '16:9': '1536x1024',
      '9:16': '1024x1536',
      '4:3': '1024x768',
      '3:2': '1024x683',
      '21:9': '1536x640',
    };
    return map[ar] || '1024x1024';
  }

  private mapAspectRatioToVideoSize(ar: string): string {
    const map: Record<string, string> = {
      '16:9': '1920x1080',
      '9:16': '1080x1920',
      '1:1': '1080x1080',
    };
    return map[ar] || '1920x1080';
  }
}
