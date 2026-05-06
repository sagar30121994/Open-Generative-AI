const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";

// ── Data Model Factories ──────────────────────────────────────────────────

export function createProject(title = "") {
  return {
    id: `drama-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    genre: "thriller",
    logline: "",
    script: "",
    scenes: [],
    characters: [],
    settings: {
      // Image models
      imageModel: "afflunce-seedream-5",   // anchor face — Seedream 5.0 (2K, public S3 URL → can be re-fed to Afflunce video)
      characterModel: "afflunce-seedream-5", // 7-view character DNA — same model preserves identity AND keeps URLs public
      // Video — Afflunce Seedance 2.0 Pro at 1080p (top tier, working with this token)
      videoModel: "afflunce-seedance-2-pro",
      i2vModel: "afflunce-seedance-2-pro",
      videoResolution: "1080p",
      generateAudio: false,
      // Lipsync — DreamActor M2.0 if locked character (full body face replace)
      lipSyncModel: "afflunce-dreamactor",
      artStyle: "cinematic film still, dramatic lighting, movie scene, 4K, photorealistic",
      aspectRatio: "16:9",
      resolution: "1080p",
    },
  };
}

export function createScene(sceneNumber, data = {}) {
  return {
    id: `scene-${sceneNumber}-${Date.now()}`,
    sceneNumber,
    description: data.description || "",
    location: data.location || "",
    sceneGroupId: data.sceneGroupId || null,           // shared background continuity group
    continuesFromPrev: data.continuesFromPrev || false, // last-frame chaining flag
    characters: data.characters || [],
    dialogue: data.dialogue || [], // [{character: "char-1", line: "..."}]
    directorNotes: {
      camera: data.camera || "Medium Shot",
      lighting: data.lighting || "Natural",
      mood: data.mood || "Neutral",
      transitionIn: data.transitionIn || "Cut",
      transitionOut: data.transitionOut || "Cut",
      timeOfDay: data.timeOfDay || "Day",
      duration: data.duration || 8,
      shotType: data.shotType || "static",
      musicCue: data.musicCue || "",
    },
    // Assets
    storyboardImage: null,
    videoClip: null,
    lipSyncClip: null,
    audioFile: null,
    status: "script", // script → storyboarded → filmed → synced
    // Canvas position + take grouping
    position: data.position || null, // null → will auto-layout
    takeGroupId: data.takeGroupId || null,
    isCanonicalTake: data.isCanonicalTake !== false, // default true
    // Per-scene model overrides (fall back to project.settings)
    perSceneSettings: data.perSceneSettings || {
      model: null, // null → use project default (afflunce-seedance-2-pro)
      resolution: null,
      generateAudio: false,
      lipSyncModel: null,
      aspectRatio: null,
    },
  };
}

export function createCharacter(name = "", description = "") {
  return {
    id: `char-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    description,
    portraitUrl: null,
    fullBodyUrl: null,
    expressions: [],
    voiceProfile: "",
    locked: false,
  };
}

// ── Parse AI Drama Director Response ──────────────────────────────────────

// Strip "Name (descriptive parenthetical with at least one comma)" patterns from scene descriptions.
// Gemini sometimes inlines character appearances despite instructions; we want clean scene action only.
// We only strip parentheticals that look like character descriptions (>= 25 chars, contain commas,
// follow a capitalized name, and contain visual descriptors).
export function sanitizeSceneDescription(text) {
  if (!text) return text;
  const visualHint = /(hair|eyes|skin|wearing|tanned|build|complexion|suit|dress|coat|jacket|jeans|boots|tall|slim|lean|burly|portly|athletic|curvy|years old|y\.?o\.?|aged?\b|\d{2}s?\b)/i;
  // Match: word starting with capital, optional last name, then "(stuff)" where stuff contains a comma
  return text.replace(/([A-Z][a-zA-Z']+(?:\s+[A-Z][a-zA-Z']+)?)\s*\(([^)]{25,400})\)/g, (full, name, paren) => {
    const inner = paren.trim();
    if (inner.includes(",") && visualHint.test(inner)) {
      return name; // strip parenthetical, keep the name
    }
    return full;
  });
}

