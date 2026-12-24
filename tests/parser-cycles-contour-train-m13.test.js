// Contour train (milestone M13): Cycle 14 CONTOUR, Cycle 270 CONTOUR TRAIN DATA and
// Cycle 25 CONTOUR TRAIN in the contour reader, the parser, the validator, the cycle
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
const at = (p, x, y, z, msg, eps) => { near(p.x, x, `${msg} X`, eps); near(p.y, y, `${msg} Y`, eps); if(z !== null) near(p.z, z, `${msg} Z`, eps); };
const messages = (list, sev) => Array.from(list).filter(p => p.sev === sev).map(p => p.msg);
const c = H.makeContext();

// ------------------------------------------------------------ the contour reader
const contour = (body, q = {}) => c.slContourFromLabels(['LBL 7'].concat(body, ['LBL 0']), 7, q);
const good = (body, q) => { const r = contour(body, q); assert.deepStrictEqual(Array.from(r.problems, p => p.msg), [], body.join(' / ')); assert.ok(r.ok); return r; };
const bad = (body, line, pattern) => {
  const r = contour(body), errors = Array.from(r.problems).filter(p => p.sev === 'err');
  assert.ok(!r.ok && errors.some(p => p.line === line && pattern.test(p.msg)), `${body.join(' / ')}: ${JSON.stringify(errors)}`);
};
const SQUARE = ['L X-20 Y-20 RL', 'L X+20', 'L Y+20', 'L X-20', 'L Y-20'];
{
  const r = good(SQUARE);
  assert.ok(r.closed && r.side === 'RL' && r.elements.length === 4); near(r.area, 1600, 'counterclockwise area');
  assert.ok(!good(SQUARE.slice(0, 4)).closed, 'open contour');
  near(good(['L X-20 Y-20 RR', 'L Y+20', 'L X+20', 'L Y-20', 'L X-20']).area, -1600, 'clockwise area');
  // RND and CHF also at the starting point of a closed contour.
  const rounded = good(['L X-20 Y-20 RL', 'L X+20', 'RND R5', 'L Y+20', 'CHF 4', 'L X-20', 'L Y-20', 'RND R2']);
  near(rounded.area, 1600 - (25 + 4) * (1 - Math.PI / 4) - 8, 'RND, CHF and the corner at the start', 0.02);
  at(rounded.start, -18, -20, null, 'the start moves behind the rounding');
  // Incremental, polar, arcs, helper Q values, FN 0, decimal comma, line numbers.
  const arcs = good(['Q1 = 10', 'FN 0: Q2 = +5', 'CC X+0 Y+0', 'LP PR+Q1 PA+0 R0', 'CP PA+90 DR+', 'C X-Q1 Y+0 DR+', 'L IY-Q2', 'CR X+10 Y-5 R+10 DR+', '9 L Y+0,0']);
  assert.ok(arcs.closed); near(arcs.area, Math.PI * 100 + 100, 'two half circles and a 20 x 5 strip', 0.3);
  near(good(['CC X+0 Y+0', 'L X+10 Y+0 RR', 'CP IPA-360 DR-']).area, -Math.PI * 100, 'full circle', 0.3);
  // CT is tangent to the element before it (p. 326); no movement gives no element.
  const ct = good(['L X+0 Y+15 RL', 'L X+5 Y+20', 'CT X+5 Y+75', 'CT X+5 Y+75', 'L Y+95']);
  assert.strictEqual(ct.elements.length, 3, 'the repeated CT of the example p. 326 does not move');
  near(ct.elements[1].r, 27.5 * Math.SQRT2, 'CT radius');
  assert.ok(contour(['L X+0 Y+0 RL F200 M8', 'L X+9']).problems.length === 2, 'F and M are only a warning');
  assert.ok(contour(['L X+0 Y+0 RL F200 M8', 'L X+9']).ok);
}
bad(['L X+0 RL', 'L X+9'], 1, /both coordinates X and Y \(p\. 280\)/);
bad(['CC X+0 Y+0', 'C X+9 Y+0 DR+'], 2, /both coordinates/);
bad(['L X+0 Y+0 RL', 'L X+9 Z-5'], 2, /spindle axis Z/);
bad(['L X+0 Y+0 RL', 'L X+9 RR'], 2, /first block of the contour only/);
bad(['L X+0 Y+0 RL', 'TOOL CALL 1 Z S100'], 2, /"TOOL" is not allowed/);
bad(['APPR LT X+0 Y+0 LEN5 RL', 'L X+9'], 1, /"APPR" is not allowed/);
// CALL LBL works in a contour (see real-program-contours.test.js), its label must exist.
bad(['L X+0 Y+0 RL', 'L X+9', 'CALL LBL 3'], 3, /LBL 3 missing/);
bad(['L X+0 Y+0 RL', 'L X+Q9'], 2, /no value/);
bad(['L X+0 Y+0 RL', 'L X+9', 'RND R20', 'L Y+9'], 3, /RND does not fit/);
bad(['L X+0 Y+0 RL', 'L X+9', 'RND R2'], 3, /no following contour element/);
bad(['L X+0 Y+0 RL', 'L X+9', 'CHF 20', 'L Y+9'], 3, /CHF does not fit/);
bad(['L X+0 Y+0 RL', 'L X+10', 'CR X+20 Y+0 R+5 DR+', 'CHF 1', 'L Y+9'], 4, /between two straight lines/);
bad(['L X+0 Y+0 RL', 'L X+10', 'RND R2', 'CT X+20 Y+9'], 3, /RND before CT/);
bad(['L X+0 Y+0 RL', 'CR X+20 Y+0 R+5 DR+'], 2, /impossible/);
bad(['L X+0 Y+0 RL', 'L X+0 Y+0'], 0, /no element after its starting point/);
bad([], 0, /describes no contour/);
assert.ok(c.slContourFromLabels(['LBL 1', 'L X+0 Y+0'], 2, {}).missing);
assert.ok(/LBL 0 missing/.test(c.slContourFromLabels(['LBL 1', 'L X+0 Y+0', 'L X+5'], 1, {}).problems[0].msg));
assert.deepStrictEqual(Array.from(c.slContourLabelList('CYCL DEF 14.1 CONTOUR LABEL1 /2 /13')), [1, 2, 13]);
assert.deepStrictEqual(Array.from(c.slContourLabelList('CYCL DEF 14.1 KONTURLABEL1 /2')), [1, 2], 'German dialog language');
assert.strictEqual(c.slContourLabelList('CYCL DEF 14.1 CONTOUR LABELA'), null);

