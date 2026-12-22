// Finishing of the contour pocket (milestone M15): Cycles 23 FLOOR FINISHING and 24
// SIDE FINISHING after Cycles 14, 20 and 22, in the parser, the validator, the cycle
// tables and on the voxel model.
// Page numbers: 1303406-23 (Programming of Machining Cycles, TNC 640, 10/2023).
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
const messages = (list, sev) => Array.from(list).filter(p => !sev || p.sev === sev).map(p => p.msg);
const c = H.makeContext();

// Harness blank X-50..+50, Y-50..+50, Z0..+20; T1: R5, T28: R10, T23: R2.
const mill = (T, R, DR = 0) => ({T, TYPE: 'MILL', R, R2: 0, DR, DR2: 0, DL: 0, RCUTS: 4});
Object.assign(H.TOOLS, {33: mill(33, 5, -0.5), 34: mill(34, 6, 1), 41: mill(41, 15), 43: mill(43, 6)});
const BASE = {
  20: {Q1: -5, Q2: 1, Q3: 0.5, Q4: 0.5, Q5: 20, Q6: 2, Q7: 40, Q8: 0, Q9: 1},
  22: {Q10: -5, Q11: 100, Q12: 300, Q18: 0, Q19: 0, Q208: 99999, Q401: 100, Q404: 0},
  23: {Q11: 100, Q12: 300, Q208: 99999},
  24: {Q9: 1, Q10: 5, Q11: 100, Q12: 300, Q14: 0, Q438: -1},
  221: {Q225: -20, Q226: 0, Q237: 40, Q238: 0, Q242: 2, Q243: 1, Q224: 0, Q200: 2, Q203: 20, Q204: 50, Q301: 1}
};
const def = (num, changes = {}) => {
  const values = Object.assign({}, BASE[num], changes);
  return `CYCL DEF ${num} ;TEST\n` + Object.keys(values).filter(q => values[q] !== undefined).map(q => `  ${q}=${values[q]} ;TEXT`).join('\n') + '\n';
};
const start = (tool = 1, m = 'M3') => `TOOL CALL ${tool} Z S1000 F200\nL X+0 Y+0 Z+90 R0 FMAX ${m}\n`;
const labels = count => `CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL${Array.from({length: count}, (_, i) => i + 1).join(' /')}\n`;
const end = contours => '\nL Z+90 R0 FMAX\nM30\n' + contours.map((body, i) => `LBL ${i + 1}\n${body.join('\n')}\nLBL 0`).join('\n');
const rect = (x0, y0, x1, y1, side = 'RL', ccw = true) => [`L X${x0} Y${y0} ${side}`].concat(
  (ccw ? [[x1, y0], [x1, y1], [x0, y1]] : [[x0, y1], [x1, y1], [x1, y0]]).concat([[x0, y0]]).map(p => `L X${p[0]} Y${p[1]}`));
const circle = (x, y, r, side = 'RL', dr = 'DR+', from = x + r) => [`CC X${x} Y${y}`, `L X${from} Y${y} ${side}`, `C X${from} Y${y} ${dr}`];
const SQUARE = rect(-20, -20, 20, 20), island = (x, y, r, from) => circle(x, y, r, 'RR', 'DR+', from);

function run(body, contours){
  const code = H.program(body + end(contours)), result = H.parse(code);
  result.sub = Array.from(result.sub); result.checks = Array.from(H.validate(code)); result.lines = code.split('\n');
  result.of = text => { const line = result.lines.indexOf(text); assert.ok(line >= 0, text); return result.sub.filter(s => s.srcLine === line); };
  return result;
}
const reported = r => [...new Set(r.checks.concat(r.resultProblems).map(p => `${p.line}|${p.sev}|${p.msg}`))];
// Validator and parser must report exactly these warnings (and no error).
function ok(body, contours, msg, warnings = []){
  const r = run(body, contours), all = reported(r);
  assert.strictEqual(all.length, warnings.length, `${msg}: ${JSON.stringify(all)}`);
  warnings.forEach((w, i) => assert.ok(/\|warn\|/.test(all[i]) && w.test(all[i]), `${msg}: ${all[i]}`));
  // The two diagnostics lists must agree, not only their union.
  const only = list => [...new Set(Array.from(list).filter(p => /^CYCL 2[34]: /.test(p.msg)).map(p => p.msg))];
  assert.deepStrictEqual(only(r.checks), only(r.resultProblems), `${msg}: validator and parser`);
  r.sub.forEach((s, i) => { if(i) for(const k of 'xyz') near(s.from[k], r.sub[i - 1].to[k], `${msg}: continuous`); });
  return r;
}
// Exactly one error, at the row with this text; the call FINISH cuts nothing.
function rejects(body, contours, block, pattern, msg){
  const r = run(body, contours), line = r.lines.findIndex(l => l.trim() === block), all = reported(r).filter(text => /\|err\|/.test(text));
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  assert.deepStrictEqual(all.map(text => [parseInt(text, 10), pattern.test(text)]), [[line, true]], `${msg}: ${JSON.stringify(all)}`);
  if(r.lines.includes(FINISH)) assert.strictEqual(r.of(FINISH).length, 0, `${msg}: nothing is cut`);
}
const CALL = 'CYCL CALL', FINISH = 'CYCL CALL M8';
const setup = (data = {}, contours = [SQUARE], tool = 1, m = 'M3') => start(tool, m) + labels(contours.length) + def(20, data);
const floor = (changes = {}, data = {}, contours = [SQUARE], tool = 1, warnings = [], m = 'M3') =>
  ok(setup(data, contours, tool, m) + def(23, changes) + FINISH, contours, JSON.stringify([23, changes, data]), warnings).of(FINISH);
