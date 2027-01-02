const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const learnSource = read('core/learn-tutorial.js');
const appSource = read('web/app.js');
const demoSource = read('core/demo-programs.js');
const lessonsDeSource = read('web/i18n-lessons-de.js');
const context = {
  console, Math, JSON, RegExp, Date, parseFloat, parseInt, isFinite,
  TOOL_R: 5, DEFAULT_FEED: 500, lastDefinedFeed: 500,
  currentToolNum: 1, _WORKPIECE_TOP_Z: 0,
  pFloat: value => parseFloat(String(value).replace(',', '.')),
  getToolByNum: number => ({
    T:number, R:number === 4 ? 3.4 : (number === 5 ? 0.001 : (number === 7 ? 4 : 5)),
    L:100, DR:0, DL:0, TYPE:number === 1 ? 'MILL' : (number === 5 ? 'COUNTERSINK' : 'DRILL')
  }),
  inferToolType: tool => tool.TYPE || 'MILL',
  _synHighlightLine: line => line,
  document: {getElementById: () => null}
};
context.window = context;
vm.createContext(context);
vm.runInContext(read('core/data-tables.js'), context, {filename:'data-tables.js'});
vm.runInContext(read('core/parser-engine.js'), context, {filename:'parser-engine.js'});
vm.runInContext(learnSource, context, {filename:'learn-tutorial.js'});

function solutionFor(task){
  if(task.solRepl) return task.starter.replace(task.solRepl[0], task.solRepl[1]);
  if(task.sol !== undefined) return task.starter.replace('\n\n', '\n' + task.sol + '\n');
  return null;
}

assert.ok(!context.LESSONS.some(lesson => lesson.intro || lesson.id === 'L00'),
  'the Start here intro lesson is removed; the list opens with lesson 1');
assert.ok(!fs.existsSync(path.join(root, 'core', 'learn-coach.js')), 'the spotlight tour is removed');
assert.doesNotMatch(learnSource + read('index.html') + read('service-worker.js'), /learnCoach|learn-coach/,
  'nothing loads or starts the removed spotlight tour');

const svgOpenings = learnSource.match(/return '<svg class="learn-svg"[^\r\n]*/g) || [];
assert.strictEqual(svgOpenings.length, 30, 'all Learn diagram factories are covered by the accessibility check');
for(const opening of svgOpenings){
  assert.match(opening, /aria-label="[^"]{20,}"/,
    `Learn diagram needs a meaningful source-level aria-label: ${opening}`);
}
const toolCallSvg = context.learnSvgToolCall();
for(const token of ['TOOL CALL', '>2<', '>Z<', 'S4000', 'F400', 'DL+0.2', 'DR-0.1',
  'tool number', 'spindle axis', 'spindle speed', 'feed rate', 'delta length', 'delta radius'])
  assert.ok(toolCallSvg.includes(token), `Lesson 2 TOOL CALL diagram labels ${token}`);
const l02 = context.LESSONS.find(lesson => lesson.id === 'L02');
assert.match(l02.card.syntax[0].figure(), /TOOL CALL 2 Z S4000/,
  'Lesson 2 card shows the annotated TOOL CALL block');
assert.match(lessonsDeSource, /learnFigFrom\(learnSvgToolCall\(\)\)/,
  'German Lesson 2 card uses the same annotated TOOL CALL figure');
const profileSvg = context.learnSvgPartProfile();
assert.match(profileSvg, /<circle cx="70" cy="250"[^>]*>[\s\S]*?<text x="62" y="263"[^>]*text-anchor="end"[^>]*>datum 0,0</,
  'Lesson 15 datum label sits below and to the left of its reference point without extending past the SVG edge');
const tappingSvg = context.learnSvgThreadCycle();
assert.match(tappingSvg, /Q256[\s\S]*0\.5 x pitch back/,
  'Cycle 209 diagram explains that Q256 is a factor of pitch');
assert.match(appSource, /Q256 × Q239/,
  'English Q256 help explains the pitch-factor calculation');
assert.match(appSource, /Rückzug = Q256 × Q239/,
  'German Q256 help explains the same pitch-factor calculation');
assert.doesNotMatch(appSource, /Q256[^]*?Chip break retract distance \(mm\)/,
  'Cycle 209 guided input must not describe Q256 as millimetres');
assert.doesNotMatch(demoSource, /Q256[^\r\n]*\[mm\]/,
  'English demo code must not label Q256 with millimetre units');
assert.match(lessonsDeSource, /Rückzugsfaktor Q256 = \+0\.5 × Steigung/,
  'German lesson grading uses the corrected Q256 factor wording');
assert.match(learnSource, /function _learnEndEditorInput[^]*?window\._endAllEditorInput/,
  'Learn transitions use the complete desktop editor cleanup');

