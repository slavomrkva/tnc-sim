'use strict';
// M1: the non-cutting shank (above LCUTS) and the holder (above L+DL) collide with
// stock, RCUTS=0 plunges and Cycle 209 pitch / pilot hole are checked. Real parser,
// commitSeg, voxel cutting, playback and Refine worker; only rendering is stubbed.
const assert=require('assert'),vm=require('vm');
const {context,read,app}=require('./_simulation-harness');

const RED=254;
const workerCode=JSON.parse(app.match(/var REFINE_WORKER_CODE = (".*");/)[1]);
const marker='    // ── Phase 3:';
assert.ok(workerCode.includes(marker),'worker grid observation point must exist');
const observed=workerCode.replace(marker,'    self.capture(grid,cutGrid);\n'+marker);

const MILL={TYPE:'MILL',NAME:'TEST',L:60,R:5,R2:0,DL:0,DR:0,DR2:0,CUT:4,RCUTS:4,LCUTS:15,ANGLE:0,T_ANGLE:0,PITCH:0,TL:false,RT:0,DOC:''};
const TAP={...MILL,TYPE:'DRILL',R:4,LCUTS:40,RCUTS:0,PITCH:1.25};
const DRILL={...MILL,TYPE:'DRILL',R:3.4,LCUTS:45,T_ANGLE:118};
const pgm=body=>['BEGIN PGM M1 MM','BLK FORM 0.1 Z X-30 Y-20 Z-40','BLK FORM 0.2 X+30 Y+20 Z+0',body,'L Z+50 R0 FMAX M30','END PGM M1 MM'].join('\n');

// Play the whole program through advance(), as Run does.
function play(code,tools){
 const c=context(code);
 vm.runInContext(read('core/voxel-cutting.js').match(/function latchSimWarning[\s\S]*?\nfunction vxCollides/)[0].replace(/\nfunction vxCollides$/,''),c);
 const status={style:{}};
 c.document={getElementById:id=>id==='statusMsg'?status:null};
 c.warnings=[];c.updateStatus=m=>{if(/^⚠/.test(m))c.warnings.push(m);};
 c.TOOL_CUT_COLORS=[[.1,.2,.9],[.1,.7,.9],[.3,.4,.5]];
 for(const [n,t] of Object.entries(tools||{})) c.toolLibrary=c.toolLibrary.filter(x=>x.T!==+n).concat({...t,T:+n});
 c.problems=[...c.validateProgram(code)];
 c.prog=c.parseProgram(code);c.sub=c.prog.sub;c.problems.push(...c.prog.problems||[]);
 c.vxInit(c.prog);
 let ticks=0;
 while(c.mode==='running'&&ticks++<5000) c.advance(1000);
 c.status=status;
 c.red=c.VX.cut.reduce((n,v)=>n+(v===RED),0);
 return c;
}
function errors(c){ return c.problems.filter(p=>p.sev==='err').map(p=>p.msg); }
// Every warning is pinned and the run still reaches the end (NOTES rule #15).
function finishes(c,label){
 assert.deepStrictEqual(errors(c),[],label+' has no blocking problem');
 assert.strictEqual(c.mode,'done',label+' plays to the end');
 assert.strictEqual(c.subIndex,c.sub.length,label+' executes every segment');
}
function clean(c,label){ finishes(c,label);assert.deepStrictEqual(c.warnings,[],label);assert.strictEqual(c.red,0,label+' has no red voxel'); }
function warns(c,re,label){
 finishes(c,label);assert.strictEqual(c.warnings.length,1,label+': '+JSON.stringify(c.warnings));
 assert.match(c.warnings[0],re,label);assert.ok(c.window._collisionActive,label+' stays pinned');
}
// The real worker at the live resolution, fed by the real tools map.
function refine(c){
 let data;c._showRefineIndicator=c._hideRefineIndicator=()=>{};c.REFINE_WORKER_CODE='';c._refineWorker=null;c._refineJob=null;
 c.planRefineVoxelGrid=()=>({nx:c.VX.nx,ny:c.VX.ny,nz:c.VX.nz});
 c.Blob=class{};c.URL={createObjectURL:()=>'',revokeObjectURL(){}};
 c.Worker=class{postMessage(d){data=d;}terminate(){}};
 const start=read('core/parser-engine.js').match(/function triggerRefine\(\)\{[\s\S]*?\n\}/)[0];
 vm.runInContext(start,c);c.triggerRefine();
 assert.ok(data,'triggerRefine posts a job');
 data=structuredClone(data);data.vxCut=new ArrayBuffer(data.vxCut.byteLength); // no colors inherited from live
 const out={};
 const w=vm.createContext({console,self:{postMessage(m){if(m.type==='done')out.done=m;},capture(g,k){out.grid=Uint8Array.from(g);out.cut=Uint8Array.from(k);}}});
 vm.runInContext(observed,w);w.self.onmessage({data});
 out.colors=new Int32Array(out.done.colors);
 return out;
}
function parity(c,label){
 const r=refine(c);
 assert.ok(Buffer.from(r.grid).equals(Buffer.from(c.VX.grid)),label+' live/Refine stock');
 assert.ok(Buffer.from(r.cut).equals(Buffer.from(c.VX.cut)),label+' live/Refine cut codes');
 return r;
}
const voxel=(c,x,y,z)=>{const v=c.VX,i=(a,o,d)=>Math.round((a-o)/d);return v.cut[(i(z,v.oz,v.dz)*v.ny+i(y,v.oy,v.dy))*v.nx+i(x,v.ox,v.dx)];};

