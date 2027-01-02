# TNC Sim — Release notes

User-facing changes, newest first — the stuff a user would actually notice
(new features, visible fixes). The detailed technical/developer changelog lives
in `NOTES.md`; this file is the short, human-readable history.

> **For developers:** whenever you ship a meaningful or user-visible change,
> add a short line here under the current `APP_VERSION`. Skip purely internal
> tweaks (refactors, comments) — those go only in `NOTES.md`.

---

## v1.018 — Learn: spindle after a tool change
- Lessons "Precision hole" and "Chamfering" switch the spindle on again with
  `M3` after every tool change. Running the correct answer in 3D no longer
  reports a collision with a stopped spindle, and the two hole-chamfer tasks now
  ask for `M3`.

## v1.017 — cycle fidelity and guided editor fixes
- Cycle 200 now dwells for `Q211` once at the final hole depth instead of on
  every intermediate peck.
- Side finishing (`Q338`) in the pocket cycles (251 to 253) and stud cycles
  (256 and 257) now limits each infeed to the tool's cutting length `LCUTS`,
  preventing false shank collisions when `Q338=0`.
- Cycle 208 now enforces the tool-table plunging angle `ANGLE` for full-radius
  ball-nose mills when `Q370 > 0`.
- Single-line `CYCL DEF` blocks now evaluate `FAUTO`, `AUTO`, `FMAX` and Q
  expressions consistently with multi-line definitions.
- Typing `AUTO` or `FAUTO` in a guided feed field now writes `FAUTO` cleanly,
  and `Q... AUTO` or `QS13`/`QS18`/`QS438` rows stay grouped with their cycle
  block in the editor.

## v1.016 — pocket and pattern cycles, transformations, timeline
- New cycles: rectangular pocket (251), circular pocket (252), slot (253) and
  point patterns on a circle (220) or in rows (221). They are in the cycle
  list with help in English and German.
- New drilling cycles: universal drilling (203) and universal pecking (205)
  with smaller infeeds, chip breaking and dwell times, and centering (240) to a
  depth or a diameter. The tool table has a new NC spot drill T9 (Ø12, 90°).
- New stud cycles: rectangular stud (256) with rounded or chamfered corners
  and circular stud (257). The tool starts beside the blank and mills inwards,
  in laps or on a spiral, and stays beside the stud at the end. Both are in the
  cycle list with help in English and German.
- New face milling cycles: 233 and 232 mill a flat surface in several
  infeeds, in a meander, line by line or (233) on a spiral. 233 can also stop
  at up to three walls and finish them. Both are in the cycle list with help
  in English and German.
- New contour train: Cycle 25 mills along an open or closed contour that you
  describe in a subprogram (Cycle 14 names its label). Cycle 270 sets a
  tangential or right-angle approach. With a larger tool in Q18 the cycle mills
  only the corners that this tool could not reach. All three are in the cycle
  list with help in English and German.
- New contour pocket: Cycle 22 roughs a pocket of any shape around its islands,
  from the inside out. You describe pockets and islands in up to 12 subprograms;
  they may overlap (sum, difference or intersection). Cycle 20 holds the depth,
  overlap and allowances, Cycle 21 drills where the mill plunges. With a larger
  tool in Q18, Cycle 22 mills only what this tool left. All three are in the
  cycle list with help in English and German.
- Finishing of the contour pocket: Cycle 23 mills the floor allowance, Cycle 24
  the walls of the pocket and its islands with a tangential approach. Like the
  control, 24 reports an error when Cycle 20 leaves no allowance for the side. With only
  an island defined it also mills around a contour from outside.
- New tapping cycles: tapping with a floating tap holder (206) and rigid
  tapping (207). Like the control, 206 takes the thread hand from M3/M4 and the
  pitch from Q206 / S; the simulator warns when the spindle is off or the pitch
  does not match the tap.
- Coordinate transformations: datum shift (`CYCL DEF 7`), mirroring (8),
  rotation (10) and preset (247). They also apply to cycles and to RL/RR.
- `RND` now works next to arcs, `C`, `CR` and `CT` accept incremental `IX`/`IY`
  and a helix with `LIN_Z`. `CYCL CALL POS`, `M89` and the jumps `FN 9` to
  `FN 12` work too.
- You can drag the timeline to any block and back, and set
  breakpoints by clicking the line number. The live panel also shows
  radius compensation and Q parameters.
- The XY toolpath can be zoomed and moved, has a grid, shows the programmed
  contour beside the tool path, and is linked with the editor.
- A view cube in the top right corner of the 3D view turns with the part, as in
  CAD programs. Click a side to look at it straight on, a corner to look from
  that corner, the house for the isometric view. Below it you switch between perspective and orthographic.
- The 3D view can be cut open along X, Y or Z, and Measure finds the diameter of
  a circle from three points. The measuring results are now at the bottom right.
- The simulator now warns when the shank or the holder touches the part and
  when a tool that cannot cut at its center plunges straight down.
- Walls and floors cut within LCUTS now always show the tool's colour while the
  program runs. Before, some of them stayed grey until Refine.
- Some blocks that a TNC 640 rejects are now errors here too: `CHF` next to an
  arc, `RND` directly before `CT`, `Z` instead of `LIN_Z` in an arc block, and
  `M99` or `M89` while RL or RR is active.
