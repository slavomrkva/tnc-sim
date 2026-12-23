# TNC Sim web — current project contract

This is the concise, current operating map. Historical detail through v0.845
is preserved in
[`docs/history/project-notes-through-v0.845.md`](docs/history/project-notes-through-v0.845.md),
and the continuing technical log lives in
[`docs/history/changelog.md`](docs/history/changelog.md). Do not copy those
histories back here.

## Product and source layout

TNC Sim is a static browser/PWA Heidenhain Klartext simulator hosted at
tncsim.org. `index.html` is the shell; classic scripts and CSS load directly
from `core/` and `web/` with no framework, bundler, imports, or build step.

- `core/` contains currently shared parser, simulation, editor, tool-table,
  Learn, and mobile-tab logic. It is the reference when deliberately porting a
  shared change to Android's `www/core/`.
- `web/` contains browser-specific layout, keyboard, panels, styles, and boot
  code. `web/app.js` owns `APP_VERSION` and order-sensitive startup IIFEs.
- `vendor/` contains Three.js r128 and OrbitControls for offline use.
- `service-worker.js` is web-only. Never copy it into the Capacitor app.
- The Android repository is independent; nothing synchronizes automatically.

Detailed module-split history is in the archived project notes linked above.

## Licensing

The web source tree uses ELv2 plus the educational/internal-training permission.
See `LICENSE`, `ADDITIONAL-USE-GRANT.txt`, and `LICENSING.md`. Keep the official
ELv2 text intact and preserve third-party licenses. Earlier BSL distributions
retain their original terms. This does not change the Android repository.

## Versioning and deploy

- `APP_VERSION` in `web/app.js` is the only app-version source. Increment by
  `0.001` on every push. A larger jump happens only on the owner's
  decision; the first was `0.950` to `1.000` for the Learn and interface
  release.
- Record every push briefly in `docs/history/changelog.md`. Update this file
  only when a current contract changes. Add `RELEASE_NOTES.md` only for a
  meaningful user-visible change.
- When runtime assets change, keep the service-worker cache version and
  precache list synchronized.
- `web/whats-new.js` keeps announcements offline and deterministic: set its
  explicit `mergedAt` value to the real production merge time. The header
  button is visible globally for the following 10 days, then hides itself
  without relying on GitHub or another runtime service.
- Push to GitHub; Cloudflare Workers Builds deploys `wrangler.jsonc`, combining
  the Worker API with the existing Static Assets site. `/api/report` lives in
  `worker/report-worker.mjs`; its GitHub and Turnstile credentials are encrypted
  Worker secrets. For a shipped web milestone, create `web-v<APP_VERSION>`. Do
  not add APK/AAB artifacts here.

## Current non-obvious invariants

1. **LBL fall-through and repeats:** `LBL n ... LBL 0` executes where defined;
   `CALL LBL n` executes it again. `REP 6` and documented compact `REP6` are
   equivalent. A matching `CALL LBL n REPn` can end a program-section repeat
   without `LBL 0`, including a nested section inside a subprogram. Expansion
   is recursive but must remain bounded to 32 levels and 200000 blocks. Do not
   combine fall-through and calls accidentally in lessons or demos.
   `expandLblLines()` runs the program flow in order, because the jumps
   `FN 9` to `FN 12` depend on the current Q values. A label that is only a
   jump address takes no `LBL 0` from the subprogram around it. An endless
   jump loop rejects the whole path instead of showing a truncated one.
2. **Zero is a valid Q value:** use `Q !== undefined ? Q : default`, never
   `Q || default` for cycle parameters.
3. **Voxel detail and budgets:** Low/Default/High target 100/150/200 with
   1/0.7/0.5 mm detail caps; Refine targets 300/400/500 with 0.5/0.4/0.3 mm
   caps. One deterministic isotropic planner must preserve those profiles when
   they fit, then coarsen only enough for the rounded grid to remain at or
   below 24M live / 64M Refine voxels. Valid BLK dimensions have no fixed
   millimetre ceiling; keep finite, positive and max-greater-than-min checks.
