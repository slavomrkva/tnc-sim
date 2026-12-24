// view2d — web reference; Android port of the October 2026 audit fixes is pending.

function onResize(){
  if(!THREE_OK || !renderer) return;
  var w = view3dEl.clientWidth || 600;
  var h = view3dEl.clientHeight || 400;
  renderer.setSize(w, h, false);
  if(typeof _updateCamerasAspect === 'function'){
    _updateCamerasAspect(w/h);
  } else {
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
  }
  resize2d();
  if(typeof curView!=='undefined' && curView==='2d') draw2dFull();
}

// Keep the renderer buffer + camera aspect in sync with the 3D container on
// EVERY rendered frame, not only on the window 'resize' event. The canvas is
// CSS-stretched to 100%x100% of its container while renderer.setSize(...,false)
// leaves the inline style alone, so any time the container changes size without
// firing window 'resize' — every intermediate frame of a live browser-window
// drag, dragging the editor/3D splitter, a tab/orientation change — the old
// buffer gets stretched to the new box and the model visibly changes aspect
// ratio. Called from loop(); cheap no-op when the size is unchanged. Returns
// true only on the frames where it actually resynced (so loop can force a paint).
function resizeToDisplay(){
  if(!THREE_OK || !renderer || !view3dEl) return false;
  var w = view3dEl.clientWidth, h = view3dEl.clientHeight;
  if(!w || !h) return false;               // container hidden (e.g. non-3D mobile tab)
  var c = renderer.domElement;
  if(c._syncW === w && c._syncH === h) return false;
  c._syncW = w; c._syncH = h;
  onResize();
  return true;
}

var V2D = {
  zoom: 1,
  panX: 0,
  panY: 0,
  showNominal: true,
  hoverIdx: -1,
  hoverPt: null,
  hoverSegPt: null,
  dragging: false,
  dragMoved: false,
  dragStartX: 0,
  dragStartY: 0,
  dragOrigPanX: 0,
  dragOrigPanY: 0,
  withPath: true,
  _bound: false
};

function _v2dToolHex(toolNum){
  if(typeof getToolColor3 === 'function'){
    return '#' + ('000000' + getToolColor3(toolNum).toString(16)).slice(-6);
  }
  return '#4a9eff';
}

function _v2dToolRgb(toolNum){
  var c3 = (typeof getToolColor3 === 'function') ? getToolColor3(toolNum) : 0x4a9eff;
  return { r: (c3 >> 16) & 255, g: (c3 >> 8) & 255, b: c3 & 255 };
}

function _v2dGridStep(pxPerMm){
  var steps = [1, 5, 10, 20, 50, 100, 200, 500, 1000];
  for(var i = 0; i < steps.length; i++){
    if(steps[i] * pxPerMm >= 42) return steps[i];
  }
  return 1000;
}

function _v2dIsLight(){
  return typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-theme') === 'light';
}

