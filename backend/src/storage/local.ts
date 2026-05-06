import fs from 'fs';
import path from 'path';
import { env } from '../config/env.js';

export function ensureUploadDir() {
  if (!fs.existsSync(env.uploadDir)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  }
}

export async function saveLocal(buffer: Buffer, filename: string): Promise<string> {
  ensureUploadDir();
  const filePath = path.join(env.uploadDir, filename);
  fs.writeFileSync(filePath, buffer);
  return `${env.uploadBaseUrl}/${filename}`;
}

export function getLocalPath(filename: string): string {
  return path.join(env.uploadDir, filename);
}
