/* FocusPrep Tab 4: Quick Test v2
   Features: Custom Duration (5/10/15/20/30/Custom) & Card Cap,
   Auto-Weighted Weak Cards, Answer Scratchpad, Strict Mode (No Pause + Per-Card Avg Time),
   Persisted Test History */

import { getState, persist, getSubjectById, getChaptersForSubject, getMistakeCount, applySm2Grade } from './state.js';
import {
  formatMS,
  formatReadableDate,
  getDateKey,
  pluralize,
  escapeHtml,
  renderClozeHtml,
  shuffleArray,
  playTone,
  vibrate,
  showToast,
  uid,
  ICONS,
} from './utils.js';

let containerEl = null;
let testInterval = null;

let testState = {
  phase: 'setup', // 'setup' | 'running' | 'summary'
  durationMinutes: 15,
  cardLimit: 0, // 0 = All
  poolScope: 'all',
  chapterScope: 'all',
  weightWeakCards: true,
  strictMode: false,
  showScratchpad: false,
  scratchText: '',
  remainingSeconds: 900,
  totalSeconds: 900,
  paused: false,
  deck: [],
  currentIndex: 0,
  isFlipped: false,
  masteredIds: [],
  reviewIds: [],
  cardStartedAt: null,
  cardDurations: [],
  timeExpired: false,
  poolLabel: 'All Saved Chapters',
};

function clearTestTimer() {
  if (testInterval) {
    clearInterval(testInterval);
    testInterval = null;
  }
}

function getSelectedPool() {
  const { cards } = getState();
  return cards.filter((c) => {
    if (testState.poolScope === 'mistakes') return c.status === 'review';
    if (testState.poolScope.startsWith('subject:')) {
      const subId = testState.poolScope.split(':')[1];
      if (c.subjectId !== subId) return false;
      if (testState.chapterScope !== 'all' && c.chapter !== testState.chapterScope) return false;
    }
    return true;
  });
}

function getPoolLabel() {
  if (testState.poolScope === 'mistakes') return 'Mistake Notebook';
  if (testState.poolScope.startsWith('subject:')) {
    const sub = getSubjectById(testState.poolScope.split(':')[1]);
    return testState.chapterScope !== 'all' ? `${sub.name} · ${testState.chapterScope}` : sub.name;
  }
  return 'All Chapters';
}

function buildDeck(pool) {
  let ordered;
  if (testState.weightWeakCards) {
    const weak = shuffleArray(pool.filter((c) => c.status === 'review' || (c.ease || 2.5) < 2.3));
    const fresh = shuffleArray(pool.filter((c) => c.status === 'new'));
    const strong = shuffleArray(pool.filter((c) => c.status === 'mastered' && (c.ease || 2.5) >= 2.3));
    ordered = [...weak, ...fresh, ...strong];
  } else {
    ordered = shuffleArray(pool);
  }
  return testState.cardLimit > 0 ? ordered.slice(0, testState.cardLimit) : ordered;
}

function startQuickTest(customDeck = null) {
  const pool = customDeck || getSelectedPool();
  if (pool.length === 0) {
    showToast('No flashcards found in this selection!', 'danger');
    return;
  }

  testState.phase = 'running';
  testState.deck = customDeck ? shuffleArray(customDeck) : buildDeck(pool);
  testState.poolLabel = customDeck ? 'Retry Missed Cards' : getPoolLabel();
  testState.currentIndex = 0;
  testState.isFlipped = false;
  testState.scratchText = '';
  testState.masteredIds = [];
  testState.reviewIds = [];
  testState.cardDurations = [];
  testState.cardStartedAt = Date.now();
  testState.totalSeconds = Math.max(1, testState.durationMinutes) * 60;
  testState.remainingSeconds = testState.totalSeconds;
  testState.paused = false;
  testState.timeExpired = false;

  clearTestTimer();
  testInterval = setInterval(() => {
    if (testState.phase !== 'running' || testState.paused) return;
    testState.remainingSeconds--;
    updateCountdownDisplay();
    if (testState.remainingSeconds <= 0) finishQuickTest(true);
  }, 1000);

  playTone('chime', getState().settings.soundEnabled);
  vibrate(25, getState().settings.hapticsEnabled);
  if (containerEl) renderQuickTestTab(containerEl);
}

