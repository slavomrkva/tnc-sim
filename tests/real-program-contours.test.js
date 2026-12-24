'use strict';
// Contours as real programs write them (audit step 6b): jumps and label calls in a
// contour subprogram (N-8), typing errors in it (N-17), a contour that runs on along its
// own beginning (N-29), RL in the second block, a negative radius, C without an end
// point and a plunge under RL/RR (N-13), a Cycle 25 contour that crosses itself (A2-4).
const assert = require('assert');
const H = require('./_cycle-harness.js');
const c = H.makeContext();

const contour = (body, q = {}, tail = [], pocket) => c.slContourFromLabels(['LBL 7'].concat(body, ['LBL 0'], tail), 7, q, pocket);
const good = (body, q, tail, pocket) => { const r = contour(body, q, tail, pocket); assert.ok(r.ok, body.join(' / ') + ': ' + JSON.stringify(r.problems)); return r; };
const bad = (body, line, text, tail, pocket) => {
  const r = contour(body, {}, tail, pocket), errors = r.problems.filter(p => p.sev === 'err');
  assert.ok(!r.ok && errors.some(p => p.line === line && text.test(p.msg)), body.join(' / ') + ': ' + JSON.stringify(r.problems));
  return errors;
};
const shape = r => JSON.stringify(r.elements.map(e => [e.type, e.from, e.to, e.cx, e.cy, e.r, e.sweep].map(v => JSON.stringify(v, (k, n) => typeof n === 'number' ? +n.toFixed(6) + 0 : n))));
const equal = (a, b, name, tail, q) => assert.strictEqual(shape(good(a, q, tail)), shape(good(b)), name);

const program = (body, contours) => 'BLK FORM 0.1 Z X-60 Y-60 Z-20\nBLK FORM 0.2 X+60 Y+60 Z+0\nTOOL CALL 23 Z S3000 F500\nM3\n' + body + '\nL Z+50 R0 FMAX M30\n' + contours;
const train = (q3, q15 = 1) => 'CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL1\nCYCL DEF 25 CONTOUR TRAIN\nQ1=-5\nQ3=' + q3 + '\nQ5=+0\nQ7=+50\nQ10=-5\nQ11=+100\nQ12=+200\nQ15=' + q15 + '\nL X+0 Y+0 Z+50 R0 FMAX\nCYCL CALL';
const pocket = 'CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL1\nCYCL DEF 20 CONTOUR DATA\nQ1=-4\nQ2=+1\nQ3=+0\nQ4=+0\nQ5=+0\nQ6=+2\nQ7=+50\nQ8=+0\nQ9=+1\nCYCL DEF 22 ROUGH-OUT\nQ10=-4\nQ11=+100\nQ12=+200\nQ18=+0\nQ19=+0\nQ208=+9999\nCYCL CALL';
const run = text => { const code = /^BEGIN PGM/.test(text) ? text : 'BEGIN PGM T MM\n' + (/BLK FORM/.test(text) ? '' : 'BLK FORM 0.1 Z X-60 Y-60 Z-20\nBLK FORM 0.2 X+60 Y+60 Z+0\n') + text + (/M30/.test(text) ? '' : ' M30') + '\nEND PGM T MM';
  const v = H.validate(code), r = H.parse(code), all = Array.from(v).concat(Array.from(r.resultProblems));
  return { sub: Array.from(r.sub), err: all.filter(p => p.sev === 'err').map(p => p.msg), warn: all.filter(p => p.sev === 'warn').map(p => p.msg) }; };
const clean = (code, name) => { const r = run(code); assert.deepStrictEqual(r.err, [], name); return r; };
const box = (sub, z) => { const p = sub.filter(s => Math.abs(s.to.z - z) < 1e-6 && Math.abs(s.from.z - z) < 1e-6).flatMap(s => [s.from, s.to]);
  return [Math.min(...p.map(a => a.x)), Math.min(...p.map(a => a.y)), Math.max(...p.map(a => a.x)), Math.max(...p.map(a => a.y))].map(v => +v.toFixed(3) + 0); };
const path = sub => sub.map(s => [s.from.x, s.from.y, s.from.z, s.to.x, s.to.y, s.to.z, s.rapid].map(v => typeof v === 'number' ? +v.toFixed(5) + 0 : v).join(' ')).join('\n');

