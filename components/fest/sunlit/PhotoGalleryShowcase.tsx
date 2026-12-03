'use client';

import React from 'react';
import Link from 'next/link';
import { Camera, ShieldCheck, FolderArchive, ExternalLink, ArrowRight } from 'lucide-react';
import { PHOTO_GALLERY_URL } from './festData';

export function PhotoGalleryShowcase() {
  return (
    <section
      id="gallery"
      className="relative py-16 sm:py-24 px-4 sm:px-6"
      aria-labelledby="photo-gallery-heading"
    >
      <div className="max-w-6xl mx-auto">
        <div className="rounded-[2.5rem] bg-[#FFF8E7]/80 backdrop-blur-xl border border-[#FFFDF5]/85 p-7 sm:p-11 shadow-[0_22px_65px_rgba(146,64,14,0.13)] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Copy & CTAs */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFDF5]/90 border border-[#F59E0B]/30 shadow-sm">
                <Camera className="w-3.5 h-3.5 text-[#E62E2D]" />
                <span className="text-[11px] font-body font-bold uppercase tracking-widest text-[#9A5B13]">
                  Official AI Photo Gallery
                </span>
              </div>

              <h2
                id="photo-gallery-heading"
                className="font-display font-bold text-3xl sm:text-4xl md:text-5xl text-[#2D1B06] leading-[1.08]"
              >
                Find Yourself in Every Fest Photo
              </h2>

              <p className="font-body text-sm sm:text-base text-[#4A2C0A] leading-relaxed max-w-xl">
                Capture a quick selfie on your phone to instantly discover every stage performance,
                prize moment, and campus snapshot you appear in—with zero public browsing of other
                attendees&apos; photos.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={PHOTO_GALLERY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs sm:text-sm font-body font-bold text-[#FFFDF5] shadow-[0_8px_24px_rgba(230,46,45,0.35)] hover:shadow-[0_12px_30px_rgba(230,46,45,0.48)] transition-all duration-300 hover:-translate-y-0.5"
                  style={{
                    background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 100%)',
                  }}
                >
                  <Camera className="w-4 h-4" />
                  <span>Open Find My Photos</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-90" />
                </a>

                <Link
                  href="/gallery"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-body font-semibold text-[#3D2409] bg-[#FFFDF5]/90 border border-[#F59E0B]/30 hover:bg-[#FFFDF5] transition-colors shadow-sm"
                >
                  <span>How It Works</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#D97706]" />
                </Link>
              </div>
            </div>

            {/* Right Feature Pills */}
            <div className="lg:col-span-5 grid grid-cols-1 gap-3.5">
              <div className="rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/25 p-4 flex items-start gap-3.5 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-[#FFF8E7] border border-[#569E26]/25 flex items-center justify-center shrink-0 text-[#569E26]">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-[#2D1B06]">
                    Selfie Never Leaves Your Phone
                  </h3>
                  <p className="text-xs font-body text-[#4A2C0A] mt-0.5 leading-relaxed">
                    Face matching runs locally in your browser; only an anonymous face code is
                    checked.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/25 p-4 flex items-start gap-3.5 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-[#FFF8E7] border border-[#E62E2D]/25 flex items-center justify-center shrink-0 text-[#E62E2D]">
                  <FolderArchive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-[#2D1B06]">
                    Album-Grouped HD &amp; ZIP Downloads
                  </h3>
                  <p className="text-xs font-body text-[#4A2C0A] mt-0.5 leading-relaxed">
                    Download individual HD photos, share highlights, or export all your matches in
                    one ZIP.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
