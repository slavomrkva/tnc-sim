// Arcs in the planes Z/X and Y/Z (audit N-4; Klartext manual pp. 88 and 166) and
// the tolerance for the end point of a C block (audit N-11, p. 166: 0.016 mm).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const H = require('./_cycle-harness.js');

const list = (problems, sev) => Array.from(problems).filter(p => !sev || p.sev === sev).map(p => p.msg);
const START = 'TOOL CALL 4 Z S1000 F200\nM3\n';
function run(body){
  const code = H.program(START + body), r = H.parse(code), lines = code.split('\n');
  r.checks = Array.from(H.validate(code));
  r.errors = [...new Set(list(r.checks, 'err').concat(list(r.resultProblems, 'err')))];
  r.of = text => r.sub.filter(s => lines[s.srcLine] === text);
  return r;
}
const at = p => [p.x, p.y, p.z].map(v => +v.toFixed(4) + 0);
function ok(body, msg){
  const r = run(body);
  assert.deepStrictEqual(r.errors, [], msg);
  for(let i = 1; i < r.sub.length; i++){
    const a = r.sub[i - 1].to, b = r.sub[i].from;
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9, msg + ': continuous');
  }
  return r;
}
const fails = (body, re, msg) => {
  const r = run(body);
  assert.ok(list(r.checks, 'err').some(m => re.test(m)), `${msg}: validator ${JSON.stringify(r.errors)}`);
  assert.ok(list(r.resultProblems, 'err').some(m => re.test(m)), `${msg}: simulation`);
  assert.ok(r.sub.every(s => [s.to.x, s.to.y, s.to.z].every(isFinite)), msg + ': finite');
};
// All points of the arc on the circle with the chords within 0.01 mm, the middle
// of the path at `mid`, the end at `end`.
function arc(r, block, axes, center, radius, mid, end){
  const s = r.of(block), other = ['x', 'y', 'z'].find(a => !axes.includes(a));
  assert.ok(s.length >= 8, block + ': an arc');
  s.forEach(q => {
    assert.ok(Math.abs(Math.hypot(q.to[axes[0]] - center[0], q.to[axes[1]] - center[1]) - radius) < 1e-6, block + ': on the circle');
    const m = axes.map((a, i) => (q.from[a] + q.to[a]) / 2 - center[i]);
    assert.ok(radius - Math.hypot(m[0], m[1]) < 0.0101, block + ': chord');
    assert.strictEqual(q.to[other], s[0].from[other], block + ': in its plane');
  });
  assert.deepStrictEqual(at(s[s.length - 1].to), end, block + ': end');
  const half = s.length / 2, p = Number.isInteger(half) ? s[half - 1].to : null;
  if(p && mid) mid.forEach((v, i) => assert.ok(Math.abs(at(p)[i] - v) < 1e-3, `${block}: middle ${at(p)}`));
}
const S45 = Math.SQRT1_2;

// ── Z/X: +Z is the reference axis, DR+ turns from +Z to +X ──
{
  // Quarter circle down into the material and out again, as CAM thread milling writes it.
  const r = ok('L X+10 Y+5 Z+20 R0 F500\nCC X+20 Z+20\nCP IPA-90 DR-\nL X+25\nCC X+25 Z+20\nCP IPA-90 DR- F300\nL Z+30', 'N-4: CP in Z/X');
  arc(r, 'CP IPA-90 DR-', ['x', 'z'], [20, 20], 10, [20 - 10 * S45, 5, 20 - 10 * S45], [20, 5, 10]);
  arc(r, 'CP IPA-90 DR- F300', ['x', 'z'], [25, 20], 10, [25 + 10 * S45, 5, 20 - 10 * S45], [35, 5, 20]);
  assert.ok(r.of('CP IPA-90 DR- F300').every(s => s.feed === 300 && !s.rapid));
  arc(ok('L X+10 Y+5 Z+20 R0 F500\nCC Z+20 X+20\nCP PA-180 DR-', 'N-4: CP PA'), 'CP PA-180 DR-', ['x', 'z'], [20, 20], 10, [20 - 10 * S45, 5, 20 - 10 * S45], [20, 5, 10]);
  arc(ok('L X+10 Y+5 Z+20 R0 F500\nCC X+20 Z+20\nC X+20 Z+10 DR-', 'N-4: C'), 'C X+20 Z+10 DR-', ['x', 'z'], [20, 20], 10, [20 - 10 * S45, 5, 20 - 10 * S45], [20, 5, 10]);
  arc(ok('L X+10 Y+5 Z+20 R0 F500\nCC IX+10 IZ+0\nC IX+10 IZ+10 DR+', 'N-4: incremental'), 'C IX+10 IZ+10 DR+', ['x', 'z'], [20, 20], 10, [20 - 10 * S45, 5, 20 + 10 * S45], [20, 5, 30]);
  const full = ok('L X+10 Y+5 Z+20 R0 F500\nCC X+20 Z+20\nC X+10 Z+20 DR+', 'N-4: full circle').of('C X+10 Z+20 DR+');
  assert.ok(Math.abs(full.reduce((n, s) => n + s.len, 0) - 20 * Math.PI) < 0.02, 'N-4: full circle');
}

