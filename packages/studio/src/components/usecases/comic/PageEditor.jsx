"use client";

import { useState, useCallback } from "react";
import { generateImage } from "../../../muapi.js";
import FrameEditor from "../canvas/FrameEditor.jsx";


export default function PageEditor({ page, pageIndex, artStyle, characters, model, contentRating, onUpdatePanel }) {
  const [editingPanel, setEditingPanel] = useState(null);
  const [editingScene, setEditingScene] = useState(null);
  const [generatingPanel, setGeneratingPanel] = useState(null);

  const charDesc = characters.map(c => c.description).join(", ");
  const charRef = characters.find(c => c.referenceUrl)?.referenceUrl;

  const generatePanel = useCallback(async (panelIdx) => {
    const panel = page.panels[panelIdx];
    if (!panel?.scene) return;

    setGeneratingPanel(panelIdx);
    onUpdatePanel(pageIndex, panelIdx, { status: "generating" });

    try {
      const prompt = `${charDesc ? charDesc + ", " : ""}${panel.scene}. ${artStyle.suffix}, comic panel, manga panel`;

      // Always use T2I with character description baked into prompt for reliability
      const result = await generateImage("", { model, prompt, aspect_ratio: "3:4" });

      const url = result?.url || result?.outputs?.[0];
      onUpdatePanel(pageIndex, panelIdx, { imageUrl: url, status: "complete" });
    } catch (err) {
      console.error("Panel gen failed:", err);
      onUpdatePanel(pageIndex, panelIdx, { status: "empty" });
    } finally {
      setGeneratingPanel(null);
    }
  }, [page, pageIndex, charDesc, charRef, artStyle, model, onUpdatePanel]);

  const handleFrameSave = useCallback((url) => {
    if (editingPanel !== null) {
      onUpdatePanel(pageIndex, editingPanel, { imageUrl: url, status: "complete" });
      setEditingPanel(null);
    }
  }, [editingPanel, pageIndex, onUpdatePanel]);

  return (
    <div className="flex-1 flex items-center justify-center bg-[#111] p-6 overflow-auto">
      {/* Page container — manga-style portrait page */}
      <div className="relative bg-white rounded-lg shadow-2xl" style={{ width: "500px", height: "710px" }}>
        {page.panels.map((panel, idx) => (
          <div
            key={panel.id}
            className="absolute group"
            style={{
              left: `${panel.x}%`, top: `${panel.y}%`,
              width: `${panel.w}%`, height: `${panel.h}%`,
              padding: "3px",
            }}
          >
            <div className={`w-full h-full border-2 border-black rounded-sm overflow-hidden relative ${
              generatingPanel === idx ? "animate-pulse" : ""
            }`}>
              {/* Image or empty */}
              {panel.imageUrl ? (
                <img src={panel.imageUrl} alt={`Panel ${idx + 1}`} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-gray-100 flex flex-col items-center justify-center gap-1">
                  {generatingPanel === idx ? (
                    <span className="text-gray-400 animate-spin text-lg">◌</span>
                  ) : (
                    <>
                      <span className="text-gray-300 text-sm font-bold">{idx + 1}</span>
                      <span className="text-[8px] text-gray-300 text-center px-2 line-clamp-2">
                        {panel.scene || "Empty panel"}
                      </span>
                    </>
                  )}
                </div>
              )}

              {/* Speech bubble */}
              {panel.dialogue && (
                <div className="absolute pointer-events-none" style={{ left: `${panel.bubbleX || 50}%`, top: `${panel.bubbleY || 15}%`, transform: "translate(-50%, -50%)" }}>
                  <div className={`px-3 py-1.5 max-w-[90%] text-center ${
                    panel.bubbleStyle === "thought" ? "bg-white rounded-[50%] border border-gray-300" :
                    panel.bubbleStyle === "shout" ? "bg-white" :
                    "bg-white rounded-2xl border border-gray-300"
                  }`} style={{ fontSize: "8px", fontFamily: "Comic Sans MS, cursive", color: "black", lineHeight: 1.3 }}>
                    {panel.dialogue}
                  </div>
                </div>
              )}

              {/* Panel number badge */}
              <div className="absolute top-1 left-1 w-4 h-4 bg-black/60 rounded-full flex items-center justify-center">
                <span className="text-[7px] font-bold text-white">{idx + 1}</span>
              </div>

              {/* Hover controls */}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100">
                <button onClick={() => generatePanel(idx)} disabled={generatingPanel !== null}
                  className="px-2 py-1 bg-[#d9ff00] text-black text-[9px] font-bold rounded-md hover:bg-[#c4e600]">
                  ⚡
                </button>
                {panel.imageUrl && (
                  <button onClick={() => setEditingPanel(idx)}
                    className="px-2 py-1 bg-white text-black text-[9px] font-bold rounded-md hover:bg-gray-200">
                    🎨
                  </button>
                )}
                <button onClick={() => setEditingScene(editingScene === idx ? null : idx)}
                  className="px-2 py-1 bg-blue-500 text-white text-[9px] font-bold rounded-md hover:bg-blue-400">
                  ✏️
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Scene editor sidebar — appears when editing a panel's text */}
      {editingScene !== null && page.panels[editingScene] && (
        <div className="absolute right-0 top-12 w-72 bg-[#0a0a0a] border-l border-white/[0.06] h-[calc(100%-48px)] p-4 flex flex-col gap-3 z-10">
          <h3 className="text-xs font-bold text-white/50 uppercase">Panel {editingScene + 1}</h3>

          <div>
            <label className="text-[9px] font-bold text-white/30 uppercase block mb-1">Scene Description</label>
            <textarea value={page.panels[editingScene].scene}
              onChange={(e) => onUpdatePanel(pageIndex, editingScene, { scene: e.target.value })}
              rows={4}
              className="w-full bg-black/30 border border-white/[0.06] rounded-lg p-2 text-xs text-white placeholder:text-white/15 focus:outline-none focus:border-[#d9ff00]/30 resize-none" />
          </div>

          <div>
            <label className="text-[9px] font-bold text-white/30 uppercase block mb-1">Dialogue</label>
            <textarea value={page.panels[editingScene].dialogue || ""}
              onChange={(e) => onUpdatePanel(pageIndex, editingScene, { dialogue: e.target.value })}
              rows={2} placeholder="Character dialogue..."
              className="w-full bg-black/30 border border-white/[0.06] rounded-lg p-2 text-xs text-white placeholder:text-white/15 focus:outline-none resize-none" />
          </div>

          <div>
            <label className="text-[9px] font-bold text-white/30 uppercase block mb-1">Bubble Style</label>
            <div className="flex gap-1">
              {["round", "thought", "shout", "narration"].map(s => (
                <button key={s} onClick={() => onUpdatePanel(pageIndex, editingScene, { bubbleStyle: s })}
                  className={`px-2 py-1 rounded text-[9px] font-semibold ${
                    page.panels[editingScene].bubbleStyle === s ? "bg-[#d9ff00] text-black" : "bg-white/5 text-white/40"
                  }`}>{s}</button>
              ))}
            </div>
          </div>

          <button onClick={() => generatePanel(editingScene)} disabled={generatingPanel !== null || !page.panels[editingScene].scene}
            className="w-full py-2 bg-[#d9ff00] text-black text-xs font-bold rounded-lg hover:bg-[#c4e600] disabled:opacity-30 transition-all">
            ⚡ Generate This Panel
          </button>

          <button onClick={() => setEditingScene(null)}
            className="w-full py-2 bg-white/5 text-white/50 text-xs rounded-lg hover:bg-white/10">Close</button>
        </div>
      )}

      {/* Frame Editor overlay */}
      {editingPanel !== null && page.panels[editingPanel]?.imageUrl && (
        <FrameEditor
          frameData={{ index: editingPanel + 1, imageUrl: page.panels[editingPanel].imageUrl }}
          onSave={handleFrameSave}
          onClose={() => setEditingPanel(null)}
        />
      )}
    </div>
  );
}
