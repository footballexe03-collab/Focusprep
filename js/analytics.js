/* FocusPrep Tab 3: Analytics, History, Heatmap, Planner, Badges & Rewards v2 */

import {
  getState,
  persist,
  getTodayTotals,
  getLivePointsInfo,
  getFocusInsights,
  getChapterMasteryList,
  getSubjectById,
  computeBadges,
} from './state.js';
import { SYLLABUS_STATUSES } from './storage.js';
import {
  getDateKey,
  getDaysInMonth,
  getMonthLabel,
  formatHM,
  formatReadableDate,
  daysUntil,
  escapeHtml,
  showToast,
  uid,
  ICONS,
} from './utils.js';
import { exportSummaryImage, exportSummaryPdf, exportLogsCsv } from './export.js';

let containerEl = null;
const nowInit = new Date();
let viewYear = nowInit.getFullYear();
let viewMonth = nowInit.getMonth();
let selectedDayKey = getDateKey(nowInit);
let heatmapSelectedText = 'Tap any cell to inspect day';
let subTab = 'overview'; // 'overview' | 'trends' | 'planner'
let breakdownScope = 'month';
let exportScope = 'today';

export function calculateStreaks() {
  const state = getState();
  const thresholdSecs = (state.settings.streakMinMinutes || 10) * 60;
  const today = getTodayTotals();
  const getSecsForKey = (k) => (k === today.dateKey ? today.studySeconds : state.dailyLogs[k]?.studySeconds || 0);

  let current = 0;
  const cursor = new Date();
  if (getSecsForKey(getDateKey(cursor)) < thresholdSecs) cursor.setDate(cursor.getDate() - 1);
  while (getSecsForKey(getDateKey(cursor)) >= thresholdSecs) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const qualified = new Set(
    Object.entries(state.dailyLogs)
      .filter(([, log]) => (log?.studySeconds || 0) >= thresholdSecs)
      .map(([k]) => k)
  );
  if (today.studySeconds >= thresholdSecs) qualified.add(today.dateKey);

  const sorted = Array.from(qualified).sort();
  let best = 0, run = 0, prevTime = null;
  for (const dk of sorted) {
    const [y, m, d] = dk.split('-').map(Number);
    const t = Date.UTC(y, m - 1, d);
    run = prevTime !== null && Math.round((t - prevTime) / 86400000) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prevTime = t;
  }
  return { current, best };
}

function getMonthlyDays(year, monthIndex) {
  const state = getState();
  const today = getTodayTotals();
  const dim = getDaysInMonth(year, monthIndex);
  const days = [];
  let totalStudy = 0, totalBreak = 0;
  const bySubject = {};

  for (let d = 1; d <= dim; d++) {
    const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const log = key === today.dateKey ? today : state.dailyLogs[key];
    const studySeconds = log?.studySeconds || 0;
    const breakSeconds = log?.breakSeconds || 0;
    totalStudy += studySeconds;
    totalBreak += breakSeconds;
    if (log?.bySubject) {
      for (const [subId, secs] of Object.entries(log.bySubject)) {
        bySubject[subId] = (bySubject[subId] || 0) + secs;
      }
    }
    days.push({ day: d, dateKey: key, studySeconds, breakSeconds, isToday: key === today.dateKey });
  }
  return { dim, days, totalStudy, totalBreak, bySubject };
}

function getAllTimeSubjectTotals() {
  const state = getState();
  const today = getTodayTotals();
  const bySubject = {};
  let totalStudy = today.studySeconds;

  for (const [dk, log] of Object.entries(state.dailyLogs)) {
    if (dk === today.dateKey) continue;
    totalStudy += log.studySeconds || 0;
    for (const [subId, secs] of Object.entries(log.bySubject || {})) {
      bySubject[subId] = (bySubject[subId] || 0) + secs;
    }
  }
  for (const [subId, secs] of Object.entries(today.bySubject || {})) {
    bySubject[subId] = (bySubject[subId] || 0) + secs;
  }
  return { totalStudy, bySubject };
}

