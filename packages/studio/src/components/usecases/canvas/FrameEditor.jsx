"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { generateI2I, uploadFile } from "../../../muapi.js";
import { i2iModels, isModelAvailable } from "../../../models.js";

const TOOLS = [
  { id: "brush", label: "🖌️", tip: "Brush" },
  { id: "eraser", label: "🧽", tip: "Eraser" },
];

const COLORS = ["#ffffff", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#000000", "#d9ff00"];

export default function FrameEditor({ frameData, onSave, onClose }) {
  const canvasRef = useRef(null);
  const [tool, setTool] = useState("brush");
  const [color, setColor] = useState("#ff0000");
  const [brushSize, setBrushSize] = useState(8);
  const [isDrawing, setIsDrawing] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [mode, setMode] = useState(frameData.mode === "ai" ? "ai" : "draw");
  const [aiPrompt, setAIPrompt] = useState("");
  const [aiStrength, setAIStrength] = useState(0.5);
  const [aiProcessing, setAIProcessing] = useState(false);
  const [aiError, setAIError] = useState(null);
  const [saving, setSaving] = useState(false);

  const availableI2I = i2iModels.filter(m => isModelAvailable(m.endpoint || m.id));
  const [aiModel, setAIModel] = useState(availableI2I[0]?.id || "");

  // Load image onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frameData.imageUrl) return;
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      // Save initial state
      const data = canvas.toDataURL();
      setHistory([data]);
      setHistoryIndex(0);
    };
    img.src = frameData.imageUrl;
  }, [frameData.imageUrl]);

  const saveToHistory = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const data = canvas.toDataURL();
    setHistory(prev => {
      const newHist = [...prev.slice(0, historyIndex + 1), data];
      return newHist;
    });
    setHistoryIndex(prev => prev + 1);
  }, [historyIndex]);

  const undo = () => {
    if (historyIndex <= 0) return;
    const newIdx = historyIndex - 1;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.onload = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0); };
    img.src = history[newIdx];
    setHistoryIndex(newIdx);
  };

  const redo = () => {
    if (historyIndex >= history.length - 1) return;
    const newIdx = historyIndex + 1;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.onload = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0); };
    img.src = history[newIdx];
    setHistoryIndex(newIdx);
  };

  // ── Drawing — using pointer events + stopPropagation ──
  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = useCallback((e) => {
    e.stopPropagation();
    e.preventDefault();
    if (mode !== "draw") return;
    setIsDrawing(true);
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    // Draw a dot for single clicks
    ctx.lineWidth = brushSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (tool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = color;
    }
    ctx.lineTo(pos.x + 0.1, pos.y + 0.1);
    ctx.stroke();
  }, [mode, tool, color, brushSize]);

  const handlePointerMove = useCallback((e) => {
    e.stopPropagation();
    e.preventDefault();
    if (!isDrawing || mode !== "draw") return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const pos = getPos(e);
    ctx.lineWidth = brushSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (tool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = color;
    }
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  }, [isDrawing, mode, tool, color, brushSize]);

  const handlePointerUp = useCallback((e) => {
    e.stopPropagation();
    e.preventDefault();
    if (isDrawing) {
      setIsDrawing(false);
      saveToHistory();
    }
  }, [isDrawing, saveToHistory]);

  // Save drawn image
  const handleSave = useCallback(async () => {
    setSaving(true);
    const canvas = canvasRef.current;
    try {
      const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
      const file = new File([blob], "edited-frame.png", { type: "image/png" });
      const url = await uploadFile("", file);
      onSave(url);
    } catch (err) {
      console.error("Save failed:", err);
    } finally {
      setSaving(false);
    }
  }, [onSave]);

  // AI Edit
  const handleAIEdit = useCallback(async () => {
    if (!aiPrompt.trim() || !frameData.imageUrl) return;
    setAIProcessing(true);
    setAIError(null);

    try {
      const result = await generateI2I("", {
        model: aiModel,
        image_url: frameData.imageUrl,
        prompt: aiPrompt,
        strength: aiStrength,
      });

      const url = result?.url || result?.outputs?.[0];
      if (url) {
        // Load new image onto canvas
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          ctx.drawImage(img, 0, 0);
          saveToHistory();
        };
        img.src = url;
        // Also save to parent
        onSave(url);
      }
    } catch (err) {
      setAIError(err.message);
    } finally {
      setAIProcessing(false);
    }
  }, [aiPrompt, aiModel, aiStrength, frameData.imageUrl, onSave, saveToHistory]);

  // Keyboard shortcuts in editor
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT") return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && e.shiftKey) { redo(); e.preventDefault(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "z") { undo(); e.preventDefault(); }
      else if (e.key === "Escape") { onClose(); }
      else if (e.key === "b") { setTool("brush"); }
      else if (e.key === "e") { setTool("eraser"); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [historyIndex, history]); // eslint-disable-line

  // Block ALL events from reaching React Flow
  const blockEvent = (e) => { e.stopPropagation(); };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex flex-col"
      onPointerDown={blockEvent}
      onPointerMove={blockEvent}
      onPointerUp={blockEvent}
      onMouseDown={blockEvent}
      onMouseMove={blockEvent}
      onMouseUp={blockEvent}
      onClick={blockEvent}
      onWheel={blockEvent}
    >
      {/* Top bar */}
      <div className="h-12 bg-[#0a0a0a] border-b border-white/[0.06] flex items-center justify-between px-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-white">Frame {frameData.index} — Editor</span>
          <div className="flex gap-1 bg-white/5 rounded-lg p-0.5">
            <button onClick={() => setMode("draw")}
              className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${mode === "draw" ? "bg-[#d9ff00] text-black" : "text-white/50 hover:text-white/80"}`}>
              🎨 Draw
            </button>
            <button onClick={() => setMode("ai")}
              className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${mode === "ai" ? "bg-purple-500 text-white" : "text-white/50 hover:text-white/80"}`}>
              🧠 AI Edit
            </button>
          </div>
          <span className="text-[9px] text-white/20">B=brush E=eraser Cmd+Z=undo Esc=close</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleSave} disabled={saving}
            className="px-4 py-1.5 bg-[#d9ff00] text-black text-xs font-bold rounded-lg hover:bg-[#c4e600] disabled:opacity-50 transition-all">
            {saving ? "Saving..." : "💾 Save & Close"}
          </button>
          <button onClick={onClose}
            className="px-3 py-1.5 bg-white/5 text-white/60 text-xs rounded-lg hover:bg-white/10 transition-all">
            Cancel
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left: Tools panel */}
        <div className="w-56 bg-[#0a0a0a] border-r border-white/[0.06] p-3 flex flex-col gap-4 overflow-auto flex-shrink-0">
          {mode === "draw" ? (
            <>
              <div>
                <p className="text-[9px] font-bold text-white/30 uppercase mb-2">Tool</p>
                <div className="flex gap-1">
                  {TOOLS.map(t => (
                    <button key={t.id} onClick={() => setTool(t.id)} title={t.tip}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg transition-all ${
                        tool === t.id ? "bg-[#d9ff00] text-black shadow-lg" : "bg-white/5 hover:bg-white/10"
                      }`}>{t.label}</button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[9px] font-bold text-white/30 uppercase mb-2">Color</p>
                <div className="flex gap-1.5 flex-wrap">
                  {COLORS.map(c => (
                    <button key={c} onClick={() => { setColor(c); setTool("brush"); }}
                      className={`w-7 h-7 rounded-full border-2 transition-all ${color === c && tool === "brush" ? "border-[#d9ff00] scale-110" : "border-white/10 hover:scale-105"}`}
                      style={{ backgroundColor: c }} />
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[9px] font-bold text-white/30 uppercase mb-2">Brush Size: {brushSize}px</p>
                <input type="range" min="1" max="60" value={brushSize}
                  onChange={(e) => setBrushSize(parseInt(e.target.value))}
                  className="w-full accent-[#d9ff00]" />
                {/* Preview circle */}
                <div className="flex items-center justify-center mt-2">
                  <div className="rounded-full bg-white/20" style={{ width: Math.min(brushSize, 50), height: Math.min(brushSize, 50) }} />
                </div>
              </div>

              <div className="flex gap-2">
                <button onClick={undo} disabled={historyIndex <= 0}
                  className="flex-1 py-2 bg-white/5 text-white/50 text-xs rounded-lg hover:bg-white/10 disabled:opacity-20 transition-all">
                  ↶ Undo
                </button>
                <button onClick={redo} disabled={historyIndex >= history.length - 1}
                  className="flex-1 py-2 bg-white/5 text-white/50 text-xs rounded-lg hover:bg-white/10 disabled:opacity-20 transition-all">
                  ↷ Redo
                </button>
              </div>

              <div className="text-[8px] text-white/15 space-y-1 mt-auto">
                <p>Draw directly on the image</p>
                <p>Use eraser to remove strokes</p>
                <p>Cmd+Z / Cmd+Shift+Z for undo/redo</p>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="text-[9px] font-bold text-white/30 uppercase mb-2">AI Edit Prompt</p>
                <textarea value={aiPrompt} onChange={(e) => setAIPrompt(e.target.value)}
                  placeholder="e.g. Change the sky to a dramatic sunset, add rain drops, remove the car in the background..."
                  rows={5}
                  className="w-full bg-black/30 border border-white/10 rounded-lg p-2 text-xs text-white placeholder:text-white/15 focus:outline-none focus:border-purple-500/50 resize-none" />
              </div>

              <div>
                <p className="text-[9px] font-bold text-white/30 uppercase mb-2">I2I Model</p>
                <select value={aiModel} onChange={(e) => setAIModel(e.target.value)}
                  className="w-full p-2 bg-black/30 border border-white/10 rounded-lg text-xs text-white/70 focus:outline-none">
                  {availableI2I.map(m => <option key={m.id} value={m.id} className="bg-[#0a0a0a]">{m.name}</option>)}
                </select>
              </div>

              <div>
                <p className="text-[9px] font-bold text-white/30 uppercase mb-2">
                  Edit Strength: {Math.round(aiStrength * 100)}%
                </p>
                <input type="range" min="0.1" max="1" step="0.05" value={aiStrength}
                  onChange={(e) => setAIStrength(parseFloat(e.target.value))}
                  className="w-full accent-purple-500" />
                <div className="flex justify-between text-[8px] text-white/15 mt-1">
                  <span>Subtle</span><span>Dramatic</span>
                </div>
              </div>

              <button onClick={handleAIEdit} disabled={aiProcessing || !aiPrompt.trim()}
                className="w-full py-2.5 bg-gradient-to-r from-purple-500 to-blue-500 text-white text-xs font-bold rounded-xl disabled:opacity-30 transition-all flex items-center justify-center gap-2">
                {aiProcessing ? <><span className="animate-spin">◌</span> Processing...</> : "🧠 Apply AI Edit"}
              </button>

              {aiError && <p className="text-[10px] text-red-400 mt-1">{aiError}</p>}

              <div className="text-[8px] text-white/15 space-y-1 mt-auto">
                <p>Describe what to change</p>
                <p>Lower strength = subtle edits</p>
                <p>Higher strength = dramatic changes</p>
              </div>
            </>
          )}
        </div>

        {/* Center: Canvas area */}
        <div className="flex-1 flex items-center justify-center bg-[#111] overflow-auto p-8">
          <canvas
            ref={canvasRef}
            className="max-w-full max-h-full rounded-lg shadow-2xl"
            style={{
              cursor: mode === "draw" ? (tool === "eraser" ? "cell" : "crosshair") : "default",
              touchAction: "none",
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />
        </div>
      </div>
    </div>
  );
}
