'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { AuthUser } from '@supabase/supabase-js';
import { UserRole, FestSettings } from '../types/fest';
import { festService } from '../services/festService';
import { createClient } from '@/lib/supabase/client';

interface FestContextType {
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  currentCollegeId: string;
  setCurrentCollegeId: (id: string) => void;
  currentCollegeAfflNo: number;
  setCurrentCollegeAfflNo: (afflNo: number) => void;
  festSettings: FestSettings;
  timeTick: number;
  refreshKey: number;
  triggerRefresh: () => void;
  isSupabaseConnected: boolean;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
  refreshSessionAndSync: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const FestContext = createContext<FestContextType | undefined>(undefined);

function isStudentRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname;
  return p === '/student' || p.startsWith('/student/') || p === '/student-login';
}

function isPublicAuthOrStaticRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname;
  return (
    p === '/login' ||
    p === '/student-login' ||
    p === '/privacy' ||
    p === '/supervisor' ||
    p.startsWith('/supervisor/')
  );
}

function isAdminAppealsRoute(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.pathname !== '/admin') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') === 'appeals';
  } catch {
    return false;
  }
}

function readStudentSessionFromStorage(): { afflNo: number } | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('arts_fest_student_session');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.id || parsed.cic_no)) {
      const afflNo =
        parsed.college_affl_no !== undefined &&
        parsed.college_affl_no !== null &&
        parsed.college_affl_no !== ''
          ? Number(parsed.college_affl_no)
          : 0;
      return { afflNo: Number.isFinite(afflNo) ? afflNo : 0 };
    }
  } catch {
    // Ignore malformed student session
  }
  return null;
}

