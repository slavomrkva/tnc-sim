'use strict';
// Tools and import of real programs (audit step 6b): tool change at depth (N-30), spindle
// off at a cycle call (N-16), plunging angle of the tool table (N-5), comments of other
// tools (A1-2), decimal comma (N-19), S(VC=...) (N-20), horizontal cylinder, Cycle 30 and
// paraxial blocks (N-21), one report for M91 (A1-3).
const assert = require('assert');
const H = require('./_cycle-harness.js');
const S = require('./_simulation-harness.js');

function run(body){
  const code = H.program(body), r = H.parse(code), checks = Array.from(H.validate(code)), lines = code.split('\n');
  const all = [...new Map(checks.concat(Array.from(r.resultProblems)).map(p => [p.line + p.sev + p.msg, p])).values()];
  const list = sev => all.filter(p => p.sev === sev).map(p => p.msg);
  return {err: list('err'), warn: list('warn'), sub: Array.from(r.sub).filter(s => !s.isMseg && !s.cycleEvent), all, lines, hasStock: r.hasStock};
}
const moves = r => r.sub.map(s => [s.rapid, s.feed, s.to.x, s.to.y, s.to.z, s.toolNum, s.spindleS].map(v => typeof v === 'number' ? +v.toFixed(6) + 0 : v));
const START = 'TOOL CALL 1 Z S1000 F200\nM3\nL X+0 Y+0 Z+90 R0 FMAX\n';
const Q200 = 'CYCL DEF 200 DRILLING\nQ200=+2\nQ201=-10\nQ206=+150\nQ202=+5\nQ210=+0\nQ203=+20\nQ204=+50\nQ211=+0\n';
const Q207 = 'CYCL DEF 207 RIGID TAPPING\nQ200=+2\nQ201=-10\nQ239=+1.25\nQ203=+20\nQ204=+50\n';
const LIFT = /tool is raised to a safe height/, SPINDLE = /Spindle is not turning/;

