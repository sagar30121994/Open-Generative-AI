"use client";

import { useState, useEffect } from "react";
import { createProject, saveProject } from "./dramaUtils.js";
import DramaCanvas from "./DramaCanvas";

export default function DramaStudio({ onBack }) {
  const [project, setProject] = useState(() => createProject("Untitled Drama"));

  // Auto-save every 3s
  useEffect(() => {
    const t = setTimeout(() => {
      if (project.scenes.length > 0 || project.characters.length > 0) saveProject(project);
    }, 3000);
    return () => clearTimeout(t);
  }, [project]);

  return (
    <div className="h-full flex flex-col bg-[#030303] text-white">
      {/* Project bar */}
      <div className="h-12 bg-[#0a0a0a] border-b border-white/[0.06] flex items-center justify-between px-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={onBack}
            className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <input
            value={project.title}
            onChange={(e) => setProject((p) => ({ ...p, title: e.target.value }))}
            className="bg-transparent text-sm font-bold text-white focus:outline-none border-b border-transparent focus:border-[#d9ff00]/30 w-64"
            placeholder="Untitled Drama"
          />
          <span className="text-[9px] text-[#d9ff00]/40 font-bold uppercase tracking-wider">
            🎬 Canvas Studio
          </span>
        </div>
      </div>

      {/* Canvas fills the rest */}
      <div className="flex-1 overflow-hidden">
        <DramaCanvas project={project} setProject={setProject} />
      </div>
    </div>
  );
}
