// Face milling (milestone M12): Cycles 233 and 232 FACE MILLING in the parser,
// the validator, the cycle tables and on the voxel model.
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

// Harness blank X-50..+50, Y-50..+50, Z0..+20; tool T1: R5. The surface 60 x 20
// starts at the call position X-40 Y-30 (Q367=-1) and is milled from Z+20 to Z+12.
const P233 = {Q215: 0, Q389: 0, Q350: 1, Q218: 60, Q219: 20, Q227: 20, Q386: 12, Q369: 0, Q202: 5, Q370: 1, Q207: 500,
  Q385: 600, Q253: 750, Q357: 2, Q200: 2, Q204: 50, Q347: 0, Q348: 0, Q349: 0, Q220: 0, Q368: 0, Q338: 0, Q367: -1};
const P232 = {Q389: 0, Q225: -40, Q226: -30, Q227: 20, Q386: 12, Q218: 60, Q219: 20, Q202: 5, Q369: 0, Q370: 1, Q207: 500,
  Q385: 600, Q253: 750, Q200: 2, Q357: 2, Q204: 50};
const P221 = {Q225: -40, Q226: -30, Q237: 70, Q238: 0, Q242: 2, Q243: 1, Q224: 0, Q200: 2, Q203: 20, Q204: 50, Q301: 1};
const BASE = {233: P233, 232: P232, 221: P221};
const def = (num, changes = {}) => {
  const values = Object.assign({}, BASE[num], changes);
  return `CYCL DEF ${num} ;TEST\n` + Object.keys(BASE[num]).concat(Object.keys(changes).filter(q => !(q in BASE[num])))
    .filter(q => values[q] !== undefined).map(q => `  ${q}=${values[q]} ;TEXT`).join('\n') + '\n';
};
const start = (tool = 1, z = 90) => `TOOL CALL ${tool} Z S1000 F200\nL X+0 Y+0 Z+${z} R0 FMAX M3\n`;
const signed = value => (value < 0 ? '' : '+') + value;
const call = (x = -40, y = -30) => `L X${signed(x)} Y${signed(y)} R0 FMAX M99`;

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
// A program that gives exactly these parser warnings and nothing else.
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
// The message appears once in Problems, at this block, and nothing is cut.
function rejects(body, block, pattern, msg){
  const r = run(body), line = r.lines.findIndex(l => l.trim() === block);
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  const all = [...new Set(r.checks.concat(r.resultProblems).filter(p => p.sev === 'err').map(p => `${p.line}|${p.msg}`))];
  assert.deepStrictEqual(all.filter(text => pattern.test(text)).map(text => parseInt(text, 10)), [line], `${msg}: ${JSON.stringify(all)}`);
  assert.ok(r.sub.every(s => s.rapid || s.to.z > 20), `${msg}: nothing is cut`);
}
// The moves of the cycle, without the move to the call position.
const face = (num, changes, extra = '') => ok(start() + def(num, changes) + extra + call(), `${num} ${JSON.stringify(changes)}`).of(call()).slice(1);
const cuts = segments => segments.filter(s => !s.rapid);
const levels = segments => [...new Set(cuts(segments).filter(s => Math.abs(s.from.z - s.to.z) < 1e-9).map(s => +s.to.z.toFixed(6)))];
const flat = (segments, z) => segments.filter(s => Math.abs(s.from.z - z) < 1e-9 && Math.abs(s.to.z - z) < 1e-9 && !(s.from.x === s.to.x && s.from.y === s.to.y));
const last = segments => segments[segments.length - 1].to;
// Moves as [x, y] of their end, feed or 'R' for a rapid move.
const path2 = segments => segments.map(s => [+s.to.x.toFixed(4), +s.to.y.toFixed(4), s.rapid ? 'R' : s.feed]);

