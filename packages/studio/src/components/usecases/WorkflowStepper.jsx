"use client";

import { useWorkflow } from "./engine/WorkflowContext";

export default function WorkflowStepper() {
  const { steps, currentStep, goToStep } = useWorkflow();

  return (
    <div className="sticky top-0 z-30 bg-[#0a0a0a]/90 backdrop-blur-xl border-b border-white/[0.05] px-6 py-4">
      <div className="flex items-center justify-center gap-2 max-w-4xl mx-auto">
        {steps.map((step, i) => {
          const isActive = i === currentStep;
          const isComplete = step.status === "complete";
          const isPast = i < currentStep;
          const isClickable = isPast || isComplete || isActive;

          return (
            <div key={step.id} className="flex items-center">
              <button
                onClick={() => isClickable && goToStep(i)}
                className={`
                  flex items-center gap-2.5 px-4 py-2 rounded-full text-xs font-semibold transition-all
                  ${isActive ? "bg-[#d9ff00] text-black shadow-lg shadow-[#d9ff00]/20" : ""}
                  ${isComplete || isPast ? "bg-[#d9ff00]/20 text-[#d9ff00] cursor-pointer hover:bg-[#d9ff00]/30" : ""}
                  ${!isActive && !isComplete && !isPast ? "bg-white/5 text-white/30" : ""}
                `}
              >
                <span className={`
                  w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold
                  ${isActive ? "bg-black text-[#d9ff00]" : ""}
                  ${isComplete || isPast ? "bg-[#d9ff00] text-black" : ""}
                  ${!isActive && !isComplete && !isPast ? "bg-white/10 text-white/30" : ""}
                `}>
                  {isComplete || isPast ? "✓" : i + 1}
                </span>
                <span className="hidden sm:inline">{step.label}</span>
              </button>

              {i < steps.length - 1 && (
                <div className={`w-8 h-[2px] mx-1 rounded-full ${
                  isPast || isComplete ? "bg-[#d9ff00]/40" : "bg-white/[0.06]"
                }`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
