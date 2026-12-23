// Programs of a real TNC 640: equivalent syntax runs, blocks the simulator does
// not know are skipped with a warning, tools of an import are guessed.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const H = require('./_cycle-harness.js');

const problems = body => Array.from(H.validate(H.program(body)));
const errors = body => problems(body).filter(p => p.sev === 'err').map(p => p.msg);
const T1 = 'TOOL CALL 1 Z S3000 F500\nL X+0 Y+0 Z+50 R0 FMAX M3\n';
const ends = body => Array.from(H.parse(H.program(body)).sub).filter(s => !s.isMseg).map(s => [s.to.x, s.to.y, s.to.z]);
const last = body => { const e = ends(body); return e[e.length - 1]; };
function skipped(body, pattern){
  const all = problems(body), hit = all.find(p => pattern.test(p.msg));
  assert.deepStrictEqual(all.filter(p => p.sev === 'err').map(p => p.msg), [], `no error: ${body}`);
  assert.ok(hit && hit.sev === 'warn', `warning ${pattern}: ${JSON.stringify(all)}`);
  assert.strictEqual(hit.ignored, true, `counted as ignored: ${body}`);
}

// ---- skipped blocks
skipped('CALL PGM TNC:\\NC\\SUB.H', /CALL PGM is skipped/);
skipped('TCH PROBE 400 DATUM OF SLOT\nQ321=+50\nQ322=+50', /TCH PROBE 400/);
skipped('CYCL DEF 32.0 TOLERANCE\nCYCL DEF 32.1 T0.05', /CYCL DEF 32 TOLERANCE is skipped/);
skipped('PLANE RESET STAY', /PLANE RESET/);
skipped('PLANE SPATIAL SPA+0 SPB+0 SPC+0 STAY', /without a tilt angle/);
skipped('PLANE SPATIAL SPA+0 SPB+45 SPC+0 TURN MB MAX FMAX', /tilted working plane/);
skipped('CYCL DEF 19.0 WORKING PLANE\nCYCL DEF 19.1 A+0 B+30 C+0', /tilted working plane/);
skipped(T1 + 'L A+0 C+0 R0 FMAX', /Rotary axes at 0/);
skipped(T1 + 'L X+10 C+90 F500', /Rotary axes A\/B\/C/);
skipped(T1 + 'LN X+10 Y+0 Z+50 NX+0 NY+0 NZ+1 F500', /without 3D tool compensation/);
skipped(T1 + 'FL PR+20 PA+10', /free contour programming FK/);
skipped(T1 + 'CYCL DEF 262 THREAD MILLING\nQ335=+10\nL X+5 Y+5 R0 FMAX M99', /CYCL DEF 262 is not simulated/);
skipped('Q1 = +5\nFN 16: F-PRINT TNC:\\A.A / TNC:\\B.TXT', /FN 16 is skipped/);
assert.deepStrictEqual(errors('FN 18: SYSREAD Q5 = ID270 NR1 IDX3\nTOOL CALL 1 Z S3000\nL X+Q5 FMAX'), [], 'FN 18 value is 0');
assert.deepStrictEqual(errors('CALL PGM SETUP.H\n' + T1 + 'L X+Q50 F100'), [], 'a value of a called program is no error');
assert.ok(errors(T1 + 'L X+Q50 F100').length, 'without a called program it still is');

// ---- still errors
for(const body of ['FOO BAR', 'CYCL DEF 299', 'PLANEX', 'BLK FORM ROTATION X+0'])
  assert.ok(errors(body).length, `unknown syntax stays an error: ${body}`);
assert.ok(errors('TOOL CALL S4000').length, 'a speed without a tool');
assert.ok(errors('CALL LBL "NOPE"').some(m => /LBL "NOPE" missing/.test(m)), 'messages show the label name');

// ---- equivalent syntax gives the same path
assert.deepStrictEqual(
  ends(T1 + 'CALL LBL "Kontur 1" REP2\nL Z+50 FMAX M30\nLBL "Kontur 1"\nL IX+10 F500\nLBL 0'),
  ends(T1 + 'CALL LBL 1 REP2\nL Z+50 FMAX M30\nLBL 1\nL IX+10 F500\nLBL 0'), 'label names');
