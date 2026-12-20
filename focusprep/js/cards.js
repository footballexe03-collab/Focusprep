/* FocusPrep Tab 2: Revision Cards v2
   Features: SM-2 Light Spaced Repetition (Due Today + Again/Hard/Good/Easy),
   Math Symbol Toolbar, Hint & {{Cloze}} Masking, Compressed Diagram Image Attachment (IndexedDB),
   Bulk CSV/TSV Import & Export, Tags & Bookmarks, Chapter Mastery %, Shuffle, Undo Swipe */

import {
  getState,
  persist,
  getSubjectById,
  getChaptersForSubject,
  getChapterMasteryList,
  getMistakeCount,
  getDueCardsCount,
  isCardDue,
  getAllCardTags,
  applySm2Grade,
  previewSm2Label,
} from './state.js';
import { idbPutMedia, idbGetMedia, idbDeleteMedia, compressImageFile } from './db.js';
import {
  escapeHtml,
  renderClozeHtml,
  uid,
  shuffleArray,
  showToast,
  vibrate,
  downloadBlob,
  csvEscape,
  parseCsvOrTsv,
  MATH_SYMBOLS,
  CARD_TAGS,
  ICONS,
} from './utils.js';

let containerEl = null;
let lastActionUndo = null; // { cardId, snapshot }
let shuffledOrderIds = null;
let showMasteryPanel = false;

let uiState = {
  viewMode: 'deck', // 'deck' | 'list'
  subjectFilter: 'all',
  chapterFilter: 'all',
  tagFilter: 'all',
  specialFilter: 'all', // 'all' | 'due' | 'mistakes' | 'bookmarked'
  searchQuery: '',
  deckIndex: 0,
  isFlipped: false,
  showHint: false,
};

export function setCardsSpecialFilter(mode) {
  uiState.specialFilter = mode;
  uiState.deckIndex = 0;
  uiState.isFlipped = false;
  uiState.showHint = false;
}

