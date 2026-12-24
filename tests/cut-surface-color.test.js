'use strict';
// C69: during the run every wall and floor the flutes leave has the tool color, at
// any radial engagement (ae) and depth. A surface lies exactly halfway between a
// solid and a removed voxel; rounding used to pick the solid one by chance and the
// surface stayed in the stock color until Refine. Real parser, playback, cutting and
// live mesher; only rendering is stubbed.
const assert=require('assert'),vm=require('vm');
const {context,app,read}=require('./_simulation-harness');

const STOCK=[.5,.5,.5],COLORS=[[.1,.2,.9],[.1,.7,.9],[.3,.4,.5]];
const table=n=>app.match(new RegExp('var '+n+' = new Int32Array\\(\\[[\\s\\S]*?\\]\\);'))[0];
const END={TYPE:'MILL',NAME:'TEST',L:60,R:5,R2:0,DL:0,DR:0,DR2:0,CUT:4,RCUTS:4,LCUTS:15,ANGLE:0,T_ANGLE:0,PITCH:0,TL:false,RT:0,DOC:''};
const BALL={...END,R:4,R2:4,LCUTS:4},BIG={...END,R:20,LCUTS:20};
const num=v=>(v<0?'':'+')+String(+v.toFixed(3));

function play(body,tools,stock,collides){
 const [x,y,z]=stock||[20,15,12];
 const code=['BEGIN PGM C69 MM',`BLK FORM 0.1 Z X-${x} Y-${y} Z-${z}`,`BLK FORM 0.2 X+${x} Y+${y} Z+0`,...body,'L Z+50 R0 FMAX M30','END PGM C69 MM'].join('\n');
 const c=context(code);
 c.VX_QUALITY=0;c.TOOL_CUT_COLORS=COLORS;c._stockRGB=()=>STOCK;
 c.THREE={BufferAttribute:class{constructor(a){this.array=a;}},BufferGeometry:class{constructor(){this.a={};}setAttribute(n,v){this.a[n]=v.array;}}};
 vm.runInContext(table('MC_EDGE_TABLE')+table('MC_TRI_TABLE'),c);
 c.latchSimWarning=m=>assert.ok(collides,m);
 for(const [n,t] of Object.entries(tools)) c.toolLibrary=c.toolLibrary.filter(q=>q.T!==+n).concat({...t,T:+n});
 c.prog=c.parseProgram(code);c.sub=c.prog.sub;
 assert.deepStrictEqual([...c.prog.problems||[]].filter(p=>p.sev==='err'),[]);
 c.vxInit(c.prog);
 for(let i=0;c.mode==='running'&&i<5000;i++) c.advance(1000);
 assert.strictEqual(c.mode,'done');
 return c;
}
const same=(k,i,rgb)=>rgb.every((v,j)=>Math.abs(k[i+j]-v)<1e-6);

// Triangles of the live mesh: center, normal, tool (0 = stock color) and the codes of
// the removed voxels at the corners of their cell.
function triangles(c){
 const v=c.VX,a=c.vxBuildGeometryRange(0,v.nx-1,0,v.ny-1).a,out=[];
 for(let i=0;i<a.position.length;i+=9){
  const m=j=>(a.position[i+j]+a.position[i+3+j]+a.position[i+6+j])/3,p=[m(0),m(1),m(2)];
  const cell=p.map((q,j)=>Math.floor((q-[v.ox,v.oy,v.oz][j])/[v.dx,v.dy,v.dz][j]));
  const near=new Set();
  for(let e=0;e<8;e++) near.add(v.cut[((cell[2]+(e>>2))*v.ny+cell[1]+(e>>1&1))*v.nx+cell[0]+(e&1)]);
  near.delete(0);
  const tool=same(a.color,i,STOCK)?0:COLORS.findIndex(q=>same(a.color,i,q))+1||-1;
  out.push({x:p[0],y:p[1],z:p[2],n:[a.normal[i],a.normal[i+1],a.normal[i+2]],tool,near});
 }
 return out;
}
// A surface is cut exactly when a removed voxel touches its cell.
function check(c,label){
 const t=triangles(c);let cut=0;
 for(const q of t){
  const tools=[...q.near].filter(n=>n<254);
  assert.ok(tools.length?tools.includes(q.tool)||q.near.has(255)&&!q.tool:q.tool===0,
   `${label}: color ${q.tool} at X${q.x.toFixed(2)} Y${q.y.toFixed(2)} Z${q.z.toFixed(2)}, removed by ${tools.join()||'none'}`);
  if(tools.length) cut++;
 }
 assert.ok(cut>50&&cut<t.length,label+' has cut and untouched surfaces');
 return t;
}
const toolsOf=(t,f)=>[...new Set(t.filter(f).map(q=>q.tool))].sort().join();

