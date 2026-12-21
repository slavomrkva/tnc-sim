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

// ── 3D cross-section & camera projection/presets (M4) ───────────────────
var SECTION = { on:false, axis:'x', pos:0, flip:false, plane:null };
var _sectionUniforms = { uSectionOn:{value:0}, uSectionColor:null };
var _sectionPlanes = [null];
var _perspCam = null, _orthoCam = null, _viewDist = 200, _orthoHalfH = 100;
var _edges3dPlane = null;

function _sectionNormalSign(){
  // Default ISO sits at +X, -Y, +Z, so keep the opposite half on each axis.
  var s = SECTION.axis === 'y' ? 1 : -1;
  return SECTION.flip ? -s : s;
}

function sectionPlane(){
  var s = _sectionNormalSign();
  var nx = SECTION.axis === 'x' ? s : 0;
  var ny = SECTION.axis === 'y' ? s : 0;
  var nz = SECTION.axis === 'z' ? s : 0;
  var c = -s * SECTION.pos;
  if(!SECTION.plane && typeof THREE !== 'undefined' && THREE && THREE.Plane){
    SECTION.plane = new THREE.Plane();
  }
  if(SECTION.plane){
    SECTION.plane.normal.set(nx, ny, nz);
    SECTION.plane.constant = c;
    return SECTION.plane;
  }
  return { normal:{x:nx, y:ny, z:nz}, constant:c };
}

function sectionKeeps(pt){
  if(!SECTION.on || !pt) return true;
  var pl = sectionPlane();
  return pl.normal.x * pt.x + pl.normal.y * pt.y + pl.normal.z * pt.z + pl.constant >= -1e-6;
}

function _sectionBounds(axis){
  var a = axis || SECTION.axis || 'x';
  if(typeof prog !== 'undefined' && prog && prog.blkMin && prog.blkMax){
    var mn = prog.blkMin[a], mx = prog.blkMax[a];
    if(typeof mn === 'number' && typeof mx === 'number' && isFinite(mn) && isFinite(mx)){
      return mn <= mx ? { min:mn, max:mx } : { min:mx, max:mn };
    }
  }
  return { min:-50, max:50 };
}

function _sectionMid(axis){
  var b = _sectionBounds(axis);
  return Math.round(((b.min + b.max) / 2) * 10) / 10;
}

function _sectionUpdateUI(){
  if(typeof document === 'undefined' || !document || !document.getElementById) return;
  var btn = document.getElementById('sectionBtn');
  if(btn){
    btn.style.borderColor = SECTION.on ? 'var(--accent)' : 'var(--border)';
    btn.style.color       = SECTION.on ? 'var(--accent)' : 'var(--text3)';
    if(btn.setAttribute) btn.setAttribute('aria-pressed', String(SECTION.on));
  }
  var panel = document.getElementById('sectionPanel');
  var in3d = (typeof curView === 'undefined' || curView === '3d');
  if(panel){
    panel.style.display = (SECTION.on && in3d) ? '' : 'none';
    if(panel.querySelectorAll){
      var axBtns = panel.querySelectorAll('[data-section-axis]');
      for(var i=0; i<axBtns.length; i++){
        var isCur = axBtns[i].getAttribute('data-section-axis') === SECTION.axis;
        axBtns[i].classList.toggle('active', isCur);
        axBtns[i].setAttribute('aria-pressed', String(isCur));
      }
    }
  }
  var b = _sectionBounds(SECTION.axis);
  var slider = document.getElementById('sectionSlider');
  if(slider){
    slider.min = String(b.min);
    slider.max = String(b.max);
    slider.step = '0.1';
    slider.value = String(SECTION.pos);
  }
  var valEl = document.getElementById('sectionValue');
  if(valEl) valEl.textContent = SECTION.pos.toFixed(1) + ' mm';
  var flipBtn = document.getElementById('sectionFlipBtn');
  if(flipBtn){
    if(flipBtn.classList) flipBtn.classList.toggle('active', !!SECTION.flip);
    if(flipBtn.setAttribute) flipBtn.setAttribute('aria-pressed', String(!!SECTION.flip));
  }
}

function _sectionRepaint(){
  if(typeof THREE_OK !== 'undefined' && THREE_OK && renderer && scene && camera) render3dFrame();
}

function toggleSection(){
  if(!SECTION.on){
    if(typeof prog !== 'undefined' && prog && prog.hasStock === false) return;
    if(typeof stockVisible !== 'undefined' && !stockVisible) return;
    if(!SECTION._hasPos){
      SECTION.pos = _sectionMid(SECTION.axis);
      SECTION._hasPos = true;
    }
  }
  SECTION.on = !SECTION.on;
  _sectionUpdateUI();
  _sectionRepaint();
}

