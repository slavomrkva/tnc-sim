// Klartext contour and program-flow fidelity (milestone M5): RND next to arcs,
// IX/IY and LIN_Z on C, CR and CT, CYCL CALL POS, M89/M99 and FN 9 to FN 12.
// Page numbers: 892903-2C (Klartext) and 1303406-23 (cycles, "CY").
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_cycle-harness.js');

const near = (actual, expected, msg, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
const at = (point, x, y, z, msg) => {
  near(point.x, x, `${msg} X`); near(point.y, y, `${msg} Y`); near(point.z, z, `${msg} Z`);
};
const errors = list => Array.from(list).filter(p => p.sev === 'err'); // host-realm array
const lineOf = (code, text) => code.split('\n').findIndex(l => l.trim() === text);

function ok(body, msg){
  const code = H.program(body), result = H.parse(code);
  assert.deepStrictEqual(errors(H.validate(code)).map(p => p.msg), [], `${msg}: validator`);
  assert.deepStrictEqual(errors(result.resultProblems).map(p => p.msg), [], `${msg}: parser`);
  result.sub = Array.from(result.sub);
  result.of = text => {
    const line = lineOf(code, text);
    assert.ok(line >= 0, `${msg}: block "${text}" exists`);
    return result.sub.filter(s => s.srcLine === line);
  };
  return result;
}
function rejects(body, block, pattern, msg){
  const code = H.program(body), line = lineOf(code, block);
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  const found = errors(H.validate(code)).filter(p => p.line === line && pattern.test(p.msg));
  assert.strictEqual(found.length, 1, `${msg}: exactly one diagnostic, got ${JSON.stringify(H.validate(code))}`);
}

const START = 'TOOL CALL 23 Z S1000 F200\nL X-40 Y+0 R0 FMAX M3\nL Z-2 F100\n';

// ---------------------------------------------------------------- RND with arcs
{
  const r = ok(START + 'L X+0\nRND R6 F50\nCC X+20 Y+0\nC X+20 Y+20 DR-\nL Y+40', 'line to arc, CC between');
  const rnd = r.of('RND R6 F50'), line = r.of('L X+0'), arc = r.of('C X+20 Y+20 DR-');
  // Center 6 above the line and 20+6 away from the arc center.
  const cx = 20 - Math.sqrt(26 * 26 - 36);
  at(line[line.length - 1].to, cx, 0, -2, 'contact on the line');
  at(rnd[0].from, cx, 0, -2, 'RND starts at the contact point');
  const end = rnd[rnd.length - 1].to;
  near(Math.hypot(end.x - 20, end.y), 20, 'RND ends on the arc');
  near(Math.hypot(end.x - cx, end.y - 6), 6, 'RND end radius');
  at(arc[arc.length - 1].to, 20, 20, -2, 'programmed arc end point is kept');
  assert.ok(rnd.every(s => s.feed === 50 && s.rcGeom.kind === 'RND' && Math.abs(s.rcGeom.r - 6) < 1e-9), 'RND is one exact arc with its own feed');
  assert.ok(arc.every(s => s.feed === 100), 'RND feed acts only in the RND block (p. 163)');
}
{
  const r = ok(START + 'L X+0\nCR X+20 Y+0 R+10 DR-\nRND R3\nCR X+40 Y+0 R+10 DR-\nL Y-20', 'arc to arc');
  const rnd = r.of('RND R3');
  near(rnd[0].from.x + rnd[rnd.length - 1].to.x, 40, 'symmetrical corner');
  near(rnd[0].from.y, rnd[rnd.length - 1].to.y, 'symmetrical corner height');
  rnd.forEach(s => near(Math.hypot(s.to.x - 20, s.to.y - Math.sqrt(169 - 100)), 3, 'RND radius'));
}
{
  const r = ok(START + 'L X+0\nRND R5\nCC X+0 Y+20\nC X+20 Y+20 DR+\nL Y+40', 'already tangential');
  assert.strictEqual(r.of('RND R5').length, 0, 'a tangential transition needs no rounding arc');
  at(r.of('C X+20 Y+20 DR+')[0].from, 0, 0, -2, 'tangential arc is not shortened');
}
{
  const r = ok(START + 'L X+0\nCT X+20 Y+10\nRND R2\nL X+0\nL Y-20', 'RND after CT');
  assert.ok(r.of('RND R2').length > 4, 'CT may be rounded at its end');
}
// Compensation stays analytic: exact radii instead of offset chords (NOTES 14).
for(const [side, rnd, arc] of [['RL', 4, 22], ['RR', 8, 18]]){
  const r = ok(START + `L X-30 ${side}\nL X+0\nRND R6\nCC X+20 Y+0\nC X+20 Y+20 DR-\nL Y+40\nL X+40 R0`, `RND with ${side}`);
  r.of('RND R6').forEach(s => near(s.rcGeom.r, rnd, `${side} RND tool-center radius`, 1e-9));
  r.of('C X+20 Y+20 DR-').filter(s => s.rcGeom.kind === 'C')
    .forEach(s => near(s.rcGeom.r, arc, `${side} C tool-center radius`, 1e-9));
  r.sub.slice(1).forEach((s, i) => near(Math.hypot(s.from.x - r.sub[i].to.x, s.from.y - r.sub[i].to.y, s.from.z - r.sub[i].to.z), 0, `${side} continuity`));
}
{
  const body = START + 'L X+0\nRND R200\nCR X+20 Y+0 R+10 DR-\nL Y-20';
  const r = H.parse(H.program(body)), line = lineOf(H.program(body), 'RND R200');
  const found = r.resultProblems.filter(p => p.line === line);
  assert.strictEqual(found.length, 1, 'one diagnostic for an RND that does not fit');
  assert.match(found[0].msg, /RND does not fit between the adjacent contour moves/);
  assert.ok(!r.sub.some(s => s.srcLine === line), 'no rounding arc is invented');
  assert.ok(r.sub.some(s => Math.hypot(s.to.x, s.to.y) < 1e-9), 'the programmed corner stays');
}
rejects(START + 'L X+0\nCHF 2\nCR X+20 Y+0 R+10 DR-\nL Y-20', 'CHF 2', /only between two straight lines/, 'CHF next to an arc (p. 162)');
rejects(START + 'L X+0\nRND R2\nCT X+20 Y+10\nL Y-20', 'RND R2', /RND before CT/, 'RND before CT (p. 169)');

// Seeded random contours: whatever is accepted must be continuous, tangential
// at both ends, exactly R in radius and stay on the programmed elements.
{
  let seed = 20261220;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const num = v => (v >= 0 ? '+' : '') + v.toFixed(3);
  let fitted = 0, rejected = 0;
  for(let run = 0; run < 1500; run++){
    let x = 0, y = 0;
    const radius = [0.1, 1, 4, 12][run % 4], blocks = [], elements = [];
    for(let k = 0; k < 4; k++){
      const nx = +(random() * 80 - 40).toFixed(3), ny = +(random() * 80 - 40).toFixed(3);
      const chord = Math.hypot(nx - x, ny - y);
      if(chord < 5){ k--; continue; }
      if(random() < 0.35){ blocks.push(`L X${num(nx)} Y${num(ny)}`); elements.push({ line: true, ax: x, ay: y, bx: nx, by: ny }); }
      else {
        const R = chord * (0.55 + random()), long = random() < 0.4, ccw = random() < 0.5;
        blocks.push(`CR X${num(nx)} Y${num(ny)} R${long ? '-' : '+'}${R.toFixed(3)} DR${ccw ? '+' : '-'}`);
        elements.push({ line: false });
      }
      x = nx; y = ny;
    }
    const body = ['TOOL CALL 23 Z S1000 F200', 'L X+0 Y+0 R0 FMAX M3', 'L Z-2 F100'];
    blocks.forEach((b, k) => { body.push(b); if(k < 3) body.push(`RND R${radius}`); });
    const code = H.program(body.join('\n')), first = code.split('\n').indexOf(blocks[0]), r = H.parse(code);
    for(let k = 1; k < r.sub.length; k++){
      const a = r.sub[k - 1].to, b = r.sub[k].from;
      near(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), 0, `run ${run}: continuity`);
    }
    // Direction at the ends of an exact primitive.
    const heading = (g, atEnd) => {
      if(g.sweep === undefined) return Math.atan2(g.to.y - g.from.y, g.to.x - g.from.x);
      return g.a0 + (atEnd ? g.sweep : 0) + Math.sign(g.sweep) * Math.PI / 2;
    };
    for(let k = 0; k < 3; k++){
      const line = first + 2 * k + 1, arc = r.sub.filter(s => s.srcLine === line);
      const failed = r.resultProblems.some(p => p.line === line);
      if(!arc.length){ if(failed) rejected++; continue; }
      assert.ok(!failed, `run ${run}: a rounded corner reports nothing`);
      fitted++;
      const before = r.sub.filter(s => s.srcLine === line - 1).pop(), after = r.sub.find(s => s.srcLine === line + 1);
      assert.ok(before && after, `run ${run}: both neighbours survive`);
      near(arc[0].rcGeom.r, radius, `run ${run}: RND radius`);
      near(Math.cos(heading(before.rcGeom, true) - heading(arc[0].rcGeom, false)), 1, `run ${run}: tangential entry`, 1e-8);
      near(Math.cos(heading(arc[0].rcGeom, true) - heading(after.rcGeom, false)), 1, `run ${run}: tangential exit`, 1e-8);
      near(Math.hypot(arc[0].rcGeom.from.x - before.to.x, arc[0].rcGeom.from.y - before.to.y), 0, `run ${run}: contact`);
      const e = elements[k];
      if(e.line) near(Math.abs((before.to.x - e.ax) * (e.by - e.ay) - (before.to.y - e.ay) * (e.bx - e.ax)) / Math.hypot(e.bx - e.ax, e.by - e.ay), 0, `run ${run}: on the line`);
    }
    const last = r.sub[r.sub.length - 1].to;
    near(Math.hypot(last.x - x, last.y - y), 0, `run ${run}: programmed end point`);
  }
  assert.ok(fitted > 2500 && rejected > 100, `the fuzz covers both outcomes (${fitted} / ${rejected})`);
}

