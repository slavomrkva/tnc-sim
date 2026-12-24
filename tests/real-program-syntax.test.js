// Notations of real programs that used to stop a program or cut the wrong depth
// (audit 2026-12: N-1, N-2, N-3, N-12, N-18, A2-1, A2-2). Every rewritten program
// must give exactly the path of the same program in the plain notation.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const H = require('./_cycle-harness.js');

const list = (problems, sev) => Array.from(problems).filter(p => !sev || p.sev === sev).map(p => p.msg);
const moves = r => r.sub.map(s => [s.rapid, s.feed, s.to.x, s.to.y, s.to.z, s.toolNum]);
function run(body){
  const code = H.program(body), r = H.parse(code);
  r.checks = Array.from(H.validate(code));
  r.errors = list(r.checks, 'err').concat(list(r.resultProblems, 'err'));
  r.warnings = list(r.checks, 'warn');
  r.lines = code.split('\n');
  return r;
}
function ok(body, msg){
  const r = run(body);
  assert.strictEqual(r.errors.join(' | '), '', msg);
  assert.ok(r.sub.some(s => !s.rapid), msg + ': cuts');
  return r;
}
function same(body, plain, msg){
  const a = ok(body, msg), b = ok(plain, msg + ' (plain)');
  assert.deepStrictEqual(moves(a), moves(b), msg);
  return a;
}
// Lowest point of every hole: [x, y, z].
function holes(r){
  const out = [];
  r.sub.forEach(s => {
    if(s.rapid || !(s.to.z < s.from.z)) return;
    const at = out.find(h => h[0] === s.to.x && h[1] === s.to.y);
    if(at) at[2] = Math.min(at[2], s.to.z); else out.push([s.to.x, s.to.y, s.to.z]);
  });
  return out.map(h => h.map(v => +v.toFixed(4) + 0));
}
const START = 'TOOL CALL 4 Z S1000 F200\nM3\nL X+0 Y+0 Z+90 R0 FMAX\n';
const Q200 = ['Q200=+2', 'Q201=-10', 'Q206=+150', 'Q202=+5', 'Q210=+0', 'Q203=+20', 'Q204=+50', 'Q211=+0'];
const DRILL = 'CYCL DEF 200 DRILLING\n' + Q200.join('\n') + '\n';
const HOLE = 'L X+10 Y+5 R0 FMAX M99';

// ── N-18: a point without decimals ──
{
  const plain = START + 'L X-40 Y+10 Z+5 F500\nL X+40 IY-5\nL Z+90 FMAX';
  same('TOOL CALL 4. Z S1000. F200. DL0. DR+0.\nM3\nL X+0. Y0. Z90. R0 FMAX\nL X-40. Y+10. Z5. F500.\nL X+40. IY-5.\nL Z+90. FMAX',
    plain, 'N-18: X-40.');
  same(START + 'Q1 = -40.\nL X+Q1 Y+10 Z+5. F500 ;depth 5.\nL X+40 IY-5\nL Z+90 FMAX', plain, 'N-18: Q1 = -40.');
  assert.ok(run(START + 'L X-40 Y+.5 F500').errors.length, 'N-18: a number without a digit before the point stays an error');
  assert.ok(run(START + 'L X-40. 5 Y+0 F500').errors.length, 'N-18: "X-40. 5" is not joined');
}

// ── N-1: MAX instead of FMAX in a cycle ──
{
  const deep = v => START + 'CYCL DEF 203 UNIVERSAL DRILLING ~\n' + ['Q200=+2', 'Q201=-15', 'Q206=+150', 'Q202=+5', 'Q210=+0', 'Q203=+20',
    'Q204=+50', 'Q212=+0', 'Q213=+0', 'Q205=+0', 'Q211=+0', 'Q208=' + v, 'Q256=+0.2'].join(' ;TEXT ~\n') + '\n' + HOLE;
  same(deep('MAX'), deep('FMAX'), 'N-1: Q208=MAX');
  same(deep(' MAX'), deep('FMAX'), 'N-1: Q208= MAX');
  assert.ok(run(START + DRILL.replace('Q203=+20', 'Q203=MAX') + HOLE).errors.some(m => /FMAX is not supported/.test(m)), 'N-1: MAX only where FMAX is allowed');
  assert.ok(run('Q5 = MAX\n' + START + 'L X+Q5 F500').errors.length, 'N-1: MAX is no value outside a cycle');
}

// ── N-3: TOOL CALL Z only names the tool axis ──
{
  const path = 'L X-40 Y+10 Z+5 F500\nL X+40';
  same('TOOL CALL Z ;SET TOOL AXIS FOR M140\n' + START + path, START + path, 'N-3: before the first tool');
  const r = same(START + 'TOOL CALL Z\n' + path, START + path, 'N-3: with a tool');
  assert.strictEqual(r.sub[r.sub.length - 1].spindleOn, true, 'N-3: the spindle keeps running');
  assert.strictEqual(r.warnings.length, 0, 'N-3: no warning');
  assert.ok(run('TOOL CALL\n' + START + path).errors.length, 'N-3: TOOL CALL alone stays an error');
}

