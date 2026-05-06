"use client";

import { useState, useCallback } from "react";
import StoryboardCanvas from "./canvas/StoryboardCanvas";

const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";

const TEMPLATES = [
  {
    id: "detective-noir", title: "Detective Noir", icon: "🕵️",
    script: "Scene 1: Wide shot of a rain-soaked city at night. Neon signs reflect off wet pavement.\n\nScene 2: Close-up of a detective's weathered face, illuminated by headlights.\n\nScene 3: The detective enters a dimly lit bookshop. Dust floats in light.\n\nScene 4: She discovers a hidden room behind a bookshelf with photos and red string.\n\nScene 5: The detective stands at a rooftop, city lights below, dawn breaking.",
  },
  {
    id: "space-odyssey", title: "Space Odyssey", icon: "🚀",
    script: "Scene 1: A massive space station orbiting Earth, sunlight on solar panels.\n\nScene 2: An astronaut floats through a corridor inside the station.\n\nScene 3: A mysterious signal pulses from a nearby asteroid. Red alert.\n\nScene 4: The astronaut approaches the asteroid in a shuttle. Alien patterns glow.\n\nScene 5: She stands on the asteroid surface, looking up at the stars.",
  },
  {
    id: "heist", title: "The Heist", icon: "💰",
    script: "Scene 1: Aerial view of a gleaming casino at night. Fountains and lights.\n\nScene 2: Five people around a table in a warehouse, blueprints spread out.\n\nScene 3: Hands cracking a high-tech vault, green laser grid.\n\nScene 4: Security room with monitors as the team moves through air ducts.\n\nScene 5: The team walks through the lobby with briefcases as fireworks explode.",
  },
  {
    id: "fairy-tale", title: "Enchanted Forest", icon: "🧚",
    script: "Scene 1: A girl discovers a glowing door in the roots of an ancient oak.\n\nScene 2: She enters a world of floating islands and crystal waterfalls.\n\nScene 3: A dragon on a crystal mountain offers her a riddle.\n\nScene 4: She crosses a vine bridge over a cloudy chasm with flying fish.\n\nScene 5: In a clearing, she sits on a flower throne and the forest blooms.",
  },
];

