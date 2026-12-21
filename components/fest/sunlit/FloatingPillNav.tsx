'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, GraduationCap, LogIn, Camera, Zap, ChevronDown, Gamepad2 } from 'lucide-react';
import { useFest } from '@/lib/context/FestContext';

const NAV_LINKS = [
  { href: '#philosophy', label: 'Philosophy' },
  { href: '#competitions', label: 'Competitions' },
  { href: '#scoreboard', label: 'Live Scoreboard' },
  { href: '#campus-map', label: 'Campus Map' },
  { href: '/gallery', label: 'Photo Gallery' },
];

function scrollToSection(href: string) {
  const el = document.querySelector(href);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 88;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

export function FloatingPillNav({ onOpenFestMood }: { onOpenFestMood?: () => void }) {
  const { isAuthenticated, currentRole } = useFest();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const pathname = usePathname();
  const isHome = pathname === '/';

  const portalHref = !isAuthenticated
    ? '/login'
    : currentRole === 'student'
    ? '/student'
    : `/${currentRole.replace('_', '-')}`;

  return (
    <header className="fixed top-4 left-0 right-0 z-50 px-3 sm:px-6 pointer-events-none">
      <div className="max-w-6xl mx-auto flex items-center justify-center">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto w-full flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 py-2.5 rounded-full bg-[#FFF8E7]/75 backdrop-blur-md border border-[#F59E0B]/30 shadow-[0_8px_32px_rgba(146,64,14,0.10)]"
        >
          {/* Brand Emblem + Title */}
          <Link
            href="/"
            onClick={(e) => {
              if (isHome) {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
              setMobileOpen(false);
            }}
            className="flex items-center shrink-0 group focus:outline-none cursor-pointer pl-1"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-landscape.svg"
              alt="14th State Wafy Wafiyya Arts Fest"
              className="h-6 sm:h-7 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </Link>

          {/* Center Pill Links (Desktop) */}
          <div className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const isHash = link.href.startsWith('#');
              if (isHash && isHome) {
                return (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(link.href);
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-body font-semibold text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFB800]/20 transition-colors"
                  >
                    {link.label}
                  </a>
                );
              }
              return (
                <Link
                  key={link.href}
                  href={isHash ? `/${link.href}` : link.href}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-body font-semibold transition-colors ${
                    pathname === link.href
                      ? 'bg-[#FFB800]/30 text-[#2D1B06]'
                      : 'text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFB800]/20'
                  }`}
                >
                  {link.href === '/gallery' && <Camera className="w-3.5 h-3.5 text-[#E62E2D]" />}
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>

          {/* Right Actions: Portals + Glowing Crimson CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/student-login"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body font-semibold text-[#5C3811] bg-[#F3E2A9]/60 hover:bg-[#F3E2A9] transition-colors"
            >
              <GraduationCap className="w-3.5 h-3.5 text-[#569E26]" />
              <span>Student</span>
            </Link>

            <Link
              href={portalHref}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body font-semibold text-[#5C3811] hover:bg-[#FFB800]/20 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-[#D97706]" />
              <span>{isAuthenticated ? 'Portal' : 'Official'}</span>
            </Link>

            {onOpenFestMood && (
              <button
                type="button"
                onClick={onOpenFestMood}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-body font-extrabold text-[#FFFDF5] bg-neutral-900 hover:bg-neutral-800 shadow-[0_6px_18px_rgba(0,0,0,0.22)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span>Fest Mood</span>
              </button>
            )}

            {/* Shining Explore Fest Dropdown (Festgram & Head to Swapna Nagari) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setExploreOpen((prev) => !prev)}
                className="relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-body font-extrabold text-[#FFFDF5] shadow-[0_6px_22px_rgba(230,46,45,0.42)] hover:shadow-[0_8px_28px_rgba(230,46,45,0.58)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 55%, #FFB800 100%)',
                }}
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full animate-[shimmer_2.4s_infinite] bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                <span>Explore Fest</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    exploreOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {exploreOpen && (
                <div className="absolute right-0 mt-2.5 w-56 rounded-3xl bg-[#FFF8E7]/95 backdrop-blur-xl border border-[#FFB800]/50 shadow-[0_18px_45px_rgba(146,64,14,0.22)] p-2 space-y-1.5 z-50">
                  <Link
                    href="/fest-mood"
                    onClick={() => setExploreOpen(false)}
                    className="relative overflow-hidden flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-[#FFFDF5] shadow-sm transition-transform hover:scale-[1.02]"
                    style={{
                      background: 'linear-gradient(135deg, #059669 0%, #0D9488 100%)',
                    }}
                  >
                    <Zap className="w-4 h-4 fill-amber-300 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="leading-none">Festgram</p>
                      <p className="text-[10px] font-medium text-emerald-100 mt-0.5">
                        Stories, Highlights &amp; Live Cheers
                      </p>
                    </div>
                  </Link>

                  <Link
                    href="/game"
                    onClick={() => setExploreOpen(false)}
                    className="relative overflow-hidden flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-[#FFFDF5] shadow-sm transition-transform hover:scale-[1.02]"
                    style={{
                      background: 'linear-gradient(135deg, #E62E2D 0%, #FF8A00 100%)',
                    }}
                  >
                    <Gamepad2 className="w-4 h-4 text-amber-200 shrink-0" />
                    <div className="min-w-0">
                      <p className="leading-none">Head to Swapna Nagari</p>
                      <p className="text-[10px] font-medium text-amber-100 mt-0.5">
                        Play 3D Runner &amp; Leaderboard
                      </p>
                    </div>
                  </Link>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              className="lg:hidden p-2 rounded-full text-[#3D2409] hover:bg-[#FFB800]/20 transition-colors cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </nav>
      </div>

      {/* Mobile Glass Drawer */}
      {mobileOpen && (
        <div className="pointer-events-auto lg:hidden max-w-md mx-auto mt-2.5 p-4 rounded-3xl bg-[#FFF8E7]/92 backdrop-blur-xl border border-[#F59E0B]/30 shadow-[0_16px_40px_rgba(146,64,14,0.16)] space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_LINKS.map((link) => {
              const isHash = link.href.startsWith('#');
              if (isHash && isHome) {
                return (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileOpen(false);
                      scrollToSection(link.href);
                    }}
                    className="px-3 py-2 rounded-2xl text-xs font-body font-semibold text-[#3D2409] hover:bg-[#FFB800]/20 transition-colors"
                  >
                    {link.label}
                  </a>
                );
              }
              return (
                <Link
                  key={link.href}
                  href={isHash ? `/${link.href}` : link.href}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-body font-semibold text-[#3D2409] hover:bg-[#FFB800]/20 transition-colors"
                >
                  {link.href === '/gallery' && <Camera className="w-3.5 h-3.5 text-[#E62E2D]" />}
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>
          <div className="pt-2 border-t border-[#F59E0B]/20 flex gap-2">
            <Link
              href="/student-login"
              onClick={() => setMobileOpen(false)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-2xl text-xs font-body font-semibold bg-[#F3E2A9]/70 text-[#3D2409]"
            >
              <GraduationCap className="w-3.5 h-3.5 text-[#569E26]" />
              Student Login
            </Link>
            <Link
              href={portalHref}
              onClick={() => setMobileOpen(false)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-2xl text-xs font-body font-semibold bg-[#FFFDF5] border border-[#F59E0B]/30 text-[#3D2409]"
            >
              <LogIn className="w-3.5 h-3.5 text-[#D97706]" />
              {isAuthenticated ? 'Dashboard' : 'Official Login'}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
