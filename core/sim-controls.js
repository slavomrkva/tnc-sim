// sim-controls — web reference; Android port of the October 2026 audit fixes is pending.

var _simSeeking = false;
var _simPanelOpen = null; // null: not read from the storage yet; one row by default

function _simPanelIsOpen(){
  if(_simPanelOpen === null){
    var saved = null;
    try{ saved = localStorage.getItem('tncSimStatusPanel'); }catch(e){}
    _simPanelOpen = saved === 'open';
  }
  return _simPanelOpen;
}
function toggleSimPanel(){
  _simPanelOpen = !_simPanelIsOpen();
  try{ localStorage.setItem('tncSimStatusPanel', _simPanelOpen ? 'open' : 'closed'); }catch(e){}
  updateSimInfoPanel();
}
var _bpConsumedBlockIndex = -1;
var _simCumTime = null;
var _simCumSubRef = null;
var _scrubRaf = 0;
var _scrubPendingBlock = null;

function _simTr(key, fallback){
  return (typeof t === 'function') ? t(key, fallback) : fallback;
}

function _fmtSimSec(sec){
  if(!isFinite(sec) || sec < 0) sec = 0;
  var total = Math.round(sec);
  var h = Math.floor(total / 3600);
  var m = Math.floor((total % 3600) / 60);
  var s = total % 60;
  if(h > 0) return h + 'h ' + (m < 10 ? '0' : '') + m + 'm ' + (s < 10 ? '0' : '') + s + 's';
  if(m > 0) return m + 'm ' + (s < 10 ? '0' : '') + s + 's';
  return s + 's';
}

function _buildSimTimeIndex(subArr){
  if(!subArr || !subArr.length){
    _simCumTime = new Float64Array(1);
    _simCumSubRef = subArr || null;
    return _simCumTime;
  }
  var RAPID_FEED = 20000; // mm/min — matches calcEstTime
  var arr = new Float64Array(subArr.length + 1);
  var acc = 0;
  for(var i = 0; i < subArr.length; i++){
    arr[i] = acc;
    var s = subArr[i];
    if(s.dwellSeconds > 0){ acc += s.dwellSeconds; }
    else if(s.len && s.len >= 1e-6){
      var feedMmMin = s.rapid ? RAPID_FEED : Math.max(s.feed || 1, 1);
      acc += (s.len / feedMmMin) * 60;
    }
  }
  arr[subArr.length] = acc;
  _simCumTime = arr;
  _simCumSubRef = subArr;
  return arr;
}

function _simElapsedSec(){
  if(!sub || !sub.length) return 0;
  if(_simCumSubRef !== sub || !_simCumTime || _simCumTime.length !== sub.length + 1){
    _buildSimTimeIndex(sub);
  }
  if(mode === 'done' || subIndex >= sub.length) return _simCumTime[sub.length];
  if(subIndex <= 0 && (!subProgress || subProgress <= 0)) return 0;
  var base = _simCumTime[Math.max(0, Math.min(subIndex, sub.length))];
  var next = _simCumTime[Math.max(0, Math.min(subIndex + 1, sub.length))];
  var p = (typeof subProgress === 'number' && subProgress > 0) ? Math.min(1, subProgress) : 0;
  return base + (next - base) * p;
}

function _simTotalSec(){
  if(!sub || !sub.length) return 0;
  if(_simCumSubRef !== sub || !_simCumTime || _simCumTime.length !== sub.length + 1){
    _buildSimTimeIndex(sub);
  }
  return _simCumTime[sub.length];
}

function _currentSimBlockIdx(){
  if(!prog || !sub || !sub.length || subIndex <= 0) return 0;
  if(mode === 'done' || subIndex >= sub.length){
    return prog.totalBlocks || (sub[sub.length - 1].blockIndex || 0);
  }
  if(typeof subProgress === 'number' && subProgress > 0){
    return sub[subIndex].blockIndex || 0;
  }
  return sub[subIndex - 1].blockIndex || 0;
}

