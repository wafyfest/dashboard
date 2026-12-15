'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { FestMoodHub } from '@/components/fest/mood/FestMoodHub';

export default function FestMoodPage() {
  const router = useRouter();
  return <FestMoodHub active onExitFestMood={() => router.push('/')} />;
}
