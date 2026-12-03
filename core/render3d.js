// render3d — web reference; Android port of the October 2026 audit fixes is pending.

function _scene3dBgColor(){
  return document.documentElement.getAttribute('data-theme')==='light' ? 0xcccdd0 : 0x101113;
}

// Keep stock colors independent of theme: rebuilt chunks must match existing ones.
function _stockRGB(){ return [0.61,0.62,0.65]; }

function _stockHex(){ return 0x9a9da6; }

function _gridColors(){
  return document.documentElement.getAttribute('data-theme')==='light'
    ? [0x898c91, 0xadb0b4]
    : [0x2c2e31, 0x1a1b1d];
}

function _applyGridTheme(grid){
  if(!grid || !grid.geometry) return;
  var colors = _gridColors();
  var attr = grid.geometry.getAttribute('color');
  var divisions = grid.userData.divisions;
  if(!attr || divisions===undefined) return;
  var center = Math.floor(divisions/2);
  for(var i=0;i<=divisions;i++){
    var c = new THREE.Color(i===center ? colors[0] : colors[1]);
    for(var j=0;j<4;j++) attr.setXYZ(i*4+j, c.r, c.g, c.b);
  }
  attr.needsUpdate = true;
}

// ── Edge lines (GitHub #50) ─────────────────────────────────────────────
// Dark, smooth lines at silhouettes, depth steps and sharp creases of solid
// meshes. They are found in screen space, not from mesh edges: the voxel mesh
// is built from binary Marching Cubes, so every smooth wall is a staircase of
// facets 45° apart and every sharp edge is a one-voxel 45° bevel. Mesh-edge
// lines (EdgesGeometry) blacken whole walls and cost seconds per Refine mesh.
// Pass 1 draws the solid meshes once more into a target holding view normal
// (RG) and log depth (BA, 16 bit). Pass 2 writes a 0/1 edge mask:
//  - depth steps: the pixel is clearly nearer than its neighbours (silhouette,
//    hole rim, wall over a floor); the line lies on the nearer surface;
//  - creases: neighbours on one continuous surface differ by more than 65°,
//    either side by side or across one bevel (sampled about one voxel of the
//    shown mesh apart), and both sides continue as faces. 65° stays above the
//    45°/54.7°/60° steps between staircase facets; the face test drops
//    one-voxel ridges. A chamfer wider than a voxel is two 45° creases and
//    gets no line, so its colour band alone marks the edge.
// Pass 3 blends the mask over the frame through a narrow 3x3 filter: the
// jagged one-pixel mask becomes an even, anti-aliased line about 1.3 px wide
// and single-pixel gaps close. Black at 1 px looked harsh, translucent
// shading was too faint, a 1.5 px line too thick (owner, 2026-12-03).
// Off by default; Settings → 3D edges turns it on (owner, 2026-12-03).
// A failure falls back to the plain render.
var EDGE_LINE_HEX = 0x000000;
var EDGES3D = { on:false, failed:false, rt:null, rtMask:null, ndMat:null, maskMat:null, mixMat:null, quad:null, scene:null, cam:null };
try{ EDGES3D.on = localStorage.getItem('tncSimEdges3d') === 'on'; }catch(e){}

function set3dEdges(on){
  EDGES3D.on = !!on;
  try{ localStorage.setItem('tncSimEdges3d', EDGES3D.on ? 'on' : 'off'); }catch(e){}
  if(typeof THREE_OK!=='undefined' && THREE_OK && renderer && scene && camera) render3dFrame();
}

function _edges3dDispose(){
  try{
    if(EDGES3D.rt) EDGES3D.rt.dispose();
    if(EDGES3D.rtMask) EDGES3D.rtMask.dispose();
    if(EDGES3D.ndMat) EDGES3D.ndMat.dispose();
    if(EDGES3D.maskMat) EDGES3D.maskMat.dispose();
    if(EDGES3D.mixMat) EDGES3D.mixMat.dispose();
    if(EDGES3D.quad) EDGES3D.quad.geometry.dispose();
  }catch(e){}
  EDGES3D.rt = EDGES3D.rtMask = EDGES3D.ndMat = EDGES3D.maskMat = EDGES3D.mixMat = null;
  EDGES3D.quad = EDGES3D.scene = EDGES3D.cam = null;
}

