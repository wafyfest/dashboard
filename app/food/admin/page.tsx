'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Utensils,
  ShieldCheck,
  Download,
  LogOut,
  ChevronDown,
  ChevronUp,
  Loader2,
  BedDouble,
  ExternalLink,
  Search,
} from 'lucide-react';
import {
  FEST_DAY_1,
  FEST_DAY_2,
  FestFoodDate,
  FoodCollegeCard,
  MEAL_LABELS,
  MealType,
  getDefaultFestDate,
  getDefaultMealForDate,
  getMealsForDate,
} from '@/lib/foodUtils';
import { useFest } from '@/lib/context/FestContext';

export default function FoodAdminPage() {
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'served' | 'not_served'>('all');
  const [query, setQuery] = useState('');
  const [expandedAffl, setExpandedAffl] = useState<number | null>(null);
  const [togglingStayover, setTogglingStayover] = useState<number | null>(null);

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

  const handleToggleStayover = async (college: FoodCollegeCard) => {
    const nextVal = !college.isStayOverEnabled;
    setTogglingStayover(college.affl_no);
    try {
      const res = await fetch('/api/food/stayover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          affl_no: college.affl_no,
          include_day1_students: nextVal,
        }),
      });
      if (res.ok) {
        await loadRoster();
      }
    } finally {
      setTogglingStayover(null);
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Date', 'Meal', 'AFF_No', 'College', 'CIC_No', 'Student_Name', 'Stay_Over', 'Status'].join(','),
    ];
    for (const c of colleges) {
      if (c.totalCount === 0 && !c.isStayOverEnabled) continue;
      for (const coord of c.coordinators) {
        if (coord.name === 'Not assigned') continue;
        if (statusFilter === 'served' && !coord.served) continue;
        if (statusFilter === 'not_served' && coord.served) continue;
        rows.push(
          [
            selectedDate,
            selectedMeal,
            c.affl_no,
            `"${c.name.replace(/"/g, '""')}"`,
            coord.staff_key,
            `"${coord.name.replace(/"/g, '""')} (${coord.role})"`,
            'STAFF',
            coord.served ? 'SERVED' : 'NOT_SERVED',
          ].join(',')
        );
      }
      for (const p of c.participants) {
        if (statusFilter === 'served' && !p.served) continue;
        if (statusFilter === 'not_served' && p.served) continue;
        rows.push(
          [
            selectedDate,
            selectedMeal,
            c.affl_no,
            `"${c.name.replace(/"/g, '""')}"`,
            p.cic_no,
            `"${p.name.replace(/"/g, '""')}"`,
            p.is_stayover ? 'YES' : 'NO',
            p.served ? 'SERVED' : 'NOT_SERVED',
          ].join(',')
        );
      }
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `food-report-${selectedDate}-${selectedMeal}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredColleges = useMemo(() => {
    const q = query.trim().toLowerCase();
    return colleges
      .map((c) => {
        const filteredParts = c.participants.filter((p) => {
          if (statusFilter === 'served' && !p.served) return false;
          if (statusFilter === 'not_served' && p.served) return false;
          if (!q) return true;
          return (
            p.name.toLowerCase().includes(q) ||
            p.cic_no.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            String(c.affl_no).includes(q)
          );
        });
        return { ...c, filteredParticipants: filteredParts };
      })
      .filter((c) => {
        if (q) {
          return (
            c.name.toLowerCase().includes(q) ||
            String(c.affl_no).includes(q) ||
            c.filteredParticipants.length > 0
          );
        }
        return c.totalCount > 0 || c.isStayOverEnabled;
      });
  }, [colleges, query, statusFilter]);

  const handleLogout = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-body pb-16">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg sm:text-xl leading-none">
                Food Manager Control
              </h1>
              <p className="text-[11px] text-slate-500">
                Full Meal Counts, Stay-Over Colleges &amp; Reports
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/food"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700"
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>Scanner Desk</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-5">
        {/* Date & Meal Selector */}
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleDateChange(FEST_DAY_1)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                selectedDate === FEST_DAY_1
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              Day 1 • 21 Dec 2026
            </button>
            <button
              type="button"
              onClick={() => handleDateChange(FEST_DAY_2)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                selectedDate === FEST_DAY_2
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              Day 2 • 22 Dec 2026
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {availableMeals.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMeal(m)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                  selectedMeal === m
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {MEAL_LABELS[m]}
              </button>
            ))}
          </div>
        </section>

        {/* Full Overview Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {summary.totalColleges}
            </p>
            <p className="text-xs font-semibold text-slate-500">Active Colleges</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {summary.totalParticipants}
            </p>
            <p className="text-xs font-semibold text-slate-500">Total Eligible</p>
          </div>
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
            <p className="text-2xl font-extrabold text-emerald-700 tabular-nums">
              {summary.totalServed}
            </p>
            <p className="text-xs font-semibold text-emerald-800">Took Food (Served)</p>
          </div>
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4">
            <p className="text-2xl font-extrabold text-rose-700 tabular-nums">
              {summary.totalNotServed}
            </p>
            <p className="text-xs font-semibold text-rose-800">Not Taken Yet</p>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex gap-2">
            {[
              { id: 'all', label: 'All Students' },
              { id: 'served', label: 'Served Only' },
              { id: 'not_served', label: 'Not Served Yet' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() =>
                  setStatusFilter(f.id as 'all' | 'served' | 'not_served')
                }
                className={`px-3.5 py-2 rounded-full text-xs font-bold border cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search college, AFF, student, CIC..."
              className="w-full pl-10 pr-4 py-2 rounded-full bg-white border border-slate-200 text-xs text-slate-900"
            />
          </div>
        </div>

        {/* College Breakdown + Day-2 Stay-Over Toggle */}
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredColleges.map((c) => {
              const isExpanded = expandedAffl === c.affl_no;
              return (
                <div
                  key={c.affl_no}
                  className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-xs"
                >
                  <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedAffl((prev) =>
                          prev === c.affl_no ? null : c.affl_no
                        )
                      }
                      className="flex-1 flex items-center gap-3 text-left min-w-0 cursor-pointer"
                    >
                      <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-extrabold shrink-0">
                        AFF-{c.affl_no}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-sm sm:text-base text-slate-900 truncate">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Served: <strong className="text-emerald-700">{c.servedCount}</strong> •
                          Pending:{' '}
                          <strong className="text-rose-700">
                            {c.totalCount - c.servedCount}
                          </strong>{' '}
                          • Total: <strong>{c.totalCount}</strong>
                        </p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {/* Day-2 Stay-Over Inclusion Toggle (Only shown on Day 2) */}
                    {selectedDate === FEST_DAY_2 && (
                      <button
                        type="button"
                        disabled={togglingStayover === c.affl_no}
                        onClick={() => handleToggleStayover(c)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                          c.isStayOverEnabled
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <BedDouble className="w-3.5 h-3.5" />
                        <span>
                          {c.isStayOverEnabled
                            ? 'Day-2 Stay-Over ON'
                            : 'Add Day-1 Students to Day 2'}
                        </span>
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-100 p-4 sm:p-5 bg-slate-50/70 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                        {c.coordinators.map((coord) => (
                          <div
                            key={coord.staff_key}
                            className="rounded-xl bg-white border border-slate-200 p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase text-amber-700">
                                {coord.role}
                              </span>
                              <p className="font-bold text-slate-900 truncate">{coord.name}</p>
                              {coord.phone && (
                                <p className="text-[11px] text-emerald-700">{coord.phone}</p>
                              )}
                            </div>
                            {coord.name !== 'Not assigned' && (
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                                  coord.served
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {coord.served ? 'Served' : 'Not Served'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {c.filteredParticipants.map((p) => (
                          <div
                            key={p.cic_no}
                            className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">{p.name}</p>
                              <p className="text-[10px] text-slate-500">
                                {p.cic_no}
                                {p.is_stayover ? ' • Stay-Over' : ''}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                                p.served
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {p.served ? 'Served' : 'Not Served'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
