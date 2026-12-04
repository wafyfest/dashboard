'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Send, MapPin, Phone, Mail, Sparkles } from 'lucide-react';
import { INITIAL_WISH_SEEDS, WishSeed } from './festData';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

export function WishWindFooter() {
  const [wishes, setWishes] = useState<WishSeed[]>(INITIAL_WISH_SEEDS);
  const [activeWishId, setActiveWishId] = useState<string | null>(INITIAL_WISH_SEEDS[0].id);
  const [author, setAuthor] = useState('');
  const [campus, setCampus] = useState('');
  const [message, setMessage] = useState('');

  const handleReleaseWish = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;

    const newWish: WishSeed = {
      id: `wish-${Date.now()}`,
      author: author.trim() || 'Well-wisher',
      campus: campus.trim() || 'Wafy Community',
      message: trimmed,
      xPercent: 18 + Math.floor(Math.random() * 64),
      delay: 0,
      duration: 18,
    };

    setWishes((prev) => [newWish, ...prev.slice(0, 7)]);
    setActiveWishId(newWish.id);
    setMessage('');
  };

  const activeWish = wishes.find((w) => w.id === activeWishId) ?? wishes[0];

  return (
    <footer className="relative bg-gradient-to-b from-[#F3E2A9] via-[#F7E8B8] to-[#FFCF56] pt-16 pb-10 overflow-hidden">
      {/* Interactive Sky Canvas of Floating Wish Seeds */}
      <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
        <div className="relative rounded-[2.5rem] bg-gradient-to-b from-[#FFB800]/35 via-[#FFF8E7]/65 to-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/80 p-6 sm:p-10 shadow-[0_20px_60px_rgba(146,64,14,0.12)] overflow-hidden">
          {/* Floating Wish Seeds Layer */}
          <div className="relative h-56 sm:h-64 w-full rounded-3xl bg-gradient-to-t from-[#FFB800]/20 via-[#FFE082]/25 to-[#FFF8E7]/45 border border-[#F59E0B]/20 overflow-hidden mb-8">
            {wishes.map((wish) => {
              const isSelected = wish.id === activeWish?.id;
              return (
                <motion.button
                  key={wish.id}
                  type="button"
                  onClick={() => setActiveWishId(wish.id)}
                  initial={{ y: 210, opacity: 0 }}
                  animate={{
                    y: [200, -40],
                    x: [0, 14, -10, 8, 0],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    duration: wish.duration,
                    delay: wish.delay,
                    repeat: Infinity,
                    ease: 'linear',
                  }}
                  style={{ left: `${wish.xPercent}%` }}
                  aria-label={`Read wish from ${wish.author}`}
                  className="absolute bottom-0 -translate-x-1/2 cursor-pointer group focus:outline-none"
                >
                  <div
                    className={`relative flex flex-col items-center transition-transform duration-300 ${
                      isSelected ? 'scale-125' : 'hover:scale-115'
                    }`}
                  >
                    <AppuppanTaadiSeedSVG
                      className="w-12 h-14 drop-shadow-[0_0_12px_rgba(255,253,240,0.95)]"
                      glow
                      idSuffix={wish.id}
                    />
                    <span className="px-2 py-0.5 rounded-full bg-[#FFFDF5]/85 text-[10px] font-body font-bold text-[#3D2409] shadow-sm whitespace-nowrap">
                      {wish.author}
                    </span>
                  </div>
                </motion.button>
              );
            })}

            {/* Selected Wish Bubble Overlay */}
            {activeWish && (
              <div className="absolute bottom-3 left-3 right-3 sm:left-6 sm:right-auto sm:max-w-md rounded-2xl bg-[#FFFDF5]/90 backdrop-blur-md border border-[#F59E0B]/30 px-4 py-3 shadow-sm">
                <div className="flex items-center gap-1.5 text-[10px] font-body font-bold uppercase tracking-wider text-[#E62E2D] mb-0.5">
                  <Sparkles className="w-3 h-3" />
                  <span>
                    {activeWish.author} • {activeWish.campus}
                  </span>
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
              <span className="inline-block px-3 py-1 rounded-full bg-[#FFFDF5]/80 text-[11px] font-body font-bold uppercase tracking-widest text-[#569E26] mb-2">
                Wind Canvas
              </span>
              <h3 className="font-display font-bold text-2xl sm:text-4xl text-[#2D1B06]">
                Make a Wish, Leave a Dua
              </h3>
              <p className="font-body text-xs sm:text-sm text-[#4A2C0A] mt-2 leading-relaxed">
                Write a prayer, blessing, or artistic reflection. Release it to transform into a glowing Appuppan Taadi seed drifting across the festival sky.
              </p>
            </div>

            <form
              onSubmit={handleReleaseWish}
              className="lg:col-span-7 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Your name (optional)"
                  maxLength={32}
                  className="px-4 py-2.5 rounded-full bg-[#FFFDF5]/90 border border-[#F59E0B]/30 text-xs font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
                />
                <input
                  type="text"
                  value={campus}
                  onChange={(e) => setCampus(e.target.value)}
                  placeholder="Campus / City (optional)"
                  maxLength={32}
                  className="px-4 py-2.5 rounded-full bg-[#FFFDF5]/90 border border-[#F59E0B]/30 text-xs font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type a short dua, wish, or reflection..."
                  maxLength={140}
                  required
                  className="flex-1 px-4 py-3 rounded-full bg-[#FFFDF5]/90 border border-[#F59E0B]/30 text-xs sm:text-sm font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-xs font-body font-bold text-[#FFFDF5] shadow-[0_8px_22px_rgba(230,46,45,0.3)] hover:shadow-[0_10px_28px_rgba(230,46,45,0.45)] transition-all cursor-pointer"
                  style={{
                    background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 100%)',
                  }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Release Seed</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Clean Sunlit CIC & WSF Footer Bar */}
        <div className="mt-12 pt-8 border-t border-[#9A5B13]/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs font-body text-[#4A2C0A]">
          <div className="space-y-1">
            <p className="font-display font-bold text-lg text-[#2D1B06]">
              Wafy State Arts Fest 2026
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
            <a href="mailto:info@wafycic.com" className="inline-flex items-center gap-1 hover:text-[#2D1B06]">
              <Mail className="w-3.5 h-3.5 text-[#D97706]" />
              info@wafycic.com
            </a>
            <Link href="/gallery" className="hover:text-[#E62E2D] transition-colors">
              Photo Gallery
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
