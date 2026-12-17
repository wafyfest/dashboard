'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Download,
  X,
  FileText,
  UserCheck,
  Loader2,
  Printer,
  Sparkles,
  AlertTriangle,
  Lock
} from 'lucide-react';
import { Student, College, Registration, FestSettings, Schedule, Item, isScreeningEvent } from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { createClient } from '@/lib/supabase/client';
import { generateAdmitCardPdf } from '@/lib/utils/admitCardPdf';
import { getCanonicalChestNo, registrationContainsStudent } from '@/lib/utils/studentIdentity';
import { getFilenameTimestamp } from '@/lib/utils/csvExport';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface AdmitCardTableProps {
  students: Student[];
  college?: College;
  collegeAfflNo: number;
  registrations: Registration[];
  festSettings?: FestSettings;
  schedules?: Schedule[];
  className?: string;
}

export function AdmitCardTable({
  students,
  college,
  collegeAfflNo,
  registrations,
  festSettings,
  schedules: propSchedules,
  className = ''
}: AdmitCardTableProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [localSchedules, setLocalSchedules] = useState<Schedule[]>(() =>
    propSchedules && propSchedules.length > 0 ? propSchedules : festService.getSchedules()
  );

  useEffect(() => {
    if (propSchedules && propSchedules.length > 0) {
      setLocalSchedules(propSchedules);
    } else {
      const cached = festService.getSchedules();
      if (cached.length > 0) {
        setLocalSchedules(cached);
      }
    }

    // Always refresh schedules from Supabase when not explicitly supplied by parent
    // so newly updated event dates/times appear immediately on Off-Stage/Combined Hall Tickets.
    if ((propSchedules && propSchedules.length > 0) || festSettings?.hall_ticket_mode === 'onstage') return;
    const client = createClient();
    if (!client) return;
    let cancelled = false;
    client
      .from('schedules')
      .select('*')
      .then(({ data }: { data: Schedule[] | null }) => {
        if (!cancelled && data && data.length > 0) {
          festService.setStorage('schedules', data);
          setLocalSchedules(data);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [propSchedules, festSettings?.hall_ticket_mode]);

  // Derive stable canonical chest number for each student
  const getChestNo = (student: Student): string => {
    return getCanonicalChestNo(student);
  };

  // Determine active Hall Ticket event scope from FestSettings ('offstage' | 'onstage' | 'both')
  const hallTicketMode =
    festSettings?.hall_ticket_mode === 'onstage' || festSettings?.hall_ticket_mode === 'both'
      ? festSettings.hall_ticket_mode
      : 'offstage';

  // When admin unlocks both modes ('both'), allow college to download Both, Off-Stage Only, or On-Stage Only
  const [selectedDownloadMode, setSelectedDownloadMode] = useState<'both' | 'offstage' | 'onstage'>('both');
  const effectiveHallTicketMode = hallTicketMode === 'both' ? selectedDownloadMode : hallTicketMode;

  // Filter registrations according to screening qualification & effective Hall Ticket mode
  const modeFilteredRegistrations = useMemo(() => {
    const itemsById = new Map<number, Item>();
    festService.getItems().forEach(it => {
      const idNum = Number(it.item_id ?? it.id);
      if (!Number.isNaN(idNum)) itemsById.set(idNum, it);
    });

    const eligibleRegs = (registrations || []).filter(r => {
      const item = r.item || itemsById.get(Number(r.item_id));
      const isScreening =
        isScreeningEvent(item) ||
        Boolean((r as any).is_screening) ||
        (item?.mode || (r as any).mode || '').toLowerCase().trim() === 'screening';
      if (isScreening && String(r.screening_status || '').trim().toLowerCase() !== 'qualified') {
        return false;
      }
      return true;
    });

    if (effectiveHallTicketMode === 'both') return eligibleRegs;
    return eligibleRegs.filter(r => {
      const item = r.item || itemsById.get(Number(r.item_id));
      const mode = (item?.mode || (r as any).mode || '').toLowerCase().trim();
      const isOnstage = mode === 'onstage' || mode === 'on_stage' || mode === 'on stage';
      return effectiveHallTicketMode === 'onstage' ? isOnstage : !isOnstage;
    });
  }, [registrations, effectiveHallTicketMode]);

  // Filter students to ONLY those who have active registrations matching the current mode (O(1) Set lookup)
  const registeredStudents = useMemo(() => {
    if (!students || students.length === 0 || !modeFilteredRegistrations || modeFilteredRegistrations.length === 0) {
      return [];
    }

    const registeredKeys = new Set<string>();
    const addKey = (val: string | number | null | undefined) => {
      const clean = String(val ?? '').trim().toUpperCase();
      if (!clean || clean === '—') return;
      registeredKeys.add(clean);
      const stripped = clean.replace(/^(ST-|CH-)/i, '');
      if (stripped) registeredKeys.add(stripped);
    };

    modeFilteredRegistrations.forEach(r => {
      addKey(r.chest_no);
      if ((r as any).cic_no) addKey((r as any).cic_no);
      if (r.student?.id) registeredKeys.add(r.student.id);
      addKey(r.student?.chest_no);
      addKey(r.student?.admission_no ?? r.student?.cic_no ?? r.student?.cic_number);
      r.participants?.forEach(p => {
        if (p.id) registeredKeys.add(p.id);
        addKey(p.chest_no);
        addKey(p.admission_no ?? p.cic_no ?? p.cic_number);
      });
    });

    return students.filter(student => {
      if (student.id && registeredKeys.has(student.id)) return true;
      const chest = getCanonicalChestNo(student).toUpperCase();
      if (chest !== '—' && registeredKeys.has(chest)) return true;
      const rawChest = String(student.chest_no ?? '').trim().toUpperCase();
      if (rawChest && registeredKeys.has(rawChest)) return true;
      const cic = String(student.admission_no ?? student.cic_no ?? student.cic_number ?? '').trim().toUpperCase();
      if (cic && registeredKeys.has(cic)) return true;
      return false;
    });
  }, [students, modeFilteredRegistrations]);

  // Search filter across Name, CIC No, or Chest No for registered students only
  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return registeredStudents;

    const tokens = query.split(/\s+/).filter(Boolean);

    return registeredStudents.filter(student => {
      const name = (student.name || student.full_name || '').toLowerCase();
      const cic = String(
        student.admission_no ?? student.cic_no ?? student.cic_number ?? ''
      ).toLowerCase();
      const chest = getChestNo(student).toLowerCase();

      return tokens.every(
        t => name.includes(t) || cic.includes(t) || chest.includes(t)
      );
    });
  }, [registeredStudents, searchQuery]);

  // Dynamic flags controlling Hall Ticket downloads (global FestSettings + per-college lock)
  const isGlobalHallTicketEnabled = Boolean(festSettings?.hall_ticket_download_enabled);
  const isCollegeHallTicketLocked = Boolean(college?.hall_ticket_locked);
  const isAdmitCardDownloadEnabled = isGlobalHallTicketEnabled && !isCollegeHallTicketLocked;
  const disabledReason = !isGlobalHallTicketEnabled
    ? 'Official hall ticket PDF generation is temporarily disabled by fest administration.'
    : 'Hall ticket downloads have been locked for your college by fest administration. Please contact the fest committee.';

  // Handle single student PDF download
  const handleDownload = async (student: Student, idx: number) => {
    if (!isAdmitCardDownloadEnabled) return;
    try {
      setDownloadingId(student.id || `idx-${idx}`);

      const itemsById = new Map<number, Item>();
      const allItems = festService.getItems();
      allItems.forEach(it => {
        const idNum = Number(it.item_id ?? it.id);
        if (!Number.isNaN(idNum)) itemsById.set(idNum, it);
      });

      // Filter registrations specifically for this student matching active Hall Ticket mode, deduplicated by item
      const studentScopedRegs = modeFilteredRegistrations.filter(r => registrationContainsStudent(r, student, students));
      const seenItems = new Set<string | number>();
      const studentRegs: Registration[] = [];
      for (const r of studentScopedRegs) {
        const resolvedItem = r.item || itemsById.get(Number(r.item_id));
        const key = r.item_id || resolvedItem?.item_code || resolvedItem?.id;
        if (key && !seenItems.has(key)) {
          seenItems.add(key);
          studentRegs.push(resolvedItem && !r.item ? { ...r, item: resolvedItem } : r);
        }
      }
      const chestNo = getChestNo(student);

      let schedulesForPdf: Schedule[] | undefined;
      if (effectiveHallTicketMode !== 'onstage') {
        schedulesForPdf = localSchedules.length > 0 ? localSchedules : festService.getSchedules();
        if (schedulesForPdf.length === 0) {
          const client = createClient();
          if (client) {
            const { data } = await client.from('schedules').select('*');
            if (data && data.length > 0) {
              festService.setStorage('schedules', data);
              setLocalSchedules(data);
              schedulesForPdf = data;
            }
          }
        }
      }

      const doc = await generateAdmitCardPdf({
        student,
        college,
        registrations: studentRegs,
        festSettings,
        chestNo,
        hallTicketMode: effectiveHallTicketMode,
        schedules: schedulesForPdf,
        items: allItems
      });

      const cleanName = (student.name || student.full_name || 'student')
        .replace(/[^a-zA-Z0-9]/g, '_')
        .toLowerCase();
      const cic = student.admission_no ?? student.cic_no ?? 'hall_ticket';

      const timestamp = getFilenameTimestamp();
      doc.save(`Hall_Ticket_${cleanName}_${cic}_${timestamp}.pdf`);
    } catch (err) {
      console.error('Error generating PDF:', err);
    } finally {
      setTimeout(() => {
        setDownloadingId(null);
      }, 600);
    }
  };

  // Handle download all filtered hall tickets into individual files
  const handleDownloadAll = async () => {
    if (!isAdmitCardDownloadEnabled || filteredStudents.length === 0) return;
    for (let i = 0; i < Math.min(filteredStudents.length, 25); i++) {
      const stu = filteredStudents[i];
      await handleDownload(stu, i);
    }
  };

  return (
    <Card className={`[box-shadow:var(--shadow-card),var(--glass-highlight)] ${className}`}>
      {/* Header section with Bulk Download Button */}
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--f-saffron)] shadow-[0_0_8px_var(--f-saffron)]" />
            </span>
            <CardTitle className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--text-primary)]">
              Hall Ticket Generation
            </CardTitle>
          </div>
          <CardDescription className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-sans">
            Download the official hall ticket for any registered participant from your college.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {hallTicketMode === 'both' ? (
            <div className="inline-flex items-center p-0.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
              {(
                [
                  { id: 'both', label: 'All Events' },
                  { id: 'offstage', label: 'Off-Stage' },
                  { id: 'onstage', label: 'On-Stage' },
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedDownloadMode(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-heading font-bold transition-colors ${
                    selectedDownloadMode === opt.id
                      ? 'bg-[var(--f-saffron)] text-[#090d1a] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <Badge variant="default" size="md" className="font-mono font-bold uppercase">
              {hallTicketMode === 'onstage' ? 'On-Stage Only' : 'Off-Stage Only'}
            </Badge>
          )}
          <Badge variant="saffron" size="md" className="font-mono font-bold">
            {registeredStudents.length} Registered
          </Badge>
          <Button
            variant={isAdmitCardDownloadEnabled ? 'saffron' : 'secondary'}
            size="sm"
            onClick={handleDownloadAll}
            disabled={!isAdmitCardDownloadEnabled || filteredStudents.length === 0 || downloadingId !== null}
            title={isAdmitCardDownloadEnabled ? "Batch Download Filtered Hall Tickets" : "Hall ticket download is temporarily disabled"}
            className={`font-heading font-bold ${!isAdmitCardDownloadEnabled ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            {!isAdmitCardDownloadEnabled ? (
              <Lock className="w-4 h-4 mr-1.5" />
            ) : (
              <Printer className="w-4 h-4 mr-1.5" />
            )}
            Batch Download (PDF)
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!isAdmitCardDownloadEnabled && (
          <div className="flex items-center gap-2.5 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-sans">
              <strong className="font-heading font-bold">Hall Ticket Downloads Disabled:</strong> {disabledReason}
            </span>
          </div>
        )}

        {/* Search Bar with Glass Surface */}
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by Name, CIC No, or Chest No..."
            className="w-full bg-[var(--bg-subtle)]/75 hover:bg-[var(--bg-surface)] focus:bg-[var(--bg-surface)] border border-[var(--border-medium)] focus:border-[var(--f-saffron)] rounded-xl pl-10 pr-10 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/30 transition-all font-sans font-medium"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Modern Glass Table */}
        <Table containerClassName="rounded-xl border border-[var(--border-subtle)] overflow-x-auto">
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 whitespace-nowrap">#</TableHead>
              <TableHead className="w-[38%]">Participant Name</TableHead>
              <TableHead className="whitespace-nowrap">CIC Identifier</TableHead>
              <TableHead className="whitespace-nowrap">Chest Number</TableHead>
              <TableHead className="whitespace-nowrap text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredStudents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-[var(--text-muted)]">
                  <div className="max-w-md mx-auto space-y-2">
                    <UserCheck className="w-8 h-8 mx-auto text-[var(--text-muted)] opacity-50" />
                    <p className="font-heading font-semibold text-[var(--text-secondary)]">
                      {searchQuery
                        ? `No registered participants matching "${searchQuery}"`
                        : 'No registered participants found. Hall tickets are generated only for students registered in events.'}
                    </p>
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="text-xs text-[var(--f-saffron-text)] hover:underline font-semibold font-sans"
                      >
                        Clear search filter
                      </button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filteredStudents.map((student, idx) => {
                const cicNumber =
                  student.admission_no ??
                  student.cic_no ??
                  student.cic_number ??
                  '—';
                const chestNo = getChestNo(student);
                const isDownloading = downloadingId === (student.id || `idx-${idx}`);

                return (
                  <TableRow key={student.id || `stu-${idx}`}>
                    <TableCell className="font-mono text-xs text-[var(--text-muted)]">
                      {idx + 1}
                    </TableCell>
                    <TableCell>
                      <div className="font-heading font-bold text-[var(--text-primary)] uppercase tracking-wide text-xs sm:text-sm">
                        {student.name || student.full_name || 'N/A'}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono font-semibold text-[var(--text-secondary)] text-xs sm:text-sm tracking-wider">
                      {cicNumber}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] text-xs sm:text-sm tracking-wider px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25">
                        {chestNo}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant={isAdmitCardDownloadEnabled ? 'saffron' : 'secondary'}
                        size="xs"
                        onClick={() => isAdmitCardDownloadEnabled && handleDownload(student, idx)}
                        disabled={!isAdmitCardDownloadEnabled || isDownloading}
                        title={isAdmitCardDownloadEnabled ? 'Download Student Hall Ticket PDF' : 'Hall ticket download is temporarily disabled'}
                        className={!isAdmitCardDownloadEnabled ? 'cursor-not-allowed opacity-60' : undefined}
                      >
                        {isDownloading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Saving...</span>
                          </>
                        ) : !isAdmitCardDownloadEnabled ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Disabled</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </>
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {/* Footer info */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--text-muted)] pt-2 px-1">
          <div>
            Showing <strong className="text-[var(--text-primary)] font-mono">{filteredStudents.length}</strong> of{' '}
            <strong className="text-[var(--text-primary)] font-mono">{registeredStudents.length}</strong> registered participants
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Hall tickets include candidate identity, category, and participating events roster.
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
