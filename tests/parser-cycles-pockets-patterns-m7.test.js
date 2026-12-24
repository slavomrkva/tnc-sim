// Pocket, slot and pattern cycles (milestone M7): Cycles 251, 252, 253, 220 and
// 221 in the parser, the validator, the cycle tables and on the voxel model.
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
const at = (point, x, y, z, msg) => {
  near(point.x, x, `${msg} X`); near(point.y, y, `${msg} Y`); if(z !== null) near(point.z, z, `${msg} Z`);
};
const messages = (list, sev) => Array.from(list).filter(p => p.sev === sev).map(p => p.msg);
const without = (source, ...keys) => Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));

const P251 = {Q215: 0, Q218: 60, Q219: 20, Q220: 0, Q368: 0, Q224: 0, Q367: 0, Q207: 500, Q351: 1, Q201: -12, Q202: 5,
  Q369: 0, Q206: 150, Q338: 0, Q200: 2, Q203: 20, Q204: 50, Q370: 1, Q366: 0, Q385: 700, Q439: 0};
const P252 = Object.assign({Q223: 40}, without(P251, 'Q218', 'Q219', 'Q220', 'Q224', 'Q367'));
const P253 = Object.assign({}, without(P251, 'Q220', 'Q224', 'Q370'), {Q219: 14, Q374: 0});
const P200 = {Q200: 2, Q201: -15, Q206: 250, Q202: 20, Q210: 0, Q203: 20, Q204: 30, Q211: 0};
const P220 = {Q216: 0, Q217: 0, Q244: 60, Q245: 0, Q246: 360, Q247: 0, Q241: 8, Q200: 2, Q203: 20, Q204: 50, Q301: 1, Q365: 0};
const P221 = {Q225: -30, Q226: -20, Q237: 20, Q238: 15, Q242: 3, Q243: 3, Q224: 0, Q200: 2, Q203: 20, Q204: 50, Q301: 1};
const BASE = {251: P251, 252: P252, 253: P253, 200: P200, 220: P220, 221: P221};
const def = (num, changes = {}) => `CYCL DEF ${num} ;TEST\n` + Object.entries(Object.assign({}, BASE[num], changes))
  .filter(([, value]) => value !== undefined).map(([q, value]) => `  ${q}=${value} ;TEXT`).join('\n') + '\n';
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
// Problems merges the lists of the validator and the parser by line and text:
// the message must appear there once, at this block, and nothing may be cut.
function rejects(body, block, pattern, msg){
  const r = run(body), line = r.lines.findIndex(l => l.trim() === block);
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  const all = [...new Set(r.checks.concat(r.resultProblems).filter(p => p.sev === 'err').map(p => `${p.line}|${p.msg}`))];
  assert.deepStrictEqual(all.filter(text => pattern.test(text)).map(text => parseInt(text, 10)), [line], `${msg}: ${JSON.stringify(all)}`);
  assert.ok(r.sub.every(s => s.rapid || s.to.z > 20), `${msg}: nothing is cut`);
}
const cuts = segments => segments.filter(s => !s.rapid);
const depths = segments => [...new Set(cuts(segments).map(s => +s.to.z.toFixed(6)))].filter(z => z < 20);
const extent = (segments, axis) => [Math.min(...segments.map(s => s.to[axis])), Math.max(...segments.map(s => s.to[axis]))];
const atDepth = (segments, z) => cuts(segments).filter(s => Math.abs(s.to.z - z) < 1e-6 && Math.abs(s.from.z - z) < 1e-6);
const descents = segments => cuts(segments).filter(s => s.to.z < s.from.z - 1e-9 && s.from.z <= 22);
// Twice the area enclosed by a path: positive = counterclockwise.
const turn = segments => segments.reduce((sum, s) => sum + s.from.x * s.to.y - s.from.y * s.to.x, 0);