const side = (changes = {}, data = {}, contours = [SQUARE], tool = 1, warnings = [], m = 'M3', before = '') =>
  ok(start(tool, m) + before + labels(contours.length) + def(20, data) + def(24, changes) + FINISH, contours, JSON.stringify([24, changes, data]), warnings).of(FINISH);
const brief = segments => segments.map(s => [+s.to.x.toFixed(4), +s.to.y.toFixed(4), +s.to.z.toFixed(4), s.rapid ? 'R' : s.feed]);
const flat = segments => segments.filter(s => !s.rapid && Math.abs(s.from.z - s.to.z) < 1e-9);
const levels = segments => [...new Set(flat(segments).map(s => +s.to.z.toFixed(6)))];
const box = segments => { const l = flat(segments), all = l.map(s => s.to).concat(l.map(s => s.from)); return [Math.min(...all.map(p => p.x)), Math.min(...all.map(p => p.y)), Math.max(...all.map(p => p.x)), Math.max(...all.map(p => p.y))].map(v => +v.toFixed(3)); };
const swept = segments => segments.reduce((a, s) => a + s.from.x * s.to.y - s.to.x * s.from.y, 0);
const angleOf = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b))))) * 180 / Math.PI;
const way = s => [s.to.x - s.from.x, s.to.y - s.from.y, s.to.z - s.from.z];
const toLine = (ax, ay, bx, by, x, y) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };

// ------------------------------------------------------------ Cycle 23 (pp. 297-299)
const lap = (r, z, f = 300) => [[0, -r, z, f], [r, -r, z, f], [r, r, z, f], [-r, r, z, f], [-r, -r, z, f], [0, -r, z, f]];
{
  const all = floor({}, {Q1: -10}), moves = brief(all), arc = all.filter(s => !s.rapid && s.feed === 100).slice(1);
  // At the height of the call (above Q7), set-up clearance, then with Q11 to the start of the arc.
  assert.deepStrictEqual(moves.slice(0, 3), [[0, 5, 90, 'R'], [0, 5, 22, 'R'], [0, 5, 15, 100]]);
  // A quarter circle R5 in a vertical plane.
  assert.ok(arc.length >= 8);
  arc.forEach(s => { near(s.to.x, 0, 'in one plane'); near(Math.hypot(s.to.y, s.to.z - 15), 5, 'arc radius = tool radius'); });
  assert.ok(angleOf(way(arc[0]), [0, 0, -1]) < 5 && angleOf(way(arc[arc.length - 1]), [0, -1, 0]) < 5, 'from vertical to tangential to the floor and to the first move');
  // Then the laps of Cycle 22 at the full depth; the side allowance stays.
  assert.deepStrictEqual(moves.slice(3 + arc.length), lap(4.5, 10).concat(lap(9.5, 10), lap(14.5, 10), [[0, -14.5, 22, 'R'], [0, -14.5, 40, 'R']]));
}
assert.deepStrictEqual(levels(floor({}, {Q1: -12, Q4: 3})), [8], 'one pass at Q1, without Q4');
assert.deepStrictEqual(levels(floor({}, {Q1: -12, Q4: 0})), [8]);
assert.deepStrictEqual(levels(floor({}, {Q1: 0, Q4: 0})), [20], 'DEPTH = 0: at the surface (p. 287)');
assert.deepStrictEqual(box(floor({}, {Q3: 1.5})), [-13.5, -13.5, 13.5, 13.5]);
{ // Not higher than the set-up clearance: a shorter arc, still tangential to the floor.
  const shallow = floor({}, {Q1: -1, Q6: 1}).filter(s => !s.rapid && s.feed === 100);
  near(shallow[0].from.z, 21, 'from Q6'); near(shallow[0].from.y, Math.sqrt(25 - 9), 'arc of 2 mm height');
  assert.ok(angleOf(way(shallow[shallow.length - 1]), [0, -1, 0]) < 6);
  assert.strictEqual(floor({}, {Q1: 0, Q4: 0, Q6: 0}).filter(s => s.feed === 100).length, 0, 'no height, no arc');
}
{ // No room for the arc: straight down (p. 297). In a slot the arc lies along it.
  const down = brief(floor({}, {}, [circle(0, 0, 7)]));
  assert.deepStrictEqual(down.slice(0, 2).map(m => m.slice(2)), [[22, 'R'], [15, 100]]);
  const slot = floor({}, {}, [rect(-6, -30, 6, 30)]).filter(s => !s.rapid && s.feed === 100);
  assert.ok(slot.length > 5); slot.forEach(s => assert.ok(Math.abs(s.to.x) <= 0.5 + 1e-6 && Math.abs(s.to.y) <= 24.5));
}
{ // Feeds, direction Q9 of Cycle 20, overlap, Q8.
  const back = Q208 => brief(floor({Q208})).slice(-2)[0];
  assert.deepStrictEqual(back(0), [0, -14.5, 22, 300]); assert.deepStrictEqual(back(800), [0, -14.5, 22, 800]);
  for(const value of ['FMAX', undefined]) assert.deepStrictEqual(back(value), [0, -14.5, 22, 'R']);
  assert.ok(floor({Q11: 'FAUTO', Q12: 'FAUTO', Q208: 'FAUTO'}).every(s => s.rapid || s.feed === 200));
  const direction = (data, m) => Math.sign(swept(flat(floor({}, data, [SQUARE], 1, [], m)).slice(-5)));
  assert.deepStrictEqual([direction({}), direction({Q9: -1}), direction({}, 'M4')], [1, -1, -1]);
  floor({}, {Q2: 1.9}, [SQUARE], 1, [/CYCL 23: .*Q2 = 1\.9 leaves material/]);
  assert.ok(!flat(floor({}, {Q8: 3})).some(s => s.to.x > 14.4 && s.to.y > 14.4), 'the corner that Cycle 22 left with Q8 stays');
}
{ // Every separate pocket gets its own approach; between them at the clearance height.
  const both = floor({}, {}, [rect(-40, -20, -5, 20), rect(5, -20, 40, 20)]);
  assert.strictEqual(both.filter(s => s.rapid && s.from.z > 39 && s.to.z === 22).length, 2);
  assert.ok(both.filter(s => s.rapid && Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y) > 1e-6).every(s => s.to.z >= 40));
}

