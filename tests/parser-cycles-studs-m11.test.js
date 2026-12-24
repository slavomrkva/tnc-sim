// Stud cycles (milestone M11): Cycles 256 RECTANGULAR STUD and 257 CIRCULAR STUD
// in the parser, the validator, the cycle tables and on the voxel model.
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
const at = (point, x, y, z, msg, eps) => {
  near(point.x, x, `${msg} X`, eps); near(point.y, y, `${msg} Y`, eps); if(z !== null) near(point.z, z, `${msg} Z`, eps);
};
const messages = (list, sev) => Array.from(list).filter(p => p.sev === sev).map(p => p.msg);
const without = (source, ...keys) => Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));
const H45 = Math.SQRT1_2;

// Surface Z+20 of the harness blank; tool T1: R5, RCUTS 4, no LCUTS.
const P256 = {Q218: 60, Q424: 76, Q219: 20, Q425: 40, Q220: 0, Q368: 0, Q224: 0, Q367: 0, Q207: 500, Q351: 1, Q201: -12,
  Q202: 5, Q206: 150, Q200: 2, Q203: 20, Q204: 50, Q370: 1, Q437: 0, Q215: 0, Q369: 0, Q338: 0, Q385: 700};
const P257 = Object.assign({Q223: 40, Q222: 60}, without(P256, 'Q218', 'Q424', 'Q219', 'Q425', 'Q220', 'Q224', 'Q367', 'Q437'), {Q376: 0});
const P221 = {Q225: -20, Q226: 0, Q237: 100, Q238: 0, Q242: 2, Q243: 1, Q224: 0, Q200: 2, Q203: 20, Q204: 50, Q301: 1};
const BASE = {256: P256, 257: P257, 221: P221};
const order = num => num === 257 ? ['Q223', 'Q222', 'Q368', 'Q207', 'Q351', 'Q201', 'Q202', 'Q206', 'Q200', 'Q203', 'Q204', 'Q370', 'Q376',
  'Q215', 'Q369', 'Q338', 'Q385'] : Object.keys(BASE[num]);
const def = (num, changes = {}) => {
  const values = Object.assign({}, BASE[num], changes);
  return `CYCL DEF ${num} ;TEST\n` + order(num).concat(Object.keys(changes).filter(q => !order(num).includes(q)))
    .filter(q => values[q] !== undefined).map(q => `  ${q}=${values[q]} ;TEXT`).join('\n') + '\n';
};
const start = (tool = 1, m = 'M3') => `TOOL CALL ${tool} Z S1000 F200\nL X+0 Y+0 Z+90 R0 FMAX ${m}\n`;
const signed = value => (value < 0 ? '' : '+') + value;
const call = (x = 0, y = 0) => `L X${signed(x)} Y${signed(y)} R0 FMAX M99`;

function run(body){
  const code = H.program(body), result = H.parse(code);
  result.sub = Array.from(result.sub);
  result.checks = Array.from(H.validate(code));
  result.lines = code.split('\n');
  result.of = text => { // all segments of the blocks with this text
    const lines = result.lines.map((l, i) => l.trim() === text ? i : -1).filter(i => i >= 0);
    assert.ok(lines.length, `block "${text}" exists`);
    return result.sub.filter(s => lines.includes(s.srcLine));
  };
  return result;
}
// Runs a program that must give exactly these parser warnings and nothing else.
function ok(body, msg, warnings = []){
  const r = run(body);
  assert.deepStrictEqual(r.checks.map(p => p.msg), [], `${msg}: validator`);
  assert.deepStrictEqual(messages(r.resultProblems, 'err'), [], `${msg}: parser`);
  const found = messages(r.resultProblems, 'warn');
  assert.strictEqual(found.length, warnings.length, `${msg}: ${JSON.stringify(found)}`);
  warnings.forEach((w, i) => assert.ok(w.test(found[i]), `${msg}: ${found[i]}`));
  r.sub.forEach((s, i) => { if(i) at(s.from, r.sub[i - 1].to.x, r.sub[i - 1].to.y, r.sub[i - 1].to.z, `${msg}: continuous`); });
  return r;
}
// The message must appear once in Problems, at this block, and nothing may be cut.
function rejects(body, block, pattern, msg){
  const r = run(body), line = r.lines.findIndex(l => l.trim() === block);
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  const all = [...new Set(r.checks.concat(r.resultProblems).filter(p => p.sev === 'err').map(p => `${p.line}|${p.msg}`))];
  assert.deepStrictEqual(all.filter(text => pattern.test(text)).map(text => parseInt(text, 10)), [line], `${msg}: ${JSON.stringify(all)}`);
  assert.ok(r.sub.every(s => s.rapid || s.to.z > 20), `${msg}: nothing is cut`);
}
const cuts = segments => segments.filter(s => !s.rapid);
const depths = segments => [...new Set(cuts(segments).map(s => +s.to.z.toFixed(6)))].filter(z => z < 20);
const atDepth = (segments, z) => cuts(segments).filter(s => Math.abs(s.to.z - z) < 1e-6 && Math.abs(s.from.z - z) < 1e-6);
const ends = segments => segments.flatMap(s => [s.from, s.to]);
const extent = (segments, axis) => [Math.min(...ends(segments).map(p => p[axis])), Math.max(...ends(segments).map(p => p[axis]))];
const descents = segments => segments.filter(s => s.to.z < s.from.z - 1e-9 && s.to.z < 22);
// Twice the area enclosed by a path: positive = counterclockwise.
const turn = segments => segments.reduce((sum, s) => sum + s.from.x * s.to.y - s.from.y * s.to.x, 0);
const last = segments => segments[segments.length - 1].to;
// Points of the path on the positive X axis: the start edge of Q437=0 and Q376=0.
const onAxis = segments => [...new Set(ends(segments).filter(p => Math.abs(p.y) < 1e-9 && p.x > 0).map(p => +p.x.toFixed(6)))].sort((a, b) => a - b);
// The start position: the last rapid move at the height of the call (Z+90).
const startAt = segments => segments.filter(s => s.rapid && Math.abs(s.to.z - 90) < 1e-9 && Math.abs(s.from.z - 90) < 1e-9).pop().to;