// ------------------------------------------------------------ the path of the tool center
const toolPath = (body, radius) => { const r = good(body); return [c.contourToolPath(r.elements, r.side, radius, r.closed), r]; };
const sum = chains => Array.from(chains).reduce((s, chain) => s + c.cpPathLength(chain.pieces), 0);
{
  let [p] = toolPath(SQUARE, 5);
  assert.ok(p.trimmed === null && p.chains.length === 1 && p.chains[0].closed); near(sum(p.chains), 120, 'inside: corners trimmed, also at the start');
  [p] = toolPath(['L X-20 Y-20 RR'].concat(SQUARE.slice(1)), 5);
  near(sum(p.chains), 160 + 10 * Math.PI, 'outside: an arc around each corner, also at the start');
  // An inside radius smaller than the tool: a corner that stays, no error (p. 306).
  [p] = toolPath(['L X-20 Y-20 RL', 'L X+20', 'RND R3', 'L Y+20', 'L X-20', 'L Y-20'], 5);
  assert.ok(p.trimmed > 0 && p.chains.length === 1 && p.chains[0].closed); near(sum(p.chains), 120, 'tool larger than the inside radius', 1e-3);
  // A step smaller than the tool radius: the tool rolls over its edge.
  [p] = toolPath(['L X-30 Y+0 RL', 'L X+0', 'L Y+1', 'L X+30'], 5);
  assert.ok(p.trimmed > 0 && p.chains.length === 1);
  near(sum(p.chains), 27 + 5 * Math.acos(4 / 5) + 30, 'step of 1 mm', 1e-3);
  // A passage of 8 mm between two chambers: each chamber is a path of its own.
  [p] = toolPath(['L X-30 Y-10 RL', 'L X-4', 'L Y-4', 'L X+4', 'L Y-10', 'L X+30', 'L Y+10', 'L X+4', 'L Y+4', 'L X-4', 'L Y+10', 'L X-30', 'L Y-10'], 5);
  assert.ok(p.chains.length === 2 && p.chains.every(chain => chain.closed), 'two closed paths');
  [p] = toolPath(SQUARE, 25);
  assert.strictEqual(p.chains.length, 0, 'the tool fits nowhere');
}
{ // Random star-shaped contours: the tool never comes closer than its radius, the
  // path has no gaps, and every free point of an element's offset is on it.
  let seed = 13, trimmed = 0, checked = 0;
  const random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for(let k = 0; k < 400; k++){
    const closed = random() < 0.6, m = 3 + Math.floor(random() * 7), turn = random() < 0.5 ? 1 : -1, side = random() < 0.5 ? 'RL' : 'RR', points = [];
    for(let i = 0; i < m; i++){ const a = turn * (closed ? 2 : 1.5) * Math.PI * (i + 0.6 * random()) / m, r = 8 + 40 * random(); points.push(`X${(r * Math.cos(a)).toFixed(3)} Y${(r * Math.sin(a)).toFixed(3)}`); }
    const body = [`L ${points[0]} ${side}`];
    for(let i = 1; i < m; i++){ body.push(`L ${points[i]}`); if((closed || i < m - 1) && random() < 0.4) body.push(`RND R${(0.5 + 5 * random()).toFixed(2)}`); }
    if(closed) body.push(`L ${points[0]}`);
    const r = contour(body);
    if(!r.ok) continue; // a rounding that does not fit
    const R = 1 + 9 * random(), p = c.contourToolPath(r.elements, side, R, r.closed), pieces = [], label = `R${R}: ${body.join(' / ')}`;
    const nominal = Array.from(r.elements, e => c._rcNominalPrimitive(e)), distance = q => Math.min(...nominal.map(e => c.cpDistance(q, e)));
    checked++; if(p.trimmed !== null) trimmed++;
    Array.from(p.chains).forEach(chain => {
      assert.strictEqual(chain.closed, r.closed, `closed ${label}`);
      Array.from(chain.pieces).forEach((piece, i, list) => {
        pieces.push(piece);
        if(i){ const a = c._rcPrimitiveEnd(list[i - 1]), b = c._rcPrimitiveStart(piece); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.01, `gap ${label}`); }
        for(let u = 0; u <= 10; u++) assert.ok(distance(c.cpPoint(piece, u / 10)) > R - 2e-3, `contour damaged ${label}`);
      });
    });
    Array.from(r.elements).forEach(e => {
      const o = c._rcOffsetGeom(e, side === 'RL' ? 1 : -1, R);
      if(o.type === 'line' || o.type === 'arc') for(let u = 1; u < 10; u++){ const q = c.cpPoint(o, u / 10); if(distance(q) >= R - 1e-6) assert.ok(pieces.some(t => c.cpDistance(q, t) < 3e-3), `part missing ${label}`); }
    });
  }
  assert.ok(checked > 380 && trimmed > 100, `${checked} contours, ${trimmed} with a tool too large for a part`);
}

