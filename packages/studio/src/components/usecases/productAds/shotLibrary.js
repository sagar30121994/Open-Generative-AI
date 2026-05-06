// Director's shot archetype library — pre-built cinematic shot presets
// Each archetype defines defaults that get applied when added to the shot list.

export const SHOT_ARCHETYPES = [
  {
    id: "reveal",
    label: "🌟 The Reveal",
    description: "Dramatic opening — product emerges into frame, hero lighting",
    duration: 3,
    cameraMove: "Dolly In",
    lighting: "Dramatic",
    mood: "Premium",
    transitionOut: "Dissolve",
    promptHook: "dramatic product reveal, slow dolly-in, single key light, cinematic depth, 8K, hero shot",
  },
  {
    id: "hero-360",
    label: "🔄 Hero 360°",
    description: "Slow rotation showing every angle of the product",
    duration: 5,
    cameraMove: "Tracking Shot",
    lighting: "Studio",
    mood: "Sophisticated",
    transitionOut: "Cut",
    promptHook: "smooth 360 degree rotation showcase, turntable, premium studio lighting, white seamless",
  },
  {
    id: "lifestyle",
    label: "🍃 Lifestyle In-Use",
    description: "Product in real-world context being used",
    duration: 4,
    cameraMove: "Handheld",
    lighting: "Soft",
    mood: "Warm",
    transitionOut: "Cut",
    promptHook: "lifestyle scene, person using product naturally, golden hour, shallow depth of field, candid",
  },
  {
    id: "detail-macro",
    label: "🔬 Detail Macro",
    description: "Extreme close-up of texture, materials, craftsmanship",
    duration: 3,
    cameraMove: "Macro Pull-Out",
    lighting: "Hard",
    mood: "Sophisticated",
    transitionOut: "Cut",
    promptHook: "extreme macro close-up, texture detail, premium materials, rim light, tack sharp focus",
  },
  {
    id: "scale",
    label: "👐 Scale Reference",
    description: "Hands holding product to show size and tactility",
    duration: 2,
    cameraMove: "Static",
    lighting: "Soft",
    mood: "Warm",
    transitionOut: "Cut",
    promptHook: "hands holding product, scale reference, neutral background, soft natural lighting",
  },
  {
    id: "unboxing",
    label: "📦 Unboxing",
    description: "Box opening to reveal product, dramatic moment",
    duration: 4,
    cameraMove: "Crane Down",
    lighting: "Dramatic",
    mood: "Energetic",
    transitionOut: "Match Cut",
    promptHook: "unboxing moment, hands lifting lid, product revealed, dramatic top-down lighting",
  },
  {
    id: "comparison",
    label: "⚖️ Comparison",
    description: "Side-by-side or before/after comparison",
    duration: 3,
    cameraMove: "Static",
    lighting: "Studio",
    mood: "Bold",
    transitionOut: "Whip Pan",
    promptHook: "split-screen comparison, before and after, clean studio look, equal lighting both sides",
  },
  {
    id: "feature-highlight",
    label: "✨ Feature Highlight",
    description: "Specific feature animated with text overlay space",
    duration: 3,
    cameraMove: "Push In",
    lighting: "Dramatic",
    mood: "Bold",
    transitionOut: "Cut",
    promptHook: "feature focus shot, motion blur on background, accent light on key feature, ad copy space",
  },
  {
    id: "cta-pack",
    label: "🎯 Pack Shot / CTA",
    description: "Final hero with brand logo and call-to-action",
    duration: 3,
    cameraMove: "Static",
    lighting: "Studio",
    mood: "Premium",
    transitionOut: "Fade",
    promptHook: "final pack shot, hero angle, clean white backdrop, space for logo and CTA text overlay",
  },
];

export function getArchetype(id) {
  return SHOT_ARCHETYPES.find(a => a.id === id) || SHOT_ARCHETYPES[0];
}

// Color grading presets — applied as FFmpeg filter strings on the backend
export const COLOR_GRADES = [
  { id: "tech",    label: "💎 Tech",     description: "Cool blue, modern" },
  { id: "luxury",  label: "🌟 Luxury",   description: "Warm gold, premium" },
  { id: "minimal", label: "⚪ Minimal",  description: "Clean whites, soft" },
  { id: "outdoor", label: "🌿 Outdoor",  description: "Natural, sunny" },
  { id: "moody",   label: "🌑 Moody",    description: "Dark, dramatic" },
  { id: "vibrant", label: "🌈 Vibrant",  description: "Saturated, energetic" },
];

export const TONES = [
  { id: "tech",     label: "🔵 Tech",     suffix: "premium tech aesthetic, cool blue accent lighting, clean modern composition, futuristic" },
  { id: "luxury",   label: "🟡 Luxury",   suffix: "luxurious aesthetic, warm gold tones, elegant composition, marble and velvet textures, premium" },
  { id: "minimal",  label: "⚪ Minimal",  suffix: "minimalist composition, clean white space, soft shadows, single product focus, scandinavian aesthetic" },
  { id: "outdoor",  label: "🌿 Outdoor",  suffix: "natural outdoor setting, golden hour lighting, organic environment, lifestyle commercial" },
  { id: "moody",    label: "🌑 Moody",    suffix: "moody dark atmosphere, rim lighting, dramatic shadows, cinematic chiaroscuro" },
  { id: "vibrant",  label: "🌈 Vibrant",  suffix: "vibrant saturated colors, pop art aesthetic, energetic composition, gen-z social media style" },
];

export const FONT_FAMILIES = [
  { id: "modern",  label: "Modern",  description: "Sans-serif, clean" },
  { id: "luxury",  label: "Luxury",  description: "Serif, sophisticated" },
  { id: "bold",    label: "Bold",    description: "Heavy sans, impactful" },
  { id: "minimal", label: "Minimal", description: "Light sans, refined" },
];

export const PRODUCT_VIEWS = [
  { key: "heroFront",   label: "Hero Front",  aspect: "1:1", isAnchor: true,  prompt: "hero front view, clean studio lighting, plain white background, professional product photography" },
  { key: "hero360_45",  label: "45° Angle",   aspect: "1:1", isAnchor: false, prompt: "Show this exact same product rotated 45 degrees to the right, same studio lighting, white background" },
  { key: "hero360_90",  label: "Side (90°)",  aspect: "1:1", isAnchor: false, prompt: "Show this exact same product from the side at 90 degrees, same studio lighting, white background" },
  { key: "hero360_180", label: "Back (180°)", aspect: "1:1", isAnchor: false, prompt: "Show this exact same product from the back, same studio lighting, white background" },
  { key: "hero360_270", label: "Other Side",  aspect: "1:1", isAnchor: false, prompt: "Show this exact same product from the left side at 270 degrees, same studio lighting, white background" },
  { key: "detailMacro", label: "Detail Macro",aspect: "1:1", isAnchor: false, prompt: "Show an extreme macro close-up of the same product, focus on texture and detail, premium product photography" },
  { key: "withHands",   label: "With Hands",  aspect: "3:4", isAnchor: false, prompt: "Show hands holding the same product, scale reference, soft natural lighting, neutral background" },
  { key: "onSurface",   label: "On Surface",  aspect: "16:9", isAnchor: false, prompt: "Show the same product placed on a stylish surface in a contextual environment, lifestyle product photography" },
];
