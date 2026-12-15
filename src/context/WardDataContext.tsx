import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { addDays, format, parseISO } from 'date-fns';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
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
  computeNextDay8AM,
  isNewVitalLinkedToPresent,
  isPresentPatientExpired,
  sortPresentPatients,
} from '../utils/presentPatientsHelpers';
import {
  getClinicalDayKey,
  getClinicalDayWindow,
  isInClinicalDay,
  isInClinicalDayForDate,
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
      transferAt?: string;
      transferTo?: string;
      diagnosis?: string;
      reason?: string;
    }
  ) => Promise<void>;
  undoPresentPatientDischarge: (patient: PresentPatient) => Promise<void>;
  deletePresentPatient: (id: string) => Promise<void>;
  syncNewPatientsToPresent: () => Promise<number>;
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
  const purgingIdsRef = useRef<Set<string>>(new Set());
  const autoSyncedNvIdsRef = useRef<Set<string>>(new Set());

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
        autoSyncedNvIdsRef.current.clear();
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
    setLoadingCore(true);

    const unsubs: (() => void)[] = [];
    let coreLoadedCount = 0;
    const markCoreLoaded = () => {
      coreLoadedCount += 1;
      if (coreLoadedCount >= 3) setLoadingCore(false);
    };

    // 1. new_vs_records (DHST mới = Bệnh nhân mới)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'new_vs_records'), orderBy('datetime', 'desc')),
        (snap) => {
          setNewVitals(
            snap.docs.map((d) => ({ ...(d.data() as NewVitalSignRecord), id: d.id }))
          );
          setNewVitalsLoaded(true);
          markCoreLoaded();
        },
        (err) => {
          console.error('Firestore new_vs_records error:', err);
          setNewVitalsLoaded(true);
          markCoreLoaded();
        }
      )
    );

    // 2. critical_patients (Bệnh nhân nặng - real-time on Dashboard)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'critical_patients'), orderBy('createdAt', 'desc')),
        (snap) => {
          setCriticalPatients(
            snap.docs.map((d) => ({ ...(d.data() as CriticalPatient), id: d.id }))
          );
          markCoreLoaded();
        },
        (err) => {
          console.error('Firestore critical_patients error:', err);
          markCoreLoaded();
        }
      )
    );

    // 3. holter_records (HA & ECG)
    unsubs.push(
      onSnapshot(
        collection(db, 'holter_records'),
        (snap) => {
          setHolterRecords(
            snap.docs.map((d) => ({ ...(d.data() as HolterRecord), id: d.id }))
          );
          markCoreLoaded();
        },
        (err) => {
          console.error('Firestore holter_records error:', err);
          markCoreLoaded();
        }
      )
    );

    // 4. daily_vital_signs
    unsubs.push(
      onSnapshot(
        query(collection(db, 'daily_vital_signs'), orderBy('timestamp', 'desc')),
        (snap) => {
          setDailyVitals(
            snap.docs.map((d) => ({ ...(d.data() as DailyVitalSign), id: d.id }))
          );
        },
        (err) => console.error('Firestore daily_vital_signs error:', err)
      )
    );

    // 5. bg_patients
    unsubs.push(
      onSnapshot(
        query(collection(db, 'bg_patients'), orderBy('createdAt', 'desc')),
        (snap) => {
          setBgPatients(snap.docs.map((d) => ({ ...(d.data() as BGPatient), id: d.id })));
        },
        (err) => console.error('Firestore bg_patients error:', err)
      )
    );

    // 6. bg_records (today)
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    unsubs.push(
      onSnapshot(
        query(collection(db, 'bg_records'), where('date', '==', todayStr)),
        (snap) => {
          setBgRecordsToday(snap.docs.map((d) => ({ ...(d.data() as BGRecord), id: d.id })));
        },
        (err) => console.error('Firestore bg_records error:', err)
      )
    );

    // 7. duty_reports
    unsubs.push(
      onSnapshot(
        collection(db, 'duty_reports'),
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
        (err) => console.error('Firestore duty_reports error:', err)
      )
    );

    // 8. weekly_tasks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'weekly_tasks'), orderBy('deadline', 'asc')),
        (snap) => {
          setWeeklyTasks(snap.docs.map((d) => ({ ...(d.data() as WeeklyTask), id: d.id })));
        },
        (err) => console.error('Firestore weekly_tasks error:', err)
      )
    );

    // 9. consultations
    unsubs.push(
      onSnapshot(
        query(collection(db, 'consultations'), orderBy('date', 'desc')),
        (snap) => {
          setConsultations(
            snap.docs.map((d) => ({ ...(d.data() as Consultation), id: d.id }))
          );
        },
        (err) => console.error('Firestore consultations error:', err)
      )
    );

    // 10. discharge_records
    unsubs.push(
      onSnapshot(
        query(collection(db, 'discharge_records'), orderBy('createdAt', 'desc')),
        (snap) => {
          setDischarges(
            snap.docs.map((d) => ({ ...(d.data() as DischargeRecord), id: d.id }))
          );
        },
        (err) => console.error('Firestore discharge_records error:', err)
      )
    );

    // 11. delayed_test_records
    unsubs.push(
      onSnapshot(
        query(collection(db, 'delayed_test_records'), orderBy('createdAt', 'desc')),
        (snap) => {
          setDelayedTests(
            snap.docs.map((d) => ({ ...(d.data() as DelayedTestRecord), id: d.id }))
          );
        },
        (err) => console.error('Firestore delayed_test_records error:', err)
      )
    );

    // 12. daily_statistics_reports
    unsubs.push(
      onSnapshot(
        query(collection(db, 'daily_statistics_reports'), orderBy('date', 'asc')),
        (snap) => {
          setStatsReports(
            snap.docs.map((d) => ({ ...(d.data() as DailyStatisticsReport), id: d.id }))
          );
        },
        (err) => console.error('Firestore daily_statistics_reports error:', err)
      )
    );

    // 13. productivity_targets/targets
    unsubs.push(
      onSnapshot(
        doc(db, 'productivity_targets', 'targets'),
        (snap) => {
          if (snap.exists()) {
            setTargets({ ...DEFAULT_TARGETS, ...(snap.data() as ProductivityTargets) });
          }
        },
        (err) => console.error('Firestore productivity_targets error:', err)
      )
    );

    // 14. error_reports
    unsubs.push(
      onSnapshot(
        query(collection(db, 'error_reports'), orderBy('created_at', 'desc')),
        (snap) => {
          setErrorReports(snap.docs.map((d) => ({ ...(d.data() as ErrorReport), id: d.id })));
        },
        (err) => console.error('Firestore error_reports error:', err)
      )
    );

    // 15. present_patients (Danh sách bệnh hiện diện trong khoa)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'present_patients'), orderBy('createdAt', 'desc')),
        (snap) => {
          setRawPresentPatients(
            snap.docs.map((d) => ({ ...(d.data() as PresentPatient), id: d.id }))
          );
          setPresentLoaded(true);
        },
        (err) => {
          console.error('Firestore present_patients error:', err);
          setPresentLoaded(true);
        }
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [isAuthReady]);

  // Auto-purge discharged patients whose 08:00 next-day cutoff has passed
  useEffect(() => {
    if (!isAuthReady || rawPresentPatients.length === 0) return;
    const now = new Date(nowTick);
    const expired = rawPresentPatients.filter(
      (p) => isPresentPatientExpired(p, now) && !purgingIdsRef.current.has(p.id)
    );
    if (expired.length === 0) return;

    expired.forEach((p) => purgingIdsRef.current.add(p.id));
    Promise.all(
      expired.map((p) =>
        deleteDoc(doc(db, 'present_patients', p.id)).catch((err) => {
          purgingIdsRef.current.delete(p.id);
          console.error('Failed to auto-purge present patient:', err);
        })
      )
    );
  }, [isAuthReady, rawPresentPatients, nowTick]);

  const presentPatients = useMemo(() => {
    const now = new Date(nowTick);
    return sortPresentPatients(
      rawPresentPatients.filter((p) => !isPresentPatientExpired(p, now))
    );
  }, [rawPresentPatients, nowTick]);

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
    if (!isAuthReady || !newVitalsLoaded || !presentLoaded || newPatients24h.length === 0) return;
    const dismissed = readDismissedNvIds();
    const toSync = newPatients24h.filter((r) => {
      if (!normalizeName(r.patientName)) return false;
      if (autoSyncedNvIdsRef.current.has(r.id)) return false;
      if (dismissed.has(r.id)) return false;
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
  }, [isAuthReady, newVitalsLoaded, presentLoaded, newPatients24h, rawPresentPatients]);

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
      transferAt?: string;
      transferTo?: string;
      diagnosis?: string;
      reason?: string;
    }
  ) => {
    const now = new Date();
    const nowIso = now.toISOString();
    const disposition: PresentDisposition = options?.disposition || 'discharge';

    if (disposition === 'transfer_dept' || disposition === 'transfer_hosp') {
      const transferAt = options?.transferAt || format(now, "yyyy-MM-dd'T'HH:mm");
      const shiftDate = getClinicalDayKey(transferAt);
      const transferTo = (options?.transferTo || '').trim();
      const diagnosis = (
        options?.diagnosis !== undefined ? options.diagnosis : patient.diagnosis || ''
      ).trim();
      const reason = (options?.reason || '').trim();

      const nextDay8am = computeNextDay8AM(now);
      const transferDay8am = computeNextDay8AM(transferAt);
      const removeAtDate =
        transferDay8am.getTime() > nextDay8am.getTime() ? transferDay8am : nextDay8am;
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

    // Push out of present_patients after 08:00 of the next day (or scheduled date 08:00 if scheduled further ahead)
    const nextDay8am = computeNextDay8AM(now);
    const schedParsed = parseISO(`${dischargeDate}T08:00:00`);
    const removeAtDate =
      !isNaN(schedParsed.getTime()) && schedParsed.getTime() > nextDay8am.getTime()
        ? schedParsed
        : nextDay8am;
    const removeAtIso = removeAtDate.toISOString();

    const finalNote = (options?.note !== undefined ? options.note : patient.diagnosis || '').trim();

    try {
      await updateDoc(doc(db, 'present_patients', patient.id), {
        status: 'discharged',
        disposition: 'discharge',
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
          note: finalNote,
          date: dischargeDate,
          dischargeTime,
          scheduledAt,
          isSuddenDischarge,
          ...(admitIso ? { admittedAt: admitIso } : {}),
          createdAt: nowIso,
        });
      } else if (!existingDischarge.admittedAt && admitIso) {
        await updateDoc(doc(db, 'discharge_records', existingDischarge.id), {
          admittedAt: admitIso,
        });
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

  const deletePresentPatient = async (id: string) => {
    const target = rawPresentPatients.find((p) => p.id === id);
    if (target?.sourceNewVitalId) {
      const dismissed = readDismissedNvIds();
      dismissed.add(target.sourceNewVitalId);
      writeDismissedNvIds(dismissed);
    }
    try {
      await deleteDoc(doc(db, 'present_patients', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `present_patients/${id}`);
    }
  };

  const syncNewPatientsToPresent = async (): Promise<number> => {
    const toAdd = newPatients24h.filter((r) => {
      const name = normalizeName(r.patientName);
      if (!name) return false;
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
    const payload = {
      patientName: data.patientName.trim(),
      age: data.age.trim(),
      room: data.room.trim(),
      doctor: data.doctor.trim(),
      diagnosis: data.diagnosis.trim(),
      note: data.note.trim(),
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
    };
    const docId = existing?.id || targetId || doc(collection(db, 'critical_patients')).id;
    await setDoc(doc(db, 'critical_patients', docId), payload, { merge: !existing });
  };

  const deleteCriticalPatient = async (id: string) => {
    await deleteDoc(doc(db, 'critical_patients', id));
  };

  const addStatsReport = async (report: Omit<DailyStatisticsReport, 'id'>, targetId?: string) => {
    if (targetId) {
      await setDoc(doc(db, 'daily_statistics_reports', targetId), report, { merge: true });
    } else {
      await addDoc(collection(db, 'daily_statistics_reports'), report);
    }
  };

  const updateStatsReport = async (id: string, report: Partial<DailyStatisticsReport>) => {
    await updateDoc(doc(db, 'daily_statistics_reports', id), report);
  };

  const deleteStatsReport = async (id: string) => {
    await deleteDoc(doc(db, 'daily_statistics_reports', id));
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
      await setDoc(
        doc(db, 'error_reports', targetId),
        {
          ...reports[0],
          created_at: new Date().toISOString(),
        },
        { merge: true }
      );
      return;
    }
    await Promise.all(
      reports.map((report) =>
        addDoc(collection(db, 'error_reports'), {
          ...report,
          created_at: new Date().toISOString(),
        })
      )
    );
  };

  const updateErrorReport = async (id: string, report: Partial<ErrorReport>) => {
    await updateDoc(doc(db, 'error_reports', id), report);
  };

  const deleteErrorReport = async (id: string) => {
    await deleteDoc(doc(db, 'error_reports', id));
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
        statsReports,
        targets,
        errorReports,
        clinicalAlerts,
        getLatestVitalsForPatient,
        saveNewVitalRecord,
        deleteNewVitalRecord,
        savePresentPatient,
        markPresentPatientDischarged,
        undoPresentPatientDischarge,
        deletePresentPatient,
        syncNewPatientsToPresent,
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
