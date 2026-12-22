// Contour pocket (milestone M14): Cycle 20 CONTOUR DATA, 21 PILOT DRILLING and
// 22 ROUGH-OUT for the subcontours of Cycle 14 in the parser, the validator, the
// cycle tables and on the voxel model.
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
Object.assign(H.TOOLS, {
  31: {T: 31, TYPE: 'MILL', R: 5, R2: 0, DR: 0, DR2: 0, DL: 0, ANGLE: 5, LCUTS: 2, RCUTS: 4},
  32: {T: 32, TYPE: 'MILL', R: 5, R2: 0, DR: 0, DR2: 0, DL: 0, ANGLE: 90, LCUTS: 20, RCUTS: 4},
  33: {T: 33, TYPE: 'MILL', R: 5, R2: 0, DR: -0.5, DR2: 0, DL: 0},
  41: {T: 41, TYPE: 'MILL', R: 15, R2: 0, DR: 0, DR2: 0, DL: 0},
  42: {T: 42, TYPE: 'MILL', R: 4, R2: 0, DR: 0, DR2: 0, DL: 0},
  43: {T: 43, TYPE: 'MILL', R: 6, R2: 0, DR: 0, DR2: 0, DL: 0}
});
const BASE = {
  20: {Q1: -5, Q2: 1, Q3: 0, Q4: 0, Q5: 20, Q6: 2, Q7: 40, Q8: 0, Q9: 1},
  21: {Q10: -5, Q11: 100, Q13: 0},
  22: {Q10: -5, Q11: 100, Q12: 300, Q18: 0, Q19: 0, Q208: 99999, Q401: 100, Q404: 0},
  221: {Q225: -20, Q226: 0, Q237: 40, Q238: 0, Q242: 2, Q243: 1, Q224: 0, Q200: 2, Q203: 20, Q204: 50, Q301: 1}
};
const def = (num, changes = {}) => {
  const values = Object.assign({}, BASE[num], changes);
  return `CYCL DEF ${num} ;TEST\n` + Object.keys(values).filter(q => values[q] !== undefined).map(q => `  ${q}=${values[q]} ;TEXT`).join('\n') + '\n';
};
const start = (tool = 1, m = 'M3') => `TOOL CALL ${tool} Z S1000 F200\nL X+0 Y+0 Z+90 R0 FMAX ${m}\n`;
const labels = count => `CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL${Array.from({length: count}, (_, i) => i + 1).join(' /')}\n`;
const end = contours => '\nL Z+90 R0 FMAX\nM30\n' + contours.map((body, i) => `LBL ${i + 1}\n${body.join('\n')}\nLBL 0`).join('\n');
// Rectangles and circles in both directions; the first corner is the lower left one.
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
  r.sub.forEach((s, i) => { if(i) for(const k of 'xyz') near(s.from[k], r.sub[i - 1].to[k], `${msg}: continuous`); });
  return r;
}
// Exactly one error, at the row with this text, and nothing is cut.
function rejects(body, contours, block, pattern, msg){
  const r = run(body, contours), line = r.lines.findIndex(l => l.trim() === block), all = reported(r).filter(text => /\|err\|/.test(text));
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  assert.deepStrictEqual(all.map(text => [parseInt(text, 10), pattern.test(text)]), [[line, true]], `${msg}: ${JSON.stringify(all)}`);
  assert.ok(r.sub.every(s => s.rapid || s.to.z > 20), `${msg}: nothing is cut`);
}
const CALL = 'CYCL CALL';
const rough = (changes = {}, data = {}, contours = [SQUARE], tool = 1, warnings = [], before = '') =>
  ok(start(tool) + before + labels(contours.length) + def(20, data) + def(22, changes) + CALL, contours, JSON.stringify([changes, data]), warnings).of(CALL);
const drill = (changes = {}, data = {}, contours = [SQUARE], tool = 1) =>
  ok(start(tool) + labels(contours.length) + def(20, data) + def(21, changes) + CALL, contours, JSON.stringify([changes, data])).of(CALL);
const brief = segments => segments.map(s => [+s.to.x.toFixed(4), +s.to.y.toFixed(4), +s.to.z.toFixed(4), s.rapid ? 'R' : s.feed]);
const flat = segments => segments.filter(s => !s.rapid && Math.abs(s.from.z - s.to.z) < 1e-9);
const levels = segments => [...new Set(flat(segments).map(s => +s.to.z.toFixed(6)))];
const box = segments => { const l = flat(segments), all = l.map(s => s.to).concat(l.map(s => s.from)); return [Math.min(...all.map(p => p.x)), Math.min(...all.map(p => p.y)), Math.max(...all.map(p => p.x)), Math.max(...all.map(p => p.y))].map(v => +v.toFixed(3)); };
// Twice the area enclosed by a list of moves, > 0 counterclockwise.
const swept = segments => segments.reduce((a, s) => a + s.from.x * s.to.y - s.to.x * s.from.y, 0);

// Distance of a point from the straight line between a and b.
const toLine = (ax, ay, bx, by, x, y) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };

