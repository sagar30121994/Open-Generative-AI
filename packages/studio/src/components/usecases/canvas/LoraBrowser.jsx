"use client";

import { useState, useCallback, useEffect } from "react";

const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";

export default function LoraBrowser({ isOpen, onClose, onSelect, activeLoras = [] }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedLoras, setSelectedLoras] = useState(activeLoras);

  // Load featured on open
  useEffect(() => {
    if (isOpen && featured.length === 0) {
      loadFeatured();
    }
  }, [isOpen]); // eslint-disable-line

  const loadFeatured = async () => {
    try {
      const res = await fetch(`${BACKEND}/api/v1/lora/featured`);
      const data = await res.json();
      setFeatured(data.results || []);
    } catch {}
  };

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND}/api/v1/lora/search?query=${encodeURIComponent(query)}&limit=20`);
      const data = await res.json();
      setResults(data.results || []);
    } catch {} finally { setLoading(false); }
  }, [query]);

  const toggleLora = (lora) => {
    setSelectedLoras(prev => {
      const exists = prev.find(l => l.id === lora.id);
      if (exists) return prev.filter(l => l.id !== lora.id);
      if (prev.length >= 4) return prev; // max 4 LoRAs
      return [...prev, { id: lora.id, name: lora.name, weight: 1, triggerWords: lora.triggerWords }];
    });
  };

  const updateWeight = (loraId, weight) => {
    setSelectedLoras(prev => prev.map(l => l.id === loraId ? { ...l, weight } : l));
  };

  const handleApply = () => {
    onSelect(selectedLoras);
    onClose();
  };

  if (!isOpen) return null;

  const displayResults = results.length > 0 ? results : featured;
  const displayLabel = results.length > 0 ? `Search results for "${query}"` : "Popular LoRAs";

  return (
    <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xl flex items-center justify-center"
      onClick={onClose}>
      <div className="w-[700px] max-h-[80vh] bg-[#0a0a0a] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="p-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-white">LoRA Browser</h2>
            <p className="text-xs text-white/40">Search Civitai for custom LoRA models (Flux Dev compatible)</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10">✕</button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-white/[0.04]">
          <div className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              placeholder="Search LoRAs... (e.g. anime style, cinematic, pixel art)"
              className="flex-1 bg-white/[0.03] border border-white/[0.08] rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-[#d9ff00]/30"
            />
            <button onClick={handleSearch} disabled={loading || !query.trim()}
              className="px-5 py-2.5 bg-[#d9ff00] text-black text-sm font-bold rounded-xl hover:bg-[#c4e600] disabled:opacity-30 transition-all">
              {loading ? "◌" : "Search"}
            </button>
          </div>
        </div>

        {/* Selected LoRAs */}
        {selectedLoras.length > 0 && (
          <div className="px-4 py-3 border-b border-white/[0.04] bg-[#d9ff00]/[0.03]">
            <p className="text-[9px] font-bold text-[#d9ff00]/60 uppercase mb-2">Active LoRAs ({selectedLoras.length}/4)</p>
            <div className="space-y-2">
              {selectedLoras.map(lora => (
                <div key={lora.id} className="flex items-center gap-3 bg-black/20 rounded-xl p-2">
                  <span className="text-xs text-white/80 flex-1 truncate">{lora.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-white/30">Weight:</span>
                    <input type="range" min="0.1" max="2" step="0.1" value={lora.weight}
                      onChange={(e) => updateWeight(lora.id, parseFloat(e.target.value))}
                      className="w-20 accent-[#d9ff00]" />
                    <span className="text-[10px] font-mono text-[#d9ff00] w-6">{lora.weight}</span>
                  </div>
                  <button onClick={() => toggleLora(lora)} className="text-red-400 text-xs hover:text-red-300">✕</button>
                </div>
              ))}
            </div>
            {selectedLoras.some(l => l.triggerWords?.length > 0) && (
              <p className="text-[9px] text-white/20 mt-2">
                Trigger words: {selectedLoras.flatMap(l => l.triggerWords || []).join(", ")}
              </p>
            )}
          </div>
        )}

        {/* Results grid */}
        <div className="flex-1 overflow-auto p-4">
          <p className="text-[10px] font-bold text-white/30 uppercase mb-3">{displayLabel}</p>
          <div className="grid grid-cols-3 gap-3">
            {displayResults.map(lora => {
              const isSelected = selectedLoras.some(l => l.id === lora.id);
              return (
                <button key={lora.id} onClick={() => toggleLora(lora)}
                  className={`text-left rounded-xl border overflow-hidden transition-all hover:scale-[1.02] ${
                    isSelected ? "border-[#d9ff00]/60 bg-[#d9ff00]/5" : "border-white/[0.06] bg-white/[0.02] hover:border-white/10"
                  }`}>
                  {lora.preview ? (
                    <img src={lora.preview} alt={lora.name} className="w-full h-28 object-cover" />
                  ) : (
                    <div className="w-full h-28 bg-gradient-to-br from-purple-500/10 to-blue-500/10 flex items-center justify-center">
                      <span className="text-2xl">🎨</span>
                    </div>
                  )}
                  <div className="p-2">
                    <h4 className="text-[11px] font-bold text-white/80 truncate">{lora.name}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[9px] text-white/20">{lora.baseModel}</span>
                      {lora.downloads && <span className="text-[9px] text-white/20">↓{(lora.downloads / 1000).toFixed(0)}k</span>}
                    </div>
                    {isSelected && <span className="text-[9px] text-[#d9ff00] font-bold mt-1 block">✓ Selected</span>}
                  </div>
                </button>
              );
            })}
          </div>
          {displayResults.length === 0 && !loading && (
            <div className="text-center py-8 text-white/15 text-sm">
              {query ? "No results found" : "Loading popular LoRAs..."}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/[0.06] flex items-center justify-between">
          <span className="text-[10px] text-white/20">LoRAs work with Flux Dev Lora model</span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 bg-white/5 text-white/60 text-xs rounded-xl hover:bg-white/10">Cancel</button>
            <button onClick={handleApply}
              className="px-6 py-2 bg-[#d9ff00] text-black text-xs font-bold rounded-xl hover:bg-[#c4e600] transition-all">
              Apply {selectedLoras.length > 0 ? `(${selectedLoras.length})` : ""}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
