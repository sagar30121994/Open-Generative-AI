"use client";

import { useState, useMemo } from "react";

const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";

const FORMAT_OPTIONS = [
  { id: "16:9", label: "16:9", desc: "YouTube · Landscape", w: 1920, h: 1080 },
  { id: "9:16", label: "9:16", desc: "Reels · TikTok · Shorts", w: 1080, h: 1920 },
  { id: "1:1",  label: "1:1",  desc: "Instagram Feed", w: 1080, h: 1080 },
  { id: "4:5",  label: "4:5",  desc: "Instagram Portrait", w: 1080, h: 1350 },
];

const COLOR_GRADES = [
  { id: "",        label: "None" },
  { id: "moody",   label: "Moody" },
  { id: "luxury",  label: "Luxury" },
  { id: "vibrant", label: "Vibrant" },
  { id: "minimal", label: "Minimal" },
  { id: "outdoor", label: "Outdoor" },
  { id: "tech",    label: "Tech" },
];

export default function DramaExportDrawer({ open, onClose, project, nodes }) {
  const [selectedFormats, setSelectedFormats] = useState(["16:9", "9:16"]);
  const [colorGrade, setColorGrade] = useState("");
  const [includeTitleCard, setIncludeTitleCard] = useState(true);
  const [includeEndCard, setIncludeEndCard] = useState(false);
  const [titleText, setTitleText] = useState(project?.title || "");
  const [subtitleText, setSubtitleText] = useState("");
  const [endText, setEndText] = useState("Fin");
  const [voiceoverUrl, setVoiceoverUrl] = useState("");
  const [musicUrl, setMusicUrl] = useState("");
  const [musicVolume, setMusicVolume] = useState(0.25);
  const [voiceoverVolume, setVoiceoverVolume] = useState(1.0);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState("");
  const [outputs, setOutputs] = useState(null); // { fmt: url }
  const [error, setError] = useState("");

  // Build clip list from canonical scenes ordered by canvas X then Y
  const clips = useMemo(() => {
    if (!project?.scenes) return [];
    const nodesByScene = new Map((nodes || []).map(n => [n.data.sceneId, n]));
    return project.scenes
      .filter(s => s.isCanonicalTake !== false && (s.lipSyncClip || s.videoClip))
      .map(s => {
        const n = nodesByScene.get(s.id);
        const x = n?.position?.x ?? 0;
        const y = n?.position?.y ?? 0;
        return {
          id: s.id,
          sceneNumber: s.sceneNumber,
          url: s.lipSyncClip || s.videoClip,
          duration: s.directorNotes?.duration || s.duration || 5,
          transitionOut: s.directorNotes?.transitionOut || "Cut",
          _x: x, _y: y,
        };
      })
      .sort((a, b) => Math.abs(a._y - b._y) > 50 ? a._y - b._y : a._x - b._x);
  }, [project, nodes]);

  const totalDuration = clips.reduce((sum, c) => sum + c.duration, 0);

  const toggleFormat = (id) => {
    setSelectedFormats(prev => prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]);
  };

  const handleRender = async () => {
    setError("");
    setOutputs(null);
    if (clips.length === 0) {
      setError("No filmed scenes to export. Generate video for at least one canonical scene first.");
      return;
    }
    if (selectedFormats.length === 0) {
      setError("Pick at least one output format.");
      return;
    }

    setRendering(true);
    setProgress("Submitting render job…");

    const payload = {
      clips: clips.map(c => ({ url: c.url, duration: c.duration, transitionOut: c.transitionOut })),
      formats: selectedFormats,
      colorGrade: colorGrade || undefined,
      titleCard: includeTitleCard && titleText ? {
        text: titleText,
        subtitle: subtitleText || undefined,
        durationMs: 1800,
        bg: "black", fg: "white",
      } : undefined,
      endCard: includeEndCard && endText ? {
        text: endText,
        durationMs: 2200,
        bg: "black", fg: "white",
      } : undefined,
      voiceoverUrl: voiceoverUrl || undefined,
      musicUrl: musicUrl || undefined,
      musicVolume,
      voiceoverVolume,
    };

    try {
      const res = await fetch(`${BACKEND}/api/v1/stitch/commercial`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`Stitch failed: ${res.status} - ${t.slice(0, 200)}`);
      }
      const submit = await res.json();
      const reqId = submit.request_id || submit.id;
      if (!reqId) throw new Error("No request_id returned");

      setProgress("Stitching, color grading, and rendering formats… this can take 1–3 minutes.");

      // Poll
      const maxAttempts = 600;
      for (let i = 0; i < maxAttempts; i++) {
        await new Promise(r => setTimeout(r, 2000));
        try {
          const pr = await fetch(`${BACKEND}/api/v1/predictions/${reqId}/result`);
          if (!pr.ok) continue;
          const data = await pr.json();
          const status = (data.status || "").toLowerCase();
          if (status === "completed" || status === "succeeded") {
            // outputs is an array parallel to selectedFormats (insertion order)
            const arr = data.outputs || [];
            const map = {};
            selectedFormats.forEach((fmt, idx) => {
              if (arr[idx]) map[fmt] = arr[idx];
            });
            setOutputs(map);
            setProgress("");
            setRendering(false);
            return;
          }
          if (status === "failed" || status === "error") {
            throw new Error(data.error || "Stitch failed");
          }
          setProgress(`Rendering… ${Math.min(i * 2, 180)}s elapsed`);
        } catch (e) {
          if (i === maxAttempts - 1) throw e;
        }
      }
      throw new Error("Render timed out after 20 minutes");
    } catch (e) {
      setError(e.message || String(e));
      setProgress("");
      setRendering(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[130] flex">
      {/* Backdrop */}
      <div className="flex-1 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer */}
      <div className="w-[440px] bg-[#0a0a0a] border-l border-white/10 flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black text-white tracking-tight">📥 Export Episode</h2>
            <p className="text-[10px] text-white/40 mt-0.5">
              {clips.length} clips · ~{totalDuration}s total
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-white/5 text-white/50 hover:text-white">✕</button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Formats */}
          <section>
            <h3 className="text-[10px] font-bold text-white/60 uppercase mb-2">Output Formats</h3>
            <div className="grid grid-cols-2 gap-2">
              {FORMAT_OPTIONS.map(f => {
                const active = selectedFormats.includes(f.id);
                return (
                  <button
                    key={f.id}
                    onClick={() => toggleFormat(f.id)}
                    disabled={rendering}
                    className={`text-left p-3 rounded-lg border transition-all ${
                      active
                        ? "bg-[#d9ff00]/10 border-[#d9ff00] text-[#d9ff00]"
                        : "bg-white/[0.02] border-white/[0.06] text-white/60 hover:border-white/15"
                    }`}
                  >
                    <div className="font-bold text-xs">{f.label}</div>
                    <div className="text-[9px] opacity-70 mt-0.5">{f.desc}</div>
                    <div className="text-[9px] opacity-50 mt-0.5 font-mono">{f.w}×{f.h}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Color grade */}
          <section>
            <h3 className="text-[10px] font-bold text-white/60 uppercase mb-2">Color Grade</h3>
            <select
              value={colorGrade}
              onChange={(e) => setColorGrade(e.target.value)}
              disabled={rendering}
              className="w-full bg-[#111] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white"
            >
              {COLOR_GRADES.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </section>

          {/* Title / End cards */}
          <section>
            <h3 className="text-[10px] font-bold text-white/60 uppercase mb-2">Title & End Cards</h3>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-[11px] text-white/70">
                <input type="checkbox" checked={includeTitleCard} onChange={(e) => setIncludeTitleCard(e.target.checked)} disabled={rendering} />
                Title card
              </label>
              {includeTitleCard && (
                <div className="pl-5 space-y-1.5">
                  <input value={titleText} onChange={(e) => setTitleText(e.target.value)} placeholder="Title"
                    className="w-full bg-[#111] border border-white/[0.08] rounded px-2 py-1.5 text-xs text-white" />
                  <input value={subtitleText} onChange={(e) => setSubtitleText(e.target.value)} placeholder="Subtitle (optional)"
                    className="w-full bg-[#111] border border-white/[0.08] rounded px-2 py-1.5 text-xs text-white" />
                </div>
              )}
              <label className="flex items-center gap-2 text-[11px] text-white/70">
                <input type="checkbox" checked={includeEndCard} onChange={(e) => setIncludeEndCard(e.target.checked)} disabled={rendering} />
                End card
              </label>
              {includeEndCard && (
                <div className="pl-5">
                  <input value={endText} onChange={(e) => setEndText(e.target.value)} placeholder="End text"
                    className="w-full bg-[#111] border border-white/[0.08] rounded px-2 py-1.5 text-xs text-white" />
                </div>
              )}
            </div>
          </section>

          {/* Audio */}
          <section>
            <h3 className="text-[10px] font-bold text-white/60 uppercase mb-2">Audio (optional)</h3>
            <div className="space-y-2">
              <input value={voiceoverUrl} onChange={(e) => setVoiceoverUrl(e.target.value)} placeholder="Voiceover URL (mp3)"
                className="w-full bg-[#111] border border-white/[0.08] rounded px-2 py-1.5 text-xs text-white" />
              <input value={musicUrl} onChange={(e) => setMusicUrl(e.target.value)} placeholder="Background music URL (mp3)"
                className="w-full bg-[#111] border border-white/[0.08] rounded px-2 py-1.5 text-xs text-white" />
              {musicUrl && (
                <div>
                  <label className="text-[10px] text-white/50">Music volume: {musicVolume.toFixed(2)}</label>
                  <input type="range" min="0" max="1" step="0.05" value={musicVolume}
                    onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                    className="w-full" />
                </div>
              )}
            </div>
          </section>

          {/* Clip preview */}
          <section>
            <h3 className="text-[10px] font-bold text-white/60 uppercase mb-2">Clips in Final Cut</h3>
            {clips.length === 0 ? (
              <p className="text-[10px] text-white/30 italic">No filmed canonical scenes yet.</p>
            ) : (
              <div className="space-y-1">
                {clips.map(c => (
                  <div key={c.id} className="flex items-center gap-2 text-[10px] text-white/50 font-mono px-2 py-1 bg-white/[0.02] rounded">
                    <span className="text-[#d9ff00]">S{c.sceneNumber}</span>
                    <span>{c.duration}s</span>
                    <span className="opacity-40">{c.transitionOut}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Outputs */}
          {outputs && Object.keys(outputs).length > 0 && (
            <section className="border border-[#d9ff00]/30 bg-[#d9ff00]/[0.04] rounded-lg p-3">
              <h3 className="text-[10px] font-bold text-[#d9ff00] uppercase mb-2">✓ Render Complete</h3>
              <div className="space-y-1.5">
                {Object.entries(outputs).map(([fmt, url]) => (
                  <div key={fmt} className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-white font-mono">{fmt}</span>
                    <div className="flex gap-1">
                      <a href={url} target="_blank" rel="noreferrer"
                        className="px-2 py-1 bg-white/5 hover:bg-white/10 text-[10px] text-white/70 rounded">▶ Watch</a>
                      <a href={url} download
                        className="px-2 py-1 bg-[#d9ff00] hover:bg-[#c4e600] text-[10px] text-black font-bold rounded">↓ Download</a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {error && (
            <div className="border border-red-500/30 bg-red-500/10 rounded-lg p-3 text-[11px] text-red-400">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.06]">
          {progress && <p className="text-[10px] text-white/50 mb-2">{progress}</p>}
          <button
            onClick={handleRender}
            disabled={rendering || clips.length === 0 || selectedFormats.length === 0}
            className="w-full py-2.5 bg-[#d9ff00] text-black text-xs font-black rounded-lg hover:bg-[#c4e600] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          >
            {rendering ? "⏳ Rendering…" : `🎬 Render ${selectedFormats.length} Format${selectedFormats.length !== 1 ? "s" : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}
