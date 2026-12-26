'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  HeartHandshake,
  Search,
  CheckCircle2,
  Trash2,
  Edit2,
  Building2,
  Layers,
  ChevronDown,
  RefreshCw,
  Check,
  Lock,
  Unlock,
  Plus,
  Copy,
  MessageCircle,
  FileDown,
  Settings,
  Users,
  AlertCircle,
  MapPin,
} from 'lucide-react';
import {
  College,
  Student,
  Volunteer,
  VolunteerCategory,
  VolunteerCollegeQuota,
  isVolunteerEligibleClass,
  formatVolunteerClassLabel,
} from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import {
  buildEnrichedVolunteerRows,
  exportVolunteersPdf,
} from '@/lib/utils/volunteerPdf';

interface ManageVolunteersTabProps {
  colleges: College[];
  students: Student[];
  refreshKey?: number;
  onRefresh?: () => void;
}

function sanitizePhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length > 10 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

export function ManageVolunteersTab({
  colleges,
  students,
  refreshKey,
  onRefresh,
}: ManageVolunteersTabProps) {
  const [activeTab, setActiveTab] = useState<'list' | 'settings'>('list');

  const [categories, setCategories] = useState<VolunteerCategory[]>([]);
  const [quotas, setQuotas] = useState<VolunteerCollegeQuota[]>([]);
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Registration lock state
  const [isVolunteerRegLocked, setIsVolunteerRegLocked] = useState<boolean>(() =>
    festService.isVolunteerRegistrationLocked()
  );
  const [isTogglingLock, setIsTogglingLock] = useState(false);

  // Volunteer List Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [collegeFilter, setCollegeFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<'all' | 'AL-2' | 'AL-5' | 'AL-6'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Edit Volunteer Modal
  const [editingVolunteer, setEditingVolunteer] = useState<Volunteer | null>(null);
  const [editCategoryId, setEditCategoryId] = useState<string>('');
  const [editPhone, setEditPhone] = useState('');
  const [editPlace, setEditPlace] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Categories Modal (in Settings tab)
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatNeeded, setNewCatNeeded] = useState<number>(2);
  const [isSavingCat, setIsSavingCat] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatNeeded, setEditCatNeeded] = useState<number>(1);
  const [isUpdatingCat, setIsUpdatingCat] = useState(false);
  const [catModalError, setCatModalError] = useState<string | null>(null);

  // Per-college quota add draft state: { [afflNo]: { categoryId, count } }
  const [collegeQuotaDrafts, setCollegeQuotaDrafts] = useState<
    Record<number, { categoryId: string; count: number }>
  >({});
  const [savingCollegeAffl, setSavingCollegeAffl] = useState<number | null>(null);
  const [collegeSearch, setCollegeSearch] = useState('');

  const fetchAllData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsSyncing(true);
    setIsVolunteerRegLocked(festService.isVolunteerRegistrationLocked());
    try {
      const res = await fetch('/api/volunteers');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load volunteer data.');
      setCategories(Array.isArray(json.categories) ? json.categories : []);
      setQuotas(Array.isArray(json.quotas) ? json.quotas : []);
      setVolunteers(Array.isArray(json.volunteers) ? json.volunteers : []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load volunteer data.');
    } finally {
      setIsLoading(false);
      if (showSpinner) setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData, refreshKey]);

  const studentsById = useMemo(() => {
    const map = new Map<string, Student>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const collegesByAffl = useMemo(() => {
    const map = new Map<number, College>();
    for (const c of colleges) map.set(Number(c.affl_no), c);
    return map;
  }, [colleges]);

  const categoriesById = useMemo(() => {
    const map = new Map<string, VolunteerCategory>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const enrichedRows = useMemo(
    () =>
      buildEnrichedVolunteerRows(
        volunteers,
        studentsById,
        collegesByAffl,
        categoriesById
      ),
    [volunteers, studentsById, collegesByAffl, categoriesById]
  );

  // Filtered Volunteer List
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows.filter((row) => {
      if (
        collegeFilter !== 'all' &&
        String(row.volunteer.college_affl_no) !== collegeFilter
      ) {
        return false;
      }
      if (classFilter !== 'all' && row.classLabel !== classFilter) {
        return false;
      }
      if (categoryFilter !== 'all') {
        const matchesCat =
          row.volunteer.category_id === categoryFilter ||
          row.categoryName === categoriesById.get(categoryFilter)?.name;
        if (!matchesCat) return false;
      }
      if (!q) return true;
      return (
        (row.student?.name || '').toLowerCase().includes(q) ||
        String(row.student?.cic_no || '').toLowerCase().includes(q) ||
        (row.college?.name || '').toLowerCase().includes(q) ||
        (row.college?.short_name || '').toLowerCase().includes(q) ||
        row.categoryName.toLowerCase().includes(q) ||
        (row.volunteer.place || '').toLowerCase().includes(q) ||
        row.phone10.includes(q)
      );
    });
  }, [
    enrichedRows,
    searchQuery,
    collegeFilter,
    classFilter,
    categoryFilter,
    categoriesById,
  ]);

  // Status card metrics
  const totalNeededGlobal = useMemo(
    () => categories.reduce((sum, c) => sum + Number(c.needed_count || 0), 0),
    [categories]
  );

  // Eligible Colleges (ONLY colleges with AL-2, AL-5 or AL-6 students)
  const eligibleColleges = useMemo(() => {
    const statsByAffl = new Map<
      number,
      { totalEligible: number; al2: number; al5: number; al6: number }
    >();
    for (const s of students) {
      if (!isVolunteerEligibleClass(s.class)) continue;
      const affl = Number(s.college_affl_no);
      const cur = statsByAffl.get(affl) || { totalEligible: 0, al2: 0, al5: 0, al6: 0 };
      cur.totalEligible += 1;
      const clsLabel = formatVolunteerClassLabel(s.class);
      if (clsLabel === 'AL-2') cur.al2 += 1;
      if (clsLabel === 'AL-5') cur.al5 += 1;
      if (clsLabel === 'AL-6') cur.al6 += 1;
      statsByAffl.set(affl, cur);
    }

    return colleges
      .filter((c) => statsByAffl.has(Number(c.affl_no)))
      .map((c) => ({
        college: c,
        ...statsByAffl.get(Number(c.affl_no))!,
      }))
      .sort((a, b) => Number(a.college.affl_no) - Number(b.college.affl_no));
  }, [colleges, students]);

  const filteredEligibleColleges = useMemo(() => {
    const q = collegeSearch.trim().toLowerCase();
    if (!q) return eligibleColleges;
    return eligibleColleges.filter(
      (item) =>
        item.college.name.toLowerCase().includes(q) ||
        (item.college.short_name || '').toLowerCase().includes(q) ||
        String(item.college.affl_no).includes(q)
    );
  }, [eligibleColleges, collegeSearch]);

  // Allocated quota count per category
  const allocatedByCategoryId = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of quotas) {
      map.set(q.category_id, (map.get(q.category_id) || 0) + Number(q.assigned_count || 0));
    }
    return map;
  }, [quotas]);

  // Categories that still have unallocated slots globally
  const openCategoriesForQuota = useMemo(() => {
    return categories
      .map((c) => {
        const allocated = allocatedByCategoryId.get(c.id) || 0;
        const remaining = Math.max(0, Number(c.needed_count || 0) - allocated);
        return { category: c, allocated, remaining };
      })
      .filter((x) => x.remaining > 0);
  }, [categories, allocatedByCategoryId]);

  const handleToggleLock = async () => {
    setIsTogglingLock(true);
    try {
      const next = !isVolunteerRegLocked;
      await festService.updateFestSettings({ volunteer_reg_locked: next });
      setIsVolunteerRegLocked(next);
      setSuccessMsg(
        next
          ? 'Volunteer registration locked for all colleges.'
          : 'Volunteer registration unlocked for all colleges.'
      );
    } catch {
      setErrorMsg('Failed to update volunteer registration lock.');
    } finally {
      setIsTogglingLock(false);
    }
  };

  const handleCopyPhone = async (id: string, phone10: string) => {
    if (!phone10) return;
    try {
      await navigator.clipboard.writeText(phone10);
      setCopiedPhoneId(id);
      setTimeout(() => setCopiedPhoneId((prev) => (prev === id ? null : prev)), 1800);
    } catch {}
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setIsSavingCat(true);
    setCatModalError(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_category',
          name: newCatName.trim(),
          needed_count: Number(newCatNeeded) || 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to create category.');
      setNewCatName('');
      setNewCatNeeded(2);
      setSuccessMsg('Category added!');
      await fetchAllData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create category.';
      setCatModalError(msg);
      setErrorMsg(msg);
    } finally {
      setIsSavingCat(false);
    }
  };

  const handleUpdateCategory = async (catId: string) => {
    if (!editCatName.trim()) {
      setCatModalError('Category name is required.');
      return;
    }
    setIsUpdatingCat(true);
    setCatModalError(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_category',
          id: catId,
          name: editCatName.trim(),
          needed_count: Number(editCatNeeded) || 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to update category.');
      setEditingCatId(null);
      setSuccessMsg('Category updated!');
      await fetchAllData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update category.';
      setCatModalError(msg);
      setErrorMsg(msg);
    } finally {
      setIsUpdatingCat(false);
    }
  };

  const handleDeleteCategory = async (catId: string, name: string) => {
    if (!window.confirm(`Delete category "${name}"? Its college quotas will also be removed.`)) {
      return;
    }
    setCatModalError(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_category', id: catId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to delete category.');
      if (editingCatId === catId) setEditingCatId(null);
      setSuccessMsg(`Deleted category "${name}".`);
      await fetchAllData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete category.';
      setCatModalError(msg);
      setErrorMsg(msg);
    }
  };

  const handleAssignQuotaToCollege = async (afflNo: number) => {
    const draft = collegeQuotaDrafts[afflNo];
    const fallbackCatId = openCategoriesForQuota[0]?.category.id || '';
    const categoryId = draft?.categoryId || fallbackCatId;
    const count = Number(draft?.count || 1);
    if (!categoryId) {
      setErrorMsg('No categories with remaining slots available.');
      return;
    }
    setSavingCollegeAffl(afflNo);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert_quota',
          college_affl_no: afflNo,
          category_id: categoryId,
          assigned_count: count,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to assign quota.');
      setSuccessMsg('College category quota saved!');
      await fetchAllData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to assign quota.');
    } finally {
      setSavingCollegeAffl(null);
    }
  };

  const handleDeleteQuota = async (quotaId: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_quota', id: quotaId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to remove quota.');
      await fetchAllData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove quota.');
    }
  };

  const openEditModal = (v: Volunteer) => {
    setEditingVolunteer(v);
    setEditCategoryId(v.category_id || '');
    setEditPhone(sanitizePhoneInput(v.phone || ''));
    setEditPlace(v.place || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVolunteer) return;
    setIsSavingEdit(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          volunteerId: editingVolunteer.id,
          updates: {
            category_id: editCategoryId || undefined,
            phone: editPhone,
            place: editPlace.trim(),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to update volunteer.');
      setEditingVolunteer(null);
      setSuccessMsg('Volunteer updated!');
      await fetchAllData();
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update volunteer.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteVolunteer = async (v: Volunteer) => {
    if (!window.confirm('Remove this volunteer assignment?')) return;
    setErrorMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', idOrStudentId: v.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to delete volunteer.');
      setSuccessMsg('Volunteer removed.');
      await fetchAllData();
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete volunteer.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header + Tabs + Lock/Refresh */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-emerald-600" />
            Volunteer Management Center
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage volunteer categories, AL-2/AL-5/AL-6 college quotas, live roster,
            WhatsApp contacts, and PDF exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 2-Tab Switcher */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                activeTab === 'list'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Volunteer List
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                activeTab === 'settings'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Volunteering Settings
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={isTogglingLock}
            onClick={handleToggleLock}
            className={
              isVolunteerRegLocked
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            }
          >
            {isVolunteerRegLocked ? (
              <>
                <Lock className="w-3.5 h-3.5 mr-1.5" />
                Locked (Unlock)
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5 mr-1.5" />
                Open (Lock)
              </>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={isSyncing}
            onClick={() => fetchAllData(true)}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 mr-1.5 ${isSyncing ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-rose-800">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: VOLUNTEER LIST                                                */}
      {/* ==================================================================== */}
      {activeTab === 'list' && (
        <div className="space-y-6">
          {/* Status Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-slate-200 bg-white">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Total Volunteers (Got / Needed)
                  </p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {volunteers.length} / {totalNeededGlobal}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {Math.max(0, totalNeededGlobal - volunteers.length)} slot(s) remaining
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Categories &amp; Eligible Colleges
                  </p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {categories.length}{' '}
                    <span className="text-sm font-medium text-slate-500">
                      cats
                    </span>{' '}
                    • {eligibleColleges.length}{' '}
                    <span className="text-sm font-medium text-slate-500">
                      colleges
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Colleges with AL-2, AL-5 &amp; AL-6 students
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filters + PDF Export */}
          <Card className="border-slate-200 bg-white shadow-sm">
            <CardContent className="p-4 space-y-4">
              <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, CIC, college, category, place, or phone..."
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Class Filter (AL-2 / AL-5 / AL-6) */}
                  <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                    {(['all', 'AL-2', 'AL-5', 'AL-6'] as const).map((cls) => (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => setClassFilter(cls)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                          classFilter === cls
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {cls === 'all' ? 'All Classes' : cls}
                      </button>
                    ))}
                  </div>

                  {/* College Filter */}
                  <select
                    value={collegeFilter}
                    onChange={(e) => setCollegeFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="all">All Colleges</option>
                    {eligibleColleges.map(({ college }) => (
                      <option key={college.affl_no} value={String(college.affl_no)}>
                        #{college.affl_no} {college.short_name || college.name}
                      </option>
                    ))}
                  </select>

                  {/* Category Filter */}
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>

                  {/* Export PDF Dropdown */}
                  <div className="relative">
                    <Button
                      type="button"
                      size="sm"
                      disabled={filteredRows.length === 0}
                      onClick={() => setExportMenuOpen((prev) => !prev)}
                      className="bg-amber-600 hover:bg-amber-700 text-white"
                    >
                      <FileDown className="w-4 h-4 mr-1.5" />
                      Export PDF
                      <ChevronDown className="w-3.5 h-3.5 ml-1" />
                    </Button>
                    {exportMenuOpen && (
                      <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white shadow-lg py-1 z-30">
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            exportVolunteersPdf(filteredRows, 'category');
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-800 flex items-center gap-2"
                        >
                          <Layers className="w-3.5 h-3.5 text-amber-600" />
                          Export as Category
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            exportVolunteersPdf(filteredRows, 'college');
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 flex items-center gap-2"
                        >
                          <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                          Export as College
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Volunteer Table */}
              {isLoading ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Loading volunteers...
                </div>
              ) : filteredRows.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  No volunteers match the selected filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">Sl</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Name &amp; College</TableHead>
                        <TableHead>Address / Place</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRows.map((row, idx) => {
                        const v = row.volunteer;
                        const hasValidPhone = /^\d{10}$/.test(row.phone10);
                        return (
                          <TableRow key={v.id}>
                            <TableCell className="font-medium text-slate-500">
                              {idx + 1}
                            </TableCell>
                            <TableCell>
                              <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                                {row.categoryName}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="font-semibold text-slate-900">
                                {row.student?.name || 'Unknown Student'}
                              </div>
                              <div className="text-xs text-slate-500">
                                {row.college?.short_name ||
                                  row.college?.name ||
                                  `College #${v.college_affl_no}`}{' '}
                                •{' '}
                                <span className="font-semibold text-slate-700">
                                  {row.classLabel}
                                </span>{' '}
                                • CIC: {row.student?.cic_no || '—'}
                              </div>
                            </TableCell>
                            <TableCell className="text-sm text-slate-700">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                {v.place || '—'}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="font-mono text-xs font-semibold text-slate-800">
                                  {row.phone10 || '—'}
                                </span>
                                {hasValidPhone && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyPhone(v.id, row.phone10)
                                      }
                                      title="Copy phone number"
                                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                                    >
                                      {copiedPhoneId === v.id ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <a
                                      href={`https://wa.me/91${row.phone10}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Message on WhatsApp"
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      WhatsApp
                                    </a>
                                  </>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-right space-x-1.5 whitespace-nowrap">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditModal(v)}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleDeleteVolunteer(v)}
                                className="text-rose-600 border-rose-200 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: VOLUNTEERING SETTINGS                                         */}
      {/* ==================================================================== */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          {/* Action Bar: Manage Categories Button + College Search */}
          <Card className="border-slate-200 bg-white">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  onClick={() => setIsCategoriesModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  <Layers className="w-4 h-4 mr-1.5" />
                  Categories ({categories.length})
                </Button>
                <span className="text-xs text-slate-500">
                  {openCategoriesForQuota.length} category(s) still have
                  unassigned slots
                </span>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={collegeSearch}
                  onChange={(e) => setCollegeSearch(e.target.value)}
                  placeholder="Search eligible AL-2/AL-5/AL-6 colleges..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </CardContent>
          </Card>

          {/* Eligible Colleges Grid (Only AL-2, AL-5 & AL-6 Colleges) */}
          {filteredEligibleColleges.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No colleges with AL-2, AL-5, or AL-6 students found.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredEligibleColleges.map(
                ({ college, totalEligible, al2, al5, al6 }) => {
                  const affl = Number(college.affl_no);
                  const colQuotas = quotas.filter(
                    (q) => Number(q.college_affl_no) === affl
                  );
                  const totalAssignedQuota = colQuotas.reduce(
                    (sum, q) => sum + Number(q.assigned_count || 0),
                    0
                  );
                  const remainingStudentCap = Math.max(
                    0,
                    totalEligible - totalAssignedQuota
                  );

                  const draft = collegeQuotaDrafts[affl] || {
                    categoryId: openCategoriesForQuota[0]?.category.id || '',
                    count: 1,
                  };
                  const selectedOpenCat = openCategoriesForQuota.find(
                    (x) => x.category.id === draft.categoryId
                  );
                  const maxAllowedForDraft = Math.min(
                    remainingStudentCap,
                    selectedOpenCat?.remaining ?? 0
                  );

                  return (
                    <Card
                      key={affl}
                      className="border-slate-200 bg-white shadow-sm"
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-base font-bold text-slate-900">
                              #{affl} {college.name}
                            </CardTitle>
                            <CardDescription className="text-xs mt-0.5">
                              {college.short_name || '—'} • AL-2: {al2} • AL-5:{' '}
                              {al5} • AL-6: {al6}
                            </CardDescription>
                          </div>
                          <Badge
                            className={
                              remainingStudentCap === 0
                                ? 'bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }
                          >
                            {totalAssignedQuota} / {totalEligible} students
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {/* Existing Assigned Categories for this College */}
                        {colQuotas.length > 0 ? (
                          <div className="space-y-2">
                            {colQuotas.map((q) => {
                              const cat = categoriesById.get(q.category_id);
                              const filled = volunteers.filter(
                                (v) =>
                                  Number(v.college_affl_no) === affl &&
                                  v.category_id === q.category_id
                              ).length;
                              return (
                                <div
                                  key={q.id}
                                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-800">
                                      {cat?.name || 'Category'}
                                    </span>
                                    <Badge
                                      className={
                                        filled >= q.assigned_count
                                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                          : 'bg-rose-100 text-rose-800 border-rose-200'
                                      }
                                    >
                                      Filled {filled}/{q.assigned_count}
                                    </Badge>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteQuota(q.id)}
                                    title="Remove quota"
                                    className="text-rose-600 hover:text-rose-800 p-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">
                            No categories allotted to this college yet.
                          </p>
                        )}

                        {/* Add Category Quota Form */}
                        {remainingStudentCap > 0 &&
                        openCategoriesForQuota.length > 0 ? (
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                            <select
                              value={draft.categoryId}
                              onChange={(e) =>
                                setCollegeQuotaDrafts((prev) => ({
                                  ...prev,
                                  [affl]: {
                                    categoryId: e.target.value,
                                    count: 1,
                                  },
                                }))
                              }
                              className="flex-1 min-w-[160px] rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                            >
                              {openCategoriesForQuota.map((item) => (
                                <option
                                  key={item.category.id}
                                  value={item.category.id}
                                >
                                  {item.category.name} ({item.remaining} left)
                                </option>
                              ))}
                            </select>

                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, maxAllowedForDraft)}
                              value={draft.count}
                              onChange={(e) =>
                                setCollegeQuotaDrafts((prev) => ({
                                  ...prev,
                                  [affl]: {
                                    categoryId: draft.categoryId,
                                    count: Math.max(
                                      1,
                                      Math.min(
                                        Math.max(1, maxAllowedForDraft),
                                        Number(e.target.value) || 1
                                      )
                                    ),
                                  },
                                }))
                              }
                              className="w-16 rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-center"
                            />

                            <Button
                              type="button"
                              size="sm"
                              disabled={
                                savingCollegeAffl === affl ||
                                maxAllowedForDraft < 1
                              }
                              onClick={() => handleAssignQuotaToCollege(affl)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <Plus className="w-3.5 h-3.5 mr-1" />
                              {savingCollegeAffl === affl ? 'Adding...' : 'Add'}
                            </Button>
                          </div>
                        ) : (
                          <p className="text-[11px] font-medium text-amber-700 pt-1">
                            {remainingStudentCap === 0
                              ? 'College AL-2/AL-5/AL-6 student capacity is full.'
                              : 'All category slots are fully allotted.'}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  );
                }
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: MANAGE CATEGORIES                                             */}
      {/* ==================================================================== */}
      <Modal
        isOpen={isCategoriesModalOpen}
        onClose={() => {
          setIsCategoriesModalOpen(false);
          setEditingCatId(null);
          setCatModalError(null);
        }}
        title="Volunteer Categories"
      >
        <div className="space-y-5">
          {catModalError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{catModalError}</span>
            </div>
          )}

          {/* Add Category Form */}
          <form
            onSubmit={handleCreateCategory}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
          >
            <p className="text-xs font-bold text-slate-800">
              Add New Volunteer Category
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Category name..."
                required
                className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="number"
                min={1}
                value={newCatNeeded}
                onChange={(e) =>
                  setNewCatNeeded(Math.max(1, Number(e.target.value) || 1))
                }
                placeholder="Needed count"
                required
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={isSavingCat}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                {isSavingCat ? 'Adding...' : 'Add Category'}
              </Button>
            </div>
          </form>

          {/* Existing Categories List */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {categories.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No categories created yet.
              </div>
            ) : (
              categories.map((cat) => {
                const allocated = allocatedByCategoryId.get(cat.id) || 0;
                const assigned = volunteers.filter(
                  (v) => v.category_id === cat.id
                ).length;
                const minAllowed = Math.max(1, assigned, allocated);
                const isEditing = editingCatId === cat.id;

                if (isEditing) {
                  return (
                    <div
                      key={cat.id}
                      className="px-3.5 py-3 bg-indigo-50/60 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          placeholder="Category name..."
                          className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <input
                          type="number"
                          min={minAllowed}
                          value={editCatNeeded}
                          onChange={(e) =>
                            setEditCatNeeded(
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>
                          Min allowed: <strong>{minAllowed}</strong> ({assigned}{' '}
                          assigned, {allocated} allotted)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingCatId(null);
                              setCatModalError(null);
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isUpdatingCat}
                            onClick={() => handleUpdateCategory(cat.id)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white"
                          >
                            {isUpdatingCat ? 'Saving...' : 'Save'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={cat.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {cat.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        Needed: {cat.needed_count} • Allotted: {allocated} •
                        Assigned: {assigned}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setEditCatName(cat.name);
                          setEditCatNeeded(cat.needed_count);
                          setCatModalError(null);
                        }}
                        title="Edit category"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleDeleteCategory(cat.id, cat.name)}
                        className="text-rose-600 border-rose-200 hover:bg-rose-50"
                        title="Delete category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL: EDIT VOLUNTEER                                                */}
      {/* ==================================================================== */}
      <Modal
        isOpen={Boolean(editingVolunteer)}
        onClose={() => setEditingVolunteer(null)}
        title="Edit Volunteer"
      >
        {editingVolunteer && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category
              </label>
              <select
                value={editCategoryId}
                onChange={(e) => setEditCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
              >
                <option value="">Keep Current ({editingVolunteer.duty_preference})</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone (10 digits, without +91)
              </label>
              <input
                type="tel"
                inputMode="numeric"
                value={editPhone}
                onChange={(e) => setEditPhone(sanitizePhoneInput(e.target.value))}
                maxLength={10}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Place
              </label>
              <input
                type="text"
                value={editPlace}
                onChange={(e) => setEditPlace(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingVolunteer(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingEdit}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isSavingEdit ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
