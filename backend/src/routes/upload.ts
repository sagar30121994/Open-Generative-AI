import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { saveFile } from '../storage/index.js';

export async function uploadRoutes(app: FastifyInstance) {
  app.post('/api/v1/upload_file', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: 'No file uploaded' });
    }

    const ext = path.extname(data.filename) || '.bin';
    const filename = `${uuidv4()}${ext}`;
    const buffer = await data.toBuffer();

    try {
      const url = await saveFile(buffer, filename);
      return reply.send({ url, file_url: url, data: { url } });
    } catch (err: any) {
      return reply.status(500).send({ error: `File upload failed: ${err.message}` });
    }
  });
}
