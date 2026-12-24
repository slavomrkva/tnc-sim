// share-link -- web only. The program and the tools it calls travel in the
// address fragment (#p=...), which browsers never send to a server, so the
// program does not reach tncsim.org or its logs. Everything read from a link
// is untrusted: it is size-limited, checked for shape, type and version, and
// shown only through textContent. Opening a link never starts the simulation.
//
// Fragment format: "#p=" + format digit + "z" (deflate-raw) or "u" (plain)
// + base64url of the UTF-8 JSON {v:1, name, code, tools}.

var SHARE_FORMAT = '1';
var SHARE_MAX_ENCODED = 200000;   // characters of the fragment data
var SHARE_MAX_DECODED = 1048576;  // bytes of the unpacked JSON
var SHARE_LONG_LINK = 8000;       // some mail and chat programs cut longer links
var SHARE_MAX_NAME = 120;
var SHARE_MAX_TOOLS = 30;         // the tool table holds at most 30 tools
var SHARE_TOOL_KEYS = ['TYPE','NAME','L','R','R2','DL','DR','DR2','CUT','RCUTS','LCUTS',
  'ANGLE','T_ANGLE','PITCH','TL','RT','TIME2','DOC'];

var _sharePending = null;         // a link that waits until the lesson is closed
var _shareOverlay = null;
var SHARE_STORAGE_KEY = 'tncsim_share_pending';

