import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { env, getConfiguredProviders } from './config/env.js';
import { initJobStore } from './jobs/store.js';
import { startPoller } from './jobs/poller.js';
import { generateRoutes } from './routes/generate.js';
import { pollRoutes } from './routes/poll.js';
import { uploadRoutes } from './routes/upload.js';
import { modelsRoutes } from './routes/models.js';
import { aiRoutes } from './routes/ai.js';
import { loraRoutes } from './routes/lora.js';
import { ttsRoutes } from './routes/tts.js';
import { stitchRoutes } from './routes/stitch.js';
import { videoRoutes } from './routes/video.js';
import { registerAdapter } from './providers/registry.js';
import { ensureUploadDir } from './storage/local.js';

const app = Fastify({ logger: true });

async function initProviders() {
  const configured = getConfiguredProviders();
  console.log(`[Providers] Configured: ${configured.join(', ') || 'none'}`);

  if (configured.includes('replicate')) {
    const { ReplicateAdapter } = await import('./providers/replicate/index.js');
    registerAdapter('replicate', new ReplicateAdapter());
    console.log('[Providers] Replicate adapter registered');
  }

  if (configured.includes('openai')) {
    const { OpenAIAdapter } = await import('./providers/openai/index.js');
    registerAdapter('openai', new OpenAIAdapter());
    console.log('[Providers] OpenAI adapter registered');
  }

  if (configured.includes('google')) {
    const { GoogleAdapter } = await import('./providers/google/index.js');
    registerAdapter('google', new GoogleAdapter());
    console.log('[Providers] Google adapter registered');
  }

  if (configured.includes('fal')) {
    const { FalAdapter } = await import('./providers/fal/index.js');
    registerAdapter('fal', new FalAdapter());
    console.log('[Providers] Fal.ai adapter registered');
  }

  if (configured.includes('stability')) {
    const { StabilityAdapter } = await import('./providers/stability/index.js');
    registerAdapter('stability', new StabilityAdapter());
    console.log('[Providers] Stability adapter registered');
  }

  if (configured.includes('kling')) {
    const { KlingAdapter } = await import('./providers/kling/index.js');
    registerAdapter('kling', new KlingAdapter());
    console.log('[Providers] Kling adapter registered');
  }

  if (configured.includes('minimax')) {
    const { MinimaxAdapter } = await import('./providers/minimax/index.js');
    registerAdapter('minimax', new MinimaxAdapter());
    console.log('[Providers] MiniMax adapter registered');
  }

  if (configured.includes('ideogram')) {
    const { IdeogramAdapter } = await import('./providers/ideogram/index.js');
    registerAdapter('ideogram', new IdeogramAdapter());
    console.log('[Providers] Ideogram adapter registered');
  }

  if (configured.includes('leonardo')) {
    const { LeonardoAdapter } = await import('./providers/leonardo/index.js');
    registerAdapter('leonardo', new LeonardoAdapter());
    console.log('[Providers] Leonardo adapter registered');
  }

  if (configured.includes('xai')) {
    const { XAIAdapter } = await import('./providers/xai/index.js');
    registerAdapter('xai', new XAIAdapter());
    console.log('[Providers] xAI adapter registered');
  }

  if (configured.includes('vidu')) {
    const { ViduAdapter } = await import('./providers/vidu/index.js');
    registerAdapter('vidu', new ViduAdapter());
    console.log('[Providers] Vidu adapter registered');
  }

  if (configured.includes('runway')) {
    const { RunwayAdapter } = await import('./providers/runway/index.js');
    registerAdapter('runway', new RunwayAdapter());
    console.log('[Providers] Runway adapter registered');
  }

  if (configured.includes('proxy')) {
    const { ProxyAdapter } = await import('./providers/proxy/index.js');
    registerAdapter('proxy', new ProxyAdapter());
    console.log('[Providers] Proxy adapter registered (GoAPI/Midjourney)');
  }

  if (configured.includes('afflunce')) {
    const { AfflunceAdapter } = await import('./providers/afflunce/index.js');
    registerAdapter('afflunce', new AfflunceAdapter());
    console.log('[Providers] Afflunce adapter registered (Seedance 2.0, DreamActor, Seedream)');
  }
}

async function start() {
  // CORS
  await app.register(cors, { origin: true });

  // Multipart file uploads (100MB limit)
  await app.register(multipart, { limits: { fileSize: 100 * 1024 * 1024 } });

  // Serve uploaded files
  ensureUploadDir();
  await app.register(fastifyStatic, {
    root: path.resolve(env.uploadDir),
    prefix: '/uploads/',
    decorateReply: false,
  });

  // Init SQLite job store
  initJobStore();

  // Init provider adapters
  await initProviders();

  // Register routes
  await app.register(generateRoutes);
  await app.register(pollRoutes);
  await app.register(uploadRoutes);
  await app.register(modelsRoutes);
  await app.register(aiRoutes);
  await app.register(loraRoutes);
  await app.register(ttsRoutes);
  await app.register(stitchRoutes);
  await app.register(videoRoutes);

  // Start background poller
  startPoller(3000);

  // Health check
  app.get('/health', async () => ({ status: 'ok', providers: getConfiguredProviders() }));

  // Start server
  await app.listen({ port: env.port, host: '0.0.0.0' });
  console.log(`\n🚀 Backend running on http://localhost:${env.port}`);
  console.log(`📁 Uploads served from ${path.resolve(env.uploadDir)}`);
  console.log(`🔌 Configured providers: ${getConfiguredProviders().join(', ') || 'none'}`);
  console.log(`\nAdd API keys to .env to enable providers.\n`);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
