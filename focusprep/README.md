# FocusPrep

**FocusPrep** is a mobile-first, dark-mode, offline-first **Active-Recall Revision & Deep-Work Study Tracker** built as an installable Progressive Web App (PWA) and ready for Android packaging with **Capacitor**.

All study logs, flashcards, diagrams, exam countdowns, syllabus checklists, streaks, and points are stored **100% locally on your device** using `localStorage` + `IndexedDB` — no account, no backend, no tracking.

![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)
![PWA Ready](https://img.shields.io/badge/PWA-Offline--First-38bdf8.svg)
![Capacitor Android](https://img.shields.io/badge/Android-Capacitor%207-0f172a.svg)

---

## Features

### 1. Study Timer (Home)
- **Stopwatch & Pomodoro Presets:** `Free`, `25 / 5`, `50 / 10`, and `90 / 20` with accurate `Date.now()` elapsed deltas (stays exact when your screen locks or tab sleeps).
- **Mode-Reactive Visuals:** Clean emerald/blue accent during **Deep Study**; timer card, border, progress ring, and nav accent shift clearly to **red** during **Break Mode**.
- **Focus Points System:** Earn **`+10 pts`** for every 10 minutes of focused study, displayed live in the top header with chime + haptic feedback.
- **Session Intent & Timeline:** Optional goal note per session, compact **Today's Sessions** start–end timeline, manual offline time entry (`+ Add Log`), and **Undo** after reset.
- **Focus Tools:** Synthesized offline ambient audio (**Brown Noise**, **Soft Rain**, **Tick** with volume slider), **Screen Wake Lock**, and configurable **Break Over-time Alert**.
- **Keyboard Shortcuts (Desktop):** `Space` Start/Pause · `B` Switch Break/Study · `R` Reset.

### 2. Revision Cards (Active Recall)
- **SM-2 Light Spaced Repetition:** `Due Today` queue with 4-button recall grading (**Phir se / 10m**, **Hard / 1d**, **Yaad hai / 3d**, **Easy / 7d**) and **Undo** last rating.
- **Interactive 3D Deck:** Tap to flip, horizontal touch swipe (**← Review / Mastered →**), Deck Shuffle, and compact List/Manage view.
- **Mistake Notebook:** Dedicated filter chip (with live bottom-nav badge count) showing only cards marked **Needs Review**.
- **Rich Study Cards:** Subject & chapter filters, search, `#tags` (`PYQ`, `Tricky`, `Must Revise`, `High Yield`, `Formula`), star bookmarks, optional hints, **`{{cloze}}`** fill-in-the-blank masking, and **offline diagram image attachments** (compressed & stored in IndexedDB).
- **Math & Science Symbol Toolbar:** 1-tap insertion (`ε₀`, `μ`, `θ`, `π`, `∫`, `∮`, `√`, `±`, `→`, `²`, `³`, `⁻¹`, `α`, `β`, `Δ`, `λ`, `Ω`, `{{}}`).
- **Chapter Mastery Bars & CSV I/O:** Per-chapter mastery % tracker plus bulk CSV/TSV import and export.

### 3. Analytics & Planner
- **Overview:** Current & Best daily streaks, exact-day monthly bar chart (28 / 29 / 30 / 31 days) showing **Study Time**, **Break Time**, and dashed **Daily Target line**, subject-wise breakdown, and **100% offline PNG, PDF & CSV exports**.
- **Trends:** **Focus Efficiency %** (Study vs Break ratio), average session length, **26-week Study Heatmap**, **Best Study Hours (24h)** chart, and **Mistake Trends** (weakest chapters).
- **Planner:** **Exam Countdowns** (next exam pinned to Home), **Syllabus / Chapter Checklist** (`Not Started` → `Reading` → `Revised` → `PYQs Done`), **8 Milestone Badges**, and customizable **Points Rewards**.

### 4. Quick Test
- Timed active-recall sprints: **`5m`**, **`10m`**, **`15m`**, **`20m`**, **`30m`**, or custom minutes.
- Select pool (All Chapters, Mistake Notebook, or specific Subject/Chapter) and card limit (`5`, `10`, `20`, `All`).
- **Prioritize Weak Cards**, **Strict Exam Mode** (disables pause & tracks average seconds per card), optional **Answer Scratchpad**, and persisted **Past Test History**.

### Themes, Privacy & Offline Backup
- **AMOLED Pure Black (`#000000`)** toggle + **4 Study Accent Colors** (`Emerald`, `Ocean`, `Teal`, `Amber`).
- **Full JSON Backup & Restore** (includes flashcards, compressed diagram images, SM-2 intervals, session history, syllabus, exams, and points) with merge/replace confirmation and **Last Backed Up** reminder.
- **PWA App Shortcuts:** Long-press the Home Screen icon on Android to jump straight to **Start Study Timer**, **Mistake Notebook**, or **Quick Test Sprint**.

---

## Project Structure

```text
focusprep/
├── index.html                  # App shell & 4-tab viewport
├── manifest.json               # PWA manifest + Android shortcuts
├── sw.js                       # Offline cache-first Service Worker
├── capacitor.config.json       # Capacitor Android configuration
├── package.json                # Capacitor deps & helper scripts
├── scripts/
│   └── prepare-web.mjs         # Copies clean static app into www/
├── .github/
│   └── workflows/
│       └── build-apk.yml       # Auto-builds debug APK on push
├── css/                        # tokens.css, layout.css, components.css
├── js/                         # Modular ES6 app (no bundler required)
├── assets/                     # 192/512/maskable/apple-touch icons
├── LICENSE                     # MIT License
└── README.md
```

---

## Quick Start (Local Preview)

No build step is required to run FocusPrep as a web app:

```bash
# Option 1: Python
python3 -m http.server 4173

# Option 2: Node
npm run build:web
npm run serve
```

Open `http://localhost:4173` in your browser.

---

## Install as a PWA on Your Phone

> **Note:** Service Workers and Home Screen installation require **HTTPS** (e.g., GitHub Pages, Cloudflare Pages, Netlify, or Vercel) or `localhost`.

### Android (Chrome)
1. Deploy the app files (`index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `assets/`) to an HTTPS host such as **GitHub Pages**.
2. Open the live URL in **Chrome**.
3. Tap **Settings → Install FocusPrep** inside the app, or tap Chrome's menu (`⋮`) → **Add to Home screen / Install app**.

### iOS (Safari)
1. Open the live HTTPS URL in **Safari**.
2. Tap the **Share** button → **Add to Home Screen**.

---

## Capacitor Android Setup (Build APK Locally)

### Prerequisites
- **Node.js 20+**
- **Java JDK 21** (e.g., Eclipse Temurin)
- **Android Studio** (with Android SDK & Platform Tools)

### Step-by-Step Setup

1. **Install Capacitor dependencies:**
   ```bash
   npm install
   ```

2. **Stage the clean web bundle into `www/`:**
   ```bash
   npm run build:web
   ```

3. **Add the Android platform (first time only):**
   ```bash
   npx cap add android
   ```

4. **Sync web assets into the Android project:**
   ```bash
   npm run cap:sync
   ```
   *(Run `npm run cap:sync` anytime you update HTML/CSS/JS files.)*

5. **Build the Debug APK:**
   - **Via CLI (Gradle):**
     ```bash
     cd android
     ./gradlew assembleDebug
     ```
     APK output path:
     ```text
     android/app/build/outputs/apk/debug/app-debug.apk
     ```
   - **Via Android Studio:**
     ```bash
     npm run cap:open:android
     ```
     Then click **Build → Build Bundle(s) / APK(s) → Build APK(s)** or run directly on a connected device/emulator.

6. **Optional — Custom Android Launcher Icons:**
   If you want Capacitor to replace the default Android adaptive launcher icons using FocusPrep's artwork:
   ```bash
   npm install -D @capacitor/assets
   # Copy assets/icon-512.png to resources/icon.png (recommended 1024x1024)
   npx capacitor-assets generate --android
   npx cap sync android
   ```

---

## Automatic APK Build via GitHub Actions

This repository includes [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml).

1. Push your code to the **`main`** (or **`master`**) branch on GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial FocusPrep open-source release"
   git branch -M main
   git remote add origin https://github.com/<your-username>/focusprep.git
   git push -u origin main
   ```
2. Open your repository's **Actions** tab on GitHub (or click **Run workflow** manually via `workflow_dispatch`).
3. Wait for **Build Android Debug APK** to complete.
4. Download the **`focusprep-debug-apk`** artifact zip, extract `app-debug.apk`, transfer it to your Android phone, and install it (enable *"Install unknown apps"* for your browser/file manager if prompted).

> **Note:** Debug APKs are signed with Gradle's debug key for personal testing. For Google Play publishing, generate your own release keystore and run `./gradlew assembleRelease` / `bundleRelease`.

---

## Tech Stack
- **Frontend:** Vanilla HTML5, CSS3 (custom design tokens + AMOLED theme), ES Modules (zero framework/bundler overhead)
- **Offline Storage:** `localStorage` + `IndexedDB` (`focusprep_db`)
- **Offline Audio & Exports:** Web Audio API synthesizer, SVG charts, HTML5 Canvas PNG export, pure-JS single-page PDF writer, CSV export
- **Mobile Packaging:** PWA (`manifest.json` + `sw.js`) + Capacitor 7 Android

---

## Contributing
Contributions, bug reports, and feature PRs are welcome!
1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep changes offline-first and dependency-light.
3. Bump `CACHE_NAME` in `sw.js` whenever updating cached assets.
4. Open a Pull Request describing your changes.

---

## License
Released under the [MIT License](LICENSE).
