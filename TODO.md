# TODO / known open items

> **Bug lifecycle (see NOTES.md rule #11):** newly discovered bugs and every
> fix attempt are recorded here. Once accepted, their evidence moves to
> `BUG_HISTORY.md`.

## Open work

- **Owner requests 2026-12-21 (implemented 2026-12-23, released in v1.016, awaiting
  acceptance; web only).** A: status card during a run; B: new mouse/touch icons
  at the bottom right of the 3D view; C: programs of a real TNC 640 load
  (NOTES rule 28). Tested only with programs written from the manuals: try some
  real `.H` files. Known gaps: INCH programs, tool axis X/Y, arcs outside the
  XY plane, `PATTERN DEF` and `CONTOUR DEF` are not simulated.

- **C67 / GitHub #50 — Better edge visibility (shipped in v1.015, issue
  closed; phone check pending).** Request: black edges for better contrast.
  Cause: only the uncut blank had a dark grey outline, hidden at the first
  cut; the machined part had no lines, and in the light theme grey stock sat
  on a grey background. Attempt 1 (v1.015): black blank
  outline plus a screen-space pass drawing black lines at silhouettes, depth
  steps and creases. Owner: black lines look harsh; a chamfered edge without a
  line looks better. Attempt 2: white highlight / soft shadow; owner: too
  faint. Attempt 3 (v1.015): dark lines through an edge mask and a narrow 3x3
  filter (smooth, ~1.3 px; 1.5 px was too thick), no line on chamfers wider
  than one voxel. Owner liked it (2026-12-03) and chose Settings → 3D edges,
  off by default. Pending: phone check (frame rate). Android: see the backlog.

