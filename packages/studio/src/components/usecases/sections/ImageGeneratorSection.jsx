"use client";

import { useState, useCallback } from "react";
import { generateImage, generateI2I } from "../../../muapi.js";
import { t2iModels, i2iModels, isModelAvailable, getAspectRatiosForModel } from "../../../models.js";
import { useWorkflow } from "../engine/WorkflowContext";

export default function ImageGeneratorSection({
  stepIndex,
  title = "Generate Image",
  description = "",
  inputAssetKey = null,
  outputAssetKey = "image",
  defaultPromptSuffix = "",
  allowedModels = null,
  isI2I = false,
  defaultAspectRatio = "1:1",
  multiOutput = false,
}) {
  const { getAsset, setStepOutput, advanceStep, setIsGenerating, currentStep } = useWorkflow();

  const models = isI2I
    ? i2iModels.filter(m => !allowedModels || allowedModels.includes(m.id))
    : t2iModels.filter(m => !allowedModels || allowedModels.includes(m.id));

  const availableModels = models.filter(m => isModelAvailable(m.endpoint || m.id));
  const defaultModel = availableModels[0] || models[0];

  const [selectedModel, setSelectedModel] = useState(defaultModel?.id || "");
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState(defaultAspectRatio);
  const [generating, setGenerating] = useState(false);
  const [results, setResults] = useState([]);
  const [error, setError] = useState(null);
  const [showModelPicker, setShowModelPicker] = useState(false);

  const inputImage = inputAssetKey ? getAsset(inputAssetKey) : null;
  const aspectRatios = getAspectRatiosForModel(selectedModel) || ["1:1", "16:9", "9:16", "4:3"];

  const isActive = stepIndex === undefined || stepIndex <= currentStep;
  const isCurrent = stepIndex === currentStep;

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() && !inputImage) return;
    setGenerating(true);
    setError(null);
    setIsGenerating(true);

    try {
      const fullPrompt = defaultPromptSuffix
        ? `${prompt.trim()}. ${defaultPromptSuffix}`
        : prompt.trim();

      let result;
      if (isI2I || inputImage) {
        result = await generateI2I("", {
          model: selectedModel,
          image_url: inputImage,
          prompt: fullPrompt,
          aspect_ratio: aspectRatio,
        });
      } else {
        result = await generateImage("", {
          model: selectedModel,
          prompt: fullPrompt,
          aspect_ratio: aspectRatio,
        });
      }

      const url = result.url || result.outputs?.[0];
      if (url) {
        const newResults = [...results, url];
        setResults(newResults);

        if (multiOutput) {
          const key = `${outputAssetKey}_${newResults.length}`;
          setStepOutput(stepIndex, key, url);
        } else {
          setStepOutput(stepIndex, outputAssetKey, url);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
      setIsGenerating(false);
    }
  }, [prompt, selectedModel, aspectRatio, inputImage, isI2I, defaultPromptSuffix, outputAssetKey, stepIndex, results, multiOutput, setStepOutput, setIsGenerating]);

  const selectedModelName = models.find(m => m.id === selectedModel)?.name || selectedModel;

  return (
    <div className={`p-6 transition-all ${isActive ? "opacity-100" : "opacity-30"}`}>
      {title && (
        <div className="flex items-center gap-3 mb-4">
          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
            isCurrent ? "bg-[#d9ff00] text-black" : results.length > 0 ? "bg-[#d9ff00]/20 text-[#d9ff00]" : "bg-white/10 text-white/30"
          }`}>{results.length > 0 ? "✓" : (stepIndex !== undefined ? stepIndex + 1 : "•")}</span>
          <div>
            <h3 className="text-lg font-bold text-white">{title}</h3>
            {description && <p className="text-sm text-white/40">{description}</p>}
          </div>
        </div>
      )}

      {/* Input image preview */}
      {inputImage && (
        <div className="mb-4 p-3 bg-white/[0.03] rounded-xl border border-white/[0.05] flex items-center gap-3">
          <img src={inputImage} alt="Input" className="h-16 w-16 rounded-lg object-cover" />
          <div>
            <p className="text-[10px] font-bold text-white/30 uppercase">Input from previous step</p>
            <p className="text-xs text-green-400 mt-1">✓ Ready</p>
          </div>
        </div>
      )}

      {/* Model selector */}
      {isActive && (
        <>
          <div className="mb-4 relative">
            <button
              onClick={() => setShowModelPicker(!showModelPicker)}
              className="w-full flex items-center justify-between p-3 bg-white/[0.03] border border-white/[0.06] rounded-xl text-sm text-white/80 hover:border-white/10 transition-all"
            >
              <span>{selectedModelName}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6"/></svg>
            </button>

            {showModelPicker && (
              <div className="absolute z-20 mt-1 w-full max-h-60 overflow-auto bg-[#0a0a0a] border border-white/10 rounded-xl shadow-2xl">
                {models.map((m) => {
                  const avail = isModelAvailable(m.endpoint || m.id);
                  return (
                    <button
                      key={m.id}
                      onClick={() => { setSelectedModel(m.id); setShowModelPicker(false); }}
                      className={`w-full text-left px-4 py-2.5 text-sm hover:bg-white/5 transition-colors ${
                        m.id === selectedModel ? "text-[#d9ff00]" : avail ? "text-white/70" : "text-white/20"
                      }`}
                    >
                      {m.name} {!avail && <span className="text-[10px] text-white/20 ml-1">(unavailable)</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Prompt */}
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe what you want to generate..."
            rows={3}
            className="w-full bg-white/[0.03] border border-white/[0.06] rounded-xl p-4 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-[#d9ff00]/30 resize-none mb-4"
          />

          {/* Aspect Ratio */}
          <div className="flex gap-2 mb-4 flex-wrap">
            {aspectRatios.map((ar) => (
              <button
                key={ar}
                onClick={() => setAspectRatio(ar)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  aspectRatio === ar ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"
                }`}
              >{ar}</button>
            ))}
          </div>

          {/* Generate button */}
          <button
            onClick={handleGenerate}
            disabled={generating || (!prompt.trim() && !inputImage)}
            className="w-full h-12 rounded-xl bg-[#d9ff00] text-black font-bold text-sm hover:bg-[#c4e600] disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
          >
            {generating ? (
              <><span className="animate-spin">◌</span> Generating...</>
            ) : "Generate"}
          </button>
        </>
      )}

      {/* Error */}
      {error && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400">{error}</div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div className="mt-4">
          <div className="grid grid-cols-2 gap-3">
            {results.map((url, i) => (
              <div key={i} className="relative group rounded-xl overflow-hidden border border-white/10 bg-[#0a0a0a]">
                <img src={url} alt={`Generated ${i + 1}`} className="w-full aspect-square object-cover" />
              </div>
            ))}
          </div>

          {/* Continue button */}
          {isCurrent && results.length > 0 && (
            <button
              onClick={() => advanceStep()}
              className="mt-4 w-full py-3 rounded-xl bg-[#d9ff00] text-black font-bold text-sm hover:bg-[#c4e600] transition-all"
            >
              Continue to Next Step →
            </button>
          )}

          {/* Generate more */}
          {multiOutput && isActive && (
            <p className="text-center text-xs text-white/30 mt-2">You can generate more variations above</p>
          )}
        </div>
      )}
    </div>
  );
}
