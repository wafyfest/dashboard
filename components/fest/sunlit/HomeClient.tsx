'use client';

import React, { useEffect, useLayoutEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Zap } from 'lucide-react';
import type { PointTableMode } from '@/lib/utils/championshipStandings';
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

import type { LeaderboardEntry } from '@/lib/types/fest';
interface HomeClientProps {
  initialStandings?: LeaderboardEntry[];
  isPointTableLocked?: boolean;
  pointTableMode?: PointTableMode;
  initialClouds?: CategoryCloud[];
  totalEventsCount?: number;
}

export function HomeClient({
  initialStandings = [],
  isPointTableLocked = false,
  pointTableMode = 'percentage',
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

      {/* Floating Rounded Festgram / Fest Mood Icon (Bottom-Left, Animated Pulse & Glow) */}
      <Link
        href="/fest-mood"
        aria-label="Open Festgram"
        title="Festgram • Live Mood"
        className="fixed bottom-5 left-5 sm:bottom-6 sm:left-6 z-40 group inline-flex items-center justify-center w-14 h-14 rounded-full text-[#FFFDF5] border-2 border-[#FFF8E7] shadow-[0_12px_32px_rgba(5,150,105,0.45)] hover:scale-110 active:scale-95 transition-all duration-300"
        style={{
          background: 'linear-gradient(135deg, #059669 0%, #10B981 55%, #F59E0B 100%)',
          animation: 'sunlit-float 3.2s ease-in-out infinite',
        }}
      >
        <span className="pointer-events-none absolute -inset-1 rounded-full bg-emerald-400/35 animate-ping" />
        <Zap className="relative w-6 h-6 fill-[#FFFDF5] text-[#FFFDF5] drop-shadow-sm group-hover:rotate-12 transition-transform" />
        <span className="pointer-events-none hidden sm:block absolute left-full ml-3 px-3 py-1 rounded-full bg-[#FFF8E7]/95 border border-emerald-500/40 text-[#2D1B06] text-[11px] font-body font-extrabold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shadow-md">
          Festgram Live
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
        <LiveHorizonBoard
          initialStandings={initialStandings}
          isPointTableLocked={isPointTableLocked}
          pointTableMode={pointTableMode}
        />
        <CampusMapSection />
        <PhotoGalleryShowcase />
      </main>

      {/* Interactive "Make a Wish / Leave a Prayer" Wind Canvas & Footer */}
      <WishWindFooter />
    </div>
  );
}
