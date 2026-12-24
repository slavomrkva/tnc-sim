// Drilling cycles (milestone M8): Cycles 203 UNIVERSAL DRILLING, 205 UNIVERSAL
// PECKING and 240 CENTERING in the parser, the validator, the cycle tables, the
// Q popup and on the voxel model.
// Page numbers: 1303406-23 (Programming of Machining Cycles).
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
const without = (source, ...keys) => Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));

// The example blocks of the manual (pp. 93, 103, 125) on a surface at Z+20.
const P203 = {Q200: 2, Q201: -20, Q206: 150, Q202: 5, Q210: 0, Q203: 20, Q204: 50, Q212: 0, Q213: 0, Q205: 0,
  Q211: 0, Q208: 99999, Q256: 0.2, Q395: 0};
const P205 = {Q200: 2, Q201: -20, Q206: 150, Q202: 5, Q203: 20, Q204: 50, Q212: 0, Q205: 0, Q258: 0.2, Q259: 0.2,
  Q257: 0, Q256: 0.2, Q211: 0, Q379: 0, Q253: 750, Q208: 99999, Q395: 0, Q373: 0};
const P240 = {Q200: 2, Q343: 1, Q201: -2, Q344: -10, Q206: 150, Q211: 0, Q203: 20, Q204: 50, Q342: 0, Q253: 500};
const P221 = {Q225: -20, Q226: -10, Q237: 20, Q238: 15, Q242: 3, Q243: 2, Q224: 0, Q200: 3, Q203: 15, Q204: 40, Q301: 1};
const BASE = {203: P203, 205: P205, 240: P240, 221: P221};
const def = (num, changes = {}) => `CYCL DEF ${num} ;TEST\n` + Object.entries(Object.assign({}, BASE[num], changes))
  .filter(([, value]) => value !== undefined)
  .map(([q, value]) => `  ${q}=${typeof value === 'number' && value >= 0 ? '+' : ''}${value} ;TEXT`).join('\n') + '\n';