4. **Responsive layout:** single-column mode is
   `(max-width:1024px), (max-height:600px)`. Use `_isMTab()`; do not introduce a
   width-only variant. In that mode Editor, 3D and Learn are bounded flex
   layouts sized from `visualViewport`; the bottom tab bar is their final
   in-flow row, not a viewport-fixed overlay. A viewport-height drop alone is
   not proof that the software keyboard opened: require active text focus and
   keep ordinary browser-chrome changes below the keyboard threshold. See
   [`docs/history/layout-and-renderer-rationale.md`](docs/history/layout-and-renderer-rationale.md).
5. **Mobile WebGL:** keep defensive renderer creation, context-loss handling,
   and the touch-device avoidance of unconditional `high-performance`.
   A loaded THREE library is insufficient: after initialization, `THREE_OK`
   must reflect a working renderer/controls before boot can prepare the scene.
   Failed initialization enters the XY playback loop and must not abort Learn.
6. **Trademark:** preserve the independent/not-affiliated HEIDENHAIN notice.
7. **Offline contract:** core features must not depend on external runtime
   services.
8. **Service worker:** register only outside Capacitor and never bundle it in
   Android. It is network-first; a navigation stalled past the timeout serves
   the cached page, and that page's subresources must then come from the same
   cache so one page never mixes cached HTML with newer scripts.
9. **Vendored Three.js:** update both vendor files, service-worker precache, and
   the deliberate Android copy together when upgrading.
10. **Renderer resize:** `loop()` must keep calling `resizeToDisplay()`; window
    `resize` alone misses splitter and container changes. See the layout history.
11. **Bug lifecycle:** new/open bugs live in `TODO.md`; every attempt is logged
    there. On acceptance, move symptom, cause, attempts, and verification to
    `BUG_HISTORY.md` in the same change. Mirror cross-repo bugs.
12. **Chunked Marching Cubes:** dirty bounds require the one-cell XY dependency
    halo; Measure raycasting stays recursive while the live mesh is a group.
    `VX.top` is an upper bound of the solid layers per column: anything that
    refills stock must set `VX.top=null`.
13. **Cycle calls:** `CYCL CALL POS` positions with R0 and its feed acts only
   on that move; its Z is added to Q203 (Q227 and Q386 in 232/233, Q5 and Q7 in 25 and
   in the Cycle 20 data of 21 to 24) for that one call. M89, M99 and
   `CYCL CALL` under RL/RR are validator errors.
   **Cycle feeds and visibility:** cycle `FAUTO` uses the active `TOOL CALL`
   feed. The official `AUTO` spelling is equivalent only for the feeds that
   `cycleAutoFeedParameter` lists per cycle (Q206 in 200, 201, 206 and 208; Q206,
   Q207 and Q385 in 251 to 253, 256 and 257; Q207, Q385 and Q253 in 232 and 233;
   Q11 and Q12 in 24 and 25; Q11 in 21; Q11, Q12, Q19 and Q208 in 22;
   Q11, Q12 and Q208 in 23;
   the feeds of 203, 205 and 240); reject it on
   non-feed Q parameters. FMAX is a cycle value only where
   `cycleRapidParameter` allows it (Q208, Q253, Q373 of the drilling cycles,
   Q206 of the stud cycles 256 and 257, Q253 of the face cycles 232 and 233,
   Q208 of Cycles 22 and 23),
   and a cycle feed of 20000 mm/min or more moves at FMAX. The Q popup offers
   FAUTO and FMAX by the same two functions. Positioning
   `F AUTO` is equivalent to `FAUTO` in every supported positioning family.
   Cycle 200 retracts stay FMAX; Cycles 207 and 209 stay pitch×RPM and need S.
   Cycle 206 taps at Q206 with the running spindle (M3/M4 = thread hand); like
   the control it starts no spindle and only warns on a PITCH mismatch. Only marked
   cycle-internal sub-frame reversals get the held midpoint render.
