'use strict';
// Regression tests for the v1.017 audit fixes (F1-F7):
// F1: Cycle 200 Q211 dwells once at final depth, not on intermediate pecks.
// F2: Cycles 251-253 and 256-257 cap side-finishing Q338 at tool LCUTS.
// F3: Inline CYCL DEF rows evaluate FAUTO, AUTO, FMAX and Q-expressions identically in validateProgram and parseProgram.
// F4: Cycle 208 enforces tool-table ANGLE for full-radius (R2 >= R) tools when Q370 > 0.
// F5: Guided feed field sanitization and serialization preserve AUTO / FAUTO without turning them into FA / FFAUTO.
// F6: analyzeProgramRows keeps Q... AUTO (without '=') and QS13/18/438 rows inside their CYCL DEF block.
// F7: adaptCycleRows distinguishes unseen optional Q parameters behind a non-tilde row from repeated parameters, and keeps top-level Q18 = ... assignments visible to Q-Watch behind a completed non-tilde Cycle 25.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_cycle-harness.js');
const S = require('./_simulation-harness.js');

const root = path.join(__dirname, '..');

function runSim(code, tweak){
  const c = S.context(code);
  const warnings = [];
  c.latchSimWarning = msg => warnings.push(msg);
  if(tweak) tweak(c);
  const val = Array.from(c.validateProgram(code, false));
  c.prog = c.parseProgram(code);
  c.sub = c.prog.sub;
  if(c.prog.hasStock !== false) c.vxInit(c.prog);
  for(const seg of c.sub) c.commitSeg(seg);
  let redVoxels = 0;
  if(c.VX && c.VX.cut){
    for(let i = 0; i < c.VX.cut.length; i++) if(c.VX.cut[i] === 254) redVoxels++;
  }
  return {val, parseProblems: Array.from(c.prog.problems || []), warnings, redVoxels, c};
}

// ── F1: Cycle 200 Q211 dwells once at final depth ──
{
  const code = H.program([
    'TOOL CALL 4 Z S2000 F200',
    'M3',
    'CYCL DEF 200 ;Drilling',
    '  Q200=+2',
    '  Q201=-20',
    '  Q206=+200',
    '  Q202=+5',
    '  Q210=+0.4',
    '  Q203=+20',
    '  Q204=+50',
    '  Q211=+1.5',
    'L X+0 Y+0 FMAX M99',
    'M30'
  ].join('\n'));
  const res = H.parse(code);
  const depthDwells = Array.from(res.sub).filter(s => s.cycleEvent === 'dwell' && s.cyclePhase === 'depth');
  const topDwells = Array.from(res.sub).filter(s => s.cycleEvent === 'dwell' && s.cyclePhase === 'top');
  assert.strictEqual(depthDwells.length, 1, 'F1: Cycle 200 Q211 must dwell once at final depth');
  assert.ok(Math.abs(depthDwells[0].from.z - 0) < 1e-6 && depthDwells[0].dwellSeconds === 1.5,
    'F1: Cycle 200 Q211 dwell must happen at bottom Z=0');
  assert.strictEqual(topDwells.length, 3, 'F1: Cycle 200 Q210 still dwells at top on intermediate pecks');
}