// ------------------------------------------------------------ the machined area (pp. 284-286)
{
  // The area that the subcontours give together, and the messages.
  const combine = (contours, warnings = []) => {
    const lines = contours.flatMap((body, i) => [`LBL ${i + 1}`].concat(body, ['LBL 0'])), list = contours.map((body, i) => {
      const r = c.slContourFromLabels(lines, i + 1, {}, c.NO_TRANSFORM); assert.ok(r.ok, JSON.stringify(r.problems));
      r.pocket = (r.side === 'RL') === (r.area > 0); return r;
    });
    const r = c.slCombine(list), all = Array.from(r.problems, p => p.msg);
    assert.strictEqual(all.length, warnings.length, JSON.stringify(all)); warnings.forEach((w, i) => assert.ok(w.test(all[i]), all[i]));
    return r.region ? c.slArea(r.region.pieces) : null;
  };
  // Two circles R10, 12 apart: the lens that they have in common.
  const full = Math.PI * 100, lens = 200 * Math.acos(0.6) - 6 * Math.sqrt(400 - 144);
  const A = circle(-6, 0, 10, 'RL', 'DR+', -16), inA = circle(6, 0, 10, 'RL', 'DR+', -4);
  near(combine([A, circle(6, 0, 10)]), 2 * full - lens, 'A starts outside B: sum', 1e-3);
  near(combine([inA, A]), lens, 'A starts inside B: intersection', 1e-3);
  near(combine([A, island(6, 0, 10, -4)]), full - lens, 'B is an island: difference', 1e-3);
  near(combine([island(6, 0, 10, -4), A]), full - lens, 'the order of pocket and island has no effect', 1e-3);
  // Pocket and island are told apart by RL or RR and the direction (p. 280).
  near(combine([rect(-20, -20, 20, 20, 'RR', false)]), 1600, 'clockwise with RR: pocket');
  near(combine([SQUARE, rect(-5, -5, 5, 5, 'RR')]), 1500, 'counterclockwise with RR: island');
  near(combine([SQUARE, rect(-5, -5, 5, 5, 'RL', false)]), 1500, 'clockwise with RL: island');
  near(combine([SQUARE, rect(-30, -5, 0, 5, 'RR')], [/must start inside the pocket/]), 1400, 'an island across the edge');
  // Shared edges: neither a gap nor a wall is left between the pockets.
  near(combine([rect(-20, -10, 0, 10), rect(0, -10, 20, 10)]), 800, 'pockets side by side');
  near(combine([rect(-20, -10, 0, 10), rect(0, -5, 20, 5)]), 600, 'a part of an edge in common');
  near(combine([SQUARE, rect(-20, -20, 0, 20, 'RR')], [/must start inside/]), 800, 'island on the edge');
  near(combine([rect(-20, -10, 0, 10), rect(5, -10, 20, 10)]), 700, 'two separate pockets');
  // A pocket on an island in a pocket, in any order.
  near(combine([SQUARE, rect(-12, -12, 12, 12, 'RR'), rect(-6, -6, 6, 6)]), 1600 - 576 + 144, 'pocket on an island');
  near(combine([rect(-6, -6, 6, 6), SQUARE, rect(-12, -12, 12, 12, 'RR')]), 1600 - 576 + 144, 'the same in another order');
  near(combine([SQUARE, rect(-6, -6, 6, 6)], [/lies completely in the pocket LBL 1 and has no effect/]), 1600, 'a pocket in a pocket');
  near(combine([SQUARE, rect(30, 30, 40, 40, 'RR')], [/island lies outside every pocket/]), 1600, 'island outside');
  assert.strictEqual(combine([rect(-5, -5, 5, 5, 'RR')], [/only islands/]), null);
  assert.strictEqual(combine([SQUARE, rect(-30, -30, 30, 30, 'RR')], [/must start inside/, /nothing is left/]), null);
  assert.strictEqual(combine([['L X-20 Y-20 RL', 'L X+20', 'L X-20 Y+20', 'L X+25 Y+20']], [/crosses itself/]), null);
}

// ------------------------------------------------------------ Cycle 22: moves
// From the inside out; the numbers are the corners of the squares 5, 10 and 15.
const lap = (r, z, f = 300) => [[0, -r, z, f], [r, -r, z, f], [r, r, z, f], [-r, r, z, f], [-r, -r, z, f], [0, -r, z, f]];
const laps = z => lap(5, z).concat(lap(10, z), lap(15, z));
assert.deepStrictEqual(brief(rough({}, {Q1: -10})), [[0, 0, 22, 'R'], [0, 0, 15, 100]].concat(laps(15),
  [[0, -15, 22, 'R'], [0, -15, 40, 'R'], [0, 0, 40, 'R'], [0, 0, 17, 'R'], [0, 0, 10, 100]], laps(10), [[0, -15, 22, 'R'], [0, -15, 40, 'R']]), 'two infeeds');
