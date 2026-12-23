// measure-tool — web reference; Android port of the October 2026 audit fixes is pending.

function makeBuf(maxSeg, color, opacity){
  var cap = maxSeg*6;
  var arr = new Float32Array(cap);
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  geo.setDrawRange(0,0);
  var mat = new THREE.LineBasicMaterial({color:color, transparent:opacity<1, opacity:opacity});
  var seg = new THREE.LineSegments(geo, mat);
  seg.frustumCulled = false;
  return {arr:arr, geo:geo, seg:seg, count:0, cap:cap, clean:0};
}

function bufAppend(buf, a, b){
  if(buf.count+6 > buf.cap) return;
  var i = buf.count;
  buf.arr[i]=a.x; buf.arr[i+1]=a.y; buf.arr[i+2]=a.z;
  buf.arr[i+3]=b.x; buf.arr[i+4]=b.y; buf.arr[i+5]=b.z;
  buf.count += 6;
}

function bufRefresh(buf, partialA, partialB){
  var draw = buf.count;
  if(partialA){
    if(buf.count+6 <= buf.cap){
      var i = buf.count;
      buf.arr[i]=partialA.x; buf.arr[i+1]=partialA.y; buf.arr[i+2]=partialA.z;
      buf.arr[i+3]=partialB.x; buf.arr[i+4]=partialB.y; buf.arr[i+5]=partialB.z;
      draw = buf.count+6;
    }
  }
  buf.geo.setDrawRange(0, draw/3);
  // Upload only the part that changed since the last refresh. A range still
  // waiting for the renderer (which resets its count to -1) is extended.
  var start = buf.clean;
  if(draw<=start) return;
  var pos = buf.geo.attributes.position, range = pos.updateRange, end = draw;
  if(range.count>=0){
    start = Math.min(start, range.offset);
    end = Math.max(end, range.offset+range.count);
  }
  range.offset = start;
  range.count = end-start;
  pos.needsUpdate = true;
  buf.clean = buf.count; // the partial segment is rewritten by the next refresh
}

function bufClear(buf){ buf.count=0; buf.clean=0; buf.geo.setDrawRange(0,0); } // nothing drawn, nothing to upload

var _measureNotice = '';

function _measureRepaint(){
  if(typeof THREE_OK!=='undefined' && THREE_OK && renderer && scene && camera && typeof render3dFrame==='function'){
    render3dFrame();
  }
}

function _clearMeasurePending(){
  if(!measurePending) return;
  if(measurePending._marker){
    if(typeof scene!=='undefined' && scene) scene.remove(measurePending._marker);
    if(measurePending._marker.geometry) measurePending._marker.geometry.dispose();
  }
  if(measurePending._markers){
    for(var i=0; i<measurePending._markers.length; i++){
      var m = measurePending._markers[i];
      if(m && m !== measurePending._marker){
        if(typeof scene!=='undefined' && scene) scene.remove(m);
        if(m.geometry) m.geometry.dispose();
      }
    }
  }
  measurePending = null;
}

function toggleMeasure(){
  measureMode = !measureMode;
  _measureNotice = '';
  var btn = document.getElementById('measureBtn');
  if(btn){
    btn.style.borderColor = measureMode ? 'var(--accent)' : 'var(--border)';
    btn.style.color       = measureMode ? 'var(--accent)' : 'var(--text3)';
  }
  if(measureMode){
    renderMeasureOverlay();
    // show existing markers
    measureItems.forEach(function(it){ it.markers.forEach(function(m){ if(typeof scene!=='undefined' && scene) scene.add(m); }); });
    updateViewHint();
  } else {
    _clearMeasurePending();
    // hide markers but keep data
    measureItems.forEach(function(it){ it.markers.forEach(function(m){ if(typeof scene!=='undefined' && scene) scene.remove(m); }); });
    var ov = document.getElementById('measureOverlay');
    if(ov) ov.style.display = 'none';
    updateViewHint();
  }
  _measureRepaint();
}

function setMeasureMode(m){
  measureSubMode = m;
  _measureNotice = '';
  _clearMeasurePending();
  renderMeasureOverlay();
  updateViewHint();
  _measureRepaint();
}