function finishQuickTest(expired = false) {
  clearTestTimer();
  testState.phase = 'summary';
  testState.timeExpired = expired;

  const attempted = testState.masteredIds.length + testState.reviewIds.length;
  const accuracy = attempted > 0 ? Math.round((testState.masteredIds.length / attempted) * 100) : 0;
  const elapsedSeconds = Math.max(0, testState.totalSeconds - Math.max(0, testState.remainingSeconds));
  const avgSecPerCard = testState.cardDurations.length
    ? Math.round(testState.cardDurations.reduce((a, b) => a + b, 0) / testState.cardDurations.length)
    : attempted > 0
      ? Math.round(elapsedSeconds / attempted)
      : 0;

  // Persist result into history
  const state = getState();
  state.testHistory.unshift({
    id: uid('tst'),
    dateAt: Date.now(),
    poolLabel: testState.poolLabel,
    durationMin: testState.durationMinutes,
    strictMode: testState.strictMode,
    attempted,
    total: testState.deck.length,
    mastered: testState.masteredIds.length,
    review: testState.reviewIds.length,
    accuracy,
    elapsedSeconds,
    avgSecPerCard,
  });
  state.testHistory = state.testHistory.slice(0, 100);
  persist('analytics');

  playTone('finish', state.settings.soundEnabled);
  vibrate([30, 50, 30], state.settings.hapticsEnabled);
  if (containerEl) renderQuickTestTab(containerEl);
}

function answerCurrentCard(isMastered) {
  const card = testState.deck[testState.currentIndex];
  if (!card) return;

  if (testState.cardStartedAt) {
    testState.cardDurations.push(Math.max(1, Math.round((Date.now() - testState.cardStartedAt) / 1000)));
  }

  const state = getState();
  const real = state.cards.find((c) => c.id === card.id);
  if (real) {
    applySm2Grade(real, isMastered ? 'good' : 'again');
    persist('cards');
  }

  if (isMastered) testState.masteredIds.push(card.id);
  else testState.reviewIds.push(card.id);

  vibrate(isMastered ? 16 : [12, 20, 12], state.settings.hapticsEnabled);

  if (testState.currentIndex + 1 >= testState.deck.length) {
    finishQuickTest(false);
  } else {
    testState.currentIndex++;
    testState.isFlipped = false;
    testState.scratchText = '';
    testState.cardStartedAt = Date.now();
    renderQuickTestTab(containerEl);
  }
}

function updateCountdownDisplay() {
  if (!containerEl) return;
  const cd = containerEl.querySelector('#test-countdown');
  const bar = containerEl.querySelector('#test-timer-bar');
  if (cd) cd.textContent = formatMS(testState.remainingSeconds);
  if (bar) {
    bar.classList.toggle('warn', testState.remainingSeconds <= 120 && testState.remainingSeconds > 30);
    bar.classList.toggle('urgent', testState.remainingSeconds <= 30);
  }
}

export function renderQuickTestTab(el) {
  containerEl = el;
  if (testState.phase === 'running') renderRunningView();
  else if (testState.phase === 'summary') renderSummaryView();
  else renderSetupView();
}

