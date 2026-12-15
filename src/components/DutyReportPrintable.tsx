import React from 'react';
import { format, parseISO } from 'date-fns';
import { DutyReport } from '../types';

function formatReportDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  return isNaN(parsed.getTime()) ? dateStr : format(parsed, 'dd/MM/yyyy');
}

function formatBirthOrAge(birthYear?: string, age?: string): string {
  return (birthYear || age || '').trim();
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export default function DutyReportPrintable({ report }: { report: DutyReport }) {
  const transferPatients = report.transferPatients || [];
  const progressPatients = report.progressPatients || [];
  const newPatients = report.newPatients || [];

  let sectionCounter = 0;
  const nextRoman = () => {
    const numeral = ROMAN_NUMERALS[sectionCounter] || String(sectionCounter + 1);
    sectionCounter += 1;
    return numeral;
  };

  return (
    <div className="duty-a4-doc">
      <style>{`
        .duty-a4-doc {
          box-sizing: border-box;
          width: 100%;
          max-width: 182mm;
          margin: 0 auto;
          background-color: #ffffff;
          color: #111111;
          font-family: "Noto Serif", "Times New Roman", Times, Georgia, serif;
          font-size: 13px;
          line-height: 1.5;
          padding: 0 0 8mm 0;
          -webkit-font-smoothing: antialiased;
        }
        .duty-a4-doc *,
        .duty-a4-doc *::before,
        .duty-a4-doc *::after {
          box-sizing: border-box;
          color: #111111;
          font-family: "Noto Serif", "Times New Roman", Times, Georgia, serif;
        }
        .duty-a4-doc .doc-header {
          margin-bottom: 14px;
        }
        .duty-a4-doc .doc-header-block {
          display: inline-block;
          text-align: center;
        }
        .duty-a4-doc .doc-org-parent {
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          line-height: 1.4;
          letter-spacing: 0.2px;
        }
        .duty-a4-doc .doc-org-dept {
          font-size: 12.5px;
          font-weight: 700;
          text-transform: uppercase;
          line-height: 1.4;
          letter-spacing: 0.2px;
          padding-bottom: 4px;
          border-bottom: 1px solid #111111;
          display: inline-block;
        }
        .duty-a4-doc .doc-title {
          text-align: center;
          font-size: 17.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.3px;
          line-height: 1.35;
          margin: 14px 0 16px 0;
          page-break-after: avoid;
          break-after: avoid;
        }
        .duty-a4-doc .doc-section {
          margin-bottom: 14px;
          page-break-inside: auto;
        }
        .duty-a4-doc .doc-section-title {
          font-size: 13px;
          font-weight: 700;
          text-transform: uppercase;
          line-height: 1.4;
          margin-bottom: 6px;
          page-break-after: avoid;
          break-after: avoid;
        }
        .duty-a4-doc .doc-indent {
          padding-left: 18px;
          line-height: 1.55;
        }
        .duty-a4-doc .doc-line {
          margin-bottom: 3px;
        }
        .duty-a4-doc .doc-line:last-child {
          margin-bottom: 0;
        }
        .duty-a4-doc table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          margin-bottom: 4px;
        }
        .duty-a4-doc thead {
          display: table-header-group;
        }
        .duty-a4-doc tr {
          page-break-inside: avoid;
          break-inside: avoid;
        }
        .duty-a4-doc th,
        .duty-a4-doc td {
          border: 1px solid #222222;
          padding: 5px 7px 8px 7px;
          font-size: 12px;
          line-height: 1.42;
          vertical-align: middle;
          word-break: normal;
          overflow-wrap: break-word;
          text-align: left;
          background-color: #ffffff;
        }
        .duty-a4-doc th {
          font-weight: 700;
          text-align: center;
          background-color: #f3f4f6;
          padding: 6px 6px 9px 6px;
        }
        .duty-a4-doc .tc {
          text-align: center;
        }
        .duty-a4-doc .nw {
          white-space: nowrap;
        }
        .duty-a4-doc .up-bold {
          font-weight: 700;
          text-transform: uppercase;
        }
        .duty-a4-doc .ev-line {
          margin-bottom: 4px;
        }
        .duty-a4-doc .ev-line:last-child {
          margin-bottom: 0;
        }
        .duty-a4-doc .doc-sign-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          margin-top: 26px;
          page-break-inside: avoid;
          break-inside: avoid;
        }
        .duty-a4-doc .doc-sign-table td {
          border: none;
          background: transparent;
          text-align: center;
          vertical-align: top;
          padding: 4px 12px;
        }
        .duty-a4-doc .doc-sign-title {
          font-size: 13px;
          font-weight: 700;
          text-transform: uppercase;
          line-height: 1.35;
        }
        .duty-a4-doc .doc-sign-sub {
          font-size: 11.5px;
          font-style: italic;
          color: #333333;
          margin-top: 2px;
          margin-bottom: 62px;
        }
        .duty-a4-doc .doc-sign-name {
          font-size: 13px;
          font-weight: 600;
          min-height: 20px;
        }
      `}</style>

      <div className="doc-header">
        <div className="doc-header-block">
          <div className="doc-org-parent">BỆNH VIỆN HỮU NGHỊ ĐA KHOA NGHỆ AN - GIAI ĐOẠN 2</div>
          <div className="doc-org-dept">KHOA NỘI TỔNG HỢP</div>
        </div>
      </div>

      <h1 className="doc-title">BÁO CÁO TRỰC NGÀY {formatReportDate(report.date)}</h1>

      {/* I. Thành phần trực */}
      <div className="doc-section">
        <div className="doc-section-title">{nextRoman()}. THÀNH PHẦN TRỰC</div>
        <div className="doc-indent">
          {report.leaderDoctor && (
            <div className="doc-line">
              <strong>Bác sĩ trực lãnh đạo:</strong> {report.leaderDoctor}
            </div>
          )}
          <div className="doc-line">
            <strong>Bác sĩ trực:</strong> {report.doctor || '—'}
          </div>
          <div className="doc-line">
            <strong>Điều dưỡng trực:</strong> {report.nurses || '—'}
          </div>
        </div>
      </div>

      {/* II. Tình hình khoa */}
      <div className="doc-section">
        <div className="doc-section-title">{nextRoman()}. TÌNH HÌNH KHOA</div>
        <table>
          <colgroup>
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '14%' }} />
          </colgroup>
          <thead>
            <tr>
              <th className="nw">Cũ</th>
              <th className="nw">Vào</th>
              <th className="nw">Ra</th>
              <th className="nw">Chuyển khoa</th>
              <th className="nw">Chuyển viện</th>
              <th className="nw">Còn</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="tc nw">{report.stats?.old || '0'}</td>
              <td className="tc nw">{report.stats?.in || '0'}</td>
              <td className="tc nw">{report.stats?.out || '0'}</td>
              <td className="tc nw">{report.stats?.transferDept || '0'}</td>
              <td className="tc nw">{report.stats?.transferHosp || '0'}</td>
              <td className="tc nw">
                <strong>{report.stats?.remaining || '0'}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Bệnh chuyển */}
      {transferPatients.length > 0 && (
        <div className="doc-section">
          <div className="doc-section-title">{nextRoman()}. BỆNH CHUYỂN</div>
          <table>
            <colgroup>
              <col style={{ width: '6%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '30%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '19%' }} />
            </colgroup>
            <thead>
              <tr>
                <th className="nw">STT</th>
                <th>Họ tên</th>
                <th className="nw">Phòng</th>
                <th>Chẩn đoán</th>
                <th>Chuyển đến</th>
                <th>Lý do chuyển</th>
              </tr>
            </thead>
            <tbody>
              {transferPatients.map((p, i) => (
                <tr key={p.id}>
                  <td className="tc nw">{i + 1}</td>
                  <td className="up-bold">{p.name}</td>
                  <td className="tc nw">{p.room}</td>
                  <td>{p.diagnosis}</td>
                  <td>{p.transferTo}</td>
                  <td>{p.reason || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Bệnh diễn biến */}
      {progressPatients.length > 0 && (
        <div className="doc-section">
          <div className="doc-section-title">{nextRoman()}. BỆNH DIỄN BIẾN</div>
          <table>
            <colgroup>
              <col style={{ width: '6%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '23%' }} />
              <col style={{ width: '44%' }} />
            </colgroup>
            <thead>
              <tr>
                <th className="nw">STT</th>
                <th>Họ tên</th>
                <th className="nw">Phòng</th>
                <th>Chẩn đoán</th>
                <th>Diễn biến &amp; xử trí</th>
              </tr>
            </thead>
            <tbody>
              {progressPatients.map((p, i) => (
                <tr key={p.id}>
                  <td className="tc nw">{i + 1}</td>
                  <td className="up-bold">{p.name}</td>
                  <td className="tc nw">{p.room}</td>
                  <td>{p.diagnosis || ''}</td>
                  <td>
                    {(p.events || []).map((ev) => (
                      <div key={ev.id} className="ev-line">
                        <strong>{ev.time}:</strong> {ev.description}
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Bệnh mới */}
      {newPatients.length > 0 && (
        <div className="doc-section">
          <div className="doc-section-title">{nextRoman()}. BỆNH MỚI</div>
          <table>
            <colgroup>
              <col style={{ width: '6%' }} />
              <col style={{ width: '23%' }} />
              <col style={{ width: '11%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '51%' }} />
            </colgroup>
            <thead>
              <tr>
                <th className="nw">STT</th>
                <th>Họ tên</th>
                <th className="nw">Năm sinh</th>
                <th className="nw">Phòng</th>
                <th>Chẩn đoán</th>
              </tr>
            </thead>
            <tbody>
              {newPatients.map((p, i) => (
                <tr key={p.id}>
                  <td className="tc nw">{i + 1}</td>
                  <td className="up-bold">{p.name}</td>
                  <td className="tc nw">{formatBirthOrAge(p.birthYear, p.age)}</td>
                  <td className="tc nw">{p.room}</td>
                  <td>{p.diagnosis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Các vấn đề khác */}
      <div className="doc-section">
        <div className="doc-section-title">{nextRoman()}. CÁC VẤN ĐỀ KHÁC</div>
        <div className="doc-indent" style={{ whiteSpace: 'pre-wrap' }}>
          {report.otherIssues || '—'}
        </div>
      </div>

      {/* Signatures: Trưởng khoa & Bác sĩ trực */}
      <table className="doc-sign-table">
        <colgroup>
          <col style={{ width: '50%' }} />
          <col style={{ width: '50%' }} />
        </colgroup>
        <tbody>
          <tr>
            <td>
              <div className="doc-sign-title">TRƯỞNG KHOA</div>
              <div className="doc-sign-sub">(Ký, ghi rõ họ tên)</div>
              <div className="doc-sign-name">&nbsp;</div>
            </td>
            <td>
              <div className="doc-sign-title">BÁC SĨ TRỰC</div>
              <div className="doc-sign-sub">(Ký, ghi rõ họ tên)</div>
              <div className="doc-sign-name">{report.doctor || '\u00A0'}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