// Infeeds from the surface Q5 to Q1 + Q4; the sign of Q10 has no effect.
assert.deepStrictEqual(levels(rough({}, {Q1: -12})), [15, 10, 8]);
assert.deepStrictEqual(levels(rough({Q10: 5}, {Q1: -12, Q4: 0.5})), [15, 10, 8.5]);
assert.deepStrictEqual(levels(rough({Q10: 0}, {Q1: -12})), [8], 'Q10=0: one infeed');
assert.deepStrictEqual(levels(rough({Q10: -50}, {Q1: -12})), [8]);
assert.deepStrictEqual(levels(rough({}, {Q5: 0, Q7: 0, Q1: -3, Q6: 0})), [-3], 'zero is a value');
assert.deepStrictEqual(levels(rough({}, {Q1: 0})), [20], 'DEPTH = 0: at the surface (p. 287)');
// The stepover is Q2 x R at most, Q3 moves the outermost lap away from the contour.
assert.deepStrictEqual(box(rough({}, {Q3: 1.5})), [-13.5, -13.5, 13.5, 13.5]);
assert.deepStrictEqual(box(rough({}, {Q3: -1})), [-16, -16, 16, 16], 'negative allowance');
assert.deepStrictEqual(box(rough({}, {}, [SQUARE], 33)), [-15.5, -15.5, 15.5, 15.5], 'DR of the tool table');
{
  const radii = Q2 => [...new Set(flat(rough({}, {Q2})).filter(s => Math.abs(s.to.x - s.from.x) > 1e-6 && s.to.y < 0).map(s => +(-s.to.y).toFixed(4)))].sort((a, b) => a - b);
  assert.deepStrictEqual(radii(1), [5, 10, 15]);
  assert.deepStrictEqual(radii(0.6), [3, 6, 9, 12, 15]);
}
{ // Climb with M3: material on the right of the tool, laps in a pocket counterclockwise.
  const outer = (data, m = 'M3', before = '') => Math.sign(swept(flat(ok(start(1, m) + before + labels(1) + def(20, data) + def(22) + CALL, [SQUARE], 'direction').of(CALL)).slice(-5)));
  assert.deepStrictEqual([outer({}), outer({Q9: 0}), outer({Q9: -1}), outer({}, 'M4'), outer({Q9: -1}, 'M4')], [1, 1, -1, -1, 1]);
  assert.strictEqual(outer({}, 'M3', 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n'), 1, 'climb stays climb in a mirrored system');
  // Around an island clockwise. The first lap at full width is slower (Q401, p. 295).
  const ring = rough({Q401: 40}, {}, [SQUARE, island(0, 0, 9.9)]), radius = s => Math.hypot(s.to.x, s.to.y);
  const around = flat(ring).filter(s => Math.abs(radius(s) - 14.9) < 0.02 && Math.abs(Math.hypot(s.from.x, s.from.y) - 14.9) < 0.02);
  assert.ok(around.length > 20 && swept(around) < 0, 'clockwise around the island');
  assert.ok(around.every(s => s.feed === 120), 'full width: 40 % of Q12');
  assert.deepStrictEqual(brief(ring).slice(-3, -2)[0][3], 300, 'the last lap at Q12');
}
// Q8 rounds the inside corners of the outermost path only (p. 281).
{
  const rounded = rough({}, {Q8: 3}), corner = flat(rounded).filter(s => s.to.x > 12.01 && s.to.y > 12.01);
  assert.ok(corner.length > 3 && corner.every(s => { const d = Math.hypot(s.to.x - 12, s.to.y - 12); return d < 3.001 && d > 2.99; }), 'R3 around X12 Y12');
  assert.ok(flat(rounded).some(s => Math.abs(s.to.x - 10) < 1e-6 && Math.abs(s.to.y - 10) < 1e-6), 'the lap before it has sharp corners');
}
{ // Retraction feed Q208 (p. 295) and the parameters that older programs do not have.
  const back = Q208 => brief(rough({Q208})).slice(-2);
  assert.deepStrictEqual(back(0), [[0, -15, 22, 300], [0, -15, 40, 'R']], 'Q208=0: feed Q12');
  assert.deepStrictEqual(back(800)[0], [0, -15, 22, 800]);
  for(const value of ['FMAX', 99999, undefined]) assert.deepStrictEqual(back(value)[0], [0, -15, 22, 'R']);
  assert.strictEqual(back('FAUTO')[0][3], 200);
  assert.deepStrictEqual(brief(rough({Q208: undefined, Q401: undefined, Q404: undefined})), brief(rough()));
  assert.ok(rough({Q11: 'FAUTO', Q12: 'FAUTO'}).every(s => s.rapid || s.feed === 200), 'FAUTO');
}

// ------------------------------------------------------------ Cycle 22: plunging (p. 294)
{
  // T31 with ANGLE 5: a helix with the tool radius, not steeper than 5 degrees.
  const helix = rough({Q19: 150}, {}, [SQUARE], 31).filter(s => !s.rapid && s.feed === 150);
  assert.ok(helix.length > 50); near(helix[0].from.z, 22, 'from the set-up clearance'); near(helix[helix.length - 1].to.z, 15, 'to the first infeed');
  helix.forEach(s => {
    const drop = s.from.z - s.to.z, length = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
    assert.ok(drop > -1e-9 && drop / length <= Math.tan(5.05 * Math.PI / 180), 'slope'); near(Math.hypot(s.to.x, s.to.y), 5, 'helix radius', 0.001);
  });
  near(helix.filter(s => s.to.z < 15 + 1e-9 && s.from.z < 15 + 1e-9).reduce((l, s) => l + Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y), 0), 10 * Math.PI, 'a flat turn at the end', 0.05);
  // No room for the helix: to and fro, at most LCUTS / tan(ANGLE) long.
  const slot = rough({Q19: 150}, {}, [rect(-30, -6, 30, 6)], 31), swing = slot.filter(s => !s.rapid && s.feed === 150), length = 2 / Math.tan(5 * Math.PI / 180);
  assert.ok(swing.length >= 4 && Math.max(...swing.map(s => s.to.x)) - Math.min(...swing.map(s => s.from.x)) < length + 0.01);
  swing.forEach(s => assert.ok((s.from.z - s.to.z) / Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) <= Math.tan(5.0001 * Math.PI / 180), 'slope'));
  near(swing[swing.length - 1].to.z, 15, 'reciprocation down to the infeed');
  assert.deepStrictEqual(brief(rough({Q19: 150}, {}, [SQUARE], 32)).slice(0, 2), [[0, 0, 22, 'R'], [0, 0, 15, 150]], 'ANGLE 90: vertical at Q19');
  assert.deepStrictEqual(brief(rough({}, {}, [SQUARE], 31)).slice(0, 2), [[0, 0, 22, 'R'], [0, 0, 15, 100]], 'Q19=0: vertical at Q11');
}

// ------------------------------------------------------------ Cycle 21 (pp. 290-291)
assert.deepStrictEqual(brief(drill({}, {Q1: -10})), [[0, 0, 22, 'R'], [0, 0, 15, 100], [0, 0, 22, 'R'], [0, 0, 15.6, 'R'], [0, 0, 10, 100], [0, 0, 40, 'R']], 'advanced stop distance 0.6');
assert.deepStrictEqual(brief(drill({Q10: 0}, {Q1: -10, Q4: 1})), [[0, 0, 22, 'R'], [0, 0, 11, 100], [0, 0, 40, 'R']], 'floor allowance');
near(drill({Q10: -20}, {Q1: -40})[3].to.z, 0.8, 'deeper than 30 mm: depth / 50 above the last infeed');
{ // A hole wherever Cycle 22 plunges: two pockets, islands, Q13 for another tool.
  const contours = [rect(-40, -20, -5, 20), rect(5, -20, 40, 20), island(-22, 0, 4), island(22, 0, 4)];
  const down = segments => [...new Set(segments.filter(s => !s.rapid && s.to.z < s.from.z - 1e-9).map(s => `${s.to.x} ${s.to.y}`))].sort();
  for(const data of [{Q1: -10}, {Q3: 1}, {Q8: 2}]){
    const holes = down(drill({}, data, contours));
    assert.strictEqual(holes.length, 2); assert.deepStrictEqual(holes, down(rough({}, data, contours)));
    assert.deepStrictEqual(down(drill({Q13: 1}, data, contours, 23)), holes, 'drill T23 for the rough-out tool T1');
  }
}

