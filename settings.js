/* FocusPrep Settings Sheet v2
   Features: Goals, Break Alert, Wake Lock, AMOLED Pure Black, Accent Presets,
   Subject Manager, Last Backup Timestamp, Full JSON+Media Backup/Restore, PWA Install */

import { getState, persist, replaceState, resetAllData, applyVisualTheme } from './state.js';
import {
  SUBJECT_COLORS,
  ACCENT_THEMES,
  validateBackupJson,
  mergeBackupData,
  buildFullBackupPayload,
  restoreEmbeddedMedia,
} from './storage.js';
import { refreshWakeLock } from './timer.js';
import { escapeHtml, getDateKey, formatRelativeDays, downloadBlob, uid, showToast, ICONS } from './utils.js';

let deferredInstallPrompt = null;
let selectedNewColor = SUBJECT_COLORS[0];

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  showToast('FocusPrep installed on your Home Screen!', 'success', 3200);
});

export function openSettingsModal(onDataChanged) {
  const state = getState();
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  titleEl.textContent = 'Settings & Backup';
  bodyEl.innerHTML = `
    ${
      !isStandalone && deferredInstallPrompt
        ? `<div class="install-banner">
            <div>
              <strong style="font-size:0.88rem;">Install FocusPrep</strong>
              <div class="text-small">Add to Android Home Screen for offline use</div>
            </div>
            <button type="button" class="btn btn-blue btn-sm" id="btn-install-pwa">Install</button>
          </div>`
        : ''
    }

    <div class="settings-group">
      <div class="settings-group-title">Appearance & Theme</div>
      <label class="toggle-row">
        <div>
          <div style="font-size:0.88rem;font-weight:600;">AMOLED Pure Black</div>
          <div class="text-small">True #000000 background to save OLED battery</div>
        </div>
        <span class="switch">
          <input type="checkbox" id="set-amoled" ${state.settings.amoled ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </span>
      </label>

      <div class="field">
        <span class="field-label">Study Accent Color</span>
        <div class="accent-swatch-row">
          ${Object.entries(ACCENT_THEMES)
            .map(
              ([id, t]) => `
            <button type="button" class="accent-btn ${state.settings.accent === id ? 'selected' : ''}" data-accent-id="${id}">
              <span class="chip-dot" style="background:${t.primary};"></span>
              <span>${t.label}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-group-title">Goals, Alerts & Screen</div>
      <div class="filter-grid">
        <label class="field">
          <span class="field-label">Daily Target (Hours)</span>
          <input type="number" class="input tabular" id="set-daily-hours" min="0.5" max="18" step="0.5" value="${(state.settings.dailyTargetMinutes / 60).toFixed(1).replace(/\.0$/, '')}" />
        </label>
        <label class="field">
          <span class="field-label">Streak Min (Min/Day)</span>
          <input type="number" class="input tabular" id="set-streak-min" min="1" max="240" step="1" value="${state.settings.streakMinMinutes}" />
        </label>
      </div>
      <label class="field">
        <span class="field-label">Break Over-time Alert (Minutes)</span>
        <input type="number" class="input tabular" id="set-break-alert" min="3" max="120" step="1" value="${state.settings.breakAlertMinutes || 15}" />
      </label>

      <label class="toggle-row">
        <div>
          <div style="font-size:0.88rem;font-weight:600;">Sound Chimes</div>
          <div class="text-small">Tone on points, Pomodoro &amp; break alerts</div>
        </div>
        <span class="switch">
          <input type="checkbox" id="set-sound" ${state.settings.soundEnabled ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </span>
      </label>

      <label class="toggle-row">
        <div>
          <div style="font-size:0.88rem;font-weight:600;">Vibration Feedback</div>
          <div class="text-small">Subtle haptics on taps &amp; swipes</div>
        </div>
        <span class="switch">
          <input type="checkbox" id="set-haptics" ${state.settings.hapticsEnabled ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </span>
      </label>

      <label class="toggle-row">
        <div>
          <div style="font-size:0.88rem;font-weight:600;">Screen Wake Lock</div>
          <div class="text-small">Keep display awake while timer is running</div>
        </div>
        <span class="switch">
          <input type="checkbox" id="set-wakelock" ${state.settings.wakeLockEnabled ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </span>
      </label>
    </div>

    <div class="settings-group">
      <div class="settings-group-title">Manage Subjects</div>
      <div class="subject-manage-list">
        ${state.subjects
          .map(
            (s) => `
          <div class="subject-manage-row">
            <span class="row" style="gap:8px;font-weight:600;font-size:0.88rem;">
              <span class="chip-dot" style="background:${escapeHtml(s.color)};width:10px;height:10px;"></span>
              ${escapeHtml(s.name)}
            </span>
            ${
              state.subjects.length > 1
                ? `<button type="button" class="icon-btn" style="width:32px;height:32px;color:#fca5a5;" data-del-subject="${escapeHtml(s.id)}" aria-label="Remove">${ICONS.trash}</button>`
                : `<span class="text-small">Default</span>`
            }
          </div>`
          )
          .join('')}
      </div>
      <div class="stack" style="gap:8px;margin-top:4px;">
        <div class="row">
          <input type="text" class="input flex-1" id="new-subject-name" placeholder="Add subject (e.g., Biology)" maxlength="28" style="min-height:40px;" />
          <button type="button" class="btn btn-study btn-sm" id="btn-add-subject" style="min-height:40px;">${ICONS.plus} Add</button>
        </div>
        <div class="color-swatches">
          ${SUBJECT_COLORS.map((c) => `<button type="button" class="swatch ${c === selectedNewColor ? 'selected' : ''}" data-color="${c}" style="background:${c};" aria-label="Color ${c}"></button>`).join('')}
        </div>
      </div>
    </div>

    <div class="settings-group">
      <div class="row-between">
        <div class="settings-group-title">Offline Backup (IndexedDB + JSON)</div>
        <span class="text-small">Last: ${formatRelativeDays(state.settings.lastBackupAt)}</span>
      </div>
      <p class="text-small">Exports all flashcards, diagram images, SM-2 intervals, session history, syllabus, exams, and points to a local JSON file.</p>
      <div class="recall-actions">
        <button type="button" class="btn btn-secondary" id="btn-backup-json">${ICONS.download} Backup JSON</button>
        <button type="button" class="btn btn-ghost" id="btn-restore-json">${ICONS.upload} Restore JSON</button>
      </div>
      <input type="file" id="restore-file-input" accept="application/json,.json" class="hidden" />
    </div>

    <div class="settings-group">
      <div class="settings-group-title">Danger Zone</div>
      <button type="button" class="btn btn-danger-outline" id="btn-reset-all">${ICONS.trash} Clear All Offline Data</button>
    </div>
  `;

  footerEl.innerHTML = `<button type="button" class="btn btn-study flex-1" id="btn-settings-done">Done</button>`;
  backdrop.classList.add('open');
  bodyEl.scrollTop = 0;

  const closeAndRefresh = () => {
    backdrop.classList.remove('open');
    if (onDataChanged) onDataChanged();
  };
  footerEl.querySelector('#btn-settings-done').addEventListener('click', closeAndRefresh);

  bodyEl.querySelector('#btn-install-pwa')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    bodyEl.querySelector('.install-banner')?.remove();
  });

  // Theme & Accent
  bodyEl.querySelector('#set-amoled').addEventListener('change', (e) => {
    state.settings.amoled = e.target.checked;
    applyVisualTheme();
    persist('settings');
  });
  bodyEl.querySelectorAll('[data-accent-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.accent = btn.dataset.accentId;
      applyVisualTheme();
      persist('all');
      bodyEl.querySelectorAll('[data-accent-id]').forEach((x) => x.classList.toggle('selected', x === btn));
    });
  });

  // Goals, Alerts, Screen
  bodyEl.querySelector('#set-daily-hours').addEventListener('change', (e) => {
    state.settings.dailyTargetMinutes = Math.round(Math.min(18, Math.max(0.5, parseFloat(e.target.value) || 6)) * 60);
    persist('all');
  });
  bodyEl.querySelector('#set-streak-min').addEventListener('change', (e) => {
    state.settings.streakMinMinutes = Math.min(240, Math.max(1, parseInt(e.target.value, 10) || 10));
    persist('analytics');
  });
  bodyEl.querySelector('#set-break-alert').addEventListener('change', (e) => {
    state.settings.breakAlertMinutes = Math.min(120, Math.max(3, parseInt(e.target.value, 10) || 15));
    persist('settings');
  });
  bodyEl.querySelector('#set-sound').addEventListener('change', (e) => {
    state.settings.soundEnabled = e.target.checked;
    persist('settings');
  });
  bodyEl.querySelector('#set-haptics').addEventListener('change', (e) => {
    state.settings.hapticsEnabled = e.target.checked;
    persist('settings');
  });
  bodyEl.querySelector('#set-wakelock').addEventListener('change', (e) => {
    state.settings.wakeLockEnabled = e.target.checked;
    persist('settings');
    refreshWakeLock();
  });

  // Subjects
  bodyEl.querySelectorAll('[data-color]').forEach((sw) => {
    sw.addEventListener('click', () => {
      selectedNewColor = sw.dataset.color;
      bodyEl.querySelectorAll('[data-color]').forEach((el) => el.classList.toggle('selected', el === sw));
    });
  });
  bodyEl.querySelector('#btn-add-subject').addEventListener('click', () => {
    const name = bodyEl.querySelector('#new-subject-name').value.trim();
    if (!name) return;
    if (state.subjects.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      return showToast('Subject already exists.', 'danger');
    }
    state.subjects.push({ id: uid('sub'), name, color: selectedNewColor });
    persist('all');
    showToast(`Added "${name}"`, 'success');
    openSettingsModal(onDataChanged);
  });
  bodyEl.querySelectorAll('[data-del-subject]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delSubject;
      const sub = state.subjects.find((s) => s.id === id);
      if (!sub || state.subjects.length <= 1) return;
      if (confirm(`Remove "${sub.name}"? Existing cards move to the first subject.`)) {
        state.subjects = state.subjects.filter((s) => s.id !== id);
        const fallback = state.subjects[0].id;
        if (state.activeSession.subjectId === id) state.activeSession.subjectId = fallback;
        state.cards.forEach((c) => { if (c.subjectId === id) c.subjectId = fallback; });
        persist('all');
        openSettingsModal(onDataChanged);
      }
    });
  });

  // JSON Backup (with timestamp + embedded compressed images!)
  bodyEl.querySelector('#btn-backup-json').addEventListener('click', async () => {
    state.settings.lastBackupAt = Date.now();
    persist('settings');
    const payload = await buildFullBackupPayload(getState());
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `focusprep-backup-${getDateKey()}.json`);
    showToast('Full JSON backup downloaded!', 'success');
    openSettingsModal(onDataChanged);
  });

  // JSON Restore
  const fileInput = bodyEl.querySelector('#restore-file-input');
  bodyEl.querySelector('#btn-restore-json').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { normalized, raw } = validateBackupJson(text);
      const shouldMerge = confirm(
        `Backup valid (${normalized.cards.length} cards, ${normalized.points.total} pts).\n\n` +
          'Click OK to MERGE with existing data.\nClick Cancel to REPLACE everything instead.'
      );
      if (shouldMerge) {
        await restoreEmbeddedMedia(raw);
        replaceState(mergeBackupData(getState(), normalized), 'all');
        showToast('Backup merged successfully!', 'success');
      } else if (confirm('Are you sure you want to REPLACE all current local data with this backup?')) {
        await restoreEmbeddedMedia(raw);
        replaceState(normalized, 'all');
        showToast('Backup restored successfully!', 'success');
      }
      openSettingsModal(onDataChanged);
    } catch (err) {
      showToast(err.message || 'Invalid backup file.', 'danger', 3400);
    } finally {
      fileInput.value = '';
    }
  });

  // Clear all
  bodyEl.querySelector('#btn-reset-all').addEventListener('click', async () => {
    if (confirm('Delete ALL study history, flashcards, diagrams, and points from this device?')) {
      if (confirm('Final confirmation: Export a JSON backup first if needed. Clear everything now?')) {
        await resetAllData();
        showToast('All local data cleared.', 'info');
        closeAndRefresh();
      }
    }
  });
}
