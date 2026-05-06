import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { getEndpointMapping } from '../registry.js';

const MINIMAX_BASE = 'https://api.minimax.chat/v1';

export class MinimaxAdapter implements ProviderAdapter {
  name = 'minimax';

  supports(endpoint: string): boolean {
    const mapping = getEndpointMapping(endpoint);
    return mapping?.provider === 'minimax';
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const mapping = getEndpointMapping(endpoint);
    if (!mapping) throw new Error(`No MiniMax mapping for: ${endpoint}`);

    const isI2V = endpoint.includes('i2v');
    const apiPath = isI2V ? '/video_generation' : '/video_generation';

    const body: Record<string, any> = {
      model: mapping.model,
    };

    if (payload.prompt) body.prompt = payload.prompt;
    if (payload.image_url && isI2V) body.first_frame_image = payload.image_url;

    const response = await fetch(`${MINIMAX_BASE}${apiPath}?GroupId=${env.minimaxGroupId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.minimax}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`MiniMax API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const taskId = data.task_id;
    if (!taskId) throw new Error('No task_id in MiniMax response');

    return { providerJobId: taskId };
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const response = await fetch(
      `${MINIMAX_BASE}/query/video_generation?TaskId=${providerJobId}&GroupId=${env.minimaxGroupId}`,
      {
        headers: { 'Authorization': `Bearer ${env.minimax}` },
      }
    );

    if (!response.ok) {
      if (response.status >= 500) return { status: 'processing' };
      return { status: 'failed', error: `MiniMax poll error: ${response.status}` };
    }

    const data = await response.json() as any;

    if (data.status === 'Success') {
      const url = data.file_id ? `${MINIMAX_BASE}/files/retrieve?GroupId=${env.minimaxGroupId}&file_id=${data.file_id}` : '';
      return { status: 'completed', outputs: url ? [url] : [] };
    }

    if (data.status === 'Fail') {
      return { status: 'failed', error: data.base_resp?.status_msg || 'MiniMax generation failed' };
    }

    return { status: 'processing' };
  }
}
