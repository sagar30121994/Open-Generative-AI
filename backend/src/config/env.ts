import 'dotenv/config';

export const env = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  uploadBaseUrl: process.env.UPLOAD_BASE_URL || 'http://localhost:3001/uploads',
  storageProvider: process.env.STORAGE_PROVIDER || 'local',

  // Provider API Keys
  openai: process.env.OPENAI_API_KEY || '',
  google: process.env.GOOGLE_API_KEY || '',
  replicate: process.env.REPLICATE_API_TOKEN || '',
  fal: process.env.FAL_KEY || '',
  stability: process.env.STABILITY_API_KEY || '',
  klingAccessKey: process.env.KLING_ACCESS_KEY || '',
  klingSecretKey: process.env.KLING_SECRET_KEY || '',
  minimax: process.env.MINIMAX_API_KEY || '',
  minimaxGroupId: process.env.MINIMAX_GROUP_ID || '',
  ideogram: process.env.IDEOGRAM_API_KEY || '',
  leonardo: process.env.LEONARDO_API_KEY || '',
  xai: process.env.XAI_API_KEY || '',
  vidu: process.env.VIDU_API_KEY || '',
  runway: process.env.RUNWAY_API_KEY || '',
  goapi: process.env.GOAPI_KEY || '',
  afflunce: process.env.AFFLUNCE_API_KEY || '',

  // S3
  s3Bucket: process.env.S3_BUCKET || '',
  s3Region: process.env.S3_REGION || '',
  s3AccessKey: process.env.S3_ACCESS_KEY || '',
  s3SecretKey: process.env.S3_SECRET_KEY || '',
};

export function getConfiguredProviders(): string[] {
  const providers: string[] = [];
  if (env.openai) providers.push('openai');
  if (env.google) providers.push('google');
  if (env.replicate) providers.push('replicate');
  if (env.fal) providers.push('fal');
  if (env.stability) providers.push('stability');
  if (env.klingAccessKey && env.klingSecretKey) providers.push('kling');
  if (env.minimax) providers.push('minimax');
  if (env.ideogram) providers.push('ideogram');
  if (env.leonardo) providers.push('leonardo');
  if (env.xai) providers.push('xai');
  if (env.vidu) providers.push('vidu');
  if (env.runway) providers.push('runway');
  if (env.goapi) providers.push('proxy');
  if (env.afflunce) providers.push('afflunce');
  return providers;
}
