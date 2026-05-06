"use client";

import { memo, useState, useCallback } from "react";
import { Handle, Position, NodeToolbar } from "@xyflow/react";

// Director-level camera/shot presets
const CAMERA_ANGLES = ["Wide Shot", "Medium Shot", "Close-Up", "Extreme Close-Up", "Over-the-Shoulder", "Dutch Angle", "Bird's Eye", "Low Angle", "Tracking Shot", "Establishing Shot"];
const LIGHTING = ["Natural", "Dramatic", "Soft", "Hard", "Backlit", "Silhouette", "Neon", "Candlelight", "Golden Hour", "Moonlight", "Studio", "Low-Key", "High-Key"];
const MOODS = ["Neutral", "Tense", "Romantic", "Eerie", "Heroic", "Melancholic", "Joyful", "Mysterious", "Chaotic", "Serene", "Ominous", "Hopeful"];
const TRANSITIONS = ["Cut", "Fade to Black", "Fade In", "Dissolve", "Wipe", "Cross-Fade", "Match Cut", "Jump Cut", "Smash Cut", "Iris"];
const TIMES_OF_DAY = ["Dawn", "Morning", "Midday", "Afternoon", "Golden Hour", "Dusk", "Night", "Midnight", "Blue Hour"];

function SmallSelect({ value, options, onChange, label, color = "#d9ff00" }) {
  return (
    <div className="relative">
      <label className="text-[8px] font-bold text-white/25 uppercase block mb-0.5">{label}</label>
      <select value={value || ""} onChange={(e) => onChange(e.target.value)}
        className="w-full bg-black/40 border border-white/[0.08] rounded-lg px-2 py-1 text-[10px] text-white/70 focus:outline-none focus:border-[color]/30 appearance-none cursor-pointer hover:border-white/15"
        style={{ "--tw-ring-color": color }}>
        <option value="" className="bg-[#0a0a0a]">—</option>
        {options.map(o => <option key={o} value={o} className="bg-[#0a0a0a]">{o}</option>)}
      </select>
    </div>
  );
}