function renderSetupView() {
  const state = getState();
  const mistakes = getMistakeCount();
  const subIdForChapters = testState.poolScope.startsWith('subject:') ? testState.poolScope.split(':')[1] : null;
  const chapters = subIdForChapters ? getChaptersForSubject(subIdForChapters) : [];
  if (testState.chapterScope !== 'all' && !chapters.includes(testState.chapterScope)) testState.chapterScope = 'all';

  const fullPoolCount = getSelectedPool().length;
  const effectiveCount = testState.cardLimit > 0 ? Math.min(testState.cardLimit, fullPoolCount) : fullPoolCount;
  const history = state.testHistory || [];

  containerEl.innerHTML = `
    <div>
      <h1 class="section-title">Quick Test Mode</h1>
      <p class="section-subtitle">Timed active-recall sprint with SM-2 updates</p>
    </div>

    <section class="surface-card stack" style="gap:10px;">
      <div class="row-between">
        <h2 class="section-title" style="font-size:0.92rem;">Duration</h2>
        <span class="text-small tabular">${testState.durationMinutes} min</span>
      </div>
      <div class="duration-grid-3">
        ${[5, 10, 15, 20, 30]
          .map(
            (m) => `<button type="button" class="duration-chip tabular ${testState.durationMinutes === m ? 'active' : ''}" data-duration="${m}">${m}m</button>`
          )
          .join('')}
        <input type="number" class="input tabular" id="custom-test-min" min="1" max="180" placeholder="Custom" value="${[5, 10, 15, 20, 30].includes(testState.durationMinutes) ? '' : testState.durationMinutes}" style="min-height:44px;text-align:center;font-weight:700;" />
      </div>
    </section>

    <section class="surface-card stack" style="gap:11px;">
      <label class="field">
        <span class="field-label">Select Flashcard Pool</span>
        <select class="select" id="test-pool-select">
          <option value="all" ${testState.poolScope === 'all' ? 'selected' : ''}>All Saved Chapters (${pluralize(state.cards.length, 'card')})</option>
          <option value="mistakes" ${testState.poolScope === 'mistakes' ? 'selected' : ''}>Mistake Notebook Only (${pluralize(mistakes, 'card')})</option>
          ${state.subjects
            .map((s) => {
              const cnt = state.cards.filter((c) => c.subjectId === s.id).length;
              const val = `subject:${s.id}`;
              return `<option value="${escapeHtml(val)}" ${testState.poolScope === val ? 'selected' : ''}>${escapeHtml(s.name)} (${pluralize(cnt, 'card')})</option>`;
            })
            .join('')}
        </select>
      </label>

      ${
        subIdForChapters && chapters.length > 0
          ? `<label class="field">
              <span class="field-label">Chapter Filter</span>
              <select class="select" id="test-chapter-select">
                <option value="all">All Chapters</option>
                ${chapters.map((ch) => `<option value="${escapeHtml(ch)}" ${testState.chapterScope === ch ? 'selected' : ''}>${escapeHtml(ch)}</option>`).join('')}
              </select>
            </label>`
          : ''
      }

      <div class="field">
        <span class="field-label">Card Count Limit</span>
        <div class="pomo-row">
          ${[
            { v: 5, l: '5' },
            { v: 10, l: '10' },
            { v: 20, l: '20' },
            { v: 0, l: 'All' },
          ]
            .map((o) => `<button type="button" class="pomo-pill ${testState.cardLimit === o.v ? 'active' : ''}" data-limit="${o.v}">${o.l}</button>`)
            .join('')}
        </div>
      </div>

      <label class="toggle-row" style="padding:2px 0;">
        <div>
          <div style="font-size:0.84rem;font-weight:600;">Prioritize Weak Cards</div>
          <div class="text-small">Put Mistake Notebook &amp; lower-ease cards first</div>
        </div>
        <span class="switch">
          <input type="checkbox" id="test-weight-weak" ${testState.weightWeakCards ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </span>
      </label>

      <label class="toggle-row" style="padding:2px 0;">
        <div>
          <div style="font-size:0.84rem;font-weight:600;">Strict Exam Mode</div>
          <div class="text-small">No pause button; tracks avg seconds per card</div>
        </div>
        <span class="switch">
          <input type="checkbox" id="test-strict-mode" ${testState.strictMode ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </span>
      </label>

      <label class="toggle-row" style="padding:2px 0;">
        <div>
          <div style="font-size:0.84rem;font-weight:600;">Answer Scratchpad</div>
          <div class="text-small">Type your rough answer before flipping</div>
        </div>
        <span class="switch">
          <input type="checkbox" id="test-scratch-toggle" ${testState.showScratchpad ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </span>
      </label>

      <div class="row-between" style="padding:9px 12px;border-radius:var(--radius-sm);background:var(--bg-input);border:1px solid var(--border-subtle);">
        <span class="text-muted">Cards in this test</span>
        <strong class="tabular" style="color:${effectiveCount > 0 ? 'var(--study-text)' : '#fca5a5'};">${pluralize(effectiveCount, 'card')}</strong>
      </div>
    </section>

    <button type="button" class="btn btn-study" style="min-height:52px;font-size:0.98rem;" id="btn-start-quick-test" ${effectiveCount === 0 ? 'disabled' : ''}>
      ${ICONS.bolt} Start ${testState.durationMinutes}-Min Quick Test
    </button>

    ${
      history.length > 0
        ? `
      <section class="surface-card stack" style="gap:8px;">
        <div class="row-between">
          <h2 class="section-title" style="font-size:0.92rem;">Past Test History</h2>
          <span class="text-small tabular">${pluralize(history.length, 'run')}</span>
        </div>
        <div class="stack" style="gap:6px;">
          ${history
            .slice(0, 6)
            .map(
              (h) => `
            <div class="list-row-card">
              <div style="min-width:0;">
                <div style="font-size:0.82rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(h.poolLabel)}${h.strictMode ? ' · Strict' : ''}</div>
                <div class="text-small">${formatReadableDate(getDateKey(new Date(h.dateAt)))} · ${h.attempted}/${h.total} cards · ${formatMS(h.elapsedSeconds)}${h.avgSecPerCard ? ` · ${h.avgSecPerCard}s/card` : ''}</div>
              </div>
              <span class="exam-days-pill tabular" style="background:${h.accuracy >= 70 ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)'};color:${h.accuracy >= 70 ? '#6ee7b7' : '#fca5a5'};">${h.accuracy}%</span>
            </div>`
            )
            .join('')}
        </div>
      </section>`
        : ''
    }
  `;

  containerEl.querySelectorAll('[data-duration]').forEach((btn) => {
    btn.addEventListener('click', () => {
      testState.durationMinutes = Number(btn.dataset.duration);
      renderSetupView();
    });
  });

  containerEl.querySelector('#custom-test-min').addEventListener('change', (e) => {
    const v = parseInt(e.target.value, 10);
    if (v >= 1 && v <= 180) {
      testState.durationMinutes = v;
      renderSetupView();
    }
  });

  containerEl.querySelectorAll('[data-limit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      testState.cardLimit = Number(btn.dataset.limit);
      renderSetupView();
    });
  });

  containerEl.querySelector('#test-pool-select').addEventListener('change', (e) => {
    testState.poolScope = e.target.value;
    testState.chapterScope = 'all';
    renderSetupView();
  });

  containerEl.querySelector('#test-chapter-select')?.addEventListener('change', (e) => {
    testState.chapterScope = e.target.value;
    renderSetupView();
  });

  containerEl.querySelector('#test-weight-weak').addEventListener('change', (e) => {
    testState.weightWeakCards = e.target.checked;
  });
  containerEl.querySelector('#test-strict-mode').addEventListener('change', (e) => {
    testState.strictMode = e.target.checked;
  });
  containerEl.querySelector('#test-scratch-toggle').addEventListener('change', (e) => {
    testState.showScratchpad = e.target.checked;
  });
  containerEl.querySelector('#btn-start-quick-test').addEventListener('click', () => startQuickTest());
}