// ── F2: Cycles 251-253 and 256-257 side finishing caps Q338 at tool LCUTS ──
{
  const p251 = [
    'BEGIN PGM P251 MM',
    'BLK FORM 0.1 Z X-50 Y-50 Z+0',
    'BLK FORM 0.2 X+50 Y+50 Z+20',
    'TOOL CALL 1 Z S5000 F500',
    'M3',
    'CYCL DEF 251 ;Rectangular Pocket',
    '  Q215=+0',
    '  Q218=+40',
    '  Q219=+24',
    '  Q220=+0',
    '  Q368=+0.5',
    '  Q224=+0',
    '  Q367=+0',
    '  Q207=+500',
    '  Q351=+1',
    '  Q201=-16',
    '  Q202=+10',
    '  Q369=+0',
    '  Q206=+150',
    '  Q338=+0',
    '  Q200=+2',
    '  Q203=+20',
    '  Q204=+50',
    '  Q370=+1',
    '  Q366=+0',
    '  Q385=+600',
    '  Q439=+0',
    'L X+0 Y+0 FMAX M99',
    'M30',
    'END PGM P251 MM'
  ].join('\n');
  const r251 = runSim(p251, c => { c.toolLibrary[0].LCUTS = 8; });
  assert.strictEqual(r251.redVoxels, 0, 'F2: Cycle 251 Q338=0 must not shank-collide when LCUTS < depth');
  assert.ok(!r251.warnings.some(w => /SHANK COLLISION/.test(w)), 'F2: Cycle 251 emits no shank-collision warning');
  const finishLevels251 = [...new Set(Array.from(r251.c.sub).filter(s => !s.rapid && s.feed === 600 && s.from.z === s.to.z).map(s => +s.to.z.toFixed(4)))];
  assert.deepStrictEqual(finishLevels251, [12, 4], 'F2: Cycle 251 side finishing splits into LCUTS=8 levels');

  const p256 = [
    'BEGIN PGM P256 MM',
    'BLK FORM 0.1 Z X-40 Y-30 Z+0',
    'BLK FORM 0.2 X+40 Y+30 Z+20',
    'TOOL CALL 1 Z S5000 F500',
    'M3',
    'CYCL DEF 256 ;Rectangular Stud',
    '  Q218=+50',
    '  Q424=+80',
    '  Q219=+30',
    '  Q425=+60',
    '  Q220=+0',
    '  Q368=+2',
    '  Q224=+0',
    '  Q367=+0',
    '  Q207=+500',
    '  Q351=+1',
    '  Q201=-16',
    '  Q202=+10',
    '  Q206=+300',
    '  Q200=+2',
    '  Q203=+20',
    '  Q204=+50',
    '  Q370=+1',
    '  Q437=+0',
    '  Q215=+0',
    '  Q369=+0',
    '  Q338=+12',
    '  Q385=+650',
    'L X+0 Y+0 FMAX M99',
    'M30',
    'END PGM P256 MM'
  ].join('\n');
  const r256 = runSim(p256, c => { c.toolLibrary[0].LCUTS = 8; });
  assert.strictEqual(r256.redVoxels, 0, 'F2: Cycle 256 Q338 > LCUTS must cap side finishing at LCUTS');
  assert.ok(!r256.warnings.some(w => /SHANK COLLISION/.test(w)), 'F2: Cycle 256 emits no shank-collision warning');
  const finishLevels256 = [...new Set(Array.from(r256.c.sub).filter(s => !s.rapid && s.feed === 650 && s.from.z === s.to.z).map(s => +s.to.z.toFixed(4)))];
  assert.deepStrictEqual(finishLevels256, [12, 4], 'F2: Cycle 256 side finishing splits into LCUTS=8 levels');
}

// ── F3: Inline CYCL DEF FAUTO / AUTO / FMAX / Q-expressions ──
{
  const c200 = H.program([
    'TOOL CALL 4 Z S2000 F420',
    'M3',
    'Q1 = -8',
    'CYCL DEF 200 Q200=+2 Q201=Q1-4 Q206=FAUTO Q202=+20 Q210=+0 Q203=+20 Q204=+50 Q211=+0',
    'L X+0 Y+0 FMAX M99',
    'M30'
  ].join('\n'));
  assert.deepStrictEqual(Array.from(H.validate(c200)).filter(p => p.sev === 'err'), [], 'F3: validator accepts inline Q-expr + FAUTO');
  const p200 = H.parse(c200);
  assert.deepStrictEqual(p200.resultProblems.filter(p => p.sev === 'err'), [], 'F3: parser accepts inline Q-expr + FAUTO');
  const plunge200 = Array.from(p200.sub).filter(s => !s.rapid && s.to.z < s.from.z);
  assert.strictEqual(plunge200.length, 1);
  assert.strictEqual(plunge200[0].feed, 420, 'F3: inline Cycle 200 Q206=FAUTO uses TOOL CALL feed 420');
  assert.ok(Math.abs(plunge200[0].to.z - 8) < 1e-6, 'F3: inline Cycle 200 Q201=Q1-4 evaluates full expression to -12 (Z+8)');

  const c203 = H.program([
    'TOOL CALL 4 Z S2000 F360',
    'M3',
    'CYCL DEF 203 Q200=+2 Q201=-10 Q206=AUTO Q202=+5 Q210=+0 Q203=+20 Q204=+50 Q212=+0 Q213=+0 Q205=+0 Q211=+0 Q208=FMAX Q256=+0.2',
    'L X+0 Y+0 FMAX M99',
    'M30'
  ].join('\n'));
  assert.deepStrictEqual(Array.from(H.validate(c203)).filter(p => p.sev === 'err'), []);
  const p203 = H.parse(c203);
  assert.deepStrictEqual(p203.resultProblems.filter(p => p.sev === 'err'), [], 'F3: inline Cycle 203 Q206=AUTO Q208=FMAX parses cleanly');
  const plunges203 = Array.from(p203.sub).filter(s => !s.rapid && s.to.z < s.from.z);
  assert.ok(plunges203.length >= 2 && plunges203.every(s => s.feed === 360), 'F3: inline Cycle 203 Q206=AUTO uses TOOL CALL feed 360');
}

