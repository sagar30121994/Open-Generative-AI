"use client";

export default function TemplateGallery({ templates = [], onSelect }) {
  if (!templates.length) return null;

  return (
    <div className="px-6 py-5 border-b border-white/[0.03]">
      <h3 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-3">
        Quick Start Ideas
      </h3>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
        {templates.map((t) => (
          <button
            key={t.id}
            onClick={() => onSelect?.(t)}
            className="flex-shrink-0 group relative w-48 bg-white/[0.02] border border-white/[0.05] rounded-2xl overflow-hidden hover:border-[#d9ff00]/40 hover:scale-[1.02] transition-all"
          >
            {/* Thumbnail */}
            <div className="h-24 bg-gradient-to-br from-[#d9ff00]/10 to-purple-500/10 flex items-center justify-center">
              <span className="text-2xl">{t.icon || "✨"}</span>
            </div>

            {/* Info */}
            <div className="p-3">
              <h4 className="text-xs font-semibold text-white/90 group-hover:text-[#d9ff00] transition-colors">
                {t.title}
              </h4>
              <p className="text-[10px] text-white/40 mt-1 line-clamp-2">{t.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