// --------------------------------------------------- IX/IY and LIN_Z (p. 170)
{
  const abs = ok(START + 'CC X-30 Y+0\nC X-20 Y+0 DR- LIN_Z-5\nCR X-10 Y+0 R+5 DR+ LIN_Z-6\nCT X-5 Y+5 LIN_Z-3', 'absolute arcs');
  const inc = ok(START + 'CC X-30 Y+0\nC IX+20 IY+0 DR- LIN_Z-5\nCR IX+10 R+5 DR+ LIN_Z-6\nCT IX+5 IY+5 LIN_Z-3', 'incremental arcs');
  assert.strictEqual(inc.sub.length, abs.sub.length, 'same segment count');
  inc.sub.forEach((s, i) => at(s.to, abs.sub[i].to.x, abs.sub[i].to.y, abs.sub[i].to.z, `incremental segment ${i}`));
  const helix = inc.of('C IX+20 IY+0 DR- LIN_Z-5');
  near(helix[helix.length / 2 - 1].to.z, -3.5, 'Z moves linearly with the angle');
  at(helix[helix.length - 1].to, -20, 0, -5, 'helix end point');
}
{
  const r = ok(START + 'L X-30 RL\nCR X-10 Y+0 R+10 DR- LIN_Z-8\nL X+10\nL X+20 R0', 'helix with RL');
  const arc = r.of('CR X-10 Y+0 R+10 DR- LIN_Z-8').filter(s => s.rcGeom.kind === 'CR');
  arc.forEach(s => near(s.rcGeom.r, 12, 'helix tool-center radius', 1e-9));
  near(r.of('L X+10').pop().to.z, -8, 'following block keeps the helix depth');
}
for(const block of ['C X-20 Z-5 DR-', 'CR X-20 IZ-1 R+10 DR+', 'CT X+5 Z-5'])
  rejects(START + 'CC X-30 Y+0\nL X-39\nL X-40\n' + block, block, /use LIN_Z/, 'Z selects another arc plane (p. 166)');
