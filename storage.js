/* FocusPrep Offline Storage v2 — Schema, SM-2 Defaults, Migration & Backup/Restore */

import { idbGetState, idbSetState, idbGetAllMedia, idbPutMedia, idbClearAll } from './db.js';

export const STORAGE_KEY = 'focusprep_v1';
export const SCHEMA_VERSION = 2;

export const SUBJECT_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#fb7185', '#2dd4bf', '#60a5fa', '#f97316', '#a3e635'];

export const ACCENT_THEMES = {
  emerald: { label: 'Emerald', primary: '#10b981', hover: '#14cf91', secondary: '#38bdf8', soft: 'rgba(16, 185, 129, 0.14)', border: 'rgba(16, 185, 129, 0.52)', text: '#6ee7b7' },
  ocean: { label: 'Ocean', primary: '#38bdf8', hover: '#5acbfa', secondary: '#2dd4bf', soft: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.52)', text: '#7dd3fc' },
  teal: { label: 'Teal', primary: '#14b8a6', hover: '#2dd4bf', secondary: '#38bdf8', soft: 'rgba(20, 184, 166, 0.14)', border: 'rgba(20, 184, 166, 0.52)', text: '#5eead4' },
  amber: { label: 'Amber', primary: '#f59e0b', hover: '#fbbf24', secondary: '#38bdf8', soft: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.55)', text: '#fcd34d' },
};

export const POMODORO_PRESETS = [
  { id: 'free', label: 'Free', studyMin: 0, breakMin: 0 },
  { id: '25_5', label: '25 / 5', studyMin: 25, breakMin: 5 },
  { id: '50_10', label: '50 / 10', studyMin: 50, breakMin: 10 },
  { id: '90_20', label: '90 / 20', studyMin: 90, breakMin: 20 },
];

export const SYLLABUS_STATUSES = [
  { id: 'not_started', label: 'Not Started', color: '#64748b' },
  { id: 'reading', label: 'Reading', color: '#38bdf8' },
  { id: 'revised', label: 'Revised', color: '#f59e0b' },
  { id: 'pyq_done', label: 'PYQs Done', color: '#10b981' },
];

