"use client";

import { useState } from "react";
import { WorkflowProvider, useWorkflow } from "./engine/WorkflowContext";
import AutoPipeline from "./engine/AutoPipeline";
import ResultGallery from "./engine/ResultGallery";
import TemplateGallery from "./TemplateGallery";
import { t2iModels, i2iModels, i2vModels, isModelAvailable } from "../../models.js";
import { aiInfluencerTemplates } from "./templates/aiInfluencerTemplates";

function getModel(models) { return models.find(m => isModelAvailable(m.endpoint || m.id))?.id || models[0]?.id || ""; }

const NICHES = [
  { id: "fashion", label: "👗 Fashion", style: "fashionable, trendy outfit, model pose" },
  { id: "fitness", label: "💪 Fitness", style: "athletic, workout gear, fit body" },
  { id: "travel", label: "✈️ Travel", style: "travel scene, exotic location, explorer" },
  { id: "tech", label: "🎮 Tech", style: "tech setup, modern gadgets, clean desk" },
  { id: "food", label: "🍕 Foodie", style: "restaurant, beautiful food, lifestyle" },
  { id: "luxury", label: "💎 Luxury", style: "luxury lifestyle, high fashion, premium" },
];

function AIInfluencerContent({ onBack }) {
  const { runPipeline, isRunning, reset } = useWorkflow();
  const [character, setCharacter] = useState("");
  const [niche, setNiche] = useState(NICHES[0]);
  const [posts, setPosts] = useState("4");

  const handleProduce = () => {
    if (!character.trim()) return;
    const imgModel = getModel(t2iModels);
    const i2iModel = getModel(i2iModels);
    const vidModel = getModel(i2vModels);
    const count = parseInt(posts);
    const steps = [];

    // Base character
    steps.push({
      id: "face", label: "Creating character identity", type: "image", outputKey: "face",
      params: { model: imgModel, prompt: `${character}, portrait photo, photorealistic, influencer, soft lighting, ${niche.style}`, aspect_ratio: "1:1" },
    });

    // Pose variations for social posts
    const scenarios = ["coffee shop selfie", "outdoor golden hour", "gym mirror selfie", "restaurant dinner", "beach vacation", "cityscape rooftop", "cozy home", "shopping street"];
    for (let i = 0; i < count; i++) {
      const scenario = scenarios[i % scenarios.length];
      steps.push({
        id: `post-${i+1}`, label: `Social post: ${scenario}`, type: "i2i", outputKey: `post_${i+1}`,
        params: { model: i2iModel, image_url: "{{face}}", prompt: `Same person, ${scenario}, ${niche.style}, Instagram photo, aesthetic, high quality`, aspect_ratio: "4:5" },
      });
    }

    // Story/Reel video
    steps.push({
      id: "reel", label: "Creating Reel/Story video", type: "i2v", outputKey: "reel",
      params: { model: vidModel, image_url: "{{face}}", prompt: `${character}, talking to camera, ${niche.style}, Instagram reel, natural expression`, aspect_ratio: "9:16", duration: 5 },
    });

    runPipeline(steps);
  };

  return (
    <div className="h-full overflow-auto custom-scrollbar">
      <div className="px-6 pt-6 pb-2 flex items-center gap-4">
        <button onClick={onBack} className="text-white/30 hover:text-white/60"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
        <div><h1 className="text-2xl font-black text-white">AI Influencer</h1><p className="text-sm text-white/40">Describe a character → get identity + social posts + video reel</p></div>
      </div>
      <TemplateGallery templates={aiInfluencerTemplates} />
      <div className="px-6 py-6">
        <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6 space-y-5">
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Character Description</label>
            <textarea value={character} onChange={(e) => setCharacter(e.target.value)} placeholder="A 25-year-old woman with auburn hair, green eyes, warm smile, fit build..."
              rows={3} className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl p-4 text-sm text-white placeholder:text-white/15 focus:outline-none focus:border-[#d9ff00]/30 resize-none" />
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Niche</label>
            <div className="flex gap-2 flex-wrap">
              {NICHES.map(n => (<button key={n.id} onClick={() => setNiche(n)} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${niche.id === n.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"}`}>{n.label}</button>))}
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Number of Posts</label>
            <div className="flex gap-2">
              {["3","4","6","8"].map(n => (<button key={n} onClick={() => setPosts(n)} className={`px-5 py-2 rounded-xl text-sm font-semibold transition-all ${posts === n ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50"}`}>{n}</button>))}
            </div>
          </div>
          <button onClick={handleProduce} disabled={isRunning || !character.trim()} className="w-full h-14 rounded-xl bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black font-black text-base disabled:opacity-30 transition-all flex items-center justify-center gap-3">
            {isRunning ? <><span className="animate-spin text-lg">◌</span> Creating...</> : <><span className="text-lg">🤳</span> Create AI Influencer</>}
          </button>
          {!isRunning && <button onClick={reset} className="w-full text-center text-xs text-white/20 hover:text-white/40">Reset</button>}
        </div>
      </div>
      <AutoPipeline /><ResultGallery />
    </div>
  );
}

export default function AIInfluencerUseCase({ onBack }) {
  return <WorkflowProvider useCaseId="ai-influencer"><AIInfluencerContent onBack={onBack} /></WorkflowProvider>;
}
