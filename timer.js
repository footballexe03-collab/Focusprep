/* FocusPrep Tab 1: Study Timer & Break Timer v2
   Features: Stopwatch + Pomodoro presets (25/5, 50/10, 90/20), Session Intent,
   Ambient Focus Sounds, Screen Wake Lock, Break Over-time Alert, Today's Session Timeline,
   Manual Time Entry, Undo Reset, Exam Countdown Banner, Backup Nudge, +10pts/10m */

import {
  getState,
  persist,
  ensureDayLog,
  getSubjectById,
  computeLiveSessionSeconds,
  getTodayTotals,
  getLivePointsInfo,
  getNextUpcomingExam,
} from './state.js';
import { POMODORO_PRESETS } from './storage.js';
import { setAmbientMode, getAmbientMode, setAmbientVolume, getAmbientVolume } from './audio.js';
import {
  getDateKey,
  formatHMS,
  formatHM,
  formatMS,
  formatShortTime,
  escapeHtml,
  showToast,
  playTone,
  vibrate,
  uid,
  ICONS,
} from './utils.js';

const RING_RADIUS = 96;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

let lastKnownPointsTotal = null;
let containerEl = null;
let wakeLockSentinel = null;
let toolsExpanded = false;
let lastResetUndo = null; // { dateKey, sessionRecord, mode, subjectId, elapsedSeconds, pointsAdded, remainderBefore }

