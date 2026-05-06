import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';

const RUNWAY_BASE = 'https://api.dev.runwayml.com/v1';

export class RunwayAdapter implements ProviderAdapter {
  name = 'runway';

  supports(endpoint: string): boolean {
    return endpoint.startsWith('runway-');
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const isI2V = endpoint.includes('image-to-video') || endpoint.includes('act-two');

    const body: Record<string, any> = {
      model: 'gen4_turbo',
      ratio: this.mapAspectRatio(payload.aspect_ratio || '16:9'),
      duration: payload.duration || 5,
    };

    if (payload.prompt) body.text_prompt = payload.prompt;
    if (isI2V && payload.image_url) body.image_prompt = payload.image_url;

    const response = await fetch(`${RUNWAY_BASE}/image_to_video`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.runway}`,
        'Content-Type': 'application/json',
        'X-Runway-Version': '2024-11-06',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Runway API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const taskId = data.id;
    if (!taskId) throw new Error('No id in Runway response');

    return { providerJobId: taskId };
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const response = await fetch(`${RUNWAY_BASE}/tasks/${providerJobId}`, {
      headers: {
        'Authorization': `Bearer ${env.runway}`,
        'X-Runway-Version': '2024-11-06',
      },
    });

    if (!response.ok) {
      if (response.status >= 500) return { status: 'processing' };
      return { status: 'failed', error: `Runway poll error: ${response.status}` };
    }

    const data = await response.json() as any;

    if (data.status === 'SUCCEEDED') {
      const outputs = data.output || [];
      return { status: 'completed', outputs: Array.isArray(outputs) ? outputs : [outputs] };
    }

    if (data.status === 'FAILED') {
      return { status: 'failed', error: data.failure || 'Runway generation failed' };
    }

    return { status: 'processing' };
  }

  private mapAspectRatio(ar: string): string {
    const map: Record<string, string> = {
      '16:9': '1280:720',
      '9:16': '720:1280',
      '1:1': '1080:1080',
    };
    return map[ar] || '1280:720';
  }
}
