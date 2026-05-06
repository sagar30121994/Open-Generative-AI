"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { generateImage } from "../../../muapi.js";
import { t2iModels, isModelAvailable } from "../../../models.js";
import { LAYOUTS, ART_STYLES, GENRES, createEmptyPage, applyLayout } from "./layoutTemplates.js";
import { parseComicDirectorResponse, callComicDirector, saveProject, generateProjectId } from "./comicUtils.js";
import PageEditor from "./PageEditor.jsx";

const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";

function getModel(models) {
  // Prefer Google Imagen (working + free with API key), then Fal, then others
  const preferred = ["google-imagen4-fast", "google-imagen4", "google-imagen4-ultra"];
  for (const id of preferred) {
    const m = models.find(m => m.id === id && isModelAvailable(m.endpoint || m.id));
    if (m) return m.id;
  }
  // Then try fal models
  const falModel = models.find(m => isModelAvailable(m.endpoint || m.id) && (m.endpoint || m.id).includes("fal"));
  if (falModel) return falModel.id;
  return models.find(m => isModelAvailable(m.endpoint || m.id))?.id || models[0]?.id || "";
}

const CONTENT_RATINGS = [
  { id: "all_ages", label: "All Ages", desc: "Family friendly content", icon: "🟢" },
  { id: "teen", label: "Teen (13+)", desc: "Mild themes, no explicit content", icon: "🟡" },
  { id: "mature", label: "Mature (17+)", desc: "Violence, suggestive themes", icon: "🟠" },
  { id: "explicit", label: "Explicit (18+)", desc: "Adult content, NSFW", icon: "🔴" },
];