// ------------------------------------------------ Cycle 256: run of p. 208
{
  const s = ok(start() + def(256) + call(), '256 basic').of(call());
  assert.deepStrictEqual(depths(s), [15, 10, 8], 'infeeds Q202 down to Q203 + Q201');
  // Start 2 mm to the right of the blank (p. 208): 38 + 2 + R5.
  at(s[0].to, 45, 0, 90, 'to the start position at the height of the call');
  at(s[1].to, 45, 0, 22, 'FMAX to the set-up clearance');
  assert.ok(s[0].rapid && s[1].rapid && !s[2].rapid, 'rapid to Q200, then feed');
  at(s[2].to, 45, 0, 15, 'plunge beside the blank'); near(s[2].feed, 150, 'Q206 to the first depth');
  const level = atDepth(s, 8), x = extent(level, 'x'), y = extent(level, 'y');
  // Blank 76 x 40, stud 60 x 20: 8 and 10 mm per side, two laps of 4 and 5 mm.
  near(x[0], -39, 'first lap -X'); near(x[1], 45, 'start'); near(y[0], -20, 'first lap -Y'); near(y[1], 20, 'first lap +Y');
  assert.deepStrictEqual(onAxis(level), [35, 37, 39, 45], 'start, two laps and the departure 2 mm beside the stud');
  assert.ok(level.every(s => s.feed === 500), 'Q207 on the whole level');
  assert.ok(level.every(s => Math.hypot(Math.max(Math.abs(s.to.x) - 30, 0), Math.max(Math.abs(s.to.y) - 10, 0)) >= 5 - 1e-6), 'never inside stud + R');
  for(const [px, py] of [[35, 0], [-35, 0], [0, 15], [0, -15], [30, 15], [-30, -15], [35, 10], [-35, -10]])
    assert.ok(level.some(s => Math.abs(s.to.x - px) < 1e-6 && Math.abs(s.to.y - py) < 1e-6), `last lap through ${px} ${py}`);
  assert.ok(turn(level) < 0, 'climb milling with M3 runs clockwise around the stud');
  // Between the infeeds: up by Q200, back to the start, down again (p. 208, steps 5-6).
  const between = s.filter(seg => seg.rapid && seg.to.z < 22 && seg.from.z < 22);
  assert.ok(between.length >= 4, 'retract and return at the set-up clearance above the level');
  at(last(s), 37, 0, 70, 'end beside the stud at the 2nd set-up clearance (p. 208, step 8)');
  assert.deepStrictEqual(descents(s).map(d => +d.to.z.toFixed(6)), [15, 10, 8], 'one plunge per infeed, at the start position');
  assert.ok(descents(s).every(d => Math.abs(d.to.x - 45) < 1e-9 && Math.abs(d.to.y) < 1e-9), 'plunges beside the blank');
}
{ // Stepover Q370 x R (p. 212): constant on each side.
  const level = atDepth(ok(start() + def(256, {Q370: 0.5}) + call(), '256 Q370').of(call()), 8);
  assert.deepStrictEqual(onAxis(level), [35, 37, 39, 41, 45], 'four laps of 2 mm in X and 2.5 mm in Y');
  assert.deepStrictEqual(extent(level, 'y'), [-22.5, 22.5]);
}
{ // A square stud with Q370 = 1.9: two laps of 9 mm would leave the corners between
  // them (gap 12.7 mm > 2R), so there are three (owner's decision 2026-12-22).
  const c = H.makeContext(), blank = c.studShape(38, 38, 0, 0), stud = c.studShape(20, 20, 0, 0);
  assert.strictEqual(c.studLapCount(blank, stud, 5, 9.5, 0), 3);
  assert.strictEqual(c.studLapCount(c.studShape(38, 0, 0, 0), c.studShape(20, 0, 0, 0), 5, 9.5, 0), 2, 'no corner, no extra lap');
  near(c.studGap(blank, c.studBlend(blank, stud, 0.5)), Math.hypot(9, 9), 'gap of the corner');
  const level = atDepth(ok(start() + def(256, {Q218: 40, Q219: 40, Q424: 76, Q425: 76, Q370: 1.9}) + call(), '256 corners').of(call()), 8);
  assert.deepStrictEqual(onAxis(level), [25, 27, 31, 37, 45]);
}
{ // From a corner (Q437 = 1 to 4) on a spiral (p. 208, step 4).
  const corners = {1: [-1, -1], 2: [1, -1], 3: [1, 1], 4: [-1, 1]};
  for(const [q437, [sx, sy]] of Object.entries(corners)){
    const s = ok(start() + def(256, {Q437: +q437}) + call(), `256 Q437=${q437}`).of(call());
    at(startAt(s), sx * (38 + 7 * H45), sy * (20 + 7 * H45), 90, `Q437=${q437}: start 2 mm beside the blank corner`);
    at(last(s), sx * (30 + 7 * H45), sy * (10 + 7 * H45), 70, `Q437=${q437}: end 2 mm beside the stud corner`);
    const level = atDepth(s, 8);
    assert.ok(turn(level) < 0, `Q437=${q437}: clockwise`);
    // The spiral never moves outwards: the distance from the stud only shrinks.
    const distance = p => Math.hypot(Math.max(Math.abs(p.x) - 30, 0), Math.max(Math.abs(p.y) - 10, 0));
    // From the blank + 2 mm (10 and 12 mm per side): three turns, then the closed lap.
    const d = level.map(seg => distance(seg.to)), reached = d.findIndex(v => v <= 5 + 1e-6);
    near(H.revolutions(level), 4, `Q437=${q437}: three spiral turns and one lap`, 0.05);
    assert.ok(reached > 100, `Q437=${q437}: the spiral reaches the stud late`);
    assert.ok(d.every(v => v >= 5 - 1e-6), `Q437=${q437}: never inside stud + R`);
    assert.ok(d.slice(reached, -20).every(v => Math.abs(v - 5) < 1e-6), `Q437=${q437}: closed lap on the stud`);
  }
}
{ // Q367 and Q224 (pp. 210-211): the tool position at the call, the rotation about it.
  const a = ok(start() + def(256, {Q367: 1}) + call(-30, -10), '256 Q367=1').of(call(-30, -10));
  at(startAt(a), 45, 0, 90, 'Q367=1: the stud center is up and right of the call');
  at(last(a), 37, 0, 70, 'Q367=1: end');
  const b = ok(start() + def(256, {Q367: 3}) + call(30, 10), '256 Q367=3').of(call(30, 10));
  at(last(b), 37, 0, 70, 'Q367=3: end');
  const r = ok(start() + def(256, {Q224: 30}) + call(), '256 Q224').of(call());
  const c30 = Math.cos(Math.PI / 6), s30 = Math.sin(Math.PI / 6);
  at(startAt(r), 45 * c30, 45 * s30, 90, 'Q224: start rotated');
  at(last(r), 37 * c30, 37 * s30, 70, 'Q224: end rotated');
  const both = ok(start() + def(256, {Q224: 90, Q367: 1}) + call(10, -30), '256 Q224 + Q367').of(call(10, -30));
  at(last(both), 0, 37, 70, 'rotation about the corner where the tool stands', 1e-6);
}
{ // Corner radius and chamfer (Q220, p. 210).
  const round = atDepth(ok(start() + def(256, {Q220: 4}) + call(), '256 radius').of(call()), 8);
  assert.ok(round.some(s => Math.abs(Math.hypot(s.to.x - 26, s.to.y - 6) - 9) < 1e-6 && s.to.x > 30), 'arc R4 + R5 about the corner');
  assert.ok(round.every(s => Math.hypot(Math.max(Math.abs(s.to.x) - 26, 0), Math.max(Math.abs(s.to.y) - 6, 0)) >= 9 - 1e-6), 'no gouge at the radius');
  const chamfer = atDepth(ok(start() + def(256, {Q220: -4}) + call(), '256 chamfer').of(call()), 8);
  // The chamfer line x + y = 36 lies R away from the tool center: x + y = 36 + 5 * sqrt(2).
  assert.ok(chamfer.some(s => Math.abs(s.to.x + s.to.y - 36 - 5 * Math.SQRT2) < 1e-6 && s.to.x > 27 && s.to.y > 7), 'chamfer edge');
  // Exact distance from the outline of the chamfered stud 60 x 20 (chamfer leg 4).
  const octagon = (a, b, c) => [[a, c - b], [a, b - c], [a - c, b], [c - a, b], [-a, b - c], [-a, c - b], [c - a, -b], [a - c, -b]];
  const fromOutline = (p, outline = octagon(30, 10, 4)) => Math.min(...outline.map((a, i) => {
    const b = outline[(i + 1) % 8], ex = b[0] - a[0], ey = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p.x - a[0]) * ex + (p.y - a[1]) * ey) / (ex * ex + ey * ey)));
    return Math.hypot(p.x - a[0] - t * ex, p.y - a[1] - t * ey);
  }));
  assert.ok(chamfer.every(s => fromOutline(s.to) >= 5 - 1e-6), 'no gouge at the chamfer');
  assert.ok(chamfer.some(s => Math.abs(fromOutline(s.to) - 5) < 1e-6 && s.to.x > 27 && s.to.y > 7), 'touches the chamfer');
  // A negative allowance moves every edge 1 mm inwards, the chamfer too: x + y = 36 - sqrt(2).
  const smaller = atDepth(ok(start() + def(256, {Q220: -4, Q368: -1}) + call(), '256 chamfer, Q368<0').of(call()), 8);
  assert.ok(smaller.some(s => Math.abs(s.to.x + s.to.y - (36 - Math.SQRT2) - 5 * Math.SQRT2) < 1e-6 && s.to.x > 26 && s.to.y > 6), 'chamfer 1 mm inwards');
  assert.ok(smaller.every(s => fromOutline(s.to, octagon(29, 9, 4 - (2 - Math.SQRT2))) >= 5 - 1e-6), 'no gouge of the smaller stud');
}