// Mouse with the used button filled, or fingers on a touch screen.
function viewHintIcon(kind){
  var on = 'fill="currentColor"', svg = '<svg class="vh-icon" width="16" height="20" viewBox="0 0 16 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  if(kind.indexOf('touch') === 0){
    var tip = function(x, y){ return '<circle class="vh-on" cx="' + x + '" cy="' + y + '" r="2.6" ' + on + ' stroke="none"/>'; };
    if(kind === 'touch1') return svg + tip(8, 11) + '<path d="M2.5 13.5a6 6 0 1 1 11 0M12 11.6l1.5 2 1.8-1.7"/></svg>';
    if(kind === 'touchPinch') return svg + tip(3.6, 15) + tip(12.4, 5) + '<path d="M6 12.2l4-4.6M6 9.4v2.8h2.8M10 10.4V7.6H7.2"/></svg>';
    return svg + tip(4.5, 14) + tip(11.5, 14) + '<path d="M2 6h12M4.2 3.8 2 6l2.2 2.2M11.8 3.8 14 6l-2.2 2.2"/></svg>';
  }
  var button = kind === 'left' ? '<path class="vh-on" d="M7.3 1.6A5.8 5.8 0 0 0 2 7.4v1.4h5.3z" ' + on + ' stroke="none"/>'
    : kind === 'right' ? '<path class="vh-on" d="M8.7 1.6A5.8 5.8 0 0 1 14 7.4v1.4H8.7z" ' + on + ' stroke="none"/>'
    : '<rect class="vh-on" x="6.3" y="3.2" width="3.4" height="5.2" rx="1.7" ' + on + ' stroke="none"/>';
  return svg + button + '<rect x="1.8" y="1.4" width="12.4" height="17.2" rx="6.2"/>' +
    (kind === 'wheel' ? '' : '<path d="M8 1.6v7.2M1.9 8.8h12.2"/>') + '</svg>';
}

function viewHintHtml(){
  var touch = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
  var tr = typeof _simTr === 'function' ? _simTr : function(key, fallback){ return fallback; };
  var items = touch
    ? [['touch1', tr('hint.rotate', 'Rotate'), tr('hint.touchRotate', 'One finger')],
       ['touchPinch', tr('hint.zoom', 'Zoom'), tr('hint.touchZoom', 'Pinch with two fingers')],
       ['touch2', tr('hint.pan', 'Pan'), tr('hint.touchPan', 'Drag with two fingers')]]
    : [['left', tr('hint.rotate', 'Rotate'), tr('hint.mouseRotate', 'Drag with the left mouse button')],
       ['wheel', tr('hint.zoom', 'Zoom'), tr('hint.mouseZoom', 'Turn the mouse wheel')],
       ['right', tr('hint.pan', 'Pan'), tr('hint.mousePan', 'Drag with the right mouse button')]];
  return items.map(function(item){
    return '<span class="vh-item" title="' + item[2] + '" aria-label="' + item[1] + ': ' + item[2] + '">' + viewHintIcon(item[0]) + '<span>' + item[1] + '</span></span>';
  }).join('');
}

function updateViewHint(){
  var el = document.getElementById('viewHint');
  if(!el) return;
  if(!measureMode){
    el.innerHTML = viewHintHtml();
  } else if(_measureNotice){
    el.textContent = _measureNotice;
  } else if(measureSubMode==='point'){
    el.textContent = typeof _simTr==='function' ? _simTr('measure.hintPoint', 'click surface to place point') : 'click surface to place point';
  } else if(measureSubMode==='circle'){
    var n = (measurePending && measurePending.pts) ? measurePending.pts.length : 0;
    if(n===0) el.textContent = typeof _simTr==='function' ? _simTr('measure.hintCircle1', 'click 1st point on circle') : 'click 1st point on circle';
    else if(n===1) el.textContent = typeof _simTr==='function' ? _simTr('measure.hintCircle2', 'click 2nd point on circle') : 'click 2nd point on circle';
    else el.textContent = typeof _simTr==='function' ? _simTr('measure.hintCircle3', 'click 3rd point on circle') : 'click 3rd point on circle';
  } else {
    el.textContent = measurePending
      ? (typeof _simTr==='function' ? _simTr('measure.hintDist2', 'click 2nd point') : 'click 2nd point')
      : (typeof _simTr==='function' ? _simTr('measure.hintDist1', 'click 1st point') : 'click 1st point');
  }
}

