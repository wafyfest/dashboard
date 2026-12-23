'use client';

import React, { useEffect } from 'react';
import { X, Medal, Sparkles, Users, User } from 'lucide-react';
import type { PublicEventResult } from '@/lib/server/publicResultsData';

interface EventDetailModalProps {
  event: PublicEventResult | null;
  onClose: () => void;
}

export function EventDetailModal({ event, onClose }: EventDetailModalProps) {
  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#2D1B06]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-[2rem] sm:rounded-[2rem] bg-[#FFFDF5] border border-[#9A5B13]/25 shadow-[0_24px_70px_rgba(45,27,6,0.32)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 bg-gradient-to-r from-[#FFF3CC] via-[#FFF8E7] to-[#FFFDF5] border-b border-[#9A5B13]/15 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {event.itemCode && (
                <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#2D1B06] text-[#FFD23F]">
                  {event.itemCode}
                </span>
              )}
              <span className="text-[11px] font-body font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FFB800]/25 text-[#78440E]">
                {event.phase}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-body font-semibold text-[#5C3811]">
                {event.isGroup ? (
                  <>
                    <Users className="w-3.5 h-3.5 text-[#569E26]" />
                    Group
                  </>
                ) : (
                  <>
                    <User className="w-3.5 h-3.5 text-[#D97706]" />
                    Individual
                  </>
                )}
                <span>• {event.effectiveMode === 'onstage' ? 'On-Stage' : 'Off-Stage'}</span>
              </span>
            </div>

            <h3
              id="event-detail-title"
              className="font-display font-bold text-2xl text-[#2D1B06] mt-1.5 leading-snug"
            >
              {event.nameEng}
            </h3>
            {event.nameMal && (
              <p className="font-malayalam text-sm text-[#78440E] mt-0.5">
                {event.nameMal}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="p-2 rounded-full bg-[#FFFDF5] border border-[#9A5B13]/20 text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#F3E2A9]/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="rounded-2xl border border-[#9A5B13]/15 overflow-hidden bg-[#FFFDF5]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8ECC8]/70 border-b border-[#9A5B13]/15 text-[10px] font-body font-extrabold uppercase tracking-wider text-[#5C3811]">
                  <th className="py-3 pl-4 pr-2 w-20">Rank</th>
                  <th className="py-3 px-2">Participant / Team</th>
                  <th className="py-3 px-2">Campus</th>
                  <th className="py-3 px-2 text-center w-16">Grade</th>
                  <th className="py-3 pl-2 pr-4 text-right w-16">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#9A5B13]/12">
                {event.winners.map((w) => (
                  <tr key={w.id} className="hover:bg-[#FFF8E7]/60">
                    <td className="py-3 pl-4 pr-2 align-top">
                      {w.rank ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${w.rank === 1
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : w.rank === 2
                              ? 'bg-[#E2E8F0] text-[#334155]'
                              : w.rank === 3
                                ? 'bg-[#FFEDD5] text-[#9A3412]'
                                : 'bg-[#F3E2A9]/60 text-[#5C3811]'
                            }`}
                        >
                          <Medal className="w-3 h-3" />#{w.rank}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-[#78440E]">—</span>
                      )}
                    </td>

                    <td className="py-3 px-2 align-top">
                      <div className="font-body font-bold text-[#2D1B06] leading-snug">
                        {w.members.length > 1 ? (
                          <div className="space-y-0.5">
                            {w.members.map((m, idx) => (
                              <div key={idx}>{m}</div>
                            ))}
                          </div>
                        ) : (
                          w.studentName
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        {w.chestNo && (
                          <span className="text-[10px] font-mono text-[#78440E]">
                            Chest #{w.chestNo}
                          </span>
                        )}
                        {w.bestInFest && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#E62E2D]">
                            <Sparkles className="w-3 h-3" />
                            Best in Fest
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-2 align-top font-body text-[#4A2C0A]">
                      {w.collegeName}
                    </td>

                    <td className="py-3 px-2 align-top text-center font-mono font-bold text-[#2D1B06]">
                      {w.grade || '—'}
                    </td>

                    <td className="py-3 pl-2 pr-4 align-top text-right font-mono font-extrabold text-[#E62E2D] tabular-nums">
                      {w.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