- Program → Share link… copies a link that contains the program and the tools
  it calls. The program is inside the link itself and is not uploaded. Whoever
  opens it is asked first, can keep their own program (Undo also brings it
  back) and chooses per tool whether to take the link's values.
- The block count and the Back button are gone; drag the progress bar to go back.
- Programs from a real TNC 640 now load. Label and tool names, `QL`/`QR`, `FU`,
  `FZ`, a new speed with `TOOL CALL S…`, structure items, up to four M functions
  and long programs (20000 lines) work. `CALL PGM`, touch probes, unsupported
  cycles and similar blocks are skipped with a warning instead of an error.
- The Problems panel then says that the program contains unsupported functions
  and that they are ignored.
- More blocks of real programs work: `M99` alone in a block, Q parameters in
  `CALL LBL`, `REP`, jumps and `TOOL CALL`, `~` at the end of any row, `LBL 01`
  for `LBL 1`, `LP IPR+5` (radius counted from the last position; key I on PR), the
  parameters `Q108` to `Q122` of the control, and a cycle
  parameter that the program changes after the definition.
- Arcs in the planes X/Z and Y/Z: with `CC X… Z…` or `CC Y… Z…`, `C`, `CP` and
  `LP` move upright, for example to enter a thread. The CC and C panels have a
  Z field for them.
- Contour subprograms may use `CALL LBL`, `FN 9` to `FN 12` and `RL`/`RR` in the
  second block, and the end of a contour may overlap its start. A typing error
  in a contour is now reported instead of changing the shape.
- The allowance `Q369` may be as large as the whole depth, for floor finishing
  only.
- A tool changed below the top of the blank is raised first, with a warning, so
  the next rapid move no longer cuts through the part. A cycle call without
  `M3` or `M4` also gives a warning.
- Opening a block in the guided editor no longer drops anything from it. A
  block with a word that has no field, such as a rotary axis, is edited as text.
- Undo after an import, a share link, a demo, Reset or Clear also brings back
  the name of the program.
- With German selected, the panels of the editor, the tool table and its form
  are now German too. Error messages stay in English.
- The colours after Refine now match those during the run, and collisions stay
  red.
- "Saved" beside the file name is no longer cut in the middle of the time.
- Program text no longer shows below the editor's horizontal scrollbar.
- Reset above the 3D view also scrolls the editor to the first block. Loading,
  resetting or clearing the program ends a simulation that is still running.
- Line numbers no longer shift against a short program while it runs.
- After an import the simulator offers to add tools that are missing in the tool
  table, with a diameter and type guessed from the name or the comment.
- The status during a run is now a tidy card: tool, speed and feed,
  active M functions and the current block, and below them only what applies:
  shifted datum, DL/DR, label, cycle and Q parameters. It starts folded to one
  line; the arrow opens it.
- New mouse icons at the bottom right of the 3D view show which button rotates,
  zooms and pans; on touch screens they show the fingers.

## v1.015 — clearer edges in the 3D view, editor fixes
- New option Settings → 3D edges: smooth dark lines along the outline, sharp
  edges and hole rims of the machined part make it stand out clearly,
  especially in the light theme. It is off by default. Chamfered edges keep
  their colour band without a line. The blank's outline is now black.
- Tapping a Q line with a calculation, such as `Q1 = Q1+0,5774`, now edits it
  in the text. Before, the value popup changed only the first part and broke
  the line. A value with a decimal comma (`Q202=+11,5`) is now replaced whole.
- The Help reference also lists High quality, CT and the APPR/DEP functions,
  so they are reachable on phones too.
- The tool legend no longer shows up empty or out of date after switching
  views or Reset. Pinch-zooming while measuring no longer adds a point.
- About links the privacy policy.

## v1.014 — Refine indicator
- Editing the program while Refine runs no longer leaves the Refine indicator
  spinning.

## v1.013 — faster Refine and smoother simulation
- Refine finishes several times faster and no longer freezes the page at the
  end. The simulation stutters less, mainly on phones. Detail and accuracy are
  unchanged.

## v1.012 — smooth playback speed
- The speed buttons now play the whole program evenly: milling, short arcs,
  drilling retracts, dwell and the tool change all keep the chosen ratio,
  without jumps or slow stretches.
- 1× is now real machine time and matches the time estimate. Before, 1×
  played three times faster than the machine.

## v1.011 — simulator fixes
- After a cycle called with M99, the tool now moves to the next hole at the
  clearance height instead of dropping down between holes.
- Radius compensation (RL/RR) now accepts an inside rounding equal to the
  tool radius, an M8/M9 between contour blocks, and RL programmed at the
  current position.
- `RND R+5`, a Q value such as `50*COS(90)` and an inline `Q206=0.5` now work.
- Text from a program or tool file is shown as plain text in the editor panels.

## v1.010 — no more straight plunges in the lessons
- In lessons 6 and 9 the end mill now goes down beside the blank and cuts
  in from the side, like in lessons 3 to 5.

## v1.009 — Enter adds a line on a phone
- On a phone, Enter in the parameter panel saves the block and opens an
  empty line below it, ready for the next key.

## v1.008 — lesson 9 subprogram task
- Lesson 9, task 1 now has empty highlighted lines above and below the two
  drilling blocks, so LBL 1 and LBL 0 can be added with the keys, also on a
  phone.