// ------------------------------------------------------------ fine roughing with Q18 (pp. 295-296)
{
  // T28 leaves the four corners; T1 comes in 1 mm beside them from the cleared side.
  const corner = [[9.5, -15, 22, 'R'], [9.5, -15, 15, 100], [15, -15, 15, 300], [15, -9.5, 15, 300]];
  const near = brief(rough({Q18: 28})), lifted = brief(rough({Q18: 28, Q404: 1}));
  assert.deepStrictEqual(near.slice(1, 5), corner); assert.deepStrictEqual(lifted.slice(1, 5), corner);
  assert.deepStrictEqual(near.slice(5, 8), [[15, 9.5, 15, 300], [15, 15, 15, 300], [9.5, 15, 15, 300]], 'Q404=0: along the contour at depth');
  assert.deepStrictEqual(lifted.slice(5, 8), [[15, -9.5, 22, 'R'], [15, 9.5, 22, 'R'], [15, 9.5, 15, 100]], 'Q404=1: at the set-up clearance');
  assert.ok(brief(rough({Q18: 28}, {}, [SQUARE], 23)).filter(m => m[3] === 'R' && m[2] === 22).length > 4, 'T23: 2 x R2 < R10, always lifted');
  assert.deepStrictEqual(brief(rough({Q18: 28}, {Q9: -1})).slice(2, 5), [[15, -9.5, 15, 100], [15, -15, 15, 300], [9.5, -15, 15, 300]], 'up-cut: the other way through the corner');
  // From corner to corner around the inner corner of an L at X0 Y0, not across it.
  const bend = flat(rough({Q18: 28}, {}, [['L X-30 Y-30 RL', 'L X+30', 'L Y+0', 'L X+0', 'L Y+30', 'L X-30', 'L Y-30']]));
  assert.ok(bend.every(s => [0.25, 0.5, 0.75, 1].every(t => { const x = s.from.x + t * (s.to.x - s.from.x), y = s.from.y + t * (s.to.y - s.from.y); return Math.hypot(Math.max(0, -x), Math.max(0, -y)) > 4.989; })), 'L-shaped pocket');
  assert.deepStrictEqual(box(bend), [-25, -25, 25, 25]);
  rough({Q18: 28}, {Q2: 1.9}); // no warning: the coarse tool has milled what the overlap factor leaves
  // What T28 cannot enter is roughed completely, with its own plunge.
  const channel = [rect(-40, -20, 0, 20), rect(0, -7, 40, 7)], all = rough({Q18: 28}, {}, channel);
  assert.ok(flat(all).some(s => s.to.x > 34.9) && flat(all).some(s => s.to.x < -34.9 && s.to.y > 14.9));
  assert.strictEqual(rough({Q18: 1}, {}, [SQUARE], 1, [/T1 is not larger than the current tool, nothing is machined/]).length, 0);
  const wide = [circle(0, 0, 25)];
  assert.strictEqual(rough({Q18: 28}, {}, wide, 1, [/T28 left no material/]).length, 0, 'the coarse tool milled the circle completely');
}

// ------------------------------------------------------------ calls and transformations
{
  const plain = rough({}, {Q1: -10}), set = labels(1) + def(20, {Q1: -10}) + def(22);
  const moves = segments => brief(segments).slice(1);
  assert.deepStrictEqual(moves(ok(start() + set + 'L X+0 Y+0 R0 FMAX M99', [SQUARE], 'M99').of('L X+0 Y+0 R0 FMAX M99').slice(-plain.length)), moves(plain), 'M99');
  // 20 is DEF-active and leaves the machining cycle, in any order before the call.
  assert.deepStrictEqual(brief(ok(start() + def(22) + def(20, {Q1: -10}) + labels(1) + CALL, [SQUARE], 'order').of(CALL)), brief(plain));
  // CYCL CALL POS: Z moves the surface, also that of the clearance height.
  const lifted = ok(start() + set + 'CYCL CALL POS X+0 Y+0 Z+5 FMAX', [SQUARE], 'POS').of('CYCL CALL POS X+0 Y+0 Z+5 FMAX');
  assert.deepStrictEqual(levels(lifted), [20, 15]); near(lifted[lifted.length - 1].to.z, 45, 'Q7 + 5');
  const wide = ok(start() + labels(1) + def(20, {Q6: 10}) + def(22) + 'CYCL CALL POS X+0 Y+0 Z+5 FMAX', [SQUARE], 'POS and Q6').of('CYCL CALL POS X+0 Y+0 Z+5 FMAX');
  near(Math.min(...wide.slice(0, 3).map(s => s.to.z)), 35, 'positioned to the set-up clearance Q6 above the moved surface');
  // An active shift, rotation and mirroring move the whole pocket.
  const L = [rect(-10, -10, 25, 10)], moved = before => box(rough({}, {}, L, 1, [], before));
  assert.deepStrictEqual(moved('CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+8\nCYCL DEF 7.2 Y-4\n'), [3, -9, 28, 1]);
  assert.deepStrictEqual(moved('CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n'), [-5, -5, 5, 20]);
  assert.deepStrictEqual(moved('CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n'), [-20, -5, 5, 5]);
  // In a subcontour they move it and the following ones, and end with the cycle (p. 280).
  const inside = ok(start() + labels(2) + def(20) + def(22) + CALL + '\nL X+1 Y+0 R0 FMAX', [
    ['CYCL DEF 7.0 DATUM SHIFT', 'CYCL DEF 7.1 X-30'].concat(rect(-8, -8, 8, 8)),
    ['CYCL DEF 7.0 DATUM SHIFT', 'CYCL DEF 7.1 IX+60', 'CYCL DEF 7.2 Y+10', 'CYCL DEF 10.0 ROTATION', 'CYCL DEF 10.1 ROT+90'].concat(rect(-8, -8, 14, 8))], 'in the subcontours');
  const cut = inside.of(CALL), right = cut.filter(s => s.to.x > 0 && s.from.x > 0);
  assert.deepStrictEqual(box(cut.filter(s => s.to.x < 0 && s.from.x < 0)), [-33, -3, -27, 3]);
  assert.deepStrictEqual(box(right), [27, 7, 33, 19]);
  near(inside.of('L X+1 Y+0 R0 FMAX')[0].to.x, 1, 'no shift after the cycle');
  // Mirrored in the subcontour: also the arc, and still a pocket.
  const corner = ok(start() + labels(1) + def(20) + def(22) + CALL, [['CYCL DEF 8.0 MIRRORING', 'CYCL DEF 8.1 X', 'L X-20 Y-20 RL', 'L X+20', 'RND R15', 'L Y+20', 'L X-20', 'L Y-20']], 'mirrored subcontour').of(CALL);
  const bend = flat(corner).filter(s => s.to.x < -5.1 && s.to.y < -5.1 && Math.hypot(s.to.x + 5, s.to.y + 5) > 9.9);
  assert.ok(bend.length > 5 && bend.every(s => Math.hypot(s.to.x + 5, s.to.y + 5) < 10.001), 'the rounding R15 lies at X-20 Y-20');
  assert.deepStrictEqual(box(corner), [-15, -15, 15, 15]); assert.ok(swept(flat(corner)) > 0, 'climb');
  const turned = ok(start() + 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n' + labels(1) + def(20) + def(22) + CALL,
    [['CYCL DEF 7.0 DATUM SHIFT', 'CYCL DEF 7.1 X+20'].concat(rect(-10, -8, 10, 8))], 'shift in a rotated program').of(CALL);
  assert.ok(box(turned)[0] < 0 || box(turned)[1] >= 0);
}