const slot=(z,tool)=>`TOOL CALL ${tool||20} Z S3000 F500\nM3\nL X-40 Y+0 R0 FMAX\nL Z${z} FMAX\nL X+40 F500`;

// ── Shank ──
{
 const c=play(pgm(slot('-25')),{20:MILL});
 warns(c,/^⚠ SHANK COLLISION — T20 cutting deeper than LCUTS \(15 mm\) at X-3\d\.\d Y0\.0 Z-25\.0$/,'slot deeper than LCUTS');
 assert.strictEqual(c.status.style.color,'#ff5d5d');
 assert.strictEqual(voxel(c,0,0,-5),RED,'stock above LCUTS is red');
 assert.strictEqual(voxel(c,0,0,-20),20,'stock within LCUTS keeps the tool color');
 for(let i=0,n=c.VX.nx*c.VX.ny;i<c.VX.cut.length;i++) if(c.VX.cut[i]) {
  const above=c.VX.oz+Math.floor(i/n)*c.VX.dz+25>15+1e-6;
  assert.strictEqual(c.VX.cut[i],above?RED:20,'zone boundary at LCUTS');
 }
 const r=parity(c,'shank');
 assert.ok(r.colors.includes(RED),'Refine mesh carries collision triangles');
 c.vxReset();
 assert.strictEqual(c.VX.cut.some(Boolean),false,'reset clears the marks');
 assert.strictEqual(c._cutContact.active,0,'reset clears the contact state');
}
clean(play(pgm(slot('-15')),{20:MILL}),'slot exactly LCUTS deep');
// Stepping down, the shank only follows walls the flutes have finished, also when
// the passes run in other directions, on arcs and at other sample positions.
clean(play(pgm(`TOOL CALL 20 Z S3000 F500\nM3\nL X-40 Y+0.13 R0 FMAX\nL Z-12 FMAX\nL X+40 F500\nL Z-24\nL X-37.3\nL X-40\nL Z-36\nL X+11.7\nL X+40`),{20:MILL}),'multi-pass slot');
// The same line split elsewhere moves the cut samples: the shank then removes single
// voxels left on the wall, which is sampling noise (a false alarm without VX_CONTACT_TOL).
{
 const c=play(pgm(`TOOL CALL 20 Z S3000 F500\nM3\nL X+5.405 Y-2.469 R0 FMAX\nL Z-6 F100\nL X+6.675 Y+0.702\nL X+6.822 Y+1.07\nL X+9.52 Y+7.805\nL X+11.357 Y+12.392\nL Z-12\nL X+9.955 Y+8.892\nL X+5.595 Y-1.996\nL X+5.405 Y-2.469`),{20:{...MILL,R:1.28,LCUTS:8}});
 clean(c,'resampled slot wall');
 assert.ok(c.VX.cut.includes(255),'the case really contains grazing voxels');
 parity(c,'resampled slot wall');
}
clean(play(pgm(`TOOL CALL 20 Z S3000 F500\nCYCL DEF 208\n Q200=+2\n Q206=+500\n Q334=+3\n Q203=+0\n Q204=+20\n Q335=+23.7\n Q342=+0\n Q351=+1\n Q201=-35\nM3\nL X+0.21 Y+0.17 R0 FMAX\nL Z+10 FMAX\nCYCL CALL`),{20:MILL}),'helical bore deeper than LCUTS');
// A later pass that widens the slot by more than a cell with the shank does collide.
warns(play(pgm(`TOOL CALL 20 Z S3000 F500\nM3\nL X-40 Y+0 R0 FMAX\nL Z-12 FMAX\nL X+40 F500\nL Y+1.5\nL Z-24\nL X-40`),{20:MILL}),/SHANK COLLISION/,'shank on a thin allowance');
// Curved contact made of many short segments is confirmed as well.
{
 const c=play(pgm('TOOL CALL 20 Z S3000 F500\nM3\nL X+0 Y+40 R0 FMAX\nL Z-25 FMAX\nCC X+0 Y+20\nC X+0 Y+40 DR+ F500'),{20:MILL});
 warns(c,/SHANK COLLISION/,'arc');parity(c,'arc');
}
// A programmed DL moves the tip and with it the shank.
{
 const c=play(pgm(slot('-14').replace('F500\nM3','F500 DL-3\nM3')),{20:MILL});
 assert.ok(c.sub.some(s=>s.dlPgm===-3));warns(c,/SHANK COLLISION/,'TOOL CALL DL');
 parity(c,'TOOL CALL DL');
}
// The table pins LCUTS of a full ball nose to R2: not a flute length, no false alarm.
clean(play(pgm(slot('-10')),{20:{...MILL,R2:5,LCUTS:5}}),'ball nose with automatic LCUTS');
warns(play(pgm(slot('-10')),{20:{...MILL,R2:5,LCUTS:8}}),/SHANK COLLISION — T20 cutting deeper than LCUTS \(8 mm\)/,'ball nose with a real LCUTS');

