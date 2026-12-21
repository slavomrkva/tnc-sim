// Tapping cycles (milestone M9): Cycle 206 TAPPING with a floating tap holder and
// Cycle 207 RIGID TAPPING in the parser, the validator, the cycle tables, the
// help and on the voxel model.
// Page numbers: 1303406-23 (Programming of Machining Cycles), pp. 131-138.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_cycle-harness.js');
const S = require('./_simulation-harness.js');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const near = (actual, expected, msg, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
const messages = (list, sev) => Array.from(list).filter(p => p.sev === sev).map(p => p.msg);

// The example blocks of the manual (pp. 133, 137) on a surface at Z+20. T7 of
// the harness is an M8x1.25 tap: S120 x 1.25 = F150, the Q206 of the example.
const P206 = {Q200: 2, Q201: -18, Q206: 150, Q211: 0, Q203: 20, Q204: 50};
const P207 = {Q200: 2, Q201: -18, Q239: 1.25, Q203: 20, Q204: 50};
const P209 = {Q200: 2, Q201: -18, Q239: 1.25, Q203: 20, Q204: 50, Q257: 0, Q256: 0, Q336: 0, Q403: 1};
const P221 = {Q225: -20, Q226: -10, Q237: 20, Q238: 15, Q242: 3, Q243: 2, Q224: 0, Q200: 3, Q203: 15, Q204: 40, Q301: 1};
const BASE = {206: P206, 207: P207, 209: P209, 221: P221};
const def = (num, changes = {}) => `CYCL DEF ${num} ;TEST\n` + Object.entries(Object.assign({}, BASE[num], changes))
  .filter(([, value]) => value !== undefined)
  .map(([q, value]) => `  ${q}=${typeof value === 'number' && value >= 0 ? '+' : ''}${value} ;TEXT`).join('\n') + '\n';
const start = (spindle = 'M3', tool = 7, s = 120) => `TOOL CALL ${tool} Z S${s} F200\nL X+0 Y+0 Z+90 R0 FMAX${spindle ? ' ' + spindle : ''}\n`;
const CALL = 'L X+10 Y-5 R0 FMAX M99';
const END = 'L Z+90 R0 FMAX';

function run(body){
  const code = H.program(body), result = H.parse(code);
  result.sub = Array.from(result.sub);
  result.checks = Array.from(H.validate(code));
  result.lines = code.split('\n');
  result.of = text => {
    const lines = result.lines.map((l, i) => l.trim() === text ? i : -1).filter(i => i >= 0);
    assert.ok(lines.length, `block "${text}" exists`);
    return result.sub.filter(s => lines.includes(s.srcLine));
  };
  return result;
}
// A program without errors that gives exactly these parser warnings.
function ok(body, msg, warnings = []){
  const r = run(body);
  assert.deepStrictEqual(messages(r.checks, 'err'), [], `${msg}: validator`);
  assert.deepStrictEqual(messages(r.resultProblems, 'err'), [], `${msg}: parser`);
  const found = messages(r.resultProblems, 'warn');
  assert.strictEqual(found.length, warnings.length, `${msg}: ${JSON.stringify(found)}`);
  warnings.forEach((w, i) => assert.ok(w.test(found[i]), `${msg}: ${found[i]}`));
  r.sub.forEach((s, i) => {
    if(!i) return;
    const p = r.sub[i - 1].to;
    near(Math.hypot(s.from.x - p.x, s.from.y - p.y, s.from.z - p.z), 0, `${msg}: continuous at ${i}`);
  });
  return r;
}
// The cycle run of one call: [kind, z, spindle direction, thread hand].
function steps(r){
  const out = [];
  r.of(CALL).forEach(s => {
    if(s.cycleEvent) { out.push(['dwell', s.dwellSeconds, s.cyclePhase]); return; }
    if(Math.abs(s.to.z - s.from.z) < 1e-9) return; // the move to the hole
    out.push([s.rapid ? 'FMAX' : 'F' + s.feed, +s.to.z.toFixed(6), s.spindleOn ? s.spindleDir : 0, s.threadHand || 0]);
  });
  return out;
}
const hole = (num, changes, spindle, msg, warnings) =>
  steps(ok(start(spindle) + def(num, changes) + CALL + '\n' + END, msg || `${num} ${JSON.stringify(changes)}`, warnings));
const after = r => r.of(END)[0];

// ------------------------------------------------ Cycle 206 (pp. 131-133)
{
  // FMAX to the set-up clearance, in one movement to the depth, the spindle
  // reverses and the tool goes back to the set-up clearance, then FMAX to Q204.
  assert.deepStrictEqual(hole(206, {}, 'M3'), [['FMAX', 22, 1, 0], ['F150', 2, 1, 1], ['F150', 22, -1, 1], ['FMAX', 70, 1, 0]], '206 right-hand');
  assert.deepStrictEqual(hole(206, {}, 'M4'), [['FMAX', 22, -1, 0], ['F150', 2, -1, -1], ['F150', 22, 1, -1], ['FMAX', 70, -1, 0]], '206 left-hand with M4');
  assert.deepStrictEqual(hole(206, {Q211: 0.4}), [['FMAX', 22, 1, 0], ['F150', 2, 1, 1], ['dwell', 0.4, 'depth'], ['F150', 22, -1, 1], ['FMAX', 70, 1, 0]], '206 dwell Q211');
  // At the set-up clearance the spindle turns as before the cycle.
  const r = ok(start() + def(206) + CALL + '\n' + END, '206 spindle after');
  assert.deepStrictEqual([after(r).spindleOn, after(r).spindleDir, after(r).threadHand], [true, 1, 0], '206: spindle M3 again after the cycle');
  // FAUTO is the feed of the TOOL CALL (F200 / S160 = 1.25).
  assert.deepStrictEqual(steps(ok(start('M3', 7, 160) + def(206, {Q206: 'FAUTO'}) + CALL, '206 FAUTO')).map(s => s[0]), ['FMAX', 'F200', 'F200', 'FMAX'], '206 FAUTO');
  // Q204 not above Q200: no move to the 2nd set-up clearance; Q200 = 0 starts at the surface.
  assert.deepStrictEqual(hole(206, {Q204: 1}).map(s => s[1]), [22, 2, 22], '206 Q204 < Q200');
  assert.deepStrictEqual(hole(206, {Q200: 0}).map(s => s[1]), [20, 2, 20, 70], '206 Q200 = 0');
  // Q201 = 0: the cycle is not executed (p. 132).
  assert.deepStrictEqual(steps(ok(start() + def(206, {Q201: 0}) + CALL, '206 Q201 = 0', [])), [], '206 Q201 = 0 cuts nothing');
  // The control neither switches the spindle on nor compares PITCH: warnings, and the path stays.
  const off = run(start('') + def(206) + CALL);
  assert.deepStrictEqual(messages(off.resultProblems, 'err'), [], '206 without M3: no error');
  assert.ok(messages(off.resultProblems, 'warn').some(m => /^CYCL 206: the spindle is not running — program M3 \(right-hand thread\) or M4 \(left-hand thread\) before the cycle$/.test(m)), JSON.stringify(off.resultProblems));
  assert.deepStrictEqual(steps(off).map(s => [s[0], s[1], s[2], s[3]]), [['FMAX', 22, 0, 0], ['F150', 2, 0, 0], ['F150', 22, 0, 0], ['FMAX', 70, 0, 0]], '206 without M3: same path, spindle stopped');
  const pitchWarning = /^CYCL 206: Q206 \/ S gives a pitch of 1\.5 mm, tool T7 has PITCH 1\.25 mm — the floating tap holder must take up the difference$/;
  assert.deepStrictEqual(steps(ok(start('M3', 7, 100) + def(206) + CALL, '206 S100', [pitchWarning])).map(s => s[0]), ['FMAX', 'F150', 'F150', 'FMAX'], '206 mismatch still taps');
  ok(start('M3', 7, 121) + def(206) + CALL, '206 within 1 % of PITCH'); // 150 / 121 = 1.2397
  ok(start('M3', 4, 100) + def(206) + CALL, '206 with a tool without PITCH');
}

// ------------------------------------------------ Cycle 207 (pp. 134-137)
{
  // The cycle synchronizes the spindle itself: feed = |Q239| x S, the sign of Q239 is the hand.
  assert.deepStrictEqual(hole(207, {}, ''), [['FMAX', 22, 0, 0], ['F150', 2, 1, 1], ['F150', 22, -1, 1], ['FMAX', 70, 0, 0]], '207 right-hand without M3');
  assert.deepStrictEqual(hole(207, {Q239: -1.25}, 'M3'), [['FMAX', 22, 1, 0], ['F150', 2, -1, -1], ['F150', 22, 1, -1], ['FMAX', 70, 1, 0]], '207 left-hand');
  // Without M3/M4 before the cycle the spindle stands still after it (p. 136); with M3 it runs.
  assert.strictEqual(after(ok(start('') + def(207) + CALL + '\n' + END, '207 no M3')).spindleOn, false, '207: spindle off after');
  const on = after(ok(start('M3') + def(207) + CALL + '\n' + END, '207 M3'));
  assert.deepStrictEqual([on.spindleOn, on.spindleDir], [true, 1], '207: M3 again after');
  // 207 is 209 without chip breaking: the same segments.
  const strip = r => r.of(CALL).map(s => [s.rapid, s.feed, s.to.z, s.spindleOn, s.spindleDir, s.spindleS, s.threadHand, s.safeRetract, s.cycleEvent || '']);
  assert.deepStrictEqual(strip(ok(start() + def(207) + CALL, '207')), strip(ok(start() + def(209) + CALL, '209')), '207 = 209 with Q257 = 0');
  assert.deepStrictEqual(hole(207, {Q201: 0}), [], '207 Q201 = 0 cuts nothing');
  // The tool-table PITCH and S of the TOOL CALL are checked as in 209: errors, no path.
  {
    const r = run(start() + def(207, {Q239: 1.5}) + CALL);
    assert.ok(messages(r.resultProblems, 'err').some(m => /^CYCL 207: Q239 pitch \(1\.5 mm\) does not match tool T7 — tool-table PITCH \(1\.25 mm\) — no tapping path generated$/.test(m)), JSON.stringify(r.resultProblems));
    assert.ok(r.sub.every(s => !s.threadHand && (s.rapid || s.to.z >= 20)), '207 mismatch: nothing is cut');
    ok(start('M3', 4) + def(207, {Q239: 1.5}) + CALL, '207 with a tool without PITCH');
  }
  {
    // The validator checks S at CYCL CALL (as for 209), the parser at every call.
    const v = run('TOOL CALL 7 Z F200\nL X+10 Y-5 Z+90 R0 FMAX M3\n' + def(207) + 'CYCL CALL');
    assert.ok(messages(v.checks, 'err').includes('CYCL 207 requires a positive S on the current TOOL CALL'), JSON.stringify(v.checks));
    const r = run('TOOL CALL 7 Z F200\nL X+0 Y+0 Z+90 R0 FMAX M3\n' + def(207) + CALL);
    assert.ok(messages(r.resultProblems, 'err').includes('CYCL 207: current TOOL CALL has no positive spindle speed S — no tapping path generated'));
    assert.ok(r.sub.every(s => !s.threadHand), '207 without S: no tapping path');
  }
}

// ------------------------------------------------ validator and parser errors
{
  const errs = [
    [206, {Q206: 0}, /CYCL 206: Q206 must be greater than 0/], [206, {Q211: 3601}, /CYCL 206: Q211 must be within 0\.\.\.3600/],
    [206, {Q211: undefined}, /CYCL 206: missing required parameter Q211/], [206, {Q200: -1}, /Q200 safety clearance must be >= 0/],
    [206, {Q201: 5}, /Q201 depth must be negative/], [206, {Q239: 1.25}, /CYCL 206: Q239 is not supported by this simulated cycle/],
    [206, {Q206: 'FMAX'}, /FMAX is not supported as a cycle Q value/],
    [207, {Q239: 0}, /CYCL 207: Q239 thread pitch must not be 0/], [207, {Q239: 100}, /CYCL 207: Q239 must be within -99\.9999\.\.\.99\.9999/],
    [207, {Q239: undefined}, /CYCL 207: missing required parameter Q239/], [207, {Q211: 0}, /CYCL 207: Q211 is not supported by this simulated cycle/],
    [207, {Q257: 4}, /CYCL 207: Q257 is not supported by this simulated cycle/], [207, {Q201: 5}, /Q201 depth must be negative/],
    [207, {Q239: 'FAUTO'}, /Q239: AUTO is not supported/], [207, {Q239: 'FMAX'}, /FMAX is not supported as a cycle Q value/]];
  for(const [num, changes, pattern] of errs){
    const r = run(start() + def(num, changes) + CALL), block = `CYCL DEF ${num} ;TEST`;
    const line = r.lines.findIndex(l => l.trim() === block);
    const all = [...new Set(r.checks.concat(r.resultProblems).filter(p => p.sev === 'err').map(p => `${p.line}|${p.msg}`))];
    const hits = all.filter(text => pattern.test(text));
    assert.ok(hits.length, `${num} ${JSON.stringify(changes)}: ${JSON.stringify(all)}`);
    // Range and parameter errors stand once, at the CYCL DEF block (the depth sign
    // and Q200 are reported at the definition and at the call, as before M9).
    if(/CYCL 20[67]: Q2|missing|not supported by this/.test(pattern.source))
      assert.deepStrictEqual(hits.map(text => parseInt(text, 10)), [line], `${num} ${JSON.stringify(changes)}: once at the CYCL DEF block`);
    if(!/not supported by this/.test(pattern.source))
      assert.ok(r.sub.every(s => s.rapid || s.to.z >= 20), `${num} ${JSON.stringify(changes)}: nothing is cut`);
  }
  // Q206 of 206 accepts FAUTO (and the official spelling AUTO).
  ok(start('M3', 7, 160) + def(206, {Q206: 'AUTO'}) + CALL, '206 AUTO');
}

// ------------------------------------------------ transformations (Cycles 7, 10, 8) and pattern 221
{
  const xy = r => { const s = r.of(CALL).find(seg => !seg.rapid); return [+s.to.x.toFixed(6), +s.to.y.toFixed(6)]; };
  for(const num of [206, 207]){
    const plain = steps(ok(start() + def(num) + CALL, `${num} plain`));
    for(const [name, block, expected] of [['shift', 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+20\nCYCL DEF 7.2 Y+5\n', [30, 0]],
      ['rotation', 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n', [5, 10]],
      ['mirror', 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n', [-10, -5]]]){
      const r = ok(start() + block + def(num) + CALL, `${num} under ${name}`);
      assert.deepStrictEqual(xy(r), expected, `${num} ${name}: place of the hole`);
      // The spindle is not mirrored: the thread keeps its hand.
      assert.deepStrictEqual(steps(r), plain, `${num} ${name}: the same run in Z, spindle and thread hand`);
    }
    const r = ok(start() + def(num, {Q201: -8}) + def(221), `${num} under 221`);
    const cuts = r.sub.filter(s => !s.rapid && s.to.z < s.from.z);
    assert.deepStrictEqual([...new Set(cuts.map(s => `${s.to.x.toFixed(3)} ${s.to.y.toFixed(3)}`))],
      ['-20.000 -10.000', '0.000 -10.000', '20.000 -10.000', '20.000 5.000', '0.000 5.000', '-20.000 5.000'], `${num}: points`);
    assert.ok(cuts.every(s => s.from.z <= 18 + 1e-9 && Math.abs(s.to.z - 7) < 1e-9 && s.threadHand === 1), `${num}: Q203 and Q200 of the pattern`);
    assert.ok(r.sub.some(s => Math.abs(s.to.z - 55) < 1e-9), `${num}: Q204 of the pattern`);
  }
}

// ------------------------------------------------ tables, help, German names and the Q popup
{
  const tables = {window: {}};
  vm.createContext(tables);
  vm.runInContext(read('core/data-tables.js'), tables);
  const engine = H.makeContext(), specs = engine.CYCLE_Q_PARAMS, app = read('web/app.js'), help = read('core/help-popups.js');
  for(const num of [206, 207]){
    const cycle = tables.CYCLES.find(c => c.num === num);
    assert.deepStrictEqual(Array.from(cycle.params, p => p.q), Array.from(specs[num].required), `${num}: the table has the parameters in the order of the manual`);
    const text = `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    ok(start() + text + CALL, `${num} with the defaults of the picker`);
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`), `the help window lists ${num}`);
    assert.ok(engine.SUPPORTED_CYCLES.split(', ').includes(String(num)), `${num} is supported`);
  }
  // The manual's example blocks are the picker defaults; 207 takes the pitch of T7 (M8x1.25).
  const defaults = num => Object.fromEntries(tables.CYCLES.find(c => c.num === num).params.map(p => [p.q, parseFloat(p.def)]));
  assert.deepStrictEqual(defaults(206), Object.assign({}, P206, {Q203: 0}), '206 defaults');
  assert.deepStrictEqual(defaults(207), Object.assign({}, P207, {Q203: 0}), '207 defaults');
  const de = read('web/i18n-cycles-de.js');
  assert.ok(/206: 'Gewindebohren',/.test(de) && /207: 'Gewindebohren ohne Ausgleichsfutter',/.test(de), 'German names');
  assert.deepStrictEqual(['Q206', 'Q211'].map(q => engine.cycleAutoFeedParameter(206, q)), [true, false], '206 FAUTO');
  assert.deepStrictEqual(['Q239', 'Q206'].map(q => engine.cycleAutoFeedParameter(207, q)), [false, false], '207 has no feed');
  assert.deepStrictEqual([206, 207].map(n => engine.cycleRapidParameter(n, 'Q206')), [false, false], 'no FMAX in 206 and 207');
  assert.deepStrictEqual([206, 207, 209, 200].map(engine.rigidTapping), [false, true, true, false], 'synchronized tapping');
}

// ------------------------------------------------ the thread on the voxel model
// Plays the program and returns the stock and the pinned warnings.
function play(label, body, expected = []){
  const code = H.program(body), c = S.context(code);
  assert.deepStrictEqual(messages(c.validateProgram(code), 'err'), [], `${label}: validator`);
  c.prog = c.parseProgram(code); c.sub = c.prog.sub;
  assert.deepStrictEqual(messages(c.prog.problems, 'err'), [], `${label}: parser`);
  const warnings = [];
  c.latchSimWarning = text => warnings.push(text);
  c.vxInit(c.prog);
  for(let ticks = 0; c.mode !== 'done' && ticks < 20000; ticks++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
  assert.strictEqual(c.mode, 'done', `${label}: runs to the end`);
  assert.deepStrictEqual(c.hits, [], `${label}: no rapid move through material`);
  assert.strictEqual(warnings.length, expected.length, `${label}: ${JSON.stringify(warnings)}`);
  expected.forEach((re, i) => assert.match(warnings[i], re, label));
  return c.VX;
}
// Compares the stock with a rotationally symmetric hole around (10, -5).
function compare(v, radius){
  const cell = Math.max(v.dx, v.dy, v.dz), wrong = {left: 0, gouged: 0};
  for(let iz = 0; iz < v.nz; iz++) for(let iy = 0; iy < v.ny; iy++) for(let ix = 0; ix < v.nx; ix++){
    const x = v.ox + ix * v.dx, y = v.oy + iy * v.dy, z = v.oz + iz * v.dz;
    if(z > 20 - v.dz || z < v.oz + v.dz || Math.hypot(x - 10, y + 5) > 9) continue;
    const r = Math.hypot(x - 10, y + 5), full = v.grid[(iz * v.ny + iy) * v.nx + ix];
    if(full && r < radius(z) - cell) wrong.left++;
    if(!full && r > radius(z) + cell) wrong.gouged++;
  }
  return wrong;
}
// A pilot hole D6.8 (T4, 118 deg) to Z+1, then the tap R4 to Z+5.
const PILOT = 'TOOL CALL 4 Z S2000 F200\nL X+10 Y-5 Z+90 R0 FMAX M3\nL Z+22 FMAX\nL Z+1 F200\nL Z+90 FMAX\n';
const drilled = z => z < 1 ? 0 : Math.min(3.4, (z - 1) * Math.tan(59 * Math.PI / 180));
const tapped = z => z >= 5 ? 4 : drilled(z);
for(const num of [206, 207]){
  const v = play(`${num} in a pilot hole`, PILOT + start() + def(num, {Q201: -15}) + CALL);
  assert.deepStrictEqual(compare(v, tapped), {left: 0, gouged: 0}, `${num}: shape`);
  // The probe itself must see a thread 1 mm too wide or too narrow (the cell is
  // 0.67 mm, the tap only 0.6 mm wider than the pilot hole: its depth is checked
  // on the segments above).
  assert.ok(compare(v, z => z >= 5 ? 5 : drilled(z)).left > 20, `${num}: probe wider`);
  assert.ok(compare(v, z => z >= 5 ? 3 : drilled(z)).gouged > 20, `${num}: probe narrower`);
  // Without the pilot hole the M1 check sees the tap cutting solid stock.
  play(`${num} in solid stock`, start() + def(num, {Q201: -15}) + CALL, [/^⚠ TAPPING SOLID STOCK — hole at X10\.0 Y-5\.0 is not pre-drilled to Z5\.0$/]);
}
// 206 with a stopped spindle: no cutting, the stopped-spindle feed warning of rule 15.
{
  const code = H.program(PILOT + start('') + def(206, {Q201: -15}) + CALL), c = S.context(code);
  c.prog = c.parseProgram(code); c.sub = c.prog.sub;
  const warnings = [];
  c.latchSimWarning = text => warnings.push(text);
  c.vxInit(c.prog);
  for(let ticks = 0; c.mode !== 'done' && ticks < 20000; ticks++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
  assert.strictEqual(c.mode, 'done', '206 without M3 runs to the end');
  // rapidCollision reports a feed with the spindle stopped; Run pins it as a warning.
  assert.ok(c.hits.length && c.hits.every(h => !h.rapid && !h.spindleOn), `206 without M3 warns: ${JSON.stringify(c.hits)}`);
  assert.deepStrictEqual(compare(c.VX, drilled), {left: 0, gouged: 0}, '206 without M3 cuts nothing');
}

console.log('M9 tapping cycle tests passed');
