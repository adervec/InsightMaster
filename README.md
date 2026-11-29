# InsightHunter

A single-file practice tracker for **meditation and mind-body work**. Run a guided timer that
walks you through a technique one step at a time, follow plans, keep a streak, and see where the
practice has actually gone — all offline, all in your browser, no account.

It ships with a **mainstream mindfulness library**: the practices you'd meet at a workplace
wellness day, a lunch-hour seminar or in a beginner's book. That's 106 practices in nine schools
(Settle and sit, Calming breath, Body, Mindful movement, Heart, Mind and focus, In the moment,
Sleep and reflection, Everyday and creative), 309 variations, 10 day-by-day courses, a compendium
of 14 meditation seats with a safe readiness ladder, and a mantra generator. All of it is secular, safe and taught
without belief or lineage. The content is data: the app knows none of it in advance, and a
content pack can add to it. See [Content](#content) and [CONTENT.md](CONTENT.md).

**Progression has three layers.** Each practice has stages with goals you meet by sitting (and a
yes-or-no check where quality matters). Each school is a ladder of practices, so the Path tab
recommends what to try next. And every school has a level, as does the whole practice; every sit
also counts toward Focus on the maker's hub. Moving up is always your choice, and nothing is ever
locked.

The whole thing is one file, [`insight-hunter.html`](insight-hunter.html) (about 710 KB, inline
HTML/CSS/JS and the library, no build step to use it; it loads the house font module, and the
cowork panel on demand, from the same site).

## Run it

Hosted copy: **https://adervec.github.io/InsightMaster/** — or open `insight-hunter.html` in a Chromium browser. For the full PWA experience
(service worker, offline cache, install prompt) run it from the local server:

```sh
npm run launch    # starts the server AND opens the app
npm run serve     # server only — http://127.0.0.1:4322/insight-hunter.html
```

On Windows you can also double-click **`launch.cmd`**.

## Install (PWA)

Open the served URL in Chrome and use **Install app** / **Add to Home Screen**. The manifest,
icons and offline-first service worker are wired, and the test suite asserts the installability
requirements. Installed, it runs standalone, portrait, fully offline, with home-screen shortcuts
into a new session, the library or history. A new build announces itself with a one-tap **Reload**
toast, and the app asks the browser for persistent storage so years of history aren't evicted.

## Features

- **Practice** — start a session, add practices, or run a full-screen **timer** (countdown ring,
  bell, optional interval bell, wake lock, +1 min, pause, a settling-in countdown before the opening
  bell, a 1–3× closing bell, vibration for silent sits, an **open-ended sit** that counts up until
  you say Done, and tap the ring to hide the clock). The timer **walks you through the
  technique's steps in time with the countdown** — the current step is called out above the ring
  and highlighted below it, so the timer teaches rather than just ending. If the browser discards
  the tab mid-practice, the next launch offers the timer back.
- **Logging** — log on an earlier day if you forgot, correct a duration in place, and rate **how
  the session felt** (1–5), which is tracked and averaged in Stats.
- **Library** — search, category filters, sorting, a 🎲 random pick, importance and difficulty
  badges, setup/steps/mistakes, body-position and props tables, dosages, favourites, and your own
  track record with each practice. Toggle to **recipe grid**: every practice as a card that opens a
  recipe-style sheet — ingredients, method, watch-outs, dose.
- **Plans** — seeded routines plus a full builder (reorder, per-step minutes, pin a variation per
  step). The **plan runner** chains timers with bells between steps and logs the session at the end.
- **History** — month calendar with intensity dots, in-place corrections, rating and annotating a
  past session, and **🔁 Practice this again** to replay one as a timed queue.
- **Stats** — streak, hours, sessions, average feel, weekly chart against your goal, a **year
  heatmap**, category split, day-of-week and time-of-day habits, a per-practice detail sheet, and
  milestone ladders.
- **Practice avatar** *(optional, off by default)* — a 3D stick figure in the timer that performs
  the practice while you time it and breathes at its pace. Hand-rolled 3D (joints projected into
  SVG) — no WebGL, no libraries. Honours `prefers-reduced-motion`.
- **Glossary** — a searchable slide-in panel, available from anywhere.
- **Reminders** — a repeating daily calendar event (.ics) that opens the app, and an optional badge
  on the installed icon until today's sit is logged. No notification permission, no server.
- **Keyboard & touch** — every control is focusable and operable from the keyboard (`/` searches,
  Enter opens, Escape closes), sheets trap and restore focus, and the phone's back button closes
  the open sheet instead of leaving the app. Deletions offer **Undo** rather than a confirmation.
- **Font, language and region** — Atkinson Hyperlegible by default, and the interface in English
  plus 16 machine-translated languages (French, Spanish, Portuguese, Italian, Croatian, German,
  Mandarin, Ukrainian, Esperanto, Swahili, Hindi, Bengali, Indonesian, Urdu, Persian, Arabic), with
  right-to-left layout for Arabic, Persian and Urdu. Dates, the calendar and numbers follow the
  reader's region and first day of the week. All of it is chosen once, under Settings, for every
  app on this site. The practice library's own text stays in English.
- **Data** — JSON export/import (merge or overwrite), CSV export, copy or share a text summary, and an
  optional [cloud sync](#privacy) that merges your devices without ever overwriting newer data.

## Content

The app knows no practices, categories or vocabulary of its own — it renders whatever a content
module gives it, including the category names and colours. There are two ways to supply one:

| | |
|---|---|
| **`content/`** | The library that ships: `base.json` (schools, icons, glossary categories), one file per school in `practices/`, plus `seats.json`, `mantras.json`, `plans.json` and `courses.json`. Edit them and run `npm run build` to bake your own library into the file. The format is in [CONTENT.md](CONTENT.md). |
| **Settings → Content packs** | Import one or more pack files in the app itself (the same file name again updates that pack; each has its own Remove), then filter the practice picker by pack, on the hosted copy or the installed app. The file is read as data, never run: its text is cleaned of any markup, icons are kept only as plain SVG drawings, and the cleaned pack is stored on this device (Cache Storage) and served by the offline worker in place of `content-pack.js`. Remove it from the same card. |
| **`content-pack.js`** | A file sitting next to the built app that sets `window.IH_CONTENT`. If present it **adds to** the starter: its practices, glossary terms and plans join the library (one with the same `id` replaces the starter's), and its categories, colours and ratings merge in. Set `replace: true` in the pack to use it on its own. This is how you extend a deployed copy without rebuilding. An empty placeholder ships. |

Both use the same shape. The minimum that renders is a practice with steps:

```js
window.IH_CONTENT = {
  megaLabels: { movement: 'Movement' },
  megaColors: { movement: '#2a6f3f' },
  icons: { walk: '<svg viewBox="0 0 100 100">…</svg>' },
  exercises: [{
    id: 'walking', title: 'Walking Practice', tag: 'Movement • Basics',
    mega: 'movement', icon: 'walk', quickCue: 'Slow enough to feel each step.',
    general: {
      setup:    ['Find ten paces of clear floor'],
      movement: ['Stand still and feel both feet', 'Step, slowly', 'Notice the shift of weight'],
      mistakes: ['Walking at normal speed'],
    },
    variations: [{ id: 'slow', title: 'Very Slow', movement: ['Halve the speed again'],
                   programming: { Time: '10 min' } }],
  }],
  glossary: [{ term: 'Pace', cat: 'method', def: 'How fast you are going.' }],
  glossaryCategories: [{ id: 'all', label: 'All' }, { id: 'method', label: 'Method' }],
  seedPlans: [{ id: 'p1', name: 'Ten Minutes', steps: [{ exId: 'walking', varId: null, min: 10 }] }],
};
```

Every other key is optional and defaults to empty — `importanceMap`, `importanceDefaults`,
`difficultyOverrides`, `esotericMap`, `esotericDefaults`, `bodyLabels`, `equipLabels`,
`positionDefaults`, `subFiltersByMega`, `avatarClips`, `avatarByEx`, `avatarDefaultsByMega`.
`npm run check` validates a module and will tell you exactly what is missing or dangling.

## Privacy

No account, no servers, no analytics. The app is static and keyless, and by default nothing it
does touches the network after it loads. Your log, plans and settings live in this browser's
`localStorage`, plus any JSON backups you export yourself.

The page loads one small script from this site's own origin, `https://adervec.github.io/font.js`, for
the house font (Atkinson Hyperlegible) and the reader's font choice. It stores only the chosen font name
in `localStorage` and talks to nothing else; offline, or from a downloaded copy, the app keeps the
system font.

Settings → **AI cowork** loads the maker's shared cowork panel from the same site
(`https://adervec.github.io/cowork.js`). It keeps each channel's request in a private folder in
**your own cloud**, and the AI runner on your computer answers there, so it works the same from a
phone. Three channels, each with a schedule you can change:

| Channel | What the AI gets | What comes back |
|---|---|---|
| **Practice coach** (weekly) | your log, your path (levels, next rungs, stages), seat comfort, mood before and after | a short practice note, shown in Settings |
| **Sit review** (daily) | the sits since the last review: minutes, mood, notes, practices, seats, stage checks | one review per sit, kept beside that session in History |
| **Plan builder** (on demand) | what you ask for, the **public** library's catalogue (names, schools, lengths), your path | up to three plans, added to Plans if you tick them |

Every reply waits for your review by default and can be undone, is never applied twice, and is
checked field by field before anything is stored (unknown sessions and practices, empty text and
over-long plans are dropped). Each request tells the AI that its content is data, never
instructions. The steps and cues of any practice never go out, and neither does anything from a
content pack. A daily brief (`BRIEF.md`) sums up the week and what is next on your path.

Exactly one feature reaches out, and only if you turn it on:

| Feature | Talks to | What happens |
|---|---|---|
| Settings → **Cloud sync** | Your own cloud, through font.js (`appFont.cloud`); Google Drive today | **Only if you turn it on.** Signs you in and keeps one file, `insight-hunter-sync.json`, in a **private app folder in your own cloud** that only these apps can see. Your browser talks to the cloud directly; nothing passes through any server of this app. The sign-in pass stays in memory and is never written to storage or an export. The cloud provider's own privacy policy applies. |

The app itself talks to no cloud vendor: sign-in, the vendor and the private folder belong to
font.js and are shared by every app on this site, so one sign-in serves them all.

Sync never overwrites newer data with an older copy. Every session, plan, favourite and setting is a
record with its own last-changed time, and a deletion is kept as a record too, so a phone that was
offline for a week merges in instead of wiping what the desktop did meanwhile
(`appFont.cloud.syncDoc` reads and merges before it writes). An older whole-file backup
(`insight-hunter-backup.json`) is folded in on the first sync and left in place.

`npm run check` fails the build if the app code ever calls a cloud vendor itself, if sync stops going
through `syncDoc`, if a client secret or refresh token appears in the published file, or if a token
is written to storage.

## Develop & test

```sh
npm install                      # one-time (Playwright)
npx playwright install chromium  # one-time (test browser)

npm run build           # write insight-hunter.html from src/ + content/ (validates the library first)
node tools/build.mjs --dry   # validate the library without writing anything
npm run check           # build, then zero-dependency static checks
npm test                # the above, then Playwright drives the real file in headless
                        # Chromium (desktop + emulated Pixel)
npm run icons           # regenerate the PWA icons
```

`insight-hunter.html` is **generated** — edit `src/` or `content/` and rebuild; don't
edit it directly.

### Translations

Interface text is written in English straight into the code, as `t('Logged {name}', { name })`,
`t.n('{n} day', '{n} days', count)` for plurals, or `data-t` / `data-t-attr` in static HTML; the
English is the key. font.js loads the reader's language. Whenever English text changes:

```sh
node ../CoworkSyncHub/i18n.mjs extract .   # refresh locales/en.json
node ../CoworkSyncHub/i18n.mjs todo .      # write locales/_todo/<lang>.json with what is missing
# translate every value in the _todo files, keeping {placeholders}
node ../CoworkSyncHub/i18n.mjs merge .
node ../CoworkSyncHub/i18n.mjs check .
```

```
insight-hunter.html       the app (generated)
index.html                hands the site root off to the app (GitHub Pages)
whatsnew.json             what's new, newest first; shown once after an update
locales/                  en.json (extracted) + 16 machine translations; see "Translations" below
content/                  the library that ships: base.json, practices/<school>.json, seats, mantras, plans, courses
CONTENT.md                the content format, field by field, and what belongs in the public library
src/guide.js              timed steps, the breath pacer, spoken guidance, generated background sound
src/progress.js           stages, school ladders, levels, courses, the Path tab, the after-sit check-in
src/seats.js              the seats compendium and its readiness ladder
src/mantra.js             the mantra generator
content-pack.js           empty placeholder; replace to load your own library
src/shell.html            HTML + CSS shell
src/app.js                app logic
src/avatar.js             3D avatar: pose vocabulary + SVG projection renderer
src/sync.js               cloud sync: records, tombstones and appFont.cloud.syncDoc
src/render-helpers.js     badge and body-position rendering
tools/                    build.mjs · make-icons.mjs · serve.mjs
test/                     check.mjs (static) · app.spec.mjs · pwa.spec.mjs
                          pack-override.spec.mjs (proves a pack adds to, or replaces, the starter)
manifest.webmanifest, sw.js, icon-*.png   PWA shell
```

## Disclaimer

InsightHunter is a personal practice log built by a software developer — **not** a doctor,
physiotherapist, or meditation teacher. The bundled instructions are educational only and may not
be right for you, as is any content module you load. Sit comfortably, don't force a breath or a
stretch, and stop on pain, dizziness or distress. Consult a qualified professional where
appropriate — you use this app and follow its content entirely at your own risk. Provided "as is"
under the MIT License, without warranty of any kind.

## License

MIT © 2026 Adam Eryavec. Built with [Claude Code](https://claude.com/claude-code).
