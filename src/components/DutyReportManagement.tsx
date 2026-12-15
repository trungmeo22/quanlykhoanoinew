import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { format, parseISO } from 'date-fns';
import html2pdf from 'html2pdf.js';
import { Plus, Search, Edit2, Trash2, Copy, Eye, X, Printer, FileDown } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import {
  DutyReport,
  NewPatient,
  NewVitalSignRecord,
  PresentPatient,
  ProgressPatient,
  TransferPatient,
} from '../types';
import { getClinicalDayWindow, isInClinicalDayForDate } from '../utils/shiftWindow';
import {
  buildTransferPatientFromPresent,
  mapVitalRecordToDutyNewPatient,
} from '../utils/dutyReportSync';
import DutyReportPrintable from './DutyReportPrintable';
import { AutoExpandField } from './AutoExpandField';
import { Time24Input } from './Time24Input';
import { sliceByRecentDays } from '../utils/recentDaysPagination';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import { APP_ACCESS_PASSWORD } from './Login';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

const DEFAULT_OTHER_ISSUES = 'An ninh trật tự ổn định, tài sản khoa phòng đầy đủ';

function mapVitalToDutyNewPatient(r: NewVitalSignRecord, idx: number): NewPatient {
  return mapVitalRecordToDutyNewPatient(r, idx);
}

function formatBirthYearOrAge(p: Pick<NewPatient, 'birthYear' | 'age'>): string {
  const val = (p.birthYear || p.age || '').trim();
  if (!val) return '';
  return /^\d{4}$/.test(val) ? val : `${val}t`;
}

function mapTransferredPresentsForDate(
  presentPatients: PresentPatient[],
  dateStr: string
): TransferPatient[] {
  return presentPatients
    .filter((p) => {
      if (p.disposition !== 'transfer_dept' && p.disposition !== 'transfer_hosp') return false;
      if (p.transferReportSyncedDate) return p.transferReportSyncedDate === dateStr;
      return isInClinicalDayForDate(p.transferAt || p.dischargedAt, dateStr);
    })
    .map((p) =>
      buildTransferPatientFromPresent(p, {
        transferType: p.disposition === 'transfer_hosp' ? 'transfer_hosp' : 'transfer_dept',
        transferTo: p.transferTo || '',
        diagnosis: p.diagnosis || '',
        reason: p.transferReason || '',
      })
    );
}

function createEmptyReport(
  prevRemaining?: string,
  dateStr?: string,
  autoNewPatients: NewPatient[] = [],
  autoTransferPatients: TransferPatient[] = []
): Omit<DutyReport, 'id' | 'createdAt'> {
  const oldN = parseInt(prevRemaining || '', 10);
  const inCount = autoNewPatients.length;
  const tdCount = autoTransferPatients.filter((t) => t.transferType !== 'transfer_hosp').length;
  const thCount = autoTransferPatients.filter((t) => t.transferType === 'transfer_hosp').length;
  const computedRem =
    !isNaN(oldN) ? String(Math.max(0, oldN + inCount - tdCount - thCount)) : prevRemaining || '';

  return {
    date: dateStr || getClinicalDayWindow().key,
    leaderDoctor: '',
    doctor: '',
    nurses: '',
    stats: {
      old: prevRemaining || '',
      in: inCount > 0 ? String(inCount) : '',
      out: '',
      transferDept: String(tdCount),
      transferHosp: String(thCount),
      remaining: computedRem,
    },
    transferPatients: autoTransferPatients,
    progressPatients: [],
    newPatients: autoNewPatients,
    otherIssues: DEFAULT_OTHER_ISSUES,
    signature: '',
  };
}

