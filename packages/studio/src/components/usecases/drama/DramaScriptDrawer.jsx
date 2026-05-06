"use client";

import { useState } from "react";
import { GENRES } from "./dramaUtils.js";

export default function DramaScriptDrawer({
  open,
  onClose,
  script, onScriptChange,
  genre, onGenreChange,
  logline, onLoglineChange,
  onRunDirector,
  isOptimizing,
  status,
}) {
  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm transition-opacity"
      />

      {/* Drawer */}
      <div className="fixed top-0 left-0 bottom-0 z-[81] w-[480px] bg-[#0a0a0a] border-r border-white/10 shadow-2xl flex flex-col animate-slide-in-left">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-white">📜 Script & Cast</h2>
            <p className="text-[10px] text-white/40 mt-0.5">AI Director extracts characters + scenes</p>
          </div>
          <button onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white">
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-5 space-y-4">
          {/* Genre + Logline */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[9px] font-bold text-white/40 uppercase block mb-1">Genre</label>
              <select value={genre} onChange={(e) => onGenreChange(e.target.value)}
                className="w-full bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1.5 text-[11px] text-white/70 focus:outline-none focus:border-[#d9ff00]/30">
                {GENRES.map(g => <option key={g.id} value={g.id} className="bg-[#0a0a0a]">{g.label}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="text-[9px] font-bold text-white/40 uppercase block mb-1">Logline</label>
              <input value={logline} onChange={(e) => onLoglineChange(e.target.value)}
                placeholder="One sentence summary..."
                className="w-full bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-[#d9ff00]/30" />
            </div>
          </div>

          {/* Script */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[9px] font-bold text-white/40 uppercase">Script</label>
              <span className="text-[9px] text-white/20">{script?.length || 0} chars</span>
            </div>
            <textarea value={script} onChange={(e) => onScriptChange(e.target.value)}
              placeholder={"Paste your script or story here.\n\nINT. BOOKSHOP - NIGHT\n\nDETECTIVE SARAH examines a dusty shelf...\n\nOr a free-form synopsis. The AI Director will detect every named character + break into scenes."}
              rows={20}
              className="w-full bg-black/30 border border-white/[0.06] rounded-xl p-3 text-[11px] text-white placeholder:text-white/15 focus:outline-none focus:border-[#d9ff00]/30 resize-none font-mono leading-relaxed" />
          </div>

          {/* Run AI Director */}
          <button onClick={onRunDirector} disabled={isOptimizing || !script?.trim()}
            className="w-full h-12 rounded-xl bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-500/40 text-white font-bold text-sm hover:from-purple-500/30 hover:to-blue-500/30 disabled:opacity-30 transition-all flex items-center justify-center gap-2">
            {isOptimizing ? <><span className="animate-spin">◌</span> AI Director analyzing...</> : <>🧠 AI Director — Detect Characters & Scenes</>}
          </button>

          {status && (
            <p className="text-[10px] text-[#d9ff00]/70 text-center">{status}</p>
          )}

          <div className="text-[9px] text-white/20 leading-relaxed pt-2">
            <p>The AI Director will:</p>
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              <li>Detect every named character with rich appearance descriptions</li>
              <li>Break the story into 5–12 cinematic scenes</li>
              <li>Set camera, lighting, mood, transitions per scene</li>
              <li>Populate the canvas + cast sidebar</li>
            </ul>
          </div>
        </div>
      </div>

      <style jsx global>{`
        @keyframes slide-in-left {
          from { transform: translateX(-100%); }
          to { transform: translateX(0); }
        }
        .animate-slide-in-left { animation: slide-in-left 0.2s ease-out; }
      `}</style>
    </>
  );
}
