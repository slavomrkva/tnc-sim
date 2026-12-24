// panels -- web-specific (diverged from or absent in the other repo).

function _panelT(s){ return typeof uiText==='function' ? uiText(s) : s; }

// The German words leave no room for the demo list on a phone: an arrow there
// (.undo-icon in styles.css), the word stays for screen readers.
function _undoLabel(word,icon){
  return '<span class="undo-word">'+word+'</span><span class="undo-icon" aria-hidden="true">'+icon+'</span>';
}

function renderIdlePanel(){ var panel = document.getElementById('ctxPanel');
  if(!panel) return;
  if(typeof setApprDepPickerExpanded==='function') setApprDepPickerExpanded(false);
  else {
    var apprDepKey=document.getElementById('apprDepKey');
    if(apprDepKey) apprDepKey.setAttribute('aria-expanded','false');
  }
  panel.style.height = '';
  var undoCount = _undoStack ? _undoStack.length : 0;
  var redoCount = _redoStack ? _redoStack.length : 0;
  panel.innerHTML =
    '<div class="ctx-row2">'
    +'<button class="btn" id="_idleUndo" data-help="undo" style="font-size:10px;padding:3px 8px;"'+(undoCount===0?' disabled':'')+'>'+_undoLabel(_panelT('Undo'),'&#8630;')+(undoCount>0?' ('+undoCount+')':'')+'</button>'
    +'<button class="btn" id="_idleRedo" data-help="redo" style="font-size:10px;padding:3px 8px;"'+(redoCount===0?' disabled':'')+'>'+_undoLabel(_panelT('Redo'),'&#8631;')+(redoCount>0?' ('+redoCount+')':'')+'</button>'
    +'<button class="btn" id="_idleReset" data-help="editor-reset" style="font-size:10px;padding:3px 8px;">'+_panelT('Reset')+'</button>'
    +'<button class="btn" id="_idleClear" data-help="editor-clear" style="font-size:10px;padding:3px 8px;">'+_panelT('Clear')+'</button>'
    +'<button class="btn" id="_idleZoomOut" data-help="editor-zoom" title="'+_panelT('Smaller text')+'" onclick="editorFsBy(-1)" style="font-size:10px;padding:3px 7px;"'+(_editorFs<=_EDITOR_FS_MIN?' disabled':'')+'>A&#8722;</button>'
    +'<button class="btn" id="_idleZoomIn" data-help="editor-zoom" title="'+_panelT('Larger text')+'" onclick="editorFsBy(1)" style="font-size:10px;padding:3px 7px;"'+(_editorFs>=_EDITOR_FS_MAX?' disabled':'')+'>A+</button>'
    +'<span style="font-size:9px;font-family:var(--mono);color:var(--text3);align-self:center;">'+_panelT('Demo programs:')+'</span>'
    +'<select id="_idleDemo" title="'+_panelT('Load a demo program')+'" style="font-size:10px;font-family:var(--mono);background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:5px;padding:3px 4px;cursor:pointer;" onchange="loadDemo(this.value)">'
    +'<option value="" disabled'+(_currentDemoIdx<0?' selected':'')+'>'+_panelT('Load…')+'</option>'
    + DEMO_PROGRAMS.map(function(d,i){ return '<option value="'+i+'"'+(i===_currentDemoIdx?' selected':'')+'>'+d.name+'</option>'; }).join('')
    +'</select>'
    +'</div>';
  // Learn practice: editor Reset/Clear and demo programs stay in place,
  // dimmed and inactive, so they cannot replace the lesson program.
  if(typeof learnLineLocked === 'function' && learnLineLocked(-1)){
    ['_idleReset','_idleClear','_idleDemo'].forEach(function(id){
      var el=document.getElementById(id);
      if(el){ el.disabled=true; el.classList.add('learn-off'); }
    });
  }
  var bu=document.getElementById('_idleUndo');
  var br=document.getElementById('_idleRedo');
  var bs=document.getElementById('_idleReset');
  var bc=document.getElementById('_idleClear');
  var bzo=document.getElementById('_idleZoomOut');
  var bzi=document.getElementById('_idleZoomIn');
  if(bu) bu.addEventListener('click', function(e){ e.stopPropagation(); editorUndo(); });
  if(br) br.addEventListener('click', function(e){ e.stopPropagation(); editorRedo(); });
  if(bs) bs.addEventListener('click', function(e){ e.stopPropagation(); editorReset(); });
  if(bc) bc.addEventListener('click', function(e){ e.stopPropagation(); editorClear(); });
  if(bzo) bzo.addEventListener('click', function(e){ e.stopPropagation(); editorFsBy(-1); });
  if(bzi) bzi.addEventListener('click', function(e){ e.stopPropagation(); editorFsBy(1); });
  if(typeof window._growCode==='function') requestAnimationFrame(window._growCode);
}