// ── Holder ──
{
 const tool={...MILL,L:20,DL:-2,LCUTS:18};
 const c=play(pgm(slot('-25')),{20:tool});
 warns(c,/^⚠ HOLDER COLLISION — T20 deeper than L\+DL \(18 mm\) at /,'holder');
 assert.strictEqual(voxel(c,0,6.3,-3),RED,'holder collar is wider than the tool');
 assert.strictEqual(voxel(c,0,6.3,-12),0,'below L+DL the tool radius applies');
 parity(c,'holder');
 clean(play(pgm(slot('-18')),{20:tool}),'depth equal to L+DL');
 // Vertical: flutes clear the way for the shank, but the collar lands on the surface.
 const plunge='TOOL CALL 20 Z S3000 F500\nM3\nL X+0 Y+0 R0 FMAX\nL Z+2 FMAX\nL Z-25 F200';
 const p=play(pgm(plunge),{20:tool});
 warns(p,/HOLDER COLLISION/,'holder on a plunge');parity(p,'holder on a plunge');
 // The holder is part of the tool for rapid moves too.
 warns(play(pgm('TOOL CALL 20 Z S3000 F500\nM3\nL X-34 Y-40 R0 FMAX\nL Z-25 FMAX\nL X-36 FMAX\nL Y+40 FMAX'),{20:tool}),/COLLISION — rapid move/,'rapid with holder');
 clean(play(pgm('TOOL CALL 20 Z S3000 F500\nM3\nL X-36 Y-40 R0 FMAX\nL Z-17 FMAX\nL Y+40 FMAX'),{20:tool}),'rapid beside the stock, holder above');
}

