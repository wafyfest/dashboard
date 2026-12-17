'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Menu, X, GraduationCap, LogIn, Sparkles, Camera, Zap } from 'lucide-react';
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
            className="flex items-center gap-2.5 shrink-0 group focus:outline-none cursor-pointer"
          >
            <div className="relative w-8 h-8 rounded-full bg-[#FFFDF5] border border-[#FFB800]/40 flex items-center justify-center overflow-hidden shadow-sm">
              <Image
                src="/images/fest-emblem.png"
                alt="14th State Wafy Wafiyya Arts Fest"
                width={28}
                height={28}
                className="w-6 h-6 object-contain transition-transform duration-500 group-hover:scale-110"
              />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display font-bold text-sm sm:text-base text-[#3D2409] tracking-tight whitespace-nowrap">
                Wafy Wafiyya Fest
              </span>
              <span className="font-body text-[10px] font-semibold uppercase tracking-widest text-[#9A5B13]">
                2026
              </span>
            </div>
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

            <a
              href="#competitions"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('#competitions');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-body font-bold text-[#FFFDF5] shadow-[0_6px_20px_rgba(230,46,45,0.35)] hover:shadow-[0_8px_26px_rgba(230,46,45,0.48)] transition-all duration-300 hover:-translate-y-0.5"
              style={{
                background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 100%)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Explore Fest</span>
            </a>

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