assert.deepStrictEqual(last(T1 + 'QL1 = +7\nQR2 = +3\nL X+QL1 Y-QR2 F500'), [7, -3, 50], 'QL and QR');
assert.deepStrictEqual(last(T1 + '/L X+12 F500'), [12, 0, 50], 'hidden block');
assert.deepStrictEqual(last(T1 + '* - Roughing\nL X+4 F500'), [4, 0, 50], 'structure item');
assert.deepStrictEqual(last(T1 + 'L X+10 C+90 F500 M8'), [10, 0, 50], 'linear axes of a rotary block');
{
  const r = H.parse(H.program(T1 + 'L X+5 F500\nTOOL CALL S5000\nL X+9\nTOOL CALL 1 Z S2000\nM3\nL X+12 FZ0.1\nL X+15 FU0.2'));
  const at = x => Array.from(r.sub).find(s => s.to.x === x && !s.isMseg);
  assert.strictEqual(at(9).spindleS, 5000); assert.strictEqual(at(9).toolNum, 1);
  assert.strictEqual(at(9).spindleOn, true, 'a new speed keeps the spindle running');
  assert.strictEqual(at(9).feed, 500, 'and the feed');
  assert.strictEqual(at(15).feed, 400, 'FU is per revolution');
  assert.ok(at(12).feed >= 200, 'FZ is per tooth');
}
{
  const r = H.parse('BEGIN PGM A MM\nBLK FORM CYLINDER Z R25 L40 DIST+5\nEND PGM A MM');
  assert.deepStrictEqual({...r.blkCyl}, {cx: 0, cy: 0, r: 25, zMin: -35, zMax: 5}, 'cylinder syntax of the control');
}
assert.deepStrictEqual(errors(T1 + 'L X+20 F500 M3 M8 M107 M120 LA5'), [], 'four M functions');

// ---- modal M functions of the status display
{
  const r = H.parse(H.program(T1 + 'L X+1 F500 M126\nL X+2 M118 X1\nL X+3 M127\nL X+4 M30'));
  const m = x => Array.from(Array.from(r.sub).find(s => s.to.x === x).modalM);
  assert.deepStrictEqual([m(1), m(2), m(3), m(4)], [['M126'], ['M126', 'M118'], ['M118'], []]);
}

// ---- tools
const plain = o => JSON.parse(JSON.stringify(o));
const ctx = H.makeContext();
const guess = t => plain(ctx.guessToolGeometry(t));
for(const [text, type, d, corner] of [
  ['END_MILL_D10', 'MILL', 10, 0], ['BALL_MILL_D8', 'MILL', 8, 4], ['Bohrer 8,5', 'DRILL', 8.5, 0],
  ['T5 D=10. CR=0.5 - bull nose end mill', 'MILL', 10, 0.5], ['NC-ANBOHRER D12', 'COUNTERSINK', 12, 0], ['TAP_M6', 'TAP', 6, 0]
]){
  const g = guess(text);
  assert.deepStrictEqual([g.type, g.diameter, g.corner], [type, d, corner], text);
}
{
  const code = '; T21 D=16 FLAT END MILL\n3 TOOL CALL "FRAESER_D12" Z S1000\nTOOL CALL 21 Z S1\nTOOL CALL 21 Z S2\nTOOL CALL 1 Z S5\nTOOL CALL 0 Z';
  const miss = plain(ctx.missingProgramTools(code, [{T: 1, NAME: 'X'}]));
  assert.deepStrictEqual(miss.map(m => [m.number, m.name, m.guess.diameter]), [[null, 'FRAESER_D12', 12], [21, '', 16]]);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/import-tools.js'), 'utf8'), ctx);
  if(!ctx.normalizeImportedTool) vm.runInContext(fs.readFileSync(path.join(__dirname, '../core/tool-table.js'), 'utf8'), ctx);
  if(!ctx.TOOL_TYPES) vm.runInContext("var TOOL_TYPES=['MILL','DRILL','COUNTERSINK'];", ctx);
  ctx.rows = miss.map(m => ({missing: m, type: m.guess.type || 'MILL', diameter: m.guess.diameter, corner: 0}));
  const lib = plain(vm.runInContext("importToolEntries(rows,[{T:1,NAME:'X'}])", ctx));
  assert.deepStrictEqual(lib.map(t => [t.T, t.NAME, t.R]), [[1, 'X', undefined], [2, 'FRAESER_D12', 6], [21, lib[2].NAME, 8]]);
  ctx.rows[0].diameter = NaN;
  assert.throws(() => vm.runInContext("importToolEntries(rows,[])", ctx), /diameter/);
}
{
  ctx.TextDecoder = TextDecoder;
  const dec = bytes => ctx.decodeProgramBytes(Uint8Array.from(bytes).buffer);
  assert.strictEqual(dec([0x3b, 0xd8, 0xfc]), ';\u00d8\u00fc', 'Windows code page');
  assert.strictEqual(dec([0x3b, 0xc3, 0x98]), ';\u00d8', 'UTF-8');
}

