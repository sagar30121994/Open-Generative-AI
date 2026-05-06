import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';

// GoAPI.ai proxy for Midjourney and other providers without direct APIs
const GOAPI_BASE = 'https://api.goapi.ai/mj/v2';

export class ProxyAdapter implements ProviderAdapter {
  name = 'proxy';

  supports(endpoint: string): boolean {
    return endpoint.startsWith('midjourney-');
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const isI2I = endpoint.includes('image-to-image');

    const body: Record<string, any> = {
      prompt: payload.prompt || '',
      process_mode: 'fast',
      aspect_ratio: payload.aspect_ratio || '1:1',
    };

    if (isI2I && payload.image_url) {
      body.image_url = payload.image_url;
    }

    const response = await fetch(`${GOAPI_BASE}/imagine`, {
      method: 'POST',
      headers: {
        'x-api-key': env.goapi,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`GoAPI error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const taskId = data.task_id;
    if (!taskId) throw new Error('No task_id from GoAPI');

    return { providerJobId: taskId };
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const response = await fetch(`${GOAPI_BASE}/fetch`, {
      method: 'POST',
      headers: {
        'x-api-key': env.goapi,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ task_id: providerJobId }),
    });

    if (!response.ok) {
      if (response.status >= 500) return { status: 'processing' };
      return { status: 'failed', error: `GoAPI poll error: ${response.status}` };
    }

    const data = await response.json() as any;

    if (data.status === 'finished') {
      const url = data.task_result?.image_url;
      return { status: 'completed', outputs: url ? [url] : [] };
    }

    if (data.status === 'failed') {
      return { status: 'failed', error: data.message || 'Midjourney generation failed' };
    }

    return { status: 'processing' };
  }
}