function _measureCellSize(){
  if(typeof VX!=='undefined' && VX){
    if(!VX.chunked && VX.refineCell) return VX.refineCell;
    if(VX.dx || VX.dy || VX.dz) return Math.max(VX.dx||0, VX.dy||0, VX.dz||0);
  }
  return 0;
}

function _measureIsBlockObj(obj){
  if(typeof blockMesh==='undefined' || !blockMesh || !obj) return false;
  var cur = obj;
  while(cur){
    if(cur === blockMesh) return true;
    cur = cur.parent;
  }
  return false;
}

function _measureRayPlane(ray, pl){
  if(!ray || !pl || !ray.origin || !ray.direction) return null;
  var denom = pl.normal.x*ray.direction.x + pl.normal.y*ray.direction.y + pl.normal.z*ray.direction.z;
  var dist = pl.normal.x*ray.origin.x + pl.normal.y*ray.origin.y + pl.normal.z*ray.origin.z + pl.constant;
  if(Math.abs(denom) < 1e-9){
    if(Math.abs(dist) <= 1e-6){
      return ray.origin.clone ? ray.origin.clone() : {x:ray.origin.x, y:ray.origin.y, z:ray.origin.z};
    }
    return null;
  }
  var t = -dist / denom;
  if(t < -1e-6) return null;
  if(t < 0) t = 0;
  var x = ray.origin.x + ray.direction.x*t;
  var y = ray.origin.y + ray.direction.y*t;
  var z = ray.origin.z + ray.direction.z*t;
  return (typeof THREE!=='undefined' && THREE && THREE.Vector3) ? new THREE.Vector3(x, y, z) : {x:x, y:y, z:z};
}

function measurePickHit(hits, ray){
  if(!hits || !hits.length) return null;
  var secOn = (typeof SECTION!=='undefined' && SECTION && SECTION.on);
  for(var i=0; i<hits.length; i++){
    var hit = hits[i];
    if(!hit || !hit.point) continue;
    if(secOn && typeof sectionKeeps==='function' && !sectionKeeps(hit.point)) continue;
    var isBlock = _measureIsBlockObj(hit.object);
    var outN = null;
    if(hit.face && hit.face.normal){
      outN = hit.face.normal.clone ? hit.face.normal.clone()
        : (typeof THREE!=='undefined' && THREE && THREE.Vector3
          ? new THREE.Vector3(hit.face.normal.x, hit.face.normal.y, hit.face.normal.z)
          : {x:hit.face.normal.x, y:hit.face.normal.y, z:hit.face.normal.z});
      if(hit.object && hit.object.matrixWorld && typeof THREE!=='undefined' && THREE && THREE.Matrix3 && outN.applyNormalMatrix){
        var nm = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
        outN.applyNormalMatrix(nm);
      } else if(outN.normalize){
        outN.normalize();
      }
      // Voxel mesh triangles wind inward (F2), so negate to point out of material.
      if(!isBlock){
        if(outN.negate) outN.negate();
        else { outN.x = -outN.x; outN.y = -outN.y; outN.z = -outN.z; }
      }
    }
    var fromInside = false;
    if(outN && ray && ray.direction){
      fromInside = (outN.x*ray.direction.x + outN.y*ray.direction.y + outN.z*ray.direction.z) > 0;
    }
    if(secOn && fromInside && typeof sectionPlane==='function'){
      var pl = sectionPlane();
      var cutPt = _measureRayPlane(ray, pl);
      if(cutPt){
        var pn = (typeof THREE!=='undefined' && THREE && THREE.Vector3)
          ? new THREE.Vector3(-pl.normal.x, -pl.normal.y, -pl.normal.z).normalize()
          : {x:-pl.normal.x, y:-pl.normal.y, z:-pl.normal.z};
        return {point:cutPt, normal:pn, onSection:true};
      }
    }
    var pt = hit.point.clone ? hit.point.clone()
      : (typeof THREE!=='undefined' && THREE && THREE.Vector3
        ? new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z)
        : {x:hit.point.x, y:hit.point.y, z:hit.point.z});
    return {point:pt, normal:outN, onSection:false};
  }
  return null;
}

