import React from 'react';
import { createClient } from '@supabase/supabase-js';
import type { College, LeaderboardEntry } from '@/lib/types/fest';
import { HomeClient } from '@/components/fest/sunlit/HomeClient';

<<<<<<< HEAD
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { SunlitAtmosphereOverlay, OrganicStalksFrame } from '@/components/fest/sunlit/SunlitArtwork';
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

export default function HomePage() {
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
            {/* Sunbeams + Tactile Matte-Grain Art-Paper Overlay */}
            <SunlitAtmosphereOverlay />

            {/* Swaying Crimson-to-Gold Botanical Stalks & Green Vines */}
            <OrganicStalksFrame />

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
              <LiveHorizonBoard externalCategoryFilter={selectedCategory} />
              <section id="fan-cup" className="relative py-10 px-4 sm:px-6 max-w-5xl mx-auto">
                <FanCupLeaderboard variant="sunlit" />
              </section>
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
=======
export const revalidate = 60;

async function getInitialStandings(): Promise<LeaderboardEntry[]> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    const supabaseKey =
      serviceRoleKey && serviceRoleKey !== 'your-service-role-key'
        ? serviceRoleKey
        : publicKey;

    if (!supabaseUrl || !supabaseKey) return [];

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const rpcRes = await supabase.rpc('get_fest_leaderboard');
    let rows = !rpcRes.error && Array.isArray(rpcRes.data) ? rpcRes.data : null;

    if (!rows || rows.length === 0) {
      const viewRes = await supabase
        .from('fest_leaderboard')
        .select('*')
        .order('rank', { ascending: true })
        .limit(3);
      if (!viewRes.error && Array.isArray(viewRes.data)) {
        rows = viewRes.data;
      }
    }

    if (!rows) return [];

    return rows.slice(0, 3).map((row: Record<string, unknown>) => ({
      rank: Number(row.rank),
      college: {
        id: (row.college_id as string) || `col-${row.affl_no}`,
        affl_no: Number(row.affl_no),
        affiliation_no: String(row.affl_no),
        name: (row.college_name as string) || '',
        short_name: (row.college_short_name as string) || '',
        code: (row.college_short_name as string) || '',
        type: ((row.college_type as string) || 'wafy') as College['type'],
        place: (row.place as string) || (row.college_place as string) || undefined,
        st_foundation: 0,
        st_thamheediya: 0,
        st_aliya: 0,
        manual_lock_override: false,
      } as College,
      points: Number(row.points) || 0,
      gold: Number(row.gold) || 0,
      silver: Number(row.silver) || 0,
      bronze: Number(row.bronze) || 0,
      total_medals: Number(row.total_medals) || 0,
    }));
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const initialStandings = await getInitialStandings();
  return <HomeClient initialStandings={initialStandings} />;
>>>>>>> 8fbb7b9961d45acb34414e24a22e796f2aa48bbf
}
