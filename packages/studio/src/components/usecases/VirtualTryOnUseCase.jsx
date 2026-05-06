"use client";

import { useState, useRef, useCallback } from "react";
import { WorkflowProvider, useWorkflow } from "./engine/WorkflowContext";
import AutoPipeline from "./engine/AutoPipeline";
import ResultGallery from "./engine/ResultGallery";
import TemplateGallery from "./TemplateGallery";
import { uploadFile } from "../../muapi.js";
import { i2iModels, isModelAvailable } from "../../models.js";
import { virtualTryOnTemplates } from "./templates/virtualTryOnTemplates";

function getModel(models) { return models.find(m => isModelAvailable(m.endpoint || m.id))?.id || models[0]?.id || ""; }

const LOOKS = [
  "Elegant black evening dress, formal event",
  "Casual streetwear, hoodie and sneakers, urban",
  "Professional business suit, office setting",
  "Summer beach outfit, floral dress, sunhat",
  "Athletic workout gear, gym setting",
  "Vintage 70s style, retro patterns, bell-bottoms",
];

function VirtualTryOnContent({ onBack }) {
  const { runPipeline, isRunning, reset } = useWorkflow();
  const [photoUrl, setPhotoUrl] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [customLook, setCustomLook] = useState("");
  const [selectedLooks, setSelectedLooks] = useState([]);
  const fileRef = useRef(null);

  const handleUpload = useCallback(async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploading(true);
    const reader = new FileReader(); reader.onload = (ev) => setPhotoPreview(ev.target.result); reader.readAsDataURL(file);
    try { const url = await uploadFile("", file); setPhotoUrl(url); } catch {} finally { setUploading(false); }
  }, []);

  const toggleLook = (look) => {
    setSelectedLooks(prev => prev.includes(look) ? prev.filter(l => l !== look) : [...prev, look]);
  };

  const handleProduce = () => {
    if (!photoUrl) return;
    const model = getModel(i2iModels);
    const looks = [...selectedLooks];
    if (customLook.trim()) looks.push(customLook.trim());
    if (looks.length === 0) looks.push(LOOKS[0]);

    const steps = looks.map((look, i) => ({
      id: `tryon-${i+1}`, label: `Try-on: ${look.slice(0, 40)}...`, type: "i2i", outputKey: `tryon_${i+1}`,
      params: { model, image_url: photoUrl, prompt: `Same person wearing: ${look}. Virtual try-on, photorealistic, fashion photography, same face and body`, aspect_ratio: "3:4" },
    }));

    runPipeline(steps);
  };

  return (
    <div className="h-full overflow-auto custom-scrollbar">
      <div className="px-6 pt-6 pb-2 flex items-center gap-4">
        <button onClick={onBack} className="text-white/30 hover:text-white/60"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
        <div><h1 className="text-2xl font-black text-white">Virtual Try-On</h1><p className="text-sm text-white/40">Upload your photo → select outfits → see yourself in them</p></div>
      </div>
      <TemplateGallery templates={virtualTryOnTemplates} />
      <div className="px-6 py-6">
        <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6 space-y-5">
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Your Photo</label>
            <input type="file" ref={fileRef} accept="image/*" onChange={handleUpload} className="hidden" />
            {!photoPreview ? (
              <button onClick={() => fileRef.current?.click()} disabled={uploading} className="w-full h-40 border-2 border-dashed border-white/10 rounded-xl flex flex-col items-center justify-center gap-2 hover:border-[#d9ff00]/30 cursor-pointer">
                <span className="text-3xl">🧍</span><span className="text-sm text-white/30">{uploading ? "Uploading..." : "Upload a full-body photo"}</span>
              </button>
            ) : (
              <div className="relative inline-block">
                <img src={photoPreview} className="h-48 rounded-xl object-contain border border-white/10" />
                {photoUrl && <span className="absolute top-2 right-2 text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full">✓</span>}
              </div>
            )}
          </div>
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Select Outfits (multi-select)</label>
            <div className="grid grid-cols-2 gap-2">
              {LOOKS.map(look => (
                <button key={look} onClick={() => toggleLook(look)} className={`text-left p-3 rounded-xl text-xs transition-all ${selectedLooks.includes(look) ? "bg-[#d9ff00]/10 border border-[#d9ff00]/40 text-white" : "bg-white/[0.02] border border-white/[0.05] text-white/50 hover:border-white/10"}`}>{look}</button>
              ))}
            </div>
            <textarea value={customLook} onChange={(e) => setCustomLook(e.target.value)} placeholder="Or describe a custom outfit..." rows={2}
              className="w-full mt-3 bg-white/[0.03] border border-white/[0.06] rounded-xl p-3 text-sm text-white placeholder:text-white/15 focus:outline-none resize-none" />
          </div>
          <button onClick={handleProduce} disabled={isRunning || !photoUrl || (selectedLooks.length === 0 && !customLook.trim())} className="w-full h-14 rounded-xl bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black font-black text-base disabled:opacity-30 transition-all flex items-center justify-center gap-3">
            {isRunning ? <><span className="animate-spin text-lg">◌</span> Trying on...</> : <><span className="text-lg">👗</span> Try On All Outfits</>}
          </button>
          {!isRunning && <button onClick={reset} className="w-full text-center text-xs text-white/20 hover:text-white/40">Reset</button>}
        </div>
      </div>
      <AutoPipeline /><ResultGallery />
    </div>
  );
}

export default function VirtualTryOnUseCase({ onBack }) {
  return <WorkflowProvider useCaseId="virtual-tryon"><VirtualTryOnContent onBack={onBack} /></WorkflowProvider>;
}