export default function StoryboardUseCase({ onBack }) {
  const [mode, setMode] = useState("setup"); // "setup" or "canvas"
  const [script, setScript] = useState("");
  const [scenes, setScenes] = useState([]);
  const [characterDesc, setCharacterDesc] = useState("");
  const [optimizing, setOptimizing] = useState(false);

  const handleTemplate = (t) => setScript(t.script);

  const parseScenes = (text) => {
    return text.split(/\n\n+/).filter(s => s.trim()).map(s => s.trim());
  };

  const handleOptimizeAndOpen = useCallback(async () => {
    if (!script.trim()) return;
    setOptimizing(true);

    try {
      const res = await fetch(`${BACKEND}/api/v1/ai/story-director`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script, style: "Cinematic" }),
      });
      const data = await res.json();

      if (data.optimized) {
        const lines = data.optimized.split("\n");
        const charLine = lines.find(l => l.trim().startsWith("CHARACTER:"));
        if (charLine) setCharacterDesc(charLine.replace("CHARACTER:", "").trim());

        const sceneLines = lines.filter(l => /^SCENE\s*\d+/i.test(l.trim()));
        if (sceneLines.length > 0) {
          setScenes(sceneLines.map(l => l.replace(/^SCENE\s*\d+[:\-.\s]*/i, "").trim()));
        } else {
          setScenes(parseScenes(data.optimized));
        }
      } else {
        setScenes(parseScenes(script));
      }
    } catch {
      setScenes(parseScenes(script));
    } finally {
      setOptimizing(false);
      setMode("canvas");
    }
  }, [script]);

  const handleOpenDirect = () => {
    setScenes(parseScenes(script));
    setMode("canvas");
  };

  // ── Canvas Mode ──
  if (mode === "canvas") {
    return (
      <div className="h-full flex flex-col">
        {/* Thin back bar */}
        <div className="h-10 bg-[#0a0a0a] border-b border-white/[0.04] flex items-center px-4 flex-shrink-0">
          <button onClick={() => setMode("setup")} className="text-xs text-white/30 hover:text-white/60 flex items-center gap-1">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            Back to Script
          </button>
          <span className="mx-3 text-white/10">|</span>
          <span className="text-xs text-white/20">{scenes.length} scenes loaded</span>
        </div>

        {/* Canvas fills remaining space */}
        <div className="flex-1">
          <StoryboardCanvas
            initialScenes={scenes}
            characterDesc={characterDesc}
          />
        </div>
      </div>
    );
  }

  // ── Setup Mode (script entry) ──
  return (
    <div className="h-full overflow-auto custom-scrollbar bg-[#030303]">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 flex items-center gap-4">
        <button onClick={onBack} className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-all">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <div>
          <h1 className="text-2xl font-black text-white">Storyboard Canvas</h1>
          <p className="text-sm text-white/40">Write your script → AI optimizes it → open in visual canvas editor</p>
        </div>
      </div>

      {/* Templates */}
      <div className="px-6 pb-4">
        <p className="text-[10px] font-bold text-white/30 uppercase tracking-wider mb-2">Quick Start</p>
        <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-hide">
          {TEMPLATES.map((t) => (
            <button key={t.id} onClick={() => handleTemplate(t)}
              className="flex-shrink-0 group w-40 bg-white/[0.02] border border-white/[0.05] rounded-xl p-3 text-left hover:border-[#d9ff00]/40 transition-all">
              <span className="text-xl">{t.icon}</span>
              <h4 className="text-xs font-bold text-white/80 mt-1.5 group-hover:text-[#d9ff00]">{t.title}</h4>
            </button>
          ))}
        </div>
      </div>

      {/* Script Input */}
      <div className="px-6 pb-8">
        <div className="bg-white/[0.015] border border-white/[0.06] rounded-2xl p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-white/50 uppercase tracking-wider">Script</label>
              {parseScenes(script).length > 0 && (
                <span className="text-[10px] font-mono text-[#d9ff00]/60 bg-[#d9ff00]/5 px-2 py-0.5 rounded-full">
                  {parseScenes(script).length} scenes
                </span>
              )}
            </div>
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder={"Scene 1: A detective walks through rain-soaked streets...\n\nScene 2: She enters an old bookshop...\n\nScene 3: Behind a shelf, she finds a hidden room..."}
              rows={12}
              className="w-full bg-black/30 border border-white/[0.06] rounded-xl p-4 text-sm text-white placeholder:text-white/10 focus:outline-none focus:border-[#d9ff00]/30 resize-none font-mono leading-relaxed"
            />
          </div>

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleOptimizeAndOpen}
              disabled={optimizing || !script.trim()}
              className="h-14 rounded-xl bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-500/30 text-white font-bold text-sm hover:from-purple-500/30 hover:to-blue-500/30 disabled:opacity-30 transition-all flex items-center justify-center gap-2"
            >
              {optimizing ? <><span className="animate-spin">◌</span> AI Optimizing...</> : <>🧠 AI Optimize → Open Canvas</>}
            </button>

            <button
              onClick={handleOpenDirect}
              disabled={!script.trim()}
              className="h-14 rounded-xl bg-[#d9ff00] text-black font-black text-sm hover:bg-[#c4e600] disabled:opacity-30 transition-all flex items-center justify-center gap-2"
            >
              🎬 Open Canvas Directly
            </button>
          </div>
        </div>
      </div>

      {/* Preview of what canvas looks like */}
      <div className="px-6 pb-12 text-center">
        <div className="py-8 border border-dashed border-white/[0.04] rounded-2xl">
          <span className="text-4xl mb-3 block">🖼️</span>
          <p className="text-sm text-white/20">Your storyboard canvas will open with</p>
          <p className="text-xs text-white/10 mt-1">Drag-and-drop frames • Per-frame AI editing • Drawing tools • Zoom & pan</p>
        </div>
      </div>
    </div>
  );
}