var _EDGE_QUAD_VS = [
  'varying vec2 vUv;',
  'void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
].join('\n');

function _edges3dTarget(depth){
  var t = new THREE.WebGLRenderTarget(1, 1, {
    minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter,
    format:THREE.RGBAFormat, depthBuffer:depth, stencilBuffer:false
  });
  t.texture.generateMipmaps = false;
  return t;
}

function _edges3dInit(){
  // Log depth packed into two 8-bit channels needs highp in the fragment stage.
  if(renderer.capabilities && renderer.capabilities.precision !== 'highp'){ EDGES3D.failed = true; return false; }
  EDGES3D.rt = _edges3dTarget(true);
  EDGES3D.rtMask = _edges3dTarget(false);
  EDGES3D.ndMat = new THREE.ShaderMaterial({
    uniforms:{ uNear:{value:0.1}, uLogRange:{value:1} },
    vertexShader:[
      'varying vec3 vN;',
      'varying float vZ;',
      'void main(){',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vN = normalMatrix * normal;',
      '  vZ = -mv.z;',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader:[
      'uniform float uNear;',
      'uniform float uLogRange;',
      'varying vec3 vN;',
      'varying float vZ;',
      'void main(){',
      '  vec3 n = normalize(vN);',
      '  if(!gl_FrontFacing) n = -n;',
      '  float d = floor(clamp(log(max(vZ, uNear) / uNear) / uLogRange, 0.0, 1.0) * 65535.0);',
      '  float hi = floor(d / 256.0);',
      '  gl_FragColor = vec4(n.xy * 0.5 + 0.5, hi / 255.0, (d - hi * 256.0) / 255.0);',
      '}'
    ].join('\n'),
    side:THREE.DoubleSide
  });
  EDGES3D.maskMat = new THREE.ShaderMaterial({
    uniforms:{
      tND:{value:EDGES3D.rt.texture}, uTexel:{value:new THREE.Vector2(1, 1)},
      uNear:{value:0.1}, uLogRange:{value:1}, uPx:{value:1}, uVoxelFocal:{value:0},
      uDepthT:{value:0.01}, uCosT:{value:Math.cos(65*Math.PI/180)}, uCosB:{value:Math.cos(25*Math.PI/180)}
    },
    vertexShader:_EDGE_QUAD_VS,
    fragmentShader:[
      'uniform sampler2D tND;',
      'uniform vec2 uTexel;',
      'uniform float uNear, uLogRange, uPx, uVoxelFocal, uDepthT, uCosT, uCosB;',
      'varying vec2 vUv;',
      'bool isBg(vec4 t){ return t.b > 0.999 && t.a > 0.999; }',
      'float zOf(vec4 t){ return uNear * exp((t.b * 65280.0 + t.a * 255.0) / 65535.0 * uLogRange); }',
      'vec3 nOf(vec4 t){ vec2 xy = t.rg * 2.0 - 1.0; return vec3(xy, sqrt(max(0.0, 1.0 - dot(xy, xy)))); }',
      // Both sides of a crease must be faces: the sample twice as far out has
      // the same normal. A one-voxel ridge left on a wall by live cutting has
      // two 45° facets 90° apart, but neither continues, so it draws no line.
      'bool face(vec4 a, vec4 a2){ return !isBg(a2) && dot(nOf(a), nOf(a2)) > uCosB; }',
      // Crease across a bevel: both ends of the bevel differ strongly and the
      // centre differs from both, so a flat face beside the edge stays clean.
      'bool across(vec4 a, vec4 b, vec4 a2, vec4 b2, vec3 nc, float zc){',
      '  if(isBg(a) || isBg(b)) return false;',
      '  if(abs(zOf(a) + zOf(b) - 2.0 * zc) > uDepthT * zc) return false;',
      '  vec3 na = nOf(a), nb = nOf(b);',
      '  if(dot(na, nb) >= uCosT || max(dot(nc, na), dot(nc, nb)) >= uCosB) return false;',
      '  return face(a, a2) && face(b, b2);',
      '}',
      // Crease between direct neighbours on one continuous surface.
      'bool beside(vec4 back, vec4 a, vec4 a2, vec4 c, vec3 nc, float zc){',
      '  if(isBg(a) || abs(zOf(a) - zc) > uDepthT * zc) return false;',
      '  return dot(nc, nOf(a)) < uCosT && face(c, back) && face(a, a2);',
      '}',
      'void main(){',
      '  vec4 tc = texture2D(tND, vUv);',
      '  if(isBg(tc)){ gl_FragColor = vec4(0.0); return; }',
      '  float zc = zOf(tc);',
      '  vec3 nc = nOf(tc);',
      '  vec2 ox = vec2(uTexel.x * uPx, 0.0), oy = vec2(0.0, uTexel.y * uPx);',
      '  vec4 tl = texture2D(tND, vUv - ox), tr = texture2D(tND, vUv + ox);',
      '  vec4 td = texture2D(tND, vUv - oy), tu = texture2D(tND, vUv + oy);',
      '  float s = max(zOf(tl) + zOf(tr), zOf(td) + zOf(tu)) - 2.0 * zc;',
      '  bool edge = s > uDepthT * zc',
      '      || beside(tl, tr, texture2D(tND, vUv + 2.0 * ox), tc, nc, zc)',
      '      || beside(td, tu, texture2D(tND, vUv + 2.0 * oy), tc, nc, zc);',
      '  if(!edge){',
      // uVoxelFocal / zc is the voxel size in buffer pixels at this depth.
      '    float k = clamp(ceil(uVoxelFocal / zc), uPx, 4.0 * uPx);',
      '    vec2 kx = vec2(uTexel.x * k, 0.0), ky = vec2(0.0, uTexel.y * k);',
      '    edge = across(texture2D(tND, vUv - kx), texture2D(tND, vUv + kx),',
      '                  texture2D(tND, vUv - 2.0 * kx), texture2D(tND, vUv + 2.0 * kx), nc, zc)',
      '        || across(texture2D(tND, vUv - ky), texture2D(tND, vUv + ky),',
      '                  texture2D(tND, vUv - 2.0 * ky), texture2D(tND, vUv + 2.0 * ky), nc, zc);',
      '  }',
      '  gl_FragColor = vec4(edge ? 1.0 : 0.0, 0.0, 0.0, 1.0);',
      '}'
    ].join('\n'),
    depthTest:false, depthWrite:false
  });
  EDGES3D.mixMat = new THREE.ShaderMaterial({
    uniforms:{
      tMask:{value:EDGES3D.rtMask.texture}, uTexel:{value:new THREE.Vector2(1, 1)}, uPx:{value:1},
      // uSide: weight of the 4 side samples (corners get half). A straight
      // one-pixel mask line gets 1.0 on the line and 2s/(1+2s) beside it:
      // 0.5 at s = 0.5 looked too thick, s = 0.2 gives 0.29 (owner, 2026-12-03).
      uColor:{value:new THREE.Color(EDGE_LINE_HEX)}, uAlpha:{value:0.9}, uSide:{value:0.2}
    },
    vertexShader:_EDGE_QUAD_VS,
    fragmentShader:[
      'uniform sampler2D tMask;',
      'uniform vec2 uTexel;',
      'uniform float uPx, uAlpha, uSide;',
      'uniform vec3 uColor;',
      'varying vec2 vUv;',
      'float m(float x, float y){ return texture2D(tMask, vUv + vec2(x, y) * uTexel * uPx).r; }',
      'void main(){',
      '  float a = m(0.0, 0.0)',
      '    + uSide * (m(-1.0, 0.0) + m(1.0, 0.0) + m(0.0, -1.0) + m(0.0, 1.0))',
      '    + 0.5 * uSide * (m(-1.0, -1.0) + m(1.0, -1.0) + m(-1.0, 1.0) + m(1.0, 1.0));',
      '  a = min(1.0, a / (1.0 + 2.0 * uSide));',
      '  if(a < 0.02) discard;',
      '  gl_FragColor = vec4(uColor, a * uAlpha);',
      '}'
    ].join('\n'),
    depthTest:false, depthWrite:false, transparent:true
  });
  EDGES3D.scene = new THREE.Scene();
  EDGES3D.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), EDGES3D.maskMat);
  EDGES3D.quad.frustumCulled = false;
  EDGES3D.scene.add(EDGES3D.quad);
  EDGES3D.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return true;
}

