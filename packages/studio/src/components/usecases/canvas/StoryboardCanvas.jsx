"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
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

import FrameNode from "./FrameNode";
import FrameEditor from "./FrameEditor";
import LoraBrowser from "./LoraBrowser";
import CanvasToolbar, { STYLES } from "./CanvasToolbar";
import { scenesToNodes, createEdges, createEmptyNode, layoutNodes } from "./canvasUtils";
import { generateImage, generateI2I } from "../../../muapi.js";
import { t2iModels, i2iModels, isModelAvailable } from "../../../models.js";

const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";

function getDefaultModel(models) {
  return models.find(m => isModelAvailable(m.endpoint || m.id))?.id || models[0]?.id || "";
}

// Build a rich prompt from scene + director metadata
function buildDirectorPrompt(data, styleSuffix, characterDesc) {
  const parts = [];
  if (characterDesc) parts.push(characterDesc);
  if (data.scene) parts.push(data.scene);
  if (data.cameraAngle) parts.push(`${data.cameraAngle} shot`);
  if (data.lighting) parts.push(`${data.lighting} lighting`);
  if (data.mood) parts.push(`${data.mood} mood`);
  if (data.timeOfDay) parts.push(data.timeOfDay);
  if (styleSuffix) parts.push(styleSuffix);
  return parts.join(", ");
}