function FrameNode({ id, data, selected }) {
  const {
    index, scene, imageUrl, status,
    cameraAngle, lighting, mood, transition, timeOfDay,
    duration, audioNotes, actionNotes,
  } = data;

  const [editingPrompt, setEditingPrompt] = useState(false);
  const [promptText, setPromptText] = useState(scene || "");
  const [showDirector, setShowDirector] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [localAudioNotes, setLocalAudioNotes] = useState(audioNotes || "");
  const [localActionNotes, setLocalActionNotes] = useState(actionNotes || "");
  const [localDuration, setLocalDuration] = useState(duration || 3);

  const isGenerating = status === "generating";
  const isEmpty = status === "empty" && !imageUrl;
  const isComplete = status === "complete" || !!imageUrl;

  const handlePromptSave = useCallback(() => {
    setEditingPrompt(false);
    data.onUpdateScene?.(id, promptText);
  }, [id, promptText, data]);

  const handleMetaChange = useCallback((key, value) => {
    data.onUpdateMeta?.(id, key, value);
  }, [id, data]);

  return (
    <>
      <Handle type="target" position={Position.Left} className="!w-3 !h-3 !bg-[#d9ff00] !border-2 !border-[#0a0a0a]" />
      <Handle type="source" position={Position.Right} className="!w-3 !h-3 !bg-[#d9ff00] !border-2 !border-[#0a0a0a]" />

      {/* Toolbar */}
      <NodeToolbar isVisible={selected} position={Position.Top} offset={8}>
        <div className="flex gap-1 bg-[#0a0a0a] border border-white/10 rounded-xl p-1.5 shadow-2xl">
          <button onClick={() => data.onGenerate?.(id)} disabled={isGenerating}
            className="px-3 py-1.5 bg-[#d9ff00] text-black text-[10px] font-bold rounded-lg hover:bg-[#c4e600] disabled:opacity-30">
            {isGenerating ? "◌" : "⚡"} Generate
          </button>
          {isComplete && (
            <>
              <button onClick={() => data.onEdit?.(id)} className="px-3 py-1.5 bg-white/10 text-white text-[10px] font-bold rounded-lg hover:bg-white/20">🎨 Draw</button>
              <button onClick={() => data.onAIEdit?.(id)} className="px-3 py-1.5 bg-purple-500/20 text-purple-300 text-[10px] font-bold rounded-lg hover:bg-purple-500/30">🧠 AI Edit</button>
              <button onClick={() => data.onGenerate?.(id)} className="px-3 py-1.5 bg-white/10 text-white text-[10px] font-bold rounded-lg hover:bg-white/20">↻ Redo</button>
            </>
          )}
          <button onClick={() => data.onDuplicate?.(id)} className="px-2 py-1.5 bg-white/10 text-white text-[10px] font-bold rounded-lg hover:bg-white/20">⧉</button>
          <button onClick={() => data.onDelete?.(id)} className="px-2 py-1.5 bg-red-500/10 text-red-400 text-[10px] font-bold rounded-lg hover:bg-red-500/20">✕</button>
        </div>
      </NodeToolbar>

      {/* Node body */}
      <div className={`w-[420px] bg-[#0a0a0a] border rounded-2xl overflow-hidden transition-all shadow-xl ${
        selected ? "border-[#d9ff00]/60 shadow-[#d9ff00]/10" :
        isGenerating ? "border-[#d9ff00]/30" :
        "border-white/[0.08] hover:border-white/15"
      }`}>

        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 bg-white/[0.02] border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${
              isComplete ? "bg-[#d9ff00] text-black" : isGenerating ? "bg-[#d9ff00]/30 text-[#d9ff00] animate-pulse" : "bg-white/10 text-white/40"
            }`}>{index}</span>
            <span className="text-[11px] font-semibold text-white/60 truncate max-w-[220px]">
              {scene ? scene.replace(/^scene\s*\d+[:\-.\s]*/i, "").slice(0, 40) : "Empty frame"}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {/* Director/Notes toggles */}
            <button onClick={() => setShowDirector(!showDirector)}
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-all ${showDirector ? "bg-[#d9ff00]/20 text-[#d9ff00]" : "text-white/20 hover:text-white/40"}`}>
              🎬
            </button>
            <button onClick={() => setShowNotes(!showNotes)}
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-all ${showNotes ? "bg-blue-500/20 text-blue-300" : "text-white/20 hover:text-white/40"}`}>
              📝
            </button>
            {/* Duration badge */}
            <span className="text-[9px] font-mono text-white/20 bg-white/5 px-1.5 py-0.5 rounded">{localDuration}s</span>
            {/* Transition badge */}
            {transition && <span className="text-[8px] font-bold text-amber-400/60 bg-amber-500/10 px-1.5 py-0.5 rounded">{transition}</span>}
          </div>
        </div>

        {/* Image area */}
        <div className="relative aspect-video bg-black/30">
          {isComplete && imageUrl && (
            <img src={imageUrl} alt={`Frame ${index}`} className="w-full h-full object-cover" draggable={false} />
          )}
          {isEmpty && !isGenerating && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2">
              <span className="text-2xl opacity-20">🎬</span>
              <span className="text-[10px] text-white/15">Click ⚡Generate or type a scene below</span>
            </div>
          )}
          {isGenerating && (
            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2">
              <span className="text-[#d9ff00] text-2xl animate-spin">◌</span>
              <span className="text-xs text-[#d9ff00]/80 font-semibold">Generating...</span>
            </div>
          )}
          {/* Camera/mood overlay badges */}
          {(cameraAngle || mood) && isComplete && (
            <div className="absolute bottom-2 left-2 flex gap-1">
              {cameraAngle && <span className="text-[8px] font-bold bg-black/70 text-white/70 px-1.5 py-0.5 rounded backdrop-blur-sm">{cameraAngle}</span>}
              {mood && <span className="text-[8px] font-bold bg-black/70 text-purple-300 px-1.5 py-0.5 rounded backdrop-blur-sm">{mood}</span>}
            </div>
          )}
        </div>

        {/* Scene description */}
        <div className="px-3 py-2 border-t border-white/[0.04]">
          {editingPrompt ? (
            <textarea value={promptText} onChange={(e) => setPromptText(e.target.value)} rows={3} autoFocus
              className="w-full bg-black/30 border border-white/10 rounded-lg p-2 text-[11px] text-white placeholder:text-white/15 focus:outline-none focus:border-[#d9ff00]/30 resize-none"
              onBlur={handlePromptSave}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handlePromptSave(); }} />
          ) : (
            <div onClick={() => setEditingPrompt(true)}
              className="min-h-[36px] text-[11px] text-white/40 leading-relaxed cursor-text hover:text-white/60">
              {scene || <span className="italic text-white/15">Click to add scene description...</span>}
            </div>
          )}
        </div>

        {/* ── Director Controls Panel ── */}
        {showDirector && (
          <div className="px-3 pb-3 border-t border-white/[0.04] pt-2 space-y-2 bg-white/[0.01]">
            <div className="grid grid-cols-3 gap-2">
              <SmallSelect label="Camera" value={cameraAngle} options={CAMERA_ANGLES} onChange={(v) => handleMetaChange("cameraAngle", v)} />
              <SmallSelect label="Lighting" value={lighting} options={LIGHTING} onChange={(v) => handleMetaChange("lighting", v)} />
              <SmallSelect label="Mood" value={mood} options={MOODS} onChange={(v) => handleMetaChange("mood", v)} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <SmallSelect label="Transition" value={transition} options={TRANSITIONS} onChange={(v) => handleMetaChange("transition", v)} />
              <SmallSelect label="Time of Day" value={timeOfDay} options={TIMES_OF_DAY} onChange={(v) => handleMetaChange("timeOfDay", v)} />
              <div>
                <label className="text-[8px] font-bold text-white/25 uppercase block mb-0.5">Duration</label>
                <div className="flex items-center gap-1">
                  <input type="range" min="1" max="15" value={localDuration}
                    onChange={(e) => { setLocalDuration(parseInt(e.target.value)); handleMetaChange("duration", parseInt(e.target.value)); }}
                    className="flex-1 accent-[#d9ff00] h-4" />
                  <span className="text-[10px] font-mono text-white/40 w-6 text-right">{localDuration}s</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Notes Panel ── */}
        {showNotes && (
          <div className="px-3 pb-3 border-t border-white/[0.04] pt-2 space-y-2 bg-blue-500/[0.02]">
            <div>
              <label className="text-[8px] font-bold text-blue-300/40 uppercase block mb-0.5">Action / Blocking</label>
              <input value={localActionNotes} onChange={(e) => { setLocalActionNotes(e.target.value); handleMetaChange("actionNotes", e.target.value); }}
                placeholder="Character walks left to right, opens door..."
                className="w-full bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1.5 text-[10px] text-white/60 placeholder:text-white/10 focus:outline-none focus:border-blue-500/30" />
            </div>
            <div>
              <label className="text-[8px] font-bold text-blue-300/40 uppercase block mb-0.5">Audio / SFX / Dialogue</label>
              <input value={localAudioNotes} onChange={(e) => { setLocalAudioNotes(e.target.value); handleMetaChange("audioNotes", e.target.value); }}
                placeholder="Rain SFX, jazz music fades in, dialogue: 'I found it...'"
                className="w-full bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1.5 text-[10px] text-white/60 placeholder:text-white/10 focus:outline-none focus:border-blue-500/30" />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export default memo(FrameNode);
