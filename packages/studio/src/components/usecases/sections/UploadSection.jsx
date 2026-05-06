"use client";

import { useState, useCallback, useRef } from "react";
import { uploadFile } from "../../../muapi.js";
import { useWorkflow } from "../engine/WorkflowContext";

export default function UploadSection({
  stepIndex,
  title = "Upload",
  description = "Upload your file to get started",
  outputAssetKey = "uploadedFile",
  accept = "image/*",
  icon = "📷",
}) {
  const { setStepOutput, advanceStep, currentStep } = useWorkflow();
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploadedUrl, setUploadedUrl] = useState(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const isActive = stepIndex === undefined || stepIndex <= currentStep;
  const isCurrent = stepIndex === currentStep;

  const handleUpload = useCallback(async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setError(null);

    // Local preview
    const reader = new FileReader();
    reader.onload = (ev) => setPreviewUrl(ev.target.result);
    reader.readAsDataURL(file);

    // Upload to backend
    setUploading(true);
    try {
      const url = await uploadFile("", file);
      setUploadedUrl(url);
      setStepOutput(stepIndex, outputAssetKey, url);
    } catch (err) {
      setError(`Upload failed: ${err.message}`);
    } finally {
      setUploading(false);
    }
  }, [stepIndex, outputAssetKey, setStepOutput]);

  const handleContinue = () => {
    if (uploadedUrl) advanceStep();
  };

  return (
    <div className={`p-6 transition-all ${isActive ? "opacity-100" : "opacity-30"}`}>
      <div className="flex items-center gap-3 mb-4">
        <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
          isCurrent ? "bg-[#d9ff00] text-black" : uploadedUrl ? "bg-[#d9ff00]/20 text-[#d9ff00]" : "bg-white/10 text-white/30"
        }`}>{uploadedUrl ? "✓" : stepIndex + 1}</span>
        <div>
          <h3 className="text-lg font-bold text-white">{title}</h3>
          {description && <p className="text-sm text-white/40">{description}</p>}
        </div>
      </div>

      <input type="file" ref={fileRef} accept={accept} onChange={handleUpload} className="hidden" />

      {!previewUrl ? (
        <button
          onClick={() => isActive && fileRef.current?.click()}
          disabled={uploading || !isActive}
          className="w-full h-48 border-2 border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center gap-3 hover:border-[#d9ff00]/30 hover:bg-white/[0.01] transition-all cursor-pointer disabled:cursor-not-allowed"
        >
          <span className="text-4xl">{icon}</span>
          <span className="text-sm text-white/40">
            {uploading ? "Uploading..." : "Click to upload or drag & drop"}
          </span>
        </button>
      ) : (
        <div className="relative">
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#0a0a0a]">
            {accept.includes("image") ? (
              <img src={previewUrl} alt={fileName} className="w-full max-h-64 object-contain" />
            ) : accept.includes("video") ? (
              <video src={previewUrl} controls className="w-full max-h-64" />
            ) : (
              <div className="p-6 text-center">
                <span className="text-2xl">🎵</span>
                <p className="text-sm text-white/60 mt-2">{fileName}</p>
              </div>
            )}
          </div>

          {uploading && (
            <div className="absolute inset-0 bg-black/50 rounded-2xl flex items-center justify-center">
              <span className="text-[#d9ff00] animate-spin text-xl">◌</span>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {uploadedUrl && <span className="text-xs text-green-400">✓ Uploaded successfully</span>}
              <button
                onClick={() => { setPreviewUrl(null); setUploadedUrl(null); setFileName(""); }}
                className="text-xs text-white/30 hover:text-white/60"
              >Replace</button>
            </div>

            {uploadedUrl && isCurrent && (
              <button
                onClick={handleContinue}
                className="px-6 py-2 rounded-xl bg-[#d9ff00] text-black font-bold text-sm hover:bg-[#c4e600] transition-all"
              >
                Continue →
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400">{error}</div>
      )}
    </div>
  );
}
