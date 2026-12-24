/* upright-plane-dialog.test.js — N-33: the guided CC and C dialogs know Z. Opening
 * a block rewrites its row, so a field that is missing in the dialog deleted
 * the Z of arcs in the planes X/Z and Y/Z without a word.
 *
 *   node tests/upright-plane-dialog.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

function editor(){
  const el = () => ({style:{}, classList:{add(){}, remove(){}, toggle(){}}, setAttribute(){}, innerHTML:'', value:'', focus(){}, select(){}, tagName:'DIV'});
  const panel = el();
  const codeEl = {value:'', selectionStart:0, selectionEnd:0, scrollTop:0, focus(){}, setSelectionRange(a, b){ this.selectionStart = a; this.selectionEnd = b; }};
  const c = {console, codeEl, navigator:{userAgent:'desktop'}, location:{search:''}, requestAnimationFrame(){},
    document:{activeElement:null, addEventListener(){}, getElementById:(id) => (id === 'ctxPanel' ? panel : null), querySelector:() => null},
    lineNums:{scrollTop:0, querySelectorAll:() => []}, lastSel:{start:0, end:0}, FM:{active:false}, BLK:{active:false},
    problemsData:[], fixedProblems:{}, _undoStack:[], _redoStack:[], _undoMax:50, _selectedLine:0, dirty:false, getToolByNum:() => null, toolEsc:String};
  c.window = c;
  vm.createContext(c);
  for(const f of ['core/import-compat.js', 'core/editor-core.js', 'core/field-editing.js']) vm.runInContext(read(f), c, {filename:f});
  Object.assign(c, {updateLineNums(){}, runValidation(){}, renderIdlePanel(){}, closeQPopup(){}, updateHighlightOverlay(){}, _liveEditClear(){}});
  const app = read('web/app.js'), at = app.indexOf('var BUILDERS = {');
  vm.runInContext(app.slice(at, app.indexOf('\n};', at) + 3), c);
  return c;
}

// Opens the dialog on a row of the program and returns [row after opening, field names].
function open(c, program, row, column){
  c.codeEl.value = program;
  const start = program.split('\n').slice(0, row).join('\n').length + (row ? 1 : 0);
  c.codeEl.setSelectionRange(start + (column || 1), start + (column || 1));
  const info = c.getCaretLine();
  assert.ok(info, 'guided dialog for ' + program.split('\n')[row]);
  c.enterFieldModeOnLine(info);
  return {line:() => c.codeEl.value.split('\n')[row], fields:c.FM.fields.map((f) => f.p), current:c.FM.fields[c.FM.idx].p};
}

const c = editor();

// Opening a block never changes what it programs.
for(const [head, row] of [
  ['CC X+0 Y+0', 'CC X-28.4 Z-0.4'], ['CC X+0 Y+0', 'CC Y+5 IZ+4'], ['CC X+0 Y+0', 'CC Z+3'], ['CC X+0 Y+0', 'CC X+1 Y+2'],
  ['CC X-28.4 Z-0.4', 'C X+10 Z-5 DR+ F200'], ['CC Y+0 Z+0', 'C IY+10 IZ-5 DR- F200 RR M8'],
  ['CC X+0 Z+0', 'C X+10 DR+'], ['CC X+0 Y+0', 'C X+10 Y+5 LIN_Z-3 DR+ F200'],
  // Faulty for the check, still not for the dialog to delete.
  ['CC X+0 Y+0', 'C X+10 Z-5 DR+'], ['CC X+0 Z+0', 'C X+10 Z+5 LIN_Z-3 DR+'],
  ['CC X+0 Z+0', 'CP IPA-90 DR-'], ['CC X+0 Z+0', 'LP PR+5 PA+0 F200']
]) assert.strictEqual(open(c, head + '\n' + row, 1).line(), row, 'opened after ' + head);

// The same for the other guided blocks: CP without an angle is a full circle, and
// LP takes a radius compensation.
for(const [row, after] of [
  ['CP DR+'], ['CP IPA+30 DR- F200'], ['LP PR+20 PA+0 RR FMAX M3'], ['LP PR+Q2 PA+Q7 R0 FQ12'],
  ['CALL LBL Q30'], ['CALL LBL 1 REPQ15', 'CALL LBL 1 REP Q15'], ['CALL LBL 2 REP5', 'CALL LBL 2 REP 5'],
  ['TOOL CALL 4 Z'], ['TOOL CALL 5 Z SQ6 FQ7 DL-Q9'], ['TOOL CALL 5 Z S3000 DL-0.2 DR+0.1'], ['L XQ5 F9999', 'L X+Q5 FMAX']
]) assert.strictEqual(open(c, row, 0).line(), after || row);
// A word without a field: edited as text, never deleted.
for(const row of ['L A0 C0 FMAX', 'CP IPA+90 IC+90 DR+', 'L X+5 F AUTO', 'CT Z-6 X+10', 'L X+1 Y+2 RX', 'CP IPA+30 DR- RL']){
  c.codeEl.value = row;
  c.codeEl.setSelectionRange(1, 1);
  assert.strictEqual(c.getCaretLine(), null, row);
  assert.strictEqual(c.codeEl.value, row);
}
assert.strictEqual(c.FM.active, true, 'the check leaves the open dialog alone');

// C shows the end point of the plane that the last CC chose.
const names = (program) => open(c, program, program.split('\n').length - 1).fields.join(' ').replace(/ DR.*/, '');
assert.strictEqual(names('CC X+0 Y+0\nC DR+'), 'X Y LIN_Z');
assert.strictEqual(names('C DR+'), 'X Y LIN_Z', 'no CC yet');
assert.strictEqual(names('CC X+0 Z+0\nL X+5\nC DR+'), 'X Y Z');
assert.strictEqual(names('12 CC IY+0 IZ+0 ; pole\nC DR+'), 'X Y Z', 'block number, I and comment');
assert.strictEqual(names('CC Y+0 Z+0\nCC Z+5\nC DR+'), 'X Y Z', 'one axis alone keeps the plane');
assert.strictEqual(names('CC X+0 Z+0\nCC X+0 Y+0\nC DR+'), 'X Y LIN_Z', 'back to X/Y');
assert.strictEqual(names('CC X+0 Z+0\nCC\nC DR+'), 'X Y LIN_Z', 'CC without axes is in X/Y');
assert.strictEqual(names('CC X+0 Y+0 ; Z+0\nC DR+'), 'X Y LIN_Z', 'a comment is no axis');
assert.strictEqual(names('CC XQ1 ZQ2\nC DR+'), 'X Y Z', 'Q parameters');