- **Audit 2026-11-26 (owner's `audit_tncsim_org.md`) — open findings.**
  Confirmed and fixed in v1.015 (see the changelog): H2 Q popup, M2, M4, M5,
  part of L2 and L3. Still open:
  - H1: Android has none of the v1.011 escaping and parser fixes; port them
    first (Android backlog).
  - H3: the legacy Worker `/api/report` still holds `GITHUB_TOKEN` and has
    no rate limit. `localhost` in `ALLOWED_TURNSTILE_HOSTNAME` is the
    WebView host of the old Android clients, so removing it breaks them.
    Owner decision: answer 410 once no Play version calls it, or add a
    Cloudflare rate-limit binding; `web/turnstile-config.js` (unused by the
    web) goes with it.
  - M1: L01 task 1 (free comment, every key dimmed, no keyboard on a phone)
    looks stuck; per-task analytics would show where learners stop. Lesson
    decision first (`docs/learn-lesson-guide.md`).
  - M3: German texts missing in core panels: keypad headings, guided panel
    buttons, tool table, Problems, Measure, status line, confirm dialogs,
    Help headings.
  - M6: `REFINE_WORKER_CODE` string and its `eval()` fallback duplicate the
    cutting and Marching Cubes code and block a strict `script-src`.
  - L1: unused lesson `slides`; `/examples/` is precached and in the sitemap
    although the app no longer links it (owner decision); unused global
    `field()` and `toolDelete()` in `tool-table.js`.
  - L2/L3 rest: the static Cycle 208 learn page still says circular pocket
    (`scripts/generate-learn-pages.mjs` and DE); sitemap `lastmod` dates;
    three light-theme CSS layers; Google Fonts not self-hosted; native
    `confirm()` in `learnResetProgress()`.

- **Android backlog — what the app is missing (port with the next Android
  update, owner decision 2026-11-22).** Compared 2026-11-22: web `main` v1.014
  (`daa469b`) with `tnc-sim-android` `main` (`9bd254a`, build 1.0.120,
  Play 1.0.8 / code 9). Android holds the web v1.000 Learn cards and UI, the
  October audit base (`19178f9`) and the collision fix (`57e3ddd`); it has
  none of the following. Details per version: `docs/history/changelog.md`.
  - *Before v1.000, skipped by the port:* `27c7223` stock colour independent of
    theme (`render3d`); `01b16f4` path invalidation, Refine cancel/lifecycle and
    cutter meshes (`parser-engine`, `render3d`, `sim-controls`, `tool-table`).
    `7516004` left one copy line each in `help-popups` and `tool-table`.
    Port `01b16f4` before v1.013, which builds on its `isCurrentRefine()`.
  - *v1.001, v1.002:* Learn practice lock, next lesson, task review, C63
    (`learn-tutorial`, `data-tables`, `editor-core`, `field-editing`).
  - *v1.003–v1.006, v1.008, v1.010:* lessons L02–L06 and L09, C65
    (`data-tables`, `learn-tutorial`).
  - *v1.007, v1.009:* C64 tap and Enter in the mobile field editor. Web code is
    in `web/app.js`; check whether Android's own keyboard needs it at all.
  - *v1.011:* parser fixes and escaping of program/file text (`parser-engine`,
    `editor-core`, `field-editing`, `qparam-panel`, `sim-controls`, `view2d`).
  - *v1.012:* even playback, 1x = machine time (`voxel-cutting`,
    `parser-engine`, `sim-controls`, `editor-core`; constants `VISUAL_GAIN` and
    `RAPID_MMS` live in Android's `www/android/app.js`).
  - *v1.013, v1.014:* Refine and live cutting speed, stale Refine indicator
    (`voxel-cutting`, `parser-engine`, `render3d`, `measure-tool`,
    `sim-controls`, `view2d`). `REFINE_WORKER_CODE` lives in
    `www/android/app.js` and must be replaced together with them. The WebView is
    Chromium, so Android probably has the same slowness (not measured).
  - *v1.015:* 3D edge lines (`render3d`, `VX.refineCell` in
    `parser-engine`, `render3dFrame()` in `sim-controls`; Settings row is
    web-only), Q popup (`qparam-panel`; the tap fallback lives in
    `web/app.js`), Help list (`help-popups`), tool legend (`view2d`,
    `sim-controls`), measure pinch (`measure-tool`), About privacy link
    and `rel` (`theme-toast`).
  - *v1.016:* shank/holder collisions, Step Back, breakpoints, timeline,
    interactive XY toolpath, cross-section, view cube and Circle Ø, RND with arcs, FN 9–12,
    Cycles 7, 8, 10, 247, 251–253, 220, 221, cut surface colors (C69),
    drilling Cycles 203, 205, 240 (also `qparam-panel`, default tool T9),
    tapping Cycles 206, 207 (`parser-engine`, `data-tables`, `tool-table` help text),
    stud Cycles 256, 257 (`parser-engine`, `data-tables`, `help-popups`; web
    help in `web/app.js`, German names in `web/i18n-cycles-de.js`),
    face milling Cycles 232, 233 (`parser-engine`, `data-tables`,
    `help-popups`; web help in `web/app.js`, German names in
    `web/i18n-cycles-de.js`),
    contour train Cycles 14, 25, 270 and contour pocket Cycles 20 to 24
    (the same files as 232 and 233),
    `loadProgramText()` shared by Import and the share link (`editor-core`),
    import compatibility (new `core/import-compat.js`; dialog
    `web/import-tools.js`), status card and view hint (`sim-controls`,
    `measure-tool`, `modalM` in `parser-engine`).
    The share link itself (`web/share-link.js`, M10) is web-only and hidden in
    Capacitor, where `localhost` links would be useless; the app has no
    opening of links (deep links for `https://tncsim.org/#p=...`) yet.
    Touches every shared module of the editor, parser and both views;
    `REFINE_WORKER_CODE` changed too, and `index.html`, `web/styles.css` and `web/i18n.js` hold the new controls.
  - *v1.017:* C70 audit fixes (`parser-engine`, `editor-core`, `import-compat`):
    Cycle 200 `Q211` once at bottom, Cycles 251–253 and 256–257 side-finishing
    `Q338` capped at `LCUTS`, Cycle 208 ball-nose `ANGLE` with `Q370 > 0`,
    inline `CYCL DEF` `FAUTO`/`FMAX`/Q-expressions, guided feed `AUTO`/`FAUTO`,
    `analyzeProgramRows` `Q... AUTO`/`QS` continuation and `adaptCycleRows`
    optional-Q notes.
  - Port block by block: `editor-core`, `field-editing`, `parser-engine`,
    `program-autosave`, `bug-report` and `theme-toast` also differ on purpose or
    carry Android-only code. The CI oracle compares cutting results only, so green CI does not mean
    Android is up to date.

- **C66 — Mobile Chrome: choppy simulation and slow Refine (shipped in v1.014,
  awaiting acceptance).** Firefox on the
  same phone is much faster. Cause of the browser difference is not confirmed:
  desktop Chrome is as fast as Firefox, but Chrome with its optimizing JIT off
  is about 12x slower, which would match (Chrome Site settings > JavaScript
  optimization). Attempt 1 (v1.013): lossless speed-up of Refine, live cutting,
  meshing and path uploads; see the changelog. Owner reports the simulation
  runs well on the phone (2026-11-22, branch link). Android: see the backlog.

- **External audit 2026-11-21 — confirmed parser/XSS findings (implemented,
  awaiting acceptance; web only, Android: see the backlog).** An external
  (Gemini) audit listed ~124 findings; these were reproduced in Node and fixed:
  PAR-5 an L block with M99 was batched, so the next block started from the
  parse-time Z and teleported the tool 45 mm between holes (the batch now
  flushes after a cycle call); PAR-2 an inside arc equal to the tool radius
  collapses to a point that `_rcHasLoop` reported as a loop; PAR-4 a standalone
  M3/M8/... segment split an RL/RR run and the rest was rejected (it is now
  lifted out and reinserted by block index); PAR-13 a zero-length RL
  activation was dropped with its `rcActivation`; PAR-1 a Q value such as
  3e-15 was substituted with an exponent and read as 3.06 mm; PAR-6 parser RND
  regex rejected `R+5`; PAR-24 inline `Q206=0.5` read as 0; SEC-1 program text,
  comments, file and tool names went into `innerHTML` unescaped (now
  `toolEsc`). Not reproduced: PAR-7, PAR-20. Regression:
  `tests/gemini-audit-2026-11.test.js`; all 56 Node test files pass. The other
  audit findings (editor, CSS, Learn, service worker) are not yet verified.

- **C65 — L09 task 1 could not add LBL 1 / LBL 0 (implemented, awaiting
  acceptance).** Reported 2026-11-20 on a phone: only the two drilling blocks
  were editable, no new rows could be added. Cause: the wrap task's answer
  range held only the existing blocks and the keypad inserts after the caret
  row. Attempt 1 (v1.008): empty answer rows reserved above/below; sweep test
  extended. Pending: owner check on a phone.

- **C64 — Mobile tap after a block raised the text keyboard (implemented,
  awaiting acceptance).** Reported 2026-11-20 in L07 task 1: tapping the end
  of the highlighted `L Y+0 F300` showed the phone's text keyboard and only
  part of the screen; tapping F300 worked. Cause: free space after a command
  only placed the caret in the editable textarea. Attempt 1 (v1.007): on
  `isMobile()` the tap opens the block's field editor. Attempt 2 (v1.009):
  Enter in that mobile editor commits and opens an empty row below the block,
  restoring tap-end + Enter + key. Pending: owner check on a phone.

- **C63 — BLK FORM Insert did nothing in L01 tasks 2/3 (implemented,
  awaiting acceptance).** Reported 2026-11-19 on mobile: after filling the
  BLK FORM panel, Insert left the editor unchanged. Cause: the panel targets
  the end of BEGIN PGM when no BLK FORM exists; that is locked prefix in
  practice, and `learnLockCaret()` checked only the textarea selection, so the
  insert was rolled back by `learnEnforceLock()`. Attempt 1 (v1.002):
  `insertProgramBlock()` passes its target to `learnLockCaret(start,end)`,
  which redirects it into the answer range. Regression
  `tests/learn-lock-blk-insert.test.js`. Pending: owner check on a phone.

- **Polish left over from v1.000 (not blocking).** v1.000 is released (tag
  `web-v1.000`; history in the changelog). Open: merge the three stacked
  light-theme CSS layers, make the ui-shell menus native markup, restyle
  dialogs, translate labels inside lesson figures, have a German-speaking
  machinist read the German cards. Commits here use
  `git -c user.name=slavomrkva -c user.email=73587710+slavomrkva@users.noreply.github.com`
  because no git identity is configured.

- **Web audit 2026-10-12 / A01–A13 — shipped with v1.000, awaiting visual
  acceptance.** First repair pass replaces Q-expression rewriting with one
  bounded evaluator, corrects tiny directed arcs and Cycle 209 reversals,
  invalidates dirty paused playback, checks rapid/stopped-spindle stock contact,
  gates live/Refine cutting by spindle state, handles failed WebGL startup,
  bounds program generation, adapts Cycle 208 tessellation, and fixes M4/tab
  presentation. All 50 Node test files pass, including two new audit suites.
  GPU/browser visual acceptance remains pending: local browser download failed
  and the remote browser cannot access the local server. See
  [acceptance checklist](docs/web-audit-2026-10-12.md).
  Android holds this audit base (`19178f9`); see the backlog.


- **C61 / GitHub #44 — compensated retrace skips the contour (implemented,
  awaiting acceptance).** The analytic loop check treated a deliberate return
  along an earlier nominal edge as a new tool-center loop because generated
  transition arcs lacked their source geometry and collinear overlap was not
  recognized. It then dropped the entire RL run after the plunge. The parser
  now compares transition intersections with both nominal neighbors and
  recognizes overlapping straight edges. A repeated XY endpoint remains a
  no-op instead of being mislabeled as a pure Z move. The exact reported
  six-pass program and an unrelated genuine loop are regression tested.
  Keep open until the web simulation is accepted.

- **C60 — Path-function X committed the provisional block (implemented,
  awaiting acceptance).**
  Opening a guided Path function immediately inserts its provisional block,
  but the panel X used the same `exitFieldMode()` path as Done and therefore
  left that block in the program. The panel now captures the complete
  pre-session program, selection, dirty state and undo/redo stacks: X restores
  them, while Done/Enter remain commits. Runtime regressions cover every
  Cartesian, polar and APPR/DEP builder, cancellation of edits to an existing
  block, and removal of multi-line guided insert side effects. Keep open until
  accepted in both products.