function setSectionAxis(axis){
  if(axis !== 'x' && axis !== 'y' && axis !== 'z') return;
  SECTION.axis = axis;
  SECTION.pos = _sectionMid(axis);
  SECTION._hasPos = true;
  _sectionUpdateUI();
  _sectionRepaint();
}

function setSectionPos(value){
  var v = parseFloat(value);
  if(isNaN(v)) return;
  if(typeof prog !== 'undefined' && prog && prog.blkMin && prog.blkMax){
    var b = _sectionBounds(SECTION.axis);
    if(v < b.min) v = b.min;
    if(v > b.max) v = b.max;
  }
  SECTION.pos = v;
  SECTION._hasPos = true;
  _sectionUpdateUI();
  _sectionRepaint();
}

function flipSection(){
  SECTION.flip = !SECTION.flip;
  _sectionUpdateUI();
  _sectionRepaint();
}

function _sectionHookMaterial(mat, isVoxel){
  if(!mat) return;
  if(!_sectionUniforms.uSectionColor && typeof THREE !== 'undefined' && THREE && THREE.Color){
    _sectionUniforms.uSectionColor = { value: new THREE.Color(0x7f8ea3) };
  }
  if(!mat._sectionHooked){
    mat._sectionHooked = true;
    // Voxel meshes have reversed winding (gl_FrontFacing is inside); blockMesh is normal.
    mat._sectionInsideUniform = { value: isVoxel ? 1.0 : -1.0 };
    if(!isVoxel && typeof THREE !== 'undefined' && THREE && THREE.DoubleSide !== undefined){
      mat.side = THREE.DoubleSide;
    }
    mat.customProgramCacheKey = function(){ return 'tnc_section_lambert'; };
    mat.onBeforeCompile = function(shader){
      shader.uniforms.uSectionOn = _sectionUniforms.uSectionOn;
      shader.uniforms.uSectionColor = _sectionUniforms.uSectionColor;
      shader.uniforms.uSectionInside = mat._sectionInsideUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>',
          '#include <common>\nuniform float uSectionOn;\nuniform float uSectionInside;\nuniform vec3 uSectionColor;')
        .replace('#include <dithering_fragment>',
          '#include <dithering_fragment>\nif(uSectionOn > 0.5 && (uSectionInside > 0.0 ? gl_FrontFacing : !gl_FrontFacing)){ gl_FragColor = vec4(uSectionColor, 1.0); }');
    };
  }
}

function _sectionSync(){
  if(typeof renderer !== 'undefined' && renderer && SECTION.on){
    renderer.localClippingEnabled = true;
  }
  _sectionUniforms.uSectionOn.value = SECTION.on ? 1.0 : 0.0;
  // The cut face keeps the depth of the far wall, so the table grid just below
  // the stock would shine through it. Paint the grid first and without depth.
  var grid = (typeof scene !== 'undefined' && scene && scene.userData) ? scene.userData.grid : null;
  if(grid && grid.material){
    grid.renderOrder = SECTION.on ? -1 : 0;
    grid.material.depthWrite = !SECTION.on;
  }
  var planes = null;
  if(SECTION.on){
    _sectionPlanes[0] = sectionPlane();
    planes = _sectionPlanes;
  }
  if(typeof VX !== 'undefined' && VX){
    if(VX.material){
      _sectionHookMaterial(VX.material, true);
      VX.material.clippingPlanes = planes;
    }
    if(VX.mesh && VX.mesh.material){
      _sectionHookMaterial(VX.mesh.material, true);
      VX.mesh.material.clippingPlanes = planes;
    }
  }
  if(typeof blockMesh !== 'undefined' && blockMesh && blockMesh.material){
    _sectionHookMaterial(blockMesh.material, false);
    blockMesh.material.clippingPlanes = planes;
  }
  if(typeof blockEdges !== 'undefined' && blockEdges){
    if(blockEdges.material){
      blockEdges.material.clippingPlanes = planes;
    } else if(blockEdges.children){
      for(var i=0; i<blockEdges.children.length; i++){
        if(blockEdges.children[i].material) blockEdges.children[i].material.clippingPlanes = planes;
      }
    }
  }
}

function _cameraAspect(){
  if(typeof view3dEl !== 'undefined' && view3dEl && view3dEl.clientWidth && view3dEl.clientHeight){
    return view3dEl.clientWidth / view3dEl.clientHeight;
  }
  if(_perspCam && _perspCam.aspect > 0) return _perspCam.aspect;
  if(typeof camera !== 'undefined' && camera && camera.aspect > 0) return camera.aspect;
  return 1;
}