// ── RCUTS = 0 plunge ──
{
 const tool={...MILL,RCUTS:0}, head='TOOL CALL 20 Z S3000 F500\nM3\n';
 const plunge=head+'L X+0 Y+0 R0 FMAX\nL Z+2 FMAX\nL Z-10 F200';
 const c=play(pgm(plunge),{20:tool});
 warns(c,/^⚠ PLUNGE — T20 has RCUTS=0 \(non-center-cutting\) plunging straight into material at X0\.0 Y0\.0 Z-10\.0$/,'plunge');
 assert.strictEqual(c.window._collisionActive,'tech');assert.strictEqual(c.red,0,'a technology warning paints nothing red');
 clean(play(pgm(plunge),{20:MILL}),'center-cutting tool');
 clean(play(pgm(plunge),{20:{...MILL,RCUTS:undefined}}),'RCUTS not stated');
 clean(play(pgm(head+'L X-36 Y+0 R0 FMAX\nL Z+2 FMAX\nL Z-10 F200\nL X+0'),{20:tool}),'plunge beside the stock');
 clean(play(pgm(head+'L X-20 Y+0 R0 FMAX\nL Z+0 FMAX\nL X+0 Z-5 F200'),{20:tool}),'ramp');
 clean(play(pgm(plunge+'\nL Z+2\nL Z-10'),{20:MILL}),'re-entry');
 // Pilot hole first, then the same plunge into the open core.
 clean(play(pgm('TOOL CALL 21 Z S2000 F200\nM3\nL X+0 Y+0 R0 FMAX\nL Z+2 FMAX\nL Z-13 F200\nL Z+20 FMAX\n'+plunge),{20:tool,21:DRILL}),'pre-drilled plunge');
 // A collision is worse than a technology warning and takes its place.
 const both=play(pgm(plunge+'\nL Z-25\nL X+20'),{20:tool});
 assert.strictEqual(both.warnings.length,2);assert.match(both.warnings[1],/SHANK COLLISION/);
 assert.strictEqual(both.window._collisionActive,true);assert.strictEqual(both.mode,'done');
}

// ── Cycle 209 ──
{
 const tap=(pitch,q257)=>`TOOL CALL 22 Z S500\nCYCL DEF 209\n Q200=+2\n Q201=-15\n Q239=${pitch}\n Q203=+0\n Q204=+20\n Q257=${q257||'+0'}\n Q256=+1\n Q336=+0\n Q403=+1\nM3\nL X+5 Y+3 R0 FMAX\nL Z+10 FMAX\nCYCL CALL`;
 const drill=z=>`TOOL CALL 21 Z S2000 F200\nM3\nL X+5 Y+3 R0 FMAX\nL Z+2 FMAX\nL Z${z} F200\nL Z+20 FMAX\n`;
 const tools={21:DRILL,22:TAP};
 const c=play(pgm(tap('+1.25')),tools);
 warns(c,/^⚠ TAPPING SOLID STOCK — hole at X5\.0 Y3\.0 is not pre-drilled to Z-15\.0$/,'tapping solid stock');
 clean(play(pgm(drill('-20')+tap('+1.25')),tools),'tapping a drilled hole');
 clean(play(pgm(drill('-20')+tap('-1.25','+4')),tools),'left-hand thread with chip breaking');
 warns(play(pgm(drill('-8')+tap('+1.25','+4')),tools),/TAPPING SOLID STOCK/,'pilot hole too shallow');
 warns(play(pgm(drill('-20').replace('X+5','X+25')+tap('+1.25')),tools),/TAPPING SOLID STOCK/,'pilot hole elsewhere');
 // TNC 640 answers a PITCH mismatch with an error message, so it blocks the run.
 const bad=play(pgm(drill('-20')+tap('+1.5')),tools);
 assert.ok(errors(bad).some(m=>/Q239 pitch \(1\.5 mm\) does not match tool T22 — tool-table PITCH \(1\.25 mm\)/.test(m)),JSON.stringify(errors(bad)));
 assert.strictEqual(bad.sub.some(s=>s.threadHand),false,'no tapping path on mismatch');
 clean(play(pgm(drill('-20')+tap('+1.5')),{...tools,22:{...TAP,PITCH:0}}),'PITCH not stated');
}