14. **Radius compensation geometry:** preserve L/C/CR/CT/CP/RND/CHF as exact
   contour primitives through RL/RR calculation and validation; tessellate
   only the finished tool-center path. The activating L or LP is one approach
   movement ending at the following contour's exact offset start, never a
   nominal move plus a hidden lateral segment. An angle-less `CP DR+`/`CP DR-`
   is one full revolution, and analytic joins must preserve every complete
   revolution of compensated full/multi-turn CP paths. APPR/DEP geometry must
   derive from the exact first/last compensated primitive tangent: retain the
   documented PS/PH/PA/PE/PN and optional-Z behavior, and let DEP cancel RL/RR
   automatically. Standalone CT uses the immediately preceding analytic
    contour tangent; `LIN_Z` changes only the simultaneous tool-axis endpoint.
    A nominal contour may retrace an earlier edge; loop detection rejects only
    intersections introduced by compensation, including at generated corners.
    `RND` joins lines and arcs as one exact arc (`_rndFit`); if it does not
    fit, the programmed corner stays and one error is reported. `CHF` stands
    only between straight lines and no `RND` stands directly before `CT`.
    `Z`/`IZ` in C, CR or CT would select another arc plane, so the helix
    uses `LIN_Z` only.
    The contour is built in programmed coordinates and mapped when a segment is
    placed, so the offset always works on the transformed contour (rule 25).
15. **Collision is a warning, never a stop:** a rapid-into-material (FMAX)
   collision must report a pinned warning but must NOT halt the run — real
   machine-proven programs (e.g. a rapid onto a pre-drilled floor) play through
   to the end. `rapidCollision` leaves `mode` untouched and latches
   `window._collisionActive` so `updateStatus` keeps the warning until reset;
   never re-add `mode='idle'` there. Check horizontal/upward rapid moves too,
   including cycle-marked retracts; stopped-spindle feeds warn instead of
   cutting. Both live and Refine stock removal require segment `spindleOn`.
   Feed contact of the shank (above LCUTS) or holder (above L+DL) with stock
   follows the same rule and marks the voxels red (`VX.cut` code 254) in live
   and Refine; vertical plunges with RCUTS=0 and tapping without a pilot hole
   pin a technology warning that a later collision replaces. All of them go
   through `latchSimWarning`. The voxel check is resolution-bound, so
   sub-voxel gouges surface only at finer quality — do not "fix" that by
   stopping the sim.
16. **Validation starts only with simulation:** every program edit, programming
   function, guided panel, import, tool change and Learn transition calls
   `runValidation()` only to invalidate stale Problems and preserve edit-side
   lifecycle work such as autosave. That path must never call `validateProgram`
   or `parseProgram`. Only Run and Step call `runValidation(false)` immediately
   before simulation; they cancel any pending edit-invalidation timer, merge
   static and parser diagnostics, refresh the estimate and block on every
   complete error, including radius-compensation and trailing CHF/RND errors.
   A paused run resumes its existing snapshot only when `dirty` is false;
   an edit to code/tools requires validation and preparation from the start.
17. **Header name is the file identity, not BEGIN PGM:** `#progTitleName`
   shows `_docName`, set on demo pick (friendly name), import (filename),
   export (saved filename) and Clear (`program.H`); `_setDocName` is the only
   writer and app.js seeds it with the starter demo. Do not revert the header
   to `_progFileName(code)` — every demo/imported file uses `BEGIN PGM PROGRAM`
   internally, so parsing the body always yields `PROGRAM.H`.
18. **Autosave protects only the main program:** persist the current NC code,
    document name and save time in the local `tncsim.programDraft.v1` record,
    restore it before normal editor boot, and surface neutral pending/saving,
    green saved and orange error state in the editor header. Schedule at most
    one write 30 seconds after the first pending change, without postponing it
    on further typing; lifecycle hiding still flushes immediately. Entering Learn must first force-save the main
    program and then suspend autosave; lesson code is transient and closing
    Learn restores the main draft. A reload during Learn must also recover the
    main draft, never browser-restored lesson text.

19. **Program operations use logical NC blocks, not textarea rows:**
    `analyzeProgramRows()` is the source of truth for gutter numbering,
    selection, Problems labels, insertion, deletion and export. `CYCL DEF` plus
    its directly following Q parameter rows is one block, and so are the
    sub-blocks `CYCL DEF 7.0`, `7.1`... of Cycles 7, 8 and 10. Each sub-block
    still has its own block number, so use `model.blockCount` and `block.count`
    for numbers, never `model.blocks.length`; tilde continuations
    belong to their anchor block; an internal empty row is a numbered
    placeholder; only the final textarea newline is an artifact. Enter from
    anywhere in a cycle targets the first block after the complete cycle, and
    Enter on `END PGM` remains a no-op. Every programming-key insertion routes
    through `insertProgramBlock()`. On web, never reclassify desktop multi-line
    paste/drop as Enter and never intercept Enter while an IME composition is
    active. `BEGIN PGM` and `END PGM` stay protected against native text edits,
    but each exposes the gutter `×` and `deleteLineN()` may remove the complete
    structural block. Their logical Enter behavior remains special (insert
    after BEGIN, no-op on END).

