import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { v4 as uuidv4 } from 'uuid';

const IDEOGRAM_BASE = 'https://api.ideogram.ai';

export class IdeogramAdapter implements ProviderAdapter {
  name = 'ideogram';

  supports(endpoint: string): boolean {
    return endpoint.startsWith('ideogram-');
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const body: Record<string, any> = {
      image_request: {
        prompt: payload.prompt || '',
        model: 'V_3',
        aspect_ratio: this.mapAspectRatio(payload.aspect_ratio || '1:1'),
      },
    };

    if (payload.negative_prompt) {
      body.image_request.negative_prompt = payload.negative_prompt;
    }
    if (payload.seed && payload.seed !== -1) {
      body.image_request.seed = payload.seed;
    }

    const response = await fetch(`${IDEOGRAM_BASE}/generate`, {
      method: 'POST',
      headers: {
        'Api-Key': env.ideogram,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Ideogram API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const outputs = (data.data || []).map((img: any) => img.url).filter(Boolean);

    if (outputs.length === 0) throw new Error('No images generated');

    return {
      providerJobId: uuidv4(),
      immediateResult: { outputs },
    };
  }

  async poll(_providerJobId: string): Promise<PollResult> {
    return { status: 'completed' };
  }

  private mapAspectRatio(ar: string): string {
    const map: Record<string, string> = {
      '1:1': 'ASPECT_1_1',
      '16:9': 'ASPECT_16_9',
      '9:16': 'ASPECT_9_16',
      '4:3': 'ASPECT_4_3',
      '3:2': 'ASPECT_3_2',
      '21:9': 'ASPECT_21_9',
    };
    return map[ar] || 'ASPECT_1_1';
  }
}
