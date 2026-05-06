"use client";

import { useState, useCallback } from "react";

export default function DramaCastSidebar({
  characters,
  onAddCharacter,
  onUpdateCharacter,
  onDeleteCharacter,
  onGenerateFullSheet,
  onGenerateView,
  onUploadFaceDNA,
  generating,
}) {
  const [expanded, setExpanded] = useState(null); // character id
  const [editingId, setEditingId] = useState(null);

  const handleDragStart = useCallback((e, charId) => {
    e.dataTransfer.setData("character/id", charId);
    e.dataTransfer.effectAllowed = "copy";
  }, []);

  return (
    <div className="w-60 bg-[#0a0a0a] border-l border-white/[0.06] flex flex-col flex-shrink-0">
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-white/[0.06] flex items-center justify-between">
        <div>
          <h3 className="text-[10px] font-bold text-white/50 uppercase tracking-wider">Cast</h3>
          <p className="text-[9px] text-white/20 mt-0.5">Drag onto scenes</p>
        </div>
        <button onClick={onAddCharacter} disabled={generating}
          className="px-2 py-1 bg-[#d9ff00] text-black text-[10px] font-bold rounded hover:bg-[#c4e600] disabled:opacity-30">
          + Add
        </button>
      </div>

      {/* Character list */}
      <div className="flex-1 overflow-auto p-2 space-y-2">
        {characters.length === 0 ? (
          <div className="text-center py-8 text-white/15 text-[10px]">
            No characters yet.<br />Use AI Director or Add.
          </div>
        ) : (
          characters.map((char) => {
            const isExp = expanded === char.id;
            const portrait = char.faceDNAUrl || char.portraitUrl;
            return (
              <div key={char.id} className="bg-white/[0.02] border border-white/[0.06] rounded-xl overflow-hidden">
                {/* Card */}
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, char.id)}
                  className="flex items-center gap-2 p-2 cursor-move hover:bg-white/[0.03] transition-all"
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/5 flex-shrink-0 ring-1 ring-white/10">
                    {portrait ? (
                      <img src={portrait} alt={char.name} className="w-full h-full object-cover" draggable={false} />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-base text-white/20">
                        {char.name?.[0] || "?"}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-white/85 truncate">{char.name || "Unnamed"}</p>
                    <p className="text-[9px] text-white/30 flex items-center gap-1">
                      {char.locked && "🔒"}
                      {char.faceDNAUrl ? "DNA ✓" : "no DNA"}
                    </p>
                  </div>
                  <button onClick={() => setExpanded(isExp ? null : char.id)}
                    className="text-[10px] text-white/30 hover:text-white/60 px-1">
                    {isExp ? "▴" : "▾"}
                  </button>
                </div>

                {/* Expanded actions */}
                {isExp && (
                  <div className="px-2 pb-2 space-y-2 border-t border-white/[0.04] pt-2">
                    {/* Quick actions */}
                    <div className="grid grid-cols-2 gap-1">
                      <button onClick={() => onGenerateFullSheet?.(char.id)} disabled={generating || !char.description}
                        className="py-1 bg-[#d9ff00] text-black text-[9px] font-bold rounded hover:bg-[#c4e600] disabled:opacity-30">
                        🧬 Full Sheet
                      </button>
                      <label className="cursor-pointer">
                        <input type="file" accept="image/*" className="hidden"
                          onChange={(e) => e.target.files?.[0] && onUploadFaceDNA?.(char.id, e.target.files[0])} />
                        <div className="py-1 bg-purple-500/20 border border-purple-500/30 text-purple-300 text-[9px] font-bold rounded text-center hover:bg-purple-500/30">
                          📷 Upload
                        </div>
                      </label>
                    </div>

                    {/* Edit description */}
                    <button onClick={() => setEditingId(editingId === char.id ? null : char.id)}
                      className="w-full py-1 bg-white/5 text-white/60 text-[9px] font-semibold rounded hover:bg-white/10">
                      {editingId === char.id ? "Hide editor" : "✏️ Edit description"}
                    </button>

                    {editingId === char.id && (
                      <div className="space-y-1.5">
                        <input value={char.name} onChange={(e) => onUpdateCharacter?.(char.id, { name: e.target.value })}
                          placeholder="Name"
                          className="w-full bg-black/30 border border-white/10 rounded px-1.5 py-1 text-[10px] text-white focus:outline-none focus:border-[#d9ff00]/30" />
                        <textarea value={char.description || ""} onChange={(e) => onUpdateCharacter?.(char.id, { description: e.target.value })}
                          rows={4} placeholder="Visual description (used in ALL prompts)"
                          className="w-full bg-black/30 border border-white/10 rounded px-1.5 py-1 text-[9px] text-white/70 focus:outline-none focus:border-[#d9ff00]/30 resize-none leading-relaxed" />
                        <input value={char.voiceProfile || ""} onChange={(e) => onUpdateCharacter?.(char.id, { voiceProfile: e.target.value })}
                          placeholder="Voice profile"
                          className="w-full bg-black/30 border border-white/10 rounded px-1.5 py-1 text-[9px] text-white/70 focus:outline-none" />
                      </div>
                    )}

                    {/* Lock toggle + delete */}
                    <div className="flex gap-1">
                      <button onClick={() => onUpdateCharacter?.(char.id, { locked: !char.locked })}
                        className={`flex-1 py-1 text-[9px] font-bold rounded ${char.locked ? "bg-[#d9ff00]/20 text-[#d9ff00]" : "bg-white/5 text-white/40"}`}>
                        {char.locked ? "🔒 Locked" : "🔓 Lock"}
                      </button>
                      <button onClick={() => onDeleteCharacter?.(char.id)}
                        className="px-2 py-1 bg-red-500/10 text-red-400 text-[9px] font-bold rounded hover:bg-red-500/20" title="Delete">
                        ✕
                      </button>
                    </div>

                    {/* Views grid */}
                    {(char.fullBodyUrl || char.sideProfileUrl || char.expressionHappyUrl) && (
                      <div>
                        <p className="text-[8px] font-bold text-white/30 uppercase mb-1">Views</p>
                        <div className="grid grid-cols-4 gap-1">
                          {[
                            { key: "portraitUrl", label: "Face" },
                            { key: "fullBodyUrl", label: "Body" },
                            { key: "sideProfileUrl", label: "Side" },
                            { key: "backViewUrl", label: "3/4" },
                            { key: "expressionHappyUrl", label: "😊" },
                            { key: "expressionSadUrl", label: "😢" },
                            { key: "expressionAngryUrl", label: "😠" },
                            { key: "actionPoseUrl", label: "Action" },
                          ].map(v => (
                            <div key={v.key} className="aspect-square rounded bg-black/30 overflow-hidden border border-white/[0.06]" title={v.label}>
                              {char[v.key] ? (
                                <img src={char[v.key]} alt={v.label} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[8px] text-white/15">{v.label}</div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer hint */}
      <div className="px-3 py-2 border-t border-white/[0.04]">
        <p className="text-[9px] text-white/20 leading-relaxed">
          💡 Drag a character onto a scene to pin them. Their DNA preserves identity in storyboards & videos.
        </p>
      </div>
    </div>
  );
}