function circleFrom3(p1, p2, p3){
  if(!p1 || !p2 || !p3) return null;
  // Try XY projection first so clicks at different heights on a vertical hole work.
  var ax = p2.x - p1.x, ay = p2.y - p1.y;
  var bx = p3.x - p1.x, by = p3.y - p1.y;
  var cx = p3.x - p2.x, cy = p3.y - p2.y;
  var max2 = Math.max(ax*ax+ay*ay, bx*bx+by*by, cx*cx+cy*cy);
  var crossXY = ax*by - ay*bx;
  var area2XY = Math.abs(crossXY);
  if(max2 >= 1e-12 && area2XY >= 0.02*max2){
    var D = 2*crossXY;
    var a2 = ax*ax + ay*ay, b2 = bx*bx + by*by;
    var ux = (by*a2 - ay*b2) / D;
    var uy = (ax*b2 - bx*a2) / D;
    return {
      x: p1.x + ux,
      y: p1.y + uy,
      z: (p1.z + p2.z + p3.z) / 3,
      r: Math.sqrt(ux*ux + uy*uy),
      normal: {x:0, y:0, z:1},
      plane: 'xy'
    };
  }
  // XY projection is nearly flat: fit in the 3D plane of the three points.
  var e1x = p2.x-p1.x, e1y = p2.y-p1.y, e1z = p2.z-p1.z;
  var e2x = p3.x-p1.x, e2y = p3.y-p1.y, e2z = p3.z-p1.z;
  var e3x = p3.x-p2.x, e3y = p3.y-p2.y, e3z = p3.z-p2.z;
  var nx = e1y*e2z - e1z*e2y;
  var ny = e1z*e2x - e1x*e2z;
  var nz = e1x*e2y - e1y*e2x;
  var area2_3d = Math.sqrt(nx*nx + ny*ny + nz*nz);
  var max3 = Math.max(e1x*e1x+e1y*e1y+e1z*e1z, e2x*e2x+e2y*e2y+e2z*e2z, e3x*e3x+e3y*e3y+e3z*e3z);
  if(max3 < 1e-12 || area2_3d < 0.02*max3) return null;
  var wx = nx/area2_3d, wy = ny/area2_3d, wz = nz/area2_3d;
  var len1 = Math.sqrt(e1x*e1x + e1y*e1y + e1z*e1z);
  var ux3 = e1x/len1, uy3 = e1y/len1, uz3 = e1z/len1;
  var vx3 = wy*uz3 - wz*uy3;
  var vy3 = wz*ux3 - wx*uz3;
  var vz3 = wx*uy3 - wy*ux3;
  var u3 = e2x*ux3 + e2y*uy3 + e2z*uz3;
  var v3 = e2x*vx3 + e2y*vy3 + e2z*vz3;
  if(Math.abs(v3) < 1e-12) return null;
  var cu = len1 * 0.5;
  var cv = (u3*u3 + v3*v3 - len1*u3) / (2*v3);
  return {
    x: p1.x + cu*ux3 + cv*vx3,
    y: p1.y + cu*uy3 + cv*vy3,
    z: p1.z + cu*uz3 + cv*vz3,
    r: Math.sqrt(cu*cu + cv*cv),
    normal: {x:wx, y:wy, z:wz},
    plane: '3d'
  };
}

// Programmed floor levels at this XY: feed moves that are level or plunge
// straight and pass over the point within the tool radius. Helix and ramp moves
// end at many heights that are no floors, also right beside the real one.
function _measureFloorLevels(pt, cell){
  var out = [];
  if(typeof sub==='undefined' || !Array.isArray(sub)) return out;
  for(var i=0; i<sub.length; i++){
    var seg = sub[i];
    if(!seg || seg.rapid || !seg.to || !isFinite(seg.to.z) || Math.abs(seg.to.z - pt.z) > cell) continue;
    var a = seg.from || seg.to, b = seg.to;
    var dx = b.x - a.x, dy = b.y - a.y, len2 = dx*dx + dy*dy;
    if(len2 > 1e-8 && Math.abs(b.z - a.z) > 1e-4) continue;
    var tool = typeof getToolByNum==='function' ? getToolByNum(seg.toolNum) : null;
    var reach = (tool ? (tool.R||0) + (tool.DR||0) + (seg.drPgm||0) : 0) + cell;
    var k = len2 > 1e-8 ? Math.max(0, Math.min(1, ((pt.x-a.x)*dx + (pt.y-a.y)*dy) / len2)) : 0;
    var ex = a.x + k*dx - pt.x, ey = a.y + k*dy - pt.y;
    if(ex*ex + ey*ey <= reach*reach) out.push(b.z);
  }
  return out;
}