// ------------------------------------------------------------ messages
const whole = (changes = {}, data = {}, tool = 1, count = 1) => start(tool) + labels(count) + def(20, data) + def(22, changes) + CALL;
const FIRST = SQUARE[0];
rejects(start() + def(20) + def(22) + CALL, [['L X-20 Y-20 R0']], CALL, /no contour .* CYCL DEF 14/, 'no Cycle 14');
rejects(start() + labels(1) + def(22) + CALL, [SQUARE], CALL, /CYCL 22: no contour data .* CYCL DEF 20/, 'no Cycle 20');
rejects(start() + labels(1) + def(21) + CALL, [SQUARE], CALL, /CYCL 21: no contour data/, '21 without Cycle 20');
rejects(whole({}, {}, 1, 2), [SQUARE], 'CYCL DEF 14.1 CONTOUR LABEL1 /2', /Label number not allocated .* LBL 2 missing/, 'missing label');
rejects(whole(), [['L X-20 Y-20'].concat(SQUARE.slice(1))], 'L X-20 Y-20', /the first block needs RL or RR/, 'no RL or RR');
rejects(whole(), [['L X-20 Y-20 RL', 'L X+20', 'L X-20']], 'LBL 1', /encloses no area/, 'no area');
rejects(whole(), [['L X-20 Y-20 RL', 'L X+20 Z-5']], 'L X+20 Z-5', /spindle axis Z/, 'Z in the contour');
rejects(whole(), [SQUARE.concat(['CYCL DEF 7.0 DATUM SHIFT', 'CYCL DEF 7.1 X+5'])], 'CYCL DEF 7.0 DATUM SHIFT', /before the first block of the contour/, 'shift behind the contour');
rejects(whole(), [rect(-5, -5, 5, 5, 'RR')], 'L X-5 Y-5 RR', /only islands/, 'only an island');
rejects(whole({}, {}, 41), [rect(-10, -10, 10, 10)], CALL, /tool radius too large: the tool \(radius plus Q3 = 15 mm\) does not fit into the pocket/, 'tool too large');
rejects(whole({}, {Q3: -5}), [SQUARE], CALL, /must be greater than 0/, 'Q3 removes the tool');
rejects(whole({}, {Q4: 5}), [SQUARE], CALL, /allowance for floor Q4 must be smaller/, 'Q4 as deep as the pocket');
rejects(whole({Q19: 150}), [SQUARE], CALL, /Q19 needs a plunging angle ANGLE/, 'Q19 without ANGLE');
rejects(whole({Q18: 99}), [SQUARE], CALL, /Q18 = 99 is not in the tool table/, 'Q18');
rejects(whole({Q19: 150}, {}, 31), [circle(0, 0, 5.01)], CALL, /not enough room for a helical or reciprocating plunge/, 'no room to plunge');
rejects(start() + labels(1) + def(20) + def(21, {Q13: 99}) + CALL, [SQUARE], CALL, /Q13 = 99 is not in the tool table/, 'Q13');
rejects(whole({Q10: 0.00001}), [SQUARE], CALL, /exceeds the 100000 segment/, 'too many infeeds are a message in the validator as well');
rejects(start() + labels(1) + def(20) + def(22) + def(221) + 'L Z+80 R0 FMAX', [SQUARE], 'CYCL DEF 221 ;TEST', /Cycle 22 ROUGH-OUT cannot be combined with CYCL DEF 221/, 'pattern (p. 261)');
// Ranges and missing parameters, at the CYCL DEF row.
for(const [q, value] of [['Q1', 5], ['Q2', 0], ['Q2', 2], ['Q6', -1], ['Q8', -1], ['Q9', 2]])
  rejects(whole({}, {[q]: value}), [SQUARE], 'CYCL DEF 20 ;TEST', new RegExp(`${q} `), `20 ${q}=${value}`);
for(const [q, value] of [['Q11', 0], ['Q12', 0], ['Q18', -1], ['Q18', 1.5], ['Q19', -5], ['Q401', 0], ['Q401', 101], ['Q404', 2]])
  rejects(whole({[q]: value}), [SQUARE], 'CYCL DEF 22 ;TEST', new RegExp(`${q} `), `22 ${q}=${value}`);
rejects(start() + labels(1) + def(20) + def(21, {Q11: 0}) + CALL, [SQUARE], 'CYCL DEF 21 ;TEST', /Q11 /, '21 Q11=0');
rejects(start() + labels(1) + def(20) + def(21, {Q13: 2.5}) + CALL, [SQUARE], 'CYCL DEF 21 ;TEST', /Q13 /, '21 Q13=2.5');
for(const num of [20, 21, 22]) for(const q of Object.keys(BASE[num])) if(!['Q208', 'Q401', 'Q404'].includes(q)){
  const parts = {20: def(20), 21: num === 21 ? def(21) : '', 22: num === 21 ? '' : def(22)}; parts[num] = def(num, {[q]: undefined});
  rejects(start() + labels(1) + parts[20] + parts[21] + parts[22] + CALL, [SQUARE], `CYCL DEF ${num} ;TEST`, new RegExp(`${q}\\b`), `${num} without ${q}`);
}
rejects(whole().replace('Q18=0 ;TEXT', 'Q18=0 ;TEXT\n  QS18="MILL_D30"'), [SQUARE], 'QS18="MILL_D30"', /QS18: a tool name is not supported/, 'QS18');
rejects(start() + labels(1) + def(20) + def(21).replace('Q13=0 ;TEXT', 'Q13=0 ;TEXT\n  QS13="MILL_D10"') + CALL, [SQUARE], 'QS13="MILL_D10"', /QS13: a tool name is not supported/, 'QS13');
// Warnings: material that stays, Q1 to Q20 as program parameters (p. 287).
rough({}, {}, [rect(-20, -20, 20, 20).slice(0, 3).concat(['L X+4', 'L Y+30', 'L X-4', 'L Y+20', 'L X-20', 'L Y-20'])], 1, [/is too large for a part of the contour/]);
rough({}, {Q2: 1.9}, [SQUARE], 1, [/Q2 = 1\.9 leaves material .* near X/]);
ok('Q5 = 3\nQ21 = 4\nQ7 = 1\n' + whole(), [SQUARE], 'Q5', [/^3\|warn\|Q5: Q1 to Q20 must not be program parameters/]);
ok('Q5 = 3\n' + start(), [['L X+0 Y+0 R0 FMAX']], 'no Cycle 20: Q5 is free');