function simCuttingData(tool, spS, feed){
  var ttype = (typeof inferToolType === 'function' && tool)
    ? inferToolType(tool)
    : (tool && tool.TYPE ? tool.TYPE : 'MILL');
  var baseR = (tool && typeof tool.R === 'number') ? tool.R : (typeof TOOL_R === 'number' ? TOOL_R : 5);
  var rEff = Math.max(0, baseR + (ttype === 'MILL' && tool ? (tool.DR || 0) : 0));
  if(tool && ttype === 'COUNTERSINK' && tool.T_ANGLE > 0 && tool.LCUTS > 0 && rEff < 0.05){
    rEff = tool.LCUTS * Math.tan(tool.T_ANGLE * Math.PI / 360);
  }
  var dEff = 2 * rEff;
  var vc = (dEff > 0 && spS > 0) ? (Math.PI * dEff * spS) / 1000 : null;
  var fz = (tool && tool.CUT > 0 && spS > 0 && feed > 0) ? (feed / (spS * tool.CUT)) : null;
  return { dEff: dEff, vc: vc, fz: fz };
}

function updateScrubberUI(){
  var total = (prog && prog.totalBlocks) ? prog.totalBlocks : 0;
  var cur = _currentSimBlockIdx();
  if(cur > total && total > 0) cur = total;
  var slider = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('simScrubber') : null;
  if(slider){
    if(String(slider.max) !== String(total)) slider.max = String(total);
    if(String(slider.value) !== String(cur)) slider.value = String(cur);
    slider.disabled = (total <= 0);
  }
  var blkEl = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('scrubberBlock') : null;
  if(blkEl){
    var txt = _simTr('sim.block', 'Block') + ' ' + cur + ' / ' + total;
    if(blkEl.textContent !== txt) blkEl.textContent = txt;
  }
  var timeEl = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('scrubberTime') : null;
  if(timeEl){
    var totSec = _simTotalSec();
    var elSec = _simElapsedSec();
    var tTxt = _fmtSimSec(elSec) + ' / ' + _fmtSimSec(totSec);
    if(timeEl.textContent !== tTxt) timeEl.textContent = tTxt;
  }
  var backBtn = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('stepBackBtn') : null;
  if(backBtn){
    backBtn.disabled = (cur <= 0);
  }
}

function prepare(){
  if(typeof cancelRefine==='function') cancelRefine();
  prog = parseProgram(codeEl.value);
  sub = prog.sub;
  dirty = false;
  _buildSimTimeIndex(sub);
  calcEstTime(sub);

  if(THREE_OK) buildScene(prog);
  resetState();
  if(typeof V2D!=='undefined'){ V2D.hoverIdx = -1; V2D.hoverSegPt = null; }
  draw2dFull(false); // draw only frame, no path yet
  updateScrubberUI();
}

// Index of the segment whose state the status displays show: the current one,
// or the one just completed when paused — single source of truth.
function simDisplayIndex(){
  var progFrac = (typeof subProgress === 'number') ? subProgress : 0;
  if(mode==='done') return sub.length - 1;
  if(mode==='paused' && progFrac === 0 && subIndex > 0 && sub[subIndex - 1] && sub[subIndex - 1].blockIndex > 0)
    return subIndex - 1;
  return Math.min(subIndex, sub.length - 1);
}

// Active datum shift, mirroring and rotation, like the TRANS status display of
// the control. Empty without a transformation.
function simTransformText(tf){
  if(!tf || tf.identity) return '';
  var parts = [], num = function(v){ return (v<0?'-':'+') + qNumberText(Math.abs(Math.round(v*1000)/1000)); };
  tf.order.forEach(function(type){
    if(type==='shift') ['x','y','z'].forEach(function(a){ if(tf.shift[a]) parts.push(a.toUpperCase()+num(tf.shift[a])); });
    else if(type==='mirror') parts.push(_simTr('sim.mirrored', 'mirrored')+(tf.mirror.x?' X':'')+(tf.mirror.y?' Y':''));
    else parts.push('ROT'+num(tf.angle));
  });
  return 'TRANS ' + parts.join('  ');
}