## v1.007 — tapping after a block on a phone
- On a phone, tapping after the end of a program block opens its parameter
  panel instead of the full text keyboard.

## v1.006 — lesson 5 enters the blank from the side
- In lesson 5 the tool goes down in front of the blank and cuts in from the
  side before milling the arcs.

## v1.005 — lesson 4 is about incremental moves
- Lesson 4 now teaches incremental IX/IY steps: the tool enters the blank
  from the side as in lesson 3 and then follows a path step by step. The
  misleading slot-width explanation and the depth passes are gone.

## v1.004 — lesson 3 enters the blank from the side
- In lesson 3 the blank starts at X+30, so the tool goes down beside it and
  then cuts into the material from the side instead of plunging into it.

## v1.003 — TOOL CALL figure in lesson 2
- Lesson 2 shows a TOOL CALL block with arrows explaining the tool number,
  spindle axis, speed, feed and the DL/DR delta values; the card text now
  also explains DL and DR.

## v1.002 — BLK FORM insert in lesson 1
- In lesson 1, tasks 2 and 3, Insert in the BLK FORM panel now writes both
  lines into the highlighted answer instead of doing nothing.

## v1.001 — calmer lesson practice and finishing a lesson
- In a lesson task you can only write in the highlighted answer lines; the
  rest of the program is locked and dimmed.
- Keys and controls the task does not need are dimmed and inactive, and the
  task says how many lines to write.
- The task question and the lines you write in have a white background,
  also in the dark theme.
- When the last task of a lesson passes, the lesson leads straight to the next
  one with a Next lesson button instead of returning to the list.
- The success message has its own Run in 3D button.
- The keys a task needs are highlighted; the program no longer carries a
  YOUR ANSWER comment line.
- The final lesson is free practice: the whole editor and all controls are
  available and there are no hints.
- What's new and the bug report have a calmer look that matches the lessons.
- Lesson tasks and hints were reviewed: clearer wording where the highlighted
  answer lines changed how you write, and a few corrected hint details.

## v1.000 — new Learn format and simpler interface
- Learn lessons are reference cards: block format, example, rules, common
  mistakes and links to the matching pages of the official HEIDENHAIN manual,
  in English and German.
- Simpler interface: Help, Program and Settings menus, a calmer look in both
  themes, and the logo returns to the start view.
- The Start here intro lesson is removed; the course has 15 lessons.
- On a stalled connection the installed app now opens from its offline copy
  after a few seconds instead of waiting on the network.
- Lesson diagrams show the Y+ direction correctly; practice highlights are
  calmer and the manual panel is neutral.
- Every lesson card shows all drawings from the earlier slides, redrawn in a
  neutral palette with corrected labels.
- Lesson 11 uses the official cycle name, bore milling, throughout; a few
  card rules in lessons 11, 12 and 15 are worded more precisely.
- The running program line and the hovered lesson are marked in neutral grey
  instead of green.

## v0.950 — web fixes (version retained)
- Recalculate compensated paths after tool-table edits or imports.
- Discard obsolete Refine results after Reset, preparation or resumed playback.
- Display the correct flat core and rounded corner of bull-nose cutters, including DR2.

## v0.950 — licensing
- Adopt Elastic License 2.0 with additional permission for school hosting and
  internal training; individual and internal business use remains license-fee-free.
- Clarify licensing in About and documentation; preserve earlier BSL releases
  and third-party MIT terms.

## v0.949 — review branch, not yet released
- Corrected tiny arcs, nested Q calculations and inverse trigonometric functions.
- Editing a paused program now validates and restarts it before running.
- Check horizontal/upward rapid moves; stopped spindles no longer remove stock,
  including in Refine. Collision warnings continue playback.
- Corrected small Cycle 209 reversals, improved Cycle 208 chord accuracy and
  reject programs exceeding the generation budget with a clear error.
- Failed WebGL startup falls back to XY playback; M4 is displayed correctly,
  and view controls support keyboard activation.

## v0.947
- Show the two-item What's New announcement after the production merge.

## v0.946
- Matched the footer Library link to the same type and size as the other footer links.

## v0.945
- Updated offline caching so an online refresh gets the current page and
  scripts together, including the new footer link.
- Moved the footer Library link next to Bug report on the right.

## v0.944
- Kept the program-library link visible in a compact footer on narrower and
  shorter screens, above the mobile tabs.
- Shortened What's New to the reported fix and required bug-report description.
- Simplified the program library and case #44 descriptions.

## v0.943
- Corrected the sitemap checks so the new program pages can be indexed alongside
  the existing Learn pages.

## v0.942
- Added a permanent corrected-program library for bug reports, starting with
  issue #44's revised six-pass contour. The program can be downloaded and
  imported into the simulator without replacing the current editor draft.
- Prepared a What's New link to the library for the production merge.

## v0.941
- Kept "Suggest an improvement" in the footer button while removing the
  "One-click" wording. A written description is still required before sending.

## v0.940
- Renamed the footer button to Bug report. The report description now starts
  empty and must be filled in before a bug or suggestion can be sent.

## v0.939
- Fixed radius compensation for contours that intentionally retrace an earlier
  edge. These programs now generate the full toolpath instead of skipping the
  compensated section. Repeating the same XY endpoint no longer raises a
  misleading pure-Z error.

## v0.938
- Fixed Guide lesson links on mobile so the selected interactive lesson opens
  immediately in Learn instead of remaining hidden behind the Editor tab.

