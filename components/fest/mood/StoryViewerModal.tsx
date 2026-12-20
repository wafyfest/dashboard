'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Flame, Sparkles, Share2 } from 'lucide-react';
import { CollegeStoryGroup, CollegeStoryItem, formatRelativeTime } from '@/lib/festMoodUtils';
import { StudentAvatar } from './StudentAvatar';
import { BadgePills } from './BadgePills';
import { dispatchCheerBurst } from '@/components/CheerCanvasOverlay';

interface StoryViewerModalProps {
  groups: CollegeStoryGroup[];
  initialGroupIndex: number;
  onClose: () => void;
  onReactionIncrement?: (storyId: string, type: 'fire' | 'clap') => void;
  onShareStory?: (story: CollegeStoryItem) => void;
  onStoryView?: (storyId: string) => void;
}

const STORY_DURATION_MS = 5000;

export function StoryViewerModal({
  groups,
  initialGroupIndex,
  onClose,
  onReactionIncrement,
  onShareStory,
  onStoryView,
}: StoryViewerModalProps) {
  const activeGroups = groups.filter((g) => g.stories.length > 0);
  const safeInitialGroup = Math.min(
    Math.max(0, initialGroupIndex),
    Math.max(0, activeGroups.length - 1)
  );

  const [groupIdx, setGroupIdx] = useState(safeInitialGroup);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [burstEmoji, setBurstEmoji] = useState<string | null>(null);

  const currentGroup = activeGroups[groupIdx];
  const currentStory = currentGroup?.stories[storyIdx];

  const goNext = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }
    if (storyIdx < currentGroup.stories.length - 1) {
      setStoryIdx((s) => s + 1);
      setProgress(0);
    } else if (groupIdx < activeGroups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [currentGroup, storyIdx, groupIdx, activeGroups.length, onClose]);

  const goPrev = useCallback(() => {
    if (storyIdx > 0) {
      setStoryIdx((s) => s - 1);
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = activeGroups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
    }
  }, [storyIdx, groupIdx, activeGroups]);

  useEffect(() => {
    if (paused || !currentStory) return;
    const intervalMs = 50;
    const step = (intervalMs / STORY_DURATION_MS) * 100;
    const id = setInterval(() => {
      setProgress((prev) => Math.min(100, prev + step));
    }, intervalMs);
    return () => clearInterval(id);
  }, [paused, currentStory]);

  useEffect(() => {
    if (progress >= 100) {
      goNext();
    }
  }, [progress, goNext]);

  useEffect(() => {
    if (currentStory?.id && onStoryView) {
      onStoryView(currentStory.id);
    }
  }, [currentStory?.id, onStoryView]);

  // Preload the next story's image_url while watching the current slide
  useEffect(() => {
    if (!currentGroup) return;
    let nextStory = currentGroup.stories[storyIdx + 1];
    if (!nextStory && groupIdx + 1 < activeGroups.length) {
      nextStory = activeGroups[groupIdx + 1]?.stories[0];
    }
    if (nextStory?.media_type === 'image' && nextStory.image_url) {
      const preload = new Image();
      preload.src = nextStory.image_url;
    }
  }, [currentGroup, storyIdx, groupIdx, activeGroups]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, goNext, goPrev]);

  if (!currentGroup || !currentStory) return null;

  const handleReact = async (
    type: 'fire' | 'clap',
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    setBurstEmoji(type === 'fire' ? '🔥' : '👏');
    dispatchCheerBurst(e.clientX, e.clientY, 'cheer');
    setTimeout(() => setBurstEmoji(null), 650);
    onReactionIncrement?.(currentStory.id, type);

    try {
      await fetch('/api/stories/react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyId: currentStory.id, type }),
      });
    } catch {
      // Optimistic reaction already shown
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-label="College Story Viewer"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full h-full sm:h-[88vh] sm:max-w-[420px] sm:rounded-3xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl flex flex-col"
        onMouseDown={() => setPaused(true)}
        onMouseUp={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
      >
        {/* Top Segmented Progress Bars */}
        <div className="absolute top-3 left-3 right-3 z-30 flex gap-1.5">
          {currentGroup.stories.map((st, idx) => {
            const widthPct =
              idx < storyIdx ? 100 : idx === storyIdx ? progress : 0;
            return (
              <div
                key={st.id}
                className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden"
              >
                <div
                  className="h-full bg-white transition-[width] duration-75"
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            );
          })}
        </div>

        {/* Header: Student Attribution + College Aff No */}
        <div className="absolute top-7 left-3 right-3 z-30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <StudentAvatar
              cicno={currentStory.cicno}
              studentName={currentStory.student_name}
              affNo={currentStory.aff_no}
              driveFileId={currentStory.drive_file_id}
              sizeClass="w-9 h-9 text-xs"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-white truncate">
                  {currentStory.student_name}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/30 text-[10px] font-bold text-amber-300">
                  AFF-{currentStory.aff_no}
                </span>
                <BadgePills badges={currentStory.badges} compact />
              </div>
              <p className="text-[11px] text-white/70 truncate">
                {currentStory.college_name} • {formatRelativeTime(currentStory.created_at)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close story viewer"
            className="p-2 rounded-full bg-black/40 text-white hover:bg-black/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Story Canvas (Image or Text Hype Card) */}
        <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-black">
          {currentStory.media_type === 'image' && currentStory.image_url ? (
            <img
              src={currentStory.image_url}
              alt={currentStory.caption_or_text || 'Campus story'}
              className="w-full h-full max-w-full max-h-full object-contain"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center p-8 text-center"
              style={{
                background:
                  currentStory.bg_gradient ||
                  'linear-gradient(135deg, #FF512F 0%, #F09819 100%)',
              }}
            >
              <p className="font-display font-bold text-2xl sm:text-3xl text-white leading-snug drop-shadow-md">
                {currentStory.caption_or_text}
              </p>
            </div>
          )}

          {/* Optional Bottom Caption on Image Stories */}
          {currentStory.media_type === 'image' && currentStory.caption_or_text && (
            <div className="absolute bottom-20 left-4 right-4 z-20 rounded-2xl bg-black/55 backdrop-blur-md px-4 py-2.5 text-xs sm:text-sm text-white text-center">
              {currentStory.caption_or_text}
            </div>
          )}

          {/* Tap Left / Right Navigation Zones */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous story"
            className="absolute inset-y-16 left-0 w-1/3 z-20 cursor-pointer focus:outline-none"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="Next story"
            className="absolute inset-y-16 right-0 w-1/3 z-20 cursor-pointer focus:outline-none"
          />

          {/* Floating Emoji Burst */}
          {burstEmoji && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center animate-ping">
              <span className="text-6xl">{burstEmoji}</span>
            </div>
          )}
        </div>

        {/* Bottom Reactions Bar */}
        <div className="relative z-30 px-4 py-3.5 bg-gradient-to-t from-black/90 via-black/70 to-transparent flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => handleReact('fire', e)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full bg-white/15 hover:bg-amber-500/35 border border-white/20 text-xs font-bold text-white transition-all active:scale-95 cursor-pointer"
            >
              <Flame className="w-4 h-4 text-amber-400" />
              <span>{currentStory.reactions_fire}</span>
            </button>

            <button
              type="button"
              onClick={(e) => handleReact('clap', e)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full bg-white/15 hover:bg-emerald-500/35 border border-white/20 text-xs font-bold text-white transition-all active:scale-95 cursor-pointer"
            >
              <span>👏</span>
              <span>{currentStory.reactions_clap}</span>
            </button>
          </div>

          {onShareStory ? (
            <button
              type="button"
              onClick={() => {
                setPaused(true);
                onShareStory(currentStory);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Share Card</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 text-[11px] text-white/60">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>24h Fest Story</span>
            </div>
          )}
        </div>
      </motion.div>

      {/* Desktop Side Arrows */}
      <button
        type="button"
        onClick={goPrev}
        aria-label="Previous"
        className="hidden sm:flex fixed left-6 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={goNext}
        aria-label="Next"
        className="hidden sm:flex fixed right-6 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}