// ── N-30: tool change below the top of the blank ──
{
  const cut = 'L X+0 Y+0 Z+15 F200\n', next = 'L X+10 Y+10 R0 FMAX\n';
  const r = run(START + cut + 'TOOL CALL 23 Z S1000 F200\nM3\n' + next);
  assert.deepStrictEqual(r.err, []);
  assert.deepStrictEqual(r.warn.filter(m => LIFT.test(m)).length, 1);
  const at = r.sub.findIndex(s => s.to.z === 15), lift = r.sub[at + 1], go = r.sub[at + 2];
  assert.ok(lift.rapid && lift.toolNum === 1 && lift.to.x === 0 && lift.to.y === 0 && lift.to.z === 70, 'the old tool goes up: ' + JSON.stringify(lift.to));
  assert.ok(go.toolNum === 23 && go.to.x === 10 && go.to.z === 70, 'the new one starts there');
  const none = (body, name) => assert.deepStrictEqual(run(body).warn.filter(m => LIFT.test(m)), [], name);
  none(START + cut + 'TOOL CALL 1 Z S2000 F200\nM3\n' + next, 'the same tool');
  none(START + cut + 'TOOL CALL S2000\n' + next, 'only a new speed');
  none(START + 'L X+0 Y+0 Z+20 F200\nTOOL CALL 23 Z S1000 F200\nM3\n' + next, 'at the top of the blank');
  // With a datum shift the height on the workpiece counts.
  const shifted = 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 Z+20\n';
  none(START + shifted + 'L Z+2 F200\nTOOL CALL 23 Z S1000 F200\nM3\n' + next, 'Z+2 above the shifted datum');
  const low = run(START + shifted + 'L Z-2 F200\nTOOL CALL 23 Z S1000 F200\nM3\n' + next);
  assert.ok(low.warn.some(m => LIFT.test(m)) && low.sub.some(s => s.rapid && s.to.z === 70), 'Z-2 below it');
  // No rapid move through the material.
  const code = ['BEGIN PGM T MM', 'BLK FORM 0.1 Z X-50 Y-50 Z+0', 'BLK FORM 0.2 X+50 Y+50 Z+20', START + cut + 'TOOL CALL 2 Z S1000 F200\nM3\nL X+30 Y+30 R0 FMAX M30', 'END PGM T MM'].join('\n');
  const c = S.context(code);
  c.prog = c.parseProgram(code); c.sub = c.prog.sub; c.latchSimWarning = () => {}; c.vxInit(c.prog);
  for(let i = 0; c.mode !== 'done' && i < 60000; i++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
  assert.strictEqual(c.mode, 'done');
  assert.strictEqual(c.hits.length, 0, 'no collision after the tool change');
}

// ── N-16: a cycle call without M3 or M4 ──
{
  const call = 'L X+5 Y+5 R0 FMAX M99\n', change = 'TOOL CALL 4 Z S1000 F200\n';
  const reports = body => run(body).all.filter(p => SPINDLE.test(p.msg)).map(p => p.sev);
  assert.deepStrictEqual(reports(START + change + 'L Z+90 R0 FMAX\n' + Q200 + call + 'L X+9 R0 FMAX M99'), ['warn'], 'once per tool');
  assert.deepStrictEqual(reports(START + change + Q200 + 'L X+5 Y+5 R0 FMAX\nCYCL CALL'), ['warn'], 'CYCL CALL');
  assert.deepStrictEqual(reports(START + change + Q200 + 'CYCL CALL POS X+5 Y+5 Z+0 FMAX'), ['warn'], 'CYCL CALL POS');
  assert.deepStrictEqual(reports(START + change + Q200 + 'L X+5 Y+5 R0 FMAX M89'), ['warn'], 'M89');
  assert.deepStrictEqual(reports(START + Q200 + 'M5\n' + call), ['warn'], 'after M5');
  assert.deepStrictEqual(reports(START + change + 'M3\n' + Q200 + call), [], 'M3');
  assert.deepStrictEqual(reports(START + change + 'L Z+90 R0 FMAX M13\n' + Q200 + call), [], 'M13');
  assert.deepStrictEqual(reports(START + change + Q200 + 'L X+5 Y+5 R0 FMAX M3 M99'), [], 'M3 in the block of the call');
  assert.deepStrictEqual(reports(START + 'TOOL CALL S1500\n' + Q200 + call), [], 'a new speed does not stop the spindle');
  assert.deepStrictEqual(reports(START + 'TOOL CALL 7 Z S300\n' + Q207 + call), [], 'rigid tapping switches it on');
  assert.deepStrictEqual(reports(START + Q200 + 'CALL LBL 1\nL Z+90 R0 FMAX M30\nLBL 1\n' + call + 'LBL 0'), [], 'a subprogram behind M30');
  // The first cut of every tool, not only of the program.
  assert.ok(run(START + 'L Z+15 F200\nL Z+90 R0 FMAX\nTOOL CALL 23 Z S1000 F200\nL X+9 F200').warn.some(m => /M3\/M4 not programmed/.test(m)));
}

// ── N-5: helical plunging needs ANGLE ──
const pocket = q366 => 'CYCL DEF 251 POCKET\nQ215=+0\nQ218=+60\nQ219=+30\nQ220=+0\nQ368=+0\nQ224=+0\nQ367=+0\nQ207=+500\nQ351=+1\nQ201=-5\nQ202=+5\nQ369=+0\nQ206=+150\nQ338=+0\nQ200=+2\nQ203=+20\nQ204=+50\nQ370=+1\nQ366=+' + q366 + '\nQ385=+700\nQ439=+0\n';
const CALL = 'L X+0 Y+0 R0 FMAX M99\n';
const ctx = H.makeContext();
ctx.normalizeImportedTool = tool => tool; // of core/tool-table.js
const missing = (code, library = []) => Array.from(ctx.missingProgramTools(code, library));
{
  const code = S.context('x');
  code.toolLibrary.forEach(t => { t.ANGLE = 0; });
  const text = 'BEGIN PGM P MM\nBLK FORM 0.1 Z X-50 Y-50 Z+0\nBLK FORM 0.2 X+50 Y+50 Z+20\n' + START + pocket(1) + CALL + 'M30\nEND PGM P MM';
  assert.ok(Array.from(code.parseProgram(text).problems).some(p => p.sev === 'err' && /ANGLE.*tool table.*e\.g\. 5.*column ANGLE of T1.*Q366=0/.test(p.msg)), 'says what to enter and where');
  const plunge = body => missing(body).map(t => [t.number === null ? t.name : t.number, t.guess.plunge]);
  assert.deepStrictEqual(plunge('TOOL CALL 5 Z S1\n' + pocket(1) + CALL + 'TOOL CALL 6 Z S1\n' + pocket(0) + CALL + 'TOOL CALL "ROUGH D12" Z S1\n' + pocket(2) + CALL + 'TOOL CALL 7 Z S1\nL X+0'),
    [[5, true], [6, false], ['ROUGH D12', true], [7, false]]);
  assert.deepStrictEqual(plunge(pocket(1) + 'TOOL CALL 5 Z S1\n' + CALL), [[5, true]], 'defined before the tool call');
  assert.deepStrictEqual(plunge('TOOL CALL 5 Z S1\n; Q366=1\nL X+0 M99'), [[5, false]], 'a comment');
  const angle = (type, on) => ctx.compatToolEntry(5, 'X', type, 10, 0, 0, 0, on).ANGLE;
  assert.deepStrictEqual([angle('MILL', true), angle('MILL', false), angle('MILL'), angle('DRILL', true)], [5, 0, 0, 0]);
}

// ── A1-2: a comment that names another tool ──
{
  const guess = code => missing(code).map(t => [t.number === null ? t.name : t.number, t.guess.diameter, t.guess.type]);
  assert.deepStrictEqual(guess('; T10 D=10 MILL\n; T20 D=6 DRILL\n; T30 D=16 CR=2\nTOOL CALL 10 Z S1\nTOOL CALL 20 Z S1\nTOOL CALL 30 Z S1'),
    [[10, 10, 'MILL'], [20, 6, 'DRILL'], [30, 16, null]]);
  assert.deepStrictEqual(guess('; T15 D=12\nTOOL CALL "T_PROBE" Z S1'), [['T_PROBE', null, null]]);
  assert.deepStrictEqual(guess('; T15 FINISHER D=12\nTOOL CALL "FINISHER" Z S1'), [['FINISHER', 12, null]], 'the comment has its name');
  assert.deepStrictEqual(guess('; END MILL D=8\nTOOL CALL 3 Z S1'), [[3, 8, 'MILL']], 'a comment without a number');
  assert.deepStrictEqual(guess('TOOL CALL 3 Z S1\n; T03 D=8 MILL'), [[3, 8, 'MILL']], 'the number of this tool');
}

// ── N-19: decimal comma ──
{
  const comma = 'L X+10,871 Y+2,5 F200\nTOOL CALL 1 Z S(VC=150,5) F200\nM3\nL X+0 Y+0 R0 FMAX M140 MB 5,5\nCC X+0 Y+0\nL X+5,5 Y+0 F200\nC X-5,5 Y+0 DR-';
  const a = run(START + comma), b = run(START + comma.replace(/,/g, '.'));
  assert.deepStrictEqual(a.err, []);
  assert.deepStrictEqual(moves(a), moves(b));
  assert.ok(a.sub.some(s => s.to.x === 10.871));
  const text = 'TOOL CALL "BOHRER 8,5" Z S1 ; 1,5\nBEGIN PGM A 1,5 MM', out = ctx.adaptProgram(text).code;
  assert.ok(/; 1,5/.test(out) && /A 1,5 MM/.test(out), 'comments and names stay');
}

// ── N-20: cutting speed ──
{
  const speed = body => run(START + body + '\nM3\nL X+9 F200').sub.slice(-1)[0].spindleS;
  assert.deepStrictEqual(['TOOL CALL Z S(VC=150)', 'TOOL CALL S(VC=150)', 'TOOL CALL 1 Z S(VC=150)', 'TOOL CALL Z S(VC=150) F300'].map(speed), [4775, 4775, 4775, 4775]);
  assert.deepStrictEqual(run(START + 'TOOL CALL S(VC=150)').err, []);
  const unknown = run(START + 'TOOL CALL 29 Z S(VC=150) F200\nM3');
  assert.ok(unknown.warn.some(m => /S\(VC=150\): the spindle speed is unknown.*T29/.test(m)), unknown.warn.join(' | '));
  const early = run('TOOL CALL Z S(VC=150)\n' + START);
  assert.deepStrictEqual(early.err, []);
  assert.ok(early.warn.some(m => /no tool is active/.test(m)));
}

// ── N-21: horizontal cylinder, Cycle 30, blocks without L ──
{
  for(const blank of ['BLK FORM CYLINDER X R50 L105 DIST+5 RI10', 'BLK FORM CYLINDER Y D100 L105']){
    const code = 'BEGIN PGM B MM\n' + blank + '\n' + START + 'L X+5 F200 M30\nEND PGM B MM', list = Array.from(H.validate(code)), r = H.parse(code);
    assert.deepStrictEqual(list.filter(p => p.sev === 'err').map(p => p.msg), [], blank);
    assert.ok(list.some(p => p.line === 1 && /BLK FORM CYLINDER [XY] is not simulated/.test(p.msg)), blank);
    assert.ok(!r.hasStock && Array.from(r.sub).some(s => s.to.x === 5), blank + ': the path stays');
  }
  const cam = run(START + 'CYCL DEF 30.0 RUN CAM DATA\nCYCL DEF 30.1 PGM DAY: 1.H\nL X+1 R0 FMAX M99');
  assert.deepStrictEqual(cam.err, []);
  assert.ok(cam.warn.some(m => /CYCL DEF 30 is not simulated/.test(m)));
  const axis = 'Z+50 R0 FMAX M3\nX+10 F200\nIY+5 X+Q1\nZ+Q1 FQ2';
  const plain = axis.replace(/^/gm, 'L '), Q = 'Q1 = +30\nQ2 = +120\n';
  const a = run(START + Q + axis);
  assert.deepStrictEqual(a.err, []);
  assert.strictEqual(a.warn.filter(m => /read as the straight line L/.test(m)).length, 4);
  assert.deepStrictEqual(moves(a), moves(run(START + Q + plain)));
  assert.ok(run(START + 'X+10 ABC').err.length && run(START + 'X+').err.length, 'a typing error stays an error');
}

// ── A1-3: M91 and M92 ──
for(const m of ['M91', 'M92']){
  const about = body => run(START + body).all.filter(p => p.msg.indexOf(m) >= 0);
  assert.deepStrictEqual(about('L Z+100 R0 FMAX ' + m).map(p => /machine datum/.test(p.msg)), [true], m + ': one report');
  assert.strictEqual(about('L X+1 R0 FMAX').length, 0);
}

console.log('real program tools: tool change, spindle, ANGLE, comments, comma, VC, blocks without L passed');