async function syncWakeLock(shouldHold) {
  if (!('wakeLock' in navigator)) return;
  try {
    if (shouldHold && !wakeLockSentinel && document.visibilityState === 'visible') {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } else if (!shouldHold && wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch {
    // Gracefully ignore denied wake lock requests
  }
}

export function refreshWakeLock() {
  const s = getState();
  syncWakeLock(Boolean(s.settings.wakeLockEnabled && s.activeSession.running));
}

function getActivePreset() {
  const id = getState().settings.pomodoroPreset || 'free';
  return POMODORO_PRESETS.find((p) => p.id === id) || POMODORO_PRESETS[0];
}

export function commitActiveElapsed({ keepRunning = false, notifyTopic = 'timer', recordSession = true } = {}) {
  const state = getState();
  const s = state.activeSession;
  const now = Date.now();
  const elapsed = computeLiveSessionSeconds(now);
  let pointsAdded = 0;
  const remainderBefore = state.points.studySecondsRemainder;
  let sessionRecord = null;
  const dateKey = getDateKey(new Date(now));

  if (elapsed > 0) {
    const log = ensureDayLog(dateKey);
    if (s.mode === 'study') {
      log.studySeconds += elapsed;
      log.bySubject[s.subjectId] = (log.bySubject[s.subjectId] || 0) + elapsed;
      const totalSec = state.points.studySecondsRemainder + elapsed;
      pointsAdded = Math.floor(totalSec / 600) * 10;
      state.points.total += pointsAdded;
      state.points.studySecondsRemainder = totalSec % 600;
    } else {
      log.breakSeconds += elapsed;
    }

    if (recordSession && elapsed >= 5) {
      const endAt = now;
      const startAt = s.segmentStartAt && s.segmentStartAt < endAt ? s.segmentStartAt : endAt - elapsed * 1000;
      sessionRecord = {
        id: uid('ses'),
        dateKey,
        mode: s.mode,
        subjectId: s.subjectId,
        startAt,
        endAt,
        seconds: elapsed,
        intent: s.intent || '',
        manual: false,
      };
      state.sessions.push(sessionRecord);
    }
  }

  s.elapsedSeconds = 0;
  s.startedAt = keepRunning ? now : null;
  s.segmentStartAt = keepRunning ? now : null;
  s.running = keepRunning;
  s.overtimeAlerted = false;
  s.pomodoroNotified = false;

  persist(notifyTopic);
  refreshWakeLock();
  return { elapsed, pointsAdded, remainderBefore, sessionRecord, dateKey };
}

export function startOrPauseTimer() {
  const state = getState();
  const s = state.activeSession;
  const now = Date.now();

  if (s.running) {
    s.elapsedSeconds = computeLiveSessionSeconds(now);
    s.running = false;
    s.startedAt = null;
    persist('timer');
    vibrate(15, state.settings.hapticsEnabled);
  } else {
    s.running = true;
    s.startedAt = now;
    if (!s.segmentStartAt) s.segmentStartAt = now;
    persist('timer');
    playTone('chime', state.settings.soundEnabled);
    vibrate(25, state.settings.hapticsEnabled);
  }
  refreshWakeLock();
}

export function switchTimerMode() {
  const state = getState();
  const wasStudy = state.activeSession.mode === 'study';
  const res = commitActiveElapsed({ keepRunning: false, notifyTopic: 'timer' });

  state.activeSession.mode = wasStudy ? 'break' : 'study';
  state.activeSession.running = true;
  state.activeSession.startedAt = Date.now();
  state.activeSession.segmentStartAt = Date.now();
  state.activeSession.elapsedSeconds = 0;
  state.activeSession.overtimeAlerted = false;
  state.activeSession.pomodoroNotified = false;
  persist('all');
  refreshWakeLock();

  if (wasStudy) {
    playTone('break', state.settings.soundEnabled);
    vibrate([30, 40, 30], state.settings.hapticsEnabled);
    showToast(
      res.elapsed > 0 ? `Break started! ${formatHM(res.elapsed, true)} study saved.` : 'Break mode active — rest & recharge.',
      'danger'
    );
  } else {
    playTone('chime', state.settings.soundEnabled);
    vibrate(25, state.settings.hapticsEnabled);
    showToast(
      res.elapsed > 0 ? `Back to Study! ${formatHM(res.elapsed, true)} break logged.` : 'Study mode active — deep work on!',
      'success'
    );
  }
}

export function resetTimer() {
  const state = getState();
  const prevMode = state.activeSession.mode;
  const prevSub = state.activeSession.subjectId;
  const prevIntent = state.activeSession.intent;
  const elapsed = computeLiveSessionSeconds();

  if (elapsed > 0) {
    const res = commitActiveElapsed({ keepRunning: false, notifyTopic: 'all', recordSession: true });
    lastResetUndo = { ...res, prevMode, prevSub, prevIntent };

    const modeLabel = prevMode === 'study' ? 'Study' : 'Break';
    showToast(
      `${modeLabel} (${formatHM(elapsed, true)}) saved & reset.`,
      'info',
      5000,
      {
        label: 'Undo',
        onClick: () => undoLastReset(),
      }
    );
  } else {
    state.activeSession.running = false;
    state.activeSession.startedAt = null;
    state.activeSession.segmentStartAt = null;
    state.activeSession.elapsedSeconds = 0;
    state.activeSession.overtimeAlerted = false;
    state.activeSession.pomodoroNotified = false;
    persist('timer');
  }
  vibrate(20, state.settings.hapticsEnabled);
  refreshWakeLock();
}

function undoLastReset() {
  if (!lastResetUndo) return;
  const u = lastResetUndo;
  lastResetUndo = null;
  const state = getState();

  // Roll back committed log/session/points so user resumes where they left off
  const log = ensureDayLog(u.dateKey);
  if (u.prevMode === 'study') {
    log.studySeconds = Math.max(0, log.studySeconds - u.elapsed);
    log.bySubject[u.prevSub] = Math.max(0, (log.bySubject[u.prevSub] || 0) - u.elapsed);
    state.points.total = Math.max(0, state.points.total - u.pointsAdded);
    state.points.studySecondsRemainder = u.remainderBefore;
  } else {
    log.breakSeconds = Math.max(0, log.breakSeconds - u.elapsed);
  }

  if (u.sessionRecord) {
    state.sessions = state.sessions.filter((s) => s.id !== u.sessionRecord.id);
  }

  state.activeSession.mode = u.prevMode;
  state.activeSession.subjectId = u.prevSub;
  state.activeSession.intent = u.prevIntent || '';
  state.activeSession.elapsedSeconds = u.elapsed;
  state.activeSession.running = false;
  state.activeSession.startedAt = null;
  persist('all');
  showToast('Reset undone — timer restored!', 'success');
}

export function selectStudySubject(subjectId) {
  const state = getState();
  if (state.activeSession.subjectId === subjectId) return;
  const wasRunning = state.activeSession.running;
  if (state.activeSession.mode === 'study' && computeLiveSessionSeconds() > 0) {
    commitActiveElapsed({ keepRunning: wasRunning, notifyTopic: 'analytics' });
  }
  state.activeSession.subjectId = subjectId;
  persist('timer');
  showToast(`Switched to ${getSubjectById(subjectId).name}`, 'info', 1600);
}

function openManualSessionModal() {
  const state = getState();
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');

  titleEl.textContent = 'Add Manual Session';
  bodyEl.innerHTML = `
    <form id="manual-session-form" class="stack">
      <div class="filter-grid">
        <label class="field">
          <span class="field-label">Type</span>
          <select class="select" name="mode">
            <option value="study">Deep Study</option>
            <option value="break">Break</option>
          </select>
        </label>
        <label class="field">
          <span class="field-label">Subject</span>
          <select class="select" name="subjectId">
            ${state.subjects.map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === state.activeSession.subjectId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="filter-grid">
        <label class="field">
          <span class="field-label">Date</span>
          <input type="date" class="input" name="dateKey" value="${getDateKey()}" required />
        </label>
        <label class="field">
          <span class="field-label">Duration (Minutes)</span>
          <input type="number" class="input tabular" name="minutes" min="1" max="600" value="45" required />
        </label>
      </div>
      <label class="field">
        <span class="field-label">Session Note / Intent (Optional)</span>
        <input type="text" class="input" name="intent" placeholder="e.g., Solved Ray Optics textbook examples" maxlength="100" />
      </label>
    </form>
  `;
  footerEl.innerHTML = `
    <button type="button" class="btn btn-secondary flex-1" id="btn-man-cancel">Cancel</button>
    <button type="button" class="btn btn-study flex-1" id="btn-man-save">Save Session</button>
  `;
  backdrop.classList.add('open');

  footerEl.querySelector('#btn-man-cancel').addEventListener('click', () => backdrop.classList.remove('open'));
  footerEl.querySelector('#btn-man-save').addEventListener('click', () => {
    const fd = new FormData(bodyEl.querySelector('#manual-session-form'));
    const mode = fd.get('mode') === 'break' ? 'break' : 'study';
    const subjectId = String(fd.get('subjectId'));
    const dateKey = String(fd.get('dateKey') || getDateKey());
    const minutes = Math.min(600, Math.max(1, parseInt(fd.get('minutes'), 10) || 0));
    const intent = String(fd.get('intent') || '').trim();
    const secs = minutes * 60;

    const log = ensureDayLog(dateKey);
    if (mode === 'study') {
      log.studySeconds += secs;
      log.bySubject[subjectId] = (log.bySubject[subjectId] || 0) + secs;
      const tot = state.points.studySecondsRemainder + secs;
      state.points.total += Math.floor(tot / 600) * 10;
      state.points.studySecondsRemainder = tot % 600;
    } else {
      log.breakSeconds += secs;
    }

    const endAt = Date.now();
    state.sessions.push({
      id: uid('ses'),
      dateKey,
      mode,
      subjectId,
      startAt: endAt - secs * 1000,
      endAt,
      seconds: secs,
      intent,
      manual: true,
    });

    persist('all');
    backdrop.classList.remove('open');
    showToast(`Added ${minutes}m ${mode} session!`, 'success');
  });
}

export function renderTimerTab(el) {
  containerEl = el;
  const state = getState();
  const s = state.activeSession;
  const isBreak = s.mode === 'break';
  const subject = getSubjectById(s.subjectId);
  const preset = getActivePreset();
  const nextExam = getNextUpcomingExam();
  const ambient = getAmbientMode();
  const needsBackupNudge =
    (state.cards.length >= 10 || state.sessions.length >= 5) &&
    (!state.settings.lastBackupAt || Date.now() - state.settings.lastBackupAt > 7 * 86400000);

  const todayKey = getDateKey();
  const todaySessions = state.sessions.filter((ses) => ses.dateKey === todayKey).slice().reverse();

  containerEl.innerHTML = `
    ${
      nextExam
        ? `
      <div class="exam-banner">
        <div class="row" style="gap:8px;min-width:0;">
          ${ICONS.calendar}
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;">${escapeHtml(nextExam.name)}</span>
        </div>
        <span class="exam-days-pill tabular">${nextExam.daysLeft === 0 ? 'Today!' : `${nextExam.daysLeft}d left`}</span>
      </div>`
        : ''
    }

    ${
      needsBackupNudge
        ? `
      <div class="nudge-banner">
        <span>Backup reminder: keep your offline data safe.</span>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-nudge-backup" style="min-height:28px;padding:0 9px;color:#fde68a;border-color:rgba(245,158,11,0.4);">Settings</button>
      </div>`
        : ''
    }

    <section class="timer-card ${isBreak ? 'is-break' : 'is-study'} ${s.running ? 'is-running' : ''}" id="timer-card">
      <div class="timer-mode-row">
        <span class="mode-badge" id="timer-mode-badge">
          ${isBreak ? `${ICONS.coffee} Break Mode` : `${ICONS.bolt} Deep Study`}
        </span>
        <span class="mode-subject-tag" id="timer-subject-tag">
          <span class="chip-dot" style="background:${escapeHtml(subject.color)}"></span>
          <span>${isBreak ? 'Recovering' : escapeHtml(subject.name)}</span>
        </span>
      </div>

      <div class="pomo-row" role="group" aria-label="Timer preset">
        ${POMODORO_PRESETS.map(
          (p) => `<button type="button" class="pomo-pill ${p.id === preset.id ? 'active' : ''}" data-preset-id="${p.id}">${p.label}</button>`
        ).join('')}
      </div>

      <div class="timer-ring-wrap">
        <svg class="timer-ring-svg" viewBox="0 0 224 224" aria-hidden="true">
          <defs>
            <linearGradient id="timerGradientStudy" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${escapeHtml(getComputedStyle(document.documentElement).getPropertyValue('--study-primary').trim() || '#10b981')}"/>
              <stop offset="100%" stop-color="#38bdf8"/>
            </linearGradient>
          </defs>
          <circle class="timer-ring-track" cx="112" cy="112" r="${RING_RADIUS}"></circle>
          <circle
            class="timer-ring-progress"
            id="timer-ring-progress"
            cx="112" cy="112" r="${RING_RADIUS}"
            stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}"
            stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}"
          ></circle>
        </svg>

        <div class="timer-readout">
          <div class="timer-digits tabular" id="timer-digits">00:00:00</div>
          <div class="timer-caption" id="timer-caption">Ready to focus</div>
        </div>
      </div>

      <input
        type="text"
        class="intent-input"
        id="timer-intent-input"
        maxlength="100"
        placeholder="${isBreak ? 'Quick rest note (e.g., stretch, water)' : 'Session goal (e.g., Solve 20 Ray Optics PYQs)'}"
        value="${escapeHtml(s.intent || '')}"
        aria-label="Session goal or intent"
      />

      <div class="timer-next-pt">
        <div class="row-between text-small">
          <span id="timer-next-pt-label">+10 pts in 10:00</span>
          <span class="tabular" id="timer-next-pt-pct">0%</span>
        </div>
        <div class="progress-track" style="height:6px;">
          <div class="progress-fill ${isBreak ? 'break' : 'amber'}" id="timer-next-pt-bar" style="width:0%"></div>
        </div>
      </div>

      <div class="timer-controls">
        <button type="button" class="btn ${isBreak ? 'btn-break' : 'btn-study'} btn-primary-span" id="btn-timer-toggle">
          ${s.running ? `${ICONS.pause} Pause Timer` : `${ICONS.play} Start ${isBreak ? 'Break' : 'Study'}`}
        </button>
        <button type="button" class="btn ${isBreak ? 'btn-study' : 'btn-danger-outline'}" id="btn-timer-switch">
          ${isBreak ? `${ICONS.book} Back to Study` : `${ICONS.coffee} Switch to Break`}
        </button>
        <button type="button" class="btn btn-secondary" id="btn-timer-reset">
          ${ICONS.reset} Reset
        </button>
      </div>
      <div class="kbd-hint">Shortcuts: <kbd>Space</kbd> Start/Pause · <kbd>B</kbd> Break · <kbd>R</kbd> Reset</div>
    </section>

    <section class="surface-card stack" style="gap:10px;">
      <div class="row-between">
        <h2 class="section-title" style="font-size:0.92rem;">Subject</h2>
        <span class="text-small" id="subject-today-readout">Today: 0m</span>
      </div>
      <div class="chip-row" id="subject-selector-row">
        ${state.subjects
          .map(
            (sub) => `
          <button
            type="button"
            class="chip ${sub.id === s.subjectId ? 'active-blue' : ''}"
            data-subject-id="${escapeHtml(sub.id)}"
          >
            <span class="chip-dot" style="background:${escapeHtml(sub.color)}"></span>
            ${escapeHtml(sub.name)}
          </button>`
          )
          .join('')}
      </div>
    </section>

    <section class="surface-card goal-card">
      <div class="row-between">
        <div>
          <h2 class="section-title" style="font-size:0.92rem;">Daily Target</h2>
          <p class="text-small" id="daily-target-text">0m / 6h 00m completed</p>
        </div>
        <span class="tabular" style="font-size:1.08rem;font-weight:800;color:var(--study-text);" id="daily-target-pct">0%</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" id="daily-target-bar" style="width:0%"></div>
      </div>
    </section>

    <section class="stat-strip">
      <div class="stat-mini">
        <span class="stat-mini-label">Study Today</span>
        <span class="stat-mini-value study tabular" id="stat-study-today">0m</span>
      </div>
      <div class="stat-mini">
        <span class="stat-mini-label">Break Today</span>
        <span class="stat-mini-value break tabular" id="stat-break-today">0m</span>
      </div>
      <div class="stat-mini">
        <span class="stat-mini-label">Focus Pts</span>
        <span class="stat-mini-value points tabular" id="stat-points-today">0</span>
      </div>
    </section>

    <!-- Collapsible Focus Audio & Wake Lock Tools -->
    <section class="surface-card stack" style="gap:10px;">
      <button type="button" class="collapsible-head" id="btn-toggle-focus-tools" aria-expanded="${toolsExpanded}">
        <span class="row" style="gap:8px;">
          ${ICONS.volume}
          <strong style="font-size:0.9rem;">Focus Audio & Screen Lock</strong>
        </span>
        <span class="text-small">${ambient !== 'off' ? `Playing: ${ambient}` : toolsExpanded ? 'Hide' : 'Show'}</span>
      </button>

      ${
        toolsExpanded
          ? `
        <div class="stack" style="gap:10px;padding-top:4px;border-top:1px solid var(--border-subtle);">
          <div class="ambient-grid">
            ${['off', 'brown', 'rain', 'tick']
              .map(
                (m) => `<button type="button" class="ambient-btn ${ambient === m ? 'active' : ''}" data-ambient="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`
              )
              .join('')}
          </div>
          <label class="field" style="gap:4px;">
            <span class="field-label">Ambient Volume</span>
            <input type="range" class="volume-slider" id="ambient-volume-slider" min="0.05" max="1" step="0.05" value="${getAmbientVolume()}" />
          </label>
          <label class="toggle-row">
            <span class="row" style="gap:8px;font-size:0.84rem;font-weight:600;">${ICONS.sun} Keep Screen Awake</span>
            <span class="switch">
              <input type="checkbox" id="timer-wakelock-toggle" ${state.settings.wakeLockEnabled ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </span>
          </label>
        </div>`
          : ''
      }
    </section>

    <!-- Today's Session Timeline + Manual Time Entry -->
    <section class="surface-card stack" style="gap:10px;">
      <div class="row-between">
        <div>
          <h2 class="section-title" style="font-size:0.92rem;">Today's Sessions</h2>
          <p class="text-small">${todaySessions.length} logged today</p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-manual-session">${ICONS.plus} Add Log</button>
      </div>
      ${
        todaySessions.length === 0
          ? `<p class="text-small">Completed study & break blocks will appear here.</p>`
          : `<div class="timeline-list">
              ${todaySessions
                .slice(0, 8)
                .map((ses) => {
                  const sub = getSubjectById(ses.subjectId);
                  const barColor = ses.mode === 'break' ? '#ef4444' : sub.color;
                  return `
                  <div class="timeline-item">
                    <div class="timeline-bar" style="background:${escapeHtml(barColor)};"></div>
                    <div class="flex-1" style="min-width:0;">
                      <div class="row-between">
                        <strong style="font-size:0.82rem;">${ses.mode === 'break' ? 'Break' : escapeHtml(sub.name)}${ses.manual ? ' · Manual' : ''}</strong>
                        <span class="tabular" style="font-size:0.8rem;font-weight:700;color:${ses.mode === 'break' ? '#fca5a5' : 'var(--study-text)'};">${formatHM(ses.seconds, true)}</span>
                      </div>
                      <div class="row-between" style="margin-top:2px;">
                        <span class="text-small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(ses.intent || (ses.mode === 'break' ? 'Rest & recharge' : 'Focused session'))}</span>
                        <span class="timeline-time tabular">${formatShortTime(ses.startAt)}–${formatShortTime(ses.endAt)}</span>
                      </div>
                    </div>
                  </div>`;
                })
                .join('')}
            </div>`
      }
    </section>
  `;

  // Bind Controls
  containerEl.querySelector('#btn-timer-toggle').addEventListener('click', startOrPauseTimer);
  containerEl.querySelector('#btn-timer-switch').addEventListener('click', switchTimerMode);
  containerEl.querySelector('#btn-timer-reset').addEventListener('click', resetTimer);
  containerEl.querySelector('#btn-manual-session').addEventListener('click', openManualSessionModal);
  containerEl.querySelector('#btn-nudge-backup')?.addEventListener('click', () => {
    document.getElementById('btn-open-settings')?.click();
  });

  containerEl.querySelector('#timer-intent-input').addEventListener('input', (e) => {
    state.activeSession.intent = e.target.value;
    persist('silent');
  });

  containerEl.querySelectorAll('[data-preset-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.pomodoroPreset = btn.dataset.presetId;
      state.activeSession.pomodoroNotified = false;
      persist('timer');
    });
  });

  containerEl.querySelectorAll('[data-subject-id]').forEach((btn) => {
    btn.addEventListener('click', () => selectStudySubject(btn.dataset.subjectId));
  });

  containerEl.querySelector('#btn-toggle-focus-tools').addEventListener('click', () => {
    toolsExpanded = !toolsExpanded;
    renderTimerTab(containerEl);
  });

  containerEl.querySelectorAll('[data-ambient]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = setAmbientMode(btn.dataset.ambient);
      state.settings.ambientMode = m;
      persist('settings');
      renderTimerTab(containerEl);
    });
  });

  containerEl.querySelector('#ambient-volume-slider')?.addEventListener('input', (e) => {
    setAmbientVolume(e.target.value);
  });

  containerEl.querySelector('#timer-wakelock-toggle')?.addEventListener('change', (e) => {
    state.settings.wakeLockEnabled = e.target.checked;
    persist('settings');
    refreshWakeLock();
    showToast(e.target.checked ? 'Screen will stay awake while running.' : 'Screen Wake Lock disabled.', 'info', 1800);
  });

  updateTimerTickUI();
}

