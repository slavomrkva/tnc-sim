// qparam-panel -- web reference; the exact Q value match (audit 2026-11-26)
// is not yet ported to Android.

// German text of an interface string (web/i18n.js); English without it.
function _qT(s){ return typeof uiText==='function' ? uiText(s) : s; }

// The value popup opens only when the whole command is one plain value:
// Q206=+150, Q202=+11,5 (decimal comma), Q1 = -Q2, Q207=FAUTO. An expression
// such as Q1 = Q1+0,5774 is edited in the text: the popup would rewrite only
// its first term, and a partly read decimal-comma value kept its ",5".
var Q_POPUP_LINE_RE = /^(\s*Q\d+)(?:\s*=\s*([+-]?(?:Q\d+|\d+(?:[.,]\d*)?|[.,]\d+)|FAUTO|FMAX|AUTO)|\s+(FAUTO|FMAX))(?=\s*(?:;|$))/i;

// A sub-block with one plain value: CYCL DEF 7.1 X+60, CYCL DEF 10.1 IROT-Q5.
var SUB_VALUE_LINE_RE = /^(\s*CYCL\s+DEF\s+(?:7\.\d+|10\.1)\s+)(I?)(X|Y|Z|ROT)([+-]?(?:Q\d+|\d+(?:[.,]\d*)?|[.,]\d+))(?=\s*(?:;|$))/i;
var MIRROR_LINE_RE = /^(\s*CYCL\s+DEF\s+8\.1)((?:\s+[A-Z])*)(?=\s*(?:;|$))/i;
var _qPopupIncr = null; // incremental value of a sub-block; null for a Q row
var _qPopupRapid = false; // the cycle allows FMAX for this Q row

// Number of the cycle whose Q rows hold this line, or 0 outside a cycle.
function qPopupCycleNum(lines, lineIdx){
  for(var i=lineIdx; i>=0; i--){
    var text = String(lines[i]||'').replace(/^\s*\d+\s+(?=[A-Z])/i,'').trim().toUpperCase();
    var m = text.match(/^CYCL\s+DEF\s+(\d+)/);
    if(m) return parseInt(m[1],10);
    if(i<lineIdx && !/^Q\d+/.test(text)) return 0;
  }
  return 0;
}

// Returns true when the popup opened; the caller falls back to text editing.
function openQPopup(lineIdx){
  var lines = codeEl.value.split('\n');
  var line = lines[lineIdx];
  if(!line) return false;
  if(MIRROR_LINE_RE.test(line)) return openMirrorPopup(lineIdx);
  var m = line.match(Q_POPUP_LINE_RE), sub = m ? null : line.match(SUB_VALUE_LINE_RE);
  if(sub) m = [sub[0], sub[1]+sub[3], sub[4]];
  if(!m) return false;
  _qPopupIncr = sub ? !!sub[2] : null;
  // exit L field mode if active
  if(FM.active) exitFieldMode(true);
  _qPopupLine = lineIdx;
  var qkey = m[1].trim().toUpperCase();
  var qval = (m[2]||m[3]||'0').toUpperCase();
  var ci = line.indexOf(';');
  var label = ci>=0 ? line.slice(ci+1).trim() : '';
  // Inside a cycle the cycle decides which feeds take FAUTO and FMAX (as the
  // validator does); a loose Q row keeps the general list.
  var cycleNum = typeof cycleAutoFeedParameter === 'function' ? qPopupCycleNum(lines, lineIdx) : 0;
  var isFauto = cycleNum ? cycleAutoFeedParameter(cycleNum, qkey) : Q_FAUTO_PARAMS.indexOf(qkey) >= 0;
  _qPopupRapid = !!cycleNum && cycleRapidParameter(cycleNum, qkey);

  // render into ctx-panel
  var panel = document.getElementById('ctxPanel');
  var fmaxBtn = (isFauto ? '<button class="fbar-fmax" onclick="qPanelSetVal(\'FAUTO\')">FAUTO</button>' : '')
    + (_qPopupRapid ? '<button class="fbar-fmax" onclick="qPanelSetVal(\'FMAX\')">FMAX</button>' : '');
  var qRefBtn = '<button class="fbar-fmax" onclick="qPanelInsertQ()" title="'+_qT('Insert Q parameter reference')+'">Q</button>';
  if(sub) qRefBtn = '<button id="qPanelIncr" class="fbar-fmax'+(_qPopupIncr?' sel':'')+'" onclick="qPanelToggleIncr()" aria-pressed="'+_qPopupIncr+'" title="'+_qT('Incremental value')+'">I</button>' + qRefBtn;
  panel.innerHTML = '<div class="ctx-row1"><span style="font-family:var(--mono);font-size:11px;color:var(--text3);">'+toolEsc(label||qkey)+'</span><button style="margin-left:auto;font-family:var(--mono);font-size:11px;background:none;border:none;color:var(--text3);cursor:pointer;padding:2px 8px;" onclick="closeQPopup()">✕</button></div>'
    + '<div class="ctx-row2">'
    + '<input id="qPanelInput" type="text" inputmode="decimal" autocomplete="off" autocapitalize="characters" value="'+toolEsc(qval)+'"'
    + ' style="font-family:var(--mono);font-size:14px;font-weight:600;background:var(--surface2);border:1px solid var(--accent);border-radius:5px;color:var(--text);padding:3px 10px;width:90px;outline:none;text-align:right;">'
    + qRefBtn
    + fmaxBtn
    + '<button class="fbar-done" onclick="qPanelConfirm()">'+_qT('Done')+'</button>'
    + '</div>';

  var inp = document.getElementById('qPanelInput');
  if(inp){
    inp.addEventListener('keydown', function(e){
      if(e.key==='Enter'){ e.preventDefault(); qPanelConfirm(); return; }
      if(e.key==='Escape'){ closeQPopup(); return; }
      if(e.key==='-' || e.key==='+'){
        // The input opens with its whole value selected — without this, the browser's
        // default behavior would replace that selection with just "+"/"-", wiping the
        // digits. Strip any existing sign and prepend the new one instead.
        e.preventDefault();
        inp.value = applyNumericSign(inp.value,e.key);
        try{ inp.setSelectionRange(inp.value.length, inp.value.length); }catch(err){}
        return;
      }
    });
    inp.addEventListener('beforeinput', function(e){
      if(!e || (e.data!=='-' && e.data!=='+')) return;
      e.preventDefault();
      inp.value=applyNumericSign(inp.value,e.data);
      try{ inp.setSelectionRange(inp.value.length,inp.value.length); }catch(err){}
    });
    inp.addEventListener('input', function(){
      var normalized=normalizeTrailingNumericSign(inp.value);
      if(inp.value!==normalized) inp.value=normalized;
    });
    _focusEditorControl(inp, function(){ return _qPopupLine>=0; });
    try{ inp.select(); }catch(e){}
  }
  return true;
}

