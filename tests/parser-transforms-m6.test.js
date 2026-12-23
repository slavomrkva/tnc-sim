// Coordinate transformations (milestone M6): Cycles 7, 8, 10 and 247 in the
// simulation, the validator, the editor and the cycle picker.
// Page numbers: 1303406-23 (cycles, "CY") and 892903-2C (Klartext, "KT").
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_cycle-harness.js');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const near = (actual, expected, msg, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
const at = (point, x, y, z, msg) => {
  near(point.x, x, `${msg} X`); near(point.y, y, `${msg} Y`); if(z !== null) near(point.z, z, `${msg} Z`);
};
const messages = (list, sev) => Array.from(list).filter(p => p.sev === sev).map(p => p.msg);

const START = 'TOOL CALL 23 Z S1000 F200\nL X-40 Y+0 Z+50 R0 FMAX M3\n';
const DRILL_START = 'TOOL CALL 4 Z S1000 F200\nL X-40 Y+0 Z+50 R0 FMAX M3\n';
const SHIFT = (x, y, z) => ['CYCL DEF 7.0 DATUM SHIFT', `CYCL DEF 7.1 X${x}`, `CYCL DEF 7.2 Y${y}`]
  .concat(z === undefined ? [] : [`CYCL DEF 7.3 Z${z}`]).join('\n') + '\n';
const MIRROR = axes => `CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1${axes ? ' ' + axes : ''}\n`;
const ROT = text => `CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ${text}\n`;

// Parses a program that must give exactly these warnings and nothing else;
// of(text) returns the segments of a block, end(text) its end point.
function ok(body, msg, warnings = []){
  const code = H.program(body), result = H.parse(code), problems = H.validate(code);
  assert.deepStrictEqual(messages(problems, 'err'), [], `${msg}: validator errors`);
  assert.deepStrictEqual(messages(problems, 'warn'), warnings, `${msg}: validator warnings`);
  assert.deepStrictEqual(messages(result.resultProblems, 'err'), [], `${msg}: parser`);
  result.sub = Array.from(result.sub);
  result.of = text => {
    const line = code.split('\n').findIndex(l => l.trim() === text);
    assert.ok(line >= 0, `${msg}: block "${text}" exists`);
    return result.sub.filter(s => s.srcLine === line);
  };
  result.end = text => { const s = result.of(text); return s[s.length - 1].to; };
  return result;
}
function reports(body, block, sev, pattern, msg){
  const code = H.program(body), line = code.split('\n').findIndex(l => l.trim() === block);
  assert.ok(line >= 0, `${msg}: block "${block}" exists`);
  const all = H.validate(code), found = all.filter(p => p.line === line && p.sev === sev && pattern.test(p.msg));
  assert.strictEqual(found.length, 1, `${msg}: exactly one diagnostic, got ${JSON.stringify(all)}`);
}

// ---------------------------------------------------------------- Cycle 7 (CY p. 241)
{
  const r = ok(START + SHIFT('+60', '+40', '+5') + 'L X+0 Y+0 R0 FMAX\nL Z-2 F100\nL IX+10', 'absolute shift');
  at(r.end('L X+0 Y+0 R0 FMAX'), 60, 40, 50, 'shift acts without a call and the tool keeps its height');
  at(r.end('L Z-2 F100'), 60, 40, 3, 'Z shift');
  at(r.end('L IX+10'), 70, 40, 3, 'incremental move');
}
{
  const r = ok(START + SHIFT('+60', '+40') + 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 IX+5\nL X+1 Y+1\n' +
    'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+10\nL X+2 Y+2\n' + SHIFT('+0', '+0') + 'L X+3 Y+3', 'redefined shift');
  at(r.end('L X+1 Y+1'), 66, 41, null, 'IX counts from the current shift, Y stays');
  at(r.end('L X+2 Y+2'), 12, 42, null, 'X replaces the shift in X only');
  at(r.end('L X+3 Y+3'), 3, 3, null, 'zero resets');
  assert.strictEqual(r.of('L X+3 Y+3')[0].trans, undefined, 'no transformation is left after the reset');
}
{
  const r = ok(START + 'CYCL DEF 7.0 NULLPUNKT\n\n; comment\nCYCL DEF 7.1 X+0,5\nL X+0 Y+1', 'German name, decimal comma, empty row');
  at(r.end('L X+0 Y+1'), 0.5, 1, null, 'shift');
}

