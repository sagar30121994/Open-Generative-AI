"use client";

import { useState, useMemo } from "react";

export default function DramaTimelineRail({ scenes, nodes, onSelectScene, onExport }) {
  const [playing, setPlaying] = useState(false);
  const [playIdx, setPlayIdx] = useState(0);

  // Order scenes by canvas X position. Only canonical takes appear.
  const orderedClips = useMemo(() => {
    const nodesByScene = new Map(nodes.map(n => [n.data.sceneId, n]));
    return scenes
      .filter(s => s.isCanonicalTake !== false)
      .map(s => {
        const n = nodesByScene.get(s.id);
        return n ? { ...s, _x: n.position.x, _y: n.position.y } : null;
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (Math.abs(a._y - b._y) > 50) return a._y - b._y;
        return a._x - b._x;
      });
  }, [scenes, nodes]);

  const totalDuration = orderedClips.reduce((sum, s) => sum + (s.directorNotes?.duration || 5), 0);
  const filmedCount = orderedClips.filter(s => s.videoClip || s.lipSyncClip).length;
  const playableClips = orderedClips.filter(s => s.videoClip || s.lipSyncClip);

  const transitionIcon = (t) => {
    if (!t || t === "Cut") return "✂";
    if (t.toLowerCase().includes("fade")) return "◼";
    if (t.toLowerCase().includes("dissolve")) return "~";
    return "→";
  };

  return (
    <>
      <div className="h-24 bg-[#0a0a0a] border-t border-white/[0.06] flex flex-col flex-shrink-0">
        {/* Top bar */}
        <div className="h-7 px-3 flex items-center justify-between border-b border-white/[0.04]">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold text-white/50 uppercase">Timeline</span>
            <span className="text-[9px] text-white/25 font-mono">
              {filmedCount}/{orderedClips.length} clips · ~{totalDuration}s
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => { setPlaying(true); setPlayIdx(0); }}
              disabled={playableClips.length === 0}
              className="px-3 py-0.5 bg-[#d9ff00] text-black text-[10px] font-black rounded hover:bg-[#c4e600] disabled:opacity-30 transition-all">
              ▶ Play Episode
            </button>
            <button onClick={() => onExport?.()}
              disabled={filmedCount === 0}
              className="px-2 py-0.5 bg-white/5 text-white/50 text-[9px] font-bold rounded hover:bg-white/10 disabled:opacity-30">
              📥 Export
            </button>
          </div>
        </div>

        {/* Clip strip */}
        <div className="flex-1 flex items-center px-3 gap-1 overflow-x-auto scrollbar-thin">
          {orderedClips.map((clip, i) => {
            const duration = clip.directorNotes?.duration || 5;
            const widthPx = Math.max(56, Math.min(140, duration * 11));
            const hasVideo = !!(clip.videoClip || clip.lipSyncClip);
            return (
              <div key={clip.id} className="flex items-center">
                <button
                  onClick={() => onSelectScene?.(clip.id)}
                  style={{ width: widthPx }}
                  className={`group relative h-14 rounded-lg overflow-hidden border transition-all ${
                    hasVideo ? "border-[#d9ff00]/30 hover:border-[#d9ff00]/60" : "border-white/[0.06] hover:border-white/15"
                  }`}
                >
                  {clip.storyboardImage ? (
                    <img src={clip.storyboardImage} className="w-full h-full object-cover" alt={`S${clip.sceneNumber}`} />
                  ) : (
                    <div className="w-full h-full bg-white/[0.02] flex items-center justify-center">
                      <span className="text-[9px] text-white/20">S{clip.sceneNumber}</span>
                    </div>
                  )}
                  <div className="absolute top-0.5 left-0.5 px-1 py-0 bg-black/70 rounded text-[8px] font-bold text-white">
                    S{clip.sceneNumber}
                  </div>
                  <div className="absolute bottom-0.5 right-0.5 flex gap-0.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${clip.storyboardImage ? "bg-blue-400" : "bg-white/10"}`} />
                    <span className={`w-1.5 h-1.5 rounded-full ${clip.videoClip ? "bg-green-400" : "bg-white/10"}`} />
                    <span className={`w-1.5 h-1.5 rounded-full ${clip.lipSyncClip ? "bg-purple-400" : "bg-white/10"}`} />
                  </div>
                  <div className="absolute bottom-0.5 left-0.5 text-[8px] text-white/60 font-mono">{duration}s</div>
                </button>
                {i < orderedClips.length - 1 && (
                  <span className="text-[9px] text-amber-400/40 mx-0.5 font-bold" title={clip.directorNotes?.transitionOut || "Cut"}>
                    {transitionIcon(clip.directorNotes?.transitionOut)}
                  </span>
                )}
              </div>
            );
          })}

          {orderedClips.length === 0 && (
            <span className="text-[10px] text-white/15 italic">Add scenes to populate the timeline</span>
          )}
        </div>
      </div>

      {/* Episode player modal */}
      {playing && playableClips.length > 0 && (
        <div className="fixed inset-0 z-[120] bg-black/95 backdrop-blur-xl flex items-center justify-center"
          onClick={() => setPlaying(false)}>
          <div className="relative max-w-5xl w-full mx-6" onClick={(e) => e.stopPropagation()}>
            <video
              key={playableClips[playIdx]?.id}
              src={playableClips[playIdx]?.lipSyncClip || playableClips[playIdx]?.videoClip}
              autoPlay controls
              onEnded={() => {
                if (playIdx < playableClips.length - 1) setPlayIdx(playIdx + 1);
                else setPlaying(false);
              }}
              className="w-full rounded-2xl shadow-2xl"
            />
            <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-sm rounded px-2 py-1 flex items-center gap-2">
              <span className="text-xs text-[#d9ff00] font-bold">Scene {playableClips[playIdx]?.sceneNumber}</span>
              <span className="text-[10px] text-white/40">{playIdx + 1}/{playableClips.length}</span>
            </div>
            <button onClick={() => setPlaying(false)}
              className="absolute top-3 right-3 w-9 h-9 bg-black/70 backdrop-blur-sm rounded-lg text-white/70 hover:text-white">
              ✕
            </button>
            <div className="absolute -bottom-8 left-0 right-0 h-1 bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-[#d9ff00] transition-all" style={{ width: `${((playIdx + 1) / playableClips.length) * 100}%` }} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