rejects('TOOL CALL 1 Z S1000 F200\nCC X+0 Y+0\nC IX+10 IY+0 DR+', 'C IX+10 IY+0 DR+', /Incremental end point requires/, 'increment without a position');

// ------------------------------------------------------------- cycle calls
const DRILL = ['CYCL DEF 200', '  Q200=+2', '  Q201=-12', '  Q206=+150', '  Q202=+12', '  Q210=+0', '  Q203=+10', '  Q204=+30', '  Q211=+0', '  Q395=+0', ''].join('\n');
const DSTART = 'TOOL CALL 4 Z S1000 F200\nL X-40 Y+0 Z+50 R0 FMAX M3\n' + DRILL;
const holes = r => r.sub.filter(s => !s.rapid && s.to.z < s.from.z && s.feed === 150).map(s => [s.to.x, s.to.y, s.to.z].map(v => +v.toFixed(6)));
{
  // CY p. 51: above the surface first X/Y, then Z; own feed; Z shifts the cycle.
  const r = ok(DSTART + 'CYCL CALL POS X+10 Y+20 Z+0 F500 M8\nL Y+30', 'CYCL CALL POS from above');
  const call = r.of('CYCL CALL POS X+10 Y+20 Z+0 F500 M8');
  at(call[0].to, 10, 20, 50, 'working plane first'); at(call[1].to, 10, 20, 12, 'then the tool axis');
  assert.strictEqual(call[0].feed, 500); assert.ok(!call[0].rapid && call[0].coolantOn, 'M8 acts at the block start');
  assert.deepStrictEqual(holes(r), [[10, 20, -2]]);
  assert.strictEqual(r.of('L Y+30')[0].feed, 200, 'the feed of CYCL CALL POS is not modal');
  const shifted = ok(DSTART + 'CYCL CALL POS X+10 Y+20 Z+5 FMAX\nCYCL CALL POS IX+10 IY+0 Z+0 FMAX\nCYCL CALL', 'datum shift');
  assert.deepStrictEqual(holes(shifted), [[10, 20, 3], [20, 20, -2], [20, 20, -2]], 'Z shifts only its own call');
}
{
  const r = ok(DSTART + 'L Z-5 FMAX\nCYCL CALL POS X+10 Y+20 Z+0 FMAX', 'CYCL CALL POS from below');
  const call = r.of('CYCL CALL POS X+10 Y+20 Z+0 FMAX');
  at(call[0].to, -40, 0, 40, 'retract to the clearance height'); at(call[1].to, 10, 20, 40, 'traverse at that height');
}
rejects(DSTART + 'CYCL CALL POS X+10 Y+20', 'CYCL CALL POS X+10 Y+20', /all three coordinates/, 'missing axis');
assert.ok(H.validate(H.program(DSTART + 'CYCL CALL PAT F500')).some(p => p.sev === 'warn' && /CYCL CALL PAT is not simulated/.test(p.msg)), 'pattern call is a warning');
rejects('TOOL CALL 4 Z S1000 F200\nL X+0 Y+0 Z+50 R0 FMAX M3\nCYCL CALL POS X+1 Y+1 Z+0', 'CYCL CALL POS X+1 Y+1 Z+0', /No cycle defined/, 'POS without a cycle');
{
  // CY p. 52: M89 is modal, M99 calls once more and cancels it.
  const r = ok(DSTART + 'L X+0 R0 FMAX M89\nL X+10 FMAX\nCC X+10 Y+5\nC X+10 Y+10 DR+\nL X+20 FMAX M99\nL X+30 FMAX', 'M89 and M99');
  assert.deepStrictEqual(holes(r).map(h => [h[0], h[1]]), [[0, 0], [10, 0], [10, 10], [20, 10]]);
  const redefined = ok(DSTART + 'L X+0 R0 FMAX M89\n' + DRILL + 'L X+10 FMAX', 'new CYCL DEF cancels M89');
  assert.strictEqual(holes(redefined).length, 1);
}
rejects(DSTART + 'L X+0 RL F100 M99\nL X+10 R0', 'L X+0 RL F100 M99', /RL active .*R0/, 'M99 under compensation');
rejects(DSTART + 'L X+0 R0 FMAX M89\nL X+10 RL F100\nL X+20 R0', 'L X+10 RL F100', /cancel the modal cycle call M89/, 'M89 under compensation');

