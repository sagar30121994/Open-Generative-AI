import { FastifyInstance } from 'fastify';
import { getAvailableEndpoints, getAllEndpointMappings } from '../providers/registry.js';
import { getConfiguredProviders } from '../config/env.js';

export async function modelsRoutes(app: FastifyInstance) {
  app.get('/api/v1/models/available', async (_request, reply) => {
    const available = getAvailableEndpoints();
    const configured = getConfiguredProviders();
    const all = getAllEndpointMappings();

    return reply.send({
      configured_providers: configured,
      available_endpoints: available,
      total_endpoints: Object.keys(all).length,
      available_count: available.length,
      endpoints: Object.fromEntries(
        Object.entries(all).map(([endpoint, mapping]) => [
          endpoint,
          {
            provider: mapping.provider,
            tier: mapping.tier,
            available: configured.includes(mapping.provider),
          },
        ])
      ),
    });
  });
}
