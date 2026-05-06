#!/usr/bin/env node
/**
 * Open Generative AI Studio — MCP Server
 *
 * Lets Claude (Desktop / Code / any MCP client) drive the entire studio:
 *   - List available models
 *   - Run AI directors (drama / story / product / comic) → get scenes JSON
 *   - Generate images, videos, lipsync, voiceovers via any of the 134 live endpoints
 *   - Stitch multi-format final cuts (16:9 / 9:16 / 1:1 / 4:5)
 *
 * Requires the Fastify backend running on $BACKEND_URL (default http://localhost:4000).
 *
 * Run with stdio transport:
 *   node dist/mcp/server.js
 *
 * Add to Claude Desktop config:
 *   "open-genai-studio": {
 *     "command": "node",
 *     "args": ["/abs/path/to/backend/dist/mcp/server.js"],
 *     "env": { "BACKEND_URL": "http://localhost:4000" }
 *   }
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import {
  backendHealth,
  listAvailableModels,
  submitGeneration,
  getJob,
  waitForJob,
  callDramaDirector,
  callStoryDirector,
  callProductDirector,
  callComicDirector,
  enhancePrompt,
  listVoices,
  generateVoiceover,
  submitStitch,
  uploadFromUrl,
} from './client.js';

const server = new Server(
  {
    name: 'open-genai-studio',
    version: '0.1.0',
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

// ── Tool definitions ──────────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'health',
    description: 'Check backend health and list configured providers (Afflunce, Google, Replicate, Fal, OpenAI, etc.)',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_models',
    description:
      'List all available generation endpoints (~134 live across 13 providers). Returns endpoint id, provider, kind (image/video/audio/etc.), and tier. Use this to discover model names for the `generate` tool.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          description: 'Optional filter: "image" | "video" | "i2v" | "i2i" | "lipsync" | "audio"',
        },
      },
    },
  },
  {
    name: 'generate',
    description:
      'Submit a generation request to ANY live endpoint and (by default) wait for completion. Returns output URLs.\n\nCommon endpoints:\n  - "afflunce-seedream-5"      → 2K image (T2I)\n  - "afflunce-seedance-2-pro"  → I2V video, 1080p, 4-15s, native audio\n  - "afflunce-seedance-2-fast" → cheaper/faster I2V\n  - "afflunce-dreamactor"      → lipsync (face image + driving video)\n  - "nano-banana"              → Gemini 2.5 Flash Image (T2I + multi-image consistency)\n  - "imagen-4-ultra"           → Google Imagen 4 Ultra\n  - "veo-3-1-fast"             → Google Veo 3.1\n  - "flux-pro-1-1"             → Black Forest Flux Pro 1.1\n  - "kling-v2-master"          → Kling 2.0 video\n\nPayload schema depends on endpoint. Typical:\n  - Image (T2I): { prompt, aspect_ratio, num_outputs, ... }\n  - I2V:        { image_url, prompt, duration, resolution }\n  - Lipsync:    { image_url, video_url } or { face_image_url, driving_video_url }\n  - Reference image must be a **public URL** (e.g. an /uploads URL from this backend, or an Afflunce S3 URL).\n\nUse `upload_url` to convert any URL into a public /uploads URL the providers can fetch.',
    inputSchema: {
      type: 'object',
      properties: {
        endpoint: { type: 'string', description: 'Endpoint id from list_models, e.g. "afflunce-seedance-2-pro"' },
        payload: { type: 'object', description: 'Endpoint-specific payload (prompt, image_url, duration, etc.)' },
        wait: { type: 'boolean', description: 'Block until job completes (default true)', default: true },
        timeoutMs: { type: 'number', description: 'Max wait time in ms (default 1200000 = 20min)' },
      },
      required: ['endpoint', 'payload'],
    },
  },
  {
    name: 'job_status',
    description: 'Check the status of a previously submitted job by request_id.',
    inputSchema: {
      type: 'object',
      properties: {
        request_id: { type: 'string' },
      },
      required: ['request_id'],
    },
  },
  {
    name: 'wait_for_job',
    description: 'Block until a job completes (or fails). Useful when you submitted with wait=false.',
    inputSchema: {
      type: 'object',
      properties: {
        request_id: { type: 'string' },
        timeoutMs: { type: 'number', default: 1200000 },
      },
      required: ['request_id'],
    },
  },
  {
    name: 'drama_director',
    description:
      'AI Director for Drama use case. Takes a raw script + genre, returns a structured payload with characters (name, age, description) and scenes (description, characters[], camera, mood, lighting, time-of-day, duration, transitionOut, dialogue). Powered by Gemini 2.5 Flash JSON mode.',
    inputSchema: {
      type: 'object',
      properties: {
        script: { type: 'string', description: 'Raw script or story text (any length)' },
        genre: { type: 'string', description: 'e.g. "noir thriller", "romance", "sci-fi"' },
      },
      required: ['script'],
    },
  },
  {
    name: 'story_director',
    description: 'AI Director for storyboard use case. Returns scenes formatted for image generation (CHARACTER + STYLE + SCENE blocks).',
    inputSchema: {
      type: 'object',
      properties: {
        script: { type: 'string' },
        genre: { type: 'string' },
        style: { type: 'string' },
      },
      required: ['script'],
    },
  },
  {
    name: 'product_director',
    description: 'AI Director for product ad commercials. Returns shot list with archetype, camera, lighting, mood, duration, transitions.',
    inputSchema: {
      type: 'object',
      properties: {
        productName: { type: 'string' },
        productDescription: { type: 'string' },
        brand: { type: 'object', description: 'Brand info: name, tagline, tone, audience, usps[], cta, etc.' },
        targetDuration: { type: 'number', default: 30 },
        usps: { type: 'array', items: { type: 'string' } },
      },
      required: ['productName', 'productDescription'],
    },
  },
  {
    name: 'comic_director',
    description: 'AI Director for comics/manga. Returns page-by-page panel layouts with characters and dialogue.',
    inputSchema: {
      type: 'object',
      properties: {
        story: { type: 'string' },
        pageCount: { type: 'number', default: 6 },
        genre: { type: 'string' },
        artStyle: { type: 'string' },
      },
      required: ['story'],
    },
  },
  {
    name: 'enhance_prompt',
    description: 'Take a basic user prompt and enhance it with cinematic / visual detail for better generation quality.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string' },
        type: { type: 'string', description: 'e.g. "image" | "video" | "character"' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'list_voices',
    description: 'List available TTS voices across providers (Google, ElevenLabs).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'generate_voiceover',
    description: 'Generate a voiceover MP3 from text. Returns { url }.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        voice: { type: 'string', description: 'e.g. "en-US-Studio-O" (Google) or ElevenLabs voice id' },
        provider: { type: 'string', enum: ['google', 'elevenlabs'], default: 'google' },
        speed: { type: 'number', default: 1.0 },
      },
      required: ['text'],
    },
  },
  {
    name: 'upload_url',
    description:
      'Download a remote URL and re-host it on the local backend (returns a public /uploads URL that any provider can fetch). Required when you have an external URL that providers cannot reach directly.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
      },
      required: ['url'],
    },
  },
  {
    name: 'stitch_episode',
    description:
      'Render a final cut from a list of video clips with optional voiceover, music, color grade, title/end cards, and multi-format export (16:9 / 9:16 / 1:1 / 4:5). Blocks until rendered. Returns map of format → URL.',
    inputSchema: {
      type: 'object',
      properties: {
        clips: {
          type: 'array',
          description: 'Ordered list of clips to stitch',
          items: {
            type: 'object',
            properties: {
              url: { type: 'string' },
              duration: { type: 'number' },
              transitionOut: { type: 'string' },
            },
            required: ['url'],
          },
        },
        formats: {
          type: 'array',
          items: { type: 'string', enum: ['16:9', '9:16', '1:1', '4:5'] },
          default: ['16:9'],
        },
        colorGrade: { type: 'string', enum: ['', 'tech', 'luxury', 'minimal', 'outdoor', 'moody', 'vibrant'] },
        voiceoverUrl: { type: 'string' },
        musicUrl: { type: 'string' },
        musicVolume: { type: 'number', default: 0.25 },
        voiceoverVolume: { type: 'number', default: 1.0 },
        titleCard: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            subtitle: { type: 'string' },
            durationMs: { type: 'number', default: 1800 },
          },
        },
        endCard: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            subtitle: { type: 'string' },
            durationMs: { type: 'number', default: 2200 },
          },
        },
      },
      required: ['clips'],
    },
  },
];

// ── Tool registration ─────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;
  try {
    const result = await callTool(name, args || {});
    return {
      content: [
        {
          type: 'text',
          text: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (e: any) {
    return {
      isError: true,
      content: [{ type: 'text', text: `Error in ${name}: ${e?.message || String(e)}` }],
    };
  }
});

async function callTool(name: string, args: Record<string, any>): Promise<any> {
  switch (name) {
    case 'health':
      return backendHealth();

    case 'list_models': {
      const data = await listAvailableModels();
      if (!args.kind) return data;
      // Filter by kind
      const filter = String(args.kind).toLowerCase();
      const filtered = (data?.models || data?.endpoints || []).filter(
        (m: any) => (m.kind || m.type || '').toLowerCase().includes(filter)
      );
      return { models: filtered, total: filtered.length };
    }

    case 'generate': {
      const { endpoint, payload, wait = true, timeoutMs } = args;
      const job = await submitGeneration(endpoint, payload);
      if (job.status === 'completed' || job.status === 'succeeded') return job;
      if (!wait) return job;
      return waitForJob(job.request_id, { timeoutMs });
    }

    case 'job_status':
      return getJob(args.request_id);

    case 'wait_for_job':
      return waitForJob(args.request_id, { timeoutMs: args.timeoutMs });

    case 'drama_director':
      return callDramaDirector(args.script, args.genre);

    case 'story_director':
      return callStoryDirector(args.script, args.genre, args.style);

    case 'product_director':
      return callProductDirector(args);

    case 'comic_director':
      return callComicDirector(args);

    case 'enhance_prompt':
      return enhancePrompt(args.prompt, args.type);

    case 'list_voices':
      return listVoices();

    case 'generate_voiceover':
      return generateVoiceover(args as any);

    case 'upload_url':
      return uploadFromUrl(args.url);

    case 'stitch_episode': {
      const job = await submitStitch(args);
      if (job.status === 'completed' || job.status === 'succeeded') {
        return formatStitchOutputs(job, args.formats);
      }
      const final = await waitForJob(job.request_id, { timeoutMs: 30 * 60 * 1000 });
      return formatStitchOutputs(final, args.formats);
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function formatStitchOutputs(job: any, formats?: string[]): any {
  const arr: string[] = job.outputs || [];
  const fmts: string[] = formats?.length ? formats : ['16:9'];
  const map: Record<string, string> = {};
  fmts.forEach((f, i) => { if (arr[i]) map[f] = arr[i]; });
  return { request_id: job.request_id, status: job.status, outputs: map, raw: arr };
}

// ── Resources (read-only views) ───────────────────────────────────────────────

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: 'studio://models',
      name: 'Available Models',
      description: 'Full list of generation endpoints across all providers',
      mimeType: 'application/json',
    },
    {
      uri: 'studio://health',
      name: 'Backend Health',
      description: 'Status + configured providers',
      mimeType: 'application/json',
    },
    {
      uri: 'studio://voices',
      name: 'TTS Voices',
      description: 'All available text-to-speech voices',
      mimeType: 'application/json',
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
  const { uri } = req.params;
  let data: any;
  switch (uri) {
    case 'studio://models':  data = await listAvailableModels(); break;
    case 'studio://health':  data = await backendHealth();       break;
    case 'studio://voices':  data = await listVoices();          break;
    default: throw new Error(`Unknown resource: ${uri}`);
  }
  return {
    contents: [
      { uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) },
    ],
  };
});

// ── Boot ─────────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Stderr only (stdout is reserved for MCP protocol)
  console.error('[open-genai-studio MCP] connected via stdio');
  console.error(`[open-genai-studio MCP] backend = ${process.env.BACKEND_URL || 'http://localhost:4000'}`);
}

main().catch((err) => {
  console.error('[open-genai-studio MCP] fatal:', err);
  process.exit(1);
});