// ---------------------------------------------------------------- Cycles 8 and 10
{
  const r = ok(START + SHIFT('+20', '+10') + ROT('ROT+90') + 'L X+10 Y+5\n' + ROT('IROT-45') + 'L X+10 Y+0\n' + ROT('ROT+0') + 'L X+10 Y+6', 'rotation');
  at(r.end('L X+10 Y+5'), 15, 20, null, 'rotation about the shifted datum');
  at(r.end('L X+10 Y+0'), 20 + Math.SQRT1_2 * 10, 10 + Math.SQRT1_2 * 10, null, 'incremental angle');
  at(r.end('L X+10 Y+6'), 30, 16, null, 'ROT+0 resets the rotation, the shift stays');
}
{
  const r = ok(START + MIRROR('X') + 'L X+10 Y+5\n' + MIRROR('Y') + 'L X+10 Y+6\n' + MIRROR('X Y') + 'L X+10 Y+7\n' + MIRROR('') + 'L X+10 Y+8', 'mirroring');
  at(r.end('L X+10 Y+5'), -10, 5, null, 'X mirrored');
  at(r.end('L X+10 Y+6'), 10, -6, null, 'a new definition replaces the mirrored axes');
  at(r.end('L X+10 Y+7'), -10, -7, null, 'both axes mirrored');
  at(r.end('L X+10 Y+8'), 10, 8, null, 'CYCL DEF 8.1 without an axis resets');
}

// The result depends on the order in the program (KT pp. 84, 407); redefining a
// type keeps its place.
{
  const move = 'L X+10 Y+5';
  at(ok(START + SHIFT('+20', '+0') + MIRROR('X') + move, 'shift, mirror').end(move), 10, 5, null, 'mirrored about the shifted datum');
  at(ok(START + MIRROR('X') + SHIFT('+20', '+0') + move, 'mirror, shift').end(move), -30, 5, null, 'the shift itself is mirrored');
  at(ok(START + ROT('ROT+90') + SHIFT('+20', '+0') + move, 'rotate, shift').end(move), -5, 30, null, 'shift along the rotated axis');
  at(ok(START + SHIFT('+20', '+3') + ROT('ROT+90') + SHIFT('+0', '+40') + move, 'shift, rotate, shift').end(move), -5, 50, null,
    'a redefined shift keeps its place before the rotation, also when 7.1 is zero');
  at(ok(START + SHIFT('+20', '+0') + ROT('ROT+90') + SHIFT('+0', '+0') + SHIFT('+20', '+0') + move, 'reset, shift').end(move), -5, 30, null,
    'after a reset the shift comes last');
}

// A changed coordinate system does not move the tool: increments, a CC without
// coordinates and omitted axes start from where it is.
{
  const r = ok(START + 'L X+10 Y+20\n' + SHIFT('+5', '+5') + ROT('ROT+90') + 'L IX+10 IY+2\nCC\nLP PR+3 PA+0', 'increment after rotation');
  at(r.of('L IX+10 IY+2')[0].from, 10, 20, 50, 'no jump');
  at(r.end('L IX+10 IY+2'), 8, 30, 50, 'increment along the rotated axes');
  at(r.end('LP PR+3 PA+0'), 8, 33, 50, 'pole at the tool position, polar angle from the rotated X axis');
}

// ---------------------------------------------------------------- mirrored contour
{
  const contour = 'L Z-2 F100\nL X+0 Y+0 RL\nL Y+20\nRND R6\nL X+20\nCR X+30 Y+10 R+10 DR-\nL Y+0\nL X+45 R0\nL Z+50 FMAX';
  const park = 'L X-40 Y+0 Z+50 R0 FMAX\n';
  const plain = ok(START + contour, 'contour'), mirrored = ok(START + MIRROR('X') + park + contour, 'mirrored contour');
  const both = ok(START + MIRROR('X Y') + park + contour, 'contour mirrored in both axes');
  const arc = r => r.of('CR X+30 Y+10 R+10 DR-')[0];
  assert.strictEqual(arc(plain).rc, 'RL');
  assert.strictEqual(arc(mirrored).rc, 'RR', 'one mirrored axis: RL works as RR');
  assert.strictEqual(arc(both).rc, 'RL', 'two mirrored axes keep the side');
  assert.ok(arc(plain).rcGeom.sweep < 0 && arc(mirrored).rcGeom.sweep > 0 && arc(both).rcGeom.sweep < 0, 'DR- turns into DR+ only for one axis');
  near(arc(mirrored).rcGeom.r, arc(plain).rcGeom.r, 'the compensated arc keeps its radius');
  plain.of('RND R6').forEach((s, i) => at(mirrored.of('RND R6')[i].to, -s.to.x, s.to.y, s.to.z, 'mirrored rounding arc'));
}

