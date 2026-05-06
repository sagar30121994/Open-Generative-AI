export type JobStatus = 'submitted' | 'processing' | 'completed' | 'failed';

export interface Job {
  id: string;
  provider: string;
  providerJobId: string;
  endpoint: string;
  status: JobStatus;
  outputs: string[] | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubmitResult {
  providerJobId: string;
  immediateResult?: { outputs: string[] };
}

export interface PollResult {
  status: 'processing' | 'completed' | 'failed';
  outputs?: string[];
  error?: string;
}
