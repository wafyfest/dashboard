import {
  College,
  Student,
  Item,
  FestSettings,
  EntryLock,
  CollegeItemLock,
  LinkLockStatus,
  Registration,
  RegistrationLog,
  CodeLetter,
  Stage,
  Schedule,
  Result,
  Appeal,
  Replacement,
  Volunteer,
  BlockedStudent,
  Announcement,
  MaxParticipation,
  LeaderboardEntry,
  SubmissionEntry,
  LateRegistration,
  CollegePayment,
  SystemAuditLog,
  UserRole,
  Profile,
  StageStatus,
  AppealStatus,
  ScreeningStatus,
  AttendanceStatus,
  SubmissionStatus,
  formatStudentCategory,
  normalizeCategoryKey,
  isCategoryMatching,
  getEffectiveStageMode,
  isSubmissionEvent,
  isStageVenueApplicable,
  isScreeningEvent,
  isSpecialEvent,
  isGeneralEvent,
  isCampaignSettingEvent,
  isNonTabulationEvent,
  getItemParticipantBounds,
  isSpecialGroupEvent,
  requiresPreFestSubmission,
  EventKind,
  EventDeadlineSetting,
  getEventKind,
  DEFAULT_EVENT_DEADLINES,
  Topic,
  isTopicOuted,
  isItemAllowedForCollegeOverride
} from '../types/fest';

import { computeChampionshipStandings, getPointTableMode } from '../utils/championshipStandings';

import {
  findStudentByIdentifier,
  getCanonicalChestNo,
  getRegistrationStudentKey,
  normalizeRegistration,
  registrationContainsStudent,
  calculateStudentEvents,
  checkStudentQuota,
  isUuid,
  registerChestNoMapping
} from '../utils/studentIdentity';

// Mock data removed
import { supabase } from '../supabase/client';
import { computeAutoScheduleStatus, getEffectiveScheduleStatus } from '../utils/scheduleStatus';
import {
  evaluateEventDeadlineSetting,
  evaluateLinkSubmissionDeadline,
  EventDeadlineEvaluation,
  RegistrationDeadlineTier,
  SUPER_FINE_AMOUNT_RS,
  FINE_AMOUNT_RS,
  formatIstDisplay,
} from '../utils/istDate';

const STORAGE_KEY_PREFIX = 'wafy_fest_db_';

export interface RegistrationStatus {
  canRegister: boolean;
  reason?: string;
  isFinePeriod: boolean;
  isSuperFinePeriod: boolean;
  fineAmount: number;
  tier: RegistrationDeadlineTier;
  lockType?: 'open' | 'deadline_expired' | 'admin_locked' | 'admin_clearance' | 'upcoming';
}

class FestService {
  private isClient = typeof window !== 'undefined';
  private inFlightEventParticipantFetches = new Map<
    number,
    Promise<{ registrations: Registration[]; codeLetters: CodeLetter[] }>
  >();
  private cache: Record<string, any> = {
    festSettings: null,
    colleges: [],
    items: [],
    students: [],
    registrations: [],
    registration_logs: [],
    system_audit_logs: [],
    entryLocks: [],
    schedules: [],
    stages: [],
    results: [],
    appeals: [],
    volunteers: [],
    blocked_students: [],
    announcements: [],
    code_letters: [],
    chest_no: [],
    late_registrations: [],
    submissions: [],
    maxParticipation: [],
    points_matrix: [],
    preFestSettings: [],
    preFestRegistrations: [],
    preFestSubmissions: [],
    topics: []
  };

  constructor() {
    // In-memory RAM storage initialized
  }

  private sanitizeStudentRow(row: Record<string, any>): Student {
    const { password: _password, ...safe } = row;
    return safe as unknown as Student;
  }

  private getStorage<T>(key: string, fallback: T): T {
    if (this.cache[key] !== undefined && this.cache[key] !== null) {
      if (Array.isArray(fallback) && Array.isArray(this.cache[key])) {
        if (this.cache[key].length > 0 || !this.isClient) {
          return this.cache[key] as T;
        }
      } else {
        return this.cache[key] as T;
      }
    }
    // Attempt hydration from persistent client session storage if memory cache is empty
    if (this.isClient) {
      try {
        let item = sessionStorage.getItem('arts_fest_' + key);
        if (!item && key === 'festSettings') {
          item = localStorage.getItem('arts_fest_' + key);
        }
        if (item) {
          const parsed = JSON.parse(item);
          if (parsed !== null && parsed !== undefined) {
            this.cache[key] = parsed;
            return parsed as T;
          }
        }
      } catch (e) {
        // Ignore sessionStorage quota or access errors
      }
    }
    return fallback;
  }

  private readonly PERSISTED_STORAGE_KEYS = [
    'colleges',
    'festSettings',
    'results',
    'students',
    'items',
    'stages',
    'schedules',
    'points_matrix',
    'chest_no',
    'registrations',
    'late_registrations',
    'entryLocks',
    'submissions',
    'appeals',
    'replacements',
    'volunteers',
    'announcements',
    'code_letters',
    'maxParticipation',
    'preFestSettings',
    'preFestRegistrations',
    'preFestSubmissions',
    'topics',
    'college_payments'
  ];

  public setStorage<T>(key: string, value: T): void {
    this.cache[key] = value;
    if (key === 'chest_no' && Array.isArray(value)) {
      registerChestNoMapping(value as any);
    }
    if (this.isClient) {
      try {
        if (this.PERSISTED_STORAGE_KEYS.includes(key) && value !== null && value !== undefined) {
          sessionStorage.setItem('arts_fest_' + key, JSON.stringify(value));
          if (key === 'festSettings') {
            localStorage.setItem('arts_fest_' + key, JSON.stringify(value));
          }
        }
      } catch (e) {
        // Ignore storage errors (e.g. quota)
      }
    }
  }

  public clearSessionCache(): void {
    this.cache = {
      festSettings: null,
      colleges: [],
      items: [],
      students: [],
      registrations: [],
      registration_logs: [],
      system_audit_logs: [],
      entryLocks: [],
      schedules: [],
      stages: [],
      results: [],
      appeals: [],
      volunteers: [],
      announcements: [],
      replacements: [],
      code_letters: [],
      chest_no: [],
      late_registrations: [],
      submissions: [],
      maxParticipation: [],
      points_matrix: [],
      preFestSettings: [],
      preFestRegistrations: [],
      preFestSubmissions: []
    };
    if (this.isClient) {
      try {
        for (const k of this.PERSISTED_STORAGE_KEYS) {
          sessionStorage.removeItem('arts_fest_' + k);
        }
      } catch (e) { }
    }
    this.scopeSyncTimes.clear();
    this.authenticatedScopes.clear();
    this.entityLastFetched.clear();
    this.entityInFlight.clear();
  }

  public async clearCacheAndRefetch(): Promise<void> {
    this.clearSessionCache();
    await this.syncWithSupabase(undefined, true);
  }

  private scopeSyncTimes = new Map<string | number, number>();
  private authenticatedScopes = new Set<string | number>();
  private syncInFlight = new Map<string | number, Promise<boolean>>();
  private entityInFlight = new Map<string, Promise<any>>();
  private entityLastFetched = new Map<string, { time: number; value: any }>();
  private publicSyncInFlight: Promise<boolean> | null = null;
  private lastPublicSyncTime = 0;
  private readonly SYNC_TTL = 5 * 60 * 1000; // 5 minutes TTL to reduce Postgres memory & query load
  private readonly PUBLIC_SYNC_TTL = 5 * 60 * 1000; // 5 minutes TTL for public landing page metadata
  private readonly ENTITY_TTL = 15 * 1000; // 15 seconds short-TTL cache to prevent duplicate mount/StrictMode/tab fetches

  private dedupeInFlight<T>(
    key: string,
    fn: () => Promise<T>,
    force = false,
    ttlMs = this.ENTITY_TTL
  ): Promise<T> {
    if (!force && ttlMs > 0) {
      const cached = this.entityLastFetched.get(key);
      if (cached && Date.now() - cached.time < ttlMs) {
        return Promise.resolve(cached.value as T);
      }
    }
    const existing = this.entityInFlight.get(key);
    if (existing) return existing as Promise<T>;
    const promise = fn()
      .then((val) => {
        this.entityLastFetched.set(key, { time: Date.now(), value: val });
        return val;
      })
      .finally(() => {
        if (this.entityInFlight.get(key) === promise) {
          this.entityInFlight.delete(key);
        }
      });
    this.entityInFlight.set(key, promise);
    return promise;
  }

  public hasAuthenticatedSync(collegeAfflNo?: number): boolean {
    const scopeKey = collegeAfflNo ? Number(collegeAfflNo) : 'global';
    return this.authenticatedScopes.has(scopeKey) || this.authenticatedScopes.has('global');
  }

  // Lightweight public metadata sync for unauthenticated landing page (edge-cached via /api/public-metadata)
  public async syncPublicMetadata(force = false): Promise<boolean> {
    const now = Date.now();
    if (!force && now - this.lastPublicSyncTime < this.PUBLIC_SYNC_TTL) {
      return true;
    }
    if (this.publicSyncInFlight) {
      return this.publicSyncInFlight;
    }

    this.publicSyncInFlight = (async () => {
      try {
        if (this.isClient) {
          try {
            const res = await fetch('/api/public-metadata');
            if (res.ok) {
              const data = await res.json();
              if (data?.festSettings) {
                this.setStorage('festSettings', data.festSettings);
              }
              if (Array.isArray(data?.colleges) && data.colleges.length > 0) {
                this.setStorage('colleges', data.colleges);
              }
              if (Array.isArray(data?.items) && data.items.length > 0) {
                this.setStorage('items', data.items);
              }
              this.lastPublicSyncTime = Date.now();
              return true;
            }
          } catch {
            // Fall through to direct Supabase fallback if API route is unreachable
          }
        }

        if (!supabase) return false;
        const client = supabase;
        const [festRes, colRes, evtRes] = await Promise.allSettled([
          client.from('fest_settings').select('*').limit(1).maybeSingle(),
          client.from('colleges').select('id, affl_no, name, short_name, type, place').order('affl_no', { ascending: true }),
          client.from('events').select('item_id, item_code, name_eng, category, phase, mode, is_screening, is_submission').order('item_code', { ascending: true }),
        ]);
        if (festRes.status === 'fulfilled' && festRes.value.data) {
          const festData = festRes.value.data;
          if (festData.replacement_fee !== undefined && festData.replacement_fee !== null) {
            festData.replacement_fee = Number(festData.replacement_fee);
          }
          this.setStorage('festSettings', festData);
        }
        if (colRes.status === 'fulfilled' && colRes.value.data) {
          this.setStorage('colleges', colRes.value.data);
        }
        if (evtRes.status === 'fulfilled' && evtRes.value.data && evtRes.value.data.length > 0) {
          this.setStorage('items', evtRes.value.data);
        }
        this.lastPublicSyncTime = Date.now();
        return true;
      } catch {
        return false;
      } finally {
        this.publicSyncInFlight = null;
      }
    })();

    return this.publicSyncInFlight;
  }

  // Fast lightweight sync for countdowns & deadline changes (~300ms)
  public async syncSettingsAndDeadlines(): Promise<boolean> {
    if (!supabase) return false;
    try {
      const client = supabase;
      const [festRes, dlRes] = await Promise.allSettled([
        client.from('fest_settings').select('*').limit(1).maybeSingle(),
        client.from('event_deadline_settings').select('*')
      ]);

      if (festRes.status === 'fulfilled' && festRes.value.data) {
        const festData = festRes.value.data;
        if (festData.replacement_fee !== undefined && festData.replacement_fee !== null) {
          festData.replacement_fee = Number(festData.replacement_fee);
        }
        this.setStorage('festSettings', festData);
      }
      if (dlRes.status === 'fulfilled' && dlRes.value.data && dlRes.value.data.length > 0) {
        this.setStorage('event_deadline_settings', dlRes.value.data);
      }
      return true;
    } catch {
      return false;
    }
  }

  // --- Live Supabase Sync (Throttled & Scoped with Specific Columns) ---
  public async syncWithSupabase(collegeAfflNo?: number, force = false): Promise<boolean> {
    if (!supabase) return false;
    const scopeKey = collegeAfflNo ? Number(collegeAfflNo) : 'global';
    const lastTime = this.scopeSyncTimes.get(scopeKey) || 0;
    const now = Date.now();
    if (!force && now - lastTime < this.SYNC_TTL) {
      return true; // Use in-memory RAM cache
    }

    const existingFlight = this.syncInFlight.get(scopeKey);
    if (existingFlight) {
      return existingFlight; // Reuse existing in-flight sync to avoid duplicate requests
    }

    const runPromise = this.performSyncWithSupabase(collegeAfflNo, scopeKey).finally(() => {
      if (this.syncInFlight.get(scopeKey) === runPromise) {
        this.syncInFlight.delete(scopeKey);
      }
    });
    this.syncInFlight.set(scopeKey, runPromise);
    return runPromise;
  }

  private async performSyncWithSupabase(collegeAfflNo: number | undefined, scopeKey: string | number): Promise<boolean> {
    if (!supabase) return false;
    try {
      const client = supabase;
      let hasError = false;

      const { data: sessionData } = await client.auth.getSession();
      const hasSupabaseSession = Boolean(sessionData?.session);
      const hasStudentSession =
        this.isClient && Boolean(window.localStorage.getItem('arts_fest_student_session'));
      const hasAuthSession = hasSupabaseSession;

      // Never sync protected tables/APIs when completely unauthenticated (e.g. on /login)
      if (!hasSupabaseSession && !hasStudentSession) {
        return await this.syncPublicMetadata();
      }

      // 1. Settings
      const syncFestSettings = async () => {
        try {
          const { data: festData, error: festErr } = await client
            .from('fest_settings')
            .select('*')
            .limit(1)
            .maybeSingle();
          if (festErr) {
            console.warn('Supabase sync error (fest_settings):', festErr.message);
            hasError = true;
          } else if (festData) {
            if (festData.replacement_fee !== undefined && festData.replacement_fee !== null) {
              festData.replacement_fee = Number(festData.replacement_fee);
            }
            this.setStorage('festSettings', festData);
          }
        } catch { }
      };

      // 1.1 Universal Event Deadlines & Fines Settings
      const syncDeadlines = async () => {
        try {
          const { data: dlData, error: dlErr } = await client
            .from('event_deadline_settings')
            .select('*');
          if (!dlErr && dlData && dlData.length > 0) {
            this.setStorage('event_deadline_settings', dlData);
          }
        } catch { }
      };

      // 2. Colleges
      const syncColleges = async () => {
        try {
          const { data: colData, error: colErr } = await client
            .from('colleges')
            .select('*')
            .order('affl_no', { ascending: true });
          if (colErr) {
            console.warn('Supabase sync error (colleges):', colErr.message);
            hasError = true;
          } else if (colData) {
            this.setStorage('colleges', colData);
          }
        } catch { }
      };

      // 3. Events catalog
      const syncEvents = async () => {
        try {
          const { data: itemData, error: itemErr } = await client
            .from('events')
            .select('*')
            .order('item_code', { ascending: true });
          if (itemErr) {
            console.warn('Supabase sync error (events):', itemErr.message);
            hasError = true;
          } else if (itemData && itemData.length > 0) {
            this.setStorage('items', itemData);
          }
        } catch { }
      };

      // 3.5 Chest Nos mapping table
      const syncChestNo = async () => {
        if (!hasAuthSession) return;
        try {
          let chestQuery = client.from('chest_no').select('*');
          if (collegeAfflNo) {
            chestQuery = chestQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: chestData, error: chestErr } = await chestQuery;
          if (!chestErr && chestData) {
            const normalizedChest = this.normalizeChestRows(chestData);
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existingChest = this.getStorage<any[]>('chest_no', []);
              const otherChest = existingChest.filter(c => Number(c.college_affl_no) !== numAffl);
              this.setStorage('chest_no', [...otherChest, ...normalizedChest]);
            } else {
              this.setStorage('chest_no', normalizedChest);
            }
          }
        } catch (err) {
          console.warn('Notice: Supabase chest_no sync deferred');
        }
      };

      // 4. Students
      const syncStudents = async () => {
        if (!hasAuthSession) return;
        const SAFE_STUDENT_SELECT = 'id, name, cic_no, college_affl_no, class, phase, phone, photo_url, created_at';
        try {
          if (collegeAfflNo) {
            const { data: studentData, error: stuErr } = await client
              .from('students')
              .select(SAFE_STUDENT_SELECT)
              .eq('college_affl_no', collegeAfflNo)
              .order('id', { ascending: true })
              .limit(1000);

            if (stuErr) {
              console.warn('Supabase sync error (students):', stuErr.message);
              hasError = true;
            } else if (studentData) {
              const safeStudents = studentData.map((s: Record<string, any>) => this.sanitizeStudentRow(s));
              const existing = this.getStorage<Student[]>('students', []);
              const otherColleges = existing.filter(s => s.college_affl_no !== collegeAfflNo);
              this.setStorage('students', [...otherColleges, ...safeStudents]);
            }
          } else {
            let allStudents: Student[] = [];
            let page = 0;
            const pageSize = 1000;
            let hasMore = true;

            while (hasMore) {
              const { data, error } = await client
                .from('students')
                .select(SAFE_STUDENT_SELECT)
                .order('id', { ascending: true })
                .range(page * pageSize, (page + 1) * pageSize - 1);

              if (error) {
                console.error('Supabase student page sync error:', error.message);
                hasError = true;
                break;
              }
              if (data && data.length > 0) {
                allStudents = allStudents.concat(
                  data.map((s: Record<string, any>) => this.sanitizeStudentRow(s))
                );
                if (data.length < pageSize) hasMore = false;
                page++;
              } else {
                hasMore = false;
              }
            }

            if (!hasError) {
              this.setStorage('students', allStudents);
            }
          }
        } catch { }
      };

      // 5. Stages & Schedules
      const syncStagesAndSchedules = async () => {
        try {
          const [stgRes, schRes] = await Promise.all([
            client.from('stages').select('id, stage_number, name, location'),
            client.from('schedules').select('*')
          ]);
          if (stgRes.data) this.setStorage('stages', stgRes.data);
          if (schRes.data) this.setStorage('schedules', schRes.data);
        } catch { }
      };

      // 6. Registrations
      const syncRegistrations = async () => {
        try {
          const pageSize = 1000;
          let allRegData: any[] = [];
          let page = 0;
          let hasMore = true;
          let regErr: any = null;

          while (hasMore) {
            let regQuery = client
              .from('registrations')
              .select('id, item_id, college_affl_no, cic_no, chest_no, code_letter, attendance_status, attendance_marked_at, round2_qualified, round2_code_letter, round2_attendance_status, round2_attendance_marked_at, screening_status, screening_remarks, screening_updated_at, created_at')
              .order('created_at', { ascending: true })
              .range(page * pageSize, (page + 1) * pageSize - 1);
            if (collegeAfflNo) {
              regQuery = regQuery.eq('college_affl_no', collegeAfflNo);
            }
            const { data: pageData, error: pageErr } = await regQuery;
            if (pageErr) {
              regErr = pageErr;
              break;
            }
            if (pageData && pageData.length > 0) {
              allRegData = allRegData.concat(pageData);
              if (pageData.length < pageSize) {
                hasMore = false;
              } else {
                page++;
              }
            } else {
              hasMore = false;
            }
          }

          let regData = allRegData;

          const isSupervisorRoute =
            typeof window !== 'undefined' && window.location.pathname.startsWith('/supervisor');

          if ((regErr || !regData || (regData.length === 0 && this.isClient)) && typeof window !== 'undefined' && !isSupervisorRoute) {
            try {
              const apiParam = collegeAfflNo ? `?collegeAfflNo=${collegeAfflNo}` : '';
              const res = await fetch(`/api/registrations${apiParam}`);
              if (res.ok) {
                const json = await res.json();
                if (Array.isArray(json.registrations) && json.registrations.length > 0) {
                  regData = json.registrations;
                  regErr = null;
                }
              }
            } catch { }
          }

          if (regErr) {
            console.warn('Supabase sync error (registrations):', regErr.message);
            hasError = true;
          } else if (regData) {
            const activeRole = this.isClient
              ? window.localStorage.getItem('arts_fest_active_role')
              : null;
            const hideBlindCodes = activeRole === 'college';
            const normalizedData = regData.map((r: Record<string, any>) => ({
              ...r,
              ...(hideBlindCodes ? { code_letter: null, round2_code_letter: null } : {}),
              college_affl_no: Number(r.college_affl_no),
              item_id: r.item_id != null ? Number(r.item_id) : null,
              cic_no: r.cic_no ? Number(r.cic_no) : undefined,
            }));
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existing = this.getStorage<Registration[]>('registrations', []);
              const otherColleges = existing.filter(r => Number(r.college_affl_no) !== numAffl);
              this.setStorage('registrations', [...otherColleges, ...normalizedData]);
            } else {
              // Global sync: replace entire registrations cache and clear all scoped
              // per-college sync timestamps so stale partial data can't persist.
              this.setStorage('registrations', normalizedData);
              this.scopeSyncTimes.forEach((_v, k) => {
                if (typeof k === 'number') this.scopeSyncTimes.delete(k);
              });
            }
            this.repairLegacyRegistrations();
          }
        } catch { }
      };