function snapPt(pt, normal, onSection){
  if(!pt) return pt;
  if(onSection){
    if(typeof SECTION!=='undefined' && SECTION && SECTION.on){
      pt[SECTION.axis] = SECTION.pos;
    }
    return pt;
  }
  if(!normal){
    if(typeof prog==='undefined' || !prog || !prog.blkMin || !prog.blkMax) return pt;
    var tol0=0.05, mn0=prog.blkMin, mx0=prog.blkMax;
    if(Math.abs(pt.x-mn0.x)<tol0) pt.x=mn0.x; else if(Math.abs(pt.x-mx0.x)<tol0) pt.x=mx0.x;
    if(Math.abs(pt.y-mn0.y)<tol0) pt.y=mn0.y; else if(Math.abs(pt.y-mx0.y)<tol0) pt.y=mx0.y;
    if(Math.abs(pt.z-mn0.z)<tol0) pt.z=mn0.z; else if(Math.abs(pt.z-mx0.z)<tol0) pt.z=mx0.z;
    return pt;
  }
  var ax = Math.abs(normal.x), ay = Math.abs(normal.y), az = Math.abs(normal.z);
  var len = Math.sqrt(ax*ax + ay*ay + az*az);
  if(!(len > 1e-9)) return pt;
  ax /= len; ay /= len; az /= len;
  var axis = null;
  if(ax > 0.99) axis = 'x';
  else if(ay > 0.99) axis = 'y';
  else if(az > 0.99) axis = 'z';
  if(!axis) return pt;
  var cell = _measureCellSize();
  var tol = cell > 0 ? 0.75 * cell : 0.05;
  var cands = [];
  if(typeof prog!=='undefined' && prog && prog.blkMin && prog.blkMax){
    if(typeof prog.blkMin[axis]==='number' && isFinite(prog.blkMin[axis])) cands.push(prog.blkMin[axis]);
    if(typeof prog.blkMax[axis]==='number' && isFinite(prog.blkMax[axis])) cands.push(prog.blkMax[axis]);
  }
  if(axis==='z' && normal.z > 0){
    // A floor cut here replaces the stock top, even when both are in reach.
    var floors = _measureFloorLevels(pt, tol);
    if(floors.length) cands = floors;
  }
  var best = null, bestD = tol;
  for(var j=0; j<cands.length; j++){
    var d = Math.abs(pt[axis] - cands[j]);
    if(d <= tol && (best === null || d < bestD)){
      bestD = d;
      best = cands[j];
    }
  }
  if(best !== null) pt[axis] = best;
  return pt;
}

function makeSphere(pt, color){
  var geo = new THREE.SphereGeometry(0.6,8,8);
  var c = color !== undefined ? color : 0xe8530a;
  var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({color:c}));
  m.position.set(pt.x,pt.y,pt.z);
  if(typeof scene!=='undefined' && scene) scene.add(m);
  return m;
}

function makeLine(p1, p2, color){
  var geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p1.x,p1.y,p1.z),new THREE.Vector3(p2.x,p2.y,p2.z)]);
  var c = color !== undefined ? color : 0xe8530a;
  var l = new THREE.Line(geo, new THREE.LineBasicMaterial({color:c}));
  if(typeof scene!=='undefined' && scene) scene.add(l);
  return l;
}

function makeCircleMarkers(c, color){
  var col = color !== undefined ? color : 0x1da06a;
  var w = c.normal || {x:0, y:0, z:1};
  var rx = Math.abs(w.z) < 0.9 ? 0 : 1, ry = 0, rz = Math.abs(w.z) < 0.9 ? 1 : 0;
  var ux = ry*w.z - rz*w.y, uy = rz*w.x - rx*w.z, uz = rx*w.y - ry*w.x;
  var ul = Math.sqrt(ux*ux + uy*uy + uz*uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  var vx = w.y*uz - w.z*uy, vy = w.z*ux - w.x*uz, vz = w.x*uy - w.y*ux;
  var pts = [];
  var segs = 64;
  for(var i=0; i<=segs; i++){
    var a = (i / segs) * Math.PI * 2;
    var ca = Math.cos(a)*c.r, sa = Math.sin(a)*c.r;
    pts.push(new THREE.Vector3(c.x + ca*ux + sa*vx, c.y + ca*uy + sa*vy, c.z + ca*uz + sa*vz));
  }
  var ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color:col}));
  if(typeof scene!=='undefined' && scene) scene.add(ring);
  var cr = Math.min(Math.max(c.r*0.2, 0.8), 3);
  var c1 = makeLine({x:c.x-cr*ux, y:c.y-cr*uy, z:c.z-cr*uz}, {x:c.x+cr*ux, y:c.y+cr*uy, z:c.z+cr*uz}, col);
  var c2 = makeLine({x:c.x-cr*vx, y:c.y-cr*vy, z:c.z-cr*vz}, {x:c.x+cr*vx, y:c.y+cr*vy, z:c.z+cr*vz}, col);
  var ctr = makeSphere(c, col);
  return [ring, c1, c2, ctr];
}

