'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge, CategoryBadge } from '@/components/ui/badge';
import { FileCheck2, Trophy, Copy, Check, ChevronDown } from 'lucide-react';
import { Item, Result } from '@/lib/types/fest';
import { EventFilterBar, EventFilterState, DEFAULT_EVENT_FILTERS, matchesEventFilters } from '../EventFilterBar';

export interface EnrichedParticipant extends Result {
  studentName: string;
  collegeName: string;
  collegeShortName?: string;
  collegeCode: string;
  displayChestNo: string;
}

function formatWhatsAppResult(agg: VerificationItemSummary): string {
  const item = agg.item;
  const eventName = String(item?.name_eng || item?.name || `Event #${agg.item_id}`).trim();
  const category = String(item?.phase || item?.category || '').trim();
  const header = category ? `${eventName} ${category}` : eventName;

  const topThree = agg.enrichedParticipants
    .filter((p) => Number(p.rank) >= 1 && Number(p.rank) <= 3)
    .sort((a, b) => Number(a.rank) - Number(b.rank));

  const gradeOnly = agg.enrichedParticipants.filter((p) => {
    const r = Number(p.rank || 0);
    const g = String(p.grade || '').trim();
    const hasValidGrade =
      g !== '' && !/^(no\s*grade|none|n\/?a|nil|null|—|-|0)$/i.test(g);
    return (r === 0 || r > 3) && hasValidGrade;
  });

  const lines: string[] = [header];

  for (const p of topThree) {
    const r = Number(p.rank);
    const medal = r === 1 ? '🥇' : r === 2 ? '🥈' : '🥉';
    const shortClg = (p.collegeShortName || p.collegeCode || p.collegeName).trim();
    const g = String(p.grade || '').trim();
    const gradeText = g && g !== '—' && g !== '-' ? ` with ${g} Grade` : '';
    lines.push(`${medal} ${r}. ${p.studentName} Team ${shortClg}${gradeText}`);
  }

  if (gradeOnly.length > 0) {
    lines.push('');
    lines.push(' GRADE ONLY');
    lines.push('');
    for (const p of gradeOnly) {
      const shortClg = (p.collegeShortName || p.collegeCode || p.collegeName).trim();
      const g = String(p.grade || '').trim();
      lines.push(`📌 ${p.studentName} Team ${shortClg} with ${g} Grade`);
    }
  }

  return lines.join('\n');
}

export interface VerificationItemSummary {
  item_id: number;
  item?: Item;
  is_published: boolean;
  totalPoints: number;
  enrichedParticipants: EnrichedParticipant[];
}

interface ResultVerificationTabProps {
  verificationList: VerificationItemSummary[];
  phases: string[];
}

