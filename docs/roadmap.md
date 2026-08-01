# ShuttleOS AI — Roadmap

Milestones are delivered in order; each follows the full feature execution
workflow in the root project instructions (design → schema → API → UI →
tests → review → docs → integrate) before the next begins.

- [x] **M1 — Foundation**: project scaffolding, auth, roles/RLS model,
      tournament creation vertical slice.
- [x] **M2 — Registration**: player registration, CSV upload,
      duplicate detection, `tournament_registrations` schema. (Excel
      upload deferred — see `docs/milestones/m2-registration.md`.)
- [x] **M3 — Fixture Engine**: single elimination + round robin
      generation, `matches` schema. (Double elimination, Swiss, league,
      group stage deferred — see `docs/milestones/m3-fixture-engine.md`.)
- [x] **M4 — Court Scheduler**: court management, manual + automatic
      match assignment, walkovers. (Retirements, player substitution,
      rebalancing deferred — see `docs/milestones/m4-court-scheduler.md`.)
- [x] **M5 — Realtime Scoring**: per-match state machine (warmup/live/
      paused/completed), touch-optimized point scoring with undo,
      pause/resume, retirement, live Supabase Realtime sync. (Offline
      queue deferred to M13 — see `docs/milestones/m5-realtime-scoring.md`.)
- [ ] **M6 — Rally Event Capture**: shot/error taxonomy capture feeding
      analytics.
- [ ] **M7 — Broadcast Mode**: dedicated realtime display surface.
- [ ] **M8 — Spectator Mode**: public low-bandwidth app (brackets,
      standings, live scores).
- [ ] **M9 — Rating Engine**: original rating algorithm, confidence,
      stability.
- [ ] **M10 — AI Features**: fixture optimization, OCR registration
      extraction, AI reports/summaries, NL commands.
- [ ] **M11 — Statistics & Analytics**: player stats, tournament reports.
- [ ] **M12 — Organizer/Referee/Court Dashboards polish**, notifications,
      community management, admin console.
- [ ] **M13 — Offline Sync hardening**, PWA installability, performance
      pass, accessibility audit, production deployment hardening.

Each checked-off milestone links to its own `docs/milestones/mXX-*.md`
summary (completed work, files touched, decisions, tests, risks) once
delivered.
