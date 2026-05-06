"use client";

import { useWorkflow } from "./WorkflowContext";

export default function ResultGallery() {
  const { assets, isComplete, pipeline } = useWorkflow();
  const entries = Object.entries(assets).filter(([_, url]) => url);

  if (entries.length === 0) return null;

  const isImage = (url) => /\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(url);

  return (
    <div className="mx-6 mb-8">
      {isComplete && (
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#d9ff00]/10 border border-[#d9ff00]/20 rounded-full">
            <span className="text-[#d9ff00]">✓</span>
            <span className="text-sm font-bold text-[#d9ff00]">All assets generated!</span>
          </div>
        </div>
      )}

      <h3 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-4">Generated Assets</h3>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {entries.map(([key, url]) => (
          <div key={key} className="group relative rounded-2xl overflow-hidden border border-white/10 bg-[#0a0a0a] hover:border-[#d9ff00]/30 transition-all">
            {isImage(url) ? (
              <img src={url} alt={key} className="w-full aspect-square object-cover" />
            ) : (
              <video src={url} className="w-full aspect-video object-cover" controls muted />
            )}

            {/* Overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="absolute bottom-0 left-0 right-0 p-3 flex items-center justify-between">
                <span className="text-[10px] font-mono text-white/60">{key}</span>
                <a
                  href={url}
                  download={`${key}.${isImage(url) ? 'png' : 'mp4'}`}
                  className="px-3 py-1 bg-[#d9ff00] text-black text-[10px] font-bold rounded-lg hover:bg-[#c4e600] transition-colors"
                >
                  Download
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