// ------------------------------------------------------------ Cycle 24 (pp. 300-303)
{
  const all = side({}, {Q1: -10}), moves = brief(all);
  // R + Q3 - Q14 = 5.5 is the radius of the arcs: the tool plunges beside the allowance.
  assert.deepStrictEqual(moves.slice(0, 3), [[-5.5, -9.5, 90, 'R'], [-5.5, -9.5, 22, 'R'], [-5.5, -9.5, 15.08, 100]], 'helix starts Q6 / 25 above');
  const contour = z => [[15, -15, z, 300], [15, 15, z, 300], [-15, 15, z, 300], [-15, -15, z, 300], [0, -15, z, 300]];
  for(const z of [15, 10]){
    const at = moves.findIndex(m => m[2] === z), arc = all.filter(s => !s.rapid && s.feed === 300 && s.to.z >= z - 1e-9 && s.to.z < z + 0.0801 && s.from.z < z + 0.0801 && s.to.y > -15 + 1e-9 && s.to.y < -9.4 && Math.abs(s.to.x) < 5.51 && Math.abs(s.from.x - s.to.x) < 5);
    assert.deepStrictEqual(moves.slice(at, at + 6), [[0, -15, z, 300]].concat(contour(z)), `contour at ${z}`);
    assert.ok(arc.length > 15); arc.forEach(s => near(Math.hypot(s.to.x, s.to.y + 9.5), 5.5, 'arc'));
    const first = all[at], last = all[at + 6];
    assert.ok(angleOf(way(first), [1, 0, 0]) < 5 && angleOf(way(last), [1, 0, 0]) < 5, 'tangential approach and departure');
  }
  assert.deepStrictEqual(moves.slice(-2), [[5.5, -9.5, 10.08, 300], [5.5, -9.5, 40, 'R']]);
  // Between the infeeds inside the pocket, without a retraction.
  const again = moves.findIndex(m => m[2] === 10.08);
  assert.deepStrictEqual(moves.slice(again - 1, again + 1), [[-5.5, -9.5, 15.08, 300], [-5.5, -9.5, 10.08, 100]]);
}
assert.deepStrictEqual(levels(side({}, {Q1: -12})).filter(z => z % 1 === 0), [15, 10, 8]);
assert.deepStrictEqual(levels(side({Q10: 0}, {Q1: -12, Q4: 3})).filter(z => z % 1 === 0), [8], 'Q10 = 0: one infeed, down to Q1');
assert.deepStrictEqual(brief(side({Q10: -5})), brief(side()), 'the sign of Q10 has no effect');
assert.deepStrictEqual(brief(side({Q438: undefined})), brief(side()));
near(side({}, {Q1: -5.02}).filter(s => s.feed === 100)[1].to.z, 15, 'the helix is not higher than the last infeed: 0.02', 1e-6);
assert.deepStrictEqual(levels(side({}, {Q1: 0})), [20], 'DEPTH = 0');
assert.deepStrictEqual(box(side({Q14: 0.2})), [-14.8, -14.8, 14.8, 14.8], 'the allowance Q14 stays');
assert.deepStrictEqual(box(side({}, {Q3: 1}, [SQUARE], 33)), [-15.5, -15.5, 15.5, 15.5], 'DR of the tool table');
assert.ok(side({Q11: 'FAUTO', Q12: 'FAUTO'}).every(s => s.rapid || s.feed === 200));
{ // Climb for pocket and island with +1; its own Q9, not that of Cycle 20.
  const RING = [SQUARE, island(0, 0, 3)];
  const turns = (changes, data, m, before) => { const l = flat(side(changes, data, RING, 1, [], m, before)), radius = p => Math.hypot(p.x, p.y);
    return [Math.sign(swept(l.filter(s => Math.max(radius(s.to), radius(s.from)) > 15.1))), Math.sign(swept(l.filter(s => Math.abs(radius(s.to) - 8) < 1e-3 && Math.abs(radius(s.from) - 8) < 1e-3)))]; };
  assert.deepStrictEqual(turns({}, {Q9: -1}), [1, -1]); assert.deepStrictEqual(turns({Q9: -1}, {}), [-1, 1]);
  assert.deepStrictEqual(turns({}, {}, 'M4'), [-1, 1]); assert.deepStrictEqual(turns({}, {}, 'M3', 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n'), [1, -1], 'climb stays climb');
  // Each contour is finished to the full depth before the next one.
  const deep = side({}, {Q1: -10}, RING); assert.strictEqual(deep.filter(s => s.rapid && s.to.z === 40 && s.from.z < 20).length, 2);
  // Up-cut: also the arcs run the other way.
  const up = side({Q9: -1}), first = up.find(s => s.to.z === 15); assert.ok(angleOf(way(first), [-1, 0, 0]) < 5);
}
{ // Q8 rounds the path (p. 281).
  const rounded = flat(side({}, {Q8: 3})).filter(s => s.to.x > 12.01 && s.to.y > 12.01);
  assert.ok(rounded.length > 3 && rounded.every(s => Math.abs(Math.hypot(s.to.x - 12, s.to.y - 12) - 3) < 1e-3));
}
{ // Little room: the largest arc that fits; none in a slot as wide as the tool.
  const hole = side({}, {}, [circle(0, 0, 7)]);
  hole.forEach(s => assert.ok(Math.hypot(s.to.x, s.to.y) < 2.001, 'stays in the hole'));
  assert.ok(hole.some(s => s.to.z > 15 && s.to.z < 15.08 && !s.rapid));
  const slot = side({}, {}, [rect(-30, -5, 30, 5)], 1, [/too large for a part/]); assert.ok(slot.every(s => Math.abs(s.to.y) < 1e-3)); assert.deepStrictEqual(levels(slot), [15]);
}
{ // The rough-out tool Q438: with a larger one the approach avoids its corners.
  const big = side({Q438: 28}, {}, [rect(-20, -20, 20, 20)]), down = big.find(s => s.feed === 100).to;
  assert.ok(Math.abs(down.x) <= 9.5 + 1e-6 && Math.abs(down.y) <= 9.51, 'T28 has been there');
  // Not in the long channel that T41 (R15) could not enter, although T1 has room there.
  const channel = [['L X-45 Y-20 RL', 'L X-5', 'L Y-12', 'L X+45', 'L Y+12', 'L X-5', 'L Y+20', 'L X-45', 'L Y-20']];
  assert.ok(side({}, {}, channel).find(s => s.feed === 100).to.x > 0, 'after T1 on the longest side');
  assert.ok(side({Q438: 41}, {}, channel).find(s => s.feed === 100).to.x < -15, 'after T41 in the wide part');
  // -1 = the tool of the last Cycle 22: with T28 no allowance is needed.
  const change = (Q438, data) => setup(data, [SQUARE], 28) + def(22) + CALL + '\n' + start(1) + def(24, {Q438}) + FINISH;
  assert.deepStrictEqual(box(ok(change(-1, {Q3: 0}), [SQUARE], 'last Cycle 22').of(FINISH)), [-15, -15, 15, 15]);
  assert.deepStrictEqual(brief(ok(change(28, {Q3: 0}), [SQUARE], 'Q438').of(FINISH)), brief(ok(change(-1, {Q3: 0}), [SQUARE], 'the same').of(FINISH)));
  const large = /tool radius too large: .*\(5 mm\) must be smaller .*/;
  rejects(change(1, {Q3: 0}), [SQUARE], FINISH, large, 'Q438 = 1');
  rejects(change(0, {Q3: 0}), [SQUARE], FINISH, large, 'Q438 = 0');
  // A Cycle 22 without a path (Q18 not larger) is not the last roughing.
  rejects(setup({Q3: 0}) + def(22) + CALL + '\n' + start(28) + def(22, {Q18: 1}) + CALL + ' M3\n' + start(1) + def(24) + FINISH, [SQUARE], FINISH, /T1 of the last Cycle 22/, 'without a path');
}
{ // Contour milling: only an island, not roughed (p. 301).
  const around = side({Q438: 0}, {Q3: 6}, [rect(-20, -10, 20, 10, 'RR')]);
  assert.deepStrictEqual(levels(around).filter(z => z === 15), [15]);
  flat(around).forEach(s => assert.ok(Math.hypot(Math.max(0, Math.abs(s.to.x) - 20), Math.max(0, Math.abs(s.to.y) - 10)) > 4.99));
  assert.ok(swept(flat(around).filter(s => s.to.z === 15)) < 0, 'clockwise is climb');
  const first = around.find(s => s.feed === 100).to; assert.ok(Math.abs(first.y) >= 21 - 1e-6 || Math.abs(first.x) >= 31 - 1e-6, 'plunges outside Q3');
  rejects(setup({Q3: 5}, [SQUARE]) + def(24, {Q438: 0}) + FINISH, [rect(-20, -10, 20, 10, 'RR')], FINISH, /tool radius too large/, 'Q3 = radius');
  for(const num of [22, 23]) rejects(setup() + def(num) + FINISH, [rect(-20, -10, 20, 10, 'RR')], 'L X-20 Y-10 RR', /only islands/, `${num}: only an island`);
}

// ------------------------------------------------------------ calls and transformations
for(const num of [23, 24]){
  const set = labels(1) + def(20) + def(num), single = ok(start() + set + FINISH, [SQUARE], 'plain').of(FINISH);
  const text = 'L X+0 Y+0 R0 FMAX M99'; assert.deepStrictEqual(brief(ok(start() + set + text, [SQUARE], 'M99').of(text).slice(-single.length + 1)), brief(single).slice(1));
  const pos = 'CYCL CALL POS X+0 Y+0 Z-3 FMAX', lower = ok(start() + set + pos, [SQUARE], 'POS').of(pos);
  near(Math.min(...lower.map(s => s.to.z)), 12, 'surface moved'); near(lower[lower.length - 1].to.z, 37, 'Q7 moves too');
  const L = [rect(-10, -10, 25, 10)], r = num === 23 ? 5.5 : 5, moved = before => box(ok(start() + before + set + FINISH, L, before).of(FINISH));
  assert.deepStrictEqual(moved('CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+8\nCYCL DEF 7.2 Y-4\n'), [-2 + r, -14 + r, 33 - r, 6 - r]);
  assert.deepStrictEqual(moved('CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n'), [-10 + r, -10 + r, 10 - r, 25 - r]);
  assert.deepStrictEqual(moved('CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n'), [-25 + r, -10 + r, 10 - r, 10 - r]);
  rejects(start() + set + def(221) + 'L Z+80 R0 FMAX', [SQUARE], 'CYCL DEF 221 ;TEST', new RegExp(`Cycle ${num} (FLOOR|SIDE) FINISHING cannot be combined with CYCL DEF 221`), 'pattern (p. 261)');
  rejects(start() + labels(1) + def(num) + FINISH, [SQUARE], FINISH, new RegExp(`CYCL ${num}: no contour data`), 'no Cycle 20');
  rejects(start() + def(20) + def(num) + FINISH, [['L X-20 Y-20 R0']], FINISH, new RegExp(`CYCL ${num}: no contour `), 'no Cycle 14');
  rejects(setup({}, [SQUARE], 41) + def(num, num === 24 ? {Q438: 41} : {}) + FINISH, [rect(-10, -10, 10, 10)], FINISH, /tool radius too large: the tool .* does not fit/, 'too large');
  const narrow = rect(-20, -20, 20, 20).slice(0, 3).concat(['L X+4', 'L Y+30', 'L X-4', 'L Y+20', 'L X-20', 'L Y-20']);
  (num === 23 ? floor : side)({}, {}, [narrow], 1, [new RegExp(`CYCL ${num}: .* is too large for a part of the contour.* smaller tool$`)]);
  for(const q of Object.keys(BASE[num]).filter(q => !['Q208', 'Q438'].includes(q)))
    rejects(setup() + def(num, {[q]: undefined}) + FINISH, [SQUARE], `CYCL DEF ${num} ;TEST`, new RegExp(`${q}\\b`), `${num} without ${q}`);
}
rejects(setup() + def(24, {Q14: 0.5}) + FINISH, [SQUARE], FINISH, /tool radius too large: .*5\.5 mm.*5\.5 mm/, 'Q14 = Q3');
rejects(setup({Q3: 0}) + def(24) + FINISH, [SQUARE], FINISH, /tool radius too large/, 'no allowance in Cycle 20 (p. 301)');
rejects(setup() + def(24, {Q14: -6}) + FINISH, [SQUARE], FINISH, /must be greater than 0/, 'Q14 removes the tool');
rejects(setup() + def(24, {Q438: 99}) + FINISH, [SQUARE], FINISH, /Q438 = 99 is not in the tool table/, 'Q438');
rejects(setup() + def(24, {Q10: 0.00001}) + FINISH, [SQUARE], FINISH, /exceeds the 100000 segment/, 'too many infeeds');
rejects(setup() + def(24).replace('Q438=-1 ;TEXT', 'Q438=-1 ;TEXT\n  QS438="MILL_D10"') + FINISH, [SQUARE], 'QS438="MILL_D10"', /QS438: a tool name is not supported .* number of the rough-out tool in Q438/, 'QS438');
for(const [q, value] of [['Q11', 0], ['Q12', 0], ['Q208', -1]]) rejects(setup() + def(23, {[q]: value}) + FINISH, [SQUARE], 'CYCL DEF 23 ;TEST', new RegExp(`${q} `), `23 ${q}`);
for(const [q, value] of [['Q9', 0], ['Q11', 0], ['Q12', 0], ['Q438', -2], ['Q438', 1.5]]) rejects(setup() + def(24, {[q]: value}) + FINISH, [SQUARE], 'CYCL DEF 24 ;TEST', new RegExp(`${q} `), `24 ${q}=${value}`);

// ------------------------------------------------------------ tables, help, the manual's example
{
  const tables = {window: {}};
  vm.createContext(tables); vm.runInContext(read('core/data-tables.js'), tables);
  const app = read('web/app.js'), help = read('core/help-popups.js'), de = read('web/i18n-cycles-de.js'), text = {};
  for(const num of [20, 22, 23, 24]){
    const cycle = tables.CYCLES.find(item => item.num === num);
    assert.deepStrictEqual(Array.from(cycle.params, p => p.q), Object.keys(c.CYCLE_Q_PARAMS[num].allowed), `${num}: all parameters in order`);
    text[num] = `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`)); assert.ok(new RegExp(`\\b${num}: +'`).test(de));
    Array.from(cycle.params, p => assert.ok(de.includes(`'${p.name}'`), `German name of ${p.q}`));
    assert.ok(new RegExp(`\\b${num}\\b`).test(c.SUPPORTED_CYCLES));
  }
  assert.ok(['Q11', 'Q12', 'Q208'].every(q => c.cycleAutoFeedParameter(23, q)) && ['Q11', 'Q12'].every(q => c.cycleAutoFeedParameter(24, q)));
  assert.ok(c.cycleRapidParameter(23, 'Q208') && !c.cycleRapidParameter(23, 'Q11') && !c.cycleRapidParameter(24, 'Q12'));
  const picker = ok(start() + labels(1) + text[20] + text[22] + CALL + '\n' + text[23] + 'CYCL CALL M3\n' + text[24] + FINISH, [SQUARE], 'picker defaults');
  assert.deepStrictEqual(levels(picker.of('CYCL CALL M3')), [-20]); assert.deepStrictEqual(box(picker.of(FINISH)), [-15, -15, 15, 15]);
}
{ // Pages 324-325: two round pockets with a square and a triangular island.
  const contours = [circle(35, 50, 25, 'RR', 'DR-', 10), circle(65, 50, 25, 'RR', 'DR-', 90), ['L X+27 Y+50 RL', 'L Y+58', 'L X+43', 'L Y+42', 'L X+27'], ['L X+65 Y+42 RL', 'L X+57', 'L X+65 Y+58', 'L X+73 Y+42']];
  const code = 'BEGIN PGM EXAMPLE MM\nBLK FORM 0.1 Z X+0 Y+0 Z-40\nBLK FORM 0.2 X+100 Y+100 Z+0\nTOOL CALL 43 Z S3000\nL Z+250 R0 FMAX M3\n' + labels(4) +
    def(20, {Q1: -20, Q5: 0, Q7: 100, Q8: 0.1, Q9: -1}) + def(22, {Q12: 350, Q19: 150}).replace('Q19=150', 'Q19=0') + 'CYCL CALL\n' + def(23, {Q12: 200}) + 'CYCL CALL M7\n' +
    def(24, {Q10: -5, Q12: 400}) + FINISH + end(contours).replace('Z+90', 'Z+100') + '\nEND PGM EXAMPLE MM';
  const r = H.parse(code), of = text => Array.from(r.sub).filter(s => s.srcLine === code.split('\n').indexOf(text));
  assert.deepStrictEqual(reported({checks: Array.from(H.validate(code)), resultProblems: r.resultProblems}), []);
  assert.deepStrictEqual(levels(of('CYCL CALL M7')), [-20]); const sides = flat(of(FINISH));
  assert.deepStrictEqual(levels(sides).filter(z => z % 1 === 0), [-5, -10, -15, -20]); box(sides).forEach((v, i) => near(v, [16, 31, 84, 69][i], 'finished outline', 0.011)); // chords
  assert.strictEqual(of(FINISH).filter(s => s.rapid && s.to.z === 22 - 20).length, 3, 'outline and two islands, each on its own');
  sides.forEach(s => { const {x, y} = s.to; assert.ok(Math.hypot(Math.max(0, Math.abs(x - 35) - 8), Math.max(0, Math.abs(y - 50) - 8)) > 5.985);
    [[57, 42], [73, 42], [65, 58]].forEach((p, i, t) => assert.ok(toLine(...p, ...t[(i + 1) % 3], x, y) > 5.985)); });
}

