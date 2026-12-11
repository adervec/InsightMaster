# Overlaps

Places where this app and another app, or the hub, hold the same data, do the same job, or could
feed each other (house standard 27). Written down, not acted on: building one is the maker's call,
after a plan. The hub's register is `../CoworkSyncHub/OVERLAPS.md`.

Reviewed: 2026-12-11

- [idea] InsightMaster + GymTracker: recovery metrics from the wearable and meditation sits are both "recovery" -> the hub's VIT and PSI could read both; no app change (from the hub register)
- [idea] ChessRetabled + HandwritingHelper + learning-pit + InsightMaster + hub: each keeps its own day streak, while the hub moved to weeks on target -> decide whether app streaks stay, or read the hub's weekly targets (from the hub register)
- [idea] InsightMaster + hub: both want reminders -> one reminder mechanism (the hub's calendar file, not yet built); InsightMaster's daily .ics download would be the first user of it (from the hub register)
- [idea] InsightMaster + GymTracker + WorkoutTimer: each runs a countdown with bells, interval cues, wake lock and recovery after the tab is discarded -> one timer-and-bell helper in font.js (WebAudio bell, vibration, wake lock, resume after reload)
- [idea] InsightMaster + GymTracker: InsightMaster began as a GymTracker port, so the plan builder, history calendar, year heatmap and milestone ladders exist twice -> shared stats widgets in font.js, each app passing its own numbers
- [idea] InsightMaster + Tachyread + SpeechImprover: InsightMaster's planned spoken guidance (read each step aloud) is text-to-speech, which Tachyread already does -> one speak helper in font.js using the browser's own voices, so voice choice is picked once for every app
- [idea] InsightMaster + GymTracker: stretching, mobility and yoga-style flows could sit in both libraries -> keep mind-body practice in InsightMaster and physical training in GymTracker; if both need a practice, one app owns a `shared-practices.json` and the other reads it
- [idea] InsightMaster + hub: the before-and-after mood check-in planned for sits is a daily wellbeing signal other apps and the hub's character sheet could use -> InsightMaster owns a `shared-mood.json` the hub reads
- [dropped] InsightMaster + hub: the hub's character sheet has no FTH stat, and every sit counts as "focus" (all PSI) -> InsightMaster's planned schools (calm, focus, heart, body, contemplative) could send a kind per school, and the hub could add FTH for contemplative and heart practice; needs a new ledger kind and stat in portal.py. Dropped 2026-11-28: the maker does not want an FTH stat; sits stay as Focus (PSI)
- [done] (build 14, 2026-11-28: figure.js is live at adervec.github.io/GymTracker315/figure.js and InsightMaster loads it for practices that name a `motion`; build 15, 2026-11-29: seats sit too; build 16, 2026-12-06: the timer figure is gold too and src/avatar.js is gone) InsightMaster + GymTracker: GymTracker's gold male and female figures (posing rig with two-bone IK and joint angles, 100 movement types, Reel camera, GIF export) are coming to InsightMaster, whose own src/avatar.js stick figure has 10 poses -> extract the rig and surfaces into one shared figure script on adervec.github.io (beside font.js), GymTracker and InsightMaster both load it, and each app supplies only its own movement data; InsightMaster then retires src/avatar.js
- [idea] InsightMaster + GymTracker: both now have a study podcast (unread items spoken in a row, marked read when heard; GymTracker's feat 274/275, InsightMaster's src/study.js) -> one shared listener in font.js (queue, chunked speech, resume, read marks), each app passing its own items.