// ── F4: Cycle 208 enforces ANGLE for full-radius (R2 >= R) tools when Q370 > 0 ──
{
  const p208 = [
    'BEGIN PGM P208 MM',
    'BLK FORM 0.1 Z X-30 Y-30 Z+0',
    'BLK FORM 0.2 X+30 Y+30 Z+20',
    'TOOL CALL 2 Z S5000 F500',
    'M3',
    'CYCL DEF 208 ;Bore Milling',
    '  Q200=+2',
    '  Q201=-10',
    '  Q206=+300',
    '  Q334=+5',
    '  Q203=+20',
    '  Q204=+50',
    '  Q335=+16',
    '  Q342=+0',
    '  Q351=+1',
    '  Q370=+1',
    'L X+0 Y+0 FMAX M99',
    'M30',
    'END PGM P208 MM'
  ].join('\n');
  const r208 = runSim(p208, c => { c.toolLibrary[1].ANGLE = 5; c.toolLibrary[1].LCUTS = 20; });
  assert.deepStrictEqual(r208.parseProblems.filter(p => p.sev === 'err'), []);
  let maxRampDeg = 0;
  for(const s of r208.c.sub){
    if(!s.rapid && s.to.z < s.from.z - 1e-6){
      const xy = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
      const dz = s.from.z - s.to.z;
      const deg = xy > 1e-9 ? Math.atan2(dz, xy) * 180 / Math.PI : 90;
      if(deg > maxRampDeg) maxRampDeg = deg;
    }
  }
  assert.ok(maxRampDeg > 0 && maxRampDeg <= 5.05,
    'F4: Cycle 208 with ball-nose R2=R and ANGLE=5 deg must cap helix ramp angle <= 5 deg, got ' + maxRampDeg.toFixed(2));
}