## v0.937
- Removed the Guide shortcut from the mobile bottom navigation. The localized
  Klartext guide remains available on mobile from the About popup.
- Restored the previous What's New announcement; the SEO guide is reference
  content rather than a new simulator feature.

## v0.935
- Fixed the localized guide header and long German headings so they wrap
  within narrow mobile screens instead of widening and clipping the page.

## v0.934
- Added a complete German version of the Klartext guide with 15 localized
  lesson pages, direct German interactive-lesson links and EN/DE switching.
- Added a permanent Guide entry to the mobile bottom navigation.

## v0.933
- Fixed links from the Klartext guide so they open the selected interactive
  lesson instead of stopping at the simulator screen.

## v0.932
- Added an indexable Klartext learning guide with 15 focused topic pages that
  link directly to their matching interactive TNC Sim lessons.

## v0.930
- Moved the Google Play link to the end of the footer, gave it a 20 px warm
  Play triangle and changed footer links from blue to the neutral theme text
  colour.

## v0.929
- Added a direct Google Play link to the website footer.

## v0.928
- The X in every Path function input panel now cancels the complete input:
  a newly inserted row is removed, while an existing edited row is restored.
- Added **APPR/DEP Contour** as the second demo program.

## v0.926
- Added the complete APPR/DEP family and analytic CT with `LIN_Z`.
- Validation now runs only on Run/Step, with corrected spindle and desktop
  terminal-M handling.
- Corrected the Learn/Practice APPR state, Lesson 7 retract and complete
  multiline Cycle 209 solutions.

## v0.925
- Learn diagrams now have meaningful screen-reader descriptions, and the datum
  label in Lesson 15 stays fully visible.
- Cycle 209 help now consistently explains Q256 as a factor of thread pitch in
  both English and German, rather than a distance in millimetres.
- Reset now closes any active desktop guided editor before restoring the
  default program.

## v0.924
- Lesson 5's arc diagrams now show complete program blocks and clearer
  `DR-`/`DR+` semicircle examples. The Lesson 9 LBL diagram now matches real
  program order, while Lesson 10's bolt-circle diagram moves the CC coordinates
  clear of the circle and numbers its three points.

## v0.923
- M30 and M2 now finish the program in one Run instead of displaying a false
  M0 pause; M0 and M6 retain their intended pause behavior.
- Skipping optional radius compensation no longer inserts an invalid `null`
  token.

## v0.922
- Imported programs tolerate repeated spaces/tabs, Unicode BOMs and mixed line
  endings without changing validation, blank geometry or the simulated path.

## v0.921
- Official HEIDENHAIN programs using `F AUTO`, Cycle 200/201/208
  `Q206=AUTO`, compact `REP6`, program-section repeats and nested label
  sections now validate and simulate correctly.
- Polar contours may activate radius compensation in `LP`; angle-less
  `CP DR+`/`CP DR-` blocks now produce a full circle, and compensated
  multi-turn CP helices retain every programmed revolution.

## v0.920
- Cycle 209 now validates Q336 against the `0...360` range documented for the
  simulator's target TNC 640 software version.

## v0.919
- Fixed false `FAUTO` and `FMAX` errors in supported circular and polar
  positioning blocks; those feeds now drive motion consistently with `L`.
- Tightened validation for the supported numeric labels and cycles
  200/201/208/209, duplicate fields and coordinate sign diagnostics.

## v0.918
- Corrected M-function validation against the offline TNC 640 manual. Every
  implemented positioning block (`L`, `C`, `CR`, `CT`, `LP`, `CP`) now accepts
  the same tail of up to two M functions, including documented parameter forms.
- Program-control, spindle, coolant and modal-cycle M functions now use their
  documented block timing. Valid standard or machine-specific M functions
  whose machine effect is not simulated remain accepted with an explicit
  warning instead of a false syntax error.
- The guided editor now keeps embedded M functions inside the complete editor
  for their positioning block, including circular and polar blocks.

## v0.917
- `L` blocks now accept up to two M functions, including custom
  machine-specific M numbers. Clicking either M opens the complete `L` editor
  with that first or second M field selected.
- `C` circular-arc blocks now follow the same two-M behavior and open the
  complete `C` editor when either embedded M is clicked.
- Added a persistent **Validator ON/OFF** switch to the bottom error row. It
  appears only for blocking errors (or while OFF); when off, diagnostics are
  hidden and do not block Run or Step.
- Pressing `+` or `-` while editing an active `L`, `C` or `CC` coordinate now
  changes only its sign, matching Android.
- New `TOOL CALL` blocks now start with `S10000 F2000`.
- After **Clear**, Enter can immediately insert the first block after
  `BEGIN PGM`. The gutter `×` can remove the complete `BEGIN PGM` or
  `END PGM` block when wanted.

## v0.916
- Values in the desktop programming panel can now be selected and edited
  directly for path functions, polar functions, labels and TOOL CALL.
- Fixed TOOL CALL highlighting selecting the wrong characters after its fixed
  `Z` spindle-axis token.

## v0.914
- Kept the mobile Editor/3D/Learn bar inside the visible app viewport while
  scrolling in a lesson.
- Updated Start Here on mobile to point back to Learn for Info Slides.

