import { format, parseISO } from 'date-fns';
import { BGPatient, BGRecord, DailyVitalSign } from '../types';
import {
  BG_SLOTS,
  BGSlotId,
  formatInsulinCompact,
  getBGLevel,
} from './bloodGlucoseHelpers';
import { evaluateVitalIssues, parseBP } from './clinicalAlerts';

export interface GeneratedExportImage {
  dataUrl: string;
  blob: Blob;
  filename: string;
  width: number;
  height: number;
}

const FONT_SANS = '"Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_DISPLAY = '"Be Vietnam Pro", "Manrope", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function formatDisplayDate(dateStr: string): string {
  const parsed = parseISO(dateStr);
  return isNaN(parsed.getTime()) ? dateStr : format(parsed, 'dd/MM/yyyy');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

async function canvasToResult(
  canvas: HTMLCanvasElement,
  filename: string
): Promise<GeneratedExportImage> {
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Không thể tạo dữ liệu ảnh PNG.'));
    }, 'image/png');
  });
  return {
    dataUrl,
    blob,
    filename,
    width: canvas.width,
    height: canvas.height,
  };
}

function getBpColor(bp?: string): string {
  const parsed = parseBP(bp);
  if (!parsed) return '#0F172A';
  if (parsed.sys >= 180 || parsed.dia >= 110 || parsed.sys < 90 || parsed.dia < 55) {
    return '#DC2626';
  }
  if (parsed.sys >= 160 || parsed.dia >= 100) return '#D97706';
  return '#0F172A';
}

function getPulseColor(pulse?: string): string {
  const n = Number(pulse);
  if (isNaN(n) || n <= 0) return '#0F172A';
  if (n >= 130 || n < 45) return '#DC2626';
  if (n > 110 || n < 50) return '#D97706';
  return '#0F172A';
}

function getTempColor(temp?: string): string {
  const n = Number(temp);
  if (isNaN(n) || n <= 0) return '#0F172A';
  if (n >= 39.5 || n < 35.5) return '#DC2626';
  if (n >= 38.5) return '#D97706';
  return '#0F172A';
}

function getSpo2Color(spo2?: string): string {
  const n = Number(spo2);
  if (isNaN(n) || n <= 0) return '#0F172A';
  if (n < 90) return '#DC2626';
  if (n < 94) return '#D97706';
  return '#0F172A';
}

export interface DailyVitalsSessionInput {
  time: string;
  items: DailyVitalSign[];
}

