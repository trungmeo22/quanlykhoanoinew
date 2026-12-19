import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { addDays, format, parseISO } from 'date-fns';
import {
  Plus,
  Search,
  HeartPulse,
  Droplets,
  LogOut,
  RotateCcw,
  Edit2,
  Trash2,
  X,
  UserPlus,
  Users,
  Save,
  Check,
  Archive,
  RefreshCw,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { BGRecord, DischargedArchiveRecord, PresentDisposition, PresentPatient } from '../types';
import { normalizeName } from '../utils/clinicalAlerts';
import {
  BG_SLOTS,
  formatInsulinCompact,
  getBGLevel,
  getBGLevelClasses,
  mapTimeToSlot,
} from '../utils/bloodGlucoseHelpers';
import {
  computeNextDay8AM,
  doesBgRecordBelongToPresent,
  doesDailyVitalBelongToPresent,
  isNewVitalLinkedToPresent,
} from '../utils/presentPatientsHelpers';
import { AutoExpandField } from './AutoExpandField';
import { DateTime24Input, Time24Input } from './Time24Input';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

type StatusFilter = 'ALL' | 'active' | 'discharged' | 'archive';

export default function PresentPatientsManagement() {
  const {
    presentPatients,
    activePresentCount,
    currentPresentCount,
    newPatients24h,
    newVitals,
    dailyVitals,
    bgPatients,
    dischargedArchive,
    archiveLoaded,
    archiveLoading,
    loadDischargedArchive,
    readmitFromArchive,
    savePresentPatient,
    markPresentPatientDischarged,
    undoPresentPatientDischarge,
    deletePresentPatient,
    syncNewPatientsToPresent,
    resolvePatientDoctor,
    navigateTo,
  } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [readmitTarget, setReadmitTarget] = useState<DischargedArchiveRecord | null>(null);
  const [readmitRoom, setReadmitRoom] = useState('');
  const [readmitDoctor, setReadmitDoctor] = useState('');
  const [readmitting, setReadmitting] = useState(false);
  const readmitLock = useSubmitLock();
  const [syncingNew, setSyncingNew] = useState(false);
  const syncLock = useSubmitLock();

  // Add / Edit patient modal
  const [showPatientModal, setShowPatientModal] = useState(false);
  const [editingPatient, setEditingPatient] = useState<PresentPatient | null>(null);
  const [savingPatient, setSavingPatient] = useState(false);
  const patientLock = useSubmitLock();
  const patientDraftIdRef = useRef<string>('');
  const [patientForm, setPatientForm] = useState({
    patientName: '',
    room: '',
    birthYear: '',
    doctor: '',
    diagnosis: '',
    note: '',
    sourceNewVitalId: '',
    admittedAt: '',
  });

  // Quick Đo DHST modal
  const [vitalTarget, setVitalTarget] = useState<PresentPatient | null>(null);
  const [savingVital, setSavingVital] = useState(false);
  const vitalLock = useSubmitLock();
  const vitalDraftIdRef = useRef<string>('');
  const [vitalForm, setVitalForm] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    time: format(new Date(), 'HH:mm'),
    pulse: '',
    bloodPressure: '',
    temperature: '',
    spo2: '',
    note: '',
  });

  // Quick Test đường modal
  const [bgTarget, setBgTarget] = useState<PresentPatient | null>(null);
  const [savingBg, setSavingBg] = useState(false);
  const bgLock = useSubmitLock();
  const bgPatientDraftIdRef = useRef<string>('');
  const bgRecordDraftIdRef = useRef<string>('');
  const [bgIsOtherSlot, setBgIsOtherSlot] = useState(false);
  const bgTimeRef = useRef<HTMLSelectElement>(null);
  const [bgForm, setBgForm] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    time: '06:00',
    testResult: '',
    insulinType: '',
    dose: '',
    note: '',
  });

  // Discharge / Transfer Registration modal
  const [dischargeTarget, setDischargeTarget] = useState<PresentPatient | null>(null);
  const [savingDischarge, setSavingDischarge] = useState(false);
  const dischargeLock = useSubmitLock();
  const [dischargeForm, setDischargeForm] = useState<{
    disposition: PresentDisposition;
    scheduledAt: string;
    note: string;
    doctor: string;
    transferAt: string;
    transferTo: string;
    diagnosis: string;
    reason: string;
  }>({
    disposition: 'discharge',
    scheduledAt: `${format(addDays(new Date(), 1), 'yyyy-MM-dd')}T08:30`,
    note: '',
    doctor: '',
    transferAt: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
    transferTo: '',
    diagnosis: '',
    reason: '',
  });

  // Patient Detail modal (edit room/doctor + view DHST & Blood Glucose lists)
  const [detailPatientId, setDetailPatientId] = useState<string | null>(null);
  const [detailRoom, setDetailRoom] = useState('');
  const [detailDoctor, setDetailDoctor] = useState('');
  const [savingDetailInfo, setSavingDetailInfo] = useState(false);
  const detailInfoLock = useSubmitLock();
  const [detailTab, setDetailTab] = useState<'vitals' | 'bg'>('vitals');
  const [detailBgRecords, setDetailBgRecords] = useState<BGRecord[]>([]);

  const activeDetailPatient = useMemo(
    () => (detailPatientId ? presentPatients.find((p) => p.id === detailPatientId) ?? null : null),
    [detailPatientId, presentPatients]
  );

  const openDetailModal = (p: PresentPatient) => {
    setDetailPatientId(p.id);
    setDetailRoom(p.room || '');
    setDetailDoctor(p.doctor || '');
    setDetailTab('vitals');
  };

  useEffect(() => {
    if (!activeDetailPatient) {
      setDetailBgRecords([]);
      return;
    }
    const targetNorm = normalizeName(activeDetailPatient.patientName);
    const matchingBgIds = bgPatients
      .filter((bp) => normalizeName(bp.name) === targetNorm)
      .map((bp) => bp.id);

    if (matchingBgIds.length === 0) {
      setDetailBgRecords([]);
      return;
    }

    const q =
      matchingBgIds.length === 1
        ? query(collection(db, 'bg_records'), where('patientId', '==', matchingBgIds[0]), limit(100))
        : query(collection(db, 'bg_records'), where('patientId', 'in', matchingBgIds.slice(0, 10)), limit(150));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as BGRecord), id: d.id }))
          .filter((rec) => doesBgRecordBelongToPresent(rec, activeDetailPatient));
        list.sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
        setDetailBgRecords(list);
      },
      (err) => console.error('Detail bg_records listener error:', err)
    );
    return () => unsub();
  }, [activeDetailPatient, bgPatients]);

  const detailVitalHistory = useMemo(() => {
    if (!activeDetailPatient) return [];
    const targetNorm = normalizeName(activeDetailPatient.patientName);
    const hasDuplicateNameInPresent =
      presentPatients.filter((p) => normalizeName(p.patientName) === targetNorm).length > 1;
    const entries: {
      id: string;
      sortKey: string;
      dateLabel: string;
      timeLabel: string;
      source: 'daily' | 'admit';
      bloodPressure?: string;
      pulse?: string | number;
      temperature?: string | number;
      spo2?: string | number;
      note?: string;
    }[] = [];

    dailyVitals.forEach((v) => {
      if (!doesDailyVitalBelongToPresent(v, activeDetailPatient, hasDuplicateNameInPresent)) return;
      const d = v.date ? parseISO(v.date) : null;
      const dateLabel = d && !isNaN(d.getTime()) ? format(d, 'dd/MM/yyyy') : v.date || '—';
      entries.push({
        id: `d-${v.id}`,
        sortKey: v.timestamp || `${v.date || ''}T${v.time || '00:00'}`,
        dateLabel,
        timeLabel: v.time || '—',
        source: 'daily',
        bloodPressure: v.bloodPressure,
        pulse: v.pulse,
        temperature: v.temperature,
        spo2: v.spo2,
        note: v.note,
      });
    });

    newVitals.forEach((v) => {
      if (!isNewVitalLinkedToPresent(v, activeDetailPatient)) return;
      const dt = v.datetime ? parseISO(v.datetime) : null;
      const dateLabel = dt && !isNaN(dt.getTime()) ? format(dt, 'dd/MM/yyyy') : '—';
      const timeLabel = dt && !isNaN(dt.getTime()) ? format(dt, 'HH:mm') : '—';
      entries.push({
        id: `n-${v.id}`,
        sortKey: v.datetime || '',
        dateLabel,
        timeLabel,
        source: 'admit',
        bloodPressure: v.bloodPressure,
        pulse: v.pulse,
        temperature: v.temperature,
        spo2: v.spO2,
        note: v.note,
      });
    });

    entries.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
    return entries;
  }, [activeDetailPatient, presentPatients, dailyVitals, newVitals]);

  const handleSaveDetailRoomDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetailPatient) return;
    await detailInfoLock.runWithLock(async () => {
      setSavingDetailInfo(true);
      try {
        await savePresentPatient(
          {
            patientName: activeDetailPatient.patientName,
            room: detailRoom,
            birthYear: activeDetailPatient.birthYear,
            age: activeDetailPatient.age,
            doctor: detailDoctor,
            diagnosis: activeDetailPatient.diagnosis,
            note: activeDetailPatient.note,
          },
          activeDetailPatient
        );
        showToast('Đã cập nhật phòng & bác sĩ điều trị.');
      } catch (err) {
        console.error(err);
        showToast('Không thể cập nhật thông tin.', 'error');
      } finally {
        setSavingDetailInfo(false);
      }
    });
  };

  const dischargedCount = presentPatients.length - activePresentCount;
  const pendingDischargeCount = currentPresentCount - activePresentCount;
  const transferredCount = Math.max(0, dischargedCount - pendingDischargeCount);

  const unsyncedNewCount = useMemo(() => {
    return newPatients24h.filter((r) => {
      if (!normalizeName(r.patientName)) return false;
      return !presentPatients.some((p) => isNewVitalLinkedToPresent(r, p));
    }).length;
  }, [newPatients24h, presentPatients]);

  useEffect(() => {
    if (statusFilter === 'archive') {
      loadDischargedArchive();
    }
  }, [statusFilter, loadDischargedArchive]);

  const doctorOptions = useMemo(() => {
    const set = new Set<string>();
    presentPatients.forEach((p) => {
      const d = (p.doctor || '').trim();
      if (d) set.add(d);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [presentPatients]);

  const roomOptions = useMemo(() => {
    const set = new Set<string>();
    presentPatients.forEach((p) => {
      const r = (p.room || '').trim();
      if (r) set.add(r);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  }, [presentPatients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presentPatients.filter((p) => {
      if (statusFilter !== 'ALL' && statusFilter !== 'archive' && p.status !== statusFilter) {
        return false;
      }
      if (doctorFilter !== 'ALL' && (p.doctor || '').trim() !== doctorFilter) {
        return false;
      }
      if (roomFilter !== 'ALL' && (p.room || '').trim() !== roomFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.patientName?.toLowerCase().includes(q) ||
        p.room?.toLowerCase().includes(q) ||
        p.doctor?.toLowerCase().includes(q) ||
        p.diagnosis?.toLowerCase().includes(q) ||
        p.note?.toLowerCase().includes(q)
      );
    });
  }, [presentPatients, search, statusFilter, doctorFilter, roomFilter]);

  const filteredArchive = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dischargedArchive;
    return dischargedArchive.filter(
      (a) =>
        a.patientName?.toLowerCase().includes(q) ||
        a.room?.toLowerCase().includes(q) ||
        a.doctor?.toLowerCase().includes(q) ||
        a.diagnosis?.toLowerCase().includes(q) ||
        a.transferTo?.toLowerCase().includes(q)
    );
  }, [dischargedArchive, search]);

  const openReadmitModal = (record: DischargedArchiveRecord) => {
    setReadmitTarget(record);
    setReadmitRoom(record.room || '');
    setReadmitDoctor(record.doctor || '');
  };

  const handleConfirmReadmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readmitTarget) return;
    await readmitLock.runWithLock(async () => {
      setReadmitting(true);
      try {
        await readmitFromArchive(readmitTarget, {
          room: readmitRoom,
          doctor: readmitDoctor,
        });
        showToast(`Đã tái nhập viện cho ${readmitTarget.patientName}.`);
        setReadmitTarget(null);
        setStatusFilter('active');
      } catch (err) {
        console.error(err);
        showToast('Không thể tái nhập viện bệnh nhân.', 'error');
      } finally {
        setReadmitting(false);
      }
    });
  };

  const openAddPatient = () => {
    setEditingPatient(null);
    patientDraftIdRef.current = createDraftDocId('present_patients');
    setPatientForm({
      patientName: '',
      room: '',
      birthYear: '',
      doctor: '',
      diagnosis: '',
      note: '',
      sourceNewVitalId: '',
      admittedAt: '',
    });
    setShowPatientModal(true);
  };

  const openEditPatient = (p: PresentPatient) => {
    setEditingPatient(p);
    patientDraftIdRef.current = p.id;
    setPatientForm({
      patientName: p.patientName || '',
      room: p.room || '',
      birthYear: p.birthYear || '',
      doctor: p.doctor || '',
      diagnosis: p.diagnosis || '',
      note: p.note || '',
      sourceNewVitalId: p.sourceNewVitalId || '',
      admittedAt: p.admittedAt || '',
    });
    setShowPatientModal(true);
  };

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientForm.patientName.trim()) return;
    await patientLock.runWithLock(async () => {
      setSavingPatient(true);
      try {
        const y = parseInt(patientForm.birthYear.trim(), 10);
        const curY = new Date().getFullYear();
        const computedAge =
          !isNaN(y) && y >= 1900 && y <= curY ? String(curY - y) : editingPatient?.age;
        const targetId =
          editingPatient?.id || patientDraftIdRef.current || createDraftDocId('present_patients');
        patientDraftIdRef.current = targetId;

        await savePresentPatient(
          {
            sourceNewVitalId: patientForm.sourceNewVitalId || undefined,
            admittedAt: patientForm.admittedAt || undefined,
            patientName: patientForm.patientName,
            room: patientForm.room,
            birthYear: patientForm.birthYear,
            age: computedAge,
            doctor: patientForm.doctor,
            diagnosis: patientForm.diagnosis,
            note: patientForm.note,
          },
          editingPatient,
          targetId
        );
        showToast(editingPatient ? 'Đã cập nhật bệnh nhân.' : 'Đã thêm vào danh sách hiện diện.');
        setShowPatientModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu bệnh nhân.', 'error');
      } finally {
        setSavingPatient(false);
      }
    });
  };

  const handleSyncNew = async () => {
    await syncLock.runWithLock(async () => {
      setSyncingNew(true);
      try {
        const added = await syncNewPatientsToPresent();
        if (added > 0) {
          showToast(`Đã nạp ${added} bệnh nhân mới vào danh sách hiện diện.`);
        } else {
          showToast('Tất cả bệnh nhân mới đã có trong danh sách.');
        }
      } catch (err) {
        console.error(err);
        showToast('Không thể đồng bộ bệnh nhân mới.', 'error');
      } finally {
        setSyncingNew(false);
      }
    });
  };

  const openDischargeModal = (p: PresentPatient) => {
    setDischargeTarget(p);
    const existingDoctor = (p.doctor || '').trim() || resolvePatientDoctor(p.patientName, p.room);
    setDischargeForm({
      disposition: 'discharge',
      scheduledAt: `${format(addDays(new Date(), 1), 'yyyy-MM-dd')}T08:30`,
      note: '',
      doctor: existingDoctor,
      transferAt: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
      transferTo: '',
      diagnosis: p.diagnosis || '',
      reason: '',
    });
  };

  const handleConfirmDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeTarget) return;

    const isTransfer =
      dischargeForm.disposition === 'transfer_dept' ||
      dischargeForm.disposition === 'transfer_hosp';

    if (isTransfer && !dischargeForm.transferTo.trim()) {
      showToast('Vui lòng nhập nơi chuyển.', 'error');
      return;
    }

    await dischargeLock.runWithLock(async () => {
      setSavingDischarge(true);
      try {
        if (isTransfer) {
          await markPresentPatientDischarged(dischargeTarget, {
            disposition: dischargeForm.disposition,
            doctor: dischargeForm.doctor,
            transferAt: dischargeForm.transferAt,
            transferTo: dischargeForm.transferTo,
            diagnosis: dischargeForm.diagnosis,
            reason: dischargeForm.reason,
          });
          const label =
            dischargeForm.disposition === 'transfer_dept' ? 'chuyển khoa' : 'chuyển viện';
          showToast(
            `Đã báo ${label} ${dischargeTarget.patientName} → ${dischargeForm.transferTo.trim()} và đẩy vào báo cáo trực.`
          );
        } else {
          await markPresentPatientDischarged(dischargeTarget, {
            disposition: 'discharge',
            doctor: dischargeForm.doctor,
            scheduledAt: dischargeForm.scheduledAt,
            note: dischargeForm.note,
          });
          const [dPart, tPart] = dischargeForm.scheduledAt.split('T');
          const parsedD = parseISO(dPart);
          const dateStr = !isNaN(parsedD.getTime()) ? format(parsedD, 'dd/MM') : dPart;
          showToast(
            `Đã đăng kí ra viện ${dischargeTarget.patientName} lúc ${tPart || '08:30'} ngày ${dateStr}.`
          );
        }
        setDischargeTarget(null);
      } catch (err) {
        console.error(err);
        showToast(
          isTransfer ? 'Không thể lưu thông tin chuyển.' : 'Không thể đăng kí ra viện.',
          'error'
        );
      } finally {
        setSavingDischarge(false);
      }
    });
  };

  const handleUndoDischarge = async (p: PresentPatient) => {
    await dischargeLock.runWithLock(async () => {
      try {
        const wasTransfer =
          p.disposition === 'transfer_dept' || p.disposition === 'transfer_hosp';
        await undoPresentPatientDischarge(p);
        showToast(
          wasTransfer
            ? `Đã đưa ${p.patientName} trở lại điều trị và gỡ khỏi mục chuyển báo cáo trực.`
            : `Đã đưa ${p.patientName} trở lại trạng thái đang điều trị.`
        );
      } catch (err) {
        console.error(err);
        showToast('Không thể hoàn tác.', 'error');
      }
    });
  };

  const handleDelete = (p: PresentPatient) => {
    confirmDelete({
      title: 'Xóa khỏi danh sách hiện diện?',
      description: `Bệnh nhân “${p.patientName}” sẽ bị xóa khỏi danh sách hiện diện hiện tại.`,
      onConfirm: async () => {
        try {
          await deletePresentPatient(p.id);
          showToast('Đã xóa khỏi danh sách hiện diện.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa bệnh nhân.', 'error');
        }
      },
    });
  };

  const openVitalModal = (p: PresentPatient) => {
    setVitalTarget(p);
    vitalDraftIdRef.current = createDraftDocId('daily_vital_signs');
    setVitalForm({
      date: format(new Date(), 'yyyy-MM-dd'),
      time: format(new Date(), 'HH:mm'),
      pulse: '',
      bloodPressure: '',
      temperature: '',
      spo2: '',
      note: '',
    });
  };

  const handleSaveVital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vitalTarget) return;
    await vitalLock.runWithLock(async () => {
      setSavingVital(true);
      try {
        const batch = writeBatch(db);
        const targetId = vitalDraftIdRef.current || createDraftDocId('daily_vital_signs');
        vitalDraftIdRef.current = targetId;
        const ref = doc(db, 'daily_vital_signs', targetId);
        const isoTs = `${vitalForm.date}T${vitalForm.time}:00`;
        batch.set(
          ref,
          {
            presentPatientId: vitalTarget.id,
            patientName: vitalTarget.patientName.trim(),
            room: (vitalTarget.room || '').trim(),
            pulse: vitalForm.pulse.trim(),
            bloodPressure: vitalForm.bloodPressure.trim(),
            temperature: vitalForm.temperature.trim(),
            spo2: vitalForm.spo2.trim(),
            note: vitalForm.note.trim(),
            time: vitalForm.time,
            date: vitalForm.date,
            timestamp: isoTs,
          },
          { merge: true }
        );
        await batch.commit();
        showToast(`Đã lưu DHST cho ${vitalTarget.patientName} (${vitalForm.time}).`);
        setVitalTarget(null);
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'daily_vital_signs');
        } catch {
          showToast('Không thể lưu dấu hiệu sinh tồn.', 'error');
        }
      } finally {
        setSavingVital(false);
      }
    });
  };

  const openBgModal = (p: PresentPatient) => {
    setBgTarget(p);
    bgPatientDraftIdRef.current = createDraftDocId('bg_patients');
    bgRecordDraftIdRef.current = createDraftDocId('bg_records');
    setBgIsOtherSlot(false);
    setBgForm({
      date: format(new Date(), 'yyyy-MM-dd'),
      time: '06:00',
      testResult: '',
      insulinType: '',
      dose: '',
      note: '',
    });
  };

  const handleSaveBg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bgTarget) return;
    await bgLock.runWithLock(async () => {
      setSavingBg(true);
      try {
        const targetNorm = normalizeName(bgTarget.patientName);
        const targetRoom = (bgTarget.room || '').trim().toLowerCase();

        let matchedBgPatient = bgPatients.find((bp) => {
          const bpNorm = normalizeName(bp.name);
          if (bpNorm !== targetNorm) return false;
          if (!targetRoom || !bp.room) return true;
          return bp.room.trim().toLowerCase() === targetRoom;
        });

        if (!matchedBgPatient) {
          const bgPatientId = bgPatientDraftIdRef.current || createDraftDocId('bg_patients');
          bgPatientDraftIdRef.current = bgPatientId;
          const bgPatientPayload = {
            name: bgTarget.patientName.trim(),
            room: (bgTarget.room || '').trim(),
            doctor: (bgTarget.doctor || '').trim(),
            createdAt: new Date().toISOString(),
          };
          await setDoc(doc(db, 'bg_patients', bgPatientId), bgPatientPayload, { merge: true });
          matchedBgPatient = {
            id: bgPatientId,
            name: bgPatientPayload.name,
            room: bgPatientPayload.room,
            doctor: bgPatientPayload.doctor,
          };
        }

        const bgRecordId = bgRecordDraftIdRef.current || createDraftDocId('bg_records');
        bgRecordDraftIdRef.current = bgRecordId;
        await setDoc(
          doc(db, 'bg_records', bgRecordId),
          {
            patientId: matchedBgPatient.id,
            presentPatientId: bgTarget.id,
            date: bgForm.date,
            time: bgForm.time,
            slotType: bgIsOtherSlot ? ('other' as const) : mapTimeToSlot(bgForm.time),
            testResult: bgForm.testResult === '' ? '' : Number(bgForm.testResult),
            insulinType: bgForm.insulinType.trim(),
            dose: bgForm.dose === '' ? '' : Number(bgForm.dose),
            note: bgForm.note.trim(),
            createdAt: new Date().toISOString(),
          },
          { merge: true }
        );

        showToast(`Đã lưu đường huyết cho ${bgTarget.patientName} (${bgForm.time}).`);
        setBgTarget(null);
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'bg_records');
        } catch {
          showToast('Không thể lưu kết quả đường huyết.', 'error');
        }
      } finally {
        setSavingBg(false);
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            Bệnh hiện diện ({currentPresentCount})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Đang điều trị: {activePresentCount}
            {pendingDischargeCount > 0 && ` · Ra viện dự kiến: ${pendingDischargeCount}`}
            {transferredCount > 0 && ` · Đã chuyển khoa/viện: ${transferredCount}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {unsyncedNewCount > 0 && (
            <button
              type="button"
              disabled={syncingNew}
              onClick={handleSyncNew}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#DFD8FA] dark:border-violet-800/70 bg-[#F3EEFF] dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 hover:bg-[#EAE2FF] dark:hover:bg-violet-900/50 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>Nạp BN mới (+{unsyncedNewCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddPatient}
            className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm bệnh nhân</span>
          </button>
        </div>
      </div>

      {/* Search, Doctor/Room Filters & Segmented Status Tabs */}
      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3 sm:p-3.5 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                statusFilter === 'archive'
                  ? 'Tìm BN đã ra viện / chuyển khoa để tái nhập...'
                  : 'Tìm bệnh nhân, số phòng, bác sĩ, chẩn đoán...'
              }
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFEAFA] dark:bg-slate-800/80 rounded-xl overflow-x-auto max-w-full self-start lg:self-auto">
            {[
              { id: 'ALL' as const, label: `Tất cả (${presentPatients.length})` },
              { id: 'active' as const, label: `Đang điều trị (${activePresentCount})` },
              { id: 'discharged' as const, label: `Chờ rời DS (${dischargedCount})` },
              {
                id: 'archive' as const,
                label: archiveLoaded
                  ? `Lưu trữ (${dischargedArchive.length})`
                  : 'Lưu trữ ra viện',
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {statusFilter !== 'archive' && (doctorOptions.length > 0 || roomOptions.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {roomOptions.length > 0 && (
              <select
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                aria-label="Lọc theo phòng"
                className="h-9 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
              >
                <option value="ALL">Tất cả phòng</option>
                {roomOptions.map((room) => (
                  <option key={room} value={room}>
                    Phòng {room}
                  </option>
                ))}
              </select>
            )}
            {doctorOptions.length > 0 && (
              <select
                value={doctorFilter}
                onChange={(e) => setDoctorFilter(e.target.value)}
                aria-label="Lọc theo bác sĩ điều trị"
                className="h-9 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
              >
                <option value="ALL">Tất cả bác sĩ</option>
                {doctorOptions.map((docName) => (
                  <option key={docName} value={docName}>
                    BS {docName}
                  </option>
                ))}
              </select>
            )}
            {(roomFilter !== 'ALL' || doctorFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setRoomFilter('ALL');
                  setDoctorFilter('ALL');
                }}
                className="h-9 px-3 rounded-xl text-xs font-medium text-violet-700 dark:text-violet-300 hover:bg-[#F3EEFF] dark:hover:bg-violet-950/40"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        )}
      </div>

      {/* Patient List OR Discharged Archive */}
      {statusFilter === 'archive' ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#F1EEF9] dark:border-slate-800 flex items-center justify-between gap-2 bg-[#FAF8FF] dark:bg-slate-950/40">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Archive className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <span>Kho lưu trữ bệnh đã ra viện / chuyển khoa (chỉ tải khi mở tab này)</span>
            </div>
            <button
              type="button"
              disabled={archiveLoading}
              onClick={() => loadDischargedArchive(true)}
              className="h-8 px-2.5 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 inline-flex items-center gap-1 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${archiveLoading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {archiveLoading && !archiveLoaded ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Đang tải kho lưu trữ bệnh đã ra viện...
            </div>
          ) : filteredArchive.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {dischargedArchive.length === 0
                  ? 'Chưa có hồ sơ trong kho lưu trữ ra viện'
                  : 'Không tìm thấy hồ sơ lưu trữ phù hợp'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Khi bệnh nhân đến giờ ra viện hoặc chuyển khoa/chuyển viện, hồ sơ sẽ tự động lưu vào đây để tra cứu khi tái nhập viện.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1EEF9] dark:divide-slate-800">
              {filteredArchive.map((item) => {
                const archivedDt = item.archivedAt ? new Date(item.archivedAt) : null;
                const archivedLabel =
                  archivedDt && !isNaN(archivedDt.getTime())
                    ? format(archivedDt, 'HH:mm dd/MM/yyyy')
                    : item.archivedDate;
                const dispLabel =
                  item.disposition === 'transfer_dept'
                    ? `Chuyển khoa${item.transferTo ? ` → ${item.transferTo}` : ''}`
                    : item.disposition === 'transfer_hosp'
                      ? `Chuyển viện${item.transferTo ? ` → ${item.transferTo}` : ''}`
                      : 'Ra viện';

                return (
                  <div
                    key={item.id}
                    className="p-3.5 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                          {item.patientName}
                        </span>
                        <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                          Phòng {item.room || '—'}
                        </span>
                        {(item.age || item.birthYear) && (
                          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            · {item.age ? `${item.age}t` : item.birthYear}
                          </span>
                        )}
                        {item.doctor && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            · BS {item.doctor}
                          </span>
                        )}
                      </div>
                      {item.diagnosis && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {item.diagnosis}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-amber-700 dark:text-amber-400">
                          {dispLabel}
                        </span>{' '}
                        · Lưu lúc {archivedLabel}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openReadmitModal(item)}
                      className="min-h-[36px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-auto"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Tái nhập viện</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-[#F3EEFF] dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto">
            <Users className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {presentPatients.length === 0
                ? 'Chưa có bệnh nhân trong danh sách hiện diện'
                : 'Không tìm thấy bệnh nhân phù hợp'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {presentPatients.length === 0
                ? 'Thêm bệnh nhân mới hoặc nạp từ danh sách bệnh mới trong ngày để theo dõi.'
                : 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.'}
            </p>
          </div>
          {presentPatients.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {unsyncedNewCount > 0 && (
                <button
                  type="button"
                  onClick={handleSyncNew}
                  className="min-h-[40px] px-4 rounded-xl border border-[#DFD8FA] dark:border-violet-800 bg-[#F3EEFF] dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Nạp {unsyncedNewCount} BN mới hôm nay</span>
                </button>
              )}
              <button
                type="button"
                onClick={openAddPatient}
                className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm bệnh nhân đầu tiên</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden divide-y divide-[#F1EEF9] dark:divide-slate-800">
          {filtered.map((p) => {
            const cutoffDate = p.removeAt
              ? new Date(p.removeAt)
              : p.dischargedAt
                ? computeNextDay8AM(p.dischargedAt)
                : null;
            const cutoffLabel =
              cutoffDate && !isNaN(cutoffDate.getTime())
                ? format(cutoffDate, 'HH:mm dd/MM')
                : 'giờ hẹn';

            return (
              <div
                key={p.id}
                onClick={() => openDetailModal(p)}
                className={`p-3.5 sm:px-5 sm:py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-4 cursor-pointer transition-colors ${
                  p.status === 'discharged'
                    ? 'bg-[#FFF8EE] hover:bg-[#FFF2DF] dark:bg-amber-950/15 dark:hover:bg-amber-950/25'
                    : 'hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30'
                }`}
              >
                <div className="min-w-0 flex items-start justify-between gap-2 flex-1">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {p.patientName}
                      </span>
                      <span className="text-xs font-mono font-semibold text-violet-600 dark:text-violet-400">
                        Phòng {p.room || '—'}
                      </span>
                      {p.age && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          · {p.age}t
                        </span>
                      )}
                      {p.doctor && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · BS {p.doctor}
                        </span>
                      )}
                    </div>

                    {p.status === 'discharged' && (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        {p.disposition === 'transfer_dept'
                          ? `Đã báo chuyển khoa${p.transferTo ? ` → ${p.transferTo}` : ''}`
                          : p.disposition === 'transfer_hosp'
                            ? `Đã báo chuyển viện${p.transferTo ? ` → ${p.transferTo}` : ''}`
                            : 'Đã báo ra viện'}{' '}
                        · Tự đẩy khỏi danh sách sau {cutoffLabel}
                      </p>
                    )}
                  </div>

                  {/* Mobile Edit/Delete icons on top-right so 3 action buttons stay clean in 1 row */}
                  <div
                    className="flex lg:hidden items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEditPatient(p)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      aria-label={`Sửa ${p.patientName}`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                      aria-label={`Xóa ${p.patientName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 3 action buttons aligned in 1 horizontal row */}
                <div
                  className="flex items-center gap-1.5 sm:gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2 flex-1 lg:flex-initial lg:flex lg:flex-nowrap lg:items-center">
                    <button
                      type="button"
                      onClick={() => openVitalModal(p)}
                      className="h-9 px-2 sm:px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <HeartPulse className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                      <span>Đo DHST</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openBgModal(p)}
                      className="h-9 px-2 sm:px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Droplets className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                      <span>Test đường</span>
                    </button>

                    {p.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => openDischargeModal(p)}
                        className="h-9 px-2 sm:px-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" />
                        <span>Ra/Chuyển</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUndoDischarge(p)}
                        className="h-9 px-2 sm:px-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Hoàn tác</span>
                      </button>
                    )}
                  </div>

                  <div className="hidden lg:flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditPatient(p)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      aria-label={`Sửa ${p.patientName}`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                      aria-label={`Xóa ${p.patientName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Readmit from Archive */}
      {readmitTarget && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setReadmitTarget(null)}
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Tái nhập viện
              </h3>
              <button
                type="button"
                onClick={() => setReadmitTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmReadmit} className="p-4 sm:p-5 space-y-3">
              <div className="p-3 rounded-xl bg-[#FAF8FF] dark:bg-slate-950 border border-[#EAE6F6] dark:border-slate-800 space-y-0.5">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {readmitTarget.patientName}
                </p>
                {readmitTarget.diagnosis && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {readmitTarget.diagnosis}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Phòng mới
                  </label>
                  <input
                    type="text"
                    value={readmitRoom}
                    onChange={(e) => setReadmitRoom(e.target.value)}
                    placeholder="VD: 204"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    BS điều trị
                  </label>
                  <input
                    type="text"
                    value={readmitDoctor}
                    onChange={(e) => setReadmitDoctor(e.target.value)}
                    placeholder="BS phụ trách"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReadmitTarget(null)}
                  className="h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={readmitting}
                  className="h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {readmitting ? 'Đang lưu...' : 'Xác nhận tái nhập'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 1: Add / Edit Present Patient */}
      {showPatientModal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowPatientModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editingPatient ? 'Cập nhật bệnh nhân hiện diện' : 'Thêm bệnh nhân hiện diện'}
              </h3>
              <button
                type="button"
                onClick={() => setShowPatientModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePatient} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-8">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Họ và tên *
                    </label>
                    <AutoExpandField
                      required
                      value={patientForm.patientName}
                      onChange={(e) =>
                        setPatientForm({ ...patientForm, patientName: e.target.value })
                      }
                      placeholder="Nguyễn Văn A"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Phòng
                    </label>
                    <AutoExpandField
                      value={patientForm.room}
                      onChange={(e) => setPatientForm({ ...patientForm, room: e.target.value })}
                      placeholder="P.204"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Năm sinh
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={patientForm.birthYear}
                      onChange={(e) =>
                        setPatientForm({ ...patientForm, birthYear: e.target.value })
                      }
                      placeholder="1958"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bác sĩ điều trị
                    </label>
                    <AutoExpandField
                      value={patientForm.doctor}
                      onChange={(e) => setPatientForm({ ...patientForm, doctor: e.target.value })}
                      placeholder="BS Hùng"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Chẩn đoán
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={patientForm.diagnosis}
                    onChange={(e) => setPatientForm({ ...patientForm, diagnosis: e.target.value })}
                    placeholder="Tăng huyết áp, Đái tháo đường type 2..."
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ghi chú
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={patientForm.note}
                    onChange={(e) => setPatientForm({ ...patientForm, note: e.target.value })}
                    placeholder="Lưu ý theo dõi..."
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowPatientModal(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingPatient}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingPatient ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Quick Đo DHST */}
      {vitalTarget && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setVitalTarget(null)}
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  Đo DHST · {vitalTarget.patientName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Phòng {vitalTarget.room || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVitalTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVital} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ngày đo
                    </label>
                    <input
                      type="date"
                      required
                      value={vitalForm.date}
                      onChange={(e) => setVitalForm({ ...vitalForm, date: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Giờ đo
                    </label>
                    <Time24Input
                      value={vitalForm.time}
                      onChange={(next) => setVitalForm({ ...vitalForm, time: next })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Huyết áp (mmHg)
                    </label>
                    <input
                      type="text"
                      value={vitalForm.bloodPressure}
                      onChange={(e) =>
                        setVitalForm({ ...vitalForm, bloodPressure: e.target.value })
                      }
                      placeholder="120/80"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Mạch (l/p)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={vitalForm.pulse}
                      onChange={(e) => setVitalForm({ ...vitalForm, pulse: e.target.value })}
                      placeholder="78"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Nhiệt độ (°C)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={vitalForm.temperature}
                      onChange={(e) =>
                        setVitalForm({ ...vitalForm, temperature: e.target.value })
                      }
                      placeholder="36.8"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      SpO2 (%)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={vitalForm.spo2}
                      onChange={(e) => setVitalForm({ ...vitalForm, spo2: e.target.value })}
                      placeholder="98"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ghi chú
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={vitalForm.note}
                    onChange={(e) => setVitalForm({ ...vitalForm, note: e.target.value })}
                    placeholder="Ghi chú sinh hiệu..."
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => {
                    setVitalTarget(null);
                    navigateTo('daily_vitals');
                  }}
                  className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                >
                  Xem bảng Sinh hiệu
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVitalTarget(null)}
                    className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingVital}
                    className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    {savingVital ? 'Đang lưu...' : 'Lưu DHST'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Quick Test đường */}
      {bgTarget && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setBgTarget(null)}
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  Test đường · {bgTarget.patientName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Phòng {bgTarget.room || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBgTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBg} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ngày
                    </label>
                    <input
                      type="date"
                      required
                      value={bgForm.date}
                      onChange={(e) => setBgForm({ ...bgForm, date: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Giờ đo
                    </label>
                    <Time24Input
                      focusRef={bgTimeRef}
                      value={bgForm.time}
                      onChange={(next) => setBgForm({ ...bgForm, time: next })}
                      highlighted={bgIsOtherSlot}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {BG_SLOTS.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => {
                        setBgIsOtherSlot(false);
                        setBgForm((prev) => ({ ...prev, time: slot.id }));
                      }}
                      className={`flex-1 h-8 rounded-lg text-xs font-mono font-semibold border transition-colors whitespace-nowrap ${
                        !bgIsOtherSlot && bgForm.time === slot.id
                          ? 'bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-500'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {slot.timeLabel}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setBgIsOtherSlot(true);
                      if (BG_SLOTS.some((s) => s.id === bgForm.time)) {
                        setBgForm((prev) => ({ ...prev, time: format(new Date(), 'HH:mm') }));
                      }
                      window.requestAnimationFrame(() => bgTimeRef.current?.focus());
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      bgIsOtherSlot
                        ? 'bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-500'
                        : 'border-slate-200 dark:border-slate-700 text-violet-600 dark:text-violet-400 hover:border-violet-400'
                    }`}
                  >
                    Mốc khác
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Đường huyết (mmol/L)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={bgForm.testResult}
                    onChange={(e) => setBgForm({ ...bgForm, testResult: e.target.value })}
                    placeholder="7.4"
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Loại Insulin
                    </label>
                    <AutoExpandField
                      value={bgForm.insulinType}
                      onChange={(e) => setBgForm({ ...bgForm, insulinType: e.target.value })}
                      placeholder="Actrapid, Lantus..."
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Liều (UI)
                    </label>
                    <input
                      type="number"
                      step="1"
                      value={bgForm.dose}
                      onChange={(e) => setBgForm({ ...bgForm, dose: e.target.value })}
                      placeholder="10"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ghi chú
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={bgForm.note}
                    onChange={(e) => setBgForm({ ...bgForm, note: e.target.value })}
                    placeholder="Ghi chú thêm..."
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => {
                    setBgTarget(null);
                    navigateTo('blood_glucose');
                  }}
                  className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                >
                  Xem bảng Đường huyết
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBgTarget(null)}
                    className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingBg}
                    className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    {savingBg ? 'Đang lưu...' : 'Lưu đường huyết'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Ra viện / Chuyển khoa / Chuyển viện */}
      {dischargeTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setDischargeTarget(null)}
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  Ra/Chuyển · {dischargeTarget.patientName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Phòng {dischargeTarget.room || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDischargeTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmDischarge}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3 flex-1 min-h-0">
                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Hình thức *
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                    {(
                      [
                        { id: 'discharge', label: 'Ra viện' },
                        { id: 'transfer_dept', label: 'Chuyển khoa' },
                        { id: 'transfer_hosp', label: 'Chuyển viện' },
                      ] as const
                    ).map((opt) => {
                      const active = dischargeForm.disposition === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDischargeForm((prev) => ({ ...prev, disposition: opt.id }))
                          }
                          aria-pressed={active}
                          className={`min-h-[38px] px-2.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'border-violet-600 bg-[#F3EEFF] dark:bg-violet-950/50 dark:border-violet-500 text-violet-700 dark:text-violet-300'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-violet-300'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-md border inline-flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-500'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bác sĩ điều trị
                  </label>
                  <AutoExpandField
                    value={dischargeForm.doctor}
                    onChange={(e) =>
                      setDischargeForm((prev) => ({ ...prev, doctor: e.target.value }))
                    }
                    placeholder="BS điều trị (VD: BS Hùng)"
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                {dischargeForm.disposition === 'discharge' ? (
                  <>
                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Thời điểm ra viện (mặc định 08:30 ngày hôm sau)
                      </label>
                      <DateTime24Input
                        required
                        value={dischargeForm.scheduledAt}
                        onChange={(nextDt) =>
                          setDischargeForm((prev) => ({ ...prev, scheduledAt: nextDt }))
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ghi chú
                      </label>
                      <AutoExpandField
                        allowNewlines
                        value={dischargeForm.note}
                        onChange={(e) =>
                          setDischargeForm((prev) => ({ ...prev, note: e.target.value }))
                        }
                        placeholder="Ghi chú ra viện (đơn thuốc, hẹn tái khám, giấy tờ...)"
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Thời điểm chuyển
                      </label>
                      <DateTime24Input
                        required
                        value={dischargeForm.transferAt}
                        onChange={(nextDt) =>
                          setDischargeForm((prev) => ({ ...prev, transferAt: nextDt }))
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Nơi chuyển *
                      </label>
                      <AutoExpandField
                        required
                        value={dischargeForm.transferTo}
                        onChange={(e) =>
                          setDischargeForm((prev) => ({ ...prev, transferTo: e.target.value }))
                        }
                        placeholder={
                          dischargeForm.disposition === 'transfer_dept'
                            ? 'VD: Khoa Tim mạch, Khoa ICU...'
                            : 'VD: Bệnh viện Bạch Mai...'
                        }
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Chẩn đoán *
                      </label>
                      <AutoExpandField
                        required
                        allowNewlines
                        value={dischargeForm.diagnosis}
                        onChange={(e) =>
                          setDischargeForm((prev) => ({ ...prev, diagnosis: e.target.value }))
                        }
                        placeholder="Chẩn đoán bệnh lý..."
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Lý do chuyển *
                      </label>
                      <AutoExpandField
                        required
                        allowNewlines
                        value={dischargeForm.reason}
                        onChange={(e) =>
                          setDischargeForm((prev) => ({ ...prev, reason: e.target.value }))
                        }
                        placeholder="Lý do chuyển khoa / chuyển viện..."
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <p className="text-[11px] text-violet-700 dark:text-violet-300 bg-[#F4F1FF] dark:bg-violet-950/40 border border-[#DFD8FA] dark:border-violet-900/60 rounded-xl px-3 py-2">
                      Thông tin chuyển sẽ tự động đẩy vào mục Bệnh chuyển và quân số của Báo cáo trực.
                    </p>
                  </>
                )}
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => {
                    const isTransfer =
                      dischargeForm.disposition === 'transfer_dept' ||
                      dischargeForm.disposition === 'transfer_hosp';
                    setDischargeTarget(null);
                    navigateTo(isTransfer ? 'duty_report' : 'discharge');
                  }}
                  className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                >
                  {dischargeForm.disposition === 'discharge'
                    ? 'Xem DS đăng kí ra viện'
                    : 'Xem Báo cáo trực'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDischargeTarget(null)}
                    className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingDischarge}
                    className={`h-9 sm:h-10 px-5 rounded-xl text-white text-sm font-semibold disabled:opacity-50 ${
                      dischargeForm.disposition === 'discharge'
                        ? 'bg-amber-600 hover:bg-amber-700 dark:bg-amber-500'
                        : 'bg-violet-600 hover:bg-violet-700 dark:bg-violet-500'
                    }`}
                  >
                    {savingDischarge
                      ? 'Đang lưu...'
                      : dischargeForm.disposition === 'transfer_dept'
                        ? 'Xác nhận chuyển khoa'
                        : dischargeForm.disposition === 'transfer_hosp'
                          ? 'Xác nhận chuyển viện'
                          : 'Đăng kí ra viện'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal 5: Patient Detail (Quick edit room & doctor + DHST & Blood Glucose history) */}
      {activeDetailPatient && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setDetailPatientId(null)}
          />
          <div className="relative z-10 w-full sm:max-w-2xl max-h-[90dvh] bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[#EAE6F6] dark:border-[#242640] flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    {activeDetailPatient.patientName}
                  </h3>
                  {(activeDetailPatient.birthYear || activeDetailPatient.age) && (
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {activeDetailPatient.birthYear || `${activeDetailPatient.age}t`}
                    </span>
                  )}
                </div>
                {(activeDetailPatient.diagnosis || activeDetailPatient.note) && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {[activeDetailPatient.diagnosis, activeDetailPatient.note].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const target = activeDetailPatient;
                    setDetailPatientId(null);
                    openEditPatient(target);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-[#EAE6F6] dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-violet-400 hover:text-violet-600 dark:hover:text-violet-300 inline-flex items-center gap-1"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Sửa thêm</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPatientId(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden space-y-4 flex-1 min-h-0">
              {/* Quick edit Room & Attending Doctor */}
              <form
                onSubmit={handleSaveDetailRoomDoctor}
                className="p-3 sm:p-3.5 rounded-xl border border-[#EAE6F6] dark:border-[#242640] bg-[#FAF8FF] dark:bg-slate-950/50 space-y-2.5"
              >
                <div className="grid grid-cols-12 gap-2.5 items-end">
                  <div className="col-span-4 sm:col-span-4 min-w-0">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Phòng
                    </label>
                    <input
                      type="text"
                      value={detailRoom}
                      onChange={(e) => setDetailRoom(e.target.value)}
                      placeholder="P.204"
                      className="w-full h-9 px-3 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-8 sm:col-span-5 min-w-0">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bác sĩ điều trị
                    </label>
                    <input
                      type="text"
                      value={detailDoctor}
                      onChange={(e) => setDetailDoctor(e.target.value)}
                      placeholder="BS Hùng"
                      className="w-full h-9 px-3 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-12 sm:col-span-3">
                    <button
                      type="submit"
                      disabled={
                        savingDetailInfo ||
                        (detailRoom.trim() === (activeDetailPatient.room || '').trim() &&
                          detailDoctor.trim() === (activeDetailPatient.doctor || '').trim())
                      }
                      className="w-full h-9 px-3 rounded-lg bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingDetailInfo ? 'Đang lưu...' : 'Lưu'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Segmented Tabs: DHST vs Đường huyết */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1 p-1 bg-[#EFEAFA] dark:bg-slate-800/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setDetailTab('vitals')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      detailTab === 'vitals'
                        ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    DHST ({detailVitalHistory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('bg')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      detailTab === 'bg'
                        ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    Đường huyết ({detailBgRecords.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const target = activeDetailPatient;
                    if (detailTab === 'vitals') openVitalModal(target);
                    else openBgModal(target);
                  }}
                  className="h-8 px-3 rounded-lg border border-[#DFD8FA] dark:border-violet-800 bg-[#F3EEFF] dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{detailTab === 'vitals' ? 'Đo DHST' : 'Test đường'}</span>
                </button>
              </div>

              {/* Tab Content */}
              {detailTab === 'vitals' ? (
                detailVitalHistory.length === 0 ? (
                  <div className="py-8 text-center rounded-xl border border-dashed border-[#E5E0F5] dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    Chưa có dữ liệu dấu hiệu sinh tồn của bệnh nhân này.
                  </div>
                ) : (
                  <div className="border border-[#EAE6F6] dark:border-[#242640] rounded-xl divide-y divide-[#F1EEF9] dark:divide-slate-800 overflow-hidden">
                    {detailVitalHistory.map((item) => (
                      <div key={item.id} className="p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.dateLabel}
                            </span>
                            <span className="text-violet-600 dark:text-violet-400 font-semibold">
                              {item.timeLabel}
                            </span>
                          </div>
                          {item.source === 'admit' && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#F3EEFF] dark:bg-violet-950/50 text-violet-700 dark:text-violet-300">
                              Lúc vào
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {item.bloodPressure && <span>HA: {item.bloodPressure}</span>}
                          {item.pulse !== undefined && item.pulse !== '' && (
                            <span>Mạch: {item.pulse} l/p</span>
                          )}
                          {item.temperature !== undefined && item.temperature !== '' && (
                            <span>T°: {item.temperature}°C</span>
                          )}
                          {item.spo2 !== undefined && item.spo2 !== '' && (
                            <span>SpO2: {item.spo2}%</span>
                          )}
                        </div>
                        {item.note && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Ghi chú: {item.note}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )
              ) : detailBgRecords.length === 0 ? (
                <div className="py-8 text-center rounded-xl border border-dashed border-[#E5E0F5] dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  Chưa có kết quả test đường huyết của bệnh nhân này.
                </div>
              ) : (
                <div className="border border-[#EAE6F6] dark:border-[#242640] rounded-xl divide-y divide-[#F1EEF9] dark:divide-slate-800 overflow-hidden">
                  {detailBgRecords.map((rec) => {
                    const d = rec.date ? parseISO(rec.date) : null;
                    const dateLabel =
                      d && !isNaN(d.getTime()) ? format(d, 'dd/MM/yyyy') : rec.date || '—';
                    const hasVal = rec.testResult !== undefined && rec.testResult !== '';
                    const cls = getBGLevelClasses(getBGLevel(rec.testResult));
                    const insText = formatInsulinCompact(rec);
                    return (
                      <div key={rec.id} className="p-3 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {dateLabel}
                            </span>
                            <span className="text-violet-600 dark:text-violet-400 font-semibold">
                              {rec.time || '—'}
                            </span>
                          </div>
                          {insText && (
                            <div className="text-xs text-slate-600 dark:text-slate-300">
                              Insulin: {insText}
                            </div>
                          )}
                          {rec.note && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Ghi chú: {rec.note}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          {hasVal ? (
                            <span className={`text-sm font-bold ${cls.text}`}>
                              {rec.testResult}{' '}
                              <span className="text-[11px] font-sans font-normal text-slate-400">
                                mmol/L
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