// ── N-8: jumps and label calls run as in the program ──
{
  // A hexagon point by point, the jump goes to the label of the contour itself.
  const hexagon = ['Q42 = 10 * COS Q41', 'Q43 = 10 * SIN Q41', 'L X+Q42 Y+Q43 RL', 'Q41 = Q41 + 60', 'FN 12: IF +Q41 LT +361 GOTO LBL 7'];
  const r = good(hexagon, { 41: 0 });
  assert.strictEqual(r.elements.length, 6);
  assert.ok(r.closed && Math.abs(r.area - 150 * Math.sqrt(3)) < 0.01, 'hexagon ' + r.area);
  assert.strictEqual(good(['Q41 = 0', 'LBL 8'].concat(hexagon).map(l => l.replace('LBL 7', 'LBL 8'))).elements.length, 6, 'a label inside the contour');
  const square = ['L X+0 Y+0 RL', 'L X+10', 'L Y+10', 'L X+0', 'L Y+0'];
  equal(['CALL LBL 9'], square, 'a contour that only calls another one', ['LBL 9'].concat(square, ['LBL 0']));
  equal(['CALL LBL Q30'], square, 'CALL LBL Q30', ['LBL 9'].concat(square, ['LBL 0']), { 30: 9 });
  equal(['L X+0 Y+0 RL', 'LBL 8', 'L IX+5', 'L IY+5', 'CALL LBL 8 REP2'], ['L X+0 Y+0 RL', 'L X+5', 'L Y+5', 'L X+10', 'L Y+10', 'L X+15', 'L Y+15'], 'program section repeat');
  equal(['L X+0 Y+0 RL', 'CALL LBL 9 REP2', 'L X+0'], ['L X+0 Y+0 RL', 'L X+5', 'L X+10', 'L X+0'], 'a subprogram twice', ['LBL 9', 'L IX+5', 'LBL 0']);
  equal(['L X+0 Y+0 RL', 'FN 9: IF +Q1 EQU +0 GOTO LBL 8', 'L X+30', 'LBL 8', 'L X+5'], ['L X+0 Y+0 RL', 'L X+5'], 'a jump that is taken', [], { 1: 0 });
  equal(['CC X+0 Y+0', 'L X+10 Y+0 RL', 'LP IPR+5', 'LP IPR-3 IPA+90'], ['CC X+0 Y+0', 'L X+10 Y+0 RL', 'LP PR+15', 'LP PR+12 PA+90'], 'N-36: LP IPR in a contour');
  bad(['CC X+0 Y+0', 'L X+10 Y+0 RL', 'LP IPR-11'], 3, /PR must not be negative/);
  bad(['CC X+0 Y+0', 'L X+10 Y+0 RL', 'LP PR+5 IPR+2'], 3, /PR is programmed more than once/);
  bad(['CC X+0 Y+0', 'LP IPR+10 PA+0 RL', 'L X+5'], 2, /first block must be/);
  bad(['L X+0 Y+0 RL', 'FN 9: IF +Q1 EQU +0 GOTO LBL 7'], 2, /Q1 has no value/);
  bad(['L X+0 Y+0 RL', 'FN 9: IF +0 EQU +0 GOTO LBL 6'], 2, /LBL 6 missing/);
  bad(['L X+0 Y+0 RL', 'CALL LBL Q3'], 2, /Q3 has no value/);
  bad(['CALL LBL 9'], 4, /limit of 32 levels/, ['LBL 9', 'CALL LBL 9', 'LBL 0']);
  assert.strictEqual(bad(['L X+0 Y+0 RL', 'L IX+1', 'FN 9: IF +0 EQU +0 GOTO LBL 7'], 3, /endless loop/).length, 1, 'one report for an endless loop');
  // A label without LBL 0 is still an error.
  assert.match(c.slContourFromLabels(['LBL 1', 'L X+0 Y+0', 'L X+5', 'LBL 2', 'L X+0 Y+0', 'L X+5', 'LBL 0'], 1, {}).problems[0].msg, /LBL 0 missing/);

  // The whole program: the called contours are no blocks of the program run.
  const direct = run(program(pocket, 'LBL 1\nL X-20 Y-20 RL\nL X+20\nL Y+20\nL X-20\nL Y-20\nLBL 0'));
  const called = clean(program('Q30 = 12\n' + pocket, 'LBL 1\nCALL LBL Q30\nLBL 0\nLBL 11\nL X-9 Y-9 RL\nL X+9\nL Y+9\nL X-9\nLBL 0\nLBL 12\nL X-20 Y-20 RL\nL X+20\nL Y+20\nL X-20\nL Y-20\nLBL 0'), 'the contour is chosen with Q30');
  assert.strictEqual(path(called.sub), path(direct.sub), 'pocket of LBL 12');
  const loop = clean(program('Q41 = 0\n' + pocket, 'LBL 1\nQ42 = 20 * COS Q41\nQ43 = 20 * SIN Q41\nL X+Q42 Y+Q43 RL\nQ41 = Q41 + 90\nFN 12: IF +Q41 LT +361 GOTO LBL 1\nLBL 0'), 'pocket with a loop');
  assert.deepStrictEqual(box(loop.sub, -4).map(v => Math.abs(v) > 14 && Math.abs(v) < 18), [true, true, true, true], 'the rhombus is cleared');
}