// ── Side milling with a growing radial engagement, every side of the part ──
for(const [tool,R,list] of [[END,5,[2,2.5,4,4.5,5,7.5,10]],[BIG,20,[7.5,16]]]) for(const ae of list)
 for(const [axis,dir] of [['Y',1],['Y',-1],['X',1],['X',-1]]){
  const half=axis==='Y'?15:20,wall=dir*(ae-half),center=num(wall-dir*R);
  const path=axis==='Y'?[`L X-45 Y${center} R0 FMAX`,'L Z-5 FMAX','L X+45 F500']:[`L X${center} Y-40 R0 FMAX`,'L Z-5 FMAX','L Y+40 F500'];
  const c=play(['TOOL CALL 1 Z S3000 F500','M3',...path],{1:tool}),label=`D${2*R} ae ${ae} wall ${dir>0?'+':'-'}${axis}`;
  const t=check(c,label),pos=q=>axis==='Y'?q.y:q.x,along=q=>axis==='Y'?q.x:q.y,cell=c.VX.dx;
  const onWall=q=>Math.abs(pos(q)-wall)<1.1*cell&&Math.abs(q.n[2])<.5&&Math.abs(along(q))<10&&q.z<-1&&q.z>-4;
  const onFloor=q=>Math.abs(q.z+5)<1.1*cell&&Math.abs(q.n[2])>.9&&Math.abs(along(q))<10&&dir*(wall-pos(q))>1.5*cell&&half-Math.abs(pos(q))>1.5*cell;
  assert.strictEqual(toolsOf(t,onWall),'1',label+': wall in the tool color');
  if(ae>=4) assert.strictEqual(toolsOf(t,onFloor),'1',label+': floor in the tool color');
 }

// ── Floors at any depth, walls on both sides, the front while the tool is in the stock ──
for(const [ap,h] of [[1,12],[2.4,10],[3,15],[5,15],[6,17],[7.5,21],[9,13],[14,30]])
 check(play(['TOOL CALL 1 Z S3000 F500','M3','L X-45 Y+0.7 R0 FMAX',`L Z-${ap} FMAX`,'L X+3 F500'],{1:END},[20,15,h]),`slot Z-${ap} in ${h} mm`);
check(play(['TOOL CALL 1 Z S3000 F500','M3','L X+0 Y+20 R0 FMAX','L Z-4 FMAX','CC X+0 Y+10','C X+0 Y+20 DR+ F500'],{1:END}),'arc');

// ── A finishing pass recolors both walls of the roughed slot ──
{
 const c=play(['TOOL CALL 1 Z S3000 F500','M3','L X-45 Y+0 R0 FMAX','L Z-5 FMAX','L X+45 F500','L Z+20 FMAX',
  'TOOL CALL 2 Z S3000 F500','M3','L X-45 Y+1.5 R0 FMAX','L Z-5 FMAX','L X+45 F500','L Y-1.5','L X-45'],{1:END,2:END});
 const t=check(c,'finishing');
 for(const s of [1,-1]) assert.strictEqual(toolsOf(t,q=>Math.abs(s*q.y-6.5)<1.1*c.VX.dy&&Math.abs(q.n[2])<.5&&Math.abs(q.x)<10&&q.z<-1&&q.z>-4),'2','finished wall '+(s>0?'+Y':'-Y'));
}

// ── Above LCUTS the color still ends (a full ball nose has LCUTS = R2, no collision) ──
{
 const c=play(['TOOL CALL 1 Z S3000 F500','M3','L X-45 Y+0.3 R0 FMAX','L Z-9 FMAX','L X+45 F500'],{1:BALL});
 assert.ok(c.VX.cut.includes(255),'the body removes stock above LCUTS');
 const t=check(c,'ball nose'),wall=q=>Math.abs(q.x)<10&&Math.abs(q.y)<6&&Math.abs(q.n[2])<.5;
 assert.strictEqual(toolsOf(t,q=>wall(q)&&q.z<-6),'1','below LCUTS');
 assert.strictEqual(toolsOf(t,q=>wall(q)&&q.z>-4&&q.z<-1),'0','above LCUTS');
}

