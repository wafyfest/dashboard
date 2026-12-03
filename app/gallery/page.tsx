'use client';

import React from 'react';
import Link from 'next/link';
import {
  Camera,
  ShieldCheck,
  Download,
  Sparkles,
  ExternalLink,
  ArrowLeft,
  Cpu,
  FolderArchive,
  EyeOff,
} from 'lucide-react';
import {
  SunlitAtmosphereOverlay,
  OrganicStalksFrame,
} from '@/components/fest/sunlit/SunlitArtwork';
import { FloatingPillNav } from '@/components/fest/sunlit/FloatingPillNav';
import { WishWindFooter } from '@/components/fest/sunlit/WishWindFooter';
import { PHOTO_GALLERY_URL } from '@/components/fest/sunlit/festData';

const STEPS = [
  {
    step: '01',
    icon: Camera,
    title: 'Take a Quick Selfie',
    description:
      'Open the camera and follow a short guided head-turn check (straight, left, right) so only real live selfies are accepted.',
    accent: '#E62E2D',
  },
  {
    step: '02',
    icon: Cpu,
    title: 'On-Device AI Matching',
    description:
      'Your selfie never leaves your phone. The face engine runs right in your browser and sends only an anonymous face code.',
    accent: '#D97706',
  },
  {
    step: '03',
    icon: FolderArchive,
    title: 'Download HD & ZIP',
    description:
      'View all fest photos you appear in grouped by album, share highlights, or bundle and download HD originals as a ZIP.',
    accent: '#569E26',
  },
];

const PRIVACY_PILLARS = [
  {
    icon: EyeOff,
    title: 'No Public Browsing',
    text: 'Nobody can browse other people’s photos. You only see the fest photos where your face appears.',
  },
  {
    icon: ShieldCheck,
    title: 'Selfie Stays on Your Device',
    text: 'Your camera frame is processed locally in your browser and is never uploaded or stored on any server.',
  },
  {
    icon: Download,
    title: 'Return Anytime',
    text: 'Optionally save your anonymous face token on your device to get notified of new fest photos as albums are added.',
  },
];

export default function GalleryPage() {
  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-hidden font-body text-[#2D1B06] selection:bg-[#E62E2D] selection:text-[#FFFDF5]"
      style={{
        background:
          'linear-gradient(180deg, #FFD23F 0%, #FFB800 28%, #FFA200 58%, #FF9500 78%, #F3E2A9 100%)',
      }}
    >
      <SunlitAtmosphereOverlay />
      <OrganicStalksFrame />
      <FloatingPillNav />

      <main className="relative z-10 flex-1 pt-28 pb-16 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto space-y-10">
          {/* Back link */}
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFF8E7]/75 backdrop-blur-md border border-[#F59E0B]/30 text-xs font-semibold text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFFDF5] transition-colors shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Fest Home</span>
            </Link>
          </div>

          {/* Hero Card */}
          <section className="rounded-[2.5rem] bg-[#FFF8E7]/80 backdrop-blur-xl border border-[#FFFDF5]/85 p-7 sm:p-12 shadow-[0_24px_70px_rgba(146,64,14,0.14)] text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FFFDF5]/90 border border-[#F59E0B]/30 shadow-sm mb-5">
              <Sparkles className="w-3.5 h-3.5 text-[#E62E2D]" />
              <span className="text-xs font-bold uppercase tracking-widest text-[#9A5B13]">
                Wafy Fest 2026 · AI Photo Finder
              </span>
            </div>

            <h1 className="font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#2D1B06] tracking-tight leading-[1.06]">
              Find Yourself in Every Fest Photo
            </h1>

            <p className="mt-4 max-w-2xl mx-auto text-sm sm:text-base text-[#4A2C0A] leading-relaxed">
              Every stage moment, award ceremony, and campus memory from the{' '}
              <strong className="font-semibold text-[#2D1B06]">
                14th Wafy &amp; Wafiyya State Arts Fest 2026
              </strong>{' '}
              — indexed privately so you can instantly find and download your own HD photos with a single selfie.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <a
                href={PHOTO_GALLERY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full text-sm font-bold text-[#FFFDF5] shadow-[0_10px_28px_rgba(230,46,45,0.36)] hover:shadow-[0_14px_34px_rgba(230,46,45,0.48)] transition-all duration-300 hover:-translate-y-0.5"
                style={{
                  background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 100%)',
                }}
              >
                <Camera className="w-4 h-4" />
                <span>Open Find My Photos</span>
                <ExternalLink className="w-4 h-4 opacity-90" />
              </a>

              <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#FFFDF5]/80 border border-[#569E26]/30 text-xs font-semibold text-[#3D2409]">
                <ShieldCheck className="w-4 h-4 text-[#569E26]" />
                Opens securely in a new tab · Event code: WAFY26
              </span>
            </div>
          </section>

          {/* How It Works */}
          <section aria-labelledby="how-it-works-heading" className="space-y-5">
            <div className="text-center">
              <h2
                id="how-it-works-heading"
                className="font-display font-bold text-2xl sm:text-3xl text-[#2D1B06]"
              >
                How It Works
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#4A2C0A]">
                Three quick steps to collect all your memories from the fest
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-3xl bg-[#FFF8E7]/80 backdrop-blur-md border border-[#FFFDF5]/80 p-6 shadow-[0_14px_40px_rgba(146,64,14,0.10)] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div
                          className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#FFFDF5] border border-[#F59E0B]/25 shadow-sm"
                          style={{ color: item.accent }}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-display font-bold text-2xl text-[#9A5B13]/45">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-xl text-[#2D1B06]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-[#4A2C0A] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Privacy Guarantees */}
          <section className="rounded-[2.25rem] bg-[#FFFDF5]/78 backdrop-blur-md border border-[#F59E0B]/25 p-6 sm:p-9 shadow-[0_16px_45px_rgba(146,64,14,0.10)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display font-bold text-2xl text-[#2D1B06]">
                  Privacy-First by Design
                </h2>
                <p className="text-xs sm:text-sm text-[#4A2C0A] mt-0.5">
                  Built so participants and families can retrieve photos safely
                </p>
              </div>
              <a
                href={PHOTO_GALLERY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-xs font-bold hover:bg-[#4A2C0A] transition-colors shrink-0"
              >
                <span>Launch Gallery</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PRIVACY_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="rounded-2xl bg-[#FFF8E7]/85 border border-[#F59E0B]/20 p-4 space-y-2"
                  >
                    <div className="inline-flex items-center gap-2 text-[#569E26] font-bold text-xs">
                      <Icon className="w-4 h-4" />
                      <span className="text-[#2D1B06]">{pillar.title}</span>
                    </div>
                    <p className="text-xs text-[#4A2C0A] leading-relaxed">
                      {pillar.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      <WishWindFooter />
    </div>
  );
}