var _edges3dHidden = [], _edges3dSize = null, _edges3dClear = null;

// Only opaque lit solids take part; lines, sprites, markers and anything
// without normals are hidden for the normal/depth pass.
function _edges3dCollect(obj){
  if(obj === scene) return;
  if(obj.isMesh){
    var m = obj.material, g = obj.geometry;
    if(m && !Array.isArray(m) && !m.transparent && !m.isMeshBasicMaterial
        && g && g.getAttribute && g.getAttribute('normal')) return;
  } else if(!obj.isLine && !obj.isPoints && !obj.isSprite) return;
  _edges3dHidden.push(obj);
}

// Voxel cell of the mesh on screen: the Refine grid once its mesh replaced
// the live chunks, otherwise the live grid.
function _edges3dCell(){
  if(typeof VX==='undefined' || !VX || !VX.dx) return 0;
  if(!VX.chunked && VX.refineCell) return VX.refineCell;
  return Math.max(VX.dx, VX.dy, VX.dz);
}

// Passes 1 and 2: normal/depth target, then the edge mask.
function _edges3dPass(){
  if(!EDGES3D.rt && !_edges3dInit()) return false;
  if(!_edges3dSize){ _edges3dSize = new THREE.Vector2(); _edges3dClear = new THREE.Color(); }
  renderer.getDrawingBufferSize(_edges3dSize);
  var w = Math.max(1, _edges3dSize.x), h = Math.max(1, _edges3dSize.y);
  if(EDGES3D.rt.width !== w || EDGES3D.rt.height !== h){ EDGES3D.rt.setSize(w, h); EDGES3D.rtMask.setSize(w, h); }
  var logRange = Math.log(camera.far / camera.near);
  var px = Math.max(1, Math.round(renderer.getPixelRatio()));
  EDGES3D.ndMat.uniforms.uNear.value = camera.near;
  EDGES3D.ndMat.uniforms.uLogRange.value = logRange;
  var u = EDGES3D.maskMat.uniforms;
  u.uNear.value = camera.near;
  u.uLogRange.value = logRange;
  u.uTexel.value.set(1/w, 1/h);
  u.uPx.value = px;
  u.uVoxelFocal.value = _edges3dCell() * h / (2 * Math.tan(camera.fov * Math.PI / 360));
  EDGES3D.mixMat.uniforms.uTexel.value.set(1/w, 1/h);
  EDGES3D.mixMat.uniforms.uPx.value = px;

  _edges3dHidden.length = 0;
  scene.traverseVisible(_edges3dCollect);
  var bg = scene.background, alpha = renderer.getClearAlpha();
  renderer.getClearColor(_edges3dClear);
  try{
    for(var i=0;i<_edges3dHidden.length;i++) _edges3dHidden[i].visible = false;
    scene.background = null;
    scene.overrideMaterial = EDGES3D.ndMat;
    renderer.setRenderTarget(EDGES3D.rt);
    renderer.setClearColor(0x8080ff, 1);   // normal (0,0,1), depth = far
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    EDGES3D.quad.material = EDGES3D.maskMat;   // writes every pixel
    renderer.setRenderTarget(EDGES3D.rtMask);
    renderer.render(EDGES3D.scene, EDGES3D.cam);
  } finally {
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    scene.background = bg;
    renderer.setClearColor(_edges3dClear, alpha);
    for(var j=0;j<_edges3dHidden.length;j++) _edges3dHidden[j].visible = true;
    _edges3dHidden.length = 0;
  }
  return true;
}