// ------------------------------------------------------------ random pockets as programs
// Against point tests of their own: the tool never leaves the area, every disk that
// fits into it is milled at the depth Q1, and nothing moves at rapid in the material.
{
  let seed = +(process.env.SL_SEED || 15), cut = 0, probes = 0, free = 0, starts = 0;
  const count = +(process.env.SL_COUNT || 100);
  const random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const polygon = (x, y, r) => { const n = 3 + Math.floor(random() * 5); return Array.from({length: n}, (_, i) => { const a = 2 * Math.PI * (i + 0.6 * random()) / n, q = r * (0.5 + 0.5 * random()); return [+(x + q * Math.cos(a)).toFixed(3), +(y + q * Math.sin(a)).toFixed(3)]; }); };
  const inPolygon = (p, x, y) => { let inside = false; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; }); return inside; };
  for(let k = 0; k < count; k++){
    const pockets = [polygon(-8, 0, 32)], islands = [], R = 1.5 + 4 * random(), Q3 = +(0.2 + random()).toFixed(3); H.TOOLS[50] = mill(50, R);
    if(random() < 0.6) pockets.push(polygon(30 * random() - 5, 30 * random() - 15, 25));
    while(random() < 0.6 && islands.length < 2) islands.push(polygon(30 * random() - 20, 30 * random() - 15, 9));
    const body = (p, pocket) => { const ccw = random() < 0.5, list = ccw ? p : [p[0]].concat(p.slice(1).reverse()); return [`L X${p[0][0]} Y${p[0][1]} ${ccw === pocket ? 'RL' : 'RR'}`].concat(list.slice(1).map(q => `L X${q[0]} Y${q[1]}`)); };
    const both = pockets[1] && inPolygon(pockets[1], ...pockets[0][0]);
    const inside = (x, y) => (both ? pockets.every(p => inPolygon(p, x, y)) : pockets.some(p => inPolygon(p, x, y))) && !islands.some(p => inPolygon(p, x, y));
    const contours = pockets.map(p => body(p, true)).concat(islands.map(p => body(p, false)));
    const code = H.program(start(50) + labels(contours.length) + def(20, {Q2: 0.9, Q3, Q1: -6}) + def(22) + CALL + '\n' + def(23) + 'CYCL CALL M7\n' + def(24, {Q9: random() < 0.5 ? 1 : -1}) + FINISH + end(contours));
    const r = H.parse(code), label = `R${R}\n${code}`, sub = Array.from(r.sub), of = text => sub.filter(s => s.srcLine === code.split('\n').indexOf(text));
    assert.deepStrictEqual(messages(H.validate(code), 'err'), messages(r.resultProblems, 'err'), label);
    if(messages(r.resultProblems, 'err').length){ assert.ok(messages(r.resultProblems, 'err').every(m => /does not fit|nothing is left/.test(m)), label); continue; }
    cut++;
    const finish = of('CYCL CALL M7').concat(of(FINISH)), low = finish.filter(s => s.to.z < 20 && s.from.z < 20 && Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) > 1e-9);
    finish.forEach(s => { if(s.rapid) assert.ok(s.to.z >= s.from.z || s.to.z >= 22 - 1e-9, `rapid down ${label}`); if(s.rapid && s.from.z < 22 - 1e-6) assert.ok(Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) < 1e-9, `rapid sideways ${label}`); });
    low.forEach(s => { const n = Math.max(2, Math.ceil(Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) / 2)); for(let t = 1; t <= n; t++) for(let i = 0; i < 12; i++) assert.ok(inside(s.from.x + t / n * (s.to.x - s.from.x) + (R - 0.011) * Math.cos(i * Math.PI / 6), s.from.y + t / n * (s.to.y - s.from.y) + (R - 0.011) * Math.sin(i * Math.PI / 6)), `contour damaged at X${s.to.x} Y${s.to.y} ${label}`); });
    const bottom = flat(finish).filter(s => Math.abs(s.to.z - 14) < 1e-9), rough = flat(of(CALL)).filter(s => Math.abs(s.to.z - 15) < 1e-9), edges = pockets.concat(islands).flatMap(p => p.map((a, i) => [a, p[(i + 1) % p.length]]));
    assert.deepStrictEqual(levels(of('CYCL CALL M7')), [14]);
    // The plunges of Cycle 24 stand where Cycle 22 has been.
    of(FINISH).filter(s => !s.rapid && s.feed === 100).forEach(s => { starts++; if(rough.some(q => toLine(q.from.x, q.from.y, q.to.x, q.to.y, s.to.x, s.to.y) < 0.9 * R)) free++; });
    for(let i = 0; i < 600; i++){
      const x = 100 * random() - 50, y = 100 * random() - 50;
      if(!inside(x, y) || edges.some(e => toLine(e[0][0], e[0][1], e[1][0], e[1][1], x, y) < R)) continue;
      const a = 2 * Math.PI * random(), px = x + R * Math.cos(a), py = y + R * Math.sin(a); probes++;
      assert.ok(bottom.some(s => toLine(s.from.x, s.from.y, s.to.x, s.to.y, px, py) < R + 0.02), `material left at X${px} Y${py} ${label}`);
    }
  }
  if(process.env.SL_COUNT) console.log({cut, probes, free, starts});
  assert.ok(cut > 0.6 * count && probes > 20 * count && free > 0.9 * starts, `${cut} pockets, ${probes} probes, ${free} of ${starts} plunges in cleared material`);
}