function getFilteredCards() {
  const { cards } = getState();
  const q = uiState.searchQuery.trim().toLowerCase();
  const now = Date.now();
  let list = cards.filter((c) => {
    if (uiState.subjectFilter !== 'all' && c.subjectId !== uiState.subjectFilter) return false;
    if (uiState.chapterFilter !== 'all' && c.chapter !== uiState.chapterFilter) return false;
    if (uiState.tagFilter !== 'all' && !(c.tags || []).includes(uiState.tagFilter)) return false;
    if (uiState.specialFilter === 'mistakes' && c.status !== 'review') return false;
    if (uiState.specialFilter === 'due' && !isCardDue(c, now)) return false;
    if (uiState.specialFilter === 'bookmarked' && !c.bookmarked) return false;
    if (q) {
      const hay = `${c.front} ${c.back} ${c.chapter} ${c.type} ${c.hint || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (shuffledOrderIds) {
    const rank = new Map(shuffledOrderIds.map((id, i) => [id, i]));
    list.sort((a, b) => (rank.has(a.id) ? rank.get(a.id) : 99999) - (rank.has(b.id) ? rank.get(b.id) : 99999));
  } else {
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  return list;
}

function getStatusLabel(status) {
  if (status === 'mastered') return { cls: 'mastered', text: 'Yaad hai' };
  if (status === 'review') return { cls: 'review', text: 'Needs Review' };
  return { cls: 'new', text: 'New' };
}

function gradeCard(cardId, grade) {
  const state = getState();
  const card = state.cards.find((c) => c.id === cardId);
  if (!card) return;

  lastActionUndo = { cardId: card.id, snapshot: structuredClone(card) };
  applySm2Grade(card, grade);
  persist('cards');

  const isReview = grade === 'again';
  vibrate(isReview ? [15, 25, 15] : 18, state.settings.hapticsEnabled);

  const label =
    grade === 'again'
      ? 'Added to Mistake Notebook (10m)'
      : grade === 'hard'
        ? `Scheduled Hard (${card.intervalDays}d)`
        : grade === 'good'
          ? `Yaad hai! Next in ${card.intervalDays}d`
          : `Easy! Next in ${card.intervalDays}d`;

  showToast(label, isReview ? 'danger' : 'success', 3400, {
    label: 'Undo',
    onClick: () => undoLastGrade(),
  });
}

function undoLastGrade() {
  if (!lastActionUndo) return;
  const { cardId, snapshot } = lastActionUndo;
  lastActionUndo = null;
  const state = getState();
  const idx = state.cards.findIndex((c) => c.id === cardId);
  if (idx !== -1) {
    state.cards[idx] = snapshot;
    persist('cards');
    showToast('Last card rating undone.', 'info', 1800);
    if (containerEl) renderCardsTab(containerEl);
  }
}

async function hydrateCardImage(imgEl, imageId) {
  if (!imgEl || !imageId) return;
  const dataUrl = await idbGetMedia(imageId);
  if (dataUrl) {
    imgEl.src = dataUrl;
    imgEl.classList.remove('hidden');
  }
}

function exportDeckCsv() {
  const state = getState();
  const headers = ['Subject', 'Chapter', 'Type', 'Front', 'Back', 'Hint', 'Tags', 'Status'];
  const rows = [headers.join(',')];
  for (const c of state.cards) {
    const sub = getSubjectById(c.subjectId);
    rows.push(
      [
        sub.name,
        c.chapter,
        c.type,
        c.front,
        c.back,
        c.hint || '',
        (c.tags || []).join(';'),
        c.status,
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  downloadBlob(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), 'FocusPrep-Flashcards.csv');
  showToast(`Exported ${state.cards.length} cards to CSV!`, 'success');
}

function openCsvImportModal() {
  const state = getState();
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');

  titleEl.textContent = 'Bulk Import CSV / TSV';
  bodyEl.innerHTML = `
    <div class="stack">
      <p class="text-small">Upload a CSV/TSV file or paste rows below. Format: <code>Subject, Chapter, Type, Front, Back, Hint, Tags</code> (minimum Front &amp; Back columns; header row optional).</p>
      <div class="row">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-csv-pick">${ICONS.upload} Pick CSV/TSV File</button>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-csv-export">${ICONS.download} Export Current CSV</button>
        <input type="file" id="csv-file-input" accept=".csv,.tsv,text/csv,text/tab-separated-values,text/plain" class="hidden" />
      </div>
      <textarea class="textarea" id="csv-paste-input" style="min-height:130px;font-family:var(--font-mono);font-size:0.76rem;" placeholder="Physics, Ray Optics, formula, Snell's Law?, n₁ sin(i) = n₂ sin(r), Ratio of sines, PYQ;Formula"></textarea>
    </div>
  `;
  footerEl.innerHTML = `
    <button type="button" class="btn btn-secondary flex-1" id="btn-csv-cancel">Cancel</button>
    <button type="button" class="btn btn-study flex-1" id="btn-csv-import-go">Import Cards</button>
  `;
  backdrop.classList.add('open');

  const fileInput = bodyEl.querySelector('#csv-file-input');
  bodyEl.querySelector('#btn-csv-pick').addEventListener('click', () => fileInput.click());
  bodyEl.querySelector('#btn-csv-export').addEventListener('click', exportDeckCsv);
  fileInput.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    bodyEl.querySelector('#csv-paste-input').value = await f.text();
  });

  footerEl.querySelector('#btn-csv-cancel').addEventListener('click', () => backdrop.classList.remove('open'));
  footerEl.querySelector('#btn-csv-import-go').addEventListener('click', () => {
    const text = bodyEl.querySelector('#csv-paste-input').value.trim();
    const rows = parseCsvOrTsv(text);
    if (rows.length === 0) {
      showToast('Paste or select CSV/TSV rows first.', 'danger');
      return;
    }

    let added = 0;
    const now = Date.now();
    for (let i = 0; i < rows.length; i++) {
      const cols = rows[i];
      if (i === 0 && /^(subject|front|question)$/i.test(cols[0])) continue;

      let subjectName = '', chapter = 'General', type = 'note', front = '', back = '', hint = '', tagsRaw = '';
      if (cols.length >= 5) {
        [subjectName, chapter, type, front, back, hint = '', tagsRaw = ''] = cols;
      } else if (cols.length >= 2) {
        [front, back] = cols;
      } else {
        continue;
      }
      if (!front || !back) continue;

      let sub = state.subjects.find((s) => s.name.toLowerCase() === String(subjectName).toLowerCase());
      if (!sub) sub = state.subjects[0];

      const validType = ['formula', 'definition', 'mnemonic', 'note'].includes(String(type).toLowerCase())
        ? String(type).toLowerCase()
        : 'note';

      state.cards.unshift({
        id: uid('card'),
        subjectId: sub.id,
        chapter: chapter || 'General',
        type: validType,
        front,
        back,
        hint,
        tags: tagsRaw ? tagsRaw.split(/[;|]/).map((t) => t.trim()).filter(Boolean) : [],
        bookmarked: false,
        imageId: null,
        status: 'new',
        reviewCount: 0,
        intervalDays: 0,
        ease: 2.5,
        nextReviewAt: now,
        updatedAt: now,
      });
      added++;
    }

    if (added === 0) {
      showToast('No valid card rows found.', 'danger');
      return;
    }
    persist('cards');
    backdrop.classList.remove('open');
    showToast(`Imported ${added} flashcards!`, 'success');
    if (containerEl) renderCardsTab(containerEl);
  });
}

export function renderCardsTab(el) {
  containerEl = el;
  const state = getState();
  const mistakes = getMistakeCount();
  const dueCount = getDueCardsCount();
  const chapters = getChaptersForSubject(uiState.subjectFilter);
  const allTags = getAllCardTags();
  const masteryList = getChapterMasteryList(uiState.subjectFilter);

  if (uiState.chapterFilter !== 'all' && !chapters.includes(uiState.chapterFilter)) {
    uiState.chapterFilter = 'all';
  }
  if (uiState.tagFilter !== 'all' && !allTags.includes(uiState.tagFilter)) {
    uiState.tagFilter = 'all';
  }

  const filtered = getFilteredCards();
  if (uiState.deckIndex >= filtered.length) {
    uiState.deckIndex = Math.max(0, filtered.length - 1);
  }

  containerEl.innerHTML = `
    <div class="cards-toolbar">
      <div>
        <h1 class="section-title">Revision Cards</h1>
        <p class="section-subtitle">${state.cards.length} saved · ${dueCount} due · ${mistakes} review</p>
      </div>
      <div class="row" style="gap:6px;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-csv-modal" title="Bulk CSV Import / Export">${ICONS.upload}</button>
        <div class="view-switch" role="tablist" aria-label="View mode">
          <button type="button" data-view="deck" class="${uiState.viewMode === 'deck' ? 'active' : ''}">Deck</button>
          <button type="button" data-view="list" class="${uiState.viewMode === 'list' ? 'active' : ''}">List</button>
        </div>
        <button type="button" class="btn btn-study btn-sm" id="btn-add-card">${ICONS.plus} Add</button>
      </div>
    </div>

    <div class="chip-row">
      <button type="button" class="chip ${uiState.specialFilter === 'due' ? 'active' : ''}" data-special="due">
        ${ICONS.clock} Due Today
        <span class="chip-count tabular">${dueCount}</span>
      </button>
      <button type="button" class="chip ${uiState.specialFilter === 'mistakes' ? 'active-danger' : ''}" data-special="mistakes">
        ${ICONS.alert} Mistake Notebook
        <span class="chip-count tabular">${mistakes}</span>
      </button>
      <button type="button" class="chip ${uiState.specialFilter === 'bookmarked' ? 'active-blue' : ''}" data-special="bookmarked">
        ${ICONS.starOutline} Starred
      </button>
      <button type="button" class="chip ${uiState.subjectFilter === 'all' && uiState.specialFilter === 'all' ? 'active' : ''}" data-sub-filter="all">
        All
      </button>
      ${state.subjects
        .map(
          (sub) => `
        <button type="button" class="chip ${uiState.subjectFilter === sub.id ? 'active-blue' : ''}" data-sub-filter="${escapeHtml(sub.id)}">
          <span class="chip-dot" style="background:${escapeHtml(sub.color)}"></span>
          ${escapeHtml(sub.name)}
        </button>`
        )
        .join('')}
    </div>

    <div class="filter-grid">
      <select class="select" id="cards-chapter-select" aria-label="Filter by chapter">
        <option value="all">All Chapters (${chapters.length})</option>
        ${chapters.map((ch) => `<option value="${escapeHtml(ch)}" ${uiState.chapterFilter === ch ? 'selected' : ''}>${escapeHtml(ch)}</option>`).join('')}
      </select>
      <div class="search-wrap">
        ${ICONS.search}
        <input type="search" class="input" id="cards-search-input" placeholder="Search cards, tags..." value="${escapeHtml(uiState.searchQuery)}" />
      </div>
    </div>

    ${
      allTags.length > 0
        ? `<div class="chip-row">
            <button type="button" class="tag-toggle-chip ${uiState.tagFilter === 'all' ? 'selected' : ''}" data-tag-filter="all">All Tags</button>
            ${allTags.map((t) => `<button type="button" class="tag-toggle-chip ${uiState.tagFilter === t ? 'selected' : ''}" data-tag-filter="${escapeHtml(t)}">#${escapeHtml(t)}</button>`).join('')}
          </div>`
        : ''
    }

    <!-- Collapsible Chapter Mastery Progress -->
    <div class="surface-card stack" style="padding:10px 13px;gap:8px;">
      <button type="button" class="collapsible-head" id="btn-toggle-mastery">
        <span style="font-size:0.82rem;font-weight:700;">Chapter Mastery Progress</span>
        <span class="text-small">${showMasteryPanel ? 'Hide' : `${masteryList.length} chapters`}</span>
      </button>
      ${
        showMasteryPanel && masteryList.length > 0
          ? `<div class="stack" style="gap:8px;padding-top:4px;border-top:1px solid var(--border-subtle);">
              ${masteryList
                .map((m) => {
                  const pct = Math.round((m.mastered / Math.max(1, m.total)) * 100);
                  const sub = getSubjectById(m.subjectId);
                  return `
                  <div class="breakdown-item">
                    <div class="breakdown-meta" style="font-size:0.78rem;">
                      <span><span style="color:${escapeHtml(sub.color)}">●</span> ${escapeHtml(m.chapter)}</span>
                      <span class="tabular text-muted">${m.mastered}/${m.total} (${pct}%)</span>
                    </div>
                    <div class="progress-track" style="height:6px;">
                      <div class="progress-fill" style="width:${pct}%;background:${escapeHtml(sub.color)};"></div>
                    </div>
                  </div>`;
                })
                .join('')}
            </div>`
          : ''
      }
    </div>

    <div id="cards-content-area"></div>
  `;

  // Bind controls
  containerEl.querySelector('#btn-add-card').addEventListener('click', () => openCardModal(null));
  containerEl.querySelector('#btn-csv-modal').addEventListener('click', openCsvImportModal);
  containerEl.querySelector('#btn-toggle-mastery').addEventListener('click', () => {
    showMasteryPanel = !showMasteryPanel;
    renderCardsTab(containerEl);
  });

  containerEl.querySelectorAll('[data-special]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.special;
      uiState.specialFilter = uiState.specialFilter === m ? 'all' : m;
      uiState.deckIndex = 0;
      uiState.isFlipped = false;
      uiState.showHint = false;
      renderCardsTab(containerEl);
    });
  });

  containerEl.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.viewMode = btn.dataset.view;
      uiState.isFlipped = false;
      renderCardsTab(containerEl);
    });
  });

  containerEl.querySelectorAll('[data-sub-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.subjectFilter = btn.dataset.subFilter;
      if (btn.dataset.subFilter === 'all') uiState.specialFilter = 'all';
      uiState.chapterFilter = 'all';
      uiState.deckIndex = 0;
      uiState.isFlipped = false;
      uiState.showHint = false;
      renderCardsTab(containerEl);
    });
  });

  containerEl.querySelectorAll('[data-tag-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.tagFilter = btn.dataset.tagFilter;
      uiState.deckIndex = 0;
      uiState.isFlipped = false;
      renderCardsTab(containerEl);
    });
  });

  containerEl.querySelector('#cards-chapter-select').addEventListener('change', (e) => {
    uiState.chapterFilter = e.target.value;
    uiState.deckIndex = 0;
    uiState.isFlipped = false;
    renderCardsTab(containerEl);
  });

  containerEl.querySelector('#cards-search-input').addEventListener('input', (e) => {
    uiState.searchQuery = e.target.value;
    uiState.deckIndex = 0;
    uiState.isFlipped = false;
    renderCardsBody(getFilteredCards());
  });

  renderCardsBody(filtered);
}