// The only way the 3D view is painted: scene, then edge lines on top (pass 3).
function render3dFrame(){
  var withEdges = false;
  if(EDGES3D.on && !EDGES3D.failed){
    try{ withEdges = _edges3dPass(); }
    catch(e){ EDGES3D.failed = true; console.warn('3D edge lines disabled:', e); _edges3dDispose(); }
  }
  renderer.render(scene, camera);
  if(!withEdges) return;
  var auto = renderer.autoClear;
  renderer.autoClear = false;
  EDGES3D.quad.material = EDGES3D.mixMat;
  try{ renderer.render(EDGES3D.scene, EDGES3D.cam); }
  finally{ renderer.autoClear = auto; }
}

function show3DError(msg){
  try{
    if(!view3dEl) return;
    // clear any partial canvas
    var c = view3dEl.querySelector('canvas'); if(c) c.remove();
    var box = document.getElementById('view3dError');
    if(!box){
      box = document.createElement('div');
      box.id = 'view3dError';
      box.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;'
        + 'justify-content:center;text-align:center;padding:24px;box-sizing:border-box;'
        + 'font-family:var(--mono);font-size:13px;line-height:1.6;color:var(--text2);'
        + 'background:var(--bg);z-index:2;';
      view3dEl.appendChild(box);
    }
    box.innerHTML = '<div><div style="font-size:22px;margin-bottom:10px;">\u26A0\uFE0F</div>'
      + '<div>' + (msg||'3D view is not available on this device.') + '</div></div>';
    box.style.display = 'flex';
  }catch(e){}
}

