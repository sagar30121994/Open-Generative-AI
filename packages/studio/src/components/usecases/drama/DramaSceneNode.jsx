"use client";

import { memo, useState, useCallback } from "react";
import { Handle, Position, NodeToolbar } from "@xyflow/react";
import { CAMERAS, LIGHTING_TYPES, MOODS, TRANSITIONS, TIMES_OF_DAY, SHOT_TYPES, VIDEO_MODELS, LIPSYNC_MODELS } from "./dramaUtils.js";

function DramaSceneNode({ id, data, selected }) {
  const {
    sceneId, sceneNumber, description, status,
    storyboardImage, videoClip, lipSyncClip, audioFile,
    directorNotes = {}, characters = [],
    perSceneSettings = {},
    takeGroupId, isCanonicalTake,
    dialogue = [],
  } = data;

  const [showDirector, setShowDirector] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [showProduction, setShowProduction] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [localDescription, setLocalDescription] = useState(description);

  const isGenerating = status === "generating";
  const hasVideo = !!(videoClip || lipSyncClip);
  const finalClip = lipSyncClip || videoClip;

  const update = useCallback((updates) => data.onUpdateScene?.(sceneId, updates), [sceneId, data]);
  const updateMeta = useCallback((key, value) => {
    data.onUpdateScene?.(sceneId, {
      directorNotes: { ...directorNotes, [key]: value },
    });
  }, [sceneId, data, directorNotes]);
  const updateProd = useCallback((key, value) => {
    data.onUpdateScene?.(sceneId, {
      perSceneSettings: { ...perSceneSettings, [key]: value },
    });
  }, [sceneId, data, perSceneSettings]);

  return (
    <>
      <Handle type="target" position={Position.Left} className="!w-2 !h-2 !bg-[#d9ff00] !border !border-[#0a0a0a]" />
      <Handle type="source" position={Position.Right} className="!w-2 !h-2 !bg-[#d9ff00] !border !border-[#0a0a0a]" />

      {/* Hover toolbar */}
      <NodeToolbar isVisible={selected} position={Position.Top} offset={6}>
        <div className="flex gap-1 bg-[#0a0a0a] border border-white/10 rounded-xl p-1.5 shadow-2xl">
          <button onClick={() => data.onGenerateStoryboard?.(sceneId)} disabled={isGenerating}
            className="px-2.5 py-1 bg-[#d9ff00] text-black text-[10px] font-bold rounded-md hover:bg-[#c4e600] disabled:opacity-30">
            🖼️ Storyboard
          </button>
          {storyboardImage && (
            <>
              <button onClick={() => data.onEditStoryboard?.(sceneId)}
                className="px-2 py-1 bg-white/10 text-white text-[10px] font-bold rounded-md hover:bg-white/20">
                🎨
              </button>
              <button onClick={() => data.onGenerateVideo?.(sceneId)} disabled={isGenerating}
                className="px-2.5 py-1 bg-blue-500/30 text-blue-200 text-[10px] font-bold rounded-md hover:bg-blue-500/40 disabled:opacity-30">
                🎬 Film
              </button>
            </>
          )}
          {videoClip && (
            <button onClick={() => data.onSyncLipsync?.(sceneId)} disabled={isGenerating}
              className="px-2.5 py-1 bg-purple-500/30 text-purple-200 text-[10px] font-bold rounded-md hover:bg-purple-500/40 disabled:opacity-30">
              🗣️ Sync
            </button>
          )}
          <button onClick={() => data.onDuplicate?.(sceneId)}
            className="px-2 py-1 bg-white/5 text-white/60 text-[10px] font-bold rounded-md hover:bg-white/10" title="Duplicate">
            ⧉
          </button>
          <button onClick={() => data.onDelete?.(sceneId)}
            className="px-2 py-1 bg-red-500/15 text-red-400 text-[10px] font-bold rounded-md hover:bg-red-500/25" title="Delete">
            ✕
          </button>
        </div>
      </NodeToolbar>

      {/* Node body */}
      <div
        onContextMenu={(e) => { e.preventDefault(); data.onContextMenu?.(e, sceneId); }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }}
        onDrop={(e) => {
          e.preventDefault();
          const charId = e.dataTransfer.getData("character/id");
          if (charId) data.onPinCharacter?.(sceneId, charId);
        }}
        className={`w-[280px] bg-[#0a0a0a] border rounded-xl overflow-hidden transition-all shadow-xl ${
          selected ? "border-[#d9ff00]/60 shadow-[#d9ff00]/10" :
          isGenerating ? "border-[#d9ff00]/30 animate-pulse" :
          takeGroupId && !isCanonicalTake ? "border-amber-500/20 opacity-70" :
          "border-white/[0.08] hover:border-white/15"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-2.5 py-1.5 bg-white/[0.02] border-b border-white/[0.04]">
          <div className="flex items-center gap-1.5">
            <span className={`text-[10px] font-black ${
              isCanonicalTake ? "text-[#d9ff00]" : "text-amber-400"
            }`}>
              S{sceneNumber}{takeGroupId ? `·${isCanonicalTake ? "★" : "·"}` : ""}
            </span>
            {dialogue.length > 0 && <span className="text-[8px] text-purple-300/60">💬 {dialogue.length}</span>}
          </div>
          <div className="flex gap-0.5">
            <button onClick={() => setShowDirector(!showDirector)}
              className={`px-1.5 py-0.5 text-[9px] rounded ${showDirector ? "bg-[#d9ff00]/20 text-[#d9ff00]" : "text-white/30 hover:text-white/60"}`} title="Director controls">
              🎬
            </button>
            <button onClick={() => setShowAudio(!showAudio)}
              className={`px-1.5 py-0.5 text-[9px] rounded ${showAudio ? "bg-purple-500/20 text-purple-300" : "text-white/30 hover:text-white/60"}`} title="Audio + lipsync">
              🎤
            </button>
            <button onClick={() => setShowProduction(!showProduction)}
              className={`px-1.5 py-0.5 text-[9px] rounded ${showProduction ? "bg-blue-500/20 text-blue-300" : "text-white/30 hover:text-white/60"}`} title="Model + production">
              📝
            </button>
          </div>
        </div>

        {/* Preview — click to open ScenePreviewModal with full controls + sound */}
        <div
          className={`relative aspect-video bg-black/30 group/preview ${(finalClip || storyboardImage) ? "cursor-pointer" : ""}`}
          onClick={(e) => {
            if (finalClip || storyboardImage) {
              e.stopPropagation();
              data.onPreview?.(sceneId);
            }
          }}
        >
          {finalClip ? (
            <video
              src={finalClip}
              className="w-full h-full object-cover pointer-events-none"
              muted
              loop
              autoPlay
              playsInline
              onError={(e) => e.currentTarget.style.display = "none"}
            />
          ) : storyboardImage ? (
            <img src={storyboardImage} alt={`Scene ${sceneNumber}`} className="w-full h-full object-cover pointer-events-none" draggable={false} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/10 text-2xl pointer-events-none">🎬</div>
          )}

          {isGenerating && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center pointer-events-none">
              <span className="text-[#d9ff00] text-2xl animate-spin">◌</span>
            </div>
          )}

          {/* Hover overlay with ▶ Play indicator */}
          {(finalClip || storyboardImage) && !isGenerating && (
            <div className="absolute inset-0 bg-black/0 group-hover/preview:bg-black/30 transition-colors flex items-center justify-center pointer-events-none">
              <div className="opacity-0 group-hover/preview:opacity-100 transition-opacity bg-black/60 backdrop-blur-sm rounded-full w-12 h-12 flex items-center justify-center">
                <span className="text-[#d9ff00] text-xl ml-0.5">{finalClip ? "▶" : "🔍"}</span>
              </div>
            </div>
          )}

          {/* Character avatars */}
          {characters.length > 0 && (
            <div className="absolute top-1.5 left-1.5 flex -space-x-1">
              {characters.slice(0, 4).map((c, i) => (
                <div key={c.id} className="w-6 h-6 rounded-full border border-[#d9ff00]/40 bg-[#0a0a0a] overflow-hidden" title={c.name}>
                  {c.portraitUrl || c.faceDNAUrl ? (
                    <img src={c.faceDNAUrl || c.portraitUrl} alt={c.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[8px] text-white/40">{c.name?.[0]}</div>
                  )}
                </div>
              ))}
              {characters.length > 4 && (
                <div className="w-6 h-6 rounded-full bg-black/70 border border-white/20 flex items-center justify-center text-[8px] text-white/60">
                  +{characters.length - 4}
                </div>
              )}
            </div>
          )}

          {/* Status badges */}
          <div className="absolute bottom-1 right-1 flex gap-1">
            {finalClip && <span className="text-[8px] bg-green-500/80 text-white px-1 py-0.5 rounded">▶</span>}
            {audioFile && <span className="text-[8px] bg-purple-500/80 text-white px-1 py-0.5 rounded">🎤</span>}
            <span className="text-[8px] bg-black/70 text-white/80 px-1 py-0.5 rounded">{directorNotes.duration || 5}s</span>
          </div>

          {/* Take canonical radio */}
          {takeGroupId && (
            <button onClick={() => data.onMarkCanonical?.(sceneId)}
              className={`absolute top-1 right-1 w-5 h-5 rounded-full border-2 flex items-center justify-center text-[10px] ${
                isCanonicalTake ? "bg-[#d9ff00] border-[#d9ff00] text-black" : "bg-black/50 border-white/30 text-white/40 hover:border-white/60"
              }`} title={isCanonicalTake ? "Canonical take" : "Mark as canonical"}>
              {isCanonicalTake ? "★" : "○"}
            </button>
          )}
        </div>

        {/* Description */}
        <div className="px-2.5 py-1.5 border-b border-white/[0.04]">
          {editingDescription ? (
            <textarea
              value={localDescription}
              onChange={(e) => setLocalDescription(e.target.value)}
              onBlur={() => { setEditingDescription(false); update({ description: localDescription }); }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  setEditingDescription(false);
                  update({ description: localDescription });
                }
              }}
              autoFocus rows={3}
              className="w-full bg-black/30 border border-white/10 rounded p-1.5 text-[10px] text-white focus:outline-none focus:border-[#d9ff00]/30 resize-none"
            />
          ) : (
            <div onClick={() => { setLocalDescription(description); setEditingDescription(true); }}
              className="text-[10px] text-white/40 leading-relaxed cursor-text hover:text-white/60 line-clamp-2 min-h-[26px]">
              {description || <span className="italic text-white/15">Click to add scene...</span>}
            </div>
          )}
        </div>

        {/* 🎬 Director panel */}
        {showDirector && (
          <div className="px-2.5 py-2 border-b border-white/[0.04] bg-white/[0.01] space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <SelectMini label="Camera" value={directorNotes.camera} options={CAMERAS} onChange={(v) => updateMeta("camera", v)} />
              <SelectMini label="Lighting" value={directorNotes.lighting} options={LIGHTING_TYPES} onChange={(v) => updateMeta("lighting", v)} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <SelectMini label="Mood" value={directorNotes.mood} options={MOODS} onChange={(v) => updateMeta("mood", v)} />
              <SelectMini label="Time" value={directorNotes.timeOfDay} options={TIMES_OF_DAY} onChange={(v) => updateMeta("timeOfDay", v)} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <SelectMini label="Trans→" value={directorNotes.transitionOut} options={TRANSITIONS} onChange={(v) => updateMeta("transitionOut", v)} />
              <SelectMini label="Shot" value={directorNotes.shotType} options={SHOT_TYPES} onChange={(v) => updateMeta("shotType", v)} />
            </div>
            <div>
              <label className="text-[8px] font-bold text-white/30 uppercase block mb-0.5">Duration: {directorNotes.duration || 5}s</label>
              <input type="range" min="3" max="15" value={directorNotes.duration || 5}
                onChange={(e) => updateMeta("duration", parseInt(e.target.value))}
                className="w-full accent-[#d9ff00] h-3" />
            </div>
          </div>
        )}

        {/* 🎤 Audio panel */}
        {showAudio && (
          <div className="px-2.5 py-2 border-b border-white/[0.04] bg-purple-500/[0.02] space-y-1.5">
            <label className="block">
              <input type="file" accept="audio/*" className="hidden"
                onChange={(e) => e.target.files?.[0] && data.onUploadAudio?.(sceneId, e.target.files[0])} />
              <div className="px-2 py-1.5 border-2 border-dashed border-purple-500/20 rounded text-[9px] text-purple-300/70 hover:border-purple-500/40 transition-all text-center cursor-pointer">
                {audioFile ? "🎤 ✓ uploaded — replace" : "🎤 Upload dialogue audio"}
              </div>
            </label>
            {audioFile && <audio src={audioFile} controls className="w-full" style={{ height: 24 }} />}
            <SelectMini label="Lipsync model" value={perSceneSettings.lipSyncModel || ""}
              options={LIPSYNC_MODELS.map(m => m.id)} labels={LIPSYNC_MODELS.reduce((a, m) => ({...a, [m.id]: m.label}), {})}
              onChange={(v) => updateProd("lipSyncModel", v)} />
            <button onClick={() => data.onSyncLipsync?.(sceneId)} disabled={isGenerating}
              className="w-full py-1.5 bg-purple-500 text-white text-[10px] font-bold rounded hover:bg-purple-400 disabled:opacity-30 transition-all">
              🗣️ Sync Lipsync
            </button>
          </div>
        )}

        {/* 📝 Production panel */}
        {showProduction && (
          <div className="px-2.5 py-2 border-b border-white/[0.04] bg-blue-500/[0.02] space-y-1.5">
            <SelectMini label="Video model" value={perSceneSettings.model || ""}
              options={VIDEO_MODELS.map(m => m.id)} labels={VIDEO_MODELS.reduce((a, m) => ({...a, [m.id]: m.label}), {})}
              onChange={(v) => updateProd("model", v)} />
            <div className="grid grid-cols-2 gap-1.5">
              <SelectMini label="Resolution" value={perSceneSettings.resolution || ""} options={["480p", "720p", "1080p"]}
                onChange={(v) => updateProd("resolution", v)} />
              <SelectMini label="Aspect" value={perSceneSettings.aspectRatio || ""} options={["16:9", "9:16", "1:1", "4:3", "3:4"]}
                onChange={(v) => updateProd("aspectRatio", v)} />
            </div>
            <label className="flex items-center gap-1.5 text-[9px] text-white/50 cursor-pointer">
              <input type="checkbox" checked={!!perSceneSettings.generateAudio} onChange={(e) => updateProd("generateAudio", e.target.checked)}
                className="accent-[#d9ff00]" />
              Generate native audio (Seedance only)
            </label>
            <div className="flex gap-1.5">
              <button onClick={() => data.onGenerateStoryboard?.(sceneId)} disabled={isGenerating}
                className="flex-1 py-1.5 bg-[#d9ff00] text-black text-[10px] font-bold rounded hover:bg-[#c4e600] disabled:opacity-30">
                🖼️ Storyboard
              </button>
              <button onClick={() => data.onGenerateVideo?.(sceneId)} disabled={isGenerating || !storyboardImage}
                className="flex-1 py-1.5 bg-blue-500 text-white text-[10px] font-bold rounded hover:bg-blue-400 disabled:opacity-30">
                🎬 Film I2V
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// Tiny inline select component
function SelectMini({ label, value, options, labels = {}, onChange }) {
  return (
    <div>
      <label className="text-[8px] font-bold text-white/25 uppercase block mb-0.5">{label}</label>
      <select value={value || ""} onChange={(e) => onChange(e.target.value)}
        className="w-full bg-black/40 border border-white/[0.08] rounded px-1 py-0.5 text-[9px] text-white/70 focus:outline-none">
        <option value="" className="bg-[#0a0a0a]">—</option>
        {options.map(o => <option key={o} value={o} className="bg-[#0a0a0a]">{labels[o] || o}</option>)}
      </select>
    </div>
  );
}

export default memo(DramaSceneNode);
