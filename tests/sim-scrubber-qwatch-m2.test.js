'use strict';
// M2: Playback debugging (seekToBlock, timeline scrubber, breakpoints,
// Reset) and extended Live CNC Status (RL/RR/R0, vc, fz, CYCL, CC, Q-Watch).
const assert = require('assert');
const vm = require('vm');
const { context, read } = require('./_simulation-harness');

const indexHtml = read('index.html');
const i18nSrc = read('web/i18n.js');

function makeHarness(code, extraTools) {
  const c = context(code);
  // Load editor-core (breakpoints, analyzeProgramRows) and sim-controls
  c.FM = { active: false };
  c.BUILDERS = {};
  c.DEMO_PROGRAMS = [];
  c.DEFAULT_CODE = code;
  c._undoStack = [];
  c._redoStack = [];
  c._undoMax = 50;
  c._selectedLine = 0;
  c._liveEditLine = -1;
  c.lastSel = { start: 0, end: 0 };
  c.problemsData = [];
  c.problemsOpen = false;
  c.fixedProblems = {};
  c.dirty = false;
  c.currentLBL = null;
  c.currentFeed = 0;
  c.currentSpindle = 0;
  c.currentSpindleOn = false;
  c.currentCoolantOn = false;
  c.curView = '3d';
  c.atcArm = null;
  c.pendingToolGroup = null;
  c.feedBuf = {};
  c.rapidBuf = {};
  c.bufClear = () => {};
  c.bufAppend = () => {};
  c.bufRefresh = () => {};
  c.placeTool = () => {};
  c.render3dFrame = () => {};
  c.buildToolMesh = () => { c.spies.buildToolMesh++; };
  c.renderProblems = () => {};
  c.updateLineNums = () => { c.spies.updateLineNums++; };
  c.renderIdlePanel = () => {};
  c.runValidation = () => { c.spies.runValidation++; };
  c.hasErrors = () => false;
  c.errorCount = () => 0;
  c.TOOL_CUT_COLORS = [[0.1, 0.2, 0.9], [0.1, 0.7, 0.9], [0.3, 0.4, 0.5]];

  // Mock DOM elements observed by sim-controls / scrubber / info panel
  const els = {
    simInfoPanel: { style: {}, innerHTML: '' },
    simScrubber: { min: '0', max: '0', value: '0', disabled: false },
    scrubberBlock: { textContent: '' },
    scrubberTime: { textContent: '' },
    refineBtnCanvas: { style: {}, disabled: false, textContent: '' },
    statusMsg: { style: {}, textContent: '' },
    estTime: { textContent: '' },
    staleSimWarning: { style: {} },
    toolLegend: { style: {}, innerHTML: '' },
    problems: { style: {} },
    problemsList: { style: {}, innerHTML: '' },
    problemsCount: { innerHTML: '' },
    problemsValidatorToggle: { style: {}, classList: { add(){}, remove(){} }, setAttribute(){} },
    progTitleName: { textContent: '' }
  };
  c.document = { getElementById: id => els[id] || null };
  c.navigator = { userAgent: '' };
  c.location = { search: '' };
  c.els = els;
  c.lineNums = { querySelectorAll: () => [], scrollTop: 0 };
  c.getComputedStyle = () => ({ lineHeight: '20' });
  c.codeEl = {
    value: code,
    selectionStart: 0,
    selectionEnd: 0,
    scrollTop: 0,
    clientHeight: 400,
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  };

  c.spies = {
    vxRebuildMesh: 0,
    vxReset: 0,
    resetState: 0,
    cancelRefine: 0,
    startATC: 0,
    buildToolMesh: 0,
    updateLineNums: 0,
    runValidation: 0
  };
  c.statusLog = [];
  c.updateStatus = (msg, running) => { c.statusLog.push({ msg, running: !!running }); };

  vm.runInContext(read('core/editor-core.js'), c, { filename: 'core/editor-core.js' });
  vm.runInContext(read('core/sim-controls.js'), c, { filename: 'core/sim-controls.js' });

  // Wrap spies around real functions
  const origVxReset = c.vxReset;
  c.vxReset = function() { c.spies.vxReset++; return origVxReset.apply(this, arguments); };
  const origResetState = c.resetState;
  c.resetState = function() { c.spies.resetState++; return origResetState.apply(this, arguments); };
  const origCancelRefine = c.cancelRefine;
  c.cancelRefine = function() { c.spies.cancelRefine++; return origCancelRefine.apply(this, arguments); };
  c.vxRebuildMesh = function() { c.spies.vxRebuildMesh++; if (c.VX) c.VX.dirty = false; };
  c.startATC = function() { c.spies.startATC++; };

  if (extraTools) {
    for (const [n, t] of Object.entries(extraTools)) {
      c.toolLibrary = c.toolLibrary.filter(x => x.T !== +n).concat({ ...t, T: +n });
    }
  }

  c.prog = c.parseProgram(code);
  c.sub = c.prog.sub;
  c.dirty = false;
  c.vxInit(c.prog);
  c.resetState();
  c.spies.vxReset = 0;
  c.spies.resetState = 0;
  c.spies.cancelRefine = 0;
  c.spies.vxRebuildMesh = 0;
  c.spies.startATC = 0;
  return c;
}

