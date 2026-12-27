// import-compat -- makes programs of a real TNC 640 loadable.
//
// adaptProgram() runs before the validator and the parser and translates a
// program row by row: the number of rows never changes, so every line number
// stays valid. Equivalent syntax is rewritten (label and tool names, FN 5 to
// FN 13, QL/QR, X-94., Q208=MAX). Valid TNC blocks that the simulator cannot run are emptied and
// reported as a warning. `ignored` marks them for the summary in the Problems
// panel; rows that still run have it false.
// Anything that is no known TNC 640 syntax stays as it is and remains an error.
// Pages: TNC 640 Klartext Programming (KT) and Machining Cycles (MC), 10/2023.

// Cycles of the TNC 640 (MC pp. 790-795) that only set data or a mode. They do
// not replace the machining cycle for CYCL CALL.
var COMPAT_DATA_CYCLES = {9:'DWELL TIME', 11:'SCALING', 13:'ORIENTATION', 19:'WORKING PLANE', 26:'AXIS-SPECIFIC SCALING',
  32:'TOLERANCE', 239:'ASCERTAIN THE LOAD', 271:'OCM CONTOUR DATA', 285:'DEFINE GEAR',
  1271:'OCM RECTANGLE', 1272:'OCM CIRCLE', 1273:'OCM SLOT / RIDGE', 1274:'OCM CIRCULAR SLOT', 1278:'OCM POLYGON',
  1281:'OCM RECTANGLE BOUNDARY', 1282:'OCM CIRCLE BOUNDARY', 800:'ADJUST XZ SYSTEM', 801:'RESET ROTARY COORDINATE SYSTEM'};
// Machining cycles without a simulation: CYCL CALL, M99 and M89 then run nothing.
var COMPAT_SKIPPED_CYCLES = (function(){
  var out = {};
  ('1 2 3 4 5 6 12 15 16 17 18 27 28 29 30 39 202 204 210 211 212 213 214 215 224 225 230 231 238 241 254 258 262 263 264 265 267 ' +
   '272 273 274 275 276 277 286 287 291 292 1000 1001 1002 1010 1015 1016 1017 1018 1021 1025').split(' ')
    .forEach(function(n){ out[n] = true; });
  return out;
})();

// Called by the validator and the parser for a CYCL DEF they do not know.
function skippedCycle(number){
  return !!COMPAT_SKIPPED_CYCLES[number] || (number >= 810 && number <= 899);
}
function skippedCycleMessage(number){
  return 'CYCL DEF ' + number + ' is not simulated \u2014 its calls machine nothing (supported: ' + SUPPORTED_CYCLES + ')';
}

// QL and QR parameters live in number ranges of their own beside Q0 to Q1999.
var COMPAT_QL_BASE = 9100000, COMPAT_QR_BASE = 9200000;
function qParameterName(number){
  var n = Number(number);
  if(n >= COMPAT_QR_BASE) return 'QR' + (n - COMPAT_QR_BASE);
  if(n >= COMPAT_QL_BASE) return 'QL' + (n - COMPAT_QL_BASE);
  return 'Q' + n;
}

// A tool is called by its name as it stands in the tool table: capitals, no spaces.
function compatToolName(name){
  return String(name || '').trim().replace(/(\d),(?=\d)/g, '$1.').replace(/\s+/g, '_').toUpperCase();
}
function compatToolByName(name){
  var wanted = compatToolName(name);
  if(typeof toolLibrary === 'undefined' || !toolLibrary) return null;
  for(var i = 0; i < toolLibrary.length; i++)
    if(toolLibrary[i] && compatToolName(toolLibrary[i].NAME) === wanted) return toolLibrary[i];
  return null;
}

// The NC part of a row, and its comment. A semicolon inside "..." is text.
function compatSplitRow(text){
  var quoted = false;
  for(var i = 0; i < text.length; i++){
    var ch = text.charAt(i);
    if(ch === '"') quoted = !quoted;
    else if(ch === ';' && !quoted) return {code: text.slice(0, i), comment: text.slice(i)};
  }
  return {code: text, comment: ''};
}

// Blocks that may be continued with "~" (cycles, probes, PLANE and FUNCTION read their rows themselves).
// A paraxial positioning block has no L: "Z+50 R0 FMAX M3".
var AXIS_BLOCK = /^I?[XYZ][+-]?(?:\d+(?:\.\d*)?|Q[LR]?\d+)(?: I?[XYZ][+-]?(?:\d+(?:\.\d*)?|Q[LR]?\d+))*(?: (?:R0|RL|RR|FMAX|FAUTO|F\+?(?:\d+(?:\.\d*)?|Q[LR]?\d+)|M\d+))*$/;
var CONTINUED_BLOCK = /^\/? ?(?:LN?|C|CC|CR|CT|LP|CP|APPR|DEP|RND|CHF|TOOL (?:CALL|DEF)|BLK FORM|CYCL CALL|CALL LBL|FN \d+ ?:|M\d+|F(?:LT?|CT?|POL))(?=\s|\d|:|$)/;
var BLOCK_START = /^(?:\/|\*|BEGIN PGM|END PGM|LN?|C|CC|CR|CT|LP|CP|APPR|DEP|RND|CHF|TOOL|BLK|CYCL|CALL|LBL|FN|FUNCTION|PLANE|TCH|TRANS|STOP|Q[LRS]?\d+ ?=)(?=\s|\d|:|$)|^Q[LRS]?\d+ ?=/;

