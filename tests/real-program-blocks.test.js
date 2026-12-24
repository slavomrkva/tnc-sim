// Blocks of real programs that the simulator used to refuse (audit 2026-12, step 6b):
// Q parameters of the control (N-10), QR parameters (N-9), M99 alone in a block (N-6),
// Q parameters in label and tool calls (N-7), blocks continued with "~" (A1-1),
// LBL 01 (A2-3) and program names with spaces (N-31).
const assert = require('assert');
const H = require('./_cycle-harness.js');

const list = (problems, sev) => Array.from(problems).filter(p => !sev || p.sev === sev).map(p => p.msg);
const moves = r => r.sub.filter(s => !s.isMseg).map(s => [s.rapid, s.feed, s.to.x, s.to.y, s.to.z, s.toolNum].map(v => typeof v === 'number' ? +v.toFixed(6) + 0 : v));
function run(body){
  const code = H.program(body), r = H.parse(code);
  r.checks = Array.from(H.validate(code));
  r.errors = list(r.checks, 'err').concat(list(r.resultProblems, 'err'));
  r.warnings = list(r.checks, 'warn');
  return r;
}
function ok(body, msg){
  const r = run(body);
  assert.strictEqual(r.errors.join(' | '), '', msg);
  assert.ok(r.sub.some(s => !s.rapid && !s.isMseg), msg + ': cuts');
  return r;
}
function same(body, plain, msg){
  const a = ok(body, msg), b = ok(plain, msg + ' (plain)');
  assert.deepStrictEqual(moves(a), moves(b), msg);
  return a;
}
const refused = (body, re, msg) => assert.match(run(body).errors.join(' | '), re, msg);
const START = 'TOOL CALL 1 Z S1000 F200\nM3\nL X+0 Y+0 Z+90 R0 FMAX\n';
const Q200 = 'CYCL DEF 200 DRILLING\nQ200=+2\nQ201=-10\nQ206=+150\nQ202=+5\nQ210=+0\nQ203=+20\nQ204=+50\nQ211=+0\n';