function buildMonthlySvg(days) {
  const state = getState();
  const targetSecs = state.settings.dailyTargetMinutes * 60;
  const W = 620, H = 200, padL = 36, padR = 10, padT = 16, padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxSecs = Math.max(3600, targetSecs, ...days.map((d) => Math.max(d.studySeconds, d.breakSeconds)));
  const maxHrs = Math.ceil(maxSecs / 3600);
  const scaleMax = maxHrs * 3600;

  let gridSvg = '';
  for (let i = 0; i <= 3; i++) {
    const frac = i / 3;
    const y = padT + plotH - frac * plotH;
    const hrLabel = ((maxHrs * frac) % 1 === 0 ? maxHrs * frac : (maxHrs * frac).toFixed(1)) + 'h';
    gridSvg += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="${i === 0 ? '' : '3 3'}"/>
      <text x="${padL - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="10">${hrLabel}</text>
    `;
  }

  // Daily Target dashed trend line
  const tY = padT + plotH - (targetSecs / scaleMax) * plotH;
  const targetLineSvg = `
    <line x1="${padL}" y1="${tY.toFixed(1)}" x2="${W - padR}" y2="${tY.toFixed(1)}" stroke="rgba(56,189,248,0.6)" stroke-width="1.2" stroke-dasharray="5 4"/>
    <text x="${W - padR - 2}" y="${Math.max(11, tY - 4).toFixed(1)}" text-anchor="end" fill="#7dd3fc" font-size="9" font-weight="600">Goal ${Math.round((targetSecs / 3600) * 10) / 10}h</text>
  `;

  const slotW = plotW / days.length;
  const barW = Math.max(4, Math.min(7, slotW * 0.34));
  let barsSvg = '';
  days.forEach((d, idx) => {
    const x = padL + idx * slotW;
    const cx = x + slotW / 2;
    const sH = d.studySeconds > 0 ? Math.max(3, (d.studySeconds / scaleMax) * plotH) : 0;
    const bH = d.breakSeconds > 0 ? Math.max(3, (d.breakSeconds / scaleMax) * plotH) : 0;
    const isSel = d.dateKey === selectedDayKey;
    const hitGoal = d.studySeconds >= targetSecs;
    const labelColor = d.isToday ? '#38bdf8' : isSel ? '#f1f5f9' : '#64748b';
    const showLabel = d.day === 1 || d.day % 5 === 0 || d.day === days.length || d.isToday;

    barsSvg += `
      <g class="chart-bar-group" data-day-key="${d.dateKey}">
        <rect class="day-hit" x="${x.toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH + padB}" rx="4" fill="${isSel ? 'rgba(56,189,248,0.1)' : 'transparent'}"/>
        ${sH > 0 ? `<rect x="${(cx - barW - 0.8).toFixed(1)}" y="${(padT + plotH - sH).toFixed(1)}" width="${barW.toFixed(1)}" height="${sH.toFixed(1)}" rx="2" fill="#10b981"/>` : `<rect x="${(cx - barW - 0.8).toFixed(1)}" y="${(padT + plotH - 2).toFixed(1)}" width="${barW.toFixed(1)}" height="2" rx="1" fill="rgba(148,163,184,0.18)"/>`}
        ${bH > 0 ? `<rect x="${(cx + 0.8).toFixed(1)}" y="${(padT + plotH - bH).toFixed(1)}" width="${barW.toFixed(1)}" height="${bH.toFixed(1)}" rx="2" fill="#ef4444"/>` : ''}
        ${hitGoal ? `<circle cx="${(cx - barW / 2 - 0.8).toFixed(1)}" cy="${Math.max(8, padT + plotH - sH - 5).toFixed(1)}" r="2.6" fill="#38bdf8"/>` : ''}
        ${showLabel ? `<text x="${cx.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="${labelColor}" font-size="10" font-weight="${d.isToday || isSel ? '700' : '500'}">${d.day}</text>` : ''}
      </g>
    `;
  });

  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly study and break bar chart">${gridSvg}${targetLineSvg}${barsSvg}</svg>`;
}

function buildHeatmapHtml() {
  const state = getState();
  const today = getTodayTotals();
  const cells = [];
  const totalDays = 26 * 7; // 26 weeks (~6 months crisp scrollable grid)
  const start = new Date();
  start.setDate(start.getDate() - (totalDays - 1));
  const targetSecs = Math.max(1, state.settings.dailyTargetMinutes * 60);

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const dk = getDateKey(d);
    const secs = dk === today.dateKey ? today.studySeconds : state.dailyLogs[dk]?.studySeconds || 0;
    const ratio = secs / targetSecs;
    let lvl = '';
    if (secs > 0) {
      if (ratio >= 1) lvl = 'lvl-4';
      else if (ratio >= 0.65) lvl = 'lvl-3';
      else if (ratio >= 0.3) lvl = 'lvl-2';
      else lvl = 'lvl-1';
    }
    const isToday = dk === today.dateKey;
    cells.push(`<button type="button" class="hm-cell ${lvl} ${isToday ? 'is-today' : ''}" data-hm-key="${dk}" data-hm-secs="${secs}" title="${dk}: ${formatHM(secs, true)}" aria-label="${dk} ${formatHM(secs, true)}"></button>`);
  }
  return `<div class="heatmap-scroll"><div class="heatmap-grid">${cells.join('')}</div></div>`;
}

