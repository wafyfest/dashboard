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
  UserPlus,
  Trash2,
  Phone,
  Shirt,
  Edit2,
  RefreshCw,
  Lock,
  MapPin,
  Sparkles,
  AlertCircle,
  Layers,
  Users,
  ChevronDown,
} from 'lucide-react';
import {
  Student,
  College,
  Volunteer,
  VolunteerCategory,
  VolunteerCollegeQuota,
  isVolunteerEligibleClass,
  formatVolunteerClassLabel,
} from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';

interface CollegeVolunteersTabProps {
  college?: College;
  collegeAfflNo: number;
  students: Student[];
  refreshKey?: number;
  onRefresh?: () => void;
}

const TSHIRT_SIZES = ['S', 'M', 'L', 'XL', '2XL'];

function sanitizePhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  if (digits.length > 10 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

export function CollegeVolunteersTab({
  college,
  collegeAfflNo,
  students,
  refreshKey,
  onRefresh,
}: CollegeVolunteersTabProps) {
  const [categories, setCategories] = useState<VolunteerCategory[]>([]);
  const [quotas, setQuotas] = useState<VolunteerCollegeQuota[]>([]);
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [isVolunteerRegLocked, setIsVolunteerRegLocked] = useState<boolean>(() =>
    festService.isVolunteerRegistrationLocked()
  );

  // Category dropdown & assignment form state
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [phone, setPhone] = useState('');
  const [place, setPlace] = useState('');
  const [tshirtSize, setTshirtSize] = useState('L');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Edit modal state
  const [editingVolunteer, setEditingVolunteer] = useState<Volunteer | null>(null);
  const [editStudentSearch, setEditStudentSearch] = useState('');
  const [editStudentId, setEditStudentId] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPlace, setEditPlace] = useState('');
  const [editTshirtSize, setEditTshirtSize] = useState('L');
  const [isUpdating, setIsUpdating] = useState(false);

  // Eligible AL-5 & AL-6 students of this college
  const eligibleStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            Number(s.college_affl_no) === Number(collegeAfflNo) &&
            isVolunteerEligibleClass(s.class)
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [students, collegeAfflNo]
  );

  const isCollegeEligible = eligibleStudents.length > 0;

  const studentById = useMemo(() => {
    const map = new Map<string, Student>();
    for (const s of students) {
      map.set(s.id, s);
    }
    return map;
  }, [students]);

  const categoryById = useMemo(() => {
    const map = new Map<string, VolunteerCategory>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const fetchVolunteerData = useCallback(
    async (showSpinner = false) => {
      if (!collegeAfflNo) return;
      if (showSpinner) setIsSyncing(true);
      setIsVolunteerRegLocked(festService.isVolunteerRegistrationLocked());
      try {
        const res = await fetch(
          `/api/volunteers?college_affl_no=${encodeURIComponent(String(collegeAfflNo))}`
        );
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || 'Failed to load volunteer configuration.');
        }
        setCategories(Array.isArray(json.categories) ? json.categories : []);
        setQuotas(Array.isArray(json.quotas) ? json.quotas : []);
        setVolunteers(Array.isArray(json.volunteers) ? json.volunteers : []);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load volunteer data.'
        );
      } finally {
        setIsLoading(false);
        if (showSpinner) setIsSyncing(false);
      }
    },
    [collegeAfflNo]
  );

  useEffect(() => {
    fetchVolunteerData();
  }, [fetchVolunteerData, refreshKey]);

  // Assigned categories enriched with quota & filled count
  const assignedCategoryRows = useMemo(() => {
    return quotas
      .map((q) => {
        const cat = categoryById.get(q.category_id);
        if (!cat) return null;
        const filled = volunteers.filter(
          (v) =>
            v.category_id === q.category_id ||
            (!v.category_id &&
              v.duty_preference?.toLowerCase() === cat.name.toLowerCase())
        ).length;
        return {
          quota: q,
          category: cat,
          needed: Number(q.assigned_count || 0),
          filled,
          isFull: filled >= Number(q.assigned_count || 0),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [quotas, categoryById, volunteers]);

  // Auto-select first incomplete category (or first category) if none selected
  useEffect(() => {
    if (assignedCategoryRows.length === 0) {
      setSelectedCategoryId('');
      return;
    }
    const stillValid = assignedCategoryRows.some(
      (r) => r.category.id === selectedCategoryId
    );
    if (!stillValid) {
      const firstOpen =
        assignedCategoryRows.find((r) => !r.isFull) || assignedCategoryRows[0];
      setSelectedCategoryId(firstOpen.category.id);
    }
  }, [assignedCategoryRows, selectedCategoryId]);

  const totalNeeded = useMemo(
    () => assignedCategoryRows.reduce((sum, r) => sum + r.needed, 0),
    [assignedCategoryRows]
  );

  const totalAssigned = volunteers.length;
  const allCompleted = totalNeeded > 0 && totalAssigned >= totalNeeded;

  const selectedCategoryInfo = useMemo(
    () =>
      assignedCategoryRows.find((r) => r.category.id === selectedCategoryId) ||
      null,
    [assignedCategoryRows, selectedCategoryId]
  );

  // Exclude students already assigned to ANY category
  const assignedStudentIds = useMemo(
    () => new Set(volunteers.map((v) => v.student_id)),
    [volunteers]
  );

  const availableStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return eligibleStudents.filter((s) => {
      if (assignedStudentIds.has(s.id)) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        String(s.cic_no || '').toLowerCase().includes(q) ||
        formatVolunteerClassLabel(s.class).toLowerCase().includes(q)
      );
    });
  }, [eligibleStudents, assignedStudentIds, studentSearch]);

  const editAvailableStudents = useMemo(() => {
    const q = editStudentSearch.trim().toLowerCase();
    return eligibleStudents.filter((s) => {
      if (
        editingVolunteer &&
        s.id !== editingVolunteer.student_id &&
        assignedStudentIds.has(s.id)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        String(s.cic_no || '').toLowerCase().includes(q) ||
        formatVolunteerClassLabel(s.class).toLowerCase().includes(q)
      );
    });
  }, [eligibleStudents, assignedStudentIds, editingVolunteer, editStudentSearch]);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedCategoryInfo) {
      setErrorMsg('Please select a volunteer category.');
      return;
    }
    if (selectedCategoryInfo.isFull) {
      setErrorMsg(
        `All ${selectedCategoryInfo.needed} slot(s) for ${selectedCategoryInfo.category.name} are already assigned.`
      );
      return;
    }
    if (!selectedStudentId) {
      setErrorMsg('Please select an eligible AL-5 or AL-6 student.');
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      setErrorMsg('Please enter a valid 10-digit phone number (without +91).');
      return;
    }
    if (!place.trim()) {
      setErrorMsg('Please enter the exact place and nearby main place.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register',
          payload: {
            college_affl_no: collegeAfflNo,
            student_id: selectedStudentId,
            category_id: selectedCategoryInfo.category.id,
            duty_preference: selectedCategoryInfo.category.name,
            phone,
            place: place.trim(),
            tshirt_size: selectedCategoryInfo.category.requires_tshirt
              ? tshirtSize
              : null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to assign volunteer.');
      }

      setSuccessMsg('Volunteer assigned successfully!');
      setSelectedStudentId('');
      setStudentSearch('');
      setPhone('');
      setPlace('');
      await fetchVolunteerData();
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to assign volunteer.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (v: Volunteer) => {
    setEditingVolunteer(v);
    setEditStudentId(v.student_id);
    setEditStudentSearch('');
    setEditPhone(sanitizePhoneInput(v.phone || ''));
    setEditPlace(v.place || '');
    setEditTshirtSize(v.tshirt_size || 'L');
    setErrorMsg(null);
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVolunteer) return;
    setErrorMsg(null);

    if (!editStudentId) {
      setErrorMsg('Please select a student.');
      return;
    }
    if (!/^\d{10}$/.test(editPhone)) {
      setErrorMsg('Please enter a valid 10-digit phone number (without +91).');
      return;
    }
    if (!editPlace.trim()) {
      setErrorMsg('Please enter the exact place and nearby main place.');
      return;
    }

    const cat = editingVolunteer.category_id
      ? categoryById.get(editingVolunteer.category_id)
      : undefined;
    const requiresTshirt = cat ? cat.requires_tshirt : Boolean(editingVolunteer.tshirt_size);

    setIsUpdating(true);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          volunteerId: editingVolunteer.id,
          updates: {
            student_id: editStudentId,
            phone: editPhone,
            place: editPlace.trim(),
            tshirt_size: requiresTshirt ? editTshirtSize : null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to update volunteer.');
      }
      setEditingVolunteer(null);
      setSuccessMsg('Volunteer details updated!');
      await fetchVolunteerData();
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update volunteer.'
      );
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteVolunteer = async (v: Volunteer) => {
    if (!window.confirm('Remove this student from the volunteer assignment?')) {
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          idOrStudentId: v.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to remove volunteer.');
      setSuccessMsg('Volunteer removed.');
      await fetchVolunteerData();
      onRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to remove volunteer.'
      );
    }
  };

  // ------------------------------------------------------------------
  // Non-eligible college view (No AL-5 / AL-6 students)
  // ------------------------------------------------------------------
  if (!isCollegeEligible) {
    return (
      <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-amber-50/60 shadow-sm">
        <CardContent className="py-12 px-6 text-center max-w-xl mx-auto space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-inner">
            <Sparkles className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-slate-900">
            Your College Is Not Eligible for Volunteering
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Fest volunteering duties are assigned exclusively to colleges with{' '}
            <span className="font-semibold text-emerald-700">AL-5</span> and{' '}
            <span className="font-semibold text-emerald-700">AL-6</span>{' '}
            students. Sit back, focus on your stage &amp; off-stage competitions,
            and enjoy cheering for{' '}
            <span className="font-semibold text-slate-800">
              {college?.short_name || college?.name || 'your college'}
            </span>
            !
          </p>
          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 px-3 py-1">
            Wishing You a Wonderful Wafy State Arts Fest 2026
          </Badge>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Lock Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-emerald-600" />
            College Volunteer Assignment
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Assign eligible AL-5 &amp; AL-6 students to the volunteer categories
            allotted to your college.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchVolunteerData(true)}
          disabled={isSyncing}
          className="self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 mr-1.5 ${isSyncing ? 'animate-spin' : ''}`}
          />
          Refresh
        </Button>
      </div>

      {isVolunteerRegLocked && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center gap-3 text-sm text-amber-900">
          <Lock className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            Volunteer registration is currently locked by Fest Administration.
            You can view your assigned volunteers below.
          </span>
        </div>
      )}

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

      {/* Summary Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Total Categories for College
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {assignedCategoryRows.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Categories allotted by Admin
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          className={`border ${
            allCompleted
              ? 'border-emerald-300 bg-emerald-50/50'
              : totalNeeded > 0
              ? 'border-rose-200 bg-rose-50/40'
              : 'border-slate-200 bg-white'
          }`}
        >
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Volunteers Assigned / Needed
              </p>
              <p
                className={`text-2xl font-bold mt-1 ${
                  allCompleted
                    ? 'text-emerald-700'
                    : totalNeeded > 0
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {totalAssigned} / {totalNeeded}
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {totalNeeded === 0
                  ? 'Awaiting category allotment'
                  : allCompleted
                  ? 'All volunteer slots filled!'
                  : `${totalNeeded - totalAssigned} slot(s) remaining`}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                allCompleted
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Eligible Students (AL-5 &amp; AL-6)
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {eligibleStudents.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {Math.max(0, eligibleStudents.length - totalAssigned)} unassigned
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category Dropdown + Assignment Form */}
      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            Loading volunteer categories...
          </CardContent>
        </Card>
      ) : assignedCategoryRows.length === 0 ? (
        <Card className="border-slate-200">
          <CardContent className="py-10 text-center space-y-2">
            <p className="font-semibold text-slate-800">
              No Volunteer Categories Allotted Yet
            </p>
            <p className="text-xs text-slate-500">
              Once the Fest Admin assigns volunteer categories to your college,
              they will appear here for student selection.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-600" />
              Assign Volunteer by Category
            </CardTitle>
            <CardDescription className="text-xs">
              Select a category from the dropdown below. Green indicates all
              slots filled; red indicates pending slots.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Quick Visual Category Pills + Dropdown */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Assigned Category
              </label>
              <div className="relative">
                <select
                  value={selectedCategoryId}
                  onChange={(e) => {
                    setSelectedCategoryId(e.target.value);
                    setSelectedStudentId('');
                    setErrorMsg(null);
                  }}
                  className={`w-full appearance-none rounded-xl border px-3.5 py-2.5 pr-9 text-sm font-semibold focus:outline-none focus:ring-2 ${
                    selectedCategoryInfo?.isFull
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800 focus:ring-emerald-500'
                      : 'border-rose-300 bg-rose-50/70 text-rose-800 focus:ring-rose-500'
                  }`}
                >
                  {assignedCategoryRows.map((row) => (
                    <option key={row.category.id} value={row.category.id}>
                      {row.category.name} — {row.filled}/{row.needed}{' '}
                      {row.isFull ? '(Full ✓)' : '(Pending)'}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
              </div>

              {/* Status pills for quick scanning */}
              <div className="flex flex-wrap gap-2 pt-1">
                {assignedCategoryRows.map((row) => {
                  const active = row.category.id === selectedCategoryId;
                  return (
                    <button
                      key={row.category.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(row.category.id);
                        setSelectedStudentId('');
                        setErrorMsg(null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                        row.isFull
                          ? active
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                          : active
                          ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                          : 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                      }`}
                    >
                      <span>{row.category.name}</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/10">
                        {row.filled}/{row.needed}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedCategoryInfo && selectedCategoryInfo.isFull ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center gap-3 text-sm text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>
                  All{' '}
                  <strong>
                    {selectedCategoryInfo.filled}/{selectedCategoryInfo.needed}
                  </strong>{' '}
                  volunteer(s) for{' '}
                  <strong>{selectedCategoryInfo.category.name}</strong> are
                  assigned. Select another pending category or edit an existing
                  assignment in the table below.
                </span>
              </div>
            ) : (
              selectedCategoryInfo && (
                <form onSubmit={handleAssignSubmit} className="space-y-4 pt-1">
                  {/* Live Student Search & Select */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Select Student (AL-5 / AL-6 — Unassigned Only)
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Search by student name, CIC No, or class (AL-5 / AL-6)..."
                        disabled={isVolunteerRegLocked}
                        className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/50">
                      {availableStudents.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-500">
                          No unassigned eligible AL-5/AL-6 students match your
                          search.
                        </div>
                      ) : (
                        availableStudents.map((stu) => {
                          const isSelected = selectedStudentId === stu.id;
                          return (
                            <button
                              key={stu.id}
                              type="button"
                              disabled={isVolunteerRegLocked}
                              onClick={() => setSelectedStudentId(stu.id)}
                              className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm transition-colors ${
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'hover:bg-white text-slate-800'
                              }`}
                            >
                              <div>
                                <div className="font-semibold">{stu.name}</div>
                                <div
                                  className={`text-[11px] ${
                                    isSelected
                                      ? 'text-emerald-100'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  CIC: {stu.cic_no} •{' '}
                                  {formatVolunteerClassLabel(stu.class)}
                                </div>
                              </div>
                              <Badge
                                className={
                                  isSelected
                                    ? 'bg-white/20 text-white border-white/30'
                                    : 'bg-slate-200 text-slate-700'
                                }
                              >
                                {formatVolunteerClassLabel(stu.class)}
                              </Badge>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Phone, Place, Conditional T-Shirt */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number (10 digits, without +91)
                      </label>
                      <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                        <span className="px-2.5 py-2 bg-slate-100 text-slate-500 text-xs font-bold border-r border-slate-200">
                          +91
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          value={phone}
                          onChange={(e) =>
                            setPhone(sanitizePhoneInput(e.target.value))
                          }
                          placeholder="9876543210"
                          maxLength={10}
                          disabled={isVolunteerRegLocked}
                          required
                          className="w-full px-3 py-2 text-sm focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Exact Place &amp; Nearby Main Place
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={place}
                          onChange={(e) => setPlace(e.target.value)}
                          placeholder="e.g. Valanchery, near Kottakkal"
                          disabled={isVolunteerRegLocked}
                          required
                          className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    {selectedCategoryInfo.category.requires_tshirt && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          T-Shirt Size
                        </label>
                        <select
                          value={tshirtSize}
                          onChange={(e) => setTshirtSize(e.target.value)}
                          disabled={isVolunteerRegLocked}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          {TSHIRT_SIZES.map((sz) => (
                            <option key={sz} value={sz}>
                              {sz}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={isVolunteerRegLocked || isSubmitting || !selectedStudentId}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <UserPlus className="w-4 h-4 mr-1.5" />
                      {isSubmitting ? 'Assigning...' : 'Assign Volunteer'}
                    </Button>
                  </div>
                </form>
              )
            )}
          </CardContent>
        </Card>
      )}

      {/* Assigned Volunteers Table (Shows only already-assigned volunteers) */}
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold">
            Assigned Volunteers ({volunteers.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Only categories with assigned volunteers are listed below. Click
            Edit to update the assigned student, phone, place, or T-shirt size.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {volunteers.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No volunteers assigned yet. Use the category dropdown above to
              assign students.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">Sl</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Place</TableHead>
                    <TableHead>T-Shirt</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {volunteers.map((v, idx) => {
                    const stu = studentById.get(v.student_id) || v.student;
                    const cat = v.category_id
                      ? categoryById.get(v.category_id)
                      : undefined;
                    const categoryLabel =
                      cat?.name || v.duty_preference || 'Volunteer';
                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium text-slate-500">
                          {idx + 1}
                        </TableCell>
                        <TableCell>
                          <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                            {categoryLabel}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-slate-900">
                            {stu?.name || 'Unknown Student'}
                          </div>
                          <div className="text-xs text-slate-500">
                            CIC: {stu?.cic_no || '—'} •{' '}
                            {formatVolunteerClassLabel(stu?.class)}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {v.place || '—'}
                        </TableCell>
                        <TableCell>
                          {v.tshirt_size ? (
                            <Badge className="bg-amber-50 text-amber-800 border-amber-200 inline-flex items-center gap-1">
                              <Shirt className="w-3 h-3" />
                              {v.tshirt_size}
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm font-mono text-slate-700">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {v.phone || '—'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right space-x-1.5 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isVolunteerRegLocked}
                            onClick={() => openEditModal(v)}
                          >
                            <Edit2 className="w-3.5 h-3.5 mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isVolunteerRegLocked}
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

      {/* Edit Volunteer Modal */}
      <Modal
        isOpen={Boolean(editingVolunteer)}
        onClose={() => setEditingVolunteer(null)}
        title="Edit Assigned Volunteer"
      >
        {editingVolunteer && (
          <form onSubmit={handleUpdateSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Change Student (AL-5 / AL-6)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={editStudentSearch}
                  onChange={(e) => setEditStudentSearch(e.target.value)}
                  placeholder="Search student name or CIC..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {editAvailableStudents.map((stu) => {
                  const selected = editStudentId === stu.id;
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => setEditStudentId(stu.id)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between text-xs ${
                        selected
                          ? 'bg-emerald-600 text-white'
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span className="font-semibold">
                        {stu.name} (CIC: {stu.cic_no})
                      </span>
                      <span>{formatVolunteerClassLabel(stu.class)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number (10 digits, without +91)
              </label>
              <div className="flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
                <span className="px-2.5 py-2 bg-slate-100 text-slate-500 text-xs font-bold border-r border-slate-200">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={editPhone}
                  onChange={(e) =>
                    setEditPhone(sanitizePhoneInput(e.target.value))
                  }
                  maxLength={10}
                  required
                  className="w-full px-3 py-2 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Exact Place &amp; Nearby Main Place
              </label>
              <input
                type="text"
                value={editPlace}
                onChange={(e) => setEditPlace(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {(editingVolunteer.category_id
              ? categoryById.get(editingVolunteer.category_id)?.requires_tshirt
              : Boolean(editingVolunteer.tshirt_size)) && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  T-Shirt Size
                </label>
                <select
                  value={editTshirtSize}
                  onChange={(e) => setEditTshirtSize(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                >
                  {TSHIRT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>
            )}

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
                disabled={isUpdating}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isUpdating ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