function qPanelToggleIncr(){
  _qPopupIncr = !_qPopupIncr;
  var btn = document.getElementById('qPanelIncr'), inp = document.getElementById('qPanelInput');
  if(btn){ btn.classList.toggle('sel', _qPopupIncr); btn.setAttribute('aria-pressed', String(_qPopupIncr)); }
  if(inp) inp.focus();
}

// Axes of CYCL DEF 8.1; without an axis the row switches mirroring off.
function openMirrorPopup(lineIdx){
  if(FM.active) exitFieldMode(true);
  _qPopupLine = lineIdx;
  var active = codeEl.value.split('\n')[lineIdx].match(MIRROR_LINE_RE)[2].trim().toUpperCase().replace(/\s+/g,' ');
  var choices = ['X','Y','X Y',''].map(function(axes){
    return '<button class="fbar-drbtn'+(axes===active?' sel':'')+'" onclick="mirrorPanelSet(\''+axes+'\')">'+(axes||'NO ENT')+'</button>';
  }).join('');
  document.getElementById('ctxPanel').innerHTML = '<div class="ctx-row1"><span style="font-family:var(--mono);font-size:11px;color:var(--text3);">CYCL DEF 8.1 — '+_qT('mirrored axes (NO ENT = off)')+'</span><button style="margin-left:auto;font-family:var(--mono);font-size:11px;background:none;border:none;color:var(--text3);cursor:pointer;padding:2px 8px;" onclick="closeQPopup()">✕</button></div>'
    + '<div class="ctx-row2"><div class="fbar-dr">'+choices+'</div></div>';
  return true;
}

function mirrorPanelSet(axes){
  _writePopupLine(function(line){
    return line.replace(MIRROR_LINE_RE, function(match, head){ return head + (axes ? ' '+axes : ''); });
  });
}

function closeQPopup(){
  var panel = document.getElementById('ctxPanel');
  if(panel){ panel.innerHTML = ''; renderIdlePanel(); }
  _qPopupLine = -1;
}

function qPanelSetVal(v){
  document.getElementById('qPanelInput').value = v;
  qPanelConfirm();
}

function qPanelInsertQ(){
  var inp = document.getElementById('qPanelInput');
  if(!inp) return;
  var v = inp.value.trim();
  // Toggle: if already a Q reference, strip it back to empty; else replace value with sign+Q
  if(/Q/i.test(v)){
    inp.value = v.replace(/Q\d*/ig,'');
  } else {
    var sign = (v.charAt(0)==='+'||v.charAt(0)==='-') ? v.charAt(0) : '';
    inp.value = sign + 'Q';
  }
  inp.focus();
  // place cursor at end so the user types the Q number
  var len = inp.value.length;
  try{ inp.setSelectionRange(len, len); }catch(e){}
}

function qPanelConfirm(){
  if(_qPopupLine < 0){ closeQPopup(); return; }
  var inp = document.getElementById('qPanelInput');
  var newVal = inp.value.trim().toUpperCase();
  if(!newVal || newVal==='Q' || newVal==='+Q' || newVal==='-Q'){ inp.style.borderColor='#ff5d5d'; inp.focus(); return; }
  _writePopupLine(function(line){
    if(_qPopupIncr!==null) return line.replace(SUB_VALUE_LINE_RE, function(match, head, incr, axis){
      return head + (_qPopupIncr?'I':'') + axis + formatSignedNum(newVal);
    });
    return line.replace(Q_POPUP_LINE_RE, function(match, p1){
      var prefix = p1.trimEnd();
      if(newVal==='FMAX') return prefix + (_qPopupRapid ? '=FMAX' : '=+9999');
      if(newVal==='FAUTO') return prefix + ' FAUTO';
      return prefix + '=' + formatSignedNum(newVal);
    });
  });
}