export function createStarterCards() {
  const now = Date.now();
  return [
    {
      id: 'seed_phy_1',
      subjectId: 'physics',
      chapter: 'Electric Charges and Fields',
      type: 'formula',
      front: "Coulomb's Law in vector form & value of {{ε₀}}?",
      back: 'F = (1 / 4πε₀) · (q₁q₂ / r²) r̂\n\nk = 1 / 4πε₀ ≈ 9 × 10⁹ N·m²/C²\nε₀ ≈ 8.854 × 10⁻¹² C²/(N·m²)',
      hint: 'Inverse-square law with permittivity of free space',
      tags: ['PYQ', 'Formula'],
      bookmarked: true,
      imageId: null,
      status: 'new',
      reviewCount: 0,
      intervalDays: 0,
      ease: 2.5,
      nextReviewAt: now,
      updatedAt: now - 50000,
    },
    {
      id: 'seed_phy_2',
      subjectId: 'physics',
      chapter: 'Electric Charges and Fields',
      type: 'definition',
      front: "Gauss's Law for electric flux through a closed surface?",
      back: 'Φ = ∮ E · dA = q_enclosed / ε₀\n\nElectric flux depends only on the net charge enclosed inside the Gaussian surface, not on its shape or size.',
      hint: 'Think net enclosed charge divided by ε₀',
      tags: ['High Yield'],
      bookmarked: false,
      imageId: null,
      status: 'new',
      reviewCount: 0,
      intervalDays: 0,
      ease: 2.5,
      nextReviewAt: now,
      updatedAt: now - 40000,
    },
    {
      id: 'seed_phy_3',
      subjectId: 'physics',
      chapter: 'Ray Optics',
      type: 'formula',
      front: "Lens Maker's Formula & Mirror Formula?",
      back: "Lens Maker's: 1/f = (μ − 1)(1/R₁ − 1/R₂)\nThin Lens: 1/f = 1/v − 1/u\nSpherical Mirror: 1/f = 1/v + 1/u\n\nRemember Cartesian sign convention!",
      hint: 'Compare + vs − between 1/v and 1/u',
      tags: ['PYQ', 'Tricky'],
      bookmarked: true,
      imageId: null,
      status: 'review',
      reviewCount: 1,
      intervalDays: 0,
      ease: 2.2,
      nextReviewAt: now - 3600000,
      updatedAt: now - 30000,
    },
    {
      id: 'seed_phy_4',
      subjectId: 'physics',
      chapter: 'Ray Optics',
      type: 'note',
      front: 'Conditions for {{Total Internal Reflection}} (TIR)?',
      back: '1. Light travels from denser to rarer medium (n₁ > n₂).\n2. Angle of incidence > critical angle (i > i_c).\n\nsin(i_c) = n₂ / n₁',
      hint: 'Which medium must light start from?',
      tags: ['Must Revise'],
      bookmarked: false,
      imageId: null,
      status: 'new',
      reviewCount: 0,
      intervalDays: 0,
      ease: 2.5,
      nextReviewAt: now,
      updatedAt: now - 25000,
    },
    {
      id: 'seed_chem_1',
      subjectId: 'chemistry',
      chapter: 'Chemical Bonding',
      type: 'formula',
      front: 'Steric number formula for Hybridization (VSEPR)?',
      back: 'H = ½ [V + M − C + A]\nV = valence e⁻ of central atom\nM = monovalent atoms (H, F, Cl...)\nC = cationic charge, A = anionic charge\n\n2→sp | 3→sp² | 4→sp³ | 5→sp³d | 6→sp³d²',
      hint: 'Half of Valence + Monovalent − Cation + Anion',
      tags: ['Formula', 'High Yield'],
      bookmarked: false,
      imageId: null,
      status: 'new',
      reviewCount: 0,
      intervalDays: 0,
      ease: 2.5,
      nextReviewAt: now,
      updatedAt: now - 20000,
    },
    {
      id: 'seed_chem_2',
      subjectId: 'chemistry',
      chapter: 'Electrochemistry',
      type: 'formula',
      front: 'Nernst Equation at 298 K?',
      back: 'E_cell = E°_cell − (0.0591 / n) · log₁₀(Q)\n\nWhere n = moles of electrons transferred, Q = reaction quotient.',
      hint: 'Constant 0.0591 appears at 298 K',
      tags: ['PYQ', 'Formula'],
      bookmarked: true,
      imageId: null,
      status: 'review',
      reviewCount: 1,
      intervalDays: 0,
      ease: 2.2,
      nextReviewAt: now - 7200000,
      updatedAt: now - 15000,
    },
    {
      id: 'seed_math_1',
      subjectId: 'maths',
      chapter: 'Calculus',
      type: 'mnemonic',
      front: '{{LIATE}} rule for choosing first function in Integration by Parts?',
      back: 'L — Logarithmic\nI — Inverse trigonometric\nA — Algebraic\nT — Trigonometric\nE — Exponential\n\n∫ u·v dx = u∫v dx − ∫(u′·∫v dx) dx',
      hint: 'Order from Log down to Exponential',
      tags: ['Must Revise'],
      bookmarked: false,
      imageId: null,
      status: 'mastered',
      reviewCount: 2,
      intervalDays: 3,
      ease: 2.6,
      nextReviewAt: now + 3 * 86400000,
      updatedAt: now - 10000,
    },
  ];
}

export function createDefaultData() {
  return {
    version: SCHEMA_VERSION,
    settings: {
      dailyTargetMinutes: 360,
      streakMinMinutes: 10,
      soundEnabled: true,
      hapticsEnabled: true,
      amoled: false,
      accent: 'emerald',
      pomodoroPreset: 'free',
      breakAlertMinutes: 15,
      wakeLockEnabled: false,
      ambientMode: 'off',
      lastBackupAt: null,
    },
    subjects: [
      { id: 'physics', name: 'Physics', color: '#38bdf8' },
      { id: 'chemistry', name: 'Chemistry', color: '#10b981' },
      { id: 'maths', name: 'Maths', color: '#f59e0b' },
    ],
    points: {
      total: 0,
      spent: 0,
      studySecondsRemainder: 0,
    },
    activeSession: {
      mode: 'study', // 'study' | 'break'
      running: false,
      subjectId: 'physics',
      intent: '',
      startedAt: null,
      segmentStartAt: null,
      elapsedSeconds: 0,
      overtimeAlerted: false,
      pomodoroNotified: false,
    },
    dailyLogs: {},
    sessions: [], // [{ id, dateKey, mode, subjectId, startAt, endAt, seconds, intent, manual }]
    testHistory: [], // [{ id, dateAt, poolLabel, durationMin, strictMode, attempted, total, mastered, review, accuracy, elapsedSeconds, avgSecPerCard }]
    exams: [], // [{ id, name, dateKey }]
    syllabus: {}, // key: `${subjectId}::${chapter}` => { status: 'not_started'|'reading'|'revised'|'pyq_done', updatedAt }
    rewards: [
      { id: 'rew_1', title: '30-min favorite show / game break', cost: 100, claimedCount: 0 },
      { id: 'rew_2', title: 'Treat yourself to coffee or snack', cost: 200, claimedCount: 0 },
    ],
    cards: createStarterCards(),
  };
}

