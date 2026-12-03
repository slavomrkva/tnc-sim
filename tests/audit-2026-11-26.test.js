// Regressions for the confirmed findings of the audit of 2026-11-26 (H2, M2,
// M4, M5, L2, L3) and the opt-in 3D edge lines of GitHub #50.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const appSource = read('web/app.js');

// H2: the Q popup edits one plain value and never part of an expression.
function qPopupContext(program) {
  const input = { value: '', style: {}, addEventListener() {}, focus() {}, select() {}, setSelectionRange() {} };
  const panel = {
    _html: '',
    set innerHTML(html) {
      this._html = html;
      const m = /id="qPanelInput"[^>]*value="([^"]*)"/.exec(html);
      if (m) input.value = m[1].replace(/&amp;/g, '&');
    },
    get innerHTML() { return this._html; }
  };
  const ctx = {
    console,
    codeEl: { value: program },
    FM: { active: false },
    exitFieldMode() {},
    _qPopupLine: -1,
    Q_FAUTO_PARAMS: ['Q206', 'Q207', 'Q208'],
    toolEsc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    document: { getElementById: id => (id === 'ctxPanel' ? panel : id === 'qPanelInput' ? input : null) },
    _focusEditorControl() {},
    renderIdlePanel() {},
    _undoStack: [],
    updateLineNums() {},
    runValidation() {},
    dirty: false
  };
  vm.createContext(ctx);
  vm.runInContext(read('core/editor-core.js'), ctx);
  vm.runInContext(read('core/qparam-panel.js'), ctx);
  // editor-core defines these with DOM work; the test only needs the text.
  for (const fn of ['_undoPush', 'syncEditorSelection', 'updateLineNums', 'runValidation', 'renderIdlePanel']) ctx[fn] = () => {};
  return { ctx, input };
}

function editQ(program, lineIdx, typed) {
  const { ctx, input } = qPopupContext(program);
  const opened = vm.runInContext(`openQPopup(${lineIdx})`, ctx);
  if (!opened) return { opened, shown: null, code: ctx.codeEl.value };
  const shown = input.value;
  input.value = typed;
  vm.runInContext('qPanelConfirm()', ctx);
  return { opened, shown, code: ctx.codeEl.value };
}

{
  const expr = 'Q1 = Q1+0,5774 ; tan(30deg) Z step';
  const r = editQ(expr, 0, '5');
  assert.strictEqual(r.opened, false, 'a Q expression opens no value popup');
  assert.strictEqual(r.code, expr, 'a Q expression stays unchanged');

  const comma = '  Q202=+11,5 ;Plunging depth [mm]';
  const c = editQ(comma, 0, '6');
  assert.strictEqual(c.shown, '+11,5', 'the popup shows the whole decimal-comma value');
  assert.strictEqual(c.code, '  Q202=+6 ;Plunging depth [mm]', 'the new value replaces the whole old value');

  assert.strictEqual(editQ('Q1=+10 ; Z start depth', 0, '-2.5').code, 'Q1=-2.5 ; Z start depth', 'plain value');
  assert.strictEqual(editQ('Q1 = -Q2', 0, 'Q7').code, 'Q1=+Q7', 'Q reference value');
  assert.strictEqual(editQ(' Q206=+150 ;FEED', 0, 'FAUTO').code, ' Q206 FAUTO ;FEED', 'FAUTO value');
  assert.strictEqual(editQ('Q207=FAUTO', 0, '200').code, 'Q207=+200', 'FAUTO back to a number');
  assert.strictEqual(editQ('Q1 = SIN(30)', 0, '1').opened, false, 'a function call opens no value popup');
  assert.strictEqual(editQ('Q1 = 5 * 2', 0, '1').opened, false, 'an expression with spaces opens no value popup');
}

assert.match(appSource, /if\(openQPopup\(lineIdx\)\) return;\s*codeEl\.readOnly = false;/,
  'a Q expression tap falls back to editing in the text');
assert.match(appSource, /var allowed = target==='num' \? \/\[0-9\]\/ : \/\[0-9Qq\.,\+\\-\*\\\/\(\)\]\/;/,
  'desktop Q value typing accepts q and a decimal comma');
