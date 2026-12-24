// import-tools -- after a program import: offers to add the tools that the
// program calls and the tool table does not have. Diameter and type are guessed
// from the tool name and the comments (core/import-compat.js); the user checks
// them. Uses the dialog of web/share-link.js; no innerHTML, file text is text.

function _importT(key, fallback, vars){
  var s = (typeof I18N !== 'undefined' && I18N && typeof I18N.t === 'function') ? I18N.t(key, fallback) : fallback;
  if(vars) Object.keys(vars).forEach(function(k){ s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

// Table entries for the confirmed rows {missing, type, diameter, corner}. Throws
// with a readable message; the caller applies the result only as a whole.
function importToolEntries(rows, library){
  var next = library.slice(), added = [];
  // Numbers from the program first, so that a named tool never takes one.
  var taken = {};
  library.forEach(function(t){ taken[t.T] = true; });
  rows.forEach(function(r){ if(r.missing.number !== null) taken[r.missing.number] = true; });
  rows.forEach(function(r){
    var number = r.missing.number, free = 1;
    if(number === null){ while(taken[free]) free++; number = free; taken[free] = true; }
    var label = r.missing.name || 'T' + number;
    if(!(r.diameter > 0 && r.diameter <= 200))
      throw new Error(label + ': ' + _importT('import.badDiameter', 'enter a diameter of 0.1 to 200 mm'));
    if(r.type === 'MILL' && (!(r.corner >= 0) || r.corner > r.diameter / 2))
      throw new Error(label + ': ' + _importT('import.badCorner', 'the corner radius must be 0 to half the diameter'));
    var g = r.missing.guess;
    // Without a name in the program the comment names the tool, if it is short.
    var name = r.missing.name || (/^[\w .,+-]{1,32}$/.test(r.missing.label) ? r.missing.label : r.type + '_D' + r.diameter);
    var entry = compatToolEntry(number, name, r.type, r.diameter, r.corner, g.angle, g.pitch, g.plunge);
    next.push(entry); added.push(entry);
  });
  if(next.length > 30) throw new Error(_importT('import.toolsFull', 'The tool table would have more than 30 tools. Delete unused ones first.'));
  added.forEach(function(entry){
    var errs = toolEntryErrors(entry, next);
    if(errs.length) throw new Error('T' + entry.T + ': ' + errs.join('; '));
  });
  return next.sort(function(a, b){ return a.T - b.T; });
}

function _importNumber(text){ return parseFloat(String(text).replace(',', '.').trim()); }

// The 3D view keeps the old part until Run (NOTES rule 16), so say that the
// program is loaded and what to do next.
function importFinished(name){
  if(typeof mtabSwitch === 'function' && typeof _isMTab === 'function' && _isMTab()) mtabSwitch('editor');
  _toast(_importT('import.loaded', '{name} loaded. Press Run to simulate it.', {name: name}));
  offerImportTools(codeEl.value);
}

function offerImportTools(code){
  var missing = missingProgramTools(code, toolLibrary);
  if(!missing.length) return false;
  var types = [['MILL', _importT('import.mill', 'Mill')], ['DRILL', _importT('import.drill', 'Drill')],
    ['COUNTERSINK', _importT('import.spot', 'Spot drill / chamfer 90°')], ['TAP', _importT('import.tap', 'Tap')]];
  var inputs = [], table = _shareEl('div', 'import-tools');
  missing.forEach(function(m){
    var row = _shareEl('div', 'import-tool'), title = m.name ? '"' + m.name + '"' : 'T' + m.number;
    var info = _shareEl('div', 'import-tool-name', title);
    if(!m.name && m.label) info.appendChild(_shareEl('span', 'share-tool-diff', ' ' + m.label));
    row.appendChild(info);
    var type = _shareEl('select', 'share-tool-choice');
    types.forEach(function(t){ var o = _shareEl('option', '', t[1]); o.value = t[0]; type.appendChild(o); });
    type.value = m.guess.type || 'MILL';
    type.setAttribute('aria-label', title + ' ' + _importT('import.type', 'Type'));
    row.appendChild(type);
    function numberField(labelText, value){
      var label = _shareEl('label', 'import-tool-num', labelText), input = _shareEl('input', 'share-tool-choice');
      input.type = 'text'; input.inputMode = 'decimal'; input.autocomplete = 'off';
      input.value = value === null ? '' : String(value);
      label.appendChild(input);
      row.appendChild(label);
      return input;
    }
    var diameter = numberField('⌀ mm', m.guess.diameter), corner = numberField('R2 mm', m.guess.corner);
    function sync(){ corner.parentNode.style.visibility = type.value === 'MILL' ? '' : 'hidden'; }
    type.addEventListener('change', sync); sync();
    inputs.push({missing: m, type: type, diameter: diameter, corner: corner});
    table.appendChild(row);
  });
  var error = _shareEl('p', 'share-warn');
  error.setAttribute('role', 'alert');
  error.style.display = 'none';
  function add(){
    try{
      toolLibrary = importToolEntries(inputs.map(function(i){
        return {missing: i.missing, type: i.type.value, diameter: _importNumber(i.diameter.value), corner: _importNumber(i.corner.value) || 0};
      }), toolLibrary);
    }catch(err){
      error.textContent = err.message; error.style.display = '';
      return;
    }
    invalidateToolTableState();
    if(typeof renderToolsTab === 'function') renderToolsTab();
    _shareCloseDialog();
    _toast(_importT('import.added', 'Tools added: {n}', {n: missing.length}));
  }
  _shareDialog(_importT('import.title', 'Tools missing in the tool table'), [
    _shareEl('p', 'share-text', _importT('import.text', 'The program calls these tools. Diameter and type are guessed from the name and the comments; check them before adding.')),
    table, error,
    _shareEl('p', 'share-note', _importT('import.note', 'Length and number of teeth get default values. Change them in the Tool Table.'))
  ], [
    {label: _importT('import.later', 'Not now'), quiet: true, onClick: _shareCloseDialog},
    {label: _importT('import.add', 'Add tools'), primary: true, onClick: add}
  ], _shareCloseDialog);
  return true;
}
