/* cutting-logic-guard.test.js — A0-1: the CI comparison accepts the collision
 * code 254 only where the shank or holder really is inside the stock.
 *
 *   node tests/cutting-logic-guard.test.js
 */
'use strict';
const assert = require('assert');
const path = require('path');
const {context} = require('./_simulation-harness.js');
const dir = path.join(__dirname, 'tnc-sim-cutting-logic-test');
process.env.TNC_SIM_DOCS_MODE = 'locked-spec';
process.env.TNC_SIM_WEB = process.env.TNC_SIM_ANDROID = path.join(__dirname, '..'); // only the guard is used here
const {buildAllowedZones, scanUnexpectedCuts} = require(path.join(dir, 'reference', 'build-reference.js'));
const fs = require('fs');

const zones = buildAllowedZones();
const t7 = zones.filter((zone) => zone.tool === 7);
assert.strictEqual(t7.length, 2);
t7.forEach((zone) => assert.ok(Math.abs(zone.bodyZ - (17.456 + 0.5)) < 1e-9, 'T7 cuts with LCUTS 0.5 only'));

// One column of cells in the middle of a T7 zone.
function column(z, code, zone){
  const x = (zone.bounds.x[0] + zone.bounds.x[1]) / 2, y = (zone.bounds.y[0] + zone.bounds.y[1]) / 2;
  return scanUnexpectedCuts({nx:1, ny:1, nz:1, ox:x, oy:y, oz:z, dx:0.2, dy:0.2, dz:0.2, cut:[code]}, zones);
}
assert.strictEqual(column(19, 254, t7[0]).wrongToolCount, 0, '254 above LCUTS is the expected collision');
assert.strictEqual(column(17.5, 254, t7[0]).wrongToolCount, 1, '254 in reach of the cutting edges still fails');
assert.strictEqual(column(19, 6, t7[0]).wrongToolCount, 1, 'another tool still fails');
assert.strictEqual(column(17.5, 7, t7[0]).wrongToolCount, 0);
const t9 = zones.find((zone) => zone.tool === 9);
assert.strictEqual(column(10, 254, t9).wrongToolCount, 1, 'a tool with long cutting edges must not collide');

// The locked program itself, on the live grid of the simulator.
const c = context(fs.readFileSync(path.join(dir, 'test.h'), 'utf8').replace(/\r/g, ''));
const tnt = JSON.parse(fs.readFileSync(path.join(dir, 'test.tnt'), 'utf8'));
c.toolLibrary = tnt;
c.TOOL_CUT_COLORS = [[1, 1, 1]];
c.prog = c.parseProgram(c.codeEl.value); c.sub = c.prog.sub;
c.vxInit(c.prog);
for(let n = 0; c.mode !== 'done' && n < 20000; n++){ c.advance(1000); if(c.mode === 'paused') c.mode = 'running'; }
assert.strictEqual(c.mode, 'done');
const guard = scanUnexpectedCuts(c.VX, zones);
assert.ok(c.VX.cut.some((v) => v === 254), 'T7 does collide');
assert.strictEqual(guard.wrongToolCount, 0, JSON.stringify(guard.wrongToolSamples.slice(0, 3)));
console.log('cutting-logic-guard.test.js: OK');