function hide3DError(){
  var box = document.getElementById('view3dError');
  if(box) box.style.display = 'none';
}

function init3D(){
  if(!THREE_OK){
    show3DError('Could not load the 3D engine. Check your internet connection once, then reload \u2014 the 3D files are cached for offline use afterwards. The editor and lessons work regardless.');
    return;
  }
  scene = new THREE.Scene();
  scene.background = new THREE.Color(_scene3dBgColor());

  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  camera.up.set(0,0,1);

  // Create the WebGL renderer defensively. Some mobile GPUs/drivers reject a
  // 'high-performance' context (returns null) even though a default WebGL
  // context works fine. Worse, some devices (notably Xiaomi/HyperOS) create the
  // context and then kill it moments later due to aggressive GPU/memory
  // management — the "3D flashes then disappears" symptom. To reduce that we do
  // NOT request 'high-performance' on touch devices (it makes such systems more
  // aggressive), keep the pixel ratio modest, and handle context loss/restore.
  var _touch = (('ontouchstart' in window) || (navigator.maxTouchPoints > 0));
  renderer = null;
  var _rOpts = _touch
    ? [ {antialias:true}, {antialias:false}, {antialias:false, failIfMajorPerformanceCaveat:false} ]
    : [ {antialias:true, powerPreference:'high-performance'}, {antialias:true}, {antialias:false} ];
  for(var _oi=0; _oi<_rOpts.length && !renderer; _oi++){
    try{
      var _r = new THREE.WebGLRenderer(_rOpts[_oi]);
      if(_r && _r.getContext && _r.getContext()) renderer = _r;
    }catch(_e){ renderer = null; }
  }
  if(!renderer){
    show3DError('3D view could not start on this device. Try updating the app or your device, or enable hardware acceleration / WebGL. The editor and lessons still work.');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, _touch ? 1.5 : 2));
  // Prevent the browser from hijacking orbit/pinch gestures as page scroll/zoom on mobile.
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.webkitTapHighlightColor = 'transparent';
  view3dEl.appendChild(renderer.domElement);

  // Context loss handling. On some devices the GPU context drops briefly and the
  // browser can restore it. Rather than immediately showing a scary error, pause
  // rendering and wait: if it comes back within a couple of seconds, rebuild the
  // scene and carry on; only if it stays lost do we tell the user.
  glContextLost = false;
  var _lostTimer = null;
  renderer.domElement.addEventListener('webglcontextlost', function(ev){
    ev.preventDefault();               // required so the browser will try to restore
    glContextLost = true;
    if(_lostTimer) clearTimeout(_lostTimer);
    _lostTimer = setTimeout(function(){
      if(glContextLost) show3DError('3D rendering was interrupted on this device. Reload to try again \u2014 the editor and lessons keep working.');
    }, 2500);
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', function(){
    glContextLost = false;
    if(_lostTimer){ clearTimeout(_lostTimer); _lostTimer = null; }
    hide3DError();
    try{
      // Re-upload GPU resources and repaint. Rebuilding the current program's
      // scene is the safest way to get valid buffers back after a restore.
      if(prog && typeof buildScene==='function') buildScene(prog);
      // GPU objects of the outline pass died with the context; rebuild them.
      _edges3dDispose();
      if(scene && camera) render3dFrame();
    }catch(e){}
  }, false);

  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.addEventListener('change', function(){ controls._changed = true; setTimeout(function(){ controls._changed = false; }, 200); });

  // Hemisphere light — cheap, gives good ambient gradient
  var hemi = new THREE.HemisphereLight(0xd0e0ff, 0x302010, 0.7);
  scene.add(hemi);
  // Single strong key light
  var dir = new THREE.DirectionalLight(0xffffff, 1.0);
  dir.position.set(1.2, -0.8, 2.0);
  scene.add(dir);

  // tool — built from tool library params
  toolGroup = new THREE.Group();
  buildToolMesh();
  scene.add(toolGroup);

  // ATC — second tool group for swap animation
  atcArm = new THREE.Group(); // pivot group that rotates
  atcArm.visible = false;
  scene.add(atcArm);

  feedBuf = makeBuf(8000, 0xe8530a, 1.0);
  rapidBuf = makeBuf(4000, 0x4a9eff, 0.5);
  scene.add(feedBuf.seg);
  scene.add(rapidBuf.seg);

  window.addEventListener('resize', function(){ onResize(); syncScrollToLineNums(); });
}