assert.match(appSource, /e\.key==='q' \? 'Q' : e\.key===',' \? '\.' : e\.key/, 'desktop typing normalizes q and comma');
assert.match(appSource, /qch==='q'\?'Q':qch===','\?'\.':qch/, 'mobile typing normalizes q and comma');

// M4: the Help reference lists every entry the touch Help button can reach.
{
  const asked = [];
  const body = { innerHTML: '' };
  const ctx = {
    exitFieldMode() {}, closeCtxPanel() {},
    HELP_MAP: new Proxy({}, { get(_, k) { asked.push(k); return { title: k, desc: '' }; } }),
    document: { getElementById: id => (id === 'helpBody' ? body : { classList: { add() {} } }) }
  };
  vm.createContext(ctx);
  vm.runInContext(read('core/help-popups.js'), ctx);
  vm.runInContext('openHelp()', ctx);
  for (const k of ['q-high', 'CT', 'APPR/DEP', 'APPR LT', 'APPR LN', 'APPR CT', 'APPR LCT',
    'DEP LT', 'DEP LN', 'DEP CT', 'DEP LCT']) {
    assert.ok(asked.includes(k), `Help lists ${k}`);
    assert.ok(new RegExp(`^\\s*'${k.replace('/', '\\/')}':\\s*\\{title:`, 'm').test(appSource), `HELP_MAP has ${k}`);
  }
}

// M5: the 3D tool legend is cleared on Reset and shown only with content.
assert.match(read('core/sim-controls.js'), /_leg\.innerHTML='';\s*_leg\.style\.display='none';/, 'Reset clears the legend');
assert.match(read('core/view2d.js'), /_leg\.style\.display = \(v==='3d' && _leg\.innerHTML\) \? 'block' : 'none';/,
  'switching to 3D shows only a filled legend');

// L3: a second finger cancels a pending measure tap.
assert.match(read('core/measure-tool.js'), /if\(e\.touches\.length===1\) _touchStart=\{[^}]*\};\s*else _touchStart=null;/,
  'pinch does not add a measure point');

// M2: no debug screenshots or build scripts among the published assets.
assert.ok(!fs.existsSync(path.join(root, 'l04-card.png')) && !fs.existsSync(path.join(root, 'l04-slides.png')),
  'L04 debug screenshots are gone');
assert.match(read('.assetsignore'), /^scripts\/\r?$/m, 'scripts/ is not published');

// L2: lesson count, security.txt, privacy link.
assert.match(read('index.html'), /"15 interactive programming lessons"/, 'JSON-LD names 15 lessons');
{
  const sec = read('.well-known/security.txt');
  assert.match(sec, /^Contact: mailto:info@tncsim\.org\r?$/m, 'private security contact');
  const exp = /^Expires: (\S+)\r?$/m.exec(sec);
  assert.ok(exp && Date.parse(exp[1]) > Date.parse('2026-11-26'), 'security.txt has a future Expires (RFC 9116)');
}
assert.match(read('sitemap.xml'), /<loc>https:\/\/tncsim\.org\/privacy\.html<\/loc>/, 'privacy policy in the sitemap');
for (const rel of ['core/theme-toast.js', 'web/i18n-about-de.js']) {
  const src = read(rel);
  assert.match(src, /<a href="\/privacy\.html" target="_blank" rel="noopener"/, `${rel}: About links the privacy policy`);
  for (const a of src.match(/<a [^>]*target="_blank"[^>]*>/g)) {
    assert.match(a, /rel="noopener/, `${rel}: external About link has rel=noopener`);
  }
}

// GitHub #50: edge lines are off until Settings → 3D edges turns them on.
{
  const src = read('core/render3d.js');
  assert.match(src, /var EDGES3D = \{ on:false,/, 'edge lines default off');
  assert.match(src, /localStorage\.getItem\('tncSimEdges3d'\) === 'on'/, 'only a stored "on" enables them');
}

console.log('audit 2026-11-26 regressions passed');