// ------------------------------------------------ Cycle 257: run of p. 214
{
  const s = ok(start() + def(257) + call(), '257 basic').of(call());
  assert.deepStrictEqual(depths(s), [15, 10, 8]);
  at(startAt(s), 37, 0, 90, 'Q376=0: start 2 mm outside the blank on +X');
  at(last(s), 27, 0, 70, 'Q376=0: end 2 mm beside the stud');
  const level = atDepth(s, 8), radius = p => Math.hypot(p.x, p.y);
  // From 32 + R to 20 + R: 12 mm, three turns of 4 mm, then the closed circle.
  near(H.revolutions(level), 4, 'three spiral turns and one full circle', 0.03);
  const r = level.map(seg => radius(seg.to)), reached = r.findIndex(v => v <= 25 + 1e-6);
  assert.ok(r.slice(0, reached).every((v, i) => !i || v <= r[i - 1] + 1e-6), 'the spiral only moves inwards');
  near(radius(level[0].from), 37, 'it starts at the start position');
  assert.ok(level.every(seg => radius(seg.to) >= 25 - 1e-6), 'never inside the stud');
  assert.ok(turn(level) < 0, 'climb with M3: clockwise');
  for(const [q376, angle] of [[90, 90], [-1, 0], [225, 225], [-0.5, -0.5]]){
    const r = ok(start() + def(257, {Q376: q376}) + call(), `257 Q376=${q376}`).of(call());
    const a = angle * Math.PI / 180;
    at(startAt(r), 37 * Math.cos(a), 37 * Math.sin(a), 90, `Q376=${q376}: start`);
    at(last(r), 27 * Math.cos(a), 27 * Math.sin(a), 70, `Q376=${q376}: end`);
  }
  // The examples of the older manuals use a blank as large as the stud.
  const same = atDepth(ok(start() + def(257, {Q222: 40}) + call(), '257 blank = stud').of(call()), 8);
  assert.ok(same.every(seg => radius(seg.to) >= 25 - 1e-6 && radius(seg.to) <= 27 + 1e-6), 'one circle on the stud');
}

