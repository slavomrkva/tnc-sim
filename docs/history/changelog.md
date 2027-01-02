# TNC Sim web — technical changelog

Append one short entry for every push, newest first. Keep user-facing summaries
in root `RELEASE_NOTES.md`; keep detailed resolved-bug evidence in root
`BUG_HISTORY.md`.

History through v0.845 is preserved in
[`project-notes-through-v0.845.md`](project-notes-through-v0.845.md).

## v0.950 — 2026-10-16 — ELv2 licensing proposal

- Replace the web root license with unmodified ELv2 and a separate educational
  and internal-training permission. Document the transition boundary and retain
  the prior BSL text for historical reference; Android and vendor licenses stay
  independent.
- Preserve the README's "Open online simulator" description, replace explicit
  open-source claims in current EN/DE content and its generator, and link the
  licensing summary from About. Add the Three.js r128 MIT notice.
- Bump the web marker to 0.950 and offline cache to v115; cache current license
  documents with the application. Proposal only until the PR is accepted.

## v0.949 — 2026-10-12 — web audit review branch

- Implement A01–A13 from the October audit, including live/Refine spindle-state
  parity and failed-renderer boot coverage. Use a shared bounded Q evaluator,
  directed arc modulo, a 0.01 mm Cycle 208 chord tolerance and a 100000 segment
  generation ceiling with per-cycle preflight estimates.
- Replace fixed-32 test assumptions with independent geometric pitch/turn
  assertions. All 50 Node regression files and tracked JS syntax checks pass.
- Increment the web cache to v114 and precache the matching JS/CSS runtime.
- Branch-only candidate; no main merge, production release tag, What's New
  merge timestamp, or Android repository changes. Browser/GPU acceptance is
  explicitly pending in docs/web-audit-2026-10-12.md.

## v0.948 — 2026-10-10 — token-free bug reporting

- Prepare GitHub issue drafts or email drafts to info@tncsim.org locally without GitHub tokens or Turnstile. Preserve legacy Worker support for old clients.
- Export full reports, warn when links require shortening, and update German labels and privacy documentation; advance offline cache to v113.
- Verify regression checks and browser dialog tests. Native device acceptance remains pending; no APK build requested.

## v0.947 — 2026-09-24 — start the production announcement

- Set What's New `mergedAt` to PR #45's actual GitHub merge time,
  2026-09-24T09:52:25Z; advanced the offline cache to v112.

## v0.946 — 2026-09-24 — match footer link typography

- Set Library in both footer layouts to the same sans-serif 12px treatment as
  the desktop GitHub link; advanced the offline cache to v111.

## v0.945 — 2026-09-24 — fetch current pages before cached copies

- Changed the service worker to network-first with offline fallback so old
  index.html cannot be served alongside newer runtime scripts while online.
- Let the new worker activate and claim clients promptly; advanced cache to
  v110.
- Placed the short Library link immediately before Bug report in both footer
  layouts.

## v0.944 — 2026-09-24 — show the program library in responsive footer

- Reordered the footer before the mobile tab row and show a compact localized
  program-library link when the full footer is hidden by responsive layout.
- Reduced What's New to the fixed report and required written description.
- Shortened English and German copy on the library and issue #44 pages.
- Advanced the offline cache to v109.

## v0.943 — 2026-09-24 — include corrected programs in sitemap checks

- Kept the Learn sitemap contract while allowing the new program URLs, and
  added direct assertions for those URLs in the publication test.
- Advanced the offline cache to v108 after the versioned push.

## v0.942 — 2026-09-24 — publish corrected issue programs

- Added English and German corrected-program index and issue #44 detail pages,
  the downloadable reviewed PROGRAM.H, and permanent footer/About links.
- Prepared the What's New links with a preview-only view; the 10-day window
  still requires the real production `mergedAt` when this branch is merged.
- Advanced the offline cache to v107 and included the new pages and program.

## v0.941 — 2026-09-24 — keep suggestion wording in the footer

- Restored the suggestion option in the English and German footer labels and
  mobile tooltip, leaving only the "One-click" claim removed.
- Kept the description-required report flow and advanced the offline cache to
  v106.

## v0.940 — 2026-09-24 — require a written report description

- Shortened the footer action to Bug report in English and German.
- Removed automatic bug-description templates, kept the textarea empty on open,
  and blocked sending both bug reports and suggestions until text is entered.
- Updated the current help text and advanced the offline cache to v105.

## v0.939 — 2026-09-24 — preserve compensated nominal retraces

- Associated generated corner transitions with both nominal contour elements,
  and treated collinear nominal overlap as an intentional retrace during loop
  checks. This keeps issue #44's RL path instead of dropping every pass.
- Limited the pure-Z validator diagnostic to blocks that actually specify Z;
  added exact-program and genuine-loop regression coverage.
- Advanced the offline cache to v104.

## v0.938 — 2026-07-31 — preserve the mobile Learn deep-link tab

- Moved the default mobile Editor-tab assignment before Learn deep-link
  handling, so `openLearn()` leaves the selected lesson visible on mobile.
- Added an ordering regression and advanced the offline cache to v103.

## v0.937 — 2026-07-31 — keep the mobile navigation focused

- Removed the localized Guide anchor from the mobile bottom row, restoring the
  original Editor, 3D and Learn controls.
- Added English and German guide links to the web About popup, and restored the
  prior v0.926 What's New announcement unchanged.
- Advanced the offline cache to v102.

## v0.936 — 2026-07-31 — publish the localized Klartext guide

- Merged the accepted English/German Klartext guide into the production branch.
- Announced the new 15-lesson guide in English and German and advanced the
  offline cache to v101 for the production deploy.

## v0.935 — 2026-07-31 — keep localized guide inside mobile viewport

- Allowed the guide header navigation to wrap and removed flex-item minimum
  widths that pushed narrow pages beyond the viewport.
- Added safe wrapping for long localized headings and advanced the offline
  cache to v100.

## v0.934 — 2026-07-31 — localized English/German Learn guide

- Generated a German Learn hub and 15 German reference pages from the
  established interactive-lesson terminology, with matching language-aware
  deep links into the simulator.
- Added reciprocal page-level hreflang, localized canonicals, structured data,
  visible language switches and localized sitemap alternates for all 32 Learn
  URLs.
- Exposed the guide from the mobile bottom navigation and made both main-page
  Guide links follow the selected UI language.
- Advanced the offline cache to v99.

## v0.933 — 2026-07-31 — initialize Learn before handling deep links

- Moved Learn deep-link handling behind Learn state initialization and added a
  regression for the required execution order.
- Advanced the offline cache to v98.

## v0.932 — 2026-07-31 — indexable Klartext learning guide

- Added a crawlable Learn hub and 15 focused lesson pages with unique metadata,
  canonical URLs, structured learning data and links into the matching
  interactive lessons.
- Expanded the sitemap and added a permanent Learn link to the website footer.
- Advanced the offline cache to v97.

## v0.931 — 2026-07-31 — Bing site verification

- Added Bing's XML ownership-verification file at the public site root and a
  regression that keeps the file valid and included in deployed static assets.
- Advanced the offline cache to v96.

## v0.930 — 2026-07-30 — match the approved Play icon colour

- Copied the preview's exact theme-aware Play colours: `rgb(245 154 86)` on
  dark surfaces and `rgb(243 136 59)` on light surfaces, each with the same
  18% translucent fill, and reduced the icon from 22 px to 20 px.
- Kept `APP_VERSION` at 0.930 and the offline cache at v95 as requested.

## v0.930 — 2026-07-30 — retain footer styling without a version bump

- Restored `APP_VERSION` to 0.930 after the product decision to keep this
  footer refinement in the existing version. The approved styling and offline
  cache v95 remain unchanged.

## v0.930 — 2026-07-30 — neutral footer links and Play icon

- Replaced the small Android outline with the approved 22 px yellow Google
  Play triangle and made every footer link use the theme-aware neutral text
  colour instead of blue.
- Updated the footer regression and advanced the offline cache to v95.

## v0.930 — 2026-07-30 — Android footer icon and ordering

- Moved the Google Play link after the contact email and added an inline,
  offline-safe Android icon with accessible text.
- Extended the footer regression to preserve the ordering and icon, and
  advanced the offline cache to v94.

## v0.929 — 2026-07-30 — Google Play footer link

- Added a direct link from the website footer to the official TNC Sim Google
  Play listing and covered the destination with a static regression test.
- Advanced the offline cache to v93.

## v0.928 — 2026-07-30 — transactional Path cancel and APPR/DEP demo

- Split guided-field completion into explicit commit (`Done`/Enter) and cancel
  (`X`) paths. Cancel restores the complete pre-panel program, selection,
  dirty state and undo/redo history for every Cartesian, polar and APPR/DEP
  Path builder.
- Added the validated **APPR/DEP Contour** program as the second demo in the
  library, ahead of Angle Mill, and advanced the offline cache to v92.
- Added runtime coverage for new-block removal, existing-block restoration,
  multi-line guided insert cancellation and the fixed demo order.

## v0.927 — 2026-07-30 — close accepted TODO work

- Archived the accepted C39-C59 evidence in `BUG_HISTORY.md`, cleared every
  resolved bug from `TODO.md` and removed the retired Android Learn-redesign
  port item.
- Advanced the offline cache to v91.

## v0.926 — 2026-07-30 — documented APPR/DEP and analytic CT

- Implemented all documented Cartesian APPR/DEP forms plus polar
  PLT/PLN/PCT/PLCT and DEP PLCT, with exact PS/PH/PA/PE/PN geometry, signed
  APPR/DEP CT radii, optional Z behavior and automatic DEP compensation
  cancellation.
- Made standalone CT use the analytic tangent of the immediately preceding
  contour primitive and added `LIN_Z`; added the documented block-local F to
  RND/CHF.
- Added the HEIDENHAIN path-function order, guided editors, polar switching,
  context help and a standard-size stacked APPR/DEP key whose family picker
  replaces the idle editor-control strip without covering the program or
  increasing that strip's height and toggles closed on a second press. Gave
  its subfunctions a neutral grey treatment and separated APPR from DEP with
  the machine-style horizontal rule.
- Distinguished direct clicks on a terminal M token from free space to its
  right using measured desktop character cells, preserving the end-of-line
  caret/Enter workflow. Added official-program/parser/UI regressions.
- Centralized edit-time validator invalidation so every programming function
  defers static and parser diagnostics until Run/Step, while pending edit
  timers cannot erase a blocked simulation result.
- Corrected the spindle-presence warning to ignore preceding `FMAX` rapid
  positioning, evaluate the first non-FMAX motion, and honor start-effective
  M3/M4/M13/M14 in that same block. Added official-program and explicit
  start/end M-timing regressions.
- Made every context-strip replacement clear the APPR/DEP expanded state and
  included its picker in desktop Learn-transition cleanup.
- Corrected the Lesson 7 task-1 retract to cancel RR and serialized all three
  Cycle 209 task programs in the editor's complete multiline parameter order,
  including Q336/Q403. Added full Run-validator regressions for the password
  solutions and Q403 to the guided schema.
- Advanced the offline cache to v90.

## v0.925 — 2026-07-29 — Learn clarity and desktop Reset

- Moved Lesson 15's datum label inside its SVG boundary and added semantic
  accessibility labels to every Learn diagram, with an annotation-derived
  fallback for future diagrams.
- Corrected the remaining English and German Cycle 209 UI, demo and task text
  so Q256 is a multiplier of Q239 thread pitch rather than a distance in
  millimetres.
- Added a web-specific editor cleanup that releases desktop guided fields and
  docked BLK/M/Q/QP/TOOL/cycle panels before Reset or Learn replaces code.