// Random contours and cycles: the transformed path is the programmed path seen
// through an independently computed matrix, with the same parser diagnostics.
{
  let seed = 6;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const num = (a, b) => +(a + (b - a) * rnd()).toFixed(3), sg = n => (n < 0 ? '' : '+') + n;
  const pick = list => list[Math.floor(rnd() * list.length)];
  const P = p => `X${sg(p[0])} Y${sg(p[1])}`;
  function contour(){
    const side = pick(['RL', 'RR', 'R0']), dir = pick([1, -1]), n = 4 + Math.floor(rnd() * 3), pts = [];
    const out = [`TOOL CALL 23 Z S2000 F500 DR+${pick([0, 0.2])}`, 'L X-20 Y-20 Z+50 R0 FMAX M3', 'L Z-3 R0 F200'];
    for(let i = 0; i < n; i++){
      const a = dir * 2 * Math.PI * i / n + num(-0.2, 0.2), r = num(18, 30);
      pts.push([+(r * Math.cos(a)).toFixed(3), +(r * Math.sin(a)).toFixed(3)]);
    }
    const form = side === 'R0' ? 'L' : pick(['L', 'LT', 'LN', 'CT', 'LCT']);
    const appr = { LT: 'LEN5', LN: 'LEN5', CT: `CCA90 R${pick(['+', '-'])}4`, LCT: 'R4' };
    out.push(form === 'L' ? `L ${P(pts[0])} ${side} F300` : `APPR ${form} ${P(pts[0])} ${appr[form]} ${side} F300`);
    let from = pts[0];
    for(let i = 1; i <= n; i++){
      const to = pts[i % n], kind = pick(['L', 'L', 'CR', 'CT', 'C', 'LP', 'CP']), dx = to[0] - from[0], dy = to[1] - from[1];
      if(kind === 'L') out.push(`L ${P(to)}`);
      else if(kind === 'CR') out.push(`CR ${P(to)} R${pick(['+', '+', '-'])}${(Math.hypot(dx, dy) * num(1.2, 3)).toFixed(3)} DR${pick(['+', '-'])}`);
      else if(kind === 'CT') out.push(`CT ${P(to)}`);
      else if(kind === 'C'){
        const t = num(-1, 1);
        out.push(`CC ${P([+((to[0] + from[0]) / 2 - dy * t).toFixed(6), +((to[1] + from[1]) / 2 + dx * t).toFixed(6)])}`, `C ${P(to)} DR${pick(['+', '-'])}`);
      } else if(kind === 'LP') out.push('CC X+0 Y+0', `LP PR+${Math.hypot(...to).toFixed(4)} PA${sg(+(Math.atan2(to[1], to[0]) * 180 / Math.PI).toFixed(4))}`);
      else { const angle = pick([40, -40, 400]); out.push('CC X+0 Y+0', `CP IPA${sg(angle)} IZ-1 DR${angle > 0 ? '+' : '-'}`, `L ${P(to)}`); }
      if(i < n && kind !== 'CP' && rnd() < 0.3) out.push(`RND R${num(0.5, 5)}`);
      from = to;
    }
    const leave = side === 'R0' ? 'L' : pick(['L', 'LT', 'LN', 'CT', 'LCT']);
    const dep = { LT: 'LEN6', LN: 'LEN6', CT: `CCA80 R${pick(['+', '-'])}5`, LCT: 'X+45 Y+38 R4' };
    out.push(leave === 'L' ? 'L IX+9 IY-12 R0' : `DEP ${leave} ${dep[leave]}`);
    return out.concat('L Z+50 R0 FMAX');
  }
  function holes(){
    const cycle = rnd() < 0.5 ? 'CYCL DEF 201 Q200=2 Q201=-10 Q206=150 Q211=0.5 Q208=250 Q203=+0 Q204=20' :
      'CYCL DEF 200 Q200=2 Q201=-10 Q206=150 Q202=3 Q210=0 Q203=+0 Q204=20 Q211=0.5 Q395=0';
    return ['TOOL CALL 4 Z S1000 F300', 'L X+3 Y+4 Z+50 R0 FMAX M3', cycle, 'L X+12 Y-7 M99', 'CYCL CALL POS X-5 Y+9 Z-2 F500', 'CYCL CALL POS IX-5 IY+3 IZ+1 FMAX'];
  }
  function transformation(){
    let m = [1, 0, 0, 1], t = [0, 0, 0], text = '';
    const types = ['shift', 'mirror', 'rotation'];
    types.push(types.splice(Math.floor(rnd() * 3), 1)[0]);
    if(rnd() < 0.5) types.reverse();
    for(const type of types.slice(0, 1 + Math.floor(rnd() * 3))){
      if(type === 'shift'){
        const [x, y, z] = [num(-80, 80), num(-80, 80), num(-9, 9)];
        text += SHIFT(sg(x), sg(y), sg(z));
        t = [t[0] + m[0] * x + m[1] * y, t[1] + m[2] * x + m[3] * y, t[2] + z];
      } else if(type === 'mirror'){
        const axes = pick(['X', 'Y', 'X Y']), sx = axes.includes('X') ? -1 : 1, sy = axes.includes('Y') ? -1 : 1;
        text += MIRROR(axes); m = [m[0] * sx, m[1] * sy, m[2] * sx, m[3] * sy];
      } else {
        const a = pick([90, 180, -90, num(-180, 180)]), c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
        text += ROT('ROT' + sg(a)); m = [m[0] * c + m[1] * s, m[1] * c - m[0] * s, m[2] * c + m[3] * s, m[3] * c - m[2] * s];
      }
    }
    return { text, mirrored: m[0] * m[3] - m[1] * m[2] < 0,
      map: p => [m[0] * p.x + m[1] * p.y + t[0], m[2] * p.x + m[3] * p.y + t[1], p.z + t[2]] };
  }
  const warn = console.warn; console.warn = () => {};
  let compared = 0, flipped = 0;
  for(let run = 0; run < 1200; run++){
    const body = rnd() < 0.8 ? contour() : holes(), tf = transformation();
    const a = H.parse(H.program(body.join('\n'))), b = H.parse(H.program([body[0], tf.text.trim(), ...body.slice(1)].join('\n')));
    const note = `run ${run}\n${tf.text}${body.join('\n')}`;
    assert.deepStrictEqual(Array.from(b.resultProblems, p => p.msg), Array.from(a.resultProblems, p => p.msg), note);
    assert.strictEqual(b.sub.length, a.sub.length, note);
    if(a.resultProblems.length) continue;
    compared++; if(tf.mirrored) flipped++;
    const first = a.sub.findIndex((s, i) => i > 0 && !s.isMseg); // comes from the home position
    for(let i = first; i < a.sub.length; i++){
      const p = a.sub[i], q = b.sub[i];
      for(const end of i === first ? ['to'] : ['from', 'to']) at(q[end], ...tf.map(p[end]), `${note}\nsegment ${i} ${end}`);
      const side = tf.mirrored ? { RL: 'RR', RR: 'RL' }[p.rc] || p.rc : p.rc;
      assert.deepStrictEqual([q.rc, q.rapid, q.feed, q.spindleDir, q.srcLine > p.srcLine], [side, p.rapid, p.feed, p.spindleDir, true], note);
    }
  }
  console.warn = warn;
  assert.ok(compared > 400 && flipped > 150, `enough valid programs (${compared}) and mirrored ones (${flipped})`);
}