const start = (tool = 4) => `TOOL CALL ${tool} Z S1000 F200\nL X+0 Y+0 Z+90 R0 FMAX M3\n`;
const CALL = 'L X+10 Y-5 R0 FMAX M99';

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
// A program that must give exactly these parser warnings and nothing else.
function ok(body, msg, warnings = []){
  const r = run(body);
  assert.deepStrictEqual(r.checks.map(p => p.msg), [], `${msg}: validator`);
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
// The cycle run of one call as steps: [kind, z] with kind F<feed>, FMAX or a dwell.
function steps(body, msg, warnings){
  const segments = ok(body, msg, warnings).of(CALL);
  const out = [];
  segments.forEach(s => {
    if(s.cycleEvent) { out.push(['dwell', s.dwellSeconds, s.cyclePhase]); return; }
    if(Math.abs(s.to.z - s.from.z) < 1e-9) return; // the move to the hole
    out.push([s.rapid ? 'FMAX' : 'F' + s.feed, +s.to.z.toFixed(6)]);
  });
  return out;
}
const hole = (num, changes, tool) => steps(start(tool) + def(num, changes) + CALL, `${num} ${JSON.stringify(changes)}`);
// Problems merges validator and parser by line and text: the message appears
// once, at this block, and nothing is cut.
function rejects(body, block, pattern, msg){
  const r = run(body), line = r.lines.findIndex(l => l.trim() === block);
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  const all = [...new Set(r.checks.concat(r.resultProblems).filter(p => p.sev === 'err').map(p => `${p.line}|${p.msg}`))];
  assert.deepStrictEqual(all.filter(text => pattern.test(text)).map(text => parseInt(text, 10)), [line], `${msg}: ${JSON.stringify(all)}`);
  assert.ok(r.sub.every(s => s.rapid || s.to.z >= 20), `${msg}: nothing is cut`);
}

// ------------------------------------------------ infeeds with decrement (p. 89)
{
  const infeeds = H.makeContext().drillInfeeds;
  const steps = list => Array.from(list).map((d, i, a) => +(d - (i ? a[i - 1] : 0)).toFixed(6));
  assert.deepStrictEqual(steps(infeeds(20, 5, 1, 3)), [5, 4, 3, 3, 3, 2], 'Q202=5, Q212=1, Q205=3: 5, 4, 3, 3 ...');
  assert.deepStrictEqual(steps(infeeds(20, 5, 0, 3)), [5, 5, 5, 5], 'without decrement');
  assert.deepStrictEqual(steps(infeeds(20, 0, 1, 3)), [20], 'Q202=0: one infeed');
  assert.deepStrictEqual(steps(infeeds(4, 5, 1, 3)), [4], 'Q202 greater than the depth: one infeed');
  assert.deepStrictEqual(steps(infeeds(12, 5, 2, 0)), [5, 3, 1, 1, 1, 1], 'Q205=0: the infeed never becomes 0');
  assert.deepStrictEqual(steps(infeeds(12, 2, 1, 5)), [2, 2, 2, 2, 2, 2], 'Q205 does not make an infeed larger');
}

// ------------------------------------------------ Cycle 203: the four runs (pp. 88-90)
{ // Without chip breaking, without decrement: out at Q208 to Q200, back at FMAX to Q200 above the last depth.
  assert.deepStrictEqual(hole(203, {Q208: 500, Q210: 1.5, Q211: 0.4}), [
    ['FMAX', 22], ['F150', 15], ['F500', 22], ['dwell', 1.5, 'top'], ['FMAX', 17],
    ['F150', 10], ['F500', 22], ['dwell', 1.5, 'top'], ['FMAX', 12],
    ['F150', 5], ['F500', 22], ['dwell', 1.5, 'top'], ['FMAX', 7],
    ['F150', 0], ['dwell', 0.4, 'depth'], ['FMAX', 70]]);
  // Without chip breaking, with decrement.
  assert.deepStrictEqual(hole(203, {Q201: -12, Q212: 1, Q205: 3}), [
    ['FMAX', 22], ['F150', 15], ['FMAX', 22], ['FMAX', 17], ['F150', 11], ['FMAX', 22], ['FMAX', 13], ['F150', 8], ['FMAX', 70]]);
  // With chip breaking (Q213=2), without decrement: back by Q256, after two breaks out to Q200
  // and back at FMAX to Q256 above the last depth.
  assert.deepStrictEqual(hole(203, {Q213: 2, Q256: 0.5, Q208: 400}), [
    ['FMAX', 22], ['F150', 15], ['F400', 15.5], ['F150', 10], ['F400', 10.5], ['F150', 5],
    ['F400', 22], ['FMAX', 5.5], ['F150', 0], ['FMAX', 70]]);
  // With chip breaking and decrement: the example of p. 89 (5, 4, 3, 3 mm), Q208=99999 is FMAX.
  const r = hole(203, {Q201: -15, Q212: 1, Q213: 4, Q205: 3});
  assert.deepStrictEqual(r.filter(s => s[0] === 'F150').map(s => s[1]), [15, 11, 8, 5], 'infeeds 5, 4, 3 and the rest 3');
  assert.deepStrictEqual(r.filter(s => s[0] === 'FMAX').map(s => s[1]), [22, 15.2, 11.2, 8.2, 70], 'chip breaks, then out');
}
{ // Feeds: Q208=0 is Q206, FMAX and FAUTO; FAUTO on Q206 is the feed of the TOOL CALL.
  const feeds = changes => [...new Set(hole(203, Object.assign({Q201: -10}, changes)).filter(s => s[1] > 0).map(s => s[0]))];
  assert.deepStrictEqual(feeds({Q208: 0}), ['FMAX', 'F150']);
  assert.deepStrictEqual(feeds({Q208: 'FMAX'}), ['FMAX', 'F150']);
  assert.deepStrictEqual(feeds({Q208: 'FAUTO', Q206: 'FAUTO'}), ['FMAX', 'F200']);
  assert.deepStrictEqual(feeds({Q208: 19999}), ['FMAX', 'F150', 'F19999'], 'a feed below the rapid stays a feed');
  // Q204 only when it is above Q200 (p. 88); Q395=1 adds the point of the drill (R/tan(59°)).
  assert.deepStrictEqual(hole(203, {Q204: 1}).slice(-1), [['FMAX', 22]]);
  near(hole(203, {Q395: 1, Q202: 0}).find(s => s[0] === 'F150')[1], -3.4 / Math.tan(59 * Math.PI / 180), 'Q395=1');
  // Q=0 (NOTES rule 2): Q200=0, Q202=0 one infeed, Q256=0 a break in place, Q210=0 no dwell.
  assert.deepStrictEqual(hole(203, {Q200: 0, Q202: 0, Q210: 0, Q204: 0}), [['FMAX', 20], ['F150', 0], ['FMAX', 20]]);
  assert.deepStrictEqual(hole(203, {Q201: -10, Q213: 1, Q256: 0}), [['FMAX', 22], ['F150', 15], ['F150', 10], ['FMAX', 70]]);
}

// ------------------------------------------------ Cycle 205 (pp. 98-105)
{ // Chip removal at Q202 to Q200 above Q203, back at Q373 (0 = FMAX) to Q258 above the last depth.
  assert.deepStrictEqual(hole(205, {Q201: -10, Q211: 0.2, Q208: 3000}), [
    ['FMAX', 22], ['F150', 15], ['F3000', 22], ['FMAX', 15.2], ['F150', 10], ['dwell', 0.2, 'depth'], ['F3000', 70]]);
  // p. 99: Q202=10, Q257=4 breaks at 4 and 8, removal at 10, breaks at 14 and 18.
  const r = hole(205, {Q202: 10, Q257: 4, Q256: 0.5, Q208: 'FMAX'});
  assert.deepStrictEqual(r.filter(s => s[0] === 'F150').map(s => s[1]), [16, 12, 10, 6, 2, 0]);
  assert.deepStrictEqual(r.filter(s => s[0] === 'FMAX').map(s => s[1]), [22, 16.5, 12.5, 22, 10.2, 6.5, 2.5, 70]);
  // Q257 greater than Q202: no chip breaking (p. 100).
  assert.deepStrictEqual(hole(205, {Q201: -10, Q257: 6}).filter(s => s[0] === 'F150').map(s => s[1]), [15, 10]);
  // The advanced stop distance goes from Q258 to Q259 over the chip removals (p. 100).
  const stops = hole(205, {Q201: -40, Q202: 10, Q258: 1, Q259: 0.4, Q373: 600}).filter(s => s[0] === 'F600');
  assert.deepStrictEqual(stops.map(s => +(s[1] - [10, 0, -10][stops.indexOf(s)]).toFixed(6)), [1, 0.7, 0.4]);
  // A deepened starting point Q379, reached at Q253; retraction stays above Q203 (p. 100).
  assert.deepStrictEqual(hole(205, {Q201: -12, Q202: 4, Q379: 5, Q253: 'FMAX'}), [
    ['FMAX', 22], ['FMAX', 17], ['F150', 11], ['FMAX', 22], ['FMAX', 11.2], ['F150', 8], ['FMAX', 70]]);
  assert.deepStrictEqual(hole(205, {Q201: -12, Q202: 0, Q379: 5, Q253: 750}).slice(0, 3), [['FMAX', 22], ['F750', 17], ['F150', 8]]);
  // Q253=0 and FAUTO; Q373 and Q395 may be missing (older programs).
  assert.deepStrictEqual(hole(205, {Q201: -12, Q202: 0, Q379: 5, Q253: 0}).slice(1, 2), [['FMAX', 17]]);
  assert.deepStrictEqual(hole(205, {Q201: -12, Q202: 0, Q379: 5, Q253: 'FAUTO'}).slice(1, 2), [['F200', 17]]);
  assert.deepStrictEqual(hole(205, {Q201: -10, Q373: undefined, Q395: undefined}).slice(0, 4), [['FMAX', 22], ['F150', 15], ['FMAX', 22], ['FMAX', 15.2]]);
  // Decrement and Q205 as in Cycle 203; Q208=0 is Q206.
  assert.deepStrictEqual(hole(205, {Q201: -12, Q212: 2, Q205: 4, Q208: 0}).filter(s => s[0] === 'F150').map(s => s[1]),
    [15, 22, 11, 22, 8, 70], 'infeeds 5, 4 (not 3: Q205), the rest 3; out at Q206');
}

// ------------------------------------------------ Cycle 240 (pp. 122-125)
{
  // Q343=0: to the depth Q201, out at FMAX.
  assert.deepStrictEqual(hole(240, {Q343: 0, Q211: 0.3}), [['FMAX', 22], ['F150', 18], ['dwell', 0.3, 'depth'], ['FMAX', 70]]);
  // Q343=1: as deep as the cone is wide Q344 at the surface. T5 90 deg: depth = radius.
  assert.deepStrictEqual(hole(240, {Q344: -6}, 5), [['FMAX', 22], ['F150', 17], ['FMAX', 70]]);
  near(hole(240, {Q344: -6}, 4)[1][1], 20 - 3 / Math.tan(59 * Math.PI / 180), 'T-ANGLE 118');
  // Q342: down at Q253 to Q200 above the point where the cone touches the hole.
  assert.deepStrictEqual(hole(240, {Q344: -8, Q342: 4}, 5), [['FMAX', 22], ['F500', 20], ['F150', 16], ['FMAX', 70]]);
  assert.deepStrictEqual(hole(240, {Q344: -8, Q342: 7, Q200: 0.5, Q253: 0}, 5).slice(1, 3), [['FMAX', 17], ['F150', 16]]);
  // Larger than the tool: a warning, the path stays.
  steps(start(4) + def(240, {Q344: -10}) + CALL, '240 larger than T4', [/centering diameter 10 mm is larger than the cone of T4 \(6\.8 mm\)/]);
  // Q=0: diameter or depth 0 does not run the cycle (p. 123).
  for(const changes of [{Q344: 0}, {Q343: 0, Q201: 0}]){
    const r = run(start(5) + def(240, changes) + CALL);
    assert.ok(r.of(CALL).every(s => s.rapid && s.to.z >= 20), `240 ${JSON.stringify(changes)} does not cut`);
    assert.deepStrictEqual(messages(r.checks, 'warn').filter(m => /= 0: cycle will not execute/.test(m)).length, 1);
  }
}

// ------------------------------------------------ validator and parser errors
{
  const errs = [
    [203, {Q213: 1.5}, /Q213 must be a whole number within 0\.\.\.99999/], [203, {Q395: 2}, /Q395 must be 0 or 1/],
    [203, {Q206: 0}, /Q206 must be greater than 0/], [203, {Q210: 3601}, /Q210 must be within 0\.\.\.3600/],
    [203, {Q256: -1}, /Q256 must be within 0/], [203, {Q212: undefined}, /missing required parameter Q212/],
    [205, {Q379: 20}, /Q379 must lie above the depth Q201/], [205, {Q259: -0.1}, /Q259 must be within 0/],
    [205, {Q253: -5}, /Q253 must be within 0/], [205, {Q258: undefined}, /missing required parameter Q258/],
    [240, {Q343: 2}, /Q343 must be 0 or 1/], [240, {Q342: -1}, /Q342 must be within 0/],
    [240, {Q211: -1}, /Q211 must be within 0\.\.\.3600/],
    [203, {Q201: 5}, /Q201 depth must be negative/], [240, {Q344: 6}, /Q344 centering diameter must be negative/],
    [203, {Q206: 'FMAX'}, /FMAX is not supported as a cycle Q value/], [203, {Q212: 'FAUTO'}, /Q212: AUTO is not supported/],
    [240, {Q206: 'FMAX'}, /FMAX is not supported as a cycle Q value/]];
  for(const [num, changes, pattern] of errs){
    const block = `CYCL DEF ${num} ;TEST`, r = run(start(5) + def(num, changes) + CALL);
    const all = [...new Set(r.checks.concat(r.resultProblems).filter(p => p.sev === 'err').map(p => p.msg))];
    assert.ok(all.some(m => pattern.test(m)), `${num} ${JSON.stringify(changes)}: ${JSON.stringify(all)}`);
    // An unknown parameter is a validator error only (as in M7); it blocks Run.
    if(!/not supported by this/.test(pattern.source))
      assert.ok(r.sub.every(s => s.rapid || s.to.z >= 20), `${num} ${JSON.stringify(changes)}: nothing is cut`);
    if(!/Q20[16] |FMAX|AUTO|Q344 centering|not supported by this/.test(pattern.source)) rejects(start(5) + def(num, changes) + CALL, block, pattern, `${num} ${JSON.stringify(changes)}`);
  }
  // A2-2: behind the last parameter another Q is an assignment; a cycle number gets a warning.
  assert.ok(messages(run(start(5) + def(203, {Q379: 1}) + CALL).checks, 'warn').some(m => /Q379 is no parameter of this cycle/.test(m)), '203 Q379');
  { // A rejected FMAX is reported once, not again as a feed of 0.
    const r = run(start(5) + def(240, {Q206: 'FMAX'}) + CALL);
    assert.ok(!messages(r.resultProblems, 'err').some(m => /Q206 must be greater than 0/.test(m)), 'no second message');
  }
  // Tool-dependent errors come from the parser at the call.
  for(const [changes, tool, pattern] of [[{Q343: 1}, 1, /CYCL 240: Q343=1 requires a valid tool-table T-ANGLE/],
    [{Q343: 0, Q342: 3}, 1, /CYCL 240: Q342 requires a valid tool-table T-ANGLE/],
    [{Q344: -6, Q342: 6}, 5, /CYCL 240: the roughing diameter Q342 is not smaller than the centering diameter/]]){
    const r = run(start(tool) + def(240, changes) + CALL);
    assert.deepStrictEqual(messages(r.resultProblems, 'err').filter(m => pattern.test(m)).length, 1, `${JSON.stringify(changes)}`);
    assert.ok(r.sub.every(s => s.rapid), 'nothing is cut');
  }
  const r = run(start(1) + def(203, {Q395: 1}) + CALL);
  assert.ok(messages(r.resultProblems, 'err').some(m => /CYCL 203: Q395=1 requires a valid tool-table T-ANGLE/.test(m)));
  // FMAX is allowed exactly where the manual allows it.
  ok(start() + def(205, {Q208: 'FMAX', Q253: 'FMAX', Q373: 'FMAX', Q206: 'FAUTO'}) + CALL, '205 FMAX');
  ok(start(5) + def(240, {Q253: 'FMAX', Q344: -6}) + CALL, '240 FMAX');
  ok(start() + def(203, {Q208: 'AUTO'}) + CALL, '203 AUTO');
}

// ------------------------------------------------ transformations (Cycles 7, 10, 8) and pattern 221
{
  const xy = r => { const s = r.of(CALL).find(seg => !seg.rapid); return [+s.to.x.toFixed(6), +s.to.y.toFixed(6)]; };
  const zs = r => r.of(CALL).filter(s => !s.cycleEvent && Math.abs(s.to.z - s.from.z) > 1e-9).map(s => +s.to.z.toFixed(6));
  const plain = ok(start() + def(205, {Q257: 2}) + CALL, 'plain');
  for(const [name, block, expected] of [['shift', 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+20\nCYCL DEF 7.2 Y+5\n', [30, 0]],
    ['rotation', 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n', [5, 10]],
    ['mirror', 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n', [-10, -5]]]){
    const r = ok(start() + block + def(205, {Q257: 2}) + CALL, `205 under ${name}`);
    assert.deepStrictEqual(xy(r), expected, `${name}: place of the hole`);
    assert.deepStrictEqual(zs(r), zs(plain), `${name}: the same run in Z`);
  }
  for(const num of [203, 205, 240]){
    const body = start(5) + def(num, num === 240 ? {Q344: -6} : {Q201: -8}) + def(221);
    const r = ok(body, `${num} under 221`), cuts = r.sub.filter(s => !s.rapid && s.to.z < s.from.z);
    const holes = [...new Set(cuts.map(s => `${s.to.x.toFixed(3)} ${s.to.y.toFixed(3)}`))];
    assert.deepStrictEqual(holes, ['-20.000 -10.000', '0.000 -10.000', '20.000 -10.000', '20.000 5.000', '0.000 5.000', '-20.000 5.000'], `${num}: points`);
    assert.ok(cuts.every(s => s.from.z <= 18 + 1e-9), `${num}: Q203 and Q200 of the pattern`);
    assert.strictEqual(Math.max(...r.sub.map(s => s.to.z)), 90, `${num}: highest point`);
    assert.ok(r.sub.some(s => Math.abs(s.to.z - 55) < 1e-9), `${num}: Q204 of the pattern`);
  }
}

// ------------------------------------------------ tables, help, tool T9 and the Q popup
{
  const tables = {window: {}};
  vm.createContext(tables);
  vm.runInContext(read('core/data-tables.js'), tables);
  const specs = H.makeContext().CYCLE_Q_PARAMS, app = read('web/app.js'), help = read('core/help-popups.js');
  for(const num of [203, 205, 240]){
    const cycle = tables.CYCLES.find(c => c.num === num);
    assert.deepStrictEqual(Array.from(cycle.params, p => p.q).sort(), Object.keys(specs[num].allowed).sort(), `${num}: the table has all parameters`);
    const text = `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    ok(start(num === 240 ? 5 : 4) + text + CALL, `${num} with the defaults of the picker`,
      num === 240 ? [/centering diameter 10 mm is larger than the cone of T5/] : []);
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`), `the help window lists ${num}`);
  }
  // The manual's example blocks are the picker defaults; Cycle 240 without a pre-drilled hole.
  const defaults = num => Object.fromEntries(tables.CYCLES.find(c => c.num === num).params.map(p => [p.q, parseFloat(p.def)]));
  for(const num of [203, 205]) assert.deepStrictEqual(defaults(num), Object.assign({}, BASE[num], {Q203: 0}), `${num} defaults`);
  assert.deepStrictEqual(defaults(240), Object.assign({}, P240, {Q203: 0, Q342: 0}), '240 defaults');
  const t9 = S.context('').toolLibrary.find(t => t.T === 9);
  assert.deepStrictEqual([t9.TYPE, t9.R, t9.T_ANGLE], ['DRILL', 6, 90], 'T9 is an NC spot drill D12 90 deg');

  const popup = {Q_FAUTO_PARAMS: tables.Q_FAUTO_PARAMS};
  vm.createContext(popup);
  vm.runInContext(read('core/qparam-panel.js'), popup);
  const lines = ['CYCL DEF 203 ;X', '  Q212=+0', '  Q208=+99999', 'L X+0', '  Q1=+5'];
  assert.deepStrictEqual([1, 2, 4].map(i => popup.qPopupCycleNum(lines, i)), [203, 203, 0], 'a Q row after an NC block is no cycle row');
  const engine = H.makeContext();
  assert.deepStrictEqual(['Q206', 'Q208', 'Q212', 'Q213'].map(q => engine.cycleAutoFeedParameter(203, q)), [true, true, false, false]);
  assert.deepStrictEqual(['Q208', 'Q253', 'Q373', 'Q206'].map(q => engine.cycleRapidParameter(205, q)), [true, true, true, false]);
}

// ------------------------------------------------ the hole on the voxel model
// Plays the program and returns the stock as a function of (x, y, z).
function play(label, body){
  const code = H.program(body), c = S.context(code);
  assert.deepStrictEqual(messages(c.validateProgram(code), 'err'), [], `${label}: validator`);
  c.prog = c.parseProgram(code); c.sub = c.prog.sub;
  assert.deepStrictEqual(messages(c.prog.problems, 'err').concat(messages(c.prog.problems, 'warn')), [], `${label}: parser`);
  const warnings = [];
  c.latchSimWarning = text => warnings.push(text);
  c.vxInit(c.prog);
  for(let ticks = 0; c.mode !== 'done' && ticks < 20000; ticks++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
  assert.strictEqual(c.mode, 'done', `${label}: runs to the end`);
  assert.deepStrictEqual(c.hits, [], `${label}: no rapid move through material`);
  assert.deepStrictEqual(warnings, [], `${label}: no warnings`);
  return c.VX;
}
// Compares the stock with a rotationally symmetric hole around (10, -5): radius(z)
// is the radius of the hole at the height z, 0 where there is none.
function compare(v, radius){
  const cell = Math.max(v.dx, v.dy, v.dz), wrong = {left: 0, gouged: 0};
  for(let iz = 0; iz < v.nz; iz++) for(let iy = 0; iy < v.ny; iy++) for(let ix = 0; ix < v.nx; ix++){
    const x = v.ox + ix * v.dx, y = v.oy + iy * v.dy, z = v.oz + iz * v.dz;
    // The outer layers of the grid are no stock.
    if(z > 20 - v.dz || z < v.oz + v.dz || Math.hypot(x - 10, y + 5) > 9) continue;
    const r = Math.hypot(x - 10, y + 5), full = v.grid[(iz * v.ny + iy) * v.nx + ix];
    // Within one cell of the edge a cell may go either way.
    if(full && r < radius(z) - cell) wrong.left++;
    if(!full && r > radius(z) + cell) wrong.gouged++;
  }
  return wrong;
}
const point = (tip, half, cylinderR) => z => z < tip ? 0 : Math.min(cylinderR, (z - tip) * Math.tan(half * Math.PI / 180));
const exact = (label, body, radius) => assert.deepStrictEqual(compare(play(label, body), radius), {left: 0, gouged: 0}, `${label}: shape`);
exact('203 with T4', start(4) + def(203, {Q201: -12, Q212: 1, Q213: 2, Q205: 2, Q203: 20}) + CALL, point(8, 59, 3.4));
exact('205 with T4', start(4) + def(205, {Q201: -12, Q257: 2, Q258: 1, Q259: 0.2}) + CALL, point(8, 59, 3.4));
// p. 125: T9 makes a cone of diameter 10 at the surface.
exact('240 with T9', start(9) + def(240) + CALL, point(15, 45, 6));
exact('240 to a depth', start(9) + def(240, {Q343: 0, Q201: -3}) + CALL, point(17, 45, 6));
// The probe itself must see a chamfer 1 mm too small or too large.
assert.ok(compare(play('probe', start(9) + def(240) + CALL), point(14, 45, 6)).left > 20);
assert.ok(compare(play('probe', start(9) + def(240) + CALL), point(16, 45, 6)).gouged > 20);

console.log('M8 drilling cycle tests passed');