// --------------------------------------------------------- FN 9 to FN 12 jumps
const FLOW = 'TOOL CALL 1 Z S1000 F200\nL X+0 Y+0 Z+50 R0 FMAX M3\n';
const path1 = r => r.sub.filter(s => s.blockIndex > 1).map(s => +s.to.x.toFixed(6));
for(const [fn, values] of [
  ['FN 9: IF +Q1 EQU +Q2', [false, true, false]], ['FN 10: IF +Q1 NE +Q2', [true, false, true]],
  ['FN 11: IF +Q1 GT +Q2', [false, false, true]], ['FN 12: IF +Q1 LT +Q2', [true, false, false]]
]) [1, 2, 3].forEach((q1, i) => {
  const r = ok(FLOW + `Q1 = ${q1}\nQ2 = 2\n${fn} GOTO LBL 5\nL X+10\nLBL 5\nL X+20`, `${fn} with Q1=${q1}`);
  assert.deepStrictEqual(path1(r), values[i] ? [20] : [10, 20], `${fn} with Q1=${q1}`);
});
for(const [cond, jumps] of [
  ['FN 9: IF -Q1 EQU -2.5', true], ['FN 9: IF +Q1 EQU +2,5', true], ['FN9:IF Q1 EQU 2.5', true], ['FN 12: IF +0 LT -Q1', false],
  ['FN 9: IF +Q1 IS DEFINED', true], ['FN 9: IF +Q1 IS UNDEFINED', false], ['FN 9: IF +Q7 IS UNDEFINED', true]
]) assert.deepStrictEqual(path1(ok(FLOW + `FN 0: Q1 = +2.5\n${cond} GOTO LBL5\nL X+10\nLBL5\nL X+20`, cond)), jumps ? [20] : [10, 20], cond);
{
  const r = ok(FLOW + 'Q1 = 0\nLBL 1\nQ1 = Q1 + 10\nL X+Q1\nFN 12: IF +Q1 LT +40 GOTO LBL 1\nL Y+5', 'loop with a counter');
  assert.deepStrictEqual(path1(r), [10, 20, 30, 40, 40], 'the condition sees the current Q value');
  assert.strictEqual(r.of('L X+Q1').length, 4, 'every pass keeps its source line');
}
{
  // p. 365: main program, then a subprogram whose LBL 0 a jump address must not take.
  const r = ok(FLOW + 'Q1 = 1\nCALL LBL 1\nL X+50\nQ1 = 2\nCALL LBL 1\nL X+60\nL Z+90 R0 FMAX M2\n' +
    'LBL 1\nL X+1\nFN 9: IF +Q1 EQU +2 GOTO LBL 99\nL X+2\nLBL 99\nL X+3\nLBL 0', 'jump inside a subprogram');
  assert.deepStrictEqual(path1(r).slice(0, 7), [1, 2, 3, 50, 1, 3, 60], 'LBL 0 returns after the jump too');
}
{
  const r = ok(FLOW + 'Q1 = 0\nLBL 1\nQ1 = Q1 + 1\nL IX+1\nFN 9: IF +Q1 EQU +3 GOTO LBL 2\nCALL LBL 1 REP 9\nL X+99\nLBL 2\nL X+50', 'jump out of a repeat');
  assert.deepStrictEqual(path1(r), [1, 2, 3, 50]);
}
{
  // A Q assignment behind a label is no parameter of the cycle above it.
  const r = ok(DSTART + 'LBL 1\nQ1 = 10\nLBL 0\nL X+Q1 FMAX M99', 'Q after a label that follows CYCL DEF');
  assert.deepStrictEqual(holes(r), [[10, 0, -2]]);
}
rejects(FLOW + 'FN 9: IF +Q1 EQU +1 GOTO LBL 5\nLBL 5', 'FN 9: IF +Q1 EQU +1 GOTO LBL 5', /Q1 has no value assigned/, 'undefined Q in a condition');
rejects(FLOW + 'Q1 = 1\nFN 9: IF +Q1 EQU +1 GOTO LBL 5', 'FN 9: IF +Q1 EQU +1 GOTO LBL 5', /LBL 5 missing/, 'missing label');
rejects(FLOW + 'Q1 = 1\nFN 9: IF +Q1 EQU +1 GOTO LBL "A"', 'FN 9: IF +Q1 EQU +1 GOTO LBL "A"', /LBL "A" missing/, 'missing named label');
rejects(FLOW + 'Q1 = 1\nFN 10: IF +Q1 EQU +1 GOTO LBL 5\nLBL 5', 'FN 10: IF +Q1 EQU +1 GOTO LBL 5', /NE/, 'operator of another FN');
{
  const code = H.program(FLOW + 'Q1 = 1\nLBL 1\nL X+10\nFN 9: IF +Q1 EQU +1 GOTO LBL 1');
  const line = lineOf(code, 'FN 9: IF +Q1 EQU +1 GOTO LBL 1'), r = H.parse(code);
  for(const list of [H.validate(code), r.resultProblems]){
    const found = list.filter(p => /more than 200000 blocks .* endless loop/.test(p.msg));
    assert.strictEqual(found.length, 1, 'one endless-loop diagnostic');
    assert.strictEqual(found[0].line, line, 'reported at the jump');
  }
  assert.ok(!r.sub.some(s => s.srcLine > 3), 'a truncated endless loop is not simulated');
}
// Rule 1: without jumps, fall-through, calls and nesting behave as before.
{
  const r = ok(FLOW + 'LBL 1\nL IX+1\nLBL 0\nCALL LBL 1 REP 2\nL X+50', 'fall-through and REP');
  assert.deepStrictEqual(path1(r), [1, 2, 3, 50]);
  const deep = H.program(FLOW + 'CALL LBL 1\nL Z+90 M2\nLBL 1\nL IX+1\nCALL LBL 1\nLBL 0');
  assert.ok(H.validate(deep).some(p => /32 levels/.test(p.msg)), 'nesting limit');
}

