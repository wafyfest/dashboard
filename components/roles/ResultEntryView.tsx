'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { Badge } from '../ui/badge';
import {
  Radio,
  ClipboardPen,
  Globe,
  FileCheck2,
  Search,
  Filter,
  CheckCircle2,
  RefreshCw,
  Layers,
  Users,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import {
  Item,
  StageStatus,
  isScreeningEvent,
  isSubmissionEvent,
  isNonTabulationEvent,
  isSpecialGroupEvent,
  isCampaignSettingEvent,
  getEffectiveStageMode,
  normalizeCategoryKey,
  hasResultPlaceOrGrade,
} from '@/lib/types/fest';
import { findStudentByIdentifier, getCanonicalChestNo } from '@/lib/utils/studentIdentity';
import { TilePattern } from '@/components/fest/FestPattern';
import { computeAutoScheduleStatus } from '@/lib/utils/scheduleStatus';
import { EventStatusTab } from '../result-entry/tabs/EventStatusTab';
import { ScoreEntryTab, ScoreEntryRow } from '../result-entry/tabs/ScoreEntryTab';
import { ResultPublishingTab } from '../result-entry/tabs/ResultPublishingTab';
import { ResultVerificationTab } from '../result-entry/tabs/ResultVerificationTab';
import { ResultAnalyseTab } from '../result-entry/tabs/ResultAnalyseTab';
import { PointTableTab } from '../result-entry/tabs/PointTableTab';
import { StudentPointsTab } from '../result-entry/tabs/StudentPointsTab';
import { CollegeResultsTab } from '../result-entry/tabs/CollegeResultsTab';
import { ClassResultsTab } from '../result-entry/tabs/ClassResultsTab';

export type ResultEntryTab = 'event-status' | 'score-entry' | 'result-publishing' | 'result-verification' | 'result-analyse' | 'student-points' | 'college-results' | 'class-results' | 'point-table';
export type ResultEntryTabType = ResultEntryTab;

interface ResultEntryViewProps {
  activeTab?: ResultEntryTabType;
  onTabChange?: (tab: ResultEntryTabType) => void;
}

export function ResultEntryView({ activeTab = 'event-status', onTabChange }: ResultEntryViewProps) {
  const { refreshKey, triggerRefresh, currentRole } = useFest();

  // Core fest data
  const items = useMemo(() => festService.getItems(), [refreshKey]);
  const schedules = useMemo(() => festService.getSchedules(), [refreshKey]);
  const stages = useMemo(() => festService.getStages(), [refreshKey]);
  const allRegistrations = useMemo(() => festService.getRegistrations(), [refreshKey]);
  const allCodeLetters = useMemo(() => festService.getCodeLetters(), [refreshKey]);
  const colleges = useMemo(() => festService.getColleges(), [refreshKey]);
  const students = useMemo(() => festService.getStudents(), [refreshKey]);
  const allResults = useMemo(() => festService.getResults(), [refreshKey]);
  const aggregatedResults = useMemo(() => festService.getAggregatedEventResults(), [refreshKey, allResults]);

  // State: Score Entry Console
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [scoreRows, setScoreRows] = useState<ScoreEntryRow[]>([]);
  const [isLoadingEventData, setIsLoadingEventData] = useState(false);
  const [isSubmittingScores, setIsSubmittingScores] = useState(false);
  const [isRefreshingData, setIsRefreshingData] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  const showTemporaryMessage = (msg: string) => {
    setActionSuccessMessage(msg);
    setTimeout(() => setActionSuccessMessage(null), 3000);
  };

  // Distinct canonical phases for filtering
  const distinctPhases = useMemo(() => {
    const defaultPhases = ['Foundation', 'Thamheediyya', 'Aliya', 'PG', 'General', 'Special', 'Special - Foundation'];
    const set = new Set<string>(defaultPhases);
    items.forEach(i => {
      const p = i.phase || i.category;
      if (p && !['A', 'B', 'C', 'D'].includes(p.trim().toUpperCase())) {
        set.add(p);
      }
    });
    return Array.from(set);
  }, [items]);

  // Global status counts across all festival events
  const globalStatusCounts = useMemo(() => {
    let unscored = 0;
    let scoredDraft = 0;
    let published = 0;

    items.forEach(itm => {
      const itmResults = allResults.filter(r => Number(r.item_id) === Number(itm.item_id));
      if (itmResults.some(r => Boolean(r.published))) {
        published++;
      } else if (itmResults.length > 0) {
        scoredDraft++;
      } else {
        unscored++;
      }
    });

    return {
      total: items.length,
      unscored,
      scoredDraft,
      published,
    };
  }, [items, allResults]);

  // Initial live sync for results and points matrix (runs once on mount and triggers UI refresh)
  useEffect(() => {
    let active = true;
    Promise.all([
      festService.fetchResults(undefined, true),
      festService.fetchPointsMatrix(),
    ]).then(() => {
      if (active) triggerRefresh();
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleRefreshFestData = async () => {
    if (isRefreshingData) return;
    setIsRefreshingData(true);
    try {
      await Promise.all([
        festService.syncWithSupabase(undefined, true),
        festService.fetchResults(undefined, true),
        festService.fetchPointsMatrix(),
      ]);
      triggerRefresh();
      showTemporaryMessage('Fest data synced with server.');
    } catch (err: any) {
      alert(err?.message || 'Failed to refresh fest data');
    } finally {
      setIsRefreshingData(false);
    }
  };

  // Format date helper
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'TBD';
    const d = new Date(dateStr);
    return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
  };

  // Format time helper
  const formatTime = (dateStr?: string | null) => {
    if (!dateStr) return 'TBD';
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  // -------------------------------------------------------------
  // TAB 1: EVENT STATUS DATA
  // -------------------------------------------------------------
  const filteredEventStatusList = useMemo(() => {
    return items
      .map(item => {
        const sch = schedules.find(s => Number(s.item_id) === Number(item.item_id));
        const stage = stages.find(st => Number(st.stage_number) === Number(sch?.stage_number));
        const eventResults = allResults.filter(r => Number(r.item_id) === Number(item.item_id));
        const isScored = eventResults.length > 0;
        const isPublished = eventResults.some(r => Boolean(r.published));
        return {
          item,
          schedule: sch,
          stage,
          status: sch?.status || 'Upcoming',
          isScored,
          isPublished,
        };
      })
      .sort((a, b) => {
        const codeA = a.item.item_code || a.item.code || '';
        const codeB = b.item.item_code || b.item.code || '';
        return codeA.localeCompare(codeB);
      });
  }, [items, schedules, stages, allResults]);

  const handleUpdateEventStatus = async (itemId: number, value: string) => {
    try {
      if (value === '__AUTO__') {
        const sch = festService.getSchedules().find(s => Number(s.item_id) === itemId);
        const autoStatus = computeAutoScheduleStatus(sch?.starting, sch?.ending, Date.now());
        await festService.updateScheduleStatus(itemId, autoStatus, { statusOverride: false });
        showTemporaryMessage(`Event status reset to Auto (${autoStatus.replace(/_/g, ' ')})`);
      } else {
        const newStatus = value as StageStatus;
        await festService.updateScheduleStatus(itemId, newStatus, { statusOverride: true });
        showTemporaryMessage(`Manual override: "${newStatus.replace(/_/g, ' ')}"`);
      }
      triggerRefresh();
    } catch (err: any) {
      alert(err.message || 'Error updating status');
    }
  };

  // -------------------------------------------------------------
  // TAB 2: SCORE ENTRY DATA
  // -------------------------------------------------------------
  const filteredScoreEntryItems = useMemo(() => {
    return items
      .map(item => {
        const sch = schedules.find(s => Number(s.item_id) === Number(item.item_id));
        const regs = allRegistrations.filter(
          r => Number(r.item_id) === Number(item.item_id) &&
            (!isScreeningEvent(item) || r.screening_status === 'qualified')
        );
        const codes = allCodeLetters.filter(c => Number(c.item_id) === Number(item.item_id));
        const eventResults = allResults.filter(r => Number(r.item_id) === Number(item.item_id));
        const isScored = eventResults.length > 0;
        const isPublished = eventResults.some(r => Boolean(r.published));

        return {
          item,
          schedule: sch,
          registrationsCount: regs.length,
          codesCount: codes.length,
          isScored,
          isPublished,
          status: sch?.status || 'Upcoming',
        };
      })
      .sort((a, b) => (a.item.item_code || '').localeCompare(b.item.item_code || ''));
  }, [items, schedules, allRegistrations, allCodeLetters, allResults]);

  const selectedScoringItem = items.find(i => Number(i.item_id) === Number(selectedEventId));
  const isSelectedEventPublished = useMemo(() => {
    if (!selectedEventId) return false;
    return allResults.some(r => Number(r.item_id) === Number(selectedEventId) && Boolean(r.published));
  }, [selectedEventId, allResults]);
  const isScoringLocked = isSelectedEventPublished && currentRole !== 'admin';

  // When an event is selected, force-fetch fresh participants, code letters, and existing results
  useEffect(() => {
    if (!selectedEventId) return;
    let isCancelled = false;
    setIsLoadingEventData(true);

    Promise.all([
      festService.fetchEventParticipantsData(selectedEventId, { force: true }),
      festService.fetchResults(selectedEventId, true),
      festService.fetchPointsMatrix(),
    ]).then(([participantsData, fetchedResults]) => {
      if (isCancelled) return;

      const latestItems = festService.getItems();
      const targetItem = latestItems.find(i => Number(i.item_id) === Number(selectedEventId)) || selectedScoringItem;
      const latestStudents = festService.getStudents();
      const latestColleges = festService.getColleges();
      const codeLetters = participantsData?.codeLetters || festService.getCodeLetters(selectedEventId);
      const existingResults = (fetchedResults || []).filter(r => Number(r.item_id) === Number(selectedEventId));

      // Build rows directly from registered participants / chest numbers (attach code_letter if allotted)
      const isGroup = targetItem?.point_type === 'group' || targetItem?.item_type === 'Group';
      const regs = (participantsData?.registrations || festService.getRegistrations()).filter(
        r => Number(r.item_id) === Number(selectedEventId) &&
          (!isScreeningEvent(targetItem) || r.screening_status === 'qualified')
      );

      // Deduplicate by college_affl_no for group events, or chest_no for single events
      const seen = new Set<string>();
      const uniqueRegs = regs.filter(r => {
        const key = isGroup && r.college_affl_no != null
          ? `col-${r.college_affl_no}`
          : ((r.chest_no || '').trim().toUpperCase() || `col-${r.college_affl_no}`);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      // Sort unique registrations by numeric or string chest number (or college affl no)
      uniqueRegs.sort((a, b) => {
        const chestA = parseInt((a.chest_no || '').replace(/\D/g, ''), 10);
        const chestB = parseInt((b.chest_no || '').replace(/\D/g, ''), 10);
        if (!isNaN(chestA) && !isNaN(chestB)) return chestA - chestB;
        return (a.chest_no || '').localeCompare(b.chest_no || '');
      });

      const matchedResultKeys = new Set<string>();

      const initialRows: ScoreEntryRow[] = uniqueRegs.map(reg => {
        const cleanChest = (reg.chest_no || '').trim().toUpperCase();
        const activeRound = reg.round2_qualified ? 2 : 1;
        const roundCodes = codeLetters.filter(c => Number(c.round || 1) === activeRound);
        const matchingCode = isGroup
          ? (roundCodes.find(c => Number(c.college_affl_no) === Number(reg.college_affl_no)) ||
             codeLetters.find(c => Number(c.college_affl_no) === Number(reg.college_affl_no)))
          : (cleanChest
              ? (roundCodes.find(c => (c.chest_no || '').trim().toUpperCase() === cleanChest) ||
                 codeLetters.find(c => (c.chest_no || '').trim().toUpperCase() === cleanChest))
              : undefined);
        const rawRegCode = activeRound === 2 ? (reg.round2_code_letter || reg.code_letter) : reg.code_letter;
        const allottedCode = ((rawRegCode || matchingCode?.code_letter || '') as string).trim().toUpperCase();

        const existing = existingResults.find(r =>
          (isGroup && Number(r.college_affl_no) === Number(reg.college_affl_no)) ||
          (cleanChest && (r.chest_no || '').trim().toUpperCase() === cleanChest) ||
          (allottedCode && (r.code_letter || '').trim().toUpperCase() === allottedCode) ||
          (Number(r.college_affl_no) === Number(reg.college_affl_no) && isSpecialGroupEvent(targetItem))
        );
        if (existing) {
          const rKey = `${(existing.chest_no || '').trim().toUpperCase()}::${(existing.code_letter || '').trim().toUpperCase()}::${existing.college_affl_no ?? ''}`;
          matchedResultKeys.add(rKey);
        }

        const stu = isGroup
          ? undefined
          : (reg.student || (cleanChest ? findStudentByIdentifier(latestStudents, reg.cic_no || cleanChest, reg.college_affl_no) : undefined));
        const col = reg.college || latestColleges.find(c => Number(c.affl_no) === Number(reg.college_affl_no));
        const groupChestNos = isGroup
          ? Array.from(
              new Set(
                regs
                  .filter(r => Number(r.college_affl_no) === Number(reg.college_affl_no))
                  .map(r => {
                    const cNo = (r.chest_no || '').trim().toUpperCase();
                    if (cNo) return cNo;
                    const s = r.student || (r.cic_no ? findStudentByIdentifier(latestStudents, r.cic_no, r.college_affl_no) : undefined);
                    const canon = s ? getCanonicalChestNo(s) : '';
                    return canon && canon !== '—' ? canon.toUpperCase() : '';
                  })
                  .filter(Boolean)
              )
            ).sort((a, b) => {
              const na = parseInt(a.replace(/\D/g, ''), 10);
              const nb = parseInt(b.replace(/\D/g, ''), 10);
              if (!isNaN(na) && !isNaN(nb)) return na - nb;
              return a.localeCompare(b);
            })
          : undefined;

        const marks = existing?.mark_percentage !== null && existing?.mark_percentage !== undefined ? Number(existing.mark_percentage) : 0;
        const grade = existing?.grade || 'None';
        const rank = existing?.rank ? Number(existing.rank) : null;
        const pts = isNonTabulationEvent(targetItem)
          ? 0
          : existing?.points !== null && existing?.points !== undefined
            ? Number(existing.points)
            : festService.calculatePoints(targetItem?.phase, targetItem?.category, grade, rank, targetItem?.tabulation, isGroup, targetItem);

        return {
          code_letter: existing?.code_letter || allottedCode || '',
          chest_no: cleanChest || undefined,
          groupChestNos,
          college_affl_no: Number(reg.college_affl_no),
          studentName: isGroup
            ? (col?.name || `College #${reg.college_affl_no}`)
            : (stu?.full_name || stu?.name || (isSpecialGroupEvent(targetItem) ? col?.name : undefined)),
          collegeName: col?.name,
          collegeCode: col?.short_name || col?.code,
          mark_percentage: marks,
          grade,
          rank,
          points: pts,
        };
      });

      // Preserve any previously scored result rows whose registration wasn't matched so saving doesn't silently drop them
      for (const existing of existingResults) {
        const rKey = `${(existing.chest_no || '').trim().toUpperCase()}::${(existing.code_letter || '').trim().toUpperCase()}::${existing.college_affl_no ?? ''}`;
        if (matchedResultKeys.has(rKey)) continue;
        if (!hasResultPlaceOrGrade(existing) && !(Number(existing.points) > 0)) continue;

        const cleanChest = (existing.chest_no || '').trim().toUpperCase();
        const col = latestColleges.find(c => Number(c.affl_no) === Number(existing.college_affl_no));
        const stu = !isGroup && cleanChest
          ? findStudentByIdentifier(latestStudents, cleanChest, existing.college_affl_no || undefined)
          : undefined;
        initialRows.push({
          code_letter: (existing.code_letter || '').trim().toUpperCase(),
          chest_no: cleanChest || undefined,
          college_affl_no: existing.college_affl_no != null ? Number(existing.college_affl_no) : undefined,
          studentName: isGroup
            ? (col?.name || `College #${existing.college_affl_no}`)
            : (stu?.full_name || stu?.name || (isSpecialGroupEvent(targetItem) ? col?.name : (cleanChest && !/^\d+$/.test(cleanChest) ? cleanChest : undefined))),
          collegeName: col?.name,
          collegeCode: col?.short_name || col?.code,
          mark_percentage: existing.mark_percentage != null ? Number(existing.mark_percentage) : 0,
          grade: existing.grade || 'None',
          rank: existing.rank ? Number(existing.rank) : null,
          points: Number(existing.points) || 0,
        });
      }

      setScoreRows(initialRows);
      setIsLoadingEventData(false);
    }).catch(err => {
      console.error(err);
      if (!isCancelled) setIsLoadingEventData(false);
    });

    return () => {
      isCancelled = true;
    };
  }, [selectedEventId]);

  // Handle score row edits with live automatic points calculation
  const handleScoreRowChange = (
    index: number,
    field: 'mark_percentage' | 'grade' | 'rank',
    value: any
  ) => {
    setScoreRows(prev => {
      const updated = [...prev];
      const target = { ...updated[index] };

      const isCampaign = isCampaignSettingEvent(selectedScoringItem);

      if (field === 'mark_percentage') {
        const num = Math.min(100, Math.max(0, parseFloat(value) || 0));
        target.mark_percentage = num;
        if (isCampaign) {
          target.grade = num >= 80 ? 'A' : num >= 65 ? 'B' : num >= 50 ? 'C' : 'None';
        } else if (!target.grade || target.grade === 'Auto' || target.grade === 'None') {
          if (num > 0) {
            target.grade = num >= 90 ? 'A+' : num >= 80 ? 'A' : num >= 70 ? 'B' : 'C';
          }
        }
      } else if (field === 'grade') {
        target.grade = value;
      } else if (field === 'rank') {
        target.rank = value === '' || value === 'none' ? null : Number(value);
      }

      target.points = festService.calculatePoints(
        selectedScoringItem?.phase,
        selectedScoringItem?.category,
        target.grade,
        target.rank,
        selectedScoringItem?.tabulation,
        selectedScoringItem?.point_type === 'group' || selectedScoringItem?.item_type === 'Group',
        selectedScoringItem
      );

      updated[index] = target;
      return updated;
    });
  };

  const handleAddScoreParticipant = (newRow: ScoreEntryRow) => {
    setScoreRows(prev => {
      const cleanNew = (newRow.chest_no || '').trim().toUpperCase();
      if (cleanNew && prev.some(r => (r.chest_no || '').trim().toUpperCase() === cleanNew)) {
        return prev;
      }
      return [newRow, ...prev];
    });
  };

  const handleSaveScores = async () => {
    if (!selectedEventId) return;
    if (isScoringLocked) {
      alert('Published results are locked. Unpublish the event first or ask an Admin to edit.');
      return;
    }
    if (scoreRows.length === 0) {
      alert('No participants or code letters available to score.');
      return;
    }

    const hasAnyScoredRow = scoreRows.some(r => hasResultPlaceOrGrade(r) || Number(r.mark_percentage) > 0);
    const hadExistingRows = allResults.some(r => Number(r.item_id) === Number(selectedEventId));
    if (!hasAnyScoredRow && !hadExistingRows) {
      alert('Assign at least one Place, Grade, or Mark before saving draft scores.');
      return;
    }

    setIsSubmittingScores(true);
    try {
      const payloadRows = hasAnyScoredRow ? scoreRows : [];
      const res = await festService.submitResultEntry(selectedEventId, payloadRows, false);
      if (res.success) {
        showTemporaryMessage(
          hasAnyScoredRow
            ? 'Scores successfully saved as draft! Go to the Result Publishing tab to publish.'
            : 'Draft scores cleared.'
        );
        setSelectedEventId(null);
        triggerRefresh();
      } else {
        alert(res.error || 'Failed to save scores');
      }
    } catch (err: any) {
      alert(err.message || 'Error saving scores');
    } finally {
      setIsSubmittingScores(false);
    }
  };

  // -------------------------------------------------------------
  // TAB 3: RESULT PUBLISHING DATA
  // -------------------------------------------------------------
  const filteredPublishingList = aggregatedResults;

  const handleTogglePublish = async (itemId: number, currentPublishedState: boolean) => {
    try {
      const newState = !currentPublishedState;
      const success = await festService.publishResult(itemId, newState);
      if (success) {
        showTemporaryMessage(
          newState
            ? 'Results successfully published to the official public board!'
            : 'Results successfully unpublished to draft mode.'
        );
        triggerRefresh();
      } else {
        alert('Failed to update result publication state.');
      }
    } catch (err: any) {
      alert(err.message || 'Error publishing result');
    }
  };

  // -------------------------------------------------------------
  // TAB 4: RESULT VERIFICATION DATA
  // -------------------------------------------------------------
  const filteredVerificationList = useMemo(() => {
    return aggregatedResults
      .map(agg => {
        const isGroupEvent = agg.item?.point_type === 'group' || agg.item?.item_type === 'Group';
        const enrichedParticipants = agg.results.map(res => {
          const col = colleges.find(c => Number(c.affl_no) === Number(res.college_affl_no));
          const isInstitutional = (res.chest_no && res.chest_no.startsWith('COL-')) || isSpecialGroupEvent(agg.item);
          const isGroup = isGroupEvent || isInstitutional;
          const stu = !isGroup ? findStudentByIdentifier(students, res.chest_no, res.college_affl_no || undefined) : undefined;

          const teamChestNos = isGroup && !isInstitutional
            ? Array.from(
                new Set(
                  allRegistrations
                    .filter(
                      r =>
                        Number(r.item_id) === Number(agg.item_id) &&
                        Number(r.college_affl_no) === Number(res.college_affl_no)
                    )
                    .map(r => {
                      const cNo = (r.chest_no || '').trim().toUpperCase();
                      if (cNo) return cNo;
                      const member = r.student || (r.cic_no ? findStudentByIdentifier(students, r.cic_no, r.college_affl_no) : undefined);
                      const canon = member ? getCanonicalChestNo(member) : '';
                      return canon && canon !== '—' ? canon.toUpperCase() : '';
                    })
                    .filter(Boolean)
                )
              ).sort((a, b) => {
                const na = parseInt(a.replace(/\D/g, ''), 10);
                const nb = parseInt(b.replace(/\D/g, ''), 10);
                if (!isNaN(na) && !isNaN(nb)) return na - nb;
                return a.localeCompare(b);
              })
            : [];

          const stuChest = stu ? getCanonicalChestNo(stu) : '';
          return {
            ...res,
            studentName: isGroup
              ? `${col?.name || `College #${res.college_affl_no}`} (${isInstitutional ? 'Institutional Entry' : 'Group Team'})`
              : (stu?.full_name || stu?.name || `Candidate (${res.chest_no || res.code_letter})`),
            collegeName: col?.name || `College #${res.college_affl_no || 'N/A'}`,
            collegeShortName: col?.short_name || col?.code || col?.name || `College #${res.college_affl_no || 'N/A'}`,
            collegeCode: col?.code || col?.short_name || `#${res.college_affl_no || ''}`,
            displayChestNo:
              teamChestNos.length > 0
                ? teamChestNos.join(', ')
                : ((stuChest && stuChest !== '—') ? stuChest : (res.chest_no || '—')),
          };
        });

        const totalPoints = agg.results.reduce((sum, r) => sum + (Number(r.points) || 0), 0);

        return {
          ...agg,
          enrichedParticipants,
          totalPoints,
        };
      });
  }, [aggregatedResults, colleges, students, allRegistrations]);

  return (
    <div className="space-y-6">
      {/* Toast Alert Message */}
      {actionSuccessMessage && (
        <div className="fixed top-20 right-6 z-50 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-emerald-500/40 px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-semibold [box-shadow:var(--shadow-elevated),var(--glass-highlight)]">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{actionSuccessMessage}</span>
          </div>
        </div>
      )}

      {/* Division Header (individual filters live inside each tab) */}
      {activeTab !== 'point-table' && activeTab !== 'student-points' && activeTab !== 'college-results' && activeTab !== 'class-results' && (!selectedEventId || activeTab !== 'score-entry') && (
        <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 [box-shadow:var(--shadow-card),var(--glass-highlight)]">
          <TilePattern id="result-entry-hero-pattern" className="opacity-10 text-[var(--f-saffron)]" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] flex items-center justify-center font-bold text-lg shrink-0">
                {activeTab === 'event-status' && <Radio className="w-6 h-6 text-emerald-500" />}
                {activeTab === 'score-entry' && <ClipboardPen className="w-6 h-6 text-[var(--f-saffron-text)]" />}
                {activeTab === 'result-publishing' && <Globe className="w-6 h-6 text-sky-500" />}
                {activeTab === 'result-verification' && <FileCheck2 className="w-6 h-6 text-teal-600 dark:text-teal-400" />}
                {activeTab === 'result-analyse' && <TrendingUp className="w-6 h-6 text-emerald-500" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase font-mono tracking-widest text-[var(--f-saffron-text)] font-bold">
                    RESULT ENTRY DIVISION
                  </span>
                  <Badge variant="saffron" size="sm">
                    {activeTab === 'event-status' && 'LIVE TIMETABLE'}
                    {activeTab === 'score-entry' && 'SCORING CONSOLE'}
                    {activeTab === 'result-publishing' && 'OFFICIAL RELEASE'}
                    {activeTab === 'result-verification' && 'AUDIT & VERIFICATION'}
                    {activeTab === 'result-analyse' && 'STANDINGS & STRATEGY'}
                  </Badge>
                </div>
                <h2 className="text-xl font-heading font-black text-[var(--text-primary)] tracking-tight mt-0.5 text-balance">
                  {activeTab === 'event-status' && 'Event Status Management'}
                  {activeTab === 'score-entry' && 'Score Entry Console'}
                  {activeTab === 'result-publishing' && 'Result Publishing Registry'}
                  {activeTab === 'result-verification' && 'Result Verification & Standings'}
                  {activeTab === 'result-analyse' && 'Result Analyse & Strategy Simulator'}
                </h2>
                {/* Live Status Counts Pill Summary */}
                <div className="flex items-center gap-1.5 mt-2 flex-wrap tabular-nums">
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    Total: {globalStatusCounts.total}
                  </span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/30">
                    Unscored: {globalStatusCounts.unscored}
                  </span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                    Draft: {globalStatusCounts.scoredDraft}
                  </span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    Published: {globalStatusCounts.published}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Refresh Button */}
            <button
              type="button"
              disabled={isRefreshingData}
              onClick={handleRefreshFestData}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--f-saffron-text)] hover:border-amber-500/40 transition-colors cursor-pointer self-start md:self-auto focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingData ? 'animate-spin' : ''}`} />
              <span>{isRefreshingData ? 'Syncing...' : 'Refresh Fest Data'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab Renderers */}
      {activeTab === 'event-status' && (
        <EventStatusTab
          events={filteredEventStatusList}
          phases={distinctPhases}
          onUpdateStatus={handleUpdateEventStatus}
          formatDate={formatDate}
          formatTime={formatTime}
        />
      )}

      {activeTab === 'score-entry' && (
        <ScoreEntryTab
          items={filteredScoreEntryItems}
          phases={distinctPhases}
          selectedEventId={selectedEventId}
          selectedScoringItem={selectedScoringItem}
          isSelectedEventPublished={isSelectedEventPublished}
          isScoringLocked={isScoringLocked}
          scoreRows={scoreRows}
          isLoadingEventData={isLoadingEventData}
          isSubmittingScores={isSubmittingScores}
          onSelectEvent={setSelectedEventId}
          onScoreRowChange={handleScoreRowChange}
          onAddParticipant={handleAddScoreParticipant}
          onSaveScores={handleSaveScores}
        />
      )}

      {activeTab === 'result-publishing' && (
        <ResultPublishingTab
          aggregatedResults={filteredPublishingList}
          phases={distinctPhases}
          onTogglePublish={handleTogglePublish}
        />
      )}

      {activeTab === 'result-verification' && (
        <ResultVerificationTab
          verificationList={filteredVerificationList}
          phases={distinctPhases}
        />
      )}

      {activeTab === 'result-analyse' && (
        <ResultAnalyseTab
          verificationList={filteredVerificationList}
          colleges={colleges}
          onPublishEvent={(itemId) => handleTogglePublish(itemId, false)}
        />
      )}

      {activeTab === 'student-points' && (
        <StudentPointsTab
          students={students}
          colleges={colleges}
          items={items}
          results={allResults}
        />
      )}

      {activeTab === 'college-results' && (
        <CollegeResultsTab
          colleges={colleges}
          items={items}
          results={allResults}
          students={students}
        />
      )}

      {activeTab === 'class-results' && (
        <ClassResultsTab
          colleges={colleges}
          items={items}
          results={allResults}
          students={students}
        />
      )}

      {activeTab === 'point-table' && (
        <PointTableTab
          colleges={colleges}
          items={items}
          results={allResults}
          includeDrafts
          showVisibilityControls
        />
      )}
    </div>
  );
}