function renderRunningView() {
  const card = testState.deck[testState.currentIndex];
  const sub = getSubjectById(card.subjectId);
  const pct = Math.round((testState.currentIndex / Math.max(1, testState.deck.length)) * 100);

  containerEl.innerHTML = `
    <div class="test-timer-bar ${testState.remainingSeconds <= 30 ? 'urgent' : testState.remainingSeconds <= 120 ? 'warn' : ''}" id="test-timer-bar">
      <div>
        <div class="text-small">${testState.strictMode ? 'Strict Mode · Time Left' : 'Time Remaining'}</div>
        <div class="test-countdown tabular" id="test-countdown">${formatMS(testState.remainingSeconds)}</div>
      </div>
      <div class="row" style="gap:6px;">
        ${!testState.strictMode ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-test-pause">${testState.paused ? `${ICONS.play} Resume` : `${ICONS.pause} Pause`}</button>` : ''}
        <button type="button" class="btn btn-danger-outline btn-sm" id="btn-test-end">Finish</button>
      </div>
    </div>

    <div class="stack" style="gap:6px;">
      <div class="row-between text-small">
        <span>Question <strong class="tabular">${testState.currentIndex + 1}</strong> / ${testState.deck.length}</span>
        <span class="tabular">✓ ${testState.masteredIds.length} · ↺ ${testState.reviewIds.length}</span>
      </div>
      <div class="progress-track" style="height:6px;"><div class="progress-fill" style="width:${pct}%"></div></div>
    </div>

    <div class="deck-stage">
      <div class="swipe-wrap" style="height:282px;">
        <div class="flip-card ${testState.isFlipped ? 'flipped' : ''}" id="test-flip-card" role="button" tabindex="0" aria-label="Tap to flip question">
          <div class="flip-face flip-front">
            <div class="card-meta-row">
              <span class="card-type-pill ${escapeHtml(card.type)}">${escapeHtml(card.type)}</span>
              <span class="text-small"><span style="color:${escapeHtml(sub.color)}">●</span> ${escapeHtml(sub.name)} · ${escapeHtml(card.chapter)}</span>
            </div>
            <div class="card-content">
              <div class="card-front-text">${renderClozeHtml(card.front, false)}</div>
            </div>
            <div class="card-footer-hint"><span>Tap card to check answer</span><span>${testState.strictMode ? 'Strict' : 'Active'}</span></div>
          </div>

          <div class="flip-face flip-back">
            <div class="card-meta-row">
              <span class="card-type-pill ${escapeHtml(card.type)}">Answer</span>
              <span class="text-small">${escapeHtml(card.chapter)}</span>
            </div>
            <div class="card-content">
              <div class="card-back-text">${escapeHtml(card.back)}</div>
            </div>
            <div class="card-footer-hint"><span>Mark recall below</span><span>${escapeHtml(card.chapter)}</span></div>
          </div>
        </div>
      </div>
    </div>

    ${
      testState.showScratchpad
        ? `<textarea class="scratchpad" id="test-scratchpad" placeholder="Rough recall answer / formula scratchpad before flipping...">${escapeHtml(testState.scratchText)}</textarea>`
        : ''
    }

    <div class="recall-actions">
      <button type="button" class="btn btn-danger-outline" id="btn-test-review">${ICONS.rotate} Phir se padhna hai</button>
      <button type="button" class="btn btn-success-outline" id="btn-test-mastered">${ICONS.check} Yaad hai</button>
    </div>
  `;

  containerEl.querySelector('#test-scratchpad')?.addEventListener('input', (e) => {
    testState.scratchText = e.target.value;
  });

  const flipEl = containerEl.querySelector('#test-flip-card');
  flipEl.addEventListener('click', () => {
    testState.isFlipped = !testState.isFlipped;
    flipEl.classList.toggle('flipped', testState.isFlipped);
  });

  containerEl.querySelector('#btn-test-pause')?.addEventListener('click', () => {
    testState.paused = !testState.paused;
    renderRunningView();
  });
  containerEl.querySelector('#btn-test-end').addEventListener('click', () => finishQuickTest(false));
  containerEl.querySelector('#btn-test-mastered').addEventListener('click', () => answerCurrentCard(true));
  containerEl.querySelector('#btn-test-review').addEventListener('click', () => answerCurrentCard(false));
}

function renderSummaryView() {
  const attempted = testState.masteredIds.length + testState.reviewIds.length;
  const accuracy = attempted > 0 ? Math.round((testState.masteredIds.length / attempted) * 100) : 0;
  const elapsed = Math.max(0, testState.totalSeconds - Math.max(0, testState.remainingSeconds));
  const avgSec = testState.cardDurations.length
    ? Math.round(testState.cardDurations.reduce((a, b) => a + b, 0) / testState.cardDurations.length)
    : 0;
  const reviewCards = getState().cards.filter((c) => testState.reviewIds.includes(c.id));

  containerEl.innerHTML = `
    <section class="surface-card test-summary-card">
      <div class="mode-badge">${testState.timeExpired ? "Time's Up!" : 'Quick Test Complete'}</div>
      <div class="score-circle tabular">${accuracy}%</div>
      <div>
        <h2 class="section-title" style="font-size:1.25rem;">Recall Score</h2>
        <p class="text-muted">${formatMS(elapsed)} · ${attempted} of ${testState.deck.length} attempted${avgSec ? ` · avg ${avgSec}s/card` : ''}</p>
      </div>

      <div class="stat-strip" style="width:100%;">
        <div class="stat-mini">
          <span class="stat-mini-label">Yaad Hai</span>
          <span class="stat-mini-value study tabular">${testState.masteredIds.length}</span>
        </div>
        <div class="stat-mini">
          <span class="stat-mini-label">Needs Review</span>
          <span class="stat-mini-value break tabular">${testState.reviewIds.length}</span>
        </div>
        <div class="stat-mini">
          <span class="stat-mini-label">Avg / Card</span>
          <span class="stat-mini-value tabular">${avgSec ? `${avgSec}s` : '—'}</span>
        </div>
      </div>

      <div class="stack" style="width:100%;gap:8px;">
        ${reviewCards.length > 0 ? `<button type="button" class="btn btn-danger-outline" id="btn-retry-mistakes">${ICONS.rotate} Retry ${reviewCards.length} Missed Cards</button>` : ''}
        <button type="button" class="btn btn-study" id="btn-back-test-setup">Start Another Test</button>
      </div>
    </section>
  `;

  containerEl.querySelector('#btn-retry-mistakes')?.addEventListener('click', () => startQuickTest(reviewCards));
  containerEl.querySelector('#btn-back-test-setup').addEventListener('click', () => {
    testState.phase = 'setup';
    renderSetupView();
  });
}
