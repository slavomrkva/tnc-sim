/* refine-parity.test.js — N-23: the live cut and the Refine worker remove the
 * same voxels with the same codes at the edges of the tool table: a sharp cone
 * with R=0, R2+DR2 at or below 0 and a tool without LCUTS.
 *
 *   node tests/refine-parity.test.js
 */
const assert = require('assert');
const vm = require('vm');
const {context, read, app} = require('./_simulation-harness.js');

const worker = JSON.parse(app.match(/var REFINE_WORKER_CODE = (".*");/)[1]);
const marker = '    // ── Phase 3:';
assert.ok(worker.includes(marker), 'worker still has the phase marker');
const observed = worker.replace(marker, '    self.capture(grid, cutGrid);\n' + marker);
const refineSrc = read('core/parser-engine.js').match(/function triggerRefine\(\)\{[\s\S]*?\n\}/)[0];

const PROGRAM = [
  'BEGIN PGM PARITY MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+40 Y+30 Z+0',
  'TOOL CALL 20 Z S3000 F300', 'L Z+20 R0 FMAX M3', 'L X+10 Y+10 R0 FMAX', 'L Z-4 F200',
  'L X+30 Y+20 F300', 'L Z+20 R0 FMAX', 'M30', 'END PGM PARITY MM'
].join('\n');

function compare(tool){
  const c = context(PROGRAM);
  c.VX_QUALITY = 0;
  c.TOOL_CUT_COLORS = [[0.1, 0.2, 0.9]];
  c._stockRGB = () => [0.6, 0.6, 0.6];
  c.latchSimWarning = () => {};
  c.toolLibrary.push(Object.assign({T:20, TYPE:'MILL', NAME:'T20', L:60, R:5, R2:0, DL:0, DR:0, DR2:0,
    CUT:4, RCUTS:4, LCUTS:15, ANGLE:5, T_ANGLE:0, PITCH:0, TL:false, RT:0, DOC:''}, tool));
  c.prog = c.parseProgram(PROGRAM);
  c.sub = c.prog.sub;
  c.vxInit(c.prog);
  for(let i = 0; i < 25000 && c.mode !== 'done'; i++) c.advance(1000);
  assert.strictEqual(c.mode, 'done');

  let posted = null;
  Object.assign(c, {
    _showRefineIndicator(){}, _hideRefineIndicator(){}, REFINE_WORKER_CODE:'', _refineWorker:null, _refineJob:null,
    planRefineVoxelGrid: () => ({nx:c.VX.nx, ny:c.VX.ny, nz:c.VX.nz}),
    Blob: class {}, URL: {createObjectURL: () => '', revokeObjectURL(){}},
    Worker: class { postMessage(d){ posted = d; } terminate(){} }
  });
  vm.runInContext(refineSrc, c);
  c.triggerRefine();
  const data = structuredClone(posted);
  if(data.vxCut) data.vxCut = new ArrayBuffer(data.vxCut.byteLength); // only what the worker cuts itself
  const out = {};
  const w = vm.createContext({console, self:{postMessage(){}, capture(g, k){ out.grid = Uint8Array.from(g); out.cut = Uint8Array.from(k); }}});
  vm.runInContext(observed, w);
  w.self.onmessage({data});
  let grid = 0, cut = 0, removed = 0;
  for(let i = 0; i < out.grid.length; i++){
    if(out.grid[i] !== c.VX.grid[i]) grid++;
    if(!c.VX.grid[i]) removed++;
    if(out.cut[i] !== c.VX.cut[i]) cut++;
  }
  return {grid, cut, removed, red:Array.from(c.VX.cut).filter((x) => x === 254).length};
}

const cases = [
  ['reference end mill', {}],
  ['sharp cone with R=0', {TYPE:'COUNTERSINK', R:0, LCUTS:6, T_ANGLE:90}],
  ['ball with R2+DR2 = 0', {R:3, R2:3, DR2:-3}],
  ['torus with R2+DR2 below 0', {R2:1, DR2:-1.5}],
  ['small mill without LCUTS', {R:0.003, LCUTS:0}],
  ['ordinary mill without LCUTS', {LCUTS:0}]
];
for(const [name, tool] of cases){
  const r = compare(tool);
  assert.strictEqual(r.grid, 0, name + ': voxels removed live and by Refine');
  assert.strictEqual(r.cut, 0, name + ': colour codes live and by Refine');
  if(tool.LCUTS === 0) assert.strictEqual(r.red, 0, name + ': no value for LCUTS is no shank collision');
  if(name === 'reference end mill') assert.ok(r.removed > 1000, 'the program cuts');
  console.log('✓ ' + name + ' (' + r.removed + ' voxels)');
}
console.log('\nrefine-parity.test.js: all checks passed');
