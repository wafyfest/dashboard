'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Navigation,
  Calendar,
  Sparkles,
  ExternalLink,
  Globe,
} from 'lucide-react';

interface CampusMapNode {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  kind: 'stage' | 'facility';
  x: number;
  y: number;
  walkInfo: string;
  description: string;
  accent: string;
  stageNumber?: number;
}

const CAMPUS_NODES: CampusMapNode[] = [
  {
    id: 'stage-1',
    code: 'S1',
    title: 'Stage 1',
    subtitle: 'Stage 1 • Main Stage',
    kind: 'stage',
    x: 52,
    y: 34,
    walkInfo: 'Markaz Campus • Athavanad',
    description: 'Primary festival stage hosting flagship competitions and main ceremonies.',
    accent: '#E62E2D',
    stageNumber: 1,
  },
  {
    id: 'stage-2',
    code: 'S2',
    title: 'Stage 2',
    subtitle: 'Stage 2 • Competition Venue',
    kind: 'stage',
    x: 76,
    y: 44,
    walkInfo: 'Markaz Campus • Athavanad',
    description: 'Dedicated competition venue for scheduled Stage 2 events.',
    accent: '#D97706',
    stageNumber: 2,
  },
  {
    id: 'stage-3',
    code: 'S3',
    title: 'Stage 3',
    subtitle: 'Stage 3 • Competition Venue',
    kind: 'stage',
    x: 28,
    y: 52,
    walkInfo: 'Markaz Campus • Athavanad',
    description: 'Dedicated competition venue for scheduled Stage 3 events.',
    accent: '#569E26',
    stageNumber: 3,
  },
  {
    id: 'stage-4',
    code: 'S4',
    title: 'Stage 4',
    subtitle: 'Stage 4 • Competition Venue',
    kind: 'stage',
    x: 42,
    y: 72,
    walkInfo: 'Markaz Campus • Athavanad',
    description: 'Dedicated competition venue for scheduled Stage 4 events.',
    accent: '#9A5B13',
    stageNumber: 4,
  },
  {
    id: 'stage-5',
    code: 'S5',
    title: 'Stage 5',
    subtitle: 'Stage 5 • Competition Venue',
    kind: 'stage',
    x: 60,
    y: 58,
    walkInfo: 'Markaz Campus • Athavanad',
    description: 'Dedicated competition venue for scheduled Stage 5 events.',
    accent: '#E62E2D',
    stageNumber: 5,
  },
  {
    id: 'stage-6',
    code: 'S6',
    title: 'Stage 6',
    subtitle: 'Stage 6 • Competition Venue',
    kind: 'stage',
    x: 70,
    y: 26,
    walkInfo: 'Markaz Campus • Athavanad',
    description: 'Dedicated competition venue for scheduled Stage 6 events.',
    accent: '#D97706',
    stageNumber: 6,
  },
  {
    id: 'stage-7',
    code: 'S7',
    title: 'Stage 7',
    subtitle: 'Stage 7 • Competition Venue',
    kind: 'stage',
    x: 34,
    y: 28,
    walkInfo: 'Markaz Campus • Athavanad',
    description: 'Dedicated competition venue for scheduled Stage 7 events.',
    accent: '#569E26',
    stageNumber: 7,
  },
];

const GOOGLE_MAPS_URL = 'https://maps.app.goo.gl/z2LnzPco6rodgAuB7';
const GOOGLE_MAPS_EMBED_URL =
  'https://maps.google.com/maps?q=10.8831607,76.0413105&t=k&z=18&output=embed';

