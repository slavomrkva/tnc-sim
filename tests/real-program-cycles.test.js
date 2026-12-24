'use strict';
// Cycle values of real programs (audit step 6b): a pattern changes Q224 and Q203 of its
// cycle (N-14), rapid moves of Cycle 233 (N-15), Q208=FMAX and FAUTO of Cycle 201 (N-24),
// an allowance for floor as large as the depth (N-32), one report for Q344 > 0 (A1-4).
const assert = require('assert');
const H = require('./_cycle-harness.js');
const S = require('./_simulation-harness.js');

const def = (num, values) => 'CYCL DEF ' + num + ' ;TEST\n' + Object.entries(values).map(([q, v]) => '  ' + q + '=' + (typeof v === 'number' && v >= 0 ? '+' : '') + v + ' ;TEXT').join('\n') + '\n';
const START = 'TOOL CALL 1 Z S1000 F200\nM3\nL X+0 Y+0 Z+90 R0 FMAX\n';
function run(body){
  const code = H.program(body), r = H.parse(code), checks = Array.from(H.validate(code));
  // Problems merges both lists by line and text.
  const all = [...new Map(checks.concat(Array.from(r.resultProblems)).map(p => [p.line + p.sev + p.msg, p])).values()];
  return {sub: Array.from(r.sub).filter(s => !s.isMseg && !s.cycleEvent), lines: code.split('\n'), err: all.filter(p => p.sev === 'err'), warn: all.filter(p => p.sev === 'warn').map(p => p.msg)};
}
function clean(body, name){ const r = run(body); assert.deepStrictEqual(r.err.map(p => p.msg), [], name); return r; }
const path = r => r.sub.map(s => [s.rapid ? 'R' : s.feed, s.to.x, s.to.y, s.to.z].map(v => typeof v === 'number' ? +v.toFixed(5) + 0 : v).join(' ')).join('\n');

// ── N-14: the validator knows Q200, Q203, Q204 and Q224 of the pattern ──
{
  const stud = {Q218: 20, Q424: 24, Q219: 10, Q425: 14, Q220: 0, Q368: 0, Q224: 0, Q367: 0, Q207: 500, Q351: 1, Q201: -5, Q202: 5, Q206: 150, Q200: 2, Q203: 20, Q204: 50, Q370: 1};
  const grid = {Q225: 0, Q226: 0, Q237: 40, Q238: 0, Q242: 2, Q243: 1, Q224: 90, Q200: 2, Q203: 20, Q204: 50, Q301: 1};
  const end = clean(START + def(256, stud) + def(221, grid), 'stud pattern').sub.slice(-1)[0].to;
  // The stud stands at X+0 Y+40, turned by 90 degrees: the tool ends beside its short side.
  assert.ok(Math.abs(end.x) < 1e-6 && end.y > 50, 'the last stud is turned: ' + JSON.stringify(end));
  const arc = 'CC X+0 Y+' + (end.y - 5) + '\nC X+0 Y+' + (end.y - 10) + ' DR- F200';
  clean(START + def(256, stud) + def(221, grid) + arc, 'an arc right behind the pattern');
  clean(START + def(256, stud) + def(221, grid) + 'L X+0 Y+0 FMAX\nCYCL CALL\n' + arc.replace(/[\d.]+(?=\nC )|[\d.]+(?= DR)/g, v => String(+(v - 40).toFixed(6))), 'the next call keeps Q224 of the pattern');
}

// ── N-24: Cycle 201, Q208 = FMAX and FAUTO (p. 83) ──
{
  const ream = q208 => START + def(201, {Q200: 2, Q201: -8, Q206: 80, Q211: 0, Q208: q208, Q203: 20, Q204: 50}) + 'L X+5 Y+5 R0 FMAX M99';
  const up = q208 => { const s = clean(ream(q208), 'Q208=' + q208).sub.find(m => m.from.z === 12 && m.to.z === 22); return s.rapid ? 'FMAX' : s.feed; };
  assert.deepStrictEqual(['FMAX', 'MAX', 'FAUTO', 'AUTO', 0, 40].map(up), ['FMAX', 'FMAX', 200, 200, 80, 40]);
  assert.ok(run(ream(1).replace('Q206=+80', 'Q206=FMAX')).err.some(p => /FMAX is not supported/.test(p.msg)), 'Q206=FMAX stays an error');
}