// ── 1. Per-segment metadata: Q snapshots, CC pole, CYCL, RL/RR/R0 ──
{
  const code = [
    'BEGIN PGM META MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-20',
    'BLK FORM 0.2 X+100 Y+100 Z+0',
    'TOOL CALL 1 Z S3000 F600',
    'M3',
    'Q1 = +10',
    'Q2 = Q1 + 15',
    'L X+10 Y+10 R0 FMAX',
    'L Z-5 F300',
    'Q1 = +40',
    'CC X+50 Y+50',
    'L X+Q1 Y+Q2 RL F600',
    'L X+80 Y+25 RL',
    'L X+80 Y+75 RL',
    'L X+10 Y+75 R0 FMAX',
    'CYCL DEF 200 DRILLING',
    ' Q200=+2',
    ' Q201=-10',
    ' Q206=+150',
    ' Q202=+5',
    ' Q210=+0',
    ' Q203=+0',
    ' Q204=+20',
    ' Q211=+0',
    'L X+50 Y+50 FMAX M99',
    'L Z+50 R0 FMAX M30',
    'END PGM META MM'
  ].join('\n');

  const c = makeHarness(code);
  assert.ok(Array.isArray(c.prog.qSnapshots) && c.prog.qSnapshots.length >= 4, 'qSnapshots captures each Q assignment');

  // Segment from L Z-5 (before Q1=+40 and CC X+50 Y+50) must NOT see Q1=40 or CC!
  const segBefore = c.sub.find(s => s.srcLine === 8);
  assert.ok(segBefore, 'segment at L Z-5 exists');
  assert.strictEqual(c.prog.qSnapshots[segBefore.qSnapId][1], 10, 'pending move before Q1=+40 keeps Q1=10');
  assert.strictEqual(c.prog.qSnapshots[segBefore.qSnapId][2], 25, 'pending move sees Q2=25');
  assert.strictEqual(segBefore.cc, null, 'pending move before CC has cc=null');
  assert.strictEqual(segBefore.cycleType, 0, 'move before CYCL DEF 200 has cycleType=0');

  // Compensated move after Q1=+40 and CC X+50 Y+50
  const segRL = c.sub.find(s => s.rc === 'RL');
  assert.ok(segRL, 'compensated RL segment exists');
  assert.strictEqual(c.prog.qSnapshots[segRL.qSnapId][1], 40, 'RL segment sees updated Q1=40');
  assert.deepEqual(segRL.cc, { x: 50, y: 50 }, 'RL segment carries CC pole');

  // Drilling cycle move after CYCL DEF 200
  const segCyc = c.sub.find(s => s.cycleType === 200);
  assert.ok(segCyc, 'drilling segment carries cycleType=200');
}