// ------------------------------------------------ Cycle 251: levels, size and feeds
{
  const s = ok(start() + def(251) + call(), '251 basic').of(call());
  assert.deepStrictEqual(depths(s), [15, 10, 8], 'infeeds Q202 down to Q203 + Q201, the last one is the rest');
  const level = atDepth(s, 8), x = extent(level, 'x'), y = extent(level, 'y');
  near(x[0], -25, 'path -X'); near(x[1], 25, 'path +X'); near(y[0], -5, 'path -Y'); near(y[1], 5, 'path +Y');
  assert.ok(descents(s).length && descents(s).every(q => q.feed === 150 && q.to.x === q.from.x), 'vertical plunging at Q206');
  assert.ok(level.every(q => q.feed === 500), 'milling at Q207');
  at(s[s.length - 1].to, 0, 0, 70, 'back over the start at the 2nd set-up clearance');
}
{
  const allowances = {Q368: 0.5, Q369: 0.3, Q338: 6};
  const s = ok(start() + def(251, allowances) + call(), '251 allowances').of(call());
  const rough = cuts(s).filter(q => q.feed === 500), finish = cuts(s).filter(q => q.feed === 700);
  near(extent(rough, 'x')[1], 24.5, 'roughing leaves Q368'); near(Math.min(...rough.map(q => q.to.z)), 8.3, 'roughing leaves Q369');
  assert.deepStrictEqual([...new Set(finish.map(q => +q.to.z.toFixed(6)))], [14, 8.3, 8], 'first the walls with the infeed Q338, then the floor in one go');
  near(extent(finish.filter(q => q.to.z < 8.1), 'x')[1], 25, 'the floor is finished up to the wall');
  const only = ok(start() + def(251, Object.assign({Q215: 1}, allowances)) + call(), '251 roughing only').of(call());
  assert.ok(cuts(only).every(q => q.feed !== 700), 'Q215=1 does not finish');
  const last = ok(start() + def(251, Object.assign({Q215: 2, Q202: 0}, allowances)) + call(), '251 finishing only, Q202 not used').of(call());
  assert.ok(cuts(last).length && cuts(last).every(q => q.feed !== 500), 'Q215=2 does not rough');
  assert.strictEqual(cuts(ok(start() + def(251, {Q215: 2}) + call(), '251 nothing to finish', [/both are 0/]).of(call())).length, 0);
}
{ // Zero is a value (NOTES rule 2).
  const none = run(start() + def(251, {Q201: 0}) + call());
  assert.deepStrictEqual(none.checks.map(p => p.msg), ['Q201 = 0: cycle will not execute']);
  assert.strictEqual(cuts(none.of(call())).length, 0, 'Q201=0 does not run the cycle');
  const low = ok(start() + def(251, {Q200: 0, Q204: 0}) + call(), '251 clearances 0').of(call());
  near(low[low.length - 1].to.z, 20, 'Q200=0 and Q204=0 are used as they are');
}
{ // FAUTO is the feed of the TOOL CALL; older programs have no Q385 and Q439.
  const s = ok(start() + def(251, {Q206: 'FAUTO', Q207: 'FAUTO', Q385: 'FAUTO', Q368: 0.5}) + call(), 'FAUTO').of(call());
  assert.deepStrictEqual([...new Set(cuts(s).map(q => q.feed))], [200]);
  const old = ok(start() + def(251, {Q385: undefined, Q439: undefined, Q368: 0.5}) + call(), 'older program').of(call());
  assert.deepStrictEqual([...new Set(cuts(old).map(q => q.feed))].sort(), [150, 500], 'Q207 replaces Q385');
}
{ // Q439: when the feed refers to the cutting edge, the center is slower on these arcs.
  const feed = (Q439, z, radius) => {
    const s = atDepth(ok(start() + def(252, {Q439, Q368: 0.5, Q369: 0.5}) + call(), 'Q439').of(call()), z)
      .filter(q => [q.from, q.to].every(p => Math.abs(Math.hypot(p.x, p.y) - radius) < 1e-6));
    return s[Math.floor(s.length / 2)].feed;
  };
  near(feed(0, 8.5, 15), 700, 'Q439=0 side'); near(feed(1, 8.5, 15), 700 * 15 / 20, 'Q439=1 side');
  near(feed(1, 8, 15), 700, 'Q439=1 floor'); near(feed(2, 8, 15), 700 * 15 / 20, 'Q439=2 floor');
  near(feed(2, 15, 14.5), 500, 'Q439=2 roughing'); near(feed(3, 15, 14.5), 500 * 14.5 / 19.5, 'Q439=3 roughing');
}
// ------------------------------------------------- climb = counterclockwise with M3
for(const [label, body, sign] of [
  ['climb M3', start() + def(251) + call(), 1],
  ['Q351=0 is climb', start() + def(251, {Q351: 0}) + call(), 1],
  ['up-cut M3', start() + def(251, {Q351: -1}) + call(), -1],
  ['climb M4', start(1, 'M4') + def(251) + call(), -1],
  ['up-cut M4', start(1, 'M4') + def(251, {Q351: -1}) + call(), 1],
  ['mirrored climb', start() + 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X\n' + def(251) + call(), 1],
  ['252 up-cut', start() + def(252, {Q351: -1}) + call(), -1],
  ['253 climb', start() + def(253) + call(), 1]])
  assert.ok(turn(atDepth(ok(body, label).of(call()), 8)) * sign > 0, `${label}: direction on the workpiece`);

// ------------------------------------- pocket position and rotation (pp. 182 and 197)
const center = segments => {
  const s = atDepth(segments, 8), x = extent(s, 'x'), y = extent(s, 'y');
  return {x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, dx: x[1] - x[0], dy: y[1] - y[0]};
};
[[0, 0, 0], [1, 30, 10], [2, -30, 10], [3, -30, -10], [4, 30, -10]].forEach(([Q367, x, y]) => {
  at(center(ok(start() + def(251, {Q367}) + call(), `251 Q367=${Q367}`).of(call())), x, y, null, `251 Q367=${Q367} center`);
  const t = center(ok(start() + def(251, {Q367, Q224: 90}) + call(), `251 Q367=${Q367} turned`).of(call()));
  at(t, -y, x, null, `251 Q367=${Q367}: Q224 turns about the tool position`);
  near(t.dy, 50, 'turned long side');
});
[[0, 0], [1, 30], [2, 23], [3, -23], [4, -30]].forEach(([Q367, x]) => {
  const s = ok(start() + def(253, {Q367}) + call(5, 3), `253 Q367=${Q367}`).of(call(5, 3));
  at(center(s), 5 + x, 3, null, `253 Q367=${Q367} center`);
  at(s[s.length - 1].to, Q367 ? 5 + x - 23 : 5, 3, 70, `253 Q367=${Q367} end position (p. 194)`);
  at(center(ok(start() + def(253, {Q367, Q374: -90}) + call(), `253 Q367=${Q367} turned`).of(call())), 0, -x, null, `253 Q367=${Q367} turned`);
});
{ // The validator follows the end position: X-20 is the center of the left slot arc.
  const body = start() + def(253, {Q367: 1}) + call(-27, 0) + '\nCC X+0 Y+0\nC X+20 Y+0 DR+ F100';
  ok(body, 'arc after Cycle 253');
  assert.ok(messages(run(body.replace('Q367=1', 'Q367=0')).checks, 'err').length, 'from X-27 the arc has two radii');
}
{ // A slot as wide as the tool: no side movement, out of the slot after every infeed (p. 194).
  const s = ok(start() + def(253, {Q219: 10}) + call(), '253 as wide as the tool').of(call());
  assert.ok(s.every(q => Math.abs(q.to.y) < 1e-9), 'only along the center');
  assert.ok(s.filter(q => q.rapid && Math.abs(q.to.x - q.from.x) > 1).every(q => q.to.z >= 22), 'rapid travel above the slot');
}
{ // Q219 may be the longer side.
  const c = center(ok(start() + def(251, {Q218: 20, Q219: 60, Q220: 8}) + call(), '251 wide').of(call()));
  near(c.dx, 10, 'short side in X'); near(c.dy, 50, 'long side in Y');
}
// ---------------------------------------------------------------- plunging (Q366)
{ // T25: R2, ANGLE 5
  const slope = Math.tan(5 * Math.PI / 180), steepness = s => (s.from.z - s.to.z) / Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
  const helix = descents(ok(start(25) + def(251, {Q366: 1}) + call(), '251 helix').of(call()));
  helix.forEach(q => near(Math.hypot(q.to.x, q.to.y), 2, 'helix radius'));
  assert.ok(helix.every(q => steepness(q) <= slope * 1.01), 'helix not steeper than ANGLE'); // a chord is shorter than its arc
  const ramp = descents(ok(start(25) + def(251, {Q366: 2}) + call(), '251 reciprocating').of(call()));
  assert.ok(ramp.every(q => Math.abs(q.to.y) < 1e-9 && steepness(q) <= slope * 1.0001), 'ramp on the center line, not steeper than ANGLE');
  assert.ok(extent(ramp, 'x')[1] - extent(ramp, 'x')[0] >= 8 - 1e-6, 'at least twice the tool diameter (p. 184)');
  for(const Q366 of [1, 2]){
    const slot = descents(ok(start(25) + def(253, {Q366}) + call(), `253 Q366=${Q366}`).of(call()));
    at(slot[0].from, -23, 0, 22, 'a slot starts at its left arc center (p. 194)');
    near(extent(slot, 'x')[1], 23, '1 and 2 both move back and forth over the slot length');
  }
  assert.ok(descents(ok(start(25) + def(253, {Q366: 0}) + call(), '253 vertical').of(call())).every(q => q.to.x === q.from.x));
}
for(const num of [251, 252, 253])
  rejects(start(27) + def(num, {Q366: 1}) + call(), call(), /requires a plunging angle ANGLE/, `${num} without ANGLE`);
rejects(start(25) + def(252) + call(), call(), /requires ANGLE 0 or 90/, '252 vertical (p. 191)');
H.TOOLS[40] = Object.assign({}, H.TOOLS[25], {T: 40, R: 5, RCUTS: 4});
H.TOOLS[41] = Object.assign({}, H.TOOLS[40], {T: 41, RCUTS: 0});
H.TOOLS[42] = Object.assign({}, H.TOOLS[1], {T: 42, LCUTS: 3});
ok(start(40) + def(252, {Q366: 1, Q223: 14}) + call(), '252 narrow helix', [/reduced to the radius 2 mm/]);
rejects(start(41) + def(252, {Q366: 1, Q223: 14}) + call(), call(), /not enough room for helical plunging/, '252 narrow, RCUTS=0');
rejects(start(41) + def(253, {Q366: 1, Q218: 20}) + call(), call(), /not enough room for reciprocating/, '253 short, RCUTS=0');
assert.deepStrictEqual(depths(ok(start(42) + def(251) + call(), 'LCUTS').of(call())), [17, 14, 11, 8], 'infeed not larger than LCUTS (p. 180)');

// -------------------------------------------------------------- impossible pockets
rejects(start() + def(251, {Q219: 9}) + call(), call(), /too large for Q218\/Q219/, '251 narrower than the tool');
rejects(start() + def(252, {Q223: 10.5, Q368: 0.5}) + call(), call(), /too large for Q223 with the allowance Q368/, '252 allowance');
rejects(start() + def(253, {Q219: 9}) + call(), call(), /too large for Q219/, '253 narrower than the tool');
rejects(start() + def(253, {Q218: 12}) + call(), call(), /Q218 must not be smaller/, '253 shorter than wide');
rejects(start() + def(251, {Q220: 11}) + call(), call(), /corner radius Q220 is larger/, '251 corner radius');
rejects(start() + def(251, {Q369: 13}) + call(), call(), /Q369 must not be greater than the depth/, '251 floor allowance (N-32: equal is allowed)');
ok(start() + def(251, {Q220: 3}) + call(), '251 sharp corner', [/corners get 5 mm/]);

// ---------------------------------------------------------- input ranges (pp. 182-199)
for(const [num, changes, pattern] of [
  [251, {Q215: 3}, /Q215 must be 0, 1 or 2/], [251, {Q218: 0}, /Q218 must be greater than 0/], [251, {Q220: -1}, /Q220 must be within 0/],
  [251, {Q224: 361}, /Q224 must be within -360/], [251, {Q367: 5}, /Q367 must be 0, 1, 2, 3 or 4/], [251, {Q351: 2}, /Q351 must be -1, 0 or 1/],
  [251, {Q202: 0}, /Q202 must be greater than 0/], [251, {Q370: 1.5}, /Q370 must be within 0.0001\.\.\.1.41/], [251, {Q366: 3}, /Q366/],
  [251, {Q207: 0}, /Q207 must be greater than 0/], [251, {Q206: 0}, /Q206 must be greater than 0/], [251, {Q439: 4}, /Q439/],
  [251, {Q385: 0}, /Q385 must be greater than 0/], [252, {Q366: 2}, /Q366 must be 0 or 1/], [252, {Q370: 0}, /Q370 must be within 0.1/],
  [252, {Q223: undefined}, /missing required parameter Q223/], [253, {Q374: -400}, /Q374/], [253, {Q338: -1}, /Q338/]])
  rejects(start() + def(num, changes) + call(), `CYCL DEF ${num} ;TEST`, pattern, `${num} ${JSON.stringify(changes)}`);
assert.ok(messages(run(start() + def(253, {Q370: 1}) + call()).checks, 'warn').some(m => /Q370 is no parameter of this cycle/.test(m)), 'A2-2: 253 Q370 is an assignment');
for(const [num, changes, pattern] of [[251, {Q218: 'FAUTO'}, /AUTO is not supported/], [251, {Q201: 5}, /Q201/]])
  assert.ok(messages(run(start() + def(num, changes) + call()).checks, 'err').some(m => pattern.test(m)), `${num} ${JSON.stringify(changes)}`);

// ----------------------------------------------------------------- Cycle 220 (p. 264)
const round = value => +value.toFixed(3) + 0;
const places = segments => {
  const out = [];
  cuts(segments).forEach(s => {
    const p = [round(s.to.x), round(s.to.y)];
    if(!out.length || String(out[out.length - 1]) !== String(p)) out.push(p);
  });
  return out;
};
const polar = angles => angles.map(a => [round(30 * Math.cos(a * Math.PI / 180)), round(30 * Math.sin(a * Math.PI / 180))]);
const DRILL = start(4) + def(200);
const pattern = (num, changes) =>
  ok(DRILL + def(num, changes) + 'L Z+90 R0 FMAX', `${num} ${JSON.stringify(changes)}`).of(`CYCL DEF ${num} ;TEST`);
for(const [changes, angles] of [
  [{}, [0, 45, 90, 135, 180, 225, 270, 315]],                 // full circle: no second point at 360 degrees
  [{Q245: -30, Q246: 330, Q241: 3}, [-30, 90, 210]],
  [{Q245: 90, Q246: -30, Q241: 3}, [90, 30, -30]],            // arc: a point at both ends
  [{Q245: 10, Q246: 20, Q247: -30, Q241: 3}, [10, -20, -50]], // Q247 decides, Q246 is not used
  [{Q245: 77, Q246: 77, Q241: 1}, [77]]])
  assert.deepStrictEqual(places(pattern(220, changes)), polar(angles), `220 ${JSON.stringify(changes)}`);
{ // Height (Q301) and path (Q365) between the points, one block per point.
  const travel = s => s.filter(q => q.rapid && Math.hypot(q.to.x - q.from.x, q.to.y - q.from.y) > 1).slice(1);
  const high = pattern(220, {Q241: 4}), low = pattern(220, {Q241: 4, Q301: 0}), arc = travel(pattern(220, {Q241: 4, Q365: 1}));
  assert.deepStrictEqual(travel(high).map(q => q.to.z), [70, 70, 70], 'Q301=1: 2nd set-up clearance');
  assert.deepStrictEqual(travel(low).map(q => q.to.z), [22, 22, 22], 'Q301=0: set-up clearance');
  near(low[low.length - 1].to.z, 70, 'after the last point always the 2nd set-up clearance');
  assert.ok(arc.length > 12 && arc.every(q => Math.abs(Math.hypot(q.to.x, q.to.y) - 30) < 1e-6), 'Q365=1: on the pitch circle');
  assert.strictEqual(new Set(cuts(high).map(q => q.blockIndex)).size, 4, 'Step stops at every point (p. 262)');
  assert.ok(high.every(q => q.cycleType === 200), 'the status shows the machining cycle');
  at(high[0].to, 0, 0, 70, 'first to the 2nd set-up clearance');
}
// ----------------------------------------------------------------- Cycle 221 (p. 266)
assert.deepStrictEqual(places(pattern(221, {})),
  [[-30, -20], [-10, -20], [10, -20], [10, -5], [-10, -5], [-30, -5], [-30, 10], [-10, 10], [10, 10]], '221 back and forth');
assert.deepStrictEqual(places(pattern(221, {Q224: 90, Q242: 2, Q243: 2})),
  [[-30, -20], [-30, 0], [-45, 0], [-45, -20]], '221 turns about the starting point');
assert.deepStrictEqual(places(pattern(221, {Q237: -10, Q238: -10, Q242: 2, Q243: 2})),
  [[-30, -20], [-40, -20], [-40, -30], [-30, -30]], '221 negative spacing');
{
  const r = run(DRILL + def(221, {Q242: 0}));
  assert.deepStrictEqual(messages(r.checks, 'err'), []);
  assert.ok(/no points/.test(messages(r.checks, 'warn').join()), 'empty pattern');
  assert.strictEqual(cuts(r.sub).length, 0);
}
{ // Q200, Q203 and Q204 replace those of the machining cycle, also for later calls (p. 263).
  const one = changes => def(221, Object.assign({Q225: 0, Q226: 0, Q242: 1, Q243: 1}, changes));
  const r = ok(DRILL + one({Q203: 16, Q204: 40}) + call(5, 5), 'replaced parameters');
  assert.deepStrictEqual(depths(r.of('CYCL DEF 221 ;TEST')).slice(-1), [1], 'Q203 of the pattern');
  assert.deepStrictEqual(depths(r.of(call(5, 5))).slice(-1), [1], 'and of the next call');
  near(r.sub[r.sub.length - 1].to.z, 56, 'Q204 of the next call');
  const again = ok(DRILL + one({Q203: 16}) + def(200) + call(5, 5), 'defined again');
  assert.deepStrictEqual(depths(again.of(call(5, 5))).slice(-1), [5], 'a new definition has its own values');
  const turned = num => center(ok(start() + def(num) + one({Q224: 90}), `221 with ${num}`).of('CYCL DEF 221 ;TEST'));
  near(turned(251).dy, 50, 'Q224 of the pattern also turns Cycle 251');
  near(turned(253).dx, 50, 'but not Cycle 253, which has Q374');
}
{ // The machining cycle and M89 stay active; subprograms, program end, transformations.
  const r = ok(DRILL + 'L X-40 Y-40 FMAX M89\n' + def(220, {Q241: 2}) + 'L X+7 Y+7 FMAX\nL X+9 Y+9 FMAX M99', 'M89');
  assert.deepStrictEqual(places(r.of('L X+7 Y+7 FMAX')), [[7, 7]], 'M89 still calls the cycle');
  const sub = ok(DRILL + 'CALL LBL 1\nL Z+90 R0 FMAX\nCALL LBL 1\nL Z+91 R0 FMAX M30\nLBL 1\n' + def(220, {Q241: 3}) + 'LBL 0', 'subprogram');
  assert.strictEqual(places(sub.sub).length, 6, 'LBL 0 after the last parameter starts the pattern');
  const definition = sub.lines.indexOf('CYCL DEF 220 ;TEST');
  assert.ok(cuts(sub.sub).every(s => s.originLine === definition && s.srcLine !== definition), 'shown at the CALL LBL, breakpoints at the definition');
  const bare = H.parse(H.program((DRILL + def(220, {Q241: 3})).trimEnd()).replace(/\nEND PGM.*/, ''));
  assert.strictEqual(places(Array.from(bare.sub)).length, 3, 'nothing follows the pattern');
  const two = ok(DRILL + def(220, {Q241: 3}) + '\n; comment\n' + def(221) + call(1, 1), 'two patterns');
  assert.strictEqual(places(two.of('CYCL DEF 220 ;TEST')).length, 3);
  assert.strictEqual(places(two.of('CYCL DEF 221 ;TEST')).length, 9);
  const label = ok('Q1 = +1\n' + DRILL + def(220, {Q241: 3}) + 'LBL 5\nQ1 = +2\nL Z+90 R0 FMAX', 'Q parameter after a label');
  assert.ok(label.of('L Z+90 R0 FMAX')[0].qSnapId > label.of('CYCL DEF 220 ;TEST')[0].qSnapId, 'the pattern runs before the next block');
  const moved = ok(DRILL + 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+5\nCYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+90\n' +
    def(220, {Q241: 2}) + 'L Z+90 R0 FMAX', 'transformed');
  assert.deepStrictEqual(places(moved.of('CYCL DEF 220 ;TEST')), [[5, 30], [5, -30]], 'the pattern follows Cycles 7 and 10');
}
rejects(start(4) + def(220), 'CYCL DEF 220 ;TEST', /No machining cycle defined before CYCL DEF 220/, '220 without a cycle');
rejects(DRILL + 'L X+10 Y+0 RL FMAX\n' + def(220) + 'L X+0 R0', 'CYCL DEF 220 ;TEST', /Radius comp. RL active/, '220 with RL');
for(const [num, changes, expected] of [[220, {Q241: 2.5}, /Q241 must be a whole number/], [220, {Q241: 0}, /Q241/], [220, {Q244: -1}, /Q244/],
  [220, {Q301: 2}, /Q301 must be 0 or 1/], [220, {Q246: 0}, /must differ when Q247 is 0/], [221, {Q242: -1}, /Q242/], [221, {Q243: undefined}, /missing required parameter Q243/]])
  rejects(DRILL + def(num, changes), `CYCL DEF ${num} ;TEST`, expected, `${num} ${JSON.stringify(changes)}`);
{ // A pocket that does not fit is reported once, not at every point.
  assert.strictEqual(messages(run(start() + def(251, {Q219: 9}) + def(220)).resultProblems, 'err').length, 1);
  // A pattern that is too long ends at the segment budget.
  const r = run(DRILL + def(221, {Q242: 99999, Q243: 99999}));
  assert.ok(messages(r.resultProblems, 'err').length && r.sub.length <= 100000);
}

// ------------------------------------------------ cycle tables, help and manual example
{
  const tables = {window: {}};
  vm.createContext(tables);
  vm.runInContext(read('core/data-tables.js'), tables);
  const specs = H.makeContext().CYCLE_Q_PARAMS, app = read('web/app.js'), help = read('core/help-popups.js');
  for(const num of [220, 221, 251, 252, 253]){
    const cycle = tables.CYCLES.find(c => c.num === num);
    assert.deepStrictEqual(Array.from(cycle.params, p => p.q).sort(), Object.keys(specs[num].allowed).sort(), `${num}: the table has all parameters`);
    const text = `CYCL DEF ${num} ;${cycle.name}\n` + Array.from(cycle.params, p => `  ${p.q}=${p.def} ;${p.name}`).join('\n') + '\n';
    ok(num > 250 ? start() + text + call() : DRILL + text, `${num} with the defaults of the picker`);
    assert.strictEqual(app.split(`'CYCL DEF ${num}': {title:`).length, 3, `help for ${num} in English and German`);
    assert.ok(help.includes(`'CYCL DEF ${num}'`), `the help window lists ${num}`);
  }
  assert.ok(Array.from(tables.Q_FAUTO_PARAMS).includes('Q385'));
}
{ // p. 276: ten holes on a full circle, then five holes 30 degrees apart.
  const code = ['BEGIN PGM 200 MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-40', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL CALL 4 Z S3500 F200', 'L Z+100 R0 FMAX M3',
    def(200, {Q202: 4, Q203: 0, Q204: 50, Q211: 0.25, Q395: 0}).trimEnd(),
    def(220, {Q216: 30, Q217: 70, Q244: 50, Q241: 10, Q203: 0, Q204: 100}).trimEnd(),
    def(220, {Q216: 90, Q217: 25, Q244: 70, Q245: 90, Q247: 30, Q241: 5, Q203: 0, Q204: 100}).trimEnd(),
    'L Z+100 R0 FMAX', 'M30', 'END PGM 200 MM'].join('\n');
  const r = H.parse(code), holes = places(Array.from(r.sub));
  assert.deepStrictEqual(messages(H.validate(code), 'err').concat(messages(r.resultProblems, 'err')), []);
  assert.strictEqual(holes.length, 15);
  assert.deepStrictEqual([holes[0], holes[5], holes[10], holes[13]], [[55, 70], [5, 70], [90, 60], [55, 25]]);
}

// -------------------------------------------------------- milled shape on the voxel model
// Signed distance to a rounded rectangle: negative inside the pocket.
function distance(x, y, [length, width, radius, angle, cx, cy]){
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const u = Math.abs((x - cx) * c + (y - cy) * s) - length / 2 + radius, v = Math.abs((y - cy) * c - (x - cx) * s) - width / 2 + radius;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - radius;
}
// Plays the program and compares the stock with the shape above and below the floor.
function mill(label, num, changes, shape, {tool = {}, x = 0, y = 0} = {}){
  const code = H.program(start() + def(num, changes) + call(x, y)), c = S.context(code);
  Object.assign(c.toolLibrary[0], tool);
  assert.deepStrictEqual(messages(c.validateProgram(code), 'err'), [], `${label}: validator`);
  c.prog = c.parseProgram(code); c.sub = c.prog.sub;
  assert.deepStrictEqual(messages(c.prog.problems, 'err'), [], `${label}: parser`);
  const warnings = [];
  c.latchSimWarning = text => warnings.push(text);
  c.vxInit(c.prog);
  for(let ticks = 0; c.mode !== 'done' && ticks < 20000; ticks++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
  assert.strictEqual(c.mode, 'done', `${label}: runs to the end`);
  assert.deepStrictEqual(c.hits, [], `${label}: no rapid move through material`);
  assert.deepStrictEqual(warnings, [], `${label}: no warnings`);
  const v = c.VX, floor = 20 + Object.assign({}, BASE[num], changes).Q201, tolerance = 0.1 * Math.max(v.dx, v.dy);
  const stock = (ix, iy, z) => v.grid[(Math.round((z - v.oz) / v.dz) * v.ny + iy) * v.nx + ix];
  const wrong = {left: 0, gouged: 0, deep: 0};
  for(let iy = 2; iy < v.ny - 2; iy++) for(let ix = 2; ix < v.nx - 2; ix++){
    const d = distance(v.ox + ix * v.dx, v.oy + iy * v.dy, shape), full = stock(ix, iy, floor + 1.5 * v.dz);
    if(d < -tolerance && full) wrong.left++;
    if(d > tolerance && !full) wrong.gouged++;
    if(!stock(ix, iy, floor - 1.5 * v.dz)) wrong.deep++;
  }
  return wrong;
}
const exact = (label, ...rest) => assert.deepStrictEqual(mill(label, ...rest), {left: 0, gouged: 0, deep: 0}, `${label}: milled shape`);
const ramp = {ANGLE: 5}, hollow = {ANGLE: 5, RCUTS: 0};
exact('251', 251, {}, [60, 20, 5, 0, 0, 0]);
exact('251 finished, corner radius, turned', 251, {Q220: 8, Q224: 30, Q368: 0.3, Q369: 0.2, Q338: 5}, [60, 20, 8, 30, 0, 0]);
exact('251 from its lower left corner', 251, {Q367: 1}, [60, 20, 5, 0, 10, 5], {x: -20, y: -5});
// 66 mm: 28 mm for the laps, so four of 7 mm = 1.4 x R; three would leave the corners.
exact('251 largest overlap, sharp corners', 251, {Q218: 66, Q219: 66, Q370: 1.41}, [66, 66, 5, 0, 0, 0]);
exact('251 helix without center cut', 251, {Q219: 30, Q366: 1}, [60, 30, 5, 0, 0, 0], {tool: hollow});
exact('251 reciprocating without center cut', 251, {Q219: 30, Q366: 2}, [60, 30, 5, 0, 0, 0], {tool: hollow});
exact('251 roughing only', 251, {Q215: 1, Q368: 1}, [58, 18, 5, 0, 0, 0]);
exact('252', 252, {Q370: 1.41, Q368: 0.3, Q369: 0.2}, [40, 40, 20, 0, 0, 0]);
exact('252 helix', 252, {Q366: 1}, [40, 40, 20, 0, 0, 0], {tool: ramp});
exact('253', 253, {Q368: 0.3, Q369: 0.2}, [60, 14, 7, 0, 0, 0]);
exact('253 as wide as the tool', 253, {Q219: 10, Q374: 45}, [60, 10, 5, 45, 0, 0]);
exact('253 ramp, from its left end', 253, {Q219: 12, Q367: 1, Q366: 1}, [60, 12, 6, 0, 0, 0], {x: -30, tool: hollow});
// The probe itself must see a pocket that is 2 mm too small or too large.
assert.ok(mill('probe', 251, {}, [62, 22, 5, 0, 0, 0]).left > 100);
assert.ok(mill('probe', 251, {}, [58, 18, 5, 0, 0, 0]).gouged > 100);

console.log('M7 pocket, slot and pattern cycle tests passed');