// ------------------------------------------------------------ editor and help
{
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const app = read('web/app.js'), fields = read('core/field-editing.js');
  const builders = app.slice(app.indexOf('var BUILDERS = {'));
  for(const key of ['C', 'CR', 'CT']){
    const block = builders.slice(builders.indexOf(`'${key}'`), builders.indexOf(']}', builders.indexOf(`'${key}'`)));
    assert.match(block, /\{p:'LIN_Z',[^}]*type:'coord', opt:true\}/, `${key} panel offers LIN_Z`);
  }
  const ctx = vm.createContext({});
  vm.runInContext(fields.slice(fields.indexOf('function fieldAllowsIncremental'), fields.indexOf('function toggleIncrementalToken')), ctx);
  for(const key of ['C', 'CR', 'CT']){
    assert.strictEqual(ctx.fieldAllowsIncremental(key, { type: 'coord', p: 'X' }), true, `I toggles X in ${key}`);
    assert.strictEqual(ctx.fieldAllowsIncremental(key, { type: 'coord', p: 'LIN_Z' }), false, 'LIN_Z is absolute only');
  }
  vm.runInContext(read('core/klartext-syntax.js'), ctx);
  for(const line of ['LBL1', 'CALL LBL1 REP2', 'FN 12: IF +Q1 LT +5 GOTO LBL 1'])
    assert.match(ctx._synHighlightLine(line, { v: false }), /^<span class="syn-lbl">/, `${line} is coloured as program flow`);
  assert.strictEqual((app.match(/^ {2}'FN 9':/gm) || []).length, 2, 'FN 9 to FN 12 help in English and German');
}

console.log('M5 Klartext contour and program-flow tests passed');