function _showRefineIndicator(text){
  var el = document.getElementById('refineIndicator');
  var txt = document.getElementById('refineIndicatorText');
  if(el) el.style.display='flex';
  if(txt && text) txt.textContent = text;
}

function _hideRefineIndicator(){
  var el = document.getElementById('refineIndicator');
  if(el) el.style.display='none';
}

function _runRefineMainThread(d, job){
  if(!isCurrentRefine(job)) return;
  // Execute REFINE_WORKER_CODE logic synchronously on the main thread.
  updateStatus('\u2699\ufe0f Refining (main thread)\u2026', false);
  // Inject a fake self.postMessage so we can reuse worker code
  var _results = null;
  var _fakeProgress = function(pct){ updateStatus('\u2699\ufe0f Refining\u2026 '+pct+'%', false); _showRefineIndicator('Refining mesh\u2026 '+pct+'%'); };
  try {
    var _fakeself = {
      onmessage: null,
      postMessage: function(msg){
        if(!isCurrentRefine(job)) return;
        if(msg.type==='progress') _fakeProgress(msg.pct);
        else if(msg.type==='done') _results = msg;
      }
    };
    // Execute worker code with fake self
    var _code = REFINE_WORKER_CODE.replace(/\bself\.postMessage\b/g,'_fakeself.postMessage').replace(/\bself\.onmessage\s*=/,'_fakeself.onmessage=');
    eval(_code);
    if(_fakeself.onmessage) _fakeself.onmessage({data: d});
    if(_results && isCurrentRefine(job)){
      _applyRefinedMesh(new Float32Array(_results.verts), new Float32Array(_results.norms), new Int32Array(_results.colors));
      _refineJob=null;
      var btn2=document.getElementById('refineBtnCanvas');
      if(btn2){ btn2.disabled=false; btn2.textContent='\u2713 Refined'; }
      _hideRefineIndicator();
      updateStatus(_refineDoneText(job,'main thread'), false);
    }
  } catch(err){
    if(!isCurrentRefine(job)) return;
    _refineJob=null;
    console.error('Main thread refine failed:', err);
    updateStatus('Refine failed: '+err.message, false);
    _hideRefineIndicator();
    var btn2=document.getElementById('refineBtnCanvas');
    if(btn2){ btn2.disabled=false; btn2.textContent='\u25C6 Refine'; }
  }
}