// ------------------------------------------------------------ Cycle 233, strategies
{ // Q389=0 (p. 226): start point 1 R + Q357 before the surface, FMAX to Q200,
  // Q207 down, paths with overtravel R + Q357, stepover at Q253, back at FMAX.
  const s = face(233, {});
  at(s[0].to, -47, -30, 90, 'to start point 1 in the plane at the current height');
  assert.ok(s[0].rapid && s[1].rapid, 'FMAX to start point 1');
  at(s[1].to, -47, -30, 22, 'FMAX to the set-up clearance');
  assert.ok(!s[2].rapid && s[2].feed === 500, 'Q207 to the first infeed');
  at(s[2].to, -47, -30, 16, 'first of two equal infeeds (8 mm, Q202=5)');
  assert.deepStrictEqual(levels(s), [16, 12], 'infeeds');
  assert.deepStrictEqual(path2(flat(s, 16)), [[27, -30, 500], [27, -25, 750], [-47, -25, 500], [-47, -20, 750], [27, -20, 500],
    [27, -15, 750], [-47, -15, 500], [-47, -10, 750], [27, -10, 500]], 'meander, stepover Q370 x R outside at Q253');
  // Back to start point 1 at FMAX over the milled surface, then the next infeed at Q253.
  const down = s.findIndex(seg => Math.abs(seg.to.z - 12) < 1e-9);
  at(s[down - 1].to, -47, -30, 22, 'start point 1 at the set-up clearance');
  assert.ok(s.slice(down - 2, down).every(seg => seg.rapid), 'up, then FMAX back to start point 1');
  assert.strictEqual(s[down].feed, 750, 'next infeed at Q253');
  at(last(s), -47, -30, 70, 'end at start point 1, 2nd set-up clearance Q227 + Q204');
}
{ // Q389=1: end point and stepover at the edge + Q357, in the material at Q207.
  const s = face(233, {Q389: 1});
  assert.deepStrictEqual(path2(flat(s, 16)), [[22, -30, 500], [22, -25, 500], [-42, -25, 500], [-42, -20, 500], [22, -20, 500],
    [22, -15, 500], [-42, -15, 500], [-42, -10, 500], [22, -10, 500]], 'Q389=1');
}
{ // Q389=2 and 3 (p. 227): every path from start point 1, up by Q200, FMAX back, down at Q253.
  for(const [strategy, end] of [[2, 27], [3, 22]]){
    const s = face(233, {Q389: strategy});
    assert.deepStrictEqual(path2(flat(s, 16)).filter(p => p[2] !== 'R'), [[end, -30, 500], [end, -25, 500], [end, -20, 500], [end, -15, 500],
      [end, -10, 500]], `Q389=${strategy}: paths in one direction`);
    const first = s.findIndex(seg => seg.to.x === end && seg.to.y === -30 && seg.to.z === 16);
    assert.deepStrictEqual(path2(s.slice(first + 1, first + 5)), [[end, -30, 'R'], [-47, -25, 'R'], [-47, -25, 750], [end, -25, 500]],
      `Q389=${strategy}: up, back at FMAX, down at Q253`);
    near(s[first + 1].to.z, 22, `Q389=${strategy}: Q200 above the level before, the next paths still stand there (N-15)`);
    near(s[first + 3].to.z, 16, `Q389=${strategy}: back at the infeed`);
  }
}
{ // Q389=4 (p. 229): spiral inwards with a constant stepover, entered tangentially.
  const s = face(233, {Q389: 4, Q386: 16});
  assert.deepStrictEqual(path2(flat(s, 16)).filter(p => p[2] !== 'R'), [[20, -30, 500], [20, -10, 500], [-40, -10, 500], [-40, -25, 500],
    [15, -25, 500], [15, -15, 500], [-35, -15, 500], [-35, -20, 500], [10, -20, 500]], 'Q389=4');
  at(s[2].to, -47, -30, 16, 'plunge at start point 1');
  at(last(s), -47, -30, 70, 'back to start point 1');
  // A narrow surface: the spiral ends on the center line along the long side.
  const t = face(233, {Q389: 4, Q386: 16, Q218: 20, Q219: 60, Q370: 1.5});
  assert.deepStrictEqual(path2(flat(t, 16)).filter(p => p[2] !== 'R'), [[-20, -30, 500], [-20, 30, 500], [-40, 30, 500], [-40, -25, 500],
    [-25, -25, 500], [-25, 25, 500], [-35, 25, 500], [-35, -20, 500], [-30, -20, 500], [-30, 20, 500]], 'Q389=4: 7.5 mm allowed, 5 mm evenly');
}
{ // Q350=2: the paths run along Y; signs of Q218 and Q219 point into the surface.
  const s = face(233, {Q350: 2, Q386: 16, Q218: 20, Q219: 60});
  assert.deepStrictEqual(path2(flat(s, 16)), [[-40, 37, 500], [-35, 37, 750], [-35, -37, 500], [-30, -37, 750], [-30, 37, 500],
    [-25, 37, 750], [-25, -37, 500], [-20, -37, 750], [-20, 37, 500]], 'Q350=2');
  const n = face(233, {Q386: 16, Q218: -60, Q219: -20, Q389: 2});
  assert.deepStrictEqual(path2(flat(n, 16)).filter(p => p[2] !== 'R'), [[-107, -30, 500], [-107, -35, 500], [-107, -40, 500], [-107, -45, 500],
    [-107, -50, 500]], 'negative side lengths: the surface lies left of and below the start corner');
  at(n[0].to, -33, -30, 90, 'start point 1 right of it');
}
{ // Q367 (p. 234): which point of the surface the tool stands on at the call.
  const cases = {'-1': [-40, -30], 0: [-70, -40], 1: [-40, -30], 2: [-100, -30], 3: [-100, -50], 4: [-40, -50]};
  for(const [place, corner] of Object.entries(cases)){
    const s = face(233, {Q367: +place, Q386: 16, Q389: 2});
    assert.deepStrictEqual(path2(flat(s, 16)).filter(p => p[2] !== 'R').map(p => p.slice(0, 2)),
      [0, 5, 10, 15, 20].map(v => [corner[0] + 67, corner[1] + v]), `Q367=${place}`);
  }
  // Without Q367 (older programs) the tool position is the start corner.
  const old = Object.assign({}, P233); delete old.Q367;
  BASE.old = old;
  const s = ok(start() + def('old').replace('CYCL DEF old', 'CYCL DEF 233') + call(), 'without Q367').of(call()).slice(1);
  assert.deepStrictEqual(path2(s), path2(face(233, {})), 'Q367 missing = -1');
}

