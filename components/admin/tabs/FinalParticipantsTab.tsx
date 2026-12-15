'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Card } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge, CategoryBadge, ItemModeBadge, ItemTypeBadge, ScreeningStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Award,
  Users,
  Search,
  Building2,
  Download,
  FileText,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Filter
} from 'lucide-react';
import {
  Item,
  College,
  Student,
  Registration,
  getEffectiveStageMode,
  isGeneralEvent,
  isScreeningEvent,
  isSpecialGroupEvent
} from '@/lib/types/fest';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { findStudentByIdentifier, getCanonicalChestNo } from '@/lib/utils/studentIdentity';
import { formatPdfItemMode, generateParticipantsListPdf, ParticipantPdfRow } from '@/lib/utils/participantsListPdf';
import { downloadCsv, getFilenameTimestamp } from '@/lib/utils/csvExport';

interface FinalParticipantRow {
  id: string;
  registration: Registration;
  student?: Student;
  college?: College;
  chestNo: string;
  cicNo: string;
  studentName: string;
  isLate: boolean;
}

export function FinalParticipantsTab() {
  const { festSettings, refreshKey, triggerRefresh } = useFest();

  const items = useMemo(() => festService.getItems(), [refreshKey]);
  const colleges = useMemo(() => festService.getColleges(), [refreshKey]);
  const students = useMemo(() => festService.getStudents(), [refreshKey]);
  const registrations = useMemo(() => festService.getRegistrations(), [refreshKey]);
  const lateRegistrations = useMemo(() => festService.getLateRegistrations(), [refreshKey]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhase, setSelectedPhase] = useState<string>('all');
  const [selectedCollege, setSelectedCollege] = useState<string>('all');
  const [selectedEventId, setSelectedEventId] = useState<string>('all');
  const [screeningOnly, setScreeningOnly] = useState<boolean>(false);
  const [expandedEventIds, setExpandedEventIds] = useState<Set<number>>(new Set());

  const hasFetchedAllRef = useRef(false);
  useEffect(() => {
    return () => {
      hasFetchedAllRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (hasFetchedAllRef.current) return;
    hasFetchedAllRef.current = true;
    let isMounted = true;
    festService
      .fetchRegistrationsForCollege(undefined)
      .then(() => {
        if (isMounted) triggerRefresh();
      })
      .catch(() => null);
    return () => {
      isMounted = false;
    };
  }, []);

  const collegeMap = useMemo(
    () => new Map(colleges.map(c => [Number(c.affl_no), c])),
    [colleges]
  );

  // Scope: Only On-Stage and General events
  const scopedEvents = useMemo(() => {
    return items
      .filter(item => getEffectiveStageMode(item) === 'onstage' || isGeneralEvent(item))
      .sort((a, b) => (a.item_code || a.code || '').localeCompare(b.item_code || b.code || ''));
  }, [items]);

  const scopedEventMap = useMemo(
    () => new Map(scopedEvents.map(i => [Number(i.item_id ?? i.id), i])),
    [scopedEvents]
  );

  const availablePhases = useMemo(() => {
    const set = new Set<string>();
    scopedEvents.forEach(ev => {
      const p = (ev.phase || ev.category || '').trim();
      if (p) set.add(p);
    });
    return Array.from(set).sort();
  }, [scopedEvents]);

  // Merge registrations + lateRegistrations, filtering screening events to qualified only
  const finalRowsByEvent = useMemo(() => {
    const map = new Map<number, FinalParticipantRow[]>();
    const seenPerEvent = new Map<number, Set<string>>();

    const addRegistration = (reg: Registration, isLate: boolean) => {
      const itmId = Number(reg.item_id);
      const item = scopedEventMap.get(itmId);
      if (!item) return;

      // For screening events, only qualified participants are part of the final list
      if (isScreeningEvent(item) && reg.screening_status !== 'qualified') {
        return;
      }

      const rawChest = String(reg.chest_no ?? '').trim();
      const rawCic = String((reg as any).cic_no ?? '').trim();
      const stu =
        reg.student ||
        (rawChest ? findStudentByIdentifier(students, rawChest) : undefined) ||
        (rawCic ? findStudentByIdentifier(students, rawCic) : undefined);
      const col = collegeMap.get(Number(reg.college_affl_no));

      const chestNo = rawChest || (stu ? getCanonicalChestNo(stu) : '') || '—';
      const cicNo =
        rawCic ||
        String(stu?.cic_no ?? stu?.admission_no ?? stu?.cic_number ?? '').trim() ||
        '—';
      const studentName =
        stu?.full_name ||
        stu?.name ||
        (isSpecialGroupEvent(item) ? col?.name || `College #${reg.college_affl_no}` : 'Participant');

      const dedupeKey =
        chestNo !== '—'
          ? `chest:${chestNo.toUpperCase()}`
          : cicNo !== '—'
            ? `cic:${cicNo.toUpperCase()}`
            : `reg:${reg.id || `${reg.college_affl_no}:${itmId}`}`;

      let seen = seenPerEvent.get(itmId);
      if (!seen) {
        seen = new Set<string>();
        seenPerEvent.set(itmId, seen);
      }
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);

      const list = map.get(itmId) || [];
      list.push({
        id: String(reg.id || `${itmId}-${dedupeKey}`),
        registration: reg,
        student: stu,
        college: col,
        chestNo,
        cicNo,
        studentName,
        isLate,
      });
      map.set(itmId, list);
    };

    registrations.forEach(r => addRegistration(r, false));
    lateRegistrations.forEach(lr => addRegistration(lr as unknown as Registration, true));

    // Sort participants inside each event by numeric chest no, then name
    map.forEach(rows => {
      rows.sort((a, b) => {
        const na = parseInt(a.chestNo.replace(/\D/g, ''), 10);
        const nb = parseInt(b.chestNo.replace(/\D/g, ''), 10);
        if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
        return a.chestNo.localeCompare(b.chestNo) || a.studentName.localeCompare(b.studentName);
      });
    });

    return map;
  }, [registrations, lateRegistrations, scopedEventMap, students, collegeMap]);

  // Apply UI filters
  const filteredEventGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return scopedEvents
      .filter(item => {
        const itmId = Number(item.item_id ?? item.id);
        if (selectedEventId !== 'all' && String(itmId) !== selectedEventId) return false;
        if (selectedPhase !== 'all') {
          const p = (item.phase || item.category || '').trim();
          if (p !== selectedPhase) return false;
        }
        if (screeningOnly && !isScreeningEvent(item)) return false;
        return true;
      })
      .map(item => {
        const itmId = Number(item.item_id ?? item.id);
        let rows = finalRowsByEvent.get(itmId) || [];

        if (selectedCollege !== 'all') {
          rows = rows.filter(r => String(r.registration.college_affl_no) === selectedCollege);
        }

        if (q) {
          const itemMatch =
            (item.name_eng || item.name || '').toLowerCase().includes(q) ||
            (item.item_code || item.code || '').toLowerCase().includes(q);
          if (!itemMatch) {
            rows = rows.filter(
              r =>
                r.studentName.toLowerCase().includes(q) ||
                r.chestNo.toLowerCase().includes(q) ||
                r.cicNo.toLowerCase().includes(q) ||
                (r.college?.name || '').toLowerCase().includes(q) ||
                (r.college?.code || r.college?.short_name || '').toLowerCase().includes(q)
            );
          }
        }

        return { item, rows };
      })
      .filter(group => group.rows.length > 0);
  }, [scopedEvents, finalRowsByEvent, selectedEventId, selectedPhase, selectedCollege, screeningOnly, searchQuery]);

  const stats = useMemo(() => {
    let totalParticipants = 0;
    let screeningEventsCount = 0;
    const collegeSet = new Set<number>();

    filteredEventGroups.forEach(({ item, rows }) => {
      if (isScreeningEvent(item)) screeningEventsCount++;
      totalParticipants += rows.length;
      rows.forEach(r => collegeSet.add(Number(r.registration.college_affl_no)));
    });

    return {
      eventCount: filteredEventGroups.length,
      screeningEventsCount,
      totalParticipants,
      collegeCount: collegeSet.size,
    };
  }, [filteredEventGroups]);

  const toggleExpand = (itemId: number) => {
    setExpandedEventIds(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedEventIds(new Set(filteredEventGroups.map(g => Number(g.item.item_id ?? g.item.id))));
  };

  const collapseAll = () => {
    setExpandedEventIds(new Set());
  };

  const handleExportCsv = () => {
    const headers = [
      'Event Code',
      'Event Name',
      'Phase / Category',
      'Mode',
      'Screening',
      'Chest No',
      'Student Name',
      'CIC No',
      'College Code',
      'College Name',
    ];

    const rows: (string | number)[][] = [];
    filteredEventGroups.forEach(({ item, rows: eventRows }) => {
      const isScr = isScreeningEvent(item);
      eventRows.forEach(r => {
        rows.push([
          item.item_code || item.code || String(item.item_id),
          item.name_eng || item.name || '',
          item.phase || item.category || '',
          getEffectiveStageMode(item) === 'onstage' ? 'On-Stage' : 'Off-Stage',
          isScr ? 'Qualified' : 'Regular',
          r.chestNo,
          r.studentName,
          r.cicNo,
          r.college?.short_name || r.college?.code || String(r.registration.college_affl_no),
          r.college?.name || `College #${r.registration.college_affl_no}`,
        ]);
      });
    });

    const ts = getFilenameTimestamp();
    downloadCsv(`final_participants_onstage_general_${ts}.csv`, headers, rows);
  };

  const handleExportPdf = () => {
    const pdfRows: ParticipantPdfRow[] = [];
    filteredEventGroups.forEach(({ item, rows: eventRows }) => {
      eventRows.forEach(r => {
        pdfRows.push({
          studentName: r.studentName,
          cicNo: r.cicNo,
          chestNo: r.chestNo,
          category: item.phase || item.category || '',
          itemName: item.name_eng || item.name || '',
          itemCode: item.item_code || item.code || String(item.item_id),
          itemType: item.item_type || item.point_type || 'Single',
          itemMode: formatPdfItemMode(item),
          blindCode: r.registration.code_letter || '—',
        });
      });
    });

    const selectedColObj = selectedCollege !== 'all' ? collegeMap.get(Number(selectedCollege)) : undefined;
    const doc = generateParticipantsListPdf({
      collegeName: selectedColObj?.name || 'All Participating Colleges (Final List)',
      collegeAfflNo: selectedColObj?.affl_no || 'ALL',
      participants: pdfRows,
      festName: festSettings?.fest_name || 'WSF ARTS FEST',
      filterSummary: 'Scope: On-Stage & General Events | Screening Events: Qualified Finalists Only',
    });

    const ts = getFilenameTimestamp();
    doc.save(`Final_Participants_OnStage_General_${ts}.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Header & Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[var(--bg-surface)] backdrop-blur-md p-5 rounded-2xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-heading font-bold text-[var(--text-primary)]">
                Final Participants List
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                On-Stage &amp; General events only — screening events include <strong className="text-emerald-600 dark:text-emerald-400">Qualified</strong> finalists only.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportCsv}
            disabled={filteredEventGroups.length === 0}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button
            size="sm"
            variant="saffron"
            onClick={handleExportPdf}
            disabled={filteredEventGroups.length === 0}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </Button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium">Active Events</div>
            <div className="text-lg font-heading font-bold text-[var(--text-primary)]">{stats.eventCount}</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium">Final Participants</div>
            <div className="text-lg font-heading font-bold text-[var(--text-primary)]">{stats.totalParticipants}</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium">Screening Events</div>
            <div className="text-lg font-heading font-bold text-[var(--text-primary)]">{stats.screeningEventsCount}</div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium">Colleges Represented</div>
            <div className="text-lg font-heading font-bold text-[var(--text-primary)]">{stats.collegeCount}</div>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search event, chest no, student, CIC, or college..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <select
            value={selectedPhase}
            onChange={e => setSelectedPhase(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          >
            <option value="all">All Phases / Categories</option>
            {availablePhases.map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <select
            value={selectedEventId}
            onChange={e => setSelectedEventId(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          >
            <option value="all">All On-Stage &amp; General Events</option>
            {scopedEvents.map(ev => {
              const id = Number(ev.item_id ?? ev.id);
              return (
                <option key={id} value={String(id)}>
                  {ev.item_code || ev.code} — {ev.name_eng || ev.name}
                </option>
              );
            })}
          </select>

          <select
            value={selectedCollege}
            onChange={e => setSelectedCollege(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          >
            <option value="all">All Colleges</option>
            {colleges
              .slice()
              .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
              .map(c => (
                <option key={c.affl_no} value={String(c.affl_no)}>
                  {c.name} ({c.affl_no})
                </option>
              ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={screeningOnly}
              onChange={e => setScreeningOnly(e.target.checked)}
              className="rounded border-[var(--border-subtle)] text-emerald-600 focus:ring-emerald-500"
            />
            <Filter className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>Show Screening Events Only (Qualified Finalists)</span>
          </label>

          <div className="flex items-center gap-2">
            <Button size="xs" variant="outline" onClick={expandAll}>
              Expand All
            </Button>
            <Button size="xs" variant="outline" onClick={collapseAll}>
              Collapse All
            </Button>
          </div>
        </div>
      </Card>

      {/* Event-Wise Final Participant Accordions */}
      {filteredEventGroups.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm text-[var(--text-muted)]">
            No final participants match the current filters.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredEventGroups.map(({ item, rows }) => {
            const itmId = Number(item.item_id ?? item.id);
            const isExpanded = expandedEventIds.has(itmId);
            const isScr = isScreeningEvent(item);

            return (
              <Card key={itmId} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleExpand(itmId)}
                  className="w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[var(--bg-subtle)]/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    )}
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-500/10 text-[var(--f-saffron-text)] border border-amber-500/25 shrink-0">
                      {item.item_code || item.code || itmId}
                    </span>
                    <span className="font-heading font-bold text-sm text-[var(--text-primary)] truncate">
                      {item.name_eng || item.name}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={item.phase || item.category || 'General'} size="sm" />
                    <ItemModeBadge mode={getEffectiveStageMode(item)} size="sm" />
                    <ItemTypeBadge type={item.item_type || item.point_type || 'Single'} size="sm" />
                    {isScr && (
                      <Badge variant="success" size="sm">
                        Screening: Qualified Only
                      </Badge>
                    )}
                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                      {rows.length} {rows.length === 1 ? 'Participant' : 'Participants'}
                    </span>
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-[var(--border-subtle)] overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12">#</TableHead>
                          <TableHead className="w-28">Chest No</TableHead>
                          <TableHead>Participant</TableHead>
                          <TableHead className="w-32">CIC / Adm No</TableHead>
                          <TableHead>College</TableHead>
                          <TableHead className="w-36 text-center">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((r, idx) => (
                          <TableRow key={r.id}>
                            <TableCell className="font-mono text-xs text-[var(--text-muted)]">
                              {idx + 1}
                            </TableCell>
                            <TableCell>
                              <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-amber-500/10 text-[var(--f-saffron-text)] border border-amber-500/25">
                                {r.chestNo}
                              </span>
                            </TableCell>
                            <TableCell className="font-heading font-semibold text-xs text-[var(--text-primary)]">
                              {r.studentName}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-[var(--text-secondary)]">
                              {r.cicNo}
                            </TableCell>
                            <TableCell className="text-xs text-[var(--text-secondary)]">
                              {r.college?.name || `College #${r.registration.college_affl_no}`}
                              {r.college?.affl_no ? (
                                <span className="ml-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                                  ({r.college.affl_no})
                                </span>
                              ) : null}
                            </TableCell>
                            <TableCell className="text-center">
                              {isScr ? (
                                <ScreeningStatusBadge status="qualified" size="sm" />
                              ) : (
                                <Badge variant="secondary" size="sm">
                                  Confirmed
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
