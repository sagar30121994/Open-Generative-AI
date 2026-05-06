import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { v4 as uuidv4 } from 'uuid';

const XAI_BASE = 'https://api.x.ai/v1';

export class XAIAdapter implements ProviderAdapter {
  name = 'xai';

  supports(endpoint: string): boolean {
    return endpoint.startsWith('grok-imagine-');
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    // xAI Grok image generation uses chat completions with image output
    const messages: any[] = [];

    if (payload.image_url) {
      messages.push({
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: payload.image_url } },
          { type: 'text', text: payload.prompt || 'Generate a variation of this image' },
        ],
      });
    } else {
      messages.push({
        role: 'user',
        content: payload.prompt || 'Generate an image',
      });
    }

    const response = await fetch(`${XAI_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.xai}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'grok-2-image',
        messages,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`xAI API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const outputs: string[] = [];

    for (const choice of data.choices || []) {
      if (choice.message?.content) {
        // Extract image URLs from response
        const urlMatch = choice.message.content.match(/https?:\/\/[^\s"']+\.(png|jpg|jpeg|webp)/gi);
        if (urlMatch) outputs.push(...urlMatch);
      }
    }

    return {
      providerJobId: uuidv4(),
      immediateResult: { outputs },
    };
  }

  async poll(_providerJobId: string): Promise<PollResult> {
    return { status: 'completed' };
  }
}
