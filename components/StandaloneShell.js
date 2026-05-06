'use client';

import { useState, useEffect } from 'react';
import {
  ImageStudio, VideoStudio, LipSyncStudio, CinemaStudio,
  loadModelAvailability,
  UseCaseLanding, ShortDramaUseCase, ComicsUseCase, ProductAdsUseCase,
  AIInfluencerUseCase, VirtualTryOnUseCase, MusicVideoUseCase,
  StoryboardUseCase, SocialContentUseCase,
} from 'studio';

const TABS = [
  { id: 'usecases', label: 'Use Cases' },
  { id: 'image',    label: 'Image Studio' },
  { id: 'video',    label: 'Video Studio' },
  { id: 'lipsync',  label: 'Lip Sync' },
  { id: 'cinema',   label: 'Cinema Studio' },
];

const USE_CASE_MAP = {
  'usecase-short-drama':   ShortDramaUseCase,
  'usecase-comics':        ComicsUseCase,
  'usecase-product-ads':   ProductAdsUseCase,
  'usecase-ai-influencer': AIInfluencerUseCase,
  'usecase-virtual-tryon': VirtualTryOnUseCase,
  'usecase-music-video':   MusicVideoUseCase,
  'usecase-storyboard':    StoryboardUseCase,
  'usecase-social-content': SocialContentUseCase,
};

export default function StandaloneShell() {
  const [activeTab, setActiveTab] = useState('usecases');
  const [hasMounted, setHasMounted] = useState(false);
  const [modelsReady, setModelsReady] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking');
  const [providerCount, setProviderCount] = useState(0);

  useEffect(() => {
    initApp();
  }, []);

  async function initApp() {
    const count = await loadModelAvailability();
    setModelsReady(true);
    setHasMounted(true);
    if (count > 0) setBackendStatus('connected');
    await checkBackend();
  }

  async function checkBackend() {
    try {
      const res = await fetch('http://localhost:4000/health');
      const data = await res.json();
      setBackendStatus('connected');
      setProviderCount(data.providers?.length || 0);
    } catch {
      setBackendStatus('disconnected');
    }
  }

  const handleSelectUseCase = (useCaseId) => {
    setActiveTab(useCaseId);
  };

  const handleBackToUseCases = () => {
    setActiveTab('usecases');
  };

  if (!hasMounted || !modelsReady) return (
    <div className="min-h-screen bg-[#050505] flex items-center justify-center">
      <div className="animate-spin text-[#d9ff00] text-3xl">◌</div>
    </div>
  );

  // Check if we're in a specific use case
  const isInUseCase = activeTab.startsWith('usecase-');
  const UseCaseComponent = isInUseCase ? USE_CASE_MAP[activeTab] : null;

  return (
    <div className="h-screen bg-[#030303] flex flex-col overflow-hidden text-white">
      {/* Header */}
      <header className="flex-shrink-0 h-14 border-b border-white/[0.03] flex items-center justify-between px-6 bg-black/20 backdrop-blur-md z-40">
        {/* Left: Logo */}
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
            </svg>
          </div>
          <span className="text-sm font-bold tracking-tight hidden sm:block">OpenGenerativeAI</span>
        </div>

        {/* Center: Navigation */}
        <nav className="absolute left-1/2 -translate-x-1/2 flex items-center gap-6">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative py-4 text-[13px] font-medium transition-all whitespace-nowrap px-1 ${
                (activeTab === tab.id || (isInUseCase && tab.id === 'usecases'))
                  ? 'text-[#d9ff00]'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              {tab.label}
              {(activeTab === tab.id || (isInUseCase && tab.id === 'usecases')) && (
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#d9ff00] rounded-full" />
              )}
            </button>
          ))}
        </nav>

        {/* Right: Backend status */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 bg-white/5 px-3 py-1.5 rounded-full border border-white/5 transition-colors">
            <div className={`w-2 h-2 rounded-full ${
              backendStatus === 'connected' ? 'bg-green-500 animate-pulse' :
              backendStatus === 'checking' ? 'bg-yellow-500 animate-pulse' :
              'bg-red-500'
            }`} />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white/90">
                {backendStatus === 'connected' ? `${providerCount} providers` :
                 backendStatus === 'checking' ? 'Connecting...' :
                 'Backend offline'}
              </span>
            </div>
          </div>

          <div
            onClick={checkBackend}
            className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#d9ff00] to-yellow-200 border border-white/20 cursor-pointer hover:scale-105 transition-transform flex items-center justify-center"
            title="Refresh backend status"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
            </svg>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'usecases' && <UseCaseLanding onSelectUseCase={handleSelectUseCase} />}
        {activeTab === 'image'    && <ImageStudio   apiKey="" />}
        {activeTab === 'video'    && <VideoStudio   apiKey="" />}
        {activeTab === 'lipsync'  && <LipSyncStudio apiKey="" />}
        {activeTab === 'cinema'   && <CinemaStudio  apiKey="" />}
        {UseCaseComponent && <UseCaseComponent onBack={handleBackToUseCases} />}
      </div>
    </div>
  );
}