// ------------------------------------------------ direction, feeds, operations
{
  const level = (body, x = 0) => atDepth(ok(body, 'direction').of(call(x)), 8);
  assert.ok(turn(level(start() + def(256, {Q351: -1}) + call())) > 0, 'up-cut with M3: counterclockwise');
  assert.ok(turn(level(start() + def(256, {Q351: 0}) + call())) < 0, 'Q351=0 is climb');
  assert.ok(turn(level(start(1, 'M4') + def(256) + call())) > 0, 'climb with M4: counterclockwise');
  assert.ok(turn(level(start() + def(257, {Q351: -1}) + call())) > 0, '257 up-cut with M3');
  // Cycle 8 mirrors X: the physical direction stays climb milling.
  const mirrored = level(start() + 'CYCL DEF 8.0 MIRROR IMAGE\nCYCL DEF 8.1 X\n' + def(256, {Q437: 1}) + call());
  assert.ok(turn(mirrored) < 0, 'mirrored: still clockwise');
}
{
  const s = ok(start() + def(256, {Q207: 'FAUTO', Q206: 'FMAX', Q385: 'AUTO', Q368: 0.5, Q369: 0.4}) + call(), '256 FAUTO FMAX').of(call());
  assert.ok(descents(s).every(d => d.rapid), 'Q206=FMAX: plunges at rapid traverse');
  assert.ok(atDepth(s, 15).every(seg => seg.feed === 200), 'FAUTO = feed of the TOOL CALL');
  assert.ok(atDepth(s, 8).every(seg => seg.feed === 200), 'Q385=AUTO on the floor');
  const older = ok(start() + def(256, {Q215: undefined, Q369: undefined, Q338: undefined, Q385: undefined, Q368: 0.5}) + call(),
    '256 of the older manuals (no Q215, Q369, Q338, Q385)').of(call());
  assert.deepStrictEqual(depths(older), [15, 10, 8], 'roughing only, as Q215=0 without finishing allowances');
  assert.deepStrictEqual(onAxis(atDepth(older, 8)), [35.5, 37.5, 39.25, 45], 'leaves Q368');
  const old257 = ok(start() + def(257, {Q215: undefined, Q369: undefined, Q338: undefined, Q385: undefined}) + call(), '257 older').of(call());
  assert.deepStrictEqual(depths(old257), [15, 10, 8]);
}
{ // Q215, Q368, Q369, Q338 (pp. 209, 212): side first, then the floor in one infeed.
  const all = ok(start() + def(256, {Q368: 0.5, Q369: 0.4, Q338: 5}) + call(), '256 Q215=0').of(call());
  assert.deepStrictEqual(depths(all), [15, 10, 8.4, 8], 'roughing down to the floor allowance, floor in one infeed');
  const walls = cuts(all).filter(seg => seg.feed === 700 && seg.to.z > 8.2);
  assert.deepStrictEqual([...new Set(walls.map(seg => +seg.to.z.toFixed(6)))], [15, 10, 8.4], 'side in Q338 infeeds');
  assert.ok(walls.some(seg => Math.abs(seg.to.x - 35) < 1e-9 && Math.abs(seg.to.y) < 1e-9), 'side finished on the contour');
  assert.ok(atDepth(all, 8.4).filter(seg => seg.feed === 500).every(seg => Math.hypot(Math.max(Math.abs(seg.to.x) - 30, 0), Math.max(Math.abs(seg.to.y) - 10, 0)) >= 5.5 - 1e-6), 'roughing leaves Q368');
  assert.ok(atDepth(all, 8).every(seg => seg.feed === 700), 'floor at Q385');
  at(last(all), 37, 0, 70, 'end after the floor');
  // The side approach starts Q368 + 2 mm beside the stud, outside the allowance.
  const sideOnly = ok(start() + def(256, {Q215: 2, Q368: 0.5}) + call(), '256 Q215=2 side').of(call());
  assert.deepStrictEqual(depths(sideOnly), [8]);
  at(startAt(sideOnly), 37.5, 0, 90, 'finishing only: to the approach of the side');
  at(last(sideOnly), 37.5, 0, 70, 'and back there');
  assert.ok(cuts(sideOnly).every(seg => seg.feed === 700 || seg.to.z < seg.from.z), 'Q385 on the contour');
  const floorOnly = ok(start() + def(256, {Q215: 2, Q369: 0.4}) + call(), '256 Q215=2 floor').of(call());
  assert.deepStrictEqual(depths(floorOnly), [8]);
  const rough = ok(start() + def(256, {Q215: 1, Q368: 0.5, Q369: 0.4}) + call(), '256 Q215=1').of(call());
  assert.deepStrictEqual(depths(rough), [15, 10, 8.4]);
  at(last(rough), 37.5, 0, 70, 'roughing only ends 2 mm beside the allowance');
  ok(start() + def(256, {Q215: 2}) + call(), '256 nothing to finish', [/Q215=2 finishes only the allowances/]);
  // A negative allowance for side gives a smaller stud (input range p. 210).
  assert.deepStrictEqual(onAxis(atDepth(ok(start() + def(256, {Q368: -1}) + call(), '256 Q368<0').of(call()), 8)), [34, 36, 37, 40, 45]);
  // LCUTS limits the infeed (p. 209).
  const lcuts = Object.assign({}, H.TOOLS[1], {T: 41, LCUTS: 3});
  H.TOOLS[41] = lcuts;
  assert.deepStrictEqual(depths(ok(start(41) + def(256) + call(), '256 LCUTS').of(call())), [17, 14, 11, 8]);
  delete H.TOOLS[41];
  // Q201 = 0: not executed (p. 209); positive: an error without a path.
  const zero = run(start() + def(256, {Q201: 0}) + call());
  assert.ok(zero.of(call()).every(seg => seg.rapid), 'Q201=0 cuts nothing');
  assert.ok(messages(zero.checks, 'warn').some(m => /Q201 = 0/.test(m)));
  const positive = run(start() + def(256, {Q201: 5}) + call());
  assert.ok(messages(positive.checks, 'err').some(m => /Q201 depth must be negative/.test(m)), 'Q201 > 0: validator');
  assert.ok(messages(positive.resultProblems, 'err').some(m => /no cutting path generated/.test(m)), 'Q201 > 0: parser');
  assert.ok(positive.sub.every(seg => seg.rapid || seg.to.z > 20), 'Q201 > 0: nothing is cut');
}