// ── A2-1: "~" behind a value without a comment ──
{
  same(START + 'CYCL DEF 200 DRILLING ~\n' + Q200.join(' ~\n') + '\n' + HOLE, START + DRILL + HOLE, 'A2-1: Q200=+2 ~');
  same(START + 'CYCL DEF 200 ~\n' + Q200.join('~\n') + '~\nQ395=+0 ;DEPTH REFERENCE\n' + HOLE, START + DRILL + HOLE, 'A2-1: Q200=+2~');
}

// ── A2-2: assignments right behind a cycle definition ──
{
  const plain = START + DRILL + 'L X+30 Y+5 R0 FMAX M99';
  same(START + DRILL + 'FN 0: Q1 = +30\nL X+Q1 Y+5 R0 FMAX M99', plain, 'A2-2: FN 0');
  same(START + DRILL + 'Q1 = +30\nL X+Q1 Y+5 R0 FMAX M99', plain, 'A2-2: Q1 = +30');
  same(START + DRILL + 'QL1 = +30\nL X+QL1 Y+5 R0 FMAX M99', plain, 'A2-2: QL1 = +30');
  same(START + DRILL + 'FN 5: Q1 = SQRT +900\nL X+Q1 Y+5 R0 FMAX M99', plain, 'A2-2: FN 5');
  same(START + 'CYCL DEF 200 DRILLING ~\n' + Q200.join(' ;TEXT ~\n') + ' ;TEXT\nQ1 = +30 ;column\nL X+Q1 Y+5 R0 FMAX M99', plain, 'A2-2: "~" ends the definition');
  assert.deepStrictEqual(ok(START + DRILL + 'Q1 = +30\nL X+Q1 Y+5 R0 FMAX M99', 'A2-2').warnings, [], 'A2-2: no warning for a program variable');
  // Inside the definition an unknown or repeated parameter stays an error.
  const rows = Q200.slice();
  assert.ok(run(START + ['CYCL DEF 200'].concat(rows.slice(0, 4), 'Q99=+1', rows.slice(4)).join('\n') + '\n' + HOLE).errors.some(m => /Q99 is not supported/.test(m)), 'A2-2: unknown in the middle');
  assert.ok(run(START + ['CYCL DEF 200'].concat(rows.slice(0, 4), 'Q200=+3', rows.slice(4)).join('\n') + '\n' + HOLE).errors.some(m => /more than once/.test(m)), 'A2-2: repeated in the middle');
  // A jump condition sees the same values.
  const loop = first => START + DRILL + first + '\nLBL 1\nL X+Q1 Y+5 R0 FMAX M99\nFN 1: Q1 = +Q1 + +10\nFN 12: IF +Q1 LT +30 GOTO LBL 1';
  assert.deepStrictEqual(holes(ok(loop('FN 0: Q1 = +0'), 'A2-2: loop')).map(h => h[0]), [0, 10, 20], 'A2-2: FN 0 before a loop');
  assert.deepStrictEqual(holes(ok(loop('Q1 = +0'), 'A2-2: loop')).map(h => h[0]), [0, 10, 20], 'A2-2: Q1 before a loop');
}

// ── N-2: parameters that programs of older controls do not have ──
{
  const center = tail => START + 'CYCL DEF 240 CENTERING\nQ200=+2\nQ343=+0\nQ201=-3\nQ344=-6\nQ206=+150\nQ211=+0\nQ203=+20\nQ204=+50\n' + tail + HOLE;
  const old = same(center(''), center('Q342=+0\nQ253=+500\n'), 'N-2: 240 without Q342 and Q253');
  assert.deepStrictEqual(old.warnings, ['CYCL 240: Q342 and Q253 are missing, as in programs of older controls \u2014 simulated with Q342 = 0, Q253 = 500']);
  const circle = q301 => START + DRILL + 'CYCL DEF 220 POLAR PATTERN\nQ216=+0\nQ217=+0\nQ244=+60\nQ245=+0\nQ246=+360\nQ247=+0\nQ241=+4\nQ200=+2\nQ203=+20\nQ204=+50\n' + q301;
  same(circle(''), circle('Q301=+1\n'), 'N-2: 220 without Q301');
  assert.ok(run(START + 'CYCL DEF 200\n' + Q200.slice(1).join('\n') + '\n' + HOLE).errors.some(m => /missing required parameter Q200/.test(m)), 'N-2: others stay required');
}