// ── Y/Z: +Y is the reference axis, DR+ turns from +Y to +Z ──
{
  const r = ok('L X+5 Y+30 Z+20 R0 F500\nCC Y+20 Z+20\nC Y+20 Z+10 DR-\nCP IPA+180 DR+', 'N-4: Y/Z');
  arc(r, 'C Y+20 Z+10 DR-', ['y', 'z'], [20, 20], 10, [5, 20 + 10 * S45, 20 - 10 * S45], [5, 20, 10]);
  arc(r, 'CP IPA+180 DR+', ['y', 'z'], [20, 20], 10, [5, 30, 20], [5, 20, 30]);
}

// ── LP, and the plane changed by every CC ──
{
  const r = ok('L X+0 Y+5 Z+30 R0 F500\nCC Z+0 X+0\nLP PR+40 PA+30\nLP IPA+60\nLP PR+45\nCC X+0 Y+0\nCP IPA+90 DR+\nCC Z+0 X+0\nCP IPA-90 DR-', 'N-4: LP');
  assert.deepStrictEqual(at(r.of('LP PR+40 PA+30')[0].to), [20, 5, 34.641]);
  assert.deepStrictEqual(at(r.of('LP IPA+60')[0].to), [40, 5, 0]);
  assert.deepStrictEqual(at(r.of('LP PR+45')[0].to), [45, 5, 0]);
  const flat = r.of('CP IPA+90 DR+');
  assert.ok(flat.every(s => Math.abs(s.to.z) < 1e-9), 'N-4: back in X/Y');
  assert.deepStrictEqual(at(flat[flat.length - 1].to), [-5, 45, 0]);
  assert.strictEqual(r.of('LP IPA+60').length, 1);
  // N-36: a cone in steps, IPR counts from the current radius in this plane too.
  const cone = ok('L X+0 Y+5 Z+30 R0 F500\nCC Z+0 X+0\nCP IPA+90 DR+\nLP IPR+5\nCP IPA-90 DR-\nLP IPR-10 IPA+90', 'N-36: IPR in Z/X');
  assert.deepStrictEqual(at(cone.of('LP IPR+5')[0].to), [35, 5, 0]);
  assert.deepStrictEqual(at(cone.of('LP IPR-10 IPA+90')[0].from), [0, 5, 35]);
  assert.deepStrictEqual(at(cone.of('LP IPR-10 IPA+90')[0].to), [25, 5, 0]);
  fails('L X+0 Y+5 Z+30 R0 F500\nCC Z+0 X+0\nLP IPR-31', /PR must not be negative/, 'N-36: below the pole');
}

// ── Datum shift, mirroring and rotation move the whole arc ──
{
  const r = ok('CYCL DEF 7.0\nCYCL DEF 7.1 X+5\nCYCL DEF 7.2 Z+10\nCYCL DEF 10.0\nCYCL DEF 10.1 ROT+90\nL X+10 Y+0 Z+0 R0 F500\nCC X+0 Z+0\nCP IPA+90 DR+', 'N-4: transformed');
  const s = r.of('CP IPA+90 DR+');
  assert.deepStrictEqual(at(s[0].from), [5, 10, 10]);
  assert.deepStrictEqual(at(s[s.length - 1].to), [5, 0, 0]);
  arc(ok('CYCL DEF 8.0\nCYCL DEF 8.1 X\nL X+10 Y+5 Z+20 R0 F500\nCC X+20 Z+20\nCP IPA-90 DR-', 'N-4: mirrored'), 'CP IPA-90 DR-', ['x', 'z'], [-20, 20], 10, [-20 + 10 * S45, 5, 20 - 10 * S45], [-20, 5, 10]);
}