export function CampusMapSection() {
  const [selectedId, setSelectedId] = useState<string>('stage-1');

  const selectedNode = CAMPUS_NODES.find((n) => n.id === selectedId) ?? CAMPUS_NODES[0];

  return (
    <section
      id="campus-map"
      aria-labelledby="campus-map-heading"
      className="relative scroll-mt-24 py-16 sm:py-24 px-4 sm:px-6 bg-[#F3E2A9]/65"
    >
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FFF8E7]/85 border border-[#569E26]/30 text-[11px] font-body font-bold uppercase tracking-widest text-[#3F7D18] mb-3">
              <MapPin className="w-3.5 h-3.5 text-[#E62E2D]" />
              Interactive Campus Guide
            </span>
            <h2
              id="campus-map-heading"
              className="font-display font-bold text-3xl sm:text-5xl text-[#2D1B06]"
            >
              Markaz Campus Map
            </h2>
            <p className="mt-2 font-body text-sm sm:text-base text-[#4A2C0A]/90 max-w-xl">
              Markazu Tharbiyyathil Islamiyya, Athavanad, Malappuram — explore the campus stages and facilities in live satellite view.
            </p>
          </div>

          <a
            href={GOOGLE_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 self-start md:self-auto px-5 py-2.5 rounded-full text-xs font-body font-bold text-[#FFFDF5] shadow-[0_6px_20px_rgba(230,46,45,0.3)] hover:shadow-[0_10px_26px_rgba(230,46,45,0.42)] transition-all hover:-translate-y-0.5"
            style={{
              background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 100%)',
            }}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Open in Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-90" />
          </a>
        </div>

        {/* Map + Inspector Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Satellite Map */}
          <div className="lg:col-span-7 rounded-[2rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-4 sm:p-6 shadow-[0_16px_42px_rgba(146,64,14,0.10)] flex flex-col justify-between">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-[11px] font-body font-bold shadow-sm">
                <Globe className="w-3 h-3" />
                <span>Satellite Map</span>
              </span>
              <span className="text-[11px] font-body font-semibold text-[#78440E]">
                10.8832° N, 76.0413° E
              </span>
            </div>

            <div className="relative w-full aspect-[16/11] rounded-3xl overflow-hidden border border-[#F59E0B]/30 shadow-inner bg-[#F3E2A9]/60">
              <iframe
                title="Markazu Tharbiyyathil Islamiyya, Athavanad Satellite Map"
                src={GOOGLE_MAPS_EMBED_URL}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-full border-0"
                allowFullScreen
              />
            </div>

            {/* Quick Pin Selector Bar */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {CAMPUS_NODES.map((node) => {
                const active = node.id === selectedNode.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedId(node.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-body font-bold transition-all cursor-pointer ${active
                      ? 'bg-[#2D1B06] text-[#FFFDF5] shadow-sm'
                      : 'bg-[#F3E2A9]/65 text-[#4A2C0A] hover:bg-[#FFB800]/30'
                      }`}
                  >
                    {node.code}: {node.title.split(' (')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Venue / Facility Details */}
          <div className="lg:col-span-5 rounded-[2rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-7 shadow-[0_16px_42px_rgba(146,64,14,0.10)] flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-body font-bold text-[#FFFDF5]"
                  style={{ backgroundColor: selectedNode.accent }}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{selectedNode.subtitle}</span>
                </span>
              </div>

              <h3 className="font-display font-bold text-2xl sm:text-3xl text-[#2D1B06]">
                {selectedNode.title}
              </h3>

              <p className="inline-flex items-center gap-1.5 text-xs font-body font-semibold text-[#3F7D18]">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{selectedNode.walkInfo}</span>
              </p>

              <p className="font-body text-sm text-[#4A2C0A] leading-relaxed">
                {selectedNode.description}
              </p>

              {selectedNode.kind === 'stage' && (
                <div className="rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/25 p-4 flex items-center justify-between gap-3">
                  <div className="text-xs font-body text-[#5C3811]">
                    Check real-time stage timings and active events on the official schedule.
                  </div>
                  <Link
                    href="/schedule"
                    className="inline-flex items-center gap-1.5 shrink-0 px-3.5 py-2 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-[11px] font-body font-bold hover:bg-[#4A2C0A] transition-colors"
                  >
                    <Calendar className="w-3 h-3" />
                    <span>Schedule</span>
                  </Link>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-[#F59E0B]/20 flex flex-wrap items-center justify-between gap-2 text-xs font-body text-[#5C3811]">
              <span>Markazu Tharbiyyathil Islamiyya, Athavanad</span>
              <span className="font-bold text-[#3F7D18]">Volunteer Helpdesk Active</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