// ------------------------------------------------------------ programs
// Harness blank X-50..+50, Y-50..+50, Z0..+20; T1: R5, T28: R10, T23: R2.
const P25 = {Q1: -10, Q3: 0, Q5: 20, Q7: 40, Q10: -5, Q11: 100, Q12: 300, Q15: 1};
const P270 = {Q390: 1, Q391: 1, Q392: 5, Q393: 90, Q394: 0};
const P221 = {Q225: -20, Q226: 0, Q237: 40, Q238: 0, Q242: 2, Q243: 1, Q224: 0, Q200: 2, Q203: 20, Q204: 50, Q301: 1};
const BASE = {25: P25, 270: P270, 221: P221};
const def = (num, changes = {}) => {
  const values = Object.assign({}, BASE[num], changes);
  return `CYCL DEF ${num} ;TEST\n` + Object.keys(values).filter(q => values[q] !== undefined).map(q => `  ${q}=${values[q]} ;TEXT`).join('\n') + '\n';
};
const LABEL = 'CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL1\n';
const start = (tool = 1, m = 'M3') => `TOOL CALL ${tool} Z S1000 F200\nL X+0 Y+0 Z+90 R0 FMAX ${m}\n`;
const end = (body = SQUARE) => `\nL Z+90 R0 FMAX\nM30\nLBL 1\n${body.join('\n')}\nLBL 0`;
function run(body){
  const code = H.program(body), result = H.parse(code);
  result.sub = Array.from(result.sub); result.checks = Array.from(H.validate(code)); result.lines = code.split('\n');
  result.of = text => { const line = result.lines.indexOf(text); assert.ok(line >= 0, text); return result.sub.filter(s => s.srcLine === line); };
  return result;
}
// Validator and parser must report exactly these warnings (and no error).
function ok(body, msg, warnings = []){
  const r = run(body), all = [...new Set(r.checks.concat(r.resultProblems).map(p => `${p.line}|${p.sev}|${p.msg}`))];
  assert.strictEqual(all.length, warnings.length, `${msg}: ${JSON.stringify(all)}`);
  warnings.forEach((w, i) => assert.ok(/\|warn\|/.test(all[i]) && w.test(all[i]), `${msg}: ${all[i]}`));
  r.sub.forEach((s, i) => { if(i) at(s.from, r.sub[i - 1].to.x, r.sub[i - 1].to.y, r.sub[i - 1].to.z, `${msg}: continuous`); });
  return r;
}
function rejects(body, block, pattern, msg){
  const r = run(body), line = r.lines.findIndex(l => l.trim() === block);
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  const all = [...new Set(r.checks.concat(r.resultProblems).filter(p => p.sev === 'err').map(p => `${p.line}|${p.msg}`))];
  assert.deepStrictEqual(all.filter(text => pattern.test(text)).map(text => parseInt(text, 10)), [line], `${msg}: ${JSON.stringify(all)}`);
  assert.ok(r.sub.every(s => s.rapid || s.to.z > 20), `${msg}: nothing is cut`);
}
const train = (changes, body, extra = '', warnings) => ok(start() + extra + LABEL + def(25, changes) + 'CYCL CALL' + end(body), JSON.stringify(changes), warnings).of('CYCL CALL');
const brief = segments => segments.map(s => [+s.to.x.toFixed(4), +s.to.y.toFixed(4), +s.to.z.toFixed(4), s.rapid ? 'R' : s.feed]);
const levels = segments => [...new Set(segments.filter(s => !s.rapid && Math.abs(s.from.z - s.to.z) < 1e-9).map(s => +s.to.z.toFixed(6)))];
const turn = (segments, z) => Math.sign(segments.filter(s => !s.rapid && s.from.z === z && s.to.z === z).reduce((a, s) => a + s.from.x * s.to.y - s.to.x * s.from.y, 0));