// ------------------------------------------------------------ Cycle 233, infeeds and operations
{
  const zs = changes => levels(face(233, changes));
  assert.deepStrictEqual(zs({Q369: 0.5}), [16.25, 12.5, 12], 'roughing to Q386 + Q369, then the allowance');
  const s = face(233, {Q369: 0.5});
  assert.ok(flat(s, 12).every(seg => seg.feed === 600 || seg.feed === 750), 'the allowance at Q385');
  assert.deepStrictEqual(zs({Q369: 0.5, Q215: 1}), [16.25, 12.5], 'Q215=1 leaves Q369');
  assert.deepStrictEqual(zs({Q369: 0.5, Q215: 2}), [12], 'Q215=2 mills only the allowance');
  assert.deepStrictEqual(zs({Q202: 8}), [12], 'one infeed');
  assert.deepStrictEqual(zs({Q202: 3}), [20 - 8 / 3, 20 - 16 / 3, 12].map(z => +z.toFixed(6)), 'equal infeeds');
  ok(start() + def(233, {Q215: 2}) + call(), 'Q215=2 without allowance', [/nothing is machined/]);
  // Q227 = Q386: depth 0, the cycle is not run (p. 230).
  const r = run(start() + def(233, {Q386: 20}) + call());
  assert.deepStrictEqual(messages(r.checks, 'warn'), ['CYCL 233: Q227 = Q386 (depth 0): cycle will not execute']);
  assert.ok(r.of(call()).every(seg => seg.rapid), 'depth 0: no cycle path');
}
{ // LCUTS limits the plunging depth of 233 (p. 230), not that of 232.
  const program = num => `BEGIN PGM F MM\nBLK FORM 0.1 Z X-50 Y-50 Z+0\nBLK FORM 0.2 X+50 Y+50 Z+20\n${start()}${def(num)}${call()}\nEND PGM F MM`;
  for(const [num, want] of [[233, [17.333333, 14.666667, 12]], [232, [16, 12]]]){
    const c = S.context(program(num));
    c.toolLibrary[0].LCUTS = 3;
    const prog = c.parseProgram(program(num));
    assert.deepStrictEqual(messages(prog.problems, 'err'), []);
    assert.deepStrictEqual(levels(Array.from(prog.sub)), want, `${num}: LCUTS 3`);
  }
}