// ── Colors: live mesh and refined mesh share one palette, T numbers stay clear of it ──
{
 const c=play(pgm(slot('-10','254')),{254:MILL});
 clean(c,'tool T254');
 assert.ok(c.VX.cut.some(v=>v>0&&v<RED));parity(c,'tool T254');
 const stock=[.6,.6,.6];
 assert.strictEqual(JSON.stringify(c.vxCutRGB(RED,stock)),'[0.92,0.2,0.2]');
 assert.strictEqual(c.vxCutRGB(0,stock),stock);assert.strictEqual(c.vxCutRGB(255,stock),stock);
 assert.strictEqual(c.vxCutRGB(2,stock),c.TOOL_CUT_COLORS[1]);
 for(const n of [254,255,256,510,999]){
  const code=c.vxToolCode(n);
  assert.ok(code>0&&code<RED);assert.strictEqual(c.vxCutRGB(code,stock),c.TOOL_CUT_COLORS[(n-1)%3],'T'+n+' keeps its palette color');
 }
}
// Real live mesh geometry and the real _applyRefinedMesh paint the red triangles.
{
 const c=play(pgm(slot('-25')),{20:MILL});
 const table=n=>app.match(new RegExp('var '+n+' = new Int32Array\\(\\[[\\s\\S]*?\\]\\);'))[0];
 c.THREE={BufferAttribute:class{constructor(a){this.array=a;}},BufferGeometry:class{constructor(){this.a={};}setAttribute(n,v){this.a[n]=v;}},MeshLambertMaterial:class{},Mesh:class{constructor(g){this.geometry=g;}}};
 c._stockRGB=()=>[.6,.6,.6];
 vm.runInContext(table('MC_EDGE_TABLE')+table('MC_TRI_TABLE'),c);
 const red=a=>{let n=0;for(let i=0;i<a.length;i+=9)if(Math.abs(a[i]-.92)<1e-6&&Math.abs(a[i+1]-.2)<1e-6)n++;return n;};
 const live=c.vxBuildGeometryRange(0,c.VX.nx-1,0,c.VX.ny-1);
 assert.ok(red(live.a.color.array)>100,'live mesh shows the collision');
 // Both side walls are red above LCUTS, not only the one whose edges round to air.
 {
  const p=live.a.position.array,n=live.a.normal.array,k=live.a.color.array,walls={};
  for(let i=0;i<p.length;i+=9){
   const z=(p[i+2]+p[i+5]+p[i+8])/3;
   if(Math.abs(n[i+1])<.99||Math.abs(p[i+1])>8||z<-9||z>-1) continue;
   const w=walls[p[i+1]>0?'+Y':'-Y']||(walls[p[i+1]>0?'+Y':'-Y']={red:0,all:0});
   w.all++;if(Math.abs(k[i]-.92)<1e-6)w.red++;
  }
  for(const side of ['+Y','-Y']) assert.ok(walls[side].all>50&&walls[side].red===walls[side].all,side+' wall '+JSON.stringify(walls[side]));
 }
 const r=refine(c);
 vm.runInContext(read('core/render3d.js').match(/function _applyRefinedMesh[\s\S]*?\n\}/)[0],c);
 c.THREE_OK=true;let shown;c.scene={add(m){shown=m;},remove(){}};
 c._applyRefinedMesh(new Float32Array(r.done.verts),new Float32Array(r.done.norms),r.colors);
 assert.strictEqual(red(shown.geometry.a.color.array),r.colors.filter(v=>v===RED).length);
 assert.ok(red(shown.geometry.a.color.array)>100,'refined mesh shows the collision');
}

// ── Shipped demos raise no false alarm ──
{
 const cat=context('');
 vm.runInContext(read('core/demo-programs.js'),cat);
 cat.DEFAULT_CODE=read('index.html').match(/<textarea id="code"[^>]*>([\s\S]*?)<\/textarea>/)[1];
 vm.runInContext(app.match(/var DEMO_PROGRAMS = \[[\s\S]*?\]\.concat[^\n]*;/)[0],cat);
 assert.ok(cat.DEMO_PROGRAMS.length>=7);
 for(const d of cat.DEMO_PROGRAMS){const c=play(d.code);
  while(c.mode==='paused'){c.mode='running';let n=0;while(c.mode==='running'&&n++<5000)c.advance(1000);}
  c.red=c.VX.cut.reduce((n,v)=>n+(v===RED),0);clean(c,'demo '+d.name);}
}
console.log('collision-fidelity-m1: shank, holder, RCUTS=0 plunge, Cycle 209 and live/Refine marking verified');