export function normalizeData(raw) {
  const defaults = createDefaultData();
  if (!raw || typeof raw !== 'object') return defaults;

  const subjects =
    Array.isArray(raw.subjects) && raw.subjects.length > 0
      ? raw.subjects
          .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && s.name.trim())
          .map((s, idx) => ({
            id: s.id,
            name: s.name.trim().slice(0, 32),
            color: typeof s.color === 'string' && s.color.startsWith('#') ? s.color : SUBJECT_COLORS[idx % SUBJECT_COLORS.length],
          }))
      : defaults.subjects;

  const safeSubjects = subjects.length ? subjects : defaults.subjects;
  const fallbackSubjectId = safeSubjects[0].id;
  const now = Date.now();

  const cards = Array.isArray(raw.cards)
    ? raw.cards
        .filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string')
        .map((c) => ({
          id: typeof c.id === 'string' ? c.id : `card_${Math.random().toString(36).slice(2, 9)}`,
          subjectId: safeSubjects.some((s) => s.id === c.subjectId) ? c.subjectId : fallbackSubjectId,
          chapter: typeof c.chapter === 'string' && c.chapter.trim() ? c.chapter.trim() : 'General',
          type: ['formula', 'definition', 'mnemonic', 'note'].includes(c.type) ? c.type : 'note',
          front: c.front,
          back: c.back,
          hint: typeof c.hint === 'string' ? c.hint : '',
          tags: Array.isArray(c.tags) ? c.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim()) : [],
          bookmarked: Boolean(c.bookmarked),
          imageId: typeof c.imageId === 'string' ? c.imageId : null,
          status: ['new', 'mastered', 'review'].includes(c.status) ? c.status : 'new',
          reviewCount: Number.isFinite(c.reviewCount) ? Math.max(0, Math.floor(c.reviewCount)) : 0,
          intervalDays: Number.isFinite(c.intervalDays) ? Math.max(0, Number(c.intervalDays)) : 0,
          ease: Number.isFinite(c.ease) ? Math.min(3.5, Math.max(1.3, Number(c.ease))) : 2.5,
          nextReviewAt: Number.isFinite(c.nextReviewAt) ? c.nextReviewAt : now,
          updatedAt: Number.isFinite(c.updatedAt) ? c.updatedAt : now,
        }))
    : defaults.cards;

  const dailyLogs = {};
  if (raw.dailyLogs && typeof raw.dailyLogs === 'object') {
    for (const [key, val] of Object.entries(raw.dailyLogs)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !val || typeof val !== 'object') continue;
      const bySubject = {};
      if (val.bySubject && typeof val.bySubject === 'object') {
        for (const [subId, secs] of Object.entries(val.bySubject)) {
          if (Number.isFinite(secs) && secs >= 0) bySubject[subId] = Math.floor(secs);
        }
      }
      dailyLogs[key] = {
        studySeconds: Number.isFinite(val.studySeconds) ? Math.max(0, Math.floor(val.studySeconds)) : 0,
        breakSeconds: Number.isFinite(val.breakSeconds) ? Math.max(0, Math.floor(val.breakSeconds)) : 0,
        bySubject,
      };
    }
  }

  const sessions = Array.isArray(raw.sessions)
    ? raw.sessions
        .filter((s) => s && typeof s.dateKey === 'string' && Number.isFinite(s.seconds) && s.seconds > 0)
        .slice(-1500)
        .map((s) => ({
          id: typeof s.id === 'string' ? s.id : `ses_${Math.random().toString(36).slice(2, 9)}`,
          dateKey: s.dateKey,
          mode: s.mode === 'break' ? 'break' : 'study',
          subjectId: safeSubjects.some((sub) => sub.id === s.subjectId) ? s.subjectId : fallbackSubjectId,
          startAt: Number.isFinite(s.startAt) ? s.startAt : now,
          endAt: Number.isFinite(s.endAt) ? s.endAt : now,
          seconds: Math.max(1, Math.floor(s.seconds)),
          intent: typeof s.intent === 'string' ? s.intent.slice(0, 120) : '',
          manual: Boolean(s.manual),
        }))
    : [];

  const testHistory = Array.isArray(raw.testHistory)
    ? raw.testHistory
        .filter((t) => t && Number.isFinite(t.accuracy))
        .slice(0, 200)
    : [];

  const exams = Array.isArray(raw.exams)
    ? raw.exams
        .filter((e) => e && typeof e.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.dateKey))
        .map((e) => ({
          id: typeof e.id === 'string' ? e.id : `exam_${Math.random().toString(36).slice(2, 9)}`,
          name: e.name.trim().slice(0, 48),
          dateKey: e.dateKey,
          targetTime: typeof e.targetTime === 'string' && /^\d{2}:\d{2}$/.test(e.targetTime) ? e.targetTime : '09:00',
          note: typeof e.note === 'string' ? e.note.trim().slice(0, 80) : '',
          createdAt: Number.isFinite(e.createdAt) ? e.createdAt : now,
          pinned: Boolean(e.pinned),
        }))
    : [];

  const syllabus = raw.syllabus && typeof raw.syllabus === 'object' ? { ...raw.syllabus } : {};

  const rewards = Array.isArray(raw.rewards)
    ? raw.rewards.filter((r) => r && typeof r.title === 'string' && Number.isFinite(r.cost))
    : defaults.rewards;

  const active = raw.activeSession || {};
  const activeSubjectId = safeSubjects.some((s) => s.id === active.subjectId) ? active.subjectId : fallbackSubjectId;
  const rs = raw.settings || {};

  return {
    version: SCHEMA_VERSION,
    settings: {
      dailyTargetMinutes: Number.isFinite(rs.dailyTargetMinutes) ? Math.min(1080, Math.max(15, Math.round(rs.dailyTargetMinutes))) : defaults.settings.dailyTargetMinutes,
      streakMinMinutes: Number.isFinite(rs.streakMinMinutes) ? Math.min(240, Math.max(1, Math.round(rs.streakMinMinutes))) : defaults.settings.streakMinMinutes,
      soundEnabled: typeof rs.soundEnabled === 'boolean' ? rs.soundEnabled : true,
      hapticsEnabled: typeof rs.hapticsEnabled === 'boolean' ? rs.hapticsEnabled : true,
      amoled: Boolean(rs.amoled),
      accent: ACCENT_THEMES[rs.accent] ? rs.accent : 'emerald',
      pomodoroPreset: POMODORO_PRESETS.some((p) => p.id === rs.pomodoroPreset) ? rs.pomodoroPreset : 'free',
      breakAlertMinutes: Number.isFinite(rs.breakAlertMinutes) ? Math.min(120, Math.max(3, Math.round(rs.breakAlertMinutes))) : 15,
      wakeLockEnabled: Boolean(rs.wakeLockEnabled),
      ambientMode: ['off', 'brown', 'rain', 'tick'].includes(rs.ambientMode) ? rs.ambientMode : 'off',
      lastBackupAt: Number.isFinite(rs.lastBackupAt) ? rs.lastBackupAt : null,
    },
    subjects: safeSubjects,
    points: {
      total: Number.isFinite(raw.points?.total) ? Math.max(0, Math.floor(raw.points.total)) : 0,
      spent: Number.isFinite(raw.points?.spent) ? Math.max(0, Math.floor(raw.points.spent)) : 0,
      studySecondsRemainder: Number.isFinite(raw.points?.studySecondsRemainder)
        ? Math.max(0, Math.floor(raw.points.studySecondsRemainder)) % 600
        : 0,
    },
    activeSession: {
      mode: active.mode === 'break' ? 'break' : 'study',
      running: Boolean(active.running) && Number.isFinite(active.startedAt),
      subjectId: activeSubjectId,
      intent: typeof active.intent === 'string' ? active.intent.slice(0, 120) : '',
      startedAt: active.running && Number.isFinite(active.startedAt) ? active.startedAt : null,
      segmentStartAt: Number.isFinite(active.segmentStartAt) ? active.segmentStartAt : null,
      elapsedSeconds: Number.isFinite(active.elapsedSeconds) ? Math.max(0, Math.floor(active.elapsedSeconds)) : 0,
      overtimeAlerted: Boolean(active.overtimeAlerted),
      pomodoroNotified: Boolean(active.pomodoroNotified),
    },
    dailyLogs,
    sessions,
    testHistory,
    exams,
    syllabus,
    rewards,
    cards,
  };
}