// vertsArr/normsArr are the worker's typed arrays and are used as they are; its
// normals are already the flat face normals of this non-indexed mesh.
function _applyRefinedMesh(vertsArr, normsArr, triColors){
  if(!THREE_OK || !scene) return;
  if(VX && VX.mesh){ scene.remove(VX.mesh); vxDisposeObject(VX.mesh,true); }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertsArr, 3));
  geo.setAttribute('normal',   new THREE.BufferAttribute(normsArr, 3));
  // color each triangle from triColors (toolNum per triangle, 0=uncut)
  var nTri = triColors ? triColors.length : 0, stock = _stockRGB();
  var colors = new Float32Array(nTri*9);
  for(var ti=0, o=0; ti<nTri; ti++, o+=9){
    var toolNum = triColors[ti], rgb = stock;
    if(toolNum>0 && toolNum<255) rgb = TOOL_CUT_COLORS[(toolNum-1)%TOOL_CUT_COLORS.length];
    colors[o]=colors[o+3]=colors[o+6]=rgb[0];
    colors[o+1]=colors[o+4]=colors[o+7]=rgb[1];
    colors[o+2]=colors[o+5]=colors[o+8]=rgb[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  var mat = new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide});
  var mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  if(VX){ VX.mesh=mesh; VX.chunks=null; VX.material=null; VX.chunked=false; }
  scene.add(mesh);
  if(blockMesh) blockMesh.visible = false;
  if(blockEdges) blockEdges.visible = false;
  if(typeof applyStockVisibility==='function') applyStockVisibility();
}

