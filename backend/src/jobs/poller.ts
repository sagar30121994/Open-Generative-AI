import { getProcessingJobs, updateJob } from './store.js';
import { getProviderForEndpoint } from '../providers/registry.js';

let pollerInterval: ReturnType<typeof setInterval> | null = null;

export function startPoller(intervalMs = 3000) {
  if (pollerInterval) return;

  pollerInterval = setInterval(async () => {
    const jobs = getProcessingJobs();
    for (const job of jobs) {
      if (!job.providerJobId) continue;

      try {
        const provider = getProviderForEndpoint(job.endpoint);
        if (!provider) {
          updateJob(job.id, { status: 'failed', error: 'Provider not found' });
          continue;
        }

        const result = await provider.poll(job.providerJobId);

        if (result.status === 'completed' && result.outputs) {
          updateJob(job.id, { status: 'completed', outputs: result.outputs });
        } else if (result.status === 'failed') {
          updateJob(job.id, { status: 'failed', error: result.error || 'Generation failed' });
        }
        // 'processing' → no update needed, keep polling
      } catch (err: any) {
        console.error(`[Poller] Error polling job ${job.id}:`, err.message);
      }
    }
  }, intervalMs);

  console.log(`[Poller] Started with ${intervalMs}ms interval`);
}

export function stopPoller() {
  if (pollerInterval) {
    clearInterval(pollerInterval);
    pollerInterval = null;
    console.log('[Poller] Stopped');
  }
}