export function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultData();
    return normalizeData(JSON.parse(raw));
  } catch (err) {
    console.warn('FocusPrep: Failed to read localStorage, using defaults.', err);
    return createDefaultData();
  }
}

export async function loadDataFromIdbIfNewer() {
  const idbData = await idbGetState('app_state');
  if (!idbData || typeof idbData !== 'object') return null;
  return normalizeData(idbData);
}

export function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('FocusPrep: localStorage quota reached, relying on IndexedDB.', err);
  }
  // Mirror asynchronously into IndexedDB for durability & larger capacity
  idbSetState(data, 'app_state').catch(() => {});
  return true;
}

export async function clearAllStores() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  await idbClearAll();
}

export async function buildFullBackupPayload(state) {
  const media = await idbGetAllMedia();
  return {
    ...state,
    _media: media,
  };
}

export async function restoreEmbeddedMedia(parsed) {
  if (!parsed || !parsed._media || typeof parsed._media !== 'object') return;
  for (const [key, dataUrl] of Object.entries(parsed._media)) {
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      await idbPutMedia(key, dataUrl);
    }
  }
}

export function validateBackupJson(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON backup file.');
  }
  const hasKnownKey = 'subjects' in parsed || 'cards' in parsed || 'dailyLogs' in parsed || 'points' in parsed;
  if (!hasKnownKey) {
    throw new Error('This file does not look like a FocusPrep backup.');
  }
  return { normalized: normalizeData(parsed), raw: parsed };
}