- Added focused Learn, localization and desktop editor regressions and advanced
  the offline cache to v85.

## v0.924 — 2026-07-29 — clearer Learn diagrams

- Reworked the Lesson 5 arc diagrams with complete program blocks, explicit
  direction arrows and paired `DR-`/`DR+` semicircle examples.
- Put Lesson 9's positioning blocks inside the displayed LBL body and clarified
  Lesson 10's bolt-circle diagram with numbered points and a separate CC label.
- Advanced the offline cache to v84.

## v0.923 — 2026-07-28 — M-control playback and guided omission

- Preserved M0/M2/M6/M30 identity through parser playback; only M0 and M6
  pause, while M2 and M30 finish the program in one Run.
- Serialized omitted radius compensation as an empty guided-editor token
  instead of JavaScript `null`.
- Added focused parser/playback and editor regressions and advanced the offline
  cache to v83.

## v0.922 — 2026-07-28 — import and parser robustness audit

- Made repeated spaces and tabs insignificant in parser, validator, BLK FORM
  pre-scan and LBL expansion, preventing accepted imports from starting at a
  fallback blank position.
- Normalized Unicode BOM and mixed CRLF/CR line endings on import and in direct
  parser input.
- Added deterministic metamorphic/fuzz coverage and advanced the offline cache
  to v82.

## v0.921 — 2026-07-28 — official-program compatibility audit

- Normalized the documented two-token positioning feed `F AUTO` for all
  supported positioning families and accepted `AUTO`/`FAUTO` only for Q206 in
  supported Cycles 200, 201 and 208.
- Extended numeric-label expansion to compact `REP6`, program-section repeats
  without `LBL 0` and bounded nested sections, retaining the 32-level and
  200000-block safety limits.
- Accepted LP as a radius-compensation activation block, implemented
  angle-less CP as one complete revolution and preserved full/multiple CP
  turns through analytic compensation joins.
- Added focused validator, parser, guided-editor and polar compensation
  regressions; advanced the offline cache to v81.

## v0.920 — 2026-07-28 — target-version Q336 correction

- Restored Cycle 209 Q336 to `0...360` for the simulator's target TNC 640
  software 34059x-18 and its 10/2023 machining-cycles manual.
- Recorded that the brief v0.919 `-360...360` change came from the older
  01/2021 manual, updated regressions and advanced the offline cache to v80.

## v0.919 — 2026-07-28 — supported validator and feed audit

- Fixed block-local `FMAX`, `FAUTO` and numeric feed handling across the
  implemented L/C/CR/CT/LP/CP positioning families.
- Enforced strict numeric LBL/CALL LBL syntax and bounds, bounded REP
  expansion, duplicate/conflicting positioning fields and per-coordinate sign
  diagnostics.
- Validated required/allowed parameters and implemented ranges for cycles
  200/201/208/209, including negative Q336; expanded focused parser
  regressions and advanced the offline cache to v79.
- Deliberately excluded functions the simulator does not expose: named labels,
  cylinder blanks, FU/FZ, CHF/RND feed extensions, extended TOOL DEF/TOOL
  CALL, STOP and new cycles.

## v0.916 — accepted direct field editing

- Recorded acceptance of the desktop programming-value fix, moved the resolved
  report from `TODO.md` to `BUG_HISTORY.md`, and advanced the offline cache to
  `v76` for the production merge.

## v0.915 — directly editable programming fields

- Replaced the desktop field panel's display-only value span with a focused,
  selectable input shared by L/C/CC/CR/CT, polar, incremental, label and TOOL
  CALL numeric fields; mobile keeps its established hidden-input ownership.
- Kept special choices such as the tool picker, DR direction and RL/RR/R0 as
  explicit controls, while direct input updates the real program immediately.
- Calculated field ranges from the final postprocessed line, fixing TOOL CALL
  S/F/DL/DR ranges shifted by the inserted `Z` token.
- Added generic builder/range regressions, browser-tested direct desktop edits
  across representative functions and advanced the offline cache to `v75`.

## v0.914 — stable mobile tabs and correct Learn guidance

- Moved the mobile tab bar from a viewport-fixed overlay into the bounded app
  flex layout, whose height follows `visualViewport` through `--vvh`.
- Made the in-flow tab row release its space while the on-screen keyboard is
  open, while requiring text focus before a viewport shrink can be classified
  as the keyboard rather than browser chrome.
- Changed the Start Here mobile copy and coach so Info Slides explicitly open
  in the Learn section, then return to Editor for Hint and Check.
- Added focused mobile layout/tutorial regressions and advanced the offline
  cache to `v74`.
- Accepted the complete Learn redesign for production, moved the two resolved
  mobile reports to bug history and started the 10-day What's New window from
  the v0.914 main merge.

## v0.913 — tutorial aligned with the redesigned Learn layout

- Reworked L00 into a real comment warm-up with an editable `; ` answer row,
  two Check requirements and matching English/German slides and hints.
- Updated the coach to target the visible desktop question banner instead of
  the hidden legacy task card, spotlight the exact answer overlay, explain
  reopenable Info Slides, and identify the green Check result flow.
- Changed What’s New from lime promotion styling to the standard neutral header
  treatment and reduced the popup to three short bullets.
- Added tutorial target/content regressions and advanced the offline cache to
  `v73`.

## v0.912 — restored green lesson actions

- Returned the shared `.lp-btn.chk` action style to the original green family,
  so both Check and Start/Continue practice again use the same clear positive
  action colour in dark and light themes.
- Updated the Learn layout contract test and advanced the offline cache to
  `v72`.

## v0.911 — time-limited What’s New popup

- Added a compact, lime-accented `What’s new` action to the top-right header
  and an accessible popup summarizing the redesigned Learn flow.
- Added equivalent English and German popup content, click-outside and Escape
  dismissal, focus return, and responsive top-right placement.
- Kept the feature offline by storing an explicit production `mergedAt`
  timestamp in `web/whats-new.js`; `_whatsNewIsActive()` shows the action for
  exactly 10 days and fails closed for invalid metadata.
- Added a focused release-window/UI contract test and advanced the offline
  cache to `v71`.

## v0.910 — Check-only verdicts and robust comment editing

- Restored the requirements as `_learnResultsHtml()` output only when
  `LEARN.lastResults` exists: Check reveals green/red rows and failed hints,
  while the existing edit invalidation hides the verdict again.
- Reduced the answer-to-Check instruction to 10 px regular text inside the
  yellow question surface, without a divider or separate background strip.
- Gave L01.1 an explicit editable `; ` answer prefix with the caret after it,
  removed its misleading answer-marker comment, and protected the outer answer
  row boundaries while leaving character deletion native.
- Fixed `has_comment` to accept horizontal whitespace only after `;`, preventing
  an empty comment from borrowing text from the following NC block.
- Browser-tested character Backspace, whole-text deletion, boundary Backspace
  and forward Delete; visually verified failed and 3/3 Check results, and
  advanced the offline cache to `v70`.

## v0.909 — simplified Learn task flow without DONE WHEN

- Removed the DONE WHEN checklist from shared Learn markup, its live repaint
  path, German key, CSS and contract tests; grading requirements remain
  internal and Check still determines completion.
- Removed the obsolete goals step from the shared first-run coach and updated
  its answer guidance from teal to the current amber answer range.
- Added a subtle green background only to collapsed INFO SLIDES disclosures,
  turned the question instruction into a prominent bottom strip with the exact
  `After writing your answer, press Check.` wording, and changed Check to a
  high-contrast yellow-green in both themes.
- Verified no goals component is rendered on desktop or mobile, all 46 task
  banners remain unclipped, browser console output is clean, and advanced the
  offline cache to `v69`.

## v0.908 — continuous amber question-to-check flow

- Added a host `learn-desktop-open` state so lesson selection and pre-practice
  information views retain the same one-third desktop panel width as practice.
- Changed answer-range overlays and their line-number gutter cells from teal
  to amber in both themes, and matched the Check button and its ready focus
  ring to the same visual language.
- Replaced the banner's generic answer direction with the localized instruction
  `Write in the highlighted area, then press Check.`, separated at the bottom
  of the yellow question surface.
- Verified the selection panel at 480/1440 px, equal 480 px practice columns,
  desktop/narrow/mobile screenshots with no console errors, and advanced the
  offline cache to `v68`.

## v0.907 — equal Learn columns and amber question banner

- Locked the desktop practice lesson, editor and result columns to equal
  box-sized thirds and disabled the editor resize handle during practice so a
  prior inline width cannot break the balance.
- Replaced the external `YOUR ANSWER` heading and duplicate task badge with one
  localized `QUESTION n/m` identifier, while retaining the answer cue inside
  the highlighted code range.
- Restyled the complete question block with a distinct amber surface, border
  and accent for dark mode plus a high-contrast pale-yellow light-mode variant.
- Verified exact 480/480/480 px columns at 1440x900, exact 367/367/367 px
  columns at 1100x700, all 46 task prompts without clipping, and advanced the
  offline cache to `v67`.

## v0.906 — wider lesson reference and task banner above editor

- Rebalanced the desktop Learn workspace from the previous 28/44 percent
  lesson/editor proportions to 34/32 percent, capped at 520/500 px, leaving
  the remaining width to the 3D result.
- Mirrored the trusted current task prompt into the external answer header,
  added the answer direction to its accessible description and hid the
  duplicate core task card only in desktop practice.
- Kept the mobile practice card unchanged, verified all 46 task prompts at
  1440x900 and 1100x700 with no clipping or console errors, and advanced the
  offline cache to `v66`.

## v0.905 — explicit Learn answer zones and final-slide practice gate

- Added a shared answer-range planner for every graded Learn task: insertion
  tasks receive enough highlighted blank blocks for the reference answer,
  while direct-edit tasks highlight the existing source blocks to change.
- Synchronized the answer range with both the syntax overlay and line-number
  gutter, and placed the caret at its first block when practice starts.
- Restored prominent previous/next slide controls and moved Start/Continue
  practice exclusively to the final information slide.
- Extended the Learn contracts across all lessons, visually verified desktop,
  narrow and mobile layouts with a clean browser console, and advanced the
  offline cache to `v65`.
- Left the deliberate Android core/editor/style port as follow-up work after
  this web test layout is accepted.

## v0.904 — shared Learn practice renderer and hybrid answer workspace

- Replaced the desktop-only post-render DOM rewrite with one core
  `_learnPracticeHtml()` builder shared by desktop and narrow layouts; the web
  host hook now synchronizes only the external `YOUR ANSWER` editor band.
- Added debounced live goal evaluation, a pinned action footer and a concise
  reserved `; >>> YOUR ANSWER` marker that is stripped before grading; marked
  tasks place the caret directly below the cue.
- Kept the task card and highlighted answer editor from the first layout while
  retaining slide navigation inside the collapsible theory reference. Check
  closes the reference so verdicts and hints return into view.
- Added Learn practice and hybrid desktop layout contracts, verified all 30
  Node regression files plus 1440x900, 1100x700 and 390x844 browser layouts,
  and advanced the offline cache to `v64`.
- Left the deliberate Android core/style port as follow-up work after this web
  test layout is accepted.

## v0.903 — focused desktop Learn workspace

- Reworked desktop practice into a task-first three-pane workspace with an
  explicit assignment card, success criteria, a labelled answer editor and the
  live 3D result alongside it.
- Kept lesson information slides available during practice in an accessible
  collapsible review panel that preserves slide navigation and collapses after
  Check so validation feedback stays visible.
- Preserved the existing mobile/short-viewport flow, added German labels,
  responsive browser coverage and a layout-contract regression, and bumped the
  offline cache.