function renderCardsBody(filtered) {
  const area = containerEl.querySelector('#cards-content-area');
  if (!area) return;

  if (filtered.length === 0) {
    area.innerHTML = `
      <div class="empty-state">
        ${uiState.specialFilter === 'mistakes' ? ICONS.check : ICONS.cards}
        <h3 style="font-size:1rem;">${
          uiState.specialFilter === 'mistakes'
            ? 'Mistake Notebook is clear!'
            : uiState.specialFilter === 'due'
              ? 'All caught up for today!'
              : 'No flashcards found'
        }</h3>
        <p class="text-muted">${
          uiState.specialFilter === 'mistakes'
            ? 'Koi card "Needs Review" mark nahi hai.'
            : 'Filter reset karein ya naya custom card add karein.'
        }</p>
        <div class="row">
          ${uiState.specialFilter !== 'all' || uiState.tagFilter !== 'all' ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-empty-clear">Show All</button>` : ''}
          <button type="button" class="btn btn-study btn-sm" id="btn-empty-add">${ICONS.plus} Add Card</button>
        </div>
      </div>
    `;
    area.querySelector('#btn-empty-clear')?.addEventListener('click', () => {
      uiState.specialFilter = 'all';
      uiState.tagFilter = 'all';
      uiState.subjectFilter = 'all';
      renderCardsTab(containerEl);
    });
    area.querySelector('#btn-empty-add')?.addEventListener('click', () => openCardModal(null));
    return;
  }

  if (uiState.viewMode === 'deck') {
    const card = filtered[uiState.deckIndex];
    const sub = getSubjectById(card.subjectId);
    const st = getStatusLabel(card.status);

    area.innerHTML = `
      <div class="stack" style="gap:10px;">
        <div class="deck-nav-row">
          <span class="tabular">Card <strong>${uiState.deckIndex + 1}</strong> of ${filtered.length}</span>
          <div class="row" style="gap:5px;">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-deck-shuffle" title="Shuffle deck">${ICONS.shuffle}</button>
            ${lastActionUndo ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-deck-undo" title="Undo last swipe">${ICONS.undo}</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" id="btn-card-edit" title="Edit card">${ICONS.edit}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-card-prev" ${uiState.deckIndex === 0 ? 'disabled' : ''} aria-label="Previous">${ICONS.chevronLeft}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-card-next" ${uiState.deckIndex >= filtered.length - 1 ? 'disabled' : ''} aria-label="Next">${ICONS.chevronRight}</button>
          </div>
        </div>

        <div class="deck-stage">
          <div class="swipe-wrap" id="deck-swipe-wrap">
            <span class="swipe-stamp right" id="stamp-right">Yaad hai</span>
            <span class="swipe-stamp left" id="stamp-left">Phir se</span>

            <div class="flip-card ${uiState.isFlipped ? 'flipped' : ''}" id="active-flip-card" role="button" tabindex="0" aria-label="Tap to flip flashcard">
              <div class="flip-face flip-front">
                <div class="card-meta-row">
                  <div class="row" style="gap:6px;min-width:0;">
                    <span class="card-type-pill ${escapeHtml(card.type)}">${escapeHtml(card.type)}</span>
                    <span class="text-small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                      <span style="color:${escapeHtml(sub.color)}">●</span> ${escapeHtml(sub.name)} · ${escapeHtml(card.chapter)}
                    </span>
                  </div>
                  <div class="row" style="gap:4px;flex-shrink:0;">
                    <button type="button" class="bookmark-btn ${card.bookmarked ? 'active' : ''}" id="btn-card-bookmark" aria-label="Toggle bookmark">
                      ${card.bookmarked ? ICONS.star : ICONS.starOutline}
                    </button>
                    <span class="card-status-dot ${st.cls}">${st.text}</span>
                  </div>
                </div>

                <div class="card-content">
                  <div class="card-front-text">${renderClozeHtml(card.front, false)}</div>
                  ${card.imageId ? `<img class="card-diagram-img hidden" id="deck-front-img" alt="Card diagram" />` : ''}
                  ${
                    card.hint
                      ? uiState.showHint
                        ? `<div class="hint-box">${ICONS.lightbulb} ${escapeHtml(card.hint)}</div>`
                        : `<button type="button" class="hint-box" id="btn-show-hint">${ICONS.lightbulb} Show Hint</button>`
                      : ''
                  }
                  ${
                    (card.tags || []).length > 0
                      ? `<div class="card-tag-row">${card.tags.map((t) => `<span class="mini-tag">#${escapeHtml(t)}</span>`).join('')}</div>`
                      : ''
                  }
                </div>

                <div class="card-footer-hint">
                  <span>Tap to reveal</span>
                  <span>Swipe ← Review · Mastered →</span>
                </div>
              </div>

              <div class="flip-face flip-back">
                <div class="card-meta-row">
                  <span class="card-type-pill ${escapeHtml(card.type)}">Answer · ${escapeHtml(card.type)}</span>
                  <span class="card-status-dot ${st.cls}">${st.text}</span>
                </div>

                <div class="card-content">
                  ${card.front.includes('{{') ? `<div class="text-small" style="margin-bottom:2px;">${renderClozeHtml(card.front, true)}</div>` : ''}
                  <div class="card-back-text">${escapeHtml(card.back)}</div>
                  ${card.imageId ? `<img class="card-diagram-img hidden" id="deck-back-img" alt="Card diagram" />` : ''}
                </div>

                <div class="card-footer-hint">
                  <span>Rate recall below (SM-2)</span>
                  <span>${escapeHtml(card.chapter)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- SM-2 Spaced Repetition Rating Bar -->
        <div class="sm2-grid" role="group" aria-label="Spaced repetition rating">
          <button type="button" class="sm2-btn again" data-grade="again">
            <span>Phir se</span>
            <span class="sm2-int">${previewSm2Label(card, 'again')}</span>
          </button>
          <button type="button" class="sm2-btn hard" data-grade="hard">
            <span>Hard</span>
            <span class="sm2-int">${previewSm2Label(card, 'hard')}</span>
          </button>
          <button type="button" class="sm2-btn good" data-grade="good">
            <span>Yaad hai</span>
            <span class="sm2-int">${previewSm2Label(card, 'good')}</span>
          </button>
          <button type="button" class="sm2-btn easy" data-grade="easy">
            <span>Easy</span>
            <span class="sm2-int">${previewSm2Label(card, 'easy')}</span>
          </button>
        </div>
      </div>
    `;

    // Hydrate diagram image from IndexedDB if attached
    if (card.imageId) {
      hydrateCardImage(area.querySelector('#deck-front-img'), card.imageId);
      hydrateCardImage(area.querySelector('#deck-back-img'), card.imageId);
    }

    const flipCard = area.querySelector('#active-flip-card');
    const swipeWrap = area.querySelector('#deck-swipe-wrap');
    const stampR = area.querySelector('#stamp-right');
    const stampL = area.querySelector('#stamp-left');

    const handleGrade = (grade, dir = 1) => {
      swipeWrap.style.transform = `translateX(${dir * 120}%) rotate(${dir * 10}deg)`;
      swipeWrap.style.opacity = '0';
      setTimeout(() => {
        gradeCard(card.id, grade);
        uiState.isFlipped = false;
        uiState.showHint = false;
        const nextList = getFilteredCards();
        if (nextList.length > 0) {
          uiState.deckIndex =
            (uiState.specialFilter === 'mistakes' || uiState.specialFilter === 'due') && grade !== 'again'
              ? Math.min(uiState.deckIndex, nextList.length - 1)
              : (uiState.deckIndex + 1) % nextList.length;
        } else {
          uiState.deckIndex = 0;
        }
        renderCardsTab(containerEl);
      }, 180);
    };

    // Swipe + Tap gestures
    let startX = 0, startY = 0, dx = 0, isDragging = false, moved = false;
    swipeWrap.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      isDragging = true;
      moved = false;
      swipeWrap.classList.add('dragging');
    });
    swipeWrap.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const curDx = e.clientX - startX;
      const curDy = e.clientY - startY;
      if (!moved && Math.abs(curDy) > Math.abs(curDx) && Math.abs(curDy) > 10) {
        isDragging = false;
        swipeWrap.classList.remove('dragging');
        return;
      }
      if (Math.abs(curDx) > 8) moved = true;
      dx = curDx;
      swipeWrap.style.transform = `translateX(${dx}px) rotate(${dx * 0.04}deg)`;
      const strength = Math.min(1, Math.abs(dx) / 95);
      stampR.style.opacity = dx > 12 ? String(strength) : '0';
      stampL.style.opacity = dx < -12 ? String(strength) : '0';
    });
    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      swipeWrap.classList.remove('dragging');
      stampR.style.opacity = '0';
      stampL.style.opacity = '0';
      if (dx > 92) handleGrade('good', 1);
      else if (dx < -92) handleGrade('again', -1);
      else swipeWrap.style.transform = '';
    };
    swipeWrap.addEventListener('pointerup', endDrag);
    swipeWrap.addEventListener('pointercancel', endDrag);

    flipCard.addEventListener('click', (e) => {
      if (moved || e.target.closest('button')) return;
      uiState.isFlipped = !uiState.isFlipped;
      flipCard.classList.toggle('flipped', uiState.isFlipped);
    });

    area.querySelector('#btn-show-hint')?.addEventListener('click', (e) => {
      e.stopPropagation();
      uiState.showHint = true;
      renderCardsBody(filtered);
    });

    area.querySelector('#btn-card-bookmark').addEventListener('click', (e) => {
      e.stopPropagation();
      const real = getState().cards.find((c) => c.id === card.id);
      if (real) {
        real.bookmarked = !real.bookmarked;
        persist('cards');
        renderCardsBody(getFilteredCards());
      }
    });

    area.querySelectorAll('[data-grade]').forEach((btn) => {
      btn.addEventListener('click', () => handleGrade(btn.dataset.grade, btn.dataset.grade === 'again' ? -1 : 1));
    });

    area.querySelector('#btn-deck-shuffle').addEventListener('click', () => {
      shuffledOrderIds = shuffleArray(getState().cards.map((c) => c.id));
      uiState.deckIndex = 0;
      uiState.isFlipped = false;
      uiState.showHint = false;
      showToast('Deck shuffled!', 'info', 1400);
      renderCardsBody(getFilteredCards());
    });

    area.querySelector('#btn-deck-undo')?.addEventListener('click', undoLastGrade);
    area.querySelector('#btn-card-edit').addEventListener('click', () => openCardModal(card));
    area.querySelector('#btn-card-prev').addEventListener('click', () => {
      if (uiState.deckIndex > 0) {
        uiState.deckIndex--;
        uiState.isFlipped = false;
        uiState.showHint = false;
        renderCardsBody(filtered);
      }
    });
    area.querySelector('#btn-card-next').addEventListener('click', () => {
      if (uiState.deckIndex < filtered.length - 1) {
        uiState.deckIndex++;
        uiState.isFlipped = false;
        uiState.showHint = false;
        renderCardsBody(filtered);
      }
    });
  } else {
    // Compact List View
    area.innerHTML = `
      <div class="card-list">
        ${filtered
          .map((c) => {
            const sub = getSubjectById(c.subjectId);
            const st = getStatusLabel(c.status);
            return `
            <article class="card-list-item is-${escapeHtml(c.status)}">
              <div class="row-between">
                <div class="row" style="gap:6px;min-width:0;">
                  <span class="card-type-pill ${escapeHtml(c.type)}">${escapeHtml(c.type)}</span>
                  <span class="text-small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    <span style="color:${escapeHtml(sub.color)}">●</span> ${escapeHtml(sub.name)} · ${escapeHtml(c.chapter)}
                  </span>
                </div>
                <div class="row" style="gap:4px;flex-shrink:0;">
                  <button type="button" class="bookmark-btn ${c.bookmarked ? 'active' : ''}" data-bm-id="${escapeHtml(c.id)}" aria-label="Bookmark">
                    ${c.bookmarked ? ICONS.star : ICONS.starOutline}
                  </button>
                  <span class="card-status-dot ${st.cls}">${st.text}</span>
                </div>
              </div>
              <div class="card-list-q">${renderClozeHtml(c.front, true)}</div>
              <div class="card-list-a">${escapeHtml(c.back)}</div>
              ${(c.tags || []).length > 0 ? `<div class="row-wrap">${c.tags.map((t) => `<span class="mini-tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
              <div class="row-between" style="padding-top:4px;border-top:1px solid var(--border-subtle);">
                <div class="row" style="gap:6px;">
                  <button type="button" class="btn btn-sm ${c.status === 'mastered' ? 'btn-success-outline' : 'btn-ghost'}" data-quick-grade="good" data-id="${escapeHtml(c.id)}">Yaad hai</button>
                  <button type="button" class="btn btn-sm ${c.status === 'review' ? 'btn-danger-outline' : 'btn-ghost'}" data-quick-grade="again" data-id="${escapeHtml(c.id)}">Review</button>
                </div>
                <div class="row" style="gap:4px;">
                  <button type="button" class="icon-btn" style="width:32px;height:32px;" data-edit-id="${escapeHtml(c.id)}" aria-label="Edit">${ICONS.edit}</button>
                  <button type="button" class="icon-btn" style="width:32px;height:32px;color:#fca5a5;" data-delete-id="${escapeHtml(c.id)}" aria-label="Delete">${ICONS.trash}</button>
                </div>
              </div>
            </article>`;
          })
          .join('')}
      </div>
    `;

    area.querySelectorAll('[data-bm-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = getState().cards.find((c) => c.id === btn.dataset.bmId);
        if (card) {
          card.bookmarked = !card.bookmarked;
          persist('cards');
          renderCardsBody(getFilteredCards());
        }
      });
    });

    area.querySelectorAll('[data-quick-grade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        gradeCard(btn.dataset.id, btn.dataset.quickGrade);
        renderCardsTab(containerEl);
      });
    });

    area.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = getState().cards.find((c) => c.id === btn.dataset.editId);
        if (card) openCardModal(card);
      });
    });

    area.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const state = getState();
        const card = state.cards.find((c) => c.id === btn.dataset.deleteId);
        if (!card) return;
        if (confirm(`Delete card "${card.front.slice(0, 40)}"?`)) {
          if (card.imageId) await idbDeleteMedia(card.imageId);
          state.cards = state.cards.filter((c) => c.id !== card.id);
          persist('cards');
          showToast('Flashcard deleted.', 'info');
          renderCardsTab(containerEl);
        }
      });
    });
  }
}

export function openCardModal(existingCard = null) {
  const state = getState();
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');

  const chaptersAll = getChaptersForSubject('all');
  const defaultSub =
    existingCard?.subjectId || (uiState.subjectFilter !== 'all' ? uiState.subjectFilter : state.subjects[0].id);

  let selectedTags = new Set(existingCard?.tags || []);
  let pendingImageDataUrl = null;
  let removeExistingImage = false;
  let lastFocusedTextarea = null;

  titleEl.textContent = existingCard ? 'Edit Flashcard' : 'Add Flashcard';
  bodyEl.innerHTML = `
    <form id="card-editor-form" class="stack" style="gap:10px;">
      <div class="filter-grid">
        <label class="field">
          <span class="field-label">Subject</span>
          <select class="select" name="subjectId" required>
            ${state.subjects.map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === defaultSub ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span class="field-label">Card Type</span>
          <select class="select" name="type">
            ${['formula', 'definition', 'mnemonic', 'note'].map((t) => `<option value="${t}" ${(existingCard?.type || 'formula') === t ? 'selected' : ''}>${t[0].toUpperCase() + t.slice(1)}</option>`).join('')}
          </select>
        </label>
      </div>

      <label class="field">
        <span class="field-label">Chapter</span>
        <input class="input" name="chapter" list="chapter-suggestions" placeholder="e.g., Ray Optics" value="${escapeHtml(existingCard?.chapter || (uiState.chapterFilter !== 'all' ? uiState.chapterFilter : ''))}" required />
        <datalist id="chapter-suggestions">
          ${chaptersAll.map((ch) => `<option value="${escapeHtml(ch)}">`).join('')}
        </datalist>
      </label>

      <div class="field">
        <span class="field-label">Quick Math / Science Symbols</span>
        <div class="symbol-bar" id="math-symbol-bar">
          ${MATH_SYMBOLS.map((sym) => `<button type="button" class="symbol-key" data-sym="${sym}">${sym}</button>`).join('')}
          <button type="button" class="symbol-key" data-sym="{{term}}" title="Insert Cloze Blank">{{}}</button>
        </div>
      </div>

      <label class="field">
        <span class="field-label">Front (Use {{word}} for fill-in-the-blank cloze)</span>
        <textarea class="textarea" name="front" id="card-front-ta" placeholder="e.g., Formula for {{Gauss's Law}}?" required>${escapeHtml(existingCard?.front || '')}</textarea>
      </label>

      <label class="field">
        <span class="field-label">Back (Formula / Answer / Mnemonic)</span>
        <textarea class="textarea" name="back" id="card-back-ta" style="min-height:98px;" placeholder="e.g., Φ = q_enclosed / ε₀" required>${escapeHtml(existingCard?.back || '')}</textarea>
      </label>

      <label class="field">
        <span class="field-label">Hint (Optional)</span>
        <input class="input" name="hint" placeholder="e.g., Check permittivity constant" value="${escapeHtml(existingCard?.hint || '')}" />
      </label>

      <div class="field">
        <span class="field-label">Tags</span>
        <div class="row-wrap" id="modal-tag-chips">
          ${CARD_TAGS.map((t) => `<button type="button" class="tag-toggle-chip ${selectedTags.has(t) ? 'selected' : ''}" data-mtag="${t}">#${t}</button>`).join('')}
        </div>
      </div>

      <div class="field">
        <span class="field-label">Diagram / Photo (Compressed Offline)</span>
        <div class="row">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-attach-img">${ICONS.image} Attach Image</button>
          <button type="button" class="btn btn-danger-outline btn-sm ${existingCard?.imageId ? '' : 'hidden'}" id="btn-remove-img">Remove</button>
          <input type="file" id="card-img-input" accept="image/*" class="hidden" />
        </div>
        <img id="modal-img-preview" class="card-diagram-img hidden" alt="Preview" />
      </div>
    </form>
  `;

  footerEl.innerHTML = `
    ${existingCard ? `<button type="button" class="btn btn-danger-outline" id="btn-modal-delete">${ICONS.trash}</button>` : ''}
    <button type="button" class="btn btn-secondary flex-1" id="btn-modal-cancel">Cancel</button>
    <button type="button" class="btn btn-study flex-1" id="btn-modal-save">${existingCard ? 'Save Changes' : 'Add Card'}</button>
  `;

  backdrop.classList.add('open');

  const frontTa = bodyEl.querySelector('#card-front-ta');
  const backTa = bodyEl.querySelector('#card-back-ta');
  lastFocusedTextarea = backTa;
  frontTa.addEventListener('focus', () => (lastFocusedTextarea = frontTa));
  backTa.addEventListener('focus', () => (lastFocusedTextarea = backTa));

  // Symbol insertion at cursor
  bodyEl.querySelectorAll('[data-sym]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ta = lastFocusedTextarea || backTa;
      const sym = btn.dataset.sym;
      const s = ta.selectionStart ?? ta.value.length;
      const e = ta.selectionEnd ?? ta.value.length;
      const selected = ta.value.slice(s, e);
      const insert = sym === '{{term}}' ? `{{${selected || 'blank'}}}` : sym;
      ta.value = ta.value.slice(0, s) + insert + ta.value.slice(e);
      ta.focus();
      ta.setSelectionRange(s + insert.length, s + insert.length);
    });
  });

  // Tags toggle
  bodyEl.querySelectorAll('[data-mtag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.mtag;
      if (selectedTags.has(t)) selectedTags.delete(t);
      else selectedTags.add(t);
      btn.classList.toggle('selected', selectedTags.has(t));
    });
  });

  // Image preview / attach / remove
  const imgInput = bodyEl.querySelector('#card-img-input');
  const imgPreview = bodyEl.querySelector('#modal-img-preview');
  const removeBtn = bodyEl.querySelector('#btn-remove-img');

  if (existingCard?.imageId) hydrateCardImage(imgPreview, existingCard.imageId);

  bodyEl.querySelector('#btn-attach-img').addEventListener('click', () => imgInput.click());
  imgInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      pendingImageDataUrl = await compressImageFile(file);
      removeExistingImage = false;
      imgPreview.src = pendingImageDataUrl;
      imgPreview.classList.remove('hidden');
      removeBtn.classList.remove('hidden');
      showToast('Image compressed & ready!', 'success', 1600);
    } catch (err) {
      showToast(err.message || 'Could not process image.', 'danger');
    }
  });
  removeBtn.addEventListener('click', () => {
    pendingImageDataUrl = null;
    removeExistingImage = true;
    imgPreview.src = '';
    imgPreview.classList.add('hidden');
    removeBtn.classList.add('hidden');
  });

  const closeModal = () => backdrop.classList.remove('open');
  footerEl.querySelector('#btn-modal-cancel').addEventListener('click', closeModal);

  footerEl.querySelector('#btn-modal-delete')?.addEventListener('click', async () => {
    if (confirm('Delete this flashcard permanently?')) {
      if (existingCard.imageId) await idbDeleteMedia(existingCard.imageId);
      state.cards = state.cards.filter((c) => c.id !== existingCard.id);
      persist('cards');
      closeModal();
      showToast('Flashcard deleted.', 'info');
      if (containerEl) renderCardsTab(containerEl);
    }
  });

  footerEl.querySelector('#btn-modal-save').addEventListener('click', async () => {
    const fd = new FormData(bodyEl.querySelector('#card-editor-form'));
    const subjectId = String(fd.get('subjectId') || state.subjects[0].id);
    const type = String(fd.get('type') || 'note');
    const chapter = String(fd.get('chapter') || '').trim();
    const front = String(fd.get('front') || '').trim();
    const back = String(fd.get('back') || '').trim();
    const hint = String(fd.get('hint') || '').trim();

    if (!chapter || !front || !back) {
      showToast('Please fill Chapter, Front, and Back fields.', 'danger');
      return;
    }

    let imageId = existingCard?.imageId || null;
    if (removeExistingImage && imageId) {
      await idbDeleteMedia(imageId);
      imageId = null;
    }
    if (pendingImageDataUrl) {
      imageId = imageId || uid('img');
      await idbPutMedia(imageId, pendingImageDataUrl);
    }

    if (existingCard) {
      existingCard.subjectId = subjectId;
      existingCard.type = type;
      existingCard.chapter = chapter;
      existingCard.front = front;
      existingCard.back = back;
      existingCard.hint = hint;
      existingCard.tags = Array.from(selectedTags);
      existingCard.imageId = imageId;
      existingCard.updatedAt = Date.now();
      showToast('Flashcard updated!', 'success');
    } else {
      state.cards.unshift({
        id: uid('card'),
        subjectId,
        type,
        chapter,
        front,
        back,
        hint,
        tags: Array.from(selectedTags),
        bookmarked: false,
        imageId,
        status: 'new',
        reviewCount: 0,
        intervalDays: 0,
        ease: 2.5,
        nextReviewAt: Date.now(),
        updatedAt: Date.now(),
      });
      uiState.deckIndex = 0;
      uiState.isFlipped = false;
      uiState.showHint = false;
      showToast('New flashcard added!', 'success');
    }

    persist('cards');
    closeModal();
    if (containerEl) renderCardsTab(containerEl);
  });
}