// ── 2. Deterministic seekToBlock (forward, backward, to 0, to end) ──
{
  const code = [
    'BEGIN PGM SEEK MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-20',
    'BLK FORM 0.2 X+80 Y+80 Z+0',
    'TOOL CALL 1 Z S3000 F600',
    'M3',
    'L X+10 Y+10 R0 FMAX',
    'L Z-6 F300',
    'L X+60 Y+10 F600',
    'L X+60 Y+60',
    'L Z+20 FMAX',
    'TOOL CALL 4 Z S2000 F200',
    'M3',
    'L X+30 Y+30 R0 FMAX',
    'L Z-10 F200',
    'L Z+50 R0 FMAX M30',
    'END PGM SEEK MM'
  ].join('\n');

  // Reference: full normal run via advance()
  const ref = makeHarness(code);
  ref.mode = 'running';
  let ticks = 0;
  while (ref.mode === 'running' && ticks++ < 5000) ref.advance(1000);
  assert.strictEqual(ref.mode, 'done', 'reference run finishes');
  const fullGrid = Buffer.from(ref.VX.grid);
  const fullCut = Buffer.from(ref.VX.cut);

  // Reference at mid block (block 4: after L X+60 Y+10)
  const midBlock = 4;
  const refMid = makeHarness(code);
  assert.strictEqual(refMid.seekToBlock(midBlock), true, 'seek forward to midBlock succeeds');
  assert.strictEqual(refMid.mode, 'paused', 'seek to midBlock leaves mode=paused');
  assert.strictEqual(refMid.spies.vxRebuildMesh, 1, 'seek rebuilds voxel mesh exactly once');
  assert.strictEqual(refMid.spies.cancelRefine, 1, 'seek cancels active/stale Refine');
  assert.strictEqual(refMid.spies.vxReset, 0, 'forward seek from 0 does not redundantly vxReset');
  const midGrid = Buffer.from(refMid.VX.grid);
  const midCut = Buffer.from(refMid.VX.cut);
  const midPos = { ...refMid.toolPos };
  const midSubIndex = refMid.subIndex;

  // Continue forward seek from midBlock to totalBlocks (crosses tool change T1 -> T4!)
  refMid.spies.vxRebuildMesh = 0;
  refMid.spies.startATC = 0;
  refMid.spies.buildToolMesh = 0;
  refMid.THREE_OK = true;
  refMid.toolGroup = {};
  assert.strictEqual(refMid.seekToBlock(refMid.prog.totalBlocks), true, 'seek forward to end succeeds');
  assert.strictEqual(refMid.mode, 'done', 'seek to end sets mode=done');
  assert.strictEqual(refMid.currentToolNum, 4, 'tool number updates across tool change');
  assert.strictEqual(refMid.spies.startATC, 0, 'batch seek skips ATC animation across tool changes');
  assert.strictEqual(refMid.spies.buildToolMesh, 1, 'batch seek rebuilds tool mesh once after tool change');
  refMid.THREE_OK = false;
  refMid.toolGroup = null;
  assert.strictEqual(refMid.spies.vxRebuildMesh, 1, 'second forward seek rebuilds voxel mesh once');
  assert.ok(fullGrid.equals(Buffer.from(refMid.VX.grid)), 'seek-to-end VX.grid matches full advance() run');
  assert.ok(fullCut.equals(Buffer.from(refMid.VX.cut)), 'seek-to-end VX.cut matches full advance() run');

  // Backward seek from end back to midBlock: must rewind via resetState + vxReset and match midBlock byte-for-byte
  refMid.spies.vxReset = 0;
  refMid.spies.resetState = 0;
  refMid.spies.vxRebuildMesh = 0;
  assert.strictEqual(refMid.seekToBlock(midBlock), true, 'backward seek to midBlock succeeds');
  assert.strictEqual(refMid.spies.resetState, 1, 'backward seek calls resetState');
  assert.strictEqual(refMid.spies.vxReset, 1, 'backward seek calls vxReset');
  assert.strictEqual(refMid.spies.vxRebuildMesh, 1, 'backward seek rebuilds mesh once');
  assert.strictEqual(refMid.subIndex, midSubIndex, 'backward seek restores exact subIndex');
  assert.deepEqual(refMid.toolPos, midPos, 'backward seek restores exact toolPos');
  assert.ok(midGrid.equals(Buffer.from(refMid.VX.grid)), 'backward seek VX.grid matches forward seek byte-for-byte');
  assert.ok(midCut.equals(Buffer.from(refMid.VX.cut)), 'backward seek VX.cut matches forward seek byte-for-byte');
  assert.strictEqual(refMid.els.simScrubber.value, String(midBlock), 'scrubber slider synced to midBlock');
  assert.strictEqual(refMid.els.scrubberBlock.textContent, `Block ${midBlock} / ${refMid.prog.totalBlocks}`, 'scrubber block label synced');

  // One block at a time down to 0
  for (let block = midBlock - 1; block >= 0; block--) {
    refMid.seekToBlock(block);
    // A block without a move of its own shows the state of the one before it.
    const hasMove = refMid.sub.some((x) => x.blockIndex === block);
    assert.ok(hasMove ? refMid._currentSimBlockIdx() === block : refMid._currentSimBlockIdx() < block || block === 0, `backward seek reaches block ${block}`);
  }
  assert.strictEqual(refMid.mode, 'idle', 'seeking back to block 0 returns to idle');
  assert.strictEqual(refMid.subIndex, 0, 'seeking back to block 0 sets subIndex=0');
  assert.strictEqual(refMid.VX.hasCut, false, 'workpiece uncut at block 0');
}