// ── N-17: a typing error must not change the contour silently ──
for (const [block, text] of [['L X+30 Y+.5', /Unsupported token "Y\+\.5"/], ['L X+3O Y+20', /Unsupported token "X\+3O"/], ['L X+30 YY+20', /"YY\+20"/],
  ['L X+30 X+40 Y+5', /X is programmed more than once/], ['L X+30 IX+4', /X is programmed more than once/], ['L X+30 Y+20 ABC', /"ABC"/], ['L X+30 DR+', /"DR\+"/],
  ['CR X+30 Y+0 R20', /DR missing/], ['CR X+30 Y+0 R20 DR+ PA+5', /"PA\+5"/], ['CT X+30 Y+5 R3', /"R3"/], ['RND R5 X+3', /"X\+3"/], ['CC X+5 Y+5 R0', /"R0"/], ['L X+30 M8 Y+5', /"Y\+5"/]])
  bad(['L X+0 Y+0 RL', 'L X+10', block, 'L Y+40'], 3, text);
{
  const r = good(['L X+0 Y+0 RL F AUTO M13', 'L IX+10 FMAX', 'RND R2 F200', 'L IY+10 RL F+500 M8 M9', 'CC IX-10 IY+0', 'CP IPA+90 DR+ F300', 'CR X+0 Y+0 R+20 DR-']);
  assert.strictEqual(r.problems.filter(p => p.sev === 'warn').length, 2, 'feeds and M functions stay a warning');
}

// ── N-29: the end runs on along the beginning ──
{
  const at = c.NO_TRANSFORM, square = ['L X-20 Y+5 RL', 'L Y-20', 'L X+20', 'L Y+20', 'L X-20'];
  const area = body => good(body, {}, [], at).area;
  assert.ok(Math.abs(area(square.concat('L Y+3')) - 1600) < 1e-6, '2 mm along the first line');
  assert.strictEqual(shape(good(square.concat('L Y+3'), {}, [], at)), shape(good(square.concat('L Y+5'), {}, [], at)), 'like the exact end');
  assert.strictEqual(good(square.concat('RND R3', 'L Y+3'), {}, [], at).elements.length, 6, 'with a corner before it');
  assert.ok(Math.abs(area(['CC X+0 Y+0', 'L X+10 Y+0 RL', 'CP IPA+370 DR+']) - Math.PI * 100) < 0.2, 'a circle of 370 degrees');
  assert.ok(Math.abs(area(['CC X+0 Y+0', 'L X+10 Y+0 RL', 'CP IPA+200 DR+', 'CP IPA+170 DR+']) - Math.PI * 100) < 0.2, 'two arcs, 370 degrees');
  const real = 'LBL 1\nL X-20 Y+5 RL F AUTO M13\nL Y-20\nRND R4\nL X+20\nRND R4\nL Y+20\nRND R4\nL X-20\nRND R4\nL Y+4\nLBL 0';
  assert.strictEqual(path(clean(program(pocket, real), 'the pocket is machined').sub), path(clean(program(pocket, real.replace('L Y+4', 'L Y+5')), 'exact end').sub), 'same path');
  for (const end of ['L X-15 Y+6\nL X-25 Y-4'])
    assert.ok(run(program(pocket, 'LBL 1\n' + square.concat(end).join('\n') + '\nLBL 0')).err.some(m => /crosses itself/.test(m)), 'still crosses itself: ' + end);
}