{ // Moves of a closed inside contour: Q7, FMAX to 2 mm above the last infeed, Q11 down,
  // the contour at Q12, up to Q7 and back to the start (order as in Cycle 276, p. 317).
  const lap = z => [[15, -15, z, 300], [15, 15, z, 300], [-15, 15, z, 300], [-15, -15, z, 300], [-15, -15, 40, 'R']];
  assert.deepStrictEqual(brief(train({})), [[-15, -15, 90, 'R'], [-15, -15, 22, 'R'], [-15, -15, 15, 100]].concat(lap(15),
    [[-15, -15, 17, 'R'], [-15, -15, 10, 100]], lap(10)), 'closed contour');
  // Q15=0: down at the end of each lap and back in the other direction.
  const zigzag = train({Q15: 0, Q1: -15}, ['L X-20 Y-20 RL', 'L X+20']);
  assert.deepStrictEqual(brief(zigzag).slice(2), [[-20, -15, 15, 100], [20, -15, 15, 300], [20, -15, 10, 100], [-20, -15, 10, 300],
    [-20, -15, 5, 100], [20, -15, 5, 300], [20, -15, 40, 'R']], 'Q15=0');
}
// Infeeds: the rest last, Q10=0 or larger than the depth in one, its sign is ignored.
assert.deepStrictEqual(levels(train({Q1: -12})), [15, 10, 8]);
assert.deepStrictEqual(levels(train({Q10: 0})), [10]);
assert.deepStrictEqual(levels(train({Q10: 50})), [10]);
assert.deepStrictEqual(levels(train({Q10: 5})), [15, 10]);
assert.deepStrictEqual(levels(train({Q5: 0, Q7: 0, Q1: -3})), [-3], 'Q5=0 and Q7=0 are values');
assert.strictEqual(train({Q1: 0}, SQUARE, '', [/Q1 = 0: cycle will not execute/]).length, 0, 'Q1=0 (p. 307)');
assert.ok(train({Q11: 'FAUTO', Q12: 'FAUTO'}).every(s => s.rapid || s.feed === 200), 'FAUTO: feed of the TOOL CALL');
{ // Q15 and the direction of the spindle: climb with M3 has the tool left of its travel.
  assert.deepStrictEqual([1, -1].map(Q15 => turn(train({Q15}), 15)), [1, -1], 'inside');
  const outside = ['L X-20 Y-20 RR'].concat(SQUARE.slice(1));
  assert.deepStrictEqual([1, -1].map(Q15 => turn(train({Q15}, outside), 15)), [-1, 1], 'outside');
  const m4 = ok(start(1, 'M4') + LABEL + def(25) + 'CYCL CALL' + end(), 'M4').of('CYCL CALL');
  assert.strictEqual(turn(m4, 15), -1, 'M4');
  // The milling type is retained if the contour is mirrored (p. 306).
  const mirrored = train({}, SQUARE.map(l => l.replace('X-20 Y-20', 'X-10 Y-20').replace('L X-20', 'L X-10')), 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n');
  assert.strictEqual(turn(mirrored, 15), 1, 'mirrored: still climb');
  assert.ok(mirrored.filter(s => !s.rapid).every(s => s.to.x <= 5 + 1e-9 && s.to.x >= -15 - 1e-9), 'mirrored to X-20..+10');
}
{ // Q3 moves the path away from the contour, also with a negative value.
  assert.deepStrictEqual(brief(train({Q3: 0.5}))[3], [14.5, -14.5, 15, 300]);
  assert.deepStrictEqual(brief(train({Q3: -0.5}))[3], [15.5, -15.5, 15, 300]);
  // R0: the tool center runs on the contour, in the programmed direction.
  assert.deepStrictEqual(brief(train({Q15: -1}, ['L X-20 Y-20 R0', 'L X+20'])).slice(2, 4), [[-20, -20, 15, 100], [20, -20, 15, 300]]);
  train({Q3: 1}, ['L X-20 Y-20', 'L X+20'], '', [/Q3 has no effect/]);
}
{ // Cycle 270: approach and departure on the side of the tool (pp. 304-305).
  const line = ['L X-20 Y+0', 'L X+20'], via = changes => brief(ok(start() + LABEL + def(270, changes) + def(25, {Q1: -5}) + 'CYCL CALL' + end(line), JSON.stringify(changes)).of('CYCL CALL'));
  const arc = via({}); // R5, 90 degrees: from (-25, 10) to the start (-20, 5) of the path
  assert.deepStrictEqual(arc[2], [-25, 10, 15, 100]);
  assert.ok(arc.some(p => p[0] === -20 && p[1] === 5 && p[2] === 15) && arc.some(p => p[0] === 20 && p[1] === 5 && p[2] === 15));
  assert.deepStrictEqual(arc.slice(-2), [[25, 10, 15, 300], [25, 10, 40, 'R']]);
  const square = [[-20, 5, 15, 300], [20, 5, 15, 300]];
  assert.deepStrictEqual(via({Q390: 2, Q394: 8}).slice(2), [[-28, 5, 15, 100]].concat(square, [[28, 5, 15, 300], [28, 5, 40, 'R']]), 'tangential line');
  assert.deepStrictEqual(via({Q390: 3, Q394: 8}).slice(2), [[-20, 13, 15, 100]].concat(square, [[20, 13, 15, 300], [20, 13, 40, 'R']]), 'right angle');
  for(const Q390 of [0, 4]) assert.deepStrictEqual(via({Q390}).slice(2), [[-20, 5, 15, 100], [20, 5, 15, 300], [20, 5, 40, 'R']], `Q390=${Q390}`);
  // RR with climb milling runs backwards, the approach stays on the side of the tool.
  assert.deepStrictEqual(via({Q390: 3, Q391: 2, Q394: 8}).slice(2), [[20, -13, 15, 100], [20, -5, 15, 300], [-20, -5, 15, 300], [-20, -13, 15, 300], [-20, -13, 40, 'R']]);
  assert.deepStrictEqual(via({Q390: 0, Q391: 0}).slice(2, 4), [[-20, 0, 15, 100], [20, 0, 15, 300]], 'Q391=0');
  // Q15=0: approach only at the first, departure only at the last infeed.
  const zigzag = ok(start() + LABEL + def(270, {Q390: 3, Q394: 8}) + def(25, {Q15: 0}) + 'CYCL CALL' + end(line), '270 and Q15=0').of('CYCL CALL');
  assert.deepStrictEqual(brief(zigzag).slice(2), [[-20, 13, 15, 100], [-20, 5, 15, 300], [20, 5, 15, 300], [20, 5, 10, 100], [-20, 5, 10, 300], [-20, 13, 10, 300], [-20, 13, 40, 'R']]);
}
{ // Q18: only the material that the coarse tool left; here the four inside corners.
  const Q = {Q18: 28, Q1: -5}, area = (changes) => brief(train(Object.assign({}, Q, changes)));
  const first = area({});
  assert.strictEqual(first.filter(p => p[2] === 15 && p[3] === 100).length, 4, 'one plunge per corner');
  // The material is thicker than 0.01 mm from 10.3 on (sqrt(d^2 + 25) + 5 > 10.01) and
  // the path is 2 mm longer (Q448).
  near(first[2][0], Math.sqrt(5.01 ** 2 - 25) + 10 - 2, 'start of the first area', 0.25); near(first[2][1], -15, 'on the path');
  near(area({Q448: 0})[2][0], Math.sqrt(5.01 ** 2 - 25) + 10, 'Q448=0', 0.25);
  near(area({Q448: 0, Q446: 1})[2][0], Math.sqrt(6 ** 2 - 25) + 10, 'Q446=1', 0.25);
  near(area({Q448: 0, Q3: 2})[2][0], Math.sqrt(5.01 ** 2 - 25) + 8, 'both tools left the allowance Q3', 0.25);
  assert.strictEqual(area({Q447: 30}).filter(p => p[2] === 15 && p[3] === 100).length, 1, 'Q447: connected without lifting off');
  train({Q18: 28, Q446: 3}, SQUARE, '', [/no residual material thicker than Q446/]);
  train({Q18: 28}, ['L X-20 Y-20 RR'].concat(SQUARE.slice(1)), '', [/no residual material/]);
  train({Q18: 23}, SQUARE, '', [/not larger than the current tool/]);
  // A coarse tool that fits nowhere left the whole contour.
  const small = ['L X-8 Y-8 RL', 'L X+8', 'L Y+8', 'L X-8', 'L Y-8'];
  assert.deepStrictEqual(brief(train(Q, small)), brief(train({Q1: -5}, small)));
  const both = train({Q18: 28, Q15: 0}); // back and forth in each area
  assert.strictEqual(both.filter(s => s.rapid && s.to.z === 40 && s.from.z < 40).length, 4, 'Q15=0: one retract per area');
}
{ // A tool too large for a part of the contour: a warning at that element (p. 306).
  const r = ok(start() + LABEL + def(25) + 'CYCL CALL' + end(['L X-20 Y-20 RL', 'L X+20', 'RND R3', 'L Y+20', 'L X-20', 'L Y-20']), 'inside radius', [/too large for a part of the contour/]);
  assert.strictEqual(r.lines[r.resultProblems[0].line], 'RND R3');
}
{ // Calls: M99, CYCL CALL POS (Z shifts Q5 and Q7), a datum shift and a rotation.
  const m99 = ok(start() + LABEL + def(25) + 'L X+1 Y+1 R0 FMAX M99' + end(), 'M99').of('L X+1 Y+1 R0 FMAX M99');
  assert.deepStrictEqual(brief(m99).slice(2), brief(train({})).slice(1));
  const pos = ok(start() + LABEL + def(25) + 'CYCL CALL POS X+0 Y+0 Z-2 FMAX' + end(), 'POS').of('CYCL CALL POS X+0 Y+0 Z-2 FMAX');
  assert.deepStrictEqual(levels(pos), [13, 8]); near(pos[pos.length - 1].to.z, 38, 'Q7 moves with the surface');
  const shifted = train({}, SQUARE, 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+10\nCYCL DEF 7.2 Z-3\n');
  assert.deepStrictEqual(brief(shifted)[3], [25, -15, 12, 300], 'datum shift');
  const rotated = train({}, SQUARE, 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+45\n');
  at(rotated[3].to, 15 * Math.SQRT2, 0, 15, 'rotation'); assert.strictEqual(turn(rotated, 15), 1);
}
{ // Q parameters: the contour is read with the values at the call, Q11 of the cycle is no variable.
  const body = start() + 'Q50 = 20\n' + LABEL + def(25, {Q1: '-Q51'}).replace('CYCL DEF 25', 'Q51 = 5\nCYCL DEF 25') + 'L Z+80 R0 FMAX\nQ50 = 10\nCYCL CALL' +
    end(['L X-Q50 Y-Q50 RL', 'L X+Q50', 'L Y+Q50', 'L X-Q50', 'L Y-Q50']);
  assert.deepStrictEqual(brief(ok(body, 'Q parameters').of('CYCL CALL')).slice(2, 4), [[-5, -5, 15, 100], [5, -5, 15, 300]]);
}
{ // The labels are no program blocks; the position after the cycle is known.
  const r = ok(start() + LABEL + def(25) + 'CYCL CALL\nL IX+5 R0 FMAX' + end(), 'after the cycle');
  at(r.of('L IX+5 R0 FMAX')[0].to, -10, -15, 40, 'incremental move from the end of the cycle');
  assert.strictEqual(r.sub.filter(s => r.lines.indexOf('LBL 1') < s.srcLine).length, 0, 'the contour is not run');
  // The arc is right only from the end of the cycle at X-15 Y-15.
  ok(start() + LABEL + def(25) + 'CYCL CALL\nCC X-15 Y-10\nC X-10 Y-10 DR+ F100' + end(), 'end point in the validator');
  assert.ok(messages(run(start() + LABEL + def(25) + 'CYCL CALL\nCC X+0 Y+5\nC X+5 Y+5 DR+ F100' + end()).checks, 'err').length, 'no longer at the call position');
  ok(start() + LABEL + def(25) + 'CYCL CALL' + end(), 'no RL at END PGM, no missing spindle after M30');
  ok(start() + 'CYCL DEF 14.0 KONTUR\nCYCL DEF 14.1 KONTURLABEL1\n' + def(25) + 'CYCL CALL' + end(), 'German dialog language');
  ok(start() + LABEL.replace('LABEL1', 'LABEL1 /2') + def(25) + 'CYCL CALL' + end().replace('LBL 1\n', 'LBL 2\nL X+0 Y+0 RL\nL X+9\nLBL 0\nLBL 1\n'), 'only the first label', [/only the first label/]);
  // Cycle 200 stays the machining cycle when 14 and 270 are defined after it.
  const drill = ok(start() + 'CYCL DEF 200 ;D\nQ200=2\nQ201=-5\nQ206=100\nQ202=5\nQ210=0\nQ203=20\nQ204=50\nQ211=0\n' + LABEL + def(270) + 'CYCL CALL' + end(), '14 and 270 are DEF-active');
  assert.strictEqual(Math.min(...drill.of('CYCL CALL').map(s => s.to.z)), 15, 'Cycle 200 is called');
}

// ------------------------------------------------------------ messages
const whole = (changes = {}, body = SQUARE) => start() + LABEL + def(25, changes) + 'CYCL CALL' + end(body);
const CALL = 'CYCL CALL', DEF = 'CYCL DEF 25 ;TEST';
rejects(start() + def(25) + 'CYCL CALL' + end(), CALL, /no contour — program CYCL DEF 14/, 'without Cycle 14');
rejects(start() + LABEL.replace('LABEL1', 'LABEL5') + def(25) + 'CYCL CALL' + end(), 'CYCL DEF 14.1 CONTOUR LABEL5', /LBL 5 missing/, 'unknown label');
rejects(start() + 'CYCL DEF 14.0 CONTOUR\n' + def(25) + 'CYCL CALL' + end(), 'CYCL DEF 14.0 CONTOUR', /has no sub-block/, '14.0 alone');
rejects(start() + 'CYCL DEF 14.1 CONTOUR LABEL1\n' + def(25) + 'CYCL CALL' + end(), 'CYCL DEF 14.1 CONTOUR LABEL1', /without CYCL DEF 14\.0/, '14.1 alone');
rejects(start() + LABEL.replace('LABEL1', 'LABELX') + def(25) + 'CYCL CALL' + end(), 'CYCL DEF 14.1 CONTOUR LABELX', /Faulty block/, 'no number');
assert.ok(messages(run(start() + LABEL.replace('LABEL1', 'LABEL' + '1 /'.repeat(12) + '1') + def(25) + 'CYCL CALL' + end()).checks, 'err').some(m => /at most 12 labels/.test(m)));
{ // Without M30 the program would run into the label.
  const r = run(start() + LABEL + def(25) + 'CYCL CALL\nL Z+90 R0 FMAX\nLBL 1\n' + SQUARE.join('\n') + '\nLBL 0');
  assert.deepStrictEqual(messages(r.checks, 'err').map(m => /reached in the program run/.test(m)), [true]);
  assert.strictEqual(r.checks[0].line, r.lines.indexOf(SQUARE[0]));
  assert.ok(r.sub.every(s => s.srcLine < r.lines.indexOf('LBL 1')), 'the contour is not run');
}
rejects(whole({Q1: 5}), DEF, /Q1 milling depth must be negative/, 'Q1 positive');
rejects(whole({Q11: 0}), DEF, /Q11 must be greater than 0/, 'Q11=0');
rejects(whole({Q12: 0}), DEF, /Q12 must be greater than 0/, 'Q12=0');
rejects(whole({Q15: 2}), DEF, /Q15 must be -1, 0 or 1/, 'Q15');
rejects(whole({Q446: 0}), DEF, /Q446 must be within/, 'Q446');
rejects(whole({Q7: undefined}), DEF, /missing required parameter Q7/, 'Q7 missing');
rejects(whole({Q18: 99}), CALL, /Q18 = 99 is not in the tool table/, 'Q18 unknown');
// N-13: Q3 may take away the tool radius (center on the contour) and more (other side).
assert.deepStrictEqual(messages(run(whole({Q3: -5})).checks, 'err'), [], 'Q3 removes the tool radius');
rejects(start(28) + LABEL + def(25) + 'CYCL CALL' + end(['L X-8 Y-8 RL', 'L X+8', 'L Y+8', 'L X-8', 'L Y-8']), CALL, /does not fit anywhere/, 'tool too large');
rejects(whole({}, ['L X-20 Y-20 RL', 'L X+20 Z-5']), 'L X+20 Z-5', /spindle axis Z/, 'Z in the contour');
rejects(start() + LABEL + def(270) + def(25) + 'CYCL CALL' + end(), SQUARE[0], /must not contain RL or RR/, '270 and RL');
rejects(start() + LABEL + def(270, {Q391: 3}) + def(25) + 'CYCL CALL' + end(), 'CYCL DEF 270 ;TEST', /Q391 must be 0, 1 or 2/, '270 range');
rejects(start() + LABEL + def(25) + def(221) + 'CYCL CALL'.replace('CYCL CALL', 'L Z+80 R0 FMAX') + end(), 'CYCL DEF 221 ;TEST', /cannot be combined with CYCL DEF 221/, 'pattern (p. 261)');
rejects(whole().replace('Q15=1 ;TEXT', 'Q15=1 ;TEXT\n  QS18="MILL_D10"\n  Q446=0.1'), 'QS18="MILL_D10"', /tool name is not supported/, 'QS18');

// ------------------------------------------------------------ tables, help, the manual's example
{
  const tables = {window: {}};
  vm.createContext(tables);
  vm.runInContext(read('core/data-tables.js'), tables);
  const app = read('web/app.js'), help = read('core/help-popups.js'), de = read('web/i18n-cycles-de.js'), text = {};
  for(const num of [14, 270, 25]){
    const cycle = tables.CYCLES.find(item => item.num === num);
    if(num !== 14) assert.deepStrictEqual(Array.from(cycle.params, p => p.q), Object.keys(c.CYCLE_Q_PARAMS[num].allowed), `${num}: all parameters in order`);
    text[num] = num === 14 ? `CYCL DEF 14.0 ${cycle.name.toUpperCase()}\nCYCL DEF 14.1 ${cycle.subBlocks[0]}\n`
      : `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`), `the help window lists ${num}`);
    assert.ok(new RegExp(`\\b${num}: +'`).test(de), `German name of ${num}`);
    Array.from(cycle.params, p => assert.ok(de.includes(`'${p.name}'`), `German name of ${p.q}`));
    assert.ok(new RegExp(`\\b${num}\\b`).test(c.SUPPORTED_CYCLES));
  }
  assert.ok(c.cycleAutoFeedParameter(25, 'Q11') && c.cycleAutoFeedParameter(25, 'Q12') && !c.cycleRapidParameter(25, 'Q12'));
  // Picker defaults (manual's examples pp. 305, 310), then the example p. 326.
  const picker = ok(start() + text[14] + text[270] + text[25] + 'CYCL CALL' + end(['L X-20 Y-20', 'L X+20']), 'picker defaults').of('CYCL CALL');
  assert.deepStrictEqual(levels(picker), [-5, -10, -15, -20]);
  const example = `BEGIN PGM 3 MM\nBLK FORM 0.1 Z X+0 Y+0 Z-40\nBLK FORM 0.2 X+100 Y+100 Z+0\nTOOL CALL 28 Z S2000\nL Z+100 R0 FMAX M3\n${LABEL}` +
    def(25, {Q1: -20, Q5: 0, Q7: 250, Q10: -5, Q11: 100, Q12: 200, Q18: 0, Q446: 0.01, Q447: 10, Q448: 2}) + 'CYCL CALL\nL Z+250 R0 FMAX\nM30\nLBL 1\n' +
    ['L X+0 Y+15 RL', 'L X+5 Y+20', 'CT X+5 Y+75', 'CT X+5 Y+75', 'L Y+95', 'RND R7.5', 'L X+50', 'RND R7.5', 'L X+100 Y+80'].join('\n') + '\nLBL 0\nEND PGM 3 MM';
  assert.deepStrictEqual(Array.from(H.validate(example)), []);
  const r = H.parse(example), cycle = Array.from(r.sub).filter(s => s.srcLine === example.split('\n').indexOf('CYCL CALL'));
  assert.deepStrictEqual(r.resultProblems, []); assert.deepStrictEqual(levels(cycle), [-5, -10, -15, -20]);
  at(cycle[1].to, -10 * Math.SQRT1_2, 15 + 10 * Math.SQRT1_2, null, 'p. 326: beside the starting point');
}

// ------------------------------------------------------------ on the voxel model
// Plays the program and compares the stock with the tool path given by hand: material
// is gone exactly within `radius` of the path (points), down to `floor`.
function mill(label, before, body, checks){
  const code = ['BEGIN PGM TRAIN MM', 'BLK FORM 0.1 Z X-50 Y-50 Z+0', 'BLK FORM 0.2 X+50 Y+50 Z+20', before + end(body), 'END PGM TRAIN MM'].join('\n');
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
  const segment = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0; return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t); };
  const stock = (ix, iy, z) => v.grid[(Math.round((z - v.oz) / v.dz) * v.ny + iy) * v.nx + ix];
  for(let iy = 1; iy < v.ny - 1; iy++) for(let ix = 1; ix < v.nx - 1; ix++){
    const px = v.ox + ix * v.dx, py = v.oy + iy * v.dy;
    const gap = Math.min(...checks.paths.map(p => Math.min(...p.points.slice(1).map((b, i) => segment(px, py, p.points[i], b))) - p.radius));
    if(gap < -tol && stock(ix, iy, checks.floor + 1.5 * v.dz)) wrong.left++;
    if(gap > tol && !stock(ix, iy, checks.floor + 1.5 * v.dz)) wrong.extra++;
    if(!stock(ix, iy, checks.floor - 1.5 * v.dz)) wrong.deep++;
  }
  return wrong;
}
const ZERO = {left: 0, extra: 0, deep: 0}, plain = changes => start() + LABEL + def(25, changes) + 'CYCL CALL';
const box = r => [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]], inner = {floor: 10, paths: [{points: box(15), radius: 5}]};
assert.deepStrictEqual(mill('closed, inside', plain({}), SQUARE, inner), ZERO);
assert.deepStrictEqual(mill('closed, inside, back and forth', plain({Q15: 0, Q10: 3}), SQUARE, inner), ZERO);
assert.deepStrictEqual(mill('allowance Q3=2', plain({Q3: 2}), SQUARE, {floor: 10, paths: [{points: box(13), radius: 5}]}), ZERO);
assert.deepStrictEqual(mill('closed, outside', plain({}), ['L X-20 Y-20 RR'].concat(SQUARE.slice(1)),
  {floor: 10, paths: [[[-20, -25], [20, -25]], [[25, -20], [25, 20]], [[20, 25], [-20, 25]], [[-25, 20], [-25, -20]]].map(points => ({points, radius: 5}))
    .concat([-1, 1].flatMap(x => [-1, 1].map(y => ({radius: 5, points: Array.from({length: 19}, (_, i) => [x * (20 + 5 * Math.cos(i * Math.PI / 36)), y * (20 + 5 * Math.sin(i * Math.PI / 36))])}))))}), ZERO);