20. **Learn practice is rendered once in core:** `_learnPracticeHtml()` returns
    `{body, foot}` for every layout; web code may synchronize external editor
    chrome but must never re-parent or rebuild the rendered practice DOM.
    `; >>>` is a reserved answer marker and must be stripped anywhere it could
    affect grading. Requirements stay hidden until Check, which renders the
    DONE WHEN verdict with green/red rows and failed hints; editing clears the
    verdict and hides that checklist again. During practice, theory remains a
    collapsible slide-by-slide reference rather than a second long document.
    Start/Continue practice is available only on the final information slide.
    Every graded task exposes an answer range: insertion tasks reserve
    highlighted blank blocks, while direct-edit tasks highlight the existing
    source blocks that must be changed. In desktop practice the host mirrors
    the current task into the banner above the editor and visually hides the
    core task card; mobile continues to use the core-rendered task card. The
    three desktop practice columns remain equal thirds, and the mirrored task
    uses a distinct question surface rather than answer-area styling. Lesson
    selection and pre-practice views retain that same one-third panel width.
    Amber connects the question and exact answer range; Check and Start practice
    use the established green action colour.
    The question surface ends with a small regular-weight `After writing your
    answer, press Check.` instruction without a divider or separate strip.
    Answer-row Backspace/Delete may edit text but must never merge the outer
    highlighted boundaries into neighbouring program blocks. During a task the
    program outside the answer is locked (`LEARN.lock`, enforced in
    `updateLineNums()`); every new editor path that changes code must end in
    `updateLineNums()` or the lock cannot roll it back. The Start Here
    lesson explains this flow in its own slides and one real task; there is
    no separate spotlight tour.
    A password-provided solution and every carried-forward starter must use the
    same NC block serialization as the editor. If the task instructs the user
    to press Run, its completed official program must also pass
    `validateProgram(code, false)`; passing Learn's task checks alone is not
    sufficient.

21. **Desktop guided values are real inputs:** every generic numeric/text value
    rendered by the desktop field panel uses the shared `#fbarVal` input, so
    its current value can be selected, partially replaced and edited directly
    for L/C/CC/CR/CT, polar/incremental blocks, labels and TOOL CALL. Mobile
    retains the established hidden-input owner and special choices remain
    buttons/pickers. Optional fields serialize omission as an empty token,
    never JavaScript `null`. `lineParts()` must calculate field ranges from the
    final postprocessed line; otherwise fixed tokens such as TOOL CALL's
    inserted `Z` shift S/F/DL/DR highlighting away from their real text. The
    single standard-size APPR/DEP path key stacks APPR above DEP and toggles a
    compact picker in place of the idle Undo/Redo/Reset/Clear/text-size control
    strip, never over the program text and never at a greater strip height.
    A horizontal rule separates APPR from DEP on the key, and the picker uses
    neutral grey subfunction buttons.
    The picker is ordered APPR LT/LN/CT/LCT then DEP LT/LN/CT/LCT; selecting a
    function opens its guided fields, while pressing APPR/DEP again closes it.
    Any transition that replaces the context strip, including Learn/Practice,
    must also reset the key's `aria-expanded` and active visual state even when
    the picker node has already been removed. In the shared field-mode panel,
    `Done`/Enter commits, while `X` restores the complete pre-panel
    transaction: it removes a newly inserted Path block and restores an
    existing block without losing the prior selection or undo/redo history.
