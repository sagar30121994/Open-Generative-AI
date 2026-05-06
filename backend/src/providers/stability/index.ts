import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { v4 as uuidv4 } from 'uuid';
import { saveFile } from '../../storage/index.js';

const STABILITY_BASE = 'https://api.stability.ai/v2beta';

export class StabilityAdapter implements ProviderAdapter {
  name = 'stability';

  supports(endpoint: string): boolean {
    return endpoint === 'sdxl-image';
  }

  async submit(_endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const formData = new FormData();
    formData.append('prompt', payload.prompt || '');
    if (payload.negative_prompt) formData.append('negative_prompt', payload.negative_prompt);
    if (payload.aspect_ratio) formData.append('aspect_ratio', payload.aspect_ratio);
    formData.append('output_format', 'png');

    const response = await fetch(`${STABILITY_BASE}/stable-image/generate/sd3`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.stability}`,
        'Accept': 'image/*',
      },
      body: formData,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Stability API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const filename = `${uuidv4()}.png`;
    const url = await saveFile(buffer, filename);

    return {
      providerJobId: uuidv4(),
      immediateResult: { outputs: [url] },
    };
  }

  async poll(_providerJobId: string): Promise<PollResult> {
    // Stability is synchronous
    return { status: 'completed' };
  }
}
