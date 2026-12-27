/* share-link-m10.test.js — M10: program and its tools in the address fragment.
 * Encoding/decoding (diacritics, long program, with and without compression),
 * damaged and too large links, tool merge, escaping, analytics without
 * content, removal of the fragment and the Learn hand-off.
 *
 *   node tests/share-link-m10.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const shareSrc = read('web/share-link.js');
const toolTableSrc = read('core/tool-table.js');
const editorSrc = read('core/editor-core.js');
const appSrc = read('web/app.js');
const html = read('index.html');
const sw = read('service-worker.js');

function extractFn(src, name){
  const m = src.match(new RegExp('function ' + name + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}'));
  if(!m) throw new Error(name + ' not found');
  return m[0];
}

// ── minimal DOM: enough for the dialogs, all text through textContent ──
function makeDom(){
  function El(tag){
    this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null;
    this.className = ''; this.attrs = {}; this.listeners = {}; this._text = '';
    this.value = ''; this.hidden = false;
  }
  El.prototype.appendChild = function(c){ c.parentNode = this; this.children.push(c); return c; };
  El.prototype.removeChild = function(c){ this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; };
  El.prototype.setAttribute = function(k, v){ this.attrs[k] = String(v); };
  El.prototype.getAttribute = function(k){ return this.attrs[k]; };
  El.prototype.addEventListener = function(k, fn){ (this.listeners[k] = this.listeners[k] || []).push(fn); };
  El.prototype.focus = function(){ doc.activeElement = this; };
  El.prototype.select = function(){ this.selected = true; };
  El.prototype.click = function(){ (this.listeners.click || []).forEach((fn) => fn({target:this})); };
  El.prototype.all = function(){ const out = []; (function walk(n){ n.children.forEach((c) => { out.push(c); walk(c); }); })(this); return out; };
  El.prototype.querySelector = function(sel){
    return this.all().find((n) => sel.charAt(0) === '.' ? n.className.split(' ').includes(sel.slice(1)) : n.tagName === sel.toUpperCase()) || null;
  };
  Object.defineProperty(El.prototype, 'textContent', {
    get(){ return this._text + this.children.map((c) => c.textContent).join(''); },
    set(v){ this._text = String(v); this.children = []; }
  });
  Object.defineProperty(El.prototype, 'innerHTML', {
    set(){ throw new Error('share-link must not write innerHTML'); },
    get(){ throw new Error('share-link must not read innerHTML'); }
  });
  const body = new El('body');
  const shareBtn = new El('button'); shareBtn.hidden = true;
  const doc = {
    body, activeElement:null,
    createElement:(t) => new El(t),
    getElementById:(id) => (id === 'shareBtn' ? shareBtn : null),
    execCommand:() => false
  };
  return {doc, body, shareBtn};
}

const LIB = () => [
  {T:1, TYPE:'MILL', NAME:'END_MILL_D10', L:80, R:5, R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:4, RCUTS:4, LCUTS:30, ANGLE:0, T_ANGLE:0, DOC:'End mill D10'},
  {T:2, TYPE:'MILL', NAME:'BALL_MILL_D8', L:70, R:4, R2:4, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:2, LCUTS:4, ANGLE:0, T_ANGLE:0, DOC:'Ball nose D8 (R4)'},
  {T:4, TYPE:'DRILL', NAME:'DRILL_D6_8', L:100, R:3.4, R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:2, LCUTS:40.8, ANGLE:0, T_ANGLE:118, DOC:'Drill D6.8 118°'},
  {T:7, TYPE:'DRILL', NAME:'TAP_M8', L:80, R:4, R2:0, DL:0, DR:0, DR2:0, TL:true, RT:8, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:0, LCUTS:18, ANGLE:0, T_ANGLE:0, PITCH:1.25, DOC:'Tap M8x1.25'},
  {T:8, TYPE:'DRILL', NAME:'TAP_M8_B', L:80, R:4, R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:0, LCUTS:18, ANGLE:0, T_ANGLE:0, PITCH:1.25, DOC:'Spare tap'}
];

function boot(opts = {}){
  const {doc, body, shareBtn} = makeDom();
  const events = [], toasts = [], loads = [], replaced = [], exports = [];
  const listeners = {};
  const store = opts.store || {};
  const loc = {origin:'https://tncsim.org', pathname:'/', search:opts.search || '', hash:opts.hash || '', href:''};
  const ctx = {
    console, JSON, Promise, Uint8Array, TextEncoder, TextDecoder, btoa, atob, Object, String, Number, Array, Error, RegExp, Math,
    CompressionStream: opts.noCompression ? undefined : CompressionStream,
    DecompressionStream: opts.noDecompression ? undefined : DecompressionStream,
    document: doc,
    navigator: {clipboard: opts.noClipboard ? undefined : {writeText:(t) => { ctx.__clip = t; return Promise.resolve(); }}},
    codeEl: {value: opts.code || 'BEGIN PGM MINE MM\nL X+0\nEND PGM MINE MM'},
    _docName: opts.docName || 'mine.H',
    LEARN: {open: !!opts.learnOpen},
    TOOL_TYPES: ['MILL', 'DRILL', 'COUNTERSINK'],
    toolLibrary: LIB(),
    _toast: (m, err) => toasts.push({m, err: !!err}),
    loadProgramText: (text, name) => { loads.push({text, name}); ctx.codeEl.value = text; ctx._docName = name; },
    exportProgram: () => exports.push(ctx.codeEl.value),
    invalidateToolTableState: () => { ctx.__invalidated = (ctx.__invalidated || 0) + 1; },
    renderToolsTab: () => {},
    analyzeProgramRows: (lines) => ({blockCount: lines.length}),
    onRun: () => { throw new Error('a share link must never start the simulation'); },
    closeLearn: function(){ ctx.LEARN.open = false; ctx.__learnClosed = true; },
    TNC_ANALYTICS: {track: function(){ events.push(Array.from(arguments)); }},
    I18N: opts.de ? {t: (k, f) => (k === 'share.openText' ? 'Geteiltes Programm {name} ({n} Sätze) öffnen?' : f)} : undefined
  };
  ctx.window = ctx;
  ctx.location = loc;
  ctx.history = {state:null, replaceState: (s, t, url) => { replaced.push(url); loc.hash = ''; }};
  ctx.sessionStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }};
  ctx.addEventListener = (k, fn) => { listeners[k] = fn; };
  if(opts.capacitor) ctx.Capacitor = {};
  vm.createContext(ctx);
  vm.runInContext(extractFn(toolTableSrc, 'inferToolType'), ctx);
  vm.runInContext(extractFn(toolTableSrc, 'toolEntryErrors'), ctx);
  vm.runInContext(extractFn(toolTableSrc, 'normalizeImportedTool'), ctx);
  vm.runInContext(extractFn(editorSrc, 'normalizeLoadedProgramText'), ctx);
  vm.runInContext(shareSrc, ctx, {filename: 'share-link.js'});
  return {ctx, body, shareBtn, events, toasts, loads, replaced, exports, listeners, loc, store};
}

function dialog(env){ return env.body.children.find((c) => c.className === 'share-overlay') || null; }
function buttons(env){ const d = dialog(env); return d ? d.all().filter((n) => n.tagName === 'BUTTON') : []; }
function press(env, label){
  const b = buttons(env).find((x) => x.textContent === label);
  assert.ok(b, 'button ' + label + ' present (have: ' + buttons(env).map((x) => x.textContent).join(' | ') + ')');
  b.click();
}

const tick = () => new Promise((r) => setTimeout(r, 0));

(async function main(){
  const pass = (m) => console.log('✓ ' + m);

  // 1. Round trip with diacritics and a long program, compressed.
  {
    const env = boot();
    const name = 'Diel_ľščťž_äöüß.H';
    const lines = ['BEGIN PGM DIEL MM', '; Fräsen – ľščťžýáíé ÄÖÜß 😀'];
    for(let i = 0; i < 4000; i++) lines.push('L X+' + (i % 97) + '.5 Y-' + (i % 13) + ' F' + (100 + i) + ' ; Bohrung ' + i);
    lines.push('END PGM DIEL MM');
    const payload = {v:1, name, code: lines.join('\n'), tools: env.ctx.shareCalledTools('TOOL CALL 1 Z S3000', env.ctx.toolLibrary)};
    const data = await env.ctx.encodeShareData(payload);
    assert.strictEqual(data.slice(0, 2), '1z', 'format digit and deflate-raw marker');
    assert.ok(/^[A-Za-z0-9_-]+$/.test(data), 'base64url only, safe in a fragment');
    assert.ok(data.length < payload.code.length / 3, 'the long program is compressed');
    const back = await env.ctx.decodeShareData(data);
    assert.strictEqual(back.name, name);
    assert.strictEqual(back.code, payload.code);
    assert.strictEqual(back.tools.length, 1);
    assert.strictEqual(back.tools[0].NAME, 'END_MILL_D10');
    pass('round trip with diacritics, emoji and 4000 blocks (compressed ' + data.length + ' chars)');
  }

  // 2. Without CompressionStream the data stays plain and is marked so;
  //    a compressed link in a browser without DecompressionStream is refused.
  {
    const env = boot({noCompression: true, noDecompression: true});
    const data = await env.ctx.encodeShareData({v:1, name:'a.H', code:'BEGIN PGM A MM\nEND PGM A MM', tools:[]});
    assert.strictEqual(data.slice(0, 2), '1u');
    assert.strictEqual((await env.ctx.decodeShareData(data)).code, 'BEGIN PGM A MM\nEND PGM A MM');
    const z = await boot().ctx.encodeShareData({v:1, name:'a.H', code:'BEGIN PGM A MM', tools:[]});
    await assert.rejects(env.ctx.decodeShareData(z), (e) => e.shareCode === 'no-decompress');
    pass('plain fallback marked "u"; compressed link without DecompressionStream gives a clear error');
  }

  // 3. Damaged, unknown and too large links: clear error, nothing changes.
  {
    const good = await boot().ctx.encodeShareData({v:1, name:'a.H', code:'BEGIN PGM A MM\nEND PGM A MM', tools:[]});
    const plain = (obj) => '1u' + Buffer.from(JSON.stringify(obj)).toString('base64url');
    const cases = [
      ['', 'broken'], ['1z$$$', 'broken'], [good.slice(0, good.length - 6), 'broken'], ['1x' + good.slice(2), 'broken'],
      ['2z' + good.slice(2), 'version'], [plain({v:2, code:'X'}), 'version'], [plain({v:'1', code:'X'}), 'broken'],
      [plain({v:1, code:5}), 'broken'], [plain({v:1, code:'  '}), 'broken'], [plain({v:1, code:'X', tools:{}}), 'broken'],
      [plain({v:1, code:'X', tools:[null]}), 'broken'], [plain({v:1, code:'X', name:{}}), 'broken'], [plain([1, 2]), 'broken'],
      [plain({v:1, code:'X', tools:[{T:1, R:5}, {T:1, R:4}]}), 'broken'],
      ['1u' + Buffer.from('{"v":1,').toString('base64url'), 'broken'],
      ['1u' + Buffer.from([0xff, 0xfe, 0x00]).toString('base64url'), 'broken'],
      ['1z' + 'A'.repeat(200001), 'too-large']
    ];
    for(const [data, code] of cases){
      await assert.rejects(boot().ctx.decodeShareData(data), (e) => e.shareCode === code, 'case ' + data.slice(0, 20) + ' -> ' + code);
    }
    // A decompression bomb: a short link that would unpack past 1 MB is stopped.
    const bomb = Buffer.from(JSON.stringify({v:1, name:'b.H', code:'L X+0\n'.repeat(400000)}));
    const z = require('zlib').deflateRawSync(bomb, {level: 9});
    const bombData = '1z' + z.toString('base64url');
    assert.ok(bombData.length < 20000, 'bomb link is short (' + bombData.length + ')');
    await assert.rejects(boot().ctx.decodeShareData(bombData), (e) => e.shareCode === 'too-large');

    // Through the real open path: an error toast, the fragment is removed, the program and tools stay.
    const env = boot({hash: '#p=1z$$$'});
    const before = env.ctx.codeEl.value, lib = JSON.stringify(env.ctx.toolLibrary);
    assert.strictEqual(await env.ctx.initShareLink(), false);
    assert.strictEqual(env.ctx.codeEl.value, before);
    assert.strictEqual(JSON.stringify(env.ctx.toolLibrary), lib);
    assert.strictEqual(env.toasts.length, 1); assert.ok(env.toasts[0].err);
    assert.match(env.toasts[0].m, /damaged or incomplete/);
    assert.deepStrictEqual(env.replaced, ['/']);
    assert.strictEqual(dialog(env), null);
    pass(cases.length + ' damaged/unknown/too large links and a decompression bomb are refused without changes');
  }

  // 4. Creating a link: base URL, clipboard, length, privacy, long-link warning, too large program.
  {
    const env = boot({code:'BEGIN PGM P MM\nTOOL CALL 7 Z S500\nTOOL CALL 1 Z S3000\nEND PGM P MM', docName:'p.H'});
    const url = await env.ctx.shareProgram();
    assert.ok(url.startsWith('https://tncsim.org/#p=1z'), url.slice(0, 40));
    assert.strictEqual(env.ctx.__clip, url, 'the link is copied');
    const text = dialog(env).textContent;
    assert.ok(text.includes('Link copied to the clipboard (' + url.length + ' characters).'), text);
    assert.ok(text.includes('not uploaded anywhere'));
    assert.ok(!text.includes('cut links'), 'a short link has no long-link warning');
    const field = dialog(env).querySelector('.share-url');
    assert.strictEqual(field.value, url); assert.ok(field.readOnly); assert.ok(field.selected, 'text selected for manual copy');
    const back = await env.ctx.decodeShareData(url.split('#p=')[1]);
    assert.deepStrictEqual(back.tools.map((t) => t.T), [1, 7, 8], 'called tools plus the replacement RT of a locked tool');
    assert.deepStrictEqual(env.events, [['share_link_created']], 'only the event name goes to analytics');

    const local = boot({noClipboard: true});
    local.loc.origin = 'http://localhost:8080'; local.loc.pathname = '/index.html'; local.loc.search = '?lang=de';
    const u2 = await local.ctx.shareProgram();
    assert.ok(u2.startsWith('http://localhost:8080/index.html#p='), 'local server gives a local link, no query');
    assert.ok(dialog(local).textContent.includes('Copy the link below'), 'without clipboard the text is offered for copying');

    // A program of random text barely compresses: above 8000 characters warns.
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647);
    const noisy = ['BEGIN PGM N MM'];
    for(let i = 0; i < 900; i++) noisy.push('L X+' + rnd() % 1000 + '.' + rnd() % 1000 + ' Y-' + rnd() % 1000 + ' ; ' + rnd().toString(36));
    const long = boot({code: noisy.join('\n')});
    const u3 = await long.ctx.shareProgram();
    assert.ok(u3.length > 8000, 'noisy program link length ' + u3.length);
    assert.ok(dialog(long).textContent.includes('cut links longer than about 8000'), 'long-link warning points to Export');

    const huge = boot({code: 'X'.repeat(1100000)});
    assert.strictEqual(await huge.ctx.shareProgram(), null);
    assert.match(huge.toasts[0].m, /too large for a link/);
    assert.deepStrictEqual(huge.events, [], 'no analytics for a refused link');
    pass('create: base URL, clipboard + selected text, length, privacy note, long-link warning, size limit');
  }

  // 5. Opening: dialog with name and blocks, Open loads through loadProgramText, fragment removed with ?lang kept.
  {
    const src = boot();
    const data = await src.ctx.encodeShareData({v:1, name:'<img src=x onerror=alert(1)>\u0007/x.H', code:'BEGIN PGM S MM\r\n5 L X+1\nEND PGM S MM',
      tools:[{T:13, TYPE:'MILL', NAME:'<img src=x>', L:60, R:2, CUT:2, DOC:'<script>alert(2)</script>'}]});
    const env = boot({hash:'#p=' + data, search:'?lang=de'});
    assert.strictEqual(await env.ctx.initShareLink(), true);
    assert.strictEqual(env.shareBtn.hidden, false, 'button visible on the web');
    const text = dialog(env).textContent;
    assert.ok(text.includes('Open the shared program _img src=x onerror=alert(1)__x.H (3 blocks)?'), 'name without control, path and markup characters: ' + text);
    assert.ok(text.includes('T13 <IMG_SRC=X>'), 'tool name shown as literal text (textContent), not markup');
    assert.ok(text.includes('Undo brings yours back'));
    assert.deepStrictEqual(env.replaced, ['/?lang=de'], 'S-1: the program leaves the address before the user decides');
    assert.deepStrictEqual(Object.values(env.store), [data], 'the undecided link stays in this tab');
    assert.deepStrictEqual(env.loads, [], 'nothing is loaded before Open');
    press(env, 'Open');
    assert.deepStrictEqual(env.loads, [{text:'BEGIN PGM S MM\r\n5 L X+1\nEND PGM S MM', name:'_img src=x onerror=alert(1)__x.H'}]);
    assert.deepStrictEqual(env.replaced, ['/?lang=de'], 'fragment removed once, ?lang kept');
    assert.deepStrictEqual(env.store, {}, 'nothing is remembered after Open');
    assert.strictEqual(dialog(env), null);
    assert.deepStrictEqual(env.events, [['share_link_opened']]);
    assert.ok(!/innerHTML/.test(shareSrc), 'share-link.js never uses innerHTML');

    const keep = boot({hash:'#p=' + data});
    await keep.ctx.initShareLink();
    const before = keep.ctx.codeEl.value;
    press(keep, 'Keep mine');
    assert.strictEqual(keep.ctx.codeEl.value, before);
    assert.deepStrictEqual(keep.loads, []); assert.deepStrictEqual(keep.events, []);
    assert.deepStrictEqual(keep.replaced, ['/'], 'Keep mine also removes the fragment');
    assert.deepStrictEqual(keep.store, {}, 'nothing is remembered after Keep mine');

    const exp = boot({hash:'#p=' + data});
    await exp.ctx.initShareLink();
    press(exp, 'Export mine, then open');
    assert.deepStrictEqual(exp.exports, ['BEGIN PGM MINE MM\nL X+0\nEND PGM MINE MM'], 'own program exported first');
    assert.strictEqual(exp.loads.length, 1);

    const de = boot({hash:'#p=' + data, de:true});
    await de.ctx.initShareLink();
    assert.ok(dialog(de).textContent.includes('Geteiltes Programm _img src=x onerror=alert(1)__x.H (3 Sätze) öffnen?'));

    // A link pasted into the open tab arrives by hashchange.
    const live = boot();
    await live.ctx.initShareLink();
    assert.strictEqual(dialog(live), null);
    live.loc.hash = '#p=' + data;
    live.listeners.hashchange();
    await tick(); await tick();
    assert.ok(dialog(live), 'hashchange opens the dialog');
    pass('open: own dialog, escaped name, Open / Export-then-open / Keep mine, fragment removed, hashchange, DE');
  }

  // 6. Tools: added, equal, differing with a per-tool choice, invalid and full table.
  {
    const lib = LIB();
    const linkTools = [
      Object.assign({}, lib[0]),                                   // T1 equal
      Object.assign({}, lib[1], {R:3, R2:3, DOC:'other'}),         // T2 differs
      Object.assign({}, lib[2], {DL:1}),                           // T4 differs
      {T:12, TYPE:'MILL', NAME:'new mill', L:60, R:2, CUT:3}       // T12 new
    ];
    const data = await boot().ctx.encodeShareData({v:1, name:'t.H', code:'BEGIN PGM T MM\nTOOL CALL 12 Z S9000\nEND PGM T MM', tools:linkTools});
    const env = boot({hash:'#p=' + data});
    await env.ctx.initShareLink();
    const d = dialog(env);
    assert.ok(d.textContent.includes('T12 NEW_MILL'), 'added tool listed with its normalized name');
    assert.ok(d.textContent.includes('T2 BALL_MILL_D8'), 'differing tool listed');
    assert.ok(d.textContent.includes('R 4 \u2192 3'), 'difference shown field by field');
    assert.ok(!d.textContent.includes('T1 END_MILL'), 'equal tool is not listed');
    const selects = d.all().filter((n) => n.tagName === 'SELECT');
    assert.strictEqual(selects.length, 2, 'one choice per differing tool');
    selects[1].value = 'mine'; (selects[1].listeners.change || []).forEach((fn) => fn());
    press(env, 'Open');
    const T = (n) => env.ctx.toolLibrary.find((t) => t.T === n);
    assert.strictEqual(T(2).R, 3, 'T2 takes the link values');
    assert.strictEqual(T(4).DL, 0, 'T4 kept mine');
    assert.strictEqual(T(12).NAME, 'NEW_MILL');
    assert.strictEqual(env.ctx.toolLibrary.length, 6);
    assert.deepStrictEqual(env.ctx.toolLibrary.map((t) => t.T), [1, 2, 4, 7, 8, 12], 'table stays sorted');
    assert.strictEqual(env.ctx.__invalidated, 1, 'tool change invalidates the simulation state once');

    // An invalid tool: nothing changes, neither the tools nor the program.
    const bad = await boot().ctx.encodeShareData({v:1, name:'b.H', code:'BEGIN PGM B MM', tools:[{T:20, TYPE:'MILL', NAME:'X', R:-1}]});
    const env2 = boot({hash:'#p=' + bad});
    const lib2 = JSON.stringify(env2.ctx.toolLibrary), code2 = env2.ctx.codeEl.value;
    await env2.ctx.initShareLink();
    press(env2, 'Open');
    assert.strictEqual(JSON.stringify(env2.ctx.toolLibrary), lib2);
    assert.strictEqual(env2.ctx.codeEl.value, code2);
    assert.match(env2.toasts[0].m, /not valid \(T20: R must be/);
    assert.deepStrictEqual(env2.events, [], 'a failed open is not counted');

    // More than 30 tools in the table: refused.
    const many = []; for(let i = 0; i < 26; i++) many.push({T:100 + i, TYPE:'MILL', NAME:'M' + i, L:60, R:2, CUT:2});
    const full = await boot().ctx.encodeShareData({v:1, name:'f.H', code:'BEGIN PGM F MM', tools:many});
    const env3 = boot({hash:'#p=' + full});
    await env3.ctx.initShareLink();
    press(env3, 'Open');
    assert.strictEqual(env3.ctx.toolLibrary.length, 5);
    assert.match(env3.toasts[0].m, /more than 30 tools/);
    pass('tools: added, equal skipped, per-tool choice, invalid tool and full table change nothing');
  }

  // 7. Learn: the link waits for the lesson, never replaces it.
  {
    const data = await boot().ctx.encodeShareData({v:1, name:'l.H', code:'BEGIN PGM L MM', tools:[]});
    const env = boot({hash:'#p=' + data, learnOpen:true});
    await env.ctx.initShareLink();
    assert.ok(dialog(env).textContent.includes('A lesson is open'));
    press(env, 'Later');
    assert.strictEqual(dialog(env), null);
    assert.deepStrictEqual(env.loads, []);
    assert.deepStrictEqual(env.replaced, ['/'], 'S-1: Later does not keep the program in the address');
    // A reload while the lesson waits: the same tab offers the program again.
    const reloaded = boot({store: Object.assign({}, env.store)});
    assert.strictEqual(await reloaded.ctx.initShareLink(), true);
    assert.ok(dialog(reloaded).textContent.includes('Open the shared program l.H'), 'the offer survives a reload');
    press(reloaded, 'Keep mine');
    assert.deepStrictEqual(reloaded.store, {});
    env.ctx.closeLearn();
    assert.ok(env.ctx.__learnClosed, 'the original closeLearn still runs');
    assert.ok(dialog(env).textContent.includes('Open the shared program l.H'), 'closing the lesson offers the program');
    press(env, 'Open');
    assert.strictEqual(env.loads.length, 1);

    const env2 = boot({hash:'#p=' + data, learnOpen:true});
    await env2.ctx.initShareLink();
    press(env2, 'Close lesson');
    assert.strictEqual(env2.ctx.LEARN.open, false);
    assert.ok(dialog(env2).textContent.includes('Open the shared program l.H'));
    env2.ctx.closeLearn();
    pass('Learn: Later waits for closeLearn, Close lesson offers the program at once');
  }

  // 7b. S-1: page analytics must never see the program. The address is clean before
  // the first await, and Umami drops the fragment on its own as well.
  {
    const data = await boot().ctx.encodeShareData({v:1, name:'s.H', code:'BEGIN PGM SECRET MM', tools:[]});
    const env = boot({hash:'#p=' + data});
    const opening = env.ctx.initShareLink();
    assert.strictEqual(env.loc.hash, '', 'the fragment is gone synchronously');
    await opening;
    const blocked = boot({hash:'#p=' + data});
    Object.defineProperty(blocked.ctx, 'sessionStorage', {get(){ throw new Error('denied'); }});
    assert.strictEqual(await blocked.ctx.initShareLink(), true, 'a blocked sessionStorage does not matter');
    press(blocked, 'Open');
    assert.strictEqual(blocked.loads.length, 1);
    const broken = boot({hash:'#p=1z$$$'});
    await broken.ctx.initShareLink();
    assert.deepStrictEqual(broken.store, {}, 'a damaged link is not offered again');
    const umami = html.match(/<script[^>]*cloud\.umami\.is[^>]*>/g);
    assert.strictEqual(umami.length, 1);
    assert.match(umami[0], /\sdata-exclude-hash="true"/);
    pass('S-1: address clean before anything else runs, offer survives a reload, Umami excludes the hash');
  }

  // 8. Android (Capacitor): no button, no link handling.
  {
    const data = await boot().ctx.encodeShareData({v:1, name:'a.H', code:'BEGIN PGM A MM', tools:[]});
    const env = boot({hash:'#p=' + data, capacitor:true});
    env.ctx.initShareLink();
    await tick();
    assert.strictEqual(env.shareBtn.hidden, true);
    assert.strictEqual(dialog(env), null);
    pass('Capacitor hides the button and ignores links');
  }

  // 9. Wiring: button, script order, precache, boot after autosave, help, shared import path.
  {
    assert.match(html, /id="shareBtn"[^>]*onclick="shareProgram\(\)"[^>]*data-help="share"[^>]*data-i18n="panel.share"[^>]*hidden>Share</);
    assert.ok(html.indexOf('web/share-link.js') > 0 && html.indexOf('web/share-link.js') < html.indexOf('web/app.js'), 'share-link.js loads before app.js');
    assert.ok(sw.includes("'/web/share-link.js'"), 'precached');
    assert.match(sw, /CACHE_VERSION = 'v140'/);
    assert.match(appSrc, /initProgramAutosave\(\);[\s\S]{0,400}initShareLink\(\)/, 'link handled after the autosave restore');
    assert.match(appSrc, /HELP_MAP = \{[\s\S]*'share':\s*\{title:'Share'/);
    assert.match(appSrc, /'share':\s*\{title:'Teilen'/);
    assert.match(read('core/help-popups.js'), /'export','share'/);
    const shell = read('web/ui-shell.js');
    assert.match(shell, /item\(pop, tr\('Share link…'\), call\('shareProgram'\)\)/, 'Program menu offers Share link');
    assert.match(shell, /'Share link…':'Link teilen…'/);
    assert.match(read('web/styles.css'), /html\.ui-shell \.ph-actions > #shareBtn,/, 'original button hidden in ui-shell like Export/Import');
    assert.match(editorSrc, /reader\.onload = function\(ev\)\{\s*try\{\s*loadProgramText\(decodeProgramBytes\(ev\.target\.result\), file\.name\)/, 'Import uses loadProgramText');
    assert.ok(!/track\('share_link_\w+',/.test(shareSrc), 'share events carry no data');
    pass('wiring: button, script order, precache v139, boot order, help EN + DE, shared import path');
  }

  // N-26: the time a tool was in use stays in each browser.
  {
    const sender = boot({code:'BEGIN PGM A MM\nTOOL CALL 1 Z S3000\nTOOL CALL 4 Z S3000\nEND PGM A MM'});
    sender.ctx.toolLibrary[0].CUR_TIME = 1.3;
    const sent = sender.ctx.shareCalledTools(sender.ctx.codeEl.value, sender.ctx.toolLibrary);
    assert.ok(sent.every((t) => !('CUR_TIME' in t)), 'the link carries no tool time');
    assert.strictEqual(sender.ctx.toolLibrary[0].CUR_TIME, 1.3, 'the own table keeps it');
    const env = boot();
    env.ctx.toolLibrary[1].CUR_TIME = 0.7;
    // A link of an older version still has CUR_TIME: identical tools stay identical.
    const old = env.ctx.validateSharePayload({v:1, name:'a.H', code:'X', tools:[
      Object.assign({}, LIB()[0], {CUR_TIME:1.3}),
      Object.assign({}, LIB()[1], {CUR_TIME:2, DOC:'other'}),
      {T:12, TYPE:'MILL', NAME:'NEW', L:60, R:2, CUT:3, CUR_TIME:9}
    ]});
    const plan = env.ctx.shareToolPlan(old.tools, env.ctx.toolLibrary);
    assert.deepStrictEqual(Array.from(plan.same, (t) => t.T), [1], 'same tool with another time does not differ');
    assert.deepStrictEqual(Array.from(plan.differing[0].diffs, (d) => d.key), ['DOC']);
    const merged = env.ctx.shareMergeTools(plan, {2:'link'}, env.ctx.toolLibrary);
    assert.strictEqual(merged.find((t) => t.T === 2).CUR_TIME, 0.7, 'link values keep the local time');
    assert.strictEqual(merged.find((t) => t.T === 2).DOC, 'other');
    assert.strictEqual(merged.find((t) => t.T === 12).CUR_TIME, 0, 'a new tool starts at 0');
    pass('N-26: CUR_TIME is not sent, not compared and stays local');
  }

  console.log('\nshare-link-m10.test.js: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