22. **Web positioning-block M and validator contract:** every implemented
    positioning block (`L`, `C`, `CR`, `CT`, `LP`, `CP`) accepts up to four
    syntactically valid `M<number>` functions at its end, like the control. The
    guided editor has two M fields, so `getCaretLine()` leaves blocks with more
    of them, with a name in quotes or a `TOOL CALL` without a number to plain
    text editing. Parameters documented for M103, M118,
    M120, M128, M138, M140 and M197 belong to the preceding M function and
    must never be parsed as coordinates or positioning feed. Both M fields and
    rendered tokens remain independently editable; clicking either rendered M
    routes to the complete guided editor of its positioning block and selects
    the corresponding M field, never the standalone M panel. A standalone M
    editor likewise opens only when the rendered `M<number>` token itself is
    clicked. Because textarea selection clamps a click on the final glyph and a
    click in trailing free space to the same offset, desktop routing must use
    the measured character cell; trailing free space keeps the caret at line
    end so Enter inserts the next block. On mobile (`isMobile()`) a tap in
    that free space of a guided block opens its field editor instead, because
    a bare caret would raise the full text keyboard; keypad insertion still
    targets that row, and Enter in that mobile editor commits it and opens an
    empty row below the block (caret there, text keyboard closed). Known shared M
    functions retain their simulator state effects: M0 and M6 pause with their
    own message, while M2 and M30 finish without requiring another Run. Other valid standard or
    machine-specific numbers are preserved and accepted with a warning that
    their machine effect is not simulated; never invent such behavior.
    The missing-spindle warning applies to the first non-FMAX positioning
    motion, not to preceding rapid positioning. M3, M4, M13 or M14 at the end
    of that same first feed block is start-effective and satisfies the check;
    an end-effective M5 on an earlier rapid block still leaves the following
    feed move without a running spindle.
    The persisted validator switch defaults ON and exists only in the bottom Problems row
    when a blocking error is visible. Changing it never starts validation;
    the new state applies on the next Run/Step. OFF suppresses validator/parser
    diagnostics and therefore removes Run/Step blocking, but parsing still
    runs to build the simulation; keep the compact bottom OFF row visible so
    the user can turn validation back on. Fresh web `TOOL CALL` insertion uses
    the Android defaults `S10000 F2000`.
23. **NC transport formatting is not program semantics:** repeated spaces and
    tabs outside comments, a leading Unicode BOM, and CRLF/CR versus LF line
    endings must not change validation, BLK FORM geometry, LBL expansion or
    the generated toolpath. File import normalizes these before editing;
    direct pasted/parser input remains tolerant as well.

24. **Finite expression and generation work:** validation and execution share
    `inspectQExpr`; invalid expressions return diagnostics/NaN, never a numeric
    zero. Nested functions use degrees. Program generation is capped at 100000
    segments with conservative cycle-pass preflight checks; budget failure
    rejects the entire path rather than displaying a truncated run. Cycle 208
    ring subdivisions maintain at most 0.01 mm XY chord error independently of
    voxel quality. These are web changes pending a deliberate Android port.
25. **Coordinate transformations:** Cycles 7, 8, 10 and 247 act at once and never
    touch `activeCycle` or M89. They combine in the order of the program; a
    redefined type keeps its place. `pos`, `curCC` and pending moves stay in
    programmed coordinates and only `placeSegment()` maps them, so `from`/`to`,
    `rc` and the geometry of a segment are physical. A mirrored system swaps
    RL/RR and DR there, but the climb/up-cut direction of a machining cycle
    stays physical. Displays use `segment.trans` to show the programmed
    position and side. Validator and parser share `readTransformRow()`.
