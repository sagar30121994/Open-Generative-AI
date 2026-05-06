"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { generateImage, generateI2V, processLipSync, uploadFile, generateWithFaceDNA, extractFrame } from "../../../muapi.js";
import {
  createScene, createCharacter,
  callDramaDirector, parseDramaDirectorResponse, buildScenePrompt, resolveSceneCharacters,
  buildContinuityPlan,
} from "./dramaUtils.js";
import { scenesToDramaNodes, createSceneEdges, nextScenePosition, takePosition } from "./dramaCanvasUtils.js";
import DramaSceneNode from "./DramaSceneNode";
import DramaCastSidebar from "./DramaCastSidebar";
import DramaTimelineRail from "./DramaTimelineRail";
import DramaScriptDrawer from "./DramaScriptDrawer";
import DramaExportDrawer from "./DramaExportDrawer";
import ScenePreviewModal from "./ScenePreviewModal";
import FrameEditor from "../canvas/FrameEditor.jsx";

export default function DramaCanvas({ project, setProject }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editingSceneId, setEditingSceneId] = useState(null);
  const [previewSceneId, setPreviewSceneId] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState("");
  const [autoProducing, setAutoProducing] = useState(false);
  const [autoProgress, setAutoProgress] = useState({ step: "", current: 0, total: 0 });
  const [scriptStatus, setScriptStatus] = useState("");

  const nodeTypes = useMemo(() => ({ dramaScene: DramaSceneNode }), []);

  // Sync scenes from project → nodes (preserves user-dragged positions when scene id matches)
  useEffect(() => {
    setNodes((current) => {
      const newNodes = scenesToDramaNodes(project.scenes, project.characters);
      // Preserve any positions the user has dragged
      return newNodes.map((n) => {
        const existing = current.find((c) => c.id === n.id);
        if (existing) return { ...n, position: existing.position };
        return n;
      });
    });
  }, [project.scenes, project.characters, setNodes]);

  // Rebuild edges from canonical takes ordered by canvas position
  useEffect(() => {
    setEdges(createSceneEdges(project.scenes, nodes));
  }, [project.scenes, nodes, setEdges]);

  // Persist canvas positions back into project.scenes when user drags
  const onNodeDragStop = useCallback((_event, node) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) =>
        `node-${s.id}` === node.id ? { ...s, position: node.position } : s
      ),
    }));
  }, [setProject]);

  // ── Mutations ───────────────────────────────────────────────────────────
  const updateScene = useCallback((sceneId, updates) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => (s.id === sceneId ? { ...s, ...updates } : s)),
    }));
  }, [setProject]);

  const updateCharacter = useCallback((charId, updates) => {
    setProject((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === charId ? { ...c, ...updates } : c)),
    }));
  }, [setProject]);

  const addScene = useCallback(() => {
    setProject((prev) => {
      const sceneNumber = prev.scenes.length + 1;
      const position = nextScenePosition(nodes);
      const newScene = createScene(sceneNumber, { position });
      return { ...prev, scenes: [...prev.scenes, newScene] };
    });
  }, [setProject, nodes]);

  const duplicateScene = useCallback((sceneId) => {
    setProject((prev) => {
      const orig = prev.scenes.find((s) => s.id === sceneId);
      if (!orig) return prev;
      const sceneNumber = prev.scenes.length + 1;
      const node = nodes.find((n) => n.data.sceneId === sceneId);
      const offset = node ? { x: node.position.x + 60, y: node.position.y + 60 } : nextScenePosition(nodes);
      const copy = {
        ...orig,
        id: `scene-${sceneNumber}-${Date.now()}`,
        sceneNumber,
        position: offset,
        // reset assets so it's a fresh take
        storyboardImage: null, videoClip: null, lipSyncClip: null,
        status: "script",
        takeGroupId: null, isCanonicalTake: true,
      };
      return { ...prev, scenes: [...prev.scenes, copy] };
    });
  }, [setProject, nodes]);

  const deleteScene = useCallback((sceneId) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.filter((s) => s.id !== sceneId),
    }));
  }, [setProject]);

  const forkIntoTakes = useCallback((sceneId) => {
    setProject((prev) => {
      const orig = prev.scenes.find((s) => s.id === sceneId);
      if (!orig) return prev;
      const groupId = orig.takeGroupId || `take-group-${sceneId}-${Date.now()}`;
      const node = nodes.find((n) => n.data.sceneId === sceneId);
      const parentPos = node?.position || { x: 0, y: 0 };

      // Mark original as part of group + canonical
      const updated = prev.scenes.map((s) =>
        s.id === sceneId ? { ...s, takeGroupId: groupId, isCanonicalTake: true } : s
      );

      // Add 2 sibling takes (Take 2, Take 3)
      const newScenes = [];
      for (let i = 1; i <= 2; i++) {
        newScenes.push({
          ...orig,
          id: `scene-take-${groupId}-${i}-${Date.now()}`,
          sceneNumber: orig.sceneNumber, // same scene number
          position: takePosition(parentPos, i),
          storyboardImage: null,
          videoClip: null,
          lipSyncClip: null,
          status: "script",
          takeGroupId: groupId,
          isCanonicalTake: false,
        });
      }
      return { ...prev, scenes: [...updated, ...newScenes] };
    });
  }, [setProject, nodes]);

  const markCanonical = useCallback((sceneId) => {
    setProject((prev) => {
      const target = prev.scenes.find((s) => s.id === sceneId);
      if (!target?.takeGroupId) return prev;
      return {
        ...prev,
        scenes: prev.scenes.map((s) =>
          s.takeGroupId === target.takeGroupId
            ? { ...s, isCanonicalTake: s.id === sceneId }
            : s
        ),
      };
    });
  }, [setProject]);

  const pinCharacter = useCallback((sceneId, charId) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => {
        if (s.id !== sceneId) return s;
        const chars = s.characters || [];
        if (chars.includes(charId)) return s;
        return { ...s, characters: [...chars, charId] };
      }),
    }));
  }, [setProject]);

  const handleAudioUpload = useCallback(async (sceneId, file) => {
    try {
      const url = await uploadFile("", file);
      updateScene(sceneId, { audioFile: url });
    } catch (err) {
      console.error("Audio upload failed:", err);
    }
  }, [updateScene]);

  // ── Generation ──────────────────────────────────────────────────────────
  // opts.backgroundRef — when provided, used as I2I reference image so this
  // scene shares the same physical background as previous scenes in its group.
  const generateStoryboardImage = useCallback(async (sceneId, opts = {}) => {
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene) return;
    updateScene(sceneId, { status: "generating" });
    setGenStatus(`Storyboarding S${scene.sceneNumber}...`);

    try {
      // Pass FULL project.characters — buildScenePrompt does its own id/name matching + locked fallback
      const prompt = buildScenePrompt(scene, project.characters, project.settings.artStyle);

      // For face DNA: prefer characters actually in this scene with DNA, else any locked char with DNA
      const sceneChars = resolveSceneCharacters(scene, project.characters);
      const dnaChar =
        sceneChars.find((c) => c.faceDNAUrl || c.portraitUrl) ||
        project.characters.find((c) => c.locked && (c.faceDNAUrl || c.portraitUrl));
      const faceDNA = dnaChar?.faceDNAUrl || dnaChar?.portraitUrl;
      const aspectRatio = scene.perSceneSettings?.aspectRatio || project.settings.aspectRatio;

      let result;
      // Priority 1: have BOTH a character DNA + an established group background
      // → use Nano Banana with multiple reference images (face + background) for max consistency
      if (faceDNA && opts.backgroundRef) {
        result = await generateWithFaceDNA("", {
          model: "nano-banana", // Gemini 2.5 Flash Image handles multi-image refs
          face_image_url: faceDNA,
          reference_images: [faceDNA, opts.backgroundRef],
          prompt: `${prompt}\n\nUse the second reference image as the established background/setting — keep the same physical location, props, and lighting. Composite the character into this exact environment.`,
          aspect_ratio: aspectRatio,
        });
      }
      // Priority 2: only background reference (no character DNA yet)
      else if (opts.backgroundRef) {
        result = await generateWithFaceDNA("", {
          model: "nano-banana",
          face_image_url: opts.backgroundRef,
          prompt: `${prompt}\n\nUse the reference image as the established background/setting — same physical location, same props, same lighting style.`,
          aspect_ratio: aspectRatio,
        });
      }
      // Priority 3: only character DNA (first scene in a new location)
      else if (faceDNA) {
        result = await generateWithFaceDNA("", {
          model: project.settings.characterModel || "afflunce-seedream-5",
          face_image_url: faceDNA,
          prompt,
          aspect_ratio: aspectRatio,
          id_weight: 0.95,
        });
      }
      // Priority 4: pure T2I (no DNA, no background — wide establishing shot)
      else {
        result = await generateImage("", {
          model: project.settings.imageModel || "afflunce-seedream-5",
          prompt,
          aspect_ratio: aspectRatio,
        });
      }
      const url = result?.url || result?.outputs?.[0];
      updateScene(sceneId, { storyboardImage: url, status: "storyboarded" });
      return url;
    } catch (err) {
      updateScene(sceneId, { status: "script" });
      setGenStatus(`Storyboard failed: ${err.message}`);
      return null;
    } finally {
      setGenStatus("");
    }
  }, [project, updateScene]);

  // generateVideo_ accepts an optional overrideStoryboard so parallel pipelines
  // can pass the just-generated URL without waiting for React state to flush.
  const generateVideo_ = useCallback(async (sceneId, overrideStoryboard) => {
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene) return null;
    updateScene(sceneId, { status: "generating" });
    setGenStatus(`Filming S${scene.sceneNumber}...`);

    try {
      const prompt = buildScenePrompt(scene, project.characters, project.settings.artStyle);
      const duration = scene.directorNotes?.duration || 8;
      const ps = scene.perSceneSettings || {};
      const imageUrl = overrideStoryboard || scene.storyboardImage;
      if (!imageUrl) throw new Error("No storyboard image available for this scene.");

      const result = await generateI2V("", {
        model: ps.model || project.settings.i2vModel || "afflunce-seedance-2-pro",
        image_url: imageUrl,
        prompt,
        aspect_ratio: ps.aspectRatio || project.settings.aspectRatio,
        duration: Math.min(duration, 15),
        resolution: ps.resolution || project.settings.videoResolution || "1080p",
        generate_audio: ps.generateAudio || false,
      });
      const url = result?.url || result?.outputs?.[0];
      updateScene(sceneId, { videoClip: url, status: "filmed" });
      return url;
    } catch (err) {
      updateScene(sceneId, { status: "script" });
      setGenStatus(`Video failed: ${err.message}`);
      return null;
    } finally {
      setGenStatus("");
    }
  }, [project, updateScene]);

  const generateLipSync = useCallback(async (sceneId) => {
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene) return;
    updateScene(sceneId, { status: "generating" });
    setGenStatus(`Syncing S${scene.sceneNumber}...`);

    try {
      // Find best portrait: prefer characters in scene with DNA, else any locked character with DNA
      const sceneChars = resolveSceneCharacters(scene, project.characters);
      const charPortrait =
        sceneChars.find((c) => c.faceDNAUrl)?.faceDNAUrl ||
        sceneChars.find((c) => c.portraitUrl)?.portraitUrl ||
        project.characters.find((c) => c.locked && c.faceDNAUrl)?.faceDNAUrl ||
        project.characters.find((c) => c.locked && c.portraitUrl)?.portraitUrl;

      const lipSyncModel = scene.perSceneSettings?.lipSyncModel || project.settings.lipSyncModel || "afflunce-dreamactor";

      // DreamActor: face + video
      if (lipSyncModel === "afflunce-dreamactor") {
        if (!charPortrait || !scene.videoClip) {
          throw new Error("DreamActor needs a pinned character with DNA and a generated video clip.");
        }
        const result = await generateI2V("", {
          model: "afflunce-dreamactor",
          image_url: charPortrait,
          video_url: scene.videoClip,
          prompt: scene.description || "",
          duration: Math.min(scene.directorNotes?.duration || 8, 30),
          resolution: "720p",
        });
        const url = result?.url || result?.outputs?.[0];
        updateScene(sceneId, { lipSyncClip: url, status: "synced" });
        return;
      }

      // Other lipsync models need audio
      if (!scene.audioFile) throw new Error("Upload dialogue audio first.");
      const result = await processLipSync("", {
        model: lipSyncModel,
        audio_url: scene.audioFile,
        ...(charPortrait && { image_url: charPortrait }),
        ...(scene.videoClip && { video_url: scene.videoClip }),
      });
      const url = result?.url || result?.outputs?.[0];
      updateScene(sceneId, { lipSyncClip: url, status: "synced" });
    } catch (err) {
      updateScene(sceneId, { status: scene.videoClip ? "filmed" : "script" });
      setGenStatus(`Lipsync failed: ${err.message}`);
    } finally {
      setGenStatus("");
    }
  }, [project, updateScene]);

  // ── AI Director (script → scenes + characters) ─────────────────────────
  const runAIDirector = useCallback(async () => {
    if (!project.script?.trim()) return;
    setGenerating(true);
    setScriptStatus("AI Director analyzing...");
    try {
      const response = await callDramaDirector(project.script, project.genre);
      const parsed = parseDramaDirectorResponse(response.structured || response.text || response);

      // Build characters with auto-lock so they get used in every scene that references them
      const chars = parsed.characters.map((c) => {
        const ch = createCharacter(c.name, c.description);
        if (c.voiceProfile) ch.voiceProfile = c.voiceProfile;
        ch.locked = true; // AI-detected characters are locked by default for consistency
        return ch;
      });

      // Build a name → id map so we can normalize scene.characters
      const nameToId = {};
      chars.forEach((c) => {
        nameToId[c.name?.toLowerCase()] = c.id;
      });

      const scenes = parsed.scenes.map((s, i) => {
        // AI Director returns scene.characters as NAMES; resolve to character IDs we control
        const sceneCharRefs = (s.characters || []).map((nameOrRef) => {
          const id = nameToId[String(nameOrRef).toLowerCase()];
          return id || nameOrRef; // fall back to original (name) if no match
        });
        return createScene(i + 1, { ...s, characters: sceneCharRefs });
      });

      if (scenes.length === 0) {
        const raw = project.script.split(/\n\n+/).filter((s) => s.trim());
        raw.forEach((d, i) => scenes.push(createScene(i + 1, { description: d.trim() })));
      }

      setProject((prev) => ({
        ...prev,
        characters: chars.length > 0 ? chars : prev.characters,
        scenes,
      }));
      setScriptStatus(`✓ Found ${chars.length} characters, ${scenes.length} scenes`);
      setTimeout(() => { setScriptOpen(false); setScriptStatus(""); }, 1200);
    } catch (err) {
      setScriptStatus(`Error: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  }, [project.script, project.genre, setProject]);

  // ── Cast operations ─────────────────────────────────────────────────────
  const addCharacter = useCallback(() => {
    setProject((prev) => ({
      ...prev,
      characters: [...prev.characters, createCharacter("New Character", "")],
    }));
  }, [setProject]);

  const deleteCharacter = useCallback((charId) => {
    setProject((prev) => ({
      ...prev,
      characters: prev.characters.filter((c) => c.id !== charId),
      // Also remove from scenes
      scenes: prev.scenes.map((s) => ({ ...s, characters: (s.characters || []).filter((id) => id !== charId) })),
    }));
  }, [setProject]);

  const handleUploadFaceDNA = useCallback(async (charId, file) => {
    try {
      const url = await uploadFile("", file);
      updateCharacter(charId, { faceDNAUrl: url, portraitUrl: url });
    } catch (err) {
      console.error("DNA upload failed:", err);
    }
  }, [updateCharacter]);

  const generateFullSheet = useCallback(async (charId) => {
    const char = project.characters.find((c) => c.id === charId);
    if (!char?.description) return;
    setGenerating(true);

    let faceDNA = char.faceDNAUrl || char.portraitUrl;
    if (!faceDNA) {
      setGenStatus(`${char.name}: Generating Face DNA...`);
      try {
        const result = await generateImage("", {
          model: project.settings.imageModel || "afflunce-seedream-5",
          prompt: `${char.description}. portrait headshot, face close-up, neutral expression, studio lighting, plain background, ${project.settings.artStyle}`,
          aspect_ratio: "1:1",
        });
        const url = result?.url || result?.outputs?.[0];
        if (url) { updateCharacter(charId, { portraitUrl: url, faceDNAUrl: url }); faceDNA = url; char.faceDNAUrl = url; }
      } catch (err) {
        setGenStatus(`Face failed: ${err.message}`); setGenerating(false); return;
      }
    }

    const VIEWS = [
      { key: "fullBodyUrl",        aspect: "3:4", prompt: "full body standing pose, head to toe visible, neutral background" },
      { key: "sideProfileUrl",     aspect: "1:1", prompt: "side profile portrait, left side view, professional lighting" },
      { key: "backViewUrl",        aspect: "1:1", prompt: "three-quarter angle portrait, slightly turned to the right" },
      { key: "expressionHappyUrl", aspect: "1:1", prompt: "happy expression, genuine warm smile, joyful eyes" },
      { key: "expressionSadUrl",   aspect: "1:1", prompt: "sad melancholic expression, downcast eyes, slight frown" },
      { key: "expressionAngryUrl", aspect: "1:1", prompt: "angry intense expression, furrowed brows, clenched jaw" },
      { key: "actionPoseUrl",      aspect: "3:4", prompt: "dynamic action pose, full body, dramatic movement" },
    ];
    const charModel = project.settings.characterModel || "afflunce-seedream-5";
    const pending = VIEWS.filter((v) => !char[v.key]);
    if (pending.length === 0) {
      updateCharacter(charId, { locked: true });
      setGenerating(false); setGenStatus("");
      return;
    }

    // Parallel generation — fires all views simultaneously, updates UI as each completes
    setGenStatus(`${char.name}: generating ${pending.length} views in parallel...`);
    let completed = 0;

    const tasks = pending.map(async (v) => {
      try {
        const result = await generateWithFaceDNA("", {
          model: charModel,
          face_image_url: faceDNA,
          prompt: `${char.description}. ${v.prompt}, ${project.settings.artStyle}`,
          aspect_ratio: v.aspect,
        });
        const url = result?.url || result?.outputs?.[0];
        if (url) {
          // Update immediately so the user sees views appearing as each finishes
          updateCharacter(charId, { [v.key]: url });
          char[v.key] = url;
        }
        completed++;
        setGenStatus(`${char.name}: ${completed}/${pending.length} views done...`);
      } catch (err) {
        console.error(`${v.key} failed:`, err.message);
        completed++;
        setGenStatus(`${char.name}: ${completed}/${pending.length} (1 failed)`);
      }
    });

    await Promise.all(tasks);

    updateCharacter(charId, { locked: true });
    setGenerating(false); setGenStatus("");
  }, [project, updateCharacter]);

  // ── Auto-Produce All — continuity-aware parallel/serial pipeline ────────
  // Strategy:
  //   1. Group canonical scenes by sceneGroupId/location (continuity plan).
  //   2. Each group runs SERIALLY (so we can chain last-frame → first-frame
  //      between videos in the same setting, and reuse a shared establishing
  //      background image for storyboards).
  //   3. Different groups run IN PARALLEL with a concurrency cap.
  //
  // This means a 5-scene episode set in 2 locations runs as 2 parallel chains,
  // each producing visually-continuous shots inside its location.
  const autoProduceAll = useCallback(async () => {
    setAutoProducing(true);
    const canonicalScenes = project.scenes.filter((s) => s.isCanonicalTake !== false);
    const MAX_GROUP_CONCURRENCY = 4; // up to 4 different locations in flight at once
    const totalSteps = canonicalScenes.length * 2;
    let completed = 0;
    const updateProgress = (label) => {
      setAutoProgress({ step: label, current: completed, total: totalSteps });
    };
    updateProgress("Planning continuity…");

    // Build continuity groups (group id → ordered scene ids)
    const plan = buildContinuityPlan(canonicalScenes, nodes);
    const groupIds = Object.keys(plan);
    if (groupIds.length === 0) { setAutoProducing(false); return; }

    // Per-group: shared establishing background image (used as I2I reference for
    // each scene's storyboard so all scenes in the same location look unified).
    const groupBackground = new Map(); // groupId → image URL

    // Run a single scene: storyboard → video, chained from prev when applicable.
    const runScene = async (sceneId, groupId, prevLastFrameUrl) => {
      const scene = project.scenes.find(s => s.id === sceneId);
      if (!scene) return null;

      // Storyboard — reuse group's establishing background as the I2I reference
      // when one already exists; otherwise this scene becomes the establishing one.
      let storyboardUrl = scene.storyboardImage;
      if (!storyboardUrl && scene.description) {
        updateProgress(`🎨 [${groupId}] Storyboarding S${scene.sceneNumber}…`);
        const bg = groupBackground.get(groupId);
        storyboardUrl = await generateStoryboardImage(sceneId, { backgroundRef: bg });
        if (storyboardUrl && !groupBackground.has(groupId)) {
          // First scene in this group → freeze its image as the location's establishing background
          groupBackground.set(groupId, storyboardUrl);
        }
      }
      completed++;

      // Video — chain from prev video's last frame when continuesFromPrev is true.
      // Otherwise use this scene's own storyboard as the I2V seed.
      let videoUrl = scene.videoClip;
      if (storyboardUrl && !videoUrl) {
        const seedFrame = (scene.continuesFromPrev && prevLastFrameUrl) ? prevLastFrameUrl : storyboardUrl;
        updateProgress(
          scene.continuesFromPrev && prevLastFrameUrl
            ? `🎬 [${groupId}] Filming S${scene.sceneNumber} (chained from prev)…`
            : `🎬 [${groupId}] Filming S${scene.sceneNumber}…`
        );
        videoUrl = await generateVideo_(sceneId, seedFrame);
      }
      completed++;
      updateProgress(`✓ S${scene.sceneNumber} done (${completed}/${totalSteps})`);

      // Extract last frame for the NEXT scene in this group (if any will chain off it)
      if (videoUrl) {
        try {
          const r = await extractFrame(videoUrl, 'last');
          return r?.url || null;
        } catch (e) {
          console.warn(`Last-frame extract failed for S${scene.sceneNumber}:`, e?.message || e);
          return null;
        }
      }
      return null;
    };

    // Run an entire group's scenes serially, threading lastFrame forward
    const runGroup = async (groupId) => {
      const ids = plan[groupId].sceneIds;
      let prevLastFrame = null;
      for (const sceneId of ids) {
        try {
          prevLastFrame = await runScene(sceneId, groupId, prevLastFrame);
        } catch (e) {
          console.error(`Group ${groupId} scene ${sceneId} failed:`, e);
          prevLastFrame = null; // break the chain on failure
        }
      }
    };

    // Run groups in parallel with a concurrency cap
    const queue = [...groupIds];
    const workers = Array.from({ length: Math.min(MAX_GROUP_CONCURRENCY, queue.length) }, async () => {
      while (queue.length) {
        const g = queue.shift();
        if (!g) return;
        await runGroup(g);
      }
    });
    await Promise.all(workers);

    setAutoProgress({ step: "✓ Complete!", current: totalSteps, total: totalSteps });
    setTimeout(() => setAutoProducing(false), 1500);
  }, [project.scenes, nodes, generateStoryboardImage, generateVideo_]);

  // ── Inject callbacks into nodes ─────────────────────────────────────────
  const callbacks = useMemo(() => ({
    onUpdateScene: updateScene,
    onGenerateStoryboard: generateStoryboardImage,
    onGenerateVideo: generateVideo_,
    onSyncLipsync: generateLipSync,
    onUploadAudio: handleAudioUpload,
    onPinCharacter: pinCharacter,
    onEditStoryboard: (sceneId) => setEditingSceneId(sceneId),
    onPreview: (sceneId) => setPreviewSceneId(sceneId),
    onDuplicate: duplicateScene,
    onDelete: deleteScene,
    onMarkCanonical: markCanonical,
    onContextMenu: (e, sceneId) => setContextMenu({ x: e.clientX, y: e.clientY, sceneId }),
  }), [updateScene, generateStoryboardImage, generateVideo_, generateLipSync, handleAudioUpload, pinCharacter, duplicateScene, deleteScene, markCanonical]);

  const nodesWithCallbacks = useMemo(() => {
    return nodes.map((n) => ({ ...n, data: { ...n.data, ...callbacks } }));
  }, [nodes, callbacks]);

  const editingScene = editingSceneId ? project.scenes.find((s) => s.id === editingSceneId) : null;

  return (
    <div className="w-full h-full flex flex-col bg-[#030303]">
      {/* Top toolbar */}
      <div className="h-11 bg-[#0a0a0a] border-b border-white/[0.06] flex items-center justify-between px-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <button onClick={() => setScriptOpen(true)}
            className="px-3 py-1.5 bg-white/5 text-white/70 text-[10px] font-bold rounded-lg hover:bg-white/10 border border-white/[0.06]">
            📜 Script
          </button>
          <button onClick={addScene}
            className="px-3 py-1.5 bg-[#d9ff00] text-black text-[10px] font-black rounded-lg hover:bg-[#c4e600]">
            + Scene
          </button>
          <button onClick={autoProduceAll} disabled={autoProducing || project.scenes.length === 0}
            className="px-3 py-1.5 bg-gradient-to-r from-[#d9ff00] to-[#c4e600] text-black text-[10px] font-black rounded-lg disabled:opacity-30 transition-all flex items-center gap-1.5">
            {autoProducing ? <><span className="animate-spin">◌</span> {autoProgress.step}</> : "🎬 Auto-Produce All"}
          </button>
          {genStatus && <span className="text-[10px] text-[#d9ff00]/70 animate-pulse ml-2">{genStatus}</span>}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[9px] text-white/30 font-mono">
            {project.scenes.length} scenes · {project.characters.length} cast · {project.scenes.filter(s => s.videoClip).length} filmed
          </span>
          {autoProducing && (
            <div className="w-32 h-1 bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-[#d9ff00] transition-all" style={{ width: `${(autoProgress.current / Math.max(autoProgress.total,1)) * 100}%` }} />
            </div>
          )}
        </div>
      </div>

      {/* Canvas + Sidebar */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 relative">
          <ReactFlow
            nodes={nodesWithCallbacks}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={onNodeDragStop}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.2}
            maxZoom={2}
            proOptions={{ hideAttribution: true }}
            className="bg-[#030303]"
          >
            <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#ffffff08" />
            <Controls className="!bg-[#0a0a0a] !border-white/10 !rounded-xl [&>button]:!bg-[#0a0a0a] [&>button]:!border-white/10 [&>button]:!text-white/50" />
            <MiniMap
              nodeColor={(n) => n.data?.videoClip ? "#22c55e80" : n.data?.storyboardImage ? "#3b82f680" : "#ffffff10"}
              maskColor="#00000080"
              className="!bg-[#0a0a0a] !border-white/10 !rounded-xl"
            />
          </ReactFlow>

          {project.scenes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center text-white/20 max-w-sm">
                <div className="text-6xl mb-3">🎬</div>
                <p className="text-sm font-bold mb-1">Empty canvas</p>
                <p className="text-[11px]">Click <span className="text-[#d9ff00]/60">📜 Script</span> to use the AI Director, or <span className="text-[#d9ff00]/60">+ Scene</span> to add scenes manually.</p>
              </div>
            </div>
          )}
        </div>

        <DramaCastSidebar
          characters={project.characters}
          generating={generating}
          onAddCharacter={addCharacter}
          onUpdateCharacter={updateCharacter}
          onDeleteCharacter={deleteCharacter}
          onGenerateFullSheet={generateFullSheet}
          onUploadFaceDNA={handleUploadFaceDNA}
        />
      </div>

      {/* Timeline rail */}
      <DramaTimelineRail
        scenes={project.scenes}
        nodes={nodes}
        onSelectScene={(sceneId) => setPreviewSceneId(sceneId)}
        onExport={() => setExportOpen(true)}
      />

      <DramaExportDrawer
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        nodes={nodes}
      />

      {/* Context menu */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-[110]" onClick={() => setContextMenu(null)} />
          <div className="fixed z-[111] bg-[#0a0a0a] border border-white/10 rounded-xl shadow-2xl py-1 min-w-[180px]"
            style={{ left: contextMenu.x, top: contextMenu.y }}>
            <button onClick={() => { duplicateScene(contextMenu.sceneId); setContextMenu(null); }}
              className="w-full text-left px-3 py-1.5 text-[11px] text-white/70 hover:bg-white/5">⧉ Duplicate Scene</button>
            <button onClick={() => { forkIntoTakes(contextMenu.sceneId); setContextMenu(null); }}
              className="w-full text-left px-3 py-1.5 text-[11px] text-white/70 hover:bg-white/5">🎬 Fork into 3 Takes</button>
            <button onClick={() => { markCanonical(contextMenu.sceneId); setContextMenu(null); }}
              className="w-full text-left px-3 py-1.5 text-[11px] text-white/70 hover:bg-white/5">★ Mark as Canonical</button>
            <div className="border-t border-white/[0.06] my-1" />
            <button onClick={() => { deleteScene(contextMenu.sceneId); setContextMenu(null); }}
              className="w-full text-left px-3 py-1.5 text-[11px] text-red-400 hover:bg-red-500/10">✕ Delete Scene</button>
          </div>
        </>
      )}

      {/* Frame editor overlay */}
      {editingScene?.storyboardImage && (
        <FrameEditor
          frameData={{ index: editingScene.sceneNumber, imageUrl: editingScene.storyboardImage }}
          onSave={(newUrl) => { updateScene(editingScene.id, { storyboardImage: newUrl }); setEditingSceneId(null); }}
          onClose={() => setEditingSceneId(null)}
        />
      )}

      {/* Scene preview modal — full-size playback with controls + sound */}
      {previewSceneId && (
        <ScenePreviewModal
          scene={project.scenes.find((s) => s.id === previewSceneId)}
          onClose={() => setPreviewSceneId(null)}
        />
      )}

      {/* Script drawer */}
      <DramaScriptDrawer
        open={scriptOpen}
        onClose={() => setScriptOpen(false)}
        script={project.script || ""}
        onScriptChange={(v) => setProject((p) => ({ ...p, script: v }))}
        genre={project.genre || "thriller"}
        onGenreChange={(v) => setProject((p) => ({ ...p, genre: v }))}
        logline={project.logline || ""}
        onLoglineChange={(v) => setProject((p) => ({ ...p, logline: v }))}
        onRunDirector={runAIDirector}
        isOptimizing={generating}
        status={scriptStatus}
      />
    </div>
  );
}
