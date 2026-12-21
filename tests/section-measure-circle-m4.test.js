'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

function near(a, b, eps, msg){
  assert.ok(Math.abs(a - b) <= (eps || 1e-4), (msg || '') + ' expected ' + a + ' near ' + b);
}

function makeContext(){
  const c = {
    console,
    Math,
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      documentElement: { getAttribute: () => null },
      getElementById: () => null
    },
    window: {},
    navigator: { maxTouchPoints: 0 },
    THREE_OK: false,
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    view3dEl: { clientWidth: 800, clientHeight: 600 },
    VX: null,
    blockMesh: null,
    blockEdges: null,
    prog: null,
    sub: [],
    measureMode: false,
    measureSubMode: 'point',
    measureItems: [],
    measurePending: null,
    measureMouseDown: null,
    measureRaycaster: null
  };
  vm.createContext(c);
  vm.runInContext(read('vendor/three.min.js'), c, { filename: 'vendor/three.min.js' });
  vm.runInContext(read('core/render3d.js'), c, { filename: 'core/render3d.js' });
  vm.runInContext(read('core/measure-tool.js'), c, { filename: 'core/measure-tool.js' });
  return c;
}

// 1. sectionPlane / sectionKeeps across X, Y, Z with and without flip.
{
  const c = makeContext();
  assert.strictEqual(c.sectionKeeps({ x: 999, y: -999, z: 999 }), true);
  c.SECTION.on = true;

  // X default keeps x <= pos
  c.SECTION.axis = 'x'; c.SECTION.pos = 10; c.SECTION.flip = false;
  let pl = c.sectionPlane();
  near(pl.normal.x, -1, 1e-6); near(pl.constant, 10, 1e-6);
  assert.strictEqual(c.sectionKeeps({ x: 5, y: 0, z: 0 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 10, y: 0, z: 0 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 10.1, y: 0, z: 0 }), false);

  c.SECTION.flip = true;
  pl = c.sectionPlane();
  near(pl.normal.x, 1, 1e-6); near(pl.constant, -10, 1e-6);
  assert.strictEqual(c.sectionKeeps({ x: 15, y: 0, z: 0 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 9.9, y: 0, z: 0 }), false);

  // Y default keeps y >= pos
  c.SECTION.axis = 'y'; c.SECTION.pos = -5; c.SECTION.flip = false;
  pl = c.sectionPlane();
  near(pl.normal.y, 1, 1e-6); near(pl.constant, 5, 1e-6);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: 0, z: 0 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: -5, z: 0 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: -5.1, z: 0 }), false);

  c.SECTION.flip = true;
  pl = c.sectionPlane();
  near(pl.normal.y, -1, 1e-6); near(pl.constant, -5, 1e-6);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: -10, z: 0 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: -4.9, z: 0 }), false);

  // Z default keeps z <= pos
  c.SECTION.axis = 'z'; c.SECTION.pos = -8; c.SECTION.flip = false;
  pl = c.sectionPlane();
  near(pl.normal.z, -1, 1e-6); near(pl.constant, -8, 1e-6);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: 0, z: -10 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: 0, z: -8 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: 0, z: -7.9 }), false);

  c.SECTION.flip = true;
  pl = c.sectionPlane();
  near(pl.normal.z, 1, 1e-6); near(pl.constant, 8, 1e-6);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: 0, z: 0 }), true);
  assert.strictEqual(c.sectionKeeps({ x: 0, y: 0, z: -8.1 }), false);
}

