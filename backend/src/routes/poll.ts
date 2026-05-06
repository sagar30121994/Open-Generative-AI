import { FastifyInstance } from 'fastify';
import { getJob } from '../jobs/store.js';

export async function pollRoutes(app: FastifyInstance) {
  app.get<{ Params: { requestId: string } }>(
    '/api/v1/predictions/:requestId/result',
    async (request, reply) => {
      const { requestId } = request.params;

      const job = getJob(requestId);
      if (!job) {
        return reply.status(404).send({ error: 'Job not found' });
      }

      const response: Record<string, any> = {
        request_id: job.id,
        status: job.status === 'completed' ? 'completed'
              : job.status === 'failed' ? 'failed'
              : 'processing',
      };

      if (job.outputs) {
        response.outputs = job.outputs;
        response.url = job.outputs[0];
      }

      if (job.error) {
        response.error = job.error;
      }

      return reply.send(response);
    }
  );
}