function addItem(item){
  if(measureItems.length >= 10){
    var old2 = measureItems.shift();
    old2.markers.forEach(function(m){ if(typeof scene!=='undefined' && scene) scene.remove(m); if(m.geometry) m.geometry.dispose(); });
  }
  measureItems.push(item);
  renderMeasureOverlay();
  _measureRepaint();
}

function handleMeasureClick(pt, normal, onSection){
  if(!pt) return;
  _measureNotice = '';
  pt = snapPt(pt, normal, onSection);
  if(measureSubMode==='point'){
    var m = makeSphere(pt);
    addItem({type:'point', data:{x:+pt.x.toFixed(3),y:+pt.y.toFixed(3),z:+pt.z.toFixed(3)}, markers:[m]});
    updateViewHint();
  } else if(measureSubMode==='circle'){
    var p = {x:+pt.x.toFixed(3), y:+pt.y.toFixed(3), z:+pt.z.toFixed(3)};
    var sm = makeSphere(pt, 0x1da06a);
    if(!measurePending || !measurePending.pts){
      measurePending = {pts:[p], _markers:[sm]};
      renderMeasureOverlay();
      updateViewHint();
      _measureRepaint();
    } else if(measurePending.pts.length < 2){
      measurePending.pts.push(p);
      measurePending._markers.push(sm);
      renderMeasureOverlay();
      updateViewHint();
      _measureRepaint();
    } else {
      var pts = measurePending.pts;
      var ms = measurePending._markers.concat([sm]);
      var fit = circleFrom3(pts[0], pts[1], p);
      if(!fit){
        measurePending._markers = ms;
        _clearMeasurePending();
        _measureNotice = typeof _simTr==='function'
          ? _simTr('measure.collinear', 'points are on one line \u2014 pick again')
          : 'points are on one line \u2014 pick again';
        renderMeasureOverlay();
        updateViewHint();
        _measureRepaint();
        return;
      }
      var cMarkers = makeCircleMarkers(fit, 0x1da06a);
      measurePending = null;
      addItem({
        type:'circle',
        data:{
          x:+fit.x.toFixed(3),
          y:+fit.y.toFixed(3),
          z:+fit.z.toFixed(3),
          r:+fit.r.toFixed(3),
          d:+(fit.r*2).toFixed(3),
          plane:fit.plane,
          acc:_measureCellSize()
        },
        markers:ms.concat(cMarkers)
      });
      updateViewHint();
    }
  } else {
    if(!measurePending){
      measurePending = {x:+pt.x.toFixed(3),y:+pt.y.toFixed(3),z:+pt.z.toFixed(3)};
      var m1 = makeSphere(pt, 0x4a9eff);
      measurePending._marker = m1;
      measurePending._markers = [m1];
      renderMeasureOverlay();
      updateViewHint();
      _measureRepaint();
    } else {
      var p1 = measurePending, p2 = {x:+pt.x.toFixed(3),y:+pt.y.toFixed(3),z:+pt.z.toFixed(3)};
      var m1b = measurePending._marker;
      var m2 = makeSphere(pt, 0x4a9eff);
      // 3 orthogonal lines
      var mid1 = {x:p2.x,y:p1.y,z:p1.z};
      var mid2 = {x:p2.x,y:p2.y,z:p1.z};
      var lx = makeLine(p1, mid1, 0xff5d5d);
      var ly = makeLine(mid1, mid2, 0x1da06a);
      var lz = makeLine(mid2, p2, 0x4a9eff);
      var ms2 = [m1b, m2, lx, ly, lz];
      measurePending = null;
      addItem({type:'dist', data:{p1:p1,p2:p2,dx:Math.abs(p2.x-p1.x),dy:Math.abs(p2.y-p1.y),dz:Math.abs(p2.z-p1.z),d3:Math.sqrt(Math.pow(p2.x-p1.x,2)+Math.pow(p2.y-p1.y,2)+Math.pow(p2.z-p1.z,2))}, markers:ms2});
      updateViewHint();
    }
  }
}