// ── N-10: Q108 to Q122 (Klartext pp. 333-336) ──
{
  Object.assign(H.TOOLS, {
    31: {T: 31, TYPE: 'MILL', R: 6, R2: 0, DR: 0.1, DR2: 0, DL: -0.5, L: 80},
  });
  // Q108 = R + DR of the table + DR of the TOOL CALL.
  same('TOOL CALL 31 Z S1000 F200 DR+0.2\nM3\nL X-Q108 Y+0 FMAX\nL Z+10\nL IX+Q108',
    'TOOL CALL 31 Z S1000 F200 DR+0.2\nM3\nL X-6.3 Y+0 FMAX\nL Z+10\nL IX+6.3', 'Q108 with both deltas');
  // Without DR in the next call the programmed delta is gone.
  same('TOOL CALL 31 Z S1000 F200 DR+0.2\nM3\nL X+0 Y+0 R0 F100\nTOOL CALL 1 Z S500\nM3\nQ1 = Q108 * 2\nL X+Q1',
    'TOOL CALL 31 Z S1000 F200 DR+0.2\nM3\nL X+0 Y+0 R0 F100\nTOOL CALL 1 Z S500\nM3\nL X+10', 'Q108 of the second tool');
  // Klartext p. 131: the second TOOL CALL uses the values of the first one.
  const ball = ok('TOOL CALL 31 Z S1000 F200\nTOOL CALL DL-Q108\nM3\nL X+0 Y+0 R0 F100\nL Z+Q114', 'TOOL CALL DL-Q108');
  assert.ok(Math.abs(ball.sub.find(s => !s.rapid && !s.isMseg).dlPgm + 6.1) < 1e-9, 'DL-Q108 is the oversize of the path');
  assert.ok(Math.abs(ball.sub[ball.sub.length - 1].to.z - (80 - 0.5 - 6.1)) < 1e-9, 'Q114 = L + DL + DL of the call');
  // Axis, spindle, coolant, unit, rotary axes.
  same('TOOL CALL 1 Z S1000 F200\nL X+Q109 Y+Q110 FMAX\nM3\nL X+Q110 Y+Q111 F100\nM4 M8\nL X+Q110 Y+Q111\nM5\nL X+Q110 Y+Q113\nM3 M9\nL X+Q120 Y+Q111\nM5\nL X+Q110',
    'TOOL CALL 1 Z S1000 F200\nL X+2 Y-1 FMAX\nM3\nL X+0 Y+0 F100\nM4 M8\nL X+1 Y+1\nM5\nL X+3 Y+0\nM3 M9\nL X+0 Y+0\nM5\nL X+2', 'Q109 to Q122');
  // A jump on the radius, a cycle parameter and the Q-Watch.
  const jump = same(START + 'FN 9: IF +Q108 EQU +5 GOTO LBL 1\nL X+40 F100\nLBL 1\nL Z+Q108 F100',
    START + 'L Z+5 F100', 'FN 9 with Q108');
  assert.ok(Array.from(jump.qSnapshots || []).every(s => !s || s[108] === undefined), 'Q-Watch shows only the variables of the program');
  same(START.replace('CALL 1', 'CALL 4') + Q200.replace('-10', '-Q108') + 'CYCL CALL', START.replace('CALL 1', 'CALL 4') + Q200.replace('-10', '-3.4') + 'CYCL CALL', 'Q201=-Q108');
  // No tool yet, and values that only the machine has.
  refused('L X+Q108 Y+0 FMAX', /Q108 has no value assigned/, 'Q108 before the first TOOL CALL');
  refused(START + 'L X+Q115 F100', /Q115 has no value assigned \(the control or a touch probe sets it, the simulator does not\)/, 'Q115 of a probe');
  refused(START + 'Q1 = Q100 + 1', /Q100 has no value assigned \(the control/, 'Q100 of the PLC');
  refused(START + 'L X+Q5 F100', /Q5 has no value assigned \u2014 coordinate/, 'an ordinary parameter keeps its message');
}

// ── N-9: QR parameters keep their value on the control ──
{
  const count = same(START + 'QR10 = QR10 + 1\nL X+QR10 F100', START + 'L X+1 F100', 'QR10 starts with 0');
  assert.strictEqual(count.warnings.filter(w => /QR10|Q9200010/.test(w)).length, 1, 'one warning');
  assert.match(count.warnings.join(' | '), /QR10 has no value in this program/, 'with the name of the program');
  const given = ok(START + 'QR10 = 4\nL X+QR10 F100', 'QR10 with a value');
  assert.ok(!given.warnings.some(w => /QR10/.test(w)), 'no warning when the program sets it');
  refused(START + 'L X+QL3 F100', /QL3 has no value assigned/, 'QL parameters are local: still an error');
}

// ── N-6: M99 without a positioning block (Klartext p. 402) ──
{
  const drill = 'TOOL CALL 4 Z S1000 F200\n';
  const plain = drill + 'M3\nL X+0 Y+0 Z+90 R0 FMAX\n' + Q200 + 'L X+10 Y+5 FMAX M99\nL X+30 FMAX M99';
  same(drill + 'M3\nL X+0 Y+0 Z+90 R0 FMAX\n' + Q200 + 'L X+10 Y+5 FMAX\nM99\nL X+30 FMAX\nM99', plain, 'M99 alone');
  const spindle = same(drill + 'L X+0 Y+0 Z+90 R0 FMAX\n' + Q200 + 'L X+10 Y+5 FMAX\nM13 M99\nL X+30 FMAX\nM99 M5\nL Z+90 F100', plain + '\nL Z+90 F100', 'M13 M99 and M99 M5');
  const cuts = spindle.sub.filter(s => !s.rapid && !s.isMseg);
  assert.ok(cuts.slice(0, -1).every(s => s.spindleOn && s.coolantOn), 'M13 acts before the cycle');
  assert.ok(!cuts[cuts.length - 1].spindleOn, 'M5 acts after it');
  // M99 ends the modal call M89, as at the end of a positioning block.
  same(drill + 'M3\nL X+0 Y+0 Z+90 R0 FMAX\n' + Q200 + 'L X+10 Y+5 FMAX M89\nM99\nL X+30 FMAX\nL Z+90 F100',
    drill + 'M3\nL X+0 Y+0 Z+90 R0 FMAX\n' + Q200 + 'L X+10 Y+5 FMAX M99\nCYCL CALL\nL X+30 FMAX\nL Z+90 F100', 'M99 cancels M89');
  refused(drill + 'M3\nL X+0 Y+0 R0 FMAX\nM99', /M99 without a defined cycle/, 'no cycle');
  refused(drill + 'M3\n' + Q200 + 'L X+0 Y+0 R0 FMAX\nM89', /M89 must be programmed at the end of a positioning block/, 'M89 alone stays an error');
  refused(START + Q200.replace('200 D', '200 D') + 'L X+5 Y+5 RL F100\nL X+20\nM99\nL X+30 R0', /RL active \u2014 program R0 before the cycle call/, 'M99 under RL');
}

// ── N-7: numbers of labels, repeats and tools as Q parameters ──
{
  const steps = n => START + 'L X+0 Y+0 Z+5 F100\n' + 'L IX+3 F100\nL IY+2\n'.repeat(n);
  same(START + 'Q5 = 3\nL X+0 Y+0 Z+5 F100\nLBL 1\nL IX+3 F100\nL IY+2\nCALL LBL 1 REPQ5', steps(4), 'REPQ5');
  same(START + 'Q5 = 3\nL X+0 Y+0 Z+5 F100\nLBL 1\nL IX+3 F100\nL IY+2\nCALL LBL 1 REP+Q5', steps(4), 'REP+Q5');
  same(START + 'Q5 = 0\nL X+0 Y+0 Z+5 F100\nLBL 1\nL IX+3 F100\nL IY+2\nCALL LBL 1 REPQ5', steps(1), 'REPQ5 with Q5 = 0 repeats nothing');
  // The value at the call counts, not the last one of the program.
  same(START + 'Q5 = 1\nL X+0 Y+0 Z+5 F100\nLBL 1\nL IX+3 F100\nL IY+2\nCALL LBL 1 REPQ5\nQ5 = 9', steps(2), 'REPQ5 and a later assignment');
  const sub = '\nL Z+90 R0 FMAX M30\nLBL 1\nL IX+3 F100\nLBL 0\nLBL 2\nL IY+2 F100\nLBL 0';
  same(START + 'Q5 = 2\nCALL LBL Q5\nQ5 = Q5 - 1\nCALL LBL Q5 REP2' + sub, START + 'CALL LBL 2\nCALL LBL 1 REP2' + sub, 'CALL LBL Q5');
  same(START + 'Q5 = 1\nLBL 1\nL IX+3 F100\nCALL LBL Q5 REP2\nL Y+9', START + 'LBL 1\nL IX+3 F100\nCALL LBL 1 REP2\nL Y+9', 'section repeat with CALL LBL Q5 REP2');
  same(START + 'Q5 = 7\nFN 9: IF +0 EQU +0 GOTO LBL Q5\nL X+40 F100\nLBL 7\nL X+5 F100', START + 'L X+5 F100', 'GOTO LBL Q5');
  // A jump by Q inside a subprogram must not take its LBL 0.
  same(START + 'Q5 = 7\nCALL LBL 1\nL X+9 F100\nL Z+90 FMAX M30\nLBL 1\nFN 9: IF +0 EQU +0 GOTO LBL Q5\nL X+40 F100\nLBL 7\nL X+5 F100\nLBL 0',
    START + 'L X+5 F100\nL X+9 F100\nL Z+90 FMAX M30', 'GOTO LBL Q5 in a subprogram');
  same('Q5 = 4\nQ6 = 3000\nQ7 = 250\nTOOL CALL Q5 Z SQ6 FQ7\nM3\nL X+0 Y+0 Z+90 R0 FMAX\nL X+20 F AUTO',
    'TOOL CALL 4 Z S3000 F250\nM3\nL X+0 Y+0 Z+90 R0 FMAX\nL X+20 F AUTO', 'TOOL CALL Q5 Z SQ6 FQ7');
  assert.strictEqual(ok('Q6 = 2500\nTOOL CALL 1 Z S1000 F200\nTOOL CALL SQ6\nM3\nL X+20 Y+0 R0 F100', 'TOOL CALL SQ6').sub.slice(-1)[0].spindleS, 2500, 'speed of SQ6');

  refused(START + 'LBL 1\nL IX+3 F100\nCALL LBL 1 REPQ5', /Q5 has no value assigned .* label call not executed/, 'REPQ5 without a value');
  refused(START + 'Q5 = 1.5\nLBL 1\nL IX+3 F100\nCALL LBL 1 REPQ5', /Q5 = 1\.5 must be a whole number/, 'REPQ5 = 1.5');
  refused(START + 'Q5 = -1\nLBL 1\nL IX+3 F100\nCALL LBL 1 REPQ5', /REP must be within/, 'REPQ5 = -1');
  refused(START + 'Q5 = 8\nCALL LBL Q5', /LBL 8 \(Q5\) missing/, 'CALL LBL Q5 to a label that is missing');
  refused(START + 'Q5 = 8\nFN 9: IF +0 EQU +0 GOTO LBL Q5\nL X+1 F100', /LBL 8 \(Q5\) missing/, 'GOTO LBL Q5 to a label that is missing');
  refused('TOOL CALL 1 Z SQ6\nM3\nL X+0 F100', /Q6 has no value assigned/, 'SQ6 without a value');
  refused('Q5 = 98\nTOOL CALL Q5 Z S1000\nM3\nL X+0 F100', /Tool T98 is missing/, 'the number of the parameter is checked');
}

// ── A1-1: "~" joins the rows of one block ──
{
  const plain = START + 'L X+30 Y-20 F800\nL X+10\nCC X+0 Y-20\nC X-10 Y-20 DR+';
  const r = same(START + 'L X+30 ~\nY-20 R0 ~\nF800\nL X+10\nCC X+0 ~\n  Y-20\nC X-10 ;arc ~\nY-20 ~\nDR+', plain, 'L X+30 ~');
  assert.strictEqual(new Set(r.sub.map(s => s.srcLine)).size > 3, true, 'the rows keep their numbers');
  same('TOOL CALL 1 Z ~\nS1000 F200\nM3\nL X+0 Y+0 Z+90 R0 FMAX\nL X+30 Y-20 F800', START + 'L X+30 Y-20 F800', 'TOOL CALL ~');
  same(START + 'L X+30 Y-20 F800 ;see ~\nL X+10', START + 'L X+30 Y-20 F800\nL X+10', 'a comment that ends with ~ does not swallow the next block');
  same(START + 'L X+30 Y-20 F800 ~', START + 'L X+30 Y-20 F800', '~ in the last row');
  refused(START + 'L X+30 ~\nY-20 ABC F800', /coordinate token "ABC"/, 'the second row is checked too');
}

// ── A2-3: LBL 01 = LBL 1 ──
{
  const sub = n => '\nL Z+90 R0 FMAX M30\nLBL ' + n + '\nL IX+3 F100\nLBL 0';
  same(START + 'CALL LBL 1' + sub('01'), START + 'CALL LBL 1' + sub('1'), 'LBL 01, CALL LBL 1');
  same(START + 'CALL LBL 001' + sub('1').replace('LBL 0', 'LBL 00'), START + 'CALL LBL 1' + sub('1'), 'CALL LBL 001, LBL 00');
  same(START + 'FN 9: IF +0 EQU +0 GOTO LBL 07\nL X+40 F100\nLBL 07\nL X+5 F100', START + 'L X+5 F100', 'GOTO LBL 07');
  refused(START + 'CALL LBL 1' + sub('1') + sub('01'), /allocated twice/, 'LBL 1 and LBL 01 are the same label');
  const pocket = label => START + 'CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL' + label + '\nCYCL DEF 25 CONTOUR TRAIN\nQ1=-5\nQ3=+0\nQ5=+20\nQ7=+50\nQ10=-5\nQ11=+100\nQ12=+200\nQ15=+1\nCYCL CALL\nL Z+90 R0 FMAX M30\nLBL 01\nL X+0 Y+0 RL\nL X+30\nL Y+20\nLBL 0';
  same(pocket('01'), pocket('1').replace('LBL 01', 'LBL 1'), 'CYCL DEF 14.1 CONTOUR LABEL01');
}

// ── N-31: spaces in the name of the program ──
{
  const named = (a, b) => 'BEGIN PGM ' + a + '\nBLK FORM 0.1 Z X-50 Y-50 Z+0\nBLK FORM 0.2 X+50 Y+50 Z+20\n' + START + 'L X+5 F100\nEND PGM ' + b;
  const errors = code => list(H.validate(code), 'err').join(' | ');
  assert.strictEqual(errors(named('008-105-019 1 MM', '008-105-019 1 MM')), '', 'BEGIN PGM 008-105-019 1 MM');
  assert.match(errors(named('008-105-019 1 MM', '008-105-019 2 MM')), /name mismatch: END PGM "008-105-019 2"/, 'the whole name is compared');
  assert.match(errors(named('MM', 'MM')), /expected: BEGIN PGM <name> MM.*expected: END PGM <name> MM/, 'the name is missing');
  assert.match(errors(named('A 1 INCH', 'A 1 INCH')), /INCH programs are not supported/, 'INCH behind a name with a space');
}

{ // Every M99 is a block of its own (single block, breakpoints), as with L ... M99.
  const loop = call => new Set(ok(START + Q200 + 'LBL 1\nL IX+9 R0 FMAX' + call + '\nCALL LBL 1 REP3', 'loop').sub.filter(s => !s.rapid && s.to.z === 10).map(s => s.blockIndex)).size;
  assert.strictEqual(loop('\nM99'), 4);
  assert.strictEqual(loop(' M99'), 4);
}

console.log('real program blocks: Q parameters of the control, M99, label and tool parameters, continued rows, names passed');