## v0.913 (web test)
- Updated the Start Here tutorial for the redesigned lesson layout, including a
  real highlighted answer row and guidance for Info Slides and Check results.
- Made **What’s new** a standard neutral header action and shortened its popup.

## v0.912 (web test)
- Restored the established green treatment for both **Check** and
  **Start/Continue practice**.

## v0.911 (web test)
- Added a compact **What’s new** button in the top-right header. For 10 days
  after the recorded production merge it opens a short, localized summary of
  the redesigned Learn experience, then hides automatically.

## v0.910 (web test)
- The requirement checklist stays hidden until Check, then shows green and red
  results and hides again on editing. The question guidance is now quiet text
  inside the yellow panel.
- The first comment exercise starts with an editable `; ` line; Backspace and
  Delete edit it normally without collapsing it into neighbouring NC blocks.

## v0.909 (web test)
- Removed the `DONE WHEN` checklist from every lesson. Collapsed information
  slides now have a subtle green surface, the question ends with a prominent
  “After writing your answer, press Check.” strip, and Check is yellow-green.

## v0.908 (web test)
- Lesson selection now uses the same one-third desktop width as practice.
  Yellow answer rows and a yellow Check button visually connect the question
  to the required action, reinforced by a short instruction below the prompt.

## v0.907 (web test)
- Desktop practice now divides the lesson, answer editor and 3D result into
  equal thirds. The task is identified as `QUESTION n/m` in a strongly
  contrasting yellow banner above the editor.

## v0.906 (web test)
- Desktop practice gives more space to the lesson panel and uses a narrower
  answer editor. The complete task now appears as a clear banner immediately
  above the editor instead of being repeated in the lesson panel.

## v0.905 (web test)
- Information slides again use prominent previous/next arrows, and practice
  unlocks only on the final slide.
- Every graded task now highlights the exact editor block intended for the
  answer, including multi-line answers and tasks that modify existing code.

## v0.904 (web test)
- Lesson practice combines a clearly labelled answer editor with concise
  in-program answer markers, live goal ticks and an always-visible action row.
  Information slides remain available during practice as a collapsible,
  slide-by-slide reference instead of one long document.

## v0.903 (web test)
- Desktop lessons now separate the assignment from the answer editor: the task
  and success criteria stay clear on the left, the real editor is explicitly
  labelled as the answer area, and the lesson's information slides remain
  available in a collapsible review panel throughout practice.

## v0.901 (web test)
- BLK FORM is no longer rejected merely because one box side, cylinder
  diameter or cylinder height exceeds 500 mm. Large valid blanks now adapt 3D
  detail to the browser memory budget and warn when Default quality becomes
  coarser; invalid or reversed dimensions are still blocked.
- Larger workpieces are framed with an adaptive 3D viewing range instead of
  disappearing beyond the old fixed camera limit.

## v0.900 (web test)
- Added documented incremental polar programming: `LP IPA`, `CP IPA` with
  simultaneous `IZ`, incremental `CC IX/IY`, and modal omitted LP coordinates.
- On phones, the last program row now stays above the horizontal scrollbar,
  protected BEGIN/END rows no longer leave a stray caret, and tapping an
  embedded `M89`/`M99` edits only that M function.

## v0.899 (web test)
- Fixed the reported compensated contour ending with a 180-degree CHF lead-out
  being rejected as if the tool were too large for an inside corner.

## v0.898 (web test)
- Program rows now follow logical TNC blocks: Enter on any row of a cycle inserts one numbered empty block after the whole cycle, while Enter on END PGM does nothing. Desktop multi-line paste and IME input remain supported.

## v0.896 (web test)
- Added cookieless, anonymous usage analytics for simulation runs and quality, explicit Refine use, first editor use, Tool Table use and Learn progress. NC programs, filenames, tool values, free text and user IDs are never included.

## v0.894 (web test)
- Autosave results now use compact Saved, Restored and Save failed labels that stay on one line. On narrow desktop editor panels, M list, Export and Import keep their labels intact and wrap cleanly instead of overlapping the simulation controls.
- The restored-program status now stays in the original single desktop header row. Editor actions move to a separate wrapped row only after the side panel is genuinely narrow.

## v0.893 (web test)
- Autosave now writes at most every 30 seconds while typing. Pending changes use a quiet neutral status; orange is reserved for an actual save problem.

## v0.892 (web test)
- Closing a lesson now immediately returns the editor to the saved main program state; the stale “Lesson — changes are not saved” message no longer remains until tabs are switched.

## v0.891 (web test)
- The current NC program is now saved automatically in this browser and restored after a reload. The editor shows the save state; lesson exercises remain temporary and never overwrite the saved main program.

## v0.890 (web test)
- Cycle 208 now offers its full bore-milling parameter set, including `Q370`, and all supplied Cycle 208 programs and lessons include the path-overlap value.

## v0.889 (web test)
- Corrected decimal Tool Call feeds and `L ... FAUTO`, added the documented Cycle 208 `Q370` path overlap, and reject negative Cycle 209 `Q336` spindle angles.

## v0.888 (web test)
- Improved how TNC Sim is described to search engines as an open-source online Heidenhain and CNC mill simulator.

## v0.887 (web test)
- After a report or suggestion is posted, the send button becomes Close instead of allowing the same item to be submitted again.

## v0.886 (web test)
- The browser-tab icon now has transparent rounded corners for a cleaner appearance.

