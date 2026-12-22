/* FocusPrep Exam Days Countdown Module — Live Ticking Hero Card & Manager Modal */

import { getState, persist } from './state.js';
import { getDateKey, formatReadableDate, escapeHtml, showToast, uid, ICONS } from './utils.js';

const EXAM_PRESETS = ['JEE Main', 'JEE Advanced', 'NEET UG', 'Class 12 Boards', 'Semester Finals', 'GATE'];
let selectedExamId = null;

function getExamTargetMs(exam) {
  const [y, m, d] = exam.dateKey.split('-').map(Number);
  const [hh, mm] = (exam.targetTime || '09:00').split(':').map(Number);
  return new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0).getTime();
}

export function getSortedUpcomingExams(nowMs = Date.now()) {
  const state = getState();
  return state.exams
    .map((e) => ({ ...e, targetMs: getExamTargetMs(e) }))
    .sort((a, b) => {
      const aPast = a.targetMs <= nowMs;
      const bPast = b.targetMs <= nowMs;
      if (aPast !== bPast) return aPast ? 1 : -1;
      if (!aPast && a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.targetMs - b.targetMs;
    });
}

export function getExamCountdown(exam, nowMs = Date.now()) {
  const targetMs = getExamTargetMs(exam);
  const diff = targetMs - nowMs;
  const passed = diff <= 0;
  const absDiff = Math.max(0, diff);

  const days = Math.floor(absDiff / 86400000);
  const hours = Math.floor((absDiff % 86400000) / 3600000);
  const minutes = Math.floor((absDiff % 3600000) / 60000);
  const seconds = Math.floor((absDiff % 60000) / 1000);

  const created = Number.isFinite(exam.createdAt) && exam.createdAt < targetMs ? exam.createdAt : targetMs - 60 * 86400000;
  const span = Math.max(86400000, targetMs - created);
  const elapsed = Math.max(0, Math.min(span, nowMs - created));
  const progressPct = passed ? 100 : Math.min(99, Math.max(4, Math.round((elapsed / span) * 100)));

  let urgency = 'calm';
  if (!passed && days <= 7) urgency = 'urgent';
  else if (!passed && days <= 30) urgency = 'soon';

  return { days, hours, minutes, seconds, passed, progressPct, urgency, targetMs };
}

function getActiveExam(nowMs = Date.now()) {
  const list = getSortedUpcomingExams(nowMs);
  if (list.length === 0) return { active: null, list };
  const found = list.find((e) => e.id === selectedExamId && e.targetMs > nowMs) || list[0];
  selectedExamId = found.id;
  return { active: found, list };
}

export function renderExamHeroHtml() {
  const { active, list } = getActiveExam();
  if (!active) {
    return `
      <section class="exam-empty-card" id="exam-hero-empty">
        <div class="row" style="gap:11px;min-width:0;">
          <div class="exam-empty-icon">${ICONS.calendar}</div>
          <div style="min-width:0;">
            <div style="font-size:0.88rem;font-weight:700;color:var(--text-primary);">Exam Days Countdown</div>
            <div class="text-small">Set your target exam date to stay locked in</div>
          </div>
        </div>
        <button type="button" class="btn btn-blue btn-sm" id="btn-open-exams" style="min-height:34px;flex-shrink:0;">
          ${ICONS.plus} Add
        </button>
      </section>
    `;
  }

  const cd = getExamCountdown(active);
  const urgencyLabel = cd.passed
    ? 'Exam Day Passed'
    : cd.days === 0
      ? 'Exam Day Today!'
      : cd.urgency === 'urgent'
        ? 'Final Sprint'
        : cd.urgency === 'soon'
          ? 'Closing In'
          : 'Exam Countdown';

  return `
    <section class="exam-hero-card urgency-${cd.urgency}" id="exam-hero-card">
      <div class="exam-hero-top">
        <div style="min-width:0;">
          <span class="exam-hero-label" id="exam-hero-status">${ICONS.calendar} ${urgencyLabel}</span>
          <div class="exam-hero-name">${escapeHtml(active.name)}</div>
          <div class="exam-hero-meta">${formatReadableDate(active.dateKey)}${active.targetTime ? ` · ${escapeHtml(active.targetTime)}` : ''}</div>
        </div>
        <button type="button" class="exam-manage-btn" id="btn-open-exams">
          ${ICONS.edit} Manage
        </button>
      </div>

      <div class="exam-cd-grid" aria-live="polite">
        <div class="exam-cd-tile is-days">
          <span class="exam-cd-num tabular" id="exam-cd-days">${cd.passed ? '00' : String(cd.days).padStart(2, '0')}</span>
          <span class="exam-cd-unit">${cd.days === 1 ? 'Day' : 'Days'}</span>
        </div>
        <div class="exam-cd-tile">
          <span class="exam-cd-num tabular" id="exam-cd-hours">${String(cd.hours).padStart(2, '0')}</span>
          <span class="exam-cd-unit">Hrs</span>
        </div>
        <div class="exam-cd-tile">
          <span class="exam-cd-num tabular" id="exam-cd-mins">${String(cd.minutes).padStart(2, '0')}</span>
          <span class="exam-cd-unit">Min</span>
        </div>
        <div class="exam-cd-tile">
          <span class="exam-cd-num tabular" id="exam-cd-secs">${String(cd.seconds).padStart(2, '0')}</span>
          <span class="exam-cd-unit">Sec</span>
        </div>
      </div>

      <div class="exam-progress-wrap">
        <div class="row-between text-small">
          <span>${active.note ? `<span class="exam-note-pill">"${escapeHtml(active.note)}"</span>` : 'Prep timeline progress'}</span>
          <span class="tabular" id="exam-cd-pct">${cd.progressPct}%</span>
        </div>
        <div class="progress-track" style="height:5px;">
          <div class="progress-fill ${cd.urgency === 'urgent' ? 'urgency-urgent' : cd.urgency === 'soon' ? 'urgency-soon' : ''}" id="exam-cd-bar" style="width:${cd.progressPct}%"></div>
        </div>
      </div>

      ${
        list.length > 1
          ? `<div class="exam-dots-row" role="tablist" aria-label="Switch exam countdown">
              ${list
                .slice(0, 6)
                .map((e) => {
                  const ecd = getExamCountdown(e);
                  return `<button type="button" class="exam-switch-pill ${e.id === active.id ? 'active' : ''}" data-select-exam="${escapeHtml(e.id)}">${escapeHtml(e.name)} · ${ecd.passed ? 'Done' : `${ecd.days}d`}</button>`;
                })
                .join('')}
            </div>`
          : ''
      }
    </section>
  `;
}

export function bindExamHeroEvents(rootEl, rerenderFn) {
  rootEl.querySelector('#btn-open-exams')?.addEventListener('click', () => openExamsManagerModal(rerenderFn));
  rootEl.querySelectorAll('[data-select-exam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedExamId = btn.dataset.selectExam;
      if (rerenderFn) rerenderFn();
    });
  });
}