function resize2d(){
  if(typeof canvas2d === 'undefined' || !canvas2d) return;
  var r = canvas2d.parentElement ? canvas2d.parentElement.getBoundingClientRect() : {width:400, height:300};
  var w = Math.max(1, Math.round(r.width || 400));
  var h = Math.max(1, Math.round(r.height || 300));
  var dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  canvas2d._cssW = w;
  canvas2d._cssH = h;
  var pw = Math.round(w * dpr);
  var ph = Math.round(h * dpr);
  if(canvas2d.width !== pw || canvas2d.height !== ph){
    canvas2d.width = pw;
    canvas2d.height = ph;
  }
  if(typeof ctx2d !== 'undefined' && ctx2d && typeof ctx2d.setTransform === 'function'){
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

function tf2d(){
  var min = prog.viewMin || prog.blkMin, max = prog.viewMax || prog.blkMax, pad = 40;
  var w = (canvas2d && canvas2d._cssW) || (canvas2d && canvas2d.width) || 400;
  var h = (canvas2d && canvas2d._cssH) || (canvas2d && canvas2d.height) || 300;
  var rx = (max.x - min.x) || 100, ry = (max.y - min.y) || 80;
  var baseS = Math.min((w - pad*2) / rx, (h - pad*2) / ry);
  if(!(baseS > 0) || !isFinite(baseS)) baseS = 1;
  var baseOx = pad + (w - pad*2 - rx * baseS) / 2 - min.x * baseS;
  var baseOy = pad + (h - pad*2 - ry * baseS) / 2 - min.y * baseS;
  var s = baseS * V2D.zoom;
  var cx = w / 2, cy = h / 2;
  var ox = cx + (baseOx - cx) * V2D.zoom + V2D.panX;
  var oy = cy + (baseOy - cy) * V2D.zoom - V2D.panY;
  return { s: s, ox: ox, oy: oy, w: w, h: h, baseS: baseS };
}

function sc2d(x, y, t){
  var h = (t && t.h) ? t.h : ((canvas2d && canvas2d._cssH) || (canvas2d && canvas2d.height) || 300);
  return { x: x * t.s + t.ox, y: h - (y * t.s + t.oy) };
}

function unsc2d(sx, sy, t){
  var h = (t && t.h) ? t.h : ((canvas2d && canvas2d._cssH) || (canvas2d && canvas2d.height) || 300);
  return { x: (sx - t.ox) / t.s, y: (h - sy - t.oy) / t.s };
}

function zoom2dAt(factor, sx, sy){
  if(!prog || !canvas2d) return;
  var tBefore = tf2d();
  var wPt = unsc2d(sx, sy, tBefore);
  var nextZoom = Math.max(0.15, Math.min(80, V2D.zoom * factor));
  if(Math.abs(nextZoom - V2D.zoom) < 1e-9) return;
  V2D.zoom = nextZoom;
  var tMid = tf2d();
  var pMid = sc2d(wPt.x, wPt.y, tMid);
  V2D.panX += (sx - pMid.x);
  V2D.panY += (sy - pMid.y);
  draw2dFull();
}

function reset2dView(){
  V2D.zoom = 1;
  V2D.panX = 0;
  V2D.panY = 0;
  draw2dFull();
}

function _v2dSyncNominalBtn(){
  if(typeof document === 'undefined') return;
  var btn = document.getElementById('nominalToggle');
  if(!btn) return;
  btn.classList.toggle('active', !!V2D.showNominal);
  btn.setAttribute('aria-pressed', String(!!V2D.showNominal));
  btn.style.opacity = V2D.showNominal ? '1' : '0.55';
}

function toggleNominal2d(){
  V2D.showNominal = !V2D.showNominal;
  _v2dSyncNominalBtn();
  draw2dFull();
}

function _v2dDistToSeg(px, py, ax, ay, bx, by){
  var dx = bx - ax, dy = by - ay;
  var len2 = dx*dx + dy*dy;
  var u = len2 > 1e-12 ? ((px - ax)*dx + (py - ay)*dy) / len2 : 0;
  if(u < 0) u = 0;
  else if(u > 1) u = 1;
  var cx = ax + u * dx, cy = ay + u * dy;
  var ex = px - cx, ey = py - cy;
  return { dist: Math.sqrt(ex*ex + ey*ey), u: u };
}

function _v2dHitTest(sx, sy, t, maxDistPx){
  if(!sub || !sub.length) return null;
  if(typeof pathsVisible !== 'undefined' && !pathsVisible) return null;
  var limit = maxDistPx || 10;
  var best = null, bestScore = limit;
  for(var i = 0; i < sub.length; i++){
    var sm = sub[i];
    var dx = sm.to.x - sm.from.x, dy = sm.to.y - sm.from.y;
    if(dx*dx + dy*dy < 1e-10) continue;
    var a = sc2d(sm.from.x, sm.from.y, t);
    var b = sc2d(sm.to.x, sm.to.y, t);
    var hit = _v2dDistToSeg(sx, sy, a.x, a.y, b.x, b.y);
    var score = hit.dist + (sm.rapid ? 2.5 : 0);
    if(hit.dist <= limit && score < bestScore){
      bestScore = score;
      best = {
        idx: i,
        dist: hit.dist,
        worldPt: {
          x: sm.from.x + dx * hit.u,
          y: sm.from.y + dy * hit.u
        }
      };
    }
  }
  return best;
}

function _v2dEffectiveRadius(seg){
  var tn = (seg && seg.toolNum) ? seg.toolNum : (typeof activeToolNum === 'number' ? activeToolNum : 1);
  var t = (typeof getToolByNum === 'function') ? getToolByNum(tn) : null;
  // The table DR widens milling tools only, as in effectiveToolRadius().
  if(t) return Math.max(0, (t.R || 0) + (inferToolType(t) === 'MILL' ? (t.DR || 0) : 0) + (seg && seg.drPgm ? seg.drPgm : 0));
  return (typeof TOOL_R === 'number') ? TOOL_R : 0;
}

function _v2dUpdateCoordsUI(t){
  if(typeof document === 'undefined') return;
  var el = document.getElementById('v2dCoords');
  if(!el) return;
  var step = _v2dGridStep(t.s);
  var pct = Math.round(V2D.zoom * 100);
  var parts = [];
  if(V2D.hoverPt){
    parts.push('X: ' + V2D.hoverPt.x.toFixed(2) + '  Y: ' + V2D.hoverPt.y.toFixed(2));
  }
  if(V2D.hoverIdx >= 0 && sub && sub[V2D.hoverIdx]){
    var sm = sub[V2D.hoverIdx];
    var bno = (typeof getBlockNoAtLine === 'function') ? getBlockNoAtLine(sm.srcLine) : (sm.srcLine + 1);
    var segInfo = 'B' + bno;
    if(sm.toolNum) segInfo += ' · T' + sm.toolNum;
    if(sm.rc === 'RL' || sm.rc === 'RR') segInfo += ' · ' + sm.rc;
    else if(sm.rapid) segInfo += ' · FMAX';
    parts.push(segInfo);
  }
  parts.push(step + ' mm · ' + pct + '%');
  el.textContent = parts.join('   |   ');
}

function _v2dDrawGrid(t, isLight){
  var w = t.w, h = t.h;
  var step = _v2dGridStep(t.s);
  var bl = unsc2d(0, h, t);
  var tr = unsc2d(w, 0, t);
  var xStart = Math.floor(bl.x / step) * step;
  var xEnd = Math.ceil(tr.x / step) * step;
  var yStart = Math.floor(bl.y / step) * step;
  var yEnd = Math.ceil(tr.y / step) * step;

  var gridCol = isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)';
  var axisCol = isLight ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.18)';
  var lblCol  = isLight ? 'rgba(30,36,48,0.55)' : 'rgba(210,220,235,0.42)';

  ctx2d.save();
  ctx2d.lineWidth = 1;
  ctx2d.setLineDash([]);

  // Vertical grid lines
  var maxLines = 400;
  var count = 0;
  for(var x = xStart; x <= xEnd + 1e-9 && count < maxLines; x += step, count++){
    var sx = Math.round(x * t.s + t.ox) + 0.5;
    if(sx < -1 || sx > w + 1) continue;
    var isZeroX = Math.abs(x) < 1e-6;
    ctx2d.strokeStyle = isZeroX ? axisCol : gridCol;
    ctx2d.beginPath();
    ctx2d.moveTo(sx, 0);
    ctx2d.lineTo(sx, h);
    ctx2d.stroke();
  }

  // Horizontal grid lines
  count = 0;
  for(var y = yStart; y <= yEnd + 1e-9 && count < maxLines; y += step, count++){
    var sy = Math.round(h - (y * t.s + t.oy)) + 0.5;
    if(sy < -1 || sy > h + 1) continue;
    var isZeroY = Math.abs(y) < 1e-6;
    ctx2d.strokeStyle = isZeroY ? axisCol : gridCol;
    ctx2d.beginPath();
    ctx2d.moveTo(0, sy);
    ctx2d.lineTo(w, sy);
    ctx2d.stroke();
  }

  // Axis tick labels
  ctx2d.font = '10px JetBrains Mono, monospace';
  ctx2d.fillStyle = lblCol;
  ctx2d.textAlign = 'center';
  ctx2d.textBaseline = 'bottom';
  count = 0;
  for(var lx = xStart; lx <= xEnd + 1e-9 && count < maxLines; lx += step, count++){
    var lsx = lx * t.s + t.ox;
    if(lsx < 34 || lsx > w - 24) continue;
    ctx2d.fillText(String(Math.round(lx * 100) / 100), lsx, h - 4);
  }
  ctx2d.textAlign = 'left';
  ctx2d.textBaseline = 'middle';
  count = 0;
  for(var ly = yStart; ly <= yEnd + 1e-9 && count < maxLines; ly += step, count++){
    var lsy = h - (ly * t.s + t.oy);
    if(lsy < 46 || lsy > h - 22) continue;
    ctx2d.fillText(String(Math.round(ly * 100) / 100), 6, lsy);
  }
  ctx2d.restore();
}