// ── A cycle call at the end of such a block ──
{
  const drill = 'CYCL DEF 200\nQ200=+2\nQ201=-10\nQ206=+150\nQ202=+5\nQ210=+0\nQ203=+20\nQ204=+50\nQ211=+0\n';
  const r = ok(drill + 'L X+0 Y+0 Z+30 R0 FMAX\nCC X+0 Z+0\nLP PR+50 PA+37 FMAX M99', 'N-4: M99');
  assert.ok(r.sub.some(s => !s.rapid && Math.abs(s.to.z - 10) < 1e-6), 'N-4: the cycle runs');
}

// ── What stays unsupported says so ──
{
  const from = 'L X+10 Y+0 Z+0 R0 F500\n', pole = from + 'CC X+0 Z+0\n';
  fails(pole + 'CP IPA+90 IY+5 DR+', /helix\) is simulated only in the plane X\/Y/, 'helix');
  fails(pole + 'C Y+5 DR+', /must lie in the plane Z\/X of CC/, 'axis outside the plane');
  fails(pole + 'C X+5 Z+0 DR+', /not on the circle/, 'end beside the circle');
  fails(pole + 'CP IPA-90 DR+', /same sign/, 'IPA against DR');
  fails(pole + 'CP IPA+90 DR+\nCT X+20 Y+20', /CT requires a preceding XY contour move/, 'CT behind');
  fails(pole + 'CP IPA+90 DR+\nRND R2\nL X+20 Y+20', /RND next to an arc or a polar line/, 'RND behind');
  fails(from + 'L X+5\nRND R2\nCC X+0 Z+0\nCP IPA+90 DR+', /RND next to an arc or a polar line/, 'RND in front');
  fails('L X+10 Y+0 Z+0 RL F500\nCC X+0 Z+0\nCP IPA+90 DR+\nL X+20 R0', /RL active .* not simulated in the plane Z\/X/, 'RL');
  fails(from + 'CC X+0 Y+0 Z+0\nCP IPA+90 DR+', /two coordinates of one plane/, 'three axes');
  fails(from + 'CC X+0 Y+0\nCC Z+5\nCP IPA+90 DR+', /CC needs both coordinates/, 'Z alone');
  assert.ok(run(from + 'CC X+0 Y+0\nC X+0 Z+10 DR+').errors.some(m => /Z in a C block needs a circle center in the same plane/.test(m)), 'C with Z around a pole in X/Y');
  assert.ok(run(from + 'CR X+20 Z+0 R+10 DR+').errors.some(m => /supported only for C and CP/.test(m)), 'CR');
  assert.ok(run(from + 'CC X+0 Z+0\nAPPR PLCT PR+20 PA+0 R5 RL F300').errors.some(m => /requires a pole CC with X and Y/.test(m)), 'APPR PLCT');
}

// ── N-11: the end point of C up to 0.016 mm beside the circle ──
{
  const r = ok('L X+10 Y+0 Z+0 R0 F500\nCC X+0 Y+0\nC X+0.004 Y+10.0145 DR+\nL Y+20', 'N-11');
  const s = r.of('C X+0.004 Y+10.0145 DR+');
  assert.deepStrictEqual(at(s[s.length - 1].to), [0.004, 10.0145, 0], 'N-11: ends at the programmed point');
  const steps = s.map(q => q.len);
  assert.ok(Math.max(...steps) - Math.min(...steps) < 1e-6, 'N-11: without a kink at the end');
  s.forEach(q => { const d = Math.hypot(q.to.x, q.to.y); assert.ok(d > 9.98 && d < 10.03, 'N-11: near the circle ' + d); });
  fails('L X+10 Y+0 Z+0 R0 F500\nCC X+0 Y+0\nC X+0 Y+10.017 DR+', /not on the circle/, 'N-11: 0.017 mm');
  // Nearly a full circle: the center must not move along the short chord.
  const full = ok('L X+10 Y+0 Z+0 R0 F500\nCC X+0 Y+0\nC X+10.012 Y-0.01 DR+', 'N-11: circle').of('C X+10.012 Y-0.01 DR+');
  assert.deepStrictEqual(at(full[full.length - 1].to), [10.012, -0.01, 0]);
  assert.ok(full.every(q => Math.abs(Math.hypot(q.to.x, q.to.y) - 10) < 0.0121), 'N-11: circle');
  arc(ok('L X+10 Y+5 Z+20 R0 F500\nCC X+20 Z+20\nC X+20 Z+10 DR-', 'N-11'), 'C X+20 Z+10 DR-', ['x', 'z'], [20, 20], 10, null, [20, 5, 10]);
  assert.strictEqual(ok('L X+10 Y+5 Z+20 R0 F500\nCC X+20 Z+20\nC X+20 Z+9.99 DR-', 'N-11: Z/X').sub.pop().to.z, 9.99);
}