function buildScene(prog){
  if(!THREE_OK || !renderer || !controls) return;
  var min = prog.viewMin || prog.blkMin, max = prog.viewMax || prog.blkMax;
  var w = max.x-min.x, d = max.y-min.y, h = max.z-min.z;

  if(blockMesh){ scene.remove(blockMesh); if(blockMesh.geometry) blockMesh.geometry.dispose(); }
  if(blockEdges){
    scene.remove(blockEdges);
    if(blockEdges.geometry) blockEdges.geometry.dispose();
    else if(blockEdges.traverse) blockEdges.traverse(function(obj){ if(obj.geometry) obj.geometry.dispose(); });
  }
  blockMesh=null; blockEdges=null;

  // solid block visible before first cut
  if(prog.hasStock!==false && prog.blkCyl){
    var cyl = prog.blkCyl;
    var cylH = cyl.zMax - cyl.zMin;
    var bg = new THREE.CylinderGeometry(cyl.r, cyl.r, cylH, 64);
    bg.rotateX(Math.PI/2); // Y-up → Z-up
    bg.translate(cyl.cx, cyl.cy, cyl.zMin + cylH/2);
    blockMesh = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({color:_stockHex()}));
    scene.add(blockMesh);
    // edge circle outlines (top + bottom)
    var edgeMat = new THREE.LineBasicMaterial({color:EDGE_LINE_HEX});
    var pts = [];
    for(var ei=0;ei<=64;ei++) pts.push(new THREE.Vector3(cyl.cx+cyl.r*Math.cos(ei/64*Math.PI*2), cyl.cy+cyl.r*Math.sin(ei/64*Math.PI*2), cyl.zMin));
    var edgeGeoB = new THREE.BufferGeometry().setFromPoints(pts);
    var ptsT = pts.map(function(p){ return new THREE.Vector3(p.x,p.y,cyl.zMax); });
    var edgeGeoT = new THREE.BufferGeometry().setFromPoints(ptsT);
    blockEdges = new THREE.Group();
    blockEdges.add(new THREE.Line(edgeGeoB, edgeMat));
    blockEdges.add(new THREE.Line(edgeGeoT, edgeMat));
    scene.add(blockEdges);
  } else if(prog.hasStock!==false) {
    var stockMin=prog.blkMin, stockMax=prog.blkMax;
    var stockW=stockMax.x-stockMin.x, stockD=stockMax.y-stockMin.y, stockH=stockMax.z-stockMin.z;
    var bg = new THREE.BoxGeometry(stockW, stockD, stockH);
    bg.translate(stockMin.x+stockW/2, stockMin.y+stockD/2, stockMin.z+stockH/2);
    blockMesh = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({color:_stockHex()}));
    scene.add(blockMesh);
    blockEdges = new THREE.LineSegments(new THREE.EdgesGeometry(bg), new THREE.LineBasicMaterial({color:EDGE_LINE_HEX}));
    scene.add(blockEdges);
  }
  // voxel init — MC mesh will replace blockMesh immediately
  if(prog.hasStock!==false) vxInit(prog);
  else {
    if(VX&&VX.mesh){ scene.remove(VX.mesh); vxDisposeObject(VX.mesh,true); }
    VX=null;
    var refineBtn=document.getElementById('refineBtnCanvas');
    if(refineBtn) refineBtn.style.display='none';
  }
  if(blockMesh) blockMesh.visible=false; // always hide — voxel mesh takes over
  if(typeof applyStockVisibility==='function') applyStockVisibility();


  // table grid at Z=min.z
  if(scene.userData.grid){ scene.remove(scene.userData.grid); }
  var gridSize = Math.max(w,d)*2;
  // Bound only the rendered guide lines; voxel and collision detail are
  // independent from this visual table grid.
  var gridDivisions = Math.max(2,Math.min(400,Math.round(gridSize/10)));
  var gridColors = _gridColors();
  var grid = new THREE.GridHelper(gridSize, gridDivisions, gridColors[0], gridColors[1]);
  grid.userData.divisions = gridDivisions;
  grid.rotation.x = Math.PI/2;
  grid.position.set(min.x+w/2, min.y+d/2, min.z);
  scene.add(grid);
  scene.userData.grid = grid;

  // Axes at grid corner with X Y Z labels
  if(scene.userData.axisGroup){
    scene.userData.axisGroup.children.slice().forEach(function(c){ scene.userData.axisGroup.remove(c); });
    scene.remove(scene.userData.axisGroup);
  }
  var axLen = Math.max(w,d)*0.3 + 20;
  var gridHalf = gridSize/2;
  var axOrigin = {x: min.x+w/2 - gridHalf, y: min.y+d/2 - gridHalf, z: min.z};
  // snap to nearest grid line for clean look
  var axLen_z = Math.min(axLen*0.5, (max.z-min.z)*0.4 + 10);
  var axGroup = new THREE.Group();
  axGroup.position.set(axOrigin.x, axOrigin.y, axOrigin.z);

  // axis lines (only positive direction)
  var mkLine = function(x2,y2,z2,col){
    var geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0), new THREE.Vector3(x2,y2,z2)]);
    return new THREE.Line(geo, new THREE.LineBasicMaterial({color:col}));
  };
  axGroup.add(mkLine(axLen,0,0,0xff3333));
  axGroup.add(mkLine(0,axLen,0,0x33cc33));
  axGroup.add(mkLine(0,0,axLen_z,0x3388ff));


  // labels as canvas sprites
  var mkLabel = function(text, color, x, y, z){
    var canvas = document.createElement('canvas');
    canvas.width=64; canvas.height=64;
    var ctx2 = canvas.getContext('2d');
    ctx2.fillStyle = color;
    ctx2.font = 'bold 44px sans-serif';
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'middle';
    ctx2.fillText(text, 32, 32);
    var tex = new THREE.CanvasTexture(canvas);
    var mat = new THREE.SpriteMaterial({map:tex, depthTest:false});
    var sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(axLen*0.18, axLen*0.18, 1);
    return sprite;
  };
  axGroup.add(mkLabel('X','#ff4444', axLen*1.12, 0, 0));
  axGroup.add(mkLabel('Y','#44dd44', 0, axLen*1.12, 0));
  axGroup.add(mkLabel('Z','#4499ff', 0, 0, axLen_z*1.2));


  scene.add(axGroup);
  scene.userData.axisGroup = axGroup;

  // camera framing
  var cx=min.x+w/2, cy=min.y+d/2, cz=min.z+h/2;
  controls.target.set(cx, cy, cz);
  var dist = Math.max(w,d,h)*1.9 + 60;
  camera.position.set(cx+dist*0.8, cy-dist, cz+dist*0.7);
  // The old fixed 5000 far plane clipped otherwise valid large workpieces.
  camera.far=Math.max(5000,dist*4);
  camera.updateProjectionMatrix();
  controls.update();

  bufClear(feedBuf); bufClear(rapidBuf);
  onResize();
}