export function updateTimerTickUI() {
  const state = getState();
  const s = state.activeSession;
  const now = Date.now();
  const liveSecs = computeLiveSessionSeconds(now);
  const today = getTodayTotals(now);
  const ptInfo = getLivePointsInfo(now);
  const isBreak = s.mode === 'break';
  const preset = getActivePreset();

  // Live +10 pts award milestone check
  if (lastKnownPointsTotal === null) {
    lastKnownPointsTotal = ptInfo.displayTotal;
  } else if (ptInfo.displayTotal > lastKnownPointsTotal && s.running && !isBreak) {
    const gained = ptInfo.displayTotal - lastKnownPointsTotal;
    lastKnownPointsTotal = ptInfo.displayTotal;
    playTone('points', state.settings.soundEnabled);
    vibrate([20, 40, 20], state.settings.hapticsEnabled);
    showToast(`+${gained} Focus Points earned! Keep going.`, 'points', 3200);
    const pill = document.getElementById('header-points-pill');
    if (pill) {
      pill.classList.remove('bump');
      void pill.offsetWidth;
      pill.classList.add('bump');
    }
  } else {
    lastKnownPointsTotal = ptInfo.displayTotal;
  }

  // Pomodoro interval completion alert
  const presetSecs = isBreak ? preset.breakMin * 60 : preset.studyMin * 60;
  if (presetSecs > 0 && s.running && liveSecs >= presetSecs && !s.pomodoroNotified) {
    s.pomodoroNotified = true;
    persist('silent');
    playTone('finish', state.settings.soundEnabled);
    vibrate([40, 60, 40], state.settings.hapticsEnabled);
    showToast(
      isBreak ? `${preset.breakMin}m break finished! Ready to study?` : `${preset.studyMin}m focus block done! Take a break?`,
      isBreak ? 'success' : 'points',
      6500,
      { label: isBreak ? 'Study' : 'Break', onClick: () => switchTimerMode() }
    );
  }

  // Break Over-time Alert
  const alertSecs = (state.settings.breakAlertMinutes || 15) * 60;
  if (isBreak && s.running && liveSecs >= alertSecs && !s.overtimeAlerted) {
    s.overtimeAlerted = true;
    persist('silent');
    playTone('warn', state.settings.soundEnabled);
    vibrate([60, 40, 60], state.settings.hapticsEnabled);
    showToast(
      `Break crossed ${state.settings.breakAlertMinutes}m! Back to focus?`,
      'danger',
      6000,
      { label: 'Study', onClick: () => switchTimerMode() }
    );
  }

  // Update body break theme & header
  document.body.classList.toggle('mode-break', isBreak);
  const headerPts = document.getElementById('header-points-value');
  if (headerPts) headerPts.textContent = `${ptInfo.displayTotal} pts`;

  const statusDot = document.getElementById('header-status-dot');
  const statusText = document.getElementById('header-status-text');
  if (statusDot && statusText) {
    statusDot.className = 'status-dot';
    if (s.running && !isBreak) {
      statusDot.classList.add('study-running');
      statusText.textContent = `Studying · ${formatMS(liveSecs)}`;
    } else if (s.running && isBreak) {
      statusDot.classList.add('break-running');
      statusText.textContent = `On Break · ${formatMS(liveSecs)}`;
    } else if (isBreak) {
      statusText.textContent = 'Break paused';
    } else {
      statusText.textContent = liveSecs > 0 ? 'Study paused' : 'Offline ready';
    }
  }

  if (!containerEl) return;
  const digits = containerEl.querySelector('#timer-digits');
  if (!digits) return;

  // Show remaining countdown if Pomodoro preset active & not yet past 0, otherwise continuous stopwatch
  if (presetSecs > 0) {
    const rem = presetSecs - liveSecs;
    digits.textContent = rem >= 0 ? formatMS(rem) : `+${formatMS(Math.abs(rem))}`;
  } else {
    digits.textContent = formatHMS(liveSecs);
  }

  const caption = containerEl.querySelector('#timer-caption');
  if (caption) {
    if (presetSecs > 0) {
      caption.textContent = isBreak
        ? `${preset.breakMin}m break · ${s.running ? 'running' : 'paused'}`
        : `${preset.studyMin}m focus · ${s.running ? 'running' : 'paused'}`;
    } else if (isBreak) {
      caption.textContent = s.running ? 'Break timer running — relax' : 'Break timer paused';
    } else {
      caption.textContent = s.running ? 'Deep work in progress' : liveSecs > 0 ? 'Paused — tap to resume' : 'Ready to focus';
    }
  }

  const ring = containerEl.querySelector('#timer-ring-progress');
  if (ring) {
    const cycle =
      presetSecs > 0
        ? Math.min(1, liveSecs / presetSecs)
        : isBreak
          ? (liveSecs % 300) / 300
          : ptInfo.cycleSeconds / 600;
    const offset = RING_CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, cycle)));
    ring.style.strokeDashoffset = offset.toFixed(2);
  }

  const ptLabel = containerEl.querySelector('#timer-next-pt-label');
  const ptPct = containerEl.querySelector('#timer-next-pt-pct');
  const ptBar = containerEl.querySelector('#timer-next-pt-bar');
  if (ptLabel && ptPct && ptBar) {
    const pct = Math.round((ptInfo.cycleSeconds / 600) * 100);
    ptLabel.textContent = isBreak ? 'Points paused during break' : `Next +10 pts in ${formatMS(ptInfo.secondsToNext)}`;
    ptPct.textContent = `${pct}%`;
    ptBar.style.width = `${pct}%`;
  }

  const targetSecs = state.settings.dailyTargetMinutes * 60;
  const targetPct = Math.min(100, Math.round((today.studySeconds / Math.max(1, targetSecs)) * 100));
  const targetText = containerEl.querySelector('#daily-target-text');
  const targetPctEl = containerEl.querySelector('#daily-target-pct');
  const targetBar = containerEl.querySelector('#daily-target-bar');
  if (targetText && targetPctEl && targetBar) {
    targetText.textContent = `${formatHM(today.studySeconds, true)} / ${formatHM(targetSecs)} completed`;
    targetPctEl.textContent = `${targetPct}%`;
    targetBar.style.width = `${targetPct}%`;
  }

  const subToday = containerEl.querySelector('#subject-today-readout');
  if (subToday) subToday.textContent = `Today: ${formatHM(today.bySubject[s.subjectId] || 0, true)}`;

  const stStudy = containerEl.querySelector('#stat-study-today');
  const stBreak = containerEl.querySelector('#stat-break-today');
  const stPts = containerEl.querySelector('#stat-points-today');
  if (stStudy) stStudy.textContent = formatHM(today.studySeconds, true);
  if (stBreak) stBreak.textContent = formatHM(today.breakSeconds, true);
  if (stPts) stPts.textContent = String(ptInfo.displayTotal);
}