export function FestProvider({ children }: { children: ReactNode }) {
  const [currentRole, setCurrentRoleState] = useState<UserRole>('student');
  const [currentCollegeAfflNo, setCurrentCollegeAfflNoState] = useState<number>(0);
  const [currentCollegeId, setCurrentCollegeIdState] = useState<string>('');
  const [isAuthenticated, setIsAuthenticatedState] = useState<boolean>(false);

  // Hydrate role/college/auth state from localStorage after mount to avoid SSR hydration mismatches.
  useEffect(() => {
    try {
      const studentRoute = isStudentRoute();
      const studentSessionRaw = localStorage.getItem('arts_fest_student_session');
      const savedRole = localStorage.getItem('arts_fest_active_role');
      const savedAffl = localStorage.getItem('arts_fest_active_affl_no');

      if (studentRoute && studentSessionRaw) {
        setCurrentRoleState('student');
      } else if (savedRole) {
        setCurrentRoleState(savedRole as UserRole);
      }

      if (studentRoute) {
        const studentSession = readStudentSessionFromStorage();
        if (studentSession) {
          setCurrentCollegeAfflNoState(studentSession.afflNo);
          setCurrentCollegeIdState(studentSession.afflNo > 0 ? `col-${studentSession.afflNo}` : '');
        } else if (savedAffl) {
          setCurrentCollegeAfflNoState(Number(savedAffl));
          setCurrentCollegeIdState(`col-${savedAffl}`);
        }
      } else if (savedAffl) {
        setCurrentCollegeAfflNoState(Number(savedAffl));
        setCurrentCollegeIdState(`col-${savedAffl}`);
      }

      if (studentSessionRaw || savedRole) {
        setIsAuthenticatedState(true);
        setIsLoadingAuth(false);
      }
      setFestSettings(festService.getFestSettings());
    } catch {}
  }, []);

  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [festSettings, setFestSettings] = useState<FestSettings>(() => festService.getFestSettings());
  const [timeTick, setTimeTick] = useState<number>(() => Date.now());
  const [isSupabaseConnected, setIsSupabaseConnected] = useState<boolean>(false);
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');

  const isAuthenticatedRef = React.useRef<boolean>(false);
  const currentCollegeAfflNoRef = React.useRef<number>(currentCollegeAfflNo);
  const setIsAuthenticated = (auth: boolean) => {
    isAuthenticatedRef.current = auth;
    setIsAuthenticatedState(auth);
  };

  useEffect(() => {
    currentCollegeAfflNoRef.current = currentCollegeAfflNo;
  }, [currentCollegeAfflNo]);

  // 1. Live Heartbeat (every 10s): automatically updates countdowns, deadline tiers (Normal -> Fine -> Super Fine -> Locked) without page reload
  useEffect(() => {
    const timer = setInterval(() => {
      // Skip unnecessary full-tree re-renders in background tabs, unauthenticated sessions, or public pages
      const path = window.location.pathname;
      if (
        document.visibilityState !== 'visible' ||
        !isAuthenticatedRef.current ||
        path === '/' ||
        path.startsWith('/results')
      ) {
        return;
      }
      setTimeTick(Date.now());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // 2. Cross-tab BroadcastChannel & Storage Event Listeners for Instant Multi-Window Synchronization
  useEffect(() => {
    const applyFreshSettings = (incomingSettings?: FestSettings) => {
      if (incomingSettings) {
        festService.setStorage('festSettings', incomingSettings);
        setFestSettings(incomingSettings);
      } else {
        const fresh = festService.getFestSettings();
        setFestSettings(fresh);
      }
      setRefreshKey(prev => prev + 1);
    };

    let bc: BroadcastChannel | null = null;
    let globalBc: BroadcastChannel | null = null;

    const applyGlobalSync = () => {
      // Local mutations already updated RAM/localStorage, and Realtime handles remote DB changes.
      // Only refresh React state here—never trigger a full 23-table syncWithSupabase(..., true) loop.
      setFestSettings(festService.getFestSettings());
      setRefreshKey(prev => prev + 1);
    };

    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel('wsf_settings_sync');
        bc.onmessage = (event) => {
          if (event.data?.type === 'SETTINGS_UPDATED') {
            applyFreshSettings(event.data?.settings);
          }
        };

        globalBc = new BroadcastChannel('wsf_global_sync');
        globalBc.onmessage = (event) => {
          if (event.data?.type === 'DATA_MUTATED') {
            if (event.data?.entity === 'festSettings' && event.data?.detail?.settings) {
              applyFreshSettings(event.data.detail.settings);
            } else {
              applyGlobalSync();
            }
          }
        };
      } catch {}
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'arts_fest_festSettings' || e.key === 'festSettings' || e.key === 'fest_settings') {
        if (e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue);
            applyFreshSettings(parsed);
            return;
          } catch {}
        }
        applyFreshSettings();
      }
    };

    const handleCustomEvent = (e: any) => {
      applyFreshSettings(e?.detail);
    };

    const handleGlobalSyncEvent = (e: any) => {
      if (e?.detail?.entity === 'festSettings' && e?.detail?.detail?.settings) {
        applyFreshSettings(e.detail.detail.settings);
      } else {
        applyGlobalSync();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorage);
      window.addEventListener('wsf_settings_updated', handleCustomEvent);
      window.addEventListener('wsf_global_sync', handleGlobalSyncEvent);
    }

    return () => {
      if (bc) bc.close();
      if (globalBc) globalBc.close();
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorage);
        window.removeEventListener('wsf_settings_updated', handleCustomEvent);
        window.removeEventListener('wsf_global_sync', handleGlobalSyncEvent);
      }
    };
  }, []);

  const resolveUserAndSync = React.useCallback(async (
    supabaseClient: NonNullable<ReturnType<typeof createClient>>,
    user: AuthUser,
    forceSync: boolean,
    updateRefresh: boolean = true,
    knownAccessToken?: string
  ): Promise<boolean> => {
    if (knownAccessToken && supabaseClient.realtime?.setAuth) {
      supabaseClient.realtime.setAuth(knownAccessToken);
    } else if (!knownAccessToken) {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (accessToken && supabaseClient.realtime?.setAuth) {
        supabaseClient.realtime.setAuth(accessToken);
      }
    }

    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('role, college_affl_no')
      .eq('id', user.id)
      .maybeSingle();

    let role = profile?.role as UserRole | undefined;
    let afflNo: number | null | undefined = profile?.college_affl_no;

    if ((!role || !afflNo) && user.email) {
      const { data: matchedCollege } = await supabaseClient
        .from('colleges')
        .select('affl_no')
        .eq('email', user.email.trim().toLowerCase())
        .maybeSingle();
      if (matchedCollege?.affl_no) {
        afflNo = matchedCollege.affl_no;
        if (!role) role = 'college';
      }
    }

    if (role === 'admin' || role === 'convenor' || role === 'stage_controller' || role === 'result_entry' || role === 'supervisor') {
      setCurrentRoleState(role);
      currentCollegeAfflNoRef.current = 0;
      setIsAuthenticated(true);
      setIsLoadingAuth(false);
      setFestSettings(festService.getFestSettings());

      // Supervisors use the dedicated Supervisor DB; skip main DB full sync
      if (role === 'supervisor') {
        return true;
      }

      // On the Admin Appeals tab (?tab=appeals), only fetch the needed appeals + referenced
      // events/colleges/students instead of running a full 21-table sync (reduces Supabase free-tier usage).
      if ((role === 'admin' || role === 'convenor') && isAdminAppealsRoute() && !festService.hasAuthenticatedSync()) {
        festService.fetchAdminAppeals(forceSync).then(() => {
          setIsSupabaseConnected(true);
          setFestSettings(festService.getFestSettings());
          if (updateRefresh) setRefreshKey(prev => prev + 1);
        }).catch(err => {
          console.warn('Appeals sync error:', err);
        });
        return true;
      }

      // Fast non-blocking background sync so full DB sync doesn't freeze the dashboard loading screen
      festService.syncWithSupabase(undefined, forceSync).then(connected => {
        setIsSupabaseConnected(connected);
        setFestSettings(festService.getFestSettings());
        if (updateRefresh) setRefreshKey(prev => prev + 1);
      }).catch(err => {
        console.warn('Background sync error:', err);
      });
      return true;
    }

    if (role === 'college' && afflNo) {
      setCurrentRoleState('college');
      setCurrentCollegeAfflNoState(afflNo);
      setCurrentCollegeIdState(`col-${afflNo}`);
      currentCollegeAfflNoRef.current = afflNo;
      setIsAuthenticated(true);
      setIsLoadingAuth(false);
      setFestSettings(festService.getFestSettings());

      // Fast non-blocking background sync so full DB sync doesn't freeze the dashboard loading screen
      festService.syncWithSupabase(afflNo, forceSync).then(connected => {
        setIsSupabaseConnected(connected);
        setFestSettings(festService.getFestSettings());
        if (updateRefresh) setRefreshKey(prev => prev + 1);
      }).catch(err => {
        console.warn('Background sync error:', err);
      });
      return true;
    }

    console.warn('[FestContext] User profile missing or college affiliation not assigned');
    setIsAuthenticated(false);
    setIsLoadingAuth(false);
    return false;
  }, []);

  const refreshSessionAndSync = React.useCallback(async (): Promise<boolean> => {
    if (isStudentRoute()) {
      const studentSession = readStudentSessionFromStorage();
      if (studentSession) {
        const sAffl = studentSession.afflNo;
        setCurrentRoleState('student');
        setCurrentCollegeAfflNoState(sAffl);
        setCurrentCollegeIdState(sAffl > 0 ? `col-${sAffl}` : '');
        currentCollegeAfflNoRef.current = sAffl;
        setIsAuthenticated(true);
        setIsLoadingAuth(false);
        festService.syncWithSupabase(sAffl > 0 ? sAffl : undefined, true).then(connected => {
          setIsSupabaseConnected(connected);
          setFestSettings(festService.getFestSettings());
          setRefreshKey(prev => prev + 1);
        }).catch(() => null);
        return true;
      }
    }

    const supabaseClient = createClient();
    if (supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (session?.access_token && supabaseClient.realtime?.setAuth) {
        supabaseClient.realtime.setAuth(session.access_token);
      }
      const { data: { user } } = await supabaseClient.auth.getUser();
      if (user) {
        const ok = await resolveUserAndSync(
          supabaseClient,
          user,
          true,
          true,
          session?.access_token
        );
        setIsLoadingAuth(false);
        return ok;
      }
    }

    const studentSession = readStudentSessionFromStorage();
    if (studentSession) {
      const sAffl = studentSession.afflNo;
      setCurrentRoleState('student');
      setCurrentCollegeAfflNoState(sAffl);
      setCurrentCollegeIdState(sAffl > 0 ? `col-${sAffl}` : '');
      currentCollegeAfflNoRef.current = sAffl;
      setIsAuthenticated(true);
      const connected = await festService.syncWithSupabase(sAffl > 0 ? sAffl : undefined, true);
      setIsSupabaseConnected(connected);
      setFestSettings(festService.getFestSettings());
      setRefreshKey(prev => prev + 1);
      setIsLoadingAuth(false);
      return true;
    }

    setIsLoadingAuth(false);
    return false;
  }, [resolveUserAndSync]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      setIsAuthenticated(false);
      setIsLoadingAuth(false);
      return;
    }

    let authSubscription: { unsubscribe: () => void } | null = null;

    // On login/privacy pages, skip initial DB syncs completely to prevent unnecessary unauthenticated requests
    if (isPublicAuthOrStaticRoute()) {
      setIsAuthenticated(false);
      setIsLoadingAuth(false);
    } else {
      // Load initial authenticated user session
      const initialStudentSession = isStudentRoute() ? readStudentSessionFromStorage() : null;
      if (initialStudentSession) {
        const sAffl = initialStudentSession.afflNo;
        setCurrentRoleState('student');
        setCurrentCollegeAfflNoState(sAffl);
        setCurrentCollegeIdState(sAffl > 0 ? `col-${sAffl}` : '');
        currentCollegeAfflNoRef.current = sAffl;
        setIsAuthenticated(true);
        setIsLoadingAuth(false);
        festService.syncWithSupabase(sAffl > 0 ? sAffl : undefined, false).then(connected => {
          setIsSupabaseConnected(connected);
          if (connected) {
            setFestSettings(festService.getFestSettings());
            setRefreshKey(prev => prev + 1);
          }
        });
      } else {
        (async () => {
          const { data: { session } } = await supabase.auth.getSession();
          let user: AuthUser | null = null;
          if (session?.user) {
            const userRes = await supabase.auth.getUser();
            user = userRes.data?.user ?? null;
          }

          if (user) {
            await resolveUserAndSync(supabase, user, false, true, session?.access_token);
          } else {
            // Check for active student session
            let hasStudentSession = false;
            const studentSession = readStudentSessionFromStorage();
            if (studentSession) {
              const sAffl = studentSession.afflNo;
              setCurrentRoleState('student');
              setCurrentCollegeAfflNoState(sAffl);
              setCurrentCollegeIdState(sAffl > 0 ? `col-${sAffl}` : '');
              currentCollegeAfflNoRef.current = sAffl;
              setIsAuthenticated(true);
              hasStudentSession = true;
              // Fast background sync without blocking UI
              festService.syncWithSupabase(sAffl > 0 ? sAffl : undefined, false).then(connected => {
                setIsSupabaseConnected(connected);
                if (connected) {
                  setFestSettings(festService.getFestSettings());
                  setRefreshKey(prev => prev + 1);
                }
              });
            }

            if (!hasStudentSession) {
              setIsAuthenticated(false);
              // Homepage (/) is SSR/ISR-populated and /gallery doesn't need metadata sync
              const p = typeof window !== 'undefined' ? window.location.pathname : '';
              if (p !== '/' && p !== '/gallery') {
                const connected = await festService.syncPublicMetadata();
                setIsSupabaseConnected(connected);
                if (connected) {
                  setFestSettings(festService.getFestSettings());
                  setRefreshKey(prev => prev + 1);
                }
              }
            }
          }
          setIsLoadingAuth(false);
        })();
      }
    }

    // Subscribe to Supabase Auth State Changes (login, logout, token refresh, window focus)
    const { data } = supabase.auth.onAuthStateChange(async (event: string, session: any) => {
      if (isStudentRoute() && readStudentSessionFromStorage()) {
        return;
      }
      if (event === 'SIGNED_OUT') {
        const studentSession = readStudentSessionFromStorage();
        if (!studentSession) {
          setIsAuthenticated(false);
          setCurrentRoleState('student');
          setCurrentCollegeAfflNoState(0);
          setCurrentCollegeIdState('');
          currentCollegeAfflNoRef.current = 0;
        } else {
          const sAffl = studentSession.afflNo;
          setCurrentRoleState('student');
          setCurrentCollegeAfflNoState(sAffl);
          setCurrentCollegeIdState(sAffl > 0 ? `col-${sAffl}` : '');
          currentCollegeAfflNoRef.current = sAffl;
          setIsAuthenticated(true);
        }
      }
      if (event === 'SIGNED_IN' && session?.user) {
        if (isAuthenticatedRef.current) {
          // Already authenticated & synced; avoid redundant full-DB sync on focus/token refresh
          return;
        }
        setIsLoadingAuth(true);
        await resolveUserAndSync(supabase, session.user, false, true, session.access_token);
        setIsLoadingAuth(false);
      }
    });

    if (data?.subscription) {
      authSubscription = data.subscription;
    }

    // Theme init
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('arts_fest_theme') as 'light' | 'dark' | null;
      const initial: 'light' | 'dark' = savedTheme === 'dark' ? 'dark' : 'light';
      setThemeState(initial);
      applyThemeClass(initial);
    }

    return () => {
      if (authSubscription) {
        authSubscription.unsubscribe();
      }
    };
  }, []);

  const applyThemeClass = (t: 'light' | 'dark') => {
    if (typeof document !== 'undefined') {
      if (t === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
  };

  const setTheme = (newTheme: 'light' | 'dark') => {
    setThemeState(newTheme);
    applyThemeClass(newTheme);
    if (typeof window !== 'undefined') {
      localStorage.setItem('arts_fest_theme', newTheme);
    }
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  useEffect(() => {
    setFestSettings(festService.getFestSettings());
  }, [currentRole, refreshKey]);

  const setCurrentRole = (role: UserRole) => {
    setCurrentRoleState(role);
    setIsAuthenticated(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem('arts_fest_active_role', role);
      document.cookie = `arts_fest_active_role=${role}; path=/; max-age=86400; SameSite=Lax`;
    }
  };

  const signOut = async () => {
    const signingOutStudent = isStudentRoute() || currentRole === 'student';
    if (!signingOutStudent) {
      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        if (supabase) {
          await supabase.auth.signOut({ scope: 'local' });
        }
      } catch {
        // Proceed even if Supabase signout fails
      }
    }
    try {
      await fetch('/api/auth/student-logout', { method: 'POST' });
    } catch {
      // Proceed even if server cookie clear fails
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('arts_fest_active_role');
      localStorage.removeItem('arts_fest_active_affl_no');
      localStorage.removeItem('arts_fest_student_session');
      document.cookie = 'arts_fest_active_role=; path=/; max-age=0; SameSite=Lax';
      document.cookie = 'arts_fest_active_affl_no=; path=/; max-age=0; SameSite=Lax';
    }
    setCurrentRoleState('student');
    setCurrentCollegeAfflNoState(0);
    setCurrentCollegeIdState('');
    currentCollegeAfflNoRef.current = 0;
    setIsAuthenticated(false);
    festService.clearSessionCache();
  };

  const setCurrentCollegeId = (colId: string) => {
    setCurrentCollegeIdState(colId);
    const col = festService.getCollege(colId);
    if (col) {
      setCurrentCollegeAfflNo(col.affl_no);
    }
  };

  const setCurrentCollegeAfflNo = (afflNo: number) => {
    setCurrentCollegeAfflNoState(afflNo);
    setCurrentCollegeIdState(`col-${afflNo}`);
    if (typeof window !== 'undefined') {
      localStorage.setItem('arts_fest_active_affl_no', afflNo.toString());
      document.cookie = `arts_fest_active_affl_no=${afflNo}; path=/; max-age=86400; SameSite=Lax`;
    }
  };

  const triggerRefresh = React.useCallback(() => {
    setFestSettings(festService.getFestSettings());
    setRefreshKey(prev => prev + 1);
  }, []);

  return (
    <FestContext.Provider
      value={{
        currentRole,
        setCurrentRole,
        currentCollegeId,
        setCurrentCollegeId,
        currentCollegeAfflNo,
        setCurrentCollegeAfflNo,
        festSettings,
        timeTick,
        refreshKey,
        triggerRefresh,
        isSupabaseConnected,
        isAuthenticated,
        isLoadingAuth,
        theme,
        setTheme,
        toggleTheme,
        refreshSessionAndSync,
        signOut,
      }}
    >
      {children}
    </FestContext.Provider>
  );
}

export function useFest() {
  const context = useContext(FestContext);
  if (!context) {
    throw new Error('useFest must be used within a FestProvider');
  }
  return context;
}
