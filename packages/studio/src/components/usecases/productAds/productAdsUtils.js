const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";
import { SHOT_ARCHETYPES, getArchetype } from "./shotLibrary.js";

// ── Project factory ────────────────────────────────────────────────────────
export function createProductAdProject(title = "Untitled Commercial") {
  return {
    id: `product-ad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    contentType: "product-ad",
    brand: {
      name: "",
      tagline: "",
      logoUrl: null,
      colors: { primary: "#0066FF", secondary: "#FFFFFF", accent: "#FFCC00" },
      fontFamily: "modern",
      tone: "tech",
      audience: "",
      usps: [],
      cta: "Shop Now",
      website: "",
      price: "",
    },
    product: {
      name: "",
      category: "",
      description: "",
      dnaUrl: null,
      views: {},
      locked: false,
    },
    shots: [],
    commercial: {
      voiceoverScript: "",
      voiceoverProvider: "google",
      voiceoverVoice: "en-US-Studio-O",
      voiceoverUrl: null,
      musicUrl: null,
      musicMood: "uplifting",
      musicVolume: 0.25,
      voiceoverVolume: 1.0,
      titleCard: { text: "", subtitle: "", durationMs: 1500, bg: "black", fg: "white" },
      endCard: { text: "Shop Now", subtitle: "", durationMs: 2000, bg: "black", fg: "white" },
      colorGrade: "tech",
      formats: ["16:9"],
      finalUrl: null,
    },
    settings: {
      // Image models
      imageModel: "afflunce-seedream-5",   // hero/storyboard shots (2K, sync, agency-grade)
      dnaModel: "nano-banana",             // 8-view DNA consistency (best identity preservation)
      // Video model — Seedance 2.0 Pro 1080p with native audio
      videoModel: "afflunce-seedance-2-pro",
      videoResolution: "1080p",
      generateAudio: false,                // can flip on for Seedance 1.5 Pro
      aspectRatio: "16:9",
      resolution: "1080p",
      targetDuration: 30,
    },
  };
}

export function createShot(shotNumber, archetypeId = "lifestyle") {
  const arch = getArchetype(archetypeId);
  return {
    id: `shot-${shotNumber}-${Date.now()}`,
    shotNumber,
    archetype: arch.id,
    description: arch.promptHook,
    duration: arch.duration,
    cameraMove: arch.cameraMove,
    lighting: arch.lighting,
    mood: arch.mood,
    transitionOut: arch.transitionOut,
    storyboardImage: null,
    takes: [],
    selectedTakeIdx: 0,
    finalClip: null,
    status: "empty",
  };
}

// ── Save / Load ─────────────────────────────────────────────────────────────
export function saveProject(project) {
  try { localStorage.setItem(`product_ad_${project.id}`, JSON.stringify(project)); } catch {}
}
export function loadProject(id) {
  try { const raw = localStorage.getItem(`product_ad_${id}`); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

// ── AI Director call ────────────────────────────────────────────────────────
export async function callProductDirector({ productName, productDescription, brand, targetDuration = 30, usps = [] }) {
  const res = await fetch(`${BACKEND}/api/v1/ai/product-director`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productName, productDescription, brand, targetDuration, usps }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Product Director failed: ${res.status} - ${t.slice(0, 150)}`);
  }
  const data = await res.json();
  return data.shotList || "";
}

// ── Parse Director response into shots ──────────────────────────────────────
export function parseShotList(text) {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const shots = [];
  let current = null;

  for (const line of lines) {
    const shotMatch = line.match(/^SHOT\s*(\d+)/i);
    if (shotMatch) {
      if (current) shots.push(current);
      current = { shotNumber: parseInt(shotMatch[1]), id: `shot-${shotMatch[1]}-${Date.now()}`, status: "empty", takes: [], selectedTakeIdx: 0 };
      continue;
    }
    if (!current) continue;

    const kv = line.match(/^(\w[\w\s]*?):\s*(.+)/);
    if (!kv) continue;
    const key = kv[1].toUpperCase().trim();
    const val = kv[2].trim();

    switch (key) {
      case "ARCHETYPE": current.archetype = val.toLowerCase(); break;
      case "DESCRIPTION": current.description = val; break;
      case "CAMERA": current.cameraMove = val; break;
      case "LIGHTING": current.lighting = val; break;
      case "MOOD": current.mood = val; break;
      case "DURATION": current.duration = parseInt(val) || 4; break;
      case "TRANSITION": current.transitionOut = val; break;
      case "VOICEOVER": current.voiceover = val !== "NONE" ? val : ""; break;
    }
  }
  if (current) shots.push(current);
  return shots;
}

// ── TTS ─────────────────────────────────────────────────────────────────────
export async function listVoices() {
  const res = await fetch(`${BACKEND}/api/v1/tts/voices`);
  if (!res.ok) return { providers: [] };
  return res.json();
}

export async function generateVoiceover({ text, voice, provider = "google", speed = 1.0 }) {
  const res = await fetch(`${BACKEND}/api/v1/tts/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice, provider, speed }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Voiceover generation failed: ${res.status} - ${t.slice(0, 150)}`);
  }
  const data = await res.json();
  return data.url;
}

// ── Commercial stitching ────────────────────────────────────────────────────
export async function stitchCommercial(payload) {
  const res = await fetch(`${BACKEND}/api/v1/stitch/commercial`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Stitch failed: ${res.status} - ${t.slice(0, 150)}`);
  }
  const submit = await res.json();
  if (submit.status === "completed" && submit.outputs) {
    return { status: "completed", outputs: submit.outputs };
  }
  // Poll
  const reqId = submit.request_id || submit.id;
  if (!reqId) return submit;
  return pollStitch(reqId);
}

async function pollStitch(requestId, maxAttempts = 600, interval = 2000) {
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise(r => setTimeout(r, interval));
    try {
      const res = await fetch(`${BACKEND}/api/v1/predictions/${requestId}/result`);
      if (!res.ok) continue;
      const data = await res.json();
      const status = data.status?.toLowerCase();
      if (status === "completed" || status === "succeeded") return data;
      if (status === "failed" || status === "error") throw new Error(data.error || "Stitch failed");
    } catch (e) {
      if (i === maxAttempts - 1) throw e;
    }
  }
  throw new Error("Stitch timed out");
}