// ------------------------------------------------------------ Cycle 233, limits
{ // Wall at +X (Q347=+1): the paths stop R before it, without overtravel; meander
  // stepover along the wall in the material.
  const s = face(233, {Q347: 1, Q386: 16});
  assert.deepStrictEqual(path2(flat(s, 16)), [[15, -30, 500], [15, -25, 500], [-47, -25, 500], [-47, -20, 750], [15, -20, 500],
    [15, -15, 500], [-47, -15, 500], [-47, -10, 750], [15, -10, 500]], 'wall at +X');
  // Walls at -X and -Y: the tool plunges in the corner, with a warning.
  ok(start() + def(233, {Q347: -1, Q348: -2, Q386: 16}) + call(), 'corner', [/plunges into the material/]);
  // Walls at -X and +Y: plunge on the open -Y side, then along the wall to the corner.
  const t = face(233, {Q347: -1, Q348: 2, Q386: 16, Q368: 0.5, Q215: 1});
  at(t[0].to, -34.5, -37, 90, 'start point 1 beside the first path, R + Q357 before the open side');
  assert.deepStrictEqual(path2(flat(t, 16)).slice(0, 3), [[-34.5, -30, 500], [27, -30, 500], [27, +(-30 + 14.5 / 3).toFixed(4), 750]],
    'to the start corner, then the first path; Q368 left at the walls');
  near(Math.max(...flat(t, 16).map(seg => seg.to.y)), -15.5, 'last path R + Q368 before the +Y wall');
}
{ // Q389=2 with walls (p. 228): approach and departure arcs of Q220, the next
  // approach position at Q253 at the depth, back to the position before the cycle.
  const s = face(233, {Q389: 2, Q347: -1, Q348: 1, Q220: 3, Q386: 16});
  at(s[0].to, -35, -37, 90, 'start point 1 at the -X wall, R + Q357 before the open -Y side');
  at(s[2].to, -35, -37, 16, 'plunge at Q207 beside the first path (R + Q357 before the open side)');
  assert.strictEqual(s[2].feed, 500);
  const arcs = flat(s, 16).filter(seg => Math.abs(Math.hypot(seg.to.x + 32, seg.to.y + 33) - 3) < 1e-9);
  assert.ok(arcs.length >= 4, 'approach arc of Q220 about (-32, -33)');
  assert.ok(flat(s, 16).every(seg => seg.to.x >= -35 - 1e-9 && seg.to.x <= 15 + 1e-9), 'never closer than R to a wall');
  const returns = flat(s, 16).filter(seg => seg.feed === 750);
  assert.ok(returns.length === 8 && returns.every(seg => !seg.rapid), 'four returns at Q253 in the plane');
  at(last(s), -40, -30, 70, 'to Q204, then to the position before the cycle');
  const end = H.makeContext().cycleEndPoint(Object.assign({type: 233}, P233, {Q389: 2, Q347: -1, Q348: 1, Q220: 3, Q386: 16}), {x: -40, y: -30}, 5);
  at(end, -40, -30, null, 'cycleEndPoint of the limited run');
}
{ // Side finishing at the walls (p. 229): Q338 per infeed, finished wall at R.
  const s = face(233, {Q347: 1, Q368: 0.5, Q338: 4, Q386: 16, Q369: 0.2});
  const along = (list, floorZ) => cuts(list).filter(seg => Math.abs(seg.to.x - 15) < 1e-9 && Math.abs(seg.from.x - 15) < 1e-9 && seg.from.y !== seg.to.y && seg.to.z > floorZ + 0.1);
  const wall = along(s, 16); // the floor infeed also steps over along the wall
  assert.deepStrictEqual(wall.map(seg => [+seg.to.z.toFixed(6), seg.to.y, seg.feed]), [[16.2, -3, 600]], 'one pass along the wall at Q385');
  const deep = face(233, {Q347: 1, Q368: 0.5, Q338: 3, Q369: 0.2});
  const passes = along(deep, 12);
  assert.deepStrictEqual(passes.map(seg => +seg.to.z.toFixed(6)), [17, 14, 12.2], 'Q338=3 down to the floor allowance');
  assert.deepStrictEqual(levels(deep), [16.1, 12.2, 17, 14, 12], 'roughing to the floor allowance, the wall, then the floor');
}

