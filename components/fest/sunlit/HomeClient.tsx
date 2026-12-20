'use client';

import React, { useEffect, useLayoutEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Zap } from 'lucide-react';
import type { LeaderboardEntry } from '@/lib/types/fest';
import type { CategoryCloud } from '@/components/fest/sunlit/festData';
import { SunlitAtmosphereOverlay, OrganicStalksFrame } from '@/components/fest/sunlit/SunlitArtwork';
import { SunlitWatercolorBackdrop } from '@/components/fest/sunlit/SunlitWatercolorBackdrop';
import { AppuppanTaadiField } from '@/components/fest/sunlit/AppuppanTaadiField';
import { ScrollSeedIndicator } from '@/components/fest/sunlit/ScrollSeedIndicator';
import { GentleAscentPreloader } from '@/components/fest/sunlit/GentleAscentPreloader';
import { FloatingPillNav } from '@/components/fest/sunlit/FloatingPillNav';
import { HeroWindStage } from '@/components/fest/sunlit/HeroWindStage';
import { PhilosophyStream } from '@/components/fest/sunlit/PhilosophyStream';
import { FestKeyNumbers } from '@/components/fest/sunlit/FestKeyNumbers';
import { FestExpoSection } from '@/components/fest/sunlit/FestExpoSection';
import { SeedCloudCategories } from '@/components/fest/sunlit/SeedCloudCategories';
import { LiveHorizonBoard } from '@/components/fest/sunlit/LiveHorizonBoard';
import { PhotoGalleryShowcase } from '@/components/fest/sunlit/PhotoGalleryShowcase';
import { WishWindFooter } from '@/components/fest/sunlit/WishWindFooter';
import { SunlitArcadeLauncher } from '@/components/fest/sunlit/SunlitArcadeLauncher';

const CampusMapSection = dynamic(
  () => import('@/components/fest/sunlit/CampusMapSection').then((m) => m.CampusMapSection),
  { ssr: false }
);

interface HomeClientProps {
  initialStandings?: LeaderboardEntry[];
  initialClouds?: CategoryCloud[];
  totalEventsCount?: number;
}

export function HomeClient({
  initialStandings = [],
  initialClouds = [],
  totalEventsCount = 0,
}: HomeClientProps) {
  const [preloaderDone, setPreloaderDone] = useState(false);

  // Synchronously reveal hero before paint on repeat visits so it never stays hidden after reload
  useLayoutEffect(() => {
    try {
      const seen =
        document.documentElement.dataset.preloaderSeen === '1' ||
        sessionStorage.getItem('wsf_preloader_seen') === '1' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (seen) {
        setPreloaderDone(true);
      }
    } catch {
      setPreloaderDone(true);
    }
  }, []);

  // Safety net: ensure preloaderDone is always resolved even if WebGL or timers stall
  useEffect(() => {
    if (preloaderDone) return;
    const safetyTimer = setTimeout(() => {
      setPreloaderDone(true);
    }, 4500);
    return () => clearTimeout(safetyTimer);
  }, [preloaderDone]);

  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-hidden font-body text-[#2D1B06] selection:bg-[#E62E2D] selection:text-[#FFFDF5]"
      style={{
        background:
          'linear-gradient(180deg, #FFD23F 0%, #FFB800 28%, #FFA200 58%, #FF9500 78%, #F3E2A9 100%)',
      }}
    >
      {/* Sunlit-Amber Watercolor Panorama Backdrop */}
      <SunlitWatercolorBackdrop />

      {/* Sunbeams + Tactile Matte-Grain Art-Paper Overlay */}
      <SunlitAtmosphereOverlay />

      {/* Swaying Crimson-to-Gold Botanical Stalks & Green Vines */}
      <OrganicStalksFrame />

      {/* Appuppan Taadi Seeds Popping from Plant & Flowing Across Homepage (after preloader) */}
      {preloaderDone && <AppuppanTaadiField />}

      {/* Custom Falling Appuppan Taadi Scrollbar (after preloader) */}
      {preloaderDone && <ScrollSeedIndicator />}

      {/* Signature Opening Entrance ("The Gentle Ascent") */}
      <GentleAscentPreloader onComplete={() => setPreloaderDone(true)} />

      {/* Top Minimal Glassmorphic Warm-Cream Pill Navigation */}
      <FloatingPillNav />

      {/* Floating Rounded Fest Mood Icon (Bottom-Left) */}
      <Link
        href="/fest-mood"
        aria-label="Open Fest Mood"
        title="Fest Mood"
        className="fixed bottom-5 left-5 sm:bottom-6 sm:left-6 z-40 group inline-flex items-center justify-center w-12 h-12 rounded-full text-[#FFFDF5] border-2 border-[#FFF8E7]/90 shadow-[0_10px_28px_rgba(230,46,45,0.38)] hover:scale-105 hover:shadow-[0_14px_34px_rgba(230,46,45,0.5)] transition-all duration-300"
        style={{
          background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 55%, #FFB800 100%)',
        }}
      >
        <Zap className="w-5 h-5 fill-[#FFFDF5] text-[#FFFDF5] drop-shadow-sm" />
        <span className="pointer-events-none hidden sm:block absolute left-full ml-2.5 px-3 py-1 rounded-full bg-[#FFF8E7]/95 border border-[#F59E0B]/40 text-[#2D1B06] text-[11px] font-body font-bold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shadow-md">
          Fest Mood
        </span>
      </Link>

      {/* Floating Sunlit Fest Arcade Launcher & Modal */}
      <SunlitArcadeLauncher />

      {/* Unbroken Sunlit Vertical Wind-Stream */}
      <main className="relative z-10 flex-1">
        <HeroWindStage ready={preloaderDone} />
        <PhilosophyStream />
        <FestKeyNumbers />
        <FestExpoSection />
        <SeedCloudCategories initialClouds={initialClouds} totalEventsCount={totalEventsCount} />
        <LiveHorizonBoard initialStandings={initialStandings} />
        <CampusMapSection />
        <PhotoGalleryShowcase />
      </main>

      {/* Interactive "Make a Wish / Leave a Prayer" Wind Canvas & Footer */}
      <WishWindFooter />
    </div>
  );
}