// ---------------------------------------------------------------- machining cycles
const DRILL = 'CYCL DEF 200 Q200=2 Q201=-10 Q206=150 Q202=10 Q210=0 Q203=+0 Q204=20 Q211=0 Q395=0\n';
const bottoms = r => { // lowest point of every feed plunge
  const out = [];
  r.sub.forEach((s, i) => { if(!s.rapid && s.to.z < s.from.z && !(r.sub[i + 1] && r.sub[i + 1].to.z < s.to.z)) out.push(s.to); });
  return out;
};
{
  // Cycles 7, 8, 10 and 247 leave the drilling cycle and M89 alone (CY p. 52).
  const r = ok(DRILL_START + DRILL + SHIFT('+10', '+0', '-3') + 'L X+0 Y+5 FMAX M89\n' +
    ROT('ROT+90') + 'L X+20 Y+0 FMAX\n' + MIRROR('X') + 'L X+20 Y+1 FMAX\nCYCL DEF 247 PRESETTING ~\n  Q339=+4 ;PRESET NUMBER\nL X+30 Y+2 FMAX M99\nL X+35 Y+2 FMAX', 'cycle stays armed');
  assert.deepStrictEqual(bottoms(r).map(p => [p.x, p.y, p.z].map(v => +v.toFixed(6) || 0)),
    [[10, 5, -13], [10, 20, -13], [9, -20, -13], [30, 2, -10]], 'four holes at the transformed positions');
  assert.ok(r.sub.filter(s => s.cycleType).every(s => s.cycleType === 200), 'the live panel shows the machining cycle');
}
{
  const r = ok('Q339 = +7\n' + DRILL_START + DRILL + 'CYCL DEF 247 ;Presetting\n  Q339=+0 ;PRESET NUMBER\n\nL X+Q339 Y+0 FMAX M99', 'Q339 of the cycle');
  at(r.end('L X+Q339 Y+0 FMAX M99'), 7, 0, null, 'CYCL DEF 247 does not write the variable Q339');
}
{
  // The Z shift of Cycle 7 and the Z of CYCL CALL POS add up.
  const r = ok(DRILL_START + DRILL + SHIFT('+5', '+5', '+4') + 'CYCL CALL POS X+1 Y+1 Z-2 FMAX', 'call position');
  at(bottoms(r)[0], 6, 6, -8, 'cycle bottom');
}
{
  // Mirroring does not turn climb milling into up-cut milling (CY p. 84).
  const call = 'L X+10 Y+5 FMAX M99', start = 'TOOL CALL 1 Z S1000 F200\nL X-40 Y+0 Z+50 R0 FMAX M3\n';
  const bore = 'CYCL DEF 208 Q200=2 Q201=-6 Q206=300 Q334=2 Q203=+0 Q204=20 Q335=14 Q342=0 Q351=+1\n' + call;
  const turns = r => { // signed area swept about the hole center
    const center = r.of(call).find(s => s.rapid).to;
    return r.of(call).filter(s => !s.rapid).reduce((sum, s) =>
      sum + (s.from.x - center.x) * (s.to.y - center.y) - (s.to.x - center.x) * (s.from.y - center.y), 0);
  };
  const plain = turns(ok(start + bore, 'bore')), mirrored = turns(ok(start + MIRROR('X') + bore, 'mirrored bore'));
  assert.ok(plain > 1, 'climb milling runs counterclockwise in a hole');
  near(mirrored, plain, 'same direction of rotation', 0.5);
}