function updateLineNums(){
  if(typeof learnEnforceLock==='function') learnEnforceLock();
  if(typeof window._growCode==='function') window._growCode();
  var lines = codeEl.value.split('\n');
  var model = analyzeProgramRows(lines);
  if(typeof _pruneBreakpoints === 'function') _pruneBreakpoints(model.blockCount);
  var blockNums = computeBlockNumbers(lines);
  var selectedRow = model.rows[_selectedLine];
  var selectedBlock = selectedRow ? selectedRow.blockIndex : null;
  var answer = typeof learnAnswerLineRange === 'function' ? learnAnswerLineRange() : null;
  var marks = {};
  for(var k=0;k<problemsData.length;k++){
    var pr=problemsData[k];
    if(pr.line===_liveEditLine) continue; // line is being edited right now
    var isFixed=fixedProblems[k+':'+pr.msg];
    if(isFixed){ if(!marks[pr.line]) marks[pr.line]='fixed'; }
    else if(marks[pr.line]!=='err') marks[pr.line]=pr.sev;
  }
  var bpTitleRaw = (typeof t === 'function') ? t('editor.bpToggle', 'Click to toggle breakpoint') : 'Click to toggle breakpoint';
  var bpTitle = (typeof toolEsc === 'function') ? toolEsc(bpTitleRaw) : bpTitleRaw;
  var html='';
  for(var i=0;i<lines.length;i++){
    var cls='ln'; if(marks[i]==='err')cls+=' err'; else if(marks[i]==='warn')cls+=' warn'; else if(marks[i]==='fixed')cls+=' fixed';
    if(selectedBlock!==null && model.rows[i] && model.rows[i].blockIndex===selectedBlock) cls+=' selected';
    if(answer && i>=answer.start && i<=answer.end) cls+=' learn-target';
    var numLabel = blockNums[i]===null ? '' : blockNums[i];
    var rowBlock=model.rows[i]&&model.rows[i].blockIndex!==null ? model.blocks[model.rows[i].blockIndex] : null;
    var lockedRow=typeof learnLineLocked==='function' && learnLineLocked(i);
    if(lockedRow) cls+=' learn-locked';
    var isBp = blockNums[i]!==null && typeof hasBreakpoint==='function' && hasBreakpoint(blockNums[i]);
    if(isBp) cls+=' bp';
    var canBp = blockNums[i]!==null && !lockedRow;
    if(canBp) cls+=' ln-bp-able';
    var deleteBtn=rowBlock
      ? (lockedRow
        ? '<button class="ln-del learn-off" disabled tabindex="-1" aria-hidden="true">&#10005;</button>'
        : '<button class="ln-del" onclick="event.stopPropagation();deleteLineN('+i+')" tabindex="-1">&#10005;</button>') : '';
    var bpDot = isBp ? '<span class="ln-bp" aria-hidden="true"></span>' : '';
    var bpAttrs = canBp
      ? ' data-block-no="'+blockNums[i]+'" onclick="toggleBreakpoint('+blockNums[i]+')" oncontextmenu="event.preventDefault();toggleBreakpoint('+blockNums[i]+')" title="'+bpTitle+'"'
      : '';
    html += '<div class="'+cls+'"'+bpAttrs+'>'+deleteBtn+bpDot+numLabel+'</div>';
  }
  lineNums.innerHTML = '<div style="padding:10px 0 200px;">' + html + '</div>';
  blockCountEl.textContent = model.blockCount + ' ' + t('editor.blocks', 'blocks');
  var _progTitleEl = document.getElementById('progTitleName');
  // Header follows the document name (demo/import/export/clear), not the body's
  // BEGIN PGM name. Fall back to the parsed name only if _docName is unset.
  if(_progTitleEl) _progTitleEl.textContent = (typeof _docName!=='undefined' && _docName) ? _docName : _progFileName(codeEl.value);
  // sync scroll position
  lineNums.scrollTop = codeEl.scrollTop;
  updateHighlightOverlay();
}