export function ResultVerificationTab({ verificationList, phases }: ResultVerificationTabProps) {
  const [filters, setFilters] = useState<EventFilterState>(DEFAULT_EVENT_FILTERS);
  const [copiedItemId, setCopiedItemId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const handleCopyResult = async (agg: VerificationItemSummary) => {
    const text = formatWhatsAppResult(agg);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedItemId(agg.item_id);
      setTimeout(() => {
        setCopiedItemId((prev) => (prev === agg.item_id ? null : prev));
      }, 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedItemId(agg.item_id);
      setTimeout(() => {
        setCopiedItemId((prev) => (prev === agg.item_id ? null : prev));
      }, 2000);
    }
  };
  const filteredList = useMemo(
    () =>
      verificationList.filter(agg =>
        matchesEventFilters(agg.item, filters, {
          isScored: agg.enrichedParticipants.length > 0,
          isPublished: agg.is_published,
        })
      ),
    [verificationList, filters]
  );

  const toggleExpand = (itemId: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const allExpanded =
    filteredList.length > 0 && filteredList.every(agg => expandedIds.has(agg.item_id));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(filteredList.map(agg => agg.item_id)));
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
          <div>
            <CardTitle className="text-base font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
              <FileCheck2 className="w-4 h-4 text-[var(--f-saffron-text)]" />
              Result Verification &amp; Audit Standings
            </CardTitle>
            <CardDescription className="text-xs text-[var(--text-secondary)]">
              Review finalized standings with resolved candidate names, college affiliations, and awarded points for each scored event.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
              {filteredList.length} / {verificationList.length} Events With Scored Results
            </span>
            {filteredList.length > 0 && (
              <button
                type="button"
                onClick={toggleExpandAll}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--f-saffron-text)] hover:border-amber-500/40 transition-colors cursor-pointer"
              >
                {allExpanded ? 'Collapse All' : 'Expand All'}
              </button>
            )}
          </div>
        </CardHeader>
        <EventFilterBar filters={filters} onChange={setFilters} phases={phases} />
      </Card>

      {filteredList.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-[var(--text-muted)] text-sm">
            No updated results found to verify. Enter scores in the Score Entry tab to audit them here.
          </CardContent>
        </Card>
      ) : (
        filteredList.map(agg => {
          const item = agg.item;
          const isExpanded = expandedIds.has(agg.item_id);

          return (
            <Card key={agg.item_id} className="overflow-hidden">
              <div
                role="button"
                tabIndex={0}
                onClick={() => toggleExpand(agg.item_id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleExpand(agg.item_id);
                  }
                }}
                aria-expanded={isExpanded}
                className={`w-full text-left bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isExpanded ? 'border-b border-[var(--border-subtle)]' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] flex items-center justify-center font-bold text-sm shadow-sm shrink-0">
                    <Trophy className="w-4 h-4 text-[var(--f-saffron-text)]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[var(--f-saffron-text)]">
                        {item?.item_code || item?.code}
                      </span>
                      <span className="font-bold text-sm text-[var(--text-primary)] font-heading">
                        {item?.name_eng || item?.name}
                      </span>
                      <CategoryBadge category={item?.phase || item?.category || 'General'} />
                    </div>
                    {item?.name_mal && (
                      <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">
                        {item.name_mal}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyResult(agg);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      copiedItemId === agg.item_id
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {copiedItemId === agg.item_id ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Result</span>
                      </>
                    )}
                  </button>
                  <span className="text-xs font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1 rounded-lg">
                    {agg.enrichedParticipants.length} Entries
                  </span>
                  <span className="text-xs font-mono font-bold text-[var(--f-saffron-text)] bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-lg">
                    Total {agg.totalPoints} Championship Pts
                  </span>
                  {agg.is_published ? (
                    <Badge variant="success" size="sm" className="font-semibold">
                      Published
                    </Badge>
                  ) : (
                    <Badge variant="amber" size="sm" className="font-semibold">
                      Draft
                    </Badge>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-200 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </div>

              {isExpanded && (
                <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16 text-center">Rank</TableHead>
                      <TableHead>Student Name</TableHead>
                      <TableHead>College / Institution</TableHead>
                      <TableHead>Chest No</TableHead>
                      <TableHead className="text-center">Blind Code</TableHead>
                      <TableHead className="text-center">Grade</TableHead>
                      <TableHead className="text-right">Points Got</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {agg.enrichedParticipants.map(p => (
                      <TableRow key={p.id || p.code_letter} className="hover:bg-[var(--bg-hover)]">
                        <TableCell className="text-center">
                          {Number(p.rank) === 1 ? (
                            <Badge variant="amber" size="sm" className="font-bold">
                              🥇 1st
                            </Badge>
                          ) : Number(p.rank) === 2 ? (
                            <Badge variant="outline" size="sm" className="font-bold text-[var(--text-secondary)]">
                              🥈 2nd
                            </Badge>
                          ) : Number(p.rank) === 3 ? (
                            <Badge variant="secondary" size="sm" className="font-bold">
                              🥉 3rd
                            </Badge>
                          ) : (
                            <span className="text-xs font-mono text-[var(--text-muted)]">
                              {p.rank ? `Rank ${p.rank}` : '—'}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-xs text-[var(--text-primary)]">
                            {p.studentName}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-xs text-[var(--text-primary)]">
                            {p.collegeName}
                          </div>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                            {p.collegeCode}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-xs font-bold text-[var(--text-primary)]">
                          {p.displayChestNo}
                        </TableCell>
                        <TableCell className="text-center">
                          {p.code_letter ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] font-mono font-extrabold text-xs">
                              {p.code_letter}
                            </span>
                          ) : (
                            <span className="text-xs font-mono text-[var(--text-muted)]">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="font-bold text-xs text-[var(--text-primary)]">
                            {p.grade || '—'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="font-mono font-extrabold text-xs text-[var(--f-saffron-text)] bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 rounded-lg">
                            {p.points} pts
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </CardContent>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}