// 2. measurePickHit: clipped hits skipped, inside hit projects to cut plane,
//    and F2 winding sign is right for both blockMesh and reversed voxel mesh.
{
  const c = makeContext();
  const T = c.THREE;
  const mat = new T.MeshBasicMaterial({ side: T.DoubleSide });

  const blkGeo = new T.BoxGeometry(20, 20, 20);
  const blkMesh = new T.Mesh(blkGeo, mat);
  blkMesh.updateMatrixWorld(true);
  c.blockMesh = blkMesh;

  // Voxel mesh with reversed triangle winding (F2: normals point into material).
  const vxGeo = new T.BoxGeometry(20, 20, 20);
  const idx = vxGeo.getIndex();
  for(let i = 0; i < idx.count; i += 3){
    const b = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, b);
  }
  idx.needsUpdate = true;
  vxGeo.computeVertexNormals();
  const vxMesh = new T.Mesh(vxGeo, mat);
  vxMesh.updateMatrixWorld(true);

  c.SECTION.on = true;
  c.SECTION.axis = 'x';
  c.SECTION.pos = 0;
  c.SECTION.flip = false;

  // Click from +X toward the cut face at x=0 on both blockMesh and voxel mesh.
  // Off centre: the centre lies on the edge shared by the two triangles of a face.
  const rc = new T.Raycaster(new T.Vector3(50, 1, 2), new T.Vector3(-1, 0, 0));
  for(const target of [blkMesh, vxMesh]){
    const hits = rc.intersectObject(target, false);
    assert.strictEqual(hits.length, 2);
    const pick = c.measurePickHit(hits, rc.ray);
    assert.ok(pick, 'cut face should be picked');
    assert.strictEqual(pick.onSection, true);
    near(pick.point.x, 0, 1e-4);
    near(pick.point.y, 1, 1e-4);
    near(pick.point.z, 2, 1e-4);
    near(pick.normal.x, 1, 1e-4);
  }

  // Click from -X onto the uncut outer wall at x=-10 on both meshes.
  const rcBack = new T.Raycaster(new T.Vector3(-50, 1, 2), new T.Vector3(1, 0, 0));
  for(const target of [blkMesh, vxMesh]){
    const hits = rcBack.intersectObject(target, false);
    const pick = c.measurePickHit(hits, rcBack.ray);
    assert.ok(pick);
    assert.strictEqual(pick.onSection, false);
    near(pick.point.x, -10, 1e-4);
    near(pick.normal.x, -1, 1e-4);
  }

  // Ray hitting only clipped-away stock is ignored.
  const clippedBox = new T.Mesh(new T.BoxGeometry(6, 6, 6), mat);
  clippedBox.position.set(10, 0, 0);
  clippedBox.updateMatrixWorld(true);
  const clipHits = rc.intersectObject(clippedBox, false);
  assert.strictEqual(clipHits.length, 2);
  assert.strictEqual(c.measurePickHit(clipHits, rc.ray), null);

  // Inside a sliced hole on a voxel mesh, face.normal points into material (-X),
  // so outward normal is (+X), facing the ray (-X): real wall, not cut face.
  const holeHit = {
    point: new T.Vector3(-4, 1, -2),
    face: { normal: new T.Vector3(-1, 0, 0) },
    object: vxMesh
  };
  const holePick = c.measurePickHit([holeHit], rc.ray);
  assert.strictEqual(holePick.onSection, false);
  near(holePick.point.x, -4, 1e-6);
  near(holePick.normal.x, 1, 1e-6);
}

// 3. circleFrom3: XY circle, varied heights, horizontal bore, collinear points.
{
  const c = makeContext();
  const mk = (cx, cy, r, a, z) => ({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), z });

  const xy = c.circleFrom3(mk(12, -5, 7, 0.2, -2), mk(12, -5, 7, 2.3, -2), mk(12, -5, 7, 4.5, -2));
  assert.ok(xy);
  assert.strictEqual(xy.plane, 'xy');
  near(xy.x, 12, 1e-4); near(xy.y, -5, 1e-4); near(xy.z, -2, 1e-4); near(xy.r, 7, 1e-4);
  near(xy.normal.z, 1, 1e-6);

  // Vertical hole clicked at three different depths still fits in XY.
  const variedZ = c.circleFrom3(mk(10, 20, 5, 0.1, -1), mk(10, 20, 5, 2.1, -4), mk(10, 20, 5, 4.2, -7));
  assert.ok(variedZ);
  assert.strictEqual(variedZ.plane, 'xy');
  near(variedZ.x, 10, 1e-4); near(variedZ.y, 20, 1e-4); near(variedZ.z, -4, 1e-4); near(variedZ.r, 5, 1e-4);

  // Horizontal bore in YZ plane at x=20, center (20, 10, -5), r=8.
  const bore = c.circleFrom3(
    { x: 20, y: 18, z: -5 },
    { x: 20, y: 10, z: 3 },
    { x: 20, y: 2, z: -5 }
  );
  assert.ok(bore);
  assert.strictEqual(bore.plane, '3d');
  near(bore.x, 20, 1e-4); near(bore.y, 10, 1e-4); near(bore.z, -5, 1e-4); near(bore.r, 8, 1e-4);
  near(Math.abs(bore.normal.x), 1, 1e-4);

  // Collinear points return null.
  assert.strictEqual(c.circleFrom3({ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }), null);
  assert.strictEqual(c.circleFrom3({ x: 0, y: 0, z: 0 }, { x: 1, y: 2, z: 3 }, { x: 2, y: 4, z: 6 }), null);

  // Mode 'circle' creates a 'circle' item and clears unfinished markers on switch/clear.
  c.scene = new c.THREE.Scene();
  c.setMeasureMode('circle');
  c.handleMeasureClick(mk(10, 20, 5, 0, -2));
  assert.strictEqual(c.scene.children.length, 1);
  c.setMeasureMode('dist');
  assert.strictEqual(c.scene.children.length, 0, 'mode change removes unfinished marker');
  c.setMeasureMode('circle');
  c.handleMeasureClick(mk(10, 20, 5, 0, -2));
  c.handleMeasureClick(mk(10, 20, 5, 2, -2));
  c.handleMeasureClick(mk(10, 20, 5, 4, -2));
  assert.strictEqual(c.measureItems.length, 1);
  assert.strictEqual(c.measureItems[0].type, 'circle');
  near(c.measureItems[0].data.r, 5, 1e-2);
  c.clearMeasure();
  assert.strictEqual(c.scene.children.length, 0);
}

