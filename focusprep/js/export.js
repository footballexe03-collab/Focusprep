/* FocusPrep Zero-Dependency Offline PNG, PDF & CSV Report Exporter */

import { getState, getSubjectById, getTodayTotals, getLivePointsInfo } from './state.js';
import { getDateKey, getDaysInMonth, getMonthLabel, formatHM, formatReadableDate, csvEscape, downloadBlob } from './utils.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function buildReportCanvas({ scope = 'today', year, monthIndex, streakInfo }) {
  const state = getState();
  const now = new Date();
  const today = getTodayTotals(now.getTime());
  const ptInfo = getLivePointsInfo(now.getTime());

  const W = 1080;
  const H = scope === 'month' ? 1420 : 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#080b10';
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createRadialGradient(220, 80, 20, 220, 80, 560);
  grad.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
  grad.addColorStop(1, 'rgba(8, 11, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 650);

  roundRect(ctx, 48, 48, W - 96, H - 96, 36);
  ctx.fillStyle = '#10151d';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.stroke();

  ctx.fillStyle = '#10b981';
  roundRect(ctx, 96, 98, 14, 52, 7);
  ctx.fill();

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 42px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('FocusPrep', 128, 134);

  const periodTitle =
    scope === 'month' ? `${getMonthLabel(year, monthIndex)} Report` : `Daily Report · ${formatReadableDate(today.dateKey)}`;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(periodTitle, 128, 170);

  roundRect(ctx, W - 300, 102, 204, 56, 28);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`★ ${ptInfo.displayTotal} pts`, W - 198, 139);
  ctx.textAlign = 'left';

  let totalStudy = 0;
  let totalBreak = 0;
  const bySubject = {};
  let daysArr = [];

  if (scope === 'today') {
    totalStudy = today.studySeconds;
    totalBreak = today.breakSeconds;
    Object.assign(bySubject, today.bySubject);
  } else {
    const dim = getDaysInMonth(year, monthIndex);
    for (let day = 1; day <= dim; day++) {
      const dk = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const log = dk === today.dateKey ? today : state.dailyLogs[dk];
      const sSec = log?.studySeconds || 0;
      const bSec = log?.breakSeconds || 0;
      totalStudy += sSec;
      totalBreak += bSec;
      if (log?.bySubject) {
        for (const [subId, secs] of Object.entries(log.bySubject)) {
          bySubject[subId] = (bySubject[subId] || 0) + secs;
        }
      }
      daysArr.push({ day, study: sSec, brk: bSec });
    }
  }

  const kpis = [
    { label: 'STUDY TIME', val: formatHM(totalStudy), color: '#6ee7b7' },
    { label: 'BREAK TIME', val: formatHM(totalBreak), color: '#fca5a5' },
    { label: 'DAILY STREAK', val: `${streakInfo.current}d`, color: '#7dd3fc' },
  ];

  const tileY = 224;
  const tileW = 282;
  const tileH = 140;
  kpis.forEach((k, i) => {
    const tx = 96 + i * (tileW + 21);
    roundRect(ctx, tx, tileY, tileW, tileH, 22);
    ctx.fillStyle = '#0b1017';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k.label, tx + 26, tileY + 46);

    ctx.fillStyle = k.color;
    ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k.val, tx + 26, tileY + 106);
  });

  let cursorY = 418;

  if (scope === 'month') {
    roundRect(ctx, 96, cursorY, W - 192, 320, 24);
    ctx.fillStyle = '#0b1017';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`Daily Breakdown (${daysArr.length} Days)`, 126, cursorY + 46);

    ctx.fillStyle = '#10b981';
    ctx.fillRect(W - 350, cursorY + 30, 14, 14);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Study', W - 328, cursorY + 44);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(W - 246, cursorY + 30, 14, 14);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Break', W - 224, cursorY + 44);

    const maxVal = Math.max(3600, state.settings.dailyTargetMinutes * 60, ...daysArr.map((d) => Math.max(d.study, d.brk)));
    const plotX = 128;
    const plotW = W - 256;
    const plotTop = cursorY + 78;
    const plotH = 192;
    const slotW = plotW / daysArr.length;
    const barW = Math.max(6, slotW * 0.34);

    // Target line
    const targetY = plotTop + plotH - ((state.settings.dailyTargetMinutes * 60) / maxVal) * plotH;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.beginPath();
    ctx.moveTo(plotX, targetY);
    ctx.lineTo(plotX + plotW, targetY);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotX, plotTop + plotH);
    ctx.lineTo(plotX + plotW, plotTop + plotH);
    ctx.stroke();

    daysArr.forEach((d, idx) => {
      const gx = plotX + idx * slotW;
      const sh = (d.study / maxVal) * plotH;
      const bh = (d.brk / maxVal) * plotH;
      if (sh > 0) {
        ctx.fillStyle = '#10b981';
        roundRect(ctx, gx + 2, plotTop + plotH - sh, barW, Math.max(3, sh), 3);
        ctx.fill();
      }
      if (bh > 0) {
        ctx.fillStyle = '#ef4444';
        roundRect(ctx, gx + 3 + barW, plotTop + plotH - bh, barW, Math.max(3, bh), 3);
        ctx.fill();
      }
      if (idx === 0 || d.day % 5 === 0 || idx === daysArr.length - 1) {
        ctx.fillStyle = '#64748b';
        ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(d.day), gx + slotW / 2, plotTop + plotH + 24);
      }
    });
    ctx.textAlign = 'left';
    cursorY += 358;
  }

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Subject-wise Study Time', 96, cursorY + 20);
  cursorY += 50;

  const entries = state.subjects.map((sub) => ({ sub, secs: bySubject[sub.id] || 0 })).sort((a, b) => b.secs - a.secs);
  const subMax = Math.max(1, totalStudy);
  const maxShow = Math.min(entries.length, 6);
  for (let i = 0; i < maxShow; i++) {
    const { sub, secs } = entries[i];
    const pct = totalStudy > 0 ? Math.round((secs / subMax) * 100) : 0;

    ctx.fillStyle = sub.color;
    ctx.beginPath();
    ctx.arc(108, cursorY + 12, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(sub.name, 128, cursorY + 20);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${formatHM(secs)} (${pct}%)`, W - 96, cursorY + 20);
    ctx.textAlign = 'left';

    roundRect(ctx, 96, cursorY + 34, W - 192, 16, 8);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.fill();

    if (pct > 0) {
      const fw = Math.max(16, ((W - 192) * pct) / 100);
      roundRect(ctx, 96, cursorY + 34, fw, 16, 8);
      ctx.fillStyle = sub.color;
      ctx.fill();
    }
    cursorY += 74;
  }

  const mastered = state.cards.filter((c) => c.status === 'mastered').length;
  const review = state.cards.filter((c) => c.status === 'review').length;
  const snapY = H - 210;
  roundRect(ctx, 96, snapY, W - 192, 82, 18);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Flashcards: ${state.cards.length} Total  ·  ${mastered} Mastered  ·  ${review} Mistake Notebook`, 128, snapY + 49);

  ctx.fillStyle = '#475569';
  ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Generated offline with FocusPrep on ${formatReadableDate(getDateKey(now))}`, 96, H - 86);

  return canvas;
}

function buildSinglePagePdfFromJpeg(jpegBytes, imgW, imgH) {
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 28;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;
  const ratio = Math.min(maxW / imgW, maxH / imgH);
  const drawW = imgW * ratio;
  const drawH = imgH * ratio;
  const drawX = (pageW - drawW) / 2;
  const drawY = pageH - margin - drawH;

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let byteLength = 0;

  const pushStr = (s) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLength += b.length;
  };
  const pushBytes = (u8) => {
    chunks.push(u8);
    byteLength += u8.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  offsets.push(byteLength);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets.push(byteLength);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets.push(byteLength);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );
  offsets.push(byteLength);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const content = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  offsets.push(byteLength);
  pushStr(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

  const xrefOffset = byteLength;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const out = new Uint8Array(byteLength);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return new Blob([out], { type: 'application/pdf' });
}

export function exportSummaryImage({ scope, year, monthIndex, streakInfo }) {
  const canvas = buildReportCanvas({ scope, year, monthIndex, streakInfo });
  const suffix = scope === 'month' ? `${year}-${String(monthIndex + 1).padStart(2, '0')}` : getDateKey();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('Could not generate PNG image.'));
      downloadBlob(blob, `FocusPrep-${scope}-${suffix}.png`);
      resolve();
    }, 'image/png');
  });
}

export async function exportSummaryPdf({ scope, year, monthIndex, streakInfo }) {
  const canvas = buildReportCanvas({ scope, year, monthIndex, streakInfo });
  const suffix = scope === 'month' ? `${year}-${String(monthIndex + 1).padStart(2, '0')}` : getDateKey();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const binStr = atob(dataUrl.split(',')[1]);
  const jpegBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) jpegBytes[i] = binStr.charCodeAt(i);
  downloadBlob(buildSinglePagePdfFromJpeg(jpegBytes, canvas.width, canvas.height), `FocusPrep-${scope}-${suffix}.pdf`);
}

export function exportLogsCsv() {
  const state = getState();
  const today = getTodayTotals();
  const rows = [['Date', 'Mode', 'Subject', 'DurationSeconds', 'DurationMinutes', 'StartISO', 'EndISO', 'Intent', 'Manual'].join(',')];

  if (state.sessions.length > 0) {
    for (const s of state.sessions) {
      const sub = getSubjectById(s.subjectId);
      rows.push(
        [
          s.dateKey,
          s.mode,
          sub.name,
          s.seconds,
          (s.seconds / 60).toFixed(1),
          new Date(s.startAt).toISOString(),
          new Date(s.endAt).toISOString(),
          s.intent || '',
          s.manual ? 'yes' : 'no',
        ]
          .map(csvEscape)
          .join(',')
      );
    }
  } else {
    const keys = new Set([...Object.keys(state.dailyLogs), today.dateKey]);
    for (const k of Array.from(keys).sort()) {
      const log = k === today.dateKey ? today : state.dailyLogs[k];
      if (!log) continue;
      rows.push([k, 'study', 'All', log.studySeconds, (log.studySeconds / 60).toFixed(1), '', '', '', 'no'].map(csvEscape).join(','));
      rows.push([k, 'break', 'All', log.breakSeconds, (log.breakSeconds / 60).toFixed(1), '', '', '', 'no'].map(csvEscape).join(','));
    }
  }

  downloadBlob(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), `FocusPrep-logs-${getDateKey()}.csv`);
}
