// Placeholder for S3 storage implementation
// Install @aws-sdk/client-s3 when needed

export async function saveToS3(_buffer: Buffer, _filename: string): Promise<string> {
  throw new Error('S3 storage not yet implemented. Install @aws-sdk/client-s3 and configure S3 env vars.');
}
