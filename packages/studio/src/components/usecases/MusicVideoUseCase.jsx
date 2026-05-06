"use client";

import { useState, useRef, useCallback } from "react";
import { WorkflowProvider, useWorkflow } from "./engine/WorkflowContext";
import AutoPipeline from "./engine/AutoPipeline";
import ResultGallery from "./engine/ResultGallery";
import TemplateGallery from "./TemplateGallery";
import { uploadFile } from "../../muapi.js";
import { t2iModels, i2vModels, isModelAvailable } from "../../models.js";
import { musicVideoTemplates } from "./templates/musicVideoTemplates";

function getModel(models) { return models.find(m => isModelAvailable(m.endpoint || m.id))?.id || models[0]?.id || ""; }

const MOODS = [
  { id: "energetic", label: "⚡ Energetic", style: "dynamic, vibrant colors, fast energy" },
  { id: "dreamy", label: "☁️ Dreamy", style: "ethereal, soft focus, pastel, floating" },
  { id: "dark", label: "🌑 Dark", style: "dark atmosphere, shadows, noir, mysterious" },
  { id: "retro", label: "📼 Retro", style: "vintage, 80s, neon lights, synthwave" },
  { id: "nature", label: "🌿 Nature", style: "natural landscapes, golden hour, serene" },
  { id: "abstract", label: "🔮 Abstract", style: "abstract art, geometric, psychedelic" },
];

function MusicVideoContent({ onBack }) {
  const { runPipeline, isRunning, reset } = useWorkflow();
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioName, setAudioName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [description, setDescription] = useState("");
  const [mood, setMood] = useState(MOODS[0]);
  const [scenes, setScenes] = useState("4");
  const fileRef = useRef(null);

  const handleUpload = useCallback(async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploading(true); setAudioName(file.name);
    try { const url = await uploadFile("", file); setAudioUrl(url); } catch {} finally { setUploading(false); }
  }, []);

  const handleProduce = () => {
    if (!description.trim()) return;
    const imgModel = getModel(t2iModels);
    const vidModel = getModel(i2vModels);
    const count = parseInt(scenes);
    const steps = [];

    for (let i = 1; i <= count; i++) {
      steps.push({
        id: `scene-img-${i}`, label: `Scene ${i} visual`, type: "image", outputKey: `scene_${i}`,
        params: { model: imgModel, prompt: `Music video scene ${i}/${count}: ${description}, ${mood.style}, cinematic, widescreen`, aspect_ratio: "16:9" },
      });
    }

    for (let i = 1; i <= count; i++) {
      steps.push({
        id: `scene-vid-${i}`, label: `Animating scene ${i}`, type: "i2v", outputKey: `video_${i}`,
        params: { model: vidModel, image_url: `{{scene_${i}}}`, prompt: `Music video clip, ${description}, ${mood.style}, cinematic camera movement, rhythmic`, aspect_ratio: "16:9", duration: 5 },
      });
    }

    runPipeline(steps);
  };

  return (
    <div className="h-full overflow-auto custom-scrollbar">
      <div className="px-6 pt-6 pb-2 flex items-center gap-4">
        <button onClick={onBack} className="text-white/30 hover:text-white/60"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
        <div><h1 className="text-2xl font-black text-white">Music Video</h1><p className="text-sm text-white/40">Describe the vibe → get scene visuals + video clips</p></div>
      </div>
      <TemplateGallery templates={musicVideoTemplates} />
      <div className="px-6 py-6">
        <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6 space-y-5">
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Track (optional)</label>
            <input type="file" ref={fileRef} accept="audio/*" onChange={handleUpload} className="hidden" />
            <button onClick={() => fileRef.current?.click()} disabled={uploading} className="w-full p-3 border-2 border-dashed border-white/10 rounded-xl text-sm text-white/30 hover:border-[#d9ff00]/30 transition-all">
              {uploading ? "Uploading..." : audioName ? `🎵 ${audioName}` : "Upload audio track (optional)"}
            </button>
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Video Concept</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="A lone astronaut drifts through colorful nebulas, discovering ancient alien structures..."
              rows={3} className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl p-4 text-sm text-white placeholder:text-white/15 focus:outline-none focus:border-[#d9ff00]/30 resize-none" />
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Visual Mood</label>
            <div className="flex gap-2 flex-wrap">
              {MOODS.map(m => (<button key={m.id} onClick={() => setMood(m)} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${mood.id === m.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"}`}>{m.label}</button>))}
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Scenes</label>
            <div className="flex gap-2">
              {["3","4","5","6"].map(n => (<button key={n} onClick={() => setScenes(n)} className={`px-5 py-2 rounded-xl text-sm font-semibold transition-all ${scenes === n ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50"}`}>{n}</button>))}
            </div>
          </div>
          <button onClick={handleProduce} disabled={isRunning || !description.trim()} className="w-full h-14 rounded-xl bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black font-black text-base disabled:opacity-30 transition-all flex items-center justify-center gap-3">
            {isRunning ? <><span className="animate-spin text-lg">◌</span> Producing...</> : <><span className="text-lg">🎵</span> Produce Music Video</>}
          </button>
          {!isRunning && <button onClick={reset} className="w-full text-center text-xs text-white/20 hover:text-white/40">Reset</button>}
        </div>
      </div>
      <AutoPipeline /><ResultGallery />
    </div>
  );
}

export default function MusicVideoUseCase({ onBack }) {
  return <WorkflowProvider useCaseId="music-video"><MusicVideoContent onBack={onBack} /></WorkflowProvider>;
}
