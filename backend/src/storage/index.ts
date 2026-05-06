import { env } from '../config/env.js';
import { saveLocal, getLocalPath } from './local.js';

export async function saveFile(buffer: Buffer, filename: string): Promise<string> {
  if (env.storageProvider === 's3') {
    // TODO: S3 implementation
    throw new Error('S3 storage not yet implemented');
  }
  return saveLocal(buffer, filename);
}

export function getFilePath(filename: string): string {
  return getLocalPath(filename);
}