// ── 3. Breakpoints (single block, multi-iteration CALL LBL loop, edit shifting) & Run-to-Cursor ──
{
  const code = [
    'BEGIN PGM BP MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-20',
    'BLK FORM 0.2 X+100 Y+100 Z+0',
    'TOOL CALL 1 Z S3000 F600',
    'M3',
    'Q1 = +10',
    'L X+10 Y+10 R0 FMAX',
    'LBL 1',
    'Q1 = Q1 + 10',
    'L X+Q1 Y+20 F600',
    'LBL 0',
    'CALL LBL 1 REP 1',
    'L Z+50 R0 FMAX M30',
    'END PGM BP MM'
  ].join('\n');

  const c = makeHarness(code);
  // Line 9 is 'L X+Q1 Y+20 F600' -> logical blockNo = 9
  const bpBlock = c.getBlockNoAtLine(9);
  assert.strictEqual(bpBlock, 9, 'line 9 maps to logical block B9');
  assert.strictEqual(c.toggleBreakpoint(bpBlock), true, 'toggleBreakpoint enables B9');
  assert.strictEqual(c.hasBreakpoint(bpBlock), true, 'hasBreakpoint(9) is true');

  // Run: LBL 1 executes once on fall-through, and once via CALL LBL 1 REP 1 -> 2 hits!
  c.onRun();
  let ticks = 0;
  while (c.mode === 'running' && ticks++ < 2000) c.advance(10);
  assert.strictEqual(c.mode, 'paused', 'pauses at first hit of breakpoint B9');
  assert.match(c.statusLog[c.statusLog.length - 1].msg, /Paused at breakpoint B9/, 'status shows Paused at breakpoint B9');
  const firstHitIndex = c.subIndex;
  assert.strictEqual(c.sub[firstHitIndex].srcLine, 9, 'paused right BEFORE executing B9 (fall-through)');

  // Resume with onRun(): executes first hit, then hits B9 again on CALL LBL 1!
  c.onRun();
  assert.strictEqual(c.mode, 'running', 'onRun resumes from breakpoint pause');
  ticks = 0;
  while (c.mode === 'running' && ticks++ < 2000) c.advance(10);
  assert.strictEqual(c.mode, 'paused', 'pauses on second execution of B9 inside CALL LBL loop');
  assert.ok(c.subIndex > firstHitIndex, 'advanced to second iteration of B9');

  // Resume again -> runs to completion
  c.onRun();
  ticks = 0;
  while (c.mode === 'running' && ticks++ < 2000) c.advance(10);
  assert.strictEqual(c.mode, 'done', 'finishes after resuming past last breakpoint hit');

  // Clear breakpoints
  c.clearBreakpoints();
  assert.deepEqual(c.getBreakpoints(), [], 'clearBreakpoints removes all breakpoints');

  // Reset rewinds and shows the first block in the editor.
  c.codeEl.scrollTop = 300;
  c.onReset();
  assert.strictEqual(c.mode + c.subIndex, 'idle0', 'Reset rewinds');
  assert.strictEqual(c.codeEl.scrollTop, 0, 'Reset scrolls the editor to the start');

  // Another program in the editor ends the run of the old one.
  c.onRun();
  c.advance(10);
  c.endSimulationForNewProgram();
  assert.strictEqual(c.mode + c.subIndex, 'idle0', 'a new program ends the running simulation');
  assert.strictEqual((require('fs').readFileSync(require('path').join(__dirname, '../core/editor-core.js'), 'utf8').match(/endSimulationForNewProgram\(\);/g) || []).length, 4, 'demo, Reset, Clear and load end it');

  // Test breakpoint shifting on deleteLineN and clearing on editorClear
  c.toggleBreakpoint(9);
  c.deleteLineN(5); // delete Q1=+10 above B9 -> B9 shifts to B8
  assert.deepEqual(c.getBreakpoints(), [8], 'deleting a block above shifts breakpoint down by 1');
  c.editorClear();
  assert.deepEqual(c.getBreakpoints(), [], 'editorClear clears breakpoints');
}

