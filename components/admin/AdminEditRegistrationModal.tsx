'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Badge, CategoryBadge, ItemTypeBadge } from '@/components/ui/badge';
import { useThemedAlert } from '@/components/ui';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Filter,
  Loader2,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  College,
  Item,
  Registration,
  Student,
  getItemParticipantBounds,
  isCategoryMatching,
  isScreeningEvent,
  isSpecialGroupEvent,
  isSubmissionEvent,
} from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import {
  calculateStudentEvents,
  checkStudentQuota,
  getCanonicalChestNo,
  registrationContainsStudent,
} from '@/lib/utils/studentIdentity';

interface AdminEditRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: Item | null;
  college: College | undefined;
  collegeStudents: Student[];
  registrations: Registration[];
  allItems: Item[];
  onSaved: () => void;
}

export function AdminEditRegistrationModal({
  isOpen,
  onClose,
  item,
  college,
  collegeStudents,
  registrations,
  allItems,
  onSaved,
}: AdminEditRegistrationModalProps) {
  const { showConfirm } = useThemedAlert();
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('All');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const collegeAfflNo = college ? Number(college.affl_no) : 0;

  const collegeRegs = useMemo(
    () => registrations.filter(r => Number(r.college_affl_no) === collegeAfflNo),
    [registrations, collegeAfflNo]
  );

  const matchingRegs = useMemo(() => {
    if (!item) return [];
    return collegeRegs.filter(r => Number(r.item_id) === Number(item.item_id));
  }, [collegeRegs, item]);

  const currentlyRegisteredStudents = useMemo(() => {
    if (!item || isSpecialGroupEvent(item)) return [];
    return collegeStudents.filter(s =>
      matchingRegs.some(
        r => !String(r.chest_no || '').startsWith('COL-') && registrationContainsStudent(r, s, collegeStudents)
      )
    );
  }, [item, collegeStudents, matchingRegs]);

  const availablePhases = useMemo(() => {
    const phases = new Set<string>();
    collegeStudents.forEach(s => {
      const ph = String(s.phase || s.category || '').trim();
      if (ph) phases.add(ph);
    });
    return Array.from(phases).sort();
  }, [collegeStudents]);

  // Initialize preselected participants when item/modal opens
  useEffect(() => {
    if (!isOpen || !item) return;
    setErrorMsg(null);
    setSearchQuery('');
    setIsSaving(false);

    const isSpecial = isSpecialGroupEvent(item);
    if (isSpecial) {
      setSelectedStudentIds(matchingRegs.length > 0 ? [`COL-${collegeAfflNo}`] : []);
      setPhaseFilter('All');
      return;
    }

    const preselected = collegeStudents
      .filter(s =>
        matchingRegs.some(
          r => !String(r.chest_no || '').startsWith('COL-') && registrationContainsStudent(r, s, collegeStudents)
        )
      )
      .map(s => s.id);

    setSelectedStudentIds(preselected);

    const itemCat = String(item.phase || item.category || '').trim();
    const matchedPhase = availablePhases.find(ph => isCategoryMatching(ph, itemCat));
    setPhaseFilter(matchedPhase || 'All');
  }, [isOpen, item, collegeAfflNo, matchingRegs, collegeStudents, availablePhases]);

  if (!item || !college) return null;

  const isSpecialGroup = isSpecialGroupEvent(item);
  const isAlreadyRegistered = matchingRegs.length > 0;
  const { min: minPart, max: maxPart, isOpen: isOpenPart } = getItemParticipantBounds(item);
  const quotaLimits = festService.getMaxParticipation();

  const toggleStudent = (studentId: string) => {
    setErrorMsg(null);
    setSelectedStudentIds(prev => {
      if (prev.includes(studentId)) {
        return prev.filter(id => id !== studentId);
      }
      if (maxPart === 1) {
        return [studentId];
      }
      if (prev.length >= maxPart) {
        return prev;
      }
      return [...prev, studentId];
    });
  };

  const filteredStudents = collegeStudents.filter(s => {
    const ph = String(s.phase || s.category || '').trim();
    if (phaseFilter !== 'All' && ph !== phaseFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    const name = String(s.full_name || s.name || '').toLowerCase();
    const chest = getCanonicalChestNo(s).toLowerCase();
    const cic = String(s.cic_no || s.admission_no || '').toLowerCase();
    return name.includes(q) || chest.includes(q) || cic.includes(q);
  });

  const hiddenSelectedCount = selectedStudentIds.filter(
    id => !id.startsWith('COL-') && !filteredStudents.some(s => s.id === id)
  ).length;

  const canSave = isSpecialGroup || (selectedStudentIds.length >= minPart && selectedStudentIds.length <= maxPart);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave || isSaving) return;

    setIsSaving(true);
    setErrorMsg(null);

    const payload = isSpecialGroup
      ? [`COL-${collegeAfflNo}`]
      : selectedStudentIds.filter(id => !id.startsWith('COL-'));

    const res = await festService.registerCollegeForItem(
      collegeAfflNo,
      item.item_id,
      payload,
      true // Admin override: bypass college locks, deadlines, and strict phase/quota blocks
    );

    setIsSaving(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to update registration.');
      return;
    }

    onSaved();
    onClose();
  };

  const handleRemove = async () => {
    if (isSaving) return;
    const confirmed = await showConfirm({
      title: 'Remove Registration',
      message: `Remove ${college.short_name || college.name} (#${collegeAfflNo}) from "${item.name_eng || item.name}"?`,
      type: 'warning',
      confirmText: 'Remove Entry',
    });
    if (!confirmed) return;

    setIsSaving(true);
    setErrorMsg(null);

    const res = await festService.unregisterCollegeForItem(collegeAfflNo, item.item_id);
    setIsSaving(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Failed to remove registration.');
      return;
    }

    onSaved();
    onClose();
  };

  const modalTitle = isSpecialGroup
    ? isAlreadyRegistered
      ? `Edit Institutional Entry: ${item.name_eng || item.name}`
      : `Register Institutional Entry: ${item.name_eng || item.name}`
    : isAlreadyRegistered
      ? `Edit Registration: ${item.name_eng || item.name}`
      : `Register Event: ${item.name_eng || item.name}`;

  const modalDescription = `College #${collegeAfflNo} ${college.name} • Code: ${item.item_code || item.code}${
    isSpecialGroup
      ? ' • Special Group Event'
      : isOpenPart
        ? ` • Open Entry (Min ${minPart})`
        : minPart === maxPart
          ? ` • Required: ${minPart} participant(s)`
          : ` • ${minPart}–${maxPart} participants`
  }`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSave}
      title={modalTitle}
      description={modalDescription}
      maxWidth="2xl"
      footer={
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              {isSpecialGroup ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-sans font-semibold">
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Institutional entry under {college.name}</span>
                </span>
              ) : selectedStudentIds.length < minPart ? (
                <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-sans font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Select at least {minPart} participant(s)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-sans font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {selectedStudentIds.length} / {isOpenPart ? 'Open' : maxPart} participant(s) selected
                  </span>
                </span>
              )}
            </div>

            {isAlreadyRegistered && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={isSaving}
                className="border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-heading text-xs shrink-0"
                onClick={handleRemove}
              >
                <Trash2 className="w-3.5 h-3.5 mr-1 text-rose-500" />
                Remove Registration
              </Button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1 border-t border-[var(--border-subtle)]/40">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="saffron" size="sm" disabled={!canSave || isSaving}>
              {isSaving && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              {isAlreadyRegistered ? 'Save Changes' : 'Confirm Registration'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Admin Override Notice + Event Badges */}
        <div className="bg-[var(--bg-subtle)]/75 p-3 rounded-xl border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <CategoryBadge category={item.phase || item.category || 'General'} />
            <ItemTypeBadge
              type={item.point_type === 'group' ? 'Group' : 'Individual'}
              mode={item.mode}
              isSubmission={isSubmissionEvent(item)}
              isScreening={isScreeningEvent(item)}
            />
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <ShieldAlert className="w-3.5 h-3.5" />
            Admin Override (bypasses locks &amp; deadlines)
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isSpecialGroup ? (
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">Institutional Team Entry</p>
            <p>
              This is a Special Group Event and is registered under the college identifier{' '}
              <code className="font-mono px-1.5 py-0.5 rounded bg-[var(--bg-subtle)]">COL-{collegeAfflNo}</code>.
            </p>
          </div>
        ) : (
          <>
            {/* Currently Registered Banner */}
            {currentlyRegisteredStudents.length > 0 && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-2 font-sans">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-heading font-bold text-amber-900 dark:text-amber-200">
                    <UserCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Currently Registered ({currentlyRegisteredStudents.length})</span>
                  </div>
                  <span className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                    Saved in database
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {currentlyRegisteredStudents.map(cur => {
                    const isKept = selectedStudentIds.includes(cur.id);
                    const chest = getCanonicalChestNo(cur);
                    const cic = cur.cic_no || cur.admission_no || 'N/A';
                    return (
                      <div
                        key={cur.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                          isKept
                            ? 'bg-[var(--bg-surface)] border-amber-500/40 text-[var(--text-primary)]'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300 line-through opacity-75'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-[11.5px] leading-tight">
                            {cur.full_name || cur.name}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--text-muted)]">
                            Chest: {chest} • CIC: {cic}
                          </div>
                        </div>
                        <Badge variant={isKept ? 'success' : 'destructive'} size="sm" className="text-[9.5px] py-0 px-1">
                          {isKept ? 'Enrolled' : 'Will Remove'}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Search & Phase Filter */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search student name, chest no, CIC/admission no..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs border border-[var(--border-medium)] rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--f-saffron)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="relative shrink-0 sm:w-44">
                <Filter className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={phaseFilter}
                  onChange={e => setPhaseFilter(e.target.value)}
                  className="w-full appearance-none pl-8 pr-7 py-2 text-xs font-semibold border border-[var(--border-medium)] rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
                >
                  <option value="All">All Phases</option>
                  {availablePhases.map(ph => (
                    <option key={ph} value={ph}>
                      {ph.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {hiddenSelectedCount > 0 && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-1.5">
                {hiddenSelectedCount} selected participant(s) are hidden by the current search/phase filter.
              </div>
            )}

            {/* Student Selection List */}
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {filteredStudents.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl">
                  No students match the current filter.
                </div>
              ) : (
                filteredStudents.map(student => {
                  const isSelected = selectedStudentIds.includes(student.id);
                  const chest = getCanonicalChestNo(student);
                  const cic = student.cic_no || student.admission_no || 'N/A';
                  const stuCat = student.category || student.phase;
                  const phaseMismatch = !isCategoryMatching(stuCat, item.phase || item.category);
                  const quota = checkStudentQuota(student, item, collegeRegs, allItems, quotaLimits);
                  const eventCount = calculateStudentEvents(student, collegeRegs, allItems).registeredEventsCount;
                  const atMaxLimit = !isSelected && maxPart > 1 && selectedStudentIds.length >= maxPart;

                  return (
                    <label
                      key={student.id}
                      className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[var(--f-saffron)] bg-amber-500/10'
                          : atMaxLimit
                            ? 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 opacity-60 cursor-not-allowed'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-medium)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={atMaxLimit}
                          onChange={() => toggleStudent(student.id)}
                          className="w-4 h-4 accent-amber-500 rounded cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs text-[var(--text-primary)] truncate">
                              {student.full_name || student.name}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] bg-[var(--bg-subtle)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)]">
                              {chest !== '—' ? `#${chest}` : `CIC:${cic}`}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] font-mono flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span>Phase: {stuCat || 'N/A'}</span>
                            <span>•</span>
                            <span>CIC: {cic}</span>
                            <span>•</span>
                            <span>Events: {eventCount}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {phaseMismatch && (
                          <Badge variant="warning" size="sm" className="text-[10px]" title="Phase mismatch (admin can override)">
                            Phase
                          </Badge>
                        )}
                        {!quota.allowed && (
                          <Badge variant="warning" size="sm" className="text-[10px]" title={quota.reason || 'Quota reached (admin can override)'}>
                            Quota
                          </Badge>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
