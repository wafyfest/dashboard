'use client';

import React from 'react';
import { Compass, Palette, HeartHandshake, Sparkles } from 'lucide-react';

export function FestExpoSection() {
  return (
    <section
      id="expo"
      aria-labelledby="fest-expo-heading"
      className="relative scroll-mt-24 py-5 sm:py-6 px-4 sm:px-6"
    >
      <div className="max-w-6xl mx-auto">
        <div className="rounded-[2.25rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-10 shadow-[0_18px_48px_rgba(146,64,14,0.10)] space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#569E26]/15 border border-[#569E26]/30 text-[11px] font-body font-bold uppercase tracking-widest text-[#3F7D18]">
                <Sparkles className="w-3.5 h-3.5 text-[#E62E2D]" />
                Beyond the Stage
              </span>
              <h2
                id="fest-expo-heading"
                className="font-display font-bold text-3xl sm:text-4xl text-[#2D1B06] leading-tight"
              >
                Special Highlight Events
              </h2>
            </div>
            <p className="font-body text-xs sm:text-sm text-[#4A2C0A]/90 max-w-md">
              Three parallel experiences running alongside the 14th State Wafy Arts Fest—uniting exhibitions, live artistry, and value-driven campus dialogue.
            </p>
          </div>

          {/* 3 Highlight Event Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {/* 1. Expo */}
            <div className="rounded-[1.5rem] bg-[#FFFDF5]/90 border border-[#F59E0B]/30 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-2 text-xs font-body font-bold uppercase tracking-wider text-[#B45309] mb-2">
                  <Compass className="w-4 h-4 text-[#D97706]" />
                  01 • Highlight Event
                </span>
                <h3 className="font-display font-bold text-2xl text-[#2D1B06]">
                  Expo
                </h3>
                <p className="mt-1.5 font-body text-xs text-[#5C3811] leading-relaxed">
                  Exclusive showcase for Foundation students—curated campus pavilions, literary displays, and creative exhibits open throughout the fest.
                </p>
              </div>
            </div>

            {/* 2. Live Art */}
            <div className="rounded-[1.5rem] bg-[#FFFDF5]/90 border border-[#569E26]/25 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-2 text-xs font-body font-bold uppercase tracking-wider text-[#3F7D18] mb-2">
                  <Palette className="w-4 h-4" />
                  02 • Students &amp; Alumni
                </span>
                <h3 className="font-display font-bold text-2xl text-[#2D1B06]">
                  Live Art
                </h3>
                <p className="mt-1.5 font-body text-xs text-[#5C3811] leading-relaxed">
                  Live canvas, calligraphy, and visual storytelling creations across generations.
                </p>
              </div>
            </div>

            {/* 3. Campaign Setting */}
            <div className="rounded-[1.5rem] bg-[#FFFDF5]/90 border border-[#E62E2D]/20 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-2 text-xs font-body font-bold uppercase tracking-wider text-[#E62E2D] mb-2">
                  <HeartHandshake className="w-4 h-4" />
                  03 • Vibe in Values
                </span>
                <h3 className="font-display font-bold text-2xl text-[#2D1B06]">
                  Campaign Setting
                </h3>
                <p className="mt-1.5 font-body text-xs text-[#5C3811] leading-relaxed">
                  Interactive thematic installations celebrating ethics, harmony, and purpose.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
