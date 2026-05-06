"use client";

import { createContext, useContext, useState, useCallback, useRef } from "react";
import { generateImage, generateI2I, generateVideo, generateI2V, processLipSync, uploadFile } from "../../../muapi.js";

const WorkflowContext = createContext(null);

export function WorkflowProvider({ useCaseId, children }) {
  const [pipeline, setPipeline] = useState([]);     // {id, label, status, output, error}
  const [assets, setAssets] = useState({});           // key → url
  const [isRunning, setIsRunning] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const abortRef = useRef(false);

  const updateStep = useCallback((id, updates) => {
    setPipeline(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
  }, []);

  const setAsset = useCallback((key, url) => {
    setAssets(prev => ({ ...prev, [key]: url }));
  }, []);

  // Core: run an entire pipeline of generation tasks automatically
  const runPipeline = useCallback(async (steps) => {
    abortRef.current = false;
    setIsRunning(true);
    setIsComplete(false);
    setPipeline(steps.map(s => ({ ...s, status: "waiting", output: null, error: null })));
    const collectedAssets = {};

    for (const step of steps) {
      if (abortRef.current) break;

      updateStep(step.id, { status: "running" });

      try {
        let result;
        const resolvedParams = { ...step.params };

        // Resolve asset references like {{characterImage}}
        for (const [key, val] of Object.entries(resolvedParams)) {
          if (typeof val === "string" && val.startsWith("{{") && val.endsWith("}}")) {
            const assetKey = val.slice(2, -2);
            resolvedParams[key] = collectedAssets[assetKey] || null;
          }
        }

        switch (step.type) {
          case "image":
            result = await generateImage("", resolvedParams);
            break;
          case "i2i":
            result = await generateI2I("", resolvedParams);
            break;
          case "video":
            result = await generateVideo("", resolvedParams);
            break;
          case "i2v":
            result = await generateI2V("", resolvedParams);
            break;
          case "lipsync":
            result = await processLipSync("", resolvedParams);
            break;
          default:
            throw new Error(`Unknown step type: ${step.type}`);
        }

        const url = result?.url || result?.outputs?.[0];
        if (!url) throw new Error("No output generated");

        collectedAssets[step.outputKey] = url;
        setAsset(step.outputKey, url);
        updateStep(step.id, { status: "complete", output: url });

      } catch (err) {
        updateStep(step.id, { status: "error", error: err.message });
        // Continue to next step even on error
      }
    }

    setAssets(prev => ({ ...prev, ...collectedAssets }));
    setIsRunning(false);
    setIsComplete(true);
  }, [updateStep, setAsset]);

  const stopPipeline = useCallback(() => {
    abortRef.current = true;
  }, []);

  const reset = useCallback(() => {
    setPipeline([]);
    setAssets({});
    setIsRunning(false);
    setIsComplete(false);
    abortRef.current = false;
  }, []);

  return (
    <WorkflowContext.Provider value={{
      pipeline, assets, isRunning, isComplete,
      runPipeline, stopPipeline, reset, setAsset,
    }}>
      {children}
    </WorkflowContext.Provider>
  );
}

export function useWorkflow() {
  const ctx = useContext(WorkflowContext);
  if (!ctx) throw new Error("useWorkflow must be used within WorkflowProvider");
  return ctx;
}
