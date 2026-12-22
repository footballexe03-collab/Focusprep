/* FocusPrep Bootstrap v2 — Navigation, Keyboard Shortcuts, PWA Launch Shortcuts, IndexedDB & SW */

import { subscribe, getMistakeCount, applyVisualTheme, hydrateFromIndexedDb } from './state.js';
import { renderTimerTab, updateTimerTickUI, startOrPauseTimer, switchTimerMode, resetTimer, refreshWakeLock } from './timer.js';
import { renderCardsTab, setCardsSpecialFilter } from './cards.js';
import { renderAnalyticsTab } from './analytics.js';
import { renderQuickTestTab } from './quicktest.js';
import { openSettingsModal } from './settings.js';

let activeTab = 'timer';

const panels = {
  timer: () => document.getElementById('tab-timer'),
  cards: () => document.getElementById('tab-cards'),
  analytics: () => document.getElementById('tab-analytics'),
  test: () => document.getElementById('tab-test'),
};

function renderActiveTab(tab = activeTab) {
  const el = panels[tab]?.();
  if (!el) return;
  if (tab === 'timer') renderTimerTab(el);
  else if (tab === 'cards') renderCardsTab(el);
  else if (tab === 'analytics') renderAnalyticsTab(el);
  else if (tab === 'test') renderQuickTestTab(el);
}

function updateMistakeNavBadge() {
  const badge = document.getElementById('nav-mistake-badge');
  if (!badge) return;
  const count = getMistakeCount();
  badge.textContent = count > 99 ? '99+' : String(count);
  badge.classList.toggle('hidden', count === 0);
}

function switchTab(tab) {
  if (!panels[tab]) return;
  activeTab = tab;
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const isAct = btn.dataset.tab === tab;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });
  renderActiveTab(tab);
  updateTimerTickUI();
}

function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    if (document.getElementById('modal-backdrop')?.classList.contains('open')) return;

    if (activeTab === 'timer') {
      if (e.code === 'Space') {
        e.preventDefault();
        startOrPauseTimer();
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        switchTimerMode();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        resetTimer();
      }
    }
  });
}

function handlePwaLaunchAction() {
  const params = new URLSearchParams(window.location.search);
  const action = params.get('action');
  if (action === 'mistakes') {
    setCardsSpecialFilter('mistakes');
    switchTab('cards');
  } else if (action === 'due') {
    setCardsSpecialFilter('due');
    switchTab('cards');
  } else if (action === 'test') {
    switchTab('test');
  } else if (action === 'study') {
    switchTab('timer');
  }
}

function initModals() {
  const backdrop = document.getElementById('modal-backdrop');
  document.getElementById('modal-close-btn')?.addEventListener('click', () => backdrop.classList.remove('open'));
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.remove('open');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop.classList.contains('open')) backdrop.classList.remove('open');
  });
}

window.__focusprepHandleBack = () => {
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop?.classList.contains('open')) {
    backdrop.classList.remove('open');
    return true;
  }
  return false;
};

function registerServiceWorker() {
  if (window.Capacitor?.isNativePlatform?.() || window.FocusPrepNative) return;
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => console.log('FocusPrep SW registered:', reg.scope))
      .catch((err) => console.warn('FocusPrep SW registration failed:', err));
  });
}

function bootstrap() {
  applyVisualTheme();

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    openSettingsModal(() => {
      renderActiveTab(activeTab);
      updateTimerTickUI();
      updateMistakeNavBadge();
    });
  });

  document.getElementById('header-points-pill')?.addEventListener('click', () => switchTab('analytics'));

  subscribe((_, topic) => {
    if (topic === 'silent') return;
    updateMistakeNavBadge();
    if (topic === 'timer' || topic === 'all') {
      if (activeTab === 'timer') renderTimerTab(panels.timer());
      updateTimerTickUI();
    }
    if (topic === 'all' && activeTab !== 'timer') {
      renderActiveTab(activeTab);
    }
  });

  initModals();
  initKeyboardShortcuts();
  updateMistakeNavBadge();
  switchTab('timer');
  handlePwaLaunchAction();
  hydrateFromIndexedDb();

  setInterval(updateTimerTickUI, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateTimerTickUI();
      refreshWakeLock();
    }
  });

  registerServiceWorker();
}

bootstrap();