// ------------------------------------------------------------ on the voxel model
// Plays the program and compares the stock with the finished area given by hand:
// `centers` says where the center of the finishing tool R5 may be, `rim` is its edge.
function play(label, before, contours, checks){
  const code = ['BEGIN PGM POCKET MM', 'BLK FORM 0.1 Z X-50 Y-50 Z+0', 'BLK FORM 0.2 X+50 Y+50 Z+20', before + end(contours), 'END PGM POCKET MM'].join('\n');
  const s = S.context(code);
  s.toolLibrary.push(Object.assign({}, s.toolLibrary[0], {T: 28, R: 10, NAME: 'D20'}));
  assert.deepStrictEqual(messages(s.validateProgram(code), 'err'), [], `${label}: validator`);
  s.prog = s.parseProgram(code); s.sub = s.prog.sub;
  assert.deepStrictEqual(messages(s.prog.problems, 'err'), [], `${label}: parser`);
  s.latchSimWarning = text => assert.fail(`${label}: ${text}`);
  s.vxInit(s.prog);
  for(let ticks = 0; s.mode !== 'done' && ticks < 60000; ticks++){ s.advance(1000); if(s.mode === 'paused') s.mode = 'running'; }
  assert.strictEqual(s.mode, 'done', `${label}: runs to the end`);
  assert.deepStrictEqual(s.hits, [], `${label}: no rapid move through material`);
  const v = s.VX, tol = 1.01 * Math.max(v.dx, v.dy), wrong = {left: 0, extra: 0, deep: 0};
  const rim = checks.rim.filter(p => checks.centers(p[0], p[1], 1e-6)); assert.ok(rim.length > 50, label);
  const stock = (ix, iy, z) => v.grid[(Math.round((z - v.oz) / v.dz) * v.ny + iy) * v.nx + ix];
  for(let iy = 1; iy < v.ny - 1; iy++) for(let ix = 1; ix < v.nx - 1; ix++){
    const x = v.ox + ix * v.dx, y = v.oy + iy * v.dy;
    let gap = -5; if(!checks.centers(x, y, 0)){ gap = Infinity; for(const p of rim) gap = Math.min(gap, Math.hypot(x - p[0], y - p[1]) - 5); }
    if(gap < -tol && stock(ix, iy, 15 + 1.5 * v.dz)) wrong.left++;
    if(gap > tol && !stock(ix, iy, 15 + 1.5 * v.dz)) wrong.extra++;
    if(!stock(ix, iy, 15 - 1.5 * v.dz)) wrong.deep++;
  }
  return wrong;
}
const ZERO = {left: 0, extra: 0, deep: 0}, ring = (x, y, r) => Array.from({length: 720}, (_, i) => [x + r * Math.cos(i * Math.PI / 360), y + r * Math.sin(i * Math.PI / 360)]);
const frame = (x0, y0, x1, y1) => Array.from({length: 201}, (_, i) => i / 200).flatMap(t => [[x0 + t * (x1 - x0), y0], [x0 + t * (x1 - x0), y1], [x0, y0 + t * (y1 - y0)], [x1, y0 + t * (y1 - y0)]]);
const pocket = {centers: (x, y, e) => Math.abs(x) <= 25 + e && Math.abs(y) <= 25 + e && Math.hypot(x - 10, y) >= 13 - e, rim: frame(-25, -25, 25, 25).concat(ring(10, 0, 13))};
const WITH = [rect(-30, -30, 30, 30), island(10, 0, 8)], DATA = {Q3: 2, Q4: 2};
const complete = (steps, data = {}, changes = {}, tool = 1) => start(tool) + labels(2) + def(20, Object.assign({}, DATA, data)) + def(22) + CALL + '\n' + (tool === 1 ? '' : start(1)) +
  steps.map(num => def(num, num === 24 ? changes : {}) + `CYCL CALL M${num === 24 ? 8 : 7}\n`).join('');
