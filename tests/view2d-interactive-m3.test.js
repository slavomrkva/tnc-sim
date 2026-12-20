'use strict';
// M3: Interactive 2D CAD/CAM XY toolpath view — zoom/pan, adaptive grid, datum symbol,
// per-tool colors, nominal vs. RL/RR compensated contour + cutter circle, 2D <-> Editor sync.
const assert = require('assert');
const vm = require('vm');
const { context, read } = require('./_simulation-harness');

const indexHtml = read('index.html');
const i18nSrc = read('web/i18n.js');

const RL_PROG = [
  'BEGIN PGM RLTEST MM',
  'BLK FORM 0.1 Z X+0 Y+0 Z-20',
  'BLK FORM 0.2 X+80 Y+60 Z+0',
  'TOOL CALL 1 Z S3000 F500',
  'L Z+50 R0 FMAX M3',
  'L X-15 Y-15 R0 FMAX',
  'L Z-5 R0 FMAX',
  'L X+10 Y+10 RL F500',
  'L X+70 Y+10',
  'L X+70 Y+50',
  'L X+10 Y+50',
  'L X+10 Y+10',
  'L X-15 Y-15 R0 FMAX',
  'TOOL CALL 2 Z S4000 F600',
  'L X+40 Y+30 R0 FMAX M3',
  'L Z-3 R0 F300',
  'L X+50 Y+30 R0 F600',
  'L Z+50 R0 FMAX M30',
  'END PGM RLTEST MM'
].join('\n');

function makeRecordingCtx() {
  const ops = [];
  const state = {
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    dash: []
  };
  return {
    ops,
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v) { state.lineWidth = v; },
    get lineCap() { return state.lineCap; },
    set lineCap(v) { state.lineCap = v; },
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v) { state.textAlign = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v) { state.textBaseline = v; },
    setTransform() {},
    clearRect(x, y, w, h) { ops.push({ op: 'clearRect', x, y, w, h }); },
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo(x, y) { ops.push({ op: 'moveTo', x, y }); },
    lineTo(x, y) { ops.push({ op: 'lineTo', x, y }); },
    arc(x, y, r, a0, a1) { ops.push({ op: 'arc', x, y, r, a0, a1, strokeStyle: state.strokeStyle, fillStyle: state.fillStyle }); },
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h }); },
    strokeRect(x, y, w, h) { ops.push({ op: 'strokeRect', x, y, w, h }); },
    setLineDash(d) { state.dash = d.slice(); },
    stroke() { ops.push({ op: 'stroke', strokeStyle: state.strokeStyle, lineWidth: state.lineWidth, dash: state.dash.slice() }); },
    fill() { ops.push({ op: 'fill', fillStyle: state.fillStyle }); },
    fillText(text, x, y) { ops.push({ op: 'fillText', text, x, y }); }
  };
}

function makeView2dHarness(code) {
  const c = context(code);
  c.TOOL_CUT_COLORS = [
    [0.95, 0.55, 0.20],
    [0.25, 0.75, 0.45],
    [0.25, 0.55, 0.95]
  ];
  c.getToolColor3 = function(toolNum) {
    const idx = Math.max(0, ((toolNum || 1) - 1) % c.TOOL_CUT_COLORS.length);
    const col = c.TOOL_CUT_COLORS[idx];
    return (Math.round(col[0] * 255) << 16) | (Math.round(col[1] * 255) << 8) | Math.round(col[2] * 255);
  };
  c.THREE_OK = true;
  c.curView = '2d';
  c.pathsVisible = true;
  c.stockVisible = true;
  c.FM = { active: false };
  c.BLK = { active: false };
  c._selectedLine = -1;
  c.activeToolNum = 1;
  c.toolPos = { x: 10, y: 10, z: -5 };
  c.subIndex = 0;
  c.gotoCalls = [];
  c.gotoLine = function(n) { c.gotoCalls.push(n); };
  c.renderToolsTab = function() {};
  c.renderer = null;

  const listeners = {};
  const ctx = makeRecordingCtx();
  c.ctx2d = ctx;
  c.canvas2d = {
    width: 600,
    height: 400,
    style: {},
    parentElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 400 }) },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 400 }),
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }
  };
  c._listeners = listeners;
  const winListeners = {};
  c.window = {
    devicePixelRatio: 1,
    addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); }
  };
  c._winListeners = winListeners;

  function mkEl(id) {
    const cls = new Set();
    const attrs = {};
    return {
      id,
      style: {},
      textContent: '',
      innerHTML: '',
      classList: {
        add(k) { cls.add(k); },
        remove(k) { cls.delete(k); },
        toggle(k, on) { if (on === undefined) { if (cls.has(k)) cls.delete(k); else cls.add(k); } else if (on) cls.add(k); else cls.delete(k); },
        contains(k) { return cls.has(k); }
      },
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k] || null; },
      _attrs: attrs
    };
  }
  const els = {};
  ['tab3d', 'tab2d', 'tabTools', 'view3d', 'view2d', 'viewTools', 'viewHint',
   'measureBtn', 'refineBtnCanvas', 'pathToggle', 'stockToggle', 'activeToolBadge',
   'simInfoPanel', 'toolLegend', 'fit2dBtn', 'nominalToggle', 'v2dCoords'].forEach(id => { els[id] = mkEl(id); });
  c.view3dEl = els.view3d;
  c.view2dEl = els.view2d;
  c._els = els;
  c._theme = 'dark';
  c.document = {
    documentElement: { getAttribute: k => (k === 'data-theme' ? c._theme : null) },
    getElementById: id => els[id] || null
  };

  vm.runInContext(read('core/view2d.js'), c);
  const prog = c.parseProgram(code);
  c.prog = prog;
  c.sub = prog.sub;
  return c;
}