## v0.885 (web test)
- Unified the light and dark themes with consistent neutral grays, teal actions and amber highlights; the 3D view, scrollbars and toolbar controls now match the same visual style. The browser-tab icon is also larger and easier to recognize, with a cleaner tab title.
- The one-click report dialog now explains its privacy behavior and the basic technical diagnostics it sends in a calmer, clearer way.

## v0.884 (web test)
- Enabled the production Turnstile widget for secure one-click problem reports and suggestions from the website and Android app.

## v0.883 (web test)
- Restored the one-click report endpoint on the current Cloudflare Workers deployment while keeping the existing website and offline assets unchanged.

## v0.882 (web test)
- The bug-report endpoint now also accepts reports from the Android app's WebView (same one-click flow), not just the website.

## v0.881 (web test)
- New app icon, site logo and favicon: a cleaner radius-compensation motif — the workpiece with the cutter riding along its offset toolpath — replacing the old grid mark.

## v0.880 (web test)
- Rebuilt the bug report as a one-click **Report a problem / Suggest improvement** dialog. Pick a type, optionally add a note, and hit Send — a public GitHub issue is opened for you, no GitHub account needed. Bug reports attach the current program, version and device details automatically; suggestions attach only basic context (no program). A clear warning explains the report becomes a public GitHub issue.
- Removed the old GitHub-account / Email / Copy report / Copy screenshot buttons and the technical previews from the dialog.
- Desktop footer: dropped "Buy me a coffee" and moved the report button to the right; "Buy me a coffee" now lives only in the About box as a small link.
- Refreshed the site title/description ("open" / "open-source" instead of "free") and updated the privacy policy to explain that bug reports upload the NC program and become public GitHub issues.

## v0.879 (web test)
- Switching from German back to English now restores the English Complete Part starter program instead of leaving its German-comment version in the editor.

## v0.878 (web test)
- Opätovné spustenie (Run/Step) dokončeného programu už nenechá farebné zvyšky rezov z predchádzajúceho behu (napr. fialové steny/ihličky po zahĺbení) v miestach, kde sa odoberal materiál — každý beh teraz začína z čistého polotovaru, rovnako ako po Reset. Doteraz to čistil až manuálny Reset.

## v0.877 (web test)
- Kontúra po vŕtacom/frézovacom cykle (napr. CYCL DEF 208 volanom cez M99) už nereže materiál rýchloposuvom FMAX, keď prvý rezný pohyb nemá zadané F — použije sa posledný naprogramovaný posuv (FAUTO). Predtým sa modálny posuv po cykle chybne „zasekol" na FMAX.

## v0.876 (web test)
- Názov programu vľavo hore teraz sleduje súbor: pri výbere demo ukáže názov dema, pri importe názov súboru, pri exporte uložený názov a pri novom (vyčistenom) programe „program.H" — namiesto stáleho „PROGRAM.H".

## v0.875 (web test)
- Začatie korekcie polomeru (RL/RR) už počas písania nehlási chyby „still active / program R0" — objavia sa až pri Run/Step. Skutočné geometrické chyby (napr. príliš veľký polomer nástroja) sa zobrazia hneď.

## v0.874 (web test)
- Rýchloposuv (FMAX) do materiálu teraz zobrazí varovanie o kolízii, ale už nezastaví simuláciu — dobehne do konca, aby si videl celý program.

## v0.873 (web test)
- SEO: title/description/OG/JSON-LD teraz spomínajú nemčinu (Deutsch) a opravený počet lekcií (15→16).

## v0.872 (web test)
- Preložené okno „About" (popis aplikácie, tlačidlá GitHub / Fehler melden / Kaffee).

## v0.871 (web test)
- Q335 sa v nemeckom preklade správne volá „SOLL-Durchmesser" (namiesto „Nenndurchmesser").
- Prepínač jazyka teraz ukazuje jazyk, na ktorý prepnete, nie aktuálny (anglická stránka zobrazuje „DE", nemecká „EN").

## v0.870 (web test)
- Nemecký preklad rozšírený o komentáre v demo programoch, zoznam M-funkcií (M list), automaticky vkladané komentáre pri výbere M-funkcie a komentáre pri všetkých parametroch cyklov (CYCL DEF / Q-parametre). Klartext ostáva nepreložený.

## v0.869 (web test)
- Nemecká jazyková verzia — prepínač EN/DE, celé UI, Help/Tool Table tooltipy a všetkých 16 Learn lekcií.

## v0.868
- Corrected TNC 640 RL/RR tool-centre geometry for supported L, C, CC, CR, CT, CP, RND and CHF contours, removing false radius errors on valid paths.
- While completing an L block, interim RL/RR diagnostics are now one orange notice rather than multiple blocking errors.
- In the L editor, Radius compensation now precedes Feed on desktop and mobile.

## v0.867 (web test)
- On mobile, `−` now moves in front of an entered BLK FORM, guided path or cycle value; pressing `−` again restores the positive value.

## v0.866 (web test)
- The desktop F-field menu now opens downward below the selected feed value.

## v0.865 (web test)
- Fixed the desktop F-field menu so its options stay open until selected.
- The 3D simulation now shows the LBL currently invoked by `CALL LBL`.

## v0.864 (web test)
- Reworked the first Start here lesson into three concise orientation slides,
  with a visual preview of Hint 1–3 and an ungraded editor walkthrough.

