import React from 'react';
import Image from 'next/image';
import { AppuppanTaadiSeedSVG } from '@/components/fest/sunlit/SunlitArtwork';

interface UnifiedLoaderProps {
  variant?: 'sunlit' | 'portal';
  label?: string;
}

/**
 * Lightweight, zero-WebGL unified route loading screen.
 * - `sunlit`: Warm amber-gold backdrop for public fest pages (`/`, `/gallery`, `/privacy`).
 * - `portal`: Theme-aware surface (`--bg-page`) for dashboard & auth routes, respecting dark mode.
 */
export function UnifiedLoader({ variant = 'sunlit', label }: UnifiedLoaderProps) {
  if (variant === 'portal') {
    return (
      <div className="fixed inset-0 z-[9999] bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col items-center justify-center overflow-hidden select-none transition-colors">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-[#E62E2D] to-amber-500 animate-pulse" />

        <div className="flex flex-col items-center gap-4 px-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm flex items-center justify-center">
            <Image
              src="/images/fest-emblem.png"
              alt="14th State Wafy Wafiyya Arts Fest"
              width={40}
              height={40}
              className="w-10 h-10 object-contain animate-pulse"
            />
          </div>

          <div className="space-y-1">
            <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {label || 'Loading Portal...'}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              14th State Wafy Wafiyya Arts Fest
            </p>
          </div>

          <div className="w-32 h-1 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-amber-500 to-[#E62E2D] rounded-full animate-indeterminate" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background:
          'linear-gradient(155deg, #FFD23F 0%, #FFB800 45%, #FF8A00 100%)',
      }}
    >
      {/* Soft morning sunbeam halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-[480px] h-[480px] rounded-full blur-3xl opacity-60"
        style={{
          background:
            'radial-gradient(circle, rgba(255,250,220,0.9) 0%, transparent 70%)',
        }}
      />

      {/* Center Luminous Appuppan Taadi Emblem */}
      <div className="relative z-10 flex flex-col items-center gap-4">
        <div className="w-24 h-24 rounded-full bg-[#FFF8E7]/70 backdrop-blur-md border border-[#FFFDF5]/80 shadow-[0_14px_45px_rgba(180,90,10,0.22)] flex items-center justify-center animate-gentle-sway">
          <AppuppanTaadiSeedSVG
            className="w-14 h-16 drop-shadow-[0_0_14px_rgba(255,253,240,0.95)]"
            glow
            idSuffix="route-loading"
          />
        </div>

        <div className="text-center">
          <p className="font-malayalam text-sm font-semibold text-[#3D2409]/85 tracking-wide">
            ഇസ്ലാം: ലളിതം സുന്ദരം
          </p>
          <p className="font-display italic text-lg text-[#3D2409]/75">
            14th State Wafy Wafiyya Arts Fest
          </p>
        </div>
      </div>

      {/* Sunlit Warm-Cream Floating Status */}
      <div className="absolute bottom-8 z-20 flex flex-col items-center gap-2.5 pointer-events-none">
        <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FFF8E7]/80 backdrop-blur-md border border-[#F59E0B]/30 text-[11px] font-body text-[#3D2409] font-semibold shadow-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E62E2D] animate-ping" />
          <span>{label || 'Loading...'}</span>
        </div>
        <div className="w-24 h-1 rounded-full bg-[#FFF8E7]/45 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#E62E2D] to-[#FF6B1A] rounded-full animate-indeterminate" />
        </div>
      </div>
    </div>
  );
}
