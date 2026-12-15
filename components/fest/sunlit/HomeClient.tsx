'use client';

import React, { useLayoutEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import type { LeaderboardEntry } from '@/lib/types/fest';
import { SunlitAtmosphereOverlay, OrganicStalksFrame } from '@/components/fest/sunlit/SunlitArtwork';
import { SunlitWatercolorBackdrop } from '@/components/fest/sunlit/SunlitWatercolorBackdrop';
import { AppuppanTaadiField } from '@/components/fest/sunlit/AppuppanTaadiField';
import { ScrollSeedIndicator } from '@/components/fest/sunlit/ScrollSeedIndicator';
import { GentleAscentPreloader } from '@/components/fest/sunlit/GentleAscentPreloader';
import { FloatingPillNav } from '@/components/fest/sunlit/FloatingPillNav';
import { HeroWindStage } from '@/components/fest/sunlit/HeroWindStage';
import { PhilosophyStream } from '@/components/fest/sunlit/PhilosophyStream';
import { SeedCloudCategories } from '@/components/fest/sunlit/SeedCloudCategories';
import { LiveHorizonBoard } from '@/components/fest/sunlit/LiveHorizonBoard';
import { PhotoGalleryShowcase } from '@/components/fest/sunlit/PhotoGalleryShowcase';
import { WishWindFooter } from '@/components/fest/sunlit/WishWindFooter';

const CampusMapSection = dynamic(
  () => import('@/components/fest/sunlit/CampusMapSection').then((m) => m.CampusMapSection),
  { ssr: false }
);

interface HomeClientProps {
  initialStandings?: LeaderboardEntry[];
}

export function HomeClient({ initialStandings = [] }: HomeClientProps) {
  const [preloaderDone, setPreloaderDone] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');

  // Synchronously reveal hero before paint on repeat visits so it never stays hidden after reload
  useLayoutEffect(() => {
    const seen =
      document.documentElement.dataset.preloaderSeen === '1' ||
      sessionStorage.getItem('wsf_preloader_seen') === '1' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (seen) {
      setPreloaderDone(true);
    }
  }, []);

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

      {/* Unbroken Sunlit Vertical Wind-Stream */}
      <main className="relative z-10 flex-1">
        <HeroWindStage ready={preloaderDone} />
        <PhilosophyStream />
        <SeedCloudCategories onSelectCategory={setSelectedCategory} />
        <LiveHorizonBoard
          externalCategoryFilter={selectedCategory}
          initialStandings={initialStandings}
        />
        <CampusMapSection />
        <PhotoGalleryShowcase />
      </main>

      {/* Interactive "Make a Wish / Leave a Prayer" Wind Canvas & Footer */}
      <WishWindFooter />
    </div>
  );
}