const OPEN = ['L X-30 Y-10 RL', 'L X+0', 'L Y+20'];
assert.deepStrictEqual(mill('open contour with Cycle 270', start() + LABEL + def(270, {Q390: 2, Q394: 10}) + def(25) + 'CYCL CALL', OPEN.map(l => l.replace(' RL', '')),
  {floor: 10, paths: [{points: [[-40, -5], [-5, -5], [-5, 30]], radius: 5}]}), ZERO);
assert.deepStrictEqual(mill('rotated by 90 degrees', start() + 'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n' + LABEL + def(25) + 'CYCL CALL', OPEN,
  {floor: 10, paths: [{points: [[5, -30], [5, -5], [-20, -5]], radius: 5}]}), ZERO);
// Coarse T28, then T1 with Q18: together as if T1 had milled the whole contour.
const coarse = {points: box(10), radius: 10};
const fine = changes => start(28) + LABEL + def(25) + 'CYCL CALL\n' + start(1) + def(25, Object.assign({Q18: 28}, changes)) + 'CYCL CALL';
assert.deepStrictEqual(mill('coarse and fine roughing', fine({}), SQUARE, {floor: 10, paths: [coarse, {points: box(15), radius: 5}]}), ZERO);
// The probe itself must see a path beside the contour, a wrong depth and a missing corner.
assert.ok(mill('probe', plain({Q3: 2}), SQUARE, inner).left > 100, 'path 2 mm beside');
assert.ok(mill('probe', plain({Q3: -2}), SQUARE, inner).extra > 100, 'contour damaged by 2 mm');
assert.ok(mill('probe', plain({Q1: -12}), SQUARE, inner).deep > 100, '2 mm too deep');
assert.ok(mill('probe', start(28) + LABEL + def(25) + 'CYCL CALL', SQUARE, {floor: 10, paths: [coarse, {points: box(15), radius: 5}]}).left > 4, 'coarse tool alone');

console.log('M13 contour train tests passed');