export default function DutyReportManagement() {
  const { dutyReports, newVitals, presentPatients, prefillPatient, clearPrefill } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [search, setSearch] = useState('');
  const [visibleDays, setVisibleDays] = useState(5);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DutyReport | null>(null);
  const [viewing, setViewing] = useState<DutyReport | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');
  const [reportForPdf, setReportForPdf] = useState<DutyReport | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [reportForPrint, setReportForPrint] = useState<DutyReport | null>(null);
  const pdfContainerRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState<Omit<DutyReport, 'id' | 'createdAt'>>(() =>
    createEmptyReport()
  );

  // Generate PDF cleanly from offscreen A4 template
  useEffect(() => {
    if (!reportForPdf) return;
    let cancelled = false;

    const runExport = async () => {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // Ignore font readiness errors
        }
      }
      if (cancelled || !pdfContainerRef.current) return;

      setIsExportingPdf(true);
      const parsed = reportForPdf.date ? parseISO(reportForPdf.date) : null;
      const dateSuffix =
        parsed && !isNaN(parsed.getTime())
          ? format(parsed, 'dd_MM_yyyy')
          : (reportForPdf.date || 'bao_cao').replace(/[^\w-]/g, '_');

      const opt = {
        margin: [14, 14, 15, 14] as [number, number, number, number],
        filename: `Bao_Cao_Truc_${dateSuffix}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          onclone: (clonedDoc: Document) => {
            const styles = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
            styles.forEach((style) => {
              const href = style.getAttribute('href') || '';
              const isDutyStyle = Boolean(style.textContent?.includes('.duty-a4-doc'));
              const isGoogleFont = href.includes('fonts.googleapis.com');
              if (!isDutyStyle && !isGoogleFont) {
                style.remove();
              }
            });
            const clonedRoot = clonedDoc.querySelector('[data-pdf-root="true"]') as HTMLElement | null;
            if (clonedRoot) {
              clonedRoot.style.position = 'static';
              clonedRoot.style.left = '0';
              clonedRoot.style.top = '0';
              clonedRoot.style.opacity = '1';
              clonedRoot.style.visibility = 'visible';
            }
          },
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
        pagebreak: { mode: ['css', 'legacy'] },
      };

      try {
        const html2pdfFn =
          typeof html2pdf === 'function'
            ? html2pdf
            : (html2pdf as unknown as { default?: typeof html2pdf })?.default;
        if (!html2pdfFn) {
          throw new Error('Trình tạo PDF chưa sẵn sàng.');
        }
        await html2pdfFn().set(opt as any).from(pdfContainerRef.current).save();
        if (!cancelled) {
          showToast('Đã xuất file PDF báo cáo trực.');
        }
      } catch (err) {
        console.error('PDF export error:', err);
        if (!cancelled) {
          showToast('Không thể xuất PDF báo cáo trực.', 'error');
        }
      } finally {
        if (!cancelled) {
          setIsExportingPdf(false);
          setReportForPdf(null);
        }
      }
    };

    runExport();
    return () => {
      cancelled = true;
    };
  }, [reportForPdf, showToast]);

  // Trigger browser print cleanly via dedicated body portal
  useEffect(() => {
    if (!reportForPrint) return;
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      setReportForPrint(null);
    };

    window.addEventListener('afterprint', cleanup);
    const rafId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        try {
          window.print();
        } catch (err) {
          console.error('Print error:', err);
          showToast('Trình duyệt không hỗ trợ in trực tiếp, vui lòng dùng Xuất PDF.', 'error');
          cleanup();
        }
      });
    });

    const fallbackTimer = window.setTimeout(cleanup, 60_000);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('afterprint', cleanup);
    };
  }, [reportForPrint, showToast]);

  const handleExportPdf = (report: DutyReport) => {
    if (isExportingPdf) return;
    setReportForPdf(report);
  };

  const handlePrintReport = (report: DutyReport) => {
    setReportForPrint(report);
  };

  // If user handed off a New Patient directly to Duty Report, open form and include 7h-7h patients
  useEffect(() => {
    if (prefillPatient) {
      const latestRem = dutyReports[0]?.stats?.remaining;
      const defaultDate = getClinicalDayWindow().key;
      const autoList = newVitals
        .filter((r) => isInClinicalDayForDate(r.datetime, defaultDate))
        .map(mapVitalToDutyNewPatient);
      const exists = autoList.some(
        (p) => p.name.trim().toLowerCase() === (prefillPatient.patientName || '').trim().toLowerCase()
      );
      const by = prefillPatient.birthYear?.trim() || prefillPatient.age?.trim() || '';
      const combined = exists
        ? autoList
        : [
            ...autoList,
            {
              id: Date.now().toString(),
              name: prefillPatient.patientName || '',
              birthYear: by,
              age: by,
              room: prefillPatient.room || '',
              diagnosis: prefillPatient.diagnosis?.trim() || '',
            },
          ];
      const autoTransfers = mapTransferredPresentsForDate(presentPatients, defaultDate);
      const base = createEmptyReport(latestRem, defaultDate, combined, autoTransfers);
      setEditing(null);
      draftIdRef.current = createDraftDocId('duty_reports');
      setForm(base);
      setShowForm(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill, dutyReports, newVitals, presentPatients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dutyReports;
    return dutyReports.filter((r) => {
      const parsed = r.date ? parseISO(r.date) : null;
      const displayDate =
        parsed && !isNaN(parsed.getTime()) ? format(parsed, 'dd/MM/yyyy').toLowerCase() : '';
      return (
        r.date?.toLowerCase().includes(q) ||
        displayDate.includes(q) ||
        r.leaderDoctor?.toLowerCase().includes(q) ||
        r.doctor?.toLowerCase().includes(q) ||
        r.nurses?.toLowerCase().includes(q) ||
        r.newPatients?.some((p) => p.name?.toLowerCase().includes(q)) ||
        r.progressPatients?.some((p) => p.name?.toLowerCase().includes(q)) ||
        r.transferPatients?.some((p) => p.name?.toLowerCase().includes(q))
      );
    });
  }, [dutyReports, search]);

  const recentSlice = useMemo(
    () =>
      sliceByRecentDays(
        filtered,
        (r) => {
          const raw = (r.date || '').trim();
          if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
          const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
          if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
          return r.createdAt?.slice(0, 10) || '';
        },
        visibleDays
      ),
    [filtered, visibleDays]
  );

  const displayedReports = search.trim() ? filtered : recentSlice.visibleItems;

  const activeViewing = useMemo(
    () => (viewing ? dutyReports.find((d) => d.id === viewing.id) ?? viewing : null),
    [viewing, dutyReports]
  );

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('duty_reports');
    const latestRem = dutyReports[0]?.stats?.remaining || '';
    const defaultDate = getClinicalDayWindow().key;
    const autoList = newVitals
      .filter((r) => isInClinicalDayForDate(r.datetime, defaultDate))
      .map(mapVitalToDutyNewPatient);
    const autoTransfers = mapTransferredPresentsForDate(presentPatients, defaultDate);
    setForm(createEmptyReport(latestRem, defaultDate, autoList, autoTransfers));
    setShowForm(true);
  };

  const handleDateChange = (nextDate: string) => {
    if (editing) {
      setForm((prev) => ({ ...prev, date: nextDate }));
      return;
    }
    const autoList = newVitals
      .filter((r) => isInClinicalDayForDate(r.datetime, nextDate))
      .map(mapVitalToDutyNewPatient);
    const autoTransfers = mapTransferredPresentsForDate(presentPatients, nextDate);
    setForm((prev) => {
      const diagByName = new Map(
        prev.newPatients
          .filter((p) => p.diagnosis?.trim())
          .map((p) => [p.name.trim().toLowerCase(), p.diagnosis])
      );
      const merged = autoList.map((p) => ({
        ...p,
        diagnosis: diagByName.get(p.name.trim().toLowerCase()) || p.diagnosis,
      }));
      const oldN = parseInt(prev.stats.old, 10) || 0;
      const outN = parseInt(prev.stats.out, 10) || 0;
      const tdN = autoTransfers.filter((t) => t.transferType !== 'transfer_hosp').length;
      const thN = autoTransfers.filter((t) => t.transferType === 'transfer_hosp').length;
      return {
        ...prev,
        date: nextDate,
        newPatients: merged,
        transferPatients: autoTransfers,
        stats: {
          ...prev.stats,
          in: merged.length > 0 ? String(merged.length) : '',
          transferDept: String(tdN),
          transferHosp: String(thN),
          remaining: prev.stats.old
            ? String(Math.max(0, oldN + merged.length - outN - tdN - thN))
            : prev.stats.remaining,
        },
      };
    });
  };

  const openEdit = (r: DutyReport) => {
    setEditing(r);
    draftIdRef.current = r.id;
    setForm({
      date: r.date,
      leaderDoctor: r.leaderDoctor || '',
      doctor: r.doctor || '',
      nurses: r.nurses || '',
      stats: {
        old: r.stats?.old || '',
        in: r.stats?.in || '',
        out: r.stats?.out || '',
        transferDept: r.stats?.transferDept || '',
        transferHosp: r.stats?.transferHosp || '',
        remaining: r.stats?.remaining || '',
      },
      transferPatients: (r.transferPatients || []).map((tp) => ({
        ...tp,
        reason: tp.reason || '',
      })),
      progressPatients: (r.progressPatients || []).map((pp) => ({
        ...pp,
        diagnosis: pp.diagnosis || '',
        events: pp.events?.length
          ? pp.events
          : [{ id: `${Date.now()}-ev`, time: '', description: '' }],
      })),
      newPatients: (r.newPatients || []).map((np) => ({
        ...np,
        birthYear: np.birthYear || np.age || '',
      })),
      otherIssues: r.otherIssues || DEFAULT_OTHER_ISSUES,
      signature: r.signature || '',
    });
    setShowForm(true);
  };

  const updateStat = (key: keyof DutyReport['stats'], value: string) => {
    setForm((prev) => {
      const nextStats = { ...prev.stats, [key]: value };
      if (key !== 'remaining') {
        const oldN = parseInt(nextStats.old, 10) || 0;
        const inN = parseInt(nextStats.in, 10) || 0;
        const outN = parseInt(nextStats.out, 10) || 0;
        const tdN = parseInt(nextStats.transferDept, 10) || 0;
        const thN = parseInt(nextStats.transferHosp, 10) || 0;
        if (nextStats.old || nextStats.in || nextStats.out) {
          nextStats.remaining = String(Math.max(0, oldN + inN - outN - tdN - thN));
        }
      }
      return { ...prev, stats: nextStats };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await runWithLock(async () => {
      setSaving(true);
      try {
        const payload = {
          ...form,
          createdAt: editing?.createdAt || new Date().toISOString(),
        };
        const targetId = editing?.id || draftIdRef.current || createDraftDocId('duty_reports');
        draftIdRef.current = targetId;
        await setDoc(doc(db, 'duty_reports', targetId), payload, { merge: true });
        showToast(editing ? 'Đã cập nhật báo cáo trực.' : 'Đã lưu báo cáo trực mới.');
        setShowForm(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu báo cáo trực.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (r: DutyReport, dateLabel: string) => {
    confirmDelete({
      title: 'Xóa báo cáo trực?',
      description: `Báo cáo trực ngày ${dateLabel} sẽ bị xóa vĩnh viễn. Nhập mật khẩu app để xác nhận xóa.`,
      confirmLabel: 'Xác nhận xóa',
      requiredPassword: APP_ACCESS_PASSWORD,
      passwordLabel: 'Mật khẩu app',
      passwordPlaceholder: 'Nhập mật khẩu app...',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'duty_reports', r.id));
          showToast('Đã xóa báo cáo trực.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa báo cáo.', 'error');
        }
      },
    });
  };

  const copyReportText = async (r: DutyReport) => {
    const lines: string[] = [];
    lines.push(`BÁO CÁO TRỰC KHOA NỘI TỔNG HỢP — NGÀY ${r.date}`);
    lines.push(
      `${r.leaderDoctor ? `BS trực lãnh đạo: ${r.leaderDoctor} | ` : ''}BS trực: ${r.doctor || '—'} | ĐD trực: ${r.nurses || '—'}`
    );
    lines.push(
      `Quân số: Cũ ${r.stats.old || 0} · Vào ${r.stats.in || 0} · Ra ${r.stats.out || 0} · Chuyển khoa ${r.stats.transferDept || 0} · Chuyển viện ${r.stats.transferHosp || 0} · Hiện diện: ${r.stats.remaining || 0}`
    );
    if (r.transferPatients?.length) {
      lines.push('\n1. Bệnh nhân chuyển khoa / chuyển viện:');
      r.transferPatients.forEach((p, i) => {
        lines.push(
          `  ${i + 1}. ${p.name} (${p.age ? `${p.age}t, ` : ''}P.${p.room}) — ${p.diagnosis} → ${p.transferTo}${p.reason ? ` | Lý do: ${p.reason}` : ''}`
        );
      });
    }
    if (r.progressPatients?.length) {
      lines.push('\n2. Bệnh nhân diễn biến trong trực:');
      r.progressPatients.forEach((p, i) => {
        lines.push(
          `  ${i + 1}. ${p.name} (P.${p.room})${p.diagnosis ? ` — ${p.diagnosis}` : ''}:`
        );
        p.events?.forEach((ev) => lines.push(`     - ${ev.time}: ${ev.description}`));
      });
    }
    if (r.newPatients?.length) {
      lines.push('\n3. Bệnh nhân vào mới:');
      r.newPatients.forEach((p, i) => {
        const by = formatBirthYearOrAge(p);
        lines.push(
          `  ${i + 1}. ${p.name} (${by ? `${by}, ` : ''}P.${p.room})${p.diagnosis ? ` — ${p.diagnosis}` : ''}`
        );
      });
    }
    if (r.otherIssues) {
      lines.push(`\n4. Tình hình khác: ${r.otherIssues}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Đã sao chép nội dung báo cáo trực.');
    } catch {
      showToast('Không thể sao chép tự động.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          Báo cáo trực ({dutyReports.length})
        </h2>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Lập báo cáo trực</span>
        </button>
      </div>

      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo ngày (13/12/2026 hoặc 2026-12-13), bác sĩ trực, điều dưỡng hoặc tên bệnh nhân..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
      </div>

      {displayedReports.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl divide-y divide-[#F1EEF9] dark:divide-[#1F2138] overflow-hidden">
          {displayedReports.map((r) => {
            const parsed = r.date ? parseISO(r.date) : null;
            const label = parsed && !isNaN(parsed.getTime()) ? format(parsed, 'dd/MM/yyyy') : r.date;
            return (
              <div
                key={r.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    Ngày {label}
                  </div>
                  <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 truncate">
                    Bác sĩ trực: <span className="font-medium text-slate-800 dark:text-slate-100">{r.doctor || '—'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setViewing(r)}
                    className="h-9 px-3 rounded-lg border border-[#EAE6F6] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-500 inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Xem</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPdf(r)}
                    disabled={isExportingPdf}
                    className="h-9 px-3 rounded-lg bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{isExportingPdf && reportForPdf?.id === r.id ? 'Đang xuất...' : 'Xuất PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="h-9 w-9 rounded-lg border border-[#EAE6F6] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:border-violet-500 inline-flex items-center justify-center"
                    aria-label="Sửa"
                    title="Sửa"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r, label)}
                    className="h-9 w-9 rounded-lg border border-[#EAE6F6] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-900 text-slate-400 hover:text-red-600 hover:border-red-300 inline-flex items-center justify-center"
                    aria-label="Xóa"
                    title="Xóa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!search.trim() && (
        <LoadMoreDaysFooter
          remainingItems={recentSlice.remainingItemsCount}
          remainingDays={recentSlice.remainingDatesCount}
          isExpanded={visibleDays > 5}
          itemUnit="báo cáo"
          onLoadMore={() => setVisibleDays((d) => d + 5)}
          onCollapse={() => setVisibleDays(5)}
        />
      )}

      {/* View Detail Modal */}
      {activeViewing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setViewing(null)}
          />
          <div className="relative z-10 w-full sm:max-w-2xl max-h-[90dvh] bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-[#EAE6F6] dark:border-[#242640] flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Báo cáo trực ngày {activeViewing.date}
              </h3>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => copyReportText(activeViewing)}
                  className="h-8 px-2.5 sm:px-3 rounded-lg border border-[#EAE6F6] dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 hover:border-violet-500"
                  title="Sao chép"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sao chép</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPdf(activeViewing)}
                  disabled={isExportingPdf}
                  className="h-8 px-2.5 sm:px-3 rounded-lg bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{isExportingPdf ? 'Đang xuất...' : 'PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReport(activeViewing)}
                  className="h-8 px-2.5 sm:px-3 rounded-lg border border-[#EAE6F6] dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 hover:border-violet-500"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">In</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewing(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 sm:space-y-5 text-sm pb-safe flex-1 min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-400">BS trực lãnh đạo: </span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {activeViewing.leaderDoctor || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Bác sĩ trực: </span>
                  <strong className="text-slate-900 dark:text-slate-100">{activeViewing.doctor || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Điều dưỡng trực: </span>
                  <strong className="text-slate-900 dark:text-slate-100">{activeViewing.nurses || '—'}</strong>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono text-center">
                {[
                  { k: 'Cũ', v: activeViewing.stats?.old || '0' },
                  { k: 'Vào', v: activeViewing.stats?.in || '0' },
                  { k: 'Ra', v: activeViewing.stats?.out || '0' },
                  { k: 'CK', v: activeViewing.stats?.transferDept || '0' },
                  { k: 'CV', v: activeViewing.stats?.transferHosp || '0' },
                  { k: 'Còn', v: activeViewing.stats?.remaining || '0' },
                ].map((s) => (
                  <div
                    key={s.k}
                    className="p-2 rounded-xl border border-[#EAE6F6] dark:border-[#242640] bg-[#FAF8FF] dark:bg-slate-950"
                  >
                    <div className="text-[11px] font-sans text-slate-500">{s.k}</div>
                    <div className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {s.v}
                    </div>
                  </div>
                ))}
              </div>

              {activeViewing.newPatients?.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-500 mb-2">
                    Bệnh nhân vào mới ({activeViewing.newPatients.length})
                  </h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {activeViewing.newPatients.map((p) => {
                      const by = formatBirthYearOrAge(p);
                      return (
                        <div key={p.id} className="px-3.5 py-2.5 text-xs">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{p.name}</span>
                          <span className="text-slate-500">
                            {' '}· {by ? `${by} · ` : ''}P.{p.room || '—'}
                          </span>
                          {p.diagnosis && (
                            <div className="text-slate-700 dark:text-slate-300 mt-0.5">{p.diagnosis}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeViewing.progressPatients?.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-500 mb-2">
                    Bệnh nhân diễn biến ({activeViewing.progressPatients.length})
                  </h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {activeViewing.progressPatients.map((p) => (
                      <div key={p.id} className="px-3.5 py-2.5 text-xs space-y-1">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {p.name} <span className="font-normal text-slate-500">· P.{p.room}</span>
                        </div>
                        {p.diagnosis && (
                          <div className="text-slate-700 dark:text-slate-300 font-medium">
                            {p.diagnosis}
                          </div>
                        )}
                        {p.events?.map((ev) => (
                          <div key={ev.id} className="text-slate-600 dark:text-slate-300">
                            <span className="font-mono text-violet-600 dark:text-violet-400">{ev.time}</span>:{' '}
                            {ev.description}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeViewing.transferPatients?.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-500 mb-2">
                    Bệnh nhân chuyển khoa / chuyển viện ({activeViewing.transferPatients.length})
                  </h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {activeViewing.transferPatients.map((p) => (
                      <div key={p.id} className="px-3.5 py-2.5 text-xs space-y-0.5">
                        <div>
                          <span className="font-bold text-slate-900 dark:text-slate-100">{p.name}</span>
                          <span className="text-slate-500">
                            {' '}· {p.age ? `${p.age}t · ` : ''}P.{p.room} → {p.transferTo}
                          </span>
                        </div>
                        {p.diagnosis && (
                          <div className="text-slate-700 dark:text-slate-300">{p.diagnosis}</div>
                        )}
                        {p.reason && (
                          <div className="text-slate-500 dark:text-slate-400">
                            Lý do chuyển: {p.reason}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeViewing.otherIssues && (
                <div>
                  <h4 className="text-xs font-bold text-slate-500 mb-1">Tình hình khác</h4>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{activeViewing.otherIssues}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowForm(false)}
          />
          <div className="relative z-10 w-full sm:max-w-3xl max-h-[90dvh] bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-[#EAE6F6] dark:border-[#242640] flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? `Sửa báo cáo trực (${editing.date})` : 'Lập báo cáo trực mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 sm:space-y-5 flex-1 min-h-0">
              {/* Shift Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngày trực *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bác sĩ trực lãnh đạo
                  </label>
                  <AutoExpandField
                    value={form.leaderDoctor || ''}
                    onChange={(e) => setForm({ ...form, leaderDoctor: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bác sĩ trực
                  </label>
                  <AutoExpandField
                    value={form.doctor}
                    onChange={(e) => setForm({ ...form, doctor: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Điều dưỡng trực
                  </label>
                  <AutoExpandField
                    value={form.nurses}
                    onChange={(e) => setForm({ ...form, nurses: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Stats */}
              <div>
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Quân số
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {(
                    [
                      { k: 'old', l: 'BN cũ' },
                      { k: 'in', l: 'Vào viện' },
                      { k: 'out', l: 'Ra viện' },
                      { k: 'transferDept', l: 'Chuyển khoa' },
                      { k: 'transferHosp', l: 'Chuyển viện' },
                      { k: 'remaining', l: 'Hiện diện' },
                    ] as const
                  ).map((item) => (
                    <div key={item.k}>
                      <label className="block text-[11px] text-slate-500 mb-1">{item.l}</label>
                      <input
                        type="number"
                        value={form.stats[item.k]}
                        onChange={(e) => updateStat(item.k, e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* New Patients Section auto-filled from 7h-7h DHST mới */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Bệnh nhân vào mới ({form.newPatients.length})
                </div>

                {form.newPatients.map((p, idx) => (
                  <div
                    key={p.id}
                    className="grid grid-cols-1 sm:grid-cols-12 items-start gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40"
                  >
                    <AutoExpandField
                      value={p.name}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          newPatients: prev.newPatients.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Họ tên"
                      className="sm:col-span-4 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={p.birthYear ?? p.age ?? ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          newPatients: prev.newPatients.map((item, i) =>
                            i === idx
                              ? { ...item, birthYear: e.target.value, age: e.target.value }
                              : item
                          ),
                        }))
                      }
                      placeholder="Năm sinh"
                      className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <AutoExpandField
                      value={p.room}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          newPatients: prev.newPatients.map((item, i) =>
                            i === idx ? { ...item, room: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Phòng"
                      className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <AutoExpandField
                      allowNewlines
                      value={p.diagnosis}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          newPatients: prev.newPatients.map((item, i) =>
                            i === idx ? { ...item, diagnosis: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Chẩn đoán"
                      className="sm:col-span-3 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          newPatients: prev.newPatients.filter((_, i) => i !== idx),
                        }))
                      }
                      className="sm:col-span-1 h-9 text-xs text-red-600 font-medium"
                    >
                      Xóa
                    </button>
                  </div>
                ))}
              </div>

              {/* Progress Patients */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Bệnh nhân diễn biến trong trực ({form.progressPatients.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        progressPatients: [
                          ...prev.progressPatients,
                          {
                            id: Date.now().toString(),
                            name: '',
                            room: '',
                            diagnosis: '',
                            events: [
                              {
                                id: `${Date.now()}-ev`,
                                time: format(new Date(), 'HH:mm'),
                                description: '',
                              },
                            ],
                          },
                        ],
                      }))
                    }
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    + Thêm BN diễn biến
                  </button>
                </div>

                {form.progressPatients.map((p, idx) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 items-start gap-2">
                      <AutoExpandField
                        value={p.name}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            progressPatients: prev.progressPatients.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Tên bệnh nhân"
                        className="sm:col-span-4 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <AutoExpandField
                        value={p.room}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            progressPatients: prev.progressPatients.map((item, i) =>
                              i === idx ? { ...item, room: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Phòng"
                        className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                      <AutoExpandField
                        allowNewlines
                        value={p.diagnosis || ''}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            progressPatients: prev.progressPatients.map((item, i) =>
                              i === idx ? { ...item, diagnosis: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Chẩn đoán"
                        className="sm:col-span-5 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            progressPatients: prev.progressPatients.filter((_, i) => i !== idx),
                          }))
                        }
                        className="sm:col-span-1 h-9 text-xs text-red-600 font-medium"
                      >
                        Xóa
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {p.events.map((ev, eIdx) => (
                        <div key={ev.id} className="flex items-start gap-2">
                          <Time24Input
                            compact
                            value={ev.time}
                            onChange={(nextTime) =>
                              setForm((prev) => ({
                                ...prev,
                                progressPatients: prev.progressPatients.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        events: item.events.map((x, j) =>
                                          j === eIdx ? { ...x, time: nextTime } : x
                                        ),
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="w-[88px] shrink-0 bg-white dark:bg-slate-900 rounded-lg"
                          />
                          <AutoExpandField
                            allowNewlines
                            value={ev.description}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                progressPatients: prev.progressPatients.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        events: item.events.map((x, j) =>
                                          j === eIdx ? { ...x, description: e.target.value } : x
                                        ),
                                      }
                                    : item
                                ),
                              }))
                            }
                            placeholder="Diễn biến & xử trí..."
                            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                          {p.events.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  progressPatients: prev.progressPatients.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          events: item.events.filter((_, j) => j !== eIdx),
                                        }
                                      : item
                                  ),
                                }))
                              }
                              className="h-9 w-8 rounded-lg text-slate-400 hover:text-red-600 inline-flex items-center justify-center shrink-0"
                              aria-label="Xóa diễn biến"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            progressPatients: prev.progressPatients.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    events: [
                                      ...item.events,
                                      {
                                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                        time: format(new Date(), 'HH:mm'),
                                        description: '',
                                      },
                                    ],
                                  }
                                : item
                            ),
                          }))
                        }
                        className="h-7 px-2.5 rounded-lg border border-[#DFD8FA] dark:border-violet-800 bg-[#F3EEFF]/80 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Thêm diễn biến</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Transfer Patients */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Bệnh nhân chuyển khoa / chuyển viện ({form.transferPatients.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        transferPatients: [
                          ...prev.transferPatients,
                          {
                            id: Date.now().toString(),
                            name: '',
                            age: '',
                            room: '',
                            diagnosis: '',
                            transferTo: '',
                            reason: '',
                          },
                        ],
                      }))
                    }
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    + Thêm BN chuyển
                  </button>
                </div>

                {form.transferPatients.map((p, idx) => (
                  <div
                    key={p.id}
                    className="space-y-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 items-start gap-2">
                      <AutoExpandField
                        value={p.name}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            transferPatients: prev.transferPatients.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Họ tên"
                        className="sm:col-span-5 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <AutoExpandField
                        value={p.room}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            transferPatients: prev.transferPatients.map((item, i) =>
                              i === idx ? { ...item, room: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Phòng"
                        className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                      <AutoExpandField
                        value={p.transferTo}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            transferPatients: prev.transferPatients.map((item, i) =>
                              i === idx ? { ...item, transferTo: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Chuyển đến"
                        className="sm:col-span-4 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            transferPatients: prev.transferPatients.filter((_, i) => i !== idx),
                          }))
                        }
                        className="sm:col-span-1 h-9 text-xs text-red-600 font-medium"
                      >
                        Xóa
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 items-start gap-2">
                      <AutoExpandField
                        allowNewlines
                        value={p.diagnosis}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            transferPatients: prev.transferPatients.map((item, i) =>
                              i === idx ? { ...item, diagnosis: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Chẩn đoán"
                        className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <AutoExpandField
                        allowNewlines
                        value={p.reason || ''}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            transferPatients: prev.transferPatients.map((item, i) =>
                              i === idx ? { ...item, reason: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Lý do chuyển"
                        className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Other Issues */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Tình hình khác / An ninh tài sản
                </label>
                <AutoExpandField
                  collapsedRows={2}
                  allowNewlines
                  value={form.otherIssues}
                  onChange={(e) => setForm({ ...form, otherIssues: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-[#EAE6F6] dark:border-[#242640] bg-white dark:bg-[#111325] flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu báo cáo trực'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Offscreen A4 renderer for PDF generation */}
      {reportForPdf && (
        <div
          data-pdf-root="true"
          style={{
            position: 'fixed',
            left: '-10000px',
            top: 0,
            width: '182mm',
            backgroundColor: '#ffffff',
            color: '#000000',
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <div ref={pdfContainerRef}>
            <DutyReportPrintable report={reportForPdf} />
          </div>
        </div>
      )}

      {/* Dedicated A4 Print Portal (visible only in @media print) */}
      {reportForPrint &&
        createPortal(
          <div className="duty-print-portal">
            <DutyReportPrintable report={reportForPrint} />
          </div>,
          document.body
        )}
    </div>
  );
}