function deleteMeasureItem(i){
  if(i<0||i>=measureItems.length) return;
  measureItems[i].markers.forEach(function(m){ if(typeof scene!=='undefined' && scene) scene.remove(m); if(m.geometry) m.geometry.dispose(); });
  measureItems.splice(i,1);
  renderMeasureOverlay();
  _measureRepaint();
}

function clearMeasure(){
  measureItems.forEach(function(it){ it.markers.forEach(function(m){ if(typeof scene!=='undefined' && scene) scene.remove(m); if(m.geometry) m.geometry.dispose(); }); });
  measureItems = [];
  _measureNotice = '';
  _clearMeasurePending();
  renderMeasureOverlay();
  updateViewHint();
  _measureRepaint();
}

function renderMeasureOverlay(){
  var el = document.getElementById('measureOverlay');
  if(!el) return;
  if(!measureMode){ el.style.display='none'; return; }
  el.style.display='block';
  var trPt = typeof _simTr==='function' ? _simTr('measure.point', 'Point') : 'Point';
  var trDist = typeof _simTr==='function' ? _simTr('measure.dist', 'Distance') : 'Distance';
  var trCirc = typeof _simTr==='function' ? _simTr('measure.circle', 'Circle \u00d8') : 'Circle \u00d8';
  var trEmpty = typeof _simTr==='function' ? _simTr('measure.empty', 'no measurements yet') : 'no measurements yet';
  var trClear = typeof _simTr==='function' ? _simTr('measure.clear', 'clear all') : 'clear all';
  var sub = '<div style="display:flex;gap:4px;margin-bottom:8px;">'
    +'<button onclick="setMeasureMode(&quot;point&quot;)" style="flex:1;font-family:var(--mono);font-size:10px;padding:3px 4px;border:1px solid '+(measureSubMode==="point"?"var(--accent)":"var(--border)")+';border-radius:4px;background:'+(measureSubMode==="point"?"var(--accent)":"none")+';color:'+(measureSubMode==="point"?"#fff":"var(--text3)")+';cursor:pointer;white-space:nowrap;">'+trPt+'</button>'
    +'<button onclick="setMeasureMode(&quot;dist&quot;)" style="flex:1;font-family:var(--mono);font-size:10px;padding:3px 4px;border:1px solid '+(measureSubMode==="dist"?"var(--accent3)":"var(--border)")+';border-radius:4px;background:'+(measureSubMode==="dist"?"var(--accent3)":"none")+';color:'+(measureSubMode==="dist"?"#fff":"var(--text3)")+';cursor:pointer;white-space:nowrap;">'+trDist+'</button>'
    +'<button onclick="setMeasureMode(&quot;circle&quot;)" style="flex:1;font-family:var(--mono);font-size:10px;padding:3px 4px;border:1px solid '+(measureSubMode==="circle"?"#1da06a":"var(--border)")+';border-radius:4px;background:'+(measureSubMode==="circle"?"#1da06a":"none")+';color:'+(measureSubMode==="circle"?"#fff":"var(--text3)")+';cursor:pointer;white-space:nowrap;">'+trCirc+'</button>'
    +'</div>';
  var notice = _measureNotice ? '<div style="color:#f59e0b;font-size:10px;margin-bottom:6px;">'+_measureNotice+'</div>' : '';
  var items = '';
  if(measureItems.length===0){
    items = '<div style="color:var(--text3);font-size:10px;">'+trEmpty+'</div>';
  } else {
    measureItems.forEach(function(it,i){
      if(it.type==='point'){
        var p=it.data;
        items += '<div style="padding:4px 0;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">'
          +'<span><span style="color:var(--accent);">P</span> X<b>'+p.x.toFixed(2)+'</b> Y<b>'+p.y.toFixed(2)+'</b> Z<b>'+p.z.toFixed(2)+'</b></span>'
          +'<span style="cursor:pointer;color:var(--text3);padding-left:6px;" onclick="deleteMeasureItem('+i+')">\u2715</span></div>';
      } else if(it.type==='circle'){
        var c=it.data;
        var ctrTxt = 'Xc'+c.x.toFixed(2)+' Yc'+c.y.toFixed(2)+(c.plane!=='xy' ? ' Zc'+c.z.toFixed(2) : '');
        var accTxt = c.acc > 0 ? ' &plusmn;'+c.acc.toFixed(2)+' mm' : '';
        items += '<div style="padding:4px 0;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:start;">'
          +'<span><span style="color:#1da06a;">\u00d8</span> <b>'+(c.r*2).toFixed(2)+'</b> <span style="color:var(--text3);">R</span><b>'+c.r.toFixed(2)+'</b>'
          +'<br><span style="color:var(--text3);font-size:9px;">'+ctrTxt+accTxt+'</span></span>'
          +'<span style="cursor:pointer;color:var(--text3);padding-left:6px;" onclick="deleteMeasureItem('+i+')">\u2715</span></div>';
      } else {
        var d=it.data;
        items += '<div style="padding:4px 0;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:start;">'
          +'<span><span style="color:var(--accent3);">D</span> '
          +'<span style="color:#ff5d5d;">X'+d.dx.toFixed(2)+'</span> '
          +'<span style="color:#5dcaa5;">Y'+d.dy.toFixed(2)+'</span> '
          +'<span style="color:#4a9eff;">Z'+d.dz.toFixed(2)+'</span>'
          +'<br><span style="color:var(--text3);font-size:9px;">3D: '+d.d3.toFixed(2)+' mm</span></span>'
          +'<span style="cursor:pointer;color:var(--text3);padding-left:6px;" onclick="deleteMeasureItem('+i+')">\u2715</span></div>';
      }
    });
  }
  var clearBtn = measureItems.length>0 ? '<div style="margin-top:6px;cursor:pointer;color:var(--text3);font-size:10px;text-align:right;" onclick="clearMeasure()">'+trClear+'</div>' : '';
  el.innerHTML = sub + notice + items + clearBtn;
}

