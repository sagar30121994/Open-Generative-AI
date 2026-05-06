"use client";

import { useWorkflow } from "../engine/WorkflowContext";

export default function AssetGallery({ title = "Generated Assets" }) {
  const { assets, steps } = useWorkflow();
  const assetEntries = Object.entries(assets).filter(([_, url]) => url);

  if (assetEntries.length === 0) return null;

  const isImage = (url) => /\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(url);
  const isVideo = (url) => /\.(mp4|webm|mov)(\?|$)/i.test(url);

  return (
    <div className="p-6 border-t border-white/[0.03]">
      <h3 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-4">{title}</h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {assetEntries.map(([key, url]) => (
          <div key={key} className="group relative rounded-xl overflow-hidden border border-white/10 bg-[#0a0a0a]">
            {isImage(url) ? (
              <img src={url} alt={key} className="w-full aspect-square object-cover" />
            ) : isVideo(url) ? (
              <video src={url} className="w-full aspect-video object-cover" muted />
            ) : (
              <div className="w-full aspect-square flex items-center justify-center bg-white/[0.02]">
                <span className="text-2xl">📄</span>
              </div>
            )}

            {/* Label overlay */}
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-2">
              <p className="text-[10px] font-mono text-white/60 truncate">{key}</p>
            </div>

            {/* Hover actions */}
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
              <a
                href={url}
                download
                className="px-3 py-1.5 bg-white/10 rounded-lg text-xs text-white/80 hover:bg-white/20 transition-colors"
              >
                Download
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