## v0.902 — repository cleanup

- Preserved the former open-work list in a dated historical snapshot and reset
  the current `TODO.md` to no open items after `main` was confirmed as the
  accepted source of truth.
- Bumped the offline cache for the required per-push application version.

## v0.901 — adaptive BLK FORM dimensions

- Replaced the arbitrary 500 mm box/cylinder rejection with one shared,
  deterministic voxel-grid planner for live cutting and Refine; rounded grids
  are now guaranteed to remain inside the web 24M/64M memory budgets.
- Kept invalid, non-finite and reversed BLK dimensions blocking, while valid
  large blanks remain runnable and show their effective Default mm/voxel when
  memory requires coarser detail.
- Made the 3D camera far plane follow the framed workpiece and capped only the
  visual table-grid line count so larger blanks remain visible without
  unbounded helper geometry.
- Added focused box, cylinder, budget, quality, camera and invalid-input
  regressions and bumped the offline cache.
- Accepted the v0.901 web preview and archived web C32; Android C32 remains
  open until the APK behavior is accepted on a real device.

## v0.900 — incremental polar editing and mobile footer

- Added documented `CC IX/IY`, modal LP radius/angle, `LP IPA`, and helical
  `CP IPA ... IZ` parsing, validation, guided editing, and toolpaths.
- Embedded `M89`/`M99` tokens in positioning blocks now open and update the M
  editor without replacing the surrounding block.
- Reserved mobile editor space above the horizontal scrollbar and removed the
  native caret from protected BEGIN/END rows.
- Added focused editor and parser regressions and bumped the offline cache.

## v0.899 — terminal CHF departure compatibility

- Preserved the reported terminal 180-degree CHF departure before R0 as a
  deliberately narrow compatibility case in the analytic radius-compensation
  engine.
- Added the complete reported Q41/RL/CHF/RND contour and exact tool-center
  endpoint regression without weakening ordinary inside-corner validation.
- Bumped the service-worker cache so the corrected shared parser is delivered
  with the new web version.

## v0.898 — logical NC block numbering and insertion

- Added one logical block model for gutter numbering, grouped selection,
  Problems labels, deletion, export and every programming-key insertion path.
- `CYCL DEF` and its directly following Q rows behave as one block; Enter from
  any of those rows inserts or reuses one numbered empty block after the cycle.
- Enter on `END PGM` is a strict no-op. Desktop IME composition is preserved,
  ordinary multi-line paste/drop remains native, and mobile null-data Enter has
  a repair fallback.
- Cycle-Q parser and validator boundaries now end on empty/comment blocks to
  match the editor model.
- Static asset uploads now exclude GitHub workflow and Graphify ignore files.

## v0.897 — repository automation and security hardening

- Made Graphify an optional local tool and removed generated graphs and caches
  from version control.
- Added an always-running web regression workflow, made the cutting reference
  test PR-aware, pinned Actions to immutable commits, and enabled grouped
  Dependabot updates for Actions.

## v0.896 — anonymous web product analytics

- Added cookieless Umami Cloud page analytics and privacy-safe product events for simulation starts/completions, quality selection, explicit Refine use, first editor use, Tool Table open/save, and Learn lesson progress.
- Event properties are restricted to fixed categories and public lesson identifiers. NC programs, filenames, tool values, free text, bug reports and user identifiers are never sent.
- Updated the public privacy notice and added focused analytics event tests.

## v0.895 — cutting-logic package audit fixes and C/CC/CR arc witnesses

- Added zone A to the cutting-logic acceptance package: a compensated full
  circle (`C` + `CC` under `RL`, as two 180-degree blocks) and an
  uncompensated `CR` minor arc with a Q-resolved radius, with matching oracle
  witnesses, allowed zones and modal-feed checks; both platforms PASS 38/38.
- Fixed the `B-R1.250-RL` allowed-zone gap (the compensated `-Y` leg reaches
  `X-57.25` but the zone ended at `X-57.5`), made the other RL allowed zones
  self-contained, and consumed the previously unused `Q7`/`Q11` bank values
  (`F+Q7` numeric-feed witness; `CR R+Q11`).
- The reference harness now validates `test.tnt` and both invalid `.tnt`
  files against the shared tool-table module, fails fast on missing repository
  paths instead of using hard-coded local defaults, and drops the unused
  `TNC_SIM_ALLOW_DETACHED` workflow variable; documentation and the layout
  map were updated, and the D-200-DRILL oracle tip constant now matches its
  stated formula. Logged open bug C24: a compensated single-block full circle
  silently collapses to zero-length segments.

## v0.894 follow-up — keep restored status in the desktop header row

- Kept the normal desktop editor header on one row, allowed long document names
  to truncate, and grouped the block count after the right-anchored actions.
- Added container-based wrapping so the editor actions move onto their own row
  only below 570 px, still aligned right, while individual labels remain intact. Advanced the
  offline cache to `v55` and tightened the focused layout regression.

## v0.894 — compact autosave and wrapping editor actions

- Shortened the saved, restored and storage-error status labels while retaining
  their time and existing state colours.
- Made the desktop editor action group wrap within the resized panel while each
  button label remains on one line, preventing it from overlapping 3D controls.
- Added focused status-copy and responsive-header regressions and advanced the
  offline cache to `v54`.

## v0.893 — calmer 30-second autosave cadence

- Replaced the 700 ms reset-on-input debounce with one throttled write 30
  seconds after the first pending change; continuous typing no longer postpones
  persistence, while page hiding still flushes immediately.
- Pending and saving states are neutral gray, saved/restored remain green and
  actual storage failures are orange. Advanced the offline cache to `v53` and
  expanded the timing and styling regressions.

## v0.892 — resume autosave when closing practice

- The practice close button now uses the complete Learn shutdown path instead
  of restoring the editor while leaving `LEARN.open` set.
- The saved main-program status therefore returns immediately without a
  Simulate/Editor tab round trip; added a focused regression and advanced the
  offline cache to `v52`.

## v0.891 — local program autosave with Learn isolation

- Added a debounced local draft containing the NC code, document name and save
  time, with immediate lifecycle flushing and visible unsaved/saving/saved,
  restored and error states.
- Learn now force-saves and suspends the main draft before replacing the
  editor. Lesson work stays transient through Finish and the stored main
  program is restored on exit or reload.
- Added focused persistence, lifecycle and Learn-isolation regressions and
  advanced the offline cache to `v51`.

## v0.890 — expose Q370 throughout Cycle 208

- Replaced the incomplete Cycle 208 builder with the full bore-milling
  parameter set and exposed `Q370` in both cycle insertion paths.
- Added `Q370=+1` to every supplied Cycle 208 demo, Complete Part program and
  applicable Learn example, starter, solution and check, including German UI
  content.
- Added regressions that require the form definition and every shipped Cycle
  208 demo block to contain Q370; advanced the offline cache to `v50`.

## v0.889 — documented feed and cycle semantics

- Preserved decimals in `TOOL CALL F` and made ordinary `L ... FAUTO` select
  that exact current-tool feed.
- Implemented Cycle 208 `Q370` parsing, documented range validation and radial
  stepover behavior; restricted Cycle 209 `Q336` to `0...360` degrees.
- Extended the standalone cutting-logic package with a real Q370 program value,
  independent Q370/Q336 semantic checks and focused parser regressions.

## v0.888 — CNC simulator search metadata

- Reworked the title, description, social metadata and JSON-LD around the
  Heidenhain simulator and CNC mill simulator search terms. The existing logo
  heading is now a semantic H1 without changing its visual hierarchy.

## v0.887 — close the report dialog after success

- After a bug report or suggestion is posted, the send button becomes Close.
  Closing it cannot submit the same report again, and reopening the dialog
  restores the appropriate send action.

## v0.886 — rounded browser favicon

- Added transparent rounded corners to the 16, 32 and 48 px favicon variants.
  The enlarged motif, PWA icons and Android app icons remain unchanged.

## v0.885 — unified color identity

- Unified light and dark themes around cool-neutral grays, teal primary actions
  and an amber warm accent. The 3D scene, PWA launch background, scrollbars and
  toolbar control sizing now follow the same visual system. Enlarged the favicon
  motif for clearer recognition at 16–32 px without changing the app icons, and
  shortened the browser-tab title by removing the redundant language suffix.
- Renamed the report entry point to “One-click bug report / Suggest an
  improvement” and changed the orange warning into a neutral privacy note. It
  now states that reports are anonymous and do not collect personal data, while
  clearly listing the description, NC program and basic technical diagnostics
  sent to the public tracker.

## v0.879 — Complete Part returns to English after a DE → EN switch

- A language switch reloads the page. Browser form-state restoration can retain
  the German Complete Part in `textarea.value` on the next English load; the
  former startup code then treated that restored value as the English default.
- `web/app.js` now uses the textarea markup's `defaultValue` as the canonical
  English starter. On English startup it replaces only the exact German starter
  value, preserving any other restored user program. Added
  `tests/i18n-demo-switch.test.js` for DE → EN plus custom-program coverage.
- Fixed `tests/i18n-de.test.js` to extract the CYCLES table with CRLF-safe line
  endings, so the existing localization coverage runs on Windows as intended.

## v0.878 — Run/Step from the start resets the voxel workpiece (no leftover coloured cuts)

- Re-running or stepping a finished program showed leftover coloured cut
  surfaces from the previous run (e.g. purple tool-5 countersink walls / spikes)
  where material had been removed, until a manual Reset cleared them. Root cause:
  only `onReset()` reset the workpiece (`vxReset()`); `onRun()`/`onStep()` rewound
  the sim with `resetState()` alone (`core/sim-controls.js`), which resets the
  block index but never the voxel grid/cut/mesh. A run restarted from the
  beginning therefore replayed onto the previous run's carved, tool-colour-tagged
  voxels. Each mesh triangle is coloured by `TOOL_CUT_COLORS[VX.cut(nearest)]`, so
  the stale surfaces kept their cutting tool's colour.
- Fix: the rewind branch in `onRun()`/`onStep()` now also calls `vxReset()`, so a
  fresh run always starts from clean stock — identical to Reset+Run. A mid-run
  resume (not done, not at the end) still leaves the workpiece untouched.
  Regression added in `tests/sim-run-resets-workpiece.test.js`. Cross-repo —
  same fix ported to Android.
- Investigation also ruled out two suspected causes: the incremental chunk
  meshing (a live carve produces byte-identical geometry+colour to a full clean
  rebuild) and the light-mode colour change (the theme attribute is applied
  synchronously in `index.html` before the mesh is built).

## v0.877 — modal feed no longer corrupted by a fixed cycle / M99 call

- A contour that came after a fixed cycle (e.g. CYCL DEF 208 called with M99)
  cut the material at rapid feed (FMAX / 9999) instead of the last programmed /
  FAUTO feed whenever its first cutting move omitted an explicit `F`. Root cause:
  `flushPending()` in `core/parser-engine.js` reassigns the shared modal `feed`
  to each move it renders (including 9999 for FMAX rapids and per-move feeds set
  inside a cycle) and never restored it. A contour ending in an FMAX retract —
  which is exactly what precedes most `CYCL DEF`/`M99` blocks — left the modal
  feed stuck at 9999, so the next no-`F` cutting block inherited rapid speed.
- Fix: `flushPending()` snapshots `feed` on entry and restores it on exit, so
  its per-move bookkeeping stays local to rendering and the main-loop modal feed
  keeps tracking the last real programmed feed. Regression added to
  `tests/parser-cycles.test.js`. Cross-repo bug — same fix ported to Android.

## v0.876 — header shows the document (file) name