assert.deepStrictEqual(play('22, 23, 24', complete([23, 24]), WITH, pocket), ZERO);
assert.deepStrictEqual(play('22, 24, 23, up-cut, two infeeds', complete([24, 23], {Q9: -1}, {Q9: -1, Q10: 3}), WITH, pocket), ZERO);
assert.deepStrictEqual(play('roughed with T28', complete([23, 24], {}, {}, 28), WITH, pocket), ZERO);
{ // Contour milling around an island R15: also the approach arcs R11 (R + Q3) beside
  // the point of contact and the way between their ends.
  const alone = [island(0, 0, 15)], touch = side({Q438: 0}, {Q3: 6, Q4: 0}, alone).find(s => s.to.z === 15).to; near(Math.hypot(touch.x, touch.y), 20, 'contact', 1e-3);
  const ux = touch.x / 20, uy = touch.y / 20, arc = ring(31 * ux, 31 * uy, 11).filter(p => (p[0] - 31 * ux) * ux + (p[1] - 31 * uy) * uy <= 1e-9);
  const centers = (x, y, e) => Math.abs(Math.hypot(x, y) - 20) <= e + 1e-9 || arc.some(p => Math.hypot(x - p[0], y - p[1]) <= e + 1e-9);
  assert.deepStrictEqual(play('contour milling', start(1) + labels(1) + def(20, {Q3: 6, Q4: 0}) + def(24, {Q438: 0}) + FINISH, alone, {centers, rim: ring(0, 0, 20).concat(arc)}), ZERO);
}
// The checks themselves must see a missing step, a damaged contour and a wrong depth.
assert.ok(play('probe', complete([23]), WITH, pocket).left > 100, 'without side finishing');
assert.ok(play('probe', complete([24]), WITH, pocket).left > 100, 'without floor finishing');
assert.ok(play('probe', complete([23, 24], {}, {Q14: 1.5}), WITH, pocket).left > 50, 'Q14 stays');
assert.ok(play('probe', complete([23, 24], {}, {Q14: -1.5}), WITH, pocket).extra > 50, 'contour damaged');
assert.ok(play('probe', complete([23, 24], {Q1: -7}), WITH, pocket).deep > 100, '2 mm too deep');

console.log('M15 contour finishing tests passed');