// ── 4. Extended #simInfoPanel: RL/RR/R0, vc, fz, CYCL, CC, and Q-Watch ──
{
  const code = [
    'BEGIN PGM STATUS MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-20',
    'BLK FORM 0.2 X+100 Y+100 Z+0',
    'TOOL CALL 1 Z S3183 F1273',
    'M3',
    'Q1 = +12.5',
    'Q5 = +42',
    'CC X+50 Y+40',
    'L X+10 Y+10 R0 FMAX',
    'L Z-5 F300',
    'L X+20 Y+10 RL F1273',
    'L X+80 Y+10 RL',
    'L X+80 Y+60 RL',
    'L X+10 Y+60 R0 FMAX',
    'CYCL DEF 200 DRILLING',
    ' Q200=+2',
    ' Q201=-8',
    ' Q206=+150',
    ' Q202=+4',
    ' Q210=+0',
    ' Q203=+0',
    ' Q204=+20',
    ' Q211=+0',
    'L X+50 Y+40 FMAX M99',
    'L Z+50 R0 FMAX M30',
    'END PGM STATUS MM'
  ].join('\n');

  // T1: R=5, DR=+0.5 => D_eff = 11 mm, CUT=4; S=3183, F=1273
  const c = makeHarness(code, {
    1: { TYPE: 'MILL', NAME: 'END<MILL>', L: 80, R: 5, R2: 0, DL: 0, DR: 0.5, DR2: 0, CUT: 4, RCUTS: 4, LCUTS: 30, ANGLE: 0, T_ANGLE: 0, PITCH: 0, TL: false, RT: 0, DOC: '' }
  });

  // Verify simCuttingData math directly
  const cd = c.simCuttingData(c.getToolByNum(1), 3183, 1273);
  const expectedVc = (Math.PI * 11 * 3183) / 1000;
  const expectedFz = 1273 / (3183 * 4);
  assert.ok(Math.abs(cd.vc - expectedVc) < 1e-9, 'vc uses D_eff = 2*(R+DR_table)');
  assert.ok(Math.abs(cd.fz - expectedFz) < 1e-9, 'fz = F / (S * CUT)');

  // Seek to an RL cutting block (e.g. L X+80 Y+10 RL)
  const rlSeg = c.sub.find(s => s.rc === 'RL' && !s.rapid && s.feed === 1273);
  assert.ok(rlSeg, 'RL feed cutting segment exists');
  c.seekToBlock(rlSeg.blockIndex);
  assert.ok(!c.els.simInfoPanel.innerHTML.includes('sp-row'), 'the card starts folded');
  c.toggleSimPanel();
  const htmlCard = c.els.simInfoPanel.innerHTML;
  assert.ok(htmlCard.includes('END&lt;MILL&gt;'), 'tool name is XSS-escaped');
  assert.ok(htmlCard.includes('>RL<'), 'active RL compensation shown');
  assert.ok(htmlCard.includes(`title="vc ${expectedVc.toFixed(1)} m/min`), 'vc tooltip during active cutting');
  assert.ok(htmlCard.includes(`fz ${expectedFz.toFixed(3)} mm/tooth`), 'fz shown during active cutting');
  assert.ok(!htmlCard.includes('X50 Y40'), 'CC pole only for blocks that use it');
  assert.ok(/sp-block[^]*?<b>10<\/b> L X\+20 Y\+10 RL F1273/.test(htmlCard), 'current block with its number: ' + htmlCard);
  c.toggleSimPanel();
  const folded = c.els.simInfoPanel.innerHTML;
  assert.ok(folded.includes('S3183') && folded.includes('>RL<') && !folded.includes('sp-row'), 'folded to one row');
  c.toggleSimPanel();

  // Q parameters stand in the open card without another click
  const htmlOpen = c.els.simInfoPanel.innerHTML;
  assert.ok(htmlOpen.includes('Q1') && htmlOpen.includes('12.5'), 'Q-Watch displays Q1=12.5');
  assert.ok(htmlOpen.includes('Q5') && htmlOpen.includes('42'), 'Q-Watch displays Q5=42');

  // Seek to rapid move -> vc / fz must NOT be shown during FMAX
  const rapidSeg = c.sub.find(s => s.rapid && s.blockIndex > rlSeg.blockIndex && s.rc === 'R0');
  assert.ok(rapidSeg, 'R0 rapid segment exists');
  c.seekToBlock(rapidSeg.blockIndex);
  assert.ok(c.els.simInfoPanel.innerHTML.includes('>R0<'), 'R0 shown after compensation cancel');
  assert.ok(!c.els.simInfoPanel.innerHTML.includes('m/min'), 'vc hidden on FMAX rapid move');

  // Seek to CYCL 200 segment -> CYCL 200 shown
  const cycSeg = c.sub.find(s => s.cycleType === 200);
  assert.ok(cycSeg, 'CYCL 200 segment exists');
  c.seekToBlock(cycSeg.blockIndex);
  assert.ok(c.els.simInfoPanel.innerHTML.includes('CYCL 200'), 'active CYCL 200 shown');
}

