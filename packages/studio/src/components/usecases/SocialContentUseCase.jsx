"use client";

import { useState } from "react";
import { WorkflowProvider, useWorkflow } from "./engine/WorkflowContext";
import AutoPipeline from "./engine/AutoPipeline";
import ResultGallery from "./engine/ResultGallery";
import TemplateGallery from "./TemplateGallery";
import { t2iModels, t2vModels, isModelAvailable } from "../../models.js";
import { socialContentTemplates } from "./templates/socialContentTemplates";

function getModel(models) { return models.find(m => isModelAvailable(m.endpoint || m.id))?.id || models[0]?.id || ""; }

const PLATFORMS = [
  { id: "tiktok", label: "🎵 TikTok", ar: "9:16" },
  { id: "reels", label: "📸 Reels", ar: "9:16" },
  { id: "shorts", label: "▶️ Shorts", ar: "9:16" },
  { id: "youtube", label: "📺 YouTube", ar: "16:9" },
  { id: "instagram", label: "🖼️ IG Post", ar: "1:1" },
  { id: "twitter", label: "𝕏 Twitter", ar: "16:9" },
];

function SocialContentContent({ onBack }) {
  const { runPipeline, isRunning, reset } = useWorkflow();
  const [topic, setTopic] = useState("");
  const [platform, setPlatform] = useState(PLATFORMS[0]);
  const [contentType, setContentType] = useState("both");

  const handleProduce = () => {
    if (!topic.trim()) return;
    const imgModel = getModel(t2iModels);
    const vidModel = getModel(t2vModels);
    const steps = [];

    if (contentType === "image" || contentType === "both") {
      steps.push({
        id: "thumb", label: `${platform.label} thumbnail`, type: "image", outputKey: "thumbnail",
        params: { model: imgModel, prompt: `${topic}, ${platform.id} post, eye-catching, viral content, trending aesthetic`, aspect_ratio: platform.ar },
      });
      steps.push({
        id: "alt-1", label: "Alternative version 1", type: "image", outputKey: "alt_1",
        params: { model: imgModel, prompt: `${topic}, ${platform.id} content, different angle, vibrant, social media optimized`, aspect_ratio: platform.ar },
      });
      steps.push({
        id: "alt-2", label: "Alternative version 2", type: "image", outputKey: "alt_2",
        params: { model: imgModel, prompt: `${topic}, ${platform.id} content, creative composition, bold colors, attention-grabbing`, aspect_ratio: platform.ar },
      });
    }

    if (contentType === "video" || contentType === "both") {
      steps.push({
        id: "video", label: `${platform.label} video`, type: "video", outputKey: "video",
        params: { model: vidModel, prompt: `${topic}, ${platform.id} video, dynamic, engaging, viral content, smooth motion`, aspect_ratio: platform.ar, duration: 5 },
      });
    }

    runPipeline(steps);
  };

  return (
    <div className="h-full overflow-auto custom-scrollbar">
      <div className="px-6 pt-6 pb-2 flex items-center gap-4">
        <button onClick={onBack} className="text-white/30 hover:text-white/60"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
        <div><h1 className="text-2xl font-black text-white">Social Content</h1><p className="text-sm text-white/40">Pick platform + topic → get optimized images + video</p></div>
      </div>
      <TemplateGallery templates={socialContentTemplates} />
      <div className="px-6 py-6">
        <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6 space-y-5">
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Content Topic</label>
            <textarea value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Sunset timelapse at the beach with silhouettes..." rows={3}
              className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl p-4 text-sm text-white placeholder:text-white/15 focus:outline-none focus:border-[#d9ff00]/30 resize-none" />
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Platform</label>
            <div className="flex gap-2 flex-wrap">
              {PLATFORMS.map(p => (<button key={p.id} onClick={() => setPlatform(p)} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${platform.id === p.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"}`}>{p.label}</button>))}
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Content Type</label>
            <div className="flex gap-2">
              {[{id:"both",label:"Images + Video"},{id:"image",label:"Images Only"},{id:"video",label:"Video Only"}].map(t => (
                <button key={t.id} onClick={() => setContentType(t.id)} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${contentType === t.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50"}`}>{t.label}</button>
              ))}
            </div>
          </div>
          <button onClick={handleProduce} disabled={isRunning || !topic.trim()} className="w-full h-14 rounded-xl bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black font-black text-base disabled:opacity-30 transition-all flex items-center justify-center gap-3">
            {isRunning ? <><span className="animate-spin text-lg">◌</span> Creating...</> : <><span className="text-lg">📱</span> Create {platform.label} Content</>}
          </button>
          {!isRunning && <button onClick={reset} className="w-full text-center text-xs text-white/20 hover:text-white/40">Reset</button>}
        </div>
      </div>
      <AutoPipeline /><ResultGallery />
    </div>
  );
}

export default function SocialContentUseCase({ onBack }) {
  return <WorkflowProvider useCaseId="social-content"><SocialContentContent onBack={onBack} /></WorkflowProvider>;
}
