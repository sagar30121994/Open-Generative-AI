import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { createJob, updateJob } from '../jobs/store.js';
import { getProviderForEndpoint, getEndpointMapping, getProviderModelForEndpoint } from '../providers/registry.js';

export async function generateRoutes(app: FastifyInstance) {
  app.post<{ Params: { endpoint: string }; Body: Record<string, any> }>(
    '/api/v1/:endpoint',
    async (request, reply) => {
      const { endpoint } = request.params;
      const payload = request.body || {};

      const mapping = getEndpointMapping(endpoint);
      if (!mapping) {
        return reply.status(404).send({ error: `Unknown endpoint: ${endpoint}` });
      }

      if (mapping.tier === 3 || mapping.provider === 'unavailable') {
        return reply.status(501).send({
          error: `Model "${endpoint}" is not available with direct provider integration. It was previously available through the Muapi aggregator.`,
        });
      }

      const provider = getProviderForEndpoint(endpoint);
      if (!provider) {
        return reply.status(503).send({
          error: `Provider "${mapping.provider}" is not configured. Add the API key to .env file.`,
        });
      }

      const jobId = uuidv4();
      const job = createJob(jobId, mapping.provider, endpoint);

      try {
        const result = await provider.submit(endpoint, {
          ...payload,
          _providerModel: getProviderModelForEndpoint(endpoint),
        });

        if (result.immediateResult) {
          updateJob(jobId, {
            providerJobId: result.providerJobId,
            status: 'completed',
            outputs: result.immediateResult.outputs,
          });

          return reply.send({
            request_id: jobId,
            status: 'completed',
            outputs: result.immediateResult.outputs,
            url: result.immediateResult.outputs[0],
          });
        }

        updateJob(jobId, {
          providerJobId: result.providerJobId,
          status: 'processing',
        });

        return reply.send({
          request_id: jobId,
          status: 'processing',
        });
      } catch (err: any) {
        updateJob(jobId, {
          status: 'failed',
          error: err.message,
        });

        return reply.status(500).send({
          request_id: jobId,
          error: err.message,
        });
      }
    }
  );
}
