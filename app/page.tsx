'use client';

import React from 'react';
import { CinemaNav } from '@/components/fest/cinema/CinemaNav';
import { ScrollMovieStage } from '@/components/fest/cinema/ScrollMovieStage';

export default function HomePage() {
  return (
    <div className="relative min-h-screen bg-[#091815] overflow-x-clip selection:bg-[#FFE17D] selection:text-[#172F2E]">
      <CinemaNav />
      <main>
        <ScrollMovieStage />
      </main>
    </div>
  );
}
