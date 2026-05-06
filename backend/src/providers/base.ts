import { SubmitResult, PollResult } from '../jobs/types.js';

export interface ProviderAdapter {
  name: string;

  /** Submit a generation job. Returns provider-specific job ID. */
  submit(endpoint: string, payload: Record<string, any>): Promise<SubmitResult>;

  /** Poll for job result. Returns normalized status + outputs. */
  poll(providerJobId: string): Promise<PollResult>;

  /** Check if this provider supports the given endpoint slug. */
  supports(endpoint: string): boolean;
}