- The `#progTitleName` header no longer always reads "PROGRAM.H". It now tracks
  a `_docName` set from the file identity: the friendly demo name on demo pick,
  the imported filename on import, the saved filename on export, and `program.H`
  on Clear. `editor-core.js` owns `_docName`/`_setDocName`; `web/panels.js`
  renders it; `web/app.js` seeds it with the starter demo. Root cause: every
  demo/imported program uses `BEGIN PGM PROGRAM` internally, so the old
  `_progFileName(code)` parse always yielded `PROGRAM.H`.
- Export prefers a `.H` `_docName` (round-trips an imported filename), else
  falls back to the BEGIN PGM-derived name, then reflects it in the header.
  Ported from Android `tnc-sim-android` 1.0.59. Adds
  `tests/doc-name-header.test.js` and NOTES rule 17.

## v0.875 — defer in-progress radius-comp errors to Run

- Starting an RL/RR contour no longer flags "RL/RR still active … program R0
  before END PGM" while typing. `validateProgram(code, liveEdit)` gates the two
  completeness checks behind `!liveEdit`, and the "contour not finished yet"
  `_rcReport` diagnostics carry an `incomplete`→`rcDefer` flag.
- `runValidation(liveEdit)` (editor-core) defaults to `liveEdit=true` and skips
  the deferred diagnostics; `onRun`/`onStep` (sim-controls) call
  `runValidation(false)` so those checks run — and block Run — at simulation
  start. Genuine geometry errors (tool radius too large, etc.) still show live.
- Ported from Android `tnc-sim-android` 1.0.58. Adds
  `tests/radius-comp-live-defer.test.js` and NOTES rule 16.

## v0.874 — rapid-into-material collision warns without stopping

- `rapidCollision` (voxel-cutting.js) no longer sets `mode='idle'`, so a
  detected FMAX-into-material collision reports its pinned red warning but the
  simulation plays through to the end instead of halting. Real machine-proven
  programs (e.g. a rapid onto a pre-drilled floor) must not be blocked.
- Re-report guard changed from `mode==='idle'` to `window._collisionActive`, so
  only the first hit is reported and it stays latched via `updateStatus` until
  reset; `mode` is left untouched. Ported from Android `tnc-sim-android` 1.0.57.
- Added NOTES rule 15. Verified headless: at High quality the warning fires and
  all segments still run; a 0.5 mm sub-voxel step goes undetected at coarser
  quality (known voxel-resolution limit).

## v0.873 — bilingual SEO metadata (test branch)

- Fixed stale "15 lessons" → 16 across `<title>`, description, OG/Twitter tags and JSON-LD `featureList`.
- Appended German keywords/phrases to title, description, OG/Twitter description and `<meta keywords>` (visible in the single English-served page, no separate `/de/` route — a full hreflang setup would need a second physical HTML entry point, out of scope here).
- Added `"inLanguage": ["en", "de"]` and an "English and German (Deutsch) interface" line to the JSON-LD `featureList`.

## v0.872 — German About popup (test branch)