// ------------------------------------------------------------ tables, help, the manual's examples
{
  const tables = {window: {}};
  vm.createContext(tables);
  vm.runInContext(read('core/data-tables.js'), tables);
  const app = read('web/app.js'), help = read('core/help-popups.js'), de = read('web/i18n-cycles-de.js'), text = {};
  for(const num of [20, 21, 22]){
    const cycle = tables.CYCLES.find(item => item.num === num);
    assert.deepStrictEqual(Array.from(cycle.params, p => p.q), Object.keys(c.CYCLE_Q_PARAMS[num].allowed), `${num}: all parameters in order`);
    text[num] = `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`), `the help window lists ${num}`);
    assert.ok(new RegExp(`\\b${num}: +'`).test(de), `German name of ${num}`);
    Array.from(cycle.params, p => assert.ok(de.includes(`'${p.name}'`), `German name of ${p.q}`));
    assert.ok(new RegExp(`\\b${num}\\b`).test(c.SUPPORTED_CYCLES));
  }
  assert.ok(c.cycleAutoFeedParameter(21, 'Q11') && ['Q11', 'Q12', 'Q19', 'Q208'].every(q => c.cycleAutoFeedParameter(22, q)));
  assert.ok(c.cycleRapidParameter(22, 'Q208') && !c.cycleRapidParameter(22, 'Q12') && !c.cycleRapidParameter(21, 'Q11'));
  const picker = ok(start() + labels(1) + text[20] + text[21] + CALL + '\n' + text[22] + 'CYCL CALL M3', [SQUARE], 'picker defaults');
  assert.deepStrictEqual(levels(picker.of('CYCL CALL M3')), [-5, -10, -15, -19.9]);
}
function manual(body, contours, warning){
  const code = `BEGIN PGM EXAMPLE MM\nBLK FORM 0.1 Z X+0 Y+0 Z-40\nBLK FORM 0.2 X+100 Y+100 Z+0\n${body}${end(contours).replace('Z+90', 'Z+100')}\nEND PGM EXAMPLE MM`;
  const r = H.parse(code), all = reported({checks: Array.from(H.validate(code)), resultProblems: r.resultProblems});
  assert.strictEqual(all.length, warning ? 1 : 0, JSON.stringify(all)); if(warning) assert.ok(warning.test(all[0]), all[0]);
  return text => Array.from(r.sub).filter(s => s.srcLine === code.split('\n').indexOf(text));
}
{ // Pages 322-323: roughing with D30, fine roughing with D8.
  const cycle = Q18 => def(22, {Q11: 150, Q12: 500, Q18, Q19: 0, Q401: 90, Q404: 1});
  const of = manual('TOOL CALL 41 Z S4500\nL Z+100 R0 FMAX M3\n' + labels(1) + def(20, {Q5: 0, Q7: 50, Q8: 0.2}) + cycle(0) + 'CYCL CALL\nTOOL CALL 42 Z S3000\nL Z+100 R0 FMAX M3\n' + cycle(41) + 'CYCL CALL M8',
    [['L X+5 Y+50 RR', 'L Y+90', 'RND R19', 'L X+60', 'RND R8', 'L X+90 Y+80', 'RND R10', 'L Y+40', 'RND R20', 'L X+60 Y+10', 'RND R8', 'L X+5', 'RND R10', 'L X+5 Y+50']],
  /\|warn\|CYCL 22: the tool \(radius plus Q3 = 15 mm\) is too large for a part of the contour/); // the roundings R8 and R10
  assert.deepStrictEqual(box(of('CYCL CALL')), [20, 25, 75, 75]);
  const fine = of('CYCL CALL M8');
  assert.deepStrictEqual(box(fine), [9, 14, 86, 86], 'D8 in the corners'); assert.deepStrictEqual(levels(fine), [-5]);
  const length = list => flat(list).reduce((l, s) => l + Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y), 0);
  assert.ok(length(fine) < 200, `only the corners: ${length(fine)} mm`);
}
{ // Pages 324-325: two pockets (sum) with a square and a triangular island, whose
  // subprograms leave the last side to the control.
  const data = def(20, {Q1: -20, Q3: 0.5, Q4: 0.5, Q5: 0, Q7: 100, Q8: 0.1, Q9: -1});
  const of = manual('TOOL CALL 43 Z S2500\nL Z+250 R0 FMAX M3\n' + labels(4) + data + def(21, {Q11: 150}) + 'CYCL CALL\nL Z+100 R0 FMAX\n' + def(22, {Q12: 350, Q19: 0}) + 'CYCL CALL M8',
    [circle(35, 50, 25, 'RR', 'DR-', 10), circle(65, 50, 25, 'RR', 'DR-', 90), ['L X+27 Y+50 RL', 'L Y+58', 'L X+43', 'L Y+42', 'L X+27'], ['L X+65 Y+42 RL', 'L X+57', 'L X+65 Y+58', 'L X+73 Y+42']]);
  const holes = of('CYCL CALL'), cut = flat(of('CYCL CALL M8'));
  assert.deepStrictEqual([...new Set(cut.map(s => s.to.z))], [-5, -10, -15, -19.5]); near(Math.min(...holes.map(s => s.to.z)), -19.5, 'Q4 also for the drill');
  assert.strictEqual(new Set(holes.slice(1).map(s => `${s.to.x} ${s.to.y}`)).size, 1);
  const triangle = [[57, 42], [73, 42], [65, 58]];
  cut.forEach(s => { // 6.5 mm away from both circles, the square and the triangle
    const {x, y} = s.to, square = Math.hypot(Math.max(0, Math.abs(x - 35) - 8), Math.max(0, Math.abs(y - 50) - 8));
    const between = Math.abs(x - 50) < 6.5 && Math.abs(y - 50) < 20 && Math.hypot(x - 50, Math.abs(y - 50) - 20) > 6.485; // the circles meet at X50, 20 from the center
    assert.ok((Math.min(Math.hypot(x - 35, y - 50), Math.hypot(x - 65, y - 50)) < 18.501 || between) && square > 6.485, `X${x} Y${y}`);
    triangle.forEach((p, i) => assert.ok(toLine(...p, ...triangle[(i + 1) % 3], x, y) > 6.485, `triangle at X${x} Y${y}`));
  });
}