function buildPeakHoursSvg(byHour) {
  const W = 400, H = 126, padL = 8, padR = 8, padT = 10, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(60, ...byHour);
  const slotW = plotW / 24;
  const barW = Math.max(6, slotW - 3);

  let bars = '';
  for (let h = 0; h < 24; h++) {
    const x = padL + h * slotW + 1.5;
    const bh = byHour[h] > 0 ? Math.max(4, (byHour[h] / maxVal) * plotH) : 2;
    const fill = byHour[h] > 0 ? (byHour[h] === maxVal ? '#38bdf8' : '#10b981') : 'rgba(148,163,184,0.16)';
    bars += `<rect x="${x.toFixed(1)}" y="${(padT + plotH - bh).toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${fill}"><title>${h}:00 — ${formatHM(byHour[h], true)}</title></rect>`;
    if (h % 6 === 0 || h === 23) {
      bars += `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="#64748b" font-size="9">${h}h</text>`;
    }
  }
  return `<svg class="hours-svg" viewBox="0 0 ${W} ${H}" aria-label="Best study hours chart">${bars}</svg>`;
}

export function renderAnalyticsTab(el) {
  containerEl = el;
  const streak = calculateStreaks();

  containerEl.innerHTML = `
    <div class="section-heading">
      <div>
        <h1 class="section-title">Analytics & Planner</h1>
        <p class="section-subtitle">Charts, focus insights, exams, syllabus & badges</p>
      </div>
    </div>

    <div class="subtab-bar" role="tablist">
      <button type="button" class="subtab-btn ${subTab === 'overview' ? 'active' : ''}" data-subtab="overview">Overview</button>
      <button type="button" class="subtab-btn ${subTab === 'trends' ? 'active' : ''}" data-subtab="trends">Trends</button>
      <button type="button" class="subtab-btn ${subTab === 'planner' ? 'active' : ''}" data-subtab="planner">Planner</button>
    </div>

    <div id="analytics-subview" class="stack" style="gap:14px;"></div>
  `;

  containerEl.querySelectorAll('[data-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      subTab = btn.dataset.subtab;
      renderAnalyticsTab(containerEl);
    });
  });

  const subView = containerEl.querySelector('#analytics-subview');
  if (subTab === 'overview') renderOverview(subView, streak);
  else if (subTab === 'trends') renderTrends(subView, streak);
  else renderPlanner(subView, streak);
}