// ── N-12: a parameter changed after the definition ──
{
  const at = (change, x) => change + '\nL X+' + x + ' Y+0 R0 FMAX M99';
  const r = ok(START + DRILL + 'L X+0 Y+0 R0 FMAX M99\nL X+5\n' + at('FN 0: Q201 = -5', 30) + '\n' + at('Q203 = +18', 40), 'N-12');
  assert.deepStrictEqual(holes(r), [[0, 0, 10], [30, 0, 15], [40, 0, 13]], 'N-12: from the next call on');
  // The parameters can be read: every hole 2 mm deeper.
  const deeper = ok(START + DRILL + 'LBL 1\nL IX+10 Y+0 R0 FMAX M99\nFN 2: Q201 = +Q201 - +2\nFN 11: IF +Q201 GT -15 GOTO LBL 1', 'N-12: loop');
  assert.deepStrictEqual(holes(deeper).map(h => h[2]), [10, 8, 6], 'N-12: Q201 in a loop with a jump condition');
  // Calls before the change keep the old value, also those waiting for a corner.
  const polar = ok(START + DRILL + 'CC X+0 Y+0\nLP PR+20 PA+0 R0 FMAX M99\nLP PA+90 FMAX M99\nFN 0: Q201 = -4\nLP PA+180 FMAX M99', 'N-12: LP');
  assert.deepStrictEqual(holes(polar).map(h => h[2]), [10, 10, 16], 'N-12: calls on LP blocks');
  // The changed value is checked like a programmed one, at the row of the change.
  const wrong = run(START + DRILL + 'L X+5\nFN 0: Q201 = +5\n' + HOLE);
  const p = wrong.checks.find(q => q.sev === 'err' && /Q201 depth must be negative/.test(q.msg));
  assert.ok(p && wrong.lines[p.line] === 'FN 0: Q201 = +5', 'N-12: sign checked');
  assert.strictEqual(run(START + DRILL + 'L X+5\nFN 0: Q201 = +5\nFN 0: Q201 = -5\n' + HOLE).errors.join(), '', 'N-12: only the value at the call counts');
  // A new definition brings all its values; the pattern keeps those of its own run.
  const again = ok(START + DRILL + 'L X+5\nQ201 = -5\n' + DRILL + HOLE, 'N-12: new definition');
  assert.deepStrictEqual(holes(again), [[10, 5, 10]]);
  const row = 'CYCL DEF 221 CARTESIAN PATTERN\nQ225=+0\nQ226=+0\nQ237=+10\nQ238=+10\nQ242=+2\nQ243=+1\nQ224=+0\nQ200=+2\nQ203=+18\nQ204=+50\nQ301=+1\n';
  const pattern = ok(START + DRILL + row + 'FN 0: Q201 = -5\nL X+40 Y+0 R0 FMAX M99', 'N-12: pattern');
  assert.deepStrictEqual(holes(pattern), [[0, 0, 8], [10, 0, 8], [40, 0, 13]], 'N-12: Q203 of the pattern stays, Q201 changes after it');
  // Q-Watch keeps showing program variables only.
  const watch = ok(START + 'Q1 = +3\n' + DRILL + 'Q2 = +4\n' + HOLE, 'Q-Watch');
  assert.deepStrictEqual(Object.keys(watch.qSnapshots[watch.sub[watch.sub.length - 1].qSnapId]).sort(), ['1', '2']);
}

// ── A whole workshop program: 240 of an iTNC 530 and "FN 0: Q344 =-2.6" behind it ──
{
  const code = fs.readFileSync(path.join(__dirname, 'programs', '020-52-520_R.h'), 'utf8');
  const tools = {7: {R: 5}, 19: {TYPE: 'DRILL', R: 5, T_ANGLE: 90}, 29: {R: .75}, 31: {R: 4}, 96: {TYPE: 'DRILL', R: .9, T_ANGLE: 118}};
  for(const n in tools) H.TOOLS[n] = Object.assign({T: +n, TYPE: 'MILL', R2: 0, DR: 0, DR2: 0, DL: 0, ANGLE: 0, RCUTS: 4, LCUTS: 40, L: 80}, tools[n]);
  assert.deepStrictEqual(list(H.validate(code), 'err'), [], '020-52-520_R: validator');
  const r = H.parse(code), deepest = x => Math.min(...r.sub.filter(s => s.toolNum === 19 && Math.abs(s.to.x - x) < 1e-6 && Math.abs(s.to.y) < 1e-6).map(s => s.to.z));
  assert.deepStrictEqual(list(r.resultProblems, 'err'), [], '020-52-520_R: parser');
  assert.ok(Math.abs(deepest(0) + 1.65) < 1e-6, 'first centering D3.3 is 1.65 deep: ' + deepest(0));
  assert.ok(Math.abs(deepest(4.75) + 1.3) < 1e-6, 'second centering D2.6 is 1.3 deep: ' + deepest(4.75));
}
console.log('real-program-syntax.test.js: OK');