// ── N-13 ──
{
  // (d) RL in the second block is for the whole contour.
  const first = clean(program(train('+0'), 'LBL 1\nL X-20 Y-20 RL\nL X+20\nL Y+20\nLBL 0'), 'RL in the first block');
  for (const start of ['L X-20 Y-20', 'L X-20 Y-20 R0 F AUTO']) {
    const second = clean(program(train('+0'), 'LBL 1\n' + start + '\nL X+20 RL\nL Y+20\nLBL 0'), 'RL in the second block');
    assert.strictEqual(path(second.sub), path(first.sub), start);
    assert.ok(second.warn.some(m => /RL belongs in the first block of the contour/.test(m)), 'and a warning');
  }
  bad(['L X+0 Y+0', 'L X+10', 'L Y+10 RL'], 3, /first block of the contour only/);

  // (a) Radius 2 plus Q3 = -5: the center runs 3 mm on the other side.
  const L = 'LBL 1\nL X-20 Y-20 RL\nL X+20\nL Y+20\nLBL 0';
  assert.deepStrictEqual(box(clean(program(train('+1'), L), 'Q3 = 1').sub, -5), [-20, -17, 17, 20], 'RL with radius 3: inside');
  const negative = clean(program(train('-5'), L), 'Q3 = -5');
  assert.deepStrictEqual(box(negative.sub, -5), [-20, -23, 23, 20], 'radius -3: outside');
  assert.ok(negative.warn.some(m => /other side of the contour/.test(m)), 'and a warning');
  assert.deepStrictEqual(box(clean(program(train('-2'), L), 'Q3 = -2').sub, -5), [-20, -20, 20, 20], 'radius 0: on the contour');

  // (b) C DR+ is a full circle.
  const circle = end => 'TOOL CALL 23 Z S3000 F500\nM3\nL X+10 Y+0 Z+5 R0 FMAX\nL Z-1\nCC X+0 Y+0\nC ' + end + '\nL Z+50 R0 FMAX';
  assert.strictEqual(path(clean(circle('DR+'), 'C DR+').sub), path(clean(circle('X+10 Y+0 DR+'), 'C X+10 Y+0 DR+').sub), 'C DR+');
  assert.strictEqual(path(clean(circle('DR- F300'), 'C DR-').sub), path(clean(circle('X+10 DR- F300'), 'C X+10 DR-').sub), 'C DR-');
  assert.ok(run(circle('')).err.some(m => /DR missing/.test(m)), 'C alone');
  equal(['CC X+0 Y+0', 'L X+10 Y+0 RL', 'C DR+'], ['CC X+0 Y+0', 'L X+10 Y+0 RL', 'CP IPA+360 DR+'], 'C DR+ in a contour');
  const upright = clean('TOOL CALL 23 Z S3000 F500\nM3\nL X+10 Y+0 Z+30 R0 FMAX\nCC X+0 Z+30\nC DR+ F200\nL Z+50 R0 FMAX', 'C DR+ in the plane Z/X').sub.filter(s => !s.rapid);
  assert.deepStrictEqual([Math.min(...upright.map(s => s.to.z)), Math.max(...upright.map(s => s.to.z))].map(Math.round), [20, 40], 'the circle in Z/X');

  // (c) RL on the way to the contour, then the plunge in Z only.
  const start = 'TOOL CALL 23 Z S3000 F500\nM3\nL X-30 Y-30 Z+10 R0 FMAX\n', end = '\nL X-30 R0 F500\nL Z+50 FMAX';
  const plunge = clean(start + 'L X-20 Y-20 RL F500\nL Z+2 FMAX\nL Z-3 F100\nL X+20\nL Y+20\nL Z-6 F100\nL X-20\nL Y-20' + end, 'plunge under RL').sub;
  const cut = plunge.filter(s => s.rc === 'RL');
  assert.deepStrictEqual([cut[0].to.x, cut[0].to.y, cut[0].to.z].map(v => +v.toFixed(3)), [-20, -18, 10], 'the approach stays at its height');
  assert.ok(cut.filter(s => Math.abs(s.from.z - s.to.z) > 1e-9).every(s => Math.hypot(s.from.x - s.to.x, s.from.y - s.to.y) < 1e-9), 'every plunge is vertical');
  assert.deepStrictEqual(box(plunge, -3), [-20, -18, 18, 18], 'first two sides');
  assert.deepStrictEqual(box(cut, -6), [-18, -18, 18, 18].map((v, i) => i === 1 ? -20 : v), 'after the second plunge');
  assert.ok(run(start + 'L Z-3 RL F100\nL X+20\nL Y+20' + end).err.some(m => /pure Z move/.test(m)), 'RL cannot start with a Z move');
}

// ── A2-4: Cycle 25 along a contour that crosses itself ──
{
  const eight = side => 'LBL 1\nL X-20 Y-20 ' + side + '\nL X+20 Y+20\nL X-20\nL X+20 Y-20\nLBL 0';
  const r = clean(program(train('+0'), eight('RL')), 'only a warning');
  assert.ok(r.warn.some(m => /the contour crosses itself/.test(m)) && !r.warn.some(m => /too large/.test(m)), r.warn.join(' | '));
  const plain = body => clean(program(train('+0'), 'LBL 1\n' + body + '\nLBL 0'), body).warn.filter(m => /crosses itself/.test(m)).length;
  assert.strictEqual(plain(eight('R0').split('\n').slice(1, -1).join('\n')), 0, 'engraving with R0');
  assert.strictEqual(plain('L X-20 Y-20 RL\nL X+20\nL Y+20\nL X-20\nL Y-20\nL X+5'), 0, 'an overlap at the start');
  assert.strictEqual(plain('CC X+0 Y+0\nL X+20 Y+0 RL\nCP IPA+370 DR+'), 0, 'a circle of 370 degrees');
}

console.log('real program contours: jumps, typing errors, overlap, negative radius, full circle, plunge passed');
