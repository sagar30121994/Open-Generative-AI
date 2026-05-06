// Tiny HTTP client used by the MCP server to talk to the running Fastify backend.
// Defaults to http://localhost:4000 — override with BACKEND_URL env var.

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';

export interface JobResult {
  request_id: string;
  status: 'processing' | 'completed' | 'succeeded' | 'failed' | 'error';
  outputs?: string[];
  url?: string;
  error?: string;
}

async function http<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BACKEND_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let data: any;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    const msg = data?.error || data?.raw || res.statusText;
    throw new Error(`HTTP ${res.status} ${path}: ${typeof msg === 'string' ? msg.slice(0, 300) : JSON.stringify(msg).slice(0, 300)}`);
  }
  return data as T;
}

export async function backendHealth(): Promise<{ status: string; providers: string[] }> {
  return http('/health');
}

export async function listAvailableModels(): Promise<any> {
  return http('/api/v1/models/available');
}

export async function getJob(requestId: string): Promise<JobResult> {
  return http(`/api/v1/predictions/${requestId}/result`);
}

export async function submitGeneration(endpoint: string, payload: Record<string, any>): Promise<JobResult> {
  return http(`/api/v1/${endpoint}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function callDramaDirector(script: string, genre?: string): Promise<any> {
  return http('/api/v1/ai/drama-director', {
    method: 'POST',
    body: JSON.stringify({ script, genre }),
  });
}

export async function callStoryDirector(script: string, genre?: string, style?: string): Promise<any> {
  return http('/api/v1/ai/story-director', {
    method: 'POST',
    body: JSON.stringify({ script, genre, style }),
  });
}

export async function callProductDirector(args: any): Promise<any> {
  return http('/api/v1/ai/product-director', {
    method: 'POST',
    body: JSON.stringify(args),
  });
}

export async function callComicDirector(args: any): Promise<any> {
  return http('/api/v1/ai/comic-director', {
    method: 'POST',
    body: JSON.stringify(args),
  });
}

export async function enhancePrompt(prompt: string, type?: string): Promise<{ enhanced: string }> {
  return http('/api/v1/ai/enhance-prompt', {
    method: 'POST',
    body: JSON.stringify({ prompt, type }),
  });
}

export async function listVoices(): Promise<any> {
  return http('/api/v1/tts/voices');
}

export async function generateVoiceover(args: { text: string; voice?: string; provider?: string; speed?: number }): Promise<any> {
  return http('/api/v1/tts/generate', {
    method: 'POST',
    body: JSON.stringify(args),
  });
}

export async function submitStitch(payload: any): Promise<JobResult> {
  return http('/api/v1/stitch/commercial', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadFromUrl(url: string): Promise<{ url: string }> {
  // Backend accepts multipart; for URL-based, easiest is to fetch and re-upload
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Failed to fetch ${url}: ${r.status}`);
  const blob = await r.blob();
  const fd = new FormData();
  fd.append('file', blob, url.split('/').pop()?.split('?')[0] || 'upload.bin');
  const res = await fetch(`${BACKEND_URL}/api/v1/upload_file`, { method: 'POST', body: fd });
  const data = await res.json() as any;
  if (!res.ok) throw new Error(`Upload failed: ${res.status} - ${JSON.stringify(data).slice(0, 200)}`);
  return data;
}

/**
 * Poll a job until it terminates (completed / failed / succeeded).
 * Returns the final JobResult.
 */
export async function waitForJob(requestId: string, opts: { timeoutMs?: number; intervalMs?: number } = {}): Promise<JobResult> {
  const timeoutMs = opts.timeoutMs ?? 20 * 60 * 1000; // 20min default
  const intervalMs = opts.intervalMs ?? 2000;
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    try {
      const job = await getJob(requestId);
      const status = (job.status || '').toLowerCase();
      if (status === 'completed' || status === 'succeeded') return job;
      if (status === 'failed' || status === 'error') {
        throw new Error(job.error || `Job ${requestId} failed`);
      }
    } catch (e: any) {
      // If 404 / transient, keep polling unless we're near timeout
      if (Date.now() - start > timeoutMs - intervalMs * 2) throw e;
    }
    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`Job ${requestId} timed out after ${timeoutMs}ms`);
}