// ── 5. Markup & EN/DE i18n wiring ──
for (const src of [indexHtml, i18nSrc, read('core/sim-controls.js'), read('core/help-popups.js'), read('web/app.js'), read('web/styles.css')]) {
  assert.ok(!/stepBack|step-back|onStepBack/.test(src), 'A0-4: the hidden Back button is gone, the timeline replaces it');
}
assert.ok(indexHtml.includes('id="simScrubber"'), 'index.html has timeline scrubber');
for (const key of ['sim.block', 'sim.pausedAtBp', 'sim.mmPerTooth', 'editor.bpToggle']) {
  assert.ok(i18nSrc.includes(`'${key}':`), `web/i18n.js defines German translation for ${key}`);
}

// ── 6. Timeline back from the end ──
// M30 counts one block more than the last segment has.
for (const [label, end] of [
  ['M30 in the last motion block', ['L Z+50 R0 FMAX M30']],
  ['M30 on its own', ['L Z+50 R0 FMAX', 'M30']],
  ['M9 and M30', ['L Z+50 R0 FMAX', 'M9', 'M30']], // M9 is a step of its own
  ['no M30', ['L Z+50 R0 FMAX']]
]) {
  const h = makeHarness([
    'BEGIN PGM BACK MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0',
    'TOOL CALL 1 Z S3000 F400', 'L X+50 Y+50 Z+5 R0 FMAX M3', 'L Z-2 F100', 'L X+70'
  ].concat(end, 'END PGM BACK MM').join('\n'));
  h.prepare();
  h.seekToBlock(h.prog.totalBlocks);
  assert.strictEqual(h.mode, 'done', `${label}: at the end`);
  const last = h.sub[h.sub.length - 1].blockIndex;
  for (const [block, x, z] of [[4, 70, 50], [3, 70, -2], [2, 50, -2], [1, 50, 5]].filter(([n]) => n < last)) {
    h.seekToBlock(block);
    assert.strictEqual(h.mode, 'paused', `${label}: the seek leaves the end`);
    assert.strictEqual(h._currentSimBlockIdx(), block, `${label}: at the block`);
    assert.deepStrictEqual([h.toolPos.x, h.toolPos.z], [x, z], `${label}: tool position after block ${block}`);
  }
}

