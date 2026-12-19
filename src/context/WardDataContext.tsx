import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { addDays, format, parseISO } from 'date-fns';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { useToast } from './ToastContext';
import {
  BGPatient,
  BGRecord,
  ClinicalAlert,
  Consultation,
  CriticalPatient,
  DailyDutyReport,
  DailyStatisticsReport,
  DailyVitalSign,
  DelayedTestRecord,
  DischargeRecord,
  DischargedArchiveRecord,
  DutyReport,
  ErrorReport,
  HolterRecord,
  NewVitalSignRecord,
  PatientPrefill,
  PresentDisposition,
  PresentPatient,
  ProductivityTargets,
  ViewKey,
  WeeklyTask,
} from '../types';
import { buildClinicalAlerts, normalizeName } from '../utils/clinicalAlerts';
import {
  buildTransferPatientFromPresent,
  mapVitalRecordToDutyNewPatient,
  mergeNewVitalIntoDutyReport,
  mergeTransferIntoDutyReport,
  removeTransferFromDutyReport,
} from '../utils/dutyReportSync';
import {
  computeDischargeRemoveAt,
  isNewVitalLinkedToPresent,
  isPresentPatientExpired,
  sortPresentPatients,
} from '../utils/presentPatientsHelpers';
import {
  getClinicalDayKey,
  getClinicalDayWindow,
  isInClinicalDay,
  isInClinicalDayForDate,
  parseClinicalDateTime,
} from '../utils/shiftWindow';

const DISMISSED_PRESENT_NV_KEY = 'dismissed_present_new_vital_ids';

function readDismissedNvIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_PRESENT_NV_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeDismissedNvIds(ids: Set<string>) {
  try {
    const trimmed = Array.from(ids).slice(-200);
    window.localStorage.setItem(DISMISSED_PRESENT_NV_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
}

function getActorLabel(): string {
  const user = auth.currentUser;
  if (!user) return '';
  return (user.displayName || user.email || '').trim();
}

const DEFAULT_TARGETS: ProductivityTargets = {
  ultrasound: 160,
  holterHA: 24,
  holterECG: 45,
  emg: 60,
  respiratoryFunction: 120,
  jointInjection: 30,
  bedTarget: 75,
  avgTreatmentDays: 7,
};

interface WardDataContextValue {
  // Navigation & Shared UI overlays
  currentView: ViewKey;
  navigateTo: (view: ViewKey) => void;
  prefillPatient: PatientPrefill | null;
  clearPrefill: () => void;
  handoffToModule: (view: ViewKey, patient: PatientPrefill) => void;
  isNewPatientsOpen: boolean;
  setIsNewPatientsOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;

  // Loading status
  loadingCore: boolean;

  // Live Firestore collections (100% compatible with existing schema)
  newVitals: NewVitalSignRecord[];
  newPatients24h: NewVitalSignRecord[];
  presentPatients: PresentPatient[];
  activePresentCount: number;
  currentPresentCount: number;
  criticalPatients: CriticalPatient[];
  dailyVitals: DailyVitalSign[];
  bgPatients: BGPatient[];
  bgRecordsToday: BGRecord[];
  haRecords: HolterRecord[];
  ecgRecords: HolterRecord[];
  holterRecords: HolterRecord[];
  dutyReports: DutyReport[];
  dailyDutyReports: DailyDutyReport[];
  weeklyTasks: WeeklyTask[];
  consultations: Consultation[];
  discharges: DischargeRecord[];
  delayedTests: DelayedTestRecord[];
  dischargedArchive: DischargedArchiveRecord[];
  archiveLoaded: boolean;
  archiveLoading: boolean;
  statsReports: DailyStatisticsReport[];
  targets: ProductivityTargets;
  errorReports: ErrorReport[];

  // Derived deterministic clinical intelligence
  clinicalAlerts: ClinicalAlert[];
  getLatestVitalsForPatient: (
    patientName: string,
    room?: string
  ) => {
    bloodPressure?: string;
    pulse?: string | number;
    temperature?: string | number;
    spo2?: string | number;
    timeLabel?: string;
    bgLatest?: { value: number; time: string };
  };
  resolvePatientDoctor: (patientName: string, room?: string) => string;

  // Shared mutations
  saveNewVitalRecord: (record: NewVitalSignRecord) => Promise<void>;
  deleteNewVitalRecord: (id: string) => Promise<void>;
  savePresentPatient: (
    data: {
      sourceNewVitalId?: string;
      patientName: string;
      room: string;
      birthYear?: string;
      age?: string;
      doctor?: string;
      diagnosis?: string;
      note?: string;
      admittedAt?: string;
    },
    existing?: PresentPatient | null,
    targetId?: string
  ) => Promise<void>;
  markPresentPatientDischarged: (
    patient: PresentPatient,
    options?: {
      disposition?: PresentDisposition;
      scheduledAt?: string;
      note?: string;
      doctor?: string;
      transferAt?: string;
      transferTo?: string;
      diagnosis?: string;
      reason?: string;
    }
  ) => Promise<void>;
  undoPresentPatientDischarge: (patient: PresentPatient) => Promise<void>;
  syncDischargeRecordToPresent: (opts: {
    patientName: string;
    room?: string;
    doctor?: string;
    disposition: PresentDisposition;
    scheduledAt?: string;
    date?: string;
    transferTo?: string;
  }) => Promise<boolean>;
  revertPresentDischargeByRecord: (record: {
    patientName: string;
    room?: string;
    disposition?: PresentDisposition;
    date?: string;
  }) => Promise<void>;
  deletePresentPatient: (id: string) => Promise<void>;
  syncNewPatientsToPresent: () => Promise<number>;
  loadDischargedArchive: (force?: boolean) => Promise<void>;
  readmitFromArchive: (record: DischargedArchiveRecord, overrides?: { room?: string; doctor?: string }) => Promise<string>;
  saveCriticalPatient: (
    data: Omit<CriticalPatient, 'id' | 'createdAt'>,
    existing?: CriticalPatient | null,
    targetId?: string
  ) => Promise<void>;
  deleteCriticalPatient: (id: string) => Promise<void>;
  addStatsReport: (report: Omit<DailyStatisticsReport, 'id'>, targetId?: string) => Promise<void>;
  updateStatsReport: (id: string, report: Partial<DailyStatisticsReport>) => Promise<void>;
  deleteStatsReport: (id: string) => Promise<void>;
  saveTargets: (next: ProductivityTargets) => Promise<void>;
  addErrorReports: (reports: Omit<ErrorReport, 'id' | 'created_at'>[], targetId?: string) => Promise<void>;
  updateErrorReport: (id: string, report: Partial<ErrorReport>) => Promise<void>;
  deleteErrorReport: (id: string) => Promise<void>;
}

const WardDataContext = createContext<WardDataContextValue | undefined>(undefined);

export function WardDataProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [loadingCore, setLoadingCore] = useState(true);

  const [currentView, setCurrentView] = useState<ViewKey>('dashboard');
  const [prefillPatient, setPrefillPatient] = useState<PatientPrefill | null>(null);
  const [isNewPatientsOpen, setIsNewPatientsOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [clinicalDayKey, setClinicalDayKey] = useState(() => getClinicalDayWindow().key);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [newVitalsLoaded, setNewVitalsLoaded] = useState(false);
  const [presentLoaded, setPresentLoaded] = useState(false);
  const [dischargesLoaded, setDischargesLoaded] = useState(false);
  const purgingIdsRef = useRef<Set<string>>(new Set());
  const autoSyncedNvIdsRef = useRef<Set<string>>(new Set());
  const reconciledDischargeIdsRef = useRef<Set<string>>(new Set());
  const errorReportsLoadedRef = useRef(false);
  const statsReportsLoadedRef = useRef(false);
  const targetsLoadedRef = useRef(false);
  const consultationsFetchedRef = useRef(false);
  const archiveLoadedRef = useRef(false);
  const quotaToastShownRef = useRef(false);
  const bgPatientsRef = useRef<BGPatient[]>([]);
  const needBgPatientsRef = useRef(false);
  const [needFullDutyReports, setNeedFullDutyReports] = useState(false);
  const [archiveLoaded, setArchiveLoaded] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [dischargedArchive, setDischargedArchive] = useState<DischargedArchiveRecord[]>([]);
  const [holterActiveDocs, setHolterActiveDocs] = useState<HolterRecord[]>([]);
  const [holterRecentDocs, setHolterRecentDocs] = useState<HolterRecord[]>([]);
  const [delayedPendingDocs, setDelayedPendingDocs] = useState<DelayedTestRecord[]>([]);
  const [delayedRecentDocs, setDelayedRecentDocs] = useState<DelayedTestRecord[]>([]);

  const handleListenerError = useCallback(
    (label: string, err: unknown) => {
      console.error(`Firestore ${label} error:`, err);
      const msg = err instanceof Error ? err.message : String(err);
      const code = (err as { code?: string })?.code || '';
      if (
        !quotaToastShownRef.current &&
        (code === 'resource-exhausted' || msg.includes('Quota') || msg.includes('quota'))
      ) {
        quotaToastShownRef.current = true;
        showToast(
          'Cơ sở dữ liệu đã vượt hạn mức đọc miễn phí trong ngày. Dữ liệu sẽ khôi phục khi hạn mức đặt lại hoặc nâng cấp Firestore.',
          'error'
        );
      }
    },
    [showToast]
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextKey = getClinicalDayWindow().key;
      setClinicalDayKey((prev) => (prev === nextKey ? prev : nextKey));
      setNowTick(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Live collections
  const [newVitals, setNewVitals] = useState<NewVitalSignRecord[]>([]);
  const [rawPresentPatients, setRawPresentPatients] = useState<PresentPatient[]>([]);
  const [criticalPatients, setCriticalPatients] = useState<CriticalPatient[]>([]);
  const [dailyVitals, setDailyVitals] = useState<DailyVitalSign[]>([]);
  const [bgPatients, setBgPatients] = useState<BGPatient[]>([]);
  const [bgRecordsToday, setBgRecordsToday] = useState<BGRecord[]>([]);
  const [holterRecords, setHolterRecords] = useState<HolterRecord[]>([]);
  const [dutyReports, setDutyReports] = useState<DutyReport[]>([]);
  const [weeklyTasks, setWeeklyTasks] = useState<WeeklyTask[]>([]);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [discharges, setDischarges] = useState<DischargeRecord[]>([]);
  const [delayedTests, setDelayedTests] = useState<DelayedTestRecord[]>([]);
  const [statsReports, setStatsReports] = useState<DailyStatisticsReport[]>([]);
  const [targets, setTargets] = useState<ProductivityTargets>(DEFAULT_TARGETS);
  const [errorReports, setErrorReports] = useState<ErrorReport[]>([]);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
      if (!user) {
        setLoadingCore(false);
        setNewVitalsLoaded(false);
        setPresentLoaded(false);
        setDischargesLoaded(false);
        autoSyncedNvIdsRef.current.clear();
        reconciledDischargeIdsRef.current.clear();
        errorReportsLoadedRef.current = false;
        statsReportsLoadedRef.current = false;
        targetsLoadedRef.current = false;
        consultationsFetchedRef.current = false;
        archiveLoadedRef.current = false;
        quotaToastShownRef.current = false;
        setNeedFullDutyReports(false);
        setArchiveLoaded(false);
        setArchiveLoading(false);
        setDischargedArchive([]);
        setHolterActiveDocs([]);
        setHolterRecentDocs([]);
        setDelayedPendingDocs([]);
        setDelayedRecentDocs([]);
        setNewVitals([]);
        setRawPresentPatients([]);
        setCriticalPatients([]);
        setDailyVitals([]);
        setBgPatients([]);
        setBgRecordsToday([]);
        setHolterRecords([]);
        setDutyReports([]);
        setWeeklyTasks([]);
        setConsultations([]);
        setDischarges([]);
        setDelayedTests([]);
        setStatsReports([]);
        setErrorReports([]);
      }
    });
    return () => unsub();
  }, []);

  const needDailyVitals =
    currentView === 'daily_vitals' ||
    currentView === 'present_patients' ||
    currentView === 'critical_patients';
  const needBgPatients =
    currentView === 'blood_glucose' ||
    currentView === 'present_patients' ||
    currentView === 'critical_patients' ||
    currentView === 'discharge' ||
    isSearchOpen;

  useEffect(() => {
    bgPatientsRef.current = bgPatients;
  }, [bgPatients]);

  useEffect(() => {
    needBgPatientsRef.current = needBgPatients;
  }, [needBgPatients]);
  const needBgRecordsToday =
    currentView === 'blood_glucose' || currentView === 'critical_patients';
  const needRecentHolter =
    currentView === 'holter_ha' || currentView === 'holter_ecg' || isSearchOpen;
  const needAllDelayedTests = currentView === 'delayed_test';
  const needConsultationsLive = currentView === 'consultation' || isSearchOpen;

  useEffect(() => {
    if (currentView === 'duty_report' || currentView === 'productivity') {
      setNeedFullDutyReports(true);
    }
  }, [currentView]);

  // Global keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    if (!isAuthReady) return;
    let cancelled = false;
    setLoadingCore(true);

    const unsubs: (() => void)[] = [];
    const coreLoadedKeys = new Set<string>();
    const markCoreLoaded = (key: string) => {
      coreLoadedKeys.add(key);
      if (coreLoadedKeys.size >= 3) setLoadingCore(false);
    };

    // 1. new_vs_records (DHST mới = Bệnh nhân mới)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'new_vs_records'), orderBy('datetime', 'desc'), limit(60)),
        (snap) => {
          setNewVitals(
            snap.docs.map((d) => ({ ...(d.data() as NewVitalSignRecord), id: d.id }))
          );
          setNewVitalsLoaded(true);
          markCoreLoaded('new_vs_records');
        },
        (err) => {
          handleListenerError('new_vs_records', err);
          markCoreLoaded('new_vs_records');
        }
      )
    );

    // 2. critical_patients (Bệnh nhân nặng - real-time on Dashboard)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'critical_patients'), orderBy('createdAt', 'desc'), limit(40)),
        (snap) => {
          setCriticalPatients(
            snap.docs.map((d) => ({ ...(d.data() as CriticalPatient), id: d.id }))
          );
          markCoreLoaded('critical_patients');
        },
        (err) => {
          handleListenerError('critical_patients', err);
          markCoreLoaded('critical_patients');
        }
      )
    );

    // 3. holter_records (HA & ECG): eager listener ONLY for active 'Chưa lắp' / 'Đang lắp' (recent 60 loads lazily on holter views)
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'holter_records'),
          where('status', 'in', ['Chưa lắp', 'Đang lắp']),
          limit(50)
        ),
        (snap) => {
          setHolterActiveDocs(
            snap.docs.map((d) => ({ ...(d.data() as HolterRecord), id: d.id }))
          );
          markCoreLoaded('holter_records');
        },
        (err) => {
          handleListenerError('holter_records', err);
          markCoreLoaded('holter_records');
        }
      )
    );

    // 4. weekly_tasks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'weekly_tasks'), orderBy('deadline', 'desc'), limit(40)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ ...(d.data() as WeeklyTask), id: d.id }))
            .sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));
          setWeeklyTasks(list);
        },
        (err) => handleListenerError('weekly_tasks', err)
      )
    );

    // 5. consultations: one-time bounded read for Dashboard badge (live onSnapshot attaches only on consultation view / search)
    if (!consultationsFetchedRef.current) {
      getDocs(query(collection(db, 'consultations'), orderBy('date', 'desc'), limit(40)))
        .then((snap) => {
          consultationsFetchedRef.current = true;
          setConsultations(
            snap.docs.map((d) => ({ ...(d.data() as Consultation), id: d.id }))
          );
        })
        .catch((err) => handleListenerError('consultations', err));
    }

    // 6. discharge_records
    unsubs.push(
      onSnapshot(
        query(collection(db, 'discharge_records'), orderBy('createdAt', 'desc'), limit(60)),
        (snap) => {
          setDischarges(
            snap.docs.map((d) => ({ ...(d.data() as DischargeRecord), id: d.id }))
          );
          setDischargesLoaded(true);
        },
        (err) => {
          handleListenerError('discharge_records', err);
          setDischargesLoaded(false);
        }
      )
    );

    // 7. delayed_test_records: eager listener ONLY for pending 'Chưa trả' (full recent list loads lazily on delayed_test view)
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'delayed_test_records'),
          where('status', '==', 'Chưa trả'),
          limit(40)
        ),
        (snap) => {
          setDelayedPendingDocs(
            snap.docs.map((d) => ({ ...(d.data() as DelayedTestRecord), id: d.id }))
          );
        },
        (err) => handleListenerError('delayed_test_records', err)
      )
    );

    // 8. present_patients (Danh sách bệnh hiện diện trong khoa - no orderBy so docs without createdAt are never skipped)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'present_patients'), limit(300)),
        (snap) => {
          setRawPresentPatients(
            snap.docs.map((d) => ({ ...(d.data() as PresentPatient), id: d.id }))
          );
          setPresentLoaded(true);
        },
        (err) => {
          handleListenerError('present_patients', err);
          setPresentLoaded(false);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isAuthReady, handleListenerError]);

  // duty_reports: only 2 latest docs on Dashboard; expands to 45 when opening duty_report or productivity
  useEffect(() => {
    if (!isAuthReady) return;
    const reportLimit = needFullDutyReports ? 45 : 2;
    const unsub = onSnapshot(
      query(collection(db, 'duty_reports'), orderBy('createdAt', 'desc'), limit(reportLimit)),
      (snap) => {
        const toSortKey = (d: Partial<DutyReport>) => {
          const raw = (d.date || '').trim();
          if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
          const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
          if (dmy) {
            return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
          }
          return (d.createdAt || '').slice(0, 10);
        };
        const list = snap.docs
          .map((d) => ({ ...(d.data() as DutyReport), id: d.id }))
          .sort((a, b) => {
            const ka = toSortKey(a);
            const kb = toSortKey(b);
            if (kb !== ka) return kb.localeCompare(ka);
            return (b.createdAt || '').localeCompare(a.createdAt || '');
          });
        setDutyReports(list);
      },
      (err) => handleListenerError('duty_reports', err)
    );
    return () => unsub();
  }, [isAuthReady, needFullDutyReports, handleListenerError]);

  // Merge active + lazily-loaded recent Holter docs
  useEffect(() => {
    const merged = new Map<string, HolterRecord>();
    holterRecentDocs.forEach((r) => merged.set(r.id, r));
    holterActiveDocs.forEach((r) => merged.set(r.id, r));
    setHolterRecords(Array.from(merged.values()));
  }, [holterActiveDocs, holterRecentDocs]);

  // Merge pending + lazily-loaded recent delayed tests
  useEffect(() => {
    const merged = new Map<string, DelayedTestRecord>();
    delayedRecentDocs.forEach((r) => merged.set(r.id, r));
    delayedPendingDocs.forEach((r) => merged.set(r.id, r));
    setDelayedTests(
      Array.from(merged.values()).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      )
    );
  }, [delayedPendingDocs, delayedRecentDocs]);

  // Attach recent holter_records only while viewing Holter pages or searching
  useEffect(() => {
    if (!isAuthReady || !needRecentHolter) return;
    const unsub = onSnapshot(
      query(collection(db, 'holter_records'), orderBy('scheduledDate', 'desc'), limit(60)),
      (snap) => {
        setHolterRecentDocs(
          snap.docs.map((d) => ({ ...(d.data() as HolterRecord), id: d.id }))
        );
      },
      (err) => handleListenerError('holter_records', err)
    );
    return () => unsub();
  }, [isAuthReady, needRecentHolter, handleListenerError]);

  // Attach full delayed_test_records only while viewing delayed_test page
  useEffect(() => {
    if (!isAuthReady || !needAllDelayedTests) return;
    const unsub = onSnapshot(
      query(collection(db, 'delayed_test_records'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        setDelayedRecentDocs(
          snap.docs.map((d) => ({ ...(d.data() as DelayedTestRecord), id: d.id }))
        );
      },
      (err) => handleListenerError('delayed_test_records', err)
    );
    return () => unsub();
  }, [isAuthReady, needAllDelayedTests, handleListenerError]);

  // Attach live consultations listener only while viewing consultation page or searching
  useEffect(() => {
    if (!isAuthReady || !needConsultationsLive) return;
    const unsub = onSnapshot(
      query(collection(db, 'consultations'), orderBy('date', 'desc'), limit(40)),
      (snap) => {
        consultationsFetchedRef.current = true;
        setConsultations(
          snap.docs.map((d) => ({ ...(d.data() as Consultation), id: d.id }))
        );
      },
      (err) => handleListenerError('consultations', err)
    );
    return () => unsub();
  }, [isAuthReady, needConsultationsLive, handleListenerError]);

  // Lazy-attach daily_vital_signs only while on views that need it (detaches on exit, keeping cached data)
  useEffect(() => {
    if (!isAuthReady || !needDailyVitals) return;
    const unsub = onSnapshot(
      query(collection(db, 'daily_vital_signs'), orderBy('timestamp', 'desc'), limit(100)),
      (snap) => {
        setDailyVitals(
          snap.docs.map((d) => ({ ...(d.data() as DailyVitalSign), id: d.id }))
        );
      },
      (err) => handleListenerError('daily_vital_signs', err)
    );
    return () => unsub();
  }, [isAuthReady, needDailyVitals, handleListenerError]);

  // Lazy-attach bg_patients only while on views that need it (detaches on exit, keeping cached data)
  useEffect(() => {
    if (!isAuthReady || !needBgPatients) return;
    const unsub = onSnapshot(
      query(collection(db, 'bg_patients'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setBgPatients(snap.docs.map((d) => ({ ...(d.data() as BGPatient), id: d.id })));
      },
      (err) => handleListenerError('bg_patients', err)
    );
    return () => unsub();
  }, [isAuthReady, needBgPatients, handleListenerError]);

  // Lazy-attach bg_records (today) only while on views that need it
  useEffect(() => {
    if (!isAuthReady || !needBgRecordsToday) return;
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const unsub = onSnapshot(
      query(collection(db, 'bg_records'), where('date', '==', todayStr), limit(150)),
      (snap) => {
        setBgRecordsToday(snap.docs.map((d) => ({ ...(d.data() as BGRecord), id: d.id })));
      },
      (err) => handleListenerError('bg_records', err)
    );
    return () => unsub();
  }, [isAuthReady, needBgRecordsToday, handleListenerError]);

  // Lazy-load daily_statistics_reports and productivity_targets only when opening the productivity view
  useEffect(() => {
    if (!isAuthReady || currentView !== 'productivity') return;
    let cancelled = false;
    if (!statsReportsLoadedRef.current) {
      getDocs(query(collection(db, 'daily_statistics_reports'), orderBy('date', 'desc'), limit(60)))
        .then((snap) => {
          if (cancelled) return;
          statsReportsLoadedRef.current = true;
          const list = snap.docs
            .map((d) => ({ ...(d.data() as DailyStatisticsReport), id: d.id }))
            .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          setStatsReports(list);
        })
        .catch((err) => handleListenerError('daily_statistics_reports', err));
    }
    if (!targetsLoadedRef.current) {
      getDoc(doc(db, 'productivity_targets', 'targets'))
        .then((snap) => {
          if (cancelled) return;
          targetsLoadedRef.current = true;
          if (snap.exists()) {
            setTargets({ ...DEFAULT_TARGETS, ...(snap.data() as ProductivityTargets) });
          }
        })
        .catch((err) => handleListenerError('productivity_targets', err));
    }
    return () => {
      cancelled = true;
    };
  }, [isAuthReady, currentView, handleListenerError]);

  // Lazy-load error_reports only when opening the error_report view
  useEffect(() => {
    if (!isAuthReady || currentView !== 'error_report' || errorReportsLoadedRef.current) return;
    let cancelled = false;
    getDocs(query(collection(db, 'error_reports'), orderBy('created_at', 'desc'), limit(60)))
      .then((snap) => {
        if (cancelled) return;
        errorReportsLoadedRef.current = true;
        setErrorReports(snap.docs.map((d) => ({ ...(d.data() as ErrorReport), id: d.id })));
      })
      .catch((err) => handleListenerError('error_reports', err));
    return () => {
      cancelled = true;
    };
  }, [isAuthReady, currentView, handleListenerError]);

  const doesDischargeMatchPresent = useCallback(
    (d: DischargeRecord, p: PresentPatient, hasDuplicateNameInPresent: boolean): boolean => {
      if (normalizeName(d.patientName) !== normalizeName(p.patientName)) {
        return false;
      }
      if (hasDuplicateNameInPresent && d.room?.trim() && p.room?.trim()) {
        if (d.room.trim().toLowerCase() !== p.room.trim().toLowerCase()) {
          return false;
        }
      }
      if (d.admittedAt && p.admittedAt && d.admittedAt !== p.admittedAt) {
        const dAdmit = parseClinicalDateTime(d.admittedAt);
        const pAdmit = parseClinicalDateTime(p.admittedAt);
        if (dAdmit && pAdmit && Math.abs(dAdmit.getTime() - pAdmit.getTime()) > 60_000) {
          return false;
        }
      }
      const pAdmitDt = parseClinicalDateTime(p.admittedAt || p.createdAt);
      if (!pAdmitDt) return false;

      const dSchedStr =
        d.scheduledAt || (d.date ? `${d.date}T${d.dischargeTime || '08:30'}` : '');
      const dSchedDt = parseClinicalDateTime(dSchedStr);
      const dEventDt = parseClinicalDateTime(d.createdAt || dSchedStr);
      const latestSignalMs = Math.max(
        dEventDt ? dEventDt.getTime() : 0,
        dSchedDt ? dSchedDt.getTime() : 0
      );
      if (!latestSignalMs) return false;
      return latestSignalMs >= pAdmitDt.getTime();
    },
    []
  );

  const isPresentExpiredEffective = useCallback(
    (p: PresentPatient, now: Date): boolean => {
      if (p.status !== 'discharged') return false;
      if (isPresentPatientExpired(p, now)) return true;

      if (p.transferAt) {
        const tDt = parseClinicalDateTime(p.transferAt);
        if (tDt && now.getTime() >= tDt.getTime()) return true;
      }

      const pDisp = p.disposition || 'discharge';
      const targetNorm = normalizeName(p.patientName);
      const dupCount = rawPresentPatients.filter(
        (other) => normalizeName(other.patientName) === targetNorm
      ).length;

      return discharges.some((d) => {
        if ((d.disposition || 'discharge') !== pDisp) return false;
        if (!doesDischargeMatchPresent(d, p, dupCount > 1)) return false;
        const schedStr =
          d.scheduledAt || (d.date ? `${d.date}T${d.dischargeTime || '08:30'}` : '');
        const schedDt = parseClinicalDateTime(schedStr);
        return !!schedDt && now.getTime() >= schedDt.getTime();
      });
    },
    [discharges, rawPresentPatients, doesDischargeMatchPresent]
  );

  const isNewVitalAlreadyDischarged = useCallback(
    (r: NewVitalSignRecord, now: Date): boolean => {
      const rNorm = normalizeName(r.patientName);
      if (!rNorm) return false;
      const rAdmitDt = parseClinicalDateTime(r.datetime);
      if (!rAdmitDt) return false;

      return discharges.some((d) => {
        if (normalizeName(d.patientName) !== rNorm) return false;
        const dSchedStr =
          d.scheduledAt || (d.date ? `${d.date}T${d.dischargeTime || '08:30'}` : '');
        const dSchedDt = parseClinicalDateTime(dSchedStr);
        const dEventDt = parseClinicalDateTime(d.createdAt || dSchedStr);
        const latestSignalMs = Math.max(
          dEventDt ? dEventDt.getTime() : 0,
          dSchedDt ? dSchedDt.getTime() : 0
        );
        if (!latestSignalMs || latestSignalMs < rAdmitDt.getTime()) return false;
        return !!dSchedDt && now.getTime() >= dSchedDt.getTime();
      });
    },
    [discharges]
  );

  // Reconcile active present_patients that already have a matching discharge_records entry
  useEffect(() => {
    if (
      !isAuthReady ||
      !presentLoaded ||
      !dischargesLoaded ||
      rawPresentPatients.length === 0 ||
      discharges.length === 0
    ) {
      return;
    }

    const now = new Date(nowTick);
    const nowIso = now.toISOString();
    const dismissed = readDismissedNvIds();
    let dismissedChanged = false;

    discharges.forEach((d) => {
      if (reconciledDischargeIdsRef.current.has(d.id)) return;
      const targetNorm = normalizeName(d.patientName);
      if (!targetNorm) return;

      const dupCount = rawPresentPatients.filter(
        (other) => normalizeName(other.patientName) === targetNorm
      ).length;

      const matchedActive = rawPresentPatients.find(
        (p) => p.status === 'active' && doesDischargeMatchPresent(d, p, dupCount > 1)
      );
      if (!matchedActive) return;

      reconciledDischargeIdsRef.current.add(d.id);

      const schedStr =
        d.scheduledAt || (d.date ? `${d.date}T${d.dischargeTime || '08:30'}` : '');
      const removeAtDate = computeDischargeRemoveAt(
        schedStr,
        d.createdAt ? new Date(d.createdAt) : now
      );

      if (now.getTime() >= removeAtDate.getTime()) {
        if (purgingIdsRef.current.has(matchedActive.id)) return;
        purgingIdsRef.current.add(matchedActive.id);
        if (matchedActive.sourceNewVitalId) {
          dismissed.add(matchedActive.sourceNewVitalId);
          dismissedChanged = true;
        }
        const disp: PresentDisposition = d.disposition || 'discharge';
        const stamp = (schedStr || d.createdAt || nowIso).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || 'x';
        const archiveId = `${matchedActive.id}_${stamp}`;
        const archivePayload: Record<string, any> = {
          sourcePresentId: matchedActive.id,
          patientName: matchedActive.patientName,
          room: matchedActive.room || '',
          disposition: disp,
          archivedAt: nowIso,
          archivedDate: format(now, 'yyyy-MM-dd'),
        };
        if (matchedActive.birthYear) archivePayload.birthYear = matchedActive.birthYear;
        if (matchedActive.age) archivePayload.age = matchedActive.age;
        if (d.doctor?.trim() || matchedActive.doctor) {
          archivePayload.doctor = d.doctor?.trim() || matchedActive.doctor;
        }
        if (matchedActive.diagnosis) archivePayload.diagnosis = matchedActive.diagnosis;
        if (matchedActive.note) archivePayload.note = matchedActive.note;
        if (matchedActive.admittedAt) archivePayload.admittedAt = matchedActive.admittedAt;
        if (d.createdAt) archivePayload.dischargedAt = d.createdAt;
        if (d.transferTo?.trim()) archivePayload.transferTo = d.transferTo.trim();

        setDoc(doc(db, 'discharged_archive', archiveId), archivePayload, { merge: true })
          .then(() => {
            if (archiveLoadedRef.current) {
              setDischargedArchive((prev) => [
                { ...(archivePayload as DischargedArchiveRecord), id: archiveId },
                ...prev.filter((item) => item.id !== archiveId),
              ]);
            }
            return deleteDoc(doc(db, 'present_patients', matchedActive.id));
          })
          .then(() => cleanupBloodGlucoseForPresent(matchedActive, rawPresentPatients))
          .catch((err) => {
            purgingIdsRef.current.delete(matchedActive.id);
            reconciledDischargeIdsRef.current.delete(d.id);
            console.error('Failed to reconcile-archive discharged present patient:', err);
          });
      } else {
        const disp: PresentDisposition = d.disposition || 'discharge';
        const patch: Record<string, any> = {
          status: 'discharged',
          disposition: disp,
          dischargedAt: d.createdAt || nowIso,
          removeAt: removeAtDate.toISOString(),
          updatedAt: nowIso,
        };
        if (d.doctor?.trim()) patch.doctor = d.doctor.trim();
        if (disp === 'transfer_dept' || disp === 'transfer_hosp') {
          if (d.transferTo?.trim()) patch.transferTo = d.transferTo.trim();
          if (schedStr) patch.transferAt = schedStr;
        }
        updateDoc(doc(db, 'present_patients', matchedActive.id), patch).catch((err) => {
          reconciledDischargeIdsRef.current.delete(d.id);
          console.error('Failed to reconcile discharged present patient:', err);
        });
      }
    });

    if (dismissedChanged) {
      writeDismissedNvIds(dismissed);
    }
  }, [
    isAuthReady,
    presentLoaded,
    dischargesLoaded,
    rawPresentPatients,
    discharges,
    nowTick,
    doesDischargeMatchPresent,
  ]);

  // Auto-purge discharged/transferred patients as soon as their scheduled removal time passes (archiving first so readmission lookup stays safe)
  useEffect(() => {
    if (!isAuthReady || rawPresentPatients.length === 0) return;
    const now = new Date(nowTick);
    const expired = rawPresentPatients.filter(
      (p) => isPresentExpiredEffective(p, now) && !purgingIdsRef.current.has(p.id)
    );
    if (expired.length === 0) return;

    const nowIso = now.toISOString();
    const todayStr = format(now, 'yyyy-MM-dd');
    const dismissed = readDismissedNvIds();
    let dismissedChanged = false;
    expired.forEach((p) => {
      purgingIdsRef.current.add(p.id);
      if (p.sourceNewVitalId) {
        dismissed.add(p.sourceNewVitalId);
        dismissedChanged = true;
      }
    });
    if (dismissedChanged) {
      writeDismissedNvIds(dismissed);
    }

    Promise.all(
      expired.map((p) => {
        const stamp = (p.removeAt || p.dischargedAt || p.admittedAt || todayStr)
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 16) || 'x';
        const archiveId = `${p.id}_${stamp}`;
        const archivePayload: Record<string, any> = {
          sourcePresentId: p.id,
          patientName: p.patientName,
          room: p.room || '',
          disposition: p.disposition || 'discharge',
          archivedAt: nowIso,
          archivedDate: todayStr,
        };
        if (p.birthYear) archivePayload.birthYear = p.birthYear;
        if (p.age) archivePayload.age = p.age;
        if (p.doctor) archivePayload.doctor = p.doctor;
        if (p.diagnosis) archivePayload.diagnosis = p.diagnosis;
        if (p.note) archivePayload.note = p.note;
        if (p.transferTo) archivePayload.transferTo = p.transferTo;
        if (p.transferReason) archivePayload.transferReason = p.transferReason;
        if (p.admittedAt) archivePayload.admittedAt = p.admittedAt;
        if (p.dischargedAt) archivePayload.dischargedAt = p.dischargedAt;

        return setDoc(doc(db, 'discharged_archive', archiveId), archivePayload, { merge: true })
          .then(() => {
            if (archiveLoadedRef.current) {
              setDischargedArchive((prev) => [
                { ...(archivePayload as DischargedArchiveRecord), id: archiveId },
                ...prev.filter((item) => item.id !== archiveId),
              ]);
            }
            return deleteDoc(doc(db, 'present_patients', p.id));
          })
          .then(() => cleanupBloodGlucoseForPresent(p, rawPresentPatients))
          .catch((err) => {
            purgingIdsRef.current.delete(p.id);
            console.error('Failed to auto-archive & purge present patient:', err);
          });
      })
    );
  }, [isAuthReady, rawPresentPatients, nowTick, isPresentExpiredEffective]);

  const presentPatients = useMemo(() => {
    const now = new Date(nowTick);
    return sortPresentPatients(
      rawPresentPatients.filter((p) => !isPresentExpiredEffective(p, now))
    );
  }, [rawPresentPatients, nowTick, isPresentExpiredEffective]);

  const activePresentCount = useMemo(
    () => presentPatients.filter((p) => p.status === 'active').length,
    [presentPatients]
  );

  // Bệnh hiện diện thực tế: tính cả Đang điều trị + Ra viện dự kiến (chưa rời khoa), không tính đã Chuyển khoa/Chuyển viện
  const currentPresentCount = useMemo(
    () =>
      presentPatients.filter(
        (p) =>
          p.status === 'active' ||
          (p.status === 'discharged' &&
            p.disposition !== 'transfer_dept' &&
            p.disposition !== 'transfer_hosp')
      ).length,
    [presentPatients]
  );

  const haRecords = useMemo(
    () =>
      holterRecords.filter((r) => String(r.type || '').trim().toUpperCase() === 'HA'),
    [holterRecords]
  );

  const ecgRecords = useMemo(
    () =>
      holterRecords.filter((r) => String(r.type || '').trim().toUpperCase() === 'ECG'),
    [holterRecords]
  );

  const newPatients24h = useMemo(() => {
    void clinicalDayKey;
    return newVitals.filter((r) => isInClinicalDay(r.datetime));
  }, [newVitals, clinicalDayKey]);

  // Automatically push today's new patients into present_patients once snapshots are loaded
  useEffect(() => {
    if (
      !isAuthReady ||
      !newVitalsLoaded ||
      !presentLoaded ||
      !dischargesLoaded ||
      newPatients24h.length === 0
    ) {
      return;
    }
    const now = new Date(nowTick);
    const dismissed = readDismissedNvIds();
    const toSync = newPatients24h.filter((r) => {
      if (!normalizeName(r.patientName)) return false;
      if (autoSyncedNvIdsRef.current.has(r.id)) return false;
      if (dismissed.has(r.id)) return false;
      if (isNewVitalAlreadyDischarged(r, now)) return false;
      return !rawPresentPatients.some((p) => isNewVitalLinkedToPresent(r, p));
    });
    if (toSync.length === 0) return;

    const nowIso = new Date().toISOString();
    toSync.forEach((r) => {
      autoSyncedNvIdsRef.current.add(r.id);
      const payload: Record<string, any> = {
        sourceNewVitalId: r.id,
        patientName: r.patientName.trim(),
        room: (r.room || '').trim(),
        status: 'active',
        admittedAt: r.datetime || nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (r.birthYear?.trim()) payload.birthYear = r.birthYear.trim();
      if (r.age?.trim()) payload.age = r.age.trim();
      if (r.doctor?.trim()) payload.doctor = r.doctor.trim();
      if (r.diagnosis?.trim()) payload.diagnosis = r.diagnosis.trim();
      if (r.note?.trim()) payload.note = r.note.trim();

      setDoc(doc(db, 'present_patients', `nv_${r.id}`), payload, { merge: true }).catch((err) => {
        autoSyncedNvIdsRef.current.delete(r.id);
        console.error('Auto-sync newPatients24h to present_patients error:', err);
      });
    });
  }, [
    isAuthReady,
    newVitalsLoaded,
    presentLoaded,
    dischargesLoaded,
    newPatients24h,
    rawPresentPatients,
    nowTick,
    isNewVitalAlreadyDischarged,
  ]);

  const dailyDutyReports: DailyDutyReport[] = useMemo(() => {
    return [...dutyReports]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        id: r.id,
        date: r.date,
        patientRemaining: parseInt(r.stats?.remaining || '0', 10) || 0,
        patientIn: parseInt(r.stats?.in || '0', 10) || 0,
        patientOut: parseInt(r.stats?.out || '0', 10) || 0,
      }));
  }, [dutyReports]);

  const clinicalAlerts = useMemo(
    () =>
      buildClinicalAlerts({
        dailyVitals,
        newVitals,
        bgPatients,
        bgRecordsToday,
        holterRecords,
        delayedTests,
      }),
    [dailyVitals, newVitals, bgPatients, bgRecordsToday, holterRecords, delayedTests]
  );

  const getLatestVitalsForPatient = useCallback(
    (patientName: string, room?: string) => {
      const targetNorm = normalizeName(patientName);
      const targetRoom = (room || '').trim().toLowerCase();

      const matchFn = (name?: string, r?: string) => {
        if (!targetNorm) return false;
        const n = normalizeName(name);
        if (n === targetNorm) return true;
        if (targetRoom && r && r.trim().toLowerCase() === targetRoom && (n.includes(targetNorm) || targetNorm.includes(n))) {
          return true;
        }
        return false;
      };

      const dailyMatch = dailyVitals.find((v) => matchFn(v.patientName, v.room));
      const newMatch = newVitals.find((v) => matchFn(v.patientName, v.room));

      // Latest BG today for matching BGPatient
      const bgPat = bgPatients.find((p) => matchFn(p.name, p.room));
      let bgLatest: { value: number; time: string } | undefined;
      if (bgPat) {
        const recs = bgRecordsToday
          .filter((r) => r.patientId === bgPat.id && r.testResult !== '' && r.testResult !== undefined)
          .sort((a, b) => (b.time || '').localeCompare(a.time || ''));
        if (recs[0] && Number(recs[0].testResult) > 0) {
          bgLatest = { value: Number(recs[0].testResult), time: recs[0].time };
        }
      }

      if (dailyMatch) {
        return {
          bloodPressure: dailyMatch.bloodPressure,
          pulse: dailyMatch.pulse,
          temperature: dailyMatch.temperature,
          spo2: dailyMatch.spo2,
          timeLabel: `${dailyMatch.time} ${dailyMatch.date.slice(5).split('-').reverse().join('/')}`,
          bgLatest,
        };
      }
      if (newMatch) {
        const dt = newMatch.datetime ? parseISO(newMatch.datetime) : null;
        return {
          bloodPressure: newMatch.bloodPressure,
          pulse: newMatch.pulse,
          temperature: newMatch.temperature,
          spo2: newMatch.spO2,
          timeLabel: dt && !isNaN(dt.getTime()) ? format(dt, 'HH:mm dd/MM') : undefined,
          bgLatest,
        };
      }
      return { bgLatest };
    },
    [dailyVitals, newVitals, bgPatients, bgRecordsToday]
  );

  const resolvePatientDoctor = useCallback(
    (patientName: string, room?: string): string => {
      const targetNorm = normalizeName(patientName);
      if (!targetNorm) return '';
      const targetRoom = (room || '').trim().toLowerCase();

      const pickFromList = <T extends { doctor?: string; room?: string }>(
        items: T[],
        getName: (item: T) => string | undefined
      ): string => {
        const matches = items.filter(
          (item) => normalizeName(getName(item)) === targetNorm && Boolean(item.doctor?.trim())
        );
        if (matches.length === 0) return '';
        if (targetRoom) {
          const roomMatch = matches.find(
            (item) => (item.room || '').trim().toLowerCase() === targetRoom
          );
          if (roomMatch?.doctor?.trim()) return roomMatch.doctor.trim();
        }
        return matches[0].doctor?.trim() || '';
      };

      return (
        pickFromList(presentPatients, (p) => p.patientName) ||
        pickFromList(newVitals, (v) => v.patientName) ||
        pickFromList(bgPatients, (b) => b.name) ||
        pickFromList(criticalPatients, (c) => c.patientName) ||
        ''
      );
    },
    [presentPatients, newVitals, bgPatients, criticalPatients]
  );

  const navigateTo = useCallback((view: ViewKey) => {
    setCurrentView(view);
  }, []);

  const clearPrefill = useCallback(() => {
    setPrefillPatient(null);
  }, []);

  const handoffToModule = useCallback((view: ViewKey, patient: PatientPrefill) => {
    setPrefillPatient(patient);
    setIsNewPatientsOpen(false);
    setCurrentView(view);
  }, []);

  // Shared mutations
  const saveNewVitalRecord = async (record: NewVitalSignRecord) => {
    const clean: Record<string, any> = {
      id: record.id,
      patientName: record.patientName.trim(),
      room: record.room.trim(),
      datetime: record.datetime,
      bloodPressure: record.bloodPressure.trim(),
      pulse: record.pulse,
      temperature: record.temperature,
      spO2: record.spO2,
      note: record.note.trim(),
    };
    if (record.birthYear?.trim()) clean.birthYear = record.birthYear.trim();
    if (record.age?.trim()) clean.age = record.age.trim();
    if (record.doctor?.trim()) clean.doctor = record.doctor.trim();
    if (record.diagnosis?.trim()) clean.diagnosis = record.diagnosis.trim();
    if (record.phone?.trim()) clean.phone = record.phone.trim();
    const actor = getActorLabel();
    clean.updatedAt = new Date().toISOString();
    if (actor) clean.updatedBy = actor;
    await setDoc(doc(db, 'new_vs_records', record.id), clean);

    // Non-destructively sync into existing duty report(s) for the same 7h-7h clinical shift
    const shiftDate = getClinicalDayKey(record.datetime);
    if (shiftDate && shiftDate !== 'Khác') {
      try {
        const snap = await getDocs(
          query(collection(db, 'duty_reports'), where('date', '==', shiftDate))
        );
        await Promise.all(
          snap.docs.map(async (reportDoc) => {
            const reportData = {
              ...(reportDoc.data() as DutyReport),
              id: reportDoc.id,
            };
            const merged = mergeNewVitalIntoDutyReport(reportData, record);
            if (merged.changed) {
              await updateDoc(doc(db, 'duty_reports', reportDoc.id), {
                newPatients: merged.newPatients,
                stats: merged.stats,
              });
            }
          })
        );
      } catch (syncErr) {
        console.error('Auto-sync duty report error:', syncErr);
      }
    }

    // Automatically ensure newly admitted patients are included in present_patients
    try {
      const targetName = normalizeName(record.patientName);
      const isExistingVital = newVitals.some((v) => v.id === record.id);
      const alreadyLinked = rawPresentPatients.some((p) => isNewVitalLinkedToPresent(record, p));
      const shouldAutoPush =
        !!targetName && !alreadyLinked && (!isExistingVital || isInClinicalDay(record.datetime));
      if (shouldAutoPush) {
        const dismissed = readDismissedNvIds();
        if (dismissed.delete(record.id)) {
          writeDismissedNvIds(dismissed);
        }
        autoSyncedNvIdsRef.current.add(record.id);
        const nowIso = new Date().toISOString();
        const presentPayload: Record<string, any> = {
          sourceNewVitalId: record.id,
          patientName: record.patientName.trim(),
          room: record.room.trim(),
          status: 'active',
          admittedAt: record.datetime || nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        if (record.birthYear?.trim()) presentPayload.birthYear = record.birthYear.trim();
        if (record.age?.trim()) presentPayload.age = record.age.trim();
        if (record.doctor?.trim()) presentPayload.doctor = record.doctor.trim();
        if (record.diagnosis?.trim()) presentPayload.diagnosis = record.diagnosis.trim();
        if (record.note?.trim()) presentPayload.note = record.note.trim();
        await setDoc(doc(db, 'present_patients', `nv_${record.id}`), presentPayload, {
          merge: true,
        });
      }
    } catch (presentSyncErr) {
      console.error('Auto-sync present patient error:', presentSyncErr);
    }
  };

  const deleteNewVitalRecord = async (id: string) => {
    await deleteDoc(doc(db, 'new_vs_records', id));
  };

  const savePresentPatient = async (
    data: {
      sourceNewVitalId?: string;
      patientName: string;
      room: string;
      birthYear?: string;
      age?: string;
      doctor?: string;
      diagnosis?: string;
      note?: string;
      admittedAt?: string;
    },
    existing?: PresentPatient | null,
    targetId?: string
  ) => {
    const nowIso = new Date().toISOString();
    const clean: Record<string, any> = {
      patientName: data.patientName.trim(),
      room: data.room.trim(),
      status: existing?.status || 'active',
      admittedAt: data.admittedAt || existing?.admittedAt || nowIso,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    const actor = getActorLabel();
    if (actor) clean.updatedBy = actor;
    const sourceVitalId = data.sourceNewVitalId || existing?.sourceNewVitalId;
    if (sourceVitalId) clean.sourceNewVitalId = sourceVitalId;
    if (data.birthYear?.trim()) clean.birthYear = data.birthYear.trim();
    if (data.age?.trim()) clean.age = data.age.trim();
    if (data.doctor?.trim()) clean.doctor = data.doctor.trim();
    if (data.diagnosis?.trim()) clean.diagnosis = data.diagnosis.trim();
    if (data.note?.trim()) clean.note = data.note.trim();
    if (existing?.dischargedAt) clean.dischargedAt = existing.dischargedAt;
    if (existing?.removeAt) clean.removeAt = existing.removeAt;

    try {
      const docId = existing?.id || targetId;
      if (docId) {
        await setDoc(doc(db, 'present_patients', docId), clean, { merge: !!targetId && !existing });
      } else {
        await addDoc(collection(db, 'present_patients'), clean);
      }
    } catch (error) {
      handleFirestoreError(
        error,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        'present_patients'
      );
    }
  };

  const markPresentPatientDischarged = async (
    patient: PresentPatient,
    options?: {
      disposition?: PresentDisposition;
      scheduledAt?: string;
      note?: string;
      doctor?: string;
      transferAt?: string;
      transferTo?: string;
      diagnosis?: string;
      reason?: string;
    }
  ) => {
    const now = new Date();
    const nowIso = now.toISOString();
    const disposition: PresentDisposition = options?.disposition || 'discharge';
    const resolvedDoctor = (
      options?.doctor !== undefined
        ? options.doctor
        : patient.doctor || resolvePatientDoctor(patient.patientName, patient.room)
    ).trim();

    if (disposition === 'transfer_dept' || disposition === 'transfer_hosp') {
      const transferAt = options?.transferAt || format(now, "yyyy-MM-dd'T'HH:mm");
      const shiftDate = getClinicalDayKey(transferAt);
      const transferTo = (options?.transferTo || '').trim();
      const diagnosis = (
        options?.diagnosis !== undefined ? options.diagnosis : patient.diagnosis || ''
      ).trim();
      const reason = (options?.reason || '').trim();

      const removeAtDate = computeDischargeRemoveAt(transferAt, now);
      const removeAtIso = removeAtDate.toISOString();

      try {
        const updatePayload: Record<string, any> = {
          status: 'discharged',
          disposition,
          transferTo,
          transferReason: reason,
          transferAt,
          dischargedAt: nowIso,
          removeAt: removeAtIso,
          updatedAt: nowIso,
        };
        if (options?.doctor !== undefined || resolvedDoctor) {
          updatePayload.doctor = resolvedDoctor;
        }
        if (diagnosis) {
          updatePayload.diagnosis = diagnosis;
        }
        if (shiftDate && shiftDate !== 'Khác') {
          updatePayload.transferReportSyncedDate = shiftDate;
        }
        await updateDoc(doc(db, 'present_patients', patient.id), updatePayload);

        const [tDatePart, tTimePart] = transferAt.split('T');
        const transferDate = /^\d{4}-\d{2}-\d{2}$/.test(tDatePart || '')
          ? tDatePart
          : format(now, 'yyyy-MM-dd');
        const transferTime = /^\d{2}:\d{2}/.test(tTimePart || '')
          ? tTimePart.slice(0, 5)
          : format(now, 'HH:mm');
        const transferScheduledAt = `${transferDate}T${transferTime}`;
        const targetName = normalizeName(patient.patientName);
        const admitIso = patient.admittedAt || patient.createdAt;
        const transferNote = [diagnosis, reason].filter(Boolean).join(' · ');

        const existingTransferDischarge = discharges.find(
          (d) =>
            d.date === transferDate &&
            normalizeName(d.patientName) === targetName &&
            (d.disposition || 'discharge') === disposition
        );
        if (!existingTransferDischarge) {
          await addDoc(collection(db, 'discharge_records'), {
            patientName: patient.patientName.trim(),
            room: (patient.room || '').trim(),
            doctor: resolvedDoctor,
            note: transferNote,
            date: transferDate,
            dischargeTime: transferTime,
            scheduledAt: transferScheduledAt,
            disposition,
            transferTo,
            isSuddenDischarge: false,
            ...(admitIso ? { admittedAt: admitIso } : {}),
            createdAt: nowIso,
          });
        } else {
          await updateDoc(doc(db, 'discharge_records', existingTransferDischarge.id), {
            transferTo,
            note: transferNote,
            dischargeTime: transferTime,
            scheduledAt: transferScheduledAt,
            disposition,
            ...(options?.doctor !== undefined || (resolvedDoctor && !existingTransferDischarge.doctor)
              ? { doctor: resolvedDoctor }
              : {}),
            ...(admitIso && !existingTransferDischarge.admittedAt ? { admittedAt: admitIso } : {}),
          });
        }

        if (shiftDate && shiftDate !== 'Khác') {
          const transferRow = buildTransferPatientFromPresent(patient, {
            transferType: disposition,
            transferTo,
            diagnosis,
            reason,
          });
          const snap = await getDocs(
            query(collection(db, 'duty_reports'), where('date', '==', shiftDate))
          );
          if (snap.docs.length > 0) {
            await Promise.all(
              snap.docs.map(async (reportDoc) => {
                const reportData = {
                  ...(reportDoc.data() as DutyReport),
                  id: reportDoc.id,
                };
                const merged = mergeTransferIntoDutyReport(reportData, transferRow);
                if (merged.changed) {
                  await updateDoc(doc(db, 'duty_reports', reportDoc.id), {
                    transferPatients: merged.transferPatients,
                    stats: merged.stats,
                  });
                }
              })
            );
          } else {
            const prevReport =
              dutyReports.find((r) => r.date < shiftDate) || dutyReports[0];
            const prevRemaining = prevReport?.stats?.remaining || '';
            const oldNum = parseInt(prevRemaining, 10);
            const autoNewPatients = newVitals
              .filter((r) => isInClinicalDayForDate(r.datetime, shiftDate))
              .map((r, idx) => mapVitalRecordToDutyNewPatient(r, idx));
            const inCount = autoNewPatients.length;
            const tdCount = disposition === 'transfer_dept' ? 1 : 0;
            const thCount = disposition === 'transfer_hosp' ? 1 : 0;
            const computedRem = !isNaN(oldNum)
              ? String(Math.max(0, oldNum + inCount - tdCount - thCount))
              : '';

            await addDoc(collection(db, 'duty_reports'), {
              date: shiftDate,
              leaderDoctor: '',
              doctor: '',
              nurses: '',
              stats: {
                old: prevRemaining,
                in: inCount > 0 ? String(inCount) : '',
                out: '',
                transferDept: String(tdCount),
                transferHosp: String(thCount),
                remaining: computedRem,
              },
              transferPatients: [transferRow],
              progressPatients: [],
              newPatients: autoNewPatients,
              otherIssues: 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ',
              signature: '',
              createdAt: nowIso,
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `present_patients/${patient.id}`);
      }
      return;
    }

    const defaultTomorrow = format(addDays(now, 1), 'yyyy-MM-dd');
    const rawScheduled = options?.scheduledAt || `${defaultTomorrow}T08:30`;
    const [schedDatePart, schedTimePart] = rawScheduled.split('T');
    const dischargeDate = /^\d{4}-\d{2}-\d{2}$/.test(schedDatePart || '')
      ? schedDatePart
      : defaultTomorrow;
    const dischargeTime = /^\d{2}:\d{2}/.test(schedTimePart || '')
      ? schedTimePart.slice(0, 5)
      : '08:30';
    const scheduledAt = `${dischargeDate}T${dischargeTime}`;

    // Push out of present_patients right after the scheduled discharge time
    const removeAtDate = computeDischargeRemoveAt(scheduledAt, now);
    const removeAtIso = removeAtDate.toISOString();

    const finalNote = (options?.note !== undefined ? options.note : patient.diagnosis || '').trim();

    try {
      await updateDoc(doc(db, 'present_patients', patient.id), {
        status: 'discharged',
        disposition: 'discharge',
        ...(options?.doctor !== undefined || resolvedDoctor ? { doctor: resolvedDoctor } : {}),
        dischargedAt: nowIso,
        removeAt: removeAtIso,
        updatedAt: nowIso,
      });

      const targetName = normalizeName(patient.patientName);
      const admitIso = patient.admittedAt || patient.createdAt;
      const isSuddenDischarge = dischargeDate <= format(now, 'yyyy-MM-dd');
      const existingDischarge = discharges.find(
        (d) => d.date === dischargeDate && normalizeName(d.patientName) === targetName
      );
      if (!existingDischarge) {
        await addDoc(collection(db, 'discharge_records'), {
          patientName: patient.patientName.trim(),
          room: (patient.room || '').trim(),
          doctor: resolvedDoctor,
          note: finalNote,
          date: dischargeDate,
          dischargeTime,
          scheduledAt,
          isSuddenDischarge,
          ...(admitIso ? { admittedAt: admitIso } : {}),
          createdAt: nowIso,
        });
      } else {
        const patch: Record<string, any> = {};
        if (admitIso && !existingDischarge.admittedAt) {
          patch.admittedAt = admitIso;
        }
        if (options?.doctor !== undefined || (resolvedDoctor && !existingDischarge.doctor)) {
          patch.doctor = resolvedDoctor;
        }
        if (Object.keys(patch).length > 0) {
          await updateDoc(doc(db, 'discharge_records', existingDischarge.id), patch);
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `present_patients/${patient.id}`);
    }
  };

  const undoPresentPatientDischarge = async (patient: PresentPatient) => {
    try {
      const wasTransfer =
        patient.disposition === 'transfer_dept' || patient.disposition === 'transfer_hosp';
      const shiftDate =
        patient.transferReportSyncedDate ||
        (patient.transferAt ? getClinicalDayKey(patient.transferAt) : '');

      await updateDoc(doc(db, 'present_patients', patient.id), {
        status: 'active',
        dischargedAt: deleteField(),
        removeAt: deleteField(),
        disposition: deleteField(),
        transferTo: deleteField(),
        transferReason: deleteField(),
        transferAt: deleteField(),
        transferReportSyncedDate: deleteField(),
        updatedAt: new Date().toISOString(),
      });

      if (wasTransfer) {
        const targetName = normalizeName(patient.patientName);
        const transferDatePart = patient.transferAt ? patient.transferAt.split('T')[0] : '';
        const matchingTransferDocs = discharges.filter(
          (d) =>
            normalizeName(d.patientName) === targetName &&
            d.disposition === patient.disposition &&
            (!transferDatePart || d.date === transferDatePart)
        );
        await Promise.all(
          matchingTransferDocs.map((d) => deleteDoc(doc(db, 'discharge_records', d.id)))
        );
      }

      if (wasTransfer && shiftDate && shiftDate !== 'Khác') {
        const snap = await getDocs(
          query(collection(db, 'duty_reports'), where('date', '==', shiftDate))
        );
        await Promise.all(
          snap.docs.map(async (reportDoc) => {
            const reportData = {
              ...(reportDoc.data() as DutyReport),
              id: reportDoc.id,
            };
            const reverted = removeTransferFromDutyReport(reportData, patient);
            if (reverted.changed) {
              await updateDoc(doc(db, 'duty_reports', reportDoc.id), {
                transferPatients: reverted.transferPatients,
                stats: reverted.stats,
              });
            }
          })
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `present_patients/${patient.id}`);
    }
  };

  const findMatchingPresentPatient = (patientName: string, room?: string) => {
    const targetNorm = normalizeName(patientName);
    if (!targetNorm) return undefined;
    const targetRoom = (room || '').trim().toLowerCase();
    const candidates = presentPatients.filter(
      (p) => normalizeName(p.patientName) === targetNorm
    );
    if (candidates.length === 0) return undefined;
    if (targetRoom) {
      const exactActive = candidates.find(
        (p) => p.status === 'active' && (p.room || '').trim().toLowerCase() === targetRoom
      );
      if (exactActive) return exactActive;
      const exactAny = candidates.find(
        (p) => (p.room || '').trim().toLowerCase() === targetRoom
      );
      if (exactAny) return exactAny;
    }
    return candidates.find((p) => p.status === 'active') || candidates[0];
  };

  const syncDischargeRecordToPresent = async (opts: {
    patientName: string;
    room?: string;
    doctor?: string;
    disposition: PresentDisposition;
    scheduledAt?: string;
    date?: string;
    transferTo?: string;
  }): Promise<boolean> => {
    const matched = findMatchingPresentPatient(opts.patientName, opts.room);
    if (!matched) return false;

    const now = new Date();
    const nowIso = now.toISOString();
    const datePart =
      opts.date ||
      (opts.scheduledAt ? opts.scheduledAt.split('T')[0] : '') ||
      format(now, 'yyyy-MM-dd');
    const isTransfer =
      opts.disposition === 'transfer_dept' || opts.disposition === 'transfer_hosp';
    const effectiveScheduled =
      opts.scheduledAt || (/^\d{4}-\d{2}-\d{2}$/.test(datePart) ? `${datePart}T08:30` : undefined);
    const removeAtDate = computeDischargeRemoveAt(effectiveScheduled, now);

    const patch: Record<string, any> = {
      status: 'discharged',
      disposition: opts.disposition,
      dischargedAt: matched.dischargedAt || nowIso,
      removeAt: removeAtDate.toISOString(),
      updatedAt: nowIso,
    };
    const docTrim = (opts.doctor || '').trim();
    if (docTrim) {
      patch.doctor = docTrim;
    }
    if (isTransfer) {
      patch.transferTo = (opts.transferTo || '').trim();
      patch.transferAt = opts.scheduledAt || format(now, "yyyy-MM-dd'T'HH:mm");
    }

    await updateDoc(doc(db, 'present_patients', matched.id), patch);
    return true;
  };

  const revertPresentDischargeByRecord = async (record: {
    patientName: string;
    room?: string;
    disposition?: PresentDisposition;
    date?: string;
  }) => {
    const matched = findMatchingPresentPatient(record.patientName, record.room);
    if (!matched || matched.status !== 'discharged') return;
    if ((matched.disposition || 'discharge') !== (record.disposition || 'discharge')) return;

    await updateDoc(doc(db, 'present_patients', matched.id), {
      status: 'active',
      dischargedAt: deleteField(),
      removeAt: deleteField(),
      disposition: deleteField(),
      transferTo: deleteField(),
      transferReason: deleteField(),
      transferAt: deleteField(),
      transferReportSyncedDate: deleteField(),
      updatedAt: new Date().toISOString(),
      ...(getActorLabel() ? { updatedBy: getActorLabel() } : {}),
    });
  };

  const cleanupBloodGlucoseForPresent = useCallback(
    async (target: PresentPatient, allPresent: PresentPatient[]) => {
      try {
        const targetNorm = normalizeName(target.patientName);
        if (!targetNorm) return;
        const targetRoom = (target.room || '').trim().toLowerCase();
        const removeMs = target.removeAt ? new Date(target.removeAt).getTime() : NaN;

        const linkedRecSnap = await getDocs(
          query(collection(db, 'bg_records'), where('presentPatientId', '==', target.id), limit(150))
        );
        const recIdsToDelete = new Set<string>();
        const linkedPatientIds = new Set<string>();
        linkedRecSnap.docs.forEach((d) => {
          recIdsToDelete.add(d.id);
          const pid = String((d.data() as BGRecord).patientId || '').trim();
          if (pid) linkedPatientIds.add(pid);
        });

        let candidateBgPatients: BGPatient[] = [];
        const cachedBg = bgPatientsRef.current;
        if (needBgPatientsRef.current && cachedBg.length > 0 && cachedBg.length < 100) {
          candidateBgPatients = cachedBg.filter(
            (bp) => linkedPatientIds.has(bp.id) || normalizeName(bp.name) === targetNorm
          );
        } else {
          const exactSnap = await getDocs(
            query(
              collection(db, 'bg_patients'),
              where('name', '==', target.patientName.trim()),
              limit(10)
            )
          );
          candidateBgPatients = exactSnap.docs.map((d) => ({
            ...(d.data() as BGPatient),
            id: d.id,
          }));
        }
        // If linked patientId exists with a different name/casing or beyond cached limit, fetch it directly
        const missingIds = Array.from(linkedPatientIds).filter(
          (pid) => !candidateBgPatients.some((bp) => bp.id === pid)
        );
        if (missingIds.length > 0) {
          const extras = await Promise.all(
            missingIds.slice(0, 5).map((pid) => getDoc(doc(db, 'bg_patients', pid)))
          );
          extras.forEach((snap) => {
            if (snap.exists()) {
              candidateBgPatients.push({ ...(snap.data() as BGPatient), id: snap.id });
            }
          });
        }

        const otherActiveSameName = allPresent.filter(
          (p) =>
            p.id !== target.id &&
            p.status === 'active' &&
            normalizeName(p.patientName) === targetNorm
        );

        const bgIdsToDelete = new Set<string>();
        candidateBgPatients.forEach((bp) => {
          if (linkedPatientIds.has(bp.id)) {
            bgIdsToDelete.add(bp.id);
            return;
          }
          const bpRoom = (bp.room || '').trim().toLowerCase();
          if (!isNaN(removeMs) && bp.createdAt) {
            const bpCreatedMs = new Date(bp.createdAt).getTime();
            if (!isNaN(bpCreatedMs) && bpCreatedMs > removeMs) return;
          }
          if (otherActiveSameName.length > 0) {
            const matchesOtherActive = otherActiveSameName.some(
              (other) => !bpRoom || (other.room || '').trim().toLowerCase() === bpRoom
            );
            if (matchesOtherActive) return;
            if (targetRoom && bpRoom && bpRoom !== targetRoom) return;
          } else if (candidateBgPatients.length > 1 && targetRoom && bpRoom && bpRoom !== targetRoom) {
            return;
          }
          bgIdsToDelete.add(bp.id);
        });

        await Promise.all(
          Array.from(bgIdsToDelete).map(async (bgId) => {
            const snap = await getDocs(
              query(collection(db, 'bg_records'), where('patientId', '==', bgId), limit(200))
            );
            snap.docs.forEach((d) => recIdsToDelete.add(d.id));
          })
        );

        const ops: { col: 'bg_records' | 'bg_patients'; id: string }[] = [
          ...Array.from(recIdsToDelete).map((id) => ({ col: 'bg_records' as const, id })),
          ...Array.from(bgIdsToDelete).map((id) => ({ col: 'bg_patients' as const, id })),
        ];

        for (let i = 0; i < ops.length; i += 400) {
          const batch = writeBatch(db);
          ops.slice(i, i + 400).forEach((op) => {
            batch.delete(doc(db, op.col, op.id));
          });
          await batch.commit();
        }

        if (bgIdsToDelete.size > 0) {
          setBgPatients((prev) => prev.filter((bp) => !bgIdsToDelete.has(bp.id)));
        }
        if (recIdsToDelete.size > 0 || bgIdsToDelete.size > 0) {
          setBgRecordsToday((prev) =>
            prev.filter((r) => !recIdsToDelete.has(r.id) && !bgIdsToDelete.has(r.patientId))
          );
        }
      } catch (err) {
        console.error('Cleanup blood glucose for discharged patient error:', err);
      }
    },
    []
  );

  const deletePresentPatient = async (id: string) => {
    const target = rawPresentPatients.find((p) => p.id === id);
    if (target?.sourceNewVitalId) {
      const dismissed = readDismissedNvIds();
      dismissed.add(target.sourceNewVitalId);
      writeDismissedNvIds(dismissed);
    }
    try {
      await deleteDoc(doc(db, 'present_patients', id));
      if (target && target.status === 'discharged') {
        await cleanupBloodGlucoseForPresent(target, rawPresentPatients);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `present_patients/${id}`);
    }
  };

  const syncNewPatientsToPresent = async (): Promise<number> => {
    const now = new Date();
    const toAdd = newPatients24h.filter((r) => {
      const name = normalizeName(r.patientName);
      if (!name) return false;
      if (isNewVitalAlreadyDischarged(r, now)) return false;
      return !rawPresentPatients.some((p) => isNewVitalLinkedToPresent(r, p));
    });

    if (toAdd.length === 0) return 0;

    const dismissed = readDismissedNvIds();
    let dismissedChanged = false;
    const nowIso = new Date().toISOString();
    try {
      await Promise.all(
        toAdd.map((r) => {
          if (dismissed.delete(r.id)) dismissedChanged = true;
          autoSyncedNvIdsRef.current.add(r.id);
          const payload: Record<string, any> = {
            sourceNewVitalId: r.id,
            patientName: r.patientName.trim(),
            room: (r.room || '').trim(),
            status: 'active',
            admittedAt: r.datetime || nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          if (r.birthYear?.trim()) payload.birthYear = r.birthYear.trim();
          if (r.age?.trim()) payload.age = r.age.trim();
          if (r.doctor?.trim()) payload.doctor = r.doctor.trim();
          if (r.diagnosis?.trim()) payload.diagnosis = r.diagnosis.trim();
          if (r.note?.trim()) payload.note = r.note.trim();
          return setDoc(doc(db, 'present_patients', `nv_${r.id}`), payload, { merge: true });
        })
      );
      if (dismissedChanged) writeDismissedNvIds(dismissed);
      return toAdd.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'present_patients');
    }
  };

  const saveCriticalPatient = async (
    data: Omit<CriticalPatient, 'id' | 'createdAt'>,
    existing?: CriticalPatient | null,
    targetId?: string
  ) => {
    const nowIso = new Date().toISOString();
    const actor = getActorLabel();
    const payload: Record<string, any> = {
      patientName: data.patientName.trim(),
      age: data.age.trim(),
      room: data.room.trim(),
      doctor: data.doctor.trim(),
      diagnosis: data.diagnosis.trim(),
      note: data.note.trim(),
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: nowIso,
    };
    if (actor) payload.updatedBy = actor;
    const docId = existing?.id || targetId || doc(collection(db, 'critical_patients')).id;
    await setDoc(doc(db, 'critical_patients', docId), payload, { merge: !existing });
  };

  const deleteCriticalPatient = async (id: string) => {
    await deleteDoc(doc(db, 'critical_patients', id));
  };

  const addStatsReport = async (report: Omit<DailyStatisticsReport, 'id'>, targetId?: string) => {
    if (targetId) {
      await setDoc(doc(db, 'daily_statistics_reports', targetId), report, { merge: true });
      setStatsReports((prev) =>
        [...prev.filter((r) => r.id !== targetId), { ...report, id: targetId }].sort((a, b) =>
          (a.date || '').localeCompare(b.date || '')
        )
      );
    } else {
      const ref = await addDoc(collection(db, 'daily_statistics_reports'), report);
      setStatsReports((prev) =>
        [...prev, { ...report, id: ref.id }].sort((a, b) =>
          (a.date || '').localeCompare(b.date || '')
        )
      );
    }
  };

  const updateStatsReport = async (id: string, report: Partial<DailyStatisticsReport>) => {
    await updateDoc(doc(db, 'daily_statistics_reports', id), report);
    setStatsReports((prev) =>
      prev
        .map((r) => (r.id === id ? { ...r, ...report } : r))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    );
  };

  const deleteStatsReport = async (id: string) => {
    await deleteDoc(doc(db, 'daily_statistics_reports', id));
    setStatsReports((prev) => prev.filter((r) => r.id !== id));
  };

  const saveTargets = async (next: ProductivityTargets) => {
    setTargets(next);
    await setDoc(doc(db, 'productivity_targets', 'targets'), next, { merge: true });
  };

  const addErrorReports = async (
    reports: Omit<ErrorReport, 'id' | 'created_at'>[],
    targetId?: string
  ) => {
    if (reports.length === 1 && targetId) {
      const createdAt = new Date().toISOString();
      await setDoc(
        doc(db, 'error_reports', targetId),
        {
          ...reports[0],
          created_at: createdAt,
        },
        { merge: true }
      );
      setErrorReports((prev) => [
        { ...reports[0], id: targetId, created_at: createdAt },
        ...prev.filter((r) => r.id !== targetId),
      ]);
      return;
    }
    const createdItems = await Promise.all(
      reports.map(async (report) => {
        const createdAt = new Date().toISOString();
        const ref = await addDoc(collection(db, 'error_reports'), {
          ...report,
          created_at: createdAt,
        });
        return { ...report, id: ref.id, created_at: createdAt } as ErrorReport;
      })
    );
    setErrorReports((prev) => [...createdItems, ...prev]);
  };

  const updateErrorReport = async (id: string, report: Partial<ErrorReport>) => {
    await updateDoc(doc(db, 'error_reports', id), report);
    setErrorReports((prev) => prev.map((r) => (r.id === id ? { ...r, ...report } : r)));
  };

  const deleteErrorReport = async (id: string) => {
    await deleteDoc(doc(db, 'error_reports', id));
    setErrorReports((prev) => prev.filter((r) => r.id !== id));
  };

  const loadDischargedArchive = useCallback(
    async (force = false) => {
      if (!isAuthReady) return;
      if (archiveLoadedRef.current && !force) return;
      setArchiveLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'discharged_archive'), orderBy('archivedAt', 'desc'), limit(120))
        );
        const list = snap.docs.map((d) => ({
          ...(d.data() as DischargedArchiveRecord),
          id: d.id,
        }));
        archiveLoadedRef.current = true;
        setArchiveLoaded(true);
        setDischargedArchive(list);
      } catch (err) {
        handleListenerError('discharged_archive', err);
      } finally {
        setArchiveLoading(false);
      }
    },
    [isAuthReady, handleListenerError]
  );

  const readmitFromArchive = async (
    record: DischargedArchiveRecord,
    overrides?: { room?: string; doctor?: string }
  ): Promise<string> => {
    const now = new Date();
    const nowIso = now.toISOString();
    const payload: Record<string, any> = {
      patientName: record.patientName.trim(),
      room: (overrides?.room !== undefined ? overrides.room : record.room || '').trim(),
      status: 'active',
      admittedAt: format(now, "yyyy-MM-dd'T'HH:mm"),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (record.birthYear?.trim()) payload.birthYear = record.birthYear.trim();
    if (record.age?.trim()) payload.age = record.age.trim();
    const finalDoctor = (
      overrides?.doctor !== undefined ? overrides.doctor : record.doctor || ''
    ).trim();
    if (finalDoctor) payload.doctor = finalDoctor;
    if (record.diagnosis?.trim()) payload.diagnosis = record.diagnosis.trim();
    if (record.note?.trim()) payload.note = record.note.trim();

    try {
      const ref = await addDoc(collection(db, 'present_patients'), payload);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'present_patients');
    }
  };

  return (
    <WardDataContext.Provider
      value={{
        currentView,
        navigateTo,
        prefillPatient,
        clearPrefill,
        handoffToModule,
        isNewPatientsOpen,
        setIsNewPatientsOpen,
        isSearchOpen,
        setIsSearchOpen,
        loadingCore,
        newVitals,
        newPatients24h,
        presentPatients,
        activePresentCount,
        currentPresentCount,
        criticalPatients,
        dailyVitals,
        bgPatients,
        bgRecordsToday,
        haRecords,
        ecgRecords,
        holterRecords,
        dutyReports,
        dailyDutyReports,
        weeklyTasks,
        consultations,
        discharges,
        delayedTests,
        dischargedArchive,
        archiveLoaded,
        archiveLoading,
        statsReports,
        targets,
        errorReports,
        clinicalAlerts,
        getLatestVitalsForPatient,
        resolvePatientDoctor,
        saveNewVitalRecord,
        deleteNewVitalRecord,
        savePresentPatient,
        markPresentPatientDischarged,
        undoPresentPatientDischarge,
        syncDischargeRecordToPresent,
        revertPresentDischargeByRecord,
        deletePresentPatient,
        syncNewPatientsToPresent,
        loadDischargedArchive,
        readmitFromArchive,
        saveCriticalPatient,
        deleteCriticalPatient,
        addStatsReport,
        updateStatsReport,
        deleteStatsReport,
        saveTargets,
        addErrorReports,
        updateErrorReport,
        deleteErrorReport,
      }}
    >
      {children}
    </WardDataContext.Provider>
  );
}

export function useWardData() {
  const ctx = useContext(WardDataContext);
  if (!ctx) throw new Error('useWardData must be used within WardDataProvider');
  return ctx;
}
