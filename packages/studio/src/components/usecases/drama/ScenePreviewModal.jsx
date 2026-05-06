"use client";

import { useState, useRef, useEffect, useCallback } from "react";

export default function ScenePreviewModal({ scene, onClose, onSelectClip }) {
  if (!scene) return null;

  const clips = [
    scene.lipSyncClip && { kind: "lipSync", label: "Lipsynced", url: scene.lipSyncClip },
    scene.videoClip && { kind: "video", label: "Video", url: scene.videoClip },
    scene.storyboardImage && { kind: "image", label: "Storyboard", url: scene.storyboardImage },
  ].filter(Boolean);

  const [activeIdx, setActiveIdx] = useState(0);
  const videoRef = useRef(null);
  const active = clips[activeIdx];

  // Esc to close
  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  // Reset to first clip when scene changes
  useEffect(() => { setActiveIdx(0); }, [scene?.id]);

  const handleDownload = useCallback(() => {
    if (!active?.url) return;
    const a = document.createElement("a");
    a.href = active.url;
    a.download = `scene-${scene.sceneNumber}-${active.kind}.${active.kind === "image" ? "png" : "mp4"}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, [active, scene]);

  if (!active) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/95 backdrop-blur-2xl flex flex-col"
      onClick={onClose}
    >
      {/* Top bar */}
      <div className="h-12 flex items-center justify-between px-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-[#d9ff00]">Scene {scene.sceneNumber}</span>
          {scene.location && <span className="text-xs text-white/40">· {scene.location}</span>}
          <span className="text-[10px] text-white/30">{scene.directorNotes?.duration || 5}s</span>
        </div>
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {/* Clip switcher */}
          {clips.length > 1 && (
            <div className="flex gap-1 bg-white/5 rounded-lg p-0.5">
              {clips.map((c, i) => (
                <button
                  key={c.kind}
                  onClick={() => setActiveIdx(i)}
                  className={`px-3 py-1 rounded-md text-[10px] font-bold transition-all ${
                    i === activeIdx ? "bg-[#d9ff00] text-black" : "text-white/50 hover:text-white/80"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={handleDownload}
            className="px-3 py-1.5 bg-white/5 text-white/60 text-[10px] font-bold rounded-lg hover:bg-white/10"
          >
            ↓ Download
          </button>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/5 text-white/60 hover:text-white hover:bg-white/10 flex items-center justify-center"
            title="Close (Esc)"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Player */}
      <div className="flex-1 flex items-center justify-center p-6 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {active.kind === "image" ? (
          <img
            src={active.url}
            alt={`Scene ${scene.sceneNumber}`}
            className="max-h-full max-w-full rounded-2xl shadow-2xl object-contain"
            draggable={false}
          />
        ) : (
          <video
            ref={videoRef}
            key={active.url}
            src={active.url}
            controls
            autoPlay
            className="max-h-full max-w-full rounded-2xl shadow-2xl"
            playsInline
          />
        )}
      </div>

      {/* Bottom: scene description */}
      {scene.description && (
        <div className="px-6 pb-4 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
          <div className="max-w-4xl mx-auto bg-white/[0.04] border border-white/[0.06] rounded-xl p-3 text-xs text-white/60 leading-relaxed">
            {scene.description}
            {scene.dialogue?.length > 0 && (
              <div className="mt-2 pt-2 border-t border-white/[0.04] space-y-0.5">
                {scene.dialogue.map((d, i) => (
                  <p key={i} className="text-[11px]">
                    <span className="text-purple-300 font-bold">{d.character}:</span> "{d.line}"
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
