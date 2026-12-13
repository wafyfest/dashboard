'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  MapPin,
  Navigation,
  Clock,
  Users,
  Info,
  Coffee,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { LIVE_STAGES } from './festData';
import type { CampusMapNode } from './CampusMap3D';

const CampusMap3D = dynamic(
  () => import('./CampusMap3D').then((m) => m.CampusMap3D),
  { ssr: false }
);

const CAMPUS_NODES: CampusMapNode[] = [
  {
    id: 'stage-1',
    code: 'S1',
    title: 'Main Pandal (Al-Bayan)',
    subtitle: 'Stage 1 • Oratory & Debates',
    kind: 'stage',
    x: 52,
    y: 34,
    walkInfo: '60m from Main Gate • 1 min walk',
    description: 'Central sunlit auditorium hosting Arabic/Malayalam elocution, debates, and main ceremonies.',
    accent: '#E62E2D',
    stageNumber: 1,
  },
  {
    id: 'stage-2',
    code: 'S2',
    title: 'Dune Amphitheatre (Al-Noor)',
    subtitle: 'Stage 2 • Nasheed & Media',
    kind: 'stage',
    x: 76,
    y: 44,
    walkInfo: '110m from Main Gate • 2 min walk',
    description: 'Open-air amphitheatre for Group Nasheed, Duff Muttu, and Mappila Pattu performances.',
    accent: '#D97706',
    stageNumber: 2,
  },
  {
    id: 'stage-3',
    code: 'S3',
    title: 'Vine Courtyard (Al-Qalam)',
    subtitle: 'Stage 3 • Calligraphy & Arts',
    kind: 'stage',
    x: 28,
    y: 52,
    walkInfo: '95m from Main Gate • 2 min walk',
    description: 'Shaded garden gallery for Thuluth/Naskh calligraphy, watercolor, and visual arts.',
    accent: '#569E26',
    stageNumber: 3,
  },
  {
    id: 'stage-4',
    code: 'S4',
    title: 'Sunlit Hall (Al-Funoon)',
    subtitle: 'Stage 4 • Literature & Qira’at',
    kind: 'stage',
    x: 42,
    y: 72,
    walkInfo: '140m from Main Gate • 2.5 min walk',
    description: 'Quiet acoustic sanctuary dedicated to Holy Quran Qira’at, Hifz, and literary writing.',
    accent: '#9A5B13',
    stageNumber: 4,
  },
  {
    id: 'help-desk',
    code: 'H',
    title: 'Main Gate & Help Desk',
    subtitle: 'Check-In • Hall Tickets • Volunteers',
    kind: 'facility',
    x: 20,
    y: 26,
    walkInfo: 'Campus Entrance • Pang South Road',
    description: 'Participant reporting, instant hall-ticket assistance, lost & found, and campus orientation.',
    accent: '#3F7D18',
  },
  {
    id: 'masjid',
    code: 'M',
    title: 'Wafa Masjid & Wudu Area',
    subtitle: 'Prayer Hall • Quiet Retreat',
    kind: 'facility',
    x: 74,
    y: 74,
    walkInfo: '150m from Main Gate • 3 min walk',
    description: 'Central prayer hall with dedicated wudu facilities and shaded rest verandas.',
    accent: '#569E26',
  },
  {
    id: 'food-court',
    code: 'F',
    title: 'Refreshment & Tea Pavilion',
    subtitle: 'Dining • Snacks • Drinking Water',
    kind: 'facility',
    x: 68,
    y: 20,
    walkInfo: '80m from Main Gate • 1.5 min walk',
    description: 'Chilled water stations, traditional Malabar refreshments, and participant meal counter.',
    accent: '#D97706',
  },
];

const GOOGLE_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Wafa+Campus+Pang+South+Kolathur+Malappuram+Kerala+679338';

export function CampusMapSection() {
  const [selectedId, setSelectedId] = useState<string>('stage-1');
  const [mapReady, setMapReady] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapReady) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setMapReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: '350px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [mapReady]);

  const selectedNode = CAMPUS_NODES.find((n) => n.id === selectedId) ?? CAMPUS_NODES[0];
  const linkedStage = selectedNode.stageNumber
    ? LIVE_STAGES.find((s) => s.stageNumber === selectedNode.stageNumber)
    : undefined;

  return (
    <section
      id="campus-map"
      aria-labelledby="campus-map-heading"
      className="relative py-16 sm:py-24 px-4 sm:px-6 bg-[#F3E2A9]/65"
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
              Wafa Campus Map
            </h2>
            <p className="mt-2 font-body text-sm sm:text-base text-[#4A2C0A]/90 max-w-xl">
              Pang South, Kolathur, Malappuram — all four stages and campus facilities within a 180m sunlit walk. Tap any pin to inspect live stage details.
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
          {/* Interactive 3D Campus Map */}
          <div
            ref={mapContainerRef}
            className="lg:col-span-7 rounded-[2rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-4 sm:p-6 shadow-[0_16px_42px_rgba(146,64,14,0.10)] flex flex-col justify-between"
          >
            {mapReady ? (
              <CampusMap3D
                nodes={CAMPUS_NODES}
                selectedId={selectedNode.id}
                onSelect={setSelectedId}
              />
            ) : (
              <div className="w-full aspect-[16/11] rounded-3xl bg-[#F3E2A9]/60 border border-[#F59E0B]/25 animate-pulse" />
            )}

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
                  {selectedNode.kind === 'stage' ? (
                    <Sparkles className="w-3 h-3" />
                  ) : selectedNode.id === 'food-court' ? (
                    <Coffee className="w-3 h-3" />
                  ) : (
                    <Info className="w-3 h-3" />
                  )}
                  <span>{selectedNode.subtitle}</span>
                </span>
                {linkedStage && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E62E2D]/12 text-[#E62E2D] text-[11px] font-body font-bold">
                    {linkedStage.status}
                  </span>
                )}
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

              {linkedStage && (
                <div className="rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/25 p-4 space-y-2">
                  <div className="text-[11px] font-body font-bold uppercase tracking-wider text-[#9A5B13]">
                    Stage Schedule Snapshot
                  </div>
                  <p className="font-display font-bold text-lg text-[#2D1B06]">
                    {linkedStage.currentEvent}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-body text-[#5C3811]">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                      {linkedStage.timeSlot}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#569E26]" />
                      {linkedStage.participantsCount} Participants
                    </span>
                  </div>
                  <p className="text-xs font-body text-[#78440E] pt-1 border-t border-[#F59E0B]/20">
                    <strong>Up Next:</strong> {linkedStage.nextEvent}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-[#F59E0B]/20 flex flex-wrap items-center justify-between gap-2 text-xs font-body text-[#5C3811]">
              <span>Wafa Campus, Pang South • PIN 679338</span>
              <span className="font-bold text-[#3F7D18]">Volunteer Helpdesk Active</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