// A click on Z opens Z, and I works there.
let o = open(c, 'CC X-28.4 Z-0.4', 0, 12);
assert.strictEqual(o.current, 'Z');
c.toggleIncrementalToken();
assert.strictEqual(o.line(), 'CC X-28.4 IZ-0.4');
c.setFieldVal('-2');
assert.strictEqual(o.line(), 'CC X-28.4 IZ-2');
o = open(c, 'CC X+0 Z+0\nC X+10 Z-5 DR+', 1, 9);
assert.strictEqual(o.current, 'Z');
c.toggleIncrementalToken();
assert.strictEqual(o.line(), 'C X+10 IZ-5 DR+');
assert.strictEqual(c.fieldAllowsIncremental('CR', {type:'coord', p:'Z'}), false, 'CR has no Z');

// A new CC starts without Z; a new C asks for Z below an upright CC.
for(const [program, label, fields, text] of [
  ['BEGIN PGM A MM\nCC X+0 Z+0', 'C', 'X Y Z DR F  M M', 'C DR+'], ['BEGIN PGM A MM\nCC X+0 Y+0', 'C', 'X Y LIN_Z DR F  M M', 'C DR+'],
  ['BEGIN PGM A MM\nL X+0', 'CC', 'X Y Z', 'CC']
]){
  c.codeEl.value = program + '\nEND PGM A MM';
  c.lastSel = {start:program.length, end:program.length};
  c.enterFieldMode(label);
  assert.strictEqual(c.FM.fields.map((f) => f.p).join(' '), fields);
  assert.strictEqual(c.codeEl.value, program + '\n' + text + '\nEND PGM A MM');
}

console.log('upright-plane-dialog.test.js: Z in the CC and C dialogs verified');
