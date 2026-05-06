import { ProviderAdapter } from '../base.js';
import { SubmitResult, PollResult } from '../../jobs/types.js';
import { env } from '../../config/env.js';
import { getEndpointMapping } from '../registry.js';
import crypto from 'crypto';

const KLING_BASE = 'https://api.klingai.com/v1';

export class KlingAdapter implements ProviderAdapter {
  name = 'kling';

  supports(endpoint: string): boolean {
    const mapping = getEndpointMapping(endpoint);
    return mapping?.provider === 'kling';
  }

  async submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult> {
    const isImage = endpoint.includes('text-to-image') || endpoint.includes('edit-image');
    const isI2V = endpoint.includes('image-to-video') || endpoint.includes('reference-to-video') || endpoint.includes('motion-control');

    let apiEndpoint: string;
    let body: Record<string, any>;

    if (isImage) {
      apiEndpoint = '/images/generations';
      body = this.buildImagePayload(endpoint, payload);
    } else if (isI2V) {
      apiEndpoint = '/videos/image2video';
      body = this.buildI2VPayload(endpoint, payload);
    } else {
      apiEndpoint = '/videos/text2video';
      body = this.buildT2VPayload(endpoint, payload);
    }

    const token = this.generateJWT();

    const response = await fetch(`${KLING_BASE}${apiEndpoint}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Kling API error: ${response.status} - ${text.slice(0, 200)}`);
    }

    const data = await response.json() as any;
    const taskId = data.data?.task_id || data.task_id;
    if (!taskId) throw new Error('No task_id in Kling response');

    return { providerJobId: `${isImage ? 'image' : 'video'}::${taskId}` };
  }

  async poll(providerJobId: string): Promise<PollResult> {
    const [type, taskId] = providerJobId.split('::');
    const apiEndpoint = type === 'image'
      ? `/images/generations/${taskId}`
      : `/videos/${taskId}`;

    const token = this.generateJWT();

    const response = await fetch(`${KLING_BASE}${apiEndpoint}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });

    if (!response.ok) {
      if (response.status >= 500) return { status: 'processing' };
      return { status: 'failed', error: `Kling poll error: ${response.status}` };
    }

    const data = await response.json() as any;
    const taskData = data.data || data;
    const status = taskData.task_status;

    if (status === 'succeed' || status === 'completed') {
      const outputs: string[] = [];
      if (taskData.task_result?.images) {
        outputs.push(...taskData.task_result.images.map((img: any) => img.url));
      }
      if (taskData.task_result?.videos) {
        outputs.push(...taskData.task_result.videos.map((vid: any) => vid.url));
      }
      if (outputs.length === 0 && taskData.task_result?.url) {
        outputs.push(taskData.task_result.url);
      }
      return { status: 'completed', outputs };
    }

    if (status === 'failed') {
      return { status: 'failed', error: taskData.task_status_msg || 'Kling generation failed' };
    }

    return { status: 'processing' };
  }

  private buildT2VPayload(endpoint: string, payload: Record<string, any>): Record<string, any> {
    const body: Record<string, any> = {
      prompt: payload.prompt || '',
      model_name: this.getKlingModel(endpoint),
    };
    if (payload.aspect_ratio) body.aspect_ratio = payload.aspect_ratio;
    if (payload.duration) body.duration = String(payload.duration);
    if (payload.mode) body.mode = payload.mode;
    return body;
  }

  private buildI2VPayload(endpoint: string, payload: Record<string, any>): Record<string, any> {
    const body: Record<string, any> = {
      model_name: this.getKlingModel(endpoint),
      image: payload.image_url,
    };
    if (payload.prompt) body.prompt = payload.prompt;
    if (payload.aspect_ratio) body.aspect_ratio = payload.aspect_ratio;
    if (payload.duration) body.duration = String(payload.duration);
    if (payload.mode) body.mode = payload.mode;
    return body;
  }

  private buildImagePayload(endpoint: string, payload: Record<string, any>): Record<string, any> {
    const body: Record<string, any> = {
      prompt: payload.prompt || '',
      model_name: this.getKlingModel(endpoint),
    };
    if (payload.aspect_ratio) body.aspect_ratio = payload.aspect_ratio;
    if (payload.image_url) body.image = payload.image_url;
    return body;
  }

  private getKlingModel(endpoint: string): string {
    const mapping = getEndpointMapping(endpoint);
    return mapping?.model || 'kling-v2-master';
  }

  private generateJWT(): string {
    // Kling uses JWT with HMAC-SHA256
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(JSON.stringify({
      iss: env.klingAccessKey,
      exp: now + 1800,
      nbf: now - 5,
      iat: now,
    })).toString('base64url');

    const signature = crypto
      .createHmac('sha256', env.klingSecretKey)
      .update(`${header}.${payload}`)
      .digest('base64url');

    return `${header}.${payload}.${signature}`;
  }
}
