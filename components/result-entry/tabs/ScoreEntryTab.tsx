'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge, CategoryBadge, ScreeningBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ClipboardPen,
  Search,
  Filter,
  CheckCircle2,
  Sparkles,
  Lock,
  Trophy,
  Edit,
  Pencil,
  Clock,
  Layers,
} from 'lucide-react';
import { Item, Schedule, StageStatus, isScreeningEvent, getEffectiveStageMode } from '@/lib/types/fest';
import { ScoreEntryModal } from '../ScoreEntryModal';
import { EventFilterBar, EventFilterState, DEFAULT_EVENT_FILTERS, matchesEventFilters } from '../EventFilterBar';

export interface ScoreEntryRow {
  code_letter: string;
  chest_no?: string;
  groupChestNos?: string[];
  college_affl_no?: number;
  studentName?: string;
  collegeName?: string;
  collegeCode?: string;
  mark_percentage: number;
  grade: string;
  rank: number | null;
  points: number;
}

export interface ScoreEntryItemSummary {
  item: Item;
  schedule?: Schedule;
  registrationsCount: number;
  codesCount: number;
  isScored: boolean;
  isPublished: boolean;
  status: StageStatus;
}

interface ScoreEntryTabProps {
  items: ScoreEntryItemSummary[];
  phases: string[];
  selectedEventId: number | null;
  selectedScoringItem?: Item;
  isSelectedEventPublished: boolean;
  isScoringLocked?: boolean;
  scoreRows: ScoreEntryRow[];
  isLoadingEventData: boolean;
  isSubmittingScores: boolean;
  onSelectEvent: (eventId: number | null) => void;
  onScoreRowChange: (index: number, field: 'mark_percentage' | 'grade' | 'rank', value: any) => void;
  onAddParticipant?: (row: ScoreEntryRow) => void;
  onSaveScores: () => void;
}

