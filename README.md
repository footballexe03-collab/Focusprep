<div align="center">

# FocusPrep

**Mobile-first, offline-first Active-Recall Revision & Deep-Work Study Tracker**

Track deep-work sessions, earn focus points, revise formulas with SM-2 spaced repetition & Mistake Notebook, inspect rich monthly analytics, and run timed quick tests — **100% offline on your device**.

![Dark Mode](https://img.shields.io/badge/Theme-Dark%20%2F%20AMOLED-0f172a?style=flat-square&logo=eclipse&logoColor=10b981)
![PWA Ready](https://img.shields.io/badge/PWA-Offline--First-38bdf8?style=flat-square)
![Capacitor 7](https://img.shields.io/badge/Android-Capacitor%207-10b981?style=flat-square&logo=android&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)

</div>

---

## Screenshots

<p align="center">
  <img src="./screenshots/timer.png" alt="FocusPrep Study Timer" width="200" />
  <img src="./screenshots/cards.png" alt="FocusPrep Revision Cards" width="200" />
  <img src="./screenshots/analytics.png" alt="FocusPrep Analytics" width="200" />
  <img src="./screenshots/test.png" alt="FocusPrep Quick Test" width="200" />
</p>

<p align="center">
  <sub><b>1. Study Timer</b> · <b>2. Revision Cards (SM-2 & Cloze)</b> · <b>3. Analytics & Monthly Chart</b> · <b>4. Quick Test Mode</b></sub>
</p>

---

## Features

### Study Timer (Home)
- **Continuous Stopwatch & Pomodoro Presets:** `Free`, `25 / 5`, `50 / 10`, and `90 / 20` presets using accurate `Date.now()` elapsed deltas so time stays exact even when the screen locks or tab sleeps.
- **Mode-Reactive Visual Feedback:** Clean emerald/blue accent during **Deep Study**; timer card, border, circular ring, and nav accent shift clearly to **red** during **Break Mode**.
- **Focus Points Engine:** Earn **`+10 pts`** for every 10 minutes of focused study, displayed live in the top header with chime, haptic feedback, and progress bar to the next reward.
- **Subject Selector & Daily Target:** Switch subjects (pre-seeded with Physics, Chemistry, Maths; customizable in Settings) with automatic per-subject logging and a live daily hours progress bar.
- **Session Intent & Timeline:** Optional 1-line goal input per session, color-coded **Today's Sessions** start–end log, manual offline time entry (`+ Add Log`), and **Undo** toast action after resetting.
- **Focus Audio & Screen Lock:** Synthesized offline Web Audio ambient sounds (**Brown Noise**, **Soft Rain**, **Tick** with volume slider), **Screen Wake Lock** support, and configurable **Break Over-time Alert**.
- **Live Exam Days Countdown (Hero Card):** Prominent Home screen countdown showing **DAYS · HRS · MIN · SEC** ticking live every second, color-coded urgency states (calm → closing in → final sprint), prep timeline progress bar, multi-exam switcher pills, motivation note, and a full **Manage Exams** modal (with quick presets like JEE Main, NEET UG, Boards, Finals).
- **Keyboard Shortcuts (Desktop/Tablet):** `Space` Start/Pause · `B` Switch Break/Study · `R` Reset.

### Revision Cards (Active Recall)
- **SM-2 Light Spaced Repetition:** `Due Today` filter chip with live count badge and 4-button recall grading (**Phir se / 10m**, **Hard / 1d**, **Yaad hai / 3d**, **Easy / 7d**) plus **Undo** for the last rating/swipe.
- **3D Flip Deck & Swipe Gestures:** Tap any card to reveal the answer, swipe horizontally (**← Review · Mastered →**), shuffle the deck, or toggle compact **List** view for quick management.
- **Mistake Notebook:** Dedicated filter chip (and live bottom-nav badge count) isolating only cards marked **Needs Review**.
- **Rich Card Format & Math Symbols:** Full add/edit/delete modal with `Formula`, `Definition`, `Mnemonic`, and `Note` types, optional **Hint** toggle, **`{{cloze}}`** fill-in-the-blank masking, and a 1-tap science/math symbol bar (`ε₀`, `μ`, `θ`, `π`, `∫`, `∮`, `√`, `±`, `→`, `²`, `³`, `⁻¹`, `α`, `β`, `Δ`, `λ`, `Ω`, `{{}}`).
- **Offline Diagram Images:** Attach compressed WebP/JPEG photos or diagrams stored locally in **IndexedDB**.
- **Tags, Bookmarks, Chapter Mastery & CSV I/O:** Star bookmarks, filterable `#PYQ`/`#Tricky`/`#Must Revise`/`#High Yield`/`#Formula` tags, collapsible **Chapter Mastery Progress** bars, and bulk **CSV / TSV** import & export.

### Analytics & Planner
- **Overview Tab:** Current & Best daily streaks, exact-day monthly SVG bar chart (28 / 29 / 30 / 31 days) comparing **Study Time** vs **Break Time** with a dashed **Daily Target line & goal-met markers**, subject-wise breakdown (`Month` / `All Time`), and **100% offline PNG, PDF & CSV exports**.
- **Trends Tab:** **Focus Efficiency %** (Study vs Break ratio), average session duration, **26-week Study Heatmap**, **Best Study Hours (24h)** chart, and **Mistake Trends** ranking weakest chapters.
- **Planner Tab:** **Exam Countdowns** manager, **Syllabus / Chapter Checklist** (`Not Started` → `Reading` → `Revised` → `PYQs Done`), **8 Milestone Badges**, and customizable **Points Rewards** where earned points can be redeemed.

### Quick Test Mode
- **Flexible Sprint Duration & Card Cap:** Choose `5m`, `10m`, `15m`, `20m`, `30m`, or custom minutes, and limit decks to `5`, `10`, `20`, or `All` cards.
- **Targeted Practice & Exam Controls:** Pick All Chapters, Mistake Notebook Only, or a specific Subject/Chapter; toggle **Prioritize Weak Cards**, **Strict Exam Mode** (disables pause & tracks average seconds per card), and **Answer Scratchpad**.
- **Score Summary & Test History:** End-of-test recall percentage, mastered/missed counts, **Retry Missed Cards** button, and persisted **Past Test History**.

### Themes, Privacy & Offline Architecture
- **100% Offline Local Storage:** `localStorage` + **IndexedDB** (`focusprep_db`) dual-layer storage with zero backend or account required.
- **Full JSON Backup & Restore:** Exports settings, flashcards, embedded compressed diagram images, SM-2 intervals, session history, syllabus, exams, and points with **Merge / Replace** validation and **Last Backed Up** tracking.
- **Custom Themes:** **AMOLED Pure Black (`#000000`)** toggle and **4 Study Accent Colors** (`Emerald`, `Ocean`, `Teal`, `Amber`).
- **Android App Shortcuts:** Long-press the Home Screen icon to jump directly into **Start Study Timer**, **Mistake Notebook**, or **Quick Test Sprint**.

---

## How to Download & Install

### Option 1: Direct Android APK Download (`FocusPrep.apk`)
1. Download [`FocusPrep.apk`](./FocusPrep.apk) directly from this repository (`452 KB`, signed v2/v3, Android 7.0+ / API 24–35).
2. Open `FocusPrep.apk` on your Android phone and tap **Install** *(allow "Install unknown apps" for your browser/file manager if prompted)*.
3. Exports (**PNG**, **PDF**, **CSV**, and **JSON Backup**) save directly to **`Downloads/FocusPrep/`** on your phone.

### Option 2: Install as a PWA (Android Chrome / iOS Safari)
> Service Workers and Home Screen installation require **HTTPS** (e.g., GitHub Pages, Cloudflare Pages, Netlify) or `localhost`.

- **Android (Chrome):** Open the hosted FocusPrep URL in Chrome → tap **Settings → Install FocusPrep** inside the app (or Chrome menu `⋮` → **Add to Home screen / Install app**).
- **iOS (Safari):** Open the URL in Safari → tap **Share** → **Add to Home Screen**.

### Option 3: Local Preview & Capacitor Android Build

```bash
# Quick local web preview (no build step required)
python3 -m http.server 4173

# Or stage clean www/ bundle and build APK locally with Capacitor 7
npm install
npm run build:web
npx cap add android        # first time only
npm run cap:sync
cd android && ./gradlew assembleDebug
```
Generated debug APK path: `android/app/build/outputs/apk/debug/app-debug.apk`

---

## Project Structure

```text
focusprep/
├── FocusPrep.apk                     # Signed offline Android APK (452 KB)
├── index.html                        # App shell & 4-tab bottom navigation
├── manifest.json                     # PWA manifest & Android shortcuts
├── sw.js                             # Cache-first offline Service Worker
├── capacitor.config.json             # Capacitor Android configuration
├── package.json                      # Capacitor 7 dependencies & scripts
├── scripts/prepare-web.mjs           # Stages clean web assets into www/
├── css/                              # tokens.css, layout.css, components.css
├── js/                               # 12 modular ES6 files (no bundler)
├── assets/                           # 192 / 512 / maskable / apple-touch icons
├── screenshots/                      # timer.png, cards.png, analytics.png, test.png
├── LICENSE                           # MIT License
└── README.md
```

---

## Tech Stack
- **Frontend:** Vanilla HTML5, CSS3 (custom design tokens + AMOLED theme), ES6 Modules (zero framework overhead)
- **Offline Storage:** `localStorage` + `IndexedDB` (`focusprep_db` for state & compressed diagram images)
- **Charts, Audio & Exports:** Dynamic SVG charts, Web Audio API synthesizer, HTML5 Canvas PNG export, pure-JS PDF writer, CSV export
- **Mobile Packaging:** PWA (`manifest.json` + `sw.js`) & **Capacitor 7** Android + GitHub Actions CI

---

## License

This project is open source and licensed under the **[MIT License](./LICENSE)**.
