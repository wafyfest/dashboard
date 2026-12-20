'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sparkles,
  Star,
  Award,
  Globe,
  CheckCircle2,
  Loader2,
  Search,
  Save,
  EyeOff
} from 'lucide-react';
import { College, Item, Result } from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { getCanonicalChestNo } from '@/lib/utils/studentIdentity';
import {
  NOTABLE_STAR_DEFINITIONS,
  NotableStarRecord,
  computeAutoIndividualChampions,
} from '@/lib/utils/notableStars';

interface NotableStarsManagerProps {
  colleges: College[];
  items: Item[];
  results: Result[];
}

export function NotableStarsManager({ colleges, items, results }: NotableStarsManagerProps) {
  const students = useMemo(() => festService.getStudents(), [results]);

  const [savedByKey, setSavedByKey] = useState<Record<string, NotableStarRecord>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Manual selection state per award_key
  const [studentSearchByKey, setStudentSearchByKey] = useState<Record<string, string>>({});
  const [selectedStudentIdByKey, setSelectedStudentIdByKey] = useState<Record<string, string>>({});

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetch('/api/notable-stars?scope=festival&includeTitles=1', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : { notableStars: [] }))
      .then(data => {
        if (cancelled) return;
        const map: Record<string, NotableStarRecord> = {};
        for (const row of data?.notableStars || []) {
          if (row?.award_key) map[row.award_key] = row;
        }
        setSavedByKey(map);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const autoComputed = useMemo(
    () => computeAutoIndividualChampions({ results, items, students, colleges }),
    [results, items, students, colleges]
  );

  const collegesByAffl = useMemo(
    () => new Map(colleges.map(c => [Number(c.affl_no), c])),
    [colleges]
  );

  const saveRecord = async (record: NotableStarRecord) => {
    setSavingKey(record.award_key);
    try {
      const res = await fetch('/api/notable-stars', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'save', ...record }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json?.error || 'Failed to save Notable Star');
        return;
      }
      if (json?.record) {
        setSavedByKey(prev => ({ ...prev, [record.award_key]: json.record }));
      }
      showToast(
        record.published
          ? `${record.title} saved & published as Notable Star`
          : `${record.title} saved as draft`
      );
    } finally {
      setSavingKey(null);
    }
  };

  const togglePublish = async (awardKey: string, nextPublished: boolean, fallbackRecord?: NotableStarRecord) => {
    if (!savedByKey[awardKey] && fallbackRecord) {
      await saveRecord({ ...fallbackRecord, published: nextPublished });
      return;
    }
    setSavingKey(awardKey);
    try {
      const res = await fetch('/api/notable-stars', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'toggle_publish', award_key: awardKey, published: nextPublished }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json?.error || 'Failed to update publish status');
        return;
      }
      if (json?.record) {
        setSavedByKey(prev => ({ ...prev, [awardKey]: json.record }));
      }
      showToast(nextPublished ? 'Published to Notable Stars!' : 'Unpublished from Notable Stars.');
    } finally {
      setSavingKey(null);
    }
  };

  const autoDefs = NOTABLE_STAR_DEFINITIONS.filter(d => d.mode === 'auto');
  const manualDefs = NOTABLE_STAR_DEFINITIONS.filter(d => d.mode === 'manual');

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-20 right-6 z-50 bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-emerald-500/40 px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Info Banner */}
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
            <Star className="w-4 h-4 text-amber-500" />
            Individual Champions &amp; Notable Stars
          </CardTitle>
          <CardDescription className="text-xs text-[var(--text-secondary)]">
            Manage official titles here (Kalaprathibha, Sargaprathibha, Emerging Star, and manual special awards). When published, Student &amp; College portals display these winners as <strong>Notable Stars</strong> without revealing their exact title labels.
          </CardDescription>
        </CardHeader>
      </Card>

      {/* 1. Auto-Calculated Titles */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
            <Sparkles className="w-4 h-4 text-[var(--f-saffron-text)]" />
            Auto-Calculated Titles (Kalaprathibha, Sargaprathibha &amp; Emerging Star)
          </CardTitle>
          <CardDescription className="text-xs text-[var(--text-secondary)]">
            Calculated live from published individual-event results (group events excluded; tie-breaker: total pts → A+ count → Cat A pts).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {autoDefs.map(def => {
            const computed = autoComputed[def.award_key];
            const saved = savedByKey[def.award_key];
            const active = saved?.student_name ? saved : computed;
            const isPub = Boolean(saved?.published);
            const isBusy = savingKey === def.award_key;

            return (
              <div
                key={def.award_key}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-heading font-bold text-sm text-[var(--text-primary)]">
                        {def.title}
                      </span>
                      <Badge variant="outline" size="sm" className="text-[10px]">
                        {def.category}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{def.description}</p>
                  </div>
                  {isPub ? (
                    <Badge variant="success" size="sm" className="shrink-0">Published</Badge>
                  ) : (
                    <Badge variant="amber" size="sm" className="shrink-0">Draft</Badge>
                  )}
                </div>

                {computed?.student_name ? (
                  <div className="p-2.5 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {computed.student_name}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        Chest #{computed.chest_no || '—'} • {computed.college_name || 'N/A'}
                      </div>
                    </div>
                    <Badge variant="saffron" size="sm" className="font-mono font-bold shrink-0">
                      {computed.points} pts
                    </Badge>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-[var(--bg-page)] border border-dashed border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] italic">
                    No eligible published individual results yet.
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  {computed?.student_name && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={isBusy || isLoading}
                      onClick={() => saveRecord({ ...computed, published: isPub })}
                      className="gap-1 text-xs cursor-pointer"
                    >
                      {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                      <span>Sync</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="xs"
                    variant={isPub ? 'destructive' : 'saffron'}
                    disabled={isBusy || isLoading || !active?.student_name}
                    onClick={() => togglePublish(def.award_key, !isPub, computed)}
                    className="gap-1 text-xs font-semibold cursor-pointer"
                  >
                    {isPub ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                    <span>{isPub ? 'Unpublish' : 'Publish Star'}</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 2. Manual Special Titles */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
            <Award className="w-4 h-4 text-purple-500" />
            Manual Special Titles (Kavyashreshtan, Best Debater, Moral Video &amp; Young Diplomat)
          </CardTitle>
          <CardDescription className="text-xs text-[var(--text-secondary)]">
            Search and assign the winning student manually, save, and publish as a Notable Star.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {manualDefs.map(def => {
            const saved = savedByKey[def.award_key];
            const isPub = Boolean(saved?.published);
            const isBusy = savingKey === def.award_key;
            const query = (studentSearchByKey[def.award_key] || '').trim().toLowerCase();
            const matchingStudents = query.length >= 2
              ? students
                  .filter(s => {
                    const name = (s.full_name || s.name || '').toLowerCase();
                    const chest = (getCanonicalChestNo(s) || '').toLowerCase();
                    const cic = String(s.cic_no || '').toLowerCase();
                    return name.includes(query) || chest.includes(query) || cic.includes(query);
                  })
                  .slice(0, 20)
              : [];

            const selectedStuId = selectedStudentIdByKey[def.award_key];
            const selectedStu = selectedStuId ? students.find(s => String(s.id) === selectedStuId) : undefined;

            const handleSaveManual = () => {
              if (!selectedStu) return;
              const col = collegesByAffl.get(Number(selectedStu.college_affl_no));
              const chest = getCanonicalChestNo(selectedStu);
              saveRecord({
                award_key: def.award_key,
                title: def.title,
                category: def.category,
                mode: 'manual',
                chest_no: chest && chest !== '—' ? chest : null,
                cic_no: selectedStu.cic_no != null ? String(selectedStu.cic_no) : null,
                student_name: selectedStu.full_name || selectedStu.name,
                college_affl_no: Number(selectedStu.college_affl_no),
                college_name: col?.short_name || col?.name || `College #${selectedStu.college_affl_no}`,
                points: 0,
                published: isPub,
              });
            };

            return (
              <div
                key={def.award_key}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-heading font-bold text-sm text-[var(--text-primary)]">
                      {def.title}
                    </span>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{def.description}</p>
                  </div>
                  {isPub ? (
                    <Badge variant="success" size="sm" className="shrink-0">Published</Badge>
                  ) : (
                    <Badge variant="outline" size="sm" className="shrink-0">Draft</Badge>
                  )}
                </div>

                {saved?.student_name && (
                  <div className="p-2.5 rounded-lg bg-[var(--bg-page)] border border-emerald-500/25 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {saved.student_name}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        Chest #{saved.chest_no || '—'} • {saved.college_name || 'N/A'}
                      </div>
                    </div>
                    <Badge variant="outline" size="sm" className="text-[10px] shrink-0">Assigned</Badge>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={studentSearchByKey[def.award_key] || ''}
                      onChange={e => setStudentSearchByKey(prev => ({ ...prev, [def.award_key]: e.target.value }))}
                      placeholder="Search student by name, chest #, or CIC..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]"
                    />
                  </div>
                  {matchingStudents.length > 0 && (
                    <select
                      value={selectedStuId || ''}
                      onChange={e => setSelectedStudentIdByKey(prev => ({ ...prev, [def.award_key]: e.target.value }))}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]"
                    >
                      <option value="">Select matching student ({matchingStudents.length})...</option>
                      {matchingStudents.map(s => {
                        const col = collegesByAffl.get(Number(s.college_affl_no));
                        const chest = getCanonicalChestNo(s);
                        return (
                          <option key={s.id} value={s.id}>
                            #{chest} — {s.full_name || s.name} ({col?.short_name || s.college_affl_no})
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={isBusy || !selectedStu}
                    onClick={handleSaveManual}
                    className="gap-1 text-xs cursor-pointer"
                  >
                    {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                    <span>Save Winner</span>
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant={isPub ? 'destructive' : 'saffron'}
                    disabled={isBusy || !saved?.student_name}
                    onClick={() => togglePublish(def.award_key, !isPub)}
                    className="gap-1 text-xs font-semibold cursor-pointer"
                  >
                    {isPub ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                    <span>{isPub ? 'Unpublish' : 'Publish Star'}</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