export function updateExamCountdownTick(nowMs = Date.now()) {
  const daysEl = document.getElementById('exam-cd-days');
  if (!daysEl) return;
  const { active } = getActiveExam(nowMs);
  if (!active) return;
  const cd = getExamCountdown(active, nowMs);

  daysEl.textContent = cd.passed ? '00' : String(cd.days).padStart(2, '0');
  const hrsEl = document.getElementById('exam-cd-hours');
  const minEl = document.getElementById('exam-cd-mins');
  const secEl = document.getElementById('exam-cd-secs');
  const pctEl = document.getElementById('exam-cd-pct');
  const barEl = document.getElementById('exam-cd-bar');

  if (hrsEl) hrsEl.textContent = String(cd.hours).padStart(2, '0');
  if (minEl) minEl.textContent = String(cd.minutes).padStart(2, '0');
  if (secEl) secEl.textContent = String(cd.seconds).padStart(2, '0');
  if (pctEl) pctEl.textContent = `${cd.progressPct}%`;
  if (barEl) barEl.style.width = `${cd.progressPct}%`;
}

export function openExamsManagerModal(onChanged, editExamId = null) {
  const state = getState();
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');

  const editing = editExamId ? state.exams.find((e) => e.id === editExamId) : null;
  const list = getSortedUpcomingExams();

  // Default new exam date to +30 days
  const defaultDate = new Date();
  defaultDate.setDate(defaultDate.getDate() + 30);

  titleEl.textContent = 'Exam Days Countdown';
  bodyEl.innerHTML = `
    <div class="stack" style="gap:12px;">
      <form id="exam-form" class="surface-card stack" style="padding:13px;gap:10px;">
        <div class="settings-group-title">${editing ? 'Edit Exam' : 'Add Target Exam'}</div>

        ${
          !editing
            ? `<div class="exam-preset-row">
                ${EXAM_PRESETS.map((p) => `<button type="button" class="tag-toggle-chip" data-exam-preset="${escapeHtml(p)}">${escapeHtml(p)}</button>`).join('')}
              </div>`
            : ''
        }

        <label class="field">
          <span class="field-label">Exam Name</span>
          <input type="text" class="input" name="name" id="ex-name-input" maxlength="48" placeholder="e.g., JEE Main Session 1" value="${escapeHtml(editing?.name || '')}" required />
        </label>

        <div class="filter-grid">
          <label class="field">
            <span class="field-label">Exam Date</span>
            <input type="date" class="input" name="dateKey" value="${escapeHtml(editing?.dateKey || getDateKey(defaultDate))}" required />
          </label>
          <label class="field">
            <span class="field-label">Start Time</span>
            <input type="time" class="input" name="targetTime" value="${escapeHtml(editing?.targetTime || '09:00')}" />
          </label>
        </div>

        <label class="field">
          <span class="field-label">Motivation Note / Goal (Optional)</span>
          <input type="text" class="input" name="note" maxlength="80" placeholder="e.g., Target 99+ percentile" value="${escapeHtml(editing?.note || '')}" />
        </label>

        <div class="row">
          ${editing ? `<button type="button" class="btn btn-secondary btn-sm flex-1" id="btn-exam-cancel-edit">Cancel Edit</button>` : ''}
          <button type="submit" class="btn btn-study btn-sm flex-1">${editing ? 'Save Changes' : `${ICONS.plus} Add Exam Countdown`}</button>
        </div>
      </form>

      <div class="stack" style="gap:8px;">
        <div class="settings-group-title">Your Exams (${list.length})</div>
        ${
          list.length === 0
            ? `<p class="text-small">Add your first exam above to display a live countdown on your Home screen.</p>`
            : list
                .map((e) => {
                  const cd = getExamCountdown(e);
                  return `
                  <div class="list-row-card" style="${e.pinned ? 'border-color:rgba(56,189,248,0.45);' : ''}">
                    <div style="min-width:0;">
                      <div style="font-size:0.86rem;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${e.pinned ? '★ ' : ''}${escapeHtml(e.name)}</div>
                      <div class="text-small">${formatReadableDate(e.dateKey)} · ${escapeHtml(e.targetTime || '09:00')}${e.note ? ` · ${escapeHtml(e.note)}` : ''}</div>
                    </div>
                    <div class="row" style="gap:4px;flex-shrink:0;">
                      <span class="exam-days-pill tabular" style="background:${cd.urgency === 'urgent' ? 'rgba(239,68,68,0.2)' : cd.urgency === 'soon' ? 'rgba(245,158,11,0.2)' : 'rgba(56,189,248,0.18)'};color:${cd.urgency === 'urgent' ? '#fecaca' : cd.urgency === 'soon' ? '#fde68a' : '#bae6fd'};">${cd.passed ? 'Past' : `${cd.days}d`}</span>
                      <button type="button" class="icon-btn" style="width:28px;height:28px;color:${e.pinned ? '#fbbf24' : 'var(--text-muted)'};" data-pin-exam="${escapeHtml(e.id)}" title="Pin on Home">${e.pinned ? ICONS.star : ICONS.starOutline}</button>
                      <button type="button" class="icon-btn" style="width:28px;height:28px;" data-edit-exam="${escapeHtml(e.id)}" title="Edit">${ICONS.edit}</button>
                      <button type="button" class="icon-btn" style="width:28px;height:28px;color:#fca5a5;" data-del-exam="${escapeHtml(e.id)}" title="Delete">${ICONS.trash}</button>
                    </div>
                  </div>`;
                })
                .join('')
        }
      </div>
    </div>
  `;

  footerEl.innerHTML = `<button type="button" class="btn btn-study flex-1" id="btn-exams-done">Done</button>`;
  backdrop.classList.add('open');
  bodyEl.scrollTop = 0;

  bodyEl.querySelectorAll('[data-exam-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      bodyEl.querySelector('#ex-name-input').value = btn.dataset.examPreset;
    });
  });

  bodyEl.querySelector('#btn-exam-cancel-edit')?.addEventListener('click', () => openExamsManagerModal(onChanged, null));

  bodyEl.querySelector('#exam-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const dateKey = String(fd.get('dateKey') || '');
    const targetTime = String(fd.get('targetTime') || '09:00');
    const note = String(fd.get('note') || '').trim();
    if (!name || !dateKey) return showToast('Enter exam name and date.', 'danger');

    if (editing) {
      editing.name = name;
      editing.dateKey = dateKey;
      editing.targetTime = targetTime;
      editing.note = note;
      showToast('Exam countdown updated!', 'success');
    } else {
      const id = uid('exam');
      state.exams.push({ id, name, dateKey, targetTime, note, createdAt: Date.now(), pinned: state.exams.length === 0 });
      selectedExamId = id;
      showToast(`Countdown added: ${name}`, 'success');
    }
    persist('all');
    openExamsManagerModal(onChanged, null);
  });

  bodyEl.querySelectorAll('[data-pin-exam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pinExam;
      state.exams.forEach((x) => (x.pinned = x.id === id ? !x.pinned : false));
      selectedExamId = id;
      persist('all');
      openExamsManagerModal(onChanged, null);
    });
  });

  bodyEl.querySelectorAll('[data-edit-exam]').forEach((btn) => {
    btn.addEventListener('click', () => openExamsManagerModal(onChanged, btn.dataset.editExam));
  });

  bodyEl.querySelectorAll('[data-del-exam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delExam;
      state.exams = state.exams.filter((x) => x.id !== id);
      if (selectedExamId === id) selectedExamId = null;
      persist('all');
      showToast('Exam removed.', 'info', 1600);
      openExamsManagerModal(onChanged, null);
    });
  });

  footerEl.querySelector('#btn-exams-done').addEventListener('click', () => {
    backdrop.classList.remove('open');
    if (onChanged) onChanged();
  });
}
