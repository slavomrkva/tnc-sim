/* web-audit-6b2.test.js — audit step 6b-2: privacy page, published files and
 * small interface fixes that need no browser.
 *
 *   node tests/web-audit-6b2.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const pass = (m) => console.log('✓ ' + m);

// S-2: the privacy page describes share links and what is stored locally.
{
  const page = read('privacy.html').replace(/\s+/g, ' ');
  assert.match(page, /<h2>Share links<\/h2>.*#p=.*do not send to a server/, 'share link');
  assert.match(page, /session storage/, 'undecided link in the tab');
  assert.match(page, /creating or opening a share link/, 'the two share events');
  assert.match(page, /your current NC program and its file name \(saved automatically/, 'autosave');
  pass('S-2: privacy page covers share links, share events and autosave');
}

// A0-6: internal notes and foreign programs are never uploaded.
{
  const lines = read('.assetsignore').split('\n');
  for(const entry of ['/.handoff/', '/HANDOFF.md']) assert.ok(lines.includes(entry), entry + ' is not published');
  pass('A0-6: .handoff and HANDOFF.md are not published');
}

// N-27: a long cycle name must not push Insert and the close button off a phone.
{
  assert.match(read('core/cycle-picker.js'), /id="cyclePicker" style="flex:1;min-width:0;/);
  pass('N-27: the cycle list may shrink');
}

// N-28: Undo of a loaded program brings the file name back; the desktop has no
// empty strip under the editor.
{
  const src = read('core/editor-core.js');
  const take = (name) => src.match(new RegExp('function ' + name + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}'))[0];
  const c = {codeEl:{value:'MINE 1', selectionStart:0}, _undoStack:[], _redoStack:[], _undoMax:50, _undoLastVal:null,
    _docName:'mine.H', _currentDemoIdx:-1, _breakpoints:new Set(), dirty:false, document:{getElementById:() => null},
    DEMO_PROGRAMS:[{name:'Demo 0', code:'DEMO 0'}], syncEditorSelection(){}, updateLineNums(){}, runValidation(){}, renderIdlePanel(){}};
  vm.createContext(c);
  vm.runInContext(['_undoDocState', '_undoPush', '_undoMove', 'editorUndo', 'editorRedo', '_setDocName',
    'normalizeLoadedProgramText', 'loadProgramText', 'loadDemo'].map(take).join('\n'), c);
  const edit = (text) => { c._undoPush(); c.codeEl.value = text; };
  const state = () => [c.codeEl.value, c._docName, c._currentDemoIdx];
  edit('MINE 2');
  c.loadProgramText('SHARED 1', 'shared.H');
  edit('SHARED 2');
  c.loadDemo(0);
  assert.deepStrictEqual(state(), ['DEMO 0', 'Demo 0', 0]);
  c.editorUndo(); assert.deepStrictEqual(state(), ['SHARED 2', 'shared.H', -1]);
  c.editorUndo(); assert.deepStrictEqual(state(), ['SHARED 1', 'shared.H', -1]);
  c.editorUndo(); assert.deepStrictEqual(state(), ['MINE 2', 'mine.H', -1], 'own program and its own name');
  c.editorUndo(); assert.deepStrictEqual(state(), ['MINE 1', 'mine.H', -1]);
  for(let i = 0; i < 4; i++) c.editorRedo();
  assert.deepStrictEqual(state(), ['DEMO 0', 'Demo 0', 0], 'Redo names the program again');
  // A name given by Export stays when only an edit is undone.
  edit('DEMO 1'); c._setDocName('export.H'); c.editorUndo();
  assert.deepStrictEqual(state(), ['DEMO 0', 'export.H', 0]);
  // The snapshot before a load may already be on the stack.
  c._undoPush(); c.loadProgramText('X', 'x.H'); c.editorUndo();
  assert.deepStrictEqual(state(), ['DEMO 0', 'export.H', 0]);
  for(const f of ['index.html', 'web/styles.css']) assert.ok(!read(f).includes('editScrollRail'), f + ': no strip under the editor');
  pass('N-28: Undo and Redo restore the file name, no empty strip');
}

// A0-2: the first free tool number, without a ceiling.
// A0-3: the table DR widens milling tools only, in the 2D view as in the cut.
{
  const {context} = require('./_simulation-harness.js');
  const c = context('');
  c.toolLibrary = [];
  for(let n = 1; n <= 1000; n++) if(n !== 7) c.toolLibrary.push({T:n});
  assert.strictEqual(c.nextFreeToolNumber(), 7);
  c.toolLibrary.push({T:7});
  assert.strictEqual(c.nextFreeToolNumber(), 1001);
  vm.runInContext(read('core/view2d.js').match(/function _v2dEffectiveRadius\([^)]*\)\{[\s\S]*?\n\}/)[0], c);
  c.toolLibrary = [{T:1, TYPE:'MILL', R:5, DR:0.5}, {T:2, TYPE:'DRILL', R:3, DR:0.5, T_ANGLE:118}];
  assert.strictEqual(c._v2dEffectiveRadius({toolNum:1}), 5.5);
  assert.strictEqual(c._v2dEffectiveRadius({toolNum:1, drPgm:0.2}), 5.7);
  assert.strictEqual(c._v2dEffectiveRadius({toolNum:2}), 3, 'a drill keeps its radius');
  pass('A0-2, A0-3: free tool number and 2D radius of a drill');
}

// A0-5: Section, Measure and BLKFORM show that they are on, also in the light theme.
{
  const css = read('web/styles.css');
  for(const id of ['measureBtn', 'sectionBtn', 'stockToggle']){
    const on = css.indexOf('html[data-theme="light"] #' + id + '[aria-pressed="true"]');
    assert.ok(on > css.lastIndexOf('html[data-theme="light"].ui-shell #' + id + ','), id + ': rule after the light button colours');
    assert.ok(read('index.html').includes('id="' + id + '"'));
  }
  assert.match(read('core/measure-tool.js'), /btn\.setAttribute\('aria-pressed', String\(measureMode\)\)/);
  assert.match(read('core/render3d.js'), /btn\.setAttribute\('aria-pressed', String\(SECTION\.on\)\)/);
  pass('A0-5: switched-on 3D tools are visible in the light theme');
}

// N-25: German Undo/Redo are arrows on a phone, so that the demo list keeps its room.
{
  const css = read('web/styles.css');
  assert.match(css, /\n\.undo-icon\{display:none;\}/);
  assert.match(css, /html\[lang="de"\] \.undo-icon\{display:inline/);
  assert.match(read('web/panels.js'), /_undoLabel\(_panelT\('Undo'\)[\s\S]*_undoLabel\(_panelT\('Redo'\)/);
  pass('N-25: German editor bar fits a phone');
}

console.log('\nweb-audit-6b2.test.js: all checks passed');
