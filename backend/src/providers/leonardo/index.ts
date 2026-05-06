import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { getEndpointMapping } from '../registry.js';

const LEONARDO_BASE = 'https://cloud.leonardo.ai/api/rest/v1';

const pendingJobs = new Map<string, { type: 'image' | 'motion' }>();

export class LeonardoAdapter implements ProviderAdapter {
  name = 'leonardo';

  supports(endpoint: string): boolean {
    return endpoint.startsWith('leonardoai-');
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const mapping = getEndpointMapping(endpoint);
    if (!mapping) throw new Error(`No Leonardo mapping for: ${endpoint}`);

    if (endpoint.includes('motion')) {
      return this.submitMotion(mapping.model, payload);
    }
    return this.submitImage(mapping.model, payload);
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const meta = pendingJobs.get(providerJobId);
    const apiPath = meta?.type === 'motion'
      ? `/generations/${providerJobId}`
      : `/generations/${providerJobId}`;

    const response = await fetch(`${LEONARDO_BASE}${apiPath}`, {
      headers: {
        'Authorization': `Bearer ${env.leonardo}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status >= 500) return { status: 'processing' };
      return { status: 'failed', error: `Leonardo poll error: ${response.status}` };
    }

    const data = await response.json() as any;
    const gen = data.generations_by_pk || data;

    if (gen.status === 'COMPLETE') {
      pendingJobs.delete(providerJobId);
      const outputs = (gen.generated_images || []).map((img: any) => img.url).filter(Boolean);
      if (gen.generated_video) outputs.push(gen.generated_video);
      return { status: 'completed', outputs };
    }

    if (gen.status === 'FAILED') {
      pendingJobs.delete(providerJobId);
      return { status: 'failed', error: 'Leonardo generation failed' };
    }

    return { status: 'processing' };
  }

  private async submitImage(modelId: string, payload: Record<string, any>): Promise<SubmitResult> {
    const body: Record<string, any> = {
      prompt: payload.prompt || '',
      modelId,
      num_images: 1,
      width: 1024,
      height: 1024,
    };

    if (payload.negative_prompt) body.negative_prompt = payload.negative_prompt;

    const dims = this.mapAspectRatio(payload.aspect_ratio || '1:1');
    body.width = dims.width;
    body.height = dims.height;

    const response = await fetch(`${LEONARDO_BASE}/generations`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.leonardo}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Leonardo API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const genId = data.sdGenerationJob?.generationId;
    if (!genId) throw new Error('No generationId in Leonardo response');

    pendingJobs.set(genId, { type: 'image' });
    return { providerJobId: genId };
  }

  private async submitMotion(modelId: string, payload: Record<string, any>): Promise<SubmitResult> {
    const body: Record<string, any> = {
      prompt: payload.prompt || '',
      imageId: payload.image_url,
    };

    const response = await fetch(`${LEONARDO_BASE}/generations-motion-svd`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.leonardo}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Leonardo Motion API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const genId = data.motionSvdGenerationJob?.generationId;
    if (!genId) throw new Error('No generationId in Leonardo motion response');

    pendingJobs.set(genId, { type: 'motion' });
    return { providerJobId: genId };
  }

  private mapAspectRatio(ar: string): { width: number; height: number } {
    const map: Record<string, { width: number; height: number }> = {
      '1:1': { width: 1024, height: 1024 },
      '16:9': { width: 1360, height: 768 },
      '9:16': { width: 768, height: 1360 },
      '4:3': { width: 1184, height: 896 },
      '3:2': { width: 1216, height: 832 },
    };
    return map[ar] || { width: 1024, height: 1024 };
  }
}