// 4. snapPt: axis-aligned, slanted, stock plane, programmed Z floor, refined cell, cut face.
{
  const c = makeContext();
  c.prog = { blkMin: { x: 0, y: 0, z: -20 }, blkMax: { x: 100, y: 80, z: 0 } };
  c.VX = { dx: 0.5, dy: 0.5, dz: 0.5, chunked: true };
  c.sub = [
    { rapid: true, to: { x: 0, y: 0, z: -2 } },
    { rapid: false, to: { x: 25, y: 25, z: -6 } }
  ];

  // Top face (half voxel inside Z0) snaps only Z to 0.
  let p = c.snapPt({ x: 0.2, y: 40.3, z: -0.25 }, { x: 0, y: 0, z: 1 }, false);
  near(p.x, 0.2, 1e-6); near(p.y, 40.3, 1e-6); near(p.z, 0, 1e-6);

  // Programmed feed Z floor snaps to -6, rapid level -2 is ignored.
  p = c.snapPt({ x: 25, y: 25, z: -5.75 }, { x: 0, y: 0, z: 1 }, false);
  near(p.z, -6, 1e-6);
  p = c.snapPt({ x: 25, y: 25, z: -1.75 }, { x: 0, y: 0, z: 1 }, false);
  near(p.z, -1.75, 1e-6);

  // A helix ends at many heights and a floor far away is not this floor.
  const pathSub = c.sub;
  c.getToolByNum = () => ({ R: 5, DR: 0 });
  c.sub = [
    { rapid: false, toolNum: 1, from: { x: 5, y: 0, z: 0.1 }, to: { x: 0, y: 5, z: -0.2 } },
    { rapid: false, toolNum: 1, from: { x: 60, y: 60, z: -0.3 }, to: { x: 80, y: 60, z: -0.3 } }
  ];
  p = c.snapPt({ x: 3, y: 3, z: -0.25 }, { x: 0, y: 0, z: 1 }, false);
  near(p.z, 0, 1e-6, 'helix and distant floors are ignored');
  p = c.snapPt({ x: 70, y: 64, z: -0.25 }, { x: 0, y: 0, z: 1 }, false);
  near(p.z, -0.3, 1e-6, 'a shallow floor under the tool path wins over the stock top');
  c.sub = pathSub;

  // Stock X wall snaps only X.
  p = c.snapPt({ x: 0.25, y: 30, z: -0.25 }, { x: -1, y: 0, z: 0 }, false);
  near(p.x, 0, 1e-6); near(p.z, -0.25, 1e-6);

  // Slanted normal leaves point untouched.
  p = c.snapPt({ x: 0.2, y: 30, z: -0.2 }, { x: -0.707, y: 0, z: 0.707 }, false);
  near(p.x, 0.2, 1e-6); near(p.z, -0.2, 1e-6);

  // Refined mesh uses VX.refineCell (0.75 * 0.2 = 0.15).
  c.VX = { dx: 0.5, dy: 0.5, dz: 0.5, chunked: false, refineCell: 0.2 };
  p = c.snapPt({ x: 10, y: 10, z: -0.1 }, { x: 0, y: 0, z: 1 }, false);
  near(p.z, 0, 1e-6);
  p = c.snapPt({ x: 10, y: 10, z: -0.25 }, { x: 0, y: 0, z: 1 }, false);
  near(p.z, -0.25, 1e-6);

  // Cut face snaps exactly to section offset.
  c.SECTION.on = true; c.SECTION.axis = 'y'; c.SECTION.pos = 33.5;
  p = c.snapPt({ x: 10, y: 33.1, z: -5 }, { x: 0, y: -1, z: 0 }, true);
  near(p.y, 33.5, 1e-6);

  // Single-argument call still works.
  p = c.snapPt({ x: 0.02, y: 10, z: -10 });
  near(p.x, 0, 1e-6);
}

