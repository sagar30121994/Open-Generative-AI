"use client";

import { useState } from "react";
import { t2iModels, isModelAvailable } from "../../../models.js";

const STYLES = [
  { id: "cinematic", label: "🎬 Cinematic", suffix: "cinematic storyboard frame, movie scene, dramatic lighting" },
  { id: "animation", label: "🎨 Animation", suffix: "animation storyboard, Pixar Disney style, colorful" },
  { id: "sketch", label: "✏️ Sketch", suffix: "pencil sketch storyboard, hand-drawn, graphite" },
  { id: "noir", label: "🌑 Noir", suffix: "film noir, black and white, dramatic shadows" },
  { id: "anime", label: "🌸 Anime", suffix: "anime style, Japanese animation" },
  { id: "watercolor", label: "💧 Watercolor", suffix: "watercolor painting, soft washes" },
];

export { STYLES };

export default function CanvasToolbar({
  onGenerateAll,
  onAIDirector,
  onAddFrame,
  onExport,
  onOpenLoras,
  isGenerating,
  isOptimizing,
  style,
  onStyleChange,
  model,
  onModelChange,
  frameCount,
  completedCount,
  activeLoraCount = 0,
}) {
  const [showModelPicker, setShowModelPicker] = useState(false);
  const availableModels = t2iModels.filter(m => isModelAvailable(m.endpoint || m.id));
  const modelName = t2iModels.find(m => m.id === model)?.name || "Select model";

  return (
    <div className="absolute top-0 left-0 right-0 z-20 bg-[#0a0a0a]/90 backdrop-blur-xl border-b border-white/[0.06] px-4 py-2.5 flex items-center justify-between gap-3">

      {/* Left: Main actions */}
      <div className="flex items-center gap-2">
        <button onClick={onAIDirector} disabled={isOptimizing || isGenerating}
          className="px-3 py-2 bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-500/30 text-white text-xs font-bold rounded-xl hover:from-purple-500/30 hover:to-blue-500/30 disabled:opacity-30 transition-all flex items-center gap-1.5">
          {isOptimizing ? <><span className="animate-spin">◌</span> Optimizing...</> : <>🧠 AI Director</>}
        </button>

        <button onClick={onGenerateAll} disabled={isGenerating || frameCount === 0}
          className="px-3 py-2 bg-[#d9ff00] text-black text-xs font-black rounded-xl hover:bg-[#c4e600] disabled:opacity-30 transition-all flex items-center gap-1.5">
          {isGenerating ? <><span className="animate-spin">◌</span> Generating...</> : <>⚡ Generate All</>}
        </button>

        <button onClick={onAddFrame}
          className="px-3 py-2 bg-white/5 text-white/70 text-xs font-bold rounded-xl hover:bg-white/10 border border-white/[0.06] transition-all">
          ➕ Add Frame
        </button>

        <button onClick={onOpenLoras}
          className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all flex items-center gap-1.5 ${
            activeLoraCount > 0
              ? "bg-purple-500/20 border-purple-500/30 text-purple-300 hover:bg-purple-500/30"
              : "bg-white/5 text-white/70 border-white/[0.06] hover:bg-white/10"
          }`}>
          🎨 LoRA{activeLoraCount > 0 ? ` (${activeLoraCount})` : "s"}
        </button>
      </div>

      {/* Center: Style + Model */}
      <div className="flex items-center gap-2">
        {/* Style pills */}
        <div className="flex gap-1 bg-white/[0.03] rounded-xl p-1 border border-white/[0.04]">
          {STYLES.map(s => (
            <button key={s.id} onClick={() => onStyleChange(s)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                style.id === s.id ? "bg-[#d9ff00] text-black" : "text-white/40 hover:text-white/70 hover:bg-white/5"
              }`}>{s.label}</button>
          ))}
        </div>

        {/* Model picker */}
        <div className="relative">
          <button onClick={() => setShowModelPicker(!showModelPicker)}
            className="px-3 py-1.5 bg-white/[0.03] border border-white/[0.06] rounded-xl text-[10px] text-white/60 hover:border-white/10 transition-all flex items-center gap-1 max-w-[150px]">
            <span className="truncate">{modelName}</span>
            <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6"/></svg>
          </button>
          {showModelPicker && (
            <div className="absolute z-50 mt-1 right-0 w-56 max-h-48 overflow-auto bg-[#0a0a0a] border border-white/10 rounded-xl shadow-2xl">
              {availableModels.map((m) => (
                <button key={m.id} onClick={() => { onModelChange(m.id); setShowModelPicker(false); }}
                  className={`w-full text-left px-3 py-2 text-[10px] hover:bg-white/5 ${m.id === model ? "text-[#d9ff00]" : "text-white/60"}`}>{m.name}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Status + Export */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-mono text-white/30">
          {completedCount}/{frameCount} frames
        </span>
        {completedCount > 0 && (
          <button onClick={onExport}
            className="px-3 py-1.5 bg-white/5 text-white/60 text-[10px] font-bold rounded-xl hover:bg-white/10 border border-white/[0.06] transition-all">
            📥 Export
          </button>
        )}
      </div>
    </div>
  );
}