// ---------------------------------------------------------------- program flow
{
  // Contour repeated at eight angles, then rotation and shift are reset.
  const r = ok(START + SHIFT('+65', '+65') + 'CALL LBL 1\nLBL 10\n' + ROT('IROT+45') + 'CALL LBL 1\nCALL LBL 10 REP6\n' + ROT('ROT+0') + SHIFT('+0', '+0') +
    'L X+1 Y+1 R0 FMAX\nM30\nLBL 1\nL X+0 Y+0 R0 FMAX\nL X+30 Y+0 F200\nLBL 0', 'program-section repeat');
  const tips = r.sub.filter(s => !s.rapid && !s.isMseg).map(s => s.to);
  assert.strictEqual(tips.length, 8);
  tips.forEach((p, i) => at(p, 65 + 30 * Math.cos(i * Math.PI / 4), 65 + 30 * Math.sin(i * Math.PI / 4), null, `position ${i}`));
  at(r.end('L X+1 Y+1 R0 FMAX'), 1, 1, null, 'reset');
}
{
  // A Q parameter in the sub-block, changed in a jump loop; a Q row right after
  // CYCL DEF 10.1 is an ordinary assignment.
  const r = ok('Q8 = +0\n' + START + 'LBL 1\n' + ROT('ROT+Q8') + 'Q8 = Q8 + 30\nL X+10 Y+0\nFN 12: IF +Q8 LT +90 GOTO LBL 1', 'jump loop');
  assert.deepStrictEqual(r.of('L X+10 Y+0').map(s => Math.round(Math.atan2(s.to.y, s.to.x) * 180 / Math.PI)), [0, 30, 60]);
}
{
  // Cycle 10 cancels radius compensation (CY p. 246).
  const r = H.parse(H.program(START + 'L Z-2 F100\nL X+0 Y+0 RL\nL X+20 Y+0\n' + ROT('ROT+45') + 'L X+30 Y+0'));
  const last = Array.from(r.sub).pop();
  assert.strictEqual(last.rc, 'R0');
  at(last.to, 30 * Math.SQRT1_2, 30 * Math.SQRT1_2, -2, 'nominal path');
}

