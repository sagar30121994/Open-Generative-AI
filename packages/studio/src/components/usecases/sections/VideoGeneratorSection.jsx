"use client";

import { useState, useCallback } from "react";
import { generateVideo, generateI2V } from "../../../muapi.js";
import { t2vModels, i2vModels, isModelAvailable, getAspectRatiosForVideoModel, getDurationsForModel } from "../../../models.js";
import { useWorkflow } from "../engine/WorkflowContext";

export default function VideoGeneratorSection({
  stepIndex,
  title = "Generate Video",
  description = "",
  inputAssetKey = null,
  outputAssetKey = "video",
  defaultPromptSuffix = "",
  allowedModels = null,
  isI2V = false,
  defaultAspectRatio = "16:9",
}) {
  const { getAsset, setStepOutput, advanceStep, setIsGenerating, currentStep } = useWorkflow();

  const models = isI2V
    ? i2vModels.filter(m => !allowedModels || allowedModels.includes(m.id))
    : t2vModels.filter(m => !allowedModels || allowedModels.includes(m.id));

  const availableModels = models.filter(m => isModelAvailable(m.endpoint || m.id));
  const defaultModel = availableModels[0] || models[0];

  const [selectedModel, setSelectedModel] = useState(defaultModel?.id || "");
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState(defaultAspectRatio);
  const [duration, setDuration] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [resultUrl, setResultUrl] = useState(null);
  const [error, setError] = useState(null);

  const inputImage = inputAssetKey ? getAsset(inputAssetKey) : null;
  const durations = getDurationsForModel(selectedModel) || [5, 10];
  const aspectRatios = getAspectRatiosForVideoModel(selectedModel) || ["16:9", "9:16", "1:1"];

  const isActive = stepIndex === undefined || stepIndex <= currentStep;
  const isCurrent = stepIndex === currentStep;

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() && !inputImage) return;
    setGenerating(true);
    setError(null);
    setIsGenerating(true);

    try {
      const fullPrompt = defaultPromptSuffix ? `${prompt.trim()}. ${defaultPromptSuffix}` : prompt.trim();

      let result;
      if (isI2V || inputImage) {
        result = await generateI2V("", {
          model: selectedModel,
          image_url: inputImage,
          prompt: fullPrompt,
          aspect_ratio: aspectRatio,
          duration,
        });
      } else {
        result = await generateVideo("", {
          model: selectedModel,
          prompt: fullPrompt,
          aspect_ratio: aspectRatio,
          duration,
        });
      }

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
  }, [prompt, selectedModel, aspectRatio, duration, inputImage, isI2V, defaultPromptSuffix, outputAssetKey, stepIndex, setStepOutput, setIsGenerating]);

  const selectedModelName = models.find(m => m.id === selectedModel)?.name || selectedModel;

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

      {inputImage && (
        <div className="mb-4 p-3 bg-white/[0.03] rounded-xl border border-white/[0.05] flex items-center gap-3">
          <img src={inputImage} alt="Input" className="h-16 w-16 rounded-lg object-cover" />
          <div>
            <p className="text-[10px] font-bold text-white/30 uppercase">Input from previous step</p>
            <p className="text-xs text-green-400 mt-1">✓ Ready</p>
          </div>
        </div>
      )}

      {isActive && (
        <>
          {/* Model selector */}
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="w-full mb-4 p-3 bg-white/[0.03] border border-white/[0.06] rounded-xl text-sm text-white/80 focus:outline-none focus:border-[#d9ff00]/30"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#0a0a0a]">
                {m.name} {!isModelAvailable(m.endpoint || m.id) ? "(unavailable)" : ""}
              </option>
            ))}
          </select>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the video scene..."
            rows={3}
            className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl p-4 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-[#d9ff00]/30 resize-none mb-4"
          />

          {/* Controls */}
          <div className="flex gap-4 mb-4 flex-wrap">
            <div className="flex gap-2 flex-wrap">
              {aspectRatios.map((ar) => (
                <button key={ar} onClick={() => setAspectRatio(ar)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    aspectRatio === ar ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"
                  }`}>{ar}</button>
              ))}
            </div>
            <div className="flex gap-2">
              {durations.map((d) => (
                <button key={d} onClick={() => setDuration(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    duration === d ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"
                  }`}>{d}s</button>
              ))}
            </div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={generating || (!prompt.trim() && !inputImage)}
            className="w-full h-12 rounded-xl bg-[#d9ff00] text-black font-bold text-sm hover:bg-[#c4e600] disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
          >
            {generating ? <><span className="animate-spin">◌</span> Generating video...</> : "Generate Video"}
          </button>
        </>
      )}

      {error && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400">{error}</div>
      )}

      {resultUrl && (
        <div className="mt-4">
          <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0a0a0a]">
            <video src={resultUrl} controls autoPlay loop className="w-full" />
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
