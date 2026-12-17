'use client';

import React, { useEffect, useState } from 'react';
import { Gamepad2, Layers, Wind, X } from 'lucide-react';
import { CatchSeedsGame } from './CatchSeedsGame';
import { SeedMemoryGame } from './SeedMemoryGame';

type ArcadeTab = 'catch' | 'memory';

const TABS: { id: ArcadeTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'catch', label: 'Catch Seeds', icon: Wind },
  { id: 'memory', label: 'Pod Match', icon: Layers },
];

export function SunlitArcadeLauncher() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ArcadeTab>('catch');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <>
      {/* Compact Floating Arcade Launcher (Bottom-Right, matching Fest Mood style) */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open Sunlit Fest Arcade"
        title="Play & Explore"
        className="fixed bottom-5 right-5 sm:bottom-6 sm:right-16 z-40 group inline-flex items-center justify-center w-12 h-12 rounded-full text-[#FFFDF5] border-2 border-[#FFF8E7]/90 shadow-[0_10px_28px_rgba(230,46,45,0.38)] hover:scale-105 hover:shadow-[0_14px_34px_rgba(230,46,45,0.5)] transition-all duration-300 cursor-pointer"
        style={{
          background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 55%, #FFB800 100%)',
        }}
      >
        <Gamepad2 className="w-5 h-5 text-[#FFFDF5] drop-shadow-sm" />
        <span className="pointer-events-none hidden sm:block absolute right-full mr-2.5 px-3 py-1 rounded-full bg-[#FFF8E7]/95 border border-[#F59E0B]/40 text-[#2D1B06] text-[11px] font-body font-bold whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shadow-md">
          Play &amp; Explore
        </span>
      </button>

      {/* Modal Overlay */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sunlit-arcade-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#2D1B06]/60 animate-in fade-in duration-150"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-[2rem] bg-[#FFF8E7] border-2 border-[#FFFDF5] shadow-[0_28px_70px_rgba(45,27,6,0.35)] p-4 sm:p-6 text-[#2D1B06]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#569E26]/15 border border-[#569E26]/30 text-[10px] font-body font-bold uppercase tracking-widest text-[#3F7D18]">
                  WSF Sunlit Arcade
                </span>
                <h3
                  id="sunlit-arcade-title"
                  className="mt-1 font-display font-bold text-xl sm:text-2xl text-[#2D1B06]"
                >
                  Play with the Breeze
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Sunlit Fest Arcade"
                className="p-2 rounded-full bg-[#2D1B06]/5 hover:bg-[#E62E2D]/15 text-[#4A2C0A] hover:text-[#E62E2D] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Game Switcher Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#9A5B13]/10 border border-[#D97706]/20 mb-4">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs sm:text-sm font-body font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#FFFDF5] text-[#2D1B06] shadow-sm border border-[#F59E0B]/30'
                        : 'text-[#6E4110] hover:text-[#2D1B06] hover:bg-[#FFFDF5]/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Mini-Game */}
            <div>
              {activeTab === 'catch' && <CatchSeedsGame />}
              {activeTab === 'memory' && <SeedMemoryGame />}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