export function mergeBackupData(current, incoming) {
  const merged = structuredClone(current);

  const subIds = new Set(merged.subjects.map((s) => s.id));
  for (const s of incoming.subjects) {
    if (!subIds.has(s.id)) {
      merged.subjects.push(s);
      subIds.add(s.id);
    }
  }

  const cardMap = new Map(merged.cards.map((c) => [c.id, c]));
  for (const c of incoming.cards) {
    const existing = cardMap.get(c.id);
    if (!existing || (c.updatedAt || 0) >= (existing.updatedAt || 0)) {
      cardMap.set(c.id, c);
    }
  }
  merged.cards = Array.from(cardMap.values());

  for (const [dateKey, incLog] of Object.entries(incoming.dailyLogs)) {
    const curLog = merged.dailyLogs[dateKey];
    if (!curLog) {
      merged.dailyLogs[dateKey] = structuredClone(incLog);
    } else {
      curLog.studySeconds = Math.max(curLog.studySeconds, incLog.studySeconds);
      curLog.breakSeconds = Math.max(curLog.breakSeconds, incLog.breakSeconds);
      for (const [subId, secs] of Object.entries(incLog.bySubject || {})) {
        curLog.bySubject[subId] = Math.max(curLog.bySubject[subId] || 0, secs);
      }
    }
  }

  const sesIds = new Set(merged.sessions.map((s) => s.id));
  for (const s of incoming.sessions) {
    if (!sesIds.has(s.id)) merged.sessions.push(s);
  }
  merged.sessions.sort((a, b) => a.startAt - b.startAt);

  const testIds = new Set(merged.testHistory.map((t) => t.id));
  for (const t of incoming.testHistory) {
    if (!testIds.has(t.id)) merged.testHistory.unshift(t);
  }

  const examIds = new Set(merged.exams.map((e) => e.id));
  for (const e of incoming.exams) {
    if (!examIds.has(e.id)) merged.exams.push(e);
  }

  Object.assign(merged.syllabus, incoming.syllabus || {});

  merged.points.total = Math.max(merged.points.total, incoming.points.total);
  merged.points.spent = Math.max(merged.points.spent, incoming.points.spent);
  return normalizeData(merged);
}