// ------------------------------------------------ validator ranges and messages
for(const [num, changes, expected] of [
  [256, {Q424: 59}, /blank side length Q424 must not be smaller than the first side length Q218/],
  [256, {Q425: 19}, /blank side length Q425 must not be smaller than the second side length Q219/],
  [256, {Q220: 10.5}, /corner radius Q220 is larger than half the shorter side/],
  [256, {Q220: -10.5}, /chamfer Q220 is larger than half the shorter side/],
  [256, {Q218: 0}, /Q218 must be greater than 0/],
  [256, {Q370: 2}, /Q370 must be within 0.0001...1.9999/],
  [256, {Q437: 5}, /Q437 must be 0, 1, 2, 3 or 4/],
  [256, {Q367: 5}, /Q367 must be 0, 1, 2, 3 or 4/],
  [256, {Q224: 400}, /Q224 must be within -360...360/],
  [256, {Q351: 2}, /Q351 must be -1, 0 or 1/],
  [256, {Q368: -10}, /negative allowance for side Q368 removes the whole stud/],
  [256, {Q202: 0}, /Q202 must be greater than 0/],
  [257, {Q222: 39}, /blank diameter Q222 must not be smaller than the finished diameter Q223/],
  [257, {Q376: 360}, /Q376 must be within -1...359/],
  [257, {Q376: -2}, /Q376 must be within -1...359/],
  [257, {Q368: -20}, /removes the whole stud/],
  [257, {Q215: 3}, /Q215 must be 0, 1 or 2/],
  [257, {Q369: -1}, /Q369 must be within 0/]])
  rejects(start() + def(num, changes) + call(), `CYCL DEF ${num} ;TEST`, expected, `${num} ${JSON.stringify(changes)}`);
{ // N-2: programs of older controls have no Q437 and Q376 (late defaults 0 and -1).
  for(const [num, q, value] of [[256, 'Q437', 0], [257, 'Q376', -1]]){
    const old = run(start() + def(num, {[q]: undefined}) + call()), now = ok(start() + def(num, {[q]: value}) + call(), `${num} ${q}=${value}`);
    assert.deepStrictEqual(messages(old.checks.concat(old.resultProblems), 'err'), [], `${num} without ${q}`);
    assert.ok(messages(old.checks, 'warn').some(m => m.includes(`${q} is missing`)), `${num}: warning for ${q}`);
    assert.deepStrictEqual(old.of(call()).map(s => [s.to.x, s.to.y, s.to.z]), now.of(call()).map(s => [s.to.x, s.to.y, s.to.z]), `${num}: the path of ${q}=${value}`);
  }
}
{ // FMAX only for the plunging feed (pp. 211, 216); Q439 belongs to the pockets.
  for(const [changes, pattern] of [[{Q207: 'FMAX'}, /FMAX is not supported as a cycle Q value/], [{Q385: 'FMAX'}, /FMAX is not supported/],
    [{Q204: 'AUTO'}, /Q204: AUTO is not supported/]])
    assert.ok(messages(run(start() + def(256, changes) + call()).checks, 'err').some(m => pattern.test(m)), JSON.stringify(changes));
  assert.ok(messages(run(start() + def(256, {Q439: 0}) + call()).checks, 'warn').some(m => /Q439 is no parameter of this cycle/.test(m)), 'A2-2: 256 Q439');
  ok(start() + def(257, {Q206: 'FMAX', Q207: 'AUTO'}) + call(), '257 FMAX plunge, AUTO milling');
}
{ // The allowance for floor must not be greater than the depth (N-32) (tool-independent, at the call).
  const r = run(start() + def(256, {Q369: 13}) + call());
  assert.ok(messages(r.resultProblems, 'err').some(m => /Q369 must not be greater than the depth/.test(m)));
  assert.ok(r.sub.every(s => s.rapid || s.to.z > 20));
}