function _updateCamerasAspect(aspect){
  if(!(aspect > 0)) aspect = 1;
  if(_perspCam){
    _perspCam.aspect = aspect;
    _perspCam.updateProjectionMatrix();
  }
  if(_orthoCam){
    var hh = _orthoHalfH > 0 ? _orthoHalfH : 100;
    _orthoCam.left = -hh * aspect;
    _orthoCam.right = hh * aspect;
    _orthoCam.top = hh;
    _orthoCam.bottom = -hh;
    _orthoCam.updateProjectionMatrix();
  }
  if(typeof camera !== 'undefined' && camera && camera !== _perspCam && camera !== _orthoCam){
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
}

function _updateProjToggleUI(){
  if(typeof document === 'undefined' || !document || !document.getElementById) return;
  var btn = document.getElementById('projToggle');
  if(!btn) return;
  var isOrtho = !!(typeof camera !== 'undefined' && camera && camera.isOrthographicCamera);
  btn.textContent = isOrtho
    ? (typeof _simTr === 'function' ? _simTr('view3d.ortho', 'Ortho') : 'Ortho')
    : (typeof _simTr === 'function' ? _simTr('view3d.persp', 'Persp') : 'Persp');
  if(btn.classList) btn.classList.toggle('active', isOrtho);
  if(btn.setAttribute) btn.setAttribute('aria-pressed', String(isOrtho));
}

function _ensureCameraPair(){
  if(typeof camera !== 'undefined' && camera){
    if(camera.isPerspectiveCamera && !_perspCam) _perspCam = camera;
    if(camera.isOrthographicCamera && !_orthoCam) _orthoCam = camera;
  }
  if(typeof THREE === 'undefined' || !THREE) return;
  if(!_perspCam && typeof THREE.PerspectiveCamera === 'function'){
    _perspCam = new THREE.PerspectiveCamera(45, _cameraAspect(), 0.1, 5000);
    _perspCam.up.set(0, 0, 1);
  }
  if(!_orthoCam && typeof THREE.OrthographicCamera === 'function'){
    var asp = _cameraAspect(), hh = _orthoHalfH > 0 ? _orthoHalfH : 100;
    _orthoCam = new THREE.OrthographicCamera(-hh * asp, hh * asp, hh, -hh, 0.1, 5000);
    _orthoCam.up.set(0, 0, 1);
  }
}

function setViewPreset(name){
  if(typeof camera === 'undefined' || !camera) return;
  _ensureCameraPair();
  var mn, mx;
  if(typeof prog !== 'undefined' && prog && (prog.viewMin || prog.blkMin) && (prog.viewMax || prog.blkMax)){
    mn = prog.viewMin || prog.blkMin;
    mx = prog.viewMax || prog.blkMax;
  } else {
    mn = {x:-50, y:-50, z:-20};
    mx = {x:50, y:50, z:0};
  }
  var w = mx.x - mn.x, d = mx.y - mn.y, h = mx.z - mn.z;
  var cx = mn.x + w / 2, cy = mn.y + d / 2, cz = mn.z + h / 2;
  var dist = Math.max(w, d, h) * 1.9 + 60;
  _viewDist = dist;
  var fov = (_perspCam && _perspCam.fov) ? _perspCam.fov : (camera.fov || 45);
  var tanHalf = Math.tan(fov * Math.PI / 360);
  var aspect = _cameraAspect();

  // Flush OrbitControls damping momentum before placing the camera.
  var hadDamp = false;
  if(typeof controls !== 'undefined' && controls){
    hadDamp = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
  }

  var px, py, pz, dUse, fitHalfH;
  if(VIEW_CUBE_NEXT[name]){
    var alongX = name === 'right' || name === 'left', alongZ = name === 'top' || name === 'bottom';
    var spanX = alongX ? d : w;
    var spanY = alongZ ? d : h;
    var spanZ = alongZ ? h : (alongX ? w : d);
    fitHalfH = Math.max(10, Math.max(spanY * 0.5, (spanX * 0.5) / aspect) * 1.35);
    var fitDist = fitHalfH / tanHalf + spanZ * 0.5;
    dUse = camera.isOrthographicCamera ? Math.max(fitDist, dist) : fitDist;
    px = cx; py = cy; pz = cz;
    if(alongZ){
      // Slight -Y offset avoids the pole singularity: X+ is right in both views, up
      // is Y+ from the top and Y- from the bottom.
      py -= dUse * 1e-4; pz += name === 'top' ? dUse : -dUse;
    } else if(alongX) px += name === 'right' ? dUse : -dUse;
    else py += name === 'back' ? dUse : -dUse;
  } else {
    // ISO, or the view from a corner of the cube [sx, sy, sz] straight along the
    // cube's diagonal, at the same distance as ISO.
    var corner = Array.isArray(name), s = corner ? name : [1, -1, 1], k = corner ? [1, 1, 1] : [0.8, 1, 0.7];
    dUse = Math.sqrt(0.8*0.8 + 1 + 0.7*0.7) * dist;
    fitHalfH = dUse * tanHalf;
    var along = dUse / Math.sqrt(k[0]*k[0] + k[1]*k[1] + k[2]*k[2]);
    px = cx + along * k[0] * s[0]; py = cy + along * k[1] * s[1]; pz = cz + along * k[2] * s[2];
  }

  if(typeof controls !== 'undefined' && controls) controls.target.set(cx, cy, cz);
  camera.up.set(0, 0, 1);
  camera.position.set(px, py, pz);
  camera.zoom = 1;
  if(_perspCam) _perspCam.zoom = 1;
  if(_orthoCam) _orthoCam.zoom = 1;
  _orthoHalfH = camera.isOrthographicCamera ? fitHalfH : (dUse * tanHalf);
  var farVal = Math.max(5000, dist * 4, dUse * 4);
  if(_perspCam) _perspCam.far = farVal;
  if(_orthoCam){ _orthoCam.near = 0.1; _orthoCam.far = farVal; }
  camera.far = farVal;
  _updateCamerasAspect(aspect);
  camera.lookAt(cx, cy, cz);
  if(typeof controls !== 'undefined' && controls){
    controls.update();
    controls.enableDamping = hadDamp;
  }
  camera.updateMatrixWorld();
  _sectionRepaint();
}

function toggleProjection(){
  if(typeof camera === 'undefined' || !camera) return;
  _ensureCameraPair();
  if(!_perspCam || !_orthoCam) return;

  var hadDamp = false;
  if(typeof controls !== 'undefined' && controls){
    hadDamp = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
  }
  var target = (typeof controls !== 'undefined' && controls && controls.target)
    ? controls.target
    : new THREE.Vector3(0, 0, 0);
  var offset = camera.position.clone().sub(target);
  var curDist = offset.length();
  if(curDist < 1e-6){ offset.set(0, -1, 0); curDist = 1; }
  offset.divideScalar(curDist);

  var fov = _perspCam.fov || 45;
  var tanHalf = Math.tan(fov * Math.PI / 360);
  var aspect = _cameraAspect();

  if(camera.isPerspectiveCamera){
    var eqHalfH = curDist * tanHalf / (camera.zoom || 1);
    _orthoHalfH = eqHalfH;
    var orthoDist = Math.max(curDist, _viewDist || curDist);
    _orthoCam.up.set(0, 0, 1);
    _orthoCam.position.copy(target).addScaledVector(offset, orthoDist);
    _orthoCam.zoom = 1;
    _orthoCam.near = 0.1;
    _orthoCam.far = Math.max(_perspCam.far || 5000, orthoDist * 4);
    camera = _orthoCam;
  } else {
    var curHalfH = ((camera.top - camera.bottom) * 0.5) / (camera.zoom || 1);
    var perspDist = Math.max(0.5, curHalfH / tanHalf);
    _perspCam.up.set(0, 0, 1);
    _perspCam.position.copy(target).addScaledVector(offset, perspDist);
    _perspCam.zoom = 1;
    _perspCam.far = Math.max(5000, _viewDist * 4, perspDist * 4);
    camera = _perspCam;
  }

  if(typeof controls !== 'undefined' && controls) controls.object = camera;
  _updateCamerasAspect(aspect);
  camera.lookAt(target);
  if(typeof controls !== 'undefined' && controls){
    controls.update();
    controls.enableDamping = hadDamp;
  }
  camera.updateMatrixWorld();
  _updateProjToggleUI();
  _sectionRepaint();
}

// ── View cube ───────────────────────────────────────────────────────────
// A CSS cube in the top right corner that turns with the camera, as in CAD programs.
// A face calls setViewPreset(). Head-on only one face is visible, so arrows around
// the cube then lead to the neighbours listed here.
var VIEW_CUBE_NEXT = {
  top:    {up:'back',  down:'front',  toLeft:'left',  toRight:'right'},
  bottom: {up:'front', down:'back',   toLeft:'left',  toRight:'right'},
  front:  {up:'top',   down:'bottom', toLeft:'left',  toRight:'right'},
  right:  {up:'top',   down:'bottom', toLeft:'front', toRight:'back'},
  back:   {up:'top',   down:'bottom', toLeft:'right', toRight:'left'},
  left:   {up:'top',   down:'bottom', toLeft:'back',  toRight:'front'}
};
// Each face in world axes: towards the viewer (n), right (r) and up (u) as its text
// reads, matching the transforms in styles.css.
var VIEW_CUBE_FACES = {
  top:    {n:[0,0,1],  r:[1,0,0],  u:[0,1,0]},
  bottom: {n:[0,0,-1], r:[1,0,0],  u:[0,-1,0]},
  front:  {n:[0,-1,0], r:[1,0,0],  u:[0,0,1]},
  back:   {n:[0,1,0],  r:[-1,0,0], u:[0,0,1]},
  right:  {n:[1,0,0],  r:[0,1,0],  u:[0,0,1]},
  left:   {n:[-1,0,0], r:[0,-1,0], u:[0,0,1]}
};
var _viewCubeFace = '', _viewCubeCss = '';

// Cube corner [sx, sy, sz] at the corner of a face: h = -1 left / +1 right, v = -1
// bottom / +1 top as the face's text reads. Each corner sits on three faces.
function viewCubeCorner(face, h, v){
  var f = VIEW_CUBE_FACES[face];
  return [0, 1, 2].map(function(i){ return f.n[i] + h * f.r[i] + v * f.u[i]; });
}

// World -> camera rotation of the camera quaternion as CSS matrix3d values. CSS has
// Y down, so the Y row and the Y column change sign.
function viewCubeMatrix(q){
  var x = q.x, y = q.y, z = q.z, w = q.w;
  return [1-2*(y*y+z*z), -2*(x*y-z*w), 2*(x*z+y*w), 0,
          -2*(x*y+z*w), 1-2*(x*x+z*z), -2*(y*z-x*w), 0,
          2*(x*z-y*w), -2*(y*z+x*w), 1-2*(x*x+y*y), 0,
          0, 0, 0, 1];
}

// Side of the stock the camera looks at head-on (within 2.5 degrees), or ''.
function viewCubeFace(q){
  var m = viewCubeMatrix(q), lim = 0.999;
  if(m[10] > lim) return 'top';
  if(m[10] < -lim) return 'bottom';
  if(m[6] > lim) return 'front';
  if(m[6] < -lim) return 'back';
  if(m[2] > lim) return 'right';
  if(m[2] < -lim) return 'left';
  return '';
}

function viewCubeStep(dir){
  var next = VIEW_CUBE_NEXT[_viewCubeFace];
  if(next) setViewPreset(next[dir]);
}

// Called for every painted frame; touches the page only when the camera has turned.
function _viewCubeSync(){
  if(typeof document === 'undefined' || !camera || !camera.quaternion) return;
  var css = 'matrix3d(' + viewCubeMatrix(camera.quaternion).map(function(v){ return v.toFixed(5); }).join() + ')';
  if(css === _viewCubeCss) return;
  var box = document.getElementById('viewCubeBox'), root = document.getElementById('viewCube');
  if(!box || !root) return;
  _viewCubeCss = css;
  box.style.transform = css;
  _viewCubeFace = viewCubeFace(camera.quaternion);
  root.classList.toggle('head-on', !!_viewCubeFace);
}

// The buttons in the top row wrap and change with the language and the state, so the
// cube moves below those that would reach under it (phones, narrow 3D pane). It hides
// in a pane too low for it, as on a phone held sideways.
function _viewCubeLayout(){
  var root = document.getElementById('viewCube'), bar = document.getElementById('canvasTopButtons');
  if(!root || !bar || !root.offsetWidth) return;
  var left = root.getBoundingClientRect().left, pane = root.parentElement.getBoundingClientRect(), low = 0;
  for(var i=0; i<bar.children.length; i++){
    var r = bar.children[i].getBoundingClientRect();
    if(r.width && r.right > left) low = Math.max(low, r.bottom - pane.top);
  }
  root.style.top = low ? Math.round(low) + 'px' : '';
  root.style.visibility = low + root.offsetHeight > pane.height ? 'hidden' : '';
}

// A corner is one piece: the mouse on any of its three squares lights all three.
// Touch has no hover, so a tap only turns the view.
function _viewCubeHot(list, e, on){
  if(e && e.pointerType && e.pointerType !== 'mouse') return;
  list.forEach(function(b){ b.classList.toggle('hot', on); });
}

// Four corner buttons on every face, slightly above it; they turn the view to look
// from that corner, as in CAD programs.
function _viewCubeCorners(){
  var box = document.getElementById('viewCubeBox');
  if(!box || box.querySelector('.vc-corners')) return;
  var title = typeof _simTr === 'function' ? _simTr('view3d.cornerTitle', 'View from this corner') : 'View from this corner';
  var same = {};
  Object.keys(VIEW_CUBE_FACES).forEach(function(face){
    var layer = document.createElement('div');
    layer.className = 'vc-corners';
    layer.setAttribute('data-face', face);
    [-1, 1].forEach(function(v){ [-1, 1].forEach(function(h){
      var b = document.createElement('button'), corner = viewCubeCorner(face, h, v);
      b.type = 'button';
      b.className = 'vc-corner';
      b.setAttribute('data-h', h); b.setAttribute('data-v', v);
      b.setAttribute('data-corner', corner.join());
      b.title = title; b.setAttribute('aria-label', title); b.setAttribute('data-i18n-title', 'view3d.cornerTitle');
      var key = corner.join(), list = same[key] = same[key] || [];
      list.push(b);
      b.onclick = function(){ setViewPreset(corner); };
      b.onpointerenter = function(e){ _viewCubeHot(list, e, true); };
      b.onpointerleave = function(e){ _viewCubeHot(list, e, false); };
      layer.appendChild(b);
    }); });
    box.appendChild(layer);
  });
}

function _viewCubeInit(){
  _viewCubeCorners();
  var root = document.getElementById('viewCube'), bar = document.getElementById('canvasTopButtons');
  if(!root || !bar || typeof ResizeObserver !== 'function') return;
  var ro = new ResizeObserver(_viewCubeLayout);
  ro.observe(root);
  ro.observe(root.parentElement);
  for(var i=0; i<bar.children.length; i++) ro.observe(bar.children[i]);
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
    uniforms:{
      uNear:{value:0.1}, uLogRange:{value:1},
      uSecOn:{value:0}, uSecInside:{value:1}, uOrtho:{value:0},
      uSecPlane:{value:new THREE.Vector4(0, 0, 1, 0)}
    },
    vertexShader:[
      'varying vec3 vN;',
      'varying vec3 vPos;',
      'void main(){',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vN = normalMatrix * normal;',
      '  vPos = mv.xyz;',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader:[
      'uniform float uNear;',
      'uniform float uLogRange;',
      'uniform float uSecOn;',
      'uniform float uSecInside;',
      'uniform float uOrtho;',
      'uniform vec4 uSecPlane;',
      'varying vec3 vN;',
      'varying vec3 vPos;',
      'void main(){',
      '  if(uSecOn > 0.5 && dot(uSecPlane.xyz, vPos) + uSecPlane.w < 0.0) discard;',
      '  vec3 n = normalize(vN);',
      '  if(!gl_FrontFacing) n = -n;',
      '  float z = -vPos.z;',
      '  if(uSecOn > 0.5 && (uSecInside > 0.0 ? gl_FrontFacing : !gl_FrontFacing)){',
      '    n = -normalize(uSecPlane.xyz);',
      '    if(n.z < 0.0) n = -n;',
      '    if(uOrtho > 0.5){',
      '      if(abs(uSecPlane.z) > 1e-6){',
      '        z = min(z, (uSecPlane.x * vPos.x + uSecPlane.y * vPos.y + uSecPlane.w) / uSecPlane.z);',
      '      }',
      '    } else {',
      '      float denom = dot(uSecPlane.xyz, vPos);',
      '      if(abs(denom) > 1e-6){',
      '        z = clamp(-uSecPlane.w / denom, 0.0, 1.0) * (-vPos.z);',
      '      }',
      '    }',
      '  }',
      '  float d = floor(clamp(log(max(z, uNear) / uNear) / uLogRange, 0.0, 1.0) * 65535.0);',
      '  float hi = floor(d / 256.0);',
      '  gl_FragColor = vec4(n.xy * 0.5 + 0.5, hi / 255.0, (d - hi * 256.0) / 255.0);',
      '}'
    ].join('\n'),
    side:THREE.DoubleSide
  });
  EDGES3D.maskMat = new THREE.ShaderMaterial({
    uniforms:{
      tND:{value:EDGES3D.rt.texture}, uTexel:{value:new THREE.Vector2(1, 1)},
      uNear:{value:0.1}, uLogRange:{value:1}, uPx:{value:1}, uVoxelFocal:{value:0}, uRefZ:{value:0},
      uDepthT:{value:0.01}, uCosT:{value:Math.cos(65*Math.PI/180)}, uCosB:{value:Math.cos(25*Math.PI/180)}
    },
    vertexShader:_EDGE_QUAD_VS,
    fragmentShader:[
      'uniform sampler2D tND;',
      'uniform vec2 uTexel;',
      'uniform float uNear, uLogRange, uPx, uVoxelFocal, uRefZ, uDepthT, uCosT, uCosB;',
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
      'bool across(vec4 a, vec4 b, vec4 a2, vec4 b2, vec3 nc, float zc, float refZ){',
      '  if(isBg(a) || isBg(b)) return false;',
      '  if(abs(zOf(a) + zOf(b) - 2.0 * zc) > uDepthT * refZ) return false;',
      '  vec3 na = nOf(a), nb = nOf(b);',
      '  if(dot(na, nb) >= uCosT || max(dot(nc, na), dot(nc, nb)) >= uCosB) return false;',
      '  return face(a, a2) && face(b, b2);',
      '}',
      // Crease between direct neighbours on one continuous surface.
      'bool beside(vec4 back, vec4 a, vec4 a2, vec4 c, vec3 nc, float zc, float refZ){',
      '  if(isBg(a) || abs(zOf(a) - zc) > uDepthT * refZ) return false;',
      '  return dot(nc, nOf(a)) < uCosT && face(c, back) && face(a, a2);',
      '}',
      'void main(){',
      '  vec4 tc = texture2D(tND, vUv);',
      '  if(isBg(tc)){ gl_FragColor = vec4(0.0); return; }',
      '  float zc = zOf(tc);',
      '  float refZ = uRefZ > 0.0 ? uRefZ : zc;',
      '  vec3 nc = nOf(tc);',
      '  vec2 ox = vec2(uTexel.x * uPx, 0.0), oy = vec2(0.0, uTexel.y * uPx);',
      '  vec4 tl = texture2D(tND, vUv - ox), tr = texture2D(tND, vUv + ox);',
      '  vec4 td = texture2D(tND, vUv - oy), tu = texture2D(tND, vUv + oy);',
      '  float s = max(zOf(tl) + zOf(tr), zOf(td) + zOf(tu)) - 2.0 * zc;',
      '  bool edge = s > uDepthT * refZ',
      '      || beside(tl, tr, texture2D(tND, vUv + 2.0 * ox), tc, nc, zc, refZ)',
      '      || beside(td, tu, texture2D(tND, vUv + 2.0 * oy), tc, nc, zc, refZ);',
      '  if(!edge){',
      // uVoxelFocal / refZ is the voxel size in buffer pixels at this depth (or ortho scale).
      '    float k = clamp(ceil(uVoxelFocal / refZ), uPx, 4.0 * uPx);',
      '    vec2 kx = vec2(uTexel.x * k, 0.0), ky = vec2(0.0, uTexel.y * k);',
      '    edge = across(texture2D(tND, vUv - kx), texture2D(tND, vUv + kx),',
      '                  texture2D(tND, vUv - 2.0 * kx), texture2D(tND, vUv + 2.0 * kx), nc, zc, refZ)',
      '        || across(texture2D(tND, vUv - ky), texture2D(tND, vUv + ky),',
      '                  texture2D(tND, vUv - 2.0 * ky), texture2D(tND, vUv + 2.0 * ky), nc, zc, refZ);',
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
  var perspFov = (_perspCam && _perspCam.fov) ? _perspCam.fov : (camera.fov || 45);
  var tanHalf = Math.tan(perspFov * Math.PI / 360);
  var ndU = EDGES3D.ndMat.uniforms;
  ndU.uNear.value = camera.near;
  ndU.uLogRange.value = logRange;
  ndU.uSecOn.value = 0;
  ndU.uOrtho.value = camera.isOrthographicCamera ? 1 : 0;
  var u = EDGES3D.maskMat.uniforms;
  u.uNear.value = camera.near;
  u.uLogRange.value = logRange;
  u.uTexel.value.set(1/w, 1/h);
  u.uPx.value = px;
  u.uVoxelFocal.value = _edges3dCell() * h / (2 * tanHalf);
  u.uRefZ.value = camera.isOrthographicCamera
    ? ((camera.top - camera.bottom) * 0.5 / (camera.zoom || 1) / tanHalf)
    : 0;
  EDGES3D.mixMat.uniforms.uTexel.value.set(1/w, 1/h);
  EDGES3D.mixMat.uniforms.uPx.value = px;

  _edges3dHidden.length = 0;
  scene.traverseVisible(_edges3dCollect);
  var bg = scene.background, alpha = renderer.getClearAlpha();
  var prevAuto = renderer.autoClear;
  renderer.getClearColor(_edges3dClear);
  var stockObjs = [], otherTop = [];
  try{
    for(var i=0;i<_edges3dHidden.length;i++) _edges3dHidden[i].visible = false;
    scene.background = null;
    scene.overrideMaterial = EDGES3D.ndMat;
    renderer.setRenderTarget(EDGES3D.rt);
    renderer.setClearColor(0x8080ff, 1);   // normal (0,0,1), depth = far
    if(!SECTION.on){
      renderer.render(scene, camera);
    } else {
      var vxMesh = (typeof VX !== 'undefined' && VX) ? VX.mesh : null;
      var blkMesh = (typeof blockMesh !== 'undefined') ? blockMesh : null;
      if(vxMesh && vxMesh.visible) stockObjs.push({obj:vxMesh, inside:1});
      if(blkMesh && blkMesh.visible) stockObjs.push({obj:blkMesh, inside:-1});
      for(var ci=0; ci<scene.children.length; ci++){
        var ch = scene.children[ci];
        // Lights stay: a changed light count makes every lit material set up again.
        if(ch.visible && !ch.isLight && ch !== vxMesh && ch !== blkMesh) otherTop.push(ch);
      }
      // Pass 1a: draw tool and non-stock solids unclipped.
      for(var si=0; si<stockObjs.length; si++) stockObjs[si].obj.visible = false;
      renderer.render(scene, camera);
      // Pass 1b: draw stock only with view-space section clipping and cut face.
      if(stockObjs.length > 0){
        for(var oi=0; oi<otherTop.length; oi++) otherTop[oi].visible = false;
        camera.updateMatrixWorld();
        if(!_edges3dPlane) _edges3dPlane = new THREE.Plane();
        _edges3dPlane.copy(sectionPlane()).applyMatrix4(camera.matrixWorldInverse);
        ndU.uSecPlane.value.set(_edges3dPlane.normal.x, _edges3dPlane.normal.y, _edges3dPlane.normal.z, _edges3dPlane.constant);
        ndU.uSecOn.value = 1;
        renderer.autoClear = false;
        for(var sk=0; sk<stockObjs.length; sk++){
          stockObjs[sk].obj.visible = true;
          ndU.uSecInside.value = stockObjs[sk].inside;
          renderer.render(scene, camera);
          stockObjs[sk].obj.visible = false;
        }
      }
    }
    scene.overrideMaterial = null;
    renderer.autoClear = prevAuto;
    EDGES3D.quad.material = EDGES3D.maskMat;   // writes every pixel
    renderer.setRenderTarget(EDGES3D.rtMask);
    renderer.render(EDGES3D.scene, EDGES3D.cam);
  } finally {
    renderer.setRenderTarget(null);
    renderer.autoClear = prevAuto;
    scene.overrideMaterial = null;
    scene.background = bg;
    renderer.setClearColor(_edges3dClear, alpha);
    ndU.uSecOn.value = 0;
    for(var r1=0; r1<stockObjs.length; r1++) stockObjs[r1].obj.visible = true;
    for(var r2=0; r2<otherTop.length; r2++) otherTop[r2].visible = true;
    for(var j=0;j<_edges3dHidden.length;j++) _edges3dHidden[j].visible = true;
    _edges3dHidden.length = 0;
  }
  return true;
}

// The only way the 3D view is painted: scene, then edge lines on top (pass 3).
function render3dFrame(){
  _sectionSync();
  _viewCubeSync();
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
  _perspCam = camera;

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
  // Create ortho camera only after WebGL succeeds (minimal THREE stubs omit it).
  if(typeof THREE.OrthographicCamera === 'function'){
    _orthoCam = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 5000);
    _orthoCam.up.set(0, 0, 1);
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
  _viewCubeInit();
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
  // color each triangle from triColors (codes of VX.cut per triangle)
  var nTri = triColors ? triColors.length : 0, stock = _stockRGB();
  var colors = new Float32Array(nTri*9);
  for(var ti=0, o=0; ti<nTri; ti++, o+=9){
    var rgb = vxCutRGB(triColors[ti], stock);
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
  _viewDist = dist;
  var perspFov = (_perspCam && _perspCam.fov) ? _perspCam.fov : (camera.fov || 45);
  var isoDist = Math.sqrt(0.8*0.8 + 1 + 0.7*0.7) * dist;
  _orthoHalfH = isoDist * Math.tan(perspFov * Math.PI / 360);
  if(_perspCam){ _perspCam.far = Math.max(5000, dist*4); _perspCam.zoom = 1; }
  if(_orthoCam){ _orthoCam.near = 0.1; _orthoCam.far = Math.max(5000, dist*4); _orthoCam.zoom = 1; }
  camera.zoom = 1;
  camera.position.set(cx+dist*0.8, cy-dist, cz+dist*0.7);
  // The old fixed 5000 far plane clipped otherwise valid large workpieces.
  camera.far=Math.max(5000,dist*4);
  camera.updateProjectionMatrix();
  controls.update();

  var sb = _sectionBounds(SECTION.axis);
  if(!SECTION._hasPos || !SECTION.on || SECTION.pos < sb.min || SECTION.pos > sb.max){
    SECTION.pos = _sectionMid(SECTION.axis);
    SECTION._hasPos = true;
  }
  _sectionUpdateUI();
  _updateProjToggleUI();

  bufClear(feedBuf); bufClear(rapidBuf);
  onResize();
}