// ---- guided editor and 3D hint
{
  const c = vm.createContext({BUILDERS: {L: 1, 'TOOL CALL': 1, 'LBL CALL': 1}, codeEl: {selectionStart: 0, value: ''}});
  const src = fs.readFileSync(path.join(__dirname, '../core/field-editing.js'), 'utf8').replace(/\r\n/g, '\n'), at = src.indexOf('function getCaretLine(){');
  vm.runInContext(src.slice(at, src.indexOf('\n}\n', at) + 2), c);
  const guided = text => { c.codeEl.value = text; return c.getCaretLine() !== null; };
  for(const text of ['TOOL CALL 1 Z S3000', 'L X+1 M3 M8', 'CALL LBL 1 REP2']) assert.ok(guided(text), text);
  for(const text of ['TOOL CALL "D10" Z S3000', 'TOOL CALL S5000', 'L X+1 M3 M8 M126', 'CALL LBL "A"']) assert.ok(!guided(text), `plain text only: ${text}`);

  const src2 = fs.readFileSync(path.join(__dirname, '../core/measure-tool.js'), 'utf8').replace(/\r\n/g, '\n'), from = src2.indexOf('function viewHintIcon(');
  const hint = coarse => { const h = vm.createContext({window: {matchMedia: () => ({matches: coarse})}});
    vm.runInContext(src2.slice(from, src2.indexOf('function updateViewHint(')), h); return h.viewHintHtml(); };
  assert.ok(/left mouse button.*Rotate.*wheel.*Zoom.*right mouse button.*Pan/s.test(hint(false)));
  assert.ok(/One finger.*Rotate.*Pinch.*Zoom.*two fingers.*Pan/s.test(hint(true)));
}

// ---- wiring
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), sw = read('service-worker.js');
assert.ok(html.indexOf('core/import-compat.js') > 0 && html.indexOf('core/import-compat.js') < html.indexOf('core/parser-engine.js'));
for(const f of ['/core/import-compat.js', '/web/import-tools.js']) assert.ok(sw.includes(`'${f}'`), `precached ${f}`);
assert.ok(problems('/M8').every(p => !p.ignored), 'a hidden block runs');
assert.ok(/p\.ignored/.test(read('core/editor-core.js')), 'the Problems panel sums them up');
assert.ok(!/innerHTML\s*=/.test(read('web/import-tools.js')), 'file text never becomes markup');
{ // editor speed: a long CAM program, adapted only on Run
  const long = 'BEGIN PGM A MM\n' + 'L X+1.234 Y+5.678 Z-1.5 F500\n'.repeat(19000) + 'END PGM A MM', t0 = Date.now();
  ctx.adaptProgram(long);
  assert.ok(Date.now() - t0 < 2000, 'adaptProgram stays fast');
}
console.log('import compatibility: all checks passed');
{ // the gutter follows the text, which clamps its scroll position
  const code = {clientHeight: 100, get scrollTop(){ return 0; }, set scrollTop(v){}}, nums = {scrollTop: 0, querySelectorAll: () => []};
  const src = read('core/editor-core.js').replace(/\r\n/g, '\n'), at = src.indexOf('function highlightActiveLine('), c = vm.createContext({codeEl: code, lineNums: nums, getComputedStyle: () => ({lineHeight: '20'})});
  vm.runInContext(src.slice(at, src.indexOf('\n}\n', at) + 2), c);
  c.highlightActiveLine(8);
  assert.strictEqual(nums.scrollTop, 0);
}
