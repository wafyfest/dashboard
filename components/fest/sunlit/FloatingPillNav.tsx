'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Menu,
  X,
  GraduationCap,
  LogIn,
  Camera,
  Zap,
  ChevronDown,
  Gamepad2,
  FileText,
  MessageSquareHeart,
  Download,
  ShieldCheck,
  Trophy,
  CheckCircle2,
} from 'lucide-react';
import { useFest } from '@/lib/context/FestContext';
import { PHOTO_GALLERY_URL } from './festData';

function scrollToSection(href: string) {
  const el = document.querySelector(href);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 88;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

export function FloatingPillNav({ onOpenFestMood }: { onOpenFestMood?: () => void }) {
  const { isAuthenticated, currentRole } = useFest();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [vibeOpen, setVibeOpen] = useState(false);

  const [brochureModalOpen, setBrochureModalOpen] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState<
    'downloading' | 'completed' | 'error'
  >('downloading');

  const navRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const isHome = pathname === '/';

  const adminPortalHref = !isAuthenticated
    ? '/login'
    : currentRole === 'student'
    ? '/login'
    : `/${currentRole.replace('_', '-')}`;

  // Close Portal & Vibe dropdowns when clicking or touching outside the navbar
  useEffect(() => {
    if (!portalOpen && !vibeOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setPortalOpen(false);
        setVibeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [portalOpen, vibeOpen]);

  const startBrochureDownload = async () => {
    setPortalOpen(false);
    setVibeOpen(false);
    setMobileOpen(false);
    setBrochureModalOpen(true);
    setDownloadStatus('downloading');
    setDownloadProgress(8);

    try {
      const res = await fetch('/Brochure.pdf');
      if (!res.ok) throw new Error('Download failed');

      const total = Number(res.headers.get('content-length') || 0);
      const reader = res.body?.getReader();

      let blob: Blob;
      if (!reader) {
        blob = await res.blob();
        setDownloadProgress(100);
      } else {
        const chunks: BlobPart[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.length;
            if (total > 0) {
              setDownloadProgress(Math.min(99, Math.round((received / total) * 100)));
            } else {
              setDownloadProgress((prev) => Math.min(95, prev + 12));
            }
          }
        }
        setDownloadProgress(100);
        blob = new Blob(chunks, { type: 'application/pdf' });
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Wafy-State-Arts-Fest-2026-Brochure.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setDownloadStatus('completed');
      setTimeout(() => {
        setBrochureModalOpen(false);
      }, 1800);
    } catch {
      setDownloadStatus('error');
    }
  };

  return (
    <>
      <header className="fixed top-4 left-0 right-0 z-50 px-3 sm:px-6 pointer-events-none">
        <div className="max-w-6xl mx-auto flex items-center justify-center">
          <nav
            ref={navRef}
            aria-label="Primary navigation"
            className="pointer-events-auto w-full flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 py-2.5 rounded-full bg-[#FFF8E7]/80 backdrop-blur-md border border-[#F59E0B]/30 shadow-[0_8px_32px_rgba(146,64,14,0.10)]"
          >
            {/* Brand Emblem */}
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

            {/* Center Links (Desktop): Brochure, Results, Photo Gallery, Feedback */}
            <div className="hidden lg:flex items-center gap-1">
              <button
                type="button"
                onClick={startBrochureDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body font-semibold text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFB800]/20 transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Brochure</span>
              </button>

              <Link
                href="/results"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body font-semibold transition-colors ${
                  pathname === '/results'
                    ? 'bg-[#FFB800]/30 text-[#2D1B06]'
                    : 'text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFB800]/20'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 text-[#FFB800]" />
                <span>Results</span>
              </Link>

              <a
                href={PHOTO_GALLERY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body font-semibold text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFB800]/20 transition-colors"
              >
                <Camera className="w-3.5 h-3.5 text-[#E62E2D]" />
                <span>Photo Gallery</span>
              </a>

              {isHome ? (
                <a
                  href="#feedback"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('#feedback');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body font-semibold text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFB800]/20 transition-colors"
                >
                  <MessageSquareHeart className="w-3.5 h-3.5 text-[#569E26]" />
                  <span>Feedback</span>
                </a>
              ) : (
                <Link
                  href="/#feedback"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-body font-semibold text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFB800]/20 transition-colors"
                >
                  <MessageSquareHeart className="w-3.5 h-3.5 text-[#569E26]" />
                  <span>Feedback</span>
                </Link>
              )}
            </div>

            {/* Right Actions: Portal Dropdown + Vibe Dropdown + Mobile Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Portal Dropdown (Desktop) */}
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setVibeOpen(false);
                    setPortalOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-body font-bold text-[#3D2409] bg-[#F3E2A9]/75 hover:bg-[#F3E2A9] border border-[#F59E0B]/35 transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Portal</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      portalOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {portalOpen && (
                  <div className="absolute right-0 mt-2.5 w-48 rounded-2xl bg-[#FFF8E7]/95 backdrop-blur-xl border border-[#FFB800]/45 shadow-[0_16px_40px_rgba(146,64,14,0.18)] p-1.5 space-y-1 z-50">
                    <Link
                      href={adminPortalHref}
                      onClick={() => setPortalOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#2D1B06] hover:bg-[#FFB800]/25 transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#E62E2D]" />
                      <span>Admin Portal</span>
                    </Link>
                    <Link
                      href="/student-login"
                      onClick={() => setPortalOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#2D1B06] hover:bg-[#569E26]/15 transition-colors"
                    >
                      <GraduationCap className="w-3.5 h-3.5 text-[#569E26]" />
                      <span>Student Portal</span>
                    </Link>
                  </div>
                )}
              </div>

              {onOpenFestMood && (
                <button
                  type="button"
                  onClick={onOpenFestMood}
                  className="hidden sm:inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-body font-extrabold text-[#FFFDF5] bg-neutral-900 hover:bg-neutral-800 shadow-[0_6px_18px_rgba(0,0,0,0.22)] transition-all duration-300 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span>Fest Mood</span>
                </button>
              )}

              {/* Shining Vibe Dropdown (Festgram & Head to Swapna Nagari) */}
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setPortalOpen(false);
                    setVibeOpen((prev) => !prev);
                  }}
                  className="relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-body font-extrabold text-[#FFFDF5] shadow-[0_6px_22px_rgba(230,46,45,0.42)] hover:shadow-[0_8px_28px_rgba(230,46,45,0.58)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer"
                  style={{
                    background:
                      'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 55%, #FFB800 100%)',
                  }}
                >
                  <span className="pointer-events-none absolute inset-0 -translate-x-full animate-[shimmer_2.4s_infinite] bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                  <span>Vibe</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      vibeOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {vibeOpen && (
                  <div className="absolute right-0 mt-2.5 w-56 rounded-3xl bg-[#FFF8E7]/95 backdrop-blur-xl border border-[#FFB800]/50 shadow-[0_18px_45px_rgba(146,64,14,0.22)] p-2 space-y-1.5 z-50">
                    <Link
                      href="/fest-mood"
                      onClick={() => setVibeOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-[#FFFDF5] shadow-sm transition-transform hover:scale-[1.02]"
                      style={{
                        background:
                          'linear-gradient(135deg, #059669 0%, #0D9488 100%)',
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
                      onClick={() => setVibeOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-[#FFFDF5] shadow-sm transition-transform hover:scale-[1.02]"
                      style={{
                        background:
                          'linear-gradient(135deg, #E62E2D 0%, #FF8A00 100%)',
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
          <div className="pointer-events-auto lg:hidden max-w-md mx-auto mt-2.5 p-4 rounded-3xl bg-[#FFF8E7]/95 backdrop-blur-xl border border-[#F59E0B]/35 shadow-[0_16px_40px_rgba(146,64,14,0.18)] space-y-3">
            {/* Main Links */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={startBrochureDownload}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-2xl text-xs font-body font-bold text-[#3D2409] bg-white/85 border border-[#F59E0B]/25 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Brochure</span>
              </button>

              <Link
                href="/results"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-2xl text-xs font-body font-bold text-[#3D2409] bg-white/85 border border-[#F59E0B]/25"
              >
                <Trophy className="w-3.5 h-3.5 text-[#FFB800]" />
                <span>Results</span>
              </Link>

              <a
                href={PHOTO_GALLERY_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-2xl text-xs font-body font-bold text-[#3D2409] bg-white/85 border border-[#F59E0B]/25"
              >
                <Camera className="w-3.5 h-3.5 text-[#E62E2D]" />
                <span>Photo Gallery</span>
              </a>

              {isHome ? (
                <a
                  href="#feedback"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileOpen(false);
                    scrollToSection('#feedback');
                  }}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-2xl text-xs font-body font-bold text-[#3D2409] bg-white/85 border border-[#F59E0B]/25"
                >
                  <MessageSquareHeart className="w-3.5 h-3.5 text-[#569E26]" />
                  <span>Feedback</span>
                </a>
              ) : (
                <Link
                  href="/#feedback"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-2xl text-xs font-body font-bold text-[#3D2409] bg-white/85 border border-[#F59E0B]/25"
                >
                  <MessageSquareHeart className="w-3.5 h-3.5 text-[#569E26]" />
                  <span>Feedback</span>
                </Link>
              )}
            </div>

            {/* Portal Section */}
            <div className="pt-2 border-t border-[#F59E0B]/20 space-y-1.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8A4B08] px-1">
                Portal
              </p>
              <div className="flex gap-2">
                <Link
                  href={adminPortalHref}
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-2xl text-xs font-body font-bold bg-[#FFFDF5] border border-[#F59E0B]/30 text-[#3D2409]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E62E2D]" />
                  <span>Admin Portal</span>
                </Link>
                <Link
                  href="/student-login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-2xl text-xs font-body font-bold bg-[#F3E2A9]/75 text-[#3D2409]"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-[#569E26]" />
                  <span>Student Portal</span>
                </Link>
              </div>
            </div>

            {/* Vibe Section */}
            <div className="pt-2 border-t border-[#F59E0B]/20 space-y-1.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8A4B08] px-1">
                Vibe
              </p>
              <div className="flex gap-2">
                <Link
                  href="/fest-mood"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-xs font-extrabold text-white"
                  style={{
                    background: 'linear-gradient(135deg, #059669 0%, #0D9488 100%)',
                  }}
                >
                  <Zap className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                  <span>Festgram</span>
                </Link>
                <Link
                  href="/game"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-xs font-extrabold text-white"
                  style={{
                    background: 'linear-gradient(135deg, #E62E2D 0%, #FF8A00 100%)',
                  }}
                >
                  <Gamepad2 className="w-3.5 h-3.5 text-amber-200" />
                  <span>Swapna Nagari</span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Brochure Download Progress Modal */}
      {brochureModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Downloading Brochure"
          className="fixed inset-0 z-[100] bg-[#2D1B06]/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xs rounded-3xl bg-[#FFF8E7] border-2 border-[#FFFDF5] p-6 text-center text-[#2D1B06] shadow-2xl space-y-4">
            <div className="flex justify-center">
              {downloadStatus === 'completed' ? (
                <div className="w-12 h-12 rounded-full bg-[#569E26]/15 flex items-center justify-center text-[#569E26]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-full bg-[#FFB800]/25 flex items-center justify-center text-[#D97706]">
                  <Download className="w-6 h-6 animate-bounce" />
                </div>
              )}
            </div>

            <div>
              <h3 className="font-display font-extrabold text-lg">
                {downloadStatus === 'completed'
                  ? 'Downloading Completed!'
                  : downloadStatus === 'error'
                  ? 'Download Failed'
                  : 'Downloading Brochure...'}
              </h3>
              <p className="text-xs text-[#8A4B08] mt-1">
                {downloadStatus === 'completed'
                  ? 'Wafy State Arts Fest 2026 Brochure saved.'
                  : downloadStatus === 'error'
                  ? 'Could not download Brochure.pdf.'
                  : `Fetching official PDF (${downloadProgress}%)`}
              </p>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[#F3E2A9] overflow-hidden border border-[#FFB800]/30">
              <div
                className="h-full bg-gradient-to-r from-[#569E26] to-[#FFB800] transition-all duration-150"
                style={{ width: `${downloadProgress}%` }}
              />
            </div>

            <button
              type="button"
              onClick={() => setBrochureModalOpen(false)}
              className="px-5 py-2 rounded-full bg-white border border-[#FFB800]/40 text-xs font-bold text-[#4A2C0A] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