function _v2dDrawDatum(t, isLight){
  var o = sc2d(0, 0, t);
  if(o.x < -30 || o.x > t.w + 30 || o.y < -30 || o.y > t.h + 30) return;
  var col = isLight ? '#c85a10' : '#f5893a';
  var r = 6.5, arm = 11;
  ctx2d.save();
  ctx2d.strokeStyle = col;
  ctx2d.fillStyle = col;
  ctx2d.lineWidth = 1.25;
  // Crosshair
  ctx2d.beginPath();
  ctx2d.moveTo(o.x - arm, o.y); ctx2d.lineTo(o.x + arm, o.y);
  ctx2d.moveTo(o.x, o.y - arm); ctx2d.lineTo(o.x, o.y + arm);
  ctx2d.stroke();
  // Outer circle
  ctx2d.beginPath();
  ctx2d.arc(o.x, o.y, r, 0, Math.PI * 2);
  ctx2d.stroke();
  // Alternating filled quadrants (Heidenhain / ISO datum target)
  ctx2d.beginPath();
  ctx2d.moveTo(o.x, o.y);
  ctx2d.arc(o.x, o.y, r, -Math.PI / 2, 0);
  ctx2d.closePath();
  ctx2d.fill();
  ctx2d.beginPath();
  ctx2d.moveTo(o.x, o.y);
  ctx2d.arc(o.x, o.y, r, Math.PI / 2, Math.PI);
  ctx2d.closePath();
  ctx2d.fill();
  // Label
  ctx2d.font = 'bold 9.5px JetBrains Mono, monospace';
  ctx2d.textAlign = 'left';
  ctx2d.textBaseline = 'bottom';
  ctx2d.fillText('X0 Y0', o.x + 9, o.y - 6);
  ctx2d.restore();
}

