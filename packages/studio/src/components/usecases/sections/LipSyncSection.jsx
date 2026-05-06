"use client";

import { useState, useCallback, useRef } from "react";
import { processLipSync, uploadFile } from "../../../muapi.js";
import { imageLipSyncModels, videoLipSyncModels, isModelAvailable } from "../../../models.js";
import { useWorkflow } from "../engine/WorkflowContext";

export default function LipSyncSection({
  stepIndex,
  title = "Lip Sync",
  description = "Add dialogue to your character or video",
  imageAssetKey = null,
  videoAssetKey = null,
  outputAssetKey = "lipsyncVideo",
}) {
  const { getAsset, setStepOutput, advanceStep, setIsGenerating, currentStep } = useWorkflow();

  const inputImage = imageAssetKey ? getAsset(imageAssetKey) : null;
  const inputVideo = videoAssetKey ? getAsset(videoAssetKey) : null;
  const isVideoMode = !!inputVideo;

  const models = isVideoMode ? videoLipSyncModels : imageLipSyncModels;
  const availableModels = models.filter(m => isModelAvailable(m.endpoint || m.id));
  const defaultModel = availableModels[0] || models[0];

  const [selectedModel, setSelectedModel] = useState(defaultModel?.id || "");
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioName, setAudioName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [resultUrl, setResultUrl] = useState(null);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const isActive = stepIndex === undefined || stepIndex <= currentStep;
  const isCurrent = stepIndex === currentStep;

  const handleAudioUpload = useCallback(async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadFile("", file);
      setAudioUrl(url);
      setAudioName(file.name);
    } catch (err) {
      setError(`Upload failed: ${err.message}`);
    } finally {
      setUploading(false);
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    if (!audioUrl) return;
    if (!inputImage && !inputVideo) return;

    setGenerating(true);
    setError(null);
    setIsGenerating(true);

    try {
      const result = await processLipSync("", {
        model: selectedModel,
        audio_url: audioUrl,
        ...(inputImage && { image_url: inputImage }),
        ...(inputVideo && { video_url: inputVideo }),
      });

      const url = result.url || result.outputs?.[0];
      if (url) {
        setResultUrl(url);
        setStepOutput(stepIndex, outputAssetKey, url);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
      setIsGenerating(false);
    }
  }, [audioUrl, inputImage, inputVideo, selectedModel, stepIndex, outputAssetKey, setStepOutput, setIsGenerating]);

  return (
    <div className={`p-6 transition-all ${isActive ? "opacity-100" : "opacity-30"}`}>
      <div className="flex items-center gap-3 mb-4">
        <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
          isCurrent ? "bg-[#d9ff00] text-black" : resultUrl ? "bg-[#d9ff00]/20 text-[#d9ff00]" : "bg-white/10 text-white/30"
        }`}>{resultUrl ? "✓" : (stepIndex !== undefined ? stepIndex + 1 : "•")}</span>
        <div>
          <h3 className="text-lg font-bold text-white">{title}</h3>
          {description && <p className="text-sm text-white/40">{description}</p>}
        </div>
      </div>

      {/* Input preview */}
      {(inputImage || inputVideo) && (
        <div className="mb-4 p-3 bg-white/[0.03] rounded-xl border border-white/[0.05] flex items-center gap-3">
          {inputImage && <img src={inputImage} alt="Input" className="h-16 w-16 rounded-lg object-cover" />}
          {inputVideo && <video src={inputVideo} className="h-16 w-16 rounded-lg object-cover" muted />}
          <div>
            <p className="text-[10px] font-bold text-white/30 uppercase">{isVideoMode ? "Input video" : "Input image"}</p>
            <p className="text-xs text-green-400 mt-1">✓ Ready</p>
          </div>
        </div>
      )}

      {isActive && (
        <>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="w-full mb-4 p-3 bg-white/[0.03] border border-white/[0.06] rounded-xl text-sm text-white/80 focus:outline-none"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#0a0a0a]">{m.name}</option>
            ))}
          </select>

          {/* Audio upload */}
          <div className="mb-4">
            <input type="file" ref={fileRef} accept="audio/*" onChange={handleAudioUpload} className="hidden" />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="w-full p-4 border-2 border-dashed border-white/10 rounded-xl text-sm text-white/40 hover:border-[#d9ff00]/30 hover:text-white/60 transition-all"
            >
              {uploading ? "Uploading..." : audioName ? `🎵 ${audioName}` : "Upload audio file (MP3, WAV, M4A)"}
            </button>
          </div>

          <button
            onClick={handleGenerate}
            disabled={generating || !audioUrl || (!inputImage && !inputVideo)}
            className="w-full h-12 rounded-xl bg-[#d9ff00] text-black font-bold text-sm hover:bg-[#c4e600] disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
          >
            {generating ? <><span className="animate-spin">◌</span> Processing lipsync...</> : "Generate Lip Sync"}
          </button>
        </>
      )}

      {error && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400">{error}</div>
      )}

      {resultUrl && (
        <div className="mt-4">
          <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0a0a0a]">
            <video src={resultUrl} controls autoPlay className="w-full" />
          </div>
          {isCurrent && (
            <button
              onClick={() => advanceStep()}
              className="mt-4 w-full py-3 rounded-xl bg-[#d9ff00] text-black font-bold text-sm hover:bg-[#c4e600] transition-all"
            >
              Continue to Next Step →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