// ── Refine: the same color as the live mesh on every triangle ──
const worker=JSON.parse(app.match(/var REFINE_WORKER_CODE = (".*");/)[1]);
function refined(c,finer){
 const v=c.VX;let data,done;
 c._showRefineIndicator=c._hideRefineIndicator=()=>{};c.REFINE_WORKER_CODE='';c._refineWorker=null;c._refineJob=null;
 if(!finer) c.planRefineVoxelGrid=()=>({nx:v.nx,ny:v.ny,nz:v.nz});
 c.Blob=class{};c.URL={createObjectURL:()=>'',revokeObjectURL(){}};c.Worker=class{postMessage(d){data=d;}terminate(){}};
 vm.runInContext(read('core/parser-engine.js').match(/function triggerRefine\(\)\{[\s\S]*?\n\}/)[0],c);c.triggerRefine();
 const w=vm.createContext({console,self:{postMessage(m){if(m.type==='done')done=m;}}});
 vm.runInContext(worker,w);w.self.onmessage({data:structuredClone(data)});
 return {data,colors:new Int32Array(done.colors),verts:new Float32Array(done.verts),norms:new Float32Array(done.norms)};
}
const RED=254,slot=z=>['TOOL CALL 1 Z S3000 F500','M3','L X-45 Y+0 R0 FMAX',`L Z${z} FMAX`,'L X+45 F500'];
for(const [label,body,tools,stock,red] of [
 ['side milling',['TOOL CALL 1 Z S3000 F500','M3','L X-45 Y-10.5 R0 FMAX','L Z-5 FMAX','L X+45 F500'],{1:END}],
 // N-22: the collision must stay red on the whole border of LCUTS and on the holder.
 ['shank above LCUTS',slot(-24),{1:END},[30,20,30],1],
 ['holder collar',['TOOL CALL 1 Z S3000 F500','M3','L X+0 Y+0 R0 FMAX','L Z+2 FMAX','L Z-22 F300'],
  {1:{...END,TYPE:'COUNTERSINK',R:.2,T_ANGLE:90,LCUTS:8,L:16}},[30,20,30],1],
 ['holder on a slot',slot(-25),{1:{...END,L:20,DL:-2,LCUTS:18}},[30,20,30],1]]){
 const c=play(body,tools,stock,red),live=triangles(c),r=refined(c),seen={red:0,stock:0,tool:0};
 assert.strictEqual(r.colors.length,live.length,label+': same surface');
 live.forEach((q,i)=>{
  const at=`${label} X${q.x.toFixed(2)} Y${q.y.toFixed(2)} Z${q.z.toFixed(2)}`,code=r.colors[i];
  // tool -1 = neither stock nor a tool color, i.e. the collision red
  assert.strictEqual(code===RED?-1:code===255?0:code,q.tool,at+': live and Refine color alike');
  if(q.near.has(RED)) assert.strictEqual(code,RED,at+': a collision wins over the tool color');
  if(!q.near.size) assert.strictEqual(code,0,at+': an untouched wall keeps the stock color');
  seen[code===RED?'red':code===0?'stock':'tool']++;
 });
 assert.ok(seen.stock>50&&seen.tool>50&&!!seen.red===!!red,label+' '+JSON.stringify(seen));
}
// N-22: Refine is finer than the live grid and must not inherit its coarse color border.
{
 const c=play(['TOOL CALL 1 Z S3000 F400','M3','L X+0 Y+0 R0 FMAX','L Z+2 FMAX','L Z-12 F300','L Z+20 FMAX'],{1:END},[30,20,30]);
 const {data,colors,verts,norms}=refined(c,true),fine=Math.max(data.dx,data.dy);let top=0;
 assert.ok(fine<c.VX.dx/2,'Refine uses a finer grid');
 for(let t=0;t<colors.length;t++){
  const o=t*9,m=j=>(verts[o+j]+verts[o+3+j]+verts[o+6+j])/3,far=Math.hypot(m(0),m(1));
  if(Math.abs(norms[o+2])<.99||m(2)<-2*data.dz||far<5+2*fine) continue;
  top++;assert.strictEqual(colors[t],0,'top face around the hole at R'+far.toFixed(2));
 }
 assert.ok(top>1000);
}
console.log('cut-surface-color: walls, floors and fronts keep the tool color at every engagement; none above LCUTS');