function renderOverview(target, streak) {
  const state = getState();
  const ptInfo = getLivePointsInfo();
  const monthly = getMonthlyDays(viewYear, viewMonth);
  const allTime = getAllTimeSubjectTotals();
  const activeBreakdown = breakdownScope === 'month' ? { total: monthly.totalStudy, map: monthly.bySubject } : { total: allTime.totalStudy, map: allTime.bySubject };
  const selectedDay = monthly.days.find((d) => d.dateKey === selectedDayKey) || monthly.days[monthly.days.length - 1];

  target.innerHTML = `
    <section class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">${ICONS.flame} Current Streak</span>
        <span class="kpi-value amber tabular">${streak.current} <span style="font-size:0.9rem;font-weight:600;color:var(--text-secondary);">days</span></span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">${ICONS.star} Best Streak</span>
        <span class="kpi-value blue tabular">${streak.best} <span style="font-size:0.9rem;font-weight:600;color:var(--text-secondary);">days</span></span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">This Month Study</span>
        <span class="kpi-value study tabular">${formatHM(monthly.totalStudy, true)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Total Focus Points</span>
        <span class="kpi-value amber tabular">${ptInfo.displayTotal}</span>
      </div>
    </section>

    <section class="surface-card">
      <div class="month-header">
        <button type="button" class="icon-btn" id="btn-prev-month" aria-label="Previous month">${ICONS.chevronLeft}</button>
        <div style="text-align:center;min-width:0;">
          <div class="month-label">${escapeHtml(getMonthLabel(viewYear, viewMonth))}</div>
          <div class="month-subtitle tabular">${monthly.dim}d · ${formatHM(monthly.totalStudy, true)} study · ${formatHM(monthly.totalBreak, true)} break</div>
        </div>
        <button type="button" class="icon-btn" id="btn-next-month" aria-label="Next month">${ICONS.chevronRight}</button>
      </div>

      <div class="chart-legend" style="margin-top:10px;flex-wrap:wrap;">
        <span><span class="legend-dot" style="background:#10b981;"></span>Study</span>
        <span><span class="legend-dot" style="background:#ef4444;"></span>Break</span>
        <span><span class="legend-dot" style="background:#38bdf8;border-radius:50%;"></span>Target Line / Met</span>
      </div>

      <div class="chart-scroll">${buildMonthlySvg(monthly.days)}</div>

      <div class="chart-tooltip">
        <strong>${formatReadableDate(selectedDay.dateKey)}</strong>
        <span class="tabular">
          <span style="color:#6ee7b7;">Study: ${formatHM(selectedDay.studySeconds, true)}</span> ·
          <span style="color:#fca5a5;">Break: ${formatHM(selectedDay.breakSeconds, true)}</span>
        </span>
      </div>
    </section>

    <section class="surface-card stack" style="gap:10px;">
      <div class="row-between">
        <h2 class="section-title" style="font-size:0.95rem;">Subject Breakdown</h2>
        <div class="view-switch">
          <button type="button" data-bd-scope="month" class="${breakdownScope === 'month' ? 'active' : ''}">Month</button>
          <button type="button" data-bd-scope="all" class="${breakdownScope === 'all' ? 'active' : ''}">All Time</button>
        </div>
      </div>
      <div class="subject-breakdown-list">
        ${state.subjects
          .map((sub) => {
            const secs = activeBreakdown.map[sub.id] || 0;
            const pct = activeBreakdown.total > 0 ? Math.round((secs / activeBreakdown.total) * 100) : 0;
            return `
            <div class="breakdown-item">
              <div class="breakdown-meta">
                <span class="breakdown-name"><span class="chip-dot" style="background:${escapeHtml(sub.color)}"></span>${escapeHtml(sub.name)}</span>
                <span class="tabular text-muted">${formatHM(secs, true)} · ${pct}%</span>
              </div>
              <div class="progress-track" style="height:8px;"><div class="progress-fill" style="width:${pct}%;background:${escapeHtml(sub.color)};"></div></div>
            </div>`;
          })
          .join('')}
      </div>
    </section>

    <section class="surface-card export-controls">
      <div>
        <h2 class="section-title" style="font-size:0.95rem;">Export Progress Summary</h2>
        <p class="text-small">Download offline report as PNG, PDF, or raw CSV logs</p>
      </div>
      <div class="segmented">
        <button type="button" data-export-scope="today" class="${exportScope === 'today' ? 'active' : ''}">Today's Summary</button>
        <button type="button" data-export-scope="month" class="${exportScope === 'month' ? 'active' : ''}">Full Month (${monthly.dim}d)</button>
      </div>
      <div class="recall-actions">
        <button type="button" class="btn btn-secondary" id="btn-export-png">${ICONS.download} Export PNG</button>
        <button type="button" class="btn btn-study" id="btn-export-pdf">${ICONS.download} Export PDF</button>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" id="btn-export-csv">${ICONS.download} Export Daily & Session Logs (CSV)</button>
    </section>
  `;

  target.querySelector('#btn-prev-month').addEventListener('click', () => {
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    selectedDayKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`;
    renderAnalyticsTab(containerEl);
  });
  target.querySelector('#btn-next-month').addEventListener('click', () => {
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    const tk = getDateKey();
    const pref = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    selectedDayKey = tk.startsWith(pref) ? tk : `${pref}-01`;
    renderAnalyticsTab(containerEl);
  });
  target.querySelectorAll('.chart-bar-group').forEach((g) => {
    g.addEventListener('click', () => {
      selectedDayKey = g.dataset.dayKey;
      renderOverview(target, streak);
    });
  });
  target.querySelectorAll('[data-bd-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      breakdownScope = btn.dataset.bdScope;
      renderOverview(target, streak);
    });
  });
  target.querySelectorAll('[data-export-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      exportScope = btn.dataset.exportScope;
      renderOverview(target, streak);
    });
  });
  target.querySelector('#btn-export-png').addEventListener('click', async () => {
    await exportSummaryImage({ scope: exportScope, year: viewYear, monthIndex: viewMonth, streakInfo: streak });
    showToast('PNG summary downloaded!', 'success');
  });
  target.querySelector('#btn-export-pdf').addEventListener('click', async () => {
    await exportSummaryPdf({ scope: exportScope, year: viewYear, monthIndex: viewMonth, streakInfo: streak });
    showToast('PDF summary downloaded!', 'success');
  });
  target.querySelector('#btn-export-csv').addEventListener('click', () => {
    exportLogsCsv();
    showToast('CSV study logs downloaded!', 'success');
  });
}

function renderTrends(target) {
  const insights = getFocusInsights();
  const mistakeChapters = getChapterMasteryList('all').filter((m) => m.review > 0).slice(0, 6);

  target.innerHTML = `
    <section class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">Focus Efficiency</span>
        <span class="kpi-value study tabular">${insights.focusRatio}%</span>
        <span class="text-small">Study vs Break ratio</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Avg Session</span>
        <span class="kpi-value blue tabular">${formatHM(insights.avgSessionSeconds, true)}</span>
        <span class="text-small">${insights.studySessionCount} study sessions</span>
      </div>
    </section>

    <section class="surface-card stack" style="gap:10px;">
      <div class="row-between">
        <div>
          <h2 class="section-title" style="font-size:0.95rem;">Study Heatmap (26 Weeks)</h2>
          <p class="text-small">Daily study intensity vs your target</p>
        </div>
        <span class="text-small">Less → More</span>
      </div>
      ${buildHeatmapHtml()}
      <div class="chart-tooltip">
        <span id="hm-tooltip-text" class="tabular">${escapeHtml(heatmapSelectedText)}</span>
      </div>
    </section>

    <section class="surface-card stack" style="gap:8px;">
      <div class="row-between">
        <div>
          <h2 class="section-title" style="font-size:0.95rem;">Best Study Hours</h2>
          <p class="text-small">${insights.peakHour !== null ? `Peak focus hour: ${insights.peakHour}:00–${insights.peakHour + 1}:00` : 'Log sessions to discover your peak hours'}</p>
        </div>
      </div>
      ${buildPeakHoursSvg(insights.byHour)}
    </section>

    <section class="surface-card stack" style="gap:10px;">
      <div>
        <h2 class="section-title" style="font-size:0.95rem;">Mistake Trends</h2>
        <p class="text-small">Chapters with the most "Needs Review" cards</p>
      </div>
      ${
        mistakeChapters.length === 0
          ? `<p class="text-small">Zero weak chapters right now — great mastery!</p>`
          : mistakeChapters
              .map((m) => {
                const sub = getSubjectById(m.subjectId);
                const pct = Math.round((m.review / Math.max(1, m.total)) * 100);
                return `
                <div class="breakdown-item">
                  <div class="breakdown-meta" style="font-size:0.82rem;">
                    <span><span style="color:${escapeHtml(sub.color)}">●</span> ${escapeHtml(m.chapter)}</span>
                    <span class="tabular" style="color:#fca5a5;">${m.review} review / ${m.total}</span>
                  </div>
                  <div class="progress-track" style="height:7px;"><div class="progress-fill break" style="width:${pct}%;"></div></div>
                </div>`;
              })
              .join('')
      }
    </section>
  `;

  target.querySelectorAll('[data-hm-key]').forEach((cell) => {
    cell.addEventListener('click', () => {
      heatmapSelectedText = `${formatReadableDate(cell.dataset.hmKey)} · Study: ${formatHM(Number(cell.dataset.hmSecs), true)}`;
      const el = target.querySelector('#hm-tooltip-text');
      if (el) el.textContent = heatmapSelectedText;
    });
  });
}

function renderPlanner(target, streak) {
  const state = getState();
  const ptInfo = getLivePointsInfo();
  const badges = computeBadges(streak);
  const chapters = getChapterMasteryList('all');

  // Include manually added syllabus keys even without flashcards
  const syllabusMap = new Map();
  for (const ch of chapters) syllabusMap.set(ch.key, { subjectId: ch.subjectId, chapter: ch.chapter });
  for (const key of Object.keys(state.syllabus || {})) {
    if (!syllabusMap.has(key) && key.includes('::')) {
      const [subjectId, chapter] = key.split('::');
      syllabusMap.set(key, { subjectId, chapter });
    }
  }
  const syllabusList = Array.from(syllabusMap.entries());

  target.innerHTML = `
    <!-- Exam Countdowns -->
    <section class="surface-card stack" style="gap:10px;">
      <div>
        <h2 class="section-title" style="font-size:0.95rem;">Exam Countdowns</h2>
        <p class="text-small">Next exam shows on your Study Timer home screen</p>
      </div>
      <div class="stack" style="gap:6px;">
        ${
          state.exams.length === 0
            ? `<p class="text-small">No target exams added yet.</p>`
            : state.exams
                .slice()
                .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
                .map((e) => {
                  const dl = daysUntil(e.dateKey);
                  return `
                  <div class="list-row-card">
                    <div>
                      <strong style="font-size:0.86rem;">${escapeHtml(e.name)}</strong>
                      <div class="text-small">${formatReadableDate(e.dateKey)}</div>
                    </div>
                    <div class="row" style="gap:6px;">
                      <span class="exam-days-pill tabular">${dl < 0 ? 'Passed' : dl === 0 ? 'Today!' : `${dl}d`}</span>
                      <button type="button" class="icon-btn" style="width:28px;height:28px;color:#fca5a5;" data-del-exam="${escapeHtml(e.id)}" aria-label="Delete exam">${ICONS.trash}</button>
                    </div>
                  </div>`;
                })
                .join('')
        }
      </div>
      <div class="filter-grid">
        <input type="text" class="input" id="exam-name-input" placeholder="Exam name (e.g., JEE Main)" style="min-height:38px;font-size:0.82rem;" />
        <input type="date" class="input" id="exam-date-input" value="${getDateKey()}" style="min-height:38px;font-size:0.82rem;" />
      </div>
      <button type="button" class="btn btn-blue btn-sm" id="btn-add-exam">${ICONS.plus} Add Exam Date</button>
    </section>

    <!-- Syllabus / Chapter Checklist -->
    <section class="surface-card stack" style="gap:10px;">
      <div>
        <h2 class="section-title" style="font-size:0.95rem;">Syllabus / Chapter Checklist</h2>
        <p class="text-small">Track each chapter from Reading to PYQs Done</p>
      </div>
      <div class="stack" style="gap:6px;">
        ${syllabusList
          .map(([key, info]) => {
            const sub = getSubjectById(info.subjectId);
            const stId = state.syllabus[key]?.status || 'not_started';
            return `
            <div class="list-row-card">
              <div style="min-width:0;">
                <div style="font-size:0.84rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(info.chapter)}</div>
                <div class="text-small"><span style="color:${escapeHtml(sub.color)}">●</span> ${escapeHtml(sub.name)}</div>
              </div>
              <select class="status-select" data-syllabus-key="${escapeHtml(key)}">
                ${SYLLABUS_STATUSES.map((st) => `<option value="${st.id}" ${st.id === stId ? 'selected' : ''}>${st.label}</option>`).join('')}
              </select>
            </div>`;
          })
          .join('')}
      </div>
      <div class="filter-grid">
        <select class="select" id="syl-sub-input" style="min-height:38px;font-size:0.82rem;">
          ${state.subjects.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('')}
        </select>
        <input type="text" class="input" id="syl-ch-input" placeholder="Add chapter..." style="min-height:38px;font-size:0.82rem;" />
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-add-syllabus">${ICONS.plus} Add Chapter to Checklist</button>
    </section>

    <!-- Milestone Badges -->
    <section class="surface-card stack" style="gap:10px;">
      <div class="row-between">
        <h2 class="section-title" style="font-size:0.95rem;">Milestone Badges</h2>
        <span class="text-small tabular">${badges.filter((b) => b.unlocked).length} / ${badges.length} unlocked</span>
      </div>
      <div class="badges-grid">
        ${badges
          .map(
            (b) => `
          <div class="badge-card ${b.unlocked ? 'unlocked' : ''}">
            <div class="badge-icon">${ICONS.award}</div>
            <div style="min-width:0;">
              <div style="font-size:0.78rem;font-weight:700;">${escapeHtml(b.title)}</div>
              <div class="text-small" style="font-size:0.68rem;">${escapeHtml(b.desc)}</div>
            </div>
          </div>`
          )
          .join('')}
      </div>
    </section>

    <!-- Personal Points Rewards -->
    <section class="surface-card stack" style="gap:10px;">
      <div class="row-between">
        <div>
          <h2 class="section-title" style="font-size:0.95rem;">Points Rewards</h2>
          <p class="text-small">Spend earned focus points on guilt-free breaks</p>
        </div>
        <span class="exam-days-pill tabular" style="background:rgba(245,158,11,0.18);color:#fde68a;">${ptInfo.availablePoints} pts avail</span>
      </div>
      <div class="stack" style="gap:6px;">
        ${state.rewards
          .map(
            (r) => `
          <div class="list-row-card">
            <div style="min-width:0;">
              <div style="font-size:0.83rem;font-weight:600;">${escapeHtml(r.title)}</div>
              <div class="text-small tabular">${r.cost} pts · Claimed ${r.claimedCount || 0}×</div>
            </div>
            <div class="row" style="gap:5px;">
              <button type="button" class="btn btn-sm btn-study" data-redeem-id="${escapeHtml(r.id)}" ${ptInfo.availablePoints < r.cost ? 'disabled' : ''}>Redeem</button>
              <button type="button" class="icon-btn" style="width:28px;height:28px;color:#fca5a5;" data-del-reward="${escapeHtml(r.id)}" aria-label="Delete reward">${ICONS.trash}</button>
            </div>
          </div>`
          )
          .join('')}
      </div>
      <div class="filter-grid">
        <input type="text" class="input" id="reward-title-input" placeholder="Custom reward..." style="min-height:38px;font-size:0.82rem;" />
        <input type="number" class="input tabular" id="reward-cost-input" placeholder="Cost pts" min="10" step="10" value="100" style="min-height:38px;font-size:0.82rem;" />
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-add-reward">${ICONS.gift} Add Custom Reward</button>
    </section>
  `;

  target.querySelector('#btn-add-exam').addEventListener('click', () => {
    const name = target.querySelector('#exam-name-input').value.trim();
    const dateKey = target.querySelector('#exam-date-input').value;
    if (!name || !dateKey) return showToast('Enter exam name and date.', 'danger');
    state.exams.push({ id: uid('exam'), name, dateKey });
    persist('all');
    renderPlanner(target, streak);
  });

  target.querySelectorAll('[data-del-exam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exams = state.exams.filter((e) => e.id !== btn.dataset.delExam);
      persist('all');
      renderPlanner(target, streak);
    });
  });

  target.querySelectorAll('[data-syllabus-key]').forEach((sel) => {
    sel.addEventListener('change', () => {
      state.syllabus[sel.dataset.syllabusKey] = { status: sel.value, updatedAt: Date.now() };
      persist('analytics');
      showToast('Syllabus status saved!', 'success', 1400);
    });
  });

  target.querySelector('#btn-add-syllabus').addEventListener('click', () => {
    const subId = target.querySelector('#syl-sub-input').value;
    const ch = target.querySelector('#syl-ch-input').value.trim();
    if (!ch) return;
    state.syllabus[`${subId}::${ch}`] = { status: 'not_started', updatedAt: Date.now() };
    persist('analytics');
    renderPlanner(target, streak);
  });

  target.querySelectorAll('[data-redeem-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = state.rewards.find((x) => x.id === btn.dataset.redeemId);
      if (!r) return;
      if (getLivePointsInfo().availablePoints < r.cost) return;
      state.points.spent = (state.points.spent || 0) + r.cost;
      r.claimedCount = (r.claimedCount || 0) + 1;
      persist('all');
      showToast(`Reward redeemed: ${r.title}!`, 'points');
      renderPlanner(target, streak);
    });
  });

  target.querySelectorAll('[data-del-reward]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.rewards = state.rewards.filter((x) => x.id !== btn.dataset.delReward);
      persist('analytics');
      renderPlanner(target, streak);
    });
  });

  target.querySelector('#btn-add-reward').addEventListener('click', () => {
    const title = target.querySelector('#reward-title-input').value.trim();
    const cost = Math.max(10, parseInt(target.querySelector('#reward-cost-input').value, 10) || 100);
    if (!title) return;
    state.rewards.push({ id: uid('rew'), title, cost, claimedCount: 0 });
    persist('analytics');
    renderPlanner(target, streak);
  });
}