      // 6.1 Late Registrations
      const syncLateRegistrations = async () => {
        try {
          let lateRegQuery = client.from('late_registrations').select('*');
          if (collegeAfflNo) {
            lateRegQuery = lateRegQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: lateData, error: lateErr } = await lateRegQuery;
          if (!lateErr && lateData) {
            const normalizedLate = lateData.map((r: Record<string, any>) => ({
              ...r,
              college_affl_no: Number(r.college_affl_no),
              item_id: r.item_id != null ? Number(r.item_id) : null,
              cic_no: r.cic_no ? Number(r.cic_no) : undefined,
            }));
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existingLate = this.getStorage<LateRegistration[]>('late_registrations', []);
              const otherLate = existingLate.filter(r => Number(r.college_affl_no) !== numAffl);
              this.setStorage('late_registrations', [...otherLate, ...normalizedLate]);
            } else {
              this.setStorage('late_registrations', normalizedLate);
            }
          }
        } catch (err) {
          console.warn('Supabase sync notice (late_registrations):', err);
        }
      };

      // 6.2 Pre-fest Submission Entries
      const syncSubmissions = async () => {
        try {
          let subQuery = client
            .from('submission_entries')
            .select('id, college_affl_no, chest_no, item_id, status, file_url, submitted_at');
          if (collegeAfflNo) {
            subQuery = subQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: subData, error: subErr } = await subQuery;
          if (!subErr && subData) {
            const normalizedSubs: SubmissionEntry[] = subData.map((s: Record<string, any>) => ({
              id: s.id,
              college_affl_no: Number(s.college_affl_no),
              chest_no: s.chest_no,
              item_id: Number(s.item_id),
              status: (s.status || 'on_time') as SubmissionStatus,
              file_url: s.file_url || null,
              submitted_at: s.submitted_at || new Date().toISOString()
            }));
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existingSubs = this.getStorage<SubmissionEntry[]>('submissions', []);
              const otherSubs = existingSubs.filter(s => Number(s.college_affl_no) !== numAffl);
              this.setStorage('submissions', [...otherSubs, ...normalizedSubs]);
            } else {
              this.setStorage('submissions', normalizedSubs);
            }
          }
        } catch (err) {
          console.warn('Supabase sync notice (submission_entries):', err);
        }
      };

      // 7. Results
      const syncResults = async () => {
        try {
          if (this.isClient && window.location.pathname.startsWith('/student')) {
            const loaded = await this.fetchPublicSnapshotResults();
            if (loaded) return;
          }
          const resData: any[] = [];
          let resErr: any = null;
          let from = 0;
          const pageSize = 1000;
          while (true) {
            const { data: page, error } = await client
              .from('results')
              .select('id, item_id, code_letter, college_affl_no, chest_no, mark_percentage, grade, rank, points, published, best_in_fest, created_at')
              .order('id', { ascending: true })
              .range(from, from + pageSize - 1);
            if (error) {
              resErr = error;
              break;
            }
            if (!page || page.length === 0) break;
            resData.push(...page);
            if (page.length < pageSize) break;
            from += pageSize;
          }
          if (resErr) {
            console.warn('Supabase sync notice (results):', resErr.message);
          } else {
            const dedupedMap = new Map<string, any>();
            for (const res of resData) {
              const cleanChest = (res.chest_no || '').trim().toUpperCase();
              const cleanCode = (res.code_letter || '').trim().toUpperCase();
              const key = cleanChest ? `${res.item_id}:chest:${cleanChest}` : `${res.item_id}:code:${cleanCode}`;
              dedupedMap.set(key, {
                ...res,
                item_id: Number(res.item_id),
                college_affl_no: res.college_affl_no ? Number(res.college_affl_no) : null,
                mark_percentage: res.mark_percentage !== null ? Number(res.mark_percentage) : null,
                rank: res.rank !== null ? Number(res.rank) : null,
                points: res.points !== null ? Number(res.points) : 0,
                published: Boolean(res.published)
              });
            }
            this.setStorage('results', Array.from(dedupedMap.values()));
          }
        } catch { }
      };

      // 7.1 Points Matrix
      const syncPointsMatrix = async () => {
        try {
          const { data: pmData, error: pmErr } = await client.from('points_matrix').select('*');
          if (!pmErr && pmData) {
            this.setStorage('points_matrix', pmData);
          }
        } catch { }
      };

      // 7.2 Entry Locks
      const syncEntryLocks = async () => {
        try {
          if (collegeAfflNo) {
            const { data: cLocks, error: cLockErr } = await client
              .from('entry_locks')
              .select('item_id, college_affl_no, is_open, is_link_open, updated_at')
              .eq('college_affl_no', collegeAfflNo);
            if (cLockErr) {
              console.warn('Supabase sync notice (entry_locks):', cLockErr.message);
            } else if (cLocks) {
              const numAffl = Number(collegeAfflNo);
              const existing = this.getStorage<EntryLock[]>('entryLocks', []);
              const otherLocks = existing.filter(l => Number(l.college_affl_no) !== numAffl);
              const normalized = cLocks.map((l: Record<string, any>) => ({
                ...l,
                item_id: Number(l.item_id),
                college_affl_no: Number(l.college_affl_no || l.affl_no || 0),
                is_open: Boolean(l.is_open),
                is_link_open: l.is_link_open === null || l.is_link_open === undefined ? null : Boolean(l.is_link_open),
              }));
              this.setStorage('entryLocks', [...otherLocks, ...normalized]);
            }
          } else {
            let allLocks: any[] = [];
            let lockPage = 0;
            const lockPageSize = 1000;
            let hasMoreLocks = true;
            let lockFetchError = false;

            while (hasMoreLocks) {
              const { data, error } = await client
                .from('entry_locks')
                .select('item_id, college_affl_no, is_open, is_link_open, updated_at')
                .order('item_id', { ascending: true })
                .range(lockPage * lockPageSize, (lockPage + 1) * lockPageSize - 1);

              if (error) {
                console.warn('Supabase entry_locks page sync notice:', error.message);
                lockFetchError = true;
                break;
              }
              if (data && data.length > 0) {
                allLocks = allLocks.concat(data);
                if (data.length < lockPageSize) hasMoreLocks = false;
                lockPage++;
              } else {
                hasMoreLocks = false;
              }
            }

            if (!lockFetchError && allLocks.length > 0) {
              const normalizedLocks = allLocks.map((l: Record<string, any>) => ({
                ...l,
                item_id: Number(l.item_id),
                college_affl_no: Number(l.college_affl_no || l.affl_no || (l.college_id ? String(l.college_id).replace('col-', '') : 0)),
                is_open: Boolean(l.is_open),
                is_link_open: l.is_link_open === null || l.is_link_open === undefined ? null : Boolean(l.is_link_open),
              }));
              this.setStorage('entryLocks', normalizedLocks);
            }
          }
        } catch { }
      };

      // 8. Appeals
      const syncAppeals = async () => {
        try {
          let appealQuery = client.from('appeals').select('*');
          if (collegeAfflNo) {
            appealQuery = appealQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: appealData, error: appealErr } = await appealQuery;
          if (appealErr) {
            console.warn('Supabase sync notice (appeals):', appealErr.message);
            const { data: fallbackAppeals } = await client.from('appeals').select('*');
            if (fallbackAppeals) {
              this.setStorage('appeals', fallbackAppeals);
            }
          } else if (appealData) {
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existing = this.getStorage<Appeal[]>('appeals', []);
              const otherColleges = existing.filter(a => Number(a.college_affl_no) !== numAffl);
              this.setStorage('appeals', [...otherColleges, ...appealData]);
            } else {
              this.setStorage('appeals', appealData);
            }
          }
        } catch { }
      };

      // 10. Max Participation
      const syncMaxParticipation = async () => {
        try {
          const { data: quotaData, error: quotaErr } = await client.from('max_participation').select('*');
          if (!quotaErr && quotaData) {
            this.setStorage('maxParticipation', quotaData);
          }
        } catch { }
      };

      // 11. Volunteers
      const syncVolunteers = async () => {
        try {
          let volQuery = client
            .from('volunteers')
            .select('*')
            .order('created_at', { ascending: false });
          if (collegeAfflNo) {
            volQuery = volQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: volData, error: volErr } = await volQuery;
          if (!volErr && volData) {
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existing = this.getStorage<Volunteer[]>('volunteers', []);
              const otherVols = existing.filter(v => Number(v.college_affl_no) !== numAffl);
              const merged = [...otherVols, ...volData];
              this.setStorage('volunteers', merged);
              if (this.isClient) {
                try {
                  window.localStorage.setItem('wsf_volunteers', JSON.stringify(merged));
                } catch (e) { }
              }
            } else {
              this.setStorage('volunteers', volData);
              if (this.isClient) {
                try {
                  window.localStorage.setItem('wsf_volunteers', JSON.stringify(volData));
                } catch (e) { }
              }
            }
          }
        } catch { }
      };

      // 11b. Blocked Students
      const syncBlockedStudents = async () => {
        try {
          let blockQuery = client
            .from('blocked_students')
            .select('*')
            .eq('is_active', true);
          if (collegeAfflNo) {
            blockQuery = blockQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: blockData, error: blockErr } = await blockQuery;
          let blockItems: BlockedStudent[] = (!blockErr && blockData && blockData.length > 0) ? blockData : [];

          if (blockItems.length === 0 && typeof window !== 'undefined') {
            const endpoint = collegeAfflNo ? `/api/admin/blocked-students?collegeAfflNo=${collegeAfflNo}` : '/api/admin/blocked-students';
            const apiRes = await fetch(endpoint).catch(() => null);
            if (apiRes && apiRes.ok) {
              const json = await apiRes.json().catch(() => ({}));
              if (Array.isArray(json.blockedStudents)) {
                blockItems = json.blockedStudents;
              }
            }
          }

          if (blockItems && blockItems.length > 0) {
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existing = this.getStorage<BlockedStudent[]>('blocked_students', []);
              const otherBlocks = existing.filter(b => Number(b.college_affl_no) !== numAffl);
              this.setStorage('blocked_students', [...otherBlocks, ...blockItems]);
            } else {
              this.setStorage('blocked_students', blockItems);
            }
          }
        } catch { }
      };

      // 12. Announcements
      const syncAnnouncements = async () => {
        try {
          const { data: annData, error: annErr } = await client
            .from('announcements')
            .select('*')
            .eq('is_active', true)
            .order('created_at', { ascending: false });
          if (!annErr && annData) {
            this.setStorage('announcements', annData);
            if (this.isClient) {
              try {
                window.localStorage.setItem('wsf_announcements', JSON.stringify(annData));
              } catch (e) { }
            }
          }
        } catch { }
      };

      // 12.5 Topics
      const syncTopics = async () => {
        if (!this.isClient) return;
        try {
          const res = await fetch('/api/topics');
          if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json.topics)) {
              this.setStorage('topics', json.topics);
            }
          }
        } catch { }
      };

      // 13. System Audit Logs — fetched on demand in SystemLogsTab via fetchSystemAuditLogs()
      // (Skipped during global syncWithSupabase to avoid 3,855+ unnecessary SELECT * calls)

      // 14. Code Letters
      const syncCodeLetters = async () => {
        try {
          const { data: codeData, error: codeErr } = await client
            .from('code_letters')
            .select('*');
          if (!codeErr && codeData) {
            const normalizedCodes = codeData.map((c: any) => ({
              ...c,
              item_id: Number(c.item_id),
              college_affl_no: Number(c.college_affl_no),
              round: Number(c.round || 1)
            }));
            this.setStorage('code_letters', normalizedCodes);

            const regs = this.getStorage<Registration[]>('registrations', []);
            if (regs.length > 0) {
              const codeMapR1 = new Map<string, string>();
              const codeMapR2 = new Map<string, string>();
              normalizedCodes.forEach((c: any) => {
                if (c.chest_no && c.code_letter) {
                  const key = `${c.item_id}:${c.chest_no.trim().toUpperCase()}`;
                  if (Number(c.round || 1) === 2) {
                    codeMapR2.set(key, c.code_letter.trim());
                  } else {
                    codeMapR1.set(key, c.code_letter.trim());
                  }
                }
              });
              regs.forEach(r => {
                const cleanChest = (r.chest_no || '').trim().toUpperCase();
                const foundR1 = codeMapR1.get(`${r.item_id}:${cleanChest}`);
                const foundR2 = codeMapR2.get(`${r.item_id}:${cleanChest}`);
                if (foundR1) r.code_letter = foundR1;
                if (foundR2) r.round2_code_letter = foundR2;
              });
              this.setStorage('registrations', regs);
            }
          }
        } catch (err) {
          console.warn('Notice: Supabase code_letters sync deferred');
        }
      };

      // 15. Pre-Fest Events
      const syncPreFest = async () => {
        try {
          const { data: seSettings, error: seSettingsErr } = await client
            .from('prefest_registration_settings')
            .select('*');
          if (!seSettingsErr && seSettings) {
            this.setStorage('preFestSettings', seSettings);
          }

          let seRegQuery = client.from('prefest_registrations').select('*');
          if (collegeAfflNo) {
            seRegQuery = seRegQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: seRegData, error: seRegErr } = await seRegQuery;
          if (!seRegErr && seRegData) {
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existingRegs = this.getStorage<any[]>('preFestRegistrations', []);
              const otherRegs = existingRegs.filter(r => Number(r.college_affl_no) !== numAffl);
              this.setStorage('preFestRegistrations', [...otherRegs, ...seRegData]);
            } else {
              this.setStorage('preFestRegistrations', seRegData);
            }
          }

          let seSubQuery = client.from('prefest_submissions').select('*');
          if (collegeAfflNo) {
            seSubQuery = seSubQuery.eq('college_affl_no', collegeAfflNo);
          }
          const { data: seSubData, error: seSubErr } = await seSubQuery;
          if (!seSubErr && seSubData) {
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existingSubs = this.getStorage<any[]>('preFestSubmissions', []);
              const otherSubs = existingSubs.filter(s => Number(s.college_affl_no) !== numAffl);
              this.setStorage('preFestSubmissions', [...otherSubs, ...seSubData]);
            } else {
              this.setStorage('preFestSubmissions', seSubData);
            }
          }
        } catch (err) {
          console.warn('Notice: Supabase prefest_events sync deferred', err);
        }
      };

      // 9. Replacements (runs after students & registrations to properly enrich relations)
      const syncReplacements = async () => {
        try {
          await this.fetchReplacements(collegeAfflNo ? Number(collegeAfflNo) : undefined);
        } catch (err) {
          console.warn('Supabase sync notice (replacements):', err);
        }
      };

      // Execute only the sync operations relevant to the authenticated session & active role
      if (hasSupabaseSession) {
        const activeRole = this.isClient
          ? window.localStorage.getItem('arts_fest_active_role')
          : null;

        if (activeRole === 'supervisor') {
          await Promise.allSettled([
            syncFestSettings(),
            syncColleges(),
            syncEvents(),
            syncStagesAndSchedules(),
            syncTopics(),
          ]);
        } else if (activeRole === 'stage_controller') {
          await Promise.allSettled([
            syncFestSettings(),
            syncColleges(),
            syncEvents(),
            syncChestNo(),
            syncStagesAndSchedules(),
            syncRegistrations(),
            syncCodeLetters(),
          ]);
        } else if (activeRole === 'result_entry') {
          await Promise.allSettled([
            syncFestSettings(),
            syncColleges(),
            syncEvents(),
            syncChestNo(),
            syncStudents(),
            syncStagesAndSchedules(),
            syncRegistrations(),
            syncLateRegistrations(),
            syncResults(),
            syncPointsMatrix(),
            syncCodeLetters(),
            syncEntryLocks(),
          ]);
        } else {
          await Promise.allSettled([
            syncFestSettings(),
            syncDeadlines(),
            syncColleges(),
            syncEvents(),
            syncChestNo(),
            syncStudents(),
            syncStagesAndSchedules(),
            syncRegistrations(),
            syncLateRegistrations(),
            syncSubmissions(),
            syncResults(),
            syncPointsMatrix(),
            syncEntryLocks(),
            syncAppeals(),
            syncMaxParticipation(),
            syncVolunteers(),
            syncBlockedStudents(),
            syncTopics(),
            ...(activeRole !== 'college' ? [syncCodeLetters()] : []),
            syncPreFest(),
          ]);
        }
      } else {
        // Student / public portal session: read from CDN-cached /api/public-snapshot (15s TTL)
        // with direct Supabase fallback if the snapshot request fails.
        let snapshotLoaded = false;
        if (this.isClient) {
          try {
            const res = await fetch('/api/public-snapshot');
            if (res.ok) {
              const snap = await res.json();
              if (snap.festSettings) this.setStorage('festSettings', snap.festSettings);
              if (Array.isArray(snap.deadlines) && snap.deadlines.length > 0) {
                this.setStorage('event_deadline_settings', snap.deadlines);
              }
              if (Array.isArray(snap.colleges)) this.setStorage('colleges', snap.colleges);
              if (Array.isArray(snap.items) && snap.items.length > 0) {
                this.setStorage('items', snap.items);
              }
              if (Array.isArray(snap.stages)) this.setStorage('stages', snap.stages);
              if (Array.isArray(snap.schedules)) this.setStorage('schedules', snap.schedules);
              if (Array.isArray(snap.results)) this.setStorage('results', snap.results);
              if (Array.isArray(snap.pointsMatrix)) this.setStorage('points_matrix', snap.pointsMatrix);
              if (Array.isArray(snap.announcements)) {
                this.setStorage('announcements', snap.announcements);
                try {
                  window.localStorage.setItem('wsf_announcements', JSON.stringify(snap.announcements));
                } catch { }
              }
              snapshotLoaded = true;
            }
          } catch { }
        }
        if (!snapshotLoaded) {
          await Promise.allSettled([
            syncFestSettings(),
            syncDeadlines(),
            syncColleges(),
            syncEvents(),
            syncStagesAndSchedules(),
            syncResults(),
            syncPointsMatrix(),
          ]);
        }
      }

      if (!hasError) {
        this.scopeSyncTimes.set(scopeKey, Date.now());
        if (hasAuthSession) {
          this.authenticatedScopes.add(scopeKey);
        }
      }
      return !hasError;
    } catch (err) {
      console.warn('Notice: Supabase sync deferred:', err);
      return false;
    }
  }

  // --- Multi-Tab & Multi-Window Broadcast Synchronization ---
  public broadcastGlobalSync(entity: string, detail?: any): void {
    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('wsf_global_sync');
          bc.postMessage({ type: 'DATA_MUTATED', entity, detail, timestamp: Date.now() });
          setTimeout(() => bc.close(), 100);
        }
        window.dispatchEvent(new CustomEvent('wsf_global_sync', { detail: { entity, detail, timestamp: Date.now() } }));
      } catch { }
    }
  }

  // --- Supabase Realtime Subscription (Topics Only, Staff/Coordinator Only) ---
  // Global 24-table Realtime was removed to minimize egress & logs; only authenticated coordinators use Realtime
  // so public/student traffic never exhausts Supabase Free Tier's 200 concurrent Realtime connections.
  public subscribeToTopicsChanges(onTopicsUpdated: () => void, allowedRoles: string[] = ['admin', 'convenor', 'college', 'stage_controller']): () => void {
    if (!supabase) return () => { };

    const activeRole = this.isClient ? window.localStorage.getItem('arts_fest_active_role') : null;
    if (!activeRole || !allowedRoles.includes(activeRole)) {
      return () => { };
    }

    const client = supabase;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const triggerRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        onTopicsUpdated();
      }, 400);
    };

    const channel = client
      .channel('topics_live_sync')
      .on('broadcast', { event: 'topic_change' }, triggerRefresh)
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      client.removeChannel(channel);
    };
  }

  // --- Profiles & Auth ---
  // public getProfileByRole is removed as it's no longer used.

  // --- Fest Settings ---
  public getFestSettings(): FestSettings {
    const defaultRegMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const defaultRegIso = new Date(defaultRegMs).toISOString();
    const defaultSettings: FestSettings = {
      id: 1,
      fest_name: '14TH STATE WAFY WAFIYYA ARTS FEST',
      reg_deadline: defaultRegIso,
      fine_deadline: defaultRegIso,
      volunteer_reg_locked: false,
      hall_ticket_download_enabled: false,
      hall_ticket_mode: 'offstage',
      schedule_locked: true,
      replacement_fee: 100,
      replacement_locked: false,
      replacement_locked_onstage: false,
      replacement_locked_offstage: false,
      replacement_locked_submission: false,
      replacement_locked_screening: false,
      replacement_locked_general: false,
      replacement_locked_special: false,
      fine_payment_blocked: true,
      appeal_locked: false
    };
    // Merge stored value with defaults so newly added columns (e.g. replacement_locked_onstage)
    // are always present even if the cached object was stored before those columns were added.
    const stored = this.getStorage('festSettings', defaultSettings);
    return { ...defaultSettings, ...stored };
  }

  public getReplacementFee(): number {
    const fee: any = this.getFestSettings().replacement_fee;
    if (fee !== undefined && fee !== null && fee !== '') {
      const num = Number(fee);
      if (!isNaN(num)) return num;
    }
    return 100;
  }

  public isReplacementLockedGlobal(): boolean {
    return Boolean(this.getFestSettings().replacement_locked);
  }

  public isReplacementLockedForMode(mode?: string | null): boolean {
    const s = this.getFestSettings();
    if (s.replacement_locked) return true;
    const m = (mode || '').toLowerCase().trim();
    if (m === 'onstage' || m === 'on_stage' || m === 'on stage') {
      return Boolean(s.replacement_locked_onstage);
    }
    if (m === 'submission') {
      return Boolean(s.replacement_locked_submission);
    }
    if (m === 'screening') {
      return Boolean(s.replacement_locked_screening);
    }
    if (m === 'general') {
      return Boolean(s.replacement_locked_general);
    }
    if (m === 'special') {
      return Boolean(s.replacement_locked_special);
    }
    return Boolean(s.replacement_locked_offstage);
  }

  public isReplacementLockedForItem(item?: Item | null, settings?: FestSettings): boolean {
    const s = settings || this.getFestSettings();
    if (s.replacement_locked) return true;
    if (!item) return false;

    if (s.replacement_locked_special && isSpecialEvent(item)) return true;
    if (s.replacement_locked_screening && isScreeningEvent(item)) return true;
    if (s.replacement_locked_submission && isSubmissionEvent(item)) return true;
    if (s.replacement_locked_general && isGeneralEvent(item)) return true;

    const stageMode = getEffectiveStageMode(item);
    if (stageMode === 'onstage' && s.replacement_locked_onstage) return true;
    if (stageMode === 'offstage' && s.replacement_locked_offstage) return true;

    return false;
  }

  public getReplacementLockReasonForItem(item?: Item | null, settings?: FestSettings): { isLocked: boolean; reason: string } {
    const s = settings || this.getFestSettings();
    if (s.replacement_locked) {
      return { isLocked: true, reason: 'Emergency participant replacements are locked globally across all events.' };
    }
    if (!item) return { isLocked: false, reason: '' };

    if (s.replacement_locked_special && isSpecialEvent(item)) {
      return { isLocked: true, reason: 'Participant replacements for Special Program events are currently locked.' };
    }
    if (s.replacement_locked_screening && isScreeningEvent(item)) {
      return { isLocked: true, reason: 'Participant replacements for Screening events are currently locked.' };
    }
    if (s.replacement_locked_submission && isSubmissionEvent(item)) {
      return { isLocked: true, reason: 'Participant replacements for Submission events are currently locked.' };
    }
    if (s.replacement_locked_general && isGeneralEvent(item)) {
      return { isLocked: true, reason: 'Participant replacements for General Category events are currently locked.' };
    }
    const stageMode = getEffectiveStageMode(item);
    if (stageMode === 'onstage' && s.replacement_locked_onstage) {
      return { isLocked: true, reason: 'Participant replacements for On-Stage events are currently locked.' };
    }
    if (stageMode === 'offstage' && s.replacement_locked_offstage) {
      return { isLocked: true, reason: 'Participant replacements for Off-Stage events are currently locked.' };
    }

    return { isLocked: false, reason: '' };
  }

  public isVolunteerRegistrationLocked(): boolean {
    return Boolean(this.getFestSettings().volunteer_reg_locked);
  }

  public async setVolunteerRegistrationLocked(locked: boolean): Promise<FestSettings> {
    return this.updateFestSettings({ volunteer_reg_locked: locked });
  }

  public isHallTicketDownloadEnabled(): boolean {
    return Boolean(this.getFestSettings().hall_ticket_download_enabled);
  }

  public async setHallTicketDownloadEnabled(enabled: boolean): Promise<FestSettings> {
    return this.updateFestSettings({ hall_ticket_download_enabled: enabled });
  }

  public getHallTicketMode(): 'offstage' | 'onstage' | 'both' {
    const mode = this.getFestSettings().hall_ticket_mode;
    return mode === 'onstage' || mode === 'both' ? mode : 'offstage';
  }

  public async setHallTicketMode(mode: 'offstage' | 'onstage' | 'both'): Promise<FestSettings> {
    return this.updateFestSettings({ hall_ticket_mode: mode });
  }

  public isScheduleLocked(): boolean {
    return this.getFestSettings().schedule_locked !== false;
  }

  public async setScheduleLocked(locked: boolean): Promise<FestSettings> {
    return this.updateFestSettings({ schedule_locked: locked });
  }

  public isFinePaymentBlocked(): boolean {
    return Boolean(this.getFestSettings().fine_payment_blocked);
  }

  public async setFinePaymentBlocked(blocked: boolean): Promise<FestSettings> {
    return this.updateFestSettings({ fine_payment_blocked: blocked });
  }

  public isAppealLocked(): boolean {
    return Boolean(this.getFestSettings().appeal_locked);
  }

  public async setAppealLocked(locked: boolean): Promise<FestSettings> {
    return this.updateFestSettings({ appeal_locked: locked });
  }

  public async setPointTableVisibility(
    pointTableLocked: boolean,
    hiddenSections: string[]
  ): Promise<FestSettings> {
    if (supabase) {
      await this.postServerApi('/api/admin/settings', {
        settings: {
          point_table_locked: pointTableLocked,
          point_table_hidden_sections: hiddenSections,
        },
      });
    }
    const current = this.getFestSettings();
    const updated: FestSettings = {
      ...current,
      point_table_locked: pointTableLocked,
      point_table_hidden_sections: hiddenSections,
    };
    this.entityLastFetched.delete('leaderboard');
    this.setStorage('leaderboard', []);
    this.setStorage('festSettings', updated);
    this.broadcastGlobalSync('festSettings', { settings: updated });
    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('wsf_settings_sync');
          bc.postMessage({ type: 'SETTINGS_UPDATED', settings: updated });
          setTimeout(() => bc.close(), 100);
        }
        window.dispatchEvent(new CustomEvent('wsf_settings_updated', { detail: updated }));
      } catch { }
    }
    return updated;
  }

  private async postServerApi<T = { success: boolean; error?: string }>(
    url: string,
    payload: Record<string, unknown>
  ): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Request to ${url} failed with status ${res.status}`);
    }
    return data as T;
  }

  public async updateFestSettings(settings: Partial<FestSettings>): Promise<FestSettings> {
    const current = this.getFestSettings();
    const merged = { ...current, ...settings };
    if (merged.reg_deadline && !merged.fine_deadline) {
      merged.fine_deadline = merged.reg_deadline;
    }
    const updated = merged;
    this.setStorage('festSettings', updated);

    // Broadcast update immediately to all other open tabs and components
    this.broadcastGlobalSync('festSettings', { settings: updated });
    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('wsf_settings_sync');
          bc.postMessage({ type: 'SETTINGS_UPDATED', settings: updated });
          setTimeout(() => bc.close(), 100);
        }
        window.dispatchEvent(new CustomEvent('wsf_settings_updated', { detail: updated }));
      } catch { }
    }

    if (supabase) {
      try {
        await this.postServerApi('/api/admin/settings', { settings: updated });
      } catch (err: any) {
        console.error('Failed to update fest settings in Supabase:', err?.message || err);
        throw err;
      }
    }
    return updated;
  }

  private evaluateRegistrationStatus(
    settings: FestSettings,
    college: College | undefined,
    item: Item | undefined,
    cell: EntryLock | undefined,
    now: Date
  ): RegistrationStatus {
    if (!item) {
      return {
        canRegister: false,
        reason: 'Event not found',
        isFinePeriod: false,
        isSuperFinePeriod: false,
        fineAmount: 0,
        tier: 'closed',
      };
    }
    if (!college) {
      return {
        canRegister: false,
        reason: 'College not found',
        isFinePeriod: false,
        isSuperFinePeriod: false,
        fineAmount: 0,
        tier: 'closed',
      };
    }

    // 1. College-level Lock (College Controls):
    // When an admin locks a college, registration is strictly locked across all events.
    if (!college.manual_lock_override) {
      return {
        canRegister: false,
        lockType: 'admin_locked',
        reason: 'Registration Locked by Administration',
        isFinePeriod: false,
        isSuperFinePeriod: false,
        fineAmount: 0,
        tier: 'closed',
      };
    }

    if (!isItemAllowedForCollegeOverride(college.affl_no, item.item_id)) {
      return {
        canRegister: false,
        lockType: 'admin_locked',
        reason: 'Event not permitted for this college',
        isFinePeriod: false,
        isSuperFinePeriod: false,
        fineAmount: 0,
        tier: 'closed',
      };
    }

    // 2. Event/Matrix lock check (for Unlocked colleges)
    const isCellExplicitlyClosed = cell !== undefined && cell.is_open === false;
    const isItemLocked = Boolean(item.is_locked);

    if (isCellExplicitlyClosed || isItemLocked) {
      return {
        canRegister: false,
        lockType: 'admin_locked',
        reason: 'Event Locked',
        isFinePeriod: false,
        isSuperFinePeriod: false,
        fineAmount: 0,
        tier: 'closed',
      };
    }

    // 3. If unlocked, evaluate late fine tiers from event deadline settings
    const kind = getEventKind(item);
    const deadlineSetting = this.getEventDeadlineSetting(kind);
    const deadlineEval = evaluateEventDeadlineSetting(deadlineSetting, now);

    // If deadline evaluation says registration cannot proceed (disabled by admin, upcoming, or deadline ended)
    if (!deadlineEval.canRegister) {
      const isExplicitlyDisabled = deadlineSetting?.is_active === false;
      const isUpcoming = deadlineEval.tier === 'upcoming';
      const kindLabel = kind === 'onstage'
        ? 'On-Stage'
        : kind === 'offstage'
          ? 'Off-Stage'
          : kind === 'screening'
            ? 'Screening'
            : kind === 'submission'
              ? 'Submission'
              : 'General';

      return {
        canRegister: false,
        lockType: isExplicitlyDisabled ? 'admin_locked' : (isUpcoming ? 'upcoming' : 'deadline_expired'),
        reason: isExplicitlyDisabled
          ? `${kindLabel} Registrations Disabled`
          : (deadlineEval.label || 'Registration Locked'),
        isFinePeriod: false,
        isSuperFinePeriod: false,
        fineAmount: 0,
        tier: 'closed',
      };
    }

    const isFine = deadlineEval.tier === 'fine';
    const isSuperFine = deadlineEval.tier === 'super_fine';
    const fineAmount = deadlineEval.fineAmount || 0;

    return {
      canRegister: true,
      lockType: 'open',
      isFinePeriod: isFine || isSuperFine,
      isSuperFinePeriod: isSuperFine,
      fineAmount: fineAmount,
      tier: deadlineEval.tier === 'upcoming' ? 'closed' : deadlineEval.tier,
      reason: isSuperFine
        ? `Super Fine Active (₹${fineAmount})`
        : isFine
          ? `Late Fine Active (₹${fineAmount})`
          : 'Registration Open',
    };
  }

  // Bulk availability calculator for an array of items (O(1) matrix lookup per item)
  public getRegistrationStatuses(
    collegeAfflNoOrId: number | string,
    items: Item[]
  ): Map<number, RegistrationStatus> {
    const settings = this.getFestSettings();
    const college = this.getCollege(collegeAfflNoOrId);
    const locksByItemId = new Map<number, EntryLock>();

    if (college) {
      const explicitLocks = this.getExplicitEntryLocks();
      for (const lock of explicitLocks) {
        if (lock.college_affl_no === college.affl_no) {
          locksByItemId.set(Number(lock.item_id), lock);
        }
      }
    }

    const now = new Date();
    const statuses = new Map<number, RegistrationStatus>();
    for (const item of items) {
      const itemIdNum = Number(item.item_id || item.id);
      statuses.set(
        itemIdNum,
        this.evaluateRegistrationStatus(
          settings,
          college,
          item,
          locksByItemId.get(itemIdNum),
          now
        )
      );
    }
    return statuses;
  }

  // Check if registration is open for a college and single item
  public isRegistrationOpen(collegeAfflNoOrId: number | string, itemIdOrCode: number | string): RegistrationStatus {
    const settings = this.getFestSettings();
    const college = this.getCollege(collegeAfflNoOrId);
    const item = this.getItem(itemIdOrCode);
    if (!college || !item) {
      return this.evaluateRegistrationStatus(settings, college, item, undefined, new Date());
    }

    const explicitLocks = this.getExplicitEntryLocks();
    const cell = explicitLocks.find(l => l.college_affl_no === college.affl_no && l.item_id === item.item_id);
    return this.evaluateRegistrationStatus(settings, college, item, cell, new Date());
  }

  /**
   * Dedicated Link Submission Lock check.
   * Completely decoupled and independent from registration / event locks.
   */
  public isLinkSubmissionOpen(
    collegeAfflNoOrId: number | string,
    itemIdOrCode: number | string
  ): LinkLockStatus {
    const college = this.getCollege(collegeAfflNoOrId);
    const item = this.getItem(itemIdOrCode);
    const afflNo = college ? college.affl_no : Number(collegeAfflNoOrId) || 0;

    if (!item) {
      return {
        canSubmitLink: false,
        isLocked: true,
        lockType: 'admin_locked',
        reason: 'Event not found',
        tier: 'closed',
      };
    }

    // 1. Check college matrix cell override for link submission
    const explicitLocks = this.getExplicitEntryLocks();
    const cell = explicitLocks.find(l => l.college_affl_no === afflNo && l.item_id === item.item_id);

    // If explicit college override is false -> strictly locked for this college
    if (cell && cell.is_link_open === false) {
      return {
        canSubmitLink: false,
        isLocked: true,
        lockType: 'admin_locked',
        reason: `Link submission is locked for college #${afflNo}`,
        tier: 'closed',
      };
    }

    // If explicit college override is true -> unlocked, bypassing global event link lock
    const isExplicitlyUnlocked = cell?.is_link_open === true;

    // 2. Check global event link lock
    const isEventLinkLocked = Boolean(item.is_link_locked);
    if (isEventLinkLocked && !isExplicitlyUnlocked) {
      return {
        canSubmitLink: false,
        isLocked: true,
        lockType: 'admin_locked',
        reason: `Link submission for event ${item.item_code || item.item_id} is locked by administration`,
        tier: 'closed',
      };
    }

    // 3. Category / kind deadline check
    const kind = getEventKind(item);
    if (kind === 'screening' || kind === 'submission') {
      const dlSetting = this.getEventDeadlineSetting(kind);
      const linkEval = evaluateLinkSubmissionDeadline(dlSetting);
      if (!linkEval.canSubmitLink && !isExplicitlyUnlocked) {
        return {
          canSubmitLink: false,
          isLocked: true,
          lockType: linkEval.tier === 'upcoming' ? 'upcoming' : 'deadline_expired',
          reason: linkEval.label || `Link submission is closed: ${linkEval.timeRemainingText}`,
          deadlineIso: linkEval.deadlineIso,
          tier: linkEval.tier,
          timeRemainingText: linkEval.timeRemainingText,
          fineAmount: linkEval.fineAmount,
        };
      }
    }

    return {
      canSubmitLink: true,
      isLocked: false,
      lockType: 'open',
      reason: 'Link submission is open',
      tier: 'none',
    };
  }

  // --- Colleges ---
  public getColleges(): College[] {
    const cols = this.getStorage<College[]>('colleges', []);
    return cols
      .map(c => ({
        ...c,
        code: c.short_name,
        affiliation_no: c.affl_no ? c.affl_no.toString() : '',
        coordinator_name: c.staff_coordinator_name,
        coordinator_phone: c.staff_coordinator_phone,
        manager_name: c.team_manager_name,
        manager_phone: c.team_manager_phone,
        asst_manager_name: c.asst_team_manager_name,
        asst_manager_phone: c.asst_team_manager_phone
      }))
      .sort((a, b) => (Number(a.affl_no) || 0) - (Number(b.affl_no) || 0));
  }

  public getCollege(afflNoOrId: number | string): College | undefined {
    const colleges = this.getColleges();
    const str = afflNoOrId.toString();
    const num = Number(str.replace('col-', ''));
    return colleges.find(c => c.affl_no === num || c.id === str || c.code === str || c.short_name === str);
  }

  public updateCollege(afflNoOrId: number | string, updates: Partial<College>): College {
    const colleges = this.getColleges();
    const college = this.getCollege(afflNoOrId);
    if (!college) throw new Error('College not found');

    const idx = colleges.findIndex(c => c.affl_no === college.affl_no);
    if (idx >= 0) {
      colleges[idx] = { ...colleges[idx], ...updates };
      this.setStorage('colleges', colleges);
      if (supabase) {
        this.postServerApi('/api/admin/manage', {
          action: 'update_college',
          afflNo: college.affl_no,
          updates,
        }).catch(err => console.warn('updateCollege error:', err));
      }
      return colleges[idx];
    }
    throw new Error('College not found');
  }

  public async toggleCollegeLockOverride(afflNoOrId: number | string): Promise<boolean> {
    const college = this.getCollege(afflNoOrId);
    if (!college) return false;
    const nextVal = !college.manual_lock_override;
    const settings = this.getFestSettings();
    const isPastReg = new Date() > new Date(settings.reg_deadline);

    const updates: Partial<College> = { manual_lock_override: nextVal };
    // If enabling lock override past registration deadline, automatically enforce late fine across server
    if (nextVal && isPastReg) {
      updates.fine_status = true;
    }

    this.updateCollege(college.affl_no, updates);
    return nextVal;
  }

  // Alias for simplified College Controls
  public async toggleCollegeLock(afflNoOrId: number | string): Promise<boolean> {
    return this.toggleCollegeLockOverride(afflNoOrId);
  }

  public async setCollegeHallTicketLock(afflNoOrId: number | string, locked: boolean): Promise<boolean> {
    const colleges = this.getColleges();
    const college = this.getCollege(afflNoOrId);
    if (!college) return false;

    const idx = colleges.findIndex(c => c.affl_no === college.affl_no);
    if (idx >= 0) {
      colleges[idx] = { ...colleges[idx], hall_ticket_locked: locked };
      this.setStorage('colleges', colleges);
      this.broadcastGlobalSync('colleges', { afflNo: college.affl_no, hall_ticket_locked: locked });
    }

    if (supabase) {
      await this.postServerApi('/api/admin/locks', {
        action: 'set_college_hall_ticket_lock',
        collegeAfflNo: college.affl_no,
        locked,
      });
    }
    return locked;
  }

  public async setAllCollegeHallTicketLocks(locked: boolean): Promise<void> {
    const colleges = this.getColleges().map(c => ({ ...c, hall_ticket_locked: locked }));
    this.setStorage('colleges', colleges);
    this.broadcastGlobalSync('colleges', { all: true, hall_ticket_locked: locked });

    if (supabase) {
      await this.postServerApi('/api/admin/locks', {
        action: 'set_all_college_hall_ticket_locks',
        locked,
      });
    }
  }

  public async toggleCollegeFine(afflNoOrId: number | string): Promise<boolean> {
    const college = this.getCollege(afflNoOrId);
    if (!college) return false;
    const nextVal = !college.fine_status;
    if (!nextVal) {
      return this.waiveCollegeAllFines(college.affl_no);
    }
    return this.applyCollegeFine(college.affl_no, 500, 'Administrative Fine');
  }

  public async applyCollegeFine(
    afflNoOrId: number | string,
    amount: number,
    reason: string
  ): Promise<boolean> {
    const college = this.getCollege(afflNoOrId);
    if (!college) return false;
    const cleanAmount = Math.max(0, Math.round(amount));
    const cleanReason = (reason || '').trim() || 'Administrative Penalty';

    this.updateCollege(college.affl_no, {
      fine_status: true,
      manual_fine_amount: cleanAmount,
      fine_reason: cleanReason,
    });

    if (supabase) {
      await this.postServerApi('/api/admin/manage', {
        action: 'apply_college_fine',
        afflNo: college.affl_no,
        amount: cleanAmount,
        reason: cleanReason,
      });
    }
    return true;
  }

  public async waiveCollegeAllFines(afflNoOrId: number | string): Promise<boolean> {
    const college = this.getCollege(afflNoOrId);
    if (!college) return false;

    // Reset college manual fine
    this.updateCollege(college.affl_no, {
      fine_status: false,
      manual_fine_amount: 0,
      fine_reason: null,
    });

    // Mark all late registrations & unpaid appeals for this college as waived in memory
    const nowIso = new Date().toISOString();
    const lateRegs = this.getStorage<LateRegistration[]>('late_registrations', []);
    const updatedLate = lateRegs.map(r => {
      if (r.college_affl_no === college.affl_no) {
        return { ...r, is_waived: true, waived_at: nowIso };
      }
      return r;
    });
    this.setStorage('late_registrations', updatedLate);

    const appeals = this.getStorage<Appeal[]>('appeals', []);
    const updatedAppeals = appeals.map(a => {
      if (Number(a.college_affl_no) === Number(college.affl_no) && !a.is_paid) {
        return { ...a, is_waived: true, waived_at: nowIso };
      }
      return a;
    });
    this.setStorage('appeals', updatedAppeals);
    this.entityLastFetched.delete('admin-appeals');

    if (supabase) {
      await this.postServerApi('/api/admin/manage', {
        action: 'waive_college_all_fines',
        afflNo: college.affl_no,
      });
    }
    return true;
  }

  public async toggleLateRegistrationWaiver(
    lateEntryId: string,
    isWaived: boolean,
    collegeAfflNo?: number,
    itemId?: number,
    chestNo?: string
  ): Promise<boolean> {
    const lateRegs = this.getStorage<LateRegistration[]>('late_registrations', []);
    let targetAffl = collegeAfflNo;

    const updated = lateRegs.map(r => {
      const match =
        (lateEntryId && r.id === lateEntryId) ||
        (itemId != null && chestNo && r.item_id === itemId && r.chest_no === chestNo) ||
        (itemId != null && !chestNo && collegeAfflNo != null && r.item_id === itemId && r.college_affl_no === collegeAfflNo);
      if (match) {
        targetAffl = targetAffl ?? r.college_affl_no;
        return {
          ...r,
          is_waived: isWaived,
          waived_at: isWaived ? new Date().toISOString() : null,
        };
      }
      return r;
    });

    this.setStorage('late_registrations', updated);

    // Sync college fine_status in memory
    if (targetAffl != null) {
      const remainingUnwaived = updated.filter(
        r => r.college_affl_no === targetAffl && !r.is_waived && !r.is_paid
      );
      const appeals = this.getStorage<Appeal[]>('appeals', []);
      const hasPendingAppeal = appeals.some(
        a => Number(a.college_affl_no) === Number(targetAffl) && !a.is_waived && !a.is_paid
      );
      const col = this.getCollege(targetAffl);
      const hasManual = (col?.manual_fine_amount || 0) > 0;
      const shouldBeFlagged = remainingUnwaived.length > 0 || hasPendingAppeal || hasManual;
      if (col && col.fine_status !== shouldBeFlagged) {
        this.updateCollege(targetAffl, { fine_status: shouldBeFlagged });
      }
    }

    if (supabase) {
      await this.postServerApi('/api/admin/manage', {
        action: 'toggle_late_entry_waiver',
        id: lateEntryId,
        itemId,
        chestNo,
        collegeAfflNo: targetAffl,
        isWaived,
      });
    }
    return true;
  }

  public async toggleAppealWaiver(
    appealId: string,
    isWaived: boolean
  ): Promise<{ success: boolean; error?: string }> {
    try {
      if (supabase) {
        await this.postServerApi('/api/admin/manage', {
          action: 'toggle_appeal_waiver',
          appealId,
          isWaived,
        });
      }
      const appeals = this.getStorage<Appeal[]>('appeals', []);
      let afflNo: number | undefined;
      const updatedAppeals = appeals.map(a => {
        if (a.id === appealId) {
          afflNo = a.college_affl_no ? Number(a.college_affl_no) : undefined;
          return {
            ...a,
            is_waived: isWaived,
            waived_at: isWaived ? new Date().toISOString() : null,
          };
        }
        return a;
      });
      this.setStorage('appeals', updatedAppeals);
      this.entityLastFetched.delete('admin-appeals');
      await this.syncWithSupabase(undefined, true);
      this.broadcastGlobalSync('appeals', { appealId, isWaived });
      if (afflNo) this.broadcastGlobalSync('colleges', { afflNo });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update appeal fee waiver.' };
    }
  }

  public async waiveCollegeManualFine(collegeAfflNo: number): Promise<boolean> {
    const col = this.getCollege(collegeAfflNo);
    if (!col) return false;

    const lateRegs = this.getLateRegistrations(collegeAfflNo);
    const hasRemainingUnwaived = lateRegs.some(r => !r.is_waived && !r.is_paid);
    const appeals = this.getAppeals(collegeAfflNo);
    const hasRemainingAppeal = appeals.some(a => !a.is_waived && !a.is_paid);

    this.updateCollege(collegeAfflNo, {
      manual_fine_amount: 0,
      fine_reason: null,
      fine_status: hasRemainingUnwaived || hasRemainingAppeal,
    });

    if (supabase) {
      await this.postServerApi('/api/admin/manage', {
        action: 'waive_college_manual_fine',
        afflNo: collegeAfflNo,
      });
    }
    return true;
  }

  public getCollegeFineSummary(afflNoOrId: number | string): {
    totalAutoFine: number;
    paidAutoFine: number;
    waivedAutoFine: number;
    pendingAutoFine: number;
    totalAppealFine: number;
    paidAppealFine: number;
    waivedAppealFine: number;
    pendingAppealFine: number;
    manualFine: number;
    manualFineReason: string;
    netFine: number;
    hasActiveFine: boolean;
  } {
    const college = this.getCollege(afflNoOrId);
    if (!college) {
      return {
        totalAutoFine: 0,
        paidAutoFine: 0,
        waivedAutoFine: 0,
        pendingAutoFine: 0,
        totalAppealFine: 0,
        paidAppealFine: 0,
        waivedAppealFine: 0,
        pendingAppealFine: 0,
        manualFine: 0,
        manualFineReason: '',
        netFine: 0,
        hasActiveFine: false,
      };
    }

    const lateRegs = this.getLateRegistrations(college.affl_no);
    let totalAutoFine = 0;
    let paidAutoFine = 0;
    let waivedAutoFine = 0;
    let pendingAutoFine = 0;

    for (const lr of lateRegs) {
      const amount = Number(lr.fine_amount) || 0;
      totalAutoFine += amount;
      if (lr.is_paid) {
        paidAutoFine += amount;
      } else if (lr.is_waived) {
        waivedAutoFine += amount;
      } else {
        pendingAutoFine += amount;
      }
    }

    const rawAppeals = this.getStorage<Appeal[]>('appeals', []).filter(
      a => Number(a.college_affl_no) === Number(college.affl_no)
    );
    let totalAppealFine = 0;
    let paidAppealFine = 0;
    let waivedAppealFine = 0;
    let pendingAppealFine = 0;

    for (const ap of rawAppeals) {
      const amount = Number(ap.fee_amount) > 0 ? Number(ap.fee_amount) : 500;
      totalAppealFine += amount;
      if (ap.is_paid) {
        paidAppealFine += amount;
      } else if (ap.is_waived) {
        waivedAppealFine += amount;
      } else {
        pendingAppealFine += amount;
      }
    }

    const manualFine = Number(college.manual_fine_amount) || 0;
    const manualFineReason = college.fine_reason || '';
    const netFine = pendingAutoFine + pendingAppealFine + manualFine;
    const hasActiveFine = netFine > 0 || Boolean(college.fine_status);

    return {
      totalAutoFine,
      paidAutoFine,
      waivedAutoFine,
      pendingAutoFine,
      totalAppealFine,
      paidAppealFine,
      waivedAppealFine,
      pendingAppealFine,
      manualFine,
      manualFineReason,
      netFine,
      hasActiveFine,
    };
  }

  public async revokeAllCollegeLockOverrides(): Promise<number> {
    const colleges = this.getColleges();
    const targetAffls = colleges.filter(c => c.manual_lock_override).map(c => c.affl_no);
    if (targetAffls.length === 0) return 0;

    const updated = colleges.map(c => ({
      ...c,
      manual_lock_override: false
    }));
    this.setStorage('colleges', updated);

    if (supabase) {
      await this.postServerApi('/api/admin/locks', {
        action: 'revoke_all_college_overrides',
        afflNos: targetAffls,
      });
    }
    return targetAffls.length;
  }

  // Alias for simplified College Controls
  public async lockAllColleges(): Promise<number> {
    return this.revokeAllCollegeLockOverrides();
  }

  // --- Items ---
  private normalizeItemRecord(raw: Record<string, any>): Item {
    const rawItem = {
      ...(raw as Item),
      min_participants: raw.min_participants != null ? Number(raw.min_participants) : undefined,
      max_participants: raw.max_participants != null ? Number(raw.max_participants) : undefined,
    };
    const bounds = getItemParticipantBounds(rawItem);
    return {
      ...rawItem,
      code: raw.item_code,
      name: raw.name_eng,
      item_type: (raw.point_type === 'individual' ? 'Single' : 'Group') as 'Single' | 'Group',
      min_participants: bounds.min,
      max_participants: bounds.max
    };
  }

  public getItems(): Item[] {
    const items = this.getStorage<Item[]>('items', []);
    return items
      .map(i => this.normalizeItemRecord(i))
      .sort((a, b) => {
        const codeA = a.item_code || a.code || '';
        const codeB = b.item_code || b.code || '';
        return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
      });
  }

  public getItem(itemIdOrCode: number | string): Item | undefined {
    const items = this.getItems();
    const str = itemIdOrCode.toString();
    const num = Number(str.replace('itm-', ''));
    return items.find(i => i.item_id === num || i.item_code === str || i.id === str || i.code === str);
  }

  public async toggleItemLock(itemIdOrCode: number | string): Promise<boolean> {
    const item = this.getItem(itemIdOrCode);
    if (!item) return false;

    const items = this.getStorage<Item[]>('items', []);
    const idx = items.findIndex(i => i.item_id === item.item_id);
    if (idx >= 0) {
      const nextLocked = !items[idx].is_locked;
      items[idx].is_locked = nextLocked;
      this.setStorage('items', items);

      // Sync both items table and all entry_locks row cells for all colleges
      await this.setEntryLockRow(item.item_id, !nextLocked);
      return nextLocked;
    }
    return false;
  }

  public async saveItem(item: Partial<Item>): Promise<{ success: boolean; item?: Item; error?: string }> {
    const items = this.getStorage<Item[]>('items', []);
    if (item.item_id) {
      const idx = items.findIndex(i => i.item_id === item.item_id);
      if (idx >= 0) {
        const nextCategory = (item.category || items[idx].category || 'A').toUpperCase().charAt(0);
        const nextParticipants =
          item.no_of_participants !== undefined
            ? item.no_of_participants
            : (item.max_participants ?? items[idx].no_of_participants);
        const nextScreening = item.is_screening !== undefined ? item.is_screening : isScreeningEvent(items[idx]);
        const nextScreeningNoLink = nextScreening
          ? (item.screening_no_link !== undefined ? Boolean(item.screening_no_link) : Boolean(items[idx].screening_no_link))
          : false;
        const dbPayload = {
          item_code: item.item_code || item.code || items[idx].item_code,
          name_eng: item.name_eng || item.name || items[idx].name_eng,
          name_mal: item.name_mal || items[idx].name_mal,
          phase: item.phase || items[idx].phase,
          mode: getEffectiveStageMode(item.mode ? item : items[idx]),
          is_submission: item.is_submission !== undefined ? item.is_submission : isSubmissionEvent(items[idx]),
          is_screening: nextScreening,
          screening_no_link: nextScreeningNoLink,
          category: nextCategory,
          tabulation: item.tabulation !== undefined ? item.tabulation : (nextCategory === 'D' ? false : items[idx].tabulation),
          point_type: item.point_type || (item.item_type === 'Group' ? 'group' : 'individual'),
          no_of_participants: nextParticipants,
          min_participants: item.min_participants !== undefined ? item.min_participants : items[idx].min_participants,
          max_participants: item.max_participants !== undefined ? item.max_participants : items[idx].max_participants,
          reg_deadline: item.reg_deadline !== undefined ? item.reg_deadline : items[idx].reg_deadline,
          fine_deadline: item.fine_deadline !== undefined ? item.fine_deadline : items[idx].fine_deadline,
          is_locked: item.is_locked !== undefined ? item.is_locked : items[idx].is_locked,
          l_star: item.l_star !== undefined ? item.l_star : items[idx].l_star,
          em_star: item.em_star !== undefined ? item.em_star : items[idx].em_star
        };

        if (supabase) {
          try {
            const res = await this.postServerApi<{ success: boolean; data?: any }>('/api/admin/manage', {
              action: 'save_item',
              itemId: item.item_id,
              payload: dbPayload,
            });
            if (res.data) {
              items[idx] = this.normalizeItemRecord({ ...items[idx], ...res.data });
              this.setStorage('items', items);
              return { success: true, item: items[idx] };
            }
          } catch (err: any) {
            console.error('Failed to update item in database:', err.message);
            return { success: false, error: err.message };
          }
        }
        items[idx] = this.normalizeItemRecord({ ...items[idx], ...dbPayload });
        this.setStorage('items', items);
        return { success: true, item: items[idx] };
      }
    }

    // Insert new event: omit item_id so sequence nextval('events_item_id_seq') assigns monotonic ID
    const createCategory = (item.category || 'A').toUpperCase().charAt(0);
    const dbPayload = {
      item_code: item.item_code || item.code || `ITM-${Date.now().toString().slice(-4)}`,
      name_eng: item.name_eng || item.name || 'New Item',
      name_mal: item.name_mal || 'പുതിയ ഇനം',
      phase: item.phase || 'Foundation',
      mode: getEffectiveStageMode(item),
      is_submission: isSubmissionEvent(item),
      is_screening: isScreeningEvent(item),
      screening_no_link: isScreeningEvent(item) ? Boolean(item.screening_no_link) : false,
      category: createCategory,
      tabulation: item.tabulation !== undefined ? item.tabulation : createCategory !== 'D',
      point_type: item.point_type || (item.item_type === 'Group' ? 'group' : 'individual'),
      no_of_participants:
        item.no_of_participants !== undefined
          ? item.no_of_participants
          : (item.max_participants ?? 1),
      is_locked: false,
      l_star: item.l_star || false,
      em_star: item.em_star || false
    };

    if (supabase) {
      try {
        const res = await this.postServerApi<{ success: boolean; data?: any }>('/api/admin/manage', {
          action: 'save_item',
          payload: dbPayload,
        });
        if (res.data) {
          const fullItem = this.normalizeItemRecord({
            ...res.data,
            id: res.data.id || `itm-${res.data.item_id}`
          });
          items.push(fullItem);
          this.setStorage('items', items);
          return { success: true, item: fullItem };
        }
      } catch (err: any) {
        console.error('Failed to create item in database:', err.message);
        return { success: false, error: err.message };
      }
    }

    const nextItemId = items.length > 0 ? Math.max(...items.map(i => i.item_id)) + 1 : 1;
    const fallbackItem = this.normalizeItemRecord({
      id: `itm-${nextItemId}`,
      item_id: nextItemId,
      item_code: dbPayload.item_code,
      name_eng: dbPayload.name_eng,
      name_mal: dbPayload.name_mal,
      phase: dbPayload.phase,
      mode: dbPayload.mode,
      category: dbPayload.category,
      tabulation: dbPayload.tabulation,
      point_type: dbPayload.point_type,
      is_submission: dbPayload.is_submission,
      is_screening: dbPayload.is_screening,
      no_of_participants: dbPayload.no_of_participants,
      l_star: dbPayload.l_star,
      em_star: dbPayload.em_star,
      is_locked: false,
      created_at: new Date().toISOString()
    });
    items.push(fallbackItem);
    this.setStorage('items', items);
    return { success: true, item: fallbackItem };
  }

  public async updateItemDeadlines(
    itemId: number,
    regDeadline: string | null,
    fineDeadline: string | null = null
  ): Promise<{ success: boolean; item?: Item; error?: string }> {
    const items = this.getStorage<Item[]>('items', []);
    const idx = items.findIndex(i => i.item_id === itemId);
    if (idx === -1) {
      return { success: false, error: 'Event not found' };
    }

    const normalizedReg = regDeadline;
    const normalizedFine = fineDeadline || regDeadline;

    if (supabase) {
      try {
        const res = await this.postServerApi<{ success: boolean; data?: any[] }>('/api/admin/manage', {
          action: 'update_item_deadlines',
          itemIds: [itemId],
          regDeadline: normalizedReg,
          fineDeadline: normalizedFine,
        });
        const updatedRow = res.data?.[0];
        if (updatedRow) {
          items[idx] = {
            ...items[idx],
            reg_deadline: updatedRow.reg_deadline,
            fine_deadline: updatedRow.fine_deadline
          };
          this.setStorage('items', items);
          return { success: true, item: items[idx] };
        }
      } catch (err: any) {
        console.error('Failed to update event deadline in Supabase:', err.message);
        return { success: false, error: err.message };
      }
    }

    items[idx] = {
      ...items[idx],
      reg_deadline: normalizedReg,
      fine_deadline: normalizedFine
    };
    this.setStorage('items', items);
    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('wsf_settings_sync');
          bc.postMessage({ type: 'SETTINGS_UPDATED' });
          setTimeout(() => bc.close(), 100);
        }
        window.dispatchEvent(new CustomEvent('wsf_settings_updated'));
      } catch { }
    }
    return { success: true, item: items[idx] };
  }

  public async batchUpdateItemDeadlines(
    itemIds: number[],
    regDeadline: string | null,
    fineDeadline: string | null = null
  ): Promise<{ success: boolean; count: number; error?: string }> {
    if (itemIds.length === 0) return { success: true, count: 0 };
    const items = this.getStorage<Item[]>('items', []);

    const normalizedReg = regDeadline;
    const normalizedFine = fineDeadline || regDeadline;

    if (supabase) {
      try {
        await this.postServerApi('/api/admin/manage', {
          action: 'update_item_deadlines',
          itemIds,
          regDeadline: normalizedReg,
          fineDeadline: normalizedFine,
        });
      } catch (err: any) {
        console.error('Failed to batch update event deadlines in Supabase:', err.message);
        return { success: false, count: 0, error: err.message };
      }
    }

    itemIds.forEach(id => {
      const idx = items.findIndex(i => i.item_id === id);
      if (idx >= 0) {
        items[idx].reg_deadline = normalizedReg;
        items[idx].fine_deadline = normalizedFine;
      }
    });
    this.setStorage('items', items);
    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('wsf_settings_sync');
          bc.postMessage({ type: 'SETTINGS_UPDATED' });
          setTimeout(() => bc.close(), 100);
        }
        window.dispatchEvent(new CustomEvent('wsf_settings_updated'));
      } catch { }
    }
    return { success: true, count: itemIds.length };
  }

  public async resetItemDeadlines(
    itemIds: number[]
  ): Promise<{ success: boolean; count: number; error?: string }> {
    return this.batchUpdateItemDeadlines(itemIds, null, null);
  }

  // --- Registration Lock Matrix ---
  // Return ONLY explicit database/admin overrides saved in entry_locks
  public getExplicitEntryLocks(): EntryLock[] {
    const raw = this.getStorage<EntryLock[]>('entryLocks', []);
    const explicitOnly = raw.filter(l => Boolean(l.updated_at || (l as any).id || (l as any).created_at));
    if (explicitOnly.length !== raw.length) {
      this.setStorage('entryLocks', explicitOnly);
    }
    return explicitOnly;
  }

  // Full composite view used exclusively for rendering the 2D matrix in LocksMatrixTab
  public getEntryLocks(): EntryLock[] {
    const explicit = this.getExplicitEntryLocks();
    const colleges = this.getColleges();
    const items = this.getItems();
    const locks = [...explicit];
    const existingKeys = new Set(explicit.map(l => `${l.item_id}:${l.college_affl_no}`));

    items.forEach(item => {
      colleges.forEach(col => {
        const key = `${item.item_id}:${col.affl_no}`;
        if (!existingKeys.has(key)) {
          locks.push({
            item_id: item.item_id,
            college_affl_no: col.affl_no,
            is_open: !item.is_locked,
            is_link_open: item.is_link_locked ? false : null,
          });
          existingKeys.add(key);
        }
      });
    });

    return locks;
  }

  // Alias for backward compatibility
  public getCollegeItemLocks(): EntryLock[] {
    return this.getEntryLocks();
  }

  public async setEntryLockCell(itemId: number, collegeAfflNo: number, isOpen: boolean): Promise<EntryLock> {
    const locks = this.getEntryLocks();
    const idx = locks.findIndex(l => l.item_id === itemId && l.college_affl_no === collegeAfflNo);
    const now = new Date().toISOString();

    let resultLock: EntryLock;
    if (idx >= 0) {
      locks[idx].is_open = isOpen;
      locks[idx].updated_at = now;
      resultLock = locks[idx];
    } else {
      resultLock = {
        item_id: itemId,
        college_affl_no: collegeAfflNo,
        is_open: isOpen,
        updated_at: now
      };
      locks.push(resultLock);
    }
    this.setStorage('entryLocks', locks);
    this.broadcastGlobalSync('locks', { itemId, collegeAfflNo, isOpen });

    const client = supabase;
    if (client) {
      try {
        await this.postServerApi('/api/admin/locks', {
          action: 'set_cell',
          itemId,
          collegeAfflNo,
          isOpen,
        });
      } catch (err) {
        console.warn('Supabase entry_locks upsert error:', err);
      }
    }

    return resultLock;
  }

  public async setEntryLockRow(itemId: number, isOpen: boolean): Promise<void> {
    const colleges = this.getColleges();
    const locks = this.getEntryLocks();
    const now = new Date().toISOString();

    // O(1) Index Map for fast lookup by college_affl_no
    const lockMap = new Map<number, number>();
    locks.forEach((l, idx) => {
      if (l.item_id === itemId) {
        lockMap.set(l.college_affl_no, idx);
      }
    });

    const dbRows: Array<{ item_id: number; college_affl_no: number; is_open: boolean; updated_at: string }> = [];

    colleges.forEach(col => {
      const idx = lockMap.get(col.affl_no);
      if (idx !== undefined) {
        locks[idx].is_open = isOpen;
        locks[idx].updated_at = now;
      } else {
        const newLock = {
          item_id: itemId,
          college_affl_no: col.affl_no,
          is_open: isOpen,
          updated_at: now
        };
        locks.push(newLock);
        lockMap.set(col.affl_no, locks.length - 1);
      }
      dbRows.push({
        item_id: itemId,
        college_affl_no: col.affl_no,
        is_open: isOpen,
        updated_at: now
      });
    });

    // Also update item.is_locked flag in raw items storage to keep consistency
    const items = this.getStorage<Item[]>('items', []);
    const itm = items.find(i => i.item_id === itemId);
    if (itm) {
      itm.is_locked = !isOpen;
      (itm as any).updated_at = now;
      this.setStorage('items', items);
    }

    this.setStorage('entryLocks', locks);
    this.broadcastGlobalSync('locks', { itemId, isOpen });

    const client = supabase;
    if (client && dbRows.length > 0) {
      try {
        await this.postServerApi('/api/admin/locks', {
          action: 'set_row',
          itemId,
          isOpen,
          rows: dbRows,
        });
      } catch (err) {
        console.warn('Supabase entry_locks/events row upsert notice:', err);
      }
    }
  }

  public async setAllEntryLocks(isOpen: boolean, targetItemIds?: number[]): Promise<void> {
    const targetSet = targetItemIds ? new Set(targetItemIds.map(Number)) : null;
    if (targetSet && targetSet.size === 0) return;

    const items = this.getStorage<Item[]>('items', []);
    const colleges = this.getColleges();
    const locks = this.getEntryLocks();
    const now = new Date().toISOString();

    // Build O(1) Hash Map for item_id:college_affl_no lookup
    const lockMap = new Map<string, number>();
    locks.forEach((l, idx) => {
      lockMap.set(`${l.item_id}:${l.college_affl_no}`, idx);
    });

    const bulkRows: Array<{ item_id: number; college_affl_no: number; is_open: boolean; updated_at: string }> = [];

    items.forEach(itm => {
      if (targetSet && !targetSet.has(Number(itm.item_id))) return;

      itm.is_locked = !isOpen;
      (itm as any).updated_at = now;
      colleges.forEach(col => {
        const key = `${itm.item_id}:${col.affl_no}`;
        const idx = lockMap.get(key);

        if (idx !== undefined) {
          locks[idx].is_open = isOpen;
          locks[idx].updated_at = now;
        } else {
          const newLock = {
            item_id: itm.item_id,
            college_affl_no: col.affl_no,
            is_open: isOpen,
            updated_at: now
          };
          locks.push(newLock);
          lockMap.set(key, locks.length - 1);
        }

        bulkRows.push({
          item_id: itm.item_id,
          college_affl_no: col.affl_no,
          is_open: isOpen,
          updated_at: now
        });
      });
    });

    this.setStorage('items', items);
    this.setStorage('entryLocks', locks);
    this.broadcastGlobalSync('locks', { isOpen, all: !targetSet, itemIds: targetItemIds });

    const client = supabase;
    if (client && bulkRows.length > 0) {
      try {
        await this.postServerApi('/api/admin/locks', {
          action: 'set_all',
          isOpen,
          rows: bulkRows,
          ...(targetItemIds ? { itemIds: targetItemIds } : {}),
        });
      } catch (err) {
        console.warn('Supabase bulk entry_locks upsert notice:', err);
      }
    }
  }

  // Backward compatibility helper
  public async setCollegeItemLock(collegeAfflNoOrId: number | string, itemIdOrCode: number | string, isUnlocked: boolean): Promise<EntryLock> {
    const college = this.getCollege(collegeAfflNoOrId);
    const item = this.getItem(itemIdOrCode);
    const affl = college ? college.affl_no : Number(collegeAfflNoOrId) || 0;
    const itmId = item ? item.item_id : Number(itemIdOrCode) || 0;
    return this.setEntryLockCell(itmId, affl, isUnlocked);
  }

  // --- Link Submission Lock Methods (Decoupled from Registration Locks) ---

  /**
   * Set global event link lock (events.is_link_locked).
   */
  public async setEventLinkLock(itemId: number, isLocked: boolean): Promise<boolean> {
    const items = this.getStorage<Item[]>('items', []);
    const itm = items.find(i => Number(i.item_id) === Number(itemId));
    const now = new Date().toISOString();
    if (itm) {
      itm.is_link_locked = isLocked;
      (itm as any).updated_at = now;
      this.setStorage('items', items);
    }
    this.broadcastGlobalSync('link_locks', { itemId, isLocked });

    if (supabase) {
      try {
        await this.postServerApi('/api/admin/locks', {
          action: 'set_link_row',
          itemId,
          isLinkLocked: isLocked,
        });
      } catch (err) {
        console.warn('Supabase setEventLinkLock error:', err);
        return false;
      }
    }
    return true;
  }

  /**
   * Set college matrix link lock cell override (entry_locks.is_link_open).
   * null = inherit event default, true = explicit unlock, false = explicit lock
   */
  public async setCollegeLinkLockCell(
    itemId: number,
    collegeAfflNo: number,
    isLinkOpen: boolean | null
  ): Promise<EntryLock> {
    const locks = this.getEntryLocks();
    const idx = locks.findIndex(l => Number(l.item_id) === Number(itemId) && Number(l.college_affl_no) === Number(collegeAfflNo));
    const now = new Date().toISOString();

    let resultLock: EntryLock;
    if (idx >= 0) {
      locks[idx].is_link_open = isLinkOpen;
      locks[idx].updated_at = now;
      resultLock = locks[idx];
    } else {
      resultLock = {
        item_id: itemId,
        college_affl_no: collegeAfflNo,
        is_open: true,
        is_link_open: isLinkOpen,
        updated_at: now,
      };
      locks.push(resultLock);
    }
    this.setStorage('entryLocks', locks);
    this.broadcastGlobalSync('link_locks', { itemId, collegeAfflNo, isLinkOpen });

    if (supabase) {
      try {
        await this.postServerApi('/api/admin/locks', {
          action: 'set_link_cell',
          itemId,
          collegeAfflNo,
          isLinkOpen,
        });
      } catch (err) {
        console.warn('Supabase setCollegeLinkLockCell error:', err);
      }
    }
    return resultLock;
  }

  /**
   * Bulk lock or unlock link submission for all pre-fest events (or a specific section).
   */
  public async setAllPreFestLinkLocks(
    isLocked: boolean,
    section?: 'SCREENING' | 'SUBMISSION',
    targetItemIds?: number[]
  ): Promise<void> {
    const targetSet = targetItemIds ? new Set(targetItemIds.map(Number)) : null;
    if (targetSet && targetSet.size === 0) return;

    const items = this.getStorage<Item[]>('items', []);
    const now = new Date().toISOString();

    items.forEach(itm => {
      if (targetSet && !targetSet.has(Number(itm.item_id))) return;

      const mode = (itm.mode || '').toLowerCase();
      const isScreening = Boolean(itm.is_screening || mode === 'screening');
      const isSubmission = Boolean(itm.is_submission || mode === 'submission');

      let matches = false;
      if (section === 'SCREENING') {
        matches = isScreening;
      } else if (section === 'SUBMISSION') {
        matches = isSubmission;
      } else {
        matches = isScreening || isSubmission;
      }

      if (matches) {
        itm.is_link_locked = isLocked;
        (itm as any).updated_at = now;
      }
    });

    this.setStorage('items', items);
    this.broadcastGlobalSync('link_locks', { isLocked, section, all: !targetSet, itemIds: targetItemIds });

    if (supabase) {
      try {
        await this.postServerApi('/api/admin/locks', {
          action: 'set_link_all',
          isLinkLocked: isLocked,
          section,
          ...(targetItemIds ? { itemIds: targetItemIds } : {}),
        });
      } catch (err) {
        console.warn('Supabase setAllPreFestLinkLocks error:', err);
      }
    }
  }

  // --- Students ---
  public getStudents(collegeAfflNoOrId?: number | string): Student[] {
    const students = this.getStorage<Student[]>('students', []);
    const colleges = this.getColleges();
    const chestRows = this.getStorage<Array<{ cic_no?: number | string; chest_no?: number | string }>>('chest_no', []);
    const assignedByCic = new Map<string, string>();
    for (const row of chestRows) {
      if (row.cic_no !== undefined && row.cic_no !== null && row.chest_no !== undefined && row.chest_no !== null) {
        const trimmed = String(row.chest_no).trim();
        if (trimmed) {
          assignedByCic.set(String(row.cic_no).trim(), trimmed);
        }
      }
    }

    const blockedList = this.getStorage<BlockedStudent[]>('blocked_students', []);
    const blockedMap = new Map<string, BlockedStudent>();
    const blockedByCic = new Map<string, BlockedStudent>();
    for (const b of blockedList) {
      if (b.is_active !== false) {
        if (b.student_id) blockedMap.set(String(b.student_id), b);
        if (b.cic_no !== undefined && b.cic_no !== null) blockedByCic.set(String(b.cic_no).trim(), b);
      }
    }

    const enriched = students.map(s => {
      const cic = s.cic_no ?? s.admission_no ?? (s as any).cic_number;
      const cicKey = cic !== undefined && cic !== null ? String(cic).trim() : '';
      const serverChest = cicKey ? assignedByCic.get(cicKey) : undefined;
      const existingNumericChest =
        s.chest_no && /^\d+$/.test(String(s.chest_no).trim()) ? String(s.chest_no).trim() : undefined;
      const chest = serverChest || existingNumericChest || undefined;

      const blockInfo =
        (s.id ? blockedMap.get(String(s.id)) : undefined) ||
        (cicKey ? blockedByCic.get(cicKey) : undefined);

      return {
        ...s,
        name: s.name || s.full_name || '',
        full_name: s.name || s.full_name || '',
        cic_no: cic,
        admission_no: cic,
        cic_number: cic,
        chest_no: chest,
        phase: s.phase || (s as any).category || '',
        category: s.phase || (s as any).category || '',
        college_id: `col-${s.college_affl_no}`,
        college: colleges.find(c => c.affl_no === s.college_affl_no),
        is_blocked: Boolean(blockInfo),
        block_reason: blockInfo?.reason || null,
        block_notes: blockInfo?.notes || null,
        blocked_at: blockInfo?.blocked_at || null,
      };
    });

    if (!collegeAfflNoOrId) return enriched;
    const col = this.getCollege(collegeAfflNoOrId);
    const numAffl = !isNaN(Number(collegeAfflNoOrId)) ? Number(collegeAfflNoOrId) : undefined;
    const targetAffl = col ? col.affl_no : (numAffl && numAffl > 0 ? numAffl : undefined);
    return targetAffl ? enriched.filter(s => Number(s.college_affl_no) === targetAffl) : enriched;
  }

  public async fetchStudentsForCollege(afflNo: number): Promise<Student[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('students')
          .select('id, name, cic_no, college_affl_no, class, phase, phone, photo_url, created_at')
          .eq('college_affl_no', afflNo)
          .order('name', { ascending: true });
        if (!error && data && data.length > 0) {
          const safeStudents = data.map((s: Record<string, any>) => this.sanitizeStudentRow(s));
          const allStored = this.getStorage<Student[]>('students', []);
          const otherStudents = allStored.filter(s => s.college_affl_no !== afflNo);
          this.setStorage('students', [...otherStudents, ...safeStudents]);
          return this.getStudents(afflNo);
        }
      } catch (err) {
        console.warn('Error fetching college students from Supabase:', err);
      }
    }
    return this.getStudents(afflNo);
  }

  public async fetchRegistrationsForCollege(afflNo?: number): Promise<Registration[]> {
    return this.dedupeInFlight(`regs:${afflNo ?? 'all'}`, async () => {
      if (typeof window !== 'undefined') {
        try {
          const url = afflNo ? `/api/registrations?collegeAfflNo=${afflNo}` : '/api/registrations';
          const res = await fetch(url);
          if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json.registrations)) {
              const allStored = this.getStorage<Registration[]>('registrations', []);
              const numAffl = afflNo ? Number(afflNo) : undefined;
              const otherRegs = numAffl ? allStored.filter(r => Number(r.college_affl_no) !== numAffl) : [];
              const normalizedData = json.registrations.map((r: Record<string, any>) => ({
                ...r,
                college_affl_no: Number(r.college_affl_no),
                item_id: r.item_id != null ? Number(r.item_id) : null,
                cic_no: r.cic_no ? Number(r.cic_no) : undefined,
              }));
              this.setStorage('registrations', numAffl ? [...otherRegs, ...normalizedData] : normalizedData);
              this.repairLegacyRegistrations();
              return this.getRegistrations(afflNo);
            }
          }
        } catch (err) {
          console.warn('API fetch registrations error, falling back to direct Supabase client:', err);
        }
      }

      if (supabase) {
        try {
          const pageSize = 1000;
          let allData: any[] = [];
          let page = 0;
          let hasMore = true;

          while (hasMore) {
            let query = supabase
              .from('registrations')
              .select('*')
              .order('created_at', { ascending: true })
              .range(page * pageSize, (page + 1) * pageSize - 1);

            if (afflNo) {
              query = query.eq('college_affl_no', afflNo);
            }
            const { data, error } = await query;
            if (error) break;
            if (data && data.length > 0) {
              allData = allData.concat(data);
              if (data.length < pageSize) {
                hasMore = false;
              } else {
                page++;
              }
            } else {
              hasMore = false;
            }
          }

          if (allData.length > 0) {
            const allStored = this.getStorage<Registration[]>('registrations', []);
            const numAffl = Number(afflNo);
            const otherRegs = afflNo ? allStored.filter(r => Number(r.college_affl_no) !== numAffl) : [];
            const normalizedData = allData.map((r: Record<string, any>) => ({
              ...r,
              college_affl_no: Number(r.college_affl_no),
              item_id: Number(r.item_id),
              cic_no: r.cic_no ? Number(r.cic_no) : undefined,
            }));
            this.setStorage('registrations', afflNo ? [...otherRegs, ...normalizedData] : normalizedData);
            this.repairLegacyRegistrations();
            return this.getRegistrations(afflNo);
          }
        } catch (err) {
          console.warn('Error fetching registrations from Supabase:', err);
        }
      }
      return this.getRegistrations(afflNo);
    });
  }

  // --- Dedicated Late Registrations Methods ---
  public getLateRegistrations(collegeAfflNoOrId?: number | string): LateRegistration[] {
    const list = this.getStorage<LateRegistration[]>('late_registrations', []);
    if (!collegeAfflNoOrId) return list;
    const col = this.getCollege(collegeAfflNoOrId);
    const affl = col ? col.affl_no : Number(collegeAfflNoOrId);
    return list.filter(l => Number(l.college_affl_no) === affl);
  }

  public async fetchLateRegistrationsForCollege(afflNo?: number, force = false): Promise<LateRegistration[]> {
    return this.dedupeInFlight(`late_regs:${afflNo ?? 'all'}`, async () => {
      if (supabase) {
        try {
          let query = supabase.from('late_registrations').select('*');
          if (afflNo) {
            query = query.eq('college_affl_no', afflNo);
          }
          const { data, error } = await query;
          if (!error && data) {
            const allStored = this.getStorage<LateRegistration[]>('late_registrations', []);
            const numAffl = Number(afflNo);
            const otherLate = afflNo ? allStored.filter(r => Number(r.college_affl_no) !== numAffl) : [];
            const normalizedData = data.map((r: Record<string, any>) => ({
              ...r,
              college_affl_no: Number(r.college_affl_no),
              item_id: r.item_id != null ? Number(r.item_id) : null
            }));
            this.setStorage('late_registrations', afflNo ? [...otherLate, ...normalizedData] : normalizedData);
            return this.getLateRegistrations(afflNo);
          }
        } catch (err) {
          console.warn('Notice: late_registrations table sync fallback:', err);
        }
      }
      return this.getLateRegistrations(afflNo);
    }, force);
  }

  public async clearLateRegistrations(collegeAfflNo?: number): Promise<{ success: boolean; count: number }> {
    const allStored = this.getStorage<LateRegistration[]>('late_registrations', []);
    let removedCount = 0;
    let remaining: LateRegistration[] = [];

    if (collegeAfflNo !== undefined) {
      const numAffl = Number(collegeAfflNo);
      const toRemove = allStored.filter(r => Number(r.college_affl_no) === numAffl);
      removedCount = toRemove.length;
      remaining = allStored.filter(r => Number(r.college_affl_no) !== numAffl);
      this.setStorage('late_registrations', remaining);

      // Reset fine_status on this college
      const cols = this.getColleges();
      const col = cols.find(c => c.affl_no === numAffl);
      if (col && col.fine_status) {
        col.fine_status = false;
        this.setStorage('colleges', cols);
      }

      if (supabase) {
        try {
          await this.postServerApi('/api/admin/manage', {
            action: 'clear_late_registrations',
            collegeAfflNo: numAffl,
          });
        } catch (err) {
          console.warn('Supabase clearLateRegistrations notice:', err);
        }
      }
    } else {
      removedCount = allStored.length;
      remaining = [];
      this.setStorage('late_registrations', remaining);

      // Reset fine_status on all colleges
      const cols = this.getColleges();
      cols.forEach(c => {
        c.fine_status = false;
      });
      this.setStorage('colleges', cols);

      if (supabase) {
        try {
          await this.postServerApi('/api/admin/manage', {
            action: 'clear_late_registrations',
          });
        } catch (err) {
          console.warn('Supabase clearLateRegistrations notice:', err);
        }
      }
    }

    if (this.isClient) {
      try {
        window.localStorage.setItem('wsf_late_registrations', JSON.stringify(remaining));
      } catch (e) { }
    }

    return { success: true, count: removedCount };
  }

  // --- College Payments & Razorpay Reconciliation ---
  public getCollegePayments(collegeAfflNoOrId?: number | string): CollegePayment[] {
    const list = this.getStorage<CollegePayment[]>('college_payments', []);
    if (!collegeAfflNoOrId) return list;
    const col = this.getCollege(collegeAfflNoOrId);
    const affl = col ? col.affl_no : Number(collegeAfflNoOrId);
    return list.filter(p => Number(p.college_affl_no) === affl);
  }

  public async fetchCollegePayments(afflNo?: number, force = false): Promise<CollegePayment[]> {
    return this.dedupeInFlight(`payments:${afflNo ?? 'all'}`, async () => {
      if (supabase) {
        try {
          let url = '/api/payments';
          if (afflNo) url += `?afflNo=${afflNo}`;
          const res = await fetch(url, { cache: 'no-store' });
          if (res.ok) {
            const json = await res.json();
            const payments: CollegePayment[] = json.payments || [];
            const allStored = this.getStorage<CollegePayment[]>('college_payments', []);
            const numAffl = Number(afflNo);
            const others = afflNo ? allStored.filter(p => Number(p.college_affl_no) !== numAffl) : [];
            this.setStorage('college_payments', afflNo ? [...others, ...payments] : payments);
            return this.getCollegePayments(afflNo);
          } else {
            console.warn('Notice: fetchCollegePayments non-ok:', res.status);
          }
        } catch (err) {
          console.warn('Notice: fetchCollegePayments error:', err);
        }
      }
      return this.getCollegePayments(afflNo);
    }, force);
  }

  public async submitCollegePayment(payload: {
    collegeAfflNo: number;
    amount: number;
    razorpayPaymentId?: string;
    paymentReason?: string;
    itemId?: number;
    eventCode?: string;
    appealId?: string;
    notes?: string;
    trackingToken?: string;
    receiptUrl?: string;
  }): Promise<{ success: boolean; payment?: CollegePayment; error?: string }> {
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to submit payment.' };
      }
      await this.fetchCollegePayments(payload.collegeAfflNo, true);
      return { success: true, payment: data.payment };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error' };
    }
  }

  public async uploadReceiptFile(
    file: File,
    collegeAfflNo: number,
    paymentId?: string
  ): Promise<{ success: boolean; url?: string; fileName?: string; error?: string }> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('collegeAfflNo', String(collegeAfflNo));
      if (paymentId) formData.append('paymentId', paymentId);

      const res = await fetch('/api/upload-receipt', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to upload receipt file.' };
      }
      return { success: true, url: data.url, fileName: data.fileName };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error uploading receipt.' };
    }
  }

  public async allocatePaymentCredit(
    paymentId: string,
    itemId: number,
    collegeAfflNo: number
  ): Promise<boolean> {
    try {
      const res = await fetch('/api/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'allocate_payment',
          paymentId,
          itemId,
          collegeAfflNo,
        }),
      });
      if (res.ok) {
        await this.fetchCollegePayments(collegeAfflNo);
        await this.fetchLateRegistrationsForCollege(collegeAfflNo);
        return true;
      }
    } catch (err) {
      console.warn('allocatePaymentCredit error:', err);
    }
    return false;
  }

  public async rejectCollegePayment(
    paymentId: string,
    reason?: string,
    collegeAfflNo?: number
  ): Promise<boolean> {
    try {
      const res = await fetch('/api/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject_payment',
          paymentId,
          collegeAfflNo,
          reason: reason || 'Rejected by administration',
        }),
      });
      if (res.ok) {
        if (collegeAfflNo) {
          await this.fetchCollegePayments(collegeAfflNo);
          await this.fetchLateRegistrationsForCollege(collegeAfflNo);
        } else {
          await this.fetchCollegePayments();
          await this.fetchLateRegistrationsForCollege();
        }
        this.entityLastFetched.delete('admin-appeals');
        await this.syncWithSupabase(undefined, true);
        this.broadcastGlobalSync('late_registrations', { afflNo: collegeAfflNo });
        this.broadcastGlobalSync('appeals', { afflNo: collegeAfflNo });
        this.broadcastGlobalSync('colleges', { afflNo: collegeAfflNo });
        return true;
      }
    } catch (err) {
      console.warn('rejectCollegePayment error:', err);
    }
    return false;
  }

  public async verifyCollegePayment(
    paymentId: string,
    notes?: string,
    collegeAfflNo?: number,
    itemId?: number
  ): Promise<boolean> {
    try {
      const res = await fetch('/api/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify_payment',
          paymentId,
          notes: notes || 'Verified by Admin',
          collegeAfflNo,
          itemId,
        }),
      });
      if (res.ok) {
        if (collegeAfflNo) {
          await this.fetchCollegePayments(collegeAfflNo);
          await this.fetchLateRegistrationsForCollege(collegeAfflNo);
        } else {
          await this.fetchCollegePayments();
          await this.fetchLateRegistrationsForCollege();
        }
        this.entityLastFetched.delete('admin-appeals');
        await this.syncWithSupabase(undefined, true);
        this.broadcastGlobalSync('late_registrations', { afflNo: collegeAfflNo });
        this.broadcastGlobalSync('appeals', { afflNo: collegeAfflNo });
        this.broadcastGlobalSync('colleges', { afflNo: collegeAfflNo });
        return true;
      }
    } catch (err) {
      console.warn('verifyCollegePayment error:', err);
    }
    return false;
  }

  public getStudent(idOrChest: string): Student | undefined {
    return findStudentByIdentifier(this.getStudents(), idOrChest);
  }

  public getStudentByChestNo(chestNo: string): Student | undefined {
    return findStudentByIdentifier(this.getStudents(), chestNo);
  }

  public saveStudent(student: Partial<Student>): Student {
    const students = this.getStorage<Student[]>('students', []);
    if (student.chest_no) {
      const idx = students.findIndex(s => s.chest_no === student.chest_no);
      if (idx >= 0) {
        students[idx] = { ...students[idx], ...student } as Student;
        this.setStorage('students', students);
        if (supabase) {
          this.postServerApi('/api/students', {
            action: 'upsert',
            student: students[idx],
          }).catch(err => console.warn('saveStudent upsert error:', err));
        }
        return students[idx];
      }
    }
    const count = students.length + 101;
    const affl = student.college_affl_no || (student.college_id ? Number(student.college_id.replace('col-', '')) : 11);
    const cicVal = student.cic_no || student.admission_no || `${Date.now().toString().slice(-5)}`;
    const newStudent: Student = {
      id: `stu-${Date.now()}`,
      name: student.name || student.full_name || 'Participant Name',
      full_name: student.name || student.full_name || 'Participant Name',
      cic_no: cicVal,
      admission_no: cicVal,
      cic_number: cicVal,
      college_affl_no: affl,
      college_id: `col-${affl}`,
      class: student.class || 'Aliya 1',
      phase: student.phase || student.category || 'Senior',
      category: student.phase || student.category || 'Senior',
      chest_no: student.chest_no && /^\d+$/.test(String(student.chest_no).trim()) ? String(student.chest_no).trim() : undefined,
      phone: student.phone || '',
      photo_url: student.photo_url || `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80`,
      created_at: new Date().toISOString()
    };
    students.push(newStudent);
    this.setStorage('students', students);
    if (supabase) {
      const dbPayload: any = {
        name: newStudent.name || newStudent.full_name || 'Participant Name',
        college_affl_no: affl,
        class: newStudent.class || 'Aliya 1',
        phase: newStudent.phase || 'Senior',
        phone: newStudent.phone || null,
        photo_url: newStudent.photo_url || null,
        password: (newStudent as any).password || (cicVal ? `${cicVal}@${affl}` : `wafy@${Date.now().toString().slice(-4)}`)
      };
      if (typeof cicVal === 'number' || (typeof cicVal === 'string' && /^\d+$/.test(cicVal))) {
        dbPayload.cic_no = Number(cicVal);
      }
      this.postServerApi('/api/students', {
        action: 'insert',
        student: dbPayload,
      }).catch(err => console.warn('saveStudent insert error:', err));
    }
    return newStudent;
  }

  // --- Max Participation Quotas ---
  public getMaxParticipation(): MaxParticipation[] {
    return this.getStorage('maxParticipation', []);
  }

  // --- Registrations (Multiple-Row Flat Architecture) ---
  public getRegistrations(collegeAfflNoOrId?: number | string): Registration[] {
    const allRegs = this.getStorage<Registration[]>('registrations', []);
    const col = collegeAfflNoOrId ? this.getCollege(collegeAfflNoOrId) : undefined;
    const numAffl = collegeAfflNoOrId !== undefined && !isNaN(Number(collegeAfflNoOrId)) ? Number(collegeAfflNoOrId) : undefined;
    const targetAffl = col ? col.affl_no : (numAffl && numAffl > 0 ? numAffl : undefined);

    const regs = targetAffl ? allRegs.filter(r => Number(r.college_affl_no) === targetAffl) : allRegs;

    const rowsByCollegeAndItem = new Map<string, Registration[]>();
    for (const row of regs) {
      const key = `${row.college_affl_no}:${row.item_id}`;
      const group = rowsByCollegeAndItem.get(key) || [];
      group.push(row);
      rowsByCollegeAndItem.set(key, group);
    }

    const items = this.getItems();
    const colleges = this.getColleges();
    const students = this.getStudents();

    return regs.map(row => {
      const key = `${row.college_affl_no}:${row.item_id}`;
      return normalizeRegistration(
        row,
        students,
        items,
        colleges,
        rowsByCollegeAndItem.get(key) || []
      );
    });
  }

  public repairLegacyRegistrations(): number {
    const regs = this.getStorage<Registration[]>('registrations', []);
    const students = this.getStudents();
    let count = 0;

    const updated = regs.map(r => {
      // Institutional registrations (e.g. COL-12, COLLEGE) belong to the college, not an individual student
      if (r.chest_no && (r.chest_no.startsWith('COL-') || r.chest_no === 'COLLEGE')) {
        return r;
      }

      let changed = false;
      let nextChest = r.chest_no;
      let nextCic = r.cic_no;

      const s = findStudentByIdentifier(students, r.cic_no || r.chest_no, r.college_affl_no);
      if (s) {
        if (!nextCic && s.cic_no) {
          nextCic = Number(s.cic_no);
          changed = true;
        }
        if (isUuid(nextChest) || !nextChest) {
          const repaired = getCanonicalChestNo(s);
          const nextKey = repaired !== '—' ? repaired : getRegistrationStudentKey(s);
          if (nextKey) {
            nextChest = nextKey;
            changed = true;
          }
        }
      }

      if (changed) {
        count++;
        return { ...r, chest_no: nextChest, cic_no: nextCic };
      }
      return r;
    });

    if (count > 0) {
      this.setStorage('registrations', updated);
      console.info(`[StudentIdentityResolver] Repaired ${count} legacy registration record(s) with raw UUID chest numbers.`);
    }
    return count;
  }

  // Register multiple students for an item (creates multiple rows!)
  public async registerCollegeForItem(
    collegeAfflNoOrId: number | string,
    itemIdOrCode: number | string,
    chestNosOrIds: string[],
    bypassDeadline: boolean = false
  ): Promise<{ success: boolean; error?: string }> {
    const college = this.getCollege(collegeAfflNoOrId);
    const item = this.getItem(itemIdOrCode);
    if (!college || !item) return { success: false, error: 'College or event not found' };

    if (!isItemAllowedForCollegeOverride(college.affl_no, item.item_id)) {
      return { success: false, error: `Event ${item.item_code || item.item_id} is not permitted for College #${college.affl_no}.` };
    }

    if (!bypassDeadline) {
      const check = this.isRegistrationOpen(college.affl_no, item.item_id);
      if (!check.canRegister) {
        return { success: false, error: check.reason || 'Registration is closed' };
      }
    }

    // Convert any student IDs or admission numbers to canonical chest numbers for this college
    // Ensure college student roster is loaded into memory, falling back to network fetch if cache is unpopulated
    let collegeStudents = this.getStudents(college.affl_no);
    if (collegeStudents.length === 0 && supabase) {
      collegeStudents = await this.fetchStudentsForCollege(college.affl_no);
    }

    const isSpecialGroup = isSpecialGroupEvent(item);
    const isInstitutional = isSpecialGroup || chestNosOrIds.some(v => v.startsWith('COL-') || v === 'COLLEGE');

    const resolvedStudents: Student[] = [];
    let chestNos: string[] = [];

    if (isInstitutional) {
      chestNos = [`COL-${college.affl_no}`];
    } else {
      for (const val of chestNosOrIds) {
        const s = findStudentByIdentifier(collegeStudents, val, college.affl_no);
        if (s) {
          resolvedStudents.push(s);
          // Prefer cic_no as primary identity for college registration RPC
          const participantKey = s.cic_no ? String(s.cic_no) : getRegistrationStudentKey(s);
          chestNos.push(participantKey);
        } else {
          console.warn(`[StudentIdentityResolver] Unable to resolve student identifier: ${val}`);
        }
      }

      const { min: minRequired, max: maxAllowed } = getItemParticipantBounds(item);

      if (chestNos.length < minRequired) {
        return {
          success: false,
          error: `Requires at least ${minRequired} valid participant(s). Resolved ${chestNos.length}.`
        };
      }

      if (chestNos.length > maxAllowed) {
        return {
          success: false,
          error: `Exceeds maximum limit of ${maxAllowed} participant(s). Resolved ${chestNos.length}.`
        };
      }
    }

    const quotaLimits = this.getMaxParticipation();
    const collegeRegs = this.getRegistrations(college.affl_no);
    const allItems = this.getItems();

    if (!isInstitutional) {
      // Validate phase eligibility & student participation quotas for this college
      for (const student of resolvedStudents) {
        const stuLabel =
          getCanonicalChestNo(student) !== '—'
            ? getCanonicalChestNo(student)
            : `CIC ${student.cic_no || 'N/A'}`;
        if (!bypassDeadline) {
          const stuCat = student.category || student.phase;
          if (!isCategoryMatching(stuCat, item.phase || item.category)) {
            return {
              success: false,
              error: `Student ${student.name || student.full_name} (${stuLabel}) [${stuCat || 'Unknown'}] is not eligible for ${item.phase || 'this'} event.`
            };
          }
          const quotaCheck = checkStudentQuota(student, item, collegeRegs, allItems, quotaLimits);
          if (!quotaCheck.allowed) {
            return {
              success: false,
              error: `Student ${student.name || student.full_name} (${stuLabel}): ${quotaCheck.reason}`
            };
          }
        }
      }
    }

    if (supabase) {
      try {
        const res = await this.postServerApi<{ success: boolean; rows?: any[]; adminOverride?: boolean; error?: string }>(
          '/api/registrations',
          {
            action: 'register',
            itemId: item.item_id,
            collegeAfflNo: college.affl_no,
            chestNos,
          }
        );
        if (!res || !res.success) {
          return { success: false, error: res?.error || 'Registration failed on server' };
        }
        const dbRows = res.rows || [];

        const regs = this.getStorage<Registration[]>('registrations', []);
        const logs = this.getStorage<RegistrationLog[]>('registration_logs', []);
        const remaining = regs.filter(r => !(Number(r.item_id) === Number(item.item_id) && Number(r.college_affl_no) === Number(college.affl_no)));

        const persistedChestNos: string[] =
          dbRows && dbRows.length > 0
            ? dbRows.map((r: any) => String(r.chest_no || '').trim()).filter(Boolean)
            : chestNos;

        if (dbRows && dbRows.length > 0) {
          const normalizedDbRows = dbRows.map((r: any) => ({
            ...r,
            college_affl_no: Number(r.college_affl_no),
            item_id: Number(r.item_id),
            cic_no: r.cic_no ? Number(r.cic_no) : undefined,
          }));
          remaining.push(...normalizedDbRows);
        }
        persistedChestNos.forEach(cNo => {
          logs.push({
            id: `log-${Date.now()}-${cNo}`,
            item_id: item.item_id,
            college_affl_no: college.affl_no,
            chest_no: cNo,
            process: 'ADD',
            timestamp: new Date().toISOString()
          });
        });

        this.setStorage('registrations', remaining);
        this.setStorage('registration_logs', logs);
        this.pruneSubmissionsForRoster(item.item_id, college.affl_no, persistedChestNos, item.point_type === 'group' || item.item_type === 'Group');
        // Refresh server-assigned numeric chest_no rows created by trigger
        await this.fetchChestNos();

        // Reflect server-applied late fine or super fine in local college cache and late_registrations store
        const kind = getEventKind(item);
        const deadlineSetting = this.getEventDeadlineSetting(kind);
        const regTimestampIso = dbRows?.[0]?.created_at || new Date().toISOString();
        const tierInfo = evaluateEventDeadlineSetting(deadlineSetting, regTimestampIso);
        const isLate = !bypassDeadline && !res.adminOverride && tierInfo.tier !== 'open' && tierInfo.tier !== 'upcoming';

        if (isLate) {
          const colList = this.getStorage<College[]>('colleges', []);
          const cIdx = colList.findIndex(c => c.affl_no === college.affl_no);
          if (cIdx >= 0) {
            colList[cIdx].fine_status = true;
            this.setStorage('colleges', colList);
          }

          const fineTier = tierInfo.tier === 'fine' ? 'fine' : 'super_fine';
          const fineAmount = tierInfo.fineAmount;
          const lateReason =
            fineTier === 'fine'
              ? `Fine Period (₹${fineAmount.toLocaleString('en-IN')}) — within fine window`
              : tierInfo.tier === 'super_fine'
                ? `Super Fine Period (₹${fineAmount.toLocaleString('en-IN')}) — super fine window`
                : `Admin Entry Past Cutoff (₹${fineAmount.toLocaleString('en-IN')})`;

          const lateRows: LateRegistration[] = persistedChestNos.map(cNo => ({
            id: `late-${Date.now()}-${cNo}`,
            item_id: item.item_id,
            college_affl_no: college.affl_no,
            chest_no: cNo,
            late_reason: lateReason,
            fine_tier: fineTier,
            fine_amount: fineAmount,
            effective_deadline: deadlineSetting.no_fine_deadline || item.reg_deadline,
            registered_at: regTimestampIso,
            created_at: regTimestampIso
          }));

          const existingLate = this.getStorage<LateRegistration[]>('late_registrations', [])
            .filter(r => !(r.item_id === item.item_id && r.college_affl_no === college.affl_no));
          this.setStorage('late_registrations', [...existingLate, ...lateRows]);
        } else {
          const existingLate = this.getStorage<LateRegistration[]>('late_registrations', [])
            .filter(r => !(r.item_id === item.item_id && r.college_affl_no === college.affl_no));
          this.setStorage('late_registrations', existingLate);
        }

        this.broadcastGlobalSync('registrations', { itemId: item.item_id, collegeAfflNo: college.affl_no });
        return { success: true };
      } catch (err: any) {
        console.error('Unexpected registration error:', err);
        return { success: false, error: err.message || 'Unexpected registration error' };
      }
    }

    // Fallback if supabase client not connected
    const regs = this.getStorage<Registration[]>('registrations', []);
    const remaining = regs.filter(r => !(r.item_id === item.item_id && r.college_affl_no === college.affl_no));
    const fallbackNowIso = new Date().toISOString();
    chestNos.forEach(cNo => {
      remaining.push({
        id: `reg-${Date.now()}-${cNo}`,
        item_id: item.item_id,
        college_affl_no: college.affl_no,
        college_id: `col-${college.affl_no}`,
        chest_no: cNo,
        created_at: fallbackNowIso
      });
    });
    this.setStorage('registrations', remaining);
    this.pruneSubmissionsForRoster(item.item_id, college.affl_no, chestNos, item.point_type === 'group' || item.item_type === 'Group');

    const kind = getEventKind(item);
    const deadlineSetting = this.getEventDeadlineSetting(kind);
    const tierFallback = evaluateEventDeadlineSetting(deadlineSetting, fallbackNowIso);
    if ((tierFallback.tier !== 'open' && tierFallback.tier !== 'upcoming') || college.fine_status || college.manual_lock_override) {
      const fineTier = tierFallback.tier === 'fine' ? 'fine' : tierFallback.tier === 'super_fine' || tierFallback.tier === 'closed' ? 'super_fine' : 'override';
      const fineAmount = tierFallback.tier === 'open' ? 0 : tierFallback.fineAmount;
      const lateReason =
        tierFallback.tier === 'fine'
          ? `Fine Period (₹${fineAmount.toLocaleString('en-IN')}) — within fine window`
          : tierFallback.tier === 'super_fine'
            ? `Super Fine Period (₹${fineAmount.toLocaleString('en-IN')}) — super fine window`
            : tierFallback.tier === 'closed'
              ? `Entry Past Cutoff (₹${fineAmount.toLocaleString('en-IN')})`
              : college.fine_status
                ? 'Late Fine Flagged on Institution'
                : 'Late Registration';

      const lateRows: LateRegistration[] = chestNos.map(cNo => ({
        id: `late-${Date.now()}-${cNo}`,
        item_id: item.item_id,
        college_affl_no: college.affl_no,
        chest_no: cNo,
        late_reason: lateReason,
        fine_tier: fineTier,
        fine_amount: fineAmount,
        effective_deadline: deadlineSetting.no_fine_deadline || item.reg_deadline,
        registered_at: fallbackNowIso,
        created_at: fallbackNowIso
      }));

      const existingLate = this.getStorage<LateRegistration[]>('late_registrations', [])
        .filter(r => !(r.item_id === item.item_id && r.college_affl_no === college.affl_no));
      this.setStorage('late_registrations', [...existingLate, ...lateRows]);
    }

    return { success: true };
  }

  public async unregisterCollegeForItem(
    collegeAfflNoOrId: number | string,
    itemIdOrCode: number | string
  ): Promise<{ success: boolean; error?: string }> {
    const college = this.getCollege(collegeAfflNoOrId);
    const item = this.getItem(itemIdOrCode);
    if (!college || !item) return { success: false, error: 'College or event not found' };

    if (!isItemAllowedForCollegeOverride(college.affl_no, item.item_id)) {
      return { success: false, error: `Event ${item.item_code || item.item_id} is not permitted for College #${college.affl_no}.` };
    }

    if (supabase) {
      try {
        await this.postServerApi('/api/registrations', {
          action: 'unregister',
          itemId: item.item_id,
          collegeAfflNo: college.affl_no,
        });
      } catch (err: any) {
        console.error('Unexpected unregister error:', err);
        return { success: false, error: err.message || 'Unexpected unregister error' };
      }
    }

    const regs = this.getStorage<Registration[]>('registrations', []);
    const remaining = regs.filter(r => !(Number(r.item_id) === Number(item.item_id) && Number(r.college_affl_no) === Number(college.affl_no)));
    this.setStorage('registrations', remaining);
    const remainingLate = this.getStorage<LateRegistration[]>('late_registrations', [])
      .filter(r => !(Number(r.item_id) === Number(item.item_id) && Number(r.college_affl_no) === Number(college.affl_no)));
    this.setStorage('late_registrations', remainingLate);

    const remainingSubs = this.getStorage<SubmissionEntry[]>('submissions', [])
      .filter(s => !(Number(s.item_id) === Number(item.item_id) && Number(s.college_affl_no) === Number(college.affl_no)));
    this.setStorage('submissions', remainingSubs);

    await this.fetchChestNos();
    this.broadcastGlobalSync('registrations', { itemId: item.item_id, collegeAfflNo: college.affl_no, action: 'unregister' });

    return { success: true };
  }

  public clearAllRegistrations(collegeAfflNoOrId?: number | string): { success: boolean; count: number } {
    const regs = this.getStorage<Registration[]>('registrations', []);
    const logs = this.getStorage<RegistrationLog[]>('registration_logs', []);
    let remaining: Registration[] = [];
    let clearedCount = 0;

    if (collegeAfflNoOrId !== undefined && collegeAfflNoOrId !== 'all') {
      const col = this.getCollege(collegeAfflNoOrId);
      const affl = col ? col.affl_no : Number(collegeAfflNoOrId);
      const toRemove = regs.filter(r => r.college_affl_no === affl);
      clearedCount = toRemove.length;
      toRemove.forEach(r => {
        logs.push({
          id: `log-${Date.now()}-${r.chest_no}`,
          item_id: r.item_id,
          college_affl_no: affl,
          chest_no: r.chest_no,
          process: 'DELETE',
          timestamp: new Date().toISOString()
        });
      });
      remaining = regs.filter(r => r.college_affl_no !== affl);
      if (supabase) {
        this.postServerApi('/api/registrations', {
          action: 'clear_all',
          collegeAfflNo: affl,
        }).catch(err => console.warn('clearAllRegistrations error:', err));
      }
      const lateList = this.getStorage<LateRegistration[]>('late_registrations', []);
      this.setStorage('late_registrations', lateList.filter(l => l.college_affl_no !== affl));
      const subList = this.getStorage<SubmissionEntry[]>('submissions', []);
      this.setStorage('submissions', subList.filter(s => Number(s.college_affl_no) !== affl));
    } else {
      clearedCount = regs.length;
      regs.forEach(r => {
        logs.push({
          id: `log-${Date.now()}-${r.chest_no}`,
          item_id: r.item_id,
          college_affl_no: r.college_affl_no,
          chest_no: r.chest_no,
          process: 'DELETE',
          timestamp: new Date().toISOString()
        });
      });
      remaining = [];
      if (supabase) {
        this.postServerApi('/api/registrations', {
          action: 'clear_all',
        }).catch(err => console.warn('clearAllRegistrations error:', err));
      }
      this.setStorage('late_registrations', []);
      this.setStorage('submissions', []);
    }

    this.setStorage('registrations', remaining);
    this.setStorage('registration_logs', logs);
    this.broadcastGlobalSync('registrations', { action: 'clear_all' });
    return { success: true, count: clearedCount };
  }

  // --- Registration Logs ---
  public getRegistrationLogs(collegeAfflNoOrId?: number | string): RegistrationLog[] {
    const logs = this.getStorage<RegistrationLog[]>('registration_logs', []);
    if (!collegeAfflNoOrId) return logs;
    const col = this.getCollege(collegeAfflNoOrId);
    return col ? logs.filter(l => l.college_affl_no === col.affl_no) : logs;
  }

  // --- System Audit Logs ---
  public getSystemAuditLogs(filters?: {
    category?: string;
    severity?: string;
    collegeAfflNo?: number;
    itemId?: number;
    search?: string;
  }): SystemAuditLog[] {
    let logs = this.getStorage<SystemAuditLog[]>('system_audit_logs', []);
    if (!filters) return logs;

    if (filters.category && filters.category !== 'ALL') {
      logs = logs.filter(l => l.category?.toUpperCase() === filters.category?.toUpperCase());
    }
    if (filters.severity && filters.severity !== 'ALL') {
      logs = logs.filter(l => l.severity?.toLowerCase() === filters.severity?.toLowerCase());
    }
    if (filters.collegeAfflNo) {
      logs = logs.filter(l => Number(l.college_affl_no) === Number(filters.collegeAfflNo));
    }
    if (filters.itemId) {
      logs = logs.filter(l => Number(l.item_id) === Number(filters.itemId));
    }
    if (filters.search) {
      const q = filters.search.toLowerCase().trim();
      logs = logs.filter(l =>
        l.description?.toLowerCase().includes(q) ||
        l.action_type?.toLowerCase().includes(q) ||
        l.actor_name?.toLowerCase().includes(q) ||
        (l.target_id && l.target_id.toLowerCase().includes(q))
      );
    }
    return logs;
  }

  private static readonly AUDIT_LOGGING_ENABLED = false;

  private static readonly AUDIT_LOG_LIST_COLUMNS =
    'id, action_type, category, severity, actor_role, actor_name, college_affl_no, item_id, target_id, description, ip_address, created_at';

  public async fetchSystemAuditLogs(limit = 200, beforeCreatedAt?: string): Promise<SystemAuditLog[]> {
    if (!FestService.AUDIT_LOGGING_ENABLED) return [];
    if (!supabase) return this.getSystemAuditLogs();
    try {
      let query = supabase
        .from('system_audit_logs')
        .select(FestService.AUDIT_LOG_LIST_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (beforeCreatedAt) {
        query = query.lt('created_at', beforeCreatedAt);
      }

      const { data, error } = await query;
      if (!error && data) {
        if (!beforeCreatedAt) {
          this.setStorage('system_audit_logs', data);
        }
        return data as SystemAuditLog[];
      }
    } catch (e) {
      console.warn('fetchSystemAuditLogs notice:', e);
    }
    return this.getSystemAuditLogs();
  }

  public async fetchSystemAuditLogDetails(id: string): Promise<Record<string, any> | null> {
    if (!FestService.AUDIT_LOGGING_ENABLED) return null;
    if (!supabase || !id) return null;
    try {
      const { data, error } = await supabase
        .from('system_audit_logs')
        .select('details')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return (data.details as Record<string, any> | null) ?? null;
      }
    } catch (e) {
      console.warn('fetchSystemAuditLogDetails notice:', e);
    }
    return null;
  }

  public async logSystemEvent(event: {
    action_type: string;
    category: string;
    severity?: 'info' | 'success' | 'warning' | 'danger';
    actor_role?: string;
    actor_name?: string;
    college_affl_no?: number | null;
    item_id?: number | null;
    target_id?: string | null;
    description: string;
    details?: Record<string, any>;
  }): Promise<{ success: boolean; error?: string }> {
    if (!FestService.AUDIT_LOGGING_ENABLED) {
      return { success: true };
    }

    const newLog: SystemAuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      action_type: event.action_type,
      category: event.category,
      severity: event.severity || 'info',
      actor_role: event.actor_role || 'admin',
      actor_name: event.actor_name || 'Admin',
      college_affl_no: event.college_affl_no || null,
      item_id: event.item_id || null,
      target_id: event.target_id || null,
      description: event.description,
      details: event.details || {},
      created_at: new Date().toISOString()
    };

    // Update in-memory storage immediately for optimistic UI
    const current = this.getStorage<SystemAuditLog[]>('system_audit_logs', []);
    this.setStorage('system_audit_logs', [newLog, ...current]);

    if (supabase) {
      try {
        await this.postServerApi('/api/admin/manage', {
          action: 'log_audit',
          log: {
            action_type: newLog.action_type,
            category: newLog.category,
            severity: newLog.severity,
            actor_role: newLog.actor_role,
            actor_name: newLog.actor_name,
            college_affl_no: newLog.college_affl_no,
            item_id: newLog.item_id,
            target_id: newLog.target_id,
            description: newLog.description,
            details: newLog.details
          },
        });
      } catch (err: any) {
        console.warn('Supabase logAudit notice:', err.message);
      }
    }
    return { success: true };
  }


  // --- Stage Controller: Code Letters & Stages ---
  public assignCodeLetter(
    itemIdOrRegId: number | string,
    collegeAfflNoOrCode: number | string,
    codeLetter?: string
  ): void {
    const regs = this.getStorage<Registration[]>('registrations', []);

    // Case 1: called with (regId, codeLetter)
    if (codeLetter === undefined && typeof collegeAfflNoOrCode === 'string') {
      const regId = itemIdOrRegId.toString();
      const letter = collegeAfflNoOrCode.trim().toUpperCase();
      const target = regs.find(r => r.id === regId);
      if (target) {
        regs.forEach(r => {
          if (r.item_id === target.item_id && r.college_affl_no === target.college_affl_no) {
            r.code_letter = letter;
          }
        });
        this.setStorage('registrations', regs);

        if (supabase) {
          this.postServerApi('/api/code-letters', {
            action: 'assign_legacy',
            itemId: target.item_id,
            collegeAfflNo: target.college_affl_no,
            codeLetter: letter,
          }).catch(err => console.warn('assignCodeLetter regId error:', err));
        }
      }
      return;
    }

    // Case 2: called with (itemId, collegeAfflNo, codeLetter)
    const itm = this.getItem(itemIdOrRegId);
    const col = this.getCollege(collegeAfflNoOrCode);
    const letter = (codeLetter || '').trim().toUpperCase();

    if (itm && col) {
      regs.forEach(r => {
        if (r.item_id === itm.item_id && r.college_affl_no === col.affl_no) {
          r.code_letter = letter;
        }
      });
      this.setStorage('registrations', regs);

      if (supabase) {
        this.postServerApi('/api/code-letters', {
          action: 'assign_legacy',
          itemId: itm.item_id,
          collegeAfflNo: col.affl_no,
          codeLetter: letter,
        }).catch(err => console.warn('assignCodeLetter legacy error:', err));
      }
    }
  }

  public getStages(): Stage[] {
    const stages = this.getStorage<Stage[]>('stages', []);
    if (stages && stages.length > 0) {
      return [...stages].sort((a, b) => a.stage_number - b.stage_number);
    }
    return [];
  }

  public getSchedules(): Schedule[] {
    const rawSchedules = this.getStorage<Schedule[]>('schedules', []);
    // Filter out any legacy client-generated fake preview schedules
    const schedules = (rawSchedules || []).filter(
      s => s && s.id && !String(s.id).startsWith('sch-default-')
    );

    if (schedules.length === 0) {
      return [];
    }

    const items = this.getItems();
    const stages = this.getStages();

    return schedules.map(s => {
      const item = items.find(i => i.item_id === s.item_id);
      const isApplicable = isStageVenueApplicable(item);
      const validStageNumber = isApplicable && s.stage_number ? s.stage_number : null;
      const matchedStage = validStageNumber ? stages.find(st => st.stage_number === validStageNumber) : undefined;
      const statusOverride = Boolean(s.status_override);
      return {
        ...s,
        status: getEffectiveScheduleStatus(s),
        status_override: statusOverride,
        stage_number: validStageNumber,
        scheduled_start: s.starting,
        stage_id: matchedStage?.id || (validStageNumber ? `stg-${validStageNumber}` : undefined),
        item,
        stage: matchedStage
      };
    });
  }

  public async updateScheduleStatus(
    itemIdOrScheduleId: number | string,
    status: StageStatus,
    options?: { statusOverride?: boolean }
  ): Promise<void> {
    const statusOverride = options?.statusOverride ?? true;
    const itm = this.getItem(itemIdOrScheduleId);
    const numItemId = itm ? Number(itm.item_id) : (!Number.isNaN(Number(itemIdOrScheduleId)) ? Number(itemIdOrScheduleId) : undefined);
    const schedules = this.getStorage<Schedule[]>('schedules', []);
    const idx = itm
      ? schedules.findIndex(s => Number(s.item_id) === Number(itm.item_id))
      : schedules.findIndex(s => s.id === itemIdOrScheduleId || (numItemId && Number(s.item_id) === numItemId));

    const nowIso = new Date().toISOString();
    let targetItemId = numItemId;
    let resolvedStatus: StageStatus = status;

    if (idx >= 0) {
      resolvedStatus = statusOverride
        ? status
        : computeAutoScheduleStatus(schedules[idx].starting, schedules[idx].ending);
      schedules[idx].status = resolvedStatus;
      schedules[idx].status_override = statusOverride;
      schedules[idx].updated_at = nowIso;
      targetItemId = schedules[idx].item_id;
      this.setStorage('schedules', schedules);
    } else if (numItemId) {
      resolvedStatus = statusOverride ? status : computeAutoScheduleStatus(nowIso, null);
      const newSch: Schedule = {
        id: `sch-${Date.now()}-${numItemId}`,
        item_id: numItemId,
        stage_number: null,
        starting: nowIso,
        status: resolvedStatus,
        status_override: statusOverride,
        updated_at: nowIso
      };
      schedules.push(newSch);
      this.setStorage('schedules', schedules);
    }

    if (supabase && targetItemId) {
      try {
        await this.postServerApi('/api/admin/manage', {
          action: 'update_schedule_status',
          itemId: targetItemId,
          status: resolvedStatus,
          status_override: statusOverride,
        });
      } catch (err: any) {
        console.warn('Supabase updateScheduleStatus notice:', err.message);
      }
    }
  }

  public async saveSchedule(data: {
    item_id: number;
    stage_number?: number | null;
    starting: string;
    ending?: string;
    status?: StageStatus;
    status_override?: boolean;
  }): Promise<{ success: boolean; schedule?: Schedule; error?: string }> {
    const numItemId = Number(data.item_id);
    const item = this.getItem(numItemId);
    const isApplicable = isStageVenueApplicable(item);
    const numStage = isApplicable && data.stage_number !== null && data.stage_number !== undefined && !Number.isNaN(Number(data.stage_number))
      ? Number(data.stage_number)
      : null;
    const statusOverride = Boolean(data.status_override);
    const statusVal = statusOverride
      ? (data.status || 'Upcoming')
      : computeAutoScheduleStatus(data.starting, data.ending || null);
    const nowIso = new Date().toISOString();

    const schedules = this.getStorage<Schedule[]>('schedules', []);
    const idx = schedules.findIndex(s => Number(s.item_id) === numItemId);

    let updatedSchedule: Schedule;
    if (idx >= 0) {
      schedules[idx] = {
        ...schedules[idx],
        stage_number: numStage,
        starting: data.starting,
        ending: data.ending || null,
        scheduled_start: data.starting,
        status: statusVal,
        status_override: statusOverride,
        updated_at: nowIso
      };
      updatedSchedule = schedules[idx];
    } else {
      updatedSchedule = {
        id: `sch-${Date.now()}-${numItemId}`,
        item_id: numItemId,
        stage_number: numStage,
        starting: data.starting,
        ending: data.ending || null,
        scheduled_start: data.starting,
        status: statusVal,
        status_override: statusOverride,
        updated_at: nowIso
      };
      schedules.push(updatedSchedule);
    }

    this.setStorage('schedules', schedules);

    if (supabase) {
      try {
        await this.postServerApi('/api/admin/manage', {
          action: 'save_schedule',
          itemId: numItemId,
          payload: {
            stage_number: numStage,
            starting: data.starting,
            ending: data.ending || null,
            status: statusVal,
            status_override: statusOverride,
          },
        });
      } catch (err: any) {
        console.warn('Supabase saveSchedule notice:', err.message);
      }
    }

    return { success: true, schedule: updatedSchedule };
  }


  public getCodeLetters(itemId?: number | string): CodeLetter[] {
    const list = this.getStorage<CodeLetter[]>('code_letters', []);
    if (itemId !== undefined && itemId !== null) {
      const itmNum = Number(itemId);
      return list.filter(cl => Number(cl.item_id) === itmNum);
    }
    return list;
  }

  private normalizeChestRows(rows: any[]): Array<{ id?: string; cic_no: number | string; chest_no: string; college_affl_no?: number | null; created_at?: string }> {
    return (rows || []).map((row: any) => ({
      ...row,
      chest_no: row?.chest_no !== undefined && row?.chest_no !== null ? String(row.chest_no).trim() : '',
    }));
  }

  public getChestNos(): any[] {
    return this.getStorage('chest_no', []);
  }

  public async fetchChestNos(): Promise<any[]> {
    if (!supabase) return this.getChestNos();
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) return this.getChestNos();
      const { data, error } = await supabase
        .from('chest_no')
        .select('*')
        .order('chest_no', { ascending: true });
      if (!error && data) {
        const normalized = this.normalizeChestRows(data);
        this.setStorage('chest_no', normalized);
        return normalized;
      }
    } catch (err) {
      console.warn('Error fetching chest_no mapping from Supabase:', err);
    }
    return this.getChestNos();
  }

  public async allocateNumericChestNumbers(
    onlyRegistered: boolean = true,
    reset: boolean = false
  ): Promise<{
    success: boolean;
    totalAssigned?: number;
    newlyAssigned?: number;
    minChestNo?: number | null;
    maxChestNo?: number | null;
    error?: string;
  }> {
    if (!supabase) {
      return { success: false, error: 'Supabase connection is required for server-side chest number allocation.' };
    }
    try {
      const res = await this.postServerApi<{
        success: boolean;
        totalAssigned?: number;
        newlyAssigned?: number;
        minChestNo?: number | null;
        maxChestNo?: number | null;
      }>('/api/students', {
        action: 'allocate_chest_numbers',
        onlyRegistered,
        reset,
      });
      await this.fetchChestNos();
      return {
        success: true,
        totalAssigned: Number(res.totalAssigned ?? 0),
        newlyAssigned: Number(res.newlyAssigned ?? 0),
        minChestNo: res.minChestNo ?? null,
        maxChestNo: res.maxChestNo ?? null,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unexpected error allocating chest numbers.' };
    }
  }

  public async fetchCodeLetters(itemId?: number | string): Promise<CodeLetter[]> {
    if (!supabase) return this.getCodeLetters(itemId);
    try {
      let query = supabase.from('code_letters').select('*');
      if (itemId !== undefined && itemId !== null) {
        query = query.eq('item_id', Number(itemId));
      }
      const { data, error } = await query;
      if (!error && data) {
        const normalized: CodeLetter[] = data.map((c: any) => ({
          ...c,
          item_id: Number(c.item_id),
          college_affl_no: Number(c.college_affl_no)
        }));
        if (itemId !== undefined && itemId !== null) {
          const numId = Number(itemId);
          const existing = this.getStorage<CodeLetter[]>('code_letters', []).filter(c => Number(c.item_id) !== numId);
          this.setStorage('code_letters', [...existing, ...normalized]);
        } else {
          this.setStorage('code_letters', normalized);
        }
        return normalized;
      }
    } catch (e) {
      console.warn('Error fetching code letters from Supabase:', e);
    }
    return this.getCodeLetters(itemId);
  }

  public async fetchEventParticipantsData(
    itemId: number | string,
    options?: { force?: boolean }
  ): Promise<{
    registrations: Registration[];
    codeLetters: CodeLetter[];
  }> {
    const numItemId = Number(itemId);
    if (!supabase) {
      return {
        registrations: this.getRegistrations().filter(r => Number(r.item_id) === numItemId),
        codeLetters: this.getCodeLetters(numItemId)
      };
    }

    const inFlight = this.inFlightEventParticipantFetches.get(numItemId);
    if (inFlight && !options?.force) {
      return inFlight;
    }

    const run = (async () => {
      try {
        const client = supabase;
        const targetItem = this.getItem(numItemId);
        const needsSubmissions = Boolean(targetItem && requiresPreFestSubmission(targetItem));

        // 1-3.5 Fetch registrations, late_registrations, code_letters, and (only if needed) submission_entries in parallel
        const [regRes, lateRes, codeRes, subRes] = await Promise.all([
          client.from('registrations').select('*').eq('item_id', numItemId),
          client.from('late_registrations').select('*').eq('item_id', numItemId).then((r: any) => r, () => ({ data: null, error: null })),
          client.from('code_letters').select('*').eq('item_id', numItemId),
          needsSubmissions
            ? client.from('submission_entries').select('*').eq('item_id', numItemId).then((r: any) => r, () => ({ data: null, error: null }))
            : Promise.resolve({ data: null, error: null }),
        ]);

        const { data: regRows, error: regErr } = regRes;
        if (regErr) {
          console.warn('Error fetching event registrations:', regErr.message);
        }

        const lateRows: any[] = (!lateRes.error && lateRes.data) ? lateRes.data : [];
        const { data: codeRows, error: codeErr } = codeRes;
        if (codeErr) {
          console.warn('Error fetching event code letters:', codeErr.message);
        }

        if (needsSubmissions && !subRes.error && subRes.data) {
          const normalizedSubs: SubmissionEntry[] = subRes.data.map((s: Record<string, any>) => ({
            id: s.id,
            college_affl_no: Number(s.college_affl_no),
            chest_no: s.chest_no,
            item_id: Number(s.item_id),
            status: (s.status || 'on_time') as SubmissionStatus,
            file_url: s.file_url || null,
            submitted_at: s.submitted_at || new Date().toISOString()
          }));
          const existingSubs = this.getStorage<SubmissionEntry[]>('submissions', []);
          const otherSubs = existingSubs.filter(s => Number(s.item_id) !== numItemId);
          this.setStorage('submissions', [...otherSubs, ...normalizedSubs]);
        }

        // 4. Reuse cached chest_no mapping if already hydrated; otherwise fetch once
        let chestMapRows: any[] = this.getStorage<any[]>('chest_no', []);
        if (chestMapRows.length === 0 || options?.force) {
          try {
            const { data: cData } = await client.from('chest_no').select('*');
            if (cData) {
              chestMapRows = this.normalizeChestRows(cData);
              this.setStorage('chest_no', chestMapRows);
            }
          } catch {
            // chest_no table optional
          }
        }

        // Collect all chest numbers from registrations
        const combinedRegs = [...(regRows || []), ...lateRows];
        const chestNos = Array.from(new Set(combinedRegs.map(r => r.chest_no).filter(Boolean)));

        // 5. Fetch ONLY missing students details for these chest numbers / cic_nos
        const existingStudents = this.getStorage<Student[]>('students', []);
        const cachedCics = new Set<number>();
        const cachedIds = new Set<string>();
        existingStudents.forEach(s => {
          if (s.cic_no != null) cachedCics.add(Number(s.cic_no));
          if (s.id) cachedIds.add(String(s.id));
        });

        let fetchedStudents: Student[] = [];
        if (chestNos.length > 0) {
          const chestSet = new Set(chestNos.map(c => String(c).trim().toUpperCase()));
          const mappedCicNos = chestMapRows
            .filter(c => chestSet.has(String(c.chest_no || '').trim().toUpperCase()) && c.cic_no != null)
            .map(c => Number(c.cic_no))
            .filter(n => Number.isFinite(n));

          const extractedCics = chestNos
            .map(cn => String(cn).trim().replace(/^(ST-|CH-)/i, ''))
            .filter(str => /^\d+$/.test(str))
            .map(str => Number(str))
            .filter(n => Number.isFinite(n));

          const missingCics = Array.from(new Set([...mappedCicNos, ...extractedCics]))
            .filter(cic => !cachedCics.has(cic));
          const missingUuids = chestNos.filter(cn => isUuid(cn) && !cachedIds.has(String(cn)));

          const studentQueries: Promise<any>[] = [];
          if (missingCics.length > 0) {
            studentQueries.push(
              client
                .from('students')
                .select('id, name, cic_no, college_affl_no, class, phase, phone, photo_url, created_at')
                .in('cic_no', missingCics)
                .then((r: any) => r, () => ({ data: null }))
            );
          }
          if (missingUuids.length > 0) {
            studentQueries.push(
              client
                .from('students')
                .select('id, name, cic_no, college_affl_no, class, phase, phone, photo_url, created_at')
                .in('id', missingUuids)
                .then((r: any) => r, () => ({ data: null }))
            );
          }

          if (studentQueries.length > 0) {
            const stuResults = await Promise.all(studentQueries);
            for (const res of stuResults) {
              if (res?.data && res.data.length > 0) {
                fetchedStudents.push(
                  ...res.data.map((s: Record<string, any>) => this.sanitizeStudentRow(s))
                );
              }
            }
          }
        }

        // Update in-memory students storage (keyed once per unique student to avoid duplicates)
        if (fetchedStudents.length > 0) {
          const studentMap = new Map<string, Student>();
          existingStudents.forEach(s => {
            const key = s.id || (s.cic_no != null ? `cic:${s.cic_no}` : s.chest_no);
            if (key) studentMap.set(String(key), s);
          });
          fetchedStudents.forEach(s => {
            const key = s.id || (s.cic_no != null ? `cic:${s.cic_no}` : s.chest_no);
            if (key) studentMap.set(String(key), s);
          });
          this.setStorage('students', Array.from(studentMap.values()));
        }

        // Format code letters
        const newCodeLetters: CodeLetter[] = (codeRows || []).map((cl: any) => ({
          id: cl.id,
          item_id: Number(cl.item_id),
          college_affl_no: Number(cl.college_affl_no),
          chest_no: cl.chest_no,
          code_letter: cl.code_letter,
          round: Number(cl.round || 1),
          created_at: cl.created_at
        }));

        // Update in-memory code_letters storage
        const storedCodeLetters = this.getStorage<CodeLetter[]>('code_letters', []);
        const otherCodeLetters = storedCodeLetters.filter(cl => Number(cl.item_id) !== numItemId);
        this.setStorage('code_letters', [...otherCodeLetters, ...newCodeLetters]);

        // Map code letters to registrations (Round 1 & Round 2)
        const codeLetterMapR1 = new Map<string, string>();
        const codeLetterMapR2 = new Map<string, string>();
        newCodeLetters.forEach(cl => {
          if (cl.chest_no && cl.code_letter) {
            if (Number(cl.round || 1) === 2) {
              codeLetterMapR2.set(cl.chest_no.trim().toUpperCase(), cl.code_letter.trim());
            } else {
              codeLetterMapR1.set(cl.chest_no.trim().toUpperCase(), cl.code_letter.trim());
            }
          }
        });

        const normalizedRegs: Registration[] = combinedRegs.map((r: any) => {
          const cleanChest = (r.chest_no || '').trim().toUpperCase();
          const activeLetter = codeLetterMapR1.get(cleanChest) || r.code_letter || null;
          const activeR2Letter = codeLetterMapR2.get(cleanChest) || r.round2_code_letter || null;
          return {
            ...r,
            id: r.id || `reg-${numItemId}-${r.chest_no}`,
            item_id: numItemId,
            college_affl_no: Number(r.college_affl_no),
            chest_no: r.chest_no,
            code_letter: activeLetter,
            round2_code_letter: activeR2Letter
          };
        });

        // Update in-memory registrations storage
        const existingRegs = this.getStorage<Registration[]>('registrations', []);
        const otherItemRegs = existingRegs.filter(r => Number(r.item_id) !== numItemId);
        this.setStorage('registrations', [...otherItemRegs, ...normalizedRegs]);

        return {
          registrations: normalizedRegs,
          codeLetters: newCodeLetters
        };
      } catch (err) {
        console.error('Failed to fetch event participants data:', err);
        return {
          registrations: this.getRegistrations().filter(r => Number(r.item_id) === numItemId),
          codeLetters: this.getCodeLetters(numItemId)
        };
      } finally {
        this.inFlightEventParticipantFetches.delete(numItemId);
      }
    })();

    this.inFlightEventParticipantFetches.set(numItemId, run);
    return run;
  }

  private getLetterForIndex(idx: number): string {
    if (idx < 26) return String.fromCharCode(65 + idx);
    const first = String.fromCharCode(65 + Math.floor(idx / 26) - 1);
    const second = String.fromCharCode(65 + (idx % 26));
    return `${first}${second}`;
  }

  /**
   * Assigns a single random code letter to a participant for an item.
   * Pulls an unused letter from the available pool (starting from 'A' up to total registrations count).
   * Inserts into code_letters table and updates registrations.code_letter.
   * One-time allocation: strictly prevents re-rolls or duplicate assignments.
   */
  public async assignRandomCodeLetter(
    itemId: number,
    collegeAfflNo: number,
    chestNo: string,
    round: 1 | 2 = 1,
    chosenLetter?: string,
    isManualOverride?: boolean
  ): Promise<{ success: boolean; codeLetter?: string; error?: string }> {
    const numItemId = Number(itemId);
    const numAffl = Number(collegeAfflNo);
    const cleanChestNo = chestNo.trim().toUpperCase();

    const cleanChosen = chosenLetter ? chosenLetter.trim().toUpperCase() : '';
    const isManual = isManualOverride !== undefined ? isManualOverride : Boolean(cleanChosen);

    // 0. Check if this participant already has a code letter assigned for this round (One-time only rule unless manual edit)
    const existingCodeLetters = this.getStorage<CodeLetter[]>('code_letters', []);
    const alreadyAssigned = !isManual
      ? existingCodeLetters.find(
          cl =>
            Number(cl.item_id) === numItemId &&
            Number(cl.round || 1) === round &&
            (cl.chest_no || '').trim().toUpperCase() === cleanChestNo
        )
      : undefined;
    if (alreadyAssigned && alreadyAssigned.code_letter) {
      return { success: true, codeLetter: alreadyAssigned.code_letter };
    }

    const regs = this.getStorage<Registration[]>('registrations', []);
    const itemRegs = regs.filter(r => Number(r.item_id) === numItemId);

    if (itemRegs.length === 0) {
      return { success: false, error: 'No participants registered for this event.' };
    }

    const scopedRegs = round === 2
      ? itemRegs.filter(r => Boolean(r.round2_qualified))
      : itemRegs.filter(r => !r.round2_qualified);
    const targetReg = scopedRegs.find(r => (r.chest_no || '').trim().toUpperCase() === cleanChestNo);
    const attStatus = round === 2 ? targetReg?.round2_attendance_status : targetReg?.attendance_status;

    if (round === 2 && !targetReg) {
      return { success: false, error: 'Participant is not marked as qualified for Round 2.' };
    }
    if (targetReg && attStatus !== 'present') {
      return {
        success: false,
        error: `Only Round ${round} Present students can be allotted a code letter. Mark attendance as Present first.`,
      };
    }

    const itemMeta = this.getItem(numItemId);
    const isGroupEvent = itemMeta?.point_type === 'group' || itemMeta?.item_type === 'Group';
    const isScreening = Boolean(itemMeta?.is_screening);
    const poolRegs = isScreening && round === 1
      ? scopedRegs.filter(r => String(r.screening_status || '').trim().toLowerCase() === 'qualified')
      : scopedRegs;
    const uniqueKeys = new Set<string>();
    poolRegs.forEach(r => {
      const key = isGroupEvent && r.college_affl_no != null
        ? `col-${r.college_affl_no}`
        : ((r.chest_no || '').trim().toUpperCase() || `col-${r.college_affl_no}`);
      uniqueKeys.add(key);
    });

    // Minimum 8 letters (A-H), incrementing when participants/colleges exceed 8
    const poolSize = Math.max(8, uniqueKeys.size);
    const alphabetPool: string[] = [];
    for (let i = 0; i < poolSize; i++) {
      alphabetPool.push(this.getLetterForIndex(i));
    }

    // Find code letters currently assigned to other participants of this item & round
    const usedLetters = new Set<string>();
    scopedRegs.forEach(r => {
      const isOther = (r.chest_no || '').trim().toUpperCase() !== cleanChestNo;
      const rCode = round === 2 ? r.round2_code_letter : r.code_letter;
      if (isOther && rCode) {
        usedLetters.add(rCode.trim().toUpperCase());
      }
    });
    existingCodeLetters.forEach(cl => {
      const isOther = (cl.chest_no || '').trim().toUpperCase() !== cleanChestNo;
      if (Number(cl.item_id) === numItemId && Number(cl.round || 1) === round && isOther && cl.code_letter) {
        usedLetters.add(cl.code_letter.trim().toUpperCase());
      }
    });

    // Pick an available letter from the pool
    let available = alphabetPool.filter(l => !usedLetters.has(l));
    if (available.length === 0) {
      available = [this.getLetterForIndex(alphabetPool.length)];
    }

    const getCryptoRandomIndex = (max: number): number => {
      if (max <= 1) return 0;
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        return arr[0] % max;
      }
      return Math.floor(Math.random() * max);
    };

    if (isManual) {
      if (!/^[A-Z]{1,3}$/.test(cleanChosen)) {
        return { success: false, error: 'Code letter must be 1 to 3 letters (A-Z).' };
      }
      if (usedLetters.has(cleanChosen)) {
        return { success: false, error: `Code letter "${cleanChosen}" is already assigned to another participant.` };
      }
    }

    let assignedLetter = cleanChosen
      ? cleanChosen
      : available[getCryptoRandomIndex(available.length)];

    // 1. Persist to Supabase via server API first (server enforces uniqueness & locks slot)
    if (supabase) {
      try {
        const res: any = await this.postServerApi('/api/code-letters', {
          action: 'assign',
          itemId: numItemId,
          collegeAfflNo: numAffl,
          chestNo: cleanChestNo,
          codeLetter: cleanChosen || 'AUTO',
          manual: isManual,
          round,
        });
        if (res?.codeLetter) {
          assignedLetter = String(res.codeLetter).trim().toUpperCase();
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to persist code letter to database.' };
      }
    }

    // 2. Update in-memory registrations
    regs.forEach(r => {
      if (Number(r.item_id) === numItemId && (r.chest_no || '').trim().toUpperCase() === cleanChestNo) {
        if (round === 2) {
          r.round2_code_letter = assignedLetter;
        } else {
          r.code_letter = assignedLetter;
        }
      }
    });
    this.setStorage('registrations', regs);

    // 3. Update in-memory code_letters
    const remainingCodeLetters = existingCodeLetters.filter(
      cl => !(Number(cl.item_id) === numItemId && Number(cl.round || 1) === round && (cl.chest_no || '').trim().toUpperCase() === cleanChestNo)
    );
    const newEntry: CodeLetter = {
      id: `cl-${Date.now()}-${round}-${cleanChestNo}`,
      item_id: numItemId,
      college_affl_no: numAffl,
      chest_no: cleanChestNo,
      code_letter: assignedLetter,
      round
    };
    remainingCodeLetters.push(newEntry);
    this.setStorage('code_letters', remainingCodeLetters);

    return { success: true, codeLetter: assignedLetter };
  }

  /**
   * Randomizes all participants for an event in one click, assigning A, B, C... without duplicate letters.
   */
  public async randomizeAllCodeLetters(
    itemId: number
  ): Promise<{ success: boolean; assignments: Record<string, string>; error?: string }> {
    const numItemId = Number(itemId);
    const regs = this.getStorage<Registration[]>('registrations', []);
    const itemRegs = regs.filter(r => Number(r.item_id) === numItemId);

    if (itemRegs.length === 0) {
      return { success: false, assignments: {}, error: 'No participants registered for this event.' };
    }

    // Pool of letters A..N
    const pool: string[] = [];
    for (let i = 0; i < itemRegs.length; i++) {
      pool.push(this.getLetterForIndex(i));
    }

    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const assignments: Record<string, string> = {};
    const codeLetterInserts: any[] = [];

    itemRegs.forEach((r, idx) => {
      const assignedLetter = pool[idx];
      const cleanChestNo = (r.chest_no || '').trim().toUpperCase();
      r.code_letter = assignedLetter;
      assignments[cleanChestNo] = assignedLetter;

      codeLetterInserts.push({
        item_id: numItemId,
        college_affl_no: Number(r.college_affl_no),
        chest_no: cleanChestNo,
        code_letter: assignedLetter
      });
    });

    this.setStorage('registrations', regs);

    // Update in-memory code_letters
    const codeLetters = this.getStorage<CodeLetter[]>('code_letters', []);
    const otherCodeLetters = codeLetters.filter(cl => Number(cl.item_id) !== numItemId);
    this.setStorage('code_letters', [...otherCodeLetters, ...codeLetterInserts]);

    if (supabase) {
      try {
        await this.postServerApi('/api/code-letters', {
          action: 'randomize_all',
          itemId: numItemId,
          entries: codeLetterInserts,
        });
      } catch (err: any) {
        console.warn('Supabase randomizeAllCodeLetters persistence notice:', err.message);
      }
    }

    return { success: true, assignments };
  }

  public async updateRegistrationAttendance(
    itemId: number,
    chestNo: string,
    attendanceStatus: AttendanceStatus,
    round: 1 | 2 = 1
  ): Promise<{ success: boolean; attendance_marked_at?: string | null; error?: string }> {
    const numItemId = Number(itemId);
    const cleanChestNo = chestNo.trim().toUpperCase();
    let markedAt: string | null = attendanceStatus === 'pending' ? null : new Date().toISOString();

    if (supabase) {
      try {
        const res: any = await this.postServerApi('/api/registrations', {
          action: 'update_attendance',
          itemId: numItemId,
          chestNo: cleanChestNo,
          attendanceStatus,
          round,
        });
        if (res?.attendance_marked_at !== undefined) {
          markedAt = res.attendance_marked_at;
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to update attendance.' };
      }
    }

    const regs = this.getStorage<Registration[]>('registrations', []);
    regs.forEach(r => {
      if (Number(r.item_id) === numItemId && (r.chest_no || '').trim().toUpperCase() === cleanChestNo) {
        if (round === 2) {
          r.round2_attendance_status = attendanceStatus;
          r.round2_attendance_marked_at = markedAt;
        } else {
          r.attendance_status = attendanceStatus;
          r.attendance_marked_at = markedAt;
        }
      }
    });
    this.setStorage('registrations', regs);

    return { success: true, attendance_marked_at: markedAt };
  }

  public async bulkUpdateRegistrationAttendance(
    itemId: number,
    chestNos: string[],
    attendanceStatus: AttendanceStatus,
    round: 1 | 2 = 1
  ): Promise<{ success: boolean; attendance_marked_at?: string | null; error?: string }> {
    const numItemId = Number(itemId);
    const cleanChestNos = Array.from(
      new Set(chestNos.map(c => c.trim().toUpperCase()).filter(Boolean))
    );
    if (cleanChestNos.length === 0) {
      return { success: true, attendance_marked_at: null };
    }

    let markedAt: string | null = attendanceStatus === 'pending' ? null : new Date().toISOString();

    if (supabase) {
      try {
        const res: any = await this.postServerApi('/api/registrations', {
          action: 'bulk_update_attendance',
          itemId: numItemId,
          chestNos: cleanChestNos,
          attendanceStatus,
          round,
        });
        if (res?.attendance_marked_at !== undefined) {
          markedAt = res.attendance_marked_at;
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to update attendance in bulk.' };
      }
    }

    const chestSet = new Set(cleanChestNos);
    const regs = this.getStorage<Registration[]>('registrations', []);
    regs.forEach(r => {
      if (Number(r.item_id) === numItemId && chestSet.has((r.chest_no || '').trim().toUpperCase())) {
        if (round === 2) {
          r.round2_attendance_status = attendanceStatus;
          r.round2_attendance_marked_at = markedAt;
        } else {
          r.attendance_status = attendanceStatus;
          r.attendance_marked_at = markedAt;
        }
      }
    });
    this.setStorage('registrations', regs);

    return { success: true, attendance_marked_at: markedAt };
  }

  public async updateRound2Qualified(
    itemId: number,
    chestNos: string[],
    qualified: boolean
  ): Promise<{ success: boolean; error?: string }> {
    const numItemId = Number(itemId);
    const cleanChestNos = Array.from(
      new Set(chestNos.map(c => c.trim().toUpperCase()).filter(Boolean))
    );
    if (cleanChestNos.length === 0) return { success: true };

    if (supabase) {
      try {
        await this.postServerApi('/api/registrations', {
          action: 'update_round2_qualified',
          itemId: numItemId,
          chestNos: cleanChestNos,
          qualified,
        });
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to update Round 2 qualification.' };
      }
    }

    const chestSet = new Set(cleanChestNos);
    const regs = this.getStorage<Registration[]>('registrations', []);
    regs.forEach(r => {
      if (Number(r.item_id) === numItemId && chestSet.has((r.chest_no || '').trim().toUpperCase())) {
        r.round2_qualified = qualified;
      }
    });
    this.setStorage('registrations', regs);

    return { success: true };
  }

  public async swapDebateGroups(
    itemId: number,
    toGroupB: string,
    toGroupA: string
  ): Promise<{ success: boolean; error?: string }> {
    const numItemId = Number(itemId);
    const cleanB = toGroupB.trim().toUpperCase();
    const cleanA = toGroupA.trim().toUpperCase();
    if (!cleanB || !cleanA || cleanB === cleanA) {
      return { success: false, error: 'Select one participant from each group to swap.' };
    }

    if (supabase) {
      try {
        await this.postServerApi('/api/registrations', {
          action: 'swap_debate_groups',
          itemId: numItemId,
          toGroupB: cleanB,
          toGroupA: cleanA,
        });
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to swap participants between groups.' };
      }
    }

    const regs = this.getStorage<Registration[]>('registrations', []);
    regs.forEach(r => {
      if (Number(r.item_id) !== numItemId) return;
      const ch = (r.chest_no || '').trim().toUpperCase();
      if (ch === cleanB) r.round2_qualified = true;
      if (ch === cleanA) r.round2_qualified = false;
    });
    this.setStorage('registrations', regs);

    return { success: true };
  }

  public async removeCodeLetter(
    itemId: number,
    chestNo: string,
    round: 1 | 2 = 1
  ): Promise<{ success: boolean; error?: string }> {
    const numItemId = Number(itemId);
    const cleanChestNo = chestNo.trim().toUpperCase();

    if (supabase) {
      try {
        await this.postServerApi('/api/code-letters', {
          action: 'remove',
          itemId: numItemId,
          chestNo: cleanChestNo,
          round,
        });
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to reset code letter in database.' };
      }
    }

    const regs = this.getStorage<Registration[]>('registrations', []);
    regs.forEach(r => {
      if (Number(r.item_id) === numItemId && (r.chest_no || '').trim().toUpperCase() === cleanChestNo) {
        if (round === 2) {
          r.round2_code_letter = null;
        } else {
          r.code_letter = null as any;
        }
      }
    });
    this.setStorage('registrations', regs);

    const codeLetters = this.getStorage<CodeLetter[]>('code_letters', []);
    this.setStorage('code_letters', codeLetters.filter(
      cl => !(Number(cl.item_id) === numItemId && Number(cl.round || 1) === round && (cl.chest_no || '').trim().toUpperCase() === cleanChestNo)
    ));

    return { success: true };
  }

  // --- Points Matrix & Auto Calculation ---
  public getPointsMatrix(): any[] {
    return this.getStorage<any[]>('points_matrix', []);
  }

  public async fetchPointsMatrix(): Promise<any[]> {
    if (!supabase) return this.getPointsMatrix();
    try {
      const { data, error } = await supabase.from('points_matrix').select('*');
      if (!error && data) {
        this.setStorage('points_matrix', data);
        return data;
      }
    } catch (e) {
      console.warn('Error fetching points matrix:', e);
    }
    return this.getPointsMatrix();
  }

  public calculatePoints(
    phase?: string,
    category?: string,
    grade?: string,
    rank?: number | null,
    tabulation?: boolean,
    isGroup?: boolean,
    itemMeta?: {
      item_id?: number | string | null;
      id?: number | string | null;
      name_eng?: string | null;
      name?: string | null;
      item_code?: string | null;
      code?: string | null;
    } | null
  ): number {
    const normGrade = (grade || '').trim().toUpperCase();

    // WSFWF_26_022: Campaign Setting (SE090) uses grade-only points: A=30, B=20, C=10
    if (isCampaignSettingEvent(itemMeta)) {
      if (normGrade === 'A') return 30;
      if (normGrade === 'B') return 20;
      if (normGrade === 'C') return 10;
      return 0;
    }

    const rawCat = (category || '').trim().toUpperCase();
    if (tabulation === false || rawCat === 'D') {
      return 0;
    }

    const matrix = this.getStorage<any[]>('points_matrix', []);
    const numRank = rank ? Number(rank) : null;

    // Check user-configured custom matrix override if any
    if (matrix && matrix.length > 0) {
      const targetPhaseKey = phase ? normalizeCategoryKey(phase) : '';
      const phaseMatches = (matrixPhase?: string | null) => {
        if (!targetPhaseKey || !matrixPhase) return true;
        return normalizeCategoryKey(matrixPhase) === targetPhaseKey;
      };

      const exactMatch = matrix.find(m => {
        const matchPhase = phaseMatches(m.phase);
        const matchCat = !category || !m.category || m.category.toUpperCase() === rawCat;
        const matchRank = numRank ? Number(m.rank) === numRank : (!m.rank || m.rank === 0);
        const matchGrade = normGrade ? (m.grade || '').toUpperCase() === normGrade : (!m.grade);
        return matchPhase && matchCat && matchRank && matchGrade;
      });
      if (exactMatch && exactMatch.points !== undefined) {
        return Number(exactMatch.points);
      }
    }

    // --- Official Wafy Arts Fest Point Calculation Engine ---
    // Rule 8: Event Category Place Points:
    //   Category A: 1st=12, 2nd=8, 3rd=4
    //   Category B: 1st=10, 2nd=6, 3rd=3
    //   Category C: 1st=20, 2nd=15, 3rd=10
    //   Category D: 0 points (special award only)
    let rankPts = 0;
    const catUpper = rawCat === 'A' || rawCat === 'C' ? rawCat : 'B'; // default to B

    if (numRank === 1) {
      rankPts = catUpper === 'C' ? 20 : catUpper === 'A' ? 12 : 10;
    } else if (numRank === 2) {
      rankPts = catUpper === 'C' ? 15 : catUpper === 'A' ? 8 : 6;
    } else if (numRank === 3) {
      rankPts = catUpper === 'C' ? 10 : catUpper === 'A' ? 4 : 3;
    }

    // Rule 10: Grade Points:
    //   A+ = 7, A = 5, B = 3, C = 1
    let gradePts = 0;
    if (normGrade === 'A+') gradePts = 7;
    else if (normGrade === 'A') gradePts = 5;
    else if (normGrade === 'B') gradePts = 3;
    else if (normGrade === 'C') gradePts = 1;

    // Rule 11: In group events, personal points do not credit to individual tallies (handled caller-side if needed)
    // Rule 12: Grade only receives grade points.
    // Cumulative Points Rule: Place Points + Grade Points
    return rankPts + gradePts;
  }

  // --- Public Snapshot Results Hydration (includes resolved student_name for public/student portal) ---
  public async fetchPublicSnapshotResults(): Promise<boolean> {
    if (!this.isClient) return false;
    return this.dedupeInFlight('public-snapshot-results', async () => {
      try {
        const res = await fetch('/api/public-snapshot');
        if (!res.ok) return false;
        const snap = await res.json();
        if (Array.isArray(snap.results)) {
          this.setStorage('results', snap.results);
          return true;
        }
      } catch { }
      return false;
    });
  }

  // --- Live Results Fetch & Deduplication ---
  public async fetchResults(itemId?: number | string, force = false): Promise<Result[]> {
    if (!supabase) return this.getResults();
    const client = supabase;
    return this.dedupeInFlight(`results:${itemId ?? 'all'}`, async () => {
      try {
        const data: any[] = [];
        let error: any = null;
        let from = 0;
        const pageSize = 1000;
        while (true) {
          let query = client
            .from('results')
            .select('*')
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);
          if (itemId !== undefined && itemId !== null) {
            query = query.eq('item_id', Number(itemId));
          }
          const { data: page, error: pageErr } = await query;
          if (pageErr) {
            error = pageErr;
            break;
          }
          if (!page || page.length === 0) break;
          data.push(...page);
          if (page.length < pageSize) break;
          from += pageSize;
        }
        if (!error) {
          const normalized = data.map((r: any) => ({
            ...r,
            item_id: Number(r.item_id),
            college_affl_no: r.college_affl_no ? Number(r.college_affl_no) : null,
            mark_percentage: r.mark_percentage !== null ? Number(r.mark_percentage) : null,
            rank: r.rank !== null ? Number(r.rank) : null,
            points: r.points !== null ? Number(r.points) : 0,
            published: Boolean(r.published)
          }));

          // Deduplicate rows for the same participant/event
          const dedupedMap = new Map<string, Result>();
          for (const res of normalized) {
            const cleanChest = (res.chest_no || '').trim().toUpperCase();
            const cleanCode = (res.code_letter || '').trim().toUpperCase();
            const key = cleanChest ? `${res.item_id}:chest:${cleanChest}` : `${res.item_id}:code:${cleanCode}`;
            dedupedMap.set(key, res);
          }
          const clean = Array.from(dedupedMap.values());

          if (itemId !== undefined && itemId !== null) {
            const numId = Number(itemId);
            const existing = this.getStorage<Result[]>('results', []).filter(r => Number(r.item_id) !== numId);
            this.setStorage('results', [...existing, ...clean]);
          } else {
            this.setStorage('results', clean);
          }
          return this.getResults();
        }
      } catch (e) {
        console.warn('Error fetching results:', e);
      }
      return this.getResults();
    }, force);
  }

  // --- Result Entry & Scoring ---
  public getResults(): Result[] {
    const rawResults = this.getStorage<Result[]>('results', []);
    const items = this.getItems();
    const colleges = this.getColleges();
    const students = this.getStudents();
    const registrations = this.getRegistrations();

    // Deduplicate by item_id and chest_no / code_letter to prevent any repeated data
    const dedupedMap = new Map<string, Result>();
    for (const res of rawResults) {
      const cleanChest = (res.chest_no || '').trim().toUpperCase();
      const cleanCode = (res.code_letter || '').trim().toUpperCase();
      const key = cleanChest ? `${res.item_id}:chest:${cleanChest}` : `${res.item_id}:code:${cleanCode}`;
      dedupedMap.set(key, res);
    }
    const cleanResults = Array.from(dedupedMap.values());

    return cleanResults.map(res => {
      const itm = items.find(i => Number(i.item_id) === Number(res.item_id));
      const col = colleges.find(c => Number(c.affl_no) === Number(res.college_affl_no));
      const stu = findStudentByIdentifier(students, res.chest_no, res.college_affl_no || undefined);
      const resolvedChest = stu ? getCanonicalChestNo(stu) : '';
      const chestNo = resolvedChest && resolvedChest !== '—' ? resolvedChest : res.chest_no;
      const itemResults = cleanResults.filter(r => Number(r.item_id) === Number(res.item_id));
      const first = itemResults.find(r => Number(r.rank) === 1);
      const second = itemResults.find(r => Number(r.rank) === 2);
      const third = itemResults.find(r => Number(r.rank) === 3);

      return {
        ...res,
        chest_no: chestNo,
        item: itm,
        college: col,
        student: stu,
        first_reg: first ? registrations.find(r => Number(r.item_id) === Number(res.item_id) && Number(r.college_affl_no) === Number(first.college_affl_no)) : null,
        second_reg: second ? registrations.find(r => Number(r.item_id) === Number(res.item_id) && Number(r.college_affl_no) === Number(second.college_affl_no)) : null,
        third_reg: third ? registrations.find(r => Number(r.item_id) === Number(res.item_id) && Number(r.college_affl_no) === Number(third.college_affl_no)) : null,
        scores_breakdown: itemResults.map(r => ({
          code_letter: r.code_letter || '',
          criteria_a: Math.round((Number(r.mark_percentage) || 75) * 0.4),
          criteria_b: Math.round((Number(r.mark_percentage) || 75) * 0.4),
          criteria_c: Math.round((Number(r.mark_percentage) || 75) * 0.2),
          total: Number(r.mark_percentage) || 75
        }))
      };
    });
  }

  /**
   * Returns aggregated distinct results by event (one summary row per event that has results entered).
   * This ensures published results registry never repeats rows!
   */
  public getAggregatedEventResults(): Array<{
    item_id: number;
    item: Item | undefined;
    results: Result[];
    first: Result | undefined;
    second: Result | undefined;
    third: Result | undefined;
    is_published: boolean;
    total_scored: number;
  }> {
    const allResults = this.getResults();
    const items = this.getItems();
    const itemMap = new Map<number, Result[]>();

    for (const r of allResults) {
      const numId = Number(r.item_id);
      const list = itemMap.get(numId) || [];
      list.push(r);
      itemMap.set(numId, list);
    }

    const aggregated: any[] = [];
    itemMap.forEach((resList, itmId) => {
      const itm = items.find(i => Number(i.item_id) === itmId);
      const sorted = [...resList].sort((a, b) => {
        if (a.rank && b.rank) return Number(a.rank) - Number(b.rank);
        return (Number(b.mark_percentage) || 0) - (Number(a.mark_percentage) || 0);
      });
      const first = sorted.find(r => Number(r.rank) === 1);
      const second = sorted.find(r => Number(r.rank) === 2);
      const third = sorted.find(r => Number(r.rank) === 3);
      const isPublished = sorted.some(r => Boolean(r.published));

      aggregated.push({
        item_id: itmId,
        item: itm,
        results: sorted,
        first,
        second,
        third,
        is_published: isPublished,
        total_scored: sorted.length
      });
    });

    return aggregated.sort((a, b) => (a.item?.item_code || '').localeCompare(b.item?.item_code || ''));
  }

  public async submitResultEntry(
    itemIdOrCode: number | string,
    scores: Array<{
      code_letter?: string;
      college_affl_no?: number;
      chest_no?: string;
      mark_percentage?: number;
      total?: number;
      grade?: string;
      rank?: number | null;
      points?: number;
      published?: boolean;
    }>,
    publishOnSubmit: boolean = false
  ): Promise<{ success: boolean; error?: string }> {
    const itm = this.getItem(itemIdOrCode);
    const itemId = itm ? itm.item_id : Number(itemIdOrCode);
    const numItemId = Number(itemId);

    // 1. Resolve student and college details from code_letters / registrations (including late_registrations)
    const codeLetters = this.getCodeLetters(numItemId);
    const regs = [
      ...this.getRegistrations(),
      ...this.getLateRegistrations(),
    ].filter(r => Number(r.item_id) === numItemId);

    const sorted = [...scores].sort((a, b) => {
      if (a.rank && b.rank) return a.rank - b.rank;
      return (b.mark_percentage || b.total || 0) - (a.mark_percentage || a.total || 0);
    });

    // Clean deduplicated entries
    const newResults: Result[] = [];
    const seenEntries = new Set<string>();

    for (let index = 0; index < sorted.length; index++) {
      const s = sorted[index];
      const cleanCode = (s.code_letter || '').trim().toUpperCase();
      const rawChest = (s.chest_no || '').trim().toUpperCase();

      const dedupeKey = cleanCode ? `code:${cleanCode}` : (rawChest ? `chest:${rawChest}` : `idx:${index}`);
      if (seenEntries.has(dedupeKey)) continue;
      seenEntries.add(dedupeKey);

      // Match registration or code_letter entry
      const matchingCodeLetter = cleanCode ? codeLetters.find(cl => (cl.code_letter || '').trim().toUpperCase() === cleanCode) : undefined;
      const matchingReg = regs.find(r => {
        const rCode = ((r as Registration).code_letter || '').trim().toUpperCase();
        if (cleanCode && rCode && rCode === cleanCode) return true;
        if (matchingCodeLetter && (r.chest_no || '').trim().toUpperCase() === (matchingCodeLetter.chest_no || '').trim().toUpperCase()) return true;
        if (rawChest && (r.chest_no || '').trim().toUpperCase() === rawChest) return true;
        return false;
      });

      const cleanChest = rawChest || matchingCodeLetter?.chest_no || matchingReg?.chest_no || null;
      let afflNo = s.college_affl_no || matchingCodeLetter?.college_affl_no || matchingReg?.college_affl_no || null;
      if (!afflNo && cleanChest) {
        const stu = findStudentByIdentifier(this.getStudents(), cleanChest);
        if (stu && stu.college_affl_no) {
          afflNo = Number(stu.college_affl_no);
        }
      }

      const marks = s.mark_percentage !== undefined ? s.mark_percentage : (s.total !== undefined ? s.total : 75);
      const calculatedGrade = s.grade || (marks >= 90 ? 'A+' : marks >= 80 ? 'A' : marks >= 70 ? 'B' : 'C');
      const calculatedRank = s.rank !== undefined ? s.rank : (index < 3 ? index + 1 : null);
      const calculatedPoints = isNonTabulationEvent(itm)
        ? 0
        : (s.points !== undefined ? s.points : this.calculatePoints(itm?.phase, itm?.category, calculatedGrade, calculatedRank, itm?.tabulation, undefined, itm));

      newResults.push({
        id: `res-${numItemId}-${cleanCode || cleanChest || index}`,
        item_id: numItemId,
        code_letter: cleanCode || null,
        college_affl_no: afflNo,
        chest_no: cleanChest,
        mark_percentage: marks,
        grade: calculatedGrade,
        rank: calculatedRank as any,
        points: calculatedPoints,
        published: s.published !== undefined ? Boolean(s.published) : publishOnSubmit,
        best_in_fest: calculatedRank === 1 && marks >= 95,
        created_at: new Date().toISOString()
      });
    }

    // 2. Persist to Supabase via server API
    if (supabase) {
      try {
        const dbPayloads = newResults.map(r => ({
          item_id: numItemId,
          code_letter: r.code_letter || null,
          college_affl_no: r.college_affl_no,
          chest_no: r.chest_no,
          mark_percentage: r.mark_percentage,
          grade: r.grade,
          rank: r.rank,
          points: r.points,
          published: r.published !== undefined ? r.published : publishOnSubmit,
          best_in_fest: r.best_in_fest || false
        }));

        await this.postServerApi('/api/results', {
          action: 'submit',
          itemId: numItemId,
          results: dbPayloads,
          publish: publishOnSubmit,
        });
      } catch (err: any) {
        console.error('Supabase results sync error:', err.message);
        return { success: false, error: err.message };
      }
    }

    // 3. Invalidate results fetch cache & update in-memory storage
    this.entityLastFetched.delete('results:all');
    this.entityLastFetched.delete(`results:${numItemId}`);
    const existingResults = this.getStorage<Result[]>('results', []);
    const otherResults = existingResults.filter(r => Number(r.item_id) !== numItemId);
    const merged = [...otherResults, ...newResults];
    this.setStorage('results', merged);
    this.broadcastGlobalSync('results', { itemId: numItemId });

    return { success: true };
  }

  public async publishResult(itemIdOrCode: number | string, publish: boolean = true): Promise<boolean> {
    const itm = this.getItem(itemIdOrCode);
    const itemId = itm ? itm.item_id : Number(itemIdOrCode);
    const numItemId = Number(itemId);
    if (!numItemId || isNaN(numItemId)) return false;

    if (supabase) {
      try {
        await this.postServerApi('/api/results', {
          action: 'publish',
          itemId: numItemId,
          publish,
        });
      } catch (err: any) {
        console.error('Supabase publishResult error:', err.message);
        return false;
      }
    }

    this.entityLastFetched.delete('results:all');
    this.entityLastFetched.delete(`results:${numItemId}`);
    const results = this.getStorage<Result[]>('results', []);
    results.forEach(r => {
      if (Number(r.item_id) === numItemId) {
        r.published = publish;
      }
    });
    this.setStorage('results', results);
    this.broadcastGlobalSync('results', { itemId: numItemId, publish });
    return true;
  }

  // --- Appeals ---
  public getAppeals(collegeAfflNoOrId?: number | string): Appeal[] {
    const appeals = this.getStorage<Appeal[]>('appeals', []);
    const items = this.getItems();
    const colleges = this.getColleges();
    const students = this.getStudents();

    const enriched = appeals.map(a => {
      const itm = items.find(i => Number(i.item_id) === Number(a.item_id)) || a.item;
      const student = a.student
        || (a.chest_no
          ? findStudentByIdentifier(students, a.chest_no, a.college_affl_no || undefined) || null
          : null);

      const col = (a.college_affl_no && colleges.find(c => c.affl_no === Number(a.college_affl_no)))
        || a.college
        || (student && colleges.find(c => c.affl_no === student.college_affl_no))
        || colleges.find(c => c.team_manager_phone === a.mobile_number || c.staff_coordinator_phone === a.mobile_number)
        || (collegeAfflNoOrId ? colleges.find(c => c.affl_no === (this.getCollege(collegeAfflNoOrId)?.affl_no)) : null)
        || colleges[0];

      const canonicalChest = student ? getCanonicalChestNo(student) : '—';
      const resolvedChest = a.chest_no || (canonicalChest !== '—' ? canonicalChest : null);

      return {
        ...a,
        college_affl_no: a.college_affl_no ? Number(a.college_affl_no) : col?.affl_no,
        chest_no: resolvedChest,
        participant_name: a.participant_name || student?.full_name || student?.name || null,
        reason: a.reason_for_appeal || a.reason,
        status: a.current_status || a.status,
        item: itm,
        college: col,
        student
      };
    });

    if (!collegeAfflNoOrId) return enriched;
    const col = this.getCollege(collegeAfflNoOrId);
    return col ? enriched.filter(a => a.college?.affl_no === col.affl_no || a.college_affl_no === col.affl_no) : enriched;
  }

  /**
   * Minimal-egress fetch for the Admin Appeals tab.
   * Fetches only the `appeals` rows and the exact referenced events, colleges, and students
   * from `/api/admin/appeals`, avoiding full-table syncs on the Supabase free tier.
   */
  public async fetchAdminAppeals(force = false): Promise<Appeal[]> {
    return this.dedupeInFlight('admin-appeals', async () => {
      if (supabase) {
        try {
          const res = await fetch('/api/admin/appeals', { cache: 'no-store' });
          if (res.ok) {
            const json = await res.json();
            if (json.festSettings) {
              const current = this.getFestSettings();
              const nextSettings = { ...current };
              if (
                json.festSettings.fest_name &&
                (!current?.fest_name || current.fest_name === 'Arts Fest 2026')
              ) {
                nextSettings.fest_name = json.festSettings.fest_name;
              }
              if (typeof json.festSettings.appeal_locked === 'boolean') {
                nextSettings.appeal_locked = json.festSettings.appeal_locked;
              }
              this.setStorage('festSettings', nextSettings);
            }
            if (Array.isArray(json.appeals)) {
              this.setStorage('appeals', json.appeals);
            }
          }
        } catch (err) {
          console.warn('Notice: fetchAdminAppeals error:', err);
        }
      }
      return this.getAppeals();
    }, force, 30_000);
  }

  public async submitAppeal(
    collegeAfflNoOrObj: number | string | Partial<Appeal>,
    itemId?: number | string,
    reason?: string,
    feeReceiptUrl?: string
  ): Promise<{ success: boolean; appeal?: Appeal; error?: string }> {
    const appeals = this.getStorage<Appeal[]>('appeals', []);
    const colleges = this.getColleges();

    let newAppeal: Appeal;
    let dbPayload: any;

    // Overload 1: passed as object
    if (typeof collegeAfflNoOrObj === 'object') {
      const obj = collegeAfflNoOrObj;
      const col = obj.college_affl_no
        ? this.getCollege(obj.college_affl_no)
        : colleges.find(c => c.team_manager_phone === obj.mobile_number || c.staff_coordinator_phone === obj.mobile_number);

      newAppeal = {
        id: `app-${Date.now()}`,
        college_affl_no: obj.college_affl_no ? Number(obj.college_affl_no) : (col?.affl_no || null),
        phase: obj.phase || 'Senior',
        item_id: obj.item_id || 1,
        participant_name: obj.participant_name || null,
        chest_no: obj.chest_no || null,
        code_letter: obj.code_letter || null,
        appeal_description: obj.appeal_description || '',
        reason_for_appeal: obj.reason_for_appeal || obj.reason || 'Judgement disparity',
        reason: obj.reason_for_appeal || obj.reason || 'Judgement disparity',
        transaction_number: obj.transaction_number || 'PENDING-PAYMENT',
        fee_receipt_url: obj.fee_receipt_url || null,
        team_manager_name: obj.team_manager_name || col?.team_manager_name || 'Team Manager',
        mobile_number: obj.mobile_number || col?.team_manager_phone || '9800000000',
        acknowledgment: obj.acknowledgment !== undefined ? obj.acknowledgment : true,
        fee_amount: 500,
        is_paid: false,
        is_waived: false,
        current_status: 'Pending',
        status: 'Pending',
        admin_remarks: null,
        created_at: new Date().toISOString()
      };
      const { id, reason: _r, status: _s, payment_mode: _pm, paid_to: _pt, participant_name: _pn, ...cleanPayload } = newAppeal as any;
      dbPayload = cleanPayload;
    } else {
      // Overload 2: passed as arguments
      const itm = this.getItem(itemId || 1);
      const col = this.getCollege(collegeAfflNoOrObj);
      newAppeal = {
        id: `app-${Date.now()}`,
        college_affl_no: col ? col.affl_no : Number(collegeAfflNoOrObj) || null,
        phase: itm ? itm.phase : 'Senior',
        item_id: itm ? itm.item_id : 1,
        chest_no: null,
        code_letter: null,
        appeal_description: reason || '',
        reason_for_appeal: reason || 'Dispute',
        reason: reason || 'Dispute',
        transaction_number: 'PENDING-PAYMENT',
        fee_receipt_url: feeReceiptUrl || null,
        team_manager_name: col?.team_manager_name || 'Team Manager',
        mobile_number: col?.team_manager_phone || '9800000000',
        acknowledgment: true,
        fee_amount: 500,
        is_paid: false,
        is_waived: false,
        current_status: 'Pending',
        status: 'Pending',
        admin_remarks: null,
        created_at: new Date().toISOString()
      };
      const { id, reason: _r, status: _s, payment_mode: _pm, paid_to: _pt, participant_name: _pn, ...cleanPayload } = newAppeal as any;
      dbPayload = cleanPayload;
    }

    if (supabase) {
      try {
        const res = await this.postServerApi('/api/submissions', {
          action: 'submit_appeal',
          payload: dbPayload,
        }) as { success: boolean; appeal?: Partial<Appeal>; error?: string };
        if (res?.appeal?.id) {
          newAppeal.id = res.appeal.id;
          newAppeal.created_at = res.appeal.created_at || newAppeal.created_at;
          newAppeal.fee_amount = res.appeal.fee_amount ?? 500;
          newAppeal.is_paid = Boolean(res.appeal.is_paid);
          newAppeal.is_waived = Boolean(res.appeal.is_waived);
        }
      } catch (err: any) {
        return { success: false, error: err.message || 'Network error submitting appeal' };
      }
    }

    if (newAppeal.college_affl_no) {
      this.updateCollege(Number(newAppeal.college_affl_no), { fine_status: true });
    }

    appeals.push(newAppeal);
    this.setStorage('appeals', appeals);
    this.entityLastFetched.delete('admin-appeals');
    this.broadcastGlobalSync('appeals', { appealId: newAppeal.id });
    if (newAppeal.college_affl_no) {
      this.broadcastGlobalSync('colleges', { afflNo: Number(newAppeal.college_affl_no) });
    }
    return { success: true, appeal: newAppeal };
  }

  public async reviewAppeal(
    appealId: string,
    status: AppealStatus,
    remarks: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      if (supabase) {
        await this.postServerApi('/api/submissions', {
          action: 'review_appeal',
          appealId,
          status,
          remarks,
        });
      }
      const appeals = this.getStorage<Appeal[]>('appeals', []);
      const idx = appeals.findIndex(a => a.id === appealId);
      if (idx >= 0) {
        appeals[idx].current_status = status;
        appeals[idx].status = status;
        appeals[idx].admin_remarks = remarks;
        this.setStorage('appeals', appeals);
      }
      this.entityLastFetched.delete('admin-appeals');
      this.broadcastGlobalSync('appeals', { appealId, status });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update appeal decision.' };
    }
  }

  // --- Replacements ---
  public getReplacements(collegeAfflNoOrId?: number | string): Replacement[] {
    const list = this.getStorage<Replacement[]>('replacements', []).map(r => ({
      ...r,
      fee_amount: r.fee_amount !== undefined && r.fee_amount !== null ? Math.min(Number(r.fee_amount), 100) : 100
    }));

    // Merge unlinked direct replacement fee payments from college_payments
    const payments = this.getStorage<CollegePayment[]>('college_payments', []);
    const linkedPayIds = new Set(list.map(r => r.payment_id).filter(Boolean));
    const linkedRzpIds = new Set(list.map(r => r.razorpay_payment_id?.trim().toLowerCase()).filter(Boolean));

    const registrations = this.getRegistrations();
    const students = this.getStudents();
    const items = this.getItems();

    payments.forEach(p => {
      if (p.payment_reason !== 'replacement') return;
      if (p.id && linkedPayIds.has(p.id)) return;
      if (p.razorpay_payment_id && linkedRzpIds.has(p.razorpay_payment_id.trim().toLowerCase())) return;

      const numAffl = Number(p.college_affl_no);
      const itmId = p.item_id ? Number(p.item_id) : undefined;

      let resolvedEventCode = p.event_code;
      if (!resolvedEventCode && p.notes) {
        const match = p.notes.match(/\b([A-Z]{2}\d{3})\b/);
        if (match) resolvedEventCode = match[1];
      }

      const itm = itmId
        ? items.find(i => Number(i.item_id || i.id) === itmId)
        : items.find(i => resolvedEventCode && (i.item_code === resolvedEventCode || i.code === resolvedEventCode));

      const finalItemId = itm ? Number(itm.item_id || itm.id) : itmId;

      // Skip if a formal replacement already exists for this college and item
      if (list.some(r => {
        const rAffl = r.registration?.college_affl_no || r.original_student?.college_affl_no || (r as any).college_affl_no;
        const rItemId = r.registration?.item_id || (r.registration?.item as any)?.item_id;
        const rCode = (r.registration?.item as any)?.item_code || (r.registration?.item as any)?.code;
        return Number(rAffl) === numAffl && (
          finalItemId
            ? Number(rItemId) === finalItemId
            : Boolean(resolvedEventCode && rCode === resolvedEventCode)
        );
      })) {
        return;
      }

      const reg = registrations.find(r =>
        Number(r.college_affl_no) === numAffl &&
        (finalItemId ? Number(r.item_id) === finalItemId : (resolvedEventCode ? (r as any).event_code === resolvedEventCode : false))
      );

      const origStudent = reg ? findStudentByIdentifier(students, reg.cic_no || reg.chest_no, numAffl) : undefined;

      list.push({
        id: `pay-${p.id}`,
        registration_id: reg?.id || '',
        original_student_id: origStudent?.id || '',
        replacement_student_id: '',
        reason: p.notes || 'Direct replacement receipt submitted by college coordinator',
        status: 'Pending' as AppealStatus,
        created_at: p.created_at || new Date().toISOString(),
        fee_amount: p.amount ? Math.min(Number(p.amount), 100) : 100,
        payment_id: p.id,
        razorpay_payment_id: p.razorpay_payment_id || undefined,
        payment_status: p.status === 'verified' ? 'verified' : 'unpaid',
        receipt_url: p.receipt_url || undefined,
        admin_remarks: p.notes || undefined,
        registration: reg ? { ...reg, item: itm, college_affl_no: numAffl } : ({ item_id: finalItemId, item: itm, college_affl_no: numAffl } as any),
        original_student: origStudent,
        replacement_student: undefined,
        is_direct_fee_submission: true,
        college_affl_no: numAffl,
      } as any);
    });

    if (!collegeAfflNoOrId) return list;
    const col = this.getCollege(collegeAfflNoOrId);
    const targetAffl = col ? Number(col.affl_no) : Number(collegeAfflNoOrId);
    if (Number.isNaN(targetAffl)) return list;
    return list.filter(r => {
      const origAffl = Number(r.original_student?.college_affl_no);
      const repAffl = Number(r.replacement_student?.college_affl_no);
      const directAffl = Number((r as any).college_affl_no);
      const regAffl = Number((r.registration as any)?.college_affl_no);
      return origAffl === targetAffl || repAffl === targetAffl || directAffl === targetAffl || regAffl === targetAffl;
    });
  }

  public async fetchReplacements(afflNo?: number, force = false): Promise<Replacement[]> {
    return this.dedupeInFlight(`replacements:${afflNo ?? 'all'}`, async () => {
      try {
        let url = '/api/replacements';
        if (afflNo) url += `?afflNo=${afflNo}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          const rawReplacements: any[] = json.replacements || [];
          const students = this.getStudents();
          const registrations = this.getRegistrations();
          const items = this.getItems();
          const enrichedReplacements: Replacement[] = rawReplacements.map((r: any) => {
            const orig = r.original_student || findStudentByIdentifier(students, r.original_student_id);
            const rep = r.replacement_student || findStudentByIdentifier(students, r.replacement_student_id);
            const matchedReg = registrations.find(reg => reg.id === r.registration_id) || r.registration;
            const regWithItem = matchedReg && !matchedReg.item && matchedReg.item_id
              ? { ...matchedReg, item: items.find(i => Number(i.item_id || i.id) === Number(matchedReg.item_id)) }
              : matchedReg;
            return {
              ...r,
              id: r.id,
              registration_id: r.registration_id,
              original_student_id: r.original_student_id,
              replacement_student_id: r.replacement_student_id,
              reason: r.reason,
              status: r.status as AppealStatus,
              created_at: r.created_at,
              fee_amount: r.fee_amount !== undefined && r.fee_amount !== null ? Math.min(Number(r.fee_amount), 100) : 100,
              payment_id: r.payment_id || undefined,
              razorpay_payment_id: r.razorpay_payment_id || undefined,
              receipt_url: r.receipt_url || undefined,
              payment_status: r.payment_status || (r.status === 'Approved' ? 'verified' : 'unpaid'),
              admin_remarks: r.admin_remarks || undefined,
              registration: regWithItem,
              original_student: orig,
              replacement_student: rep
            };
          });

          if (!afflNo) {
            this.setStorage('replacements', enrichedReplacements);
          } else {
            const numAffl = Number(afflNo);
            const stored = this.getStorage<Replacement[]>('replacements', []);
            const others = stored.filter(r => {
              const rAffl = Number(
                r.registration?.college_affl_no ??
                r.original_student?.college_affl_no ??
                r.replacement_student?.college_affl_no ??
                (r as any).college_affl_no
              );
              return rAffl !== numAffl;
            });
            this.setStorage('replacements', [...enrichedReplacements, ...others]);
          }
          return this.getReplacements(afflNo);
        }
      } catch (err) {
        console.warn('Notice: fetchReplacements error:', err);
      }
      return this.getReplacements(afflNo);
    }, force);
  }

  public async submitReplacement(
    registrationId: string,
    origStudentId: string,
    newStudentId: string,
    reason: string,
    paymentDetails?: {
      paymentId?: string;
      razorpayPaymentId?: string;
    }
  ): Promise<{ success: boolean; replacement?: Replacement; error?: string }> {
    const cleanReason = (reason || '').trim();
    if (!cleanReason) {
      return { success: false, error: 'A valid reason for substitution is mandatory.' };
    }
    const list = this.getStorage<Replacement[]>('replacements', []);
    const students = this.getStudents();
    const registrations = this.getRegistrations();
    const orig = findStudentByIdentifier(students, origStudentId);
    const rep = findStudentByIdentifier(students, newStudentId);

    if (rep?.is_blocked) {
      return { success: false, error: `Cannot substitute with student ${rep.name || 'Participant'}: Student is blocked (${rep.block_reason || 'Administrative Block'}).` };
    }

    // Resolve valid UUID registration ID
    let targetRegId = registrationId;
    if (!isUuid(targetRegId)) {
      const matched = registrations.find(r => r.id === registrationId || (orig && registrationContainsStudent(r, orig)));
      if (matched && isUuid(matched.id)) {
        targetRegId = matched.id;
      }
    }

    if (!supabase) {
      const newRep: Replacement = {
        id: `rep-${Date.now()}`,
        registration_id: targetRegId,
        original_student_id: origStudentId,
        replacement_student_id: newStudentId,
        original_student: orig,
        replacement_student: rep,
        reason,
        status: 'Pending',
        created_at: new Date().toISOString()
      };
      list.unshift(newRep);
      this.setStorage('replacements', list);
      return { success: true, replacement: newRep };
    }

    const origUuid = orig?.id && isUuid(orig.id) ? orig.id : (isUuid(origStudentId) ? origStudentId : null);
    const repUuid = rep?.id && isUuid(rep.id) ? rep.id : (isUuid(newStudentId) ? newStudentId : null);

    let data: any;
    try {
      const res = await this.postServerApi<{ success: boolean; data?: any }>('/api/submissions', {
        action: 'submit_replacement',
        payload: {
          registration_id: isUuid(targetRegId) ? targetRegId : null,
          original_student_id: origUuid,
          replacement_student_id: repUuid,
          reason,
          status: 'Pending',
          payment_id: paymentDetails?.paymentId || null,
          razorpay_payment_id: paymentDetails?.razorpayPaymentId || null,
        },
      });
      data = res.data;
    } catch (err: any) {
      console.error('❌ Supabase submitReplacement error:', err.message);
      return { success: false, error: err.message };
    }

    const matchedReg = registrations.find(r => r.id === data.registration_id);
    const items = this.getItems();
    const regWithItem = matchedReg && !matchedReg.item && matchedReg.item_id
      ? { ...matchedReg, item: items.find(i => Number(i.item_id || i.id) === Number(matchedReg.item_id)) }
      : matchedReg;

    const fullRep: Replacement = {
      ...data,
      original_student: orig,
      replacement_student: rep,
      registration: regWithItem
    };
    list.unshift(fullRep);
    this.setStorage('replacements', list);
    this.broadcastGlobalSync('replacements', { repId: fullRep.id });
    return { success: true, replacement: fullRep };
  }

  public async reviewReplacement(repId: string, status: AppealStatus): Promise<{ success: boolean; error?: string }> {
    if (supabase) {
      try {
        await this.postServerApi('/api/submissions', {
          action: 'review_replacement',
          repId,
          status,
        });
      } catch (err: any) {
        console.error('❌ Supabase review_replacement_tx error:', err.message);
        return { success: false, error: err.message };
      }

      // Re-fetch chest numbers, registrations, replacements & payments to sync live state
      await Promise.all([
        this.syncWithSupabase(undefined, true),
        this.fetchRegistrationsForCollege(),
        this.fetchChestNos(),
        this.fetchCollegePayments(),
        this.fetchReplacements()
      ]);
      this.broadcastGlobalSync('replacements', { repId, status });
      return { success: true };
    }

    // Fallback if client not connected
    const list = this.getStorage<Replacement[]>('replacements', []);
    const idx = list.findIndex(r => r.id === repId);
    if (idx >= 0) {
      list[idx].status = status;
      if (status === 'Approved') {
        list[idx].payment_status = 'verified';
      }
      this.setStorage('replacements', list);
      this.broadcastGlobalSync('replacements', { repId, status });
      return { success: true };
    }
    return { success: false, error: 'Replacement not found' };
  }

  public async payReplacement(
    replacementId: string,
    razorpayPaymentId: string,
    receiptUrl?: string
  ): Promise<{ success: boolean; error?: string }> {
    if (supabase) {
      try {
        const res = await this.postServerApi<{ success: boolean; error?: string }>('/api/submissions', {
          action: 'pay_replacement',
          replacementId,
          razorpayPaymentId,
          receiptUrl,
        });
        if (res.success) {
          await this.syncWithSupabase(undefined, true);
          this.broadcastGlobalSync('replacements', { replacementId });
        }
        return res;
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }
    return { success: true };
  }

  public async editReplacement(payload: {
    replacementId: string;
    paymentId?: string;
    itemId?: number;
    eventCode?: string;
    collegeAfflNo?: number;
    originalStudentId?: string;
    replacementStudentId?: string;
    reason?: string;
    status?: 'Pending' | 'Approved' | 'Rejected';
    paymentStatus?: 'verified' | 'unpaid' | 'waived';
    feeAmount?: number;
  }): Promise<{ success: boolean; error?: string }> {
    if (supabase) {
      try {
        const res = await this.postServerApi<{ success: boolean; error?: string }>('/api/submissions', {
          action: 'edit_replacement',
          payload
        });
        if (res.success) {
          await Promise.all([
            this.fetchReplacements(),
            this.fetchCollegePayments(),
            this.fetchRegistrationsForCollege(undefined),
          ]);
          this.broadcastGlobalSync('replacements', { repId: payload.replacementId });
        }
        return res;
      } catch (err: any) {
        console.error('editReplacement error:', err);
        return { success: false, error: err.message || 'Failed to update replacement' };
      }
    }
    return { success: true };
  }

  public async waiveReplacementFee(replacementId: string): Promise<{ success: boolean; error?: string }> {
    if (supabase) {
      try {
        const res = await this.postServerApi<{ success: boolean; error?: string }>('/api/submissions', {
          action: 'waive_replacement_fee',
          replacementId,
        });
        if (res.success) {
          await this.syncWithSupabase(undefined, true);
          this.broadcastGlobalSync('replacements', { replacementId });
        }
        return res;
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }
    return { success: true };
  }

  // --- Submissions & Pre-Fest Screening ---
  public getSubmissionEntries(collegeAfflNoOrId?: number | string): SubmissionEntry[] {
    const subs = this.getStorage<SubmissionEntry[]>('submissions', []);
    const items = this.getItems();
    const students = this.getStudents();
    const enriched = subs.map(s => ({
      ...s,
      item: items.find(i => i.item_id === s.item_id),
      student: findStudentByIdentifier(students, s.chest_no, s.college_affl_no)
    }));

    if (!collegeAfflNoOrId) return enriched;
    const col = this.getCollege(collegeAfflNoOrId);
    const numAffl = !isNaN(Number(collegeAfflNoOrId)) ? Number(collegeAfflNoOrId) : undefined;
    const targetAffl = col ? col.affl_no : (numAffl && numAffl > 0 ? numAffl : undefined);
    return targetAffl ? enriched.filter(s => Number(s.college_affl_no) === targetAffl) : enriched;
  }

  public async fetchSubmissionEntries(collegeAfflNo?: number): Promise<SubmissionEntry[]> {
    if (supabase) {
      try {
        let q = supabase.from('submission_entries').select('*');
        if (collegeAfflNo) q = q.eq('college_affl_no', collegeAfflNo);
        const { data, error } = await q;
        if (!error && data) {
          const normalized: SubmissionEntry[] = data.map((s: Record<string, any>) => ({
            id: s.id,
            college_affl_no: Number(s.college_affl_no),
            chest_no: s.chest_no,
            item_id: Number(s.item_id),
            status: (s.status || 'on_time') as SubmissionStatus,
            file_url: s.file_url || null,
            submitted_at: s.submitted_at || new Date().toISOString()
          }));
          if (collegeAfflNo) {
            const existing = this.getStorage<SubmissionEntry[]>('submissions', []);
            const other = existing.filter(s => Number(s.college_affl_no) !== Number(collegeAfflNo));
            this.setStorage('submissions', [...other, ...normalized]);
          } else {
            this.setStorage('submissions', normalized);
          }
        }
      } catch (err) {
        console.warn('Failed to fetch submission_entries:', err);
      }
    }
    return this.getSubmissionEntries(collegeAfflNo);
  }

  private pruneSubmissionsForRoster(
    itemId: number,
    collegeAfflNo: number,
    newChestNos: string[],
    isGroupEvent: boolean
  ): void {
    const allowedSet = new Set(newChestNos.map(c => c.trim().toUpperCase()).filter(Boolean));
    const subs = this.getStorage<SubmissionEntry[]>('submissions', []);
    const students = this.getStudents(collegeAfflNo);

    const next = subs.filter(s => {
      if (Number(s.item_id) !== Number(itemId) || Number(s.college_affl_no) !== Number(collegeAfflNo)) {
        return true;
      }
      if (allowedSet.size === 0) return false;
      if (isGroupEvent) return true;
      const stu = findStudentByIdentifier(students, s.chest_no, collegeAfflNo);
      const canonical = stu ? getCanonicalChestNo(stu).toUpperCase() : '';
      const regKey = stu ? getRegistrationStudentKey(stu).toUpperCase() : '';
      const raw = (s.chest_no || '').trim().toUpperCase();
      return (
        allowedSet.has(raw) ||
        (canonical && canonical !== '—' ? allowedSet.has(canonical) : false) ||
        (regKey ? allowedSet.has(regKey) : false)
      );
    });
    this.setStorage('submissions', next);
  }

  public async submitEntryLink(params: {
    collegeAfflNo: number;
    chestNo: string;
    itemId: number;
    fileUrl: string;
  }): Promise<{ success: boolean; entry?: SubmissionEntry; error?: string }> {
    const trimmedUrl = (params.fileUrl || '').trim();
    if (!trimmedUrl || !/^https?:\/\/\S+/i.test(trimmedUrl)) {
      return { success: false, error: 'Please enter a valid http:// or https:// video or file link.' };
    }

    const numItemId = Number(params.itemId);
    const numAffl = Number(params.collegeAfflNo);
    const cleanChest = (params.chestNo || '').trim();
    if (!cleanChest || !numItemId || !numAffl) {
      return { success: false, error: 'Missing participant or event information for submission.' };
    }

    const item = this.getItems().find(i => Number(i.item_id) === numItemId);
    if (!item || !requiresPreFestSubmission(item)) {
      return { success: false, error: 'This event does not require a pre-fest submission link.' };
    }

    // ─── Dedicated Link Submission Lock Guard ──────────────────────────────────────────
    const linkLockCheck = this.isLinkSubmissionOpen(numAffl, numItemId);
    if (!linkLockCheck.canSubmitLink) {
      return {
        success: false,
        error: `Link submission is locked for this event: ${linkLockCheck.reason || 'Link Submission Locked by Administration'}.`,
      };
    }

    // ─── Link Submission Deadline Guard (for screening & submission events) ───────────
    const kind = getEventKind(item);
    if (kind === 'screening' || kind === 'submission') {
      const dlSetting = this.getEventDeadlineSetting(kind);
      const linkEval = evaluateLinkSubmissionDeadline(dlSetting);
      if (!linkEval.canSubmitLink) {
        return {
          success: false,
          error: `Link submission is closed: ${linkEval.timeRemainingText}. ${linkEval.deadlineIso ? `The deadline was ${formatIstDisplay(linkEval.deadlineIso)}.` : ''}`.trim(),
        };
      }
    }

    const collegeRegs = this.getRegistrations(numAffl).filter(r => Number(r.item_id) === numItemId);
    if (collegeRegs.length === 0) {
      return { success: false, error: 'Please register your participant(s) for this event before submitting a link.' };
    }

    let collegeStudents = this.getStudents(numAffl);
    if (collegeStudents.length === 0 && supabase) {
      collegeStudents = await this.fetchStudentsForCollege(numAffl);
    }
    const matchedStudent = findStudentByIdentifier(collegeStudents, cleanChest, numAffl);
    const matchedReg = collegeRegs.find(r => {
      if (matchedStudent && registrationContainsStudent(r, matchedStudent)) return true;
      return (r.chest_no || '').trim().toUpperCase() === cleanChest.toUpperCase();
    });
    if (!matchedReg) {
      return { success: false, error: 'Selected participant is not registered for this event.' };
    }

    // Resolve unified 101+ chest number cleanly for submission_entries(item_id, chest_no)
    const rawStoredReg = this.getStorage<Registration[]>('registrations', []).find(
      r =>
        Number(r.item_id) === numItemId &&
        Number(r.college_affl_no) === numAffl &&
        (r.id === matchedReg.id || registrationContainsStudent(r, matchedStudent || matchedReg.chest_no))
    );
    const stuChestStr = String(matchedStudent?.chest_no ?? '').trim();
    const regChestStr = String(matchedReg.chest_no ?? '').trim();
    const dbChestNo = String(
      (/^\d+$/.test(stuChestStr) ? stuChestStr : undefined) ||
      (/^\d+$/.test(regChestStr) ? regChestStr : undefined) ||
      rawStoredReg?.chest_no ||
      (matchedStudent ? getRegistrationStudentKey(matchedStudent) : undefined) ||
      matchedReg.chest_no ||
      cleanChest
    ).trim();
    const isGroupEvent = item.point_type === 'group' || item.item_type === 'Group';
    const settings = this.getFestSettings();
    const deadlineSetting = this.getEventDeadlineSetting(kind);
    const regDeadline = item.reg_deadline || deadlineSetting.no_fine_deadline || settings.reg_deadline;
    const fineDeadline = item.fine_deadline || deadlineSetting.fine_deadline || settings.fine_deadline;
    const nowMs = Date.now();
    let status: SubmissionStatus = 'on_time';
    if (fineDeadline && nowMs > new Date(fineDeadline).getTime()) {
      status = 'late';
    } else if (regDeadline && nowMs > new Date(regDeadline).getTime()) {
      status = 'fine';
    }

    const nowIso = new Date().toISOString();

    if (supabase) {
      try {
        const res = await this.postServerApi<{ success: boolean; data?: any }>('/api/submissions', {
          action: 'upsert_entry_link',
          collegeAfflNo: numAffl,
          itemId: numItemId,
          chestNo: dbChestNo,
          status,
          fileUrl: trimmedUrl,
          nowIso,
          isGroupEvent,
        });
        const data = res.data;

        if (data) {

          const entry: SubmissionEntry = {
            id: data.id,
            college_affl_no: Number(data.college_affl_no),
            chest_no: data.chest_no,
            item_id: Number(data.item_id),
            status: (data.status || status) as SubmissionStatus,
            file_url: data.file_url,
            submitted_at: data.submitted_at || nowIso
          };
          const list = this.getStorage<SubmissionEntry[]>('submissions', []);
          const next = list.filter(s => {
            if (Number(s.item_id) !== numItemId) return true;
            if (isGroupEvent && Number(s.college_affl_no) === numAffl) return false;
            const sChest = (s.chest_no || '').trim().toUpperCase();
            return sChest !== cleanChest.toUpperCase() && sChest !== dbChestNo.toUpperCase();
          });
          next.push(entry);
          this.setStorage('submissions', next);
          await this.logSystemEvent({
            action_type: 'SUBMISSION_LINK_SAVED',
            category: 'REGISTRATION',
            severity: 'info',
            actor_role: 'college',
            college_affl_no: numAffl,
            item_id: numItemId,
            description: `Saved submission/screening link for ${item.item_code || numItemId} (${dbChestNo})`,
            details: { chest_no: dbChestNo, status: entry.status }
          });
          return { success: true, entry };
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to save submission link' };
      }
    }

    const localEntry: SubmissionEntry = {
      id: `sub-${numItemId}-${dbChestNo}`,
      college_affl_no: numAffl,
      chest_no: dbChestNo,
      item_id: numItemId,
      status,
      file_url: trimmedUrl,
      submitted_at: nowIso
    };
    const list = this.getStorage<SubmissionEntry[]>('submissions', []);
    const next = list.filter(s => {
      if (Number(s.item_id) !== numItemId) return true;
      if (isGroupEvent && Number(s.college_affl_no) === numAffl) return false;
      const sChest = (s.chest_no || '').trim().toUpperCase();
      return sChest !== cleanChest.toUpperCase() && sChest !== dbChestNo.toUpperCase();
    });
    next.push(localEntry);
    this.setStorage('submissions', next);
    return { success: true, entry: localEntry };
  }

  public async updateScreeningStatus(params: {
    registrationIds: string[];
    itemId: number;
    status: ScreeningStatus;
    remarks?: string;
  }): Promise<{ success: boolean; error?: string }> {
    const ids = (params.registrationIds || []).filter(Boolean);
    if (ids.length === 0) {
      return { success: false, error: 'No registration records selected for screening update.' };
    }

    const nowIso = new Date().toISOString();
    const remarks = params.remarks !== undefined ? (params.remarks.trim() || null) : undefined;

    if (supabase) {
      try {
        await this.postServerApi('/api/registrations', {
          action: 'update_screening',
          ids,
          status: params.status,
          remarks,
          nowIso,
        });
      } catch (err: any) {
        return { success: false, error: err?.message || 'Database error updating screening status' };
      }
    }

    const regs = this.getStorage<Registration[]>('registrations', []);
    const idSet = new Set(ids);
    const updatedRegs = regs.map(r => {
      if (!idSet.has(r.id)) return r;
      return {
        ...r,
        screening_status: params.status,
        screening_updated_at: nowIso,
        ...(remarks !== undefined ? { screening_remarks: remarks } : {})
      };
    });
    this.setStorage('registrations', updatedRegs);

    const item = this.getItems().find(i => Number(i.item_id) === Number(params.itemId));
    await this.logSystemEvent({
      action_type: 'SCREENING_SHORTLIST',
      category: 'REGISTRATION',
      severity: params.status === 'qualified' ? 'success' : params.status === 'eliminated' ? 'warning' : 'info',
      actor_role: 'admin',
      item_id: Number(params.itemId),
      description: `Marked ${ids.length} participant row(s) as "${params.status}" for ${item?.item_code || params.itemId} (${item?.name_eng || 'Screening Event'})`,
      details: { registration_ids: ids, screening_status: params.status, screening_remarks: remarks || null }
    });

    return { success: true };
  }

  // --- Leaderboard & Trophy Standings (Server-Side Computed) ---
  public async fetchLeaderboard(force = false): Promise<LeaderboardEntry[]> {
    return this.fetchServerLeaderboard(force);
  }

  public async fetchServerLeaderboard(force = false): Promise<LeaderboardEntry[]> {
    return this.dedupeInFlight('leaderboard', async () => {
      try {
        if (this.isClient) {
          const res = await fetch('/api/leaderboard', {
            headers: { 'Content-Type': 'application/json' },
          });
          if (res.ok) {
            const json = await res.json();
            const currentSettings = this.getFestSettings();
            const nextLocked =
              typeof json.pointTableLocked === 'boolean'
                ? json.pointTableLocked
                : Boolean(json.locked);
            const nextHidden = Array.isArray(json.hiddenSections)
              ? json.hiddenSections
              : currentSettings.point_table_hidden_sections;
            this.setStorage('festSettings', {
              ...currentSettings,
              point_table_locked: nextLocked,
              ...(nextHidden !== undefined ? { point_table_hidden_sections: nextHidden } : {}),
            });
            const resolvedMode = json.tableMode || getPointTableMode(nextHidden);
            this.setStorage('leaderboard_mode', resolvedMode);

            if (json.locked) {
              this.setStorage('leaderboard', []);
              return [];
            }
            if (json.success && Array.isArray(json.data)) {
              this.setStorage('leaderboard', json.data);
              return json.data;
            }
          }
        }
      } catch (err) {
        console.warn('[festService] fetchServerLeaderboard API fallback:', err);
      }

      return this.getLeaderboard();
    }, force, 45_000);
  }

  public async fetchNotableStars(
    collegeAfflNo: number,
    force = false
  ): Promise<Array<{ student: Partial<Student>; points: number; golds: number; silvers: number; bronzes: number }>> {
    if (!Number.isInteger(collegeAfflNo) || collegeAfflNo <= 0 || !this.isClient) {
      return [];
    }
    return this.dedupeInFlight(
      `notable-stars:${collegeAfflNo}`,
      async () => {
        try {
          const res = await fetch(
            `/api/notable-stars?college_affl_no=${encodeURIComponent(String(collegeAfflNo))}`
          );
          if (!res.ok) return [];
          const payload = await res.json();
          return Array.isArray(payload?.stars) ? payload.stars : [];
        } catch {
          return [];
        }
      },
      force,
      45_000
    );
  }

  public getLeaderboard(): LeaderboardEntry[] {
    const rankingMode = getPointTableMode(this.getFestSettings().point_table_hidden_sections);
    const cached = this.getStorage<LeaderboardEntry[]>('leaderboard', []);
    const cachedMode = this.getStorage<string | null>('leaderboard_mode', null);
    if (
      cached &&
      cached.length > 0 &&
      cached[0].percentage !== undefined &&
      (!cachedMode || cachedMode === rankingMode)
    ) {
      return cached;
    }

    // Unified single championship calculation (respecting point_table_mode)
    const colleges = this.getColleges();
    const items = this.getItems();
    const results = this.getResults().filter(r => r.published);
    const standings = computeChampionshipStandings({
      colleges,
      items,
      results,
      section: 'overall',
      rankingMode,
    });

    return standings.map(s => ({
      rank: s.rank,
      college: s.college,
      points: s.points,
      percentage: Number(s.percentage.toFixed(2)),
      gold: s.gold,
      silver: s.silver,
      bronze: s.bronze,
      total_medals: s.totalMedals,
    }));
  }

  // --- Volunteers (Aliya & PG) ---
  public notifyVolunteerChange(): void {
    if (this.isClient) {
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('wsf_volunteers_sync');
          bc.postMessage({ type: 'volunteer_change', timestamp: Date.now() });
          bc.close();
        }
        window.dispatchEvent(new CustomEvent('wsf_volunteers_change', { detail: { timestamp: Date.now() } }));
        // Update local storage timestamp to wake storage event listeners in sibling tabs
        window.localStorage.setItem('wsf_volunteers_updated', Date.now().toString());
      } catch (e) { }
    }
  }

  public getVolunteers(collegeAfflNoOrId?: number | string): Volunteer[] {
    let list = this.getStorage<Volunteer[]>('volunteers', []);
    if ((!list || list.length === 0) && this.isClient) {
      try {
        const local = window.localStorage.getItem('wsf_volunteers');
        if (local) {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed) && parsed.length > 0) {
            list = parsed;
            this.setStorage('volunteers', list);
          }
        }
      } catch (e) { }
    }

    const students = this.getStudents();

    const enriched = list.map(v => {
      const student = v.student || findStudentByIdentifier(students, v.student_id);
      return {
        ...v,
        student: student || v.student
      };
    });

    if (!collegeAfflNoOrId) return enriched;
    const col = this.getCollege(collegeAfflNoOrId);
    const afflNo = col ? col.affl_no : Number(collegeAfflNoOrId);
    return afflNo ? enriched.filter(v => v.college_affl_no === afflNo) : enriched;
  }

  public async fetchAllVolunteers(): Promise<Volunteer[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('volunteers')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data) {
          this.setStorage('volunteers', data);
          if (this.isClient) {
            try {
              window.localStorage.setItem('wsf_volunteers', JSON.stringify(data));
            } catch (e) { }
          }
          return this.getVolunteers();
        }
      } catch (err) {
        console.warn('Error fetching all volunteers from Supabase:', err);
      }
    }
    return this.getVolunteers();
  }

  public async fetchVolunteersForCollege(afflNo: number): Promise<Volunteer[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('volunteers')
          .select('*')
          .eq('college_affl_no', afflNo)
          .order('created_at', { ascending: false });

        if (!error && data) {
          const allStored = this.getStorage<Volunteer[]>('volunteers', []);
          const otherVols = allStored.filter(v => v.college_affl_no !== afflNo);
          const combined = [...otherVols, ...data];
          this.setStorage('volunteers', combined);
          if (this.isClient) {
            try {
              window.localStorage.setItem('wsf_volunteers', JSON.stringify(combined));
            } catch (e) { }
          }
          return this.getVolunteers(afflNo);
        }
      } catch (err) {
        console.warn('Error fetching volunteers from Supabase:', err);
      }
    }
    return this.getVolunteers(afflNo);
  }

  public async registerVolunteer(data: {
    college_affl_no: number;
    student_id: string;
    duty_preference?: string;
    phone?: string | null;
    status?: 'Registered' | 'Approved' | 'Standby';
    notes?: string | null;
  }): Promise<{ success: boolean; volunteer?: Volunteer; error?: string }> {
    const students = this.getStudents();
    const student = findStudentByIdentifier(students, data.student_id);
    const existing = this.getVolunteers(data.college_affl_no).find(v => v.student_id === data.student_id);
    if (existing) {
      return { success: false, error: 'This student is already registered as a volunteer.' };
    }

    const newVol: Volunteer = {
      id: `vol-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      college_affl_no: data.college_affl_no,
      student_id: data.student_id,
      student: student,
      duty_preference: data.duty_preference || 'General Volunteer',
      phone: data.phone || student?.phone || null,
      status: data.status || 'Registered',
      notes: data.notes || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (supabase) {
      try {
        const payload: any = {
          college_affl_no: data.college_affl_no,
          student_id: student?.id && isUuid(student.id) ? student.id : (isUuid(data.student_id) ? data.student_id : null),
          duty_preference: newVol.duty_preference,
          phone: newVol.phone,
          status: newVol.status,
          notes: newVol.notes
        };

        if (payload.student_id) {
          const res = await this.postServerApi<{ success: boolean; data?: any }>('/api/volunteers', {
            action: 'register',
            payload,
          });
          if (res.data) {
            newVol.id = res.data.id;
          }
        }
      } catch (err) {
        console.warn('Supabase volunteer register notice:', err);
      }
    }

    const allStored = this.getStorage<Volunteer[]>('volunteers', []);
    const updated = [newVol, ...allStored.filter(v => v.student_id !== data.student_id)];
    this.setStorage('volunteers', updated);
    if (this.isClient) {
      try {
        window.localStorage.setItem('wsf_volunteers', JSON.stringify(updated));
      } catch (e) { }
    }

    this.notifyVolunteerChange();
    return { success: true, volunteer: newVol };
  }

  public async updateVolunteer(
    volunteerId: string,
    updates: Partial<Volunteer>
  ): Promise<{ success: boolean; volunteer?: Volunteer; error?: string }> {
    const allStored = this.getStorage<Volunteer[]>('volunteers', []);
    const idx = allStored.findIndex(v => v.id === volunteerId || v.student_id === volunteerId);
    if (idx === -1) {
      return { success: false, error: 'Volunteer record not found.' };
    }

    const updatedVol: Volunteer = {
      ...allStored[idx],
      ...updates,
      updated_at: new Date().toISOString()
    };

    allStored[idx] = updatedVol;
    this.setStorage('volunteers', allStored);
    if (this.isClient) {
      try {
        window.localStorage.setItem('wsf_volunteers', JSON.stringify(allStored));
      } catch (e) { }
    }

    if (supabase && isUuid(volunteerId)) {
      try {
        await this.postServerApi('/api/volunteers', {
          action: 'update',
          volunteerId,
          updates: {
            duty_preference: updatedVol.duty_preference,
            phone: updatedVol.phone,
            status: updatedVol.status,
            notes: updatedVol.notes,
            updated_at: updatedVol.updated_at
          },
        });
      } catch (err) {
        console.warn('Supabase volunteer update notice:', err);
      }
    }

    this.notifyVolunteerChange();
    return { success: true, volunteer: updatedVol };
  }

  public async unregisterVolunteer(volunteerIdOrStudentId: string): Promise<{ success: boolean; error?: string }> {
    const allStored = this.getStorage<Volunteer[]>('volunteers', []);
    const filtered = allStored.filter(v => v.id !== volunteerIdOrStudentId && v.student_id !== volunteerIdOrStudentId);
    this.setStorage('volunteers', filtered);
    if (this.isClient) {
      try {
        window.localStorage.setItem('wsf_volunteers', JSON.stringify(filtered));
      } catch (e) { }
    }

    if (supabase) {
      try {
        if (isUuid(volunteerIdOrStudentId)) {
          await this.postServerApi('/api/volunteers', {
            action: 'delete',
            idOrStudentId: volunteerIdOrStudentId,
          });
        }
      } catch (err) {
        console.warn('Supabase volunteer delete notice:', err);
      }
    }

    this.notifyVolunteerChange();
    return { success: true };
  }

  // --- Blocked Students & Committee Members ---
  public getBlockedStudents(collegeAfflNoOrId?: number | string): BlockedStudent[] {
    const list = this.getStorage<BlockedStudent[]>('blocked_students', []);
    const students = this.getStudents();
    const colleges = this.getColleges();

    const enriched: BlockedStudent[] = list.map(b => ({
      ...b,
      student: b.student || findStudentByIdentifier(students, b.student_id) || (b.cic_no ? findStudentByIdentifier(students, b.cic_no) : undefined),
      college: b.college || colleges.find(c => c.affl_no === b.college_affl_no)
    }));

    if (!collegeAfflNoOrId) return enriched;
    const numAffl = !isNaN(Number(collegeAfflNoOrId)) ? Number(collegeAfflNoOrId) : undefined;
    return enriched.filter(b => numAffl === undefined || b.college_affl_no === numAffl);
  }

  public async fetchBlockedStudents(collegeAfflNo?: number): Promise<BlockedStudent[]> {
    return this.dedupeInFlight(`blocked:${collegeAfflNo ?? 'all'}`, async () => {
      if (typeof window !== 'undefined') {
        try {
          const url = collegeAfflNo ? `/api/admin/blocked-students?collegeAfflNo=${collegeAfflNo}` : '/api/admin/blocked-students';
          const res = await fetch(url);
          if (res.ok) {
            const json = await res.json();
            const items: BlockedStudent[] = json.blockedStudents || [];
            if (collegeAfflNo) {
              const numAffl = Number(collegeAfflNo);
              const existing = this.getStorage<BlockedStudent[]>('blocked_students', []);
              const otherBlocks = existing.filter(b => Number(b.college_affl_no) !== numAffl);
              this.setStorage('blocked_students', [...otherBlocks, ...items]);
            } else {
              this.setStorage('blocked_students', items);
            }
            return this.getBlockedStudents(collegeAfflNo);
          } else {
            const errJson = await res.json().catch(() => ({}));
            console.warn('API returned non-ok status for blocked students:', res.status, errJson);
          }
        } catch (e) {
          console.warn('Failed to fetch blocked students:', e);
        }
      }
      return this.getBlockedStudents(collegeAfflNo);
    });
  }

  public async blockStudent(data: {
    student_id: string;
    reason: string;
    notes?: string | null;
  }): Promise<{ success: boolean; error?: string; data?: BlockedStudent }> {
    try {
      const res = await fetch('/api/admin/blocked-students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'block',
          student_id: data.student_id,
          reason: data.reason,
          notes: data.notes
        })
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        return { success: false, error: json.error || 'Failed to block student' };
      }
      await this.fetchBlockedStudents();
      return { success: true, data: json.data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error while blocking student' };
    }
  }

  public async unblockStudent(studentId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/admin/blocked-students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unblock',
          student_id: studentId
        })
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        return { success: false, error: json.error || 'Failed to unblock student' };
      }
      await this.fetchBlockedStudents();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error while unblocking student' };
    }
  }

  public async updateBlockedStudent(studentId: string, reason: string, notes?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/admin/blocked-students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          student_id: studentId,
          reason,
          notes
        })
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        return { success: false, error: json.error || 'Failed to update block details' };
      }
      await this.fetchBlockedStudents();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error while updating block details' };
    }
  }

  // --- Announcements & Bulletins ---
  public notifyAnnouncementChange(): void {
    if (this.isClient) {
      try {
        if ('BroadcastChannel' in window) {
          const bc = new BroadcastChannel('wsf_announcements_sync');
          bc.postMessage({ type: 'announcement_change', timestamp: Date.now() });
          bc.close();
        }
        window.dispatchEvent(new CustomEvent('wsf_announcements_change', { detail: { timestamp: Date.now() } }));
        window.localStorage.setItem('wsf_announcements_updated', Date.now().toString());
      } catch (e) { }
    }
  }

  public getAnnouncements(): Announcement[] {
    let list = this.getStorage<Announcement[]>('announcements', []);
    if ((!list || list.length === 0) && this.isClient) {
      try {
        const local = window.localStorage.getItem('wsf_announcements');
        if (local) {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed) && parsed.length > 0) {
            list = parsed;
            this.setStorage('announcements', list);
          }
        }
      } catch (e) { }
    }
    const now = Date.now();
    return list.filter(a => {
      if (!a.is_active) return false;
      if (a.expires_at && new Date(a.expires_at).getTime() < now) return false;
      return true;
    });
  }

  public async fetchAllAnnouncements(force = false): Promise<Announcement[]> {
    return this.dedupeInFlight<Announcement[]>(
      'announcements:all',
      async (): Promise<Announcement[]> => {
        if (this.isClient) {
          try {
            const res = await fetch('/api/announcements');
            if (res.ok) {
              const json = await res.json();
              const raw: Announcement[] | null = Array.isArray(json?.announcements)
                ? json.announcements
                : null;
              if (raw) {
                const deduped: Announcement[] = Array.from(
                  new Map<string, Announcement>(raw.map((a) => [a.id, a])).values()
                );
                this.setStorage('announcements', deduped);
                try {
                  window.localStorage.setItem(
                    'wsf_announcements',
                    JSON.stringify(deduped)
                  );
                } catch {}
                return deduped;
              }
            }
          } catch (err) {
            console.warn('Error fetching announcements from API:', err);
          }
          return this.getAnnouncements();
        }

        if (supabase) {
          try {
            const { data, error } = await supabase
              .from('announcements')
              .select(
                'id, title, message, priority, target_type, target_role, target_college_affl_no, target_chest_no, target_stage_id, action_url, action_label, require_ack, is_active, expires_at, created_at'
              )
              .eq('is_active', true)
              .order('created_at', { ascending: false })
              .limit(50);

            if (!error && data) {
              const deduped: Announcement[] = Array.from(
                new Map<string, Announcement>(
                  (data as Announcement[]).map((a) => [a.id, a])
                ).values()
              );
              this.setStorage('announcements', deduped);
              return deduped;
            }
          } catch (err) {
            console.warn('Error fetching announcements from Supabase:', err);
          }
        }
        return this.getAnnouncements();
      },
      force,
      120_000
    );
  }

  public async createAnnouncement(data: {
    title: string;
    message: string;
    priority?: 'urgent' | 'warning' | 'info' | 'success';
    target_type?: 'global' | 'role' | 'college' | 'student' | 'stage';
    target_role?: string | null;
    target_college_affl_no?: number | null;
    target_chest_no?: string | null;
    target_stage_id?: number | null;
    action_url?: string | null;
    action_label?: string | null;
    require_ack?: boolean;
    expires_at?: string | null;
  }): Promise<{ success: boolean; announcement?: Announcement; error?: string }> {
    const newNotice: Announcement = {
      id: `ann-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      title: data.title.trim(),
      message: data.message.trim(),
      priority: data.priority || 'urgent',
      target_type: data.target_type || 'global',
      target_role: data.target_role || null,
      target_college_affl_no: data.target_college_affl_no ? Number(data.target_college_affl_no) : null,
      target_chest_no: data.target_chest_no ? data.target_chest_no.trim().toUpperCase() : null,
      target_stage_id: data.target_stage_id ? Number(data.target_stage_id) : null,
      action_url: data.action_url || null,
      action_label: data.action_label || 'View Details',
      is_active: true,
      require_ack: Boolean(data.require_ack),
      expires_at: data.expires_at || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (supabase) {
      try {
        const payload: any = {
          title: newNotice.title,
          message: newNotice.message,
          priority: newNotice.priority,
          target_type: newNotice.target_type,
          target_role: newNotice.target_role,
          target_college_affl_no: newNotice.target_college_affl_no,
          target_chest_no: newNotice.target_chest_no,
          target_stage_id: newNotice.target_stage_id,
          action_url: newNotice.action_url,
          action_label: newNotice.action_label,
          is_active: newNotice.is_active,
          require_ack: newNotice.require_ack,
          expires_at: newNotice.expires_at
        };

        const res = await this.postServerApi<{ success: boolean; data?: any }>('/api/admin/manage', {
          action: 'create_announcement',
          payload,
        });

        if (res.data) {
          newNotice.id = res.data.id;
        }
      } catch (err) {
        console.warn('Supabase create announcement notice:', err);
      }
    }

    const allStored = this.getStorage<Announcement[]>('announcements', []);
    const updated = [newNotice, ...allStored.filter(a => a.id !== newNotice.id)];
    this.setStorage('announcements', updated);
    if (this.isClient) {
      try {
        window.localStorage.setItem('wsf_announcements', JSON.stringify(updated));
      } catch (e) { }
    }

    this.entityLastFetched.delete('announcements:all');
    this.notifyAnnouncementChange();
    return { success: true, announcement: newNotice };
  }

  public async deleteAnnouncement(id: string): Promise<{ success: boolean; error?: string }> {
    const allStored = this.getStorage<Announcement[]>('announcements', []);
    const filtered = allStored.filter(a => a.id !== id);
    this.setStorage('announcements', filtered);
    if (this.isClient) {
      try {
        window.localStorage.setItem('wsf_announcements', JSON.stringify(filtered));
      } catch (e) { }
    }

    if (supabase && isUuid(id)) {
      try {
        await this.postServerApi('/api/admin/manage', {
          action: 'delete_announcement',
          id,
        });
      } catch (err) {
        console.warn('Supabase announcement delete notice:', err);
      }
    }

    this.entityLastFetched.delete('announcements:all');
    this.notifyAnnouncementChange();
    return { success: true };
  }

  // ==========================================================================
  // Special Events System (Screening & Submission)
  // ==========================================================================
  // Pre-Fest Events System (Screening & Submission)
  // ==========================================================================

  public getPreFestSettings(): any[] {
    return this.getStorage<any[]>('preFestSettings', []);
  }

  public getPreFestRegistrations(collegeAfflNo?: number): any[] {
    const all = this.getStorage<any[]>('preFestRegistrations', []);
    if (collegeAfflNo) {
      const numAffl = Number(collegeAfflNo);
      return all.filter(r => Number(r.college_affl_no) === numAffl);
    }
    return all;
  }

  public getPreFestSubmissions(collegeAfflNo?: number): any[] {
    const all = this.getStorage<any[]>('preFestSubmissions', []);
    if (collegeAfflNo) {
      const numAffl = Number(collegeAfflNo);
      return all.filter(s => Number(s.college_affl_no) === numAffl);
    }
    return all;
  }

  // Backward compatibility aliases
  public getSpecialEventSettings(): any[] { return this.getPreFestSettings(); }
  public getSpecialEventRegistrations(collegeAfflNo?: number): any[] { return this.getPreFestRegistrations(collegeAfflNo); }
  public getSpecialEventSubmissions(collegeAfflNo?: number): any[] { return this.getPreFestSubmissions(collegeAfflNo); }

  public async fetchPreFestEventsData(force = false): Promise<{
    settings: any[];
    events: any[];
    registrations: any[];
    submissions: any[];
    serverTime?: string;
    error?: string;
  }> {
    return this.dedupeInFlight('prefest', async () => {
      try {
        const res = await fetch('/api/prefest-events');
        const data = await res.json();
        if (!res.ok) {
          return { settings: [], events: [], registrations: [], submissions: [], error: data?.error || 'Failed to fetch' };
        }
        if (data.settings) {
          this.setStorage('preFestSettings', data.settings);
        }
        if (data.registrations) {
          this.setStorage('preFestRegistrations', data.registrations);
        }
        if (data.submissions) {
          this.setStorage('preFestSubmissions', data.submissions);
        }
        return data;
      } catch (err: any) {
        return { settings: [], events: [], registrations: [], submissions: [], error: err?.message || 'Network error' };
      }
    }, force);
  }

  public async fetchSpecialEventsData() { return this.fetchPreFestEventsData(); }

  public async updatePreFestSettings(payload: {
    event_type: 'SCREENING' | 'SUBMISSION';
    registration_enabled: boolean;
    registration_opens_at: string | null;
    registration_closes_at: string | null;
    fine_closes_at?: string | null;
    fine_amount?: number | null;
    youtube_submission_enabled: boolean;
    youtube_submission_opens_at: string | null;
    youtube_submission_closes_at: string | null;
    disabled_event_ids: string[];
  }): Promise<{ success: boolean; error?: string; settings?: any }> {
    try {
      // Synchronize in local storage cache for immediate client reflection
      const currentList = this.getSpecialEventSettings();
      const existingIdx = currentList.findIndex(s => s.event_type === payload.event_type);
      const updatedSetting = {
        id: existingIdx >= 0 ? currentList[existingIdx].id : `setting-${payload.event_type.toLowerCase()}`,
        ...payload,
        updated_at: new Date().toISOString()
      };
      if (existingIdx >= 0) {
        currentList[existingIdx] = updatedSetting as any;
      } else {
        currentList.push(updatedSetting as any);
      }
      this.setStorage('prefest_registration_settings', currentList);

      // If updating screening schedule, apply reg_deadline & fine_deadline across screening items
      if (payload.event_type === 'SCREENING') {
        const items = this.getItems();
        let changed = false;
        items.forEach(itm => {
          if (isScreeningEvent(itm) || itm.is_screening || (itm.mode as string) === 'screening') {
            if (payload.registration_closes_at) itm.reg_deadline = payload.registration_closes_at;
            if (payload.fine_closes_at) itm.fine_deadline = payload.fine_closes_at;
            changed = true;
          }
        });
        if (changed) this.setStorage('items', items);
      }

      const res = await fetch('/api/prefest-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_settings', payload })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to update settings' };
      }
      return { success: true, settings: data.settings || updatedSetting };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  public async updateSpecialEventSettings(payload: any) {
    return this.updatePreFestSettings(payload);
  }

  public async togglePreFestEventDisabled(
    eventType: 'SCREENING' | 'SUBMISSION',
    eventId: string,
    disabled: boolean
  ): Promise<{ success: boolean; error?: string; settings?: any }> {
    try {
      const res = await fetch('/api/prefest-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_event_disabled', event_type: eventType, event_id: eventId, disabled })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to toggle event' };
      }
      return { success: true, settings: data.settings };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  public async toggleSpecialEventDisabled(
    eventType: 'SCREENING' | 'SUBMISSION',
    eventId: string,
    disabled: boolean
  ): Promise<{ success: boolean; error?: string; settings?: any }> {
    return this.togglePreFestEventDisabled(eventType, eventId, disabled);
  }

  // --- Universal Event Deadlines & Fines System ---
  public getEventDeadlineSettings(): EventDeadlineSetting[] {
    const list = this.getStorage<EventDeadlineSetting[]>('event_deadline_settings', []);
    if (list && list.length > 0) return list;
    return DEFAULT_EVENT_DEADLINES;
  }

  public getEventDeadlineSetting(kind: EventKind): EventDeadlineSetting {
    const list = this.getEventDeadlineSettings();
    const match = list.find(s => s.event_kind === kind);
    if (match) return match;
    const fallback = list.find(s => s.event_kind === 'general');
    if (fallback) return fallback;
    return DEFAULT_EVENT_DEADLINES.find(s => s.event_kind === kind) || DEFAULT_EVENT_DEADLINES[0];
  }

  public async updateEventDeadlineSetting(setting: Partial<EventDeadlineSetting>): Promise<{ success: boolean; error?: string; setting?: EventDeadlineSetting }> {
    try {
      // Optimistic cache update
      const list = [...this.getEventDeadlineSettings()];
      const idx = list.findIndex(s => s.event_kind === setting.event_kind);
      const updated = {
        ...(idx >= 0 ? list[idx] : {}),
        ...setting,
        updated_at: new Date().toISOString()
      } as EventDeadlineSetting;
      if (idx >= 0) list[idx] = updated;
      else list.push(updated);
      this.setStorage('event_deadline_settings', list);

      // Also mirror to items / festSettings if needed
      if (setting.event_kind === 'screening') {
        const items = this.getItems();
        let changed = false;
        items.forEach(itm => {
          if (isScreeningEvent(itm) || itm.is_screening || (itm.mode as string) === 'screening') {
            if (setting.no_fine_deadline) itm.reg_deadline = setting.no_fine_deadline;
            if (setting.fine_deadline) itm.fine_deadline = setting.fine_deadline;
            changed = true;
          }
        });
        if (changed) this.setStorage('items', items);
      } else if (setting.event_kind === 'general' || setting.event_kind === 'onstage') {
        const fs = this.getFestSettings();
        if (setting.no_fine_deadline) fs.reg_deadline = setting.no_fine_deadline;
        if (setting.fine_deadline) fs.fine_deadline = setting.fine_deadline;
        this.setStorage('festSettings', fs);
      }

      const res = await fetch('/api/admin/event-deadlines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: setting })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to update deadline settings' };
      }
      this.broadcastGlobalSync('event_deadline_settings', { setting: data.setting || updated });
      if (typeof window !== 'undefined') {
        try {
          if ('BroadcastChannel' in window) {
            const bc = new BroadcastChannel('wsf_settings_sync');
            bc.postMessage({ type: 'SETTINGS_UPDATED', timestamp: Date.now() });
            setTimeout(() => bc.close(), 100);
          }
          window.dispatchEvent(new CustomEvent('wsf_settings_updated'));
        } catch { }
      }
      return { success: true, setting: data.setting || updated };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error updating deadlines' };
    }
  }

  public async registerPreFestEvent(
    eventId: string,
    collegeId?: string,
    collegeAfflNo?: number
  ): Promise<{ success: boolean; error?: string; registration?: any }> {
    try {
      const res = await fetch('/api/prefest-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'register', event_id: eventId, college_id: collegeId, college_affl_no: collegeAfflNo })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to register' };
      }
      this.broadcastGlobalSync('prefest', { eventId, action: 'register' });
      return { success: true, registration: data.registration };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  public async registerSpecialEvent(
    eventId: string,
    collegeId?: string,
    collegeAfflNo?: number
  ) {
    return this.registerPreFestEvent(eventId, collegeId, collegeAfflNo);
  }

  public async unregisterPreFestEvent(
    registrationId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/prefest-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unregister', registration_id: registrationId })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to unregister' };
      }
      this.broadcastGlobalSync('prefest', { registrationId, action: 'unregister' });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  public async unregisterSpecialEvent(registrationId: string) {
    return this.unregisterPreFestEvent(registrationId);
  }

  public async submitPreFestYouTube(
    registrationId: string,
    youtubeUrl: string
  ): Promise<{ success: boolean; error?: string; message?: string; submission?: any }> {
    try {
      const res = await fetch('/api/prefest-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit_youtube', registration_id: registrationId, youtube_url: youtubeUrl })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data?.error || 'Failed to submit YouTube video link' };
      }
      this.broadcastGlobalSync('prefest', { registrationId, action: 'submit_youtube' });
      return { success: true, message: data.message, submission: data.submission };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  }

  public async submitSpecialEventYouTube(registrationId: string, youtubeUrl: string) {
    return this.submitPreFestYouTube(registrationId, youtubeUrl);
  }

  // ==========================================
  // TOPICS MANAGEMENT & OUTING SYSTEM
  // ==========================================

  public getTopics(): Topic[] {
    const list = this.getStorage<Topic[]>('topics', []);
    const items = this.getItems();
    const itemMap = new Map<number, Item>();
    items.forEach(it => itemMap.set(Number(it.item_id), it));

    return (list || []).map(t => ({
      ...t,
      item: t.item || itemMap.get(Number(t.item_id))
    }));
  }

  public async fetchAllTopics(
    force = false,
    audience?: 'admin' | 'supervisor'
  ): Promise<Topic[]> {
    const cacheKey = audience ? `topics:${audience}` : 'topics';
    const url = audience ? `/api/topics?audience=${audience}` : '/api/topics';
    return this.dedupeInFlight(cacheKey, async () => {
      try {
        const res = await fetch(url, {
          credentials: 'same-origin',
          headers: { 'Cache-Control': 'no-cache' }
        });
        if (!res.ok) {
          console.warn('Failed to fetch topics:', res.statusText);
          return audience === 'supervisor' ? [] : this.getTopics();
        }
        const data = await res.json();
        const topics: Topic[] = data.topics || [];
        if (audience === 'supervisor') {
          return topics;
        }
        this.setStorage('topics', topics);
        return this.getTopics();
      } catch (err) {
        console.warn('Error fetching topics:', err);
        return audience === 'supervisor' ? [] : this.getTopics();
      }
    }, force);
  }

  public async createTopic(data: {
    item_id: number;
    college_affl_no?: number | null;
    outing_time: string;
    closing_time?: string | null;
    hide?: boolean;
    hide_supervisor?: boolean;
    topic?: string | null;
    description?: string | null;
  }): Promise<{ success: boolean; topic?: Topic; error?: string }> {
    try {
      const res = await fetch('/api/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const result = await res.json();
      if (!res.ok) {
        return { success: false, error: result.error || 'Failed to create topic' };
      }
      await this.fetchAllTopics();
      this.broadcastGlobalSync('topics', { action: 'create' });
      return { success: true, topic: result.topic };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error while creating topic' };
    }
  }

  public async updateTopic(
    id: number,
    data: {
      item_id?: number;
      college_affl_no?: number | null;
      outing_time?: string;
      closing_time?: string | null;
      hide?: boolean;
      hide_supervisor?: boolean;
      topic?: string | null;
      description?: string | null;
    }
  ): Promise<{ success: boolean; topic?: Topic; error?: string }> {
    try {
      const res = await fetch('/api/topics', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...data })
      });
      const result = await res.json();
      if (!res.ok) {
        return { success: false, error: result.error || 'Failed to update topic' };
      }
      await this.fetchAllTopics();
      this.broadcastGlobalSync('topics', { id, action: 'update' });
      return { success: true, topic: result.topic };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error while updating topic' };
    }
  }

  public async deleteTopic(id: number): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/topics?id=${id}`, {
        method: 'DELETE'
      });
      const result = await res.json();
      if (!res.ok) {
        return { success: false, error: result.error || 'Failed to delete topic' };
      }
      await this.fetchAllTopics();
      this.broadcastGlobalSync('topics', { id, action: 'delete' });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error while deleting topic' };
    }
  }

  public async toggleTopicHide(id: number, hide: boolean): Promise<{ success: boolean; topic?: Topic; error?: string }> {
    return this.updateTopic(id, { hide });
  }

  public async toggleTopicHideSupervisor(
    id: number,
    hide_supervisor: boolean
  ): Promise<{ success: boolean; topic?: Topic; error?: string }> {
    return this.updateTopic(id, { hide_supervisor });
  }
}

export const festService = new FestService();