function draw2dFull(withPath){
  if(!prog || typeof ctx2d === 'undefined' || !ctx2d || typeof canvas2d === 'undefined' || !canvas2d) return;
  if(typeof withPath === 'boolean') V2D.withPath = withPath;
  var showPath = V2D.withPath && (typeof pathsVisible === 'undefined' || pathsVisible);
  resize2d();
  var t = tf2d();
  var isLight = _v2dIsLight();
  ctx2d.clearRect(0, 0, t.w, t.h);

  // 1. Adaptive coordinate grid
  _v2dDrawGrid(t, isLight);

  // 2. Workpiece footprint (absent in toolpath-only mode)
  if(prog.hasStock !== false && (typeof stockVisible === 'undefined' || stockVisible)){
    ctx2d.save();
    ctx2d.fillStyle = isLight ? 'rgba(80,95,115,0.08)' : 'rgba(154,157,166,0.07)';
    ctx2d.strokeStyle = isLight ? 'rgba(37,99,235,0.38)' : 'rgba(74,158,255,0.32)';
    ctx2d.lineWidth = 1.1;
    ctx2d.setLineDash([5, 4]);
    if(prog.blkCyl){
      var cp = sc2d(prog.blkCyl.cx, prog.blkCyl.cy, t);
      var cr = prog.blkCyl.r * t.s;
      ctx2d.beginPath();
      ctx2d.arc(cp.x, cp.y, cr, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
    } else {
      var p1 = sc2d(prog.blkMin.x, prog.blkMin.y, t), p2 = sc2d(prog.blkMax.x, prog.blkMax.y, t);
      ctx2d.fillRect(Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
      ctx2d.strokeRect(Math.min(p1.x, p2.x), Math.min(p1.y, p2.y), Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
    }
    ctx2d.setLineDash([]);
    ctx2d.restore();
  }

  // 3. Datum symbol at X0 Y0
  _v2dDrawDatum(t, isLight);

  // Determine editor-selected & hovered source line for bidirectional highlight
  var editorLine = (typeof _selectedLine === 'number' && _selectedLine >= 0) ? _selectedLine : -1;
  var hoverSrcLine = (V2D.hoverIdx >= 0 && sub && sub[V2D.hoverIdx]) ? sub[V2D.hoverIdx].srcLine : -1;

  if(showPath && sub && sub.length){
    // 4a. Rapid moves (dashed, subtle)
    ctx2d.save();
    ctx2d.strokeStyle = isLight ? 'rgba(37,99,235,0.34)' : 'rgba(110,170,245,0.38)';
    ctx2d.lineWidth = 1;
    ctx2d.setLineDash([4, 3]);
    ctx2d.beginPath();
    for(var ri = 0; ri < sub.length; ri++){
      var rsm = sub[ri];
      if(!rsm.rapid) continue;
      var ra = sc2d(rsm.from.x, rsm.from.y, t), rb = sc2d(rsm.to.x, rsm.to.y, t);
      ctx2d.moveTo(ra.x, ra.y);
      ctx2d.lineTo(rb.x, rb.y);
    }
    ctx2d.stroke();
    ctx2d.setLineDash([]);
    ctx2d.restore();

    // 4b. Feed moves (per-tool color matching 3D legend)
    ctx2d.save();
    ctx2d.lineWidth = 1.75;
    ctx2d.lineCap = 'round';
    ctx2d.setLineDash([]);
    var lastColor = '';
    for(var fi = 0; fi < sub.length; fi++){
      var fsm = sub[fi];
      if(fsm.rapid) continue;
      var dx = fsm.to.x - fsm.from.x, dy = fsm.to.y - fsm.from.y;
      if(dx*dx + dy*dy < 1e-10) continue;
      var col = _v2dToolHex(fsm.toolNum);
      if(col !== lastColor){
        if(lastColor) ctx2d.stroke();
        ctx2d.strokeStyle = col;
        ctx2d.beginPath();
        lastColor = col;
      }
      var fa = sc2d(fsm.from.x, fsm.from.y, t), fb = sc2d(fsm.to.x, fsm.to.y, t);
      ctx2d.moveTo(fa.x, fa.y);
      ctx2d.lineTo(fb.x, fb.y);
    }
    if(lastColor) ctx2d.stroke();
    ctx2d.restore();

    // 4c. Nominal workpiece contour (dashed high-contrast overlay for RL/RR)
    if(V2D.showNominal && prog.nominalSub && prog.nominalSub.length){
      ctx2d.save();
      ctx2d.strokeStyle = isLight ? '#b45309' : '#facc15';
      ctx2d.lineWidth = 1.6;
      ctx2d.setLineDash([6, 4]);
      ctx2d.beginPath();
      for(var ni = 0; ni < prog.nominalSub.length; ni++){
        var nsm = prog.nominalSub[ni];
        var na = sc2d(nsm.from.x, nsm.from.y, t), nb = sc2d(nsm.to.x, nsm.to.y, t);
        ctx2d.moveTo(na.x, na.y);
        ctx2d.lineTo(nb.x, nb.y);
      }
      ctx2d.stroke();
      ctx2d.setLineDash([]);
      ctx2d.restore();
    }

    // 4d. Highlighted segment(s) from editor caret or 2D hover
    var hlLine = hoverSrcLine >= 0 ? hoverSrcLine : editorLine;
    if(hlLine >= 0){
      ctx2d.save();
      ctx2d.lineCap = 'round';
      ctx2d.setLineDash([]);
      // Outer glow
      ctx2d.strokeStyle = isLight ? 'rgba(37,99,235,0.28)' : 'rgba(255,255,255,0.30)';
      ctx2d.lineWidth = 6;
      ctx2d.beginPath();
      var hasHl = false;
      for(var hi = 0; hi < sub.length; hi++){
        var hsm = sub[hi];
        if(hsm.srcLine !== hlLine && hsm.originLine !== hlLine) continue;
        var ha = sc2d(hsm.from.x, hsm.from.y, t), hb = sc2d(hsm.to.x, hsm.to.y, t);
        ctx2d.moveTo(ha.x, ha.y);
        ctx2d.lineTo(hb.x, hb.y);
        hasHl = true;
      }
      if(hasHl){
        ctx2d.stroke();
        ctx2d.strokeStyle = isLight ? '#1d4ed8' : '#ffffff';
        ctx2d.lineWidth = 2.4;
        ctx2d.stroke();
      }
      ctx2d.restore();
    }

    // 4e. Translucent cutter diameter circle (2 * R_eff) at hovered point or active toolPos
    var cutterPt = null, cutterSeg = null;
    if(V2D.hoverIdx >= 0 && V2D.hoverSegPt && sub[V2D.hoverIdx]){
      cutterPt = V2D.hoverSegPt;
      cutterSeg = sub[V2D.hoverIdx];
    } else if(typeof toolPos !== 'undefined' && toolPos){
      cutterPt = toolPos;
      var si = (typeof subIndex === 'number' && subIndex >= 0) ? Math.min(subIndex, sub.length - 1) : 0;
      cutterSeg = sub[si];
    }
    if(cutterPt){
      var cp2 = sc2d(cutterPt.x, cutterPt.y, t);
      var rEff = _v2dEffectiveRadius(cutterSeg);
      var rPx = rEff * t.s;
      var rgb = _v2dToolRgb(cutterSeg ? cutterSeg.toolNum : 1);
      ctx2d.save();
      if(rPx >= 2){
        ctx2d.beginPath();
        ctx2d.arc(cp2.x, cp2.y, rPx, 0, Math.PI * 2);
        ctx2d.fillStyle = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.16)';
        ctx2d.fill();
        ctx2d.strokeStyle = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.85)';
        ctx2d.lineWidth = 1.3;
        ctx2d.stroke();
      }
      // Center dot
      ctx2d.beginPath();
      ctx2d.arc(cp2.x, cp2.y, 3.5, 0, Math.PI * 2);
      ctx2d.fillStyle = 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';
      ctx2d.fill();
      ctx2d.restore();
    }
  }

  _v2dUpdateCoordsUI(t);
}

function init2dInteractions(){
  if(V2D._bound || typeof canvas2d === 'undefined' || !canvas2d || !canvas2d.addEventListener) return;
  V2D._bound = true;

  function canvasXY(e){
    var r = canvas2d.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  canvas2d.addEventListener('wheel', function(e){
    if(typeof curView !== 'undefined' && curView !== '2d') return;
    e.preventDefault();
    var pt = canvasXY(e);
    var factor = e.deltaY < 0 ? 1.18 : (1 / 1.18);
    zoom2dAt(factor, pt.x, pt.y);
  }, { passive: false });

  canvas2d.addEventListener('mousedown', function(e){
    if(e.button !== 0 && e.button !== 1) return;
    V2D.dragging = true;
    V2D.dragMoved = false;
    V2D.dragStartX = e.clientX;
    V2D.dragStartY = e.clientY;
    V2D.dragOrigPanX = V2D.panX;
    V2D.dragOrigPanY = V2D.panY;
    canvas2d.style.cursor = 'grabbing';
  });

  if(typeof window !== 'undefined' && window.addEventListener){
    window.addEventListener('mouseup', function(){
      if(!V2D.dragging) return;
      V2D.dragging = false;
      canvas2d.style.cursor = V2D.hoverIdx >= 0 ? 'pointer' : 'grab';
    });
  }

  canvas2d.addEventListener('mousemove', function(e){
    if(!prog) return;
    var pt = canvasXY(e);
    if(V2D.dragging){
      var dx = e.clientX - V2D.dragStartX;
      var dy = e.clientY - V2D.dragStartY;
      if(Math.abs(dx) > 3 || Math.abs(dy) > 3) V2D.dragMoved = true;
      V2D.panX = V2D.dragOrigPanX + dx;
      V2D.panY = V2D.dragOrigPanY + dy;
      draw2dFull();
      return;
    }
    var t = tf2d();
    V2D.hoverPt = unsc2d(pt.x, pt.y, t);
    var hit = _v2dHitTest(pt.x, pt.y, t, 10);
    if(hit){
      V2D.hoverIdx = hit.idx;
      V2D.hoverSegPt = hit.worldPt;
      canvas2d.style.cursor = 'pointer';
    } else {
      V2D.hoverIdx = -1;
      V2D.hoverSegPt = null;
      canvas2d.style.cursor = 'grab';
    }
    draw2dFull();
  });

  canvas2d.addEventListener('mouseleave', function(){
    V2D.hoverIdx = -1;
    V2D.hoverPt = null;
    V2D.hoverSegPt = null;
    if(!V2D.dragging) canvas2d.style.cursor = '';
    draw2dFull();
  });

  canvas2d.addEventListener('click', function(){
    if(V2D.dragMoved) return;
    if(V2D.hoverIdx < 0 || !sub || !sub[V2D.hoverIdx]) return;
    if((typeof FM !== 'undefined' && FM.active) || (typeof BLK !== 'undefined' && BLK.active)) return;
    if(typeof _qpPanelOpen === 'function' && _qpPanelOpen()) return;
    var sm = sub[V2D.hoverIdx];
    if(typeof gotoLine === 'function' && typeof sm.srcLine === 'number' && sm.srcLine >= 0){
      gotoLine(sm.srcLine);
    }
  });

  canvas2d.addEventListener('dblclick', function(){
    reset2dView();
  });
}

// German text of an interface string (web/i18n.js); English without it.
function _viewT(s){ return typeof uiText==='function' ? uiText(s) : s; }

function togglePaths(){
  pathsVisible = !pathsVisible;
  var btn = document.getElementById('pathToggle');
  if(btn) btn.textContent = _viewT(pathsVisible ? '⛶ Path' : '⛶ Path off');
  if(btn) btn.style.opacity = pathsVisible ? '1' : '0.5';
  // Toggle feed and rapid path visibility
  if(feedBuf && feedBuf.seg) feedBuf.seg.visible = pathsVisible;
  if(rapidBuf && rapidBuf.seg) rapidBuf.seg.visible = pathsVisible;
  if(typeof curView !== 'undefined' && curView === '2d') draw2dFull();
}

function updateStatus(msg, running){
  if(window._collisionActive && msg!=='Ready — press Run') return;
  if(statusMsg.textContent!==msg) statusMsg.textContent = msg;
  var dotClass = 'status-dot' + (running?' run':'');
  if(statusDot.className!==dotClass) statusDot.className = dotClass;
}

// The control shows the position in the coordinate system that is programmed,
// so datum shift, mirroring and rotation are taken back (Klartext p. 87).
function updatePos(){
  var seg = typeof simDisplayIndex==='function' && sub ? sub[simDisplayIndex()] : null;
  var p = seg && seg.trans ? untransformPoint(seg.trans, toolPos) : toolPos;
  posDisplay.textContent = 'X: '+posText(p.x)+'  Y: '+posText(p.y)+'  Z: '+posText(p.z);
}

function posText(v){
  return (Math.round(v*1000)/1000 || 0).toFixed(3);
}

function updateToolLegend(){
  var el = document.getElementById('toolLegend');
  if(!el || !sub || !sub.length) return;

  // Collect tools used (in order of first appearance)
  var used = [], seen = {};
  for(var i=0; i<sub.length; i++){
    var tn = sub[i].toolNum;
    if(tn && !seen[tn]){
      seen[tn] = true;
      used.push(tn);
    }
  }
  if(!used.length){ el.innerHTML=''; el.style.display='none'; return; }

  var html = '<div style="font-size:9px;color:var(--text3);margin-bottom:5px;letter-spacing:.05em;">'+_viewT('TOOLS USED')+'</div>';
  used.forEach(function(tn){
    var t = getToolByNum(tn);
    var hex = '#'+('000000'+getToolColor3(tn).toString(16)).slice(-6);
    var name = toolEsc(t ? t.NAME : 'T'+tn); // NAME may come from an imported .tnt
    html += '<div style="display:flex;align-items:center;gap:7px;margin:3px 0;">'
      +'<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:'+hex+';flex-shrink:0;"></span>'
      +'<span style="color:var(--text3);">T'+tn+'</span>'
      +'<span style="color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px;">'+name+'</span>'
      +'</div>';
  });
  el.innerHTML = html;
  el.style.display = 'block';
}

function switchView(v){
  if(v==='3d' && !THREE_OK) v='2d';
  curView=v;
  ['tab3d','tab2d','tabTools'].forEach(function(id,i){
    document.getElementById(id).setAttribute('aria-pressed',String(v===['3d','2d','tools'][i]));
  });
  document.getElementById('tab3d').classList.toggle('active', v==='3d');
  document.getElementById('tab2d').classList.toggle('active', v==='2d');
  document.getElementById('tabTools').classList.toggle('active', v==='tools');
  view3dEl.style.display = v==='3d'?'block':'none';
  view2dEl.style.display = v==='2d'?'block':'none';
  document.getElementById('viewTools').style.display = v==='tools'?'block':'none';
  document.getElementById('viewHint').style.display = v==='3d'?'block':'none';
  var _measureBtn = document.getElementById('measureBtn');
  var _sectionBtn = document.getElementById('sectionBtn');
  var _refineBtn  = document.getElementById('refineBtnCanvas');
  if(_measureBtn) _measureBtn.style.visibility = v==='3d'?'visible':'hidden';
  if(_sectionBtn) _sectionBtn.style.visibility = v==='3d'?'visible':'hidden';
  var _viewCube = document.getElementById('viewCube');
  if(_viewCube) _viewCube.style.display = v==='3d'?'':'none';
  var _sectionPanel = document.getElementById('sectionPanel');
  if(_sectionPanel) _sectionPanel.style.display = (v==='3d' && typeof SECTION!=='undefined' && SECTION && SECTION.on) ? '' : 'none';
  var _measureOv = document.getElementById('measureOverlay');
  if(_measureOv) _measureOv.style.display = (v==='3d' && typeof measureMode!=='undefined' && measureMode) ? 'block' : 'none';
  var _pathBtn = document.getElementById('pathToggle');
  var _stockBtn = document.getElementById('stockToggle');
  if(_pathBtn) _pathBtn.style.visibility = v==='tools'?'hidden':'visible';
  if(_stockBtn) _stockBtn.style.visibility = v==='tools'?'hidden':'visible';
  if(_refineBtn)  _refineBtn.style.visibility  = v==='tools'?'hidden':'visible';
  var _tb2 = document.getElementById('activeToolBadge');
  if(_tb2) _tb2.style.visibility = v==='tools'?'hidden':'visible';
  var _ip = document.getElementById('simInfoPanel');
  if(_ip) _ip.style.visibility = v==='tools'?'hidden':'visible';
  var _fitBtn = document.getElementById('fit2dBtn');
  var _nomBtn = document.getElementById('nominalToggle');
  if(_fitBtn) _fitBtn.style.display = v==='2d' ? '' : 'none';
  if(_nomBtn) _nomBtn.style.display = v==='2d' ? '' : 'none';
  // The legend exists only after a run (empty after load and Reset).
  var _leg = document.getElementById('toolLegend');
  if(_leg) _leg.style.display = (v==='3d' && _leg.innerHTML) ? 'block' : 'none';
  if(v==='3d'){ onResize(); }
  else if(v==='2d'){ init2dInteractions(); _v2dSyncNominalBtn(); draw2dFull(true); }
  else if(v==='tools'){ renderToolsTab(); }
}
