'use strict';
// View cube: six straight views, faces that stay upright and on the right side of the
// cube, eight corner views, arrows to the neighbouring side, and its place beside the
// canvas buttons.
// Real three.js cameras and the transforms from styles.css; only the DOM is stubbed.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), css = read('web/styles.css');
const FACES = {
  top:    {dir: [0, 0, 1],  right: [1, 0, 0],  up: [0, 1, 0]},
  bottom: {dir: [0, 0, -1], right: [1, 0, 0],  up: [0, -1, 0]},
  front:  {dir: [0, -1, 0], right: [1, 0, 0],  up: [0, 0, 1]},
  back:   {dir: [0, 1, 0],  right: [-1, 0, 0], up: [0, 0, 1]},
  right:  {dir: [1, 0, 0],  right: [0, 1, 0],  up: [0, 0, 1]},
  left:   {dir: [-1, 0, 0], right: [0, -1, 0], up: [0, 0, 1]}
};
const near = (a, b, eps, msg) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < eps, `${msg}: ${a} is not ${b}`));

function fakeEl(){
  const cls = new Set();
  const el = {attrs: {}, children: [], style: {}, cls, classList: {toggle: (n, on) => on ? cls.add(n) : cls.delete(n)}, setAttribute(k, v){ el.attrs[k] = String(v); }, getAttribute: k => el.attrs[k],
    appendChild(ch){ el.children.push(ch); }, querySelector: sel => el.children.find(ch => '.' + ch.className === sel) || null};
  return el;
}

function scene(elements){
  const c = {console, window: {}, navigator: {maxTouchPoints: 0}, localStorage: {getItem: () => null, setItem(){}},
    document: {documentElement: {getAttribute: () => null}, getElementById: id => (elements || {})[id] || null, createElement: fakeEl},
    THREE_OK: false, renderer: null, scene: null, VX: null, blockMesh: null, blockEdges: null, sub: [],
    view3dEl: {clientWidth: 800, clientHeight: 600},
    prog: {blkMin: {x: 0, y: -30, z: -20}, blkMax: {x: 120, y: 50, z: 5}}};
  vm.createContext(c);
  vm.runInContext(read('vendor/three.min.js'), c);
  vm.runInContext(read('core/render3d.js'), c);
  c.camera = new c.THREE.PerspectiveCamera(45, 800 / 600, 0.1, 5000);
  c.camera.up.set(0, 0, 1);
  c.controls = {object: c.camera, target: new c.THREE.Vector3(), enableDamping: true, update(){}};
  return c;
}