export function ScoreEntryTab({
  items,
  phases,
  selectedEventId,
  selectedScoringItem,
  isSelectedEventPublished,
  isScoringLocked = false,
  scoreRows,
  isLoadingEventData,
  isSubmittingScores,
  onSelectEvent,
  onScoreRowChange,
  onAddParticipant,
  onSaveScores,
}: ScoreEntryTabProps) {
  const [filters, setFilters] = useState<EventFilterState>(DEFAULT_EVENT_FILTERS);

  const filteredItems = useMemo(() => {
    return items.filter(({ item, isScored, isPublished }) =>
      matchesEventFilters(item, filters, { isScored, isPublished })
    );
  }, [items, filters]);

  const { onstageItems, offstageItems } = useMemo(() => {
    const onstage: ScoreEntryItemSummary[] = [];
    const offstage: ScoreEntryItemSummary[] = [];
    filteredItems.forEach(entry => {
      if (getEffectiveStageMode(entry.item) === 'onstage') {
        onstage.push(entry);
      } else {
        offstage.push(entry);
      }
    });
    return { onstageItems: onstage, offstageItems: offstage };
  }, [filteredItems]);

  const renderEventsTable = (list: ScoreEntryItemSummary[], emptyMessage: string) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-12 text-center">#</TableHead>
          <TableHead className="w-28">Event Code</TableHead>
          <TableHead>Event Name</TableHead>
          <TableHead>Phase / Category</TableHead>
          <TableHead>Mode &amp; Type</TableHead>
          <TableHead className="text-center">Participants</TableHead>
          <TableHead className="text-center">Status</TableHead>
          <TableHead className="text-right pr-6">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {list.length === 0 ? (
          <TableRow>
            <TableCell colSpan={8} className="text-center py-10 text-[var(--text-muted)] text-sm">
              {emptyMessage}
            </TableCell>
          </TableRow>
        ) : (
          list.map(({ item, registrationsCount, codesCount, isScored, isPublished }, idx) => {
            const effectiveMode = getEffectiveStageMode(item);

            return (
              <TableRow
                key={item.id}
                className="hover:bg-[var(--bg-hover)] transition-colors"
              >
                <TableCell className="text-center font-mono font-medium text-[var(--text-muted)] text-xs">
                  {idx + 1}
                </TableCell>

                <TableCell className="font-mono font-bold text-xs text-[var(--text-primary)]">
                  {item.item_code || item.code}
                </TableCell>

                <TableCell>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-xs text-[var(--text-primary)]">
                      {item.name_eng || item.name}
                    </span>
                    {isScreeningEvent(item) && <ScreeningBadge size="sm" />}
                  </div>
                  {item.name_mal && (
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {item.name_mal}
                    </div>
                  )}
                </TableCell>

                <TableCell>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <CategoryBadge category={item.phase || item.category || 'General'} />
                    {(() => {
                      const cat = (item.category || '').trim().toUpperCase();
                      if (!['A', 'B', 'C', 'D'].includes(cat)) return null;
                      const variant =
                        cat === 'A' ? 'success' : cat === 'C' ? 'purple' : cat === 'D' ? 'destructive' : 'saffron';
                      return (
                        <Badge variant={variant} size="sm" className="font-mono font-bold">
                          {cat}
                        </Badge>
                      );
                    })()}
                  </div>
                </TableCell>

                <TableCell>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant={effectiveMode === 'onstage' ? 'saffron' : 'outline'} size="sm">
                      {effectiveMode === 'onstage' ? 'Onstage' : 'Offstage'}
                    </Badge>
                    <Badge variant={item.point_type === 'group' ? 'purple' : 'secondary'} size="sm">
                      {item.point_type === 'group' ? 'Group' : 'Single'}
                    </Badge>
                  </div>
                </TableCell>

                <TableCell className="text-center">
                  <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                    {registrationsCount} Registered
                  </span>
                </TableCell>

                <TableCell className="text-center">
                  {isPublished ? (
                    <Badge variant="success" size="sm" className="font-semibold gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      <span>Published</span>
                    </Badge>
                  ) : isScored ? (
                    <Badge variant="purple" size="sm" className="font-semibold gap-1">
                      <Sparkles className="w-3 h-3 text-purple-400" />
                      <span>Draft</span>
                    </Badge>
                  ) : (
                    <Badge variant="outline" size="sm" className="text-[var(--text-muted)]">
                      Unscored
                    </Badge>
                  )}
                </TableCell>

                <TableCell className="text-right pr-6">
                  <Button
                    size="sm"
                    variant={isScored ? 'outline' : 'saffron'}
                    onClick={() => onSelectEvent(Number(item.item_id))}
                    className="font-bold text-xs gap-1.5 cursor-pointer shadow-2xs hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isScored ? 'Edit Results' : 'Enter Results'}</span>
                  </Button>
                </TableCell>
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );

  return (
    <div className="space-y-4">
      {/* Main Events List */}
      <Card>
        <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4">
          <div>
            <CardTitle className="text-base font-heading font-bold flex items-center gap-2 text-[var(--text-primary)] text-balance">
              <ClipboardPen className="w-4 h-4 text-[var(--f-saffron-text)]" />
              Event Results &amp; Score Entry
            </CardTitle>
            <CardDescription className="text-xs text-[var(--text-secondary)] mt-0.5">
              Enter places and grades to save as draft, then publish from the <strong>Result Publishing</strong> tab.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 flex-wrap tabular-nums">
            {isSelectedEventPublished && (
              <Badge variant="destructive" className="gap-1.5 px-3 py-1 font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>Results Published (Locked)</span>
              </Badge>
            )}
            <span className="text-xs font-mono text-[var(--text-muted)] bg-[var(--bg-subtle)] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)]">
              {filteredItems.length} / {items.length} Events
            </span>
          </div>
        </CardHeader>

        <EventFilterBar filters={filters} onChange={setFilters} phases={phases} />

        {/* Separate On-Stage & Off-Stage Events Sections */}
        <CardContent className="p-0 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {filters.mode !== 'offstage' && (
            <div>
              <div className="px-6 py-3 bg-amber-500/5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="saffron" size="sm">On-Stage</Badge>
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">
                    On-Stage Events
                  </span>
                </div>
                <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                  {onstageItems.length} Events
                </span>
              </div>
              <div className="overflow-x-auto">
                {renderEventsTable(onstageItems, 'No On-Stage events match the current filter.')}
              </div>
            </div>
          )}

          {filters.mode !== 'onstage' && (
            <div>
              <div className="px-6 py-3 bg-[var(--bg-subtle)]/60 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" size="sm">Off-Stage</Badge>
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">
                    Off-Stage Events
                  </span>
                </div>
                <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                  {offstageItems.length} Events
                </span>
              </div>
              <div className="overflow-x-auto">
                {renderEventsTable(offstageItems, 'No Off-Stage events match the current filter.')}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* The Interactive Scoring Popup Window (Modal) */}
      <ScoreEntryModal
        isOpen={Boolean(selectedEventId && selectedScoringItem)}
        onClose={() => onSelectEvent(null)}
        selectedEvent={selectedScoringItem}
        scoreRows={scoreRows}
        isLoading={isLoadingEventData}
        isSubmitting={isSubmittingScores}
        isPublished={isSelectedEventPublished}
        isLocked={isScoringLocked}
        onScoreRowChange={onScoreRowChange}
        onAddParticipant={onAddParticipant}
        onSaveScores={onSaveScores}
      />
    </div>
  );
}