// ------------------------------------------------------------ Cycle 232
{ // Positioning logic (p. 476): above Q204 first in the plane, else first up to it.
  const s = face(232, {});
  at(s[0].to, -47, -30, 90, 'from Z+90: in the plane first'); at(s[1].to, -47, -30, 22, 'then to Q200');
  const low = ok(start(1, 30) + def(232) + call(), 'from Z+30').of(call());
  at(low[0].to, -40, -30, 30, 'the call position'); at(low[1].to, -40, -30, 70, 'up to Q204');
  at(low[2].to, -47, -30, 70, 'then in the plane'); at(low[3].to, -47, -30, 22, 'then to Q200');
  assert.strictEqual(s[2].feed, 750, 'down to the first infeed at Q253');
  // Each infeed runs back the other way (p. 476).
  assert.deepStrictEqual(path2(flat(s, 12)), [[-47, -10, 500], [-47, -15, 750], [27, -15, 500], [27, -20, 750], [-47, -20, 500],
    [-47, -25, 750], [27, -25, 500], [27, -30, 750], [-47, -30, 500]], 'second infeed reversed');
  at(last(s), -47, -30, 70, 'retracted where the last path ended');
  at(s[s.findIndex(seg => seg.to.z === 12) - 1].to, 27, -10, 16, 'the tool plunges at the end of the infeed');
}
{
  const one = face(232, {Q389: 1});
  assert.deepStrictEqual(path2(flat(one, 16)).map(p => p[0]), [20, 20, -40, -40, 20, 20, -40, -40, 20], 'Q389=1: at the edge');
  assert.ok(flat(one, 16).every(seg => seg.feed === 500), 'Q389=1: stepover at Q207');
  assert.strictEqual(one[one.findIndex(seg => seg.to.z === 12)].feed, 500, 'Q389=1: plunge at the edge at Q207');
  const two = face(232, {Q389: 2});
  const first = two.findIndex(seg => seg.to.x === 27 && seg.to.y === -30 && seg.to.z === 16);
  assert.deepStrictEqual(path2(two.slice(first + 1, first + 5)), [[27, -30, 'R'], [-47, -25, 750], [-47, -25, 750], [27, -25, 500]],
    'Q389=2: up by Q200, back at Q253, down at Q253');
  assert.deepStrictEqual(path2(flat(two, 12)).filter(p => p[2] === 500).map(p => p.slice(0, 2)),
    [[-47, -10], [-47, -15], [-47, -20], [-47, -25], [-47, -30]], 'Q389=2: second infeed from the other end');
  const zero = face(232, {Q202: 0});
  assert.deepStrictEqual(levels(zero), [12], 'Q202=0: one infeed');
  assert.deepStrictEqual(levels(face(232, {Q369: 1})), [16.5, 13, 12], 'Q369 at Q385 in the last infeed');
  // A corner radius R2 reduces the stepover (p. 480): T26 R5, R2 2 + DR2 1 -> 2 mm.
  const r2 = ok(start(26) + def(232, {Q386: 16}) + call(), 'R2').of(call());
  assert.strictEqual(flat(r2, 16).filter(seg => seg.feed === 500).length, 11, '232 with R2: 11 paths 2 mm apart');
  const r2b = ok(start(26) + def(233, {Q386: 16}) + call(), 'R2 233').of(call());
  assert.strictEqual(flat(r2b, 16).filter(seg => seg.feed === 500).length, 5, '233: Q370 x R');
  // The validator follows the end position: an arc about the origin through it is valid.
  const c = H.makeContext();
  for(const changes of [{}, {Q389: 1, Q202: 4}, {Q389: 2}, {Q386: 16}]){
    const cy = Object.assign({type: 232}, P232, changes), end = c.cycleEndPoint(cy, {x: 3, y: 4}, 5, H.TOOLS[1]);
    const s = face(232, changes);
    at(last(s), end.x, end.y, 70, `232 ${JSON.stringify(changes)}: cycleEndPoint`);
    const radius = Math.hypot(end.x, end.y).toFixed(9);
    ok(start() + def(232, changes) + call() + `\nCC X+0 Y+0\nC X+0 Y+${radius} DR+\n`, `232 ${JSON.stringify(changes)}: validator position`);
  }
  for(const changes of [{}, {Q389: 4, Q367: 2}, {Q347: 1, Q215: 2, Q368: 1}]){
    const cy = Object.assign({type: 233}, P233, changes), end = c.cycleEndPoint(cy, {x: -40, y: -30}, 5, H.TOOLS[1]);
    at(last(face(233, changes)), end.x, end.y, 70, `233 ${JSON.stringify(changes)}: cycleEndPoint`);
  }
  assert.ok(isNaN(c.cycleEndPoint(Object.assign({type: 232}, P232), {x: 0, y: 0}, NaN).x), 'unknown tool: unknown position');
  at(c.cycleEndPoint(Object.assign({type: 233}, P233, {Q386: 20}), {x: 1, y: 2}, 5), 1, 2, null, 'depth 0 stays');
}

// ------------------------------------------------------------ validator
{
  const block = 'CYCL DEF 233 ;TEST', block2 = 'CYCL DEF 232 ;TEST';
  const bad = (num, changes, pattern, msg) => rejects(start() + def(num, changes) + call(), num === 233 ? block : block2, pattern, msg);
  bad(233, {Q389: 5}, /Q389 must be 0, 1, 2, 3 or 4/, 'Q389');
  bad(233, {Q350: 0}, /Q350 must be 1 or 2/, 'Q350');
  bad(233, {Q218: 0}, /Q218 side length must not be 0/, 'Q218');
  bad(232, {Q219: 0}, /Q219 side length must not be 0/, 'Q219');
  bad(233, {Q386: 21}, /Q386 must lie below the starting point Q227/, '233 Q386 above Q227');
  bad(232, {Q386: 21}, /Q386 must lie below the starting point Q227/, '232 Q386 above Q227');
  bad(233, {Q370: 2}, /Q370 must be within 0.0001...1.9999/, '233 Q370');
  bad(232, {Q370: 0.0005}, /Q370 must be within 0.001...1.999/, '232 Q370');
  bad(233, {Q347: 3}, /Q347 must be -2, -1, 0, 1 or 2/, 'Q347');
  bad(233, {Q367: 5}, /Q367 must be -1, 0, 1, 2, 3 or 4/, 'Q367');
  bad(233, {Q202: 0}, /Q202 must be greater than 0/, '233 Q202');
  bad(233, {Q253: 0}, /Q253 must be greater than 0/, 'Q253');
  bad(232, {Q207: 0}, /Q207 must be greater than 0/, '232 Q207');
  bad(233, {Q369: -1}, /Q369 must be within 0/, 'Q369');
  bad(233, {Q389: 4, Q349: -2}, /not possible with helical machining/, 'limits with Q389=4');
  // The parser refuses it too (a run without the validator, e.g. a called subprogram).
  assert.match(H.makeContext().facePlan(Object.assign({type: 233}, P233, {Q389: 4, Q349: -2}), {x: -40, y: -30, z: 90}, 5, {}).error,
    /not possible with helical machining/, 'facePlan: limits with Q389=4');
  bad(233, {Q338: undefined}, /missing required parameter Q338/, 'Q338 missing');
  // A2-2: another Q behind the last parameter is an assignment, reported as in every cycle.
  assert.deepStrictEqual(run(start() + def(232, {Q203: 0}) + call()).checks.map(p => p.msg), ['Q203 is no parameter of this cycle \u2014 read as an assignment behind the CYCL DEF 232 definition']);
  // A rejected FMAX or AUTO is reported at its own row (as in every cycle).
  rejects(start() + def(233, {Q207: 'FMAX'}) + call(), 'Q207=FMAX ;TEXT', /FMAX is not supported/, 'FMAX in Q207');
  rejects(start() + def(233, {Q202: 'FAUTO'}) + call(), 'Q202=FAUTO ;TEXT', /AUTO is not supported/, 'FAUTO in Q202');
  // Checks that need the tool or the call stand at the calling block, as for the pockets.
  rejects(start() + def(233, {Q369: 8.5}) + call(), call(), /Q369 must not be greater than the depth/, 'allowance deeper than the surface (N-32: equal is allowed)');
  rejects(start() + def(233, {Q347: 1, Q349: -1, Q218: 8}) + call(), call(), /too large for the surface between the limits/, 'tool between two walls');
  // FMAX and FAUTO where the manual allows them (pp. 232, 480).
  for(const num of [232, 233]){
    const s = face(num, {Q253: 'FMAX', Q207: 'FAUTO', Q385: 'FAUTO'});
    assert.ok(flat(s, 16).filter(seg => !seg.rapid).every(seg => seg.feed === 200), `${num}: FAUTO = TOOL CALL F`);
    assert.ok(flat(s, 16).some(seg => seg.rapid), `${num}: stepover at FMAX`);
    face(num, {Q253: 'FAUTO'});
  }
  ok(start() + def(233, {Q215: 2, Q369: 0.5, Q207: 0}) + call(), 'Q215=2 needs no Q207');
}