function adaptProgram(source){
  var lines = String(source).split('\n'), notes = [], cylinder = null;
  var result = {code: source, notes: notes, cylinder: null, labelNumbers: {}, unknownValues: false, lostContourLine: -1};
  var rows = lines.map(function(line){
    var split = compatSplitRow(line);
    return {code: split.code, comment: split.comment, u: normalizeNcBlockWhitespace(split.code.toUpperCase())};
  });

  function note(line, msg, runs){ notes.push({line: line, sev: 'warn', msg: msg, ignored: !runs}); }
  function empty(line){ rows[line].code = ''; rows[line].u = ''; }
  function put(line, text){ rows[line].code = text; rows[line].u = normalizeNcBlockWhitespace(text.toUpperCase()); }
  // M functions of a skipped block still act (coolant, spindle, M30).
  function keepM(line){
    var codes = rows[line].u.match(/(?:^|\s)M\d+(?=\s|$)/g);
    if(codes) put(line, codes.slice(0, 4).join(' ').replace(/\s+/g, ' ').trim()); else empty(line);
  }
  // Empties the rows that continue a block: after "~", or Q rows below it.
  function emptyContinuation(line, qRows){
    var i = line, tilde = /~\s*$/.test(lines[line].replace(/;.*$/, '')) || /~\s*$/.test(lines[line]);
    var byTilde = tilde;
    while(i + 1 < rows.length){
      var next = rows[i + 1].u.replace(/\s*~$/, '');
      if(byTilde ? !tilde : !(qRows && /^Q[LRS]?\d+\s*=/.test(next))) break;
      i++;
      tilde = /~\s*$/.test(lines[i]);
      empty(i);
    }
    return i;
  }
  function joinContinuation(line){
    var row = rows[line];
    while(line + 1 < rows.length){
      var inCode = /~\s*$/.test(row.code), next = null, k = line + 1;
      if(!inCode && !/~\s*$/.test(row.comment)) return;
      while(k < rows.length && !rows[k].u) k++; // rows that were joined, and comments
      if(k < rows.length) next = rows[k];
      // A comment may end with "~" by chance: then the next row is a block of its own.
      if(!next || (!inCode && BLOCK_START.test(next.u)) || /^(?:END PGM|LBL)\b/.test(next.u)){
        if(inCode) put(line, row.code.replace(/\s*~\s*$/, ''));
        return;
      }
      var tail = next.comment;
      put(line, row.code.replace(/\s*~\s*$/, '').replace(/\s+$/, '') + ' ' + next.code.trim());
      row.comment = /~\s*$/.test(tail) ? ';~' : '';
      empty(k);
    }
  }
  function zeroValues(list){
    return list.length > 0 && list.every(function(v){ return /^[+-]?\d+(?:\.\d*)?$/.test(v) && parseFloat(v) === 0; });
  }

  // Label names get free label numbers (KT p. 262: names of up to 32 characters).
  var usedLabels = {}, labelNumbers = {}, nextLabel = 65535;
  rows.forEach(function(row){
    var re = /LBL\s*(\d+)/g, m;
    while((m = re.exec(row.u))) usedLabels[m[1]] = true;
  });
  function labelNumber(name){
    if(!Object.prototype.hasOwnProperty.call(labelNumbers, name)){
      while(usedLabels[nextLabel]) nextLabel--;
      labelNumbers[name] = nextLabel--;
    }
    return labelNumbers[name];
  }

  // Height for the retracts whose end only the machine knows (M91, M92, M140 MB MAX).
  var top = 0, shifts = 0;
  rows.forEach(function(row){
    var z = row.u.match(/^BLK FORM 0\.2 .*?\bZ([+-]?\d+(?:\.\d+)?)/);
    if(z) top = parseFloat(z[1]);
    var shift = row.u.match(/^(?:CYCL DEF 7\.\d|TRANS DATUM AXIS)\b.*?\bI?Z([+-]?\d+(?:\.\d+)?)/);
    if(shift) shifts = Math.max(shifts, Math.abs(parseFloat(shift[1])));
  });

  var activeTool = 0; // of the last TOOL CALL with a number
  for(var i = 0; i < rows.length; i++){
    var row = rows[i];
    if(!row.u) continue;
    // Decimal comma of older controls and CAM systems: "C X120,871 Y284 DR-".
    if(/\d,\d/.test(row.u) && !/^(?:BEGIN|END) PGM\b/.test(row.u))
      put(i, row.code.split('"').map(function(part, k){ return k % 2 ? part : part.replace(/(\d),(?=\d)/g, '$1.'); }).join('"'));
    // Some CAM systems write whole numbers as "X-94." and "DL0.".
    if(/\d\.(?=\s|~|$)/.test(row.u) && !/^(?:BEGIN|END) PGM\b/.test(row.u))
      put(i, row.code.split('"').map(function(part, k){ return k % 2 ? part : part.replace(/(\d)\.(?=\s|~|$)/g, '$1'); }).join('"'));

    // "~" at the end of a row that is no cycle: the block goes on in the next row.
    if(CONTINUED_BLOCK.test(row.u)) joinContinuation(i);

    // Structure items are comments, "/" hides a block only while the skip function is on.
    if(/^\*/.test(row.u)){ empty(i); continue; }
    if(/^\//.test(row.u)){
      put(i, row.code.replace(/^(\s*)\/\s*/, '$1'));
      note(i, 'Hidden block "/" is executed, as with the block skip function switched off', true);
      if(!row.u) continue;
    }

    if(AXIS_BLOCK.test(row.u)){
      put(i, row.code.replace(/^\s*/, '$&L '));
      note(i, 'Block without a path function \u2014 read as the straight line L', true);
    }

    if(row.code.indexOf('"') >= 0){
      put(i, row.code.replace(/LBL\s*"([^"]*)"/gi, function(m, name){ return 'LBL ' + labelNumber(name); }));
    }
    if(/\bQ[LR]\d/.test(row.u))
      put(i, row.code.replace(/(^|[^A-Z0-9_"])([+-]?)Q([LR])(\d+)/gi, function(m, before, sign, kind, n){
        return before + sign + 'Q' + ((kind.toUpperCase() === 'L' ? COMPAT_QL_BASE : COMPAT_QR_BASE) + parseInt(n, 10));
      }).replace(/([XYZABCUVWRF])Q([LR])(\d+)/gi, function(m, word, kind, n){
        return word + 'Q' + ((kind.toUpperCase() === 'L' ? COMPAT_QL_BASE : COMPAT_QR_BASE) + parseInt(n, 10));
      }));

    var u = row.u, m;

    // ── program calls, tables, functions without a tool movement ──
    if((m = u.match(/^(CALL PGM|CALL SELECTED \w+|SEL \w+)\b/))){
      note(i, m[1] + ' is skipped \u2014 the simulator has only this program');
      if(/^CALL/.test(m[1])) result.unknownValues = true;
      emptyContinuation(i); keepM(i);
    } else if(/^TCH PROBE\b/.test(u)){
      m = u.match(/^TCH PROBE (\d+)/);
      note(i, 'TCH PROBE' + (m ? ' ' + m[1] : '') + ' is skipped \u2014 nothing is measured');
      result.unknownValues = true;
      emptyContinuation(i, !!m && +m[1] >= 400); empty(i);
    } else if((m = u.match(/^(PATTERN DEF|CONTOUR DEF|GLOBAL DEF)\b/))){
      note(i, m[1] + ' is not simulated \u2014 the machining that uses it is missing');
      emptyContinuation(i, m[1] === 'GLOBAL DEF'); empty(i);
    } else if(/^CYCL CALL PAT\b/.test(u)){
      note(i, 'CYCL CALL PAT is not simulated \u2014 the machining at the pattern points is missing');
      keepM(i);
    } else if(/^STOP\b/.test(u)){
      note(i, 'STOP does not interrupt the simulation');
      keepM(i);
    } else if((m = u.match(/^FUNCTION\b(.*)$/))){
      note(i, 'FUNCTION' + m[1].replace(/\s*~$/, '') + ' is not simulated');
      emptyContinuation(i); empty(i);
    } else if((m = u.match(/^(DECLARE|OPEN|TABDATA|POLARKIN|MONITORING|SECTION MONITORING)\b/)) || (m = u.match(/^(QS\d+)\s*=/))){
      if(/^QS(?:13|18|438)$/.test(m[1])){ row.keep = true; } // tool name inside Cycles 21, 22, 24 and 25
      if(!row.keep){ note(i, m[1] + ' is skipped \u2014 it has no effect in the simulator'); empty(i); }

    // ── FN functions (KT pp. 283-330) ──
    } else if((m = u.match(/^FN\s*(\d+)\s*:\s*(.*)$/))){
      var fn = parseInt(m[1], 10), target = m[2].match(/^(?:SYSREAD )?(Q\d+)\s*(?:=|SET UNDEFINED)/);
      // FN 0 keeps it apart from the parameters of a cycle definition above.
      if(fn === 5 || fn === 6 || fn === 7 || fn === 8 || fn === 13) put(i, 'FN 0: ' + m[2]);
      else if(/SET UNDEFINED/.test(m[2])){ empty(i); result.unknownValues = true; }
      else if(fn > 13){
        if(fn === 18 && target){
          put(i, 'FN 0: ' + target[1] + ' = +0');
          note(i, 'FN 18: the simulator has no system data \u2014 ' + target[1] + ' is 0');
        } else {
          note(i, 'FN ' + fn + ' is skipped \u2014 it has no effect in the simulator');
          empty(i);
        }
        result.unknownValues = true;
      }

    // ── working plane ──
    } else if(/^PLANE\b/.test(u)){
      if(/^PLANE RESET\b/.test(u)) note(i, 'PLANE RESET is skipped \u2014 the working plane is never tilted');
      else {
        var angles = [], angleRe = /\b(?:SP[ABC]|PROPR|PROMIN|ROT|EULPR|EULNU|EULROT|[ABC])([+-]?(?:\d+(?:\.\d*)?|Q\d+))(?=\s|$)/g, a;
        while((a = angleRe.exec(u))) angles.push(a[1]);
        if(/^PLANE (?:SPATIAL|AXIAL|RELATIVE?|PROJECTED|EULER)\b/.test(u) && zeroValues(angles))
          note(i, 'PLANE without a tilt angle is skipped');
        else note(i, u.split(' ').slice(0, 2).join(' ') + ': the tilted working plane is not simulated');
      }
      emptyContinuation(i); empty(i);
    } else if(/^TRANS DATUM TABLE\b/.test(u)){
      note(i, 'TRANS DATUM TABLE: datum tables are not simulated \u2014 the datum is not shifted');
      empty(i);

    // ── cycles ──
    } else if((m = u.match(/^CYCL DEF (\d+)(?:\.(\d+))?/))){
      var cycle = parseInt(m[1], 10);
      if(cycle === 7 && /#/.test(u)){
        note(i, 'CYCL DEF 7: datum tables (#) are not simulated \u2014 the datum is not shifted');
        put(i, 'CYCL DEF 7.' + (m[2] || '1') + ' X+0 Y+0 Z+0');
      } else if(COMPAT_DATA_CYCLES[cycle] || skippedCycle(cycle)){
        var last = i, values = [], first = u;
        while(last + 1 < rows.length && new RegExp('^CYCL DEF ' + cycle + '\\.[1-9]').test(rows[last + 1].u)){
          last++;
          var valueRe = /(?:^|\s)I?(?:[XYZABC]|SCL)\s*([+-]?(?:\d+(?:\.\d*)?|Q\d+))(?=\s|$)/g, v;
          var subRow = rows[last].u.replace(/^CYCL DEF [\d.]+/, '');
          while((v = valueRe.exec(subRow))) values.push(v[1]);
          empty(last);
        }
        if(last === i) last = emptyContinuation(i, cycle >= 200);
        if(COMPAT_DATA_CYCLES[cycle]){
          var name = 'CYCL DEF ' + cycle + ' ' + COMPAT_DATA_CYCLES[cycle];
          if(cycle === 19 && values.length && !zeroValues(values)) note(i, name + ': the tilted working plane is not simulated');
          else if((cycle === 11 || cycle === 26) && values.some(function(v){ return parseFloat(v) !== 1; }))
            note(i, name + ': the scaling is not simulated');
          else note(i, name + ' is skipped \u2014 it does not change the simulated path');
          empty(i);
        } else { note(i, skippedCycleMessage(cycle)); put(i, first.replace(/\s*~$/, '')); }
      } else if(typeof CYCLE_Q_PARAMS !== 'undefined' && CYCLE_Q_PARAMS[cycle]) adaptCycleRows(i, CYCLE_Q_PARAMS[cycle]);

    // ── blank ──
    } else if((m = u.match(/^BLK FORM CYLINDER Z ([RD])\+?(\d+(?:\.\d+)?) L\+?(\d+(?:\.\d+)?)(?: DIST([+-]?\d+(?:\.\d+)?))?(?: (?:RI|DI)\+?(\d+(?:\.\d+)?))?$/))){
      // KT p. 96: DIST is the distance of the upper edge from the datum.
      var radius = parseFloat(m[2]) / (m[1] === 'D' ? 2 : 1), length = parseFloat(m[3]);
      if(radius > 0 && length > 0){
        top = m[4] ? parseFloat(m[4]) : 0;
        cylinder = {cx: 0, cy: 0, r: radius, zMin: top - length, zMax: top};
        if(parseFloat(m[5]) > 0) note(i, 'BLK FORM CYLINDER: the inner bore is not simulated, the blank is solid');
        empty(i);
      }
    } else if((m = u.match(/^BLK FORM (ROTATION(?= Z\b)|CYLINDER [XY](?=\s|$)|FILE)\b/))){
      note(i, 'BLK FORM ' + m[1] + ' is not simulated \u2014 only the tool path is shown');
      emptyContinuation(i); empty(i);

    // ── tools ──
    } else if(/^TOOL CALL\b/.test(u)){ adaptToolCall(i);
    } else if(/^TOOL DEF\b/.test(u)){
      m = row.code.match(/TOOL\s+DEF\s+(?:"([^"]*)"|(\d+))/i);
      var defTool = m && (m[1] !== undefined ? (compatToolByName(m[1]) || {}).T : m[2]);
      if(m && m[1] === undefined && /^TOOL DEF \d+$/.test(u)) continue;
      if(m && /\sL[+-]?\d/.test(u)) note(i, 'TOOL DEF: the simulator takes L and R from the Tool Table', true);
      if(defTool) put(i, 'TOOL DEF ' + defTool); else if(m || /^TOOL DEF QS\d/.test(u)) empty(i);

    // ── FK contours and 3D blocks ──
    } else if((m = u.match(/^(FLT|FL|FCT|FC|FPOL|FSELECT)\b/)) || (m = u.match(/^(FLT|FL|FCT|FC|FPOL|FSELECT)\s?\d*$/))){
      note(i, m[1] + ': the free contour programming FK is not simulated \u2014 this part of the contour is missing');
      if(result.lostContourLine < 0) result.lostContourLine = i;
      keepM(i);
    } else if(/^LN\b/.test(u)){ adaptLn(i);
    } else if(/^L(?:\s|$)/.test(u)){ adaptLine(i);
    }
  }

  // The Q rows below a CYCL DEF. A definition with "~" ends with the row that has
  // none; an older one ends with its last parameter. The Q rows behind it assign
  // program variables and get FN 0, which the validator and the parser do not
  // take for a parameter. Some CAM systems write MAX instead of FMAX.
  function adaptCycleRows(line, spec){
    var seen = {}, number = /^Q([LRS]?\d+)\s*(?:=|\s)/, k;
    // The "~" stands behind the comment, or behind the value without one.
    function goesOn(at){ return /~\s*$/.test(rows[at].comment || rows[at].code) || /~$/.test(rows[at].u); }
    function clean(at){
      var text = rows[at].code.replace(/\s*~\s*$/, '').replace(/(Q\d+\s*=\s*)MAX(?=\s|$)/gi, '$1FMAX');
      if(text !== rows[at].code) put(at, text);
    }
    function see(q){ if(spec.allowed[q]) seen[q] = true; }
    // A parameter of the cycle that this definition does not have yet.
    function open(at){ var q = rows[at].u.match(number); return !!q && !!spec.allowed['Q' + q[1]] && !seen['Q' + q[1]]; }
    var joined = goesOn(line), byTilde = joined, ended = false;
    function allRequiredSeen(){ return !spec.required.some(function(q){ return !seen[q]; }); }
    function standaloneAfterComplete(at){
      if(!allRequiredSeen()) return false;
      if(/^\s*\d+\s+Q/i.test(rows[at].code)) return true;
      return at > line + 1 && /^\s+Q/i.test(rows[at - 1].code) && !/^\s*\d+\s+/.test(rows[at - 1].code) && /^Q[LR]?\d+\s+=\s+/i.test(rows[at].code);
    }
    (rows[line].u.match(/Q\d+(?=\s*=)/g) || []).forEach(see);
    clean(line);
    for(k = line + 1; k < rows.length && number.test(rows[k].u); k++){
      if(/^QS/.test(rows[k].u)){ joined = goesOn(k); continue; } // tool name, see below
      if(!ended && !joined){
        if(byTilde) ended = !open(k) || allRequiredSeen();
        else if(standaloneAfterComplete(k)) ended = true;
        else for(var n = k, more = false; !more; n++){
          if(n >= rows.length || !number.test(rows[n].u)){ ended = true; break; }
          more = open(n);
        }
      }
      joined = goesOn(k);
      var assigned = ended && rows[k].u.match(/^Q([LR]?\d+)\s*=/);
      if(assigned && +assigned[1] >= 200 && +assigned[1] < 1200) // the numbers of the cycles: probably a slip
        note(k, 'Q' + assigned[1] + (seen['Q' + assigned[1]] ? ' is given again' : spec.allowed['Q' + assigned[1]] ? ' follows a row without "~"' : ' is no parameter of this cycle') +
          ' \u2014 read as an assignment behind the ' + rows[line].u.match(/^CYCL DEF \d+/)[0] + ' definition', true);
      if(assigned) put(k, 'FN 0: ' + rows[k].code.replace(/\s*~\s*$/, '').trim());
      else { see(rows[k].u.match(/^Q\d+/)); clean(k); }
    }
  }

  function adaptToolCall(line){
    var row = rows[line], named = row.code.match(/TOOL\s+CALL\s+"([^"]*)"/i);
    if(named){
      var tool = compatToolByName(named[1]);
      if(!tool){
        notes.push({line: line, sev: 'err', msg: 'Tool "' + named[1] + '" is missing from the Tool Table'});
        empty(line);
        return;
      }
      put(line, row.code.replace(named[0], 'TOOL CALL ' + tool.T));
    }
    var u = row.u;
    // Only the tool axis (KT p. 128): tool, speed and feed stay as they are.
    if(/^TOOL CALL Z$/.test(u)){ empty(line); return; }
    if(/^TOOL CALL 0(?:\s|$)/.test(u)){
      note(line, 'TOOL CALL 0 is skipped \u2014 the simulator does not empty the spindle');
      empty(line);
      return;
    }
    var step = u.match(/^TOOL CALL (\d+)\s?\.(\d+)/);
    if(step){
      note(line, 'TOOL CALL ' + step[1] + '.' + step[2] + ': the simulator has no stepped tools \u2014 T' + step[1] + ' is used');
      u = u.replace(step[0], 'TOOL CALL ' + step[1]);
    }
    var dr2 = u.match(/\sDR2\s*([+-]?(?:\d+(?:\.\d*)?|Q\d+))/);
    if(dr2){
      if(!zeroValues([dr2[1]])) note(line, 'DR2 in TOOL CALL is not simulated');
      u = u.replace(dr2[0], '');
    }
    // Cutting speed instead of a speed (KT p. 126): S = 1000 * vc / (pi * D).
    // Without a tool number it changes the speed of the active tool.
    var number = u.match(/^TOOL CALL (\d+)/), vc = u.match(/\sS?\s*\(?\s*VC\s*=?\s*(\d+(?:\.\d+)?)\s*\)?/);
    if(number) activeTool = parseInt(number[1], 10);
    if(vc){
      var known = activeTool && typeof getToolByNum === 'function' ? getToolByNum(activeTool) : null;
      var speed = known && known.R > 0.01 ? Math.round(1000 * parseFloat(vc[1]) / (Math.PI * 2 * known.R)) : 0;
      u = u.replace(vc[0], speed ? ' S' + speed : '');
      if(!speed) note(line, 'S(VC=' + vc[1] + '): the spindle speed is unknown \u2014 ' +
        (activeTool ? 'T' + activeTool + ' has no radius in the Tool Table' : 'no tool is active'), true);
      if(/^TOOL CALL(?: Z)?$/.test(u)){ empty(line); return; }
    }
    if(u !== row.u) put(line, u);
  }

  // Rotary axes leave the block; the linear axes stay.
  function dropRotary(line, u){
    var values = [], inM = false, out = u.split(' ').filter(function(token, index){
      inM = inM || /^M\d+$/.test(token); // the words behind M118 or M138 belong to it
      var axis = index && !inM ? token.match(/^(I?)[ABCUVW]([+-]?(?:\d+(?:\.\d*)?|\.\d+|Q\d+))$/) : null;
      if(!axis) return true;
      values.push(axis[2]);
      return false;
    });
    if(!values.length) return u;
    if(zeroValues(values)) note(line, 'Rotary axes at 0 are ignored');
    else note(line, 'Rotary axes A/B/C are not simulated \u2014 only X, Y and Z of this block are moved');
    return out.join(' ');
  }

  // LN (KT p. 463): X Y Z is the path of the tool center point, NX NY NZ the
  // surface normal for the 3D compensation and TX TY TZ the tool direction.
  function adaptLn(line){
    var tilted = false, u = rows[line].u.split(' ').filter(function(token){
      var t = token.match(/^T([XYZ])([+-]?\d+(?:\.\d*)?)$/);
      if(t && Math.abs(parseFloat(t[2]) - (t[1] === 'Z' ? 1 : 0)) > 1e-6) tilted = true;
      return !/^[NT][XYZ][+-]?\d/.test(token);
    }).join(' ').replace(/^LN\b/, 'L');
    note(line, tilted ? 'LN: the tool direction TX, TY, TZ is not simulated' : 'LN is simulated as L, without 3D tool compensation');
    put(line, dropRotary(line, u));
  }

  function adaptLine(line){
    var row = rows[line], u = dropRotary(line, row.u), safe = top + shifts + 100;
    var machine = u.match(/\sM(91|92)(?=\s|$)/), back = u.match(/\sM140 MB (MAX|[+-]?\d+(?:\.\d+)?)/);
    if(machine){
      var z = /\sI?Z[+-]?[\dQ]/.test(u.slice(0, u.search(/\sM\d/)));
      var head = u.search(/\sM\d+(?=\s|$)/);
      u = u.slice(0, head).split(' ').filter(function(token, index){ return !index || !/^I?[XYZ][+-]?(?:[\d.]|Q\d)/.test(token); }).join(' ') + u.slice(head);
      if(z) u = u.replace(/^L/, 'L Z' + (safe < 0 ? '' : '+') + qNumberText(safe));
      note(line, 'M' + machine[1] + ': the simulator does not know the machine datum \u2014 ' +
        (z ? 'the tool retracts above the workpiece' : 'the tool does not move'));
    } else if(back && !/\sI?Z[+-]?[\dQ]/.test(u.slice(0, back.index))){
      var plain = u.slice(0, back.index), distance = back[1] === 'MAX' ? null : Math.abs(parseFloat(back[1]));
      var lift = distance === null ? ' Z' + (safe < 0 ? '' : '+') + qNumberText(safe) : (distance ? ' IZ+' + qNumberText(distance) : '');
      var moves = /\sI?[XY][+-]?[\dQ]/.test(plain);
      if(!moves && !/\sF/.test(plain)) lift += ' FMAX';
      u = plain.replace(/^L/, 'L' + (moves ? '' : lift)) + (moves ? lift : '') + u.slice(back.index);
    }
    if(u !== row.u) put(line, u);
  }

  result.cylinder = cylinder;
  result.labelNumbers = labelNumbers;
  result.code = rows.map(function(r, k){ return r.code === compatSplitRow(lines[k]).code ? lines[k] : r.code + r.comment; }).join('\n');
  return result;
}