// 1. Nominal contour preservation in parser-engine.js
{
  const c = makeView2dHarness(RL_PROG);
  assert.ok(Array.isArray(c.prog.nominalSub), 'prog.nominalSub must be an array');
  assert.ok(c.prog.nominalSub.length >= 4, 'RL rectangle must preserve at least 4 nominal segments');
  // Nominal segments lie on the programmed rectangle [10..70] x [10..50]
  for (const seg of c.prog.nominalSub) {
    assert.strictEqual(seg.rc, 'RL');
    assert.strictEqual(seg.toolNum, 1);
    assert.ok(seg.from.x >= 9.99 && seg.from.x <= 70.01 && seg.to.x >= 9.99 && seg.to.x <= 70.01,
      'nominal X should lie on programmed contour [10..70]');
    assert.ok(seg.from.y >= 9.99 && seg.from.y <= 50.01 && seg.to.y >= 9.99 && seg.to.y <= 50.01,
      'nominal Y should lie on programmed contour [10..50]');
  }
  // Compensated RL on a CCW rectangle offsets inside by tool radius (R=5 => X in [15..65], Y in [15..45])
  const rlSegs = c.prog.sub.filter(s => s.rc === 'RL' && !s.rcActivation);
  const hasInsetOffset = rlSegs.some(s => Math.abs(s.to.y - 15) < 0.01 || Math.abs(s.to.x - 65) < 0.01);
  assert.ok(hasInsetOffset, 'compensated RL path must be offset inside CCW nominal contour by tool radius');

  // R0-only program has empty nominalSub
  const r0Prog = c.parseProgram([
    'BEGIN PGM R0ONLY MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-10',
    'BLK FORM 0.2 X+50 Y+50 Z+0',
    'TOOL CALL 1 Z S3000 F500',
    'L X+0 Y+0 R0 FMAX M3',
    'L Z-2 R0 F200',
    'L X+40 Y+40 R0 F500',
    'END PGM R0ONLY MM'
  ].join('\n'));
  assert.strictEqual(r0Prog.nominalSub.length, 0, 'R0-only program should have no nominalSub');
}

// 2. Coordinate transforms, zoom centered on cursor, pan, reset & grid steps
{
  const c = makeView2dHarness(RL_PROG);
  const t0 = c.tf2d();
  const sPt = c.sc2d(40, 30, t0);
  const wBack = c.unsc2d(sPt.x, sPt.y, t0);
  assert.ok(Math.abs(wBack.x - 40) < 1e-9 && Math.abs(wBack.y - 30) < 1e-9, 'sc2d/unsc2d must be exact inverses');

  // Zoom centered at an off-center cursor position (180, 120)
  const cursorX = 180, cursorY = 120;
  const worldBefore = c.unsc2d(cursorX, cursorY, c.tf2d());
  c.zoom2dAt(2.5, cursorX, cursorY);
  const t1 = c.tf2d();
  assert.ok(Math.abs(t1.s / t0.s - 2.5) < 1e-9, 'scale must multiply by zoom factor');
  const worldAfter = c.unsc2d(cursorX, cursorY, t1);
  assert.ok(Math.abs(worldAfter.x - worldBefore.x) < 1e-6 && Math.abs(worldAfter.y - worldBefore.y) < 1e-6,
    'world point under cursor must stay anchored during zoom');

  // Pan shifts screen coordinates by exact pixel delta
  const pBefore = c.sc2d(40, 30, c.tf2d());
  c.V2D.panX += 35;
  c.V2D.panY -= 20;
  const pAfter = c.sc2d(40, 30, c.tf2d());
  assert.ok(Math.abs((pAfter.x - pBefore.x) - 35) < 1e-6, 'panX shifts X by +35px');
  assert.ok(Math.abs((pAfter.y - pBefore.y) - (-20)) < 1e-6, 'panY shifts Y by -20px');

  // Reset restores fit view
  c.reset2dView();
  assert.strictEqual(c.V2D.zoom, 1);
  assert.strictEqual(c.V2D.panX, 0);
  assert.strictEqual(c.V2D.panY, 0);

  // Adaptive metric grid steps
  assert.strictEqual(c._v2dGridStep(50), 1);
  assert.strictEqual(c._v2dGridStep(10), 5);
  assert.strictEqual(c._v2dGridStep(5), 10);
  assert.strictEqual(c._v2dGridStep(2.5), 20);
  assert.strictEqual(c._v2dGridStep(1), 50);
}

