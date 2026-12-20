'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, MapPin, ArrowUpRight } from 'lucide-react';
import { CATEGORY_CLOUDS, CategoryCloud } from './festData';

interface SeedCloudCategoriesProps {
  onSelectCategory?: (categoryTitle: string) => void;
  initialClouds?: CategoryCloud[];
  totalEventsCount?: number;
}

export function SeedCloudCategories({
  onSelectCategory,
  initialClouds = [],
  totalEventsCount = 0,
}: SeedCloudCategoriesProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const clouds = initialClouds.length > 0 ? initialClouds : CATEGORY_CLOUDS;
  const totalEvents = totalEventsCount > 0
    ? totalEventsCount
    : clouds.reduce((sum, c) => sum + c.eventCount, 0);

  return (
    <section
      id="competitions"
      className="relative scroll-mt-24 pt-10 sm:pt-14 pb-20 sm:pb-24 px-4 sm:px-6 overflow-hidden"
    >
      <div className="max-w-6xl mx-auto relative">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-14 sm:mb-20">
          <span className="inline-block px-3.5 py-1 rounded-full bg-[#FFF8E7]/70 backdrop-blur-sm border border-[#E62E2D]/25 text-[11px] font-body font-bold uppercase tracking-widest text-[#B91C1C] mb-3">
            Four Wings of Artistry
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-5xl text-[#2D1B06]">
            Where Talent Takes Flight
          </h2>
          <p className="mt-3 font-body text-sm sm:text-base text-[#4A2C0A]/90">
            {totalEvents} curated events drifting across four divisions. Hover or tap any cloud to catch its breeze and explore stages.
          </p>
        </div>

        {/* Organic Tethered SVG Tendrils behind clouds */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1100 320"
          fill="none"
          className="pointer-events-none hidden lg:block absolute top-44 left-0 w-full h-72 z-0 opacity-65"
        >
          <path
            d="M140 240 C260 110, 350 260, 440 140 C540 20, 640 240, 740 130 C840 30, 930 200, 990 120"
            stroke="#569E26"
            strokeWidth="2.4"
            strokeDasharray="6 6"
            strokeLinecap="round"
          />
        </svg>

        {/* 4 Floating Organic Seed Clouds */}
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-5 items-start">
          {clouds.map((cloud: CategoryCloud, idx: number) => {
            const isHovered = hoveredId === cloud.id;
            const verticalOffset = idx % 2 === 1 ? 'lg:mt-10' : '';

            return (
              <motion.div
                key={cloud.id}
                animate={{
                  y: isHovered ? -14 : [0, -7, 0],
                  rotate: isHovered ? 0 : [idx % 2 === 0 ? -0.8 : 0.8, idx % 2 === 0 ? 0.8 : -0.8, idx % 2 === 0 ? -0.8 : 0.8],
                }}
                transition={
                  isHovered
                    ? { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                    : { duration: 6 + idx * 0.9, repeat: Infinity, ease: 'easeInOut' }
                }
                onMouseEnter={() => setHoveredId(cloud.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => setHoveredId((prev) => (prev === cloud.id ? null : cloud.id))}
                className={`${verticalOffset} relative cursor-pointer`}
              >
                <div
                  className="rounded-[2rem_2.75rem_2.25rem_2.75rem] overflow-hidden relative px-6 py-7 sm:px-7 sm:py-8 bg-[#FFF8E7]/78 backdrop-blur-md border border-[#FFFDF5]/90 shadow-[0_18px_40px_rgba(146,64,14,0.11)] hover:shadow-[0_26px_55px_rgba(230,46,45,0.16)] transition-all duration-500"
                >
                  {/* Event count capsule */}
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFB800]/25 text-[11px] font-body font-bold text-[#6E4110]">
                      <Sparkles className="w-3 h-3 text-[#E62E2D]" />
                      {cloud.eventCount} Events
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#569E26] ring-4 ring-[#569E26]/20" />
                  </div>

                  <h3 className="font-display font-bold text-2xl text-[#2D1B06] leading-snug">
                    {cloud.title}
                  </h3>
                  <p className="font-malayalam text-xs font-semibold text-[#8A4B08] mt-1">
                    {cloud.malayalam}
                  </p>
                  <p className="font-body text-xs sm:text-sm text-[#4A2C0A]/90 mt-2.5 leading-relaxed">
                    {cloud.description}
                  </p>

                  {/* Expanded Breeze Details */}
                  <div
                    className={`overflow-hidden transition-all duration-500 ease-out ${
                      isHovered ? 'max-h-72 opacity-100 mt-4 pt-4 border-t border-[#F59E0B]/25' : 'max-h-0 opacity-0'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-body font-bold text-[#3F7D18] mb-2">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{cloud.stageNames.join(' • ')}</span>
                    </div>
                    <ul className="space-y-1 mb-3">
                      {cloud.featuredEvents.map((ev) => (
                        <li
                          key={ev}
                          className="text-xs font-body text-[#3D2409] flex items-center gap-1.5"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#E62E2D]" />
                          {ev}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCategory?.(cloud.title);
                        document.querySelector('#scoreboard')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1 text-xs font-body font-bold text-[#E62E2D] hover:underline"
                    >
                      <span>Filter live results</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