function _shareT(key, fallback, vars){
  var s = (typeof I18N !== 'undefined' && I18N && typeof I18N.t === 'function') ? I18N.t(key, fallback) : fallback;
  if(vars) Object.keys(vars).forEach(function(k){ s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

function _shareTrack(name){
  // Only the event name: never content, names or sizes of programs.
  try{ if(window.TNC_ANALYTICS && typeof window.TNC_ANALYTICS.track === 'function') window.TNC_ANALYTICS.track(name); }catch(e){}
}

function _shareError(code, detail){
  var err = new Error(detail || code);
  err.shareCode = code;
  return err;
}

// ── bytes <-> base64url ───────────────────────────────────────

function shareBytesToB64url(bytes){
  var bin = '';
  for(var i = 0; i < bytes.length; i += 0x8000){
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function shareB64urlToBytes(text){
  if(!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw _shareError('broken');
  var b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  while(b64.length % 4) b64 += '=';
  var bin;
  try{ bin = atob(b64); }catch(e){ throw _shareError('broken'); }
  var out = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Runs bytes through a (de)compression stream and stops reading as soon as
// the output passes the limit, so a small link cannot unpack into a huge text.
function _shareStream(bytes, stream, limit){
  var writer = stream.writable.getWriter();
  writer.write(bytes).catch(function(){});
  writer.close().catch(function(){});
  var reader = stream.readable.getReader();
  var chunks = [], total = 0;
  function pump(){
    return reader.read().then(function(r){
      if(r.done){
        var out = new Uint8Array(total), at = 0;
        chunks.forEach(function(c){ out.set(c, at); at += c.length; });
        return out;
      }
      total += r.value.length;
      if(limit && total > limit){
        reader.cancel().catch(function(){});
        throw _shareError('too-large');
      }
      chunks.push(r.value);
      return pump();
    });
  }
  return pump().catch(function(err){
    if(err && err.shareCode) throw err;
    throw _shareError('broken');
  });
}

// ── encode / decode ───────────────────────────────────────────

function encodeShareData(payload){
  var bytes = new TextEncoder().encode(JSON.stringify(payload));
  if(bytes.length > SHARE_MAX_DECODED) return Promise.reject(_shareError('program-too-large'));
  var packed = (typeof CompressionStream === 'function')
    ? _shareStream(bytes, new CompressionStream('deflate-raw'), 0).then(function(z){ return 'z' + shareBytesToB64url(z); })
    : Promise.resolve('u' + shareBytesToB64url(bytes));
  return packed.then(function(body){
    var data = SHARE_FORMAT + body;
    if(data.length > SHARE_MAX_ENCODED) throw _shareError('program-too-large');
    return data;
  });
}

function decodeShareData(data){
  return Promise.resolve().then(function(){
    if(typeof data !== 'string' || !data) throw _shareError('broken');
    if(data.length > SHARE_MAX_ENCODED) throw _shareError('too-large');
    if(data.charAt(0) !== SHARE_FORMAT){
      if(/^[0-9]/.test(data)) throw _shareError('version');
      throw _shareError('broken');
    }
    var kind = data.charAt(1);
    var bytes = shareB64urlToBytes(data.slice(2));
    if(kind === 'u'){
      if(bytes.length > SHARE_MAX_DECODED) throw _shareError('too-large');
      return bytes;
    }
    if(kind !== 'z') throw _shareError('broken');
    if(typeof DecompressionStream !== 'function') throw _shareError('no-decompress');
    return _shareStream(bytes, new DecompressionStream('deflate-raw'), SHARE_MAX_DECODED);
  }).then(function(bytes){
    var text;
    try{ text = new TextDecoder('utf-8', {fatal:true}).decode(bytes); }catch(e){ throw _shareError('broken'); }
    var obj;
    try{ obj = JSON.parse(text); }catch(e){ throw _shareError('broken'); }
    return validateSharePayload(obj);
  });
}

function _shareCleanName(name){
  var s = String(name).replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/:*?"<>|]/g, '_').trim();
  if(s.length > SHARE_MAX_NAME) s = s.slice(0, SHARE_MAX_NAME);
  return s || 'program.H';
}

// Shape, type and version check. Returns {name, code, tools} with every tool
// normalized like a Tool Table import; throws a share error otherwise.
function validateSharePayload(obj){
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) throw _shareError('broken');
  if(typeof obj.v !== 'number') throw _shareError('broken');
  if(obj.v !== 1) throw _shareError('version');
  if(typeof obj.code !== 'string' || !obj.code.trim()) throw _shareError('broken');
  if(obj.name !== undefined && typeof obj.name !== 'string') throw _shareError('broken');
  var raw = obj.tools === undefined ? [] : obj.tools;
  if(!Array.isArray(raw) || raw.length > SHARE_MAX_TOOLS) throw _shareError('broken');
  var seen = {};
  var tools = raw.map(function(t){
    if(!t || typeof t !== 'object' || Array.isArray(t)) throw _shareError('broken');
    var n = normalizeImportedTool(t);
    n.CUR_TIME = 0; // tool life used on the sender's side; older links still carry it
    if(seen[n.T]) throw _shareError('broken');
    seen[n.T] = true;
    return n;
  });
  return {name:_shareCleanName(obj.name === undefined ? '' : obj.name), code:obj.code, tools:tools};
}

// ── tools ─────────────────────────────────────────────────────

// The tools the program calls, plus their replacement tools (RT), copied.
function shareCalledTools(code, library){
  var want = {}, out = [];
  var re = /TOOL\s+CALL\s+(?:"([^"\n]*)"|(\d+))/gi, m;
  while((m = re.exec(code))){
    if(m[2]) want[parseInt(m[2], 10)] = true;
    else library.forEach(function(x){ if(x && compatToolName(x.NAME) === compatToolName(m[1])) want[x.T] = true; });
  }
  var queue = Object.keys(want).map(Number);
  while(queue.length){
    var n = queue.shift();
    var t = library.find(function(x){ return x && x.T === n; });
    if(!t) continue;
    var copy = JSON.parse(JSON.stringify(t));
    delete copy.CUR_TIME; // time in use belongs to this browser, not to the program
    out.push(copy);
    if(t.RT && !want[t.RT]){ want[t.RT] = true; queue.push(t.RT); }
  }
  return out.sort(function(a, b){ return a.T - b.T; });
}

function _shareToolDiffs(linkTool, localTool){
  var local = normalizeImportedTool(localTool);
  return SHARE_TOOL_KEYS.filter(function(k){ return local[k] !== linkTool[k]; }).map(function(k){
    return {key:k, mine:local[k], link:linkTool[k]};
  });
}

// Which link tools are new, which differ from the local ones and which are equal.
function shareToolPlan(linkTools, library){
  var plan = {added:[], differing:[], same:[]};
  linkTools.forEach(function(t){
    var local = library.find(function(x){ return x && x.T === t.T; });
    if(!local) plan.added.push(t);
    else{
      var diffs = _shareToolDiffs(t, local);
      if(diffs.length) plan.differing.push({tool:t, local:local, diffs:diffs});
      else plan.same.push(t);
    }
  });
  return plan;
}

// The tool table after opening: added tools plus, per differing tool, the link
// values where choices[T] is 'link'. Every tool is validated against the new
// table; on any error nothing is applied (the caller keeps the old table).
function shareMergeTools(plan, choices, library){
  var next = library.map(function(t){ return t; });
  plan.differing.forEach(function(d){
    if(choices && choices[d.tool.T] === 'link'){
      var at = next.findIndex(function(x){ return x && x.T === d.tool.T; });
      next[at] = Object.assign({}, d.tool, {CUR_TIME:next[at].CUR_TIME || 0});
    }
  });
  plan.added.forEach(function(t){ next.push(t); });
  if(next.length > SHARE_MAX_TOOLS) throw _shareError('tools-full');
  var changed = plan.added.concat(plan.differing.filter(function(d){ return choices && choices[d.tool.T] === 'link'; }).map(function(d){ return d.tool; }));
  changed.forEach(function(t){
    var errs = toolEntryErrors(t, next);
    if(errs.length) throw _shareError('tool-invalid', 'T' + t.T + ': ' + errs.join('; '));
  });
  return next.sort(function(a, b){ return a.T - b.T; });
}

// ── link text ─────────────────────────────────────────────────

function shareBaseUrl(){
  var loc = window.location;
  if(loc.origin && loc.origin !== 'null') return loc.origin + loc.pathname;
  return String(loc.href).split('#')[0];
}

function shareFragmentData(hash){
  var h = String(hash || '');
  if(h.charAt(0) === '#') h = h.slice(1);
  if(h.indexOf('p=') !== 0) return null;
  return h.slice(2);
}

function shareClearFragment(){
  try{
    var loc = window.location;
    if(!shareFragmentData(loc.hash)) return;
    window.history.replaceState(window.history.state, '', loc.pathname + loc.search);
  }catch(e){}
}

function _shareBlockCount(code){
  var lines = normalizeLoadedProgramText(code).split('\n');
  if(typeof analyzeProgramRows === 'function') return analyzeProgramRows(lines).blockCount;
  return lines.filter(function(l){ return l.trim(); }).length;
}

function shareErrorText(err){
  var code = err && err.shareCode;
  if(code === 'too-large') return _shareT('share.linkTooLarge', 'This share link is too large to open. Nothing was changed.');
  if(code === 'version') return _shareT('share.newer', 'This share link was made by a newer TNC Sim version. Nothing was changed.');
  if(code === 'no-decompress') return _shareT('share.noDecompress', 'This browser cannot unpack the share link. Try a current browser. Nothing was changed.');
  if(code === 'tools-full') return _shareT('share.toolsFull', 'The tool table would have more than 30 tools. Nothing was changed.');
  if(code === 'tool-invalid') return _shareT('share.toolInvalid', 'A tool in the share link is not valid ({detail}). Nothing was changed.', {detail:err.message});
  if(code === 'program-too-large') return _shareT('share.tooLarge', 'This program is too large for a link. Use Export and send the file.');
  return _shareT('share.broken', 'This share link is damaged or incomplete. Nothing was changed.');
}

// ── dialog ────────────────────────────────────────────────────

function _shareEl(tag, cls, text){
  var el = document.createElement(tag);
  if(cls) el.className = cls;
  if(text !== undefined) el.textContent = text;
  return el;
}

function _shareCloseDialog(){
  if(_shareOverlay && _shareOverlay.parentNode) _shareOverlay.parentNode.removeChild(_shareOverlay);
  _shareOverlay = null;
}

// buttons: [{label, primary, quiet, onClick}]; onEscape runs on Esc / backdrop.
function _shareDialog(title, body, buttons, onEscape){
  _shareCloseDialog();
  var overlay = _shareEl('div', 'share-overlay');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  var card = _shareEl('section', 'share-card');
  var head = _shareEl('h2', 'share-title', title);
  head.id = 'shareDialogTitle';
  overlay.setAttribute('aria-labelledby', head.id);
  card.appendChild(head);
  var content = _shareEl('div', 'share-body');
  body.forEach(function(node){ content.appendChild(node); });
  card.appendChild(content);
  var row = _shareEl('div', 'share-actions');
  buttons.forEach(function(b){
    var btn = _shareEl('button', 'share-btn' + (b.primary ? ' primary' : '') + (b.quiet ? ' quiet' : ''), b.label);
    btn.type = 'button';
    btn.addEventListener('click', b.onClick);
    row.appendChild(btn);
  });
  card.appendChild(row);
  overlay.appendChild(card);
  overlay.addEventListener('click', function(e){ if(e.target === overlay && onEscape) onEscape(); });
  overlay.addEventListener('keydown', function(e){
    if(e.key === 'Escape'){ e.stopPropagation(); if(onEscape) onEscape(); }
  });
  document.body.appendChild(overlay);
  _shareOverlay = overlay;
  var focus = row.querySelector('.primary') || row.querySelector('button');
  if(focus) focus.focus();
  return overlay;
}

// ── create a link ─────────────────────────────────────────────

function _shareCopyText(text, field){
  if(navigator.clipboard && typeof navigator.clipboard.writeText === 'function'){
    return navigator.clipboard.writeText(text).then(function(){ return true; }, function(){ return _shareCopyFallback(field); });
  }
  return Promise.resolve(_shareCopyFallback(field));
}

function _shareCopyFallback(field){
  try{
    if(!field) return false;
    field.focus(); field.select();
    return document.execCommand && document.execCommand('copy') === true;
  }catch(e){ return false; }
}

function shareProgram(){
  if(typeof codeEl === 'undefined' || !codeEl) return Promise.resolve(null);
  var payload = {
    v:1,
    name:(typeof _docName === 'string' && _docName) ? _docName : 'program.H',
    code:codeEl.value,
    tools:shareCalledTools(codeEl.value, typeof toolLibrary !== 'undefined' ? toolLibrary : [])
  };
  return encodeShareData(payload).then(function(data){
    var url = shareBaseUrl() + '#p=' + data;
    _shareTrack('share_link_created');
    var field = _shareEl('textarea', 'share-url');
    field.readOnly = true;
    field.rows = 4;
    field.value = url;
    field.setAttribute('aria-label', _shareT('share.title', 'Share link'));
    var status = _shareEl('p', 'share-text', _shareT('share.copyManual', 'Copy the link below ({n} characters).', {n:url.length}));
    var body = [status, field, _shareEl('p', 'share-note', _shareT('share.privacy', 'The program travels inside the link (after #) and is not uploaded anywhere.'))];
    if(url.length > SHARE_LONG_LINK){
      body.push(_shareEl('p', 'share-warn', _shareT('share.long', 'This link is long. Some mail and chat programs cut links longer than about 8000 characters; for a long program use Export and send the file.')));
    }
    function copy(){
      return _shareCopyText(url, field).then(function(ok){
        status.textContent = ok
          ? _shareT('share.copied', 'Link copied to the clipboard ({n} characters).', {n:url.length})
          : _shareT('share.copyManual', 'Copy the link below ({n} characters).', {n:url.length});
        field.focus(); field.select();
        return ok;
      });
    }
    _shareDialog(_shareT('share.title', 'Share link'), body, [
      {label:_shareT('share.copy', 'Copy'), onClick:copy},
      {label:_shareT('share.close', 'Close'), primary:true, onClick:_shareCloseDialog}
    ], _shareCloseDialog);
    field.focus(); field.select();
    return copy().then(function(){ return url; });
  }).catch(function(err){
    if(typeof _toast === 'function') _toast(shareErrorText(err), true);
    return null;
  });
}

// ── open a link ───────────────────────────────────────────────

function _shareApply(shared, choices){
  var library = typeof toolLibrary !== 'undefined' ? toolLibrary : [];
  var plan = shareToolPlan(shared.tools, library);
  var next = shareMergeTools(plan, choices, library); // throws before anything changes
  var toolsChanged = plan.added.length || plan.differing.some(function(d){ return choices[d.tool.T] === 'link'; });
  if(toolsChanged){
    toolLibrary = next;
    if(typeof invalidateToolTableState === 'function') invalidateToolTableState();
    if(typeof renderToolsTab === 'function') renderToolsTab();
  }
  loadProgramText(shared.code, shared.name);
  _shareTrack('share_link_opened');
}

function _shareToolNode(plan, choices){
  var wrap = _shareEl('div', 'share-tools');
  if(plan.added.length){
    wrap.appendChild(_shareEl('p', 'share-text', _shareT('share.toolsAdded', 'Tools added to your tool table:')));
    var ul = _shareEl('ul', 'share-tool-list');
    plan.added.forEach(function(t){ ul.appendChild(_shareEl('li', '', 'T' + t.T + ' ' + t.NAME)); });
    wrap.appendChild(ul);
  }
  if(plan.differing.length){
    wrap.appendChild(_shareEl('p', 'share-text', _shareT('share.toolsDiffer', 'These tools differ from yours. Choose per tool:')));
    plan.differing.forEach(function(d){
      var row = _shareEl('div', 'share-tool-row');
      var info = _shareEl('div', 'share-tool-info');
      info.appendChild(_shareEl('b', '', 'T' + d.tool.T + ' ' + d.tool.NAME));
      info.appendChild(_shareEl('span', 'share-tool-diff', d.diffs.map(function(x){
        return x.key + ' ' + x.mine + ' \u2192 ' + x.link;
      }).join(', ')));
      row.appendChild(info);
      var sel = _shareEl('select', 'share-tool-choice');
      sel.setAttribute('aria-label', 'T' + d.tool.T);
      [['link', _shareT('share.useLink', 'Link values')], ['mine', _shareT('share.keepTool', 'Keep mine')]].forEach(function(o){
        var opt = _shareEl('option', '', o[1]);
        opt.value = o[0];
        sel.appendChild(opt);
      });
      sel.value = choices[d.tool.T];
      sel.addEventListener('change', function(){ choices[d.tool.T] = sel.value; });
      row.appendChild(sel);
      wrap.appendChild(row);
    });
  }
  return wrap;
}

function _shareShowOpenDialog(shared){
  var library = typeof toolLibrary !== 'undefined' ? toolLibrary : [];
  var plan = shareToolPlan(shared.tools, library);
  var choices = {};
  plan.differing.forEach(function(d){ choices[d.tool.T] = 'link'; });
  var body = [
    _shareEl('p', 'share-text', _shareT('share.openText', 'Open the shared program {name} ({n} blocks)?', {name:shared.name, n:_shareBlockCount(shared.code)})),
    _shareEl('p', 'share-note', _shareT('share.undoNote', 'It replaces your current program; Undo brings yours back.'))
  ];
  if(plan.added.length || plan.differing.length) body.push(_shareToolNode(plan, choices));
  function keep(){ _shareCloseDialog(); _shareForget(); }
  function open(exportFirst){
    try{
      if(exportFirst && typeof exportProgram === 'function') exportProgram();
      _shareApply(shared, choices);
    }catch(err){
      _shareCloseDialog(); _shareForget();
      if(typeof _toast === 'function') _toast(shareErrorText(err), true);
      return;
    }
    _shareCloseDialog(); _shareForget();
    if(typeof _toast === 'function') _toast(_shareT('share.opened', 'Shared program opened.'));
  }
  _shareDialog(_shareT('share.openTitle', 'Open shared program?'), body, [
    {label:_shareT('share.open', 'Open'), primary:true, onClick:function(){ open(false); }},
    {label:_shareT('share.exportOpen', 'Export mine, then open'), onClick:function(){ open(true); }},
    {label:_shareT('share.keepProgram', 'Keep mine'), quiet:true, onClick:keep}
  ], keep);
}

function _shareShowLessonDialog(shared){
  _sharePending = shared;
  _shareDialog(_shareT('share.lessonTitle', 'A lesson is open'), [
    _shareEl('p', 'share-text', _shareT('share.lessonText', 'Close the lesson to open the shared program {name}? With Later it opens when you close the lesson.', {name:shared.name}))
  ], [
    {label:_shareT('share.closeLesson', 'Close lesson'), primary:true, onClick:function(){
      _shareCloseDialog();
      if(typeof closeLearn === 'function') closeLearn(); // shows the open dialog through the hook below
    }},
    {label:_shareT('share.later', 'Later'), quiet:true, onClick:_shareCloseDialog}
  ], _shareCloseDialog);
}

function _shareOffer(shared){
  if(typeof LEARN !== 'undefined' && LEARN && LEARN.open){ _shareShowLessonDialog(shared); return; }
  _sharePending = null;
  _shareShowOpenDialog(shared);
}

// The link data stays in this tab until the user has decided, so an offer
// survives a reload although the address no longer holds the program.
function _shareRemember(data){
  try{ window.sessionStorage.setItem(SHARE_STORAGE_KEY, data); }catch(e){}
}
function _shareRemembered(){
  try{ return window.sessionStorage.getItem(SHARE_STORAGE_KEY); }catch(e){ return null; }
}
function _shareForget(){
  try{ window.sessionStorage.removeItem(SHARE_STORAGE_KEY); }catch(e){}
}

// Reads #p=... of the current address, or the link that waited before a reload.
// The program leaves the address at once: page analytics, history and copied
// addresses must never contain it. Returns a promise for tests.
function openShareFragment(useRemembered){
  var data = shareFragmentData(window.location.hash);
  if(data !== null){
    shareClearFragment();
    if(data.length <= SHARE_MAX_ENCODED) _shareRemember(data);
  } else if(useRemembered === true) data = _shareRemembered();
  if(data === null || data === undefined) return Promise.resolve(false);
  return decodeShareData(data).then(function(shared){
    _shareOffer(shared);
    return true;
  }, function(err){
    _shareForget();
    if(typeof _toast === 'function') _toast(shareErrorText(err), true);
    return false;
  });
}

function initShareLink(){
  var btn = document.getElementById('shareBtn');
  // The Android app runs on localhost in a WebView and would build links that
  // nobody else can open; deep links there are on the Android backlog.
  if(window.Capacitor){ if(btn) btn.hidden = true; return; }
  if(btn) btn.hidden = false;
  if(typeof closeLearn === 'function' && !closeLearn._shareHooked){
    var original = closeLearn;
    closeLearn = function(){
      var result = original.apply(this, arguments);
      if(_sharePending){ var shared = _sharePending; _sharePending = null; _shareShowOpenDialog(shared); }
      return result;
    };
    closeLearn._shareHooked = true;
    window.closeLearn = closeLearn;
  }
  window.addEventListener('hashchange', function(){ openShareFragment(); });
  return openShareFragment(true);
}