export default function ComicStudio({ onBack }) {
  // Project state
  const [mode, setMode] = useState("setup"); // setup | editor
  const [project, setProject] = useState({
    id: generateProjectId(),
    title: "",
    genre: GENRES[0],
    artStyle: ART_STYLES[0],
    contentRating: "all_ages",
    characters: [],
    pages: [],
    model: "google-imagen4-fast",
  });
  const [story, setStory] = useState("");
  const [pageCount, setPageCount] = useState("5");
  const [panelsPerPage, setPanelsPerPage] = useState("4");
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [generatingAll, setGeneratingAll] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [genProgress, setGenProgress] = useState({ current: 0, total: 0 });

  // Character state
  const [newCharName, setNewCharName] = useState("");
  const [newCharDesc, setNewCharDesc] = useState("");
  const [generatingChar, setGeneratingChar] = useState(null);

  // Auto-save
  useEffect(() => {
    if (mode === "editor" && project.pages.length > 0) {
      const t = setTimeout(() => saveProject(project), 3000);
      return () => clearTimeout(t);
    }
  }, [project, mode]);

  // ── Model selection based on content rating ──
  const getGenModel = useCallback(() => {
    const rating = project.contentRating;
    if (rating === "mature" || rating === "explicit") {
      // Use Fal/Replicate models that support mature content
      const falModel = t2iModels.find(m => isModelAvailable(m.endpoint || m.id) && (m.id.includes("flux") || m.id.includes("sdxl")));
      return falModel?.id || project.model || "google-imagen4-fast";
    }
    return project.model || "google-imagen4-fast";
  }, [project.contentRating, project.model]);

  // ── Add character ──
  const addCharacter = useCallback(async () => {
    if (!newCharName.trim() || !newCharDesc.trim()) return;
    const charId = `char-${Date.now()}`;
    setGeneratingChar(charId);

    try {
      const prompt = `Character portrait: ${newCharDesc}. ${project.artStyle.suffix}, character reference sheet, detailed face, clear features`;
      const result = await generateImage("", { model: getGenModel(), prompt, aspect_ratio: "1:1" });
      const url = result?.url || result?.outputs?.[0];

      setProject(prev => ({
        ...prev,
        characters: [...prev.characters, { id: charId, name: newCharName, description: newCharDesc, referenceUrl: url || null }],
      }));
      setNewCharName("");
      setNewCharDesc("");
    } catch (err) {
      console.error("Character gen failed:", err);
      setProject(prev => ({
        ...prev,
        characters: [...prev.characters, { id: charId, name: newCharName, description: newCharDesc, referenceUrl: null }],
      }));
    } finally {
      setGeneratingChar(null);
    }
  }, [newCharName, newCharDesc, project.artStyle, getGenModel]);

  // ── AI Director: Break story into pages ──
  const handleAIDirector = useCallback(async () => {
    if (!story.trim()) return;
    setOptimizing(true);

    try {
      const text = await callComicDirector(story, parseInt(pageCount), project.genre.label, project.artStyle.label);
      const parsed = parseComicDirectorResponse(text);

      // Create pages from AI output
      const defaultLayout = LAYOUTS.find(l => l.panels.length === parseInt(panelsPerPage)) || LAYOUTS[4];
      const pages = [];

      if (parsed.pages.length > 0) {
        parsed.pages.forEach((p, i) => {
          const page = createEmptyPage(i + 1, defaultLayout.id);
          p.panels.forEach((panel, j) => {
            if (page.panels[j]) page.panels[j].scene = panel.scene;
          });
          pages.push(page);
        });
      } else {
        // Fallback: split text into pages manually
        const scenes = text.split(/\n\n+/).filter(s => s.trim() && !s.startsWith("CHARACTER") && !s.startsWith("STYLE"));
        const panelCount = parseInt(panelsPerPage);
        for (let i = 0; i < scenes.length; i += panelCount) {
          const page = createEmptyPage(Math.floor(i / panelCount) + 1, defaultLayout.id);
          for (let j = 0; j < panelCount && i + j < scenes.length; j++) {
            if (page.panels[j]) {
              page.panels[j].scene = scenes[i + j].replace(/^SCENE\s*\d+[:\-.\s]*/i, "").trim();
            }
          }
          pages.push(page);
        }
      }

      // Extract characters from AI response
      if (parsed.characters.length > 0) {
        const chars = parsed.characters.map(c => ({ id: c.id, name: `Character ${c.id}`, description: c.description, referenceUrl: null }));
        setProject(prev => ({ ...prev, characters: [...prev.characters, ...chars], pages }));
      } else {
        setProject(prev => ({ ...prev, pages }));
      }

      setMode("editor");
    } catch (err) {
      console.error("AI Director failed:", err);
      // Fallback: create empty pages
      const pages = Array.from({ length: parseInt(pageCount) }, (_, i) => createEmptyPage(i + 1, "manga-4"));
      setProject(prev => ({ ...prev, pages }));
      setMode("editor");
    } finally {
      setOptimizing(false);
    }
  }, [story, pageCount, panelsPerPage, project.genre, project.artStyle]);

  // ── Create pages manually (skip AI) ──
  const handleCreateDirect = () => {
    const layoutId = LAYOUTS.find(l => l.panels.length === parseInt(panelsPerPage))?.id || "manga-4";
    const pages = Array.from({ length: parseInt(pageCount) }, (_, i) => createEmptyPage(i + 1, layoutId));
    setProject(prev => ({ ...prev, pages }));
    setMode("editor");
  };

  // ── Generate all panels on current page ──
  const generateCurrentPage = useCallback(async () => {
    const page = project.pages[currentPageIndex];
    if (!page) return;
    setGenerating(true);

    const charDesc = project.characters.map(c => c.description).join(", ");
    const charRef = project.characters.find(c => c.referenceUrl)?.referenceUrl;
    const i2iMod = getModel(i2iModels);

    for (let i = 0; i < page.panels.length; i++) {
      const panel = page.panels[i];
      if (panel.imageUrl || !panel.scene) continue;

      setProject(prev => {
        const pages = [...prev.pages];
        pages[currentPageIndex] = {
          ...pages[currentPageIndex],
          panels: pages[currentPageIndex].panels.map((p, j) => j === i ? { ...p, status: "generating" } : p),
        };
        return { ...prev, pages };
      });

      try {
        const prompt = `${charDesc ? charDesc + ", " : ""}${panel.scene}. ${project.artStyle.suffix}, comic panel`;
        const result = await generateImage("", { model: getGenModel(), prompt, aspect_ratio: "3:4" });
        const url = result?.url || result?.outputs?.[0];

        setProject(prev => {
          const pages = [...prev.pages];
          pages[currentPageIndex] = {
            ...pages[currentPageIndex],
            panels: pages[currentPageIndex].panels.map((p, j) => j === i ? { ...p, imageUrl: url, status: "complete" } : p),
          };
          return { ...prev, pages };
        });
      } catch (err) {
        console.error(`Panel ${i + 1} failed:`, err);
        setProject(prev => {
          const pages = [...prev.pages];
          pages[currentPageIndex] = {
            ...pages[currentPageIndex],
            panels: pages[currentPageIndex].panels.map((p, j) => j === i ? { ...p, status: "empty" } : p),
          };
          return { ...prev, pages };
        });
      }
    }
    setGenerating(false);
  }, [project, currentPageIndex, getGenModel]);

  // ── Generate ALL pages — parallel with concurrency cap ──
  const generateAllPages = useCallback(async () => {
    setGeneratingAll(true);
    const charDesc = project.characters.map(c => c.description).join(", ");

    // Build a flat queue of {pi, pj} jobs across the whole book
    const jobs = [];
    project.pages.forEach((page, pi) => {
      page.panels.forEach((panel, pj) => {
        if (!panel.imageUrl && panel.scene) jobs.push({ pi, pj, scene: panel.scene });
      });
    });

    const total = jobs.length;
    setGenProgress({ current: 0, total });
    let done = 0;

    const MAX_CONCURRENCY = 6;
    const queue = [...jobs];

    const runJob = async ({ pi, pj, scene }) => {
      try {
        const prompt = `${charDesc ? charDesc + ", " : ""}${scene}. ${project.artStyle.suffix}, comic panel`;
        const result = await generateImage("", { model: getGenModel(), prompt, aspect_ratio: "3:4" });
        const url = result?.url || result?.outputs?.[0];
        setProject(prev => {
          const pages = [...prev.pages];
          pages[pi] = {
            ...pages[pi],
            panels: pages[pi].panels.map((p, j) => j === pj ? { ...p, imageUrl: url, status: "complete" } : p),
          };
          return { ...prev, pages };
        });
      } catch (e) {
        console.error(`Panel ${pi}.${pj} failed:`, e);
      } finally {
        done++;
        setGenProgress({ current: done, total });
      }
    };

    const workers = Array.from({ length: Math.min(MAX_CONCURRENCY, queue.length) }, async () => {
      while (queue.length) {
        const next = queue.shift();
        if (!next) return;
        await runJob(next);
      }
    });
    await Promise.all(workers);

    setGeneratingAll(false);
  }, [project, getGenModel]);

  // ── Update panel data ──
  const updatePanel = useCallback((pageIdx, panelIdx, updates) => {
    setProject(prev => {
      const pages = [...prev.pages];
      pages[pageIdx] = {
        ...pages[pageIdx],
        panels: pages[pageIdx].panels.map((p, j) => j === panelIdx ? { ...p, ...updates } : p),
      };
      return { ...prev, pages };
    });
  }, []);

  // ── Add page ──
  const addPage = useCallback(() => {
    const layoutId = LAYOUTS.find(l => l.panels.length === parseInt(panelsPerPage))?.id || "manga-4";
    setProject(prev => ({
      ...prev,
      pages: [...prev.pages, createEmptyPage(prev.pages.length + 1, layoutId)],
    }));
  }, [panelsPerPage]);

  // ── Change page layout ──
  const changePageLayout = useCallback((pageIdx, layoutId) => {
    setProject(prev => {
      const pages = [...prev.pages];
      pages[pageIdx] = applyLayout(pages[pageIdx], layoutId);
      return { ...prev, pages };
    });
  }, []);

  const currentPage = project.pages[currentPageIndex];
  const totalPanels = project.pages.reduce((s, p) => s + p.panels.length, 0);
  const completedPanels = project.pages.reduce((s, p) => s + p.panels.filter(pan => pan.imageUrl).length, 0);

  // ════════════════════════════════════════════════════════════════
  // EDITOR MODE
  // ════════════════════════════════════════════════════════════════
  if (mode === "editor") {
    return (
      <div className="h-full flex bg-[#030303]">
        {/* Left: Page Navigator */}
        <div className="w-48 bg-[#0a0a0a] border-r border-white/[0.06] flex flex-col flex-shrink-0">
          <div className="p-3 border-b border-white/[0.04]">
            <h3 className="text-xs font-bold text-white/50 uppercase">Pages</h3>
            <p className="text-[9px] text-white/20 mt-0.5">{completedPanels}/{totalPanels} panels done</p>
          </div>

          <div className="flex-1 overflow-auto p-2 space-y-1.5">
            {project.pages.map((page, i) => {
              const filledPanels = page.panels.filter(p => p.imageUrl).length;
              const totalP = page.panels.length;
              const isActive = i === currentPageIndex;
              return (
                <button key={page.id} onClick={() => setCurrentPageIndex(i)}
                  className={`w-full rounded-xl p-2 text-left transition-all ${
                    isActive ? "bg-[#d9ff00]/10 border border-[#d9ff00]/30" : "bg-white/[0.02] border border-transparent hover:border-white/[0.06]"
                  }`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${isActive ? "text-[#d9ff00]" : "text-white/60"}`}>P.{page.pageNumber}</span>
                    <span className={`text-[9px] ${filledPanels === totalP ? "text-green-400" : "text-white/20"}`}>
                      {filledPanels}/{totalP}
                    </span>
                  </div>
                  {/* Mini thumbnail grid */}
                  <div className="mt-1.5 aspect-[3/4] bg-black/30 rounded-lg overflow-hidden relative">
                    {page.panels.map((panel, j) => (
                      <div key={j} className="absolute" style={{
                        left: `${panel.x}%`, top: `${panel.y}%`,
                        width: `${panel.w}%`, height: `${panel.h}%`,
                        padding: "1px",
                      }}>
                        <div className={`w-full h-full rounded-sm ${panel.imageUrl ? "" : "bg-white/5"}`}>
                          {panel.imageUrl && <img src={panel.imageUrl} className="w-full h-full object-cover rounded-sm" />}
                        </div>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-2 border-t border-white/[0.04] space-y-1.5">
            <button onClick={addPage}
              className="w-full py-2 bg-white/5 text-white/50 text-xs font-bold rounded-xl hover:bg-white/10 transition-all">
              ➕ Add Page
            </button>
            <button onClick={generateAllPages} disabled={generatingAll}
              className="w-full py-2 bg-[#d9ff00] text-black text-xs font-black rounded-xl hover:bg-[#c4e600] disabled:opacity-30 transition-all">
              {generatingAll ? `◌ ${genProgress.current}/${genProgress.total}` : "⚡ Generate All"}
            </button>
          </div>
        </div>

        {/* Center: Page Editor */}
        <div className="flex-1 flex flex-col">
          {/* Toolbar */}
          <div className="h-11 bg-[#0a0a0a]/90 border-b border-white/[0.06] px-4 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              <button onClick={() => setMode("setup")} className="text-xs text-white/30 hover:text-white/60 flex items-center gap-1">
                ← Back
              </button>
              <span className="text-white/10">|</span>
              <span className="text-xs font-bold text-white/60">Page {(currentPage?.pageNumber || 1)}</span>
              <span className="text-[10px] text-white/20">of {project.pages.length}</span>
            </div>

            <div className="flex items-center gap-2">
              {/* Layout selector */}
              <div className="flex gap-1 bg-white/[0.03] rounded-lg p-0.5">
                {LAYOUTS.slice(0, 6).map(l => (
                  <button key={l.id} onClick={() => changePageLayout(currentPageIndex, l.id)}
                    title={l.name}
                    className={`px-2 py-1 rounded text-[10px] transition-all ${
                      currentPage?.layoutId === l.id ? "bg-[#d9ff00] text-black font-bold" : "text-white/30 hover:text-white/60"
                    }`}>{l.icon}</button>
                ))}
              </div>

              {/* Gen current page */}
              <button onClick={generateCurrentPage} disabled={generating}
                className="px-3 py-1.5 bg-[#d9ff00] text-black text-[10px] font-bold rounded-lg hover:bg-[#c4e600] disabled:opacity-30 transition-all">
                {generating ? "◌ Generating..." : "⚡ Generate Page"}
              </button>

              {/* Page nav arrows */}
              <div className="flex gap-1">
                <button onClick={() => setCurrentPageIndex(Math.max(0, currentPageIndex - 1))} disabled={currentPageIndex === 0}
                  className="w-7 h-7 rounded-lg bg-white/5 text-white/40 flex items-center justify-center hover:bg-white/10 disabled:opacity-20">←</button>
                <button onClick={() => setCurrentPageIndex(Math.min(project.pages.length - 1, currentPageIndex + 1))} disabled={currentPageIndex >= project.pages.length - 1}
                  className="w-7 h-7 rounded-lg bg-white/5 text-white/40 flex items-center justify-center hover:bg-white/10 disabled:opacity-20">→</button>
              </div>
            </div>
          </div>

          {/* Page canvas */}
          {currentPage && (
            <PageEditor
              page={currentPage}
              pageIndex={currentPageIndex}
              artStyle={project.artStyle}
              characters={project.characters}
              model={getGenModel()}
              contentRating={project.contentRating}
              onUpdatePanel={updatePanel}
            />
          )}
        </div>

        {/* Right: Characters panel */}
        <div className="w-52 bg-[#0a0a0a] border-l border-white/[0.06] flex flex-col flex-shrink-0">
          <div className="p-3 border-b border-white/[0.04]">
            <h3 className="text-xs font-bold text-white/50 uppercase">Characters</h3>
          </div>
          <div className="flex-1 overflow-auto p-2 space-y-2">
            {project.characters.map(char => (
              <div key={char.id} className="bg-white/[0.02] border border-white/[0.05] rounded-xl p-2">
                {char.referenceUrl ? (
                  <img src={char.referenceUrl} className="w-full aspect-square object-cover rounded-lg mb-2" />
                ) : (
                  <div className="w-full aspect-square bg-white/[0.03] rounded-lg mb-2 flex items-center justify-center text-2xl text-white/10">?</div>
                )}
                <p className="text-[11px] font-bold text-white/80">{char.name}</p>
                <p className="text-[9px] text-white/30 line-clamp-2">{char.description}</p>
              </div>
            ))}
          </div>

          {/* Content rating */}
          <div className="p-2 border-t border-white/[0.04]">
            <p className="text-[9px] font-bold text-white/30 uppercase mb-1.5">Rating</p>
            <select value={project.contentRating}
              onChange={(e) => setProject(prev => ({ ...prev, contentRating: e.target.value }))}
              className="w-full p-1.5 bg-black/30 border border-white/[0.06] rounded-lg text-[10px] text-white/60 focus:outline-none">
              {CONTENT_RATINGS.map(r => (
                <option key={r.id} value={r.id} className="bg-[#0a0a0a]">{r.icon} {r.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════
  // SETUP MODE
  // ════════════════════════════════════════════════════════════════
  return (
    <div className="h-full overflow-auto custom-scrollbar bg-[#030303]">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 flex items-center gap-4">
        <button onClick={onBack} className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-all">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <div>
          <h1 className="text-2xl font-black text-white">Manga / Comic Studio</h1>
          <p className="text-sm text-white/40">Create full comics with page-by-page editing, character consistency, and AI auto-generation</p>
        </div>
      </div>

      <div className="px-6 pb-8 max-w-3xl mx-auto space-y-6">
        {/* Project info */}
        <div className="bg-white/[0.015] border border-white/[0.06] rounded-2xl p-5 space-y-4">
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Project Title</label>
            <input value={project.title} onChange={(e) => setProject(prev => ({ ...prev, title: e.target.value }))}
              placeholder="My Manga Project"
              className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/15 focus:outline-none focus:border-[#d9ff00]/30" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Genre</label>
              <div className="flex gap-1.5 flex-wrap">
                {GENRES.map(g => (
                  <button key={g.id} onClick={() => setProject(prev => ({ ...prev, genre: g }))}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-semibold transition-all ${
                      project.genre.id === g.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/40 hover:bg-white/10"
                    }`}>{g.label}</button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Art Style</label>
              <div className="flex gap-1.5 flex-wrap">
                {ART_STYLES.map(s => (
                  <button key={s.id} onClick={() => setProject(prev => ({ ...prev, artStyle: s }))}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-semibold transition-all ${
                      project.artStyle.id === s.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/40 hover:bg-white/10"
                    }`}>{s.label}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Pages</label>
              <div className="flex gap-1.5">
                {["3","5","10","20","50","100"].map(n => (
                  <button key={n} onClick={() => setPageCount(n)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      pageCount === n ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/40"
                    }`}>{n}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Panels per Page</label>
              <div className="flex gap-1.5">
                {["1","2","3","4","6","9"].map(n => (
                  <button key={n} onClick={() => setPanelsPerPage(n)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      panelsPerPage === n ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/40"
                    }`}>{n}</button>
                ))}
              </div>
            </div>
          </div>

          {/* Content Rating */}
          <div>
            <label className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2 block">Content Rating</label>
            <div className="flex gap-2">
              {CONTENT_RATINGS.map(r => (
                <button key={r.id} onClick={() => setProject(prev => ({ ...prev, contentRating: r.id }))}
                  className={`flex-1 p-3 rounded-xl border text-left transition-all ${
                    project.contentRating === r.id ? "bg-white/5 border-[#d9ff00]/40" : "bg-white/[0.01] border-white/[0.05] hover:border-white/10"
                  }`}>
                  <span className="text-lg">{r.icon}</span>
                  <p className="text-[10px] font-bold text-white/70 mt-1">{r.label}</p>
                  <p className="text-[8px] text-white/30">{r.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Characters */}
        <div className="bg-white/[0.015] border border-white/[0.06] rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white/70">Characters</h3>
          <p className="text-xs text-white/30">Add characters for consistency across all pages</p>

          {project.characters.length > 0 && (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {project.characters.map(char => (
                <div key={char.id} className="flex-shrink-0 w-28 bg-white/[0.02] border border-white/[0.05] rounded-xl p-2 text-center">
                  {char.referenceUrl ? (
                    <img src={char.referenceUrl} className="w-20 h-20 mx-auto rounded-lg object-cover" />
                  ) : (
                    <div className="w-20 h-20 mx-auto rounded-lg bg-white/5 flex items-center justify-center text-xl text-white/10">
                      {generatingChar === char.id ? <span className="animate-spin text-[#d9ff00]">◌</span> : "?"}
                    </div>
                  )}
                  <p className="text-[10px] font-bold text-white/70 mt-2 truncate">{char.name}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <input value={newCharName} onChange={(e) => setNewCharName(e.target.value)} placeholder="Name"
              className="w-28 bg-black/30 border border-white/[0.06] rounded-lg px-3 py-2 text-xs text-white placeholder:text-white/15 focus:outline-none" />
            <input value={newCharDesc} onChange={(e) => setNewCharDesc(e.target.value)} placeholder="Auburn hair, green eyes, detective in leather jacket..."
              className="flex-1 bg-black/30 border border-white/[0.06] rounded-lg px-3 py-2 text-xs text-white placeholder:text-white/15 focus:outline-none" />
            <button onClick={addCharacter} disabled={!newCharName.trim() || !newCharDesc.trim() || !!generatingChar}
              className="px-4 py-2 bg-[#d9ff00] text-black text-xs font-bold rounded-lg hover:bg-[#c4e600] disabled:opacity-30 transition-all">
              {generatingChar ? "◌" : "Add"}
            </button>
          </div>
        </div>

        {/* Story */}
        <div className="bg-white/[0.015] border border-white/[0.06] rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white/70">Story</h3>
          <textarea value={story} onChange={(e) => setStory(e.target.value)}
            placeholder="Write your full story here. The AI Director will break it into pages and panels automatically. You can write as much as you want — novels, short stories, manga plots..."
            rows={10}
            className="w-full bg-black/30 border border-white/[0.06] rounded-xl p-4 text-sm text-white placeholder:text-white/10 focus:outline-none focus:border-[#d9ff00]/30 resize-none font-mono leading-relaxed" />

          <div className="grid grid-cols-2 gap-3">
            <button onClick={handleAIDirector} disabled={optimizing || !story.trim()}
              className="h-14 rounded-xl bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-500/30 text-white font-bold text-sm disabled:opacity-30 transition-all flex items-center justify-center gap-2">
              {optimizing ? <><span className="animate-spin">◌</span> AI Breaking into pages...</> : <>🧠 AI Auto-Generate → {pageCount} Pages</>}
            </button>
            <button onClick={handleCreateDirect}
              className="h-14 rounded-xl bg-[#d9ff00] text-black font-black text-sm hover:bg-[#c4e600] transition-all flex items-center justify-center gap-2">
              🎬 Create Empty Pages → Manual Mode
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