// 5. Projection toggle preserves target & apparent size; TOP has X+ right, Y+ up.
{
  const c = makeContext();
  const T = c.THREE;
  c.prog = { blkMin: { x: 0, y: 0, z: -20 }, blkMax: { x: 100, y: 80, z: 0 } };
  c.camera = new T.PerspectiveCamera(45, 800 / 600, 0.1, 5000);
  c.camera.up.set(0, 0, 1);
  c.controls = {
    object: c.camera,
    target: new T.Vector3(0, 0, 0),
    enableDamping: true,
    update() {}
  };

  c.setViewPreset('iso');
  near(c.controls.target.x, 50, 1e-4);
  near(c.controls.target.y, 40, 1e-4);
  near(c.controls.target.z, -10, 1e-4);
  const tanHalf = Math.tan(45 * Math.PI / 360);
  const dirBefore = c.camera.position.clone().sub(c.controls.target);
  const distBefore = dirBefore.length();
  dirBefore.normalize();
  const halfHBefore = distBefore * tanHalf / c.camera.zoom;

  c.toggleProjection();
  assert.strictEqual(c.camera.isOrthographicCamera, true);
  assert.strictEqual(c.controls.object, c.camera);
  near(c.controls.target.x, 50, 1e-4);
  const dirOrtho = c.camera.position.clone().sub(c.controls.target).normalize();
  near(dirOrtho.dot(dirBefore), 1, 1e-4, 'view direction preserved');
  const halfHOrtho = (c.camera.top - c.camera.bottom) * 0.5 / c.camera.zoom;
  near(halfHOrtho, halfHBefore, 1e-3, 'apparent size preserved persp->ortho');

  // Zoom in ortho and toggle back to perspective.
  c.camera.zoom = 2;
  c.camera.updateProjectionMatrix();
  c.toggleProjection();
  assert.strictEqual(c.camera.isPerspectiveCamera, true);
  assert.strictEqual(c.controls.object, c.camera);
  const distAfter = c.camera.position.distanceTo(c.controls.target);
  near(distAfter * tanHalf, halfHBefore / 2, 1e-3, 'apparent size preserved ortho->persp');

  // TOP orientation in both Perspective and Orthographic: X+ right, Y+ up.
  for(let mode = 0; mode < 2; mode++){
    if(mode === 1) c.toggleProjection();
    c.setViewPreset('top');
    c.camera.updateMatrixWorld();
    const pC = new T.Vector3(50, 40, -10).project(c.camera);
    const pX = new T.Vector3(60, 40, -10).project(c.camera);
    const pY = new T.Vector3(50, 50, -10).project(c.camera);
    assert.ok(pX.x > pC.x + 0.01, 'TOP: X+ must point right');
    near(pX.y, pC.y, 1e-3, 'TOP: X+ must be horizontal');
    assert.ok(pY.y > pC.y + 0.01, 'TOP: Y+ must point up');
    near(pY.x, pC.x, 1e-3, 'TOP: Y+ must be vertical');
  }
}

// 6. Source checks: ndMat section support and new ids in index.html.
{
  const r3d = read('core/render3d.js');
  assert.ok(r3d.includes('uSecOn') && r3d.includes('uSecPlane') && r3d.includes('discard'), 'ndMat handles section clipping');
  assert.ok(r3d.includes('uRefZ'), 'maskMat uses uRefZ for ortho');
  assert.ok(r3d.includes('var EDGES3D = { on:false,'), 'EDGES3D declaration preserved');
  assert.ok(r3d.includes('camera.far=Math.max(5000,dist*4)'), 'camera.far formula preserved');
  assert.ok(r3d.includes('camera.updateProjectionMatrix()'), 'updateProjectionMatrix preserved');

  const html = read('index.html');
  for(const id of ['sectionBtn', 'sectionPanel', 'sectionSlider', 'sectionValue', 'viewCube', 'projToggle']){
    assert.ok(html.includes('id="' + id + '"'), 'index.html contains id=' + id);
  }
}

console.log('section-measure-circle-m4: all assertions passed');