- Added `web/i18n-about-de.js`, a web-only German override of `openAboutPopup()` (core/theme-toast.js builds the popup from an inline string at call time, so it can't be reached via `data-i18n`). Loaded after `core/theme-toast.js` so the German version wins when the UI language is German; `core/` itself is untouched.

## v0.871 — Q335 naming fix + language-toggle label (test branch)

- Corrected the German name for cycle parameter Q335 from "Nenndurchmesser" to the Heidenhain-standard "SOLL-Durchmesser" in `web/i18n-cycles-de.js`, `web/i18n-demos-de.js` and the embedded `DEFAULT_CODE_DE`/Angle Mill program comments in `web/app.js`.
- The EN/DE toggle button now shows the language you'd switch *to* rather than the current one (English page shows "DE", German page shows "EN") — changed in `web/i18n.js`'s `init()`.

## v0.870 — German localization: comments, M list, cycle parameters (test branch)

- Added `M_DEFS_DE` overlay in `web/app.js` translating every M-function description; feeds the M-list popup, the auto-inserted comment when picking an M code, and the manual-entry lookup from a single source.
- Added `web/i18n-cycles-de.js` overlaying `CYCLES` (core/data-tables.js) cycle and Q-parameter names in place, so both the cycle picker dropdown and the auto-inserted `CYCL DEF`/Q-param comments come out localized. CYCL DEF numbers, Q-numbers and default values are untouched.
- Added `web/i18n-demos-de.js` with parallel German-comment `code` text for the four `EXTRA_DEMO_PROGRAMS` entries (Chamfering, Rough & Finish, Thread Hole, Precise Hole), swapped in by name when building `DEMO_PROGRAMS`; `core/demo-programs.js` stays byte-identical to Android.
- Added `DEFAULT_CODE_DE` and a German `Angle Mill` variant in `web/app.js`, swapped in for the starter/editor-reset program and demo library when the UI language is German.
- Extended `tests/i18n-de.test.js` with an invariant check (`assertCommentsOnlyDiff`) verifying every DE program overlay changes only text after `;` — Klartext stays byte-for-byte identical to the English source, line by line.

## v0.869 — German localization (test branch)

- Added `web/i18n.js` (EN/DE dictionary, `I18N.cycleLang()`) and `web/i18n-lessons-de.js` (German overlay for all 16 Learn lessons); wired `data-i18n*` attributes across `index.html` (header, toolbar, panels, bug report, help modal, footer).
- Added `HELP_MAP_DE` in `web/app.js` for German Help/Tool Table tooltips, applied only when `I18N.getLang()==='de'`; Klartext (BLK FORM, TOOL CALL, CYCL DEF, M-functions, Q-tokens, `learnSnippet` programs) stays untranslated.
- Added `tests/i18n-de.test.js` guarding key coverage (no missing/orphan German keys) and lesson-overlay parity.

## v0.868 — analytic TNC 640 radius compensation

- Kept L/C/CR/CT/CP/RND/CHF as exact primitives through RL/RR calculation, including exact L activation, finite inner intersections, outer transition arcs and the equal-radius RND limit; only the completed tool-center path is tessellated.
- Collapsed temporary radius-compensation diagnostics during a live L edit into one warning, reordered L fields to XYZ/R/F/M and added regressions for the reported PROGRAM.H contour.

## v0.867 — mobile numeric sign toggle

- Added shared sign handling for BLK FORM, guided L/C/CC/CR entry and cycle Q-value editing: a mobile minus is normalized to the front of the value and toggles an existing negative value back to positive.
- Added CR-radius sign entry for the documented minor/major-arc choice and focused regression coverage, including soft-keyboard fallback behaviour.

## v0.866 — desktop F menu placement

- Open the desktop-only F menu below its trigger, preserving its mobile-native
  selector and click-to-select behavior.

## v0.865 — desktop F menu and called-LBL status

- Kept the compact native F selector on mobile, while desktop now uses a
  persistent click-to-open menu that closes only after a choice, Escape or an
  outside click.
- Made simulation LBL status recognize expanded `CALL LBL` segments without
  changing their existing editor-line highlighting; added focused regressions.

## v0.864 — first tutorial orientation lesson

- Ported only `L00` Start here from the older preview branch onto the current
  main: three information slides, visual Hint 1–3 progression and an ungraded
  editor/3D walkthrough.
- Hid the solution control for this intro lesson and added focused regressions;
  all later lessons and current parser, cycle and 3D behavior remain unchanged.

## v0.862 — Tool Table audit fixes

- Added one validation path for CRUD and imported tools, transactional `.tnt`
  import, duplicate-T protection, HTML escaping and complete simulation-state
  invalidation after table changes.
- Preserved valid zero values, kept RT references consistent across renames and
  deletes, and implemented TL/RT replacement plus TIME2 locking semantics.
- Added focused Tool Table and parser regressions covering CRUD, import/export,
  invalid input, active radius refresh, locked tools and replacements.

## v0.861 — accepted shorter tutorial release

- Recorded user acceptance of the two-slide Start here tutorial and prepared
  the final web merge plus deliberate Android port.
- Kept the existing five-step guided coach unchanged.

## v0.860 — direct Hint slide

- Removed the second tutorial diagram and its extra warm-up wording.
- Made the slide solely explain the three progressive Hint levels and their
  non-destructive behavior.

## v0.859 — shorter Start here lesson

- Replaced three explanation-heavy tutorial slides with two direct slides:
  task → editor → Check, followed by the exact comment warm-up.
- Simplified both tutorial diagrams and shortened the warm-up wording while
  deliberately keeping the accepted five-step guided coach unchanged.

## v0.858 — accepted Learn audit release

- Moved the user-accepted Learn audit from TODO into BUG_HISTORY with all ten
  implementation and visual-review attempts preserved.
- Prepared the complete v0.849–v0.857 Learn package for production merge and
  deliberate Android port.

## v0.857 — full-width tutorial helper cards

- Replaced the three narrow columns in tutorial slide 2 with three stacked,
  full-width rows.
- Split longer Check guidance into separate phrases with generous side margins.

## v0.856 — tutorial card spacing correction

- Replaced the Goals card's outlined status dots with centred text rows.
- Replaced the final circular score badge with a wider rounded rectangle so
  the check mark and 2/2 label remain clear at narrow rendered widths.

## v0.855 — shorter interactive Start here tutorial

- Replaced the intro lesson's three dense text slides with three focused visual
  explanations: the learning loop, practice helpers and the first one-line win.
- Reduced the coach overlay to assignment, editor, goals, Hint and Check; moved
  secondary navigation and password controls out of the first-run tour.
- Required the checked comment warm-up before the tutorial can be completed.
- Preserved specific SVG accessibility labels and removed two stray drawing
  statements from the Learn render path.

## v0.854 — Cycle 208 countersink contact position

- Shifted the Lesson 14 Cycle 208 tool down and into the bore so its right 45°
  flank coincides with the highlighted finished edge.
- Kept the offset visual rather than adding DL/DR labels to the diagram.

## v0.853 — accurate 90-degree countersink section

- Rebuilt Lesson 14's second diagram as a section through real open holes,
  showing a 90° included tool angle, 45° flanks and highlighted finished edges.
- Kept the Cycle 208 panel's orbit while showing the same finished edge at the
  bore rim.
- Moved the last Lesson 13 and 14 labels into line-free regions.

## v0.852 — Learn diagram collision corrections

- Flipped both Lesson 14 countersink silhouettes to the physically correct
  tip-down orientation.
- Moved compensation, LBL reuse, Cycle 208, tapping and DL/DR annotations into
  dedicated clear areas instead of letting geometry cross their text.
- Re-rendered the affected slides in dark and light themes.

## v0.851 — complete Learn slide-image redesign

- Audited and locally rendered every Learn SVG in both supported themes.
- Replaced generic or misleading thumbnails with lesson-specific diagrams for
  safe retracts, slot width, radius-sign arc selection, RND/CHF, peck drilling,
  counterboring, tapping and the final two-pass workflow.
- Added diagrams for LBL execution/reuse, spot-drill-ream sequencing and the
  two hole-edge chamfer methods where the lesson previously relied on text.
- Improved existing drawings with clearer axes, datums, dimensions, contact
  and tangent points, phase labels and stock/profile coordinates.

## v0.850 — clearer compensation and Cycle 208 diagrams

- Replaced Lesson 7's generic toolpath thumbnail with an explanatory RL offset
  diagram and rewrote the slide around the X+50 / X+45 / R5 relationship.
- Replaced Lesson 11's full-blank top view with a large Cycle 208 side view
  separating helical infeed from the floor-level widening rings.

## v0.849 — Learn correctness and accessibility audit

- Made text-based Learn checks ignore comments and added scoped cycle/parameter
  and sequence checks for cycles 200, 201, 208, and 209.
- Added a Learn regression suite covering every official solution, every
  starter, comment-only answers, and wrong-sign chamfer depths.
- Fixed task-specific false positives and missing parameter checks in the arc,
  drilling, pocket, reaming, tapping, and chamfering lessons.
- Improved keyboard semantics, slide controls, diagram alternatives, progress
  feedback, final-answer labeling, light-theme contrast, and crowded diagrams.
- Clarified safety, H7 finishing, tool preselection, Q342, and DL/DR wording.

## v0.848 — machining demo library

- Added four shared demo programs for chamfering, rough/finish contouring,
  drilling/deburring/tapping, and center-drilling/drilling/deburring/reaming.
- Added parser and motion regression coverage for every new demo.
- Closed C12–C14 after the user accepted the v0.847 web preview.

## v0.847 — light grid and Learn hint state

- Added neutral grey 3D table-grid colors for the light theme, including live
  recoloring when the theme is toggled.
- Made desktop Hint actions pin the left Learn scroll container to its bottom.
- Reset the active task, results, and progressive hints when opening a lesson.

## v0.846 — documentation damage control

- Closed C8–C10 after the user confirmed the current web and Android versions
  work correctly; moved their evidence from `TODO.md` to `BUG_HISTORY.md`.
- Replaced the growing root project notes with a concise current contract,
  archived the complete former notes, and routed future technical entries here.
- Tightened `CLAUDE.md` session routing so history is loaded only when relevant.
## v0.863 — 2026-07-16
- Accepted and released the C18 Heidenhain cycle/cutting/validator audit: fixed
  A1–A5 and R1, completed cycle 200/201/208/209 behavior, DL/DR plus RL/RR/R0
  state/geometry, and explicit parser diagnostics for rejected toolpaths.
- Replaced broad radius assumptions with effective-radius and source-primitive
  geometry checks; Complete Part no longer loses valid L blocks and Angle Mill
  validates with 22 roughing plus 22 finishing strips.
- Added full validator/parser regressions, returned dynamic problems to the
  editor, refreshed graphify, and advanced the offline cache to v39.

## v0.880 — 2026-07-18 — one-click bug report / suggestion (web only)
- Replaced the multi-button Bug Report dialog with a single problem/suggestion
  chooser plus one textarea. Bug reports pre-fill a state-based description (JS
  error / lesson active / validator error / default) and attach program,
  version, device, validator messages, app area and recent JS errors;
  suggestions require text, attach only basic context, and never include the
  program. Removed the GitHub-account/Email/Copy/screenshot controls and the
  program/debug previews. `core/bug-report.js` now diverges from Android on
  purpose and posts to `/api/report`.
- Added `functions/api/report.js` (Cloudflare Pages Function): origin-restricted
  to `https://tncsim.org`, verifies a Cloudflare Turnstile token, bounds field
  lengths, and opens a public GitHub issue with a fine-grained `GITHUB_TOKEN` —
  no visitor account required. Public site key in `web/turnstile-config.js`
  (invisible Turnstile), secrets kept as Pages secrets. Setup documented in
  `docs/bug-report-setup.md`.
- Marketing "Free" → "Open" in the titles and "open-source" in the descriptions, meta/OG/Twitter
  descriptions, JSON-LD, manifest, README and privacy page (technical phrases
  untouched). Desktop footer drops "Buy me a coffee" and right-aligns the report
  button; coffee stays only in About as a small link. Privacy policy updated for
  public-issue uploads. English + German UI kept complete; i18n DE test extended
  to scan `core/bug-report.js`. Offline cache advanced to v41.

## v0.881 — 2026-07-18 — new icon / logo / favicon (web)
- Replaced the grid-and-dot brand mark with a radius-compensation motif: a
  rounded workpiece with the cutter tangent on its left edge and the faint
  cutter-centre offset toolpath around it (teal gradient tile, white marks).
- Regenerated `favicon.ico` (16/32/48 PNG-in-ICO), `favicon-32.png`,
  `icon-192.png` and `icon-512.png` (full-bleed for maskable) from one master
  SVG, and replaced the inline header logo to match. Offline cache → v42.

## v0.882 — 2026-07-18 — /api/report accepts the Android app
- Generalised the report Function's origin check from a single origin to an
  allowlist (website + Capacitor app `https://localhost`/`capacitor://localhost`),
  echoing the matched origin in the CORS headers so the app's WebView can post
  to the same endpoint. `ALLOWED_ORIGIN` may override the list (comma-separated).
  Documented the Turnstile `localhost` hostname requirement and the shared site
  key in `docs/bug-report-setup.md`. Offline cache → v43.

## v0.883 — 2026-07-19 — move /api/report from Pages Functions to Workers
- Replaced the unused `functions/api/report.js` Pages Function with
  `worker/report-worker.mjs`, a real Worker entrypoint that handles
  `/api/report` and delegates ordinary requests to the Static Assets binding.
- Added `wrangler.jsonc` with assets-first routing and `run_worker_first` scoped
  to `/api/*`, plus `.assetsignore` so Worker sources, tests, docs, and local
  configuration are not published as site assets.
- Kept the endpoint fail-closed until encrypted `GITHUB_TOKEN` and
  `TURNSTILE_SECRET_KEY` values are installed. Added Turnstile hostname checks,
  stricter request validation, Worker regressions, and corrected deployment
  documentation. Removed the committed always-pass Site Key; production waits
  for the real public key. Offline cache → v44.

## v0.884 — 2026-07-19 — production Turnstile Site Key
- Replaced the fail-closed empty Turnstile configuration with the real public
  Site Key for the Invisible `tncsim.org`/`localhost` widget. The same public
  key is versioned in the independent Android client; both private secrets stay
  outside Git as encrypted Worker secrets. Offline cache → v45.

## v0.918 — 2026-07-28 — programming controls and M-function audit
- Added a conditional persistent Validator ON/OFF control, Android-style guided
  sign editing, TOOL CALL `S10000 F2000` defaults, reliable insertion after
  Clear and gutter deletion for complete BEGIN/END blocks.
- Applied one audited two-M tail grammar to `L`, `C`, `CR`, `CT`, `LP` and
  `CP`, including documented parameter forms, start/end timing, modal cycles
  and explicit warnings for valid effects the simulator does not model.
- Kept embedded M functions in their complete guided positioning editor,
  preserved their parameter tails, added focused regressions and advanced the
  offline cache to v78.


## 2026-10-22 — web audit fixes, APP_VERSION retained at 0.950
- Invalidate prepared paths on tool-table edits/imports.
- Cancel Refine jobs on reset/preparation/Run/Step and reject stale worker and fallback callbacks using job and simulation identity.
- Replace the bull-nose hemisphere/ring approximation with a closed revolved corner profile, including physical DR2. Preserve nominal ball classification.
- Add integrated state and vendored Three.js geometry regressions. Web only; cache v118.

## 2026-10-22 — automated full-demo regression coverage
- Promote audit-only playback and live/Refine material comparison into a CI-discovered test for the actual shipped demo catalogue and default tool table.
- Assert completion, finite and continuous paths, zero collisions, material removal and byte-identical occupancy on equal grids. Rendering remains outside this numeric test.
- Document coverage and boundaries in tests/README.md. No runtime, app-version or cache changes.

## v0.951 — 2026-11-16 — security headers and stalled-network fallback
- `_headers` adds nosniff, Referrer-Policy, six-month HSTS, a restrictive Permissions-Policy and a CSP limited to `frame-ancestors 'self'`, `base-uri 'self'` and `object-src 'none'`. No `script-src` yet: index.html still uses inline handlers. `/api/*` Worker responses are unaffected.
- Service worker: a navigation unanswered for 4 s serves the cached page; that page's subresources then come from the same cache and the late network response is not stored, so cached HTML never mixes with newer scripts. Online behaviour stays network-first. Cache v119.
- Extend `service-worker-cache.test.js` with stalled-connection, late-response and first-visit cases. Web only.

## v1.000 — 2026-11-16 — Learn reference cards, UI shell, version 1.0
- Owner decision: this release is version 1.000 (web was 0.950; 0.951 was never published on its own and its hardening ships in the same push). The About text no longer calls the app an early release.
- Learn: every lesson L01–L23 has a reference `card` (EN in `core/data-tables.js`, DE in `web/i18n-lessons-de.js`) with verified manual pages; `LEARN_MANUALS_DE` added; intro lesson L00 removed; hints no longer point at slides.
- UI: `web/ui-shell.js` menus (Help, Program, Settings), neutral visual style, slate light theme, calm Learn colours, logo as home link.
- Texts: Help, tool-table and What's new copy corrected; lesson 11 renamed to Bore milling. `core/` changes still need the Android port; test suite not run for this entry.
- Learn polish (same release): correct the positive Y axis in the shared blank diagram; flat practice highlights and a neutral manual panel in both themes. Offline cache v121.
- Learn figures (same release): every card carries exactly its lesson's slide figures via `learnFigFrom()`; the card-only `learnFigArcC`/`learnFigArcCR` and the finished-part rule were removed from code and `docs/learn-lesson-guide.md`. All `learnSvg*` drawings replaced by the owner's redrawn set (`--fig-*` palette in `web/styles.css`); obsolete light-theme hex overrides dropped.
- Texts (same release): L11 tasks, hints, labels and slide use the official name bore milling / Bohrfräsen; card rules in L11, L20 and L23 corrected (EN+DE). Starters, solutions and checks unchanged.
- UI (same release): running-line gutter mark and lesson-list hover border use neutral grey instead of the Learn green. All 53 `tests/*.test.js` and `tests/report-worker.test.mjs` pass.

## v1.001 — 2026-11-19 — Learn completion funnel
- Analytics (`web/analytics.js`): `lesson_completed` now fires when the last task's Check passes, not on the Finish button, which most learners skipped after pressing Run. New `lesson_practice_started`, `lesson_task_passed` and `lesson_check_failed` (lesson_id + task only). Funnel events are deduplicated per lesson opening; the password solution shortcut is excluded.
- Learn (`core/learn-tutorial.js`): after the last task, the footer shows Next lesson (`learnNextLesson()`, `_learnNextLessonIndex()`); the final lesson keeps Finish lesson. The success message gets a Run in 3D button. DE strings in `web/i18n.js`. Offline cache v122. `core/learn-tutorial.js` needs the Android port.
- Learn practice lock (`core/learn-tutorial.js`): `learnStartTask()` captures the blocks before and after the answer (`LEARN.lock`); `learnAnswerLineRange()` follows the learner's own lines; `learnEnforceLock()` (called from `updateLineNums()`) rolls back any edit to the locked program; `beforeinput`, line clicks, keypad keys, `insertProgramBlock()`, `deleteLineN()` and Enter (`learnLockEnter()`, incl. a new line above the first answer line for LBL wrap tasks) keep the caret and edits inside the answer. Undo history is cleared per task.
- Practice chrome: body class `learn-practice`; keys not used by the task's answer (`learnTaskKeys()`) and Step/sim Reset/quality/speed/Tool Table/Measure/Path/BLKFORM OFF, Undo/Redo/Reset/Clear/demo picker and locked-row delete buttons are dimmed and inactive, layout unchanged. Task card and desktop banner show `learnAnswerHint()` (lines to write). All 45 official solutions pass Check with the lock active. `core/` files changed: `learn-tutorial.js`, `editor-core.js`, `field-editing.js` (Android port pending).
- Practice no longer hides the desktop editor header row or the mobile app header and editor header row; they stay in place, dimmed and inactive (owner: layout must not change during practice).
- Practice question (desktop banner, mobile task card) and the answer lines use the light-theme palette on white in both themes; the rest of the editor keeps its theme (`body.learn-practice` token re-scope in `web/styles.css`).
- Practice polish: the `; >>> YOUR ANSWER` line is no longer injected (`_learnStarterPlan()` inserts only blank answer rows; the highlighted locked range replaces it); task keys are flat amber (the same mark as the answer range), unused keys dimmed further; light theme greys the locked program and frames the white answer rows and the question.
- Final lesson L23 is free practice (`free:true` in `core/data-tables.js`): no answer range, no lock, no dimmed controls, no hints and no failed-check hints. Body classes split: `learn-practice` (any task: white question) and `learn-locked` (lock active: dimmed chrome, amber task keys).
- What's new and the bug report use the Learn card style: sans text, neutral surfaces, one muted primary action (`--calm-pri`).
- Light theme practice: answer rows and their line numbers are pale yellow (#fbf0d4) instead of white; task keys a softer yellow (#e8cf96, dark text).
- Practice keeps the editor header row (Learn, Help, Program) visible and active on desktop and mobile; light theme question card is pale yellow (#fbf0d4).
- Mobile practice keeps the app header (logo, What's new, theme, About) active as well.
- Practice keeps every working control active (Step, sim Reset, quality, speed, Tool Table, Measure, Path, BLKFORM OFF, Undo/Redo, mobile app header). Only editor Reset/Clear/demo picker, locked-row delete buttons and keys the task does not use stay dimmed.
- Task review (EN+DE): L01.1 hints and check hint refer to the highlighted `;` line; L02.3 hint drops the "drilling gap"; L09.1 hint explains Enter above the first highlighted line; L11.1 EN hint adds Q370=+1; L21.3 prompt no longer asks to replace a call that is not in the program; L23.1 check hint CHF 15 between L Y+5 and L X-5. Answer hint counts only non-comment lines (L02.3: 5) and says "Add N lines around the highlighted lines" for wrap tasks; replacement tasks enable keys only for added blocks. Browser sweep: all 45 tasks fail when empty, pass with the official solution under the lock, and every Run task program passes validateProgram.

## v1.001 follow-up — 2026-11-19 — What's new for the Learn update (owner: no version bump)
- `web/whats-new.js` announces the Learn practice changes (EN+DE) with `mergedAt` 2026-11-19T15:50:00Z. The popup no longer shows a version number (About stays the single version display); `version` field removed. Test asserts no version in the popup header. Offline cache v123.

## v1.002 — 2026-11-19 — BLK FORM Insert inside a locked Learn task
- Fix C63: in L01 tasks 2 and 3 (no BLK FORM in the starter) the BLK FORM
  panel's Insert targeted the end of BEGIN PGM, which the v1.001 practice lock
  treats as locked prefix. `learnLockCaret()` checked only the textarea
  selection, so the insert went through, `learnEnforceLock()` rolled it back
  and only the "highlighted lines" toast remained. `learnLockCaret(start,end)`
  now checks the explicit target and `insertProgramBlock()` passes it, so
  panel insertions are redirected into the answer range.
- New `tests/learn-lock-blk-insert.test.js` (fails without the fix) and
  `tests/learn-lock-insert-sweep.test.js` (all locked insert tasks accept
  their solution through `insertProgramBlock()`). Offline
  cache v124.

## v1.003 — 2026-11-19 — Lesson 2: annotated TOOL CALL figure
- New `learnSvgToolCall()`: `TOOL CALL 2 Z S4000 F400 DL+0.2 DR-0.1` with
  arrows and labels for tool number, spindle axis, speed, feed, DL and DR.
  It replaces the end-mill figure `learnSvgTool()` (removed) on the L02 card
  and on slide 2 (EN+DE). Card syntax is now `TOOL CALL n Z S.. F.. DL.. DR..`
  with a sentence on the optional delta values; slide 2 text explains DL/DR
  and that L and R come from the tool table. Figure labels stay English like
  the other figures. Offline cache v125.

## v1.004 — 2026-11-19 — Lesson 3: tool goes down beside the blank
- L03 task starters use `BLK FORM 0.1 Z X+30 Y+0 Z-20` (blank 70 x 80 x 20)
  so the D10 tool at X+20 descends beside the blank (edge 5 mm away) and
  enters it from the side with `L X+80 F300`. Task 1-3 prompts, task 2/3
  hints and one check label updated (EN+DE). Tasks, solutions and checks are
  otherwise unchanged. Browser run of the full task 3 program: open slot from
  the X+30 edge, no problems or collision warning. Offline cache v126.

## v1.005 — 2026-11-20 — Lesson 4 rebuilt: incremental IX / IY
- L04 is now "Incremental moves — IX / IY" (EN+DE): no slot wording, no
  depth passes. Blank `X+30..X+100` as in L03; starters bring the tool to
  X+20 Y+60 Z+2 beside the blank and end with `L Z+50 FMAX`. Tasks:
  `L Z-2 F150` + `L IX+60 F300`; `L IY-20` + `L IX-30`; `L IY-20` + `L IX+30`
  (non-crossing staircase path). Card rule notes that an exact-width slot is
  milled with CYCL DEF 253 and a smaller tool, which the simulator does not
  support yet. `learnSvgSlotWidth()` removed (diagram factories 30).
- `learnSvgToolpath()` (used only by L04) skips the leading rapids from the
  home position, puts the start dot where they end and sizes the view to the
  blank plus every drawn point, so a start beside the blank is visible.
- Browser run of the full program: open entry from the X+30 edge, staircase
  groove, no problems. Offline cache v127.

## v1.006 — 2026-11-20 — Lesson 5: tool goes down beside the blank
- L05 starters bring the tool to X+50 Y-10 (5 mm in front of the blank edge
  Y+0 with D10), feed down to Z-2 there and enter with `L Y+10 F300` before
  `L X+20 Y+45`. Arcs, tasks, solutions and checks unchanged. Browser run of
  the full program: entry from the Y+0 edge, closed shape, no problems.
  Offline cache v128.

## v1.007 — 2026-11-20 — Mobile: tap after a block opens its field editor
- C64: on mobile web, a tap in the free space after an L/C/CR/… block only
  placed the caret in the editable textarea, so the phone raised its full
  text keyboard and hid most of the screen (seen in L07 task 1 when adding
  RR). `web/app.js` now opens the guided field editor of that block on
  `isMobile()` (same field as tapping its last parameter). Desktop keeps the
  caret (rule #22, updated). Browser check with a touch phone profile: tap
  after `L Y+0 F300` opens the F field with the decimal keypad; pressing L
  afterwards still inserts the new block after that row; desktop unchanged.
  Offline cache v129.

## v1.008 — 2026-11-20 — L09 task 1: empty answer rows for LBL 1 / LBL 0
- C65: the wrap task (LBL 1 above, LBL 0 below the two drilling blocks) only
  highlighted the two existing blocks. The keypad inserts after the caret row,
  so LBL 1 could not go above them and LBL 0 below hit the locked rows; on a
  phone (no Enter) the task could not be finished. `_learnStarterPlan()` now
  reserves one empty answer row per block the official replacement adds
  before/after the highlighted ones; `_learnSolvedCode()` splices the answer
  range. Task hint and the "add lines" answer hint updated (EN+DE).
- Scan of all lessons: L09 task 1 is the only edit task that adds blocks; all
  41 insert tasks were already covered. `learn-lock-insert-sweep` now also
  inserts each added block of such tasks through `insertProgramBlock()` and
  compares with the official solution. Browser check (touch phone profile):
  LBL SET on the empty rows gives LBL 1 / blocks / LBL 0, no lock rollback.
  Offline cache v130.

## v1.009 — 2026-11-20 — Mobile Enter in the field editor opens a new row
- C64 follow-up: after v1.007 a mobile tap after a block opened its field
  editor, but Enter there did nothing (the document Enter handler ignores the
  hidden `#mobileInput`), so tap-end + Enter no longer created a row. A
  `keydown` Enter on `#mobileInput` now commits via `exitFieldMode()`, calls
  `editorInsertBlankAfterActiveBlock()` (Learn lock aware) and blurs the
  textarea, leaving the caret on the empty row without the text keyboard.
  Browser checks (touch phone profile): tap end + Enter + L fills the new row;
  before END PGM it opens the row above END; in L07 task 1 the new row joins
  the answer range without a lock notice. NOTES rule #22 updated. Cache v131.

## v1.010 — 2026-11-20 — L06 and L09: end mill no longer plunges into the blank
- Scan of all 15 lessons (every task's official program, parsed in the
  browser): a vertical feed below the surface with the tool over the blank,
  excluding drilling cycles, remained only in L06 tasks 1-3 and L09 task 3.
  Both now start at X-10 (5 mm beside the blank edge with D10), go down there
  and enter from the side with the first X move. L09 task 3 wording no longer
  says slot/plunge (EN+DE); check label updated. Checks and solutions are
  otherwise unchanged. Browser runs: no problems, no collision warning; the
  re-scan reports only drilling/tapping/countersinking cycles. Cache v132.

## v1.011 — 2026-11-21 — Confirmed findings of the external audit
- An external (Gemini) audit of tncsim.org was checked against the code; the
  reproducible parser and HTML-injection findings are fixed. Parser: an `L`
  block with M99/M89 now flushes the pending batch, so the next block starts
  from the real post-cycle position (no 45 mm Z drop between holes); an inside
  arc/RND equal to the tool radius (offset point) is ignored by the loop check;
  standalone M3/M5/M7/M8/M9/M13/M14 events inside an RL/RR run are lifted out
  and reinserted by block index instead of splitting the run; a zero-length
  RL/RR activation is kept as a marker; substituted Q values are written as
  plain decimals (`qNumberText`, no exponent); parser RND accepts `R+5`; the
  inline Q206 zero check reads decimals. UI: Problems messages, Q-popup
  comment/value, export-fallback filename, sim info, tool legend and field
  panel use `toolEsc` before `innerHTML` (this also makes `<no.>` hints
  visible). New `tests/gemini-audit-2026-11.test.js`; `tests/_tool-esc.js`
  gives single-module tests the real helper. All 56 Node test files pass.
  Web only; Android `www/core/` port pending. Cache v133.

## v1.012 — 2026-11-21 — Even playback at every speed
- `advance()` broke the frame after every completed segment longer than
  0.5 mm and dropped the rest of the frame time, so at higher speeds the pace
  depended on segment length (600 x 1 mm took 600 frames instead of 36 at
  100x). It now yields only when a 12 ms per-frame work budget is spent, and
  unused time carries into the next frame (`_advanceCarry`, capped at
  0.25 s, reset on prepare). A held cycle retract also carries its unused
  time. Dwell uses the same `simTimeScale()` as motion. The ATC animation
  scales with the speed buttons (about 1.5 s at 1x, at least 0.15 s); before
  it always took about 1.5 s. New `tests/playback-pacing.test.js`; all 57
  Node test files pass. Cache v134.
- Owner decision: 1x is machine time. `VISUAL_GAIN` 3 -> 1 and `RAPID_MMS`
  150 -> 20000/60, the same FMAX as `calcEstTime()` (measured: 100 mm at
  F600 = 10.0 s, 300 mm FMAX = 0.9 s). Start speed stays 1x. Frame `dt` bound
  0.1 -> 0.25 s in `loop()` and `loop2d` so slow frames keep the ratio.
- Review follow-up: `_advanceCarry` (real seconds) is cleared by `onStop()`
  and `changeSpeed()`; it is now kept only for a held cycle retract. When
  the 12 ms frame budget runs out the unused time is dropped, so a CPU-bound
  run slows evenly instead of catching up 0.25 s (25 s at 100x) in one frame.
  `updateATC()` uses `simTimeScale()`; harness `RAPID_MMS` = 20000/60;
  pacing test covers the budget drop, carry reset and ATC scaling. Note:
  `calcEstTime()` excludes the ~1.5 s ATC animation per tool change at 1x.

## v1.013 — 2026-11-22 — Refine and live cutting speed (test branch, mobile Chrome)

- Cutting keeps the highest possibly-solid layer per XY column (`colTop` in the
  Refine worker, `VX.top` live) instead of rescanning every layer to the top of
  the stock. Limiting the scan to LCUTS was rejected: the shank above LCUTS
  removes stock too (marked 255), so it changes the result.
- Worker and live Marching Cubes find the surface cells first and then fill
  exactly sized typed arrays; no per-cell objects or multi-million-entry arrays.
- Worker arrays go straight into the BufferAttributes; no `Array.from` round
  trip and no second normal computation. The main-thread fallback now announces
  itself before it blocks the page.
- Toolpath buffers upload only the changed range; program rows and LBL are
  cached; HUD and status text are written only when they change.
- `?perf=1` adds the Refine time and where it ran to the status line.
- `tests/voxel-fast-path.test.js` pins worker, cut, mesh and collision output to
  v1.012 hashes. Refine, 100x100x30 default quality, desktop: Chrome 4.1 -> 0.6 s,
  Firefox 4.6 -> 0.7 s, Chrome without optimizing JIT 56 -> 4.9 s. Voxel
  resolution and budgets are unchanged. Not yet checked on a phone.

## v1.014 — 2026-11-22 — Refine timing fits the phone status bar (test branch)

- `?perf=1` shows `Refined in 2.1 s (worker)` instead of appending the time to
  the normal text, which a 360 px wide status bar cut off.
- Old/new comparison with a fixed clock: 11 programs x 2 qualities identical in
  stock, colors, collisions, status text, LBL and the run after a reset. Partial
  path uploads: 0 differing pixels against a full upload after run, path off/on,
  stop, reset, second run and a quality change.
- Editing the program while Refine ran left its indicator and button busy; a
  stale job now releases them (worker progress/done/error and the fallback,
  whose new 50 ms delay had the same gap). `getLblAtLine()` accepts only numbers.

## v1.015 — 2026-12-03 — 3D edge lines (GitHub #50) and audit 2026-11-26 fixes

- The blank's outline lines are black (`EDGE_LINE_HEX`) instead of `0x3c3e42`.
  They still hide at the first cut.
- New screen-space edge pass in `core/render3d.js`: opaque lit meshes are drawn
  once more into a target with view normal and 16-bit log depth, then a
  full-screen overlay draws black at depth steps (nearer side) and at creases
  over 65° whose both sides continue as faces. Mesh-edge lines were rejected:
  `EdgesGeometry` at 35° blackened the voxel walls (45° Marching Cubes facets)
  and took 1.8 s for a 960k-triangle Refine mesh.
- Every 3D paint goes through `render3dFrame()` (loop, stock toggle, context
  restore). The pass needs fragment `highp`; any error disables it and falls
  back to the plain render.
- Owner review: 1 px black lines were visible but harsh (jagged, broken);
  a translucent highlight/shadow variant was too faint. Final: the edge test
  writes a 0/1 mask target, and a narrow 3x3 filter blends it as black at 90%
  (1.0 on a one-pixel line, 0.29 beside it, `uSide` 0.2), an even anti-aliased
  line about 1.3 px wide that also closes single-pixel gaps. A 1.5 px tent
  (0.5 beside the line) looked too thick to the owner.
- The crease sample distance follows the mesh on screen: `VX.refineCell` (set
  in `triggerRefine()`) once the Refine mesh replaced the chunks, otherwise the
  live cell. A chamfer wider than one cell gets no line; the owner prefers the
  plain colour band there. Settings → 3D edges On/Off (`tncSimEdges3d`);
  off by default (owner, 2026-12-03), only a stored `on` enables it.
- Desktop Chrome: 1.35 -> 2.0 ms per frame (860x676, 125k-triangle live mesh,
  first version); 0.56 -> 0.78 ms (900x620, 878k-triangle Refine mesh, final).
  All 59 Node test files pass. Not yet checked on a phone. Android port pending.
- Audit 2026-11-26 (`audit_tncsim_org.md`, owner's file), confirmed in code
  and fixed:
  - H2 `core/qparam-panel.js`: one shared `Q_POPUP_LINE_RE` for open and
    confirm, anchored before the comment and accepting a decimal comma. The
    Angle Mill line `Q1 = Q1+0,5774` opened the popup with `Q1` and Done
    wrote `Q1=+5+0,5774`; `Q202=+11,5` became `Q202=+6,5`. `openQPopup()`
    returns false for an expression and the editor tap falls back to text
    editing. The desktop Q-parameter panel accepted no `q` or `,`; both
    handlers now map `q`→`Q`, `,`→`.`.
  - M4 `core/help-popups.js`: `openHelp()` lists `q-high`, `CT` and the
    APPR/DEP family (touch devices have no hover help).
  - M5: `clearSimInfoPanel()` empties `#toolLegend`; `switchView('3d')`
    shows it only with content.
  - L3: a second finger clears the pending measure tap; About's external
    links get `rel="noopener noreferrer"`.
  - M2/L2: removed the unreferenced `l04-card.png`/`l04-slides.png`
    (650 KB), `scripts/` added to `.assetsignore`, JSON-LD says 15 lessons,
    `security.txt` has `Expires` and a mailto contact, About links
    `/privacy.html`, which is now in the sitemap.
  - Regression: `tests/audit-2026-11-26.test.js`; all 60 Node test files
    pass. Not changed (open in TODO): H1 Android port, H3 legacy
    `/api/report`, M1, M3, M6, L1, the Cycle 208 learn page, sitemap
    `lastmod`, CSS layers and fonts.
    `learnSolve()`'s password prompt is the owner's own helper, not a bug.

## v1.016 — 2026-12-20 — simulation fidelity, debugging, contours, transformations, pocket cycles

- Collisions: shank above `LCUTS` and holder contact, confirmed only from 0.25
  cell depth; straight plunge with `RCUTS=0` and tapping without a pilot hole
  are amber warnings. Cut code 254 marks collision cells. Live cutting and
  `REFINE_WORKER_CODE` repeat the same logic.
- Playback: `seekToBlock()` with Step Back, timeline scrubber, breakpoints in
  the gutter and Run to cursor (F4); vc, fz, RL/RR, active cycle and Q-Watch in
  the live panel. Segments carry `originLine` and `qSnapId`. From the program
  end Step Back counts from the last segment (C68).
- XY toolpath: zoom, pan, adaptive grid, datum, tool colours, nominal contour
  (`prog.nominalSub`), cutter circle and selection in both directions with the
  editor.
- 3D: cross-section in X, Y and Z including the edge pass, Ortho/Persp, Circle
  diameter from three points, snapping to programmed floors in Measure.
- View cube (`#viewCube`, owner's request, replaces a first preset bar that was
  never released): a CSS 3D cube turned by `_viewCubeSync()` from the camera
  quaternion in `render3dFrame()`, about 2 us per frame and no extra WebGL.
  Faces call `setViewPreset()`, now for all six sides. Corner buttons
  (`_viewCubeCorners()`, four per face) pass a corner `[sx, sy, sz]` to
  `setViewPreset()`, which looks straight along the cube's diagonal at the ISO
  distance (owner's choice); the house keeps the ISO angle.
  The three squares of one corner light up together under the mouse
  (`_viewCubeHot()`), so the corner reads as one piece.
  Head-on only one face is visible, so four arrows lead to the neighbours in
  `VIEW_CUBE_NEXT`.
  `_viewCubeLayout()` keeps it below canvas buttons that would reach under it
  and hides it in a pane lower than the cube. The measuring results moved to
  `#viewDock` at the bottom right, above the section panel.
- Contours and flow: `RND` next to arcs (`_rndFit`), `IX`/`IY` and `LIN_Z` in
  C, CR and CT, `CYCL CALL POS`, M89, `FN 9` to `FN 12`. `expandLblLines()` is
  now an interpreter. New errors as on the control: `CHF` next to an arc, `RND`
  before `CT`, `Z`/`IZ` in an arc block, M89/M99 under RL/RR.
- Transformations: Cycles 7, 8, 10 and 247 combine in program order.
  `placeSegment` maps every segment, so cycles and compensation stay in
  programmed coordinates. Each `7.x` row has its own block number
  (`model.blockCount`). Cycle 10 cancels RL/RR.
- Cycles 251, 252 and 253 share `millPocket()`; 220 and 221 run at their
  definition and replace Q200, Q203 and Q204 of the active cycle (NOTES rule
  26). `RCUTS` stays the number of center-cutting teeth, so the plunging helix
  uses the effective tool radius.
- Live mesh: a wall or floor triangle without a cut code at its rounded center
  takes the code of a removed corner of its cell. Before, rounding left cut
  surfaces in the stock color until Refine, depending on their position (C69).
- Drilling cycles 203, 205 and 240 (M8) share `drillCycle()`; their infeeds
  come from `drillInfeeds()` (Q202, Q212, Q205). Q395 is now one helper
  (`cycleTipDepth`) for 200, 203 and 205. FMAX is a valid value only for the
  feeds the manual allows (`cycleRapidParameter`); a feed at or above 20000
  mm/min, such as Q208=+99999, moves at FMAX. The Q popup asks the cycle which
  feeds take FAUTO and FMAX. Default tool T9 `SPOT_D12_90` (owner's choice).
  Programs without the new cycles give the same segments and diagnostics as
  before (1500 random programs).
- Tapping cycles 206 and 207 (M9). 207 runs through the code of 209 without
  chip breaking (`rigidTapping()`: S of the TOOL CALL required, a PITCH
  mismatch is an error). 206 (`floatingTap()`) taps at Q206 with the running
  spindle, M3/M4 gives the thread hand, dwells Q211 and leaves with the spindle
  reversed. As on the control it neither starts the spindle nor compares PITCH:
  a stopped spindle or Q206 / S more than 1 % off PITCH is a warning. Both set
  `threadHand`, so the M1 check for tapping solid stock covers them. 1500
  random programs without them give the same segments and diagnostics as
  before.
- Share link (M10, web only): `web/share-link.js` puts `{v:1, name, code,
  tools}` into the fragment `#p=1z...` (format digit, deflate-raw through
  `CompressionStream` or `u` for plain, base64url), so no program reaches the
  server. `tools` are the called tools plus their RT replacements. Opening is
  checked before anything is shown: at most 200000 characters encoded and 1 MB
  unpacked (decompression stops at the limit), JSON shape, types and version,
  every tool through `normalizeImportedTool`/`toolEntryErrors`; text only via
  `textContent`. Own dialog after the autosave restore, per-tool choice for
  differing tools, Learn waits (`closeLearn` hook), fragment removed by
  `history.replaceState` keeping `?lang`. Import and the link share
  `loadProgramText()` in `core/editor-core.js`. Analytics events
  `share_link_created`/`share_link_opened` without data. Hidden in Capacitor;
  in ui-shell it is the Program menu item "Share link…". Precached, cache v138.
- Stud cycles 256 and 257 (M11): `millStud()` with `studGeometry()`,
  `studLap()` and `studLapCount()` in `core/parser-engine.js`. A stud is one
  convex shape with 8 edges (rectangle with corner radius or chamfer, circle),
  so laps blend point by point. 256 mills concentric laps from 2 mm beside the
  blank (Q437 = 0) or a spiral from a corner (Q437 = 1 to 4), 257 a spiral from
  the polar angle Q376 (-1 = 0°, owner's choice). Stepover at most Q370 x R,
  plus extra laps while a corner gap is wider than the tool (owner's choice).
  Approach and departure are semicircles; side finishing Q338/Q385 and floor
  finishing Q369 as in the pockets. The tool stays beside the stud
  (`studEndPoint()` for the validator's arc check). A blank equal to the stud
  and a negative Q368 are allowed; without Q215 only roughing runs. 1500
  random programs without them give the same segments and diagnostics as
  before; 24 of 24 injected faults are caught by the new test.
- Face milling cycles 233 and 232 (M12): one path generator `facePlan()` in
  `core/parser-engine.js` (`millFace()` pushes its moves, `faceEndPoint()`
  serves the validator's arc check). The surface is a rectangle in a local
  system from its start corner (232: Q225/Q226; 233: Q367, missing = -1 = the
  tool position; negative Q218/Q219 point the other way, Q350 = 2 runs along
  Y). Equal infeeds of at most Q202 (233 also at most LCUTS), the last one
  the allowance Q369 at Q385. Meander (Q389 = 0/1), line by line (2/3) and
  for 233 a spiral inwards (4); 232 reverses every further infeed and reduces
  the stepover by R2 + DR2. The 233 limits Q347 to Q349 stop the paths R + Q368
  before a wall, run line by line on arcs of Q220 at the wall and finish the
  walls (Q338 per infeed, at Q385) before the floor. Cycle feeds accept FAUTO
  (Q207, Q385, Q253) and Q253 FMAX. Programs without them give the same
  segments and diagnostics as before (3010 random programs); 30 of 30 injected
  faults are caught by the new test.
- Contour train, Cycles 14, 270 and 25 (M13): `slContourFromLabels()` reads a
  contour subprogram (L, LP, C, CC, CR, CT, CP, RND, CHF, Q assignments) as
  exact elements; the program run skips these rows. `contourToolPath()` offsets
  them with the RL/RR helpers, also at the starting point of a closed contour,
  and drops the parts where the tool would damage the contour. `contourTrainPlan()`
  mills it in infeeds of Q10 with the approach of Cycle 270; Q15 sets climb,
  up-cut (also with M4 and mirroring) or reciprocation. With Q18 only the material
  that the coarse tool left is milled (Q446 to Q448). The corner join of
  `_offsetRunAnalytic()` moved to `_rcJoin()` without a change in behavior: 3375
  programs of the test files and demos give the same segments and diagnostics
  as before. About 24000 random contours had no damaged contour, gap or missing
  part; 28 of 28 injected faults are caught by the new test.
- Contour pocket, Cycles 20, 21 and 22 (M14): `slCombine()` joins the subcontours
  of Cycle 14 to one area (sum, difference, intersection; pocket or island from
  RL/RR and the direction of the contour). An own offset engine for lines and arcs
  (`slOffset()`, `slLevels()`) gives the laps around the islands, `slPocketPlan()`
  the moves: Cycle 22 mills each area from the inside out in infeeds of Q10,
  plunges vertically, on a helix or to and fro (Q19 with ANGLE), slows down
  full-width cuts (Q401) and with Q18 mills only what the coarse tool left; Cycle
  21 drills exactly where Cycle 22 plunges. Subcontours are closed with a straight
  line if necessary and may contain Cycles 7, 8 and 10. Lines and arcs are exact,
  the moves on arcs are chords within 0.01 mm. `planMoves()` and
  `contourResidualAreas()` are shared with Cycle 25. A Cycle 25 with a tiny Q10 no
  longer stops the validator with an exception, and QS18 gives one message instead
  of two. About 2200 random contour pockets (each also with fine roughing) and 1400
  random programs had no damaged contour, rapid move in the material or material
  left; 3840 programs of the test files and demos give the same segments as before
  (1e-14 mm) and the same diagnostics except for QS18; 28 of 28 injected faults are
  caught by the new test.
- Contour pocket finishing, Cycles 23 and 24 (M15), on the area and the offset engine
  of M14. Cycle 23 runs the laps of Cycle 22 at the full depth Q1 and comes down on a
  quarter circle in a vertical plane where there is room. Cycle 24 (`slSidePlan()`)
  follows every contour at R + Q14 in infeeds of Q10; `slContact()` looks for a place
  where the tangential arc fits and starts in material that is already cleared. The
  rough-out tool Q438 (-1 = that of the last Cycle 22) gives the check of p. 301.
  Islands without a pocket are milled around. About 1500 random programs with 22, 23
  and 24 had no damaged contour, rapid move in the material or material left; 4087
  programs of the test files without the new cycles give exactly the same segments and
  diagnostics as before; 33 of 33 injected faults are caught by the new test.
- Seventeen new regression files; all 77 Node test files pass. Programs without
  the new functions give the same segments and diagnostics as before in one-off
  comparisons (3144 before/after transformations, 709 before/after pockets).
- Not checked: a real phone (only a 375 px window in desktop Chromium), a real
  TNC 640, and the German cycle names against a German manual. Android port
  pending.
- Owner requests 2026-12-21. New `core/import-compat.js`: `adaptProgram()`
  rewrites or empties rows before validation and parsing, `softenCompatProblems()`
  turns errors that only follow from a skipped block into warnings. `TOOL CALL`
  without a number keeps tool, spindle, coolant and RL/RR (`SPEED_CALL`). The Q
  evaluator knows SQ, NEG, SGN, LN, LOG, EXP, PI, `^`, DIV, LEN and ANG.
  `PROGRAM_LINE_LIMIT` is 20000 (19000 blocks: validation and parsing about
  0.25 s each). Tool names up to 32 characters, T up to 32767. Import decodes
  UTF-8, UTF-16 with BOM and Windows-1252. `web/import-tools.js` offers missing
  tools. Segments carry `modalM` for the status card; `viewHintHtml()` is the
  only source of the 3D hint. `highlightActiveLine()` gives the gutter the scroll
  position the text really has (it ran up to a row ahead). `#blockCount` and
  `#stepBackBtn` are hidden by CSS (owner's choice; the button is gone since 2026-12-24, see below). Run to cursor and F4 removed.
  `endSimulationForNewProgram()` rewinds when the editor gets another program. Cache v139.
- Audit before the release, 2026-12-24, with programs of real parts, the Klartext
  Portal and CAM posts. Import and flow: `~` continues any block, a trailing
  decimal point and a decimal comma, `Q208=MAX`, `S(VC=...)` for the active tool,
  blocks without `L`, spaces in the program name. Q parameters in `CALL LBL`,
  `REP`, `GOTO LBL` and `TOOL CALL`; `Q108` to `Q111`, `Q113`, `Q114` and `Q120` to
  `Q122` have values, `QR` without a value is 0 with a warning. A Q assignment
  directly behind a cycle belongs to the program, and a cycle parameter changed
  after the definition counts. `M99` may stand alone in a block.
- `LP IPR` (incremental polar radius, Klartext p. 91) works in every plane, in contour
  subprograms and with the I key; `lpRadius()` is the one place that reads PR and IPR.
- Timeline or Reset during the tool change animation: `_cancelActiveATC()` draws the
  current tool when the animation ends before its swap, and `resetState()` uses it too.
  Before, T5 kept the shape and colour of the previous tool (N-37), and Reset left
  the waiting tool in the scene.
- Arcs: the end point of `C` may lie up to 0.016 mm off the circle. `readPole()` and
  `readUprightMove()` give `CC`, `C`, `CP` and `LP` the planes Z/X and Y/Z, without
  helix and RL/RR.
- Contours: `slContourFlow()` runs `CALL LBL` and `FN 9` to `FN 12` in a subprogram,
  `slContourTokenFault()` reports typing errors, `slTrimOverlap()` closes a contour
  whose end overlaps its start. RL/RR in the second block, `C DR+` as a full circle
  and a negative radius with Q3 are accepted.
- Cycles: 233 returns Q200 above the last layer with Q389 = 2 or 3 and makes no
  rapid move through material; 201 takes Q208 FMAX and FAUTO; Q369 may equal the
  depth; the validator passes the values of 220 and 221 on. A tool change below the
  top of the blank raises the tool first, and a cycle call with a stopped spindle
  is a warning.
- Live cutting and `REFINE_WORKER_CODE` give the same grid, cut codes and mesh
  (`tests/refine-parity.test.js`): LCUTS 0 means 99999 in both, a tool with R 0 keeps
  its radius, R2 includes DR2, and Refine keeps the collision cells (254).
- Share link: Umami no longer gets the fragment, `CUR_TIME` is not sent. The privacy
  page describes share links, local storage and the analytics events.
- Editor: opening a guided block rewrites it, so `guidedKeepsBlock()` leaves a block
  that would lose a word as text; `builderFields()` offers `C` either `Z` or `LIN_Z`
  from the plane of the last `CC`; `LP` has a field for the radius
  compensation. An Undo entry that replaced the whole program keeps its name and
  demo. `#editScrollRail`, `#stepBackBtn` and `onStepBack()` are removed.
- German: `uiText('English source')` with `UI_TEXT.de` in `web/i18n.js` for the panels of
  the editor and the tool table; `tests/i18n-de.test.js` finds missing and unused texts.
  Messages of the check and the status bar stay in English.
- Ten new regression files; all 88 Node test files pass.

## v1.017 — 2026-12-27 — cycle fidelity, inline cycle parsing and guided editor fixes

- Cycle 200 (`core/parser-engine.js`): `Q211` now dwells once after reaching the
  final hole depth instead of inside the `Q202` peck loop (TNC 640 Machining
  Cycles p. 78, matching `drillCycle()` for 203 and 205).
- Cycles 251 to 253 and 256, 257 (`millPocket()`, `millStud()`): side-finishing
  infeeds (`Q338`, including `Q338=0`) are capped at `tool.LCUTS`, matching
  roughing and Cycle 233 `sideFinish()` so walls deeper than `LCUTS` no longer
  trigger false shank collisions (`254`).
- Cycle 208 (`boreRing()`): when `R2 + DR2 >= effR` and `Q370 > 0`, `ANGLE` now
  limits the helical descent along `curR` instead of falling through `angleStep = 0`.
- Inline `CYCL DEF` rows in `parseProgram()` now share `applyInlineCycleQ()` for
  `FAUTO`, `AUTO`, `FMAX` and Q expressions, matching `validateProgram()`.
- Editor and import (`core/editor-core.js`, `core/import-compat.js`):
  `sanitizeVal(v, 'feed')` and `tokenFor()` preserve `AUTO`/`FAUTO`;
  `analyzeProgramRows()` keeps `Q... AUTO` and `QS13`/`QS18`/`QS438` rows inside
  non-tilde `CYCL DEF` blocks; `adaptCycleRows()` distinguishes unseen optional
  parameters after a row without `~` from repeated ones and keeps top-level
  `Q18 = ...` behind a completed non-tilde Cycle 25 in Q-Watch (`C70`).
- New `tests/audit-fixes-v1017.test.js`; all 89 Node test files pass. Cache
  v140. Android port pending.

## v1.018 — 2027-01-02 — Learn: spindle on after a tool change

- L20 and L22 (`core/data-tables.js`, `web/i18n-lessons-de.js`): `M3` and `M8`
  after every `TOOL CALL`; L22 tasks 1 and 2 ask for `M3` and check it (`C71`).
- `tests/learn-tutorial.test.js` rejects an official answer that feeds with a
  stopped spindle. Service-worker cache v141.