// Errors that only follow from a skipped block must not stop the run: values that
// a called program or a probe would have set, and the geometry behind an FK contour.
// Messages show the names of the program, not the numbers used inside.
function softenCompatProblems(list, compat){
  var names = {};
  Object.keys(compat.labelNumbers).forEach(function(name){ names[compat.labelNumbers[name]] = name; });
  list.forEach(function(p){
    p.msg = p.msg.replace(/LBL (\d+)/g, function(m, n){ return names[n] === undefined ? m : 'LBL "' + names[n] + '"'; })
      .replace(/\bQ(9[12]\d{5})\b/g, function(m, n){ return qParameterName(n); });
  });
  var tableLines = {};
  compat.notes.forEach(function(n){ if(/datum tables/.test(n.msg)) tableLines[n.line] = true; });
  list = list.filter(function(p){ return !(tableLines[p.line] && /one axis per sub-block/.test(p.msg)); });
  if(!compat.unknownValues && compat.lostContourLine < 0) return list;
  return list.map(function(p){
    if(p.sev !== 'err') return p;
    var value = compat.unknownValues && /has no value|token "I?[A-Z]+[+-]?Q\d+"/.test(p.msg);
    var geometry = compat.lostContourLine >= 0 && p.line >= compat.lostContourLine &&
      /Radius comp|compensat|circle|Circle|arc|APPR|DEP|RND|CHF|CT |tangent|end point|preceding/.test(p.msg);
    return value || geometry ? {line: p.line, sev: 'warn', msg: p.msg} : p;
  });
}

