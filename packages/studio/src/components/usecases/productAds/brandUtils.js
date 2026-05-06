// Builds prompt suffixes from brand identity — appended to ALL image/video prompts
import { TONES } from "./shotLibrary.js";

export function buildBrandSuffix(brand) {
  if (!brand) return "";
  const parts = [];

  const tone = TONES.find(t => t.id === brand.tone);
  if (tone) parts.push(tone.suffix);

  if (brand.colors?.primary) {
    parts.push(`color palette featuring ${brand.colors.primary}${brand.colors.secondary ? ` and ${brand.colors.secondary}` : ""}`);
  }

  // Quality / commercial baseline
  parts.push("commercial photography, 8K, professional product shot, sharp focus, premium quality");

  return parts.join(", ");
}

// Compose a full prompt from product DNA + shot archetype + brand
export function buildShotPrompt(shot, product, brand) {
  const parts = [];

  // Product identity (from DNA description)
  if (product?.name) parts.push(`Product: ${product.name}`);
  if (product?.description) parts.push(product.description);

  // Shot description
  if (shot?.description) parts.push(shot.description);

  // Cinematic params
  if (shot?.cameraMove) parts.push(`${shot.cameraMove} camera movement`);
  if (shot?.lighting) parts.push(`${shot.lighting} lighting`);
  if (shot?.mood) parts.push(`${shot.mood} mood`);

  // Brand suffix
  parts.push(buildBrandSuffix(brand));

  return parts.filter(Boolean).join(", ");
}
