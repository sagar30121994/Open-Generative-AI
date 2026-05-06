import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { getEndpointMapping } from '../registry.js';

const VIDU_BASE = 'https://api.vidu.com/v1';

export class ViduAdapter implements ProviderAdapter {
  name = 'vidu';

  supports(endpoint: string): boolean {
    return endpoint.startsWith('vidu-');
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const mapping = getEndpointMapping(endpoint);
    if (!mapping) throw new Error(`No Vidu mapping for: ${endpoint}`);

    const isVideo = endpoint.includes('t2v') || endpoint.includes('i2v') || endpoint.includes('start-end');
    const isReference = endpoint.includes('reference');

    const body: Record<string, any> = {
      model: mapping.model,
    };

    if (payload.prompt) body.prompt = payload.prompt;
    if (payload.image_url) body.image_url = payload.image_url;
    if (payload.aspect_ratio) body.aspect_ratio = payload.aspect_ratio;
    if (payload.duration) body.duration = payload.duration;

    const apiPath = isVideo ? '/video/generate' : '/image/generate';

    const response = await fetch(`${VIDU_BASE}${apiPath}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.vidu}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Vidu API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const taskId = data.task_id || data.id;
    if (!taskId) throw new Error('No task_id in Vidu response');

    return { providerJobId: taskId };
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const response = await fetch(`${VIDU_BASE}/tasks/${providerJobId}`, {
      headers: { 'Authorization': `Bearer ${env.vidu}` },
    });

    if (!response.ok) {
      if (response.status >= 500) return { status: 'processing' };
      return { status: 'failed', error: `Vidu poll error: ${response.status}` };
    }

    const data = await response.json() as any;

    if (data.status === 'completed' || data.status === 'succeeded') {
      const outputs: string[] = [];
      if (data.result?.url) outputs.push(data.result.url);
      if (data.result?.video_url) outputs.push(data.result.video_url);
      if (data.result?.image_url) outputs.push(data.result.image_url);
      return { status: 'completed', outputs };
    }

    if (data.status === 'failed') {
      return { status: 'failed', error: data.error || 'Vidu generation failed' };
    }

    return { status: 'processing' };
  }
}
