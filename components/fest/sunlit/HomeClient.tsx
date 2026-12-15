'use client';

import React, { useLayoutEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import { Zap } from 'lucide-react';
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
import { FestMoodHub } from '@/components/fest/mood/FestMoodHub';
import { LiveStageStrip } from '@/components/fest/mood/LiveStageStrip';
import { FanCupLeaderboard } from '@/components/FanCupLeaderboard';
import { dispatchCheerBurst } from '@/components/CheerCanvasOverlay';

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
  const [festMoodActive, setFestMoodActive] = useState(false);

  const toggleFestMood = () => {
    setFestMoodActive((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => dispatchCheerBurst(undefined, undefined, 'confetti'), 320);
      }
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
    <div style={{ perspective: '1400px' }} className="min-h-screen bg-[#FAFAFA] overflow-x-hidden">
      <AnimatePresence mode="wait">
        {!festMoodActive ? (
          <motion.div
            key="official-site"
            initial={{ opacity: 0, rotateY: -12, scale: 0.98 }}
            animate={{ opacity: 1, rotateY: 0, scale: 1 }}
            exit={{ opacity: 0, rotateY: 12, scale: 0.96 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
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
            <FloatingPillNav onOpenFestMood={toggleFestMood} />

            {/* Unbroken Sunlit Vertical Wind-Stream */}
            <main className="relative z-10 flex-1">
              <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-24 -mb-14 relative z-20">
                <LiveStageStrip variant="sunlit" />
              </div>
              <HeroWindStage ready={preloaderDone} />
              <PhilosophyStream />
              <SeedCloudCategories onSelectCategory={setSelectedCategory} />
              <LiveHorizonBoard
                externalCategoryFilter={selectedCategory}
                initialStandings={initialStandings}
              />
              <section id="fan-cup" className="relative py-10 px-4 sm:px-6 max-w-5xl mx-auto">
                <FanCupLeaderboard variant="sunlit" />
              </section>
              <CampusMapSection />
              <PhotoGalleryShowcase />
            </main>

            {/* Floating Bottom-Right "⚡ Fest Mood" Quick-Launch Pill */}
            <button
              type="button"
              onClick={toggleFestMood}
              className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-neutral-950/90 hover:bg-neutral-900 text-white font-body font-extrabold text-xs sm:text-sm border border-amber-400/50 shadow-[0_12px_32px_rgba(0,0,0,0.35)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span>⚡ Fest Mood</span>
            </button>

            {/* Interactive "Make a Wish / Leave a Prayer" Wind Canvas & Footer */}
            <WishWindFooter />
          </motion.div>
        ) : (
          <motion.div
            key="fest-mood-hub"
            initial={{ opacity: 0, rotateY: 14, scale: 0.96 }}
            animate={{ opacity: 1, rotateY: 0, scale: 1 }}
            exit={{ opacity: 0, rotateY: -14, scale: 0.98 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <FestMoodHub active={festMoodActive} onExitFestMood={toggleFestMood} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
