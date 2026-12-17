'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Send, MapPin, Phone, Mail, Sparkles, Loader2 } from 'lucide-react';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

interface SavedWish {
  id: string;
  author: string;
  campus: string;
  message: string;
  created_at: string;
  xPercent: number;
  delay: number;
  duration: number;
}

function mapWishVisual(
  row: { id: string; author: string; campus: string; message: string; created_at: string },
  idx: number
): SavedWish {
  // Spread seeds cleanly across 14%..86% so they stay readable on mobile & desktop
  const slots = [16, 36, 56, 76, 26, 46, 66, 84];
  return {
    ...row,
    xPercent: slots[idx % slots.length],
    delay: (idx % 5) * 1.4,
    duration: 16 + (idx % 4) * 2.5,
  };
}

export function WishWindFooter() {
  const [wishes, setWishes] = useState<SavedWish[]>([]);
  const [loadingWishes, setLoadingWishes] = useState(true);
  const [activeWishId, setActiveWishId] = useState<string | null>(null);
  const [author, setAuthor] = useState('');
  const [campus, setCampus] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inView, setInView] = useState(false);
  const footerRef = React.useRef<HTMLElement>(null);

  useEffect(() => {
    const el = footerRef.current;
    if (!el || inView) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '500px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    async function loadWishes() {
      try {
        const res = await fetch('/api/wishes');
        if (!res.ok) return;
        const data = await res.json();
        const rows = Array.isArray(data.wishes) ? data.wishes : [];
        if (!cancelled) {
          const mapped = rows.map(mapWishVisual);
          setWishes(mapped);
          if (mapped.length > 0) setActiveWishId(mapped[0].id);
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (!cancelled) setLoadingWishes(false);
      }
    }
    loadWishes();
    return () => {
      cancelled = true;
    };
  }, [inView]);

  const handleReleaseWish = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/wishes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: author.trim() || 'Well-wisher',
          campus: campus.trim() || 'Wafy Community',
          message: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not save your wish.');
      } else if (data.wish) {
        const newWish = mapWishVisual(data.wish, 0);
        newWish.delay = 0;
        setWishes((prev) => [newWish, ...prev.slice(0, 15)]);
        setActiveWishId(newWish.id);
        setMessage('');
      }
    } catch {
      setErrorMsg('Network error saving your wish.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeWish = wishes.find((w) => w.id === activeWishId) ?? wishes[0] ?? null;

  return (
    <footer ref={footerRef} className="relative z-10 bg-gradient-to-b from-[#F3E2A9] via-[#F7E8B8] to-[#FFCF56] pt-14 pb-20 sm:pb-12 overflow-hidden">
      <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
        <div className="relative rounded-[2.2rem] bg-gradient-to-b from-[#FFB800]/35 via-[#FFF8E7]/70 to-[#FFF8E7]/90 backdrop-blur-md border border-[#FFFDF5]/85 p-5 sm:p-9 shadow-[0_20px_60px_rgba(146,64,14,0.12)] overflow-hidden">
          {/* Tall Responsive Floating Wish Seeds Sky (Visible & Clickable on Mobile & Desktop) */}
          <div className="relative h-80 sm:h-96 w-full rounded-3xl bg-gradient-to-t from-[#FFB800]/25 via-[#FFE082]/30 to-[#FFF8E7]/55 border border-[#F59E0B]/25 overflow-hidden mb-7">
            {/* Soft top fade-out veil so seeds dissolve gently near the top edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#FCECC0] via-[#FCECC0]/60 to-transparent z-30"
            />
            {loadingWishes ? (
              <div className="h-full flex items-center justify-center text-xs font-body text-[#78440E] gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading community duas...</span>
              </div>
            ) : wishes.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <AppuppanTaadiSeedSVG className="w-12 h-14 opacity-80 mb-2" glow idSuffix="wish-empty" />
                <p className="font-display font-bold text-lg text-[#3D2409]">
                  The sunlit sky is waiting for your first Dua
                </p>
                <p className="font-body text-xs text-[#78440E] mt-1">
                  Write a prayer or blessing below to release an Appuppan Taadi seed.
                </p>
              </div>
            ) : (
              wishes.map((wish) => {
                const isSelected = wish.id === activeWish?.id;
                return (
                  <motion.button
                    key={wish.id}
                    type="button"
                    onClick={() => setActiveWishId(wish.id)}
                    initial={{ y: 40, opacity: 0 }}
                    animate={{
                      y: [40, -340],
                      x: [0, 12, -10, 8, 0],
                      opacity: [0, 1, 1, 0],
                    }}
                    transition={{
                      duration: wish.duration,
                      delay: wish.delay,
                      repeat: Infinity,
                      ease: 'linear',
                      times: [0, 0.12, 0.68, 1],
                    }}
                    style={{ left: `${wish.xPercent}%` }}
                    aria-label={`Read dua from ${wish.author}`}
                    className="absolute bottom-0 -translate-x-1/2 z-20 p-2 cursor-pointer group focus:outline-none touch-manipulation"
                  >
                    <div
                      className={`relative flex flex-col items-center transition-transform duration-300 ${
                        isSelected ? 'scale-125' : 'hover:scale-115 active:scale-110'
                      }`}
                    >
                      <AppuppanTaadiSeedSVG
                        className="w-12 h-14 sm:w-14 sm:h-16 drop-shadow-[0_0_12px_rgba(255,253,240,0.95)]"
                        glow
                        idSuffix={wish.id}
                      />
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-body font-bold shadow-sm whitespace-nowrap border ${
                          isSelected
                            ? 'bg-[#E62E2D] text-[#FFFDF5] border-[#FFFDF5]'
                            : 'bg-[#FFFDF5]/95 text-[#3D2409] border-[#F59E0B]/30'
                        }`}
                      >
                        {wish.author}
                      </span>
                    </div>
                  </motion.button>
                );
              })
            )}

            {/* Selected Wish Bubble Overlay */}
            {activeWish && (
              <div className="absolute bottom-3 left-3 right-3 sm:left-5 sm:right-auto sm:max-w-md z-30 rounded-2xl bg-[#FFFDF5]/95 backdrop-blur-md border border-[#F59E0B]/35 px-4 py-3 shadow-md">
                <div className="flex items-center justify-between gap-2 text-[10px] font-body font-bold uppercase tracking-wider text-[#E62E2D] mb-0.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3" />
                    {activeWish.author} • {activeWish.campus}
                  </span>
                  <span className="text-[#9A5B13]/70 font-normal">Tap any seed</span>
                </div>
                <p className="font-body text-xs sm:text-sm text-[#2D1B06] italic leading-snug">
                  “{activeWish.message}”
                </p>
              </div>
            )}
          </div>

          {/* Wish / Dua Release Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5">
              <span className="inline-block px-3 py-1 rounded-full bg-[#FFFDF5]/85 text-[11px] font-body font-bold uppercase tracking-widest text-[#569E26] mb-2">
                Wind Canvas
              </span>
              <h3 className="font-display font-bold text-2xl sm:text-4xl text-[#2D1B06]">
                Make a Wish, Leave a Dua
              </h3>
              <p className="font-body text-xs sm:text-sm text-[#4A2C0A] mt-2 leading-relaxed">
                Write a prayer, blessing, or artistic reflection. Release it to transform into a glowing Appuppan Taadi seed drifting across the festival sky.
              </p>
            </div>

            <form onSubmit={handleReleaseWish} className="lg:col-span-7 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Your name (optional)"
                  maxLength={32}
                  className="px-4 py-2.5 rounded-full bg-[#FFFDF5]/95 border border-[#F59E0B]/30 text-xs font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
                />
                <input
                  type="text"
                  value={campus}
                  onChange={(e) => setCampus(e.target.value)}
                  placeholder="Campus / City (optional)"
                  maxLength={32}
                  className="px-4 py-2.5 rounded-full bg-[#FFFDF5]/95 border border-[#F59E0B]/30 text-xs font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type a short dua, wish, or reflection..."
                  maxLength={160}
                  required
                  className="flex-1 px-4 py-3 rounded-full bg-[#FFFDF5]/95 border border-[#F59E0B]/30 text-xs sm:text-sm font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-xs font-body font-bold text-[#FFFDF5] shadow-[0_8px_22px_rgba(230,46,45,0.3)] hover:shadow-[0_10px_28px_rgba(230,46,45,0.45)] transition-all cursor-pointer disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 100%)',
                  }}
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Release Seed</span>
                </button>
              </div>
              {errorMsg && (
                <p className="text-xs font-semibold text-[#B91C1C] px-2">{errorMsg}</p>
              )}
            </form>
          </div>
        </div>

        {/* Clean Sunlit CIC & WSF Footer Bar */}
        <div className="mt-12 pt-8 border-t border-[#9A5B13]/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs font-body text-[#4A2C0A]">
          <div className="space-y-1">
            <p className="font-display font-bold text-lg text-[#2D1B06]">
              14th State Wafy Wafiyya Arts Fest
            </p>
            <p className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#E62E2D]" />
              Coordination of Islamic Colleges (CIC) • Wafa Campus, Pang South, Malappuram 679338
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <a href="tel:+917025687788" className="inline-flex items-center gap-1 hover:text-[#2D1B06]">
              <Phone className="w-3.5 h-3.5 text-[#569E26]" />
              +91 7025687788
            </a>
            <a href="mailto:fest@wafycic.com" className="inline-flex items-center gap-1 hover:text-[#2D1B06]">
              <Mail className="w-3.5 h-3.5 text-[#D97706]" />
              fest@wafycic.com
            </a>
            <Link href="/fest-mood" className="text-[#E62E2D] font-bold hover:underline">
              ⚡ Fest Mood
            </Link>
            <Link href="/student-login" className="hover:text-[#E62E2D] transition-colors">
              Student Portal
            </Link>
            <Link href="/login" className="hover:text-[#E62E2D] transition-colors">
              Official Login
            </Link>
            <Link href="/privacy" className="hover:text-[#E62E2D] transition-colors">
              Privacy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
