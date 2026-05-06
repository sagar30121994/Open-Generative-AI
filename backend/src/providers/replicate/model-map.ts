// Maps endpoint slugs to Replicate model identifiers
// Use owner/model format - Replicate will resolve to latest version

export interface ReplicateModelInfo {
  model: string;
}

export const REPLICATE_MODEL_MAP: Record<string, ReplicateModelInfo> = {
  // Flux (Black Forest Labs)
  'flux-dev-image':        { model: 'black-forest-labs/flux-dev' },
  'flux-schnell-image':    { model: 'black-forest-labs/flux-schnell' },
  'flux-2-dev':            { model: 'black-forest-labs/flux-dev' },
  'flux-2-flex':           { model: 'black-forest-labs/flux-dev' },
  'flux-2-klein-4b':       { model: 'black-forest-labs/flux-schnell' },
  'flux-2-klein-9b':       { model: 'black-forest-labs/flux-schnell' },
  'flux-2-pro':            { model: 'black-forest-labs/flux-pro' },
  'flux-2-dev-edit':       { model: 'black-forest-labs/flux-dev' },
  'flux-2-flex-edit':      { model: 'black-forest-labs/flux-dev' },
  'flux-2-klein-4b-edit':  { model: 'black-forest-labs/flux-schnell' },
  'flux-2-klein-9b-edit':  { model: 'black-forest-labs/flux-schnell' },
  'flux-2-pro-edit':       { model: 'black-forest-labs/flux-pro' },
  'flux-dev-lora':         { model: 'black-forest-labs/flux-dev-lora' },
  'flux-redux':            { model: 'black-forest-labs/flux-redux-dev' },
  'flux-pulid':            { model: 'zsxkib/flux-pulid' },

  // Wan (Alibaba)
  'wan2.1-text-to-image':  { model: 'wan-ai/wan2.1-t2i-14b' },
  'wan2.1-text-to-video':  { model: 'wan-ai/wan2.1-t2v-14b' },
  'wan2.1-image-to-video': { model: 'wan-ai/wan2.1-i2v-14b-720p' },

  // HiDream
  'hidream-i1-fast':       { model: 'hidream-ai/hidream-i1-fast' },
  'hidream-i1-dev':        { model: 'hidream-ai/hidream-i1-dev' },
  'hidream-i1-full':       { model: 'hidream-ai/hidream-i1-full' },

  // Chroma
  'chroma-image':          { model: 'lodestone-rock/chroma' },

  // Misc
  'perfect-pony-xl':       { model: 'civitai/perfect-pony-xl' },

  // Lipsync
  'sync-lipsync':          { model: 'flipcx/sync-lipsync' },
  'latentsync-video':      { model: 'lucataco/latentsync' },
};
