"use client";

import { useWorkflow } from "./WorkflowContext";

export default function AutoPipeline() {
  const { pipeline, isRunning, stopPipeline } = useWorkflow();

  if (pipeline.length === 0) return null;

  const completed = pipeline.filter(s => s.status === "complete").length;
  const total = pipeline.length;
  const pct = Math.round((completed / total) * 100);

  return (
    <div className="mx-6 mb-6">
      {/* Progress bar */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-bold text-white/50">
          {isRunning ? `Producing... ${completed}/${total}` : completed === total ? "Production complete!" : `${completed}/${total} steps done`}
        </span>
        {isRunning && (
          <button onClick={stopPipeline} className="text-xs text-red-400 hover:text-red-300 font-semibold">
            Stop
          </button>
        )}
      </div>
      <div className="w-full h-1.5 bg-white/[0.05] rounded-full overflow-hidden mb-4">
        <div
          className="h-full bg-[#d9ff00] rounded-full transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Step cards */}
      <div className="space-y-2">
        {pipeline.map((step) => (
          <div
            key={step.id}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
              step.status === "running" ? "bg-[#d9ff00]/5 border-[#d9ff00]/20" :
              step.status === "complete" ? "bg-white/[0.02] border-white/[0.05]" :
              step.status === "error" ? "bg-red-500/5 border-red-500/20" :
              "bg-white/[0.01] border-white/[0.03]"
            }`}
          >
            {/* Status icon */}
            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
              step.status === "running" ? "bg-[#d9ff00]/20" :
              step.status === "complete" ? "bg-green-500/20" :
              step.status === "error" ? "bg-red-500/20" :
              "bg-white/5"
            }`}>
              {step.status === "running" && <span className="animate-spin text-[#d9ff00] text-sm">◌</span>}
              {step.status === "complete" && <span className="text-green-400 text-sm">✓</span>}
              {step.status === "error" && <span className="text-red-400 text-sm">✕</span>}
              {step.status === "waiting" && <span className="text-white/20 text-sm">○</span>}
            </div>

            {/* Label */}
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-medium ${
                step.status === "running" ? "text-[#d9ff00]" :
                step.status === "complete" ? "text-white/80" :
                step.status === "error" ? "text-red-400" :
                "text-white/30"
              }`}>
                {step.label}
              </p>
              {step.error && <p className="text-[10px] text-red-400/70 mt-0.5 truncate">{step.error}</p>}
            </div>

            {/* Output thumbnail */}
            {step.output && (
              <div className="flex-shrink-0">
                {step.type === "video" || step.type === "i2v" || step.type === "lipsync" ? (
                  <video src={step.output} className="h-12 w-12 rounded-lg object-cover" muted />
                ) : (
                  <img src={step.output} alt="" className="h-12 w-12 rounded-lg object-cover" />
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