// ── F5 & F6: Guided editor feed AUTO/FAUTO + analyzeProgramRows Q... AUTO and QS rows ──
{
  const edCtx = {
    console,
    window: {},
    document: {getElementById(){ return null; }, addEventListener(){}},
    localStorage: {getItem(){ return null; }}
  };
  vm.createContext(edCtx);
  vm.runInContext(fs.readFileSync(path.join(root, 'core', 'editor-core.js'), 'utf8'), edCtx);

  assert.strictEqual(edCtx.sanitizeVal('auto', 'feed'), 'AUTO', 'F5: sanitizeVal preserves AUTO');
  assert.strictEqual(edCtx.sanitizeVal('fauto', 'feed'), 'FAUTO', 'F5: sanitizeVal preserves FAUTO');
  assert.strictEqual(edCtx.tokenFor({type:'feed', val:'AUTO'}), 'FAUTO', 'F5: tokenFor(AUTO) -> FAUTO');
  assert.strictEqual(edCtx.tokenFor({type:'feed', val:'FAUTO'}), 'FAUTO', 'F5: tokenFor(FAUTO) -> FAUTO (no double F)');
  assert.strictEqual(edCtx.tokenFor({type:'feed', val:'MAX'}), 'FMAX', 'F5: tokenFor(MAX) -> FMAX');
  assert.strictEqual(edCtx.tokenFor({type:'feed', val:'500'}), 'F500', 'F5: tokenFor(500) -> F500');

  const autoModel = edCtx.analyzeProgramRows([
    'BEGIN PGM T MM',
    'CYCL DEF 200',
    '  Q200=+2',
    '  Q206 AUTO',
    '  Q201=-10',
    'L X+0 Y+0 FMAX M99',
    'END PGM T MM'
  ]);
  assert.deepStrictEqual(Array.from(edCtx.computeBlockNumbers([
    'BEGIN PGM T MM',
    'CYCL DEF 200',
    '  Q200=+2',
    '  Q206 AUTO',
    '  Q201=-10',
    'L X+0 Y+0 FMAX M99',
    'END PGM T MM'
  ])), [0, 1, null, null, null, 2, 3], 'F6: Q206 AUTO stays a continuation row of CYCL DEF');
  assert.strictEqual(autoModel.blocks[1].end, 4);

  assert.deepStrictEqual(Array.from(edCtx.computeBlockNumbers([
    'BEGIN PGM T MM',
    'CYCL DEF 25 CONTOUR TRAIN',
    '  Q1=-10',
    '  QS18="ROUGH"',
    '  Q446=+0.01',
    'END PGM T MM'
  ])), [0, 1, null, null, null, 2], 'F6: QS18="ROUGH" stays a continuation row of CYCL DEF 25');
}

// ── F7: adaptCycleRows warning wording & top-level Q18 assignment behind 8-param Cycle 25 ──
{
  const cTilde = H.program([
    'TOOL CALL 4 Z S2000 F200',
    'M3',
    'CYCL DEF 200 DRILLING ~',
    '  Q200=+2 ~',
    '  Q201=-10 ~',
    '  Q206=+150 ~',
    '  Q202=+10 ~',
    '  Q210=+0 ~',
    '  Q203=+20 ~',
    '  Q204=+50 ~',
    '  Q211=+0',
    '  Q395=+1',
    'L X+0 Y+0 FMAX M99',
    'M30'
  ].join('\n'));
  const vTilde = Array.from(H.validate(cTilde));
  assert.ok(!vTilde.some(p => /is given again/.test(p.msg)),
    'F7a: unseen optional Q395 behind a non-tilde row must not be reported as given again');
  assert.ok(vTilde.some(p => /Q395 follows a row without "~"/.test(p.msg)),
    'F7a: warning accurately explains why Q395 was read behind CYCL DEF 200');
  const pTilde = H.parse(cTilde);
  const minZ = Math.min(...Array.from(pTilde.sub).map(s => s.to.z));
  assert.ok(minZ < 8.1, 'F7a: Q395=+1 still applies to the drilling call');

  const c25 = H.program([
    'TOOL CALL 1 Z S5000 F500',
    'M3',
    'CYCL DEF 14.0 CONTOUR',
    'CYCL DEF 14.1 CONTOUR LABEL1',
    'CYCL DEF 25 CONTOUR TRAIN',
    '  Q1=-5',
    '  Q3=+0',
    '  Q5=+20',
    '  Q7=+50',
    '  Q10=-5',
    '  Q11=+150',
    '  Q12=+500',
    '  Q15=+1',
    'Q18 = +28',
    'CYCL CALL',
    'M30',
    'LBL 1',
    'L X-20 Y-20 RL',
    'L X+20 Y-20',
    'L X+20 Y+20',
    'L X-20 Y+20',
    'L X-20 Y-20',
    'LBL 0'
  ].join('\n'));
  assert.deepStrictEqual(Array.from(H.validate(c25)).filter(p => p.sev === 'err'), []);
  const p25 = H.parse(c25);
  assert.deepStrictEqual(p25.resultProblems.filter(p => p.sev === 'err'), []);
  const lastSnap = p25.qSnapshots[p25.sub[p25.sub.length - 1].qSnapId] || {};
  assert.strictEqual(lastSnap['18'], 28, 'F7b: top-level Q18 = +28 behind completed Cycle 25 remains visible in Q-Watch');
}

console.log('audit-fixes-v1017.test.js: OK');
