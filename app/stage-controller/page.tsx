'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Radio,
  ShieldCheck,
  Lock,
  KeyRound,
  Loader2,
  LogOut
} from 'lucide-react';
import { DashboardLayout, NavItem } from '@/components/layout/DashboardLayout';
import { DashboardSkeleton } from '@/components/ui/DashboardSkeleton';
import { StageControllerResultView } from '@/components/roles/StageControllerResultView';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function StageControllerPage() {
  const { refreshKey, currentRole } = useFest();
  const stages = useMemo(() => festService.getStages(), [refreshKey]);
  const [activeTab, setActiveTab] = useState<string>('stage-1');
  const [isMounted, setIsMounted] = useState(false);

  // Per-stage verification state (enforced for stage_controller role; bypassed by admin & read-only result_entry)
  const [isCheckingStageAuth, setIsCheckingStageAuth] = useState(true);
  const [verifiedStageNumber, setVerifiedStageNumber] = useState<number | null>(null);
  const [assignedStageNumber, setAssignedStageNumber] = useState<number | null>(null);
  const [selectedVerifyStage, setSelectedVerifyStage] = useState<number>(1);
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const requiresStageVerification = currentRole === 'stage_controller';

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    if (!requiresStageVerification) {
      setIsCheckingStageAuth(false);
      return;
    }

    let cancelled = false;
    setIsCheckingStageAuth(true);
    fetch('/api/stage-controller/verify', { credentials: 'include' })
      .then(r => r.json())
      .then(data => {
        if (cancelled) return;
        const assigned = data?.assignedStageNumber ?? null;
        const verified = data?.verifiedStageNumber ?? null;
        setAssignedStageNumber(assigned);
        setVerifiedStageNumber(verified);
        if (assigned != null) {
          setSelectedVerifyStage(assigned);
        } else {
          const currentStages = festService.getStages();
          if (currentStages.length > 0) {
            setSelectedVerifyStage(currentStages[0].stage_number);
          }
        }
        if (verified != null) {
          setActiveTab(`stage-${verified}`);
        }
      })
      .catch(() => {
        if (!cancelled) setVerifiedStageNumber(null);
      })
      .finally(() => {
        if (!cancelled) setIsCheckingStageAuth(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isMounted, requiresStageVerification]);

  useEffect(() => {
    if (requiresStageVerification && verifiedStageNumber != null) {
      setActiveTab(`stage-${verifiedStageNumber}`);
      return;
    }
    if (stages.length > 0 && activeTab !== 'outdoor' && !activeTab.startsWith('stage-')) {
      setActiveTab(`stage-${stages[0].stage_number}`);
    }
  }, [stages, activeTab, requiresStageVerification, verifiedStageNumber]);

  const handleVerifyStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setIsVerifying(true);
    try {
      const res = await fetch('/api/stage-controller/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'verify',
          stageNumber: assignedStageNumber ?? selectedVerifyStage,
          accessCode: accessCodeInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setVerifyError(json?.error || 'Verification failed.');
        return;
      }
      setVerifiedStageNumber(Number(json.verifiedStageNumber));
      setActiveTab(`stage-${json.verifiedStageNumber}`);
      setAccessCodeInput('');
    } catch (err: any) {
      setVerifyError(err?.message || 'Network error during verification.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleLockStage = async () => {
    await fetch('/api/stage-controller/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action: 'logout' }),
    }).catch(() => {});
    setVerifiedStageNumber(null);
    setAccessCodeInput('');
    setVerifyError(null);
  };

  // Sidebar navigation: Stages from the stages table (Stage 1 renamed to Active Events)
  // Guard with isMounted so SSR and initial client hydration render identical navItems (prevents React #418)
  const navItems: NavItem[] = useMemo(() => {
    if (!isMounted) return [];
    const visibleStages =
      requiresStageVerification
        ? (verifiedStageNumber != null ? stages.filter(st => st.stage_number === verifiedStageNumber) : [])
        : stages;
    return visibleStages.map(st => ({
      id: `stage-${st.stage_number}`,
      label: st.stage_number === 1 ? 'Active Events' : st.name,
      icon: Radio
    }));
  }, [isMounted, stages, requiresStageVerification, verifiedStageNumber]);

  const activeStageNumber = useMemo<number | null>(() => {
    if (requiresStageVerification && verifiedStageNumber != null) {
      return verifiedStageNumber;
    }
    if (activeTab === 'outdoor') return null;
    if (activeTab.startsWith('stage-')) {
      const num = parseInt(activeTab.replace('stage-', ''), 10);
      return isNaN(num) ? 1 : num;
    }
    return 1;
  }, [activeTab, requiresStageVerification, verifiedStageNumber]);

  if (!isMounted) {
    return (
      <DashboardLayout
        portalTitle="Stage Controller"
        roleBadge="Stage Controller"
        navItems={navItems}
        activeItemId={activeTab}
        onSelectNavItem={setActiveTab}
      >
        <DashboardSkeleton statCards={0} />
      </DashboardLayout>
    );
  }

  return (
    <ProtectedRoute allowedRoles={['stage_controller', 'result_entry', 'admin']}>
      <DashboardLayout
        portalTitle="Stage Controller"
        roleBadge="Stage Controller"
        navItems={navItems}
        activeItemId={activeTab}
        onSelectNavItem={(id) => {
          if (requiresStageVerification && verifiedStageNumber != null) {
            setActiveTab(`stage-${verifiedStageNumber}`);
            return;
          }
          setActiveTab(id);
        }}
      >
        <div className="max-w-7xl mx-auto">
          {requiresStageVerification && isCheckingStageAuth ? (
            <DashboardSkeleton statCards={0} />
          ) : requiresStageVerification && verifiedStageNumber == null ? (
            <div className="max-w-md mx-auto mt-10">
              <Card className="border-amber-500/30 [box-shadow:var(--shadow-elevated)]">
                <CardHeader className="flex flex-col items-stretch space-y-2">
                  <div className="flex items-center justify-between w-full">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-[var(--f-saffron-text)]">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <Badge variant="saffron" size="sm">Stage Access Gate</Badge>
                  </div>
                  <CardTitle className="font-heading text-lg font-bold text-[var(--text-primary)]">
                    Verify Your Stage
                  </CardTitle>
                  <CardDescription className="text-xs text-[var(--text-secondary)]">
                    Each stage is controlled independently. Select your stage and enter the Stage Access Code provided by the Fest Admin.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleVerifyStage} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[var(--text-primary)] block">
                        Stage
                      </label>
                      <select
                        value={assignedStageNumber ?? selectedVerifyStage}
                        disabled={assignedStageNumber != null}
                        onChange={e => setSelectedVerifyStage(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] disabled:opacity-70"
                      >
                        {stages.map(st => (
                          <option key={st.stage_number} value={st.stage_number}>
                            {st.name} (Stage #{st.stage_number})
                          </option>
                        ))}
                      </select>
                      {assignedStageNumber != null && (
                        <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>Account locked to Stage #{assignedStageNumber}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[var(--text-primary)] block">
                        Stage Access Code
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="password"
                          value={accessCodeInput}
                          onChange={e => setAccessCodeInput(e.target.value)}
                          placeholder="e.g. STG1-XXXX"
                          required
                          autoComplete="off"
                          className="w-full pl-9 pr-3 py-2 text-xs font-mono uppercase rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
                        />
                      </div>
                    </div>

                    {verifyError && (
                      <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 font-medium">
                        {verifyError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="saffron"
                      disabled={isVerifying || !accessCodeInput.trim()}
                      className="w-full font-bold text-xs gap-2 cursor-pointer"
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying Stage...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>Verify &amp; Enter Stage</span>
                        </>
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="space-y-4">
              {requiresStageVerification && verifiedStageNumber != null && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      Verified Controller Session: <strong>{stages.find(s => s.stage_number === verifiedStageNumber)?.name || `Stage ${verifiedStageNumber}`}</strong>
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={handleLockStage}
                    className="gap-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Lock / Switch Stage</span>
                  </Button>
                </div>
              )}
              <StageControllerResultView
                selectedStageNumber={activeStageNumber}
                onSelectStageNumber={(num) => {
                  if (requiresStageVerification && verifiedStageNumber != null) return;
                  setActiveTab(num === null ? 'outdoor' : `stage-${num}`);
                }}
              />
            </div>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