// ── N-11 with radius compensation and in a contour subprogram ──
{
  // Rounded rectangle 60 x 40, R10, end points up to 0.015 mm beside the circles.
  const contour = e => `L X+0 Y-20 Z+15 RL F500\nL X+20\nCC X+20 Y-10\nC X+${(30 + e).toFixed(4)} Y-10 DR+\nL Y+10\nCC X+20 Y+10\nC X+20 Y+${(20 + e).toFixed(4)} DR+\nL X-20\nCC X-20 Y+10\nC X-30 Y+10 DR+\nL Y-10\nCC X-20 Y-10\nC X-20 Y-20 DR+\nL X+0`;
  const around = e => ok('L X+0 Y-40 Z+15 R0 FMAX\n' + contour(e) + '\nL Y-40 R0 FMAX', 'N-11: RL ' + e).sub.filter(s => s.rc === 'RL' && !s.rcActivation);
  const box = s => ['x', 'y'].map(a => [Math.min(...s.map(q => q.to[a])), Math.max(...s.map(q => q.to[a]))]);
  const exact = box(around(0));
  [0.0005, 0.009, 0.015].forEach(e => box(around(e)).forEach((b, i) => b.forEach((v, j) =>
    assert.ok(Math.abs(v - exact[i][j]) < 0.02, `N-11: RL with ${e}: ${v} instead of ${exact[i][j]}`))));
  const body = e => 'CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL1\nCYCL DEF 25 CONTOUR TRAIN\nQ1=-5\nQ3=+0\nQ5=+20\nQ7=+50\nQ10=-5\nQ11=+100\nQ12=+200\nQ15=+1\nL X+0 Y-40 Z+50 R0 FMAX M3\nCYCL CALL\nL Z+90 R0 FMAX M30\nLBL 1\n' + contour(e).replace(' Z+15', '') + '\nLBL 0';
  const train = e => box(ok(body(e), 'N-11: contour ' + e).sub.filter(s => s.to.z < 16 && !s.rapid));
  const plain = train(0);
  train(0.009).forEach((b, i) => b.forEach((v, j) => assert.ok(Math.abs(v - plain[i][j]) < 0.02, 'N-11: contour subprogram')));
}

// ── A whole workshop program with 90 such arcs, mirrored, cutter 7 / 106 / 31 ──
{
  const code = fs.readFileSync(path.join(__dirname, 'programs', '008-117-010_Aussen.h'), 'utf8').replace('008-117-010 Aussen', 'AUSSEN').replace('008-117-010 Aussen', 'AUSSEN');
  [7, 31, 106].forEach(n => { H.TOOLS[n] = {T: n, TYPE: 'MILL', R: 4, R2: 0, DR: 0, DR2: 0, DL: 0, ANGLE: 0, RCUTS: 4, LCUTS: 30, L: 80}; });
  assert.deepStrictEqual(list(H.validate(code), 'err'), [], '008-117-010: validator');
  const r = H.parse(code), lines = code.split('\n');
  assert.deepStrictEqual(list(r.resultProblems, 'err'), [], '008-117-010: simulation');
  const arcs = lines.map((l, i) => /^\d+ C  X/.test(l) ? i : -1).filter(i => i >= 0);
  assert.ok(arcs.length > 60 && arcs.every(i => r.sub.some(s => s.srcLine === i)), '008-117-010: every C cuts');
}
console.log('parser-arcs-upright.test.js: OK');