// ── N-32: Q369 = the whole depth ──
{
  const pocket = {Q215: 0, Q218: 60, Q219: 30, Q220: 0, Q368: 0, Q224: 0, Q367: 0, Q207: 500, Q351: 1, Q201: -0.5, Q202: 5, Q369: 0.5, Q206: 150, Q338: 0, Q200: 2, Q203: 20, Q204: 50, Q370: 1, Q366: 1, Q385: 700, Q439: 0};
  const drop = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
  const round = Object.assign({Q223: 40}, drop(pocket, 'Q218', 'Q219', 'Q220', 'Q224', 'Q367'));
  const slot = Object.assign(drop(pocket, 'Q220', 'Q224', 'Q370'), {Q374: 0, Q219: 14});
  const stud = {Q218: 20, Q424: 24, Q219: 10, Q425: 14, Q220: 0, Q368: 0, Q224: 0, Q367: 0, Q207: 500, Q351: 1, Q201: -0.5, Q202: 5, Q206: 150, Q200: 2, Q203: 20, Q204: 50, Q370: 1, Q437: 0, Q215: 0, Q369: 0.5, Q338: 0, Q385: 700};
  const face = {Q389: 0, Q225: -40, Q226: -30, Q227: 20, Q386: 19.5, Q218: 60, Q219: 20, Q202: 4, Q369: 0.5, Q370: 1, Q207: 500, Q385: 700, Q253: 750, Q200: 2, Q357: 2, Q204: 50};
  const face3 = {Q215: 0, Q389: 1, Q350: 1, Q218: 60, Q219: 20, Q227: 20, Q386: 19.5, Q369: 0.5, Q202: 4, Q370: 1, Q207: 500, Q385: 700, Q253: 750, Q357: 2, Q200: 2, Q204: 50, Q347: 0, Q348: 0, Q349: 0, Q220: 0, Q368: 0, Q338: 0, Q367: -1};
  const CALL = 'L X+0 Y+0 R0 FMAX M99';
  for(const [num, values] of [[251, pocket], [252, round], [253, slot], [256, stud], [232, face], [233, face3]]){
    const level = r => r.sub.filter(s => !s.rapid && Math.abs(s.from.z - 19.5) < 1e-9 && Math.abs(s.to.z - 19.5) < 1e-9);
    const both = clean(START + def(num, values) + CALL, num + ': Q369 = depth');
    assert.ok(level(both).length > 2 && level(both).every(s => s.feed === 700 || s.feed === 750), num + ': the floor in one infeed at Q385');
    assert.ok(both.sub.filter(s => !s.rapid && s.from.z === s.to.z).every(s => s.feed !== 500), num + ': no roughing');
    if(num === 232) continue;
    // Q215=2 finishes the floor, as without the equality (a little deeper pocket roughed before).
    assert.strictEqual(path(clean(START + def(num, Object.assign({}, values, {Q215: 2})) + CALL, num + ': Q215=2')), path(both), num + ': Q215=2');
    clean(START + def(num, Object.assign({}, values, {Q215: 2, Q368: 0.2})) + CALL, num + ': with an allowance for side');
    const rough = clean(START + def(num, Object.assign({}, values, {Q215: 1})) + CALL, num + ': Q215=1');
    assert.ok(rough.warn.some(m => /Q369 is the whole depth/.test(m)) && !level(rough).length, num + ': nothing to rough out');
    assert.ok(run(START + def(num, Object.assign({}, values, {Q369: 0.6})) + CALL).err.some(p => /must not be greater than the depth/.test(p.msg)), num + ': larger is an error');
  }
  assert.ok(run(START + def(232, Object.assign({}, face, {Q369: 0.6})) + CALL).err.some(p => /must not be greater than the depth/.test(p.msg)), '232: larger is an error');
}