export async function generateDailyVitalsPng(params: {
  date: string;
  sessions: DailyVitalsSessionInput[];
}): Promise<GeneratedExportImage | null> {
  if (typeof document === 'undefined') return null;
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness errors
    }
  }

  const { date, sessions } = params;
  const totalRecords = sessions.reduce((sum, s) => sum + s.items.length, 0);
  if (totalRecords === 0) return null;

  const scale = 2;
  const width = 960;
  const pad = 28;
  const contentW = width - pad * 2;

  // Column widths (sum = 904)
  const colIdx = 44;
  const colName = 224;
  const colRoom = 74;
  const colBp = 104;
  const colPulse = 74;
  const colTemp = 82;
  const colSpo2 = 76;
  const colNote = contentW - (colIdx + colName + colRoom + colBp + colPulse + colTemp + colSpo2);

  // Measure pass using offscreen canvas
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;

  interface MeasuredVitalRow {
    record: DailyVitalSign;
    nameLines: string[];
    noteLines: string[];
    issueText: string;
    issueSeverity?: 'critical' | 'warning';
    rowHeight: number;
  }

  interface MeasuredSession {
    time: string;
    rows: MeasuredVitalRow[];
    blockHeight: number;
  }

  const headerH = 82;
  const sessionBannerH = 38;
  const tableHeadH = 34;
  const sessionGap = 18;
  const footerH = 40;

  const measuredSessions: MeasuredSession[] = sessions.map((session) => {
    const rows: MeasuredVitalRow[] = session.items.map((record) => {
      mctx.font = `700 13.5px ${FONT_SANS}`;
      const nameLines = wrapText(mctx, record.patientName || '—', colName - 16, 2);

      const issue = evaluateVitalIssues(record);
      const issueText = issue ? issue.reasons.join(' · ') : '';
      const combinedNote = [issueText, record.note?.trim() || ''].filter(Boolean).join(' — ');

      mctx.font = `500 12px ${FONT_SANS}`;
      const noteLines = combinedNote ? wrapText(mctx, combinedNote, colNote - 16, 3) : [];

      const textLines = Math.max(nameLines.length, noteLines.length, 1);
      const rowHeight = Math.max(44, textLines * 17 + 18);

      return {
        record,
        nameLines,
        noteLines,
        issueText,
        issueSeverity: issue?.severity,
        rowHeight,
      };
    });

    const rowsH = rows.reduce((sum, r) => sum + r.rowHeight, 0);
    return {
      time: session.time,
      rows,
      blockHeight: sessionBannerH + tableHeadH + rowsH,
    };
  });

  const bodyH =
    measuredSessions.reduce((sum, s) => sum + s.blockHeight, 0) +
    Math.max(0, measuredSessions.length - 1) * sessionGap;
  const height = pad + headerH + 14 + bodyH + footerH + pad;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);

  // Canvas background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Header card
  drawRoundedRect(ctx, pad, pad, contentW, headerH, 16);
  ctx.fillStyle = '#F5F2FF';
  ctx.fill();
  ctx.strokeStyle = '#E4DDF8';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#6D28D9';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText('KHOA NỘI TỔNG HỢP', pad + 20, pad + 26);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillText('DANH SÁCH KẾT QUẢ DẤU HIỆU SINH TỒN', pad + 20, pad + 56);

  const dateLabel = formatDisplayDate(date);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1E1B4B';
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.fillText(`Ngày ${dateLabel}`, pad + contentW - 20, pad + 34);

  ctx.fillStyle = '#64748B';
  ctx.font = `500 12px ${FONT_SANS}`;
  ctx.fillText(
    `${sessions.length} cữ đo · ${totalRecords} lượt · Xuất lúc ${format(new Date(), 'HH:mm')}`,
    pad + contentW - 20,
    pad + 56
  );

  // Draw each session block
  let curY = pad + headerH + 14;

  measuredSessions.forEach((session) => {
    // Outer session card
    drawRoundedRect(ctx, pad, curY, contentW, session.blockHeight, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E5E1F4';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Session banner (top rounded)
    ctx.save();
    drawRoundedRect(ctx, pad, curY, contentW, session.blockHeight, 14);
    ctx.clip();

    ctx.fillStyle = '#F8F6FF';
    ctx.fillRect(pad, curY, contentW, sessionBannerH);

    ctx.strokeStyle = '#EAE6F6';
    ctx.beginPath();
    ctx.moveTo(pad, curY + sessionBannerH);
    ctx.lineTo(pad + contentW, curY + sessionBannerH);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#4C1D95';
    ctx.font = `700 13.5px ${FONT_MONO}`;
    ctx.fillText(`Cữ ${session.time || '—'}`, pad + 16, curY + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748B';
    ctx.font = `600 12px ${FONT_SANS}`;
    ctx.fillText(`${session.rows.length} bệnh nhân`, pad + contentW - 16, curY + 23);

    // Table header row
    const thY = curY + sessionBannerH;
    ctx.fillStyle = '#FCFBFD';
    ctx.fillRect(pad, thY, contentW, tableHeadH);
    ctx.strokeStyle = '#EFEBF8';
    ctx.beginPath();
    ctx.moveTo(pad, thY + tableHeadH);
    ctx.lineTo(pad + contentW, thY + tableHeadH);
    ctx.stroke();

    const xIdx = pad;
    const xName = xIdx + colIdx;
    const xRoom = xName + colName;
    const xBp = xRoom + colRoom;
    const xPulse = xBp + colBp;
    const xTemp = xPulse + colPulse;
    const xSpo2 = xTemp + colTemp;
    const xNote = xSpo2 + colSpo2;

    ctx.fillStyle = '#64748B';
    ctx.font = `700 11.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('STT', xIdx + colIdx / 2, thY + 21);
    ctx.textAlign = 'left';
    ctx.fillText('Bệnh nhân', xName + 8, thY + 21);
    ctx.textAlign = 'center';
    ctx.fillText('Phòng', xRoom + colRoom / 2, thY + 21);
    ctx.textAlign = 'right';
    ctx.fillText('Huyết áp', xBp + colBp - 10, thY + 21);
    ctx.fillText('Mạch', xPulse + colPulse - 10, thY + 21);
    ctx.fillText('Nhiệt độ', xTemp + colTemp - 10, thY + 21);
    ctx.fillText('SpO2', xSpo2 + colSpo2 - 10, thY + 21);
    ctx.textAlign = 'left';
    ctx.fillText('Ghi chú / Lưu ý', xNote + 10, thY + 21);

    // Rows
    let rowY = thY + tableHeadH;
    session.rows.forEach((mRow, idx) => {
      const { record, nameLines, noteLines, issueSeverity, rowHeight } = mRow;

      if (idx % 2 === 1) {
        ctx.fillStyle = '#FAF9FE';
        ctx.fillRect(pad, rowY, contentW, rowHeight);
      }

      if (idx > 0) {
        ctx.strokeStyle = '#F1EEF9';
        ctx.beginPath();
        ctx.moveTo(pad, rowY);
        ctx.lineTo(pad + contentW, rowY);
        ctx.stroke();
      }

      const midY = rowY + rowHeight / 2 + 4.5;

      // STT
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 12px ${FONT_MONO}`;
      ctx.fillText(String(idx + 1), xIdx + colIdx / 2, midY);

      // Patient name
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 13.5px ${FONT_SANS}`;
      const nameStartY = rowY + (rowHeight - nameLines.length * 17) / 2 + 13;
      nameLines.forEach((line, lIdx) => {
        ctx.fillText(line, xName + 8, nameStartY + lIdx * 17);
      });

      // Room
      ctx.textAlign = 'center';
      ctx.fillStyle = '#475569';
      ctx.font = `600 12.5px ${FONT_MONO}`;
      ctx.fillText(record.room || '—', xRoom + colRoom / 2, midY);

      // BP
      ctx.textAlign = 'right';
      ctx.fillStyle = getBpColor(record.bloodPressure);
      ctx.font = `700 13.5px ${FONT_MONO}`;
      ctx.fillText(record.bloodPressure || '—', xBp + colBp - 10, midY);

      // Pulse
      ctx.fillStyle = getPulseColor(record.pulse);
      ctx.fillText(record.pulse || '—', xPulse + colPulse - 10, midY);

      // Temp
      ctx.fillStyle = getTempColor(record.temperature);
      ctx.fillText(record.temperature ? `${record.temperature}°` : '—', xTemp + colTemp - 10, midY);

      // SpO2
      ctx.fillStyle = getSpo2Color(record.spo2);
      ctx.fillText(record.spo2 ? `${record.spo2}%` : '—', xSpo2 + colSpo2 - 10, midY);

      // Note / Issue
      ctx.textAlign = 'left';
      if (noteLines.length > 0) {
        ctx.fillStyle =
          issueSeverity === 'critical'
            ? '#DC2626'
            : issueSeverity === 'warning'
              ? '#B45309'
              : '#475569';
        ctx.font = `${issueSeverity ? '600' : '500'} 12px ${FONT_SANS}`;
        const noteStartY = rowY + (rowHeight - noteLines.length * 16.5) / 2 + 12.5;
        noteLines.forEach((line, lIdx) => {
          ctx.fillText(line, xNote + 10, noteStartY + lIdx * 16.5);
        });
      } else {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `500 12px ${FONT_SANS}`;
        ctx.fillText('—', xNote + 10, midY);
      }

      rowY += rowHeight;
    });

    ctx.restore();
    curY += session.blockHeight + sessionGap;
  });

  // Footer legend
  const footY = height - pad - 10;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = `500 11.5px ${FONT_SANS}`;
  ctx.fillText('Màu đỏ: giá trị nguy kịch · Màu cam: cần theo dõi sát', pad + 4, footY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 11.5px ${FONT_SANS}`;
  ctx.fillText('Khoa Nội Tổng Hợp', pad + contentW - 4, footY);

  const safeDate = date.replace(/[^0-9-]/g, '') || format(new Date(), 'yyyy-MM-dd');
  return canvasToResult(canvas, `sinh-hieu-${safeDate}.png`);
}

export interface DailyBloodGlucoseRowInput {
  patient: BGPatient;
  slots: Partial<Record<BGSlotId, BGRecord>>;
  otherRecords: BGRecord[];
}

export async function generateDailyBloodGlucosePng(params: {
  date: string;
  rows: DailyBloodGlucoseRowInput[];
  totalMeasurements: number;
}): Promise<GeneratedExportImage | null> {
  if (typeof document === 'undefined') return null;
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness errors
    }
  }

  const { date, rows, totalMeasurements } = params;
  if (rows.length === 0) return null;

  const scale = 2;
  const width = 980;
  const pad = 28;
  const contentW = width - pad * 2;

  const colIdx = 42;
  const colPatient = 226;
  const colSlotW = (contentW - colIdx - colPatient) / 4;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;

  interface MeasuredBgRow {
    input: DailyBloodGlucoseRowInput;
    nameLines: string[];
    slotInsLines: Record<BGSlotId, string[]>;
    otherSummaryLines: string[];
    mainHeight: number;
    otherHeight: number;
    totalHeight: number;
  }

  const headerH = 82;
  const tableHeadH = 38;
  const footerH = 44;

  const measuredRows: MeasuredBgRow[] = rows.map((input) => {
    mctx.font = `700 13.5px ${FONT_SANS}`;
    const nameLines = wrapText(mctx, input.patient.name || '—', colPatient - 16, 2);

    const slotInsLines: Record<BGSlotId, string[]> = {
      '06:00': [],
      '11:00': [],
      '17:00': [],
      '21:00': [],
    };
    let maxInsLines = 1;

    mctx.font = `500 11.5px ${FONT_SANS}`;
    BG_SLOTS.forEach((slot) => {
      const rec = input.slots[slot.id];
      const hasVal = rec && rec.testResult !== undefined && rec.testResult !== '';
      const ins = formatInsulinCompact(rec);
      const label = ins || (hasVal ? 'Không dùng' : '');
      const wrapped = label ? wrapText(mctx, label, colSlotW - 20, 2) : [];
      slotInsLines[slot.id] = wrapped;
      if (wrapped.length > maxInsLines) maxInsLines = wrapped.length;
    });

    const otherText = input.otherRecords
      .map((rec) => {
        const hasVal = rec.testResult !== undefined && rec.testResult !== '';
        const ins = formatInsulinCompact(rec);
        return `${rec.time || '—'}: ${hasVal ? rec.testResult : '—'}${ins ? ` (${ins})` : ''}`;
      })
      .join('   ·   ');

    mctx.font = `600 11.5px ${FONT_MONO}`;
    const otherSummaryLines = otherText
      ? wrapText(mctx, `Mốc khác: ${otherText}`, contentW - colIdx - 28, 2)
      : [];

    const nameBlockH = nameLines.length * 17 + 22;
    const slotBlockH = 34 + maxInsLines * 15 + 14;
    const mainHeight = Math.max(66, nameBlockH + 14, slotBlockH);
    const otherHeight = otherSummaryLines.length > 0 ? otherSummaryLines.length * 16 + 14 : 0;

    return {
      input,
      nameLines,
      slotInsLines,
      otherSummaryLines,
      mainHeight,
      otherHeight,
      totalHeight: mainHeight + otherHeight,
    };
  });

  const tableBodyH = measuredRows.reduce((sum, r) => sum + r.totalHeight, 0);
  const tableTotalH = tableHeadH + tableBodyH;
  const height = pad + headerH + 14 + tableTotalH + footerH + pad;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Header Banner
  drawRoundedRect(ctx, pad, pad, contentW, headerH, 16);
  ctx.fillStyle = '#FFF7ED';
  ctx.fill();
  ctx.strokeStyle = '#FBD9B8';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#C2410C';
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillText('KHOA NỘI TỔNG HỢP', pad + 20, pad + 26);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillText('DANH SÁCH KẾT QUẢ ĐƯỜNG HUYẾT & INSULIN', pad + 20, pad + 56);

  const dateLabel = formatDisplayDate(date);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7C2D12';
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.fillText(`Ngày ${dateLabel}`, pad + contentW - 20, pad + 34);

  ctx.fillStyle = '#64748B';
  ctx.font = `500 12px ${FONT_SANS}`;
  ctx.fillText(
    `${rows.length} bệnh nhân · ${totalMeasurements} lượt đo · Xuất lúc ${format(new Date(), 'HH:mm')}`,
    pad + contentW - 20,
    pad + 56
  );

  // Main Table Card
  const tableY = pad + headerH + 14;
  drawRoundedRect(ctx, pad, tableY, contentW, tableTotalH, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E5E1F4';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  drawRoundedRect(ctx, pad, tableY, contentW, tableTotalH, 14);
  ctx.clip();

  // Table header
  ctx.fillStyle = '#F7F4FF';
  ctx.fillRect(pad, tableY, contentW, tableHeadH);
  ctx.strokeStyle = '#EAE6F6';
  ctx.beginPath();
  ctx.moveTo(pad, tableY + tableHeadH);
  ctx.lineTo(pad + contentW, tableY + tableHeadH);
  ctx.stroke();

  const xIdx = pad;
  const xPatient = xIdx + colIdx;
  const xSlotsStart = xPatient + colPatient;

  ctx.fillStyle = '#475569';
  ctx.font = `700 12px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('STT', xIdx + colIdx / 2, tableY + 23);
  ctx.textAlign = 'left';
  ctx.fillText('Bệnh nhân / Phòng', xPatient + 10, tableY + 23);

  ctx.font = `700 12.5px ${FONT_MONO}`;
  BG_SLOTS.forEach((slot, sIdx) => {
    const cx = xSlotsStart + sIdx * colSlotW + colSlotW / 2;
    ctx.textAlign = 'center';
    ctx.fillText(`${slot.timeLabel} (${slot.periodLabel})`, cx, tableY + 23);
  });

  // Rows
  let curY = tableY + tableHeadH;
  measuredRows.forEach((mRow, idx) => {
    const { input, nameLines, slotInsLines, otherSummaryLines, mainHeight, otherHeight, totalHeight } =
      mRow;

    if (idx % 2 === 1) {
      ctx.fillStyle = '#FAF9FE';
      ctx.fillRect(pad, curY, contentW, totalHeight);
    }

    if (idx > 0) {
      ctx.strokeStyle = '#EAE6F6';
      ctx.beginPath();
      ctx.moveTo(pad, curY);
      ctx.lineTo(pad + contentW, curY);
      ctx.stroke();
    }

    // Vertical column dividers inside main row
    ctx.strokeStyle = '#F1EEF9';
    BG_SLOTS.forEach((_, sIdx) => {
      const lx = xSlotsStart + sIdx * colSlotW;
      ctx.beginPath();
      ctx.moveTo(lx, curY);
      ctx.lineTo(lx, curY + mainHeight);
      ctx.stroke();
    });

    // STT
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillText(String(idx + 1), xIdx + colIdx / 2, curY + mainHeight / 2 + 4);

    // Patient info
    ctx.textAlign = 'left';
    const infoBlockH = nameLines.length * 17 + 16;
    const nameTop = curY + (mainHeight - infoBlockH) / 2 + 13;
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 13.5px ${FONT_SANS}`;
    nameLines.forEach((line, lIdx) => {
      ctx.fillText(line, xPatient + 10, nameTop + lIdx * 17);
    });

    const metaText = [
      input.patient.room ? `P.${input.patient.room}` : '',
      input.patient.doctor ? `BS ${input.patient.doctor}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    ctx.fillStyle = '#64748B';
    ctx.font = `500 11.5px ${FONT_SANS}`;
    ctx.fillText(metaText || '—', xPatient + 10, nameTop + nameLines.length * 17 + 2);

    // 4 Slots
    BG_SLOTS.forEach((slot, sIdx) => {
      const cellX = xSlotsStart + sIdx * colSlotW;
      const cx = cellX + colSlotW / 2;
      const rec = input.slots[slot.id];
      const hasVal = rec && rec.testResult !== undefined && rec.testResult !== '';
      const insLines = slotInsLines[slot.id];

      if (!hasVal && insLines.length === 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `500 14px ${FONT_MONO}`;
        ctx.fillText('—', cx, curY + mainHeight / 2 + 5);
        return;
      }

      const level = getBGLevel(rec?.testResult);
      const pillBg =
        level === 'target'
          ? '#ECFDF5'
          : level === 'elevated'
            ? '#FFFBEB'
            : level === 'high' || level === 'low'
              ? '#FEF2F2'
              : '#F8FAFC';
      const pillFg =
        level === 'target'
          ? '#047857'
          : level === 'elevated'
            ? '#B45309'
            : level === 'high' || level === 'low'
              ? '#DC2626'
              : '#64748B';

      const pillW = Math.min(colSlotW - 22, 118);
      const pillH = 26;
      const pillY = curY + 11;

      if (hasVal) {
        drawRoundedRect(ctx, cx - pillW / 2, pillY, pillW, pillH, 8);
        ctx.fillStyle = pillBg;
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.fillStyle = pillFg;
        ctx.font = `700 14px ${FONT_MONO}`;
        ctx.fillText(`${rec!.testResult}`, cx, pillY + 18);
      } else {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94A3B8';
        ctx.font = `600 13px ${FONT_MONO}`;
        ctx.fillText('—', cx, pillY + 18);
      }

      if (insLines.length > 0) {
        const hasRealIns = Boolean(formatInsulinCompact(rec));
        ctx.textAlign = 'center';
        ctx.fillStyle = hasRealIns ? '#334155' : '#94A3B8';
        ctx.font = `${hasRealIns ? '600' : '500'} 11.5px ${FONT_SANS}`;
        insLines.forEach((line, lIdx) => {
          ctx.fillText(line, cx, pillY + pillH + 15 + lIdx * 15);
        });
      }
    });

    // Optional "Mốc khác" band
    if (otherHeight > 0) {
      const otherY = curY + mainHeight;
      ctx.fillStyle = '#F5F2FF';
      ctx.fillRect(xPatient, otherY, contentW - colIdx, otherHeight);
      ctx.strokeStyle = '#EAE6F6';
      ctx.beginPath();
      ctx.moveTo(xPatient, otherY);
      ctx.lineTo(pad + contentW, otherY);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#5B21B6';
      ctx.font = `600 11.5px ${FONT_MONO}`;
      otherSummaryLines.forEach((line, lIdx) => {
        ctx.fillText(line, xPatient + 10, otherY + 17 + lIdx * 16);
      });
    }

    curY += totalHeight;
  });

  ctx.restore();

  // Footer Legend
  const footY = height - pad - 12;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.fillText('Đường huyết (mmol/L):', pad + 4, footY);

  const legends = [
    { color: '#16A34A', label: '3.9 – 8.9' },
    { color: '#D97706', label: '9.0 – 11.9' },
    { color: '#DC2626', label: '≥ 12.0 / < 3.9' },
  ];
  let lx = pad + 158;
  legends.forEach((leg) => {
    ctx.fillStyle = leg.color;
    ctx.beginPath();
    ctx.arc(lx, footY - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillText(leg.label, lx + 10, footY);
    lx += 126;
  });

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 11.5px ${FONT_SANS}`;
  ctx.fillText('Khoa Nội Tổng Hợp', pad + contentW - 4, footY);

  const safeDate = date.replace(/[^0-9-]/g, '') || format(new Date(), 'yyyy-MM-dd');
  return canvasToResult(canvas, `duong-huyet-${safeDate}.png`);
}
