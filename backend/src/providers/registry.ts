import { ProviderAdapter } from './base.js';
import { env, getConfiguredProviders } from '../config/env.js';

// Provider adapters - imported lazily when configured
const adapters: Map<string, ProviderAdapter> = new Map();

// Endpoint → { provider name, provider-specific model ID }
export interface EndpointMapping {
  provider: string;
  model: string;
  tier: 1 | 2 | 3;
}

// Master endpoint → provider mapping
// This maps every frontend endpoint slug to the provider that handles it
const ENDPOINT_MAP: Record<string, EndpointMapping> = {
  // ==================== AFFLUNCE.AI ====================
  // High-quality unified API: Seedance 2.0 Pro/Fast, Seedance 1.5 Pro (with audio), DreamActor face-replace, Seedream 5.0 image
  'afflunce-seedance-2-pro':     { provider: 'afflunce', model: 'dreamina-seedance-2-0-260128', tier: 1 },
  'afflunce-seedance-2-fast':    { provider: 'afflunce', model: 'dreamina-seedance-2-0-fast-260128', tier: 1 },
  'afflunce-seedance-1-5-pro':   { provider: 'afflunce', model: 'seedance-1-5-pro-251215', tier: 1 },
  'afflunce-dreamactor':         { provider: 'afflunce', model: 'dreamactor-m2-0', tier: 1 },
  'afflunce-seedream-5':         { provider: 'afflunce', model: 'seedream-5-0-260128', tier: 1 },

  // ==================== REPLICATE ====================
  // Flux (Black Forest Labs)
  'flux-dev-image':              { provider: 'replicate', model: 'black-forest-labs/flux-dev', tier: 1 },
  'flux-schnell-image':          { provider: 'replicate', model: 'black-forest-labs/flux-schnell', tier: 1 },
  'flux-2-dev':                  { provider: 'replicate', model: 'black-forest-labs/flux-dev', tier: 1 },
  'flux-2-flex':                 { provider: 'replicate', model: 'black-forest-labs/flux-dev', tier: 1 },
  'flux-2-klein-4b':             { provider: 'replicate', model: 'black-forest-labs/flux-schnell', tier: 1 },
  'flux-2-klein-9b':             { provider: 'replicate', model: 'black-forest-labs/flux-schnell', tier: 1 },
  'flux-2-pro':                  { provider: 'replicate', model: 'black-forest-labs/flux-pro', tier: 1 },
  'flux-dev-lora':               { provider: 'replicate', model: 'lucataco/flux-dev-lora', tier: 1 },
  'flux-kontext-dev-t2i':        { provider: 'fal', model: 'fal-ai/flux-kontext/dev/text-to-image', tier: 1 },
  'flux-kontext-pro-t2i':        { provider: 'fal', model: 'fal-ai/flux-kontext/pro/text-to-image', tier: 1 },
  'flux-kontext-max-t2i':        { provider: 'fal', model: 'fal-ai/flux-kontext/max/text-to-image', tier: 1 },
  'flux-kontext-dev-i2i':        { provider: 'fal', model: 'fal-ai/flux-kontext/dev', tier: 1 },
  'flux-kontext-pro-i2i':        { provider: 'fal', model: 'fal-ai/flux-kontext/pro', tier: 1 },
  'flux-kontext-max-i2i':        { provider: 'fal', model: 'fal-ai/flux-kontext/max', tier: 1 },
  'flux-redux':                  { provider: 'replicate', model: 'black-forest-labs/flux-redux-dev', tier: 1 },
  'flux-pulid':                  { provider: 'replicate', model: 'zsxkib/flux-pulid', tier: 1 },

  // Wan (Alibaba) via Replicate/Fal
  'wan2.1-text-to-image':        { provider: 'replicate', model: 'wan-ai/wan2.1-t2i-14b', tier: 1 },
  'wan2.5-text-to-image':        { provider: 'fal', model: 'fal-ai/wan2.5/text-to-image', tier: 1 },
  'wan2.6-text-to-image':        { provider: 'fal', model: 'fal-ai/wan2.6/text-to-image', tier: 1 },
  'wan2.1-text-to-video':        { provider: 'replicate', model: 'wan-ai/wan2.1-t2v-14b', tier: 1 },
  'wan2.2-text-to-video':        { provider: 'fal', model: 'fal-ai/wan2.2/text-to-video', tier: 1 },
  'wan2.5-text-to-video':        { provider: 'fal', model: 'fal-ai/wan2.5/text-to-video', tier: 1 },
  'wan2.6-text-to-video':        { provider: 'fal', model: 'fal-ai/wan2.6/text-to-video', tier: 1 },
  'wan2.1-image-to-video':       { provider: 'replicate', model: 'wan-ai/wan2.1-i2v-14b-720p', tier: 1 },
  'wan2.2-image-to-video':       { provider: 'fal', model: 'fal-ai/wan2.2/image-to-video', tier: 1 },
  'wan2.5-image-to-video':       { provider: 'fal', model: 'fal-ai/wan2.5/image-to-video', tier: 1 },
  'wan2.5-image-to-video-fast':  { provider: 'fal', model: 'fal-ai/wan2.5/image-to-video/turbo', tier: 1 },
  'wan2.6-image-to-video':       { provider: 'fal', model: 'fal-ai/wan2.6/image-to-video', tier: 1 },
  'wan2.5-image-edit':           { provider: 'fal', model: 'fal-ai/wan2.5/image-edit', tier: 1 },
  'wan2.6-image-edit':           { provider: 'fal', model: 'fal-ai/wan2.6/image-edit', tier: 1 },
  'wan2.2-speech-to-video':      { provider: 'fal', model: 'fal-ai/wan2.2/speech-to-video', tier: 1 },
  'wan2.2-5b-fast-t2v':          { provider: 'fal', model: 'fal-ai/wan2.2/v5b-fast', tier: 1 },
  'wan2.2-spicy-image-to-video': { provider: 'fal', model: 'fal-ai/wan2.2/image-to-video', tier: 1 },

  // LTX via Replicate/Fal
  'ltx-2-pro-text-to-video':     { provider: 'fal', model: 'fal-ai/ltx-video/v2-pro', tier: 1 },
  'ltx-2-fast-text-to-video':    { provider: 'fal', model: 'fal-ai/ltx-video/v2-fast', tier: 1 },
  'ltx-2-19b-text-to-video':     { provider: 'fal', model: 'fal-ai/ltx-video/v2-19b', tier: 1 },
  'ltx-2-pro-image-to-video':    { provider: 'fal', model: 'fal-ai/ltx-video/v2-pro/image-to-video', tier: 1 },
  'ltx-2-fast-image-to-video':   { provider: 'fal', model: 'fal-ai/ltx-video/v2-fast/image-to-video', tier: 1 },
  'ltx-2-19b-image-to-video':    { provider: 'fal', model: 'fal-ai/ltx-video/v2-19b/image-to-video', tier: 1 },
  'ltx-2-19b-lipsync':           { provider: 'fal', model: 'fal-ai/ltx-video/v2-19b/lipsync', tier: 1 },
  'ltx-2.3-lipsync':             { provider: 'fal', model: 'fal-ai/ltx-video/v2.3/lipsync', tier: 1 },

  // HiDream via Replicate
  'hidream-i1-fast':             { provider: 'replicate', model: 'hidream-ai/hidream-i1-fast', tier: 1 },
  'hidream-i1-dev':              { provider: 'replicate', model: 'hidream-ai/hidream-i1-dev', tier: 1 },
  'hidream-i1-full':             { provider: 'replicate', model: 'hidream-ai/hidream-i1-full', tier: 1 },

  // Chroma via Replicate
  'chroma-image':                { provider: 'replicate', model: 'lodestone-rock/chroma', tier: 1 },

  // SDXL via Stability
  'sdxl-image':                  { provider: 'stability', model: 'stable-diffusion-xl-1024-v1-0', tier: 1 },

  // LatentSync via Replicate
  'latentsync-video':            { provider: 'replicate', model: 'lucataco/latentsync', tier: 1 },

  // ==================== OPENAI ====================
  'gpt4o-text-to-image':         { provider: 'openai', model: 'gpt-image-1', tier: 1 },
  'gpt4o-image-to-image':        { provider: 'openai', model: 'gpt-image-1', tier: 1 },
  'gpt4o-edit':                  { provider: 'openai', model: 'gpt-image-1', tier: 1 },
  'gpt-image-1.5':               { provider: 'openai', model: 'gpt-image-1', tier: 1 },
  'gpt-image-1.5-edit':          { provider: 'openai', model: 'gpt-image-1', tier: 1 },
  'openai-sora':                 { provider: 'openai', model: 'sora', tier: 1 },
  'openai-sora-2-text-to-video': { provider: 'openai', model: 'sora', tier: 1 },
  'openai-sora-2-pro-text-to-video': { provider: 'openai', model: 'sora', tier: 1 },
  'openai-sora-2-image-to-video': { provider: 'openai', model: 'sora', tier: 1 },
  'openai-sora-2-pro-image-to-video': { provider: 'openai', model: 'sora', tier: 1 },

  // ==================== GOOGLE ====================
  'google-imagen4':              { provider: 'google', model: 'imagen-4.0-generate-preview-05-20', tier: 1 },
  'google-imagen4-fast':         { provider: 'google', model: 'imagen-4.0-flash-preview-05-20', tier: 1 },
  'google-imagen4-ultra':        { provider: 'google', model: 'imagen-4.0-ultra-preview-05-20', tier: 1 },
  'veo3-text-to-video':          { provider: 'google', model: 'veo-3.0-generate-preview', tier: 1 },
  'veo3-fast-text-to-video':     { provider: 'google', model: 'veo-3.0-fast-generate-preview', tier: 1 },
  'veo3.1-text-to-video':        { provider: 'google', model: 'veo-3.1-generate-preview', tier: 1 },
  'veo3.1-lite-text-to-video':   { provider: 'google', model: 'veo-3.1-lite-generate-preview', tier: 1 },
  'veo3.1-fast-text-to-video':   { provider: 'google', model: 'veo-3.1-fast-generate-preview', tier: 1 },
  'veo3-image-to-video':         { provider: 'google', model: 'veo-3.0-generate-preview', tier: 1 },
  'veo3-fast-image-to-video':    { provider: 'google', model: 'veo-3.0-fast-generate-preview', tier: 1 },
  'veo3.1-image-to-video':       { provider: 'google', model: 'veo-3.1-generate-preview', tier: 1 },
  'veo3.1-lite-image-to-video':  { provider: 'google', model: 'veo-3.1-lite-generate-preview', tier: 1 },
  'veo3.1-fast-image-to-video':  { provider: 'google', model: 'veo-3.1-fast-generate-preview', tier: 1 },
  'veo3.1-reference-to-video':   { provider: 'google', model: 'veo-3.1-generate-preview', tier: 1 },

  // ==================== FAL.AI (Seedance / ByteDance) ====================
  'seedance-lite-t2v':           { provider: 'fal', model: 'fal-ai/seedance/lite/text-to-video', tier: 1 },
  'seedance-pro-t2v':            { provider: 'fal', model: 'fal-ai/seedance/pro/text-to-video', tier: 1 },
  'seedance-pro-t2v-fast':       { provider: 'fal', model: 'fal-ai/seedance/pro/text-to-video/fast', tier: 1 },
  'seedance-v1.5-pro-t2v':       { provider: 'fal', model: 'fal-ai/seedance/v1.5-pro/text-to-video', tier: 1 },
  'seedance-v1.5-pro-t2v-fast':  { provider: 'fal', model: 'fal-ai/seedance/v1.5-pro/text-to-video/fast', tier: 1 },
  'seedance-v2.0-t2v':           { provider: 'fal', model: 'fal-ai/seedance/v2.0/text-to-video', tier: 1 },
  'seedance-v2.0-extend':        { provider: 'fal', model: 'fal-ai/seedance/v2.0/extend', tier: 1 },
  'seedance-lite-i2v':           { provider: 'fal', model: 'fal-ai/seedance/lite/image-to-video', tier: 1 },
  'seedance-pro-i2v':            { provider: 'fal', model: 'fal-ai/seedance/pro/image-to-video', tier: 1 },
  'seedance-pro-i2v-fast':       { provider: 'fal', model: 'fal-ai/seedance/pro/image-to-video/fast', tier: 1 },
  'seedance-v1.5-pro-i2v':       { provider: 'fal', model: 'fal-ai/seedance/v1.5-pro/image-to-video', tier: 1 },
  'seedance-v1.5-pro-i2v-fast':  { provider: 'fal', model: 'fal-ai/seedance/v1.5-pro/image-to-video/fast', tier: 1 },
  'seedance-v1.5-pro-i2v-turbo': { provider: 'fal', model: 'fal-ai/seedance/v1.5-pro/image-to-video/turbo', tier: 1 },
  'seedance-v2.0-i2v':           { provider: 'fal', model: 'fal-ai/seedance/v2.0/image-to-video', tier: 1 },
  'seedance-lite-reference-video': { provider: 'fal', model: 'fal-ai/seedance/lite/reference-to-video', tier: 1 },
  'bytedance-seedream-v3':       { provider: 'fal', model: 'fal-ai/seedream/v3', tier: 1 },
  'bytedance-seedream-v4':       { provider: 'fal', model: 'fal-ai/seedream/v4', tier: 1 },
  'bytedance-seedream-v4.5':     { provider: 'fal', model: 'fal-ai/seedream/v4.5', tier: 1 },
  'bytedance-seededit-v3':       { provider: 'fal', model: 'fal-ai/seededit/v3', tier: 1 },
  'bytedance-seedream-edit-v4':  { provider: 'fal', model: 'fal-ai/seedream/v4/edit', tier: 1 },
  'bytedance-seedream-v4.5-edit': { provider: 'fal', model: 'fal-ai/seedream/v4.5/edit', tier: 1 },
  'seedream-5.0-edit':           { provider: 'fal', model: 'fal-ai/seedream/v5.0/edit', tier: 1 },
  'seedvr2-image-upscale':       { provider: 'fal', model: 'fal-ai/seedvr2/upscale', tier: 1 },

  // ==================== KLING ====================
  'kling-v2.1-master-t2v':       { provider: 'kling', model: 'kling-v2-master', tier: 1 },
  'kling-v2.5-turbo-pro-t2v':    { provider: 'kling', model: 'kling-v2.5-pro', tier: 1 },
  'kling-v2.6-pro-t2v':          { provider: 'kling', model: 'kling-v2.6-pro', tier: 1 },
  'kling-o1-text-to-video':      { provider: 'kling', model: 'kling-o1', tier: 1 },
  'kling-v3.0-pro-text-to-video': { provider: 'kling', model: 'kling-v3.0-pro', tier: 1 },
  'kling-v3.0-standard-text-to-video': { provider: 'kling', model: 'kling-v3.0-standard', tier: 1 },
  'kling-o1-text-to-image':      { provider: 'kling', model: 'kolors-virtual-try-on', tier: 1 },
  'kling-o1-edit-image':         { provider: 'kling', model: 'kolors-virtual-try-on', tier: 1 },
  'kling-v2.1-master-i2v':       { provider: 'kling', model: 'kling-v2-master', tier: 1 },
  'kling-v2.1-pro-i2v':          { provider: 'kling', model: 'kling-v2.1-pro', tier: 1 },
  'kling-v2.1-standard-i2v':     { provider: 'kling', model: 'kling-v2.1-standard', tier: 1 },
  'kling-v2.5-turbo-pro-i2v':    { provider: 'kling', model: 'kling-v2.5-pro', tier: 1 },
  'kling-v2.5-turbo-std-i2v':    { provider: 'kling', model: 'kling-v2.5-standard', tier: 1 },
  'kling-v2.6-pro-i2v':          { provider: 'kling', model: 'kling-v2.6-pro', tier: 1 },
  'kling-v2.6-std-motion-control': { provider: 'kling', model: 'kling-v2.6-standard', tier: 1 },
  'kling-o1-image-to-video':     { provider: 'kling', model: 'kling-o1', tier: 1 },
  'kling-o1-standard-image-to-video': { provider: 'kling', model: 'kling-o1-standard', tier: 1 },
  'kling-o1-standard-reference-to-video': { provider: 'kling', model: 'kling-o1-standard', tier: 1 },
  'kling-v3.0-pro-image-to-video': { provider: 'kling', model: 'kling-v3.0-pro', tier: 1 },
  'kling-v3.0-standard-image-to-video': { provider: 'kling', model: 'kling-v3.0-standard', tier: 1 },
  'kling-v3.0-pro-motion-control': { provider: 'kling', model: 'kling-v3.0-pro', tier: 1 },
  'kling-v3.0-std-motion-control': { provider: 'kling', model: 'kling-v3.0-standard', tier: 1 },

  // ==================== MINIMAX / HAILUO ====================
  'minimax-hailuo-2.3-pro-t2v':      { provider: 'minimax', model: 'T2V-01-Director', tier: 1 },
  'minimax-hailuo-2.3-standard-t2v': { provider: 'minimax', model: 'T2V-01', tier: 1 },
  'minimax-hailuo-02-pro-t2v':       { provider: 'minimax', model: 'video-01-live2d', tier: 1 },
  'minimax-hailuo-02-standard-t2v':  { provider: 'minimax', model: 'video-01', tier: 1 },
  'minimax-hailuo-2.3-pro-i2v':      { provider: 'minimax', model: 'I2V-01-Director', tier: 1 },
  'minimax-hailuo-2.3-standard-i2v': { provider: 'minimax', model: 'I2V-01', tier: 1 },
  'minimax-hailuo-02-pro-i2v':       { provider: 'minimax', model: 'video-01-live2d', tier: 1 },
  'minimax-hailuo-02-standard-i2v':  { provider: 'minimax', model: 'video-01', tier: 1 },

  // ==================== IDEOGRAM ====================
  'ideogram-v3-t2i':             { provider: 'ideogram', model: 'V_3', tier: 1 },
  'ideogram-character':          { provider: 'ideogram', model: 'V_3', tier: 1 },

  // ==================== LEONARDO ====================
  'leonardoai-phoenix-1.0':      { provider: 'leonardo', model: 'aa77f04e-3eec-4034-9c07-d0f619684628', tier: 1 },
  'leonardoai-lucid-origin':     { provider: 'leonardo', model: '1e60896f-3c26-4f30-97cf-11ce98a4a7dc', tier: 1 },
  'leonardoai-motion-2.0':       { provider: 'leonardo', model: 'motion-2.0', tier: 1 },

  // ==================== XAI / GROK ====================
  'grok-imagine-text-to-image':  { provider: 'xai', model: 'grok-2-image', tier: 1 },
  'grok-imagine-image-to-image': { provider: 'xai', model: 'grok-2-image', tier: 1 },
  'grok-imagine-text-to-video':  { provider: 'xai', model: 'grok-2-video', tier: 1 },
  'grok-imagine-image-to-video': { provider: 'xai', model: 'grok-2-video', tier: 1 },

  // ==================== VIDU ====================
  'vidu-v2.0-t2v':               { provider: 'vidu', model: 'vidu-2.0', tier: 1 },
  'vidu-v2.0-i2v':               { provider: 'vidu', model: 'vidu-2.0', tier: 1 },
  'vidu-q2-text-to-image':       { provider: 'vidu', model: 'vidu-q2', tier: 1 },
  'vidu-q2-reference':           { provider: 'vidu', model: 'vidu-q2', tier: 1 },
  'vidu-q2-reference-to-image':  { provider: 'vidu', model: 'vidu-q2', tier: 1 },
  'vidu-q1-reference':           { provider: 'vidu', model: 'vidu-q1', tier: 1 },
  'vidu-q2-pro-start-end-video': { provider: 'vidu', model: 'vidu-q2-pro', tier: 1 },
  'vidu-q2-turbo-start-end-video': { provider: 'vidu', model: 'vidu-q2-turbo', tier: 1 },

  // ==================== RUNWAY ====================
  'runway-text-to-video':        { provider: 'runway', model: 'gen4_turbo', tier: 1 },
  'runway-image-to-video':       { provider: 'runway', model: 'gen4_turbo', tier: 1 },
  'runway-act-two-i2v':          { provider: 'runway', model: 'gen4_turbo', tier: 1 },

  // ==================== STABILITY ====================
  // sdxl-image already listed above

  // ==================== HUNYUAN (TENCENT) ====================
  'hunyuan-image-2.1':           { provider: 'fal', model: 'fal-ai/hunyuan-image/v2.1', tier: 1 },
  'hunyuan-image-3.0':           { provider: 'fal', model: 'fal-ai/hunyuan-image/v3.0', tier: 1 },
  'hunyuan-text-to-video':       { provider: 'fal', model: 'fal-ai/hunyuan-video/text-to-video', tier: 1 },
  'hunyuan-fast-text-to-video':  { provider: 'fal', model: 'fal-ai/hunyuan-video/text-to-video/fast', tier: 1 },
  'hunyuan-image-to-video':      { provider: 'fal', model: 'fal-ai/hunyuan-video/image-to-video', tier: 1 },

  // ==================== MIDJOURNEY (via GoAPI proxy) ====================
  'midjourney-v7-text-to-image':  { provider: 'proxy', model: 'midjourney-v7', tier: 2 },
  'midjourney-v7-image-to-image': { provider: 'proxy', model: 'midjourney-v7', tier: 2 },
  'midjourney-v7-image-to-video': { provider: 'proxy', model: 'midjourney-v7', tier: 2 },

  // ==================== PIXVERSE ====================
  'pixverse-v4.5-t2v':           { provider: 'fal', model: 'fal-ai/pixverse/v4.5/text-to-video', tier: 1 },
  'pixverse-v5-t2v':             { provider: 'fal', model: 'fal-ai/pixverse/v5/text-to-video', tier: 1 },
  'pixverse-v5.5-t2v':           { provider: 'fal', model: 'fal-ai/pixverse/v5.5/text-to-video', tier: 1 },
  'pixverse-v4.5-i2v':           { provider: 'fal', model: 'fal-ai/pixverse/v4.5/image-to-video', tier: 1 },
  'pixverse-v5-i2v':             { provider: 'fal', model: 'fal-ai/pixverse/v5/image-to-video', tier: 1 },
  'pixverse-v5.5-i2v':           { provider: 'fal', model: 'fal-ai/pixverse/v5.5/image-to-video', tier: 1 },

  // ==================== QWEN (Alibaba) ====================
  'qwen-text-to-image-2512':     { provider: 'fal', model: 'fal-ai/qwen/text-to-image', tier: 1 },
  'qwen-image':                  { provider: 'fal', model: 'fal-ai/qwen/text-to-image', tier: 1 },
  'qwen-image-edit':             { provider: 'fal', model: 'fal-ai/qwen/image-edit', tier: 1 },
  'qwen-image-edit-2511':        { provider: 'fal', model: 'fal-ai/qwen/image-edit', tier: 1 },
  'qwen-image-edit-plus':        { provider: 'fal', model: 'fal-ai/qwen/image-edit-plus', tier: 1 },
  'qwen-image-edit-plus-lora':   { provider: 'fal', model: 'fal-ai/qwen/image-edit-plus', tier: 1 },

  // ==================== LIPSYNC PROVIDERS ====================
  'sync-lipsync':                { provider: 'replicate', model: 'flipcx/sync-lipsync', tier: 1 },
  'creatify-lipsync':            { provider: 'fal', model: 'fal-ai/creatify/lipsync', tier: 1 },
  'veed-lipsync':                { provider: 'fal', model: 'fal-ai/veed/lipsync', tier: 1 },
  'infinitetalk-image-to-video': { provider: 'fal', model: 'fal-ai/infinitetalk/image-to-video', tier: 1 },
  'infinitetalk-video-to-video': { provider: 'fal', model: 'fal-ai/infinitetalk/video-to-video', tier: 1 },

  // ==================== MISC / UTILITY ====================
  'reve-text-to-image':          { provider: 'fal', model: 'fal-ai/reve/text-to-image', tier: 1 },
  'reve-image-edit':             { provider: 'fal', model: 'fal-ai/reve/image-edit', tier: 1 },
  'neta-lumina':                 { provider: 'fal', model: 'fal-ai/neta-lumina', tier: 1 },
  'perfect-pony-xl':             { provider: 'replicate', model: 'civitai/perfect-pony-xl', tier: 1 },
  'ovi-text-to-video':           { provider: 'fal', model: 'fal-ai/ovi/text-to-video', tier: 1 },
  'ovi-image-to-video':          { provider: 'fal', model: 'fal-ai/ovi/image-to-video', tier: 1 },
  'topaz-image-upscale':         { provider: 'fal', model: 'fal-ai/topaz/upscale', tier: 1 },

  // ==================== TIER 3 - UNAVAILABLE (no known API) ====================
  'nano-banana':                 { provider: 'google', model: 'gemini-2.5-flash-image', tier: 1 },
  'nano-banana-edit':            { provider: 'google', model: 'gemini-2.5-flash-image', tier: 1 },
  'nano-banana-pro':             { provider: 'google', model: 'gemini-3-pro-image-preview', tier: 1 },
  'nano-banana-pro-edit':        { provider: 'google', model: 'gemini-3-pro-image-preview', tier: 1 },
  'nano-banana-2':               { provider: 'unavailable', model: '', tier: 3 },
  'nano-banana-2-edit':          { provider: 'unavailable', model: '', tier: 3 },
  'ai-anime-generator':         { provider: 'unavailable', model: '', tier: 3 },
  'ai-image-upscaler':          { provider: 'unavailable', model: '', tier: 3 },
  'ai-image-face-swap':         { provider: 'unavailable', model: '', tier: 3 },
  'ai-dress-change':            { provider: 'unavailable', model: '', tier: 3 },
  'ai-background-remover':      { provider: 'unavailable', model: '', tier: 3 },
  'ai-product-photography':     { provider: 'unavailable', model: '', tier: 3 },
  'ai-product-shot':            { provider: 'unavailable', model: '', tier: 3 },
  'ai-skin-enhancer':           { provider: 'unavailable', model: '', tier: 3 },
  'ai-color-photo':             { provider: 'unavailable', model: '', tier: 3 },
  'ai-image-extension':         { provider: 'unavailable', model: '', tier: 3 },
  'ai-ghibli-style':            { provider: 'unavailable', model: '', tier: 3 },
  'ai-object-eraser':           { provider: 'unavailable', model: '', tier: 3 },
  'ai-video-effects':           { provider: 'unavailable', model: '', tier: 3 },
  'image-effects':              { provider: 'unavailable', model: '', tier: 3 },
  'image-passthrough':          { provider: 'unavailable', model: '', tier: 3 },
  'flux-kontext-effects':       { provider: 'unavailable', model: '', tier: 3 },
  'flux-krea-dev':              { provider: 'unavailable', model: '', tier: 3 },
  'add-image-watermark':        { provider: 'unavailable', model: '', tier: 3 },
  'video-effects':              { provider: 'unavailable', model: '', tier: 3 },
  'video-watermark-remover':    { provider: 'unavailable', model: '', tier: 3 },
  'z-image-base':               { provider: 'unavailable', model: '', tier: 3 },
  'z-image-turbo':              { provider: 'unavailable', model: '', tier: 3 },
  'higgsfield-soul-image-to-image': { provider: 'unavailable', model: '', tier: 3 },
  'higgsfield-dop-image-to-video': { provider: 'unavailable', model: '', tier: 3 },
};

export function getEndpointMapping(endpoint: string): EndpointMapping | null {
  return ENDPOINT_MAP[endpoint] || null;
}

export function registerAdapter(name: string, adapter: ProviderAdapter) {
  adapters.set(name, adapter);
}

export function getProviderForEndpoint(endpoint: string): ProviderAdapter | null {
  const mapping = ENDPOINT_MAP[endpoint];
  if (!mapping) return null;
  return adapters.get(mapping.provider) || null;
}

export function getProviderModelForEndpoint(endpoint: string): string | null {
  const mapping = ENDPOINT_MAP[endpoint];
  return mapping?.model || null;
}

export function getAvailableEndpoints(): string[] {
  const configuredProviders = getConfiguredProviders();
  return Object.entries(ENDPOINT_MAP)
    .filter(([_, mapping]) => configuredProviders.includes(mapping.provider))
    .map(([endpoint]) => endpoint);
}

export function getAllEndpointMappings(): Record<string, EndpointMapping> {
  return { ...ENDPOINT_MAP };
}