// Parse either a structured JSON object (preferred) or raw text (legacy fallback)
export function parseDramaDirectorResponse(input) {
  // If we got the structured payload from Gemini's JSON mode, use it directly
  if (input && typeof input === "object" && Array.isArray(input.characters) && Array.isArray(input.scenes)) {
    return {
      characters: input.characters.map(c => ({
        name: c.name,
        description: c.appearance || c.description || "",
        role: c.role,
        voiceProfile: c.voiceProfile || "",
      })),
      scenes: input.scenes.map(s => ({
        sceneNumber: s.sceneNumber,
        location: s.location,
        sceneGroupId: s.sceneGroupId || null,
        continuesFromPrev: !!s.continuesFromPrev,
        camera: s.camera,
        lighting: s.lighting,
        mood: s.mood,
        transitionIn: s.transitionIn,
        transitionOut: s.transitionOut,
        duration: s.duration,
        shotType: s.shotType,
        timeOfDay: s.timeOfDay,
        description: sanitizeSceneDescription(s.description),
        dialogue: Array.isArray(s.dialogue) ? s.dialogue : [],
        musicCue: s.musicCue,
        characters: Array.isArray(s.characters) ? s.characters : [],
      })),
    };
  }

  // Legacy text-based parsing — handles both new structured-text format and old CHARACTER N: format
  const text = typeof input === "string" ? input : (input?.text || "");
  const result = { characters: [], scenes: [] };
  const lines = text.split("\n").map(l => l.trim());

  // ── First pass: try to parse the new structured text format ──
  // Split into blocks separated by "---" or section headers
  const blocks = text.split(/^---$/m).map(b => b.trim()).filter(Boolean);

  // Look for character blocks containing NAME: ... APPEARANCE: ...
  for (const block of blocks) {
    const nameM = block.match(/^NAME:\s*(.+)$/im);
    const appM = block.match(/^APPEARANCE:\s*([\s\S]+?)(?=\n[A-Z_]+:|$)/im);
    const roleM = block.match(/^ROLE:\s*(.+)$/im);
    const voiceM = block.match(/^VOICE:?\s*(.+)$/im);
    if (nameM && appM) {
      result.characters.push({
        name: nameM[1].trim(),
        description: appM[1].trim().replace(/\s+/g, " "),
        role: roleM ? roleM[1].trim() : "",
        voiceProfile: voiceM ? voiceM[1].trim() : "",
      });
    }
  }

  // ── Fallback: legacy "CHARACTER 1: Name — description" format ──
  if (result.characters.length === 0) {
    for (const line of lines.filter(Boolean)) {
      // Try multiple separators: em-dash, colon-after-name, hyphen
      const charMatch = line.match(/^CHARACTER\s*\d*\s*[:—\-]\s*(.+)/i);
      if (charMatch) {
        const raw = charMatch[1];
        // Try splitting on em-dash first, then colon (after a name word), then hyphen
        let parts;
        if (raw.includes("—")) parts = raw.split("—");
        else {
          const colonSplit = raw.match(/^([A-Z][a-zA-Z\s']+?)[:\-]\s*(.+)$/);
          if (colonSplit) parts = [colonSplit[1], colonSplit[2]];
          else parts = [raw];
        }
        result.characters.push({
          name: (parts[0] || "Character").trim(),
          description: parts.slice(1).join(", ").trim() || (parts[0] || "").trim(),
        });
      }
    }
  }

  // Extract scenes
  let currentScene = null;
  for (const line of lines) {
    const sceneMatch = line.match(/^SCENE\s*(\d+)/i);
    if (sceneMatch) {
      if (currentScene) result.scenes.push(currentScene);
      currentScene = { sceneNumber: parseInt(sceneMatch[1]) };
      continue;
    }
    if (!currentScene) continue;

    const kvMatch = line.match(/^(\w[\w\s]*?):\s*(.+)/);
    if (kvMatch) {
      const key = kvMatch[1].toUpperCase().trim();
      const val = kvMatch[2].trim();
      switch (key) {
        case "LOCATION": currentScene.location = val; break;
        case "CAMERA": currentScene.camera = val; break;
        case "LIGHTING": currentScene.lighting = val; break;
        case "MOOD": currentScene.mood = val; break;
        case "TRANSITION_IN": case "TRANSITION IN": currentScene.transitionIn = val; break;
        case "TRANSITION_OUT": case "TRANSITION OUT": currentScene.transitionOut = val; break;
        case "DURATION": currentScene.duration = parseInt(val) || 8; break;
        case "SHOT_TYPE": case "SHOT TYPE": currentScene.shotType = val; break;
        case "DESCRIPTION": currentScene.description = val; break;
        case "DIALOGUE": currentScene.dialogue = parseDialogue(val); break;
        case "MUSIC": currentScene.musicCue = val; break;
        case "TIME": case "TIME_OF_DAY": case "TIME OF DAY": currentScene.timeOfDay = val; break;
      }
    }
  }
  if (currentScene) result.scenes.push(currentScene);

  return result;
}

function parseDialogue(text) {
  // Parse "Character: 'line'" format
  const matches = text.match(/(\w+):\s*["'](.+?)["']/g);
  if (!matches) return [{ character: "", line: text }];
  return matches.map(m => {
    const [, char, line] = m.match(/(\w+):\s*["'](.+?)["']/) || [];
    return { character: char || "", line: line || "" };
  });
}

// ── API Calls ──────────────────────────────────────────────────────────────

export async function callDramaDirector(script, genre = "") {
  try {
    const res = await fetch(`${BACKEND}/api/v1/ai/drama-director`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ script, genre }),
    });
    if (!res.ok) {
      const fallback = await fetch(`${BACKEND}/api/v1/ai/story-director`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script, style: "Cinematic drama" }),
      });
      const data = await fallback.json();
      return { structured: null, text: data.optimized || script };
    }
    const data = await res.json();
    // Prefer structured JSON when available
    return { structured: data.structured || null, text: data.optimized || script };
  } catch {
    return { structured: null, text: script };
  }
}

// ── Build Prompt for Scene Generation ──────────────────────────────────────

/**
 * Build a generation prompt for a scene.
 * @param scene  — scene object (uses scene.characters[] which can contain IDs OR names)
 * @param allCharacters — FULL project.characters list (the function does its own filtering)
 * @param artStyle — project art-style suffix
 */
export function buildScenePrompt(scene, allCharacters, artStyle) {
  const parts = [];
  const refs = scene.characters || [];

  // Normalize references for matching (case-insensitive, accept id OR name)
  const refSet = new Set(refs.map(r => String(r).toLowerCase()));

  // Find characters that appear in THIS scene (by id or name)
  const sceneChars = allCharacters.filter(c =>
    refSet.has(String(c.id).toLowerCase()) ||
    refSet.has(String(c.name).toLowerCase())
  );

  // Fallback: if no scene-specific chars matched but there are locked chars,
  // include the locked ones (assumption: locked = "always present" lead character)
  const lockedChars = allCharacters.filter(c => c.locked && c.description);
  const charsToInclude = sceneChars.length > 0 ? sceneChars : lockedChars;

  // Inject rich descriptions
  if (charsToInclude.length > 0) {
    const descs = charsToInclude
      .filter(c => c.description?.trim())
      .map(c => `[${c.name}: ${c.description.trim()}]`);
    if (descs.length > 0) parts.push(descs.join(", "));
  } else if (allCharacters.length > 0 && allCharacters[0].description) {
    // Last resort: first character with a description
    parts.push(`[${allCharacters[0].name}: ${allCharacters[0].description}]`);
  }

  // Scene description
  if (scene.description) parts.push(scene.description);

  // Location
  if (scene.location) parts.push(scene.location);

  // Director notes
  const dn = scene.directorNotes || {};
  if (dn.camera) parts.push(`${dn.camera} shot`);
  if (dn.lighting) parts.push(`${dn.lighting} lighting`);
  if (dn.mood) parts.push(`${dn.mood} mood`);
  if (dn.timeOfDay) parts.push(dn.timeOfDay);
  if (dn.shotType && dn.shotType !== "static") parts.push(`${dn.shotType} camera movement`);

  // Art style
  if (artStyle) parts.push(artStyle);

  return parts.join(", ");
}

// Compute a stable continuity group id for a scene.
// Prefers explicit sceneGroupId, then a slug derived from location, else a unique fallback.
export function continuityKeyFor(scene) {
  if (!scene) return "scene-unknown";
  if (scene.sceneGroupId) return String(scene.sceneGroupId);
  if (scene.location) {
    return String(scene.location).toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
      .slice(0, 60) || `scene-${scene.id}`;
  }
  return `scene-${scene.id}`;
}

// Build a per-location production plan:
//   {
//     [groupId]: {
//       sceneIds: [...],          // ordered by sceneNumber / canvas pos
//       establishingSceneId: ...  // first scene in the group (gets the background generated first)
//     }
//   }
// Within each group, scenes are filmed sequentially with last-frame chaining when continuesFromPrev is true.
// Across groups, work runs in parallel.
export function buildContinuityPlan(scenes, nodes = []) {
  const nodeById = new Map(nodes.map(n => [n.data?.sceneId, n]));
  const ordered = [...scenes]
    .filter(s => s.isCanonicalTake !== false)
    .map(s => {
      const n = nodeById.get(s.id);
      return { s, x: n?.position?.x ?? 0, y: n?.position?.y ?? 0 };
    })
    .sort((a, b) => {
      if (Math.abs(a.y - b.y) > 50) return a.y - b.y;
      if (Math.abs(a.x - b.x) > 50) return a.x - b.x;
      return (a.s.sceneNumber || 0) - (b.s.sceneNumber || 0);
    })
    .map(({ s }) => s);

  const groups = {};
  for (const scene of ordered) {
    const key = continuityKeyFor(scene);
    if (!groups[key]) groups[key] = { sceneIds: [], establishingSceneId: scene.id };
    groups[key].sceneIds.push(scene.id);
  }
  return groups;
}

// Resolve scene.characters refs (id or name) → actual character objects from project list
export function resolveSceneCharacters(scene, allCharacters) {
  const refs = scene?.characters || [];
  const refSet = new Set(refs.map(r => String(r).toLowerCase()));
  return allCharacters.filter(c =>
    refSet.has(String(c.id).toLowerCase()) ||
    refSet.has(String(c.name).toLowerCase())
  );
}

// ── Save/Load ──────────────────────────────────────────────────────────────

export function saveProject(project) {
  localStorage.setItem(`drama_project_${project.id}`, JSON.stringify(project));
}

export function loadProject(id) {
  const raw = localStorage.getItem(`drama_project_${id}`);
  return raw ? JSON.parse(raw) : null;
}

// ── Constants ──────────────────────────────────────────────────────────────

export const GENRES = [
  { id: "thriller", label: "🔪 Thriller" },
  { id: "romance", label: "💕 Romance" },
  { id: "comedy", label: "😄 Comedy" },
  { id: "horror", label: "👻 Horror" },
  { id: "scifi", label: "🚀 Sci-Fi" },
  { id: "fantasy", label: "🧙 Fantasy" },
  { id: "drama", label: "🎭 Drama" },
  { id: "action", label: "⚔️ Action" },
  { id: "mystery", label: "🕵️ Mystery" },
];

export const CAMERAS = ["Wide Shot", "Medium Shot", "Close-Up", "Extreme Close-Up", "Over-the-Shoulder", "Dutch Angle", "Bird's Eye", "Low Angle", "Tracking Shot", "Establishing Shot", "POV", "Two-Shot"];
export const LIGHTING_TYPES = ["Natural", "Dramatic", "Soft", "Hard", "Backlit", "Silhouette", "Neon", "Candlelight", "Golden Hour", "Moonlight", "Low-Key", "High-Key"];
export const MOODS = ["Neutral", "Tense", "Romantic", "Eerie", "Heroic", "Melancholic", "Joyful", "Mysterious", "Chaotic", "Serene", "Ominous", "Hopeful", "Desperate", "Triumphant"];
export const TRANSITIONS = ["Cut", "Fade to Black", "Fade In", "Dissolve", "Cross-Fade", "Match Cut", "Jump Cut", "Smash Cut", "Wipe"];
export const SHOT_TYPES = ["static", "pan-left", "pan-right", "tilt-up", "tilt-down", "dolly-in", "dolly-out", "tracking", "crane", "handheld", "zoom-in", "zoom-out"];
export const TIMES_OF_DAY = ["Dawn", "Morning", "Midday", "Afternoon", "Golden Hour", "Dusk", "Night", "Midnight"];

export const VIDEO_MODELS = [
  // Afflunce — top tier, recommended defaults
  { id: "afflunce-seedance-2-pro",   label: "🌟 Seedance 2.0 Pro (Afflunce, 1080p)", type: "i2v", durations: [4, 5, 8, 10, 15], provider: "afflunce" },
  { id: "afflunce-seedance-2-fast",  label: "⚡ Seedance 2.0 Fast (Afflunce)",        type: "i2v", durations: [4, 5, 8, 10, 15], provider: "afflunce" },
  { id: "afflunce-seedance-1-5-pro", label: "🎵 Seedance 1.5 Pro (with audio)",       type: "i2v", durations: [4, 5, 8, 10, 12], provider: "afflunce" },
  // Other providers (require their own credits)
  { id: "seedance-v2.0-t2v", label: "Seedance 2.0 (Fal)", type: "t2v", durations: [5, 10, 15] },
  { id: "seedance-v2.0-i2v", label: "Seedance 2.0 I2V (Fal)", type: "i2v", durations: [5, 10, 15] },
  { id: "veo3-text-to-video", label: "Veo 3", type: "t2v", durations: [8] },
  { id: "veo3-image-to-video", label: "Veo 3 I2V", type: "i2v", durations: [8] },
  { id: "veo3.1-text-to-video", label: "Veo 3.1", type: "t2v", durations: [8] },
  { id: "veo3.1-image-to-video", label: "Veo 3.1 I2V", type: "i2v", durations: [8] },
  { id: "kling-v3.0-pro-text-to-video", label: "Kling v3 Pro", type: "t2v", durations: [5, 10] },
  { id: "kling-v3.0-pro-image-to-video", label: "Kling v3 Pro I2V", type: "i2v", durations: [5, 10] },
  { id: "wan2.6-text-to-video", label: "Wan 2.6", type: "t2v", durations: [5, 10, 15] },
  { id: "wan2.6-image-to-video", label: "Wan 2.6 I2V", type: "i2v", durations: [5, 10] },
];

export const LIPSYNC_MODELS = [
  // Afflunce DreamActor — full body face-replacement, top tier
  { id: "afflunce-dreamactor", label: "🌟 DreamActor M2.0 (Afflunce — full body face replace)", type: "video", provider: "afflunce" },
  // LTX (Fal)
  { id: "ltx-2.3-lipsync", label: "LTX 2.3 Lipsync", type: "image" },
  { id: "ltx-2-19b-lipsync", label: "LTX 2 19B Lipsync", type: "image" },
  { id: "infinitetalk-image-to-video", label: "Infinite Talk", type: "image" },
  { id: "wan2.2-speech-to-video", label: "Wan 2.2 Speech", type: "image" },
  { id: "sync-lipsync", label: "Sync Lipsync", type: "video" },
  { id: "creatify-lipsync", label: "Creatify", type: "video" },
  { id: "veed-lipsync", label: "VEED", type: "video" },
  { id: "infinitetalk-video-to-video", label: "Infinite Talk V2V", type: "video" },
];
