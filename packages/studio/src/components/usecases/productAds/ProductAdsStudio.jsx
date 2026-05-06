"use client";

import { useState, useCallback, useEffect } from "react";
import { generateImage, generateI2V, uploadFile, generateWithFaceDNA } from "../../../muapi.js";
import {
  createProductAdProject, createShot, saveProject,
  callProductDirector, parseShotList,
  listVoices, generateVoiceover, stitchCommercial,
} from "./productAdsUtils.js";
import { SHOT_ARCHETYPES, COLOR_GRADES, TONES, FONT_FAMILIES, PRODUCT_VIEWS, getArchetype } from "./shotLibrary.js";
import { buildShotPrompt, buildBrandSuffix } from "./brandUtils.js";

const PHASES = [
  { id: "brand",      label: "🎨 Brand" },
  { id: "dna",        label: "🧬 Product DNA" },
  { id: "shots",      label: "🎬 Shot List" },
  { id: "production", label: "🎥 Production" },
  { id: "commercial", label: "🎞️ Commercial" },
];

export default function ProductAdsStudio({ onBack }) {
  const [phase, setPhase] = useState("brand");
  const [project, setProject] = useState(() => createProductAdProject());
  const [selectedShot, setSelectedShot] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState("");
  const [voices, setVoices] = useState({ providers: [] });
  const [autoProducing, setAutoProducing] = useState(false);
  const [autoProgress, setAutoProgress] = useState({ step: "", current: 0, total: 0 });

  // Auto-save
  useEffect(() => {
    const t = setTimeout(() => saveProject(project), 3000);
    return () => clearTimeout(t);
  }, [project]);

  // Load voices
  useEffect(() => { listVoices().then(setVoices).catch(() => {}); }, []);

  // ── Helpers ──────────────────────────────────────────────────────────────
  const updateBrand = useCallback((updates) => setProject(p => ({ ...p, brand: { ...p.brand, ...updates } })), []);
  const updateProduct = useCallback((updates) => setProject(p => ({ ...p, product: { ...p.product, ...updates } })), []);
  const updateShot = useCallback((idx, updates) => {
    setProject(p => ({ ...p, shots: p.shots.map((s, i) => i === idx ? { ...s, ...updates } : s) }));
  }, []);
  const updateCommercial = useCallback((updates) => setProject(p => ({ ...p, commercial: { ...p.commercial, ...updates } })), []);
  const updateProductView = useCallback((key, url) => {
    setProject(p => ({ ...p, product: { ...p.product, views: { ...p.product.views, [key]: url } } }));
  }, []);

  // ── Phase 2: Product DNA ──────────────────────────────────────────────────
  const handleProductPhotoUpload = useCallback(async (file) => {
    setGenerating(true); setGenStatus("Uploading product photo...");
    try {
      const url = await uploadFile("", file);
      updateProduct({ dnaUrl: url, views: { ...project.product.views, heroFront: url } });
    } catch (err) { setGenStatus(`Upload failed: ${err.message}`); }
    finally { setGenerating(false); setGenStatus(""); }
  }, [project.product.views, updateProduct]);

  const generateProductView = useCallback(async (viewKey, viewAspect, viewPrompt, isAnchor = false) => {
    if (!project.product.description?.trim() && !project.product.dnaUrl) return;
    setGenerating(true); setGenStatus(`Generating ${viewKey}...`);
    try {
      const dna = project.product.dnaUrl || project.product.views?.heroFront;
      if (!isAnchor && dna) {
        const result = await generateWithFaceDNA("", {
          face_image_url: dna,
          prompt: `${project.product.description}. ${viewPrompt}, ${buildBrandSuffix(project.brand)}`,
          aspect_ratio: viewAspect,
        });
        const url = result?.url || result?.outputs?.[0];
        if (url) updateProductView(viewKey, url);
      } else {
        // Seedream 5.0 — agency-grade product photography (2K, sync)
        const result = await generateImage("", {
          model: project.settings.imageModel || "afflunce-seedream-5",
          prompt: `${project.product.description}. ${viewPrompt}, ${buildBrandSuffix(project.brand)}`,
          aspect_ratio: viewAspect,
        });
        const url = result?.url || result?.outputs?.[0];
        if (url) {
          updateProductView(viewKey, url);
          if (isAnchor) updateProduct({ dnaUrl: url });
        }
      }
    } catch (err) { setGenStatus(`Failed: ${err.message}`); }
    finally { setGenerating(false); setGenStatus(""); }
  }, [project, updateProductView, updateProduct]);

  const generateFullProductSheet = useCallback(async () => {
    if (!project.product.description?.trim()) return;
    setGenerating(true);

    let dna = project.product.dnaUrl || project.product.views?.heroFront;

    // Step 1: Anchor — Seedream 5.0 for hero shot quality
    if (!dna) {
      setGenStatus(`Generating anchor with Seedream 5.0...`);
      try {
        const result = await generateImage("", {
          model: project.settings.imageModel || "afflunce-seedream-5",
          prompt: `${project.product.description}. hero front view, clean studio lighting, plain white seamless background, premium product photography, sharp focus, ${buildBrandSuffix(project.brand)}`,
          aspect_ratio: "1:1",
        });
        const url = result?.url || result?.outputs?.[0];
        if (url) {
          updateProduct({ dnaUrl: url, views: { ...project.product.views, heroFront: url } });
          dna = url;
        }
      } catch (err) { setGenStatus(`Anchor failed: ${err.message}`); setGenerating(false); return; }
    }

    // Step 2: Generate other views via Nano Banana — IN PARALLEL
    const pending = PRODUCT_VIEWS.filter((v) => !v.isAnchor && !project.product.views?.[v.key]);
    if (pending.length === 0) {
      updateProduct({ locked: true });
      setGenerating(false); setGenStatus("");
      return;
    }
    setGenStatus(`Generating ${pending.length} views in parallel...`);
    let completed = 0;

    const tasks = pending.map(async (view) => {
      try {
        const result = await generateWithFaceDNA("", {
          face_image_url: dna,
          prompt: `${view.prompt}, ${buildBrandSuffix(project.brand)}`,
          aspect_ratio: view.aspect,
        });
        const url = result?.url || result?.outputs?.[0];
        if (url) updateProductView(view.key, url);
        completed++;
        setGenStatus(`${completed}/${pending.length} views done`);
      } catch (err) {
        completed++;
        console.error(`${view.label} failed:`, err.message);
        setGenStatus(`${completed}/${pending.length} views (1 failed)`);
      }
    });

    await Promise.all(tasks);

    updateProduct({ locked: true });
    setGenerating(false); setGenStatus("");
  }, [project, updateProduct, updateProductView]);

  // ── Phase 3: AI Shot List ──────────────────────────────────────────────────
  const runProductDirector = useCallback(async () => {
    if (!project.product.description?.trim()) return;
    setGenerating(true); setGenStatus("AI Director generating shot list...");
    try {
      const text = await callProductDirector({
        productName: project.product.name,
        productDescription: project.product.description,
        brand: project.brand,
        targetDuration: project.settings.targetDuration,
        usps: project.brand.usps,
      });
      const parsed = parseShotList(text);
      const shots = parsed.length > 0
        ? parsed.map((s, i) => ({ ...createShot(i + 1, s.archetype || "lifestyle"), ...s, shotNumber: i + 1 }))
        : [];
      setProject(p => ({ ...p, shots }));
      setGenStatus(`Generated ${shots.length} shots`);
    } catch (err) { setGenStatus(`Failed: ${err.message}`); }
    finally { setGenerating(false); }
  }, [project]);

  const addShotFromArchetype = useCallback((archetypeId) => {
    setProject(p => ({ ...p, shots: [...p.shots, createShot(p.shots.length + 1, archetypeId)] }));
  }, []);

  const generateShotStoryboard = useCallback(async (idx) => {
    const shot = project.shots[idx];
    if (!shot) return;
    updateShot(idx, { status: "generating" });
    try {
      const dna = project.product.dnaUrl || project.product.views?.heroFront;
      const prompt = buildShotPrompt(shot, project.product, project.brand);
      let result;
      if (dna) {
        // Nano Banana keeps the locked product identity AND respects the cinematic prompt
        result = await generateWithFaceDNA("", { face_image_url: dna, prompt, aspect_ratio: project.settings.aspectRatio });
      } else {
        // No DNA yet — go straight to Seedream 5.0 for agency-grade hero shots
        result = await generateImage("", {
          model: project.settings.imageModel || "afflunce-seedream-5",
          prompt,
          aspect_ratio: project.settings.aspectRatio,
        });
      }
      const url = result?.url || result?.outputs?.[0];
      updateShot(idx, { storyboardImage: url, status: "storyboarded" });
      return url;
    } catch (err) { updateShot(idx, { status: "empty" }); console.error(err); return null; }
  }, [project, updateShot]);

  // ── Phase 4: Production (3 takes per shot) ────────────────────────────────
  // Accepts overrideStoryboard so parallel shot pipelines can pass the URL
  // directly without waiting for React state to flush.
  const generateTakes = useCallback(async (idx, count = 3, overrideStoryboard) => {
    const shot = project.shots[idx];
    const storyboard = overrideStoryboard || shot?.storyboardImage;
    if (!shot || !storyboard) return null;
    setGenerating(true); setGenStatus(`Filming shot ${idx + 1} (${count} takes)...`);

    try {
      const prompt = buildShotPrompt(shot, project.product, project.brand);
      // Run takes in parallel for speed (3 takes ~ same time as 1)
      const promises = Array.from({ length: count }, (_, i) =>
        generateI2V("", {
          model: project.settings.videoModel || "afflunce-seedance-2-pro",
          image_url: storyboard,
          prompt,
          aspect_ratio: project.settings.aspectRatio,
          duration: Math.min(shot.duration || 5, 15),
          resolution: project.settings.videoResolution || "1080p",
          generate_audio: project.settings.generateAudio || false,
        }).then(r => r?.url || r?.outputs?.[0]).catch(err => {
          console.error(`Take ${i + 1} failed:`, err.message);
          return null;
        })
      );
      setGenStatus(`Shot ${idx + 1}: generating ${count} takes in parallel...`);
      const results = await Promise.all(promises);
      const newTakes = results.filter(Boolean);

      const allTakes = [...(shot.takes || []), ...newTakes];
      const finalClip = allTakes[allTakes.length - 1] || null;
      updateShot(idx, { takes: allTakes, finalClip, status: "filmed" });
      return finalClip;
    } finally { setGenerating(false); setGenStatus(""); }
  }, [project, updateShot]);

  const selectTake = useCallback((shotIdx, takeIdx) => {
    const shot = project.shots[shotIdx];
    if (!shot?.takes?.[takeIdx]) return;
    updateShot(shotIdx, { selectedTakeIdx: takeIdx, finalClip: shot.takes[takeIdx] });
  }, [project.shots, updateShot]);

  // ── Phase 5: Commercial ────────────────────────────────────────────────────
  const handleVoiceoverGenerate = useCallback(async () => {
    if (!project.commercial.voiceoverScript?.trim()) return;
    setGenerating(true); setGenStatus("Generating voiceover...");
    try {
      const url = await generateVoiceover({
        text: project.commercial.voiceoverScript,
        voice: project.commercial.voiceoverVoice,
        provider: project.commercial.voiceoverProvider,
      });
      updateCommercial({ voiceoverUrl: url });
    } catch (err) { setGenStatus(`Failed: ${err.message}`); }
    finally { setGenerating(false); setGenStatus(""); }
  }, [project.commercial, updateCommercial]);

  const handleMusicUpload = useCallback(async (file) => {
    setGenerating(true);
    try { const url = await uploadFile("", file); updateCommercial({ musicUrl: url }); }
    catch {}
    finally { setGenerating(false); }
  }, [updateCommercial]);

  const renderFinalCommercial = useCallback(async () => {
    const clipsReady = project.shots.filter(s => s.finalClip);
    if (clipsReady.length === 0) { setGenStatus("Generate shots first"); return; }

    setGenerating(true); setGenStatus("Rendering final commercial (FFmpeg)...");
    try {
      const result = await stitchCommercial({
        clips: project.shots.map(s => ({ url: s.finalClip, duration: s.duration, transitionOut: s.transitionOut })).filter(c => c.url),
        voiceoverUrl: project.commercial.voiceoverUrl,
        musicUrl: project.commercial.musicUrl,
        musicVolume: project.commercial.musicVolume,
        voiceoverVolume: project.commercial.voiceoverVolume,
        titleCard: project.commercial.titleCard.text ? { ...project.commercial.titleCard, text: project.brand.name || project.commercial.titleCard.text, subtitle: project.brand.tagline } : undefined,
        endCard: project.commercial.endCard.text ? { ...project.commercial.endCard, subtitle: project.brand.website } : undefined,
        colorGrade: project.commercial.colorGrade,
        formats: project.commercial.formats,
      });
      const outputs = result.outputs || [];
      updateCommercial({ finalUrl: outputs[0] });
      setGenStatus("Commercial rendered!");
    } catch (err) { setGenStatus(`Render failed: ${err.message}`); }
    finally { setGenerating(false); }
  }, [project, updateCommercial]);

  // ── Auto-Produce All ───────────────────────────────────────────────────────
  // Per-shot pipeline (storyboard → film) runs in parallel with concurrency cap.
  // Voiceover runs concurrently with filming. Stitch waits for everything.
  const autoProduceAll = useCallback(async () => {
    setAutoProducing(true);
    const MAX_CONCURRENCY = 5;
    setAutoProgress({ step: "Generating shot list…", current: 0, total: 5 });

    if (project.shots.length === 0) await runProductDirector();

    setAutoProgress({ step: "Generating product DNA…", current: 1, total: 5 });
    if (Object.values(project.product.views || {}).filter(Boolean).length < 4) await generateFullProductSheet();

    setAutoProgress({ step: "🚀 Parallel: storyboard + film all shots…", current: 2, total: 5 });

    // Per-shot pipeline (storyboard → film). Each one streams independently.
    const runShot = async (idx) => {
      const current = project.shots[idx];
      if (!current) return;
      let storyboard = current.storyboardImage;
      if (!storyboard) storyboard = await generateShotStoryboard(idx);
      if (storyboard && !current.finalClip) await generateTakes(idx, 1, storyboard);
    };

    const queue = project.shots.map((_, i) => i);
    const workers = Array.from({ length: Math.min(MAX_CONCURRENCY, queue.length) }, async () => {
      while (queue.length) {
        const next = queue.shift();
        if (next === undefined) return;
        try { await runShot(next); } catch (e) { console.error(`Shot ${next} failed`, e); }
      }
    });

    // Run voiceover in parallel with all the shot pipelines
    const voiceoverPromise =
      (!project.commercial.voiceoverUrl && project.commercial.voiceoverScript)
        ? handleVoiceoverGenerate().catch((e) => console.error("Voiceover failed:", e))
        : Promise.resolve();

    await Promise.all([...workers, voiceoverPromise]);

    setAutoProgress({ step: "Rendering final commercial…", current: 4, total: 5 });
    await renderFinalCommercial();

    setAutoProgress({ step: "✓ Complete!", current: 5, total: 5 });
    setTimeout(() => setAutoProducing(false), 1500);
  }, [project, runProductDirector, generateFullProductSheet, generateShotStoryboard, generateTakes, handleVoiceoverGenerate, renderFinalCommercial]);

  const stats = {
    shots: project.shots.length,
    storyboarded: project.shots.filter(s => s.storyboardImage).length,
    filmed: project.shots.filter(s => s.finalClip).length,
    runtime: project.shots.reduce((s, sh) => s + (sh.duration || 0), 0),
  };
  const currentShot = project.shots[selectedShot];

  // ════════════════════════════════════════════════════════════════════════
  return (
    <div className="h-full flex flex-col bg-[#030303] text-white">
      {/* Top bar */}
      <div className="h-12 bg-[#0a0a0a] border-b border-white/[0.06] flex items-center justify-between px-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          </button>
          <input value={project.title} onChange={(e) => setProject(p => ({ ...p, title: e.target.value }))}
            className="bg-transparent text-sm font-bold text-white focus:outline-none border-b border-transparent focus:border-[#d9ff00]/30 w-56" />
          <span className="text-[9px] text-white/20 font-mono">{stats.shots} shots · {stats.filmed} filmed · ~{stats.runtime}s</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={autoProduceAll} disabled={autoProducing || !project.product.description?.trim()}
            className="px-4 py-1.5 bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black text-xs font-black rounded-lg hover:shadow-lg hover:shadow-[#d9ff00]/20 disabled:opacity-30 transition-all flex items-center gap-2">
            {autoProducing ? <><span className="animate-spin">◌</span> {autoProgress.step}</> : "🎬 Auto-Produce Commercial"}
          </button>
          {genStatus && <span className="text-[10px] text-[#d9ff00]/70 animate-pulse">{genStatus}</span>}
        </div>
      </div>

      {/* Phase tabs */}
      <div className="h-10 bg-[#0a0a0a]/50 border-b border-white/[0.04] flex items-center px-4 gap-1 flex-shrink-0">
        {PHASES.map(p => (
          <button key={p.id} onClick={() => setPhase(p.id)}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              phase === p.id ? "bg-[#d9ff00] text-black" : "text-white/40 hover:text-white/70 hover:bg-white/5"
            }`}>{p.label}</button>
        ))}
        {autoProducing && (
          <div className="ml-auto flex items-center gap-2">
            <div className="w-32 h-1.5 bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-[#d9ff00] rounded-full transition-all" style={{ width: `${(autoProgress.current / autoProgress.total) * 100}%` }} />
            </div>
            <span className="text-[9px] text-white/30">{autoProgress.current}/{autoProgress.total}</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-hidden">

        {/* ════ BRAND PHASE ════ */}
        {phase === "brand" && (
          <div className="h-full overflow-auto p-6 max-w-3xl mx-auto space-y-5">
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white/70">Brand Identity</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Brand Name</label>
                  <input value={project.brand.name} onChange={(e) => updateBrand({ name: e.target.value })}
                    placeholder="Acme Inc." className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d9ff00]/30" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Tagline</label>
                  <input value={project.brand.tagline} onChange={(e) => updateBrand({ tagline: e.target.value })}
                    placeholder="The future, today." className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Website</label>
                  <input value={project.brand.website} onChange={(e) => updateBrand({ website: e.target.value })}
                    placeholder="acme.com" className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Price</label>
                  <input value={project.brand.price} onChange={(e) => updateBrand({ price: e.target.value })}
                    placeholder="$299" className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-white/40 uppercase block mb-2">Brand Colors</label>
                <div className="flex gap-3">
                  {["primary", "secondary", "accent"].map(k => (
                    <div key={k} className="flex-1">
                      <label className="text-[9px] text-white/30 capitalize">{k}</label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={project.brand.colors[k]}
                          onChange={(e) => updateBrand({ colors: { ...project.brand.colors, [k]: e.target.value } })}
                          className="w-10 h-10 rounded-lg cursor-pointer" />
                        <input type="text" value={project.brand.colors[k]}
                          onChange={(e) => updateBrand({ colors: { ...project.brand.colors, [k]: e.target.value } })}
                          className="flex-1 bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-white/40 uppercase block mb-2">Tone</label>
                <div className="flex gap-2 flex-wrap">
                  {TONES.map(t => (
                    <button key={t.id} onClick={() => updateBrand({ tone: t.id })}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                        project.brand.tone === t.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"
                      }`}>{t.label}</button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-white/40 uppercase block mb-2">Typography</label>
                <div className="flex gap-2">
                  {FONT_FAMILIES.map(f => (
                    <button key={f.id} onClick={() => updateBrand({ fontFamily: f.id })}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                        project.brand.fontFamily === f.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50"
                      }`}>{f.label}</button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Target Audience</label>
                <input value={project.brand.audience} onChange={(e) => updateBrand({ audience: e.target.value })}
                  placeholder="Young professionals, 25-34, tech-savvy"
                  className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
              </div>

              <div>
                <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">USPs (Key Selling Points)</label>
                <UspsInput usps={project.brand.usps} onChange={(usps) => updateBrand({ usps })} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Call to Action</label>
                  <input value={project.brand.cta} onChange={(e) => updateBrand({ cta: e.target.value })}
                    placeholder="Shop Now"
                    className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Logo</label>
                  <label className="cursor-pointer block">
                    <input type="file" accept="image/*" className="hidden"
                      onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const url = await uploadFile("", f); updateBrand({ logoUrl: url }); } catch {} }} />
                    <div className="bg-black/30 border-2 border-dashed border-white/[0.06] rounded-xl px-3 py-2 text-xs text-white/40 hover:border-white/15 transition-all">
                      {project.brand.logoUrl ? "✓ Logo uploaded" : "Upload PNG/SVG"}
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ════ DNA PHASE ════ */}
        {phase === "dna" && (
          <div className="h-full overflow-auto p-6 max-w-4xl mx-auto space-y-5">
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white/70">Product Identity (DNA)</h3>
                <button onClick={() => updateProduct({ locked: !project.product.locked })}
                  className={`px-3 py-1 text-[11px] font-bold rounded-lg ${project.product.locked ? "bg-[#d9ff00]/20 text-[#d9ff00] border border-[#d9ff00]/30" : "bg-white/5 text-white/30 border border-white/[0.06]"}`}>
                  {project.product.locked ? "🔒 Locked for Consistency" : "🔓 Unlocked"}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Product Name</label>
                  <input value={project.product.name} onChange={(e) => updateProduct({ name: e.target.value })}
                    placeholder="AirPods Max Pro" className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Category</label>
                  <input value={project.product.category} onChange={(e) => updateProduct({ category: e.target.value })}
                    placeholder="Wireless headphones" className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Detailed Visual Description (used in ALL prompts)</label>
                <textarea value={project.product.description} onChange={(e) => updateProduct({ description: e.target.value })}
                  rows={3}
                  placeholder="Premium over-ear wireless headphones in matte black aluminum, soft memory foam earcups, brushed aluminum bridge with embossed logo, USB-C charging port, single noise-cancel button on left earcup"
                  className="w-full bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/15 focus:outline-none resize-none leading-relaxed" />
              </div>

              {/* DNA upload section */}
              <div className="bg-purple-500/[0.04] border border-purple-500/20 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-[10px] font-bold text-purple-300 uppercase">🧬 Product DNA — Nano Banana</label>
                    <p className="text-[9px] text-white/30 mt-0.5">Upload a product photo OR auto-generate. Identity locked across ALL shots.</p>
                  </div>
                  {project.product.dnaUrl && <span className="text-[9px] text-green-400 font-bold bg-green-400/10 px-2 py-0.5 rounded-full">✓ DNA Locked</span>}
                </div>
                <div className="flex items-center gap-3">
                  <div className={`w-14 h-14 rounded-lg overflow-hidden border-2 flex-shrink-0 ${project.product.dnaUrl ? "border-purple-500/50" : "border-dashed border-purple-500/20"}`}>
                    {project.product.dnaUrl ? <img src={project.product.dnaUrl} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-lg text-purple-300/30">🧬</div>}
                  </div>
                  <label className="flex-1 cursor-pointer">
                    <input type="file" accept="image/*" className="hidden"
                      onChange={(e) => e.target.files?.[0] && handleProductPhotoUpload(e.target.files[0])} />
                    <div className="px-3 py-2 bg-purple-500/10 border border-purple-500/20 rounded-lg text-[10px] font-semibold text-purple-300 hover:bg-purple-500/20 text-center transition-all">
                      {project.product.dnaUrl ? "🔄 Replace with Photo" : "📷 Upload Product Photo (optional)"}
                    </div>
                  </label>
                  {project.product.dnaUrl && (
                    <button onClick={() => updateProduct({ dnaUrl: null, views: {} })}
                      className="px-2 py-2 bg-red-500/10 border border-red-500/20 rounded-lg text-[10px] text-red-400 hover:bg-red-500/20" title="Clear DNA">✕</button>
                  )}
                </div>
              </div>

              <button onClick={generateFullProductSheet} disabled={generating || !project.product.description?.trim()}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black font-black text-sm hover:shadow-lg hover:shadow-[#d9ff00]/20 disabled:opacity-30 transition-all flex items-center justify-center gap-2">
                {generating ? <><span className="animate-spin">◌</span> Generating...</> : project.product.dnaUrl ? <>🧬 Generate 7 Views with Nano Banana</> : <>🎬 Auto-Generate Product DNA + 7 Views</>}
              </button>
            </div>

            {/* Product views grid */}
            <div>
              <h4 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-3">Product Views</h4>
              <div className="grid grid-cols-4 gap-3">
                {PRODUCT_VIEWS.map(view => {
                  const url = project.product.views?.[view.key];
                  return (
                    <div key={view.key} className="group relative bg-[#0a0a0a] border border-white/[0.06] rounded-xl overflow-hidden hover:border-white/15 transition-all">
                      <div className={`${view.aspect === "1:1" ? "aspect-square" : view.aspect === "3:4" ? "aspect-[3/4]" : "aspect-video"} bg-black/30`}>
                        {url ? <img src={url} alt={view.label} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-white/5 text-2xl">?</div>}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/50 transition-all flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100">
                          <button onClick={() => generateProductView(view.key, view.aspect, view.prompt, view.isAnchor)} disabled={generating}
                            className="px-2 py-1 bg-[#d9ff00] text-black text-[9px] font-bold rounded-lg hover:bg-[#c4e600] disabled:opacity-30">{url ? "↻" : "⚡"}</button>
                          {url && <a href={url} download className="px-2 py-1 bg-white/20 text-white text-[9px] font-bold rounded-lg">↓</a>}
                        </div>
                      </div>
                      <div className="p-2 text-center">
                        <p className="text-[10px] font-semibold text-white/50">{view.label}</p>
                        {url && <span className="text-[8px] text-green-400">✓</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ════ SHOTS PHASE ════ */}
        {phase === "shots" && (
          <div className="h-full flex">
            {/* Library sidebar */}
            <div className="w-56 bg-[#0a0a0a] border-r border-white/[0.06] flex flex-col flex-shrink-0">
              <div className="p-3 border-b border-white/[0.04]">
                <h3 className="text-[10px] font-bold text-white/30 uppercase">Shot Library</h3>
                <p className="text-[9px] text-white/20 mt-0.5">Click to add</p>
              </div>
              <div className="flex-1 overflow-auto p-2 space-y-1">
                {SHOT_ARCHETYPES.map(a => (
                  <button key={a.id} onClick={() => addShotFromArchetype(a.id)}
                    className="w-full text-left p-2 rounded-lg bg-white/[0.02] hover:bg-white/5 border border-transparent hover:border-white/[0.06] transition-all">
                    <div className="text-xs font-bold text-white/70">{a.label}</div>
                    <div className="text-[9px] text-white/30 mt-0.5">{a.description}</div>
                    <div className="text-[8px] text-white/20 mt-1">{a.duration}s • {a.cameraMove}</div>
                  </button>
                ))}
              </div>
              <div className="p-2 border-t border-white/[0.04] space-y-1.5">
                <button onClick={runProductDirector} disabled={generating || !project.product.description?.trim()}
                  className="w-full py-2 bg-purple-500/20 border border-purple-500/30 text-purple-300 text-xs font-bold rounded-lg hover:bg-purple-500/30 disabled:opacity-30">
                  🧠 AI Director
                </button>
                <div className="text-[9px] text-white/20 text-center">{stats.shots} shots · ~{stats.runtime}s</div>
              </div>
            </div>

            {/* Shot canvas */}
            <div className="flex-1 overflow-auto p-6">
              {project.shots.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-white/20">
                  <div>
                    <span className="text-6xl block mb-3">🎬</span>
                    <p className="text-sm">Click "AI Director" or pick a shot from the library</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {project.shots.map((shot, i) => {
                    const arch = getArchetype(shot.archetype);
                    return (
                      <div key={shot.id} className={`bg-white/[0.02] border rounded-2xl p-4 transition-all ${selectedShot === i ? "border-[#d9ff00]/40" : "border-white/[0.06] hover:border-white/15"}`}
                        onClick={() => setSelectedShot(i)}>
                        <div className="flex gap-4">
                          {/* Thumbnail */}
                          <div className="w-48 aspect-video bg-black/30 rounded-lg overflow-hidden flex-shrink-0 relative">
                            {shot.storyboardImage ? <img src={shot.storyboardImage} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-white/10 text-2xl">{arch.label.split(" ")[0]}</div>}
                            {shot.status === "generating" && <div className="absolute inset-0 bg-black/60 flex items-center justify-center"><span className="text-[#d9ff00] animate-spin">◌</span></div>}
                          </div>

                          {/* Details */}
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-black text-[#d9ff00]/60">SHOT {shot.shotNumber}</span>
                              <span className="text-xs text-white/60">{arch.label}</span>
                              <span className="text-[9px] text-white/30 ml-auto">{shot.duration}s</span>
                            </div>
                            <textarea value={shot.description} onChange={(e) => updateShot(i, { description: e.target.value })} rows={2}
                              className="w-full bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1.5 text-[11px] text-white/70 focus:outline-none resize-none" />
                            <div className="grid grid-cols-4 gap-2">
                              <input value={shot.cameraMove} onChange={(e) => updateShot(i, { cameraMove: e.target.value })}
                                className="bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1 text-[10px] text-white/60 focus:outline-none" />
                              <input value={shot.lighting} onChange={(e) => updateShot(i, { lighting: e.target.value })}
                                className="bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1 text-[10px] text-white/60 focus:outline-none" />
                              <input value={shot.mood} onChange={(e) => updateShot(i, { mood: e.target.value })}
                                className="bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1 text-[10px] text-white/60 focus:outline-none" />
                              <input type="number" value={shot.duration} onChange={(e) => updateShot(i, { duration: parseInt(e.target.value) || 5 })} min="2" max="15"
                                className="bg-black/30 border border-white/[0.06] rounded-lg px-2 py-1 text-[10px] text-white/60 focus:outline-none" />
                            </div>
                            <div className="flex gap-2">
                              <button onClick={(e) => { e.stopPropagation(); generateShotStoryboard(i); }} disabled={generating}
                                className="px-3 py-1.5 bg-[#d9ff00] text-black text-[10px] font-bold rounded-lg hover:bg-[#c4e600] disabled:opacity-30">
                                {shot.storyboardImage ? "↻ Regenerate" : "⚡ Storyboard"}
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); setProject(p => ({ ...p, shots: p.shots.filter((_, j) => j !== i) })); }}
                                className="px-2 py-1.5 bg-red-500/10 text-red-400 text-[10px] font-bold rounded-lg hover:bg-red-500/20">✕</button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════ PRODUCTION PHASE ════ */}
        {phase === "production" && (
          <div className="h-full flex">
            <div className="w-48 bg-[#0a0a0a] border-r border-white/[0.06] flex flex-col flex-shrink-0">
              <div className="p-3 border-b border-white/[0.04]">
                <span className="text-[10px] font-bold text-white/30 uppercase">Shots</span>
              </div>
              <div className="flex-1 overflow-auto p-2 space-y-1">
                {project.shots.map((s, i) => (
                  <button key={s.id} onClick={() => setSelectedShot(i)}
                    className={`w-full text-left p-2 rounded-xl transition-all ${selectedShot === i ? "bg-[#d9ff00]/10 border border-[#d9ff00]/30" : "bg-white/[0.01] border border-transparent hover:border-white/[0.06]"}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-[#d9ff00]/60">S{s.shotNumber}</span>
                      <div className="flex gap-1">
                        <span className={`w-2 h-2 rounded-full ${s.storyboardImage ? "bg-blue-400" : "bg-white/10"}`} />
                        <span className={`w-2 h-2 rounded-full ${s.takes?.length ? "bg-green-400" : "bg-white/10"}`} />
                      </div>
                    </div>
                    <p className="text-[9px] text-white/30 truncate mt-0.5">{s.description?.slice(0, 40)}</p>
                  </button>
                ))}
              </div>
            </div>

            {currentShot && (
              <div className="flex-1 p-6 overflow-auto">
                <div className="max-w-4xl mx-auto space-y-5">
                  <div className="aspect-video bg-black/30 rounded-2xl overflow-hidden border border-white/[0.06] relative">
                    {currentShot.finalClip ? <video src={currentShot.finalClip} controls autoPlay loop className="w-full h-full object-contain" /> :
                     currentShot.storyboardImage ? <img src={currentShot.storyboardImage} className="w-full h-full object-cover" /> :
                     <div className="w-full h-full flex items-center justify-center text-white/10 text-4xl">🎥</div>}
                  </div>

                  {/* Take grid */}
                  {currentShot.takes?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-white/40 uppercase mb-2">Takes — pick the best</h4>
                      <div className="grid grid-cols-3 gap-3">
                        {currentShot.takes.map((url, ti) => (
                          <button key={ti} onClick={() => selectTake(selectedShot, ti)}
                            className={`relative rounded-xl overflow-hidden border-2 transition-all ${currentShot.selectedTakeIdx === ti ? "border-[#d9ff00]" : "border-white/10 hover:border-white/30"}`}>
                            <video src={url} className="w-full aspect-video object-cover" muted />
                            <div className="absolute top-2 left-2 px-2 py-0.5 bg-black/70 rounded text-[9px] font-bold text-white">Take {ti + 1}</div>
                            {currentShot.selectedTakeIdx === ti && <div className="absolute top-2 right-2 px-2 py-0.5 bg-[#d9ff00] rounded text-[9px] font-bold text-black">✓ SELECTED</div>}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <button onClick={() => generateTakes(selectedShot, 3)} disabled={generating || !currentShot.storyboardImage}
                        className="flex-1 py-2.5 bg-[#d9ff00] text-black text-xs font-bold rounded-xl hover:bg-[#c4e600] disabled:opacity-30">
                        {generating ? "◌ Filming..." : "🎬 Generate 3 Takes"}
                      </button>
                      <button onClick={() => generateTakes(selectedShot, 1)} disabled={generating || !currentShot.storyboardImage}
                        className="px-4 py-2.5 bg-white/10 text-white text-xs font-bold rounded-xl hover:bg-white/20 disabled:opacity-30">
                        +1 Take
                      </button>
                    </div>
                    <p className="text-[10px] text-white/30">Generates {currentShot.duration}s I2V clip from storyboard. Pick the best take above.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ════ COMMERCIAL PHASE ════ */}
        {phase === "commercial" && (
          <div className="h-full overflow-auto p-6 max-w-4xl mx-auto space-y-5">

            {/* Voiceover */}
            <div className="bg-purple-500/[0.03] border border-purple-500/20 rounded-2xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-purple-300/70 uppercase">🎤 Voiceover</h3>
              <textarea value={project.commercial.voiceoverScript} onChange={(e) => updateCommercial({ voiceoverScript: e.target.value })} rows={3}
                placeholder="Introducing the future of audio. Premium sound, crafted for you. Available now."
                className="w-full bg-black/30 border border-white/[0.06] rounded-xl p-3 text-xs text-white placeholder:text-white/15 focus:outline-none resize-none" />
              <div className="grid grid-cols-2 gap-3">
                <select value={project.commercial.voiceoverProvider} onChange={(e) => updateCommercial({ voiceoverProvider: e.target.value })}
                  className="bg-black/30 border border-white/[0.06] rounded-lg px-2 py-2 text-xs text-white/60 focus:outline-none">
                  {voices.providers.map(p => <option key={p.id} value={p.id} className="bg-[#0a0a0a]">{p.label}</option>)}
                </select>
                <select value={project.commercial.voiceoverVoice} onChange={(e) => updateCommercial({ voiceoverVoice: e.target.value })}
                  className="bg-black/30 border border-white/[0.06] rounded-lg px-2 py-2 text-xs text-white/60 focus:outline-none">
                  {(voices.providers.find(p => p.id === project.commercial.voiceoverProvider)?.voices || []).map(v => <option key={v.id} value={v.id} className="bg-[#0a0a0a]">{v.label}</option>)}
                </select>
              </div>
              <button onClick={handleVoiceoverGenerate} disabled={generating || !project.commercial.voiceoverScript?.trim()}
                className="w-full py-2.5 bg-purple-500 text-white text-xs font-bold rounded-xl hover:bg-purple-400 disabled:opacity-30">
                {generating ? "◌" : "🎤"} Generate Voiceover
              </button>
              {project.commercial.voiceoverUrl && <audio src={project.commercial.voiceoverUrl} controls className="w-full" />}
            </div>

            {/* Music */}
            <div className="bg-amber-500/[0.03] border border-amber-500/20 rounded-2xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-amber-300/70 uppercase">🎵 Music</h3>
              <label className="cursor-pointer block">
                <input type="file" accept="audio/*" className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleMusicUpload(e.target.files[0])} />
                <div className="bg-black/30 border-2 border-dashed border-amber-500/20 rounded-xl px-3 py-4 text-xs text-white/40 hover:border-amber-500/40 text-center transition-all">
                  {project.commercial.musicUrl ? "✓ Music uploaded — replace" : "📂 Upload background music"}
                </div>
              </label>
              {project.commercial.musicUrl && <audio src={project.commercial.musicUrl} controls className="w-full" />}
              <div>
                <label className="text-[10px] font-bold text-white/40 uppercase block mb-1">Music Volume: {Math.round(project.commercial.musicVolume * 100)}% (auto-ducks under voice)</label>
                <input type="range" min="0" max="1" step="0.05" value={project.commercial.musicVolume}
                  onChange={(e) => updateCommercial({ musicVolume: parseFloat(e.target.value) })}
                  className="w-full accent-amber-400" />
              </div>
            </div>

            {/* Title + End cards */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4 space-y-3">
                <h3 className="text-xs font-bold text-white/60 uppercase">Title Card</h3>
                <input value={project.commercial.titleCard.text} onChange={(e) => updateCommercial({ titleCard: { ...project.commercial.titleCard, text: e.target.value } })}
                  placeholder={project.brand.name || "Brand name"}
                  className="w-full bg-black/30 border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-white focus:outline-none" />
                <div>
                  <label className="text-[10px] text-white/40">Duration: {(project.commercial.titleCard.durationMs / 1000).toFixed(1)}s</label>
                  <input type="range" min="500" max="3000" step="100" value={project.commercial.titleCard.durationMs}
                    onChange={(e) => updateCommercial({ titleCard: { ...project.commercial.titleCard, durationMs: parseInt(e.target.value) } })}
                    className="w-full accent-[#d9ff00]" />
                </div>
              </div>
              <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4 space-y-3">
                <h3 className="text-xs font-bold text-white/60 uppercase">End Card / CTA</h3>
                <input value={project.commercial.endCard.text} onChange={(e) => updateCommercial({ endCard: { ...project.commercial.endCard, text: e.target.value } })}
                  placeholder={project.brand.cta || "Shop Now"}
                  className="w-full bg-black/30 border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-white focus:outline-none" />
                <div>
                  <label className="text-[10px] text-white/40">Duration: {(project.commercial.endCard.durationMs / 1000).toFixed(1)}s</label>
                  <input type="range" min="500" max="3000" step="100" value={project.commercial.endCard.durationMs}
                    onChange={(e) => updateCommercial({ endCard: { ...project.commercial.endCard, durationMs: parseInt(e.target.value) } })}
                    className="w-full accent-[#d9ff00]" />
                </div>
              </div>
            </div>

            {/* Color grade */}
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4 space-y-2">
              <h3 className="text-xs font-bold text-white/60 uppercase">Color Grade</h3>
              <div className="flex gap-2 flex-wrap">
                {COLOR_GRADES.map(g => (
                  <button key={g.id} onClick={() => updateCommercial({ colorGrade: g.id })}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                      project.commercial.colorGrade === g.id ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"
                    }`}>{g.label}</button>
                ))}
              </div>
            </div>

            {/* Format selector */}
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4 space-y-2">
              <h3 className="text-xs font-bold text-white/60 uppercase">Export Formats</h3>
              <div className="flex gap-2 flex-wrap">
                {["16:9", "9:16", "1:1", "4:5"].map(f => (
                  <button key={f} onClick={() => {
                    const has = project.commercial.formats.includes(f);
                    updateCommercial({ formats: has ? project.commercial.formats.filter(x => x !== f) : [...project.commercial.formats, f] });
                  }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                      project.commercial.formats.includes(f) ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/50 hover:bg-white/10"
                    }`}>{f === "16:9" ? "🖥️ YouTube" : f === "9:16" ? "📱 Reels" : f === "1:1" ? "⬜ Instagram" : "📐 Feed"}</button>
                ))}
              </div>
            </div>

            {/* Render button */}
            <button onClick={renderFinalCommercial} disabled={generating || stats.filmed === 0}
              className="w-full h-14 rounded-xl bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black font-black text-base hover:shadow-lg hover:shadow-[#d9ff00]/20 disabled:opacity-30 transition-all flex items-center justify-center gap-2">
              {generating ? <><span className="animate-spin">◌</span> Rendering Final Commercial...</> : "🎬 Render Final Commercial"}
            </button>

            {/* Final preview */}
            {project.commercial.finalUrl && (
              <div className="bg-black rounded-2xl overflow-hidden border border-[#d9ff00]/30">
                <video src={project.commercial.finalUrl} controls autoPlay className="w-full" />
                <div className="p-3 flex items-center justify-between">
                  <span className="text-xs text-[#d9ff00] font-bold">✓ Commercial Ready</span>
                  <a href={project.commercial.finalUrl} download className="px-4 py-1.5 bg-[#d9ff00] text-black text-xs font-bold rounded-lg">Download MP4</a>
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

// ── USP chip input ──────────────────────────────────────────────────────────
function UspsInput({ usps, onChange }) {
  const [input, setInput] = useState("");
  const add = () => { if (!input.trim()) return; onChange([...usps, input.trim()]); setInput(""); };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
          placeholder="Press Enter to add..."
          className="flex-1 bg-black/30 border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
        <button onClick={add} className="px-4 bg-[#d9ff00] text-black text-xs font-bold rounded-xl hover:bg-[#c4e600]">Add</button>
      </div>
      {usps.length > 0 && (
        <div className="flex gap-1.5 flex-wrap">
          {usps.map((u, i) => (
            <span key={i} className="px-2 py-1 bg-white/5 text-white/70 text-[11px] rounded-lg flex items-center gap-1.5">
              {u}
              <button onClick={() => onChange(usps.filter((_, j) => j !== i))} className="text-white/30 hover:text-red-400">✕</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