// CSS transforms as functions on [x right, y down, z towards the viewer].
const rot = {
  rotateX: (a, [x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)],
  rotateZ: (a, [x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]
};
const place = {};
for(const f of Object.keys(FACES)){
  const rule = css.match(new RegExp('\\n\\.vc-cube \\[data-face="' + f + '"\\]\\{[^}]*transform:([^;]*);'));
  assert.ok(rule && /translateZ\(calc\(var\(--vc\) \/ 2\)\)$/.test(rule[1]), f + ' has a place on the cube');
  const turns = [...rule[1].matchAll(/(rotate[XZ])\((-?\d+)deg\)/g)].reverse();
  place[f] = v => turns.reduce((p, m) => rot[m[1]](m[2] * Math.PI / 180, p), v);
}
const apply = (m, [x, y, z]) => [0, 1, 2].map(r => m[r] * x + m[4 + r] * y + m[8 + r] * z);

// ── Six views in both projections ──
const c = scene(), T = c.THREE;
for(const ortho of [false, true]){
  if(ortho) c.toggleProjection();
  for(const [f, want] of Object.entries(FACES)){
    const label = f + (ortho ? ' ortho' : ' perspective');
    c.setViewPreset(f);
    c.camera.updateMatrixWorld();
    const axis = n => { const v = new T.Vector3(); c.camera.matrixWorld.extractBasis(...n); return v; };
    const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3();
    axis([X, Y, Z]);
    near(X.toArray(), want.right, 1e-3, label + ' right'); near(Y.toArray(), want.up, 1e-3, label + ' up'); near(Z.toArray(), want.dir, 1e-3, label + ' direction');
    near(c.controls.target.toArray(), [60, 10, -7.5], 1e-9, label + ' is centred');
    let reach = 0;
    for(const x of [0, 120]) for(const y of [-30, 50]) for(const z of [-20, 5]){
      const p = new T.Vector3(x, y, z).project(c.camera);
      reach = Math.max(reach, Math.abs(p.x), Math.abs(p.y));
      assert.ok(Math.abs(p.z) < 1, label + ' does not clip the stock');
    }
    assert.ok(reach < 0.95 && reach > 0.5, label + ' fits the stock, reach ' + reach);

    // The cube shows the same side: its face towards the viewer, text upright.
    const q = c.camera.quaternion, m = c.viewCubeMatrix(q);
    assert.strictEqual(c.viewCubeFace(q), f, label);
    near(apply(m, place[f]([0, 0, 1])), [0, 0, 1], 1e-3, label + ' face in front');
    near(apply(m, place[f]([0, -1, 0])), [0, -1, 0], 1e-3, label + ' text upright');
    near(apply(m, place[f]([1, 0, 0])), [1, 0, 0], 1e-3, label + ' text not mirrored');
    // Every arrow leads to the face that lies on its side of the cube.
    for(const [arrow, side] of Object.entries({up: [0, -1, 0], down: [0, 1, 0], toLeft: [-1, 0, 0], toRight: [1, 0, 0]}))
      near(apply(m, place[c.VIEW_CUBE_NEXT[f][arrow]]([0, 0, 1])), side, 1e-3, label + ' arrow ' + arrow);
  }
}

// ── Eight corners: buttons at the right place, a view from that corner ──
const cornerCss = s => [s[0], -s[1], s[2]];
const corners = [];
for(const x of [-1, 1]) for(const y of [-1, 1]) for(const z of [-1, 1]) corners.push([x, y, z]);
for(const f of Object.keys(FACES)) for(const h of [-1, 1]) for(const v of [-1, 1])
  near(place[f]([h, -v, 1]), cornerCss(c.viewCubeCorner(f, h, v)), 1e-9, `${f} corner h${h} v${v} sits on that corner of the cube`);
c.setViewPreset('iso');
const isoDist = c.camera.position.distanceTo(c.controls.target);
near(c.camera.position.clone().sub(c.controls.target).toArray(), [0.8 * 288, -288, 0.7 * 288], 1e-6, 'ISO keeps its angle');
for(const ortho of [true, false]){
  if(!ortho) c.toggleProjection();
  for(const s of corners){
    const label = 'corner ' + s + (ortho ? ' ortho' : ' perspective');
    c.setViewPreset(s);
    c.camera.updateMatrixWorld();
    const dir = c.camera.position.clone().sub(c.controls.target), want = new T.Vector3(...s).normalize();
    near(dir.clone().normalize().toArray(), want.toArray(), 1e-6, label + ' looks along the diagonal');
    near([dir.length()], [isoDist], 1e-6, label + ' at the ISO distance');
    near(c.controls.target.toArray(), [60, 10, -7.5], 1e-9, label + ' is centred');
    const up = new T.Vector3(), X = new T.Vector3(), Z = new T.Vector3();
    c.camera.matrixWorld.extractBasis(X, up, Z);
    assert.ok(up.z > 0.5, label + ' keeps Z up');
    let reach = 0;
    for(const x of [0, 120]) for(const y of [-30, 50]) for(const z of [-20, 5]){
      const p = new T.Vector3(x, y, z).project(c.camera);
      reach = Math.max(reach, Math.abs(p.x), Math.abs(p.y));
    }
    // The same distance as ISO, which leaves room for the tool above the stock.
    assert.ok(reach < 0.95 && reach > 0.25, label + ' fits the stock, reach ' + reach);
    const q = c.camera.quaternion, m = c.viewCubeMatrix(q);
    assert.strictEqual(c.viewCubeFace(q), '', label + ' is not head-on');
    const nearest = corners.slice().sort((a, b) => apply(m, cornerCss(b))[2] - apply(m, cornerCss(a))[2])[0];
    assert.deepStrictEqual(nearest, s, label + ': the cube shows this corner in front');
  }
}

// ── Any other view: the matrix is the rotation of the camera ──
c.setViewPreset('iso');
assert.strictEqual(c.viewCubeFace(c.camera.quaternion), '', 'ISO is not head-on');
for(const p of [[3, -5, 2], [-4, 1, -6], [0.2, 7, 0.1]]){
  c.camera.position.set(...p).add(c.controls.target); c.camera.lookAt(c.controls.target); c.camera.updateMatrixWorld();
  const m = c.viewCubeMatrix(c.camera.quaternion), view = new T.Matrix4().copy(c.camera.matrixWorld).invert();
  for(const v of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]){
    const w = new T.Vector3(...v).transformDirection(view);
    near(apply(m, [v[0], -v[1], v[2]]), [w.x, -w.y, w.z], 1e-6, 'cube turns with the camera');
  }
}