// Feed per revolution FU and per tooth FZ (KT p. 126) as F in mm/min. A TOOL CALL
// brings the speed and the tool of its own row.
function resolveFeedUnits(u, speed, toolNum){
  if(!/\sF[UZ]\s*\+?\d/.test(u)) return u;
  if(u.indexOf('TOOL CALL') === 0){
    var s = u.match(/\sS(\d+)/), t = u.match(/^TOOL CALL (\d+)/);
    if(s) speed = parseInt(s[1], 10);
    if(t) toolNum = parseInt(t[1], 10);
  }
  var tool = typeof getToolByNum === 'function' ? getToolByNum(toolNum) : null;
  return u.replace(/\sF([UZ])\s*\+?(\d+(?:\.\d+)?)(?=\s|$)/g, function(m, unit, value){
    var teeth = unit === 'Z' ? Math.max(1, (tool && tool.CUT) || 1) : 1, feed = parseFloat(value) * teeth * speed;
    return feed > 0 ? ' F' + qNumberText(Math.round(feed * 1000) / 1000) : '';
  });
}

// UTF-8, UTF-16 with a BOM, or the Windows code page of older controls and PCs.
function decodeProgramBytes(buffer){
  var bytes = new Uint8Array(buffer);
  if(bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes);
  if(bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes);
  try{ return new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
  catch(e){ return new TextDecoder('windows-1252').decode(bytes); }
}

// ---------- tools of an imported program ----------

// Diameter, corner radius and type from a tool name or a comment such as
// "END_MILL_D10_R0.5", "T5 D=10. CR=0. - flat end mill" or "Bohrer 8,5".
function guessToolGeometry(text){
  var t = ' ' + String(text || '').toUpperCase().replace(/(\d),(\d)/g, '$1.$2').replace(/[_"()]/g, ' ') + ' ';
  var NUM = '\\s*[=:]?\\s*(\\d+(?:\\.\\d+)?)', out = {diameter: null, corner: 0, type: null, angle: 0, pitch: 0}, m;
  function first(patterns){
    for(var i = 0; i < patterns.length; i++){ var hit = t.match(new RegExp(patterns[i])); if(hit) return parseFloat(hit[1]); }
    return null;
  }
  if(/TAP\b|TAPPING|GEWINDE|GEWBO|ZAVITN/.test(t)) out.type = 'TAP';
  else if(/SPOT|CENTER|CENTRE|ANBOHR|ZENTRIER|NAVRTAV|CHAMF|FASE|FASEN|SENKER|COUNTERSINK|CSINK|ZAHLB|ENTGRAT|DEBUR/.test(t)) out.type = 'COUNTERSINK';
  else if(/DRILL|BOHRER|BOHR|VRTAK|REAM|REIBAHLE|VYSTRUZ/.test(t)) out.type = 'DRILL';
  else if(/MILL|FR[AE\u00C4]|FR\u00C9Z|FREZ|KUGEL|BALL|TORUS|GUL/.test(t)) out.type = 'MILL';
  if((m = t.match(/\sM(\d+(?:\.\d+)?)(?:\s*X\s*(\d+(?:\.\d+)?))?\s/)) && (out.type === 'TAP' || m[2])){
    var coarse = {1:0.25, 2:0.4, 2.5:0.45, 3:0.5, 4:0.7, 5:0.8, 6:1, 8:1.25, 10:1.5, 12:1.75, 14:2, 16:2, 20:2.5, 24:3, 30:3.5};
    out.type = 'TAP'; out.diameter = parseFloat(m[1]); out.pitch = m[2] ? parseFloat(m[2]) : coarse[m[1]] || 0;
  }
  if(out.diameter === null)
    out.diameter = first(['(?:\\u00D8|\\u2300|DURCHMESSER|DIAMETER|PRIEMER|\\bDIA\\b|\\bDM\\b)' + NUM, '\\sD' + NUM, '[A-Z]D(\\d+(?:\\.\\d+)?)',
      '\\s(\\d+(?:\\.\\d+)?)\\s*MM\\b', '(?:BOHRER|DRILL|VRTAK|FR\\u00C4SER|FRAESER|FREZA|FR\\u00C9ZA|MILL|REIBAHLE|TAP)\\s*(\\d+(?:\\.\\d+)?)\\s']);
  var corner = first(['\\sCR' + NUM, '\\sR2' + '\\s*[=:]\\s*(\\d+(?:\\.\\d+)?)', '\\sR(\\d+(?:\\.\\d+)?)\\s']);
  if(/BALL|KUGEL|GUL/.test(t)){
    if(out.diameter === null && corner) out.diameter = corner * 2;
    out.corner = out.diameter ? out.diameter / 2 : 0;
  } else if(corner && out.diameter && corner <= out.diameter / 2) out.corner = corner;
  var angle = first(['(\\d{2,3})\\s*(?:\\u00B0|DEG|GRAD)', '\\sTA' + NUM]);
  if(angle >= 10 && angle <= 170) out.angle = angle;
  if(!(out.diameter > 0 && out.diameter <= 200)) out.diameter = null;
  return out;
}

// Tools (as "T5" or by name) that run a pocket cycle with helical or reciprocating
// plunging Q366 = 1 or 2: it needs the angle ANGLE of the tool table.
function obliquePlungeCalls(lines){
  var out = {}, tool = '', oblique = false;
  lines.forEach(function(line){
    var code = compatSplitRow(line).code.toUpperCase(), m;
    if((m = code.match(/^\s*\/?\s*TOOL\s+CALL\s+(?:"([^"]*)"|(\d+))/))) tool = m[2] !== undefined ? 'T' + parseInt(m[2], 10) : compatToolName(m[1]);
    else if((m = code.match(/^\s*CYCL\s+DEF\s+(\d+)/)) && !/^(?:7|8|10|220|221|247)$/.test(m[1])) oblique = false;
    if((m = code.match(/\bQ366\s*=\s*\+?(\d)/))){ oblique = m[1] === '1' || m[1] === '2'; if(oblique && tool) out[tool] = true; }
    if(oblique && tool && /\bCYCL\s+CALL\b|\bM(?:89|99)\b/.test(code)) out[tool] = true;
  });
  return out;
}

// Tools that the program calls and the table does not have, in program order:
// {number|null, name, line, guess}. Reads the text only (NOTES rule 16).
function missingProgramTools(code, library){
  var lines = String(code).split('\n').map(function(l){ return l.replace(/^[ \t]*\d+[ \t]+(?=[A-Za-z;*\/])/, ''); });
  var out = [], seen = {}, plunging = obliquePlungeCalls(lines);
  function known(number, name){
    return library.some(function(t){ return number !== null ? t.T === number : compatToolName(t.NAME) === compatToolName(name); });
  }
  lines.forEach(function(line, at){
    var m = line.match(/^\s*\/?\s*TOOL\s+CALL\s+(?:"([^"]*)"|(\d+))/i);
    if(!m) return;
    var name = m[1] !== undefined ? m[1] : '', number = m[1] !== undefined ? null : parseInt(m[2], 10);
    var key = number !== null ? 'T' + number : compatToolName(name);
    if(number === 0 || !key || seen[key] || known(number, name)) return;
    seen[key] = true;
    // The name first, then comments that belong to the call, then a tool list.
    // A comment with the number of another tool ("; T15 D=12") describes that one.
    var texts = [name, compatSplitRow(line).comment], k;
    var add = function(text){
      var other = text.toUpperCase().match(/\bT\s*0*(\d+)(?![\d.])/);
      if(!other || (number !== null ? +other[1] === number : compatToolName(text).indexOf(key) >= 0)) texts.push(text);
    };
    for(k = at - 1; k >= 0 && k >= at - 4 && /^\s*(?:[;*].*)?$/.test(lines[k]); k--) add(lines[k]);
    for(k = at + 1; k < lines.length && k <= at + 2 && /^\s*[;*]/.test(lines[k]); k++) add(lines[k]);
    if(number !== null) lines.forEach(function(other){
      if(new RegExp('^\\s*[;*].*\\bT\\s*0*' + number + '(?!\\d)', 'i').test(other)) texts.push(other.replace(new RegExp('\\bT\\s*0*' + number + '(?!\\d)', 'i'), ' '));
    });
    var guess = {diameter: null, corner: 0, type: null, angle: 0, pitch: 0};
    texts.forEach(function(text){
      if(!text) return;
      var g = guessToolGeometry(text);
      if(guess.diameter === null && g.diameter !== null){ guess.diameter = g.diameter; guess.corner = g.corner; guess.pitch = g.pitch; }
      if(!guess.type) guess.type = g.type;
      if(!guess.angle) guess.angle = g.angle;
    });
    var label = name || (texts[1] || texts[2] || '').replace(/^[\s;*-]+/, '');
    guess.plunge = !!plunging[key];
    out.push({number: number, name: name, label: label.trim(), line: at, guess: guess});
  });
  return out;
}

// A complete tool table entry. type is MILL, DRILL, COUNTERSINK or TAP. A spot
// drill or chamfer mill becomes a 90 degree DRILL: like T9 it keeps its real
// radius, which a table COUNTERSINK (R at the tip) does not have.
// plunge: a mill that the program lets plunge obliquely gets 5 degrees.
function compatToolEntry(number, name, type, diameter, corner, angle, pitch, plunge){
  var r = diameter / 2, tap = type === 'TAP';
  // Long cutting edge: nobody measured it, so it must not cause shank warnings.
  var length = Math.min(300, Math.max(100, Math.ceil(diameter * 6)));
  return normalizeImportedTool({T: number, TYPE: type === 'MILL' ? 'MILL' : 'DRILL', NAME: compatToolName(name).slice(0, 32) || 'TOOL_' + number,
    L: length, R: r, R2: type === 'MILL' ? Math.min(corner || 0, r) : 0, CUT: 2, RCUTS: tap ? 0 : 2, LCUTS: Math.floor(length * 0.7),
    ANGLE: type === 'MILL' && plunge ? 5 : 0, T_ANGLE: type === 'MILL' || tap ? 0 : (angle || (type === 'COUNTERSINK' ? 90 : 118)), PITCH: pitch || 0,
    DOC: 'Added on import'});
}