26. **Pockets, slots and patterns:** `CYCLE_Q_PARAMS` and `CYCLE_Q_RANGES` are the
    only lists of Q parameters and input ranges; validator and parser report
    the same text at the `CYCL DEF` block, so Problems shows it once. Cycles 251,
    252 and 253 share one path generator (`millPocket`): a rounded rectangle in
    a local system, at most 1.41 x R between two laps, because more leaves
    material in sharp corners. Cycles 220 and 221 run at once, at the first row
    after their Q rows, and are not machining cycles: the active cycle and M89
    stay, but Q200, Q203, Q204 (and Q224 for Cycle 251) keep the values of the
    pattern. `RCUTS` is the number of center-cutting teeth, not the cutting
    width of the TNC tool table, so the plunging helix always has the effective
    tool radius. The stud cycles 256 and 257 share no generator with
    `millPocket`: `studGeometry()` describes the blank and the stud as one
    convex shape (rectangle, corner radius or chamfer, circle = a=b=0) and
    `studLap()` gives every lap the same 8 edges, so laps blend into a spiral.
    The tool plunges 2 mm outside the blank and the cycle ends beside the stud
    (`studEndPoint()`, used by `cycleEndPoint()`), not at the start. A missing
    Q215 means roughing only (older programs); Q206 accepts FMAX.
    The face cycles 232 and 233 have their own generator `facePlan()` (moves
    in a local u/v system from the start corner, also used by
    `faceEndPoint()`). Their surface is Q227, not Q203: patterns, `CYCL CALL
    POS` and the positioning code read it through `cycleSurfaceKey()`; a
    `CYCL CALL POS` Z shifts Q227 and Q386 together. Q227 = Q386 is a warning
    (the control does not run it), Q386 above Q227 an error.
    **Contour cycles:** Cycles 14 and 270 are DEF-active data and never replace
    the active machining cycle. The labels of Cycle 14 are a contour
    description: `slContourFromLabels()` reads them with the Q values of the
    call, and parser and validator skip their rows (`slContourBodyLines()`);
    reaching one before M2/M30 is an error. `contourToolPath()` offsets the
    exact elements with the RL/RR helpers (`_rcJoin()` is shared with
    `_offsetRunAnalytic()`) and then drops every part closer to the contour
    than the tool radius. A tool that is too large therefore leaves material and
    gives a warning; unlike RL/RR in the main program this is no error (p. 306).
    `contourTrainRun()` gives parser and validator the same plan and messages.
    Cycles 21 to 24 use all labels (`slPocketRun()`) with the DEF-active data of
    Cycle 20. Their subcontours are closed automatically and may start with
    Cycles 7, 8 and 10, which stay active for the following labels and end with
    the cycle (p. 280). `slCombine()` builds one area that lies to the left of
    its boundary; every loop of `slOffset()` keeps that direction, so running it
    forwards is climb with M3 for pockets and islands alike. Tolerances: contours
    count as touching within 0.2 um (`SL_TOL`), chords of arcs deviate up to
    0.01 mm. Cycle 21 must drill at `slDeepest()`, the point where Cycle 22
    plunges, so keep that call before the rounding Q8. Cycle 23 runs the laps of
    Cycle 22 at the depth Q1 (same `slPocketPlan()`). Cycle 24 (`slSidePlan()`)
    follows `slOffset()` at R + Q14; R + Q14 must be smaller than the radius of the
    rough-out tool + Q3, else it is the control's error (p. 301). Q438 = -1 is the
    tool of the last Cycle 22 that cut something; parser and validator each remember
    it. Only Cycle 24 accepts islands without a pocket (contour milling, p. 301).

27. **Share links are untrusted and stay in the fragment:** `web/share-link.js`
    keeps the program in `#p=...` only (never a query or a request) and sends
    only the event names `share_link_created`/`share_link_opened`. A link is
    size-limited before and while unpacking, checked for shape, type and
    version, its tools go through `normalizeImportedTool`/`toolEntryErrors`
    and its text into the page only through `textContent`. It is offered
    after the autosave restore in its own dialog, never replaces a running
    Learn lesson, never starts the simulation and loads through
    `loadProgramText()`, the same path as Import. The fragment is removed
    once the user decides. Web only; hidden in Capacitor.
28. **Real programs are adapted, not rejected:** `adaptProgram()` in
    `core/import-compat.js` runs first in the validator and the parser and must
    keep the number of rows. Equivalent syntax is rewritten; a valid TNC block
    without simulation is emptied with a warning. Its `ignored` flag
    adds one summary sentence to the Problems panel. Unknown syntax stays an
    error. The editor text is never changed. Import reads the text only
    to offer missing tools (rule 16) and adds them only when the user confirms.

Add a numbered rule only for a durable invariant that is not already covered.
Resolved narratives belong in `BUG_HISTORY.md`; retired architecture detail and
the technical log belong in `docs/history/`.

## Testing before push

- Confirm changed JavaScript parses and the browser console is clean.
- For parser/cutting changes, run the relevant Node regression and a 3D sanity
  program.
- For Learn changes, ensure the solution passes its checks and LBL content does
  not run twice.
- For CSS/layout changes, check desktop plus a narrow or short viewport.
- Verify the intended diff, bump `APP_VERSION`, update the technical changelog,
  and keep `origin/main` current after acceptance.