// ── N-15: no rapid move of Cycle 233 through the material ──
{
  const face = {Q215: 0, Q389: 2, Q350: 1, Q218: 60, Q219: 20, Q227: 20, Q386: 8, Q369: 0, Q202: 4, Q370: 1, Q207: 500, Q385: 700, Q253: 'FMAX', Q357: 2, Q200: 2, Q204: 50, Q347: 0, Q348: 0, Q349: 0, Q220: 0, Q368: 0, Q338: 0, Q367: -1};
  const hits = (changes, name) => {
    const code = ['BEGIN PGM F MM', 'BLK FORM 0.1 Z X-40 Y-30 Z+0', 'BLK FORM 0.2 X+20 Y-10 Z+20', START + def(233, Object.assign({}, face, changes)) + 'L X-40 Y-30 R0 FMAX M99\nL Z+90 R0 FMAX M30', 'END PGM F MM'].join('\n');
    const c = S.context(code);
    assert.deepStrictEqual(Array.from(c.validateProgram(code)).filter(p => p.sev === 'err').map(p => p.msg), [], name);
    c.prog = c.parseProgram(code); c.sub = c.prog.sub; c.latchSimWarning = () => {}; c.vxInit(c.prog);
    for(let i = 0; c.mode !== 'done' && i < 60000; i++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
    assert.strictEqual(c.mode, 'done', name);
    assert.ok(Array.from(c.sub).some(s => !s.rapid && s.to.z < 12), name + ': cuts');
    return Array.from(c.hits).length;
  };
  for(const Q389 of [2, 3]){
    assert.strictEqual(hits({Q389}, 'open'), 0, 'Q389=' + Q389 + ': Q202 = 4 with Q200 = 2');
    assert.strictEqual(hits({Q389, Q369: 3}, 'open, floor'), 0, 'Q389=' + Q389 + ': with an allowance for floor');
    assert.strictEqual(hits({Q389, Q347: -1}, 'wall'), 0, 'Q389=' + Q389 + ': wall at the start of the paths');
    assert.strictEqual(hits({Q389, Q347: -1, Q220: 4}, 'wall, arcs'), 0, 'Q389=' + Q389 + ': with arcs Q220');
    assert.strictEqual(hits({Q389, Q347: 1}, 'wall at the end'), 0, 'Q389=' + Q389 + ': wall at the end');
  }
  // A programmed Q253 stays the feed to the next path.
  const slow = clean(START + def(233, Object.assign({}, face, {Q347: -1, Q253: 750})) + 'L X-40 Y-30 R0 FMAX M99', 'Q253=750');
  assert.ok(slow.sub.some(s => s.feed === 750 && s.from.x === s.to.x && s.from.y !== s.to.y && s.from.z === s.to.z), 'to the next path at Q253');
}

// ── A1-4: one report for a positive Q344 ──
{
  const center = {Q200: 2, Q343: 1, Q201: -2, Q344: 5, Q206: 150, Q211: 0, Q203: 20, Q204: 50, Q342: 0, Q253: 500};
  const r = run(START.replace('CALL 1', 'CALL 4') + def(240, center) + 'L X+5 Y+5 R0 FMAX M99\nL X+9 M99');
  assert.deepStrictEqual(r.err.map(p => [r.lines[p.line].trim(), /Q344 centering diameter must be negative/.test(p.msg)]), [['CYCL DEF 240 ;TEST', true]]);
  assert.ok(r.sub.every(s => s.to.z >= 20), 'nothing is cut');
}

console.log('real program cycles: pattern values, 233 rapid moves, 201 retraction, whole floor allowance passed');