// Replaces the row the popup was opened on and closes the popup.
function _writePopupLine(edit){
  _undoPush();
  var lines = codeEl.value.split('\n');
  lines[_qPopupLine] = edit(lines[_qPopupLine]);
  codeEl.value = lines.join('\n');
  if(typeof syncEditorSelection==='function') syncEditorSelection(_programLineOffset(lines,_qPopupLine));
  dirty=true; updateLineNums(); runValidation();
  closeQPopup();
}

function openQParamPanel(){
  QP.num='1'; QP.op='='; QP.val=''; QP.fn=''; QP.step=0; QP._typing=false;
  renderQParamPanel();
}

function renderQParamPanel(){
  var panel = document.getElementById('ctxPanel');
  panel.style.height = '';
  QP._typing = false; // fresh step: first typed char replaces the predefined value

  if(QP.step===0){
    // Step 0: Q number
    panel.innerHTML =
      '<div class="ctx-row1">'
      +'<span style="font-family:var(--mono);font-size:11px;color:var(--text2);">'+_qT('Q parameter')+'</span>'
      +'<button class="fbar-done" onclick="QP.step=1;renderQParamPanel()">'+_qT('Next ›')+'</button>'
      +'</div>'
      +'<div class="ctx-row2">'
      +'<span class="fbar-pfx">Q</span>'
      +'<span class="fbar-val" id="qpFbarVal">'+QP.num+'</span>'
      +'<span style="font-family:var(--mono);font-size:10px;color:var(--text3);margin-left:8px;">'+_qT('parameter number')+'</span>'
      +'</div>';
  } else if(QP.step===1){
    // Step 1: operator
    var opBtns = QP_OPS.map(function(o){
      return '<button class="fbar-drbtn'+(QP.op===o.op?' sel':'')+'" onclick="QP.op=\''+o.op+'\';renderQParamPanel();" title="'+_qT(o.desc)+'">'+o.label+'</button>';
    }).join('');
    panel.innerHTML =
      '<div class="ctx-row1">'
      +'<button class="fbar-crumb-btn" onclick="QP.step=0;renderQParamPanel()">Q'+QP.num+'</button>'
      +'<button class="fbar-done" onclick="QP.step=2;renderQParamPanel()">'+_qT('Next ›')+'</button>'
      +'</div>'
      +'<div class="ctx-row2">'
      +'<span class="fbar-label">'+_qT('Operation')+'</span>'
      +'<div class="fbar-dr">'+opBtns+'</div>'
      +'</div>';
  } else if(QP.step===2){
    // Step 2: function (optional) + value
    var fnBtns = '<button class="fbar-drbtn'+(QP.fn===''?' sel':'')+'" onclick="QP.fn=\'\';renderQParamPanel()">'+_qT('none')+'</button>'
      + QP_FNS.map(function(f){
        return '<button class="fbar-drbtn'+(QP.fn===f.fn?' sel':'')+'" onclick="QP.fn=\''+f.fn+'\';renderQParamPanel()">'+f.label+'</button>';
      }).join('');
    panel.innerHTML =
      '<div class="ctx-row1">'
      +'<button class="fbar-crumb-btn" onclick="QP.step=0;renderQParamPanel()">Q'+QP.num+'</button>'
      +'<button class="fbar-crumb-btn active">'+QP.op+'</button>'
      +'<button class="fbar-done" onclick="qpInsert()">'+_qT('Insert')+'</button>'
      +'</div>'
      +'<div class="ctx-row2" style="flex-wrap:wrap;gap:4px;">'
      +'<div style="display:flex;align-items:center;gap:4px;width:100%;">'
      +(QP.fn?'<span class="fbar-pfx">'+QP.fn+'</span>':'')
      +'<span class="fbar-val" id="qpFbarVal">'+(QP.val||'0')+'</span>'
      +'</div>'
      +'<div style="display:flex;flex-wrap:wrap;gap:3px;">'+fnBtns+'</div>'
      +'</div>';
  }

  // keyboard focus — on mobile, focus the hidden input so the soft keyboard types into the panel
  _qpFocusMobile();
}

function qpInsert(){
  var fn = QP.fn ? QP.fn+'(' : '';
  var fnClose = QP.fn ? ')' : '';
  var val = QP.val || '0';
  var line;
  if(QP.op==='='){
    line = 'Q'+QP.num+' = '+fn+val+fnClose;
  } else {
    // compound: Q1 =+ Q2*3 → Q1 = Q1 + Q2*3
    var opChar = QP.op.slice(1); // '+', '-', '*', '/'
    line = 'Q'+QP.num+' = Q'+QP.num+' '+opChar+' '+fn+val+fnClose;
  }
  closeCtxPanel();
  insertKey(line);
}