// ------------------------------------------------ end position, transformations, patterns
{
  const c = H.makeContext();
  for(const [num, changes] of [[256, {}], [256, {Q437: 2, Q224: 15}], [256, {Q215: 2, Q368: 0.5}], [256, {Q367: 4}],
    [257, {Q376: 135}], [257, {Q368: 0.3, Q369: 0.2}]]){
    const body = start() + def(num, changes) + call(5, -3), s = ok(body, `end ${num}`).of(call(5, -3));
    const cy = Object.assign({type: num}, BASE[num], changes);
    Object.keys(cy).forEach(q => cy[q] === undefined && delete cy[q]);
    const end = c.cycleEndPoint(cy, {x: 5, y: -3}, 5);
    at(last(s), end.x, end.y, 70, `${num} ${JSON.stringify(changes)}: cycleEndPoint`);
    // The validator follows that position: an arc about the origin through it is valid.
    const radius = Math.hypot(end.x, end.y).toFixed(9);
    ok(body + `\nCC X+0 Y+0\nC X+0 Y+${radius} DR+\n`, `${num} ${JSON.stringify(changes)}: validator position`);
  }
  assert.ok(isNaN(c.cycleEndPoint(Object.assign({type: 256}, P256), {x: 0, y: 0}, NaN).x), 'unknown tool: unknown position');
  at(c.cycleEndPoint(Object.assign({type: 256}, P256, {Q201: 0}), {x: 1, y: 2}, 5), 1, 2, null, 'Q201=0 stays');
}
{
  // Compared from the end: a transformed call can add the move to the call position.
  const same = (a, b, map, msg) => {
    assert.ok(Math.abs(a.length - b.length) <= 1, `${msg}: segment count`);
    for(let i = 1; i < Math.min(a.length, b.length); i++){
      const want = map(a[a.length - i].to);
      at(b[b.length - i].to, want.x, want.y, want.z, `${msg}: segment -${i}`);
    }
  };
  const plain = ok(start() + def(256, {Q437: 1}) + call(), 'plain').of(call());
  const shifted = ok(start() + 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+10\nCYCL DEF 7.2 Y+5\n' + def(256, {Q437: 1}) + call(), 'Cycle 7').of(call());
  same(plain, shifted, p => ({x: p.x + 10, y: p.y + 5, z: p.z}), 'Cycle 7');
  const rotated = ok(start() + 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+30\n' + def(256, {Q437: 1}) + call(), 'Cycle 10').of(call());
  const turned = ok(start() + def(256, {Q437: 1, Q224: 30}) + call(), 'Q224').of(call());
  same(turned, rotated, p => p, 'Cycle 10 = Q224');
  const mirrored = ok(start() + 'CYCL DEF 8.0 MIRROR IMAGE\nCYCL DEF 8.1 X\n' + def(256, {Q437: 1}) + call(), 'Cycle 8').of(call());
  at(startAt(mirrored), 38 + 7 * H45, -(20 + 7 * H45), 90, 'mirrored: the lower left corner is on the right');
  at(last(mirrored), 30 + 7 * H45, -(10 + 7 * H45), 70, 'mirrored end');
  // Pattern 221: the stud at both points, each from its own start position.
  const pattern = ok(start() + def(256, {Q424: 70, Q425: 30}) + def(221), '256 under 221');
  const starts = pattern.sub.filter(seg => seg.rapid && seg.to.z === 22 && seg.from.z > 22);
  assert.deepStrictEqual(starts.map(seg => [+seg.to.x.toFixed(6), +seg.to.y.toFixed(6)]), [[22, 0], [122, 0]], 'starts beside both studs');
  assert.deepStrictEqual(depths(pattern.sub), [15, 10, 8]);
  const p257 = ok(start() + def(257, {Q376: 90}) + def(221), '257 under 221');
  assert.deepStrictEqual(p257.sub.filter(seg => seg.rapid && seg.to.z === 22 && seg.from.z > 22).map(seg => [+seg.to.x.toFixed(6), +seg.to.y.toFixed(6)]), [[-20, 37], [80, 37]]);
  ok(start() + def(256) + 'L X+0 Y+0 R0 FMAX\nCYCL CALL\n', '256 CYCL CALL');
}

// ------------------------------------------------ cycle tables, help, manual example
{
  const tables = {window: {}};
  vm.createContext(tables);
  vm.runInContext(read('core/data-tables.js'), tables);
  const specs = H.makeContext().CYCLE_Q_PARAMS, app = read('web/app.js'), help = read('core/help-popups.js'), de = read('web/i18n-cycles-de.js');
  for(const num of [256, 257]){
    const cycle = tables.CYCLES.find(c => c.num === num);
    assert.deepStrictEqual(Array.from(cycle.params, p => p.q).sort(), Object.keys(specs[num].allowed).sort(), `${num}: the table has all parameters`);
    const text = `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    // The defaults are the manual's example (pp. 213, 218): Q203=0 lies on the harness blank.
    ok(start() + text.replace('Q203=+0', 'Q203=+20') + call(), `${num} with the defaults of the picker`);
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`), `the help window lists ${num}`);
    assert.ok(new RegExp(`\\b${num}: '`).test(de), `German name of ${num}`);
  }
  const ctx = H.makeContext();
  assert.ok(ctx.cycleAutoFeedParameter(256, 'Q385') && ctx.cycleAutoFeedParameter(257, 'Q206') && !ctx.cycleAutoFeedParameter(256, 'Q204'));
  assert.ok(ctx.cycleRapidParameter(256, 'Q206') && ctx.cycleRapidParameter(257, 'Q206') && !ctx.cycleRapidParameter(256, 'Q207'));
  assert.ok(/\b256, 257\b/.test(ctx.SUPPORTED_CYCLES));
}
{ // p. 236: stud 90 x 80 from the blank 100 x 100, Q369=0.1, Q338=10.
  const code = ['BEGIN PGM C210 MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-40', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL CALL 1 Z S3500 F200', 'L Z+100 R0 FMAX M3',
    def(256, {Q218: 90, Q424: 100, Q219: 80, Q425: 100, Q201: -30, Q203: 0, Q204: 20, Q369: 0.1, Q338: 10, Q385: 500}).trimEnd(),
    'L X+50 Y+50 R0 FMAX M99', 'L Z+100 R0 FMAX', 'M30', 'END PGM C210 MM'].join('\n');
  const r = H.parse(code), sub = Array.from(r.sub);
  assert.deepStrictEqual(messages(H.validate(code), 'err').concat(messages(r.resultProblems, 'err')), []);
  assert.deepStrictEqual([...new Set(sub.filter(s => !s.rapid).map(s => +s.to.z.toFixed(6)))], [-5, -10, -15, -20, -25, -29.9, -30]);
  const call6 = sub.filter(s => s.srcLine === code.split('\n').indexOf('L X+50 Y+50 R0 FMAX M99'));
  at(call6[1].to, 107, 50, 100, 'start 2 mm right of the blank');
  at(last(call6), 102, 50, 20, 'end beside the stud at Q204');
}