function updateSimInfoPanel(){
  var el = document.getElementById('simInfoPanel');
  if(!el) return;
  if(mode==='idle' || !prog){ el.style.display='none'; return; }

  var _scanIdx = simDisplayIndex();
  var sm = (_scanIdx >= 0 && _scanIdx < sub.length) ? sub[_scanIdx] : null;

  // Tool number: from segment or fallback to currentToolNum
  var tNum = (sm && sm.toolNum) ? sm.toolNum : currentToolNum;
  var tool = getToolByNum(tNum);
  var tName = toolEsc(tool ? 'T'+tool.T+(tool.NAME?' '+tool.NAME:'') : 'T'+tNum); // NAME may come from an imported .tnt

  // spindleOn / spindleS / rc: walk backward from current position to find last state
  // During ATC: scan backward past all new-tool segments to find pre-change state
  var _scanEnd = _scanIdx;
  if(atcAnim && subIndex > 0){
    // find last segment belonging to the OLD tool (before ATC)
    var _atcNewT = sub[subIndex] ? sub[subIndex].toolNum : currentToolNum;
    _scanEnd = subIndex - 1;
    while(_scanEnd > 0 && sub[_scanEnd] && sub[_scanEnd].toolNum === _atcNewT) _scanEnd--;
  }
  var spOn = false, spS = 0, spDir = 0, coOn = false, rcActive = '';
  var _foundSpOn = false, _foundCoOn = false, _foundRc = false;
  for(var _i = _scanEnd; _i >= 0; _i--){
    var _s = sub[_i];
    if(!_foundSpOn && typeof _s.spindleOn !== 'undefined'){
      spOn = !!_s.spindleOn;
      spDir = _s.spindleDir || 0;
      _foundSpOn = true;
    }
    if(spS === 0 && _s.spindleS && _s.spindleS > 0){ spS = _s.spindleS; }
    if(!_foundCoOn && typeof _s.coolantOn !== 'undefined'){
      coOn = !!_s.coolantOn;
      _foundCoOn = true;
    }
    if(!_foundRc){
      if(_s.rc === 'RL' || _s.rc === 'RR' || _s.rc === 'R0'){
        // The segment holds the physical side; show the programmed one.
        rcActive = _s.trans && _s.trans.mirrored ? mirroredSide(_s.rc) : _s.rc;
        _foundRc = true;
      } else if(_s.toolNum && _s.toolNum !== tNum){
        rcActive = 'R0';
        _foundRc = true;
      }
    }
    if(_foundSpOn && spS > 0 && _foundCoOn && _foundRc) break;
  }
  if(!rcActive) rcActive = 'R0';

  // Feed: 0 if rapid/mseg or spindle off
  var feed = 0;
  if(sm && !sm.rapid && !sm.isMseg && spOn){ feed = sm.feed || 0; }

  // Programmed TOOL CALL deltas of the CURRENT segment (accurate per tool-call
  // span even when the same tool is re-called with different DL/DR later).
  var dl = (sm && sm.dlPgm !== undefined) ? (sm.dlPgm||0) : (tool ? (tool._dlOverride !== undefined ? tool._dlOverride : (tool.DL||0)) : 0);
  var dr = (sm && sm.drPgm !== undefined) ? (sm.drPgm||0) : (tool ? (tool._drOverride !== undefined ? tool._drOverride : (tool.DR||0)) : 0);

  var esc = toolEsc, dash = '\u2014';
  function row(label, value, cls, title){
    return '<div class="sp-row' + (cls ? ' ' + cls : '') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '><span class="sp-k">' + esc(label) + '</span><span class="sp-v">' + value + '</span></div>';
  }
  var signed = function(v){ return (v >= 0 ? '+' : '') + v.toFixed(3); };
  var feedStr = feed > 0 ? 'F' + Math.round(feed) : (sm && sm.rapid && !sm.isMseg ? 'FMAX' : 'F0');
  var speedStr = 'S' + (spOn ? spS : 0);
  var rcHtml = '<span class="sim-rc-badge' + (rcActive !== 'R0' ? ' on' : '') + '">' + rcActive + '</span>';
  var open = _simPanelIsOpen();
  var toggle = '<button type="button" class="sp-toggle" onclick="event.stopPropagation();toggleSimPanel()" onpointerdown="event.stopPropagation()" aria-expanded="' + open + '" title="' +
    esc(open ? _simTr('sim.panelClose', 'Show less') : _simTr('sim.panelOpen', 'Show all status values')) + '">' + (open ? '\u25BE' : '\u25B8') + '</button>';
  var html;
  if(!open){
    html = '<div class="sp-head"><span class="sp-tool">T' + esc(tool ? tool.T : tNum) + '</span><span class="sp-sum">' + speedStr + ' ' + feedStr + '</span>' + rcHtml + toggle + '</div>';
  } else {
    // Q parameters, listed at the end of the card
    var qSnaps = (prog && prog.qSnapshots) ? prog.qSnapshots : null;
    var qId = (sm && sm.qSnapId) ? sm.qSnapId : 0;
    var qObj = (qSnaps && qId > 0 && qId < qSnaps.length) ? qSnaps[qId] : null;
    var prevQObj = (qSnaps && qId > 1 && qId - 1 < qSnaps.length) ? qSnaps[qId - 1] : null;
    var qKeys = qObj ? Object.keys(qObj).sort(function(a, b){ return Number(a) - Number(b); }) : [];
    // Cutting speed and feed per tooth only as a tooltip: rarely needed while it runs.
    var cutParts = [];
    if(spOn && spS > 0 && feed > 0){
      var cutData = simCuttingData(tool, spS, feed);
      if(cutData.vc !== null && isFinite(cutData.vc)) cutParts.push('vc ' + cutData.vc.toFixed(1) + ' m/min');
      if(cutData.fz !== null && isFinite(cutData.fz)) cutParts.push('fz ' + cutData.fz.toFixed(3) + ' ' + _simTr('sim.mmPerTooth', 'mm/tooth'));
    }
    html = '<div class="sp-head"><span class="sp-tool">' + tName + '</span>' + toggle + '</div>';
    html += '<div class="sp-main"' + (cutParts.length ? ' title="' + esc(cutParts.join('  ')) + '"' : '') + '><span>' + speedStr + '</span><span>' + feedStr + '</span>' + rcHtml + '</div>';

    // Active M functions: spindle and coolant always, then the other modal ones
    // and those of the current block.
    // Outside a subprogram srcLine is exact; a corner arc has the originLine of
    // the block before it.
    var line = sm ? sm.srcLine : -1;
    if(line >= 0 && typeof sm.originLine === 'number' && typeof _programRows === 'function' &&
      /^\s*(?:\d+\s+)?CALL\s+LBL/i.test(_programRows().rows[line] || '')) line = sm.originLine;
    var blockText = line >= 0 && typeof _programRows === 'function' ? String(_programRows().rows[line] || '').replace(/;.*$/, '').replace(/^\s*\d+\s+(?=[A-Za-z*\/])/, '').trim() : '';
    var chips = ['<span class="sp-m' + (spOn ? ' on' : '') + '" title="' + esc(spOn ? _simTr('sim.spindleOn', 'Spindle on') : _simTr('sim.spindleOff', 'Spindle stopped')) + '">' + (spOn ? (spDir < 0 ? 'M4' : 'M3') : 'M5') + '</span>',
      '<span class="sp-m' + (coOn ? ' on cool' : '') + '" title="' + esc(coOn ? _simTr('sim.coolantOn', 'Coolant on') : _simTr('sim.coolantOff', 'Coolant off')) + '">' + (coOn ? 'M8' : 'M9') + '</span>'];
    var more = (sm && sm.modalM ? sm.modalM : []).concat(blockText.toUpperCase().match(/\bM\d+\b/g) || []);
    more.filter(function(c, i){ return more.indexOf(c) === i && !/^M(?:3|4|5|7|8|9|13|14)$/.test(c); })
      .forEach(function(c){ chips.push('<span class="sp-m on">' + c + '</span>'); });
    html += '<div class="sp-chips">' + chips.join('') + '</div>';

    // Block being executed; inside a subprogram the block itself, not its call.
    var blockNo = line >= 0 && typeof getBlockNoAtLine === 'function' ? getBlockNoAtLine(line) : -1;
    html += row(_simTr('sim.block', 'Block'), (blockNo >= 0 ? '<b>' + blockNo + '</b> ' : '') + (blockText ? esc(blockText) : dash), 'sp-block', blockText);

    // Rows below the block exist only while they say something, so the fixed
    // part above never moves.
    var transText = simTransformText(sm && sm.trans);
    if(transText) html += row(_simTr('sim.datum', 'Datum'), '<span class="sim-trans">' + esc(transText.replace(/^TRANS /, '')) + '</span>');
    if(dl || dr) html += row('DL / DR', signed(dl) + ' ' + signed(dr));
    var label = line >= 0 && typeof getLblAtLine === 'function' ? getLblAtLine(line) : null;
    if(label === null) label = currentLBL;
    if(label !== null && label !== undefined) html += row('LBL', esc(String(label).replace(/"/g, '')));
    if(sm && sm.cycleType > 0) html += row('CYCL', '<span title="CYCL ' + sm.cycleType + '">' + sm.cycleType + '</span>');
    var cc = (sm && sm.cc) ? sm.cc : null;
    if(cc && /^(?:CC?|I?CP|LP)(?= )/i.test(blockText)){
      var fmtCC = function(v){ return (Math.round(v * 1000) / 1000).toString(); };
      var ccText = ['x', 'y', 'z'].filter(function(a){ return typeof cc[a] === 'number'; }).map(function(a){ return a.toUpperCase() + fmtCC(cc[a]); }).join(' ');
      if(ccText) html += row('CC', ccText);
    }

    if(qKeys.length){
      var qRows = '';
      qKeys.forEach(function(qk){
        var qv = qObj[qk];
        var qvStr = (typeof qNumberText === 'function' && typeof qv === 'number') ? qNumberText(qv) : String(qv);
        var changed = qId > 0 && (!prevQObj || prevQObj[qk] !== qv);
        qRows += '<div class="sim-q-row' + (changed ? ' changed' : '') + '"><span class="sim-q-k">' + esc(typeof qParameterName === 'function' ? qParameterName(qk) : 'Q' + qk) + '</span><span class="sim-q-v">' + esc(qvStr) + '</span></div>';
      });
      html += '<div class="sim-q-watch" onpointerdown="event.stopPropagation()" onmousedown="event.stopPropagation()">' + qRows + '</div>';
    }
  }
  if(el._simHtml!==html){
    // A rebuilt list must not jump back to its top while the user reads it.
    var list = el.querySelector ? el.querySelector('.sim-q-watch') : null, scrolled = list ? list.scrollTop : 0;
    el.innerHTML = html; el._simHtml = html;
    if(scrolled && (list = el.querySelector('.sim-q-watch'))) list.scrollTop = scrolled;
  }
  el.style.display = '';
}

// Summary for the Problems panel (core/editor-core.js) when import-compat skipped blocks.
function ignoredFunctionsText(){
  return _simTr('sim.ignoredFunctions', 'The program contains unsupported functions; they are ignored.');
}

function clearSimInfoPanel(){
  currentFeed=0; currentSpindle=0; currentLBL=null;
  currentSpindleOn=false; currentCoolantOn=false;
  var el=document.getElementById('simInfoPanel'); if(el) el.style.display='none';
  var _sw=document.getElementById('staleSimWarning'); if(_sw) _sw.style.display='none';
  var _leg=document.getElementById('toolLegend'); if(_leg){ _leg.innerHTML=''; _leg.style.display='none'; }
}

function _matchedBreakBlockNo(sm){
  if(!sm || !(sm.blockIndex > 0) || sm.blockIndex === _bpConsumedBlockIndex) return -1;
  var hasBps = (typeof _breakpoints !== 'undefined' && _breakpoints && _breakpoints.size > 0);
  if(!hasBps) return -1;
  if(typeof getBlockNoAtLine !== 'function') return -1;
  var origLine = (typeof sm.originLine === 'number') ? sm.originLine : sm.srcLine;
  var bnoOrig = getBlockNoAtLine(origLine);
  if(bnoOrig >= 0 && _breakpoints.has(bnoOrig)){
    return bnoOrig;
  }
  if(sm.srcLine !== origLine){
    var bnoSrc = getBlockNoAtLine(sm.srcLine);
    if(bnoSrc >= 0 && _breakpoints.has(bnoSrc)){
      return bnoSrc;
    }
  }
  return -1;
}

function _shouldBreakAtSeg(sm){
  return _matchedBreakBlockNo(sm) >= 0;
}

function _pauseAtBreakpoint(sm){
  var bno = _matchedBreakBlockNo(sm);
  if(bno < 0 && typeof getBlockNoAtLine === 'function') bno = getBlockNoAtLine(sm.srcLine);
  _bpConsumedBlockIndex = sm.blockIndex;
  mode = 'paused';
  updateStatus(_simTr('sim.pausedAtBp', 'Paused at breakpoint') + ' B' + bno, false);
  if(typeof VX !== 'undefined' && VX && VX.dirty && typeof vxRebuildMesh === 'function') vxRebuildMesh();
}

function _cancelActiveATC(){
  if(typeof atcAnim !== 'undefined' && atcAnim){
    if(atcAnim.inGroup && typeof scene !== 'undefined' && scene){
      scene.remove(atcAnim.inGroup);
    }
    atcAnim = null;
  }
}

function seekToBlock(targetBlockIdx){
  if(typeof cancelRefine === 'function') cancelRefine();
  _cancelActiveATC();
  if(dirty || !prog) ensurePrepared();
  if(!prog || !sub) return false;

  var maxBlock = prog.totalBlocks || 0;
  var target = Math.max(0, Math.min(maxBlock, Math.round(Number(targetBlockIdx) || 0)));

  if(target <= 0){
    resetState();
    vxReset();
    if(typeof draw2dFull === 'function' && typeof curView !== 'undefined' && curView === '2d') draw2dFull(false);
    if(typeof THREE_OK !== 'undefined' && THREE_OK && typeof render3dFrame === 'function') render3dFrame();
    updateScrubberUI();
    return true;
  }

  // First segment strictly AFTER targetBlockIdx
  var targetSubIndex = sub.length;
  for(var k = 0; k < sub.length; k++){
    if(sub[k].blockIndex > target){
      targetSubIndex = k;
      break;
    }
  }

  // Backward seek requires a clean workpiece + state rewind (also clears _cutContact)
  if(targetSubIndex < subIndex){
    resetState();
    vxReset();
  }

  if(typeof _advanceCarry !== 'undefined') _advanceCarry = 0;
  subProgress = 0;
  _bpConsumedBlockIndex = -1;

  var prevTool = currentToolNum;
  _simSeeking = true;
  try {
    for(var i = subIndex; i < targetSubIndex; i++){
      commitSeg(sub[i]);
    }
  } finally {
    _simSeeking = false;
  }
  subIndex = targetSubIndex;

  // Sync physical tool mesh once after batching across any tool changes
  if(currentToolNum !== prevTool){
    var nt = (typeof getToolByNum === 'function') ? getToolByNum(currentToolNum) : null;
    if(nt){
      var ntype = (typeof inferToolType === 'function') ? inferToolType(nt) : (nt.TYPE || 'MILL');
      TOOL_R = Math.max(0.1, nt.R + (ntype === 'MILL' ? (nt.DR || 0) : 0));
    }
    if(typeof THREE_OK !== 'undefined' && THREE_OK && typeof toolGroup !== 'undefined' && toolGroup && typeof buildToolMesh === 'function'){
      buildToolMesh();
    }
  }
  if(typeof pendingToolGroup !== 'undefined' && pendingToolGroup){
    if(pendingToolNum && typeof showPendingTool === 'function') showPendingTool(pendingToolNum);
    else pendingToolGroup.visible = false;
  }

  // Rebuild voxel mesh ONCE after the batch
  if(typeof VX !== 'undefined' && VX && VX.dirty && typeof vxRebuildMesh === 'function'){
    vxRebuildMesh();
  }

  // Compute tool position at target
  var dispSeg = null;
  if(subIndex > 0 && subIndex <= sub.length){
    dispSeg = sub[subIndex - 1];
    toolPos = { x: dispSeg.to.x, y: dispSeg.to.y, z: dispSeg.to.z };
  } else if(sub.length){
    dispSeg = sub[0];
    toolPos = { x: dispSeg.from.x, y: dispSeg.from.y, z: dispSeg.from.z };
  } else {
    toolPos = { x: prog.start.x, y: prog.start.y, z: prog.start.z };
  }

  if(subIndex >= sub.length){
    mode = 'done';
    updateStatus('Done — ' + prog.totalBlocks + ' simulation steps executed', false);
    if(typeof calcToolTimes === 'function') calcToolTimes(sub);
    if(typeof updateToolLegend === 'function') updateToolLegend();
    var rbDone = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('refineBtnCanvas') : null;
    if(rbDone){ rbDone.style.display = prog.hasStock === false ? 'none' : ''; rbDone.disabled = false; rbDone.textContent = '◆ Refine'; }
  } else {
    mode = 'paused';
    var rbPause = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('refineBtnCanvas') : null;
    if(rbPause){
      var showRef = !!(typeof VX !== 'undefined' && VX && VX.hasCut && prog.hasStock !== false);
      rbPause.style.display = showRef ? '' : 'none';
      if(showRef){ rbPause.disabled = false; rbPause.textContent = '◆ Refine'; }
    }
    if(dispSeg){
      var src = (typeof _programRows === 'function') ? (_programRows().rows[dispSeg.srcLine] || '') : '';
      updateStatus('Step ' + dispSeg.blockIndex + '/' + prog.totalBlocks + ':  ' + src.trim(), false);
    }
  }

  if(typeof placeTool === 'function') placeTool();
  if(typeof THREE_OK !== 'undefined' && THREE_OK && typeof bufRefresh === 'function'){
    bufRefresh(feedBuf, null, null);
    bufRefresh(rapidBuf, null, null);
  }
  if(typeof updatePos === 'function') updatePos();
  if(dispSeg){
    currentFeed = (dispSeg.rapid || dispSeg.isMseg) ? 0 : (dispSeg.feed || 0);
    if(dispSeg.spindleS && dispSeg.spindleS > 0) currentSpindle = dispSeg.spindleS;
    if(typeof dispSeg.spindleOn !== 'undefined') currentSpindleOn = !!dispSeg.spindleOn;
    if(typeof dispSeg.coolantOn !== 'undefined') currentCoolantOn = !!dispSeg.coolantOn;
    if(typeof getLblAtLine === 'function') currentLBL = getLblAtLine(dispSeg.srcLine);
    var newLine = dispSeg.srcLine;
    if(newLine !== activeSrcLine){
      activeSrcLine = newLine;
      if(typeof highlightActiveLine === 'function') highlightActiveLine(activeSrcLine);
    }
  }
  updateSimInfoPanel();
  if(typeof draw2dFull === 'function' && typeof curView !== 'undefined' && curView === '2d') draw2dFull(true);
  if(typeof THREE_OK !== 'undefined' && THREE_OK && typeof render3dFrame === 'function') render3dFrame();
  updateScrubberUI();
  return true;
}

function _validateSimStart(){
  runValidation(false); // the only full validation path: static + parser diagnostics
  if(hasErrors()){
    updateStatus('Fix '+errorCount()+' error(s) before running', false);
    problemsOpen=true;
    renderProblems();
    return false;
  }
  return true;
}

function onStepBack(){
  if(typeof cancelRefine === 'function') cancelRefine();
  if(dirty || !prog){
    if(!_validateSimStart()) return;
    ensurePrepared();
  }
  var curBlock = _currentSimBlockIdx();
  if(curBlock <= 0) return;
  // M30 counts one block more, but its marker belongs to the block before it. So
  // count from the last segment, otherwise the seek lands at the end again.
  if(subIndex >= sub.length) curBlock = sub[sub.length - 1].blockIndex;
  var prevBlock = 0;
  var searchFrom = Math.min(subIndex - 1, sub.length - 1);
  if(typeof subProgress === 'number' && subProgress > 0 && subIndex < sub.length){
    searchFrom = subIndex;
  }
  for(var k = searchFrom; k >= 0; k--){
    if(sub[k].blockIndex < curBlock){
      prevBlock = sub[k].blockIndex;
      break;
    }
  }
  seekToBlock(prevBlock);
}

function onScrubBlock(val, immediate){
  var target = Number(val);
  if(!isFinite(target)) return;
  if(dirty || !prog){
    if(!_validateSimStart()) return;
    ensurePrepared();
  }
  if(immediate || typeof requestAnimationFrame !== 'function'){
    _scrubPendingBlock = null;
    if(_scrubRaf && typeof cancelAnimationFrame === 'function'){ cancelAnimationFrame(_scrubRaf); _scrubRaf = 0; }
    seekToBlock(target);
    return;
  }
  _scrubPendingBlock = target;
  if(!_scrubRaf){
    _scrubRaf = requestAnimationFrame(function(){
      _scrubRaf = 0;
      if(_scrubPendingBlock !== null){
        var b = _scrubPendingBlock;
        _scrubPendingBlock = null;
        seekToBlock(b);
      }
    });
  }
}

function loop(){
  requestAnimationFrame(loop);
  if(!THREE_OK || !renderer) return;
  if(glContextLost) return;           // skip rendering while the GPU context is gone
  if(renderer.getContext && renderer.getContext().isContextLost && renderer.getContext().isContextLost()) return;
  // Keep the buffer/camera aspect matched to the container every frame so the
  // model never stretches when the pane resizes without a window 'resize' event
  // (live window-drag frames, editor/3D splitter drag, tab/orientation change).
  var resized = (typeof resizeToDisplay==='function') && resizeToDisplay();
  var dt = clock.getDelta();
  if(dt > 0.25) dt = 0.25; // keeps machine-time ratio down to 4 fps; a longer stall (hidden tab) is not caught up
  var isActive = (mode==='running' || mode==='stepping' || atcAnim || (VX && VX.dirty));
  // Throttle idle rendering to ~20fps to save GPU (but always paint a resync frame)
  if(!isActive && !resized && controls && !controls._changed){
    _idleFrames = (_idleFrames||0)+1;
    if(_idleFrames % 3 !== 0) return;
  } else {
    _idleFrames = 0;
  }
  if(mode==='running' || mode==='stepping'){
    advance(dt);
    if(typeof curView!=='undefined' && curView==='2d' && typeof draw2dFull==='function') draw2dFull(true);
  }
  updateATC(dt);
  if(VX && VX.dirty){ vxRebuildMesh(); }
  if(pendingToolNum && THREE_OK && prog && !atcAnim){
    if(!pendingToolGroup) showPendingTool(pendingToolNum);
    else if(!pendingToolGroup.visible) pendingToolGroup.visible = true;
  }
  if(controls) controls.update();
  render3dFrame();
}

function ensurePrepared(){
  if(dirty || !prog) prepare();
  var stale = typeof document !== 'undefined' && document.getElementById ? document.getElementById('staleSimWarning') : null;
  if(stale && stale.style) stale.style.display = 'none';
}

function onRun(){
  if(typeof cancelRefine==='function') cancelRefine();
  if(typeof _isMTab==='function' && _isMTab()) mtabSwitch('view');
  if(mode==='paused' && !dirty){
    // resume after M0/M6/breakpoint/step pause — don't reset
    mode='running';
    updateStatus('Running…', true);
    return;
  }
  if(!_validateSimStart()) return;
  ensurePrepared();
  if(mode==='done' || subIndex>=sub.length){ resetState(); vxReset(); }
  mode='running';
  updateStatus('Running…', true);
}

function onStep(){
  if(typeof cancelRefine==='function') cancelRefine();
  if(!_validateSimStart()) return;
  ensurePrepared();
  if(mode==='done' || subIndex>=sub.length){ resetState(); vxReset(); }
  if(subIndex < sub.length){
    // Skip virtual home start segment (blockIndex 0) so the first Step click executes real block 1.
    if(subIndex === 0 && sub.length > 1 && sub[0].blockIndex === 0 && sub[1].blockIndex > 0){
      stepTargetBlock = sub[1].blockIndex;
    } else {
      stepTargetBlock = sub[subIndex].blockIndex;
    }
    mode='stepping';
  }
}

function setQuality(q){
  VX_QUALITY = Math.min(q, VX_RES_LEVELS.length-1);
  VX_RES = VX_RES_LEVELS[VX_QUALITY];
  var btns = document.getElementById('qualityGroup').querySelectorAll('.btn-tog');
  btns.forEach(function(b,i){ b.classList.toggle('active', i===VX_QUALITY); });
  if(THREE_OK && prog){ buildScene(prog); resetState(); }
}

function onStop(){
  if(typeof _advanceCarry!=='undefined') _advanceCarry = 0; // no leftover frame time after a stop
  if(mode==='running'||mode==='stepping'){
    mode='idle';
    updateStatus('Stopped', false);
    // Force mesh rebuild if pending
    if(VX && VX.dirty) vxRebuildMesh();
    // Show refine button if there are cuts
    if(VX && (VX.hasCut || (VX.mesh && VX.mesh.visible !== false))){
      var rb=document.getElementById('refineBtnCanvas');
      if(rb){ rb.style.display=''; rb.disabled=false; rb.textContent='◆ Refine'; }
    }
    updateScrubberUI();
  }
}

function onReset(){
  ensurePrepared();
  _rewindSimulation();
  // The editor goes back to the first block too.
  codeEl.scrollTop = 0;
  if(typeof lineNums!=='undefined' && typeof syncScrollToLineNums==='function') syncScrollToLineNums();
}

function _rewindSimulation(){
  _scrubPendingBlock = null; // a seek waiting for the next frame would undo this
  resetState();
  vxReset();
  draw2dFull(false);
  updateScrubberUI();
}

// The editor holds another program now: a run of the old one must not go on over
// its rows. Rewinds only; the new program is parsed by Run or Step.
function endSimulationForNewProgram(){
  if(prog && (mode !== 'idle' || subIndex > 0 || subProgress > 0)) _rewindSimulation();
}
