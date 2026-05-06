import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { Job, JobStatus } from './types.js';

const DB_PATH = path.join(process.cwd(), 'data', 'jobs.db');

let db: Database.Database;

export function initJobStore() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      provider_job_id TEXT NOT NULL DEFAULT '',
      endpoint TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted',
      outputs TEXT,
      error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status)`);
}

export function createJob(id: string, provider: string, endpoint: string): Job {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO jobs (id, provider, endpoint, status, created_at, updated_at)
    VALUES (?, ?, ?, 'submitted', ?, ?)
  `).run(id, provider, endpoint, now, now);

  return {
    id, provider, providerJobId: '', endpoint,
    status: 'submitted', outputs: null, error: null,
    createdAt: now, updatedAt: now,
  };
}

export function updateJob(id: string, updates: {
  providerJobId?: string;
  status?: JobStatus;
  outputs?: string[];
  error?: string;
}) {
  const sets: string[] = [];
  const values: any[] = [];

  if (updates.providerJobId !== undefined) {
    sets.push('provider_job_id = ?');
    values.push(updates.providerJobId);
  }
  if (updates.status !== undefined) {
    sets.push('status = ?');
    values.push(updates.status);
  }
  if (updates.outputs !== undefined) {
    sets.push('outputs = ?');
    values.push(JSON.stringify(updates.outputs));
  }
  if (updates.error !== undefined) {
    sets.push('error = ?');
    values.push(updates.error);
  }

  sets.push("updated_at = datetime('now')");
  values.push(id);

  db.prepare(`UPDATE jobs SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

export function getJob(id: string): Job | null {
  const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as any;
  if (!row) return null;
  return {
    id: row.id,
    provider: row.provider,
    providerJobId: row.provider_job_id,
    endpoint: row.endpoint,
    status: row.status as JobStatus,
    outputs: row.outputs ? JSON.parse(row.outputs) : null,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getProcessingJobs(): Job[] {
  const rows = db.prepare("SELECT * FROM jobs WHERE status IN ('submitted', 'processing')").all() as any[];
  return rows.map(row => ({
    id: row.id,
    provider: row.provider,
    providerJobId: row.provider_job_id,
    endpoint: row.endpoint,
    status: row.status as JobStatus,
    outputs: row.outputs ? JSON.parse(row.outputs) : null,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}