## v0.863
- Corrected cycles 200, 201, 208 and 209 for zero/positive depths, safe final
  retracts, feeds, dwell behavior, spindle direction and tapping parameters.
- Reworked Cycle 208 and RL/RR/R0 cutting paths, including countersink DR,
  centre-before-retract motion, small effective radii and valid rounded corners.
- Invalid or unsupported Heidenhain blocks now appear in Problems and block the
  run instead of being silently ignored; Complete Part and Angle Mill execute
  their full intended toolpaths.

## v0.862 (web test)
- Repaired Tool Table add/edit/delete state handling, strict parameter checks,
  safe transactional import and duplicate-number protection.
- Locked tools now use an available RT replacement, TIME2 locks a tool for the
  next run, and the table explains which reference values do not alter motion.
- Tool Table imports now reject malformed data without replacing the current
  table, while valid `.tnt` export/import remains compatible.

## v0.861
- Released the accepted shorter Start here lesson: two direct slides, a simple
  task → editor → Check diagram, and a text-only explanation of progressive
  hints. The five-step guided tour remains unchanged.

## v0.860 (web test)
- Replaced the second Start here diagram with a direct explanation of the three
  progressive Hint levels and confirmed that hints never reset student code.

## v0.859 (web test)
- Replaced the Start here lesson's three detailed slides with two direct,
  simpler visuals. The existing five-step guided tour is unchanged.

## v0.858
- Released the accepted complete Learn audit: stricter task checking, clearer
  lesson and hint wording, redesigned diagrams and the shorter interactive
  Start here tutorial.

## v0.857 (web test)
- Rebuilt the tutorial's second diagram as three full-width horizontal cards so
  Goals, Hint and Check text stays well clear of both side borders.

## v0.856 (web test)
- Removed the overlapping status circles from the tutorial's Goals card and
  replaced the final circular result with a wider 2/2-goals panel.

## v0.855 (web test)
- Rebuilt the Start here tutorial as a short visual two-minute introduction:
  read, try, check and improve, with clear diagrams for Goals, Hint and Check.
- Shortened the first-run interface tour from nine steps to the five actions a
  student needs for their first task.
- Made the warm-up genuinely interactive: add one comment, press Check, pass
  both visible goals, then finish the tutorial.

## v0.854 (web test)
- Positioned the Lesson 14 Cycle 208 countersink inside the bore so its 45°
  cutting flank sits exactly on the finished material edge, visually showing
  the configured DL−2/DR+2 offset without extra labels.

## v0.853 (web test)
- Redrew Lesson 14's hole-edge diagram with a dimensioned 90° countersink,
  45° flanks and the resulting chamfer visible in the hole section.
- Fully separated the remaining tapping and DL/DR labels from dimension and
  geometry lines in Lessons 13 and 14.

## v0.852 (web test)
- Corrected the countersink orientation in Lesson 14 so its wide cutting body
  is above the tip and the tip points into the hole.
- Repositioned diagram labels and guide lines in Lessons 7, 9, 11, 13 and 14
  so no line runs through explanatory text.

## v0.851 (web test)
- Reviewed every Learn slide image in dark and light themes and redesigned the
  unclear diagrams for safe motion, slots, arcs, corners, drilling, tapping,
  counterboring, chamfering and the final profile.
- Added missing visual explanations for label reuse, the spot-drill-ream
  sequence, small-hole versus large-bore edge breaking, and the two final
  machining passes.
- Enlarged labels, added axes, datum/contact/tangent markers and separated
  multi-stage operations so each diagram teaches one clear idea.

## v0.850 (web test)
- Replaced the confusing final diagram in Lesson 7 with a dedicated RL
  compensation view showing the programmed X+50 wall, the X+45 tool-centre
  path, and the R5 contact offset.
- Replaced Lesson 11's tiny top-view spiral with a large side-view Cycle 208
  diagram showing helical infeed, depth per turn, total depth, and widening
  finishing rings.

## v0.849 (web test)
- Learn now grades executable Klartext instead of accepting answers hidden in
  comments, and cycle tasks verify the requested parameters in the correct
  tool/cycle sequence.
- Fixed practice tasks that could pass before the student wrote anything, plus
  incorrect acceptance of positive values where a negative depth was required.
- Improved Learn keyboard accessibility, progress feedback, hint wording,
  diagram labels, light-theme contrast, and several overly absolute machining
  explanations.

## v0.848
- Added four ready-to-run demos: Chamfering, Rough & Finish, Thread Hole, and
  Precise Hole.

## v0.847 (web test)
- The light-theme 3D table grid is now a softer neutral grey instead of nearly
  black.
- Learn (desktop): revealing a Hint now takes the left panel fully to the
  bottom. Opening another lesson starts with its practice hints closed.

## v0.845 (web test)
- Learn (desktop): the theory slide box now hugs its content instead of always
  reserving a tall fixed area, so short slides no longer leave empty space above
  practice. Revealing a new Hint now scrolls it into view automatically instead
  of jumping the panel back to the top and leaving you to scroll down to find it.

## v0.844 (web test)
- The intro lesson's guided tour now also covers the "give up on this task" ✕
  and gives the hidden password/solve button a playful explanation instead of
  leaving it a mystery.