// ---------------------------------------------------------------- validator
{
  const bad = (body, block, pattern, msg) => reports(START + body, block, 'err', pattern, msg);
  bad('CYCL DEF 7', 'CYCL DEF 7', /expected: CYCL DEF 7\.0, followed by CYCL DEF 7\.1 X\+10/, 'no sub-block number');
  bad('CYCL DEF 7.0 DATUM SHIFT\nL X+0', 'CYCL DEF 7.0 DATUM SHIFT', /has no sub-block/, '.0 alone');
  bad('CYCL DEF 10.0 ROTATION', 'CYCL DEF 10.0 ROTATION', /has no sub-block/, '.0 at the end');
  bad('CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+5\nCYCL DEF 7.3 Z+5', 'CYCL DEF 7.3 Z+5', /must directly follow CYCL DEF 7\.2/, 'missing number');
  bad('CYCL DEF 10.0 ROTATION\nCYCL DEF 8.1 X', 'CYCL DEF 8.1 X', /must directly follow CYCL DEF 8\.0/, 'sub-block of another cycle');
  reports(START + 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 #5', 'CYCL DEF 7.1 #5', 'warn', /datum tables/, 'datum table');
  bad('CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+Q9', 'CYCL DEF 7.1 X+Q9', /^Q9 has no value assigned$/, 'undefined Q parameter');
  bad('CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X Z', 'CYCL DEF 8.1 X Z', /tool axis Z cannot be mirrored/, 'tool axis (CY p. 244)');
  bad('CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+361', 'CYCL DEF 10.1 ROT+361', /within -360\.\.\.\+360/, 'angle range');
  bad('CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+10\nCYCL DEF 10.2 ROT+10', 'CYCL DEF 10.2 ROT+10', /has only the sub-block/, 'second sub-block');
  bad('CYCL DEF 247 Q339=+1.5', 'CYCL DEF 247 Q339=+1.5', /whole number within 0\.\.\.65535/, 'broken preset number');
  bad('L X+0 Y+0 RL F100\nL X+20\n' + MIRROR('Y') + 'L Y+20\nL X+0 R0', 'CYCL DEF 8.1 Y', /reverses the machining direction while RL is active/, 'mirroring inside a contour');
  bad(SHIFT('+5', '+5') + 'CYCL CALL', 'CYCL CALL', /No cycle defined|no cycle/i, 'a transformation is no cycle to call');

  const warns = (body, block, pattern, msg) => reports(START + body, block, 'warn', pattern, msg);
  warns('CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+5 Y+5\nL X+0 Y+0', 'CYCL DEF 7.1 X+5 Y+5', /one axis per sub-block/, 'two axes in a row');
  warns('CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 A+5\nL X+0 Y+0', 'CYCL DEF 7.1 A+5', /axis A is not simulated/, 'rotary axis');
  warns('CC X+10 Y+10\n' + SHIFT('+5', '+5') + 'LP PR+5 PA+0', 'LP PR+5 PA+0', /pole CC was defined before/, 'pole before the shift');
  warns(ROT('ROT+30') + 'L X+10', 'L X+10', /program both X and Y/, 'one axis after the rotation (CY p. 246)');
  warns('L X+0 Y+0 RL F100\n' + SHIFT('+5', '+0') + 'L X+20\nL X+30 R0', 'CYCL DEF 7.1 X+5', /changes the coordinate system while RL is active/, 'shift inside a contour');
  warns('L X+0 Y+0 RL F100\nL X+20\n' + ROT('ROT+45') + 'L X+30 Y+0', 'CYCL DEF 10.0 ROTATION', /cancels the active radius comp/, 'rotation under RL (CY p. 246)');
  warns('CYCL DEF 247 Q339=+1\nL X+0 Y+0\nCYCL DEF 247 Q339=+2', 'CYCL DEF 247 Q339=+2', /no preset table/, 'second preset');
  ok('CYCL DEF 247 PRESETTING ~\n  Q339=+3 ;PRESET NUMBER\n' + START + SHIFT('+0', '+0') + ROT('ROT+0') + MIRROR('') + 'L X+1 Y+1',
    'the usual resets at the start of a machine program are silent');
}
{
  // A faulty row changes nothing.
  const r = H.parse(H.program(START + SHIFT('+60', '+40') + 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+Q9\nL X+1 Y+1'));
  at(Array.from(r.sub).pop().to, 61, 41, null, 'faulty sub-block');
}

// ---------------------------------------------------------------- editor
const element = () => ({ innerHTML: '', style: {}, classList: { toggle(){}, add(){}, remove(){} }, setAttribute(){}, addEventListener(){}, focus(){}, select(){}, setSelectionRange(){} });
const editor = { console, window: {}, FM: { active: false }, elements: {}, setTimeout(){} };
editor.document = { getElementById: id => editor.elements[id] || null };
vm.createContext(editor);
for(const file of ['core/editor-core.js', 'core/data-tables.js', 'core/cycle-picker.js', 'core/klartext-syntax.js', 'core/qparam-panel.js'])
  vm.runInContext(read(file), editor, { filename: file });
Object.assign(editor, { _undoStack: [], _undoPush(){}, updateLineNums(){}, runValidation(){}, renderIdlePanel(){}, closeCtxPanel(){}, _focusEditorControl(){},
  toolEsc: s => s, dirty: false });
const setCode = (text, line) => {
  const pos = text.split('\n').slice(0, line).join('\n').length + (line ? 1 : 0);
  editor.codeEl = { value: text, selectionStart: pos, selectionEnd: pos, focus(){}, setSelectionRange(a, b){ this.selectionStart = a; this.selectionEnd = b; } };
  editor.lastSel = { start: pos, end: pos };
};
{
  const text = ['BEGIN PGM T MM', 'CYCL DEF 7.0 DATUM SHIFT', 'CYCL DEF 7.1 X+60', 'CYCL DEF 7.2 Y+40', 'Q1 = +5', 'CYCL DEF 10.0 ROTATION', 'CYCL DEF 10.1 ROT+Q1',
    'CYCL DEF 247 ;Presetting', '  Q339=+0 ;Preset number', 'L X+0', 'END PGM T MM'].join('\n');
  const model = editor.analyzeProgramRows(text.split('\n'));
  assert.deepStrictEqual(Array.from(editor.computeBlockNumbers(text.split('\n'))), [0, 1, 2, 3, 4, 5, 6, 7, null, 8, 9], 'every sub-block has its own block number (CY p. 241)');
  assert.deepStrictEqual(Array.from(model.rows, r => r.blockIndex), [0, 1, 1, 1, 2, 3, 3, 4, 4, 5, 6], 'the sub-blocks of a cycle are one logical block');
  assert.strictEqual(model.blockCount, 10);

  setCode(text, 2);
  const plan = editor.planProgramBlockInsertion(text, editor.codeEl.selectionStart, editor.codeEl.selectionStart, '', 'enter');
  assert.strictEqual(plan.insertLine, 4, 'Enter in a sub-block inserts after the cycle');
  // Breakpoints follow their blocks when the whole cycle is deleted.
  [0, 2, 4, 8].forEach(n => editor._breakpoints.add(n));
  editor.deleteLineN(2, true);
  assert.strictEqual(editor.codeEl.value.split('\n')[1], 'Q1 = +5', 'deleting one sub-block deletes the cycle');
  assert.deepStrictEqual(Array.from(editor._breakpoints).sort((a, b) => a - b), [0, 1, 5]);
  editor._breakpoints.clear();
}
{
  const state = { v: false };
  for(const line of ['CYCL DEF 7.0 DATUM SHIFT', 'CYCL DEF 7.1 X+60']) assert.match(editor._synHighlightLine(line, state), /^<span class="syn-cycle">/);
  assert.doesNotMatch(editor._synHighlightLine('Q1 = +5', state), /^<span class="syn-cycle">/, 'a Q row after a sub-block is a variable');
}
{
  // Values and axes of the sub-blocks are edited in the same panel as Q rows.
  const edit = (line, value, toggle) => {
    setCode(line, 0);
    editor.elements = { ctxPanel: element(), qPanelInput: Object.assign(element(), { value }) };
    if(!editor.openQPopup(0)) return null;
    if(toggle) editor.qPanelToggleIncr();
    editor.qPanelConfirm();
    return editor.codeEl.value;
  };
  assert.strictEqual(edit('CYCL DEF 7.1 X+60 ;a', '12,5'), 'CYCL DEF 7.1 X+12.5 ;a');
  assert.strictEqual(edit('CYCL DEF 10.1 ROT+60', '-Q5', true), 'CYCL DEF 10.1 IROT-Q5');
  assert.strictEqual(edit('CYCL DEF 7.2 IY-3', '4', true), 'CYCL DEF 7.2 Y+4');
  assert.strictEqual(edit('  Q339=+0 ;n', '4'), '  Q339=+4 ;n');
  assert.strictEqual(edit('CYCL DEF 7.0 DATUM SHIFT', '4'), null, 'the .0 row has no value');
  setCode('CYCL DEF 8.1 X ;a', 0);
  assert.strictEqual(editor.openQPopup(0), true);
  editor.mirrorPanelSet('X Y');
  assert.strictEqual(editor.codeEl.value, 'CYCL DEF 8.1 X Y ;a');
  editor.openQPopup(0); editor.mirrorPanelSet('');
  assert.strictEqual(editor.codeEl.value, 'CYCL DEF 8.1 ;a');
}

// The picker inserts cycles that the validator and the simulation accept.
{
  const inserted = num => { editor.elements = {}; setCode('', 0); editor.selectCycle(num); return editor.codeEl.value; };
  const texts = () => [7, 8, 10, 247].map(inserted);
  const english = texts();
  assert.deepStrictEqual(english, ['CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+0\nCYCL DEF 7.2 Y+0\nCYCL DEF 7.3 Z+0', 'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X',
    'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+0', 'CYCL DEF 247 ;Presetting\n  Q339=+0 ;Preset number']);
  editor.window.I18N = editor.I18N = { getLang: () => 'de' };
  vm.runInContext(read('web/i18n-cycles-de.js'), editor);
  const german = texts();
  assert.deepStrictEqual(german.map(t => t.split('\n')[0]), ['CYCL DEF 7.0 NULLPUNKT', 'CYCL DEF 8.0 SPIEGELUNG', 'CYCL DEF 10.0 DREHUNG', 'CYCL DEF 247 ;Bezugspunkt setzen']);
  for(const text of english.concat(german)) ok(START + text + '\nL X+1 Y+1', text);
}
{
  const app = read('web/app.js');
  for(const cycle of [7, 8, 10, 247]){
    assert.strictEqual((app.match(new RegExp(`^ {2}'CYCL DEF ${cycle}':`, 'gm')) || []).length, 2, `help for Cycle ${cycle} in English and German`);
    assert.ok(read('core/help-popups.js').includes(`'CYCL DEF ${cycle}'`), `Cycle ${cycle} is in the help list`);
  }
}

// ---------------------------------------------------------------- status display
{
  const controls = read('core/sim-controls.js'), view = read('core/view2d.js');
  const cut = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to));
  const ctx = vm.createContext({ console, _simTr: (key, text) => text, posDisplay: {}, mode: 'running', subIndex: 1, subProgress: 0 });
  vm.runInContext(read('core/parser-engine.js'), ctx);
  vm.runInContext(cut(controls, 'function simDisplayIndex', 'function updateSimInfoPanel') + cut(view, 'function updatePos', 'function updateToolLegend'), ctx);
  const r = ok(START + SHIFT('+60', '+40.5') + MIRROR('X') + ROT('ROT-35') + 'L X+10 Y+20', 'status'), seg = r.of('L X+10 Y+20')[0];
  assert.strictEqual(ctx.simTransformText(seg.trans), 'TRANS X+60  Y+40.5  mirrored X  ROT-35');
  assert.strictEqual(ctx.simTransformText(undefined), '');
  ctx.sub = [{}, seg]; ctx.toolPos = seg.to;
  ctx.updatePos();
  assert.strictEqual(ctx.posDisplay.textContent, 'X: 10.000  Y: 20.000  Z: 50.000', 'position in the programmed coordinate system (KT p. 87)');
  ctx.sub = [{}, {}]; ctx.toolPos = { x: 1, y: -2, z: 0 };
  ctx.updatePos();
  assert.strictEqual(ctx.posDisplay.textContent, 'X: 1.000  Y: -2.000  Z: 0.000');
}

console.log('M6 coordinate transformation tests passed');