// -------------------------------------------------------- milled shape on the voxel model
// Signed distance to a rounded or chamfered rectangle: negative inside the stud.
function distance(x, y, [length, width, radius, angle, cx, cy, chamfer = 0]){
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const px = Math.abs((x - cx) * c + (y - cy) * s), py = Math.abs((y - cy) * c - (x - cx) * s);
  const u = px - length / 2 + radius, v = py - width / 2 + radius;
  const box = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - radius;
  return chamfer ? Math.max(box, (px + py - (length + width) / 2 + chamfer) * H45) : box;
}
// Plays the program on a blank of exactly the stud blank (nothing else around it)
// and compares the stock with the stud above and below the floor.
function mill(label, num, changes, shape, {tool = {}, x = 0, y = 0, blank} = {}){
  const values = Object.assign({}, BASE[num], changes);
  const header = num === 257
    ? `BLK FORM CYLINDER Z X${signed(x)} Y${signed(y)} Z+0\nBLK FORM 0.2 X+${values.Q222 / 2} Z+20`
    : `BLK FORM 0.1 Z X${signed((blank || [0, 0, -values.Q424 / 2])[2])} Y${signed((blank || [0, 0, 0, -values.Q425 / 2])[3])} Z+0\n` +
      `BLK FORM 0.2 X${signed((blank || [values.Q424 / 2])[0])} Y${signed((blank || [0, values.Q425 / 2])[1])} Z+20`;
  const code = ['BEGIN PGM STUD MM', header, start() + def(num, changes) + call(x, y), 'END PGM STUD MM'].join('\n'), c = S.context(code);
  Object.assign(c.toolLibrary[0], tool);
  assert.deepStrictEqual(messages(c.validateProgram(code), 'err'), [], `${label}: validator`);
  c.prog = c.parseProgram(code); c.sub = c.prog.sub;
  assert.deepStrictEqual(messages(c.prog.problems, 'err'), [], `${label}: parser`);
  const warnings = [];
  c.latchSimWarning = text => warnings.push(text);
  c.vxInit(c.prog);
  for(let ticks = 0; c.mode !== 'done' && ticks < 40000; ticks++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
  assert.strictEqual(c.mode, 'done', `${label}: runs to the end`);
  assert.deepStrictEqual(c.hits, [], `${label}: no rapid move through material`);
  assert.deepStrictEqual(warnings, [], `${label}: no warnings`);
  // Only inside the blank of the cycle (turned with Q224) must the material be gone.
  const v = c.VX, floor = 20 + values.Q201, tolerance = 0.1 * Math.max(v.dx, v.dy), inBlank = (px, py) => num === 257
    ? Math.hypot(px - x, py - y) < values.Q222 / 2 - v.dx // the cylinder blank is filled cell by cell at its rim
    : distance(px, py, [values.Q424, values.Q425, 0, shape[3], shape[4], shape[5]]) < -tolerance;
  const stock = (ix, iy, z) => v.grid[(Math.round((z - v.oz) / v.dz) * v.ny + iy) * v.nx + ix];
  const wrong = {left: 0, gouged: 0, deep: 0};
  for(let iy = 1; iy < v.ny - 1; iy++) for(let ix = 1; ix < v.nx - 1; ix++){
    const px = v.ox + ix * v.dx, py = v.oy + iy * v.dy, d = distance(px, py, shape), full = stock(ix, iy, floor + 1.5 * v.dz);
    if(d > tolerance && full && inBlank(px, py)) wrong.left++;
    if(d < -tolerance && !full) wrong.gouged++;
    if(inBlank(px, py) && !stock(ix, iy, floor - 1.5 * v.dz)) wrong.deep++;
  }
  return wrong;
}
const exact = (label, ...rest) => assert.deepStrictEqual(mill(label, ...rest), {left: 0, gouged: 0, deep: 0}, `${label}: milled stud`);
exact('256', 256, {}, [60, 20, 0, 0, 0, 0]);
exact('256 radius, turned, allowances', 256, {Q220: 6, Q224: 30, Q368: 0.3, Q369: 0.2, Q338: 5, Q424: 90, Q425: 90}, [60, 20, 6, 30, 0, 0]);
exact('256 chamfer from a corner', 256, {Q220: -5, Q437: 3}, [60, 20, 0, 0, 0, 0, 5]);
exact('256 from its lower left corner', 256, {Q367: 1, Q437: 2}, [60, 20, 0, 0, 0, 0], {x: -30, y: -10});
exact('256 largest overlap', 256, {Q218: 40, Q219: 40, Q424: 76, Q425: 76, Q370: 1.9}, [40, 40, 0, 0, 0, 0]);
exact('256 roughing only leaves Q368', 256, {Q215: 1, Q368: 1}, [62, 22, 1, 0, 0, 0]);
exact('257', 257, {}, [40, 40, 20, 0, 0, 0]);
exact('257 from 135 degrees, allowances, largest overlap', 257, {Q376: 135, Q370: 1.9, Q368: 0.3, Q369: 0.2, Q222: 76}, [40, 40, 20, 0, 0, 0]);
exact('257 up-cut, off center', 257, {Q351: -1}, [40, 40, 20, 0, 10, -5], {x: 10, y: -5});
// The probe itself must see a stud that is 2 mm too small or too large.
// A stud 1 mm too large per side shows the missing material as "gouged", one too
// small shows the material beside it as "left".
assert.ok(mill('probe', 256, {}, [62, 22, 0, 0, 0, 0]).gouged > 100);
assert.ok(mill('probe', 256, {}, [58, 18, 0, 0, 0, 0]).left > 100);
assert.ok(mill('probe', 257, {}, [42, 42, 21, 0, 0, 0]).gouged > 100);
assert.ok(mill('probe', 257, {}, [38, 38, 19, 0, 0, 0]).left > 100);

console.log('M11 stud cycle tests passed');