// ------------------------------------------------------------ transformations, patterns, CYCL CALL POS
{
  const same = (a, b, map, msg) => {
    assert.strictEqual(a.length, b.length, `${msg}: segment count`);
    a.forEach((seg, i) => { const want = map(seg.to); at(b[i].to, want.x, want.y, want.z, `${msg}: segment ${i}`); });
  };
  for(const num of [233, 232]){
    for(const changes of [{}, {Q389: 2}, ...(num === 233 ? [{Q389: 4}, {Q389: 3, Q347: 1, Q220: 2}, {Q350: 2, Q389: 1}] : [{Q389: 1}])]){
      const base = face(num, changes), msg = `${num} ${JSON.stringify(changes)}`;
      same(base, face(num, changes, 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+10\nCYCL DEF 7.2 Y-5\n'), p => ({x: p.x + 10, y: p.y - 5, z: p.z}), `${msg} datum shift`);
      same(base, face(num, changes, 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n'), p => ({x: -p.y, y: p.x, z: p.z}), `${msg} rotation`);
      same(base, face(num, changes, 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n'), p => ({x: -p.x, y: p.y, z: p.z}), `${msg} mirror`);
    }
  }
  // Pattern 221: Q200 and Q204 of the pattern apply; 233 starts at every point,
  // 232 mills the same absolute surface each time (Q225/Q226).
  const pattern = num => ok(start() + def(num, {Q386: 16}) + def(221), `${num} under 221`).sub.filter(seg => seg.srcLine >= 9);
  const p233 = pattern(233), p232 = pattern(232);
  const half = list => { const i = list.findIndex((seg, k) => k > 3 && seg.to.z > 69 && list[k + 1] && list[k + 1].to.z < 69 && list[k + 1].rapid && list[k + 1].to.z === 70) ; return i; };
  const cut233 = cuts(p233), cut232 = cuts(p232);
  assert.strictEqual(cut233.length % 2, 0); assert.strictEqual(cut232.length % 2, 0);
  const n233 = cut233.length / 2, n232 = cut232.length / 2;
  cut233.slice(0, n233).forEach((seg, i) => at(cut233[n233 + i].to, seg.to.x + 70, seg.to.y, seg.to.z, `233 at the second point ${i}`));
  cut232.slice(0, n232).forEach((seg, i) => at(cut232[n232 + i].to, seg.to.x, seg.to.y, seg.to.z, `232 at the second point ${i}`));
  void half;
  // CYCL CALL POS: Z shifts the surface Q227 and the end Q386 together.
  const pos = ok(start() + def(233) + 'CYCL CALL POS X-40 Y-30 Z-2 FMAX', 'CYCL CALL POS').of('CYCL CALL POS X-40 Y-30 Z-2 FMAX');
  assert.deepStrictEqual(levels(pos), [14, 10], 'Q227 and Q386 shifted by Z-2');
}

// ------------------------------------------------------------ tables, help, the manual's examples
{
  const tables = {window: {}};
  vm.createContext(tables);
  vm.runInContext(read('core/data-tables.js'), tables);
  const specs = H.makeContext().CYCLE_Q_PARAMS, app = read('web/app.js'), help = read('core/help-popups.js'), de = read('web/i18n-cycles-de.js');
  for(const num of [233, 232]){
    const cycle = tables.CYCLES.find(c => c.num === num);
    assert.deepStrictEqual(Array.from(cycle.params, p => p.q), Object.keys(specs[num].allowed), `${num}: the table has all parameters in order`);
    const text = `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    // The defaults are the manual's examples (pp. 235, 481); 233 with Q386=-1
    // (owner's decision 2026-12-22: the example's Q386=Q227 would not run).
    const program = `BEGIN PGM F MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+150 Y+75 Z+${num === 232 ? 2.5 : 0}\n` +
      `${start()}${text}${num === 232 ? 'CYCL CALL' : 'L X+50 Y+50 R0 FMAX M99'}\nEND PGM F MM`;
    const r = H.parse(program);
    assert.deepStrictEqual(Array.from(H.validate(program), p => p.msg).concat(messages(r.resultProblems, 'err')), [], `${num}: picker defaults`);
    // 232 (Q389=2) moves back Q200 above the infeed at Q253, so Z+2 is a level too.
    near(Math.min(...levels(Array.from(r.sub))), num === 232 ? 0 : -1, `${num}: the defaults mill down to Q386`);
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`), `the help window lists ${num}`);
    assert.ok(new RegExp(`\\b${num}: '`).test(de), `German name of ${num}`);
  }
  const ctx = H.makeContext();
  for(const num of [232, 233]){
    assert.ok(['Q207', 'Q385', 'Q253'].every(q => ctx.cycleAutoFeedParameter(num, q)) && !ctx.cycleAutoFeedParameter(num, 'Q202'), `${num}: FAUTO`);
    assert.ok(ctx.cycleRapidParameter(num, 'Q253') && !ctx.cycleRapidParameter(num, 'Q207'), `${num}: FMAX`);
  }
  assert.ok(/\b232, 233\b/.test(ctx.SUPPORTED_CYCLES));
}

// ------------------------------------------------------------ face on the voxel model
// Plays the program and checks the stock: inside the surface flat at Q386 (only
// the corners between two walls keep the tool radius), nothing below it, and
// beyond each side no cut farther than `margin` (0 at a wall).
function mill(label, num, changes, {surface, margin, tool = {}, keep = 0}){
  const values = Object.assign({}, BASE[num], changes);
  const code = ['BEGIN PGM FACE MM', 'BLK FORM 0.1 Z X-50 Y-50 Z+0', 'BLK FORM 0.2 X+50 Y+50 Z+20', start() + def(num, changes) + call(), 'END PGM FACE MM'].join('\n');
  const c = S.context(code);
  Object.assign(c.toolLibrary[0], tool);
  assert.deepStrictEqual(messages(c.validateProgram(code), 'err'), [], `${label}: validator`);
  c.prog = c.parseProgram(code); c.sub = c.prog.sub;
  assert.deepStrictEqual(messages(c.prog.problems, 'err'), [], `${label}: parser`);
  const warnings = [];
  c.latchSimWarning = text => warnings.push(text);
  c.vxInit(c.prog);
  for(let ticks = 0; c.mode !== 'done' && ticks < 60000; ticks++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
  assert.strictEqual(c.mode, 'done', `${label}: runs to the end`);
  assert.deepStrictEqual(c.hits, [], `${label}: no rapid move through material`);
  assert.deepStrictEqual(warnings, [], `${label}: no warnings`);
  const v = c.VX, tol = 1.01 * Math.max(v.dx, v.dy), floor = values.Q386 + keep, R = 5;
  const [x0, y0, x1, y1] = surface, walls = margin.map(m => m === 0);
  // The tool center reaches every point R inside a wall, so only the corners
  // between two walls keep a radius R.
  const box = [x0 + (walls[0] ? R : 0), y0 + (walls[1] ? R : 0), x1 - (walls[2] ? R : 0), y1 - (walls[3] ? R : 0)];
  const reach = (px, py) => Math.hypot(Math.max(box[0] - px, 0, px - box[2]), Math.max(box[1] - py, 0, py - box[3]));
  const stock = (ix, iy, z) => v.grid[(Math.round((z - v.oz) / v.dz) * v.ny + iy) * v.nx + ix];
  const wrong = {left: 0, deep: 0, outside: 0};
  for(let iy = 1; iy < v.ny - 1; iy++) for(let ix = 1; ix < v.nx - 1; ix++){
    const px = v.ox + ix * v.dx, py = v.oy + iy * v.dy;
    const inside = px > x0 + tol && px < x1 - tol && py > y0 + tol && py < y1 - tol;
    if(inside && (walls.some(w => w) ? reach(px, py) < R - tol : true) && stock(ix, iy, floor + 1.5 * v.dz)) wrong.left++;
    if(inside && !stock(ix, iy, floor - 1.5 * v.dz)) wrong.deep++;
    const allowed = px > x0 - margin[0] - tol && py > y0 - margin[1] - tol && px < x1 + margin[2] + tol && py < y1 + margin[3] + tol;
    if(!allowed && !stock(ix, iy, 19)) wrong.outside++;
  }
  return wrong;
}
const exact = (label, ...rest) => assert.deepStrictEqual(mill(label, ...rest), {left: 0, deep: 0, outside: 0}, `${label}: milled face`);
// Open sides: at most 2R + Q357 before the surface in the machining direction and
// beyond its end, R beside it (the outer paths run on the edges).
const AREA = [-40, -30, 20, -10], OPEN = [12, 5, 12, 5], OPEN_Y = [5, 12, 5, 12];
exact('233 Q389=0', 233, {}, {surface: AREA, margin: OPEN});
exact('233 Q389=1', 233, {Q389: 1, Q370: 1.9}, {surface: AREA, margin: OPEN});
// Q389=2/3 go back at FMAX Q200 above the level before (N-15), so also with Q200
// below the infeed of 4 the rapid stays clear of the next, still uncut row.
exact('233 Q389=2', 233, {Q389: 2, Q369: 0.4, Q200: 5}, {surface: AREA, margin: OPEN});
exact('233 Q389=3 along Y', 233, {Q389: 3, Q350: 2, Q200: 5}, {surface: AREA, margin: OPEN_Y});
exact('233 Q389=4 largest overlap', 233, {Q389: 4, Q370: 1.9999}, {surface: AREA, margin: OPEN});
exact('233 roughing only leaves Q369', 233, {Q215: 1, Q369: 1}, {surface: AREA, margin: OPEN, keep: 1});
exact('233 from the center, negative sides', 233, {Q367: 0, Q218: -60, Q219: -20}, {surface: [-70, -40, -10, -20], margin: OPEN});
exact('232 Q389=0', 232, {}, {surface: AREA, margin: OPEN});
exact('232 Q389=1', 232, {Q389: 1, Q369: 0.3}, {surface: AREA, margin: OPEN});
exact('232 Q389=2 largest overlap', 232, {Q389: 2, Q370: 1.999}, {surface: AREA, margin: OPEN});
// Walls: no cut beyond them; with Q368 and Q215=0 the walls are finished. A wall
// pass runs along the wall and starts and ends R + Q357 beyond an open side.
exact('233 wall at +X', 233, {Q347: 1}, {surface: AREA, margin: [12, 5, 0, 5]});
exact('233 walls at -X and +Y, finished', 233, {Q347: -1, Q348: 2, Q368: 0.5, Q338: 3}, {surface: AREA, margin: [0, 12, 12, 0]});
exact('233 Q389=2 between walls, finished', 233, {Q389: 2, Q347: -1, Q348: 1, Q220: 3, Q368: 0.5, Q200: 5}, {surface: AREA, margin: [0, 12, 0, 12]});
// The tool plunges R + Q357 beside the surface, on its open side (here +Y).
exact('233 wall at +X, negative sides (start corner at the wall)', 233, {Q367: 0, Q218: -60, Q219: -20, Q347: 1}, {surface: [-70, -40, -10, -20], margin: [12, 5, 0, 12]});
exact('233 Q389=3 wall at -Y, Q350=2', 233, {Q389: 3, Q350: 2, Q349: -2, Q220: 2, Q368: 0.4, Q369: 0.2, Q200: 5}, {surface: AREA, margin: [12, 0, 12, 12]});
exact('233 Q389=2 Q200 < infeed', 233, {Q389: 2}, {surface: AREA, margin: OPEN});
exact('233 Q389=3 Q200 < infeed, floor allowance', 233, {Q389: 3, Q369: 3, Q200: 1}, {surface: AREA, margin: OPEN});
// The probe itself must see a face too high, too low, too small or too large.
const probe = (changes, options) => mill('probe', 233, {}, Object.assign({surface: AREA, margin: OPEN}, options, changes));
// (the check tolerates 1.5 voxel layers, 1 mm on this blank)
assert.ok(probe({}, {keep: 2}).deep > 100, 'face 2 mm too deep');
assert.ok(probe({}, {keep: -2}).left > 100, 'face 2 mm too high');
assert.ok(probe({}, {surface: [-38, -28, 18, -12]}).outside > 50, 'surface 2 mm smaller on each side');
assert.ok(probe({}, {margin: [12, 5, 0, 5]}).outside > 50, 'a cut beyond a wall');
assert.ok(mill('probe', 233, {Q347: 1}, {surface: [-40, -30, 22, -10], margin: [12, 5, 0, 5]}).left > 20, 'a wall 2 mm farther out');

console.log('M12 face milling tests passed');