export default function StoryboardCanvas({ initialScenes = [], characterRef = null, characterDesc = "" }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [style, setStyle] = useState(STYLES[0]);
  const [model, setModel] = useState(() => getDefaultModel(t2iModels));
  const [isGenerating, setIsGenerating] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [editingFrame, setEditingFrame] = useState(null);
  const [charRefUrl, setCharRefUrl] = useState(characterRef);
  const [showLoraBrowser, setShowLoraBrowser] = useState(false);
  const [activeLoras, setActiveLoras] = useState([]); // [{id, name, weight, triggerWords}]

  const i2iModel = getDefaultModel(i2iModels);
  const nodeTypes = useMemo(() => ({ storyboardFrame: FrameNode }), []);
  const completedCount = nodes.filter(n => n.data?.imageUrl).length;

  // Auto-load initial scenes
  useEffect(() => {
    if (initialScenes.length > 0 && nodes.length === 0) {
      const newNodes = scenesToNodes(initialScenes);
      setNodes(newNodes.map(n => ({ ...n, data: { ...n.data, model } })));
      setEdges(createEdges(initialScenes.length));
    }
  }, []); // eslint-disable-line

  // ── Auto-save to localStorage ──
  useEffect(() => {
    const timer = setTimeout(() => {
      if (nodes.length > 0) {
        const saveData = nodes.map(n => ({
          id: n.id, position: n.position,
          data: { scene: n.data.scene, imageUrl: n.data.imageUrl, status: n.data.status,
            cameraAngle: n.data.cameraAngle, lighting: n.data.lighting, mood: n.data.mood,
            transition: n.data.transition, timeOfDay: n.data.timeOfDay, duration: n.data.duration,
            audioNotes: n.data.audioNotes, actionNotes: n.data.actionNotes,
          }
        }));
        localStorage.setItem("storyboard_canvas_save", JSON.stringify(saveData));
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [nodes]);

  // ── Keyboard shortcuts ──
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;

      if (e.key === "a" && !e.metaKey && !e.ctrlKey) { addFrame(); e.preventDefault(); }
      if (e.key === "g" && e.shiftKey) { generateAll(); e.preventDefault(); }
      if (e.key === "z" && !e.metaKey && !e.ctrlKey) {
        // Zoom to fit
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [nodes]); // eslint-disable-line

  // ── Node callbacks ──
  const updateNodeData = useCallback((nodeId, updates) => {
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, ...updates } } : n));
  }, [setNodes]);

  const makeCallbacks = useCallback(() => ({
    onGenerate: (nodeId) => generateSingleFrame(nodeId),
    onEdit: (nodeId) => {
      const node = nodes.find(n => n.id === nodeId);
      if (node?.data?.imageUrl) setEditingFrame({ ...node.data, mode: "draw" });
    },
    onAIEdit: (nodeId) => {
      const node = nodes.find(n => n.id === nodeId);
      if (node?.data?.imageUrl) setEditingFrame({ ...node.data, mode: "ai" });
    },
    onDelete: (nodeId) => {
      setNodes(prev => prev.filter(n => n.id !== nodeId));
      setEdges(prev => prev.filter(e => e.source !== nodeId && e.target !== nodeId));
    },
    onDuplicate: (nodeId) => {
      const node = nodes.find(n => n.id === nodeId);
      if (!node) return;
      const newIndex = nodes.length + 1;
      const pos = { x: node.position.x + 50, y: node.position.y + 50 };
      const newNode = {
        id: `frame-${newIndex}`,
        type: "storyboardFrame",
        position: pos,
        data: { ...node.data, index: newIndex, imageUrl: null, status: "empty" },
      };
      setNodes(prev => [...prev, newNode]);
    },
    onUpdateScene: (nodeId, newScene) => updateNodeData(nodeId, { scene: newScene }),
    onUpdateMeta: (nodeId, key, value) => updateNodeData(nodeId, { [key]: value }),
  }), [nodes, updateNodeData, setNodes, setEdges]);

  // Inject callbacks
  const nodesWithCallbacks = useMemo(() => {
    const cbs = makeCallbacks();
    return nodes.map(n => ({ ...n, data: { ...n.data, ...cbs } }));
  }, [nodes, makeCallbacks]);

  // ── Generate single frame with director metadata + LoRAs ──
  const generateSingleFrame = useCallback(async (nodeId) => {
    const node = nodes.find(n => n.id === nodeId);
    if (!node?.data?.scene) return;

    updateNodeData(nodeId, { status: "generating" });

    try {
      let prompt = buildDirectorPrompt(node.data, style.suffix, characterDesc);

      // Append LoRA trigger words to prompt
      if (activeLoras.length > 0) {
        const triggers = activeLoras.flatMap(l => l.triggerWords || []).filter(Boolean);
        if (triggers.length > 0) prompt += `, ${triggers.join(", ")}`;
      }

      // Build LoRA model_id param for flux-dev-lora
      const loraParams = activeLoras.length > 0
        ? { model_id: activeLoras.map(l => ({ model: l.id, weight: l.weight || 1 })) }
        : {};

      // Use flux-dev-lora model when LoRAs are active
      const genModel = activeLoras.length > 0 ? "flux-dev-lora" : model;

      let result;
      if (charRefUrl && i2iModel && activeLoras.length === 0) {
        result = await generateI2I("", { model: i2iModel, image_url: charRefUrl, prompt, aspect_ratio: "16:9" });
      } else {
        result = await generateImage("", { model: genModel, prompt, aspect_ratio: "16:9", ...loraParams });
      }

      const url = result?.url || result?.outputs?.[0];
      updateNodeData(nodeId, { status: "complete", imageUrl: url });
    } catch (err) {
      console.error(`Generate failed for ${nodeId}:`, err);
      updateNodeData(nodeId, { status: "empty" });
    }
  }, [nodes, model, style, characterDesc, charRefUrl, i2iModel, activeLoras, updateNodeData]);

  // ── Generate all ──
  const generateAll = useCallback(async () => {
    setIsGenerating(true);
    const emptyNodes = nodes.filter(n => !n.data.imageUrl && n.data.scene);
    for (const node of emptyNodes) {
      await generateSingleFrame(node.id);
    }
    setIsGenerating(false);
  }, [nodes, generateSingleFrame]);

  // ── Add frame ──
  const addFrame = useCallback(() => {
    const nextIndex = nodes.length + 1;
    const pos = layoutNodes(nextIndex)[nextIndex - 1];
    const newNode = createEmptyNode(nextIndex, pos);
    setNodes(prev => [...prev, { ...newNode, data: { ...newNode.data, model } }]);
    if (nodes.length > 0) {
      setEdges(prev => [...prev, {
        id: `edge-${nodes.length}-${nextIndex}`,
        source: nodes[nodes.length - 1].id,
        target: `frame-${nextIndex}`,
        type: "smoothstep", animated: true,
        style: { stroke: "#d9ff0040", strokeWidth: 2 },
      }]);
    }
  }, [nodes, model, setNodes, setEdges]);

  // ── AI Director ──
  const runAIDirector = useCallback(async () => {
    const allScenes = nodes.map(n => n.data.scene).filter(Boolean).join("\n\n");
    if (!allScenes) return;
    setIsOptimizing(true);
    try {
      const res = await fetch(`${BACKEND}/api/v1/ai/story-director`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script: allScenes, style: style.label }),
      });
      const data = await res.json();
      if (data.optimized) {
        const lines = data.optimized.split("\n");
        const charLine = lines.find(l => l.trim().startsWith("CHARACTER:"));
        if (charLine) {
          try {
            const r = await generateImage("", {
              model, prompt: `Character portrait: ${charLine.replace("CHARACTER:", "").trim()}. ${style.suffix}`, aspect_ratio: "1:1",
            });
            setCharRefUrl(r?.url || r?.outputs?.[0]);
          } catch {}
        }
        const sceneLines = lines.filter(l => /^SCENE\s*\d+/i.test(l.trim()));
        if (sceneLines.length > 0) {
          const scenes = sceneLines.map(l => l.replace(/^SCENE\s*\d+[:\-.\s]*/i, "").trim());
          const newNodes = scenesToNodes(scenes, nodes);
          setNodes(newNodes.map(n => ({ ...n, data: { ...n.data, model } })));
          setEdges(createEdges(scenes.length));
        }
      }
    } catch (err) { console.error("AI Director failed:", err); }
    finally { setIsOptimizing(false); }
  }, [nodes, style, model, setNodes, setEdges]);

  // ── Frame Editor save ──
  const handleFrameSave = useCallback((newUrl) => {
    if (!editingFrame) return;
    const nodeId = `frame-${editingFrame.index}`;
    updateNodeData(nodeId, { imageUrl: newUrl, status: "complete" });
    setEditingFrame(null);
  }, [editingFrame, updateNodeData]);

  // ── Export ──
  const handleExport = useCallback(() => {
    nodes.forEach(n => { if (n.data.imageUrl) window.open(n.data.imageUrl, "_blank"); });
  }, [nodes]);

  return (
    <div className="w-full h-full relative">
      <CanvasToolbar
        onGenerateAll={generateAll} onAIDirector={runAIDirector}
        onAddFrame={addFrame} onExport={handleExport}
        onOpenLoras={() => setShowLoraBrowser(true)}
        activeLoraCount={activeLoras.length}
        isGenerating={isGenerating} isOptimizing={isOptimizing}
        style={style} onStyleChange={setStyle}
        model={model} onModelChange={setModel}
        frameCount={nodes.length} completedCount={completedCount}
      />

      {charRefUrl && (
        <div className="absolute top-14 left-4 z-10 flex items-center gap-2 bg-[#0a0a0a]/80 backdrop-blur-sm border border-[#d9ff00]/20 rounded-xl p-2">
          <img src={charRefUrl} className="w-8 h-8 rounded-lg object-cover" />
          <span className="text-[9px] text-[#d9ff00]/70 font-bold">Character locked</span>
        </div>
      )}

      {/* Keyboard shortcut hint */}
      <div className="absolute bottom-4 left-4 z-10 text-[9px] text-white/10 space-x-3">
        <span>A = add frame</span>
        <span>Shift+G = generate all</span>
        <span>Click node → toolbar</span>
      </div>

      <div className="w-full h-full pt-12">
        <ReactFlow
          nodes={nodesWithCallbacks} edges={edges}
          onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes} fitView
          minZoom={0.15} maxZoom={2.5}
          defaultViewport={{ x: 50, y: 70, zoom: 0.65 }}
          proOptions={{ hideAttribution: true }}
          className="bg-[#050505]"
          deleteKeyCode={["Backspace", "Delete"]}
          multiSelectionKeyCode="Meta"
          selectionKeyCode="Shift"
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#ffffff08" />
          <Controls className="!bg-[#0a0a0a] !border-white/10 !rounded-xl [&>button]:!bg-[#0a0a0a] [&>button]:!border-white/10 [&>button]:!text-white/50 [&>button:hover]:!bg-white/10" />
          <MiniMap
            nodeColor={(n) => n.data?.imageUrl ? "#d9ff0060" : "#ffffff10"}
            maskColor="#00000080"
            className="!bg-[#0a0a0a] !border-white/10 !rounded-xl"
          />
        </ReactFlow>
      </div>

      {editingFrame && (
        <FrameEditor frameData={editingFrame} onSave={handleFrameSave} onClose={() => setEditingFrame(null)} />
      )}

      <LoraBrowser
        isOpen={showLoraBrowser}
        onClose={() => setShowLoraBrowser(false)}
        onSelect={setActiveLoras}
        activeLoras={activeLoras}
      />
    </div>
  );
}
