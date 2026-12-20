'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Utensils,
  QrCode,
  Search,
  ChevronDown,
  ChevronUp,
  Phone,
  CheckCircle2,
  XCircle,
  Loader2,
  LogOut,
  Users,
  Calendar,
} from 'lucide-react';
import {
  FEST_DAY_1,
  FEST_DAY_2,
  FestFoodDate,
  FoodCollegeCard,
  FoodCoordinator,
  FoodParticipant,
  MEAL_LABELS,
  MealType,
  extractCicFromScan,
  getDefaultFestDate,
  getDefaultMealForDate,
  getMealsForDate,
} from '@/lib/foodUtils';
import { useFest } from '@/lib/context/FestContext';
import { FoodQrScanner } from '@/components/food/FoodQrScanner';

export default function FoodLeaderPage() {
  const router = useRouter();
  const { signOut } = useFest();

  const [selectedDate, setSelectedDate] = useState<FestFoodDate>(() =>
    getDefaultFestDate()
  );
  const [selectedMeal, setSelectedMeal] = useState<MealType>(() =>
    getDefaultMealForDate(getDefaultFestDate())
  );

  const [colleges, setColleges] = useState<FoodCollegeCard[]>([]);
  const [summary, setSummary] = useState({
    totalColleges: 0,
    totalParticipants: 0,
    totalServed: 0,
    totalNotServed: 0,
  });
  const [loading, setLoading] = useState(true);

  // QR & CIC Search
  const [cicInput, setCicInput] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [matchedStudent, setMatchedStudent] = useState<FoodParticipant | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [expandedAffl, setExpandedAffl] = useState<number | null>(null);
  const [collegeSearch, setCollegeSearch] = useState('');
  const [bulkServingAffl, setBulkServingAffl] = useState<number | null>(null);

  const availableMeals = useMemo(
    () => getMealsForDate(selectedDate),
    [selectedDate]
  );

  const handleDateChange = (nextDate: FestFoodDate) => {
    setSelectedDate(nextDate);
    const meals = getMealsForDate(nextDate);
    if (!meals.includes(selectedMeal)) {
      setSelectedMeal(meals[0]);
    }
    setMatchedStudent(null);
    setLookupError(null);
  };

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/food/roster?date=${selectedDate}&meal=${selectedMeal}`
      );
      if (res.status === 401 || res.status === 403) {
        router.push('/login');
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setColleges(data.colleges || []);
      if (data.summary) setSummary(data.summary);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedMeal, router]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  // Fast O(1) lookup map across all eligible participants for the selected day
  const participantIndex = useMemo(() => {
    const map = new Map<string, FoodParticipant>();
    for (const c of colleges) {
      for (const p of c.participants) {
        map.set(p.cic_no.toUpperCase(), p);
        if (p.chest_no) map.set(p.chest_no.toUpperCase(), p);
      }
    }
    return map;
  }, [colleges]);

  // Live auto-filtered matches as user types CIC No, Chest No, or Name
  const liveMatchedStudents = useMemo(() => {
    const raw = cicInput.trim();
    if (!raw) return [];
    const clean = extractCicFromScan(raw);
    const exact = participantIndex.get(clean);
    if (exact) return [exact];

    const q = raw.toLowerCase();
    const matches: FoodParticipant[] = [];
    for (const c of colleges) {
      for (const p of c.participants) {
        if (
          p.cic_no.toLowerCase().includes(q) ||
          (p.chest_no && p.chest_no.toLowerCase().includes(q)) ||
          p.name.toLowerCase().includes(q)
        ) {
          matches.push(p);
          if (matches.length >= 8) return matches;
        }
      }
    }
    return matches;
  }, [cicInput, colleges, participantIndex]);

  const lookupByCic = useCallback(
    (rawCic: string) => {
      const clean = extractCicFromScan(rawCic);
      setCicInput(clean);
      setLookupError(null);
      if (!clean) {
        setMatchedStudent(null);
        return;
      }
      const found = participantIndex.get(clean);
      if (!found) {
        setMatchedStudent(null);
        setLookupError(
          `CIC "${clean}" is not in ${
            selectedDate === FEST_DAY_1 ? 'Day 1 (21 Dec)' : 'Day 2 (22 Dec)'
          } meal list.`
        );
      } else {
        setMatchedStudent(found);
      }
    },
    [participantIndex, selectedDate]
  );

  const toggleServedStatus = async (student: FoodParticipant) => {
    const nextServed = !student.served;

    // Optimistic UI update across matchedStudent, colleges, and summary
    setMatchedStudent((prev) =>
      prev && prev.cic_no === student.cic_no ? { ...prev, served: nextServed } : prev
    );
    setColleges((prev) =>
      prev.map((c) => {
        if (c.affl_no !== student.college_affl_no) return c;
        const updatedParts = c.participants.map((p) =>
          p.cic_no === student.cic_no ? { ...p, served: nextServed } : p
        );
        const servedParts = updatedParts.filter((p) => p.served).length;
        const servedCoords = c.coordinators.filter(
          (coord) => coord.name !== 'Not assigned' && coord.served
        ).length;
        return {
          ...c,
          participants: updatedParts,
          servedCount: servedParts + servedCoords,
        };
      })
    );
    setSummary((prev) => ({
      ...prev,
      totalServed: Math.max(0, prev.totalServed + (nextServed ? 1 : -1)),
      totalNotServed: Math.max(0, prev.totalNotServed + (nextServed ? -1 : 1)),
    }));

    try {
      await fetch('/api/food/serve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fest_date: selectedDate,
          meal_type: selectedMeal,
          cic_no: student.cic_no,
          student_id: student.student_id,
          student_name: student.name,
          college_affl_no: student.college_affl_no,
          served: nextServed,
        }),
      });
    } catch {
      // Revert if network fails
      loadRoster();
    }
  };

  const toggleCoordinatorServedStatus = async (coord: FoodCoordinator) => {
    if (coord.name === 'Not assigned') return;
    const nextServed = !coord.served;

    setColleges((prev) =>
      prev.map((c) => {
        if (c.affl_no !== coord.college_affl_no) return c;
        const updatedCoords = c.coordinators.map((item) =>
          item.staff_key === coord.staff_key ? { ...item, served: nextServed } : item
        );
        const servedParts = c.participants.filter((p) => p.served).length;
        const servedCoords = updatedCoords.filter(
          (item) => item.name !== 'Not assigned' && item.served
        ).length;
        return {
          ...c,
          coordinators: updatedCoords,
          servedCount: servedParts + servedCoords,
        };
      })
    );
    setSummary((prev) => ({
      ...prev,
      totalServed: Math.max(0, prev.totalServed + (nextServed ? 1 : -1)),
      totalNotServed: Math.max(0, prev.totalNotServed + (nextServed ? -1 : 1)),
    }));

    try {
      await fetch('/api/food/serve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fest_date: selectedDate,
          meal_type: selectedMeal,
          cic_no: coord.staff_key,
          student_id: null,
          student_name: `${coord.name} (${coord.role})`,
          college_affl_no: coord.college_affl_no,
          served: nextServed,
        }),
      });
    } catch {
      loadRoster();
    }
  };

  const serveAllForCollege = async (college: FoodCollegeCard, targetServed: boolean) => {
    const activeCoords = college.coordinators.filter(
      (coord) => coord.name !== 'Not assigned'
    );
    const items = [
      ...college.participants.map((p) => ({
        cic_no: p.cic_no,
        student_id: p.student_id,
        student_name: p.name,
      })),
      ...activeCoords.map((coord) => ({
        cic_no: coord.staff_key,
        student_id: null,
        student_name: `${coord.name} (${coord.role})`,
      })),
    ];

    if (items.length === 0) return;
    setBulkServingAffl(college.affl_no);

    const prevServedCount = college.servedCount;
    const nextServedCount = targetServed ? college.totalCount : 0;
    const delta = nextServedCount - prevServedCount;

    setColleges((prev) =>
      prev.map((c) => {
        if (c.affl_no !== college.affl_no) return c;
        return {
          ...c,
          participants: c.participants.map((p) => ({ ...p, served: targetServed })),
          coordinators: c.coordinators.map((coord) =>
            coord.name === 'Not assigned' ? coord : { ...coord, served: targetServed }
          ),
          servedCount: nextServedCount,
        };
      })
    );
    setSummary((prev) => ({
      ...prev,
      totalServed: Math.max(0, prev.totalServed + delta),
      totalNotServed: Math.max(0, prev.totalNotServed - delta),
    }));

    try {
      const res = await fetch('/api/food/serve-college', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fest_date: selectedDate,
          meal_type: selectedMeal,
          college_affl_no: college.affl_no,
          served: targetServed,
          items,
        }),
      });
      if (!res.ok) {
        await loadRoster();
      }
    } catch {
      await loadRoster();
    } finally {
      setBulkServingAffl(null);
    }
  };

  const filteredColleges = useMemo(() => {
    const q = collegeSearch.trim().toLowerCase();
    return colleges.filter((c) => {
      if (c.totalCount === 0 && !q) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        String(c.affl_no).includes(q) ||
        c.participants.some(
          (p) =>
            p.name.toLowerCase().includes(q) || p.cic_no.toLowerCase().includes(q)
        )
      );
    });
  }, [colleges, collegeSearch]);

  const handleLogout = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-body pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg sm:text-xl leading-none">
                Food Supply Desk
              </h1>
              <p className="text-[11px] text-slate-500">
                Wafy State Arts Fest 2026
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {/* Date & Meal Switcher */}
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <span>Fest Day</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleDateChange(FEST_DAY_1)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  selectedDate === FEST_DAY_1
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Day 1 • 21 Dec 2026
              </button>
              <button
                type="button"
                onClick={() => handleDateChange(FEST_DAY_2)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  selectedDate === FEST_DAY_2
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Day 2 • 22 Dec 2026
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-500 mr-1">Meal:</span>
            {availableMeals.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMeal(m)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  selectedMeal === m
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {MEAL_LABELS[m]}
              </button>
            ))}
          </div>
        </section>

        {/* Quick Scan / Auto-Filter CIC No. Lookup */}
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={cicInput}
                onChange={(e) => {
                  setCicInput(e.target.value);
                  setMatchedStudent(null);
                  setLookupError(null);
                }}
                placeholder="Type CIC No., Chest No., or Student Name (auto-filters)..."
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-sm"
            >
              <QrCode className="w-4 h-4" />
              <span>Scan QR</span>
            </button>
          </div>

          {lookupError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
              {lookupError}
            </div>
          )}

          {cicInput.trim() && !lookupError && liveMatchedStudents.length === 0 && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
              No matching student found for &ldquo;{cicInput.trim()}&rdquo; in{' '}
              {selectedDate === FEST_DAY_1 ? 'Day 1 (21 Dec)' : 'Day 2 (22 Dec)'} meal list.
            </div>
          )}

          {(matchedStudent ? [matchedStudent] : liveMatchedStudents).map((student) => (
            <div
              key={student.cic_no}
              className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900">
                    {student.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 text-[11px] font-bold text-slate-800">
                    {student.cic_no}
                  </span>
                  {student.is_stayover && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-[10px] font-bold text-amber-800">
                      Stay-Over
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  AFF-{student.college_affl_no} • {student.college_name}
                </p>
              </div>

              <button
                type="button"
                onClick={() => toggleServedStatus(student)}
                className={`w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-2xl text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer shadow-sm ${
                  student.served
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {student.served ? (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Served</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5" />
                    <span>Not Served (Tap to Serve)</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </section>

        {/* Summary Counters */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
            <p className="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
              {summary.totalParticipants}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">Day Eligible</p>
          </div>
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
            <p className="text-lg sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
              {summary.totalServed}
            </p>
            <p className="text-[11px] font-semibold text-emerald-800">Served</p>
          </div>
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5">
            <p className="text-lg sm:text-2xl font-extrabold text-rose-700 tabular-nums">
              {summary.totalNotServed}
            </p>
            <p className="text-[11px] font-semibold text-rose-800">Not Served</p>
          </div>
        </div>

        {/* College Cards List */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-xl text-slate-900">
              Participating Colleges ({filteredColleges.length})
            </h2>
            <input
              type="text"
              value={collegeSearch}
              onChange={(e) => setCollegeSearch(e.target.value)}
              placeholder="Filter college or student..."
              className="px-3.5 py-2 rounded-full bg-white border border-slate-200 text-xs text-slate-900 w-full sm:w-64"
            />
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
            </div>
          ) : filteredColleges.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
              No scheduled participants found for this day yet.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredColleges.map((college) => {
                const isExpanded = expandedAffl === college.affl_no;
                return (
                  <div
                    key={college.affl_no}
                    className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedAffl((prev) =>
                          prev === college.affl_no ? null : college.affl_no
                        )
                      }
                      className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-extrabold shrink-0">
                          AFF-{college.affl_no}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-sm sm:text-base text-slate-900 truncate">
                            {college.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {college.totalCount} participants on{' '}
                            {selectedDate === FEST_DAY_1 ? 'Day 1' : 'Day 2'}
                            {college.isStayOverEnabled && selectedDate === FEST_DAY_2
                              ? ' • Stay-Over Included'
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-700 tabular-nums">
                          {college.servedCount}/{college.totalCount}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-slate-100 p-4 sm:p-5 bg-slate-50/60 space-y-4">
                        {/* Bulk Serve All Action Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5">
                          <span className="text-xs font-bold text-slate-600">
                            Quick Group Action ({college.servedCount}/{college.totalCount} served)
                          </span>
                          <div className="flex items-center gap-2">
                            {college.servedCount < college.totalCount ? (
                              <button
                                type="button"
                                disabled={bulkServingAffl === college.affl_no}
                                onClick={() => serveAllForCollege(college, true)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-xs"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>
                                  {bulkServingAffl === college.affl_no
                                    ? 'Serving All...'
                                    : `Serve All (${college.totalCount - college.servedCount} left)`}
                                </span>
                              </button>
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>All Served</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={bulkServingAffl === college.affl_no}
                                  onClick={() => serveAllForCollege(college, false)}
                                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer"
                                >
                                  Reset All
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* College Staff (4 Coordinators) */}
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-emerald-600" />
                            College Staff &amp; Coordinators
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            {college.coordinators.map((coord) => (
                              <div
                                key={coord.staff_key}
                                className="rounded-2xl bg-white border border-slate-200 p-3 text-xs flex flex-col justify-between gap-2.5"
                              >
                                <div>
                                  <p className="text-[10px] font-bold uppercase text-amber-700">
                                    {coord.role}
                                  </p>
                                  <p className="font-bold text-slate-900 mt-0.5 truncate">
                                    {coord.name}
                                  </p>
                                  {coord.phone && (
                                    <a
                                      href={`tel:${coord.phone}`}
                                      className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold mt-1 hover:underline"
                                    >
                                      <Phone className="w-3 h-3" />
                                      {coord.phone}
                                    </a>
                                  )}
                                </div>

                                {coord.name !== 'Not assigned' && (
                                  <button
                                    type="button"
                                    onClick={() => toggleCoordinatorServedStatus(coord)}
                                    className={`w-full px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-white transition-all active:scale-95 cursor-pointer ${
                                      coord.served
                                        ? 'bg-emerald-600 hover:bg-emerald-700'
                                        : 'bg-rose-600 hover:bg-rose-700'
                                    }`}
                                  >
                                    {coord.served ? 'Served' : 'Not Served'}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Day Participants */}
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Day Participants ({college.participants.length})
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {college.participants.map((p) => (
                              <div
                                key={p.cic_no}
                                className="rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {p.name}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {p.cic_no}
                                    {p.chest_no ? ` • Chest ${p.chest_no}` : ''}
                                    {p.is_stayover ? ' • Stay-Over' : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleServedStatus(p)}
                                  className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-white transition-all active:scale-95 cursor-pointer ${
                                    p.served
                                      ? 'bg-emerald-600 hover:bg-emerald-700'
                                      : 'bg-rose-600 hover:bg-rose-700'
                                  }`}
                                >
                                  {p.served ? 'Served' : 'Not Served'}
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {scannerOpen && (
        <FoodQrScanner
          onScan={(cic) => {
            setScannerOpen(false);
            lookupByCic(cic);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
