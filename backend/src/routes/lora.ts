import { FastifyInstance } from 'fastify';

// Search Civitai for LoRA models
export async function loraRoutes(app: FastifyInstance) {

  // Search LoRAs on Civitai
  app.get<{ Querystring: { query?: string; type?: string; limit?: string } }>(
    '/api/v1/lora/search',
    async (request, reply) => {
      const { query = '', type = 'LORA', limit = '20' } = request.query;

      try {
        const params = new URLSearchParams({
          query,
          types: type,
          sort: 'Highest Rated',
          limit,
          nsfw: 'false',
        });

        const response = await fetch(`https://civitai.com/api/v1/models?${params}`);
        if (!response.ok) throw new Error(`Civitai API error: ${response.status}`);

        const data = await response.json() as any;
        const results = (data.items || []).map((item: any) => {
          const latestVersion = item.modelVersions?.[0];
          const preview = latestVersion?.images?.[0]?.url || '';
          const civitaiId = latestVersion?.id ? `civitai:${item.id}@${latestVersion.id}` : '';

          return {
            id: civitaiId,
            name: item.name,
            description: item.description?.replace(/<[^>]+>/g, '').slice(0, 150) || '',
            preview,
            type: item.type,
            baseModel: latestVersion?.baseModel || '',
            downloadCount: item.stats?.downloadCount || 0,
            rating: item.stats?.rating || 0,
            civitaiUrl: `https://civitai.com/models/${item.id}`,
            triggerWords: latestVersion?.trainedWords || [],
          };
        });

        return reply.send({ results });
      } catch (err: any) {
        return reply.status(500).send({ error: err.message });
      }
    }
  );

  // Get popular/featured LoRAs
  app.get('/api/v1/lora/featured', async (_request, reply) => {
    try {
      const response = await fetch(
        'https://civitai.com/api/v1/models?types=LORA&sort=Most Downloaded&limit=12&nsfw=false'
      );
      if (!response.ok) throw new Error(`Civitai error: ${response.status}`);

      const data = await response.json() as any;
      const results = (data.items || []).map((item: any) => {
        const v = item.modelVersions?.[0];
        return {
          id: v?.id ? `civitai:${item.id}@${v.id}` : '',
          name: item.name,
          preview: v?.images?.[0]?.url || '',
          baseModel: v?.baseModel || '',
          downloads: item.stats?.downloadCount || 0,
          triggerWords: v?.trainedWords || [],
        };
      });

      return reply.send({ results });
    } catch (err: any) {
      return reply.status(500).send({ error: err.message });
    }
  });
}