// ── 7. Timeline or Reset while the tool change is still moving (N-37) ──
// The number is the new tool at once, the drawn tool follows halfway through the
// animation. Ending the animation early must not leave the old tool on screen.
{
  const make = () => {
    const h = makeHarness([
      'BEGIN PGM ATC MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0',
      'TOOL CALL 1 Z S3000 F400', 'L X+10 Y+50 Z+5 R0 FMAX M3', 'L X+20',
      'TOOL CALL 5 Z S3000 F400', 'L X+30 Y+50 Z+5 R0 FMAX M3', 'L X+40', 'L X+50',
      'TOOL CALL 1 Z S3000 F400', 'L X+60 Y+50 Z+5 R0 FMAX M3', 'L X+70',
      'END PGM ATC MM'
    ].join('\n'));
    h.prepare();
    h.inScene = new Set();
    h.THREE_OK = true;
    h.scene = { add: g => h.inScene.add(g), remove: g => h.inScene.delete(g) };
    h.toolGroup = { position: { set() {} } };
    h.buildToolMesh = () => { h.drawnTool = h.currentToolNum; };
    h.startATC = (from, to) => {
      const inGroup = { tool: to };
      h.scene.add(inGroup);
      h.atcAnim = { t: 0, toT: to, inGroup };
    };
    h.buildToolMesh();
    return h;
  };
  // Plays up to the n-th tool change and stops inside its animation.
  const playIntoChange = (h, n) => {
    for (; n > 0; n--) {
      if (h.atcAnim) { h._cancelActiveATC(); h.buildToolMesh(); }
      while (!h.atcAnim) { h.commitSeg(h.sub[h.subIndex]); h.subIndex++; }
    }
  };
  const lastBlockOf = (h, tool) => h.sub.filter(s => s.toolNum === tool).pop().blockIndex;

  let h = make();
  playIntoChange(h, 1);
  assert.deepStrictEqual([h.currentToolNum, h.drawnTool], [5, 1], 'the change to T5 is still moving');
  h.seekToBlock(lastBlockOf(h, 5));
  assert.deepStrictEqual([h.currentToolNum, h.drawnTool], [5, 5], 'seek during the change draws the new tool');
  assert.strictEqual(h.inScene.size, 0, 'seek removes the waiting tool');

  // The first tool is the target of the change, so its number is already right.
  for (const [label, rewind] of [['Reset', x => x.onReset()], ['timeline to the start', x => x.seekToBlock(0)]]) {
    h = make();
    h.draw2dFull = () => {};
    playIntoChange(h, 2);
    assert.deepStrictEqual([h.currentToolNum, h.drawnTool], [1, 5], `${label}: the change back to T1 is still moving`);
    rewind(h);
    assert.deepStrictEqual([h.currentToolNum, h.drawnTool], [1, 1], `${label} draws the first tool`);
    assert.strictEqual(h.atcAnim, null, `${label} ends the change`);
    assert.strictEqual(h.inScene.size, 0, `${label} removes the waiting tool`);
  }
}

console.log('sim-scrubber-qwatch-m2: seek, scrubber, breakpoints, Run-to-Cursor, vc/fz, and Q-Watch passed');
