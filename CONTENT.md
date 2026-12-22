# Content format

The app knows no practices of its own. Everything it shows comes from a content module, built from
the files under `content/` (and, optionally, a `content-pack.js` beside the built app, which adds to
it). `npm run build` merges the files in this order: `base.json`, every file in `practices/`
(alphabetical), then `seats.json`, `mantras.json`, `plans.json`, `courses.json`. `npm run check`
validates the result and names anything missing or dangling.

Lists are joined (an item with the same `id` replaces an earlier one) and lookup tables are merged,
so each school's file can carry its own glossary terms, icons, ratings and ladder.

## What belongs in the public library

A practice is in if a hospital wellness programme, an HR-run workshop or a mainstream app would teach
it as it is: secular, no lineage or belief needed, no teacher needed, and nothing physically risky.
Out: anything about energy bodies or spirits, devotional or ritual practice, breath holds longer
than a few seconds, hyperventilation, fasting, trance. Name sources neutrally ("Taught in MBSR",
"From ACT", "A yoga breathing practice"), never as claims.

Write for a reader who has never meditated: plain words, second person, short steps, one action per
step, no jargon without a glossary term. British-or-American spelling is fine; be consistent per file.

## Schools

`megaLabels` / `megaColors` name the schools (the library's categories). The public schools are:

| id | label |
|---|---|
| `meditation` | Settle and sit |
| `breathwork` | Calming breath |
| `body` | Body |
| `movement` | Mindful movement |
| `heart` | Heart |
| `mind` | Mind and focus |
| `moment` | In the moment |
| `rest` | Sleep and reflection |
| `everyday` | Everyday and creative |

## A practice

```json
{
  "id": "box-breathing",
  "title": "Box Breathing",
  "tag": "Calming breath • Paced",
  "mega": "breathwork",
  "icon": "breath",
  "keywords": "square breath four count calm stress navy",
  "quickCue": "In for four, hold for four, out for four, hold for four.",
  "source": "A paced breathing drill used in stress training",
  "caution": "If holding feels uncomfortable, shorten the holds or drop them.",
  "needs": ["calm", "focus"],
  "seats": ["chair", "cross-legged", "lying"],
  "prompt": "What changed between the first round and the last?",
  "general": {
    "setup": ["Sit upright with both feet on the floor", "Let the shoulders drop"],
    "movement": [
      { "t": "Breathe in through the nose for four", "s": 4 },
      { "t": "Hold, soft, for four", "s": 4 },
      { "t": "Breathe out through the mouth for four", "s": 4 },
      { "t": "Hold empty for four", "s": 4 }
    ],
    "mistakes": ["Gripping the throat during the hold", "Forcing the breath bigger than comfortable"]
  },
  "stepMode": "cycle",
  "pacer": [4, 4, 4, 4],
  "stages": [
    { "name": "Four-count box", "goal": { "sessions": 5, "minutes": 3 }, "check": "Did the counts stay even all the way through?" },
    { "name": "Five minutes", "goal": { "sessions": 5, "minutes": 5 } },
    { "name": "Five-count box", "goal": { "sessions": 5, "minutes": 5 }, "check": "Did the longer holds stay comfortable?" }
  ],
  "variations": [
    { "id": "box-4", "title": "Four-Count Box", "best": "Start Here", "cue": "Even sides.", "movement": ["…"], "programming": { "Time": "3 min" }, "pacer": [4, 4, 4, 4] }
  ]
}
```

Fields:

- `id` (kebab-case, unique), `title`, `tag` (`School • Kind`), `mega` (a school id), `icon` (a key in
  `icons`), `keywords` (search words), `quickCue` (one or two sentences: the whole practice in brief).
- `source`: where it comes from, neutrally worded. `caution`: who should take care, and how.
- `needs`: any of `calm`, `focus`, `sleep`, `kind`, `energy`, `reset` (the "I want to…" filters).
- `seats`: ids from `seats.json` that suit the practice; the first is the default.
- `prompt`: an optional reflection question shown after the sit; the answer joins the session note.
- `general`: `setup`, `movement` (the atomic steps the timer walks through) and `mistakes`.
- **Steps** are plain strings, or `{ "t": "text", "s": 4 }`, where `s` is the step's length in
  seconds at the practice's default length.
  - `stepMode: "scale"` (the default): the steps run once, stretched or squeezed to the timer's
    length in proportion to their `s` (steps without `s` share equally).
  - `stepMode: "cycle"`: the steps repeat for the whole sit at their exact seconds (a breath count).
- `pacer`: `[in, hold, out, hold]` seconds. The timer shows a breathing circle at that pace.
- `motion` (required): what the shared gold figure (GymTracker's `figure.js`) does for this practice, as
  `name[:opt[=value][,opt…]]`, with up to three choices joined by `|`. The app shows the first one the figure
  can do, so ask for a movement GymTracker has not made yet and give today's stand-in after it:
  `"mudra:kind=heart|seat"`, `"taichi:form=cloud"`, `"walk:kind=kinhin|run:walk"`. A plain `seat` sits in the
  reader's own chosen seat in the timer. `node tools/motions.mjs <content> --write` fills in any that are
  missing (a content folder's own `motion-rules.json` can steer it), and the build refuses a practice without one.
  The movements asked of GymTracker are listed in `tools/motions.mjs` (`WANTED`).
- `stages`: progression within the practice, easiest first. Each has a `name`, a `goal`
  (`sessions`: how many qualifying sits; `minutes`: the shortest sit that counts) and an optional
  `check`: a yes-or-no question asked after the sit; only a "yes" counts toward the goal.
- `variations`: as before (`id`, `title`, `best`, `cue`, `setup`, `movement`, `mistakes`,
  `programming` with `Time`, `tip`, `warning`), and each may carry its own `pacer` and `stepMode`.
  `programming.Time` sets the suggested length.

## Ladders

Each school orders its practices from first to last: `"ladders": { "heart": ["gratitude", "loving-kindness", …] }`.
The Path tab recommends the next rung once the one before is done (its last stage reached, or five
sits if it has no stages). Nothing is ever locked: every practice stays open in the library.

## Seats (`seats.json`)

```json
{
  "id": "half-lotus",
  "title": "Half Lotus",
  "rung": 5,
  "suits": "Open hips, after quarter lotus is easy on both sides.",
  "props": ["Firm cushion, 10 to 15 cm", "Mat or folded blanket under the knees"],
  "enter": ["Sit on the front third of the cushion", "…"],
  "exit": ["Lift the top foot down with both hands", "…"],
  "checks": ["Both knees rest on the ground or a support", "…"],
  "aches": [{ "issue": "Pain inside the knee", "fix": "Come out now. Go back to quarter lotus; open the hips first." }],
  "prep": [{ "exId": "hip-opening-sequence" }, { "text": "Seated butterfly, 2 minutes" }],
  "avoid": ["Knee injury or surgery in the last year", "…"],
  "requires": { "seat": "quarter-lotus", "minutes": 20, "sits": 5 }
}
```

`rung` orders the readiness ladder (chair 0 … full lotus last). `requires` is what the ladder asks
before it suggests this seat: that many pain-free sits of at least that many minutes in the seat
below, on both sides where a seat has sides. Knees are protected first: every cross-legged seat says
plainly that the rotation must come from the hips, and that knee pain means stop.

## Mantras (`mantras.json`)

```json
{
  "mantraBank": {
    "intentions": [
      { "id": "calm", "label": "Calm", "words": ["calm", "ease", "still"], "pairs": [["breathing in, I calm", "breathing out, I smile"]], "phrases": ["I can let this be"] }
    ],
    "sounds": [{ "text": "ah", "note": "An open, easy sound" }]
  }
}
```

Secular words and phrases only. `pairs` are two halves for the in-breath and out-breath.

## Plans and courses

`plans.json` holds `seedPlans` (one session: `{ id, name, desc, steps: [{ exId, varId, min }] }`).
`courses.json` holds `courses`, a day-by-day programme:
`{ id, name, desc, days: [{ title, note, steps: [{ exId, varId, min }] }] }`. One day unlocks per
calendar day.