// ------------------------------------------------------------ random pockets as programs
// Two polygons as pockets and up to two islands against point tests of their own: the
// tool never leaves the area, and every disk that fits into it is milled.
{
  let seed = 14, cut = 0, probes = 0;
  const random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const polygon = (x, y, r) => { const n = 3 + Math.floor(random() * 5); return Array.from({length: n}, (_, i) => { const a = 2 * Math.PI * (i + 0.6 * random()) / n, q = r * (0.5 + 0.5 * random()); return [+(x + q * Math.cos(a)).toFixed(3), +(y + q * Math.sin(a)).toFixed(3)]; }); };
  const inPolygon = (p, x, y) => { let inside = false; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; }); return inside; };
  for(let k = 0; k < 120; k++){
    const pockets = [polygon(-8, 0, 32)], islands = [], R = 1.5 + 5 * random(); H.TOOLS[50] = {T: 50, TYPE: 'MILL', R, R2: 0, DR: 0, DR2: 0, DL: 0};
    if(random() < 0.7) pockets.push(polygon(30 * random() - 5, 30 * random() - 15, 25));
    while(random() < 0.6 && islands.length < 2) islands.push(polygon(30 * random() - 20, 30 * random() - 15, 9));
    const body = (p, pocket) => { const ccw = random() < 0.5, list = ccw ? p : [p[0]].concat(p.slice(1).reverse()); return [`L X${p[0][0]} Y${p[0][1]} ${ccw === pocket ? 'RL' : 'RR'}`].concat(list.slice(1).map(q => `L X${q[0]} Y${q[1]}`)); };
    const both = pockets[1] && inPolygon(pockets[1], ...pockets[0][0]);
    const inside = (x, y) => (both ? pockets.every(p => inPolygon(p, x, y)) : pockets.some(p => inPolygon(p, x, y))) && !islands.some(p => inPolygon(p, x, y));
    const contours = pockets.map(p => body(p, true)).concat(islands.map(p => body(p, false))), fine = k % 3 === 2; H.TOOLS[51] = {T: 51, TYPE: 'MILL', R: 1.7 * R, R2: 0, DR: 0, DR2: 0, DL: 0};
    const code = H.program(start(50) + labels(contours.length) + def(20, {Q2: 0.9}) + def(22, {Q18: fine ? 51 : 0}) + CALL + end(contours));
    const r = H.parse(code), label = `R${R}\n${code}`, moves = flat(Array.from(r.sub).filter(s => s.srcLine === code.split('\n').indexOf(CALL)));
    assert.deepStrictEqual(messages(H.validate(code), 'err'), messages(r.resultProblems, 'err'), label);
    if(!moves.length){ assert.ok(messages(r.resultProblems).some(m => /does not fit|nothing is left|left no material/.test(m)), label); continue; }
    cut++;
    moves.forEach(s => { for(const t of [0.5, 1]) for(let i = 0; i < 12; i++) assert.ok(inside(s.from.x + t * (s.to.x - s.from.x) + (R - 0.011) * Math.cos(i * Math.PI / 6), s.from.y + t * (s.to.y - s.from.y) + (R - 0.011) * Math.sin(i * Math.PI / 6)), `contour damaged at X${s.to.x} Y${s.to.y} ${label}`); });
    if(fine) continue; // the voxel runs below show that coarse and fine roughing leave nothing
    const edges = pockets.concat(islands).flatMap(p => p.map((a, i) => [a, p[(i + 1) % p.length]]));
    for(let i = 0; i < 1000; i++){
      const x = 100 * random() - 50, y = 100 * random() - 50;
      if(!inside(x, y) || edges.some(e => toLine(e[0][0], e[0][1], e[1][0], e[1][1], x, y) < R)) continue;
      const a = 2 * Math.PI * random(), px = x + R * Math.cos(a), py = y + R * Math.sin(a); probes++;
      assert.ok(moves.some(s => toLine(s.from.x, s.from.y, s.to.x, s.to.y, px, py) < R + 0.02), `material left at X${px} Y${py} ${label}`);
    }
  }
  assert.ok(cut > 80 && probes > 3000, `${cut} pockets, ${probes} probes`);
}