## v0.843 (web test)
- The intro lesson's guided tour now also points out the ✕ (leave Learn mode)
  and the hamburger menu (back to the lesson list) before walking through the
  assignment, editor, goals, hints and Check button.

## v0.842 (web test)
- Follow-up: the 3D / XY toolpath / Tool Table view switcher tabs are now also
  capped on tablet-sized screens, matching the previous button-width fix.

## v0.841 (web test)
- Capped the width of the 3D view's Run/Step/Stop and quality/speed buttons on
  tablet-sized screens, where they previously stretched edge-to-edge.

## v0.840 (web test)
- Fixed near-invisible text in light theme: the Learn practice tutorial's
  guided-tour tooltip (starting with "The assignment") and the 3D view's
  "TOOLS USED" / Measure panels now show properly readable light text on
  their dark overlay backgrounds.

## v0.839 (web test)
- Fixed the mobile field editor panel jumping/growing when editing a feed (F)
  value on an L/C/CR block. FMAX, FAUTO, Insert Q and Skip are now one compact
  dropdown instead of 4 separate buttons that could wrap to a 2nd row.

## v0.838 (web test)
- Removed the Tool Table's "Click ? Help…" hint on phones/tablets, where that
  hover-based help flow doesn't apply.

## v0.837 (web test)
- Fixed the mobile status bar jumping height while a program runs. The running
  block description now stays on one line (truncated with … if long) instead of
  wrapping and changing the bar's height between blocks.

## v0.835 (web test)
- Tapping Cycle 209 with `Q256=0` now correctly retracts the tool fully out of
  the hole between chip-break steps (instead of ignoring the 0), and `Q257=0`
  again means a single pass with no chip breaking.

## v0.834 (web test)
- Cycle 208 now uses a semicircular entry from the bore center, followed by
  constant-radius helical passes; it no longer expands a helix from zero radius.

## v0.833 (web test)
- The Complete Part demo now uses a 2 mm helix infeed. Cycle FAUTO follows the
  TOOL CALL feed, Cycle 208 keeps every revolution within its programmed Z
  infeed, and short drilling/tapping retracts remain visibly animated.

## v0.832 (Learn test)
- Added a Start here tutorial that explains how lessons and practice work.
- Every practice task now shows its goals and offers three progressive hints.
- Added a guided tour of the assignment, editor, goals, hints and Check button.
- Finishing a lesson now returns to the lesson list on phones and narrow screens.

## v0.831
- Added Low, Default and High simulation profiles. The new Default balances
  smooth machining with visibly finer detail, and Refine scales with each
  selected profile.
- The faster local 3D workpiece updates passed browser testing and are now part
  of the main web version.

## v0.830 (web performance test)
- The 3D workpiece now updates only around the current cut instead of rebuilding
  the complete voxel model every time. Default and High keep the same resolution,
  while machining should run much more smoothly in the browser.

## v0.828 (mobile web test)
- Fixed the Measure panel overlapping `BLKFORM` on phones, and made workpiece
  visibility changes repaint immediately after a tap.

## v0.827 (mobile web test)
- Added a `BLKFORM OFF/ON` control beside Measure and Path. It can hide or
  restore the current workpiece during simulation so the toolpath is easier to
  inspect.

## v0.826 (web test)
- Fixed unreadable tool/function names in light mode interactive panels.
- Programs can now run without a workpiece: omit BLK FORM or set both box
  corners to zero to watch only the tool and its path.

## v0.825 (mobile web test)
- The program editor now has fixed vertical boundaries below its controls, so
  program text no longer scrolls behind the Path functions or practice panels.

## v0.822
- Fixed RL/RR cancellation: `L Z... R0` now retracts vertically instead
  of moving diagonally by the tool-radius compensation offset.

## v0.819 (mobile web test)
- Test fix for editor jumping on phones: field editing and Learn practice now
  manage keyboard focus without repeatedly pulling the program toward the first
  line. This build still needs verification on a real phone.

## v0.812
- Fixed an empty dark strip at the bottom of the Learn tab on phones/narrow
  windows — the lesson panel now fills the screen down to the bottom tabs.

## v0.810
- Fixed scrolling in landscape on large phones and foldables (and in short
  browser windows): the editor no longer collapses so you can see and scroll
  your whole program. Short, wide screens now use the full-width single-column
  layout with the bottom Editor / 3D / Learn tabs.

## v0.809
- Fixed the 3D model looking stretched/squashed while resizing the browser
  window (or dragging the editor/3D divider) — it now keeps its correct
  proportions at every size.

## v0.806
- Reworked light theme: a crisper high-contrast look with dark toolbars, a
  light workspace, and a pure-white editor.

## v0.804
- Better layout on tablets: the app now uses the full-width single-column view
  on tablet-sized screens, so the 3D simulation is no longer cramped.

## v0.803
- 3D engine is now bundled with the app — the 3D view loads faster and works
  fully offline (no more loading it from the internet).

## v0.802
- The app version is now shown at the bottom of the About dialog.
- Fixed offline mode so the 3D view keeps working without a connection.

## v0.801
- More reliable 3D on a wider range of phones (incl. Xiaomi/HyperOS), with a
  clear message if a device can't start 3D instead of a blank screen.
- Mobile layout fixes; the app keeps its mobile layout even in "Desktop site".
- Learn mode: 15 interactive Klartext lessons, from the basics to full
  contours and cycles.
- Installable as an app (PWA) with offline support.