for(const lesson of context.LESSONS){
  for(let i=0; i<lesson.tasks.length; i++){
    const task = lesson.tasks[i];
    const solution = solutionFor(task);
    if(!solution || !task.checks) continue;

    const solved = context.learnEvalChecks(solution, task);
    assert.ok(solved.every(result => result.ok),
      `${lesson.id}.${i+1} official solution failed: ${solved.filter(r => !r.ok).map(r => r.label).join(', ')}`);

    const starter = context.learnEvalChecks(task.starter, task);
    assert.ok(!starter.every(result => result.ok), `${lesson.id}.${i+1} starter already passes`);

    if(!task.checks.some(check => check.t === 'has_comment')){
      const answer = task.solRepl ? task.solRepl[1] : task.sol;
      const comments = String(answer).split('\n').map(line => '; ' + line).join('\n');
      const cheated = task.starter.replace(/\nEND PGM/i, '\n' + comments + '\nEND PGM');
      const results = context.learnEvalChecks(cheated, task);
      assert.ok(!results.every(result => result.ok), `${lesson.id}.${i+1} accepts answer only in comments`);
    }
  }
}

function validationErrors(code){
  return context.validateProgram(code, false).filter(problem => problem.sev === 'err');
}

const compensationLesson = context.LESSONS.find(lesson => lesson.id === 'L07');
const compensationSolved = context._learnSolvedCode(compensationLesson, 0);
assert.match(compensationSolved, /L Z\+50 R0 FMAX/,
  'Lesson 7 task 1 cancels radius compensation before the rapid retract');
assert.strictEqual(validationErrors(compensationSolved).length, 0,
  'Lesson 7 task 1 password solution passes the full Run validator: '
  + validationErrors(compensationSolved).map(problem => problem.msg).join(', '));

const tappingLesson = context.LESSONS.find(lesson => lesson.id === 'L21');
const tappingParameters = ['Q200','Q201','Q239','Q203','Q204','Q257','Q256','Q336','Q403'];
for(let i=0; i<tappingLesson.tasks.length; i++){
  const solvedCode = context._learnSolvedCode(tappingLesson, i);
  const tappingStart = solvedCode.indexOf('CYCL DEF 209');
  assert.ok(tappingStart >= 0, `L21.${i+1} contains Cycle 209`);
  const tappingBlock = solvedCode.slice(tappingStart, solvedCode.indexOf('\nM5', tappingStart));
  assert.doesNotMatch(tappingBlock.split('\n')[0], /\bQ\d+/,
    `L21.${i+1} keeps Q parameters off the CYCL DEF header`);
  let previous = -1;
  for(const parameter of tappingParameters){
    const at = tappingBlock.indexOf('\n  ' + parameter + '=');
    assert.ok(at > previous, `L21.${i+1} serializes ${parameter} in editor order`);
    previous = at;
  }
  const errors = validationErrors(solvedCode);
  assert.strictEqual(errors.length, 0,
    `L21.${i+1} password solution passes the full Run validator: ${errors.map(problem => problem.msg).join(', ')}`);
}

const cycle209Builder = appSource.slice(
  appSource.indexOf("'CYCL DEF 209':"),
  appSource.indexOf("'CYCL DEF 200':", appSource.indexOf("'CYCL DEF 209':"))
);
assert.match(cycle209Builder, /\{p:'Q403'/,
  'Cycle 209 guided fields include the documented Q403 retraction factor');

const chamfer = context.LESSONS.find(lesson => lesson.id === 'L22');
for(const [taskIndex, wrong, correct] of [[0, 'Q201=+4', 'Q201=-4'], [1, 'Q201=+1', 'Q201=-1']]){
  const task = chamfer.tasks[taskIndex];
  const wrongCode = solutionFor(task).replace(new RegExp(correct.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'), wrong);
  const results = context.learnEvalChecks(wrongCode, task);
  assert.ok(!results.every(result => result.ok), `L22.${taskIndex+1} accepted the wrong Q201 sign`);
}

// C71: TOOL CALL stops the spindle, so a lesson program must switch it on again
// before the next tool feeds into the part ("Run in 3D" reports a collision).
for(const lesson of context.LESSONS){
  for(let i=0; i<lesson.tasks.length; i++){
    const solved = context._learnSolvedCode(lesson, i);
    const stopped = solved && context.parseProgram(solved).sub
      .filter(move => !move.rapid && !move.isMseg && !move.spindleOn);
    assert.ok(!stopped || !stopped.length,
      `${lesson.id}.${i+1} official solution feeds with a stopped spindle`);
  }
}
for(const taskIndex of [0, 1]){
  const task = chamfer.tasks[taskIndex];
  const noSpindle = solutionFor(task).replace(/(TOOL CALL 5[^\n]*)\nM3\nM8/, '$1');
  const failed = context.learnEvalChecks(noSpindle, task).filter(result => !result.ok);
  assert.strictEqual(failed.length, 1, `L22.${taskIndex+1} asks for M3 after TOOL CALL 5`);
}

console.log('Learn tutorial checks passed');