// 3. Per-tool colors, datum X0 Y0, nominal contour toggle, cutter diameter circle
{
  const c = makeView2dHarness(RL_PROG);
  c.ctx2d.ops.length = 0;
  c.draw2dFull(true);

  const strokes = c.ctx2d.ops.filter(o => o.op === 'stroke');
  const t1Hex = c._v2dToolHex(1);
  const t2Hex = c._v2dToolHex(2);
  assert.notStrictEqual(t1Hex, t2Hex);
  assert.ok(strokes.some(s => s.strokeStyle === t1Hex), 'T1 feed segments must use T1 color');
  assert.ok(strokes.some(s => s.strokeStyle === t2Hex), 'T2 feed segments must use T2 color');
  assert.ok(c.ctx2d.ops.some(o => o.op === 'fillText' && o.text === 'X0 Y0'), 'datum symbol X0 Y0 must be drawn');

  // Nominal dashed contour rendered when showNominal is true
  assert.ok(strokes.some(s => s.strokeStyle === '#facc15' && s.dash.length === 2), 'nominal contour must be drawn dashed');

  // Cutter diameter circle drawn at toolPos with radius R_eff * t.s
  const t = c.tf2d();
  const expectedRpx = c._v2dEffectiveRadius(c.sub[0]) * t.s;
  assert.ok(expectedRpx > 2, 'cutter radius in px should be visible');
  assert.ok(c.ctx2d.ops.some(o => o.op === 'arc' && Math.abs(o.r - expectedRpx) < 1e-6),
    'translucent cutter diameter circle must be drawn at R_eff * scale');

  // Toggling nominal contour off hides the dashed nominal overlay
  c.toggleNominal2d();
  assert.strictEqual(c.V2D.showNominal, false);
  c.ctx2d.ops.length = 0;
  c.draw2dFull(true);
  assert.ok(!c.ctx2d.ops.some(o => o.op === 'stroke' && o.strokeStyle === '#facc15'),
    'nominal contour must be hidden when toggled off');
}

// 4. Bidirectional 2D <-> Editor sync & switchView button visibility
{
  const c = makeView2dHarness(RL_PROG);
  c.switchView('2d');
  assert.strictEqual(c._els.fit2dBtn.style.display, '');
  assert.strictEqual(c._els.nominalToggle.style.display, '');

  // Pick a real compensated feed segment and hover its midpoint
  const feedIdx = c.sub.findIndex(s => !s.rapid && Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) > 5);
  assert.ok(feedIdx >= 0);
  const seg = c.sub[feedIdx];
  const mid = c.sc2d((seg.from.x + seg.to.x) / 2, (seg.from.y + seg.to.y) / 2, c.tf2d());

  c._listeners.mousemove[0]({ clientX: mid.x, clientY: mid.y });
  assert.ok(c.V2D.hoverIdx >= 0, 'hovering over segment must set hoverIdx');
  assert.ok(c._els.v2dCoords.textContent.includes('X:') && c._els.v2dCoords.textContent.includes('Y:'),
    'cursor readout must display X and Y');

  // Click jumps to corresponding editor block when no guided panel is open
  c._listeners.click[0]({});
  assert.strictEqual(c.gotoCalls.length, 1);
  assert.strictEqual(c.gotoCalls[0], c.sub[c.V2D.hoverIdx].srcLine);

  // When a guided panel (FM.active) is open, click must NOT jump editor
  c.FM.active = true;
  c._listeners.click[0]({});
  assert.strictEqual(c.gotoCalls.length, 1, 'click must not steal focus while FM.active');
  c.FM.active = false;

  // Editor caret -> 2D highlight
  c._listeners.mouseleave[0]({});
  assert.strictEqual(c.V2D.hoverIdx, -1);
  c._selectedLine = seg.srcLine;
  c.ctx2d.ops.length = 0;
  c.draw2dFull(true);
  assert.ok(c.ctx2d.ops.some(o => o.op === 'stroke' && o.strokeStyle === '#ffffff' && o.lineWidth === 2.4),
    'editor-selected movement block must highlight its 2D segment');

  // Switching back to 3D hides 2D-only buttons
  c.switchView('3d');
  assert.strictEqual(c._els.fit2dBtn.style.display, 'none');
  assert.strictEqual(c._els.nominalToggle.style.display, 'none');
}

// 5. Static HTML & DE i18n presence
{
  assert.match(indexHtml, /id="v2dCoords"/);
  assert.match(indexHtml, /id="nominalToggle"/);
  assert.match(indexHtml, /id="fit2dBtn"/);
  assert.match(i18nSrc, /'view2d\.nominal':/);
  assert.match(i18nSrc, /'view2d\.nominalTitle':/);
  assert.match(i18nSrc, /'view2d\.fit':/);
  assert.match(i18nSrc, /'view2d\.fitTitle':/);
}

console.log('M3 interactive 2D CAD/CAM XY toolpath tests passed.');