function initMeasureRaycaster(){
  if(!THREE_OK || !renderer) return;
  measureRaycaster = new THREE.Raycaster();

  function doMeasureHit(clientX, clientY){
    if(!measureMode||!measureRaycaster) return;
    var rect=renderer.domElement.getBoundingClientRect();
    var mouse=new THREE.Vector2(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1);
    measureRaycaster.setFromCamera(mouse,camera);
    var targets=[];
    if(VX&&VX.mesh&&VX.mesh.visible) targets.push(VX.mesh);
    if(blockMesh&&blockMesh.visible) targets.push(blockMesh);
    // VX.mesh can be a Group of incrementally rebuilt chunk meshes.
    var hits=measureRaycaster.intersectObjects(targets,true);
    var pick=measurePickHit(hits, measureRaycaster.ray);
    if(pick) handleMeasureClick(pick.point, pick.normal, pick.onSection);
  }

  // Mouse
  renderer.domElement.addEventListener('mousedown', function(e){ measureMouseDown={x:e.clientX,y:e.clientY}; });
  renderer.domElement.addEventListener('click', function(e){
    if(!measureMode||!measureRaycaster) return;
    if(measureMouseDown){ var dx=e.clientX-measureMouseDown.x,dy=e.clientY-measureMouseDown.y; if(dx*dx+dy*dy>16) return; }
    doMeasureHit(e.clientX, e.clientY);
  });

  // Touch
  var _touchStart = null;
  renderer.domElement.addEventListener('touchstart', function(e){
    if(!measureMode) return;
    // A second finger starts a pinch: lifting the first must not add a point.
    if(e.touches.length===1) _touchStart={x:e.touches[0].clientX, y:e.touches[0].clientY};
    else _touchStart=null;
  }, {passive:true});
  renderer.domElement.addEventListener('touchend', function(e){
    if(!measureMode||!_touchStart) return;
    var t = e.changedTouches[0];
    var dx=t.clientX-_touchStart.x, dy=t.clientY-_touchStart.y;
    if(dx*dx+dy*dy < 100){ // tap threshold 10px
      e.preventDefault();
      doMeasureHit(_touchStart.x, _touchStart.y);
    }
    _touchStart = null;
  }, {passive:false});
}
