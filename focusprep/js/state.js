/* FocusPrep Reactive Store v2 — Single Source of Truth + SM-2, Badges & Insights */

import {
  loadData,
  loadDataFromIdbIfNewer,
  saveData,
  createDefaultData,
  clearAllStores,
  ACCENT_THEMES,
} from './storage.js';
import { getDateKey, daysUntil } from './utils.js';

let state = loadData();
const listeners = new Set();

export function getState() {
  return state;
}

export async function hydrateFromIndexedDb() {
  const idbData = await loadDataFromIdbIfNewer();
  if (idbData) {
    const idbScore = (idbData.cards?.length || 0) + (idbData.sessions?.length || 0) + (idbData.points?.total || 0);
    const lsScore = (state.cards?.length || 0) + (state.sessions?.length || 0) + (state.points?.total || 0);
    // Prefer IndexedDB when it holds richer/newer data (e.g. localStorage was near quota or cleared)
    if (idbScore > lsScore || !localStorage.getItem('focusprep_v1')) {
      state = idbData;
      applyVisualTheme();
      notify('all');
    }
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(topic = 'all') {
  for (const fn of listeners) {
    try {
      fn(state, topic);
    } catch (err) {
      console.error('FocusPrep subscriber error:', err);
    }
  }
}

export function applyVisualTheme() {
  const root = document.documentElement;
  const theme = ACCENT_THEMES[state.settings.accent] || ACCENT_THEMES.emerald;
  root.style.setProperty('--study-primary', theme.primary);
  root.style.setProperty('--study-primary-hover', theme.hover);
  root.style.setProperty('--study-secondary', theme.secondary);
  root.style.setProperty('--study-soft', theme.soft);
  root.style.setProperty('--study-border', theme.border);
  root.style.setProperty('--study-text', theme.text);
  document.body.classList.toggle('theme-amoled', Boolean(state.settings.amoled));
}

export function persist(topic = 'all') {
  saveData(state);
  notify(topic);
}

export function replaceState(newData, topic = 'all') {
  state = newData;
  applyVisualTheme();
  persist(topic);
}

export async function resetAllData() {
  await clearAllStores();
  state = createDefaultData();
  state.cards = [];
  state.dailyLogs = {};
  state.sessions = [];
  state.testHistory = [];
  state.exams = [];
  state.syllabus = {};
  state.points = { total: 0, spent: 0, studySecondsRemainder: 0 };
  applyVisualTheme();
  persist('all');
}

export function getSubjectById(subjectId) {
  return (
    state.subjects.find((s) => s.id === subjectId) ||
    state.subjects[0] || { id: 'general', name: 'General', color: '#38bdf8' }
  );
}

export function ensureDayLog(dateKey = getDateKey()) {
  if (!state.dailyLogs[dateKey]) {
    state.dailyLogs[dateKey] = {
      studySeconds: 0,
      breakSeconds: 0,
      bySubject: {},
    };
  }
  return state.dailyLogs[dateKey];
}

export function getMistakeCount() {
  return state.cards.filter((c) => c.status === 'review').length;
}

export function getDueCardsCount(nowMs = Date.now()) {
  return state.cards.filter((c) => c.status !== 'mastered' || (c.nextReviewAt || 0) <= nowMs).length;
}

export function isCardDue(card, nowMs = Date.now()) {
  return card.status !== 'mastered' || (card.nextReviewAt || 0) <= nowMs;
}

export function getAllCardTags() {
  const set = new Set();
  for (const c of state.cards) {
    for (const t of c.tags || []) set.add(t);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getChaptersForSubject(subjectId) {
  const set = new Set();
  for (const c of state.cards) {
    if (!subjectId || subjectId === 'all' || c.subjectId === subjectId) {
      set.add(c.chapter || 'General');
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getChapterMasteryList(subjectId = 'all') {
  const map = new Map();
  for (const c of state.cards) {
    if (subjectId !== 'all' && c.subjectId !== subjectId) continue;
    const key = `${c.subjectId}::${c.chapter || 'General'}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        subjectId: c.subjectId,
        chapter: c.chapter || 'General',
        total: 0,
        mastered: 0,
        review: 0,
      });
    }
    const entry = map.get(key);
    entry.total++;
    if (c.status === 'mastered') entry.mastered++;
    if (c.status === 'review') entry.review++;
  }
  return Array.from(map.values()).sort((a, b) => b.review - a.review || a.chapter.localeCompare(b.chapter));
}

/**
 * SM-2 Light spaced repetition scheduling:
 * grade: 'again' | 'hard' | 'good' | 'easy'
 */
export function applySm2Grade(card, grade) {
  const now = Date.now();
  const DAY = 86400000;
  let ease = Number.isFinite(card.ease) ? card.ease : 2.5;
  let interval = Number.isFinite(card.intervalDays) ? card.intervalDays : 0;

  if (grade === 'again') {
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
    card.status = 'review';
    card.nextReviewAt = now + 10 * 60 * 1000; // 10 minutes
  } else if (grade === 'hard') {
    interval = interval < 1 ? 1 : Math.round(interval * 1.2);
    ease = Math.max(1.3, ease - 0.12);
    card.status = 'mastered';
    card.nextReviewAt = now + interval * DAY;
  } else if (grade === 'good') {
    interval = interval < 1 ? 3 : Math.round(interval * ease);
    card.status = 'mastered';
    card.nextReviewAt = now + interval * DAY;
  } else if (grade === 'easy') {
    interval = interval < 1 ? 7 : Math.round(interval * ease * 1.3);
    ease = Math.min(3.5, ease + 0.15);
    card.status = 'mastered';
    card.nextReviewAt = now + interval * DAY;
  }

  card.intervalDays = interval;
  card.ease = Number(ease.toFixed(2));
  card.reviewCount = (card.reviewCount || 0) + 1;
  card.updatedAt = now;
}

export function previewSm2Label(card, grade) {
  const ease = Number.isFinite(card.ease) ? card.ease : 2.5;
  const interval = Number.isFinite(card.intervalDays) ? card.intervalDays : 0;
  if (grade === 'again') return '10m';
  if (grade === 'hard') return `${interval < 1 ? 1 : Math.round(interval * 1.2)}d`;
  if (grade === 'good') return `${interval < 1 ? 3 : Math.round(interval * ease)}d`;
  return `${interval < 1 ? 7 : Math.round(interval * ease * 1.3)}d`;
}

export function computeLiveSessionSeconds(nowMs = Date.now()) {
  const s = state.activeSession;
  if (!s.running || !s.startedAt) return s.elapsedSeconds;
  const delta = Math.max(0, Math.floor((nowMs - s.startedAt) / 1000));
  return s.elapsedSeconds + delta;
}

export function getTodayTotals(nowMs = Date.now()) {
  const key = getDateKey(new Date(nowMs));
  const base = state.dailyLogs[key] || { studySeconds: 0, breakSeconds: 0, bySubject: {} };
  const liveSecs = computeLiveSessionSeconds(nowMs);
  const s = state.activeSession;

  let studySeconds = base.studySeconds;
  let breakSeconds = base.breakSeconds;
  const bySubject = { ...(base.bySubject || {}) };

  if (s.mode === 'study') {
    studySeconds += liveSecs;
    bySubject[s.subjectId] = (bySubject[s.subjectId] || 0) + liveSecs;
  } else {
    breakSeconds += liveSecs;
  }

  return { dateKey: key, studySeconds, breakSeconds, bySubject };
}

export function getLivePointsInfo(nowMs = Date.now()) {
  const s = state.activeSession;
  const liveStudy = s.mode === 'study' ? computeLiveSessionSeconds(nowMs) : 0;
  const totalUnbanked = state.points.studySecondsRemainder + liveStudy;
  const pendingPoints = Math.floor(totalUnbanked / 600) * 10;
  const cycleSeconds = totalUnbanked % 600;
  const displayTotal = state.points.total + pendingPoints;
  return {
    displayTotal,
    availablePoints: Math.max(0, displayTotal - (state.points.spent || 0)),
    pendingPoints,
    cycleSeconds,
    secondsToNext: 600 - cycleSeconds,
  };
}

export function getNextUpcomingExam() {
  const upcoming = state.exams
    .map((e) => ({ ...e, daysLeft: daysUntil(e.dateKey) }))
    .filter((e) => e.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);
  return upcoming[0] || null;
}

export function getFocusInsights() {
  const today = getTodayTotals();
  let totalStudy = today.studySeconds;
  let totalBreak = today.breakSeconds;

  for (const [k, log] of Object.entries(state.dailyLogs)) {
    if (k === today.dateKey) continue;
    totalStudy += log.studySeconds || 0;
    totalBreak += log.breakSeconds || 0;
  }

  const combined = totalStudy + totalBreak;
  const focusRatio = combined > 0 ? Math.round((totalStudy / combined) * 100) : 0;

  const studySessions = state.sessions.filter((s) => s.mode === 'study');
  const avgSessionSeconds = studySessions.length
    ? Math.round(studySessions.reduce((acc, s) => acc + s.seconds, 0) / studySessions.length)
    : 0;

  // Peak study hours (0..23) from recorded session start timestamps
  const byHour = new Array(24).fill(0);
  for (const s of studySessions) {
    const hr = new Date(s.startAt).getHours();
    if (hr >= 0 && hr < 24) byHour[hr] += s.seconds;
  }
  const peakMax = Math.max(0, ...byHour);
  const peakHour = peakMax > 0 ? byHour.indexOf(peakMax) : null;

  return {
    totalStudy,
    totalBreak,
    focusRatio,
    studySessionCount: studySessions.length,
    avgSessionSeconds,
    byHour,
    peakHour,
  };
}

export function computeBadges(streakInfo) {
  const insights = getFocusInsights();
  const masteredCount = state.cards.filter((c) => c.status === 'mastered').length;
  const totalHours = insights.totalStudy / 3600;
  const testCount = state.testHistory.length;

  return [
    { id: 'first_ses', title: 'First Step', desc: 'Log your first study session', unlocked: insights.studySessionCount > 0 || insights.totalStudy >= 60 },
    { id: 'streak_7', title: '7-Day Streak', desc: 'Study 7 days in a row', unlocked: streakInfo.best >= 7 },
    { id: 'streak_30', title: '30-Day Warrior', desc: 'Hit a 30-day streak', unlocked: streakInfo.best >= 30 },
    { id: 'hrs_10', title: '10h Club', desc: 'Accumulate 10 focused hours', unlocked: totalHours >= 10 },
    { id: 'hrs_50', title: '50h Deep Work', desc: 'Accumulate 50 focused hours', unlocked: totalHours >= 50 },
    { id: 'cards_25', title: 'Recall Builder', desc: 'Master 25 flashcards', unlocked: masteredCount >= 25 },
    { id: 'cards_100', title: 'Memory Master', desc: 'Master 100 flashcards', unlocked: masteredCount >= 100 },
    { id: 'tests_5', title: 'Sprint Pro', desc: 'Complete 5 Quick Tests', unlocked: testCount >= 5 },
  ];
}