// ── Synchronisation and arrows through the page elements ──
{
  const cls = new Set(), box = {style: {}}, cube = {style: {}, classList: {toggle: (n, on) => on ? cls.add(n) : cls.delete(n)}};
  const s = scene({viewCubeBox: box, viewCube: cube});
  s.setViewPreset('front'); s._viewCubeSync();
  assert.ok(/^matrix3d\(/.test(box.style.transform) && cls.has('head-on'), 'arrows appear head-on');
  const seen = [];
  for(const d of ['toRight', 'toRight', 'toRight', 'toRight', 'up', 'down', 'down', 'up']){ s.viewCubeStep(d); s._viewCubeSync(); seen.push(s._viewCubeFace); }
  assert.deepStrictEqual(seen, ['right', 'back', 'left', 'front', 'top', 'front', 'bottom', 'front']);
  s.setViewPreset('iso'); s._viewCubeSync();
  assert.ok(!cls.has('head-on'), 'no arrows in ISO');
  const at = s.camera.position.clone(); s.viewCubeStep('up');
  assert.ok(s.camera.position.equals(at), 'an arrow does nothing without a head-on face');
  const before = box.style.transform; box.style.transform = 'kept'; s._viewCubeSync();
  assert.strictEqual(box.style.transform, 'kept', 'an unchanged camera does not touch the page'); assert.notStrictEqual(before, 'kept');
}

// ── Corner buttons on the page ──
{
  const box = fakeEl(), s = scene({viewCubeBox: box});
  s._viewCubeCorners(); s._viewCubeCorners();
  assert.deepStrictEqual(box.children.map(l => l.attrs['data-face']), Object.keys(FACES), 'one layer per face, made once');
  const count = {};
  for(const layer of box.children){
    assert.strictEqual(layer.className, 'vc-corners');
    assert.strictEqual(layer.children.length, 4);
    for(const b of layer.children){
      assert.strictEqual(b.className, 'vc-corner');
      assert.strictEqual(b.attrs['data-i18n-title'], 'view3d.cornerTitle');
      assert.deepStrictEqual(b.attrs['data-corner'], s.viewCubeCorner(layer.attrs['data-face'], +b.attrs['data-h'], +b.attrs['data-v']).join());
      count[b.attrs['data-corner']] = (count[b.attrs['data-corner']] || 0) + 1;
    }
  }
  assert.deepStrictEqual(Object.values(count), Array(8).fill(3), 'every corner is on three faces');
  // The mouse on one square lights the whole corner, and only that corner.
  const all = box.children.flatMap(l => l.children), hot = () => all.filter(b => b.cls.has('hot')).map(b => b.attrs['data-corner']);
  const one = all[5];
  one.onpointerenter({pointerType: 'mouse'});
  assert.deepStrictEqual(hot(), Array(3).fill(one.attrs['data-corner']), 'one corner lights as one piece');
  one.onpointerleave({pointerType: 'mouse'});
  assert.deepStrictEqual(hot(), [], 'and goes dark together');
  one.onpointerenter({pointerType: 'touch'});
  assert.deepStrictEqual(hot(), [], 'a tap does not leave a lit corner behind');
  assert.ok(/@media \(hover:hover\)\{[^@]*#viewCube \.vc-corner\.hot\{background:/.test(css), 'lit corners only where a mouse can hover');
  const b = box.children[3].children[0];
  b.onclick();
  const s3 = b.attrs['data-corner'].split(',').map(Number), dir = s.camera.position.clone().sub(s.controls.target).normalize();
  near(dir.toArray(), new s.THREE.Vector3(...s3).normalize().toArray(), 1e-6, 'a click turns the view');
  for(const [sel, side] of [['[data-h="-1"]', 'left:0'], ['[data-h="1"]', 'right:0'], ['[data-v="1"]', 'top:0'], ['[data-v="-1"]', 'bottom:0']])
    assert.ok(css.includes('.vc-corner' + sel + '{' + side + ';}'), sel + ' sits at ' + side);
}

// ── Place: beside the buttons if there is room, below those that reach under it ──
{
  const rect = (left, top, right, bottom) => ({getBoundingClientRect: () => ({left, top, right, bottom, width: right - left, height: bottom - top})});
  const layout = (paneH, buttons) => {
    const cube = {style: {}, offsetWidth: 94, offsetHeight: 120, parentElement: rect(0, 100, 375, 100 + paneH), ...rect(273, 102, 367, 222)};
    scene({viewCube: cube, canvasTopButtons: {children: buttons}})._viewCubeLayout();
    return [cube.style.top, cube.style.visibility];
  };
  assert.deepStrictEqual(layout(480, [rect(10, 110, 90, 138), rect(96, 110, 260, 138)]), ['', '']);
  assert.deepStrictEqual(layout(480, [rect(10, 110, 90, 138), rect(240, 110, 340, 138)]), ['38px', '']);
  assert.deepStrictEqual(layout(480, [rect(240, 110, 340, 138), rect(10, 144, 100, 172)]), ['38px', ''], 'a wrapped row that ends before the cube does not count');
  assert.deepStrictEqual(layout(480, [rect(0, 0, 0, 0)]), ['', ''], 'hidden buttons do not count');
  assert.deepStrictEqual(layout(60, []), ['', 'hidden'], 'a pane lower than the cube');
}

// ── Markup: one button per face and arrow, all translated ──
const part = html.slice(html.indexOf('id="viewCube"'), html.indexOf('id="scrubberBar"'));
assert.deepStrictEqual([...part.matchAll(/data-face="(\w+)" onclick="setViewPreset\('(\w+)'\)"/g)].map(m => [m[1], m[2]]), ['top', 'front', 'right', 'back', 'left', 'bottom'].map(f => [f, f]));
assert.deepStrictEqual([...part.matchAll(/data-dir="(\w+)" onclick="viewCubeStep\('(\w+)'\)"/g)].map(m => [m[1], m[2]]), ['up', 'down', 'toLeft', 'toRight'].map(d => [d, d]));
assert.ok(/id="viewHomeBtn"[^>]*setViewPreset\('iso'\)/.test(part) && /id="projToggle"[^>]*toggleProjection\(\)/.test(part));
const de = read('web/i18n.js');
for(const key of new Set([...part.matchAll(/data-i18n(?:-\w+)?="(view3d\.\w+)"/g)].map(m => m[1]).concat('view3d.cornerTitle'))) assert.ok(de.includes("'" + key + "':"), key + ' is translated');
assert.ok(!/viewBar/.test(html + css + read('core/view2d.js')), 'the old bar is gone');
console.log('view-cube: six views, upright faces, corners, arrows, synchronisation and placement verified');
