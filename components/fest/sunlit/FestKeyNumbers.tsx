'use client';

import React from 'react';
import { Building2, Users, Layers, Award, Filter, Sparkles } from 'lucide-react';

const PHASE_COUNTS = [
  { label: 'Foundation', count: 47, color: '#569E26' },
  { label: 'Thamheediyya', count: 55, color: '#D97706' },
  { label: 'Aliya', count: 69, color: '#E62E2D' },
  { label: 'General', count: 5, color: '#3F7D18' },
  { label: 'Special', count: 6, color: '#9A5B13' },
];

export function FestKeyNumbers() {
  return (
    <section
      id="key-numbers"
      aria-labelledby="key-numbers-heading"
      className="relative scroll-mt-24 pt-8 sm:pt-10 pb-5 sm:pb-6 px-4 sm:px-6"
    >
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FFF8E7]/80 backdrop-blur-sm border border-[#F59E0B]/30 text-[11px] font-body font-bold uppercase tracking-widest text-[#9A5B13] mb-3">
            <Sparkles className="w-3.5 h-3.5 text-[#E62E2D]" />
            At a Glance
          </span>
          <h2
            id="key-numbers-heading"
            className="font-display font-bold text-3xl sm:text-4xl text-[#2D1B06] leading-tight"
          >
            14th State Wafy Wafiyya Arts Fest — Key Numbers
          </h2>
        </div>

        {/* 4 Primary Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* Colleges */}
          <div className="rounded-[1.75rem] bg-[#FFF8E7]/82 backdrop-blur-md border border-[#FFFDF5]/85 p-6 shadow-[0_14px_36px_rgba(146,64,14,0.09)] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-body font-bold uppercase tracking-wider text-[#9A5B13]">
                Colleges
              </span>
              <span className="w-9 h-9 rounded-2xl bg-[#569E26]/15 flex items-center justify-center text-[#3F7D18]">
                <Building2 className="w-4.5 h-4.5" />
              </span>
            </div>
            <div className="space-y-1">
              <p className="font-display font-bold text-4xl text-[#2D1B06] tabular-nums">
                49
              </p>
              <p className="font-body text-xs font-semibold text-[#4A2C0A]">
                Participating Colleges
              </p>
              <p className="font-body text-[11px] font-medium text-[#78440E]">
                23 Wafy • 26 Wafiyya
              </p>
            </div>
          </div>

          {/* Participants */}
          <div className="rounded-[1.75rem] bg-[#FFF8E7]/82 backdrop-blur-md border border-[#FFFDF5]/85 p-6 shadow-[0_14px_36px_rgba(146,64,14,0.09)] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-body font-bold uppercase tracking-wider text-[#9A5B13]">
                Participants
              </span>
              <span className="w-9 h-9 rounded-2xl bg-[#E62E2D]/12 flex items-center justify-center text-[#E62E2D]">
                <Users className="w-4.5 h-4.5" />
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-display font-bold text-4xl text-[#2D1B06] tabular-nums">
                  1,585
                </span>
                <span className="font-body text-xs font-semibold text-[#5C3811]">
                  from 4,039 students
                </span>
              </div>
              <p className="font-body text-[11px] font-medium text-[#78440E]">
                689 Wafy • 896 Wafiyya
              </p>
            </div>
          </div>

          {/* Items (190 Total) */}
          <div className="rounded-[1.75rem] bg-[#FFF8E7]/82 backdrop-blur-md border border-[#FFFDF5]/85 p-6 shadow-[0_14px_36px_rgba(146,64,14,0.09)] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-body font-bold uppercase tracking-wider text-[#9A5B13]">
                Items
              </span>
              <span className="w-9 h-9 rounded-2xl bg-[#FFB800]/25 flex items-center justify-center text-[#9A5B13]">
                <Layers className="w-4.5 h-4.5" />
              </span>
            </div>
            <div className="space-y-1">
              <p className="font-display font-bold text-4xl text-[#2D1B06] tabular-nums">
                190
              </p>
              <p className="font-body text-xs font-semibold text-[#4A2C0A]">
                89 On-Stage • 98 Off-Stage
              </p>
              <p className="font-body text-[11px] font-medium text-[#78440E]">
                93 Wafy • 97 Wafiyya
              </p>
            </div>
          </div>

          {/* Academic Divisions */}
          <div className="rounded-[1.75rem] bg-[#FFF8E7]/82 backdrop-blur-md border border-[#FFFDF5]/85 p-6 shadow-[0_14px_36px_rgba(146,64,14,0.09)] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-body font-bold uppercase tracking-wider text-[#9A5B13]">
                By Category
              </span>
              <span className="w-9 h-9 rounded-2xl bg-[#D97706]/15 flex items-center justify-center text-[#B45309]">
                <Award className="w-4.5 h-4.5" />
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PHASE_COUNTS.map((phase) => (
                <span
                  key={phase.label}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFFDF5]/90 border border-[#F59E0B]/25 text-[11px] font-body font-bold text-[#2D1B06]"
                >
                  <span style={{ color: phase.color }}>{phase.count}</span>
                  <span>{phase.label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Screening & Pre-Fest */}
        <div className="mt-5 rounded-[1.75rem] bg-[#FFF8E7]/82 backdrop-blur-md border border-[#FFFDF5]/85 p-6 shadow-[0_14px_36px_rgba(146,64,14,0.09)]">
          <div className="flex items-center gap-2 mb-4">
            <Filter className="w-4 h-4 text-[#E62E2D]" />
            <h3 className="font-display font-bold text-xl text-[#2D1B06]">
              Screening &amp; Submission
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#FFFDF5]/80 border border-[#F59E0B]/20 p-3.5">
              <p className="font-display font-bold text-2xl text-[#E62E2D] tabular-nums">
                34
              </p>
              <p className="font-body text-xs font-bold text-[#2D1B06] mt-0.5">
                Preliminary Screening
              </p>
              <p className="font-body text-[11px] text-[#5C3811]">
                17 Wafy • 17 Wafiyya on-stage events
              </p>
            </div>
            <div className="rounded-2xl bg-[#FFFDF5]/80 border border-[#F59E0B]/20 p-3.5">
              <p className="font-display font-bold text-2xl text-[#569E26] tabular-nums">
                23
              </p>
              <p className="font-body text-xs font-bold text-[#2D1B06] mt-0.5">
                Digital Off-Stage
              </p>
              <p className="font-body text-[11px] text-[#5C3811]">
                11 Wafy • 12 Wafiyya submission events
              </p>
            </div>
            <div className="rounded-2xl bg-[#FFFDF5]/80 border border-[#F59E0B]/20 p-3.5">
              <p className="font-display font-bold text-2xl text-[#D97706] tabular-nums">
                30
              </p>
              <p className="font-body text-xs font-bold text-[#2D1B06] mt-0.5">
                Debate Finalists Selected
              </p>
              <p className="font-body text-[11px] text-[#5C3811]">
                16 Thamheediyya + 14 Aliya
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