// ------------------------------------------------------------ on the voxel model
// Plays the program and compares the stock with an area given by hand: `centers` says
// where the tool center may be, `rim` are points on the edge of that area.
function mill(label, before, contours, checks){
  const code = ['BEGIN PGM POCKET MM', 'BLK FORM 0.1 Z X-50 Y-50 Z+0', 'BLK FORM 0.2 X+50 Y+50 Z+20', before + end(contours), 'END PGM POCKET MM'].join('\n');
  const s = S.context(code);
  s.toolLibrary.push(Object.assign({}, s.toolLibrary[0], {T: 28, R: 10, NAME: 'D20'}), Object.assign({}, s.toolLibrary[0], {T: 31, R: 5, ANGLE: 5, LCUTS: 20, NAME: 'D10A'}));
  assert.deepStrictEqual(messages(s.validateProgram(code), 'err'), [], `${label}: validator`);
  s.prog = s.parseProgram(code); s.sub = s.prog.sub;
  assert.deepStrictEqual(messages(s.prog.problems, 'err'), [], `${label}: parser`);
  s.latchSimWarning = text => assert.fail(`${label}: ${text}`);
  s.vxInit(s.prog);
  for(let ticks = 0; s.mode !== 'done' && ticks < 60000; ticks++){ s.advance(1000); if(s.mode === 'paused') s.mode = 'running'; }
  assert.strictEqual(s.mode, 'done', `${label}: runs to the end`);
  assert.deepStrictEqual(s.hits, [], `${label}: no rapid move through material`);
  const v = s.VX, tol = 1.01 * Math.max(v.dx, v.dy), wrong = {left: 0, extra: 0, deep: 0}, R = checks.radius || 5;
  const rim = checks.rim.filter(p => checks.centers(p[0], p[1], 1e-6)); assert.ok(rim.length > 50, label);
  const stock = (ix, iy, z) => v.grid[(Math.round((z - v.oz) / v.dz) * v.ny + iy) * v.nx + ix];
  for(let iy = 1; iy < v.ny - 1; iy++) for(let ix = 1; ix < v.nx - 1; ix++){
    const x = v.ox + ix * v.dx, y = v.oy + iy * v.dy;
    let gap = -R; if(!checks.centers(x, y, 0)){ gap = Infinity; for(const p of rim) gap = Math.min(gap, Math.hypot(x - p[0], y - p[1]) - R); }
    if(gap < -tol && stock(ix, iy, 15 + 1.5 * v.dz)) wrong.left++;
    if(gap > tol && !stock(ix, iy, 15 + 1.5 * v.dz)) wrong.extra++;
    if(!stock(ix, iy, 15 - 1.5 * v.dz)) wrong.deep++;
  }
  return wrong;
}
const ZERO = {left: 0, extra: 0, deep: 0}, ring = (x, y, r) => Array.from({length: 720}, (_, i) => [x + r * Math.cos(i * Math.PI / 360), y + r * Math.sin(i * Math.PI / 360)]);
const frame = (x0, y0, x1, y1) => Array.from({length: 201}, (_, i) => i / 200).flatMap(t => [[x0 + t * (x1 - x0), y0], [x0 + t * (x1 - x0), y1], [x0, y0 + t * (y1 - y0)], [x1, y0 + t * (y1 - y0)]]);
const within = (x, y, cx, cy, r, e) => Math.hypot(x - cx, y - cy) <= r + e, clear = (x, y, cx, cy, r, e) => Math.hypot(x - cx, y - cy) >= r - e;
const plain = (count, changes, data, tool = 1) => start(tool) + labels(count) + def(20, data) + def(22, changes) + CALL;
// A square 60 with an island R8 at X10: the tool center within 25, 13 away from X10.
const islandCase = {centers: (x, y, e) => Math.abs(x) <= 25 + e && Math.abs(y) <= 25 + e && clear(x, y, 10, 0, 13, e), rim: frame(-25, -25, 25, 25).concat(ring(10, 0, 13))};
const WITH = [rect(-30, -30, 30, 30), island(10, 0, 8)];
assert.deepStrictEqual(mill('pocket with an island', plain(2), WITH, islandCase), ZERO);
assert.deepStrictEqual(mill('two infeeds, up-cut', plain(2, {Q10: 3}, {Q9: -1}), WITH, islandCase), ZERO);
assert.deepStrictEqual(mill('plunging on a helix', plain(2, {Q19: 200}, {}, 31), WITH, islandCase), ZERO);
// Two circles R20 at X-12 and X+12: sum, intersection and difference.
const two = {rim: ring(-12, 0, 15).concat(ring(12, 0, 15))}, left = from => circle(-12, 0, 20, 'RL', 'DR+', from), right = circle(12, 0, 20);
const sumCase = Object.assign({}, two, {centers: (x, y, e) => within(x, y, -12, 0, 15, e) || within(x, y, 12, 0, 15, e) || Math.hypot(x, Math.abs(y) - 16) >= 5 - e && Math.abs(x) < 4 && Math.abs(y) < 14,
  rim: two.rim.concat(ring(0, 16, 5), ring(0, -16, 5))});
assert.deepStrictEqual(mill('sum', plain(2), [left(-32), right], sumCase), ZERO);
assert.deepStrictEqual(mill('intersection', plain(2), [left(8), right], Object.assign({}, two, {centers: (x, y, e) => within(x, y, -12, 0, 15, e) && within(x, y, 12, 0, 15, e)})), ZERO);
assert.deepStrictEqual(mill('difference', plain(2), [left(-32), island(12, 0, 20, -8)],
  {centers: (x, y, e) => within(x, y, -12, 0, 15, e) && clear(x, y, 12, 0, 25, e), rim: ring(-12, 0, 15).concat(ring(12, 0, 25))}), ZERO);
assert.deepStrictEqual(mill('rotated and shifted in the subcontour', start() + 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n' + labels(1) + def(20) + def(22) + CALL,
  [['CYCL DEF 7.0 DATUM SHIFT', 'CYCL DEF 7.1 X+10'].concat(rect(-20, -10, 20, 10))], {centers: (x, y, e) => Math.abs(x) <= 5 + e && Math.abs(y - 10) <= 15 + e, rim: frame(-5, -5, 5, 25)}), ZERO);
// Coarse with T28, then T1 with Q18: together as if T1 had milled the whole pocket.
const fine = Q404 => start(28) + labels(2) + def(20) + def(22) + CALL + '\n' + start(1) + def(22, {Q18: 28, Q404}) + CALL;
assert.deepStrictEqual(mill('fine roughing along the contour', fine(0), WITH, islandCase), ZERO);
assert.deepStrictEqual(mill('fine roughing with retraction', fine(1), WITH, islandCase), ZERO);
// The checks themselves must see material that stays, a damaged contour and a wrong depth.
assert.ok(mill('probe', plain(2, {}, {Q3: 2}), WITH, islandCase).left > 100, 'allowance of 2 mm');
assert.ok(mill('probe', plain(2, {}, {Q3: -2}), WITH, islandCase).extra > 100, 'contour damaged by 2 mm');
assert.ok(mill('probe', plain(2, {}, {Q1: -7}), WITH, islandCase).deep > 100, '2 mm too deep');
assert.ok(mill('probe', plain(1), [WITH[0]], islandCase).extra > 100, 'the island is missing');
assert.ok(mill('probe', plain(2, {}, {}, 28), WITH, islandCase).left > 20, 'coarse tool alone');

console.log('M14 contour pocket tests passed');
