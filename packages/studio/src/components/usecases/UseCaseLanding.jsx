"use client";

const USE_CASES = [
  {
    id: "usecase-short-drama",
    title: "Short Drama",
    description: "Create multi-scene short films with AI characters, dialogue, and cinematic shots",
    icon: "🎬",
    steps: 5,
    gradient: "from-red-500/20 to-orange-500/20",
    tags: ["Video", "LipSync", "Character"],
  },
  {
    id: "usecase-comics",
    title: "Comics & Manga",
    description: "Design characters, create panel layouts, and generate consistent scene-by-scene art",
    icon: "💬",
    steps: 4,
    gradient: "from-blue-500/20 to-purple-500/20",
    tags: ["Image", "Character", "Style"],
  },
  {
    id: "usecase-product-ads",
    title: "Product Ads",
    description: "Upload your product, generate stunning backgrounds, lifestyle shots, and video ads",
    icon: "🛍️",
    steps: 3,
    gradient: "from-emerald-500/20 to-teal-500/20",
    tags: ["Upload", "Image", "Video"],
  },
  {
    id: "usecase-ai-influencer",
    title: "AI Influencer",
    description: "Create a consistent AI character for social media with poses, content, and talking videos",
    icon: "🤳",
    steps: 4,
    gradient: "from-pink-500/20 to-rose-500/20",
    tags: ["Character", "Image", "LipSync"],
  },
  {
    id: "usecase-virtual-tryon",
    title: "Virtual Try-On",
    description: "Upload a person photo and try different outfits, hairstyles, and looks instantly",
    icon: "👗",
    steps: 3,
    gradient: "from-violet-500/20 to-indigo-500/20",
    tags: ["Upload", "I2I", "Fashion"],
  },
  {
    id: "usecase-music-video",
    title: "Music Video",
    description: "Upload your track, generate visual scenes, and create a complete music video",
    icon: "🎵",
    steps: 5,
    gradient: "from-amber-500/20 to-yellow-500/20",
    tags: ["Audio", "Image", "Video"],
  },
  {
    id: "usecase-storyboard",
    title: "Storyboard",
    description: "Turn your script into a visual storyboard with AI-generated scene images",
    icon: "📋",
    steps: 3,
    gradient: "from-cyan-500/20 to-sky-500/20",
    tags: ["Script", "Image", "Layout"],
  },
  {
    id: "usecase-social-content",
    title: "Social Content",
    description: "Quick-generate optimized content for TikTok, Reels, Shorts, and YouTube",
    icon: "📱",
    steps: 3,
    gradient: "from-fuchsia-500/20 to-pink-500/20",
    tags: ["Video", "Quick", "Social"],
  },
];

export default function UseCaseLanding({ onSelectUseCase }) {
  return (
    <div className="h-full overflow-auto custom-scrollbar">
      {/* Hero */}
      <div className="relative px-6 pt-16 pb-12 text-center">
        <div className="absolute inset-0 bg-gradient-to-b from-[#d9ff00]/[0.03] to-transparent pointer-events-none" />
        <h1 className="text-4xl sm:text-5xl font-black text-white tracking-tight mb-3">
          Create <span className="text-[#d9ff00]">Anything</span> with AI
        </h1>
        <p className="text-base text-white/40 max-w-xl mx-auto">
          Choose a use case below to start a guided workflow. Each one combines image, video, and audio AI into a complete creative pipeline.
        </p>
      </div>

      {/* Card Grid */}
      <div className="px-6 pb-8 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {USE_CASES.map((uc) => (
            <button
              key={uc.id}
              onClick={() => onSelectUseCase(uc.id)}
              className="group relative text-left bg-white/[0.02] border border-white/[0.05] rounded-2xl overflow-hidden hover:border-[#d9ff00]/40 hover:scale-[1.02] transition-all duration-200"
            >
              {/* Gradient header */}
              <div className={`h-32 bg-gradient-to-br ${uc.gradient} flex items-center justify-center`}>
                <span className="text-5xl group-hover:scale-110 transition-transform duration-200">{uc.icon}</span>
              </div>

              {/* Content */}
              <div className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-white group-hover:text-[#d9ff00] transition-colors">
                    {uc.title}
                  </h3>
                  <span className="text-[10px] font-mono text-white/20 bg-white/5 px-2 py-0.5 rounded-full">
                    {uc.steps} steps
                  </span>
                </div>
                <p className="text-[12px] text-white/35 leading-relaxed line-clamp-2">{uc.description}</p>

                {/* Tags */}
                <div className="flex gap-1.5 mt-3">
                  {uc.tags.map((tag) => (
                    <span key={tag} className="text-[9px] font-semibold text-white/20 bg-white/[0.04] px-2 py-0.5 rounded-full uppercase tracking-wider">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Hover glow */}
              <div className="absolute inset-0 bg-[#d9ff00]/[0.02] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
            </button>
          ))}
        </div>
      </div>

      {/* Bottom link to studios */}
      <div className="px-6 pb-16 text-center">
        <div className="inline-flex items-center gap-2 text-xs text-white/20">
          <div className="w-8 h-[1px] bg-white/10" />
          Or use the raw studios above for freeform generation
          <div className="w-8 h-[1px] bg-white/10" />
        </div>
      </div>
    </div>
  );
}
