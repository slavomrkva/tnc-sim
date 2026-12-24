// parser-engine -- web implementation; Android port intentionally deferred until acceptance.

// FN 9..FN 12 (If-then jumps). TNC 640 Klartext Programming 10/2023, pp. 289-291.
// Returns null for any other block, {error:msg} for a faulty jump block, else
// the parsed condition. Operands are numbers or Q references with a sign.
var FN_JUMP_OPERATOR={9:'EQU',10:'NE',11:'GT',12:'LT'};
function parseFnJump(u){
  var head=u.match(/^FN\s*(9|1[0-2])\s*:\s*(.*)$/);
  if(!head) return null;
  var fn=parseInt(head[1],10), name='FN '+fn, rest=head[2].trim();
  var example=name+': IF +Q1 '+FN_JUMP_OPERATOR[fn]+' +Q2 GOTO LBL 1';
  var target=rest.match(/\s*GOTO\s*LBL\s*(.*)$/);
  if(!target) return {error:'Faulty block \u2014 expected: '+example};
  if(!/^(?:\d+|\+?Q\d+)$/.test(target[1]))
    return {error:/^(?:"|QS)/.test(target[1])?
      name+': label names and QS labels are not supported by the simulator \u2014 use a label number':
      'Faulty block \u2014 expected: '+example};
  // GOTO LBL Q5: the number of the label is known only during the run.
  var byQ=/Q/.test(target[1]), label=byQ?target[1].replace('+',''):parseInt(target[1],10);
  if(!byQ&&(label<1||label>65535)) return {error:name+': the jump label must be within 1..65535'};
  var cond=rest.slice(0,target.index);
  var defined=cond.match(/^IF\s*[+-]?Q(\d+)\s+IS\s+(UNDEFINED|DEFINED)$/);
  if(defined&&fn===9) return {fn:fn,label:String(label),a:'Q'+defined[1],op:defined[2]};
  var operand='([+-]?(?:Q\\d+|\\d+(?:\\.\\d*)?|\\.\\d+))';
  var compare=cond.match(new RegExp('^IF\\s*'+operand+'\\s*(EQU|NE|GT|LT)\\s*'+operand+'$'));
  if(!compare||compare[2]!==FN_JUMP_OPERATOR[fn]) return {error:'Faulty block \u2014 expected: '+example};
  return {fn:fn,label:String(label),a:compare[1],op:compare[2],b:compare[3]};
}

// Returns {jump:true|false}, or {error:msg} when an operand has no value.
function evaluateFnJump(jump,qVars){
  if(jump.op==='UNDEFINED'||jump.op==='DEFINED'){
    var value=qVars[parseInt(jump.a.slice(1),10)];
    var isDefined=value!==undefined&&!isNaN(value);
    return {jump:jump.op==='DEFINED'?isDefined:!isDefined};
  }
  var a=inspectQExpr(jump.a,qVars), b=inspectQExpr(jump.b,qVars);
  if(!a.ok||!b.ok) return {error:'FN '+jump.fn+': '+(a.ok?b.msg:a.msg)};
  return {jump:jump.op==='EQU'?a.value===b.value:jump.op==='NE'?a.value!==b.value:
    jump.op==='GT'?a.value>b.value:a.value<b.value};
}

// The number of the label and of the repeats may be Q parameters.
var CALL_LBL=/^CALL LBL\s+(\d+|\+?Q\d+)(?:\s+REP\s*([+-]?(?:Q?\d+)))?\s*$/;
var EXPANDED_BLOCK_LIMIT=200000;
// Cycles whose Q parameters stand in the rows below CYCL DEF.
var CYCLE_WITH_Q_ROWS=/^CYCL DEF (?:20|21|22|23|24|25|270|200|201|203|205|206|207|208|209|220|221|232|233|240|247|251|252|253|256|257)\b/;
var CYCLE_Q_ROW=/^Q\d+\s*(?:=|\s+(?:AUTO|FAUTO|FMAX))/i;
var SUPPORTED_CYCLES='7, 8, 10, 14, 20, 21, 22, 23, 24, 25, 200, 201, 203, 205, 206, 207, 208, 209, 220, 221, 232, 233, 240, 247, 251, 252, 253, 256, 257, 270';

// Runs the program flow (LBL, CALL LBL, FN 9..12) and returns the NC blocks in
// the order in which they execute. Each entry has the text, srcLine (the
// outermost CALL LBL line for a called block), originLine (the block itself)
// and cycleBreak when a removed flow block ends a CYCL DEF parameter list.
// Q values are tracked here only because a jump condition can depend on them.
function expandLblLines(lines, issues){
  var lineCount=lines.length, rows=[], li, k;
  var called={}, jumpTargets={}, labelLine={}, hasJumps=false, tracksQ=false, jumpsByQ=false, endLine=-1;

  // One report per line and message: a block in a loop fails on every pass.
  var reported={};
  function report(line,msg){
    if(!issues||reported[line+'|'+msg]) return;
    reported[line+'|'+msg]=true; issues.push({line:line,sev:'err',msg:msg});
  }

  for(li=0;li<lineCount;li++){
    var u=normalizeNcBlockWhitespace(lines[li].trim().replace(/;.*$/,'').trim().toUpperCase());
    var row={u:u,kind:'text'}, m;
    if(/^LBL\s+0(?:\s|$)/.test(u)) row.kind='lbl0';
    else if((m=u.match(/^LBL\s+(\d+)/))){ row.kind='lbl'; row.label=m[1]; labelLine[m[1]]=li; }
    else if(/^LBL\s/.test(u)) row.kind='skip';
    else if(/^CALL LBL/.test(u)){
      m=u.match(CALL_LBL);
      row.kind=m?'call':'skip';
      if(m){
        row.label=m[1].replace('+',''); row.hasRep=m[2]!==undefined; row.reps=m[2]||1; called[row.label]=true;
        if(/Q/.test(row.label)||/Q/.test(m[2]||'')) tracksQ=true;
      }
    } else {
      var jump=parseFnJump(u);
      if(jump){
        row.kind='skip';
        if(jump.error) report(li,jump.error);
        else { row.kind='jump'; row.jump=jump; jumpTargets[jump.label]=true; hasJumps=tracksQ=true; }
      } else if(/^END PGM\b/.test(u)) endLine=li;
    }
    rows.push(row);
  }

  // Static label ranges [start,end). LBL 0 closes the innermost open label; a
  // matching CALL LBL n REPk closes its program-section repeat. A label that
  // is only a jump address opens no range, so it never takes the LBL 0 of the
  // subprogram around it.
  var ranges={}, sectionByCall={}, open=[];
  rows.forEach(function(row){ if(row.kind==='jump'&&/Q/.test(row.jump.label)) jumpsByQ=true; });
  for(li=0;li<lineCount;li++){
    var r=rows[li];
    if(r.kind==='lbl0'){ if(open.length) open.pop().end=li; }
    else if(r.kind==='lbl'){
      if((jumpTargets[r.label]||jumpsByQ)&&!called[r.label]) continue;
      var opened={number:r.label,start:li+1,end:lineCount};
      open.push(opened); ranges[r.label]=opened;
    } else if(r.kind==='call'&&r.hasRep){
      for(k=open.length-1;k>=0;k--) if(open[k].number===r.label){
        open[k].end=li; sectionByCall[li]=open[k]; open.splice(k,1); break;
      }
    } else if(r.kind==='jump'&&!/Q/.test(r.jump.label)&&labelLine[r.jump.label]===undefined)
      report(li,'Label number not allocated \u2014 LBL '+r.jump.label+' missing');
  }

  var expandedLines=[], qVars={}, inCycle=false, cycleBreak=false;
  var stack=[], pc=0, executed=0, steps=0, lastJump=-1;
  var trackControlQ=tracksQ?controlQTracker(qVars,rows.map(function(row){ return row.u; })):null;

  function limitReached(line){
    if(lastJump<0){
      report(line,'Expanded label calls exceed the simulator limit of '+EXPANDED_BLOCK_LIMIT+' blocks \u2014 remaining calls ignored');
      return;
    }
    // A truncated endless loop must not look like a complete program.
    var msg='Program executes more than '+EXPANDED_BLOCK_LIMIT+' blocks \u2014 endless loop? Check the condition of the FN 9 to FN 12 jump';
    report(lastJump,msg);
    expandedLines=[];
    expandedLines.endlessLoop={line:lastJump,msg:msg};
  }

  // The parameters of a cycle are Q parameters too: the program can read them
  // after the definition.
  var cycleValues={};
  function cycleQValue(q){
    var result=q?inspectQExpr(q.expr,qVars):{ok:false};
    if(result.ok) cycleValues[q.number]=result.value;
  }
  function closeCycleQ(){
    inCycle=false;
    for(var n in cycleValues) qVars[n]=cycleValues[n];
    cycleValues={};
  }

  // The same assignment rules as in parseProgramBounded.
  function trackQ(row){
    if(row.q===undefined){
      var text=row.u.replace(/^FN\s*[0-4]\s*:/,'').trim(), assign=text.match(/^Q(\d+)\s*=\s*(.+)/);
      row.q=assign?{number:parseInt(assign[1],10),expr:assign[2].trim()}:null;
      row.cycleDef=CYCLE_WITH_Q_ROWS.test(text);
      row.inline=row.cycleDef?(text.match(/Q\d+\s*=\s*\S+/g)||[]).map(function(t){
        return {number:parseInt(t.slice(1),10),expr:t.replace(/^.*?=\s*/,'')}; }):[];
      row.qLine=text===row.u&&CYCLE_Q_ROW.test(text); // FN ends a cycle definition
      row.ends=/^(?:M\d|(?:L|C|CR|CT|LP|CP|DEP|CYCL CALL)\b)/.test(text)&&/\bM(?:2|30)\b/.test(text);
    }
    if(!row.qLine) closeCycleQ();
    if(/^TOOL CALL\b|(?:^|\s)M\d/.test(row.u)) trackControlQ(resolveQLine(resolveToolCallQ(row.u,qVars),qVars));
    if(row.cycleDef){ inCycle=true; row.inline.forEach(cycleQValue); }
    else if(inCycle) cycleQValue(row.q&&row.q.number!==339?row.q:null); // the preset number of Cycle 247 stays a program variable
    else if(row.q){
      var result=inspectQExpr(row.q.expr,qVars);
      qVars[row.q.number]=result.ok?result.value:NaN;
    }
  }

  // Whole number of an operand that may be a Q parameter, or null after a report.
  function wholeNumber(text,line,what){
    var sign=/^-/.test(text)?-1:1, q=String(text).match(/^[+-]?Q(\d+)$/), value=q?qVars[+q[1]]:parseFloat(text);
    if(!q) return value;
    if(value===undefined||!isFinite(value)) report(line,'Q'+q[1]+' has no value assigned'+controlQHint(+q[1])+' \u2014 '+what+' not executed');
    else if(Math.abs(value-Math.round(value))>1e-6) report(line,'Q'+q[1]+' = '+qNumberText(value)+' must be a whole number \u2014 '+what+' not executed');
    else return sign*Math.round(value);
    return null;
  }
  // The label of a jump or call: null when there is none.
  function targetLabel(label,line,what){
    if(!/Q/.test(label)) return label;
    var number=wholeNumber(label,line,what);
    if(number===null) return null;
    if(labelLine[number]!==undefined&&number>0) return String(number);
    report(line,'Label number not allocated \u2014 LBL '+number+' ('+label+') missing');
    return null;
  }
  // Rows of a label that only a Q parameter calls: up to the call (program section
  // repeat) or up to the next LBL 0.
  function bodyByQ(label,at,hasRep){
    var start=labelLine[label]+1, end=start;
    while(end<lineCount&&rows[end].kind!=='lbl0'&&!(hasRep&&end===at)) end++;
    return {number:label,start:start,end:end,section:hasRep&&end===at};
  }

  function jumpTo(target){
    while(stack.length){
      var frame=stack[stack.length-1];
      if(target>=frame.from-1&&target<frame.end) break;
      if(frame.section){ stack.pop(); continue; } // leaving a repeat ends it
      // The return address stays: the next LBL 0 after the target returns.
      frame.from=target+1; frame.end=lineCount; frame.toProgramEnd=true;
      for(var n=target+1;n<lineCount;n++) if(rows[n].kind==='lbl0'){ frame.end=n; frame.toProgramEnd=false; break; }
      break;
    }
    pc=target;
  }

  while(true){
    var top=stack.length?stack[stack.length-1]:null;
    if(++steps>EXPANDED_BLOCK_LIMIT*20){ limitReached(top?stack[0].callLine:Math.min(pc,lineCount-1)); break; }
    if(pc>=(top?top.end:lineCount)){
      if(!top||top.toProgramEnd) break;
      if(--top.reps>0){ pc=top.from=top.body.start; top.end=top.body.end; }
      else { pc=top.returnTo; stack.pop(); }
      continue;
    }
    var at=pc++, current=rows[at], outLine=stack.length?stack[0].callLine:at;
    if(current.kind!=='text'){ closeCycleQ(); cycleBreak=true; }
    if(current.kind==='call'){
      var byQ=/Q/.test(current.label), label=targetLabel(current.label,outLine,'label call');
      var reps=label===null?null:wholeNumber(current.reps,outLine,'label call');
      if(reps===null||(reps===0&&/Q/.test(current.reps))) continue; // REP Q5 with Q5 = 0 repeats nothing
      if(reps<1||reps>65534){
        report(outLine,'REP must be within 1..65534 \u2014 label call ignored'); continue;
      }
      if(stack.length>=32){
        report(outLine,'Nested label calls exceed the simulator limit of 32 levels \u2014 label call ignored'); continue;
      }
      var body=byQ?bodyByQ(label,at,current.hasRep):sectionByCall[at]||ranges[label];
      if(body) stack.push({body:body,from:body.start,end:body.end,reps:reps,returnTo:pc,
        section:byQ?body.section:!!sectionByCall[at],callLine:outLine,toProgramEnd:false}), pc=body.start;
    } else if(current.kind==='jump'){
      lastJump=at;
      if(++executed>EXPANDED_BLOCK_LIMIT){ limitReached(outLine); break; }
      var verdict=evaluateFnJump(current.jump,qVars);
      if(verdict.error) report(at,verdict.error+' \u2014 jump not executed');
      else if(verdict.jump){
        var goal=targetLabel(current.jump.label,at,'jump');
        if(goal!==null&&labelLine[goal]!==undefined) jumpTo(labelLine[goal]);
      }
    } else if(current.kind==='text'){
      if(++executed>EXPANDED_BLOCK_LIMIT){ limitReached(outLine); break; }
      var entry={text:lines[at],srcLine:outLine,originLine:at};
      if(cycleBreak){ entry.cycleBreak=true; cycleBreak=false; }
      expandedLines.push(entry);
      if(tracksQ) trackQ(current);
      if(hasJumps){
        // Blocks behind M2/M30 never run, and a jump there could loop forever.
        if(current.ends){
          if(endLine<at) break;
          stack=[]; pc=endLine;
        } else if(at===endLine&&stack.length) break;
      }
    }
  }
  return expandedLines;
}

// One bounded evaluator for validation and execution. Trigonometry uses degrees;
// tokens are interpreted directly, never compiled as JavaScript.
function inspectQExpr(expr, qVars){
  expr=String(expr||'').trim();
  if(!expr) return {ok:false,msg:'Q expression is empty'};
  if(expr.length>4096) return {ok:false,msg:'Q expression exceeds 4096 characters'};
  var at=0, depth=0;
  var functions={SQRT:Math.sqrt, ABS:Math.abs, INT:Math.trunc,
    FRAC:function(v){return v-Math.trunc(v);},
    SIN:function(v){return Math.sin(v*Math.PI/180);},
    COS:function(v){return Math.cos(v*Math.PI/180);},
    TAN:function(v){return Math.tan(v*Math.PI/180);},
    ASIN:function(v){return Math.asin(v)*180/Math.PI;},
    ACOS:function(v){return Math.acos(v)*180/Math.PI;},
    ATAN:function(v){return Math.atan(v)*180/Math.PI;},
    SQ:function(v){return v*v;}, NEG:function(v){return -v;}, SGN:function(v){return v<0?-1:v>0?1:0;},
    LN:Math.log, LOG:function(v){return Math.log(v)/Math.LN10;}, EXP:Math.exp};
  function fail(msg){throw new Error(msg||'Malformed Q expression');}
  function space(){while(/\s/.test(expr.charAt(at)) && at<expr.length) at++;}
  function finite(v){if(!isFinite(v)) fail('Q expression does not produce a finite number'); return v;}
  function primary(){
    if(++depth>64) fail('Q expression nesting exceeds 64 levels');
    space();
    var v, ch=expr.charAt(at), m;
    if(ch==='+'||ch==='-'){at++; v=primary(); if(ch==='-') v=-v;}
    else if(ch==='('){at++; v=sum(); space(); if(expr.charAt(at++)!==')') fail();}
    else if((m=expr.slice(at).match(/^Q(\d+)/i))){
      at+=m[0].length;
      if(qVars[+m[1]]===undefined) fail('Q'+(+m[1])+' has no value assigned'+controlQHint(+m[1]));
      v=Number(qVars[+m[1]]);
    } else if((m=expr.slice(at).match(/^(?:\d+(?:\.\d*)?|\.\d+)/))){
      at+=m[0].length; v=Number(m[0]);
    } else if((m=expr.slice(at).match(/^[A-Z_]+/i))){
      at+=m[0].length;
      if(m[0].toUpperCase()==='PI'){ depth--; return Math.PI; }
      var fn=functions[m[0].toUpperCase()];
      if(!Object.prototype.hasOwnProperty.call(functions,m[0].toUpperCase())) fail('Unsupported token "'+m[0]+'" in Q expression');
      // The operand needs no parentheses: SIN 45, SQRT Q2 (KT pp. 292-295).
      v=fn(primary());
    } else fail();
    depth--; return finite(v);
  }
  function power(){ // concatenated powers are evaluated from right to left (KT p. 292)
    var v=primary(); space();
    if(expr.charAt(at)!=='^') return v;
    at++;
    if(++depth>64) fail('Q expression nesting exceeds 64 levels');
    v=finite(Math.pow(v,power())); depth--; space();
    return v;
  }
  function word(name){ // operators in words: FN 4 DIV, FN 8 LEN, FN 13 ANG
    if(expr.slice(at,at+3).toUpperCase()!==name||/[A-Z]/i.test(expr.charAt(at+3))) return false;
    at+=3; return true;
  }
  function product(){
    var v=power(); space();
    while(expr.charAt(at)==='*'||expr.charAt(at)==='/'||word('DIV')){
      var multiply=expr.charAt(at)==='*'; if(/[*\/]/.test(expr.charAt(at))) at++;
      var rhs=power(); v=finite(multiply?v*rhs:v/rhs); space();
    }
    return v;
  }
  function sum(){
    var v=product(); space();
    while(expr.charAt(at)==='+'||expr.charAt(at)==='-'){
      var op=expr.charAt(at++), rhs=product(); v=finite(op==='+'?v+rhs:v-rhs); space();
    }
    return v;
  }
  function formula(){
    var v=sum(); space();
    if(word('LEN')) v=Math.hypot(v,sum());
    else if(word('ANG')){ v=Math.atan2(v,sum())*180/Math.PI; if(v<0) v+=360; }
    space(); return v;
  }
  try {var value=formula(); space(); if(at!==expr.length) fail(); return {ok:true,value:value};}
  catch(e){return {ok:false,msg:e.message};}
}

function evalQExpr(expr, qVars){
  var result=inspectQExpr(expr,qVars);
  return result.ok?result.value:NaN;
}

// Absolute circle endpoints use directed modulo; only coincident angles make
// a full circle. A small positive sweep must never gain an extra revolution.
function directedArcSweep(start,end,direction){
  var turn=2*Math.PI, sweep=(end-start)%turn;
  if(direction>0){if(sweep<=0) sweep+=turn;}
  else {if(sweep>=0) sweep-=turn;}
  return sweep;
}

// At least 32 even segments/revolution; maximum XY chord error is 0.01 mm.
function cycleArcSegments(radius){
  var step=2*Math.acos(Math.max(-1,1-0.01/Math.max(radius,0.01)));
  return Math.max(32,2*Math.ceil(Math.PI/step));
}

// End point of a Cartesian arc block (C, CR, CT). Omitted axes keep the start
// coordinate; IX/IY count from the last programmed position.
function cartesianArcEnd(text,from){
  function axis(name,start){
    var inc=text.match(new RegExp('(?:^|\\s)I'+name+'([+-]?\\d+\\.?\\d*)'));
    if(inc) return {set:true,incremental:true,value:start===null?null:start+parseFloat(inc[1])};
    var abs=text.match(new RegExp('(?:^|\\s)'+name+'([+-]?\\d+\\.?\\d*)'));
    return abs?{set:true,incremental:false,value:parseFloat(abs[1])}:{set:false,incremental:false,value:start};
  }
  var x=axis('X',from.x), y=axis('Y',from.y);
  var lin=text.match(/(?:^|\s)LIN_Z([+-]?\d+\.?\d*)/);
  return {x:x.value,y:y.value,z:lin?parseFloat(lin[1]):from.z,programmed:x.set||y.set,
    incremental:x.incremental||y.incremental};
}

// The end point of C may lie 0.016 mm beside the circle through the start point:
// the largest value of the machine parameter circleDeviation (Klartext p. 166).
var CIRCLE_DEVIATION=0.016;
function onCircle(startRadius,endRadius){
  return startRadius>=1e-9&&Math.abs(startRadius-endRadius)<=CIRCLE_DEVIATION+1e-6;
}

// The circle of a C block. The arc always ends at the programmed end point: a
// larger deviation moves the center along the chord, so that the arc runs through
// both points. A nearly closed circle would leave its center that way; it keeps
// the center and its radius changes evenly (pushContourArc).
function centerArc(from,to,cx,cy,dir){
  var r=Math.hypot(from.x-cx,from.y-cy), a0=Math.atan2(from.y-cy,from.x-cx);
  var sweep=directedArcSweep(a0,Math.atan2(to.y-cy,to.x-cx),dir), out={cx:cx,cy:cy,r:r,a0:a0,sweep:sweep,open:false};
  if(Math.abs(r-Math.hypot(to.x-cx,to.y-cy))<=1e-4) return out;
  var dx=to.x-from.x, dy=to.y-from.y, chord=Math.hypot(dx,dy);
  if(chord<1e-9||(chord<r/2&&Math.abs(sweep)>Math.PI)){ out.open=true; return out; }
  var mx=(from.x+to.x)/2, my=(from.y+to.y)/2, h=(dx*(cy-my)-dy*(cx-mx))/chord;
  out.cx=mx-dy/chord*h; out.cy=my+dx/chord*h; out.r=Math.hypot(chord/2,h);
  out.a0=Math.atan2(from.y-out.cy,from.x-out.cx);
  out.sweep=directedArcSweep(out.a0,Math.atan2(to.y-out.cy,to.x-out.cx),dir);
  return out;
}

// ---------- Pole CC and arcs in the planes Z/X and Y/Z ----------
// Klartext pp. 88 and 166: the two axes of the CC block choose the plane. The
// first axis of the plane is the reference axis of the polar angle, and DR+ turns
// from it to the second axis.
var POLE_PLANES={'X/Y':['x','y'],'Z/X':['z','x'],'Y/Z':['y','z']};

// The pole {x,y,z,plane} after a CC block. at: last programmed position, a
// coordinate may be null when it is not known. One axis alone keeps the plane and
// the other coordinate. error: the pole stays as it was.
function readPole(text,at,old){
  var given={}, any=false;
  ['x','y','z'].forEach(function(a){
    var m=text.match(new RegExp('(?:^|\\s)(I?)'+a.toUpperCase()+'([+-]?\\d+\\.?\\d*)'));
    if(m){ any=true; given[a]={inc:!!m[1],value:parseFloat(m[2])}; }
  });
  if(!any) return at.x===null||at.y===null?{error:'CC without coordinates requires a preceding tool position'}:
    {pole:{x:at.x,y:at.y,z:null,plane:'X/Y'}};
  if(given.x&&given.y&&given.z) return {error:'CC takes the two coordinates of one plane: X and Y, X and Z, or Y and Z'};
  var plane=given.z?(given.x?'Z/X':given.y?'Y/Z':old.plane):given.x&&given.y?'X/Y':old.plane;
  var axes=POLE_PLANES[plane], pole={x:null,y:null,z:null,plane:plane};
  for(var a in given) if(axes.indexOf(a)<0)
    return {error:'CC needs both coordinates to change the plane \u2014 program X and Y, X and Z, or Y and Z'};
  for(var i=0;i<2;i++){
    var axis=axes[i], g=given[axis];
    if(g&&g.inc&&at[axis]===null) return {error:'Incremental CC requires a preceding tool position'};
    pole[axis]=g?(g.inc?at[axis]+g.value:g.value):(old.plane===plane&&old[axis]!==null?old[axis]:at[axis]);
  }
  return {pole:pole};
}

function poleKnown(pole){
  var axes=POLE_PLANES[pole.plane];
  return pole[axes[0]]!==null&&pole[axes[1]]!==null;
}

// The polar radius of an LP block: PR counts from the pole, IPR from the last
// position (Klartext p. 91). Without both the radius stays; null: not known.
function lpRadius(text,current){
  var m=text.match(/(?:^|\s)(I?)PR([+-]?\d+\.?\d*)/);
  if(!m) return current;
  return !m[1]?parseFloat(m[2]):current===null?null:current+parseFloat(m[2]);
}

// A C, CP or LP block whose pole lies in the plane Z/X or Y/Z. Returns
// {errors, to, arc}: to is the end point (null in a faulty block or when the start
// is not known), arc {pole,r0,r1,a0,sweep} is missing for LP.
function readUprightMove(kind,text,pole,from){
  var axes=POLE_PLANES[pole.plane], u=axes[0], v=axes[1], out={errors:[],to:null,arc:null}, names=['x','y','z'], m;
  function value(name){ var hit=text.match(new RegExp('(?:^|\\s)'+name+'([+-]?\\d+\\.?\\d*)')); return hit?parseFloat(hit[1]):null; }
  function fail(msg){ out.errors.push(msg); return out; }
  if(/(?:^|\s)R[LR](?=\s|$)/.test(text)) return fail('Radius comp. is not simulated in the plane '+pole.plane+' \u2014 program '+kind+' with R0');
  if(/(?:^|\s)LIN_/.test(text)||(kind==='CP'&&/(?:^|\s)I?[XYZ][+-]?\d/.test(text)))
    return fail('A linear move together with an arc (helix) is simulated only in the plane X/Y');
  if(!poleKnown(pole)) return out;
  var known=from[u]!==null&&from[v]!==null, du=known?from[u]-pole[u]:0, dv=known?from[v]-pole[v]:0;
  var r0=Math.hypot(du,dv), a0=Math.atan2(dv,du), dir=/(?:^|\s)DR-/.test(text)?-1:1;
  var to={x:from.x,y:from.y,z:from.z};
  if(kind==='C'){
    for(var i=0;i<3;i++){ // without an end point: a full circle
      var name=names[i], inc=value('I'+name.toUpperCase()), abs=value(name.toUpperCase());
      if(inc===null&&abs===null) continue;
      if(axes.indexOf(name)<0) return fail('The end point of C must lie in the plane '+pole.plane+' of CC');
      to[name]=inc===null?abs:from[name]===null?null:from[name]+inc;
    }
    if(!known||to[u]===null||to[v]===null) return out;
    var r1=Math.hypot(to[u]-pole[u],to[v]-pole[v]);
    if(!onCircle(r0,r1)) return fail('C end point is not on the circle defined by the start point and CC');
    out.arc={pole:pole,r0:r0,r1:r1,a0:a0,sweep:directedArcSweep(a0,Math.atan2(to[v]-pole[v],to[u]-pole[u]),dir)};
    out.to=to;
    return out;
  }
  var pr=kind==='LP'?lpRadius(text,known?r0:null):null, pa=value('PA'), ipa=value('IPA');
  if(pa!==null&&ipa!==null) return fail(kind+' may contain PA or IPA, not both');
  if(kind==='LP'&&!/(?:^|\s)I?P[RA][+-]?\d/.test(text)) return fail('LP block has no polar end point');
  if(pr!==null&&pr<0) return fail('Polar radius PR must not be negative');
  if(kind==='CP'&&ipa!==null&&!(ipa*dir>1e-12)) return fail('For incremental CP, IPA must be non-zero and have the same sign as DR');
  if(!known&&(kind==='CP'||pr===null||pa===null)) return out;
  if(kind==='CP'&&r0<1e-9) return fail('The start point of CP lies in the pole CC');
  var r=pr===null?r0:pr, end=pa===null?a0+(ipa||0)*Math.PI/180:pa*Math.PI/180;
  if(kind==='CP'){
    var sweep=ipa!==null?ipa*Math.PI/180:pa!==null?directedArcSweep(a0,end,dir):dir*2*Math.PI;
    out.arc={pole:pole,r0:r0,r1:r0,a0:a0,sweep:sweep};
  }
  to[u]=pole[u]+r*Math.cos(end); to[v]=pole[v]+r*Math.sin(end);
  out.to=to;
  return out;
}

// ---------- Coordinate transformations: Cycles 7, 8, 10 and 247 ----------
// Cycles manual pp. 240-246 and 255-256. The result depends on the order in
// which the cycles are programmed (Klartext manual pp. 84, 407), so a transform
// keeps its active types in that order. Redefining an active type replaces its
// values at its place; a type reset to zero leaves the order.
// Workpiece position = m * programmed position + t, with m=[xx,xy,yx,yy].
var NO_TRANSFORM=buildTransform([],{x:0,y:0,z:0},{x:false,y:false},0);

function buildTransform(order,shift,mirror,angle){
  var m=[1,0,0,1], t={x:0,y:0,z:0};
  for(var i=0;i<order.length;i++){
    if(order[i]==='shift'){
      t.x+=m[0]*shift.x+m[1]*shift.y; t.y+=m[2]*shift.x+m[3]*shift.y; t.z+=shift.z;
    } else if(order[i]==='mirror'){
      if(mirror.x){ m[0]=-m[0]; m[2]=-m[2]; }
      if(mirror.y){ m[1]=-m[1]; m[3]=-m[3]; }
    } else {
      var quarter=Math.round(angle/90), right=Math.abs(angle-quarter*90)<1e-9, rad=angle*Math.PI/180;
      var c=right?[1,0,-1,0][((quarter%4)+4)%4]:Math.cos(rad), s=right?[0,1,0,-1][((quarter%4)+4)%4]:Math.sin(rad);
      m=[m[0]*c+m[1]*s,m[1]*c-m[0]*s,m[2]*c+m[3]*s,m[3]*c-m[2]*s];
    }
  }
  return {order:order,shift:shift,mirror:mirror,angle:angle,m:m,t:t,
    identity:!order.length,mirrored:m[0]*m[3]-m[1]*m[2]<0};
}

// One transformation type with new values; everything else stays.
function redefineTransform(base,type,value){
  var shift=type==='shift'?value:base.shift, mirror=type==='mirror'?value:base.mirror;
  var angle=type==='rotation'?value%360:base.angle;
  if(Math.abs(angle)<1e-9||Math.abs(angle)>360-1e-9) angle=0;
  var active=type==='shift'?!!(shift.x||shift.y||shift.z):type==='mirror'?mirror.x||mirror.y:angle!==0;
  var order=base.order.slice(), at=order.indexOf(type);
  if(active&&at<0) order.push(type);
  if(!active&&at>=0) order.splice(at,1);
  return order.length?buildTransform(order,shift,mirror,angle):NO_TRANSFORM;
}

function sameTransform(a,b){
  return a===b||(a.order.join()===b.order.join()&&a.angle===b.angle&&
    a.shift.x===b.shift.x&&a.shift.y===b.shift.y&&a.shift.z===b.shift.z&&
    a.mirror.x===b.mirror.x&&a.mirror.y===b.mirror.y);
}

function transformPoint(tf,p){
  return {x:tf.m[0]*p.x+tf.m[1]*p.y+tf.t.x,y:tf.m[2]*p.x+tf.m[3]*p.y+tf.t.y,z:p.z+tf.t.z};
}

// m is orthogonal, so its transpose is the inverse.
function untransformVector(tf,v){
  return {x:tf.m[0]*v.x+tf.m[2]*v.y,y:tf.m[1]*v.x+tf.m[3]*v.y};
}

function untransformPoint(tf,p){
  var v=untransformVector(tf,{x:p.x-tf.t.x,y:p.y-tf.t.y});
  return {x:v.x,y:v.y,z:p.z-tf.t.z};
}

// A contour element at its place on the workpiece. The id, kind and source line
// stay, so radius compensation works on it like on any programmed element.
// Mirroring one axis reverses the direction of rotation.
function placeGeom(tf,g){
  var out={id:g.id,type:g.type,kind:g.kind,srcLine:g.srcLine,from:transformPoint(tf,g.from),to:transformPoint(tf,g.to)};
  if(g.type==='arc'){
    var center=transformPoint(tf,{x:g.cx,y:g.cy,z:0}), xAxis=Math.atan2(tf.m[2],tf.m[0]), dir=tf.mirrored?-1:1;
    out.cx=center.x; out.cy=center.y; out.r=g.r; out.a0=xAxis+dir*g.a0; out.sweep=dir*g.sweep;
  }
  return out;
}

function mirroredSide(side){
  return side==='RL'?'RR':side==='RR'?'RL':side;
}

// Reads one row of Cycle 7, 8 or 10 for the validator and the simulation. open
// is the definition begun by the .0 row; every sub-block acts at once, always
// relative to the state before the .0 row, so X+0 in 7.1 cannot drop the place
// of the shift before 7.2 is read. Returns null for any other block, else
// {open, next, issues}: next is the new transform, missing in a faulty row.
function readTransformRow(u,open,current){
  // TRANS DATUM (KT p. 407) is Cycle 7 in one block.
  var trans=u.match(/^TRANS DATUM (AXIS|RESET)(?:\s+(.*))?$/);
  if(trans){
    if(trans[1]==='RESET') return {cycle:7,open:null,issues:[],next:redefineTransform(current,'shift',{x:0,y:0,z:0})};
    var opened=readTransformRow('CYCL DEF 7.0',null,current).open, shifted=readTransformRow('CYCL DEF 7.1 '+(trans[2]||''),opened,current);
    shifted.open=null;
    shifted.issues=shifted.issues.filter(function(issue){ return !/one axis per sub-block/.test(issue.msg); });
    return shifted;
  }
  var head=u.match(/^CYCL DEF (7|8|10)(?:\.(\d+))?(?:\s+(.*))?$/);
  if(!head) return null;
  var cycle=parseInt(head[1],10), sub=head[2]===undefined?-1:parseInt(head[2],10), rest=head[3]||'';
  var name='CYCL DEF '+cycle, issues=[], row={cycle:cycle,open:null,next:null,issues:issues};
  var example=cycle===7?'CYCL DEF 7.1 X+10':cycle===8?'CYCL DEF 8.1 X':'CYCL DEF 10.1 ROT+45';
  function report(sev,msg){ issues.push({sev:sev,msg:msg}); }
  if(sub<0){
    report('err','Faulty block \u2014 expected: '+name+'.0, followed by '+example);
    return row;
  }
  if(sub===0){
    row.open={cycle:cycle,last:0,base:current,shift:{x:current.shift.x,y:current.shift.y,z:current.shift.z},seen:{},example:example};
    return row;
  }
  if(!open||open.cycle!==cycle||sub!==open.last+1){
    report('err',name+'.'+sub+' must directly follow '+name+'.'+(sub-1));
    if(open&&open.cycle===cycle){ open.last=sub; row.open=open; }
    return row;
  }
  row.open=open; open.last=sub;
  if(cycle!==7&&sub>1){ report('err',name+' has only the sub-block '+name+'.1'); return row; }
  var tokens=rest?rest.split(/\s+/):[];
  function unknown(token){
    var q=token.match(/^(?:I?[XYZABCUVW]|I?ROT)[+-]?(Q\d+)$/);
    report('err',q?q[1]+' has no value assigned':'Unsupported token "'+token+'" in this block');
  }
  if(cycle===7){
    if(!tokens.length) report('err','Faulty block \u2014 expected: '+name+'.'+sub+' X+10');
    if(tokens.length>1) report('warn','The TNC 640 programs one axis per sub-block: 7.1 X, 7.2 Y, 7.3 Z');
    for(var i=0;i<tokens.length;i++){
      var axis=tokens[i].match(/^(I?)([XYZABCUVW])([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
      if(/^#/.test(tokens[i])) report('err','CYCL DEF 7: datum tables (#) are not supported by the simulator \u2014 program X, Y and Z');
      else if(!axis) unknown(tokens[i]);
      else if(/[ABCUVW]/.test(axis[2])){
        if(parseFloat(axis[3])) report('warn','CYCL DEF 7: the shift of axis '+axis[2]+' is not simulated');
      } else {
        var key=axis[2].toLowerCase();
        if(open.seen[key]) report('err','Ambiguous block \u2014 coordinate '+axis[2]+' is programmed more than once');
        open.seen[key]=true;
        open.shift[key]=parseFloat(axis[3])+(axis[1]?open.base.shift[key]:0);
      }
    }
  } else if(cycle===8){
    var mirror={x:false,y:false};
    for(var mi=0;mi<tokens.length;mi++){
      if(tokens[mi]==='X'||tokens[mi]==='Y') mirror[tokens[mi].toLowerCase()]=true;
      else if(tokens[mi]==='Z') report('err','CYCL DEF 8: the tool axis Z cannot be mirrored');
      else if(/^[ABCUVW]$/.test(tokens[mi])) report('warn','CYCL DEF 8: mirroring of axis '+tokens[mi]+' is not simulated');
      else unknown(tokens[mi]);
    }
  } else {
    var rot=tokens.length===1&&tokens[0].match(/^(I?)ROT([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
    var angle=rot?parseFloat(rot[2]):0;
    if(rot){ if(Math.abs(angle)>360) report('err','CYCL DEF 10: the rotation angle must be within -360...+360 degrees'); }
    else if(tokens.length===1) unknown(tokens[0]);
    else report('err','Faulty block \u2014 expected: '+example);
  }
  if(issues.some(function(issue){ return issue.sev==='err'; })) return row;
  row.next=cycle===7?redefineTransform(open.base,'shift',{x:open.shift.x,y:open.shift.y,z:open.shift.z}):
    cycle===8?redefineTransform(open.base,'mirror',mirror):
    redefineTransform(open.base,'rotation',angle+(rot[1]?open.base.angle:0));
  return row;
}

// ---------- Cycle parameters, Cycles 251-253 and the patterns 220, 221 ----------
// Parameters of the supported cycles with Q rows. A parameter that older control
// software does not know is allowed, but not required.
function cycleQSpec(required,optional){
  var spec={required:required.split(' '),allowed:{}};
  spec.required.concat(optional?optional.split(' '):[]).forEach(function(q){ spec.allowed[q]=1; });
  return spec;
}
var CYCLE_Q_PARAMS={
  200:cycleQSpec('Q200 Q201 Q206 Q202 Q210 Q203 Q204 Q211','Q395'),
  201:cycleQSpec('Q200 Q201 Q206 Q211 Q208 Q203 Q204'),
  203:cycleQSpec('Q200 Q201 Q206 Q202 Q210 Q203 Q204 Q212 Q213 Q205 Q211 Q208 Q256','Q395'),
  205:cycleQSpec('Q200 Q201 Q206 Q202 Q203 Q204 Q212 Q205 Q258 Q259 Q257 Q256 Q211 Q379 Q253 Q208','Q395 Q373'),
  240:cycleQSpec('Q200 Q343 Q201 Q344 Q206 Q211 Q203 Q204','Q342 Q253'),
  206:cycleQSpec('Q200 Q201 Q206 Q211 Q203 Q204'),
  207:cycleQSpec('Q200 Q201 Q239 Q203 Q204'),
  208:cycleQSpec('Q200 Q201 Q206 Q334 Q203 Q204 Q335 Q342 Q351','Q370'),
  209:cycleQSpec('Q200 Q201 Q239 Q203 Q204 Q257 Q256 Q336','Q403'),
  220:cycleQSpec('Q216 Q217 Q244 Q245 Q246 Q247 Q241 Q200 Q203 Q204','Q301 Q365'),
  221:cycleQSpec('Q225 Q226 Q237 Q238 Q242 Q243 Q224 Q200 Q203 Q204 Q301'),
  247:cycleQSpec('Q339'),
  251:cycleQSpec('Q215 Q218 Q219 Q220 Q368 Q224 Q367 Q207 Q351 Q201 Q202 Q369 Q206 Q338 Q200 Q203 Q204 Q370 Q366','Q385 Q439'),
  252:cycleQSpec('Q215 Q223 Q368 Q207 Q351 Q201 Q202 Q369 Q206 Q338 Q200 Q203 Q204 Q370 Q366','Q385 Q439'),
  253:cycleQSpec('Q215 Q218 Q219 Q368 Q374 Q367 Q207 Q351 Q201 Q202 Q369 Q206 Q338 Q200 Q203 Q204 Q366','Q385 Q439'),
  // Studs (pp. 213, 218). The examples of the older manuals end before Q215 (iTNC 530,
  // TNC 320 10/2018: 256 after Q437, 257 after Q376), so the rest is optional.
  256:cycleQSpec('Q218 Q424 Q219 Q425 Q220 Q368 Q224 Q367 Q207 Q351 Q201 Q202 Q206 Q200 Q203 Q204 Q370','Q437 Q215 Q369 Q338 Q385'),
  257:cycleQSpec('Q223 Q222 Q368 Q207 Q351 Q201 Q202 Q206 Q200 Q203 Q204 Q370','Q376 Q215 Q369 Q338 Q385'),
  // Face milling (pp. 235, 481). Q367 of 233 is newer than the cycle; without it
  // the tool position is the start corner, as with Q367=-1.
  233:cycleQSpec('Q215 Q389 Q350 Q218 Q219 Q227 Q386 Q369 Q202 Q370 Q207 Q385 Q253 Q357 Q200 Q204 Q347 Q348 Q349 Q220 Q368 Q338','Q367'),
  232:cycleQSpec('Q389 Q225 Q226 Q227 Q386 Q218 Q219 Q202 Q369 Q370 Q207 Q385 Q253 Q200 Q357 Q204'),
  // Contour train (pp. 304-310). The residual material parameters Q18, Q446 to Q448
  // are newer than Cycle 25; without them the whole contour is machined.
  25:cycleQSpec('Q1 Q3 Q5 Q7 Q10 Q11 Q12 Q15','Q18 Q446 Q447 Q448'),
  270:cycleQSpec('Q390 Q391 Q392 Q393 Q394'),
  // Contour pocket (pp. 288-303): 20 is the data of 21 to 24. Older control software
  // ends 22 before Q208, Q401 or Q404, 23 before Q208 and 24 before Q438.
  20:cycleQSpec('Q1 Q2 Q3 Q4 Q5 Q6 Q7 Q8 Q9'),
  21:cycleQSpec('Q10 Q11 Q13'),
  22:cycleQSpec('Q10 Q11 Q12 Q18 Q19','Q208 Q401 Q404'),
  23:cycleQSpec('Q11 Q12','Q208'),
  24:cycleQSpec('Q9 Q10 Q11 Q12 Q14','Q438')
};
// Parameters that programs of older controls do not have. The control then uses its
// stored default (p. 27, "Compatibility"); these are the values of the Cycle Picker.
var CYCLE_LATE_DEFAULTS={220:{Q301:1},240:{Q342:0,Q253:500},256:{Q437:0},257:{Q376:-1}};
// Adds them to a complete definition and returns the names of the added ones.
function addLateCycleDefaults(cy){
  var defaults=CYCLE_LATE_DEFAULTS[cy.type]||{}, added=[];
  for(var q in defaults) if(cy[q]===undefined){ cy[q]=defaults[q]; added.push(q); }
  return added;
}
// Whether `name` is a parameter of the cycle in `cy`.
function hasCycleParameter(cy,name){
  return !!cy&&!!CYCLE_Q_PARAMS[cy.type]&&!!CYCLE_Q_PARAMS[cy.type].allowed[name];
}
// The cycles that machine the contour subprograms of Cycle 14.
function pocketCycle(type){ return type>=21&&type<=24; }
function contourCycle(type){ return type===25||pocketCycle(type); }
// Input ranges from the parameter tables of the cycles manual (pp. 182-199 and
// 264-269): a list of values or [from, to] as an object. The signs of Q200, Q201
// and Q204 are checked together with those of the drilling cycles.
var CYCLE_Q_RANGES=(function(){
  var MAX=99999.9999, any={min:-MAX,max:MAX}, notNegative={min:0,max:MAX}, positive={min:0.0001,max:MAX,positive:true};
  var angle={min:-360,max:360}, position={Q200:any,Q203:any,Q204:any}, pocket={Q215:[0,1,2],Q368:notNegative,
    Q351:[-1,0,1],Q201:any,Q369:notNegative,Q338:notNegative,Q439:[0,1,2,3]};
  function ranges(shared,own){
    var out={}, i, q;
    for(i=0;i<shared.length;i++) for(q in shared[i]) out[q]=shared[i][q];
    for(q in own) out[q]=own[q];
    return out;
  }
  // Drilling cycles 203, 205 and 240 (pp. 91-92, 101-103, 124-125). A feed may
  // also be FAUTO or FMAX (cycleAutoFeedParameter, cycleRapidParameter).
  var dwell={min:0,max:3600}, feed={min:0,max:MAX}, limit=[-2,-1,0,1,2], drilling={Q201:any,Q202:notNegative,Q206:feed,
    Q212:notNegative,Q205:notNegative,Q211:dwell,Q208:feed,Q256:notNegative,Q395:[0,1]};
  return {
    203:ranges([position,drilling],{Q210:dwell,Q213:{min:0,max:99999,whole:true}}),
    205:ranges([position,drilling],{Q258:notNegative,Q259:notNegative,Q257:notNegative,Q379:notNegative,
      Q253:feed,Q373:feed}),
    240:ranges([position],{Q343:[0,1],Q201:any,Q344:any,Q206:feed,Q211:dwell,Q342:notNegative,Q253:feed}),
    // Tapping cycles 206 and 207 (pp. 133, 137).
    206:ranges([position],{Q201:any,Q206:feed,Q211:dwell}),
    207:ranges([position],{Q201:any,Q239:{min:-99.9999,max:99.9999}}),
    220:ranges([position],{Q216:any,Q217:any,Q244:notNegative,Q245:angle,Q246:angle,Q247:angle,
      Q241:{min:1,max:99999,whole:true},Q301:[0,1],Q365:[0,1]}),
    221:ranges([position],{Q225:any,Q226:any,Q237:any,Q238:any,Q242:{min:0,max:99999,whole:true},
      Q243:{min:0,max:99999,whole:true},Q224:angle,Q301:[0,1]}),
    251:ranges([position,pocket],{Q218:positive,Q219:positive,Q220:notNegative,Q224:angle,Q367:[0,1,2,3,4],
      Q370:{min:0.0001,max:1.41},Q366:[0,1,2]}),
    252:ranges([position,pocket],{Q223:positive,Q370:{min:0.1,max:1999},Q366:[0,1]}),
    253:ranges([position,pocket],{Q218:positive,Q219:positive,Q374:angle,Q367:[0,1,2,3,4],Q366:[0,1,2]}),
    // Studs (pp. 210-212, 216-217): the allowance for side may be negative.
    256:ranges([position,pocket],{Q218:positive,Q424:positive,Q219:positive,Q425:positive,Q220:any,Q368:any,
      Q224:angle,Q367:[0,1,2,3,4],Q370:{min:0.0001,max:1.9999},Q437:[0,1,2,3,4]}),
    257:ranges([position,pocket],{Q223:positive,Q222:positive,Q368:any,Q370:{min:0.0001,max:1.9999},Q376:{min:-1,max:359}}),
    // Face milling (pp. 231-234, 479-481).
    233:ranges([position],{Q215:[0,1,2],Q389:[0,1,2,3,4],Q350:[1,2],Q218:any,Q219:any,Q227:any,Q386:any,
      Q369:notNegative,Q202:notNegative,Q370:{min:0.0001,max:1.9999},Q207:feed,Q385:feed,Q253:feed,Q357:notNegative,
      Q347:limit,Q348:limit,Q349:limit,Q220:notNegative,Q368:notNegative,Q338:notNegative,Q367:[-1,0,1,2,3,4]}),
    232:ranges([position],{Q389:[0,1,2],Q225:any,Q226:any,Q227:any,Q386:any,Q218:any,Q219:any,Q202:notNegative,
      Q369:notNegative,Q370:{min:0.001,max:1.999},Q207:feed,Q385:feed,Q253:feed,Q357:notNegative}),
    // Contour train (pp. 305, 308-309). Q18 is a tool number; a name (QS18) is not simulated.
    25:{Q1:any,Q3:any,Q5:any,Q7:any,Q10:any,Q11:feed,Q12:feed,Q15:[-1,0,1],Q18:{min:0,max:99999.9},
      Q446:{min:0.001,max:9.999},Q447:{min:0,max:999.999},Q448:{min:0,max:99.999}},
    270:{Q390:[0,1,2,3,4],Q391:[0,1,2],Q392:notNegative,Q393:notNegative,Q394:notNegative},
    // Contour pocket (pp. 288, 291, 295-296, 299, 303). Q13, Q18 and Q438 are tool numbers as in 25.
    20:{Q1:any,Q2:{min:0.0001,max:1.9999},Q3:any,Q4:any,Q5:any,Q6:notNegative,Q7:any,Q8:notNegative,Q9:[-1,0,1]},
    21:{Q10:any,Q11:feed,Q13:{min:0,max:99999.9}},
    22:{Q10:any,Q11:feed,Q12:feed,Q18:{min:0,max:99999.9},Q19:feed,Q208:feed,Q401:{min:0.0001,max:100},Q404:[0,1]},
    23:{Q11:feed,Q12:feed,Q208:feed},
    24:{Q9:[-1,1],Q10:any,Q11:feed,Q12:feed,Q14:any,Q438:{min:-1,max:32767.9}}
  };
})();

// Values of Cycles 220, 221 and 251-253 outside their input range, as messages.
// cy holds type and the programmed Q values; missing ones are not reported here.
function cycleRangeIssues(cy){
  var ranges=CYCLE_Q_RANGES[cy.type], issues=[];
  function report(text){ issues.push('CYCL '+cy.type+': '+text); }
  function positive(q){
    if(typeof cy[q]==='number'&&cy[q]===cy[q]&&!(cy[q]>0)) report(q+' must be greater than 0'); // NaN: its own block has the error
  }
  for(var q in ranges){
    var value=cy[q], range=ranges[q];
    if(typeof value!=='number'||value!==value) continue; // NaN: its own block has the error; FAUTO, FMAX
    if(Array.isArray(range)){
      if(range.indexOf(value)<0) report(q+' must be '+range.slice(0,-1).join(', ')+' or '+range[range.length-1]);
    } else if(!(value>=range.min&&value<=range.max)||(range.whole&&value%1!==0))
      report(q+' must be '+(range.positive?'greater than 0':(range.whole?'a whole number ':'')+'within '+range.min+'...'+range.max));
  }
  if(ranges&&ranges.Q215){
    positive('Q206');
    if(cy.Q215!==2){ positive('Q202'); positive('Q207'); } // not used for finishing only
    if(cy.Q215!==1) positive('Q385');
  }
  if(cy.type===203||cy.type===205||cy.type===206||cy.type===240) positive('Q206');
  if(cy.type===207&&cy.Q239===0) report('Q239 thread pitch must not be 0 (+ right-hand, - left-hand thread)');
  if(cy.type===205&&cy.Q379>0&&cy.Q201<0&&cy.Q379>=-cy.Q201)
    report('the deepened starting point Q379 must lie above the depth Q201');
  // The blank must not be smaller than the stud (pp. 210, 216); the corner radius
  // or chamfer Q220 must fit into the shorter side.
  function notSmaller(blank,finished,text){
    if(typeof cy[blank]==='number'&&typeof cy[finished]==='number'&&cy[blank]<cy[finished]) report(text);
  }
  if(cy.type===256){
    notSmaller('Q424','Q218','the blank side length Q424 must not be smaller than the first side length Q218');
    notSmaller('Q425','Q219','the blank side length Q425 must not be smaller than the second side length Q219');
    if(cy.Q218>0&&cy.Q219>0&&Math.abs(cy.Q220)>Math.min(cy.Q218,cy.Q219)/2+1e-9)
      report('the '+(cy.Q220<0?'chamfer':'corner radius')+' Q220 is larger than half the shorter side');
  }
  if(cy.type===257) notSmaller('Q222','Q223','the blank diameter Q222 must not be smaller than the finished diameter Q223');
  var studSize=cy.type===256?Math.min(cy.Q218,cy.Q219):cy.type===257?cy.Q223:NaN;
  if(studSize>0&&cy.Q368<0&&-cy.Q368>=studSize/2-1e-9) report('the negative allowance for side Q368 removes the whole stud');
  if(faceCycle(cy.type)){
    ['Q218','Q219'].forEach(function(q){ if(cy[q]===0) report(q+' side length must not be 0'); });
    if(typeof cy.Q227==='number'&&typeof cy.Q386==='number'&&cy.Q386>cy.Q227)
      report('the end point Q386 must lie below the starting point Q227 (pp. 230, 478)');
    if(cy.type===232){ positive('Q207'); positive('Q385'); }
    positive('Q253');
    if(cy.type===233&&cy.Q389===4&&(cy.Q347||cy.Q348||cy.Q349))
      report('limits Q347 to Q349 are not possible with helical machining Q389=4');
  }
  if(contourCycle(cy.type)||cy.type===20){
    positive('Q11'); positive('Q12');
    if(isFinite(cy.Q18)&&cy.Q18%1) report('Q18 coarse roughing tool must be a tool number');
    if(isFinite(cy.Q13)&&cy.Q13%1) report('Q13 rough-out tool must be a tool number');
    if(isFinite(cy.Q438)&&cy.Q438%1) report('Q438 rough-out tool must be a tool number, or -1 for the last one');
    if(typeof cy.Q1==='number'&&cy.Q1>0) report('Q1 milling depth must be negative (below the surface Q5), got +'+cy.Q1);
  }
  if(cy.type===220&&cy.Q247===0&&cy.Q241>1&&cy.Q245===cy.Q246)
    report('the starting angle Q245 and the stopping angle Q246 must differ when Q247 is 0');
  return issues;
}

// What Cycles 251-253 do: each finishing needs its allowance (p. 182).
// An allowance for floor as large as the depth leaves nothing to rough out: the floor
// finishing takes the whole depth (usual in real programs with Q215=2).
function checkFloorAllowance(floor,depth,work,fail,warn){
  if(floor>depth+1e-6){ fail('the allowance for floor Q369 must not be greater than the depth Q201'); return false; }
  if(!(floor>0)||floor<depth-1e-6) return true;
  if(!work.floor){ warn('the allowance for floor Q369 is the whole depth \u2014 nothing is machined'); return false; }
  work.rough=false;
  return true;
}
function pocketWork(cy){
  return {rough:cy.Q215!==2,side:cy.Q215!==1&&cy.Q368>0,floor:cy.Q215!==1&&cy.Q369>0};
}

// Place of the contour of Cycles 251-253 for a call at `start`. frame maps the
// local system (zero in the center, x along the long side) to the programmed
// one. Q367 tells which point the tool stands on; the rotation is about it.
function pocketPlacement(cy,start){
  var round=cy.type===252, length=round?cy.Q223:cy.Q218, width=round?cy.Q223:cy.Q219;
  var angle=round?0:cy.type===251?cy.Q224:cy.Q374, place=round?0:cy.Q367, call={x:0,y:0,z:0};
  if(cy.type===251&&place){ call.x=(place===1||place===4?-1:1)*length/2; call.y=(place<3?-1:1)*width/2; }
  if(cy.type===253) call.x=[0,-length,width-length,length-width,length][place]/2;
  var offset=transformPoint(buildTransform(['rotation'],null,null,angle),call);
  var center={x:start.x-offset.x,y:start.y-offset.y,z:0};
  return {length:Math.max(length,width),width:Math.min(length,width),
    frame:buildTransform(['shift','rotation'],center,null,angle+(width>length?90:0))};
}

// XY position after a cycle call. Cycle 253 with Q367 other than 0 leaves the
// tool at the center of the left slot arc (p. 194), the stud cycles 256 and 257
// where their last pass ended (pp. 208, 214); that point needs the radius effR.
// The face milling cycles 232 and 233 also need the tool (R2, LCUTS).
function cycleEndPoint(cy,start,effR,tool){
  if(cy&&contourCycle(cy.type)) return cy._contourEnd||start; // the validator plans each call of these cycles
  if(cy&&(cy.type===256||cy.type===257)) return studEndPoint(cy,start,effR);
  if(cy&&faceCycle(cy.type)) return faceEndPoint(cy,start,effR,tool);
  if(!cy||cy.type!==253||!cy.Q367||!cy.Q201) return start;
  var work=pocketWork(cy);
  if(!work.rough&&!work.side&&!work.floor) return start;
  var place=pocketPlacement(cy,start);
  return transformPoint(place.frame,{x:(place.width-place.length)/2,y:0,z:0});
}

// Cycles 256 RECTANGULAR STUD and 257 CIRCULAR STUD (cycles manual pp. 208-218).
// A stud contour is a convex shape: the rectangle with the half sides a and b,
// its corners cut by the chamfer leg c, then widened by rho in every direction.
// A rounded stud is a smaller rectangle plus rho, a circle a point plus rho. The
// tool center path of every such shape has the same eight edges with fixed
// normals and an arc of 45 degrees at each vertex, so the laps of one cycle can
// be blended point by point into a spiral.
var STUD_NORMALS=(function(){ var h=Math.SQRT1_2; return [[1,0],[h,h],[0,1],[-h,h],[-1,0],[-h,-h],[0,-1],[h,-h]]; })();
// Edge of the start (Q437): 0 = middle of the right side, 1 to 4 = the corners
// lower left, lower right, upper right and upper left (p. 212).
var STUD_FEATURE=[0,5,7,1,3];

function studShape(a,b,c,rho){ return {a:a,b:b,c:c,rho:rho}; }

function studVertices(shape){
  var a=shape.a, b=shape.b, c=Math.max(0,Math.min(shape.c,a,b));
  return [[a,b-c],[a-c,b],[c-a,b],[-a,b-c],[-a,c-b],[c-a,-b],[a-c,-b],[a,c-b]];
}

function studExtent(shape){ return {x:shape.a+shape.rho,y:shape.b+shape.rho}; }

// The shape grown by s, or shrunk for a negative s (mitered, which is exact for a
// convex polygon once the rounding rho is used up).
function studOffset(shape,s){
  if(s>=0||shape.rho>=-s) return studShape(shape.a,shape.b,shape.c,shape.rho+s);
  var e=-s-shape.rho;
  return studShape(shape.a-e,shape.b-e,Math.max(0,shape.c-e*(2-Math.SQRT2)),0);
}

function studBlend(from,to,t){
  return studShape(from.a+(to.a-from.a)*t,from.b+(to.b-from.b)*t,from.c+(to.c-from.c)*t,from.rho+(to.rho-from.rho)*t);
}

// Point of the tool center on the start edge, `lead` further out.
function studFeaturePoint(shape,R,feature,lead){
  var V=studVertices(shape), p=V[(feature+7)%8], q=V[feature], n=STUD_NORMALS[feature], off=shape.rho+R+(lead||0);
  return {x:(p[0]+q[0])/2+off*n[0],y:(p[1]+q[1])/2+off*n[1]};
}

// One closed lap of the tool center around the shape, from the start edge and
// back, counterclockwise or clockwise. Every lap has the same number of points.
function studLap(shape,R,arcSteps,feature,ccw){
  var V=studVertices(shape), off=shape.rho+R, points=[];
  for(var i=0;i<8;i++){
    var p=V[(i+7)%8], q=V[i], n=STUD_NORMALS[i], a0=Math.atan2(n[1],n[0]);
    points.push({x:(p[0]+q[0])/2+off*n[0],y:(p[1]+q[1])/2+off*n[1]},{x:q[0]+off*n[0],y:q[1]+off*n[1]});
    for(var k=1;k<=arcSteps;k++){
      var a=a0+Math.PI/4*k/arcSteps;
      points.push({x:q[0]+off*Math.cos(a),y:q[1]+off*Math.sin(a)});
    }
  }
  var first=feature*(2+arcSteps), lap=points.slice(first).concat(points.slice(0,first));
  lap.push(lap[0]);
  return ccw?lap:lap.reverse();
}

// Largest distance of a point of `outer` from `inner`. A lap around `inner`
// removes everything up to 2R from it.
function studGap(outer,inner){
  var W=studVertices(inner), worst=0;
  studVertices(outer).forEach(function(q){
    var inside=true, d=Infinity;
    for(var i=0;i<8;i++){
      var p=W[(i+7)%8], r=W[i], ex=r[0]-p[0], ey=r[1]-p[1], len2=ex*ex+ey*ey, n=STUD_NORMALS[i];
      var t=len2>0?Math.max(0,Math.min(1,((q[0]-p[0])*ex+(q[1]-p[1])*ey)/len2)):0;
      d=Math.min(d,Math.hypot(q[0]-p[0]-t*ex,q[1]-p[1]-t*ey));
      if((q[0]-p[0])*n[0]+(q[1]-p[1])*n[1]>1e-9) inside=false;
    }
    worst=Math.max(worst,(inside?0:d)+outer.rho-inner.rho);
  });
  return worst;
}

// Number of laps from `outer` to `target`: the same stepover on each side, at
// most Q370 x R (p. 210), and more laps where a corner would leave material
// between two laps (owner's decision 2026-12-22).
function studLapCount(outer,target,R,stepover,line){
  var a=studExtent(outer), b=studExtent(target), widest=Math.max(0,a.x-b.x,a.y-b.y);
  var first=Math.max(1,Math.ceil(widest/stepover-1e-9)), reach=2*R*0.98;
  for(var n=first;;n++){
    if(n>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(line);
    var fits=true;
    for(var i=0;i<n&&fits;i++) fits=studGap(studBlend(outer,target,i/n),studBlend(outer,target,(i+1)/n))<=reach;
    if(fits) return n;
  }
}

// The blank, at least as large as the contour that the tool mills: a blank as
// large as the stud is allowed (the older manuals' example of 257 has one).
function studOuter(blank,target){
  var t=studExtent(target);
  if(!blank.a&&!blank.b) return studShape(0,0,0,Math.max(blank.rho,t.x));
  return studShape(Math.max(blank.a,t.x),Math.max(blank.b,t.y),0,0);
}

// Contour, blank and place of a stud call at `start`. frame maps the local system
// (zero in the stud center, x along Q218, the start edge for 257 on +x) to the
// programmed one. Q367 tells which point of the stud the tool stands on; the
// rotation Q224 is about it (p. 210).
function studGeometry(cy,start){
  if(cy.type===257){
    // Q376=-1: the control chooses the start (TNC 320 manual 10/2018, p. 183);
    // the simulator takes 0 degrees, as Q437=0 of Cycle 256 (owner's decision 2026-12-22).
    var angle=cy.Q376===-1?0:cy.Q376;
    return {finished:studShape(0,0,0,cy.Q223/2),blank:studShape(0,0,0,cy.Q222/2),feature:0,spiral:true,
      frame:buildTransform(['shift','rotation'],{x:start.x,y:start.y,z:0},null,angle)};
  }
  var a=cy.Q218/2, b=cy.Q219/2, r=Math.max(0,cy.Q220), c=Math.max(0,-cy.Q220), place=cy.Q367, call={x:0,y:0,z:0};
  if(place){ call.x=(place===1||place===4?-1:1)*a; call.y=(place<3?-1:1)*b; }
  var offset=transformPoint(buildTransform(['rotation'],null,null,cy.Q224),call), approach=cy.Q437||0;
  return {finished:studShape(a-r,b-r,c,r),blank:studShape(cy.Q424/2,cy.Q425/2,0,0),feature:STUD_FEATURE[approach],
    spiral:approach!==0,frame:buildTransform(['shift','rotation'],{x:start.x-offset.x,y:start.y-offset.y,z:0},null,cy.Q224)};
}

// What a stud call does. Without Q215 (older cycle versions, which had no
// finishing) only roughing runs and the allowance Q368 stays.
function studWork(cy){
  return pocketWork(cy.Q215===undefined?{Q215:1}:cy);
}

// Where a stud cycle ends: 2 mm beside its last contour on the start edge, or at
// the approach point of the side finishing (Q368 + 2 mm) when that came last.
function studEndPoint(cy,start,effR){
  var work=studWork(cy);
  if(!(cy.Q201<0)||(!work.rough&&!work.side&&!work.floor)) return start;
  var unusable=cycleRangeIssues(cy).length||CYCLE_Q_PARAMS[cy.type].required.some(function(q){ return typeof cy[q]!=='number'&&cy[q]!=='FAUTO'&&cy[q]!=='FMAX'; });
  if(!(effR>0)||unusable) return {x:NaN,y:NaN,z:0}; // the call is rejected; the position is unknown
  var g=studGeometry(cy,start), last=work.side?g.finished:studOffset(g.finished,cy.Q368);
  return transformPoint(g.frame,studFeaturePoint(last,effR,g.feature,work.side&&!work.floor?cy.Q368+2:2));
}

// Cycles 232 and 233 FACE MILLING (cycles manual pp. 225-235, 476-481). Both mill
// the rectangle Q218 x Q219 from Q227 down to Q386. 232 starts at the corner
// Q225/Q226, 233 at the tool position (Q367 = -1) or at the point that Q367 names;
// the signs of Q218 and Q219 point from the start corner into the surface. The
// paths run in the local system u (machining direction: X, or Y with Q350 = 2 of
// 233) and v (stepover direction), both counted from the start corner.
function faceCycle(type){ return type===232||type===233; }
// The workpiece surface of a cycle: Q227 of the face milling cycles, Q5 of the contour
// cycles (for 21 to 24 in the data of Cycle 20), else Q203.
function cycleSurfaceKey(cy){ return cy&&faceCycle(cy.type)?'Q227':(cy&&contourCycle(cy.type)?'Q5':'Q203'); }
// Sides with a wall (Q347 to Q349 of 233): -1/+1 the negative/positive end of the
// main axis, -2/+2 of the secondary axis.
function faceWalls(cy){
  var walls={any:false};
  if(cy.type===233) ['Q347','Q348','Q349'].forEach(function(q){ if(cy[q]){ walls[cy[q]]=true; walls.any=true; } });
  return walls;
}
// 232 always roughs and finishes the floor when Q369 > 0; 233 follows Q215, and
// its side allowance is finished only at a wall (p. 229).
function faceWork(cy){
  var op=cy.type===233?cy.Q215:0, walls=faceWalls(cy);
  return {rough:op!==2,floor:op!==1&&cy.Q369>0,side:op!==1&&cy.Q368>0&&walls.any,walls:walls};
}

// Every move of one call of Cycle 232 or 233 at `start` (programmed coordinates),
// as {x, y, z, rapid, feed, vertical}. The parser plays the moves and the
// validator takes the end position from them. opts: toolCallFeed (FAUTO) and
// line (for the budget error). A problem that stops the cycle is in `error`.
function facePlan(cy,start,effR,tool,opts){
  opts=opts||{};
  var EPS=1e-6, f233=cy.type===233, s=cy.Q389, work=faceWork(cy), walls=work.walls;
  var out={moves:[],warnings:[],error:null,end:{x:start.x,y:start.y}};
  function mm(value){ return String(Math.round(value*1000)/1000)+' mm'; }
  function fail(msg){ out.error=msg; out.moves=[]; out.end={x:NaN,y:NaN}; return out; }
  var total=cy.Q227-cy.Q386, floor=cy.Q369, R=effR;
  if(!(total>EPS)) return out; // depth 0: not executed (pp. 230, 478); Q386 above Q227 is a range error
  if(!(R>0)) return fail('effective tool radius (R+DR) is '+mm(R)+', must be greater than 0');
  if(f233&&s===4&&walls.any) return fail('limits Q347 to Q349 are not possible with helical machining Q389=4');
  if(floor>total+EPS) return fail('the allowance for floor Q369 must not be greater than the depth Q227 - Q386');
  if(floor>=total-EPS&&floor>0){ // nothing to rough out, the floor finishing takes the whole depth
    if(!work.floor){ out.warnings.push('the allowance for floor Q369 is the whole depth \u2014 nothing is machined'); return out; }
    work.rough=false;
  }
  if(!work.rough&&!work.side&&!work.floor){
    out.warnings.push('Q215=2 finishes only the allowance for floor Q369 and, at a limit, the allowance for side Q368 \u2014 nothing is machined');
    return out;
  }

  // Start corner and local system.
  var ax=Math.abs(cy.Q218), ay=Math.abs(cy.Q219), sx=cy.Q218<0?-1:1, sy=cy.Q219<0?-1:1, cornerX, cornerY;
  if(!f233){ cornerX=cy.Q225; cornerY=cy.Q226; }
  else if(cy.Q367===undefined||cy.Q367===-1){ cornerX=start.x; cornerY=start.y; }
  else {
    var place=cy.Q367, minX=place===0?start.x-ax/2:(place===1||place===4?start.x:start.x-ax);
    var minY=place===0?start.y-ay/2:(place<3?start.y:start.y-ay);
    cornerX=sx>0?minX:minX+ax; cornerY=sy>0?minY:minY+ay;
  }
  var alongX=!f233||cy.Q350!==2, Lu=alongX?ax:ay, Wv=alongX?ay:ax;
  function at(u,v){ var a=alongX?u:v, b=alongX?v:u; return {x:cornerX+sx*a,y:cornerY+sy*b}; }
  var a0=walls[sx>0?-1:1], a1=walls[sx>0?1:-1], b0=walls[sy>0?-2:2], b1=walls[sy>0?2:-2];
  var wU0=!!(alongX?a0:b0), wU1=!!(alongX?a1:b1), wV0=!!(alongX?b0:a0), wV1=!!(alongX?b1:a1);

  // Stepover: Q370 x R; 232 reduces it by the corner radius R2 of the tool (p. 480).
  var base=R;
  if(!f233&&tool&&Number(tool.R2)>0) base=R-Math.max(0,Number(tool.R2)+(Number(tool.DR2)||0));
  if(!(base>EPS)) return fail('the corner radius R2 of the tool leaves no flat cutting width for the stepover Q370');
  var step=cy.Q370*base, infeed=cy.Q202, lcuts=tool&&tool.LCUTS>0?tool.LCUTS:Infinity;
  if(f233) infeed=Math.min(infeed,lcuts); // p. 230
  var q357=cy.Q357, clr=cycleQ(cy,200,2), safeZ=cy.Q227+clr, top=Math.max(safeZ,cy.Q227+cycleQ(cy,204,50));
  var side=f233?cy.Q368:0, rho=f233?cy.Q220:0;
  // Strategies 2 and 3 with a wall at a path end run as on p. 228.
  var limited=f233&&(s===2||s===3)&&(wU0||wU1);
  // Path ends: start point 1 lies R + Q357 before the surface; the end point
  // lies R + Q357 behind it (0, 2) or at its edge (1, 3), see pp. 226-227, 476-477.
  var uOut=-(R+q357), far=s===0||s===2?Lu+q357+R:(f233?Lu+q357:Lu), near=s===0?uOut:(f233?-q357:0);

  function rate(value){
    if(value==='FMAX') return {rapid:true};
    if(value==='FAUTO') value=opts.toolCallFeed;
    return value>=CYCLE_RAPID_FEED?{rapid:true}:{feed:value};
  }
  var RAPID={rapid:true}, mill=rate(cy.Q207), finish=rate(cy.Q385), pre=rate(cy.Q253);
  var millOk=mill.rapid||mill.feed>0;

  var cur={x:start.x,y:start.y,z:start.z||0}, moves=out.moves, lu=null, lv=null;
  function push(p,z,how,vertical){
    if(Math.abs(p.x-cur.x)+Math.abs(p.y-cur.y)+Math.abs(z-cur.z)<EPS) return;
    if(moves.length>=PROGRAM_SEGMENT_LIMIT) throw programBudgetError(opts.line);
    moves.push({x:p.x,y:p.y,z:z,rapid:!!how.rapid,feed:how.rapid?9999:how.feed,vertical:!!vertical});
    cur={x:p.x,y:p.y,z:z};
  }
  function go(u,v,how){ push(at(u,v),cur.z,how,false); lu=u; lv=v; }
  function toZ(z,how){ push(cur,z,how,true); }
  function above(z){ return Math.min(safeZ,z+clr); }
  function arc(cu,cv,r,from,to,how){
    if(r<EPS) return;
    var n=Math.max(4,Math.ceil(cycleArcSegments(r)*Math.abs(to-from)/(2*Math.PI)));
    for(var k=1;k<=n;k++){ var t=from+(to-from)*k/n; go(cu+r*Math.cos(t),cv+r*Math.sin(t),how); }
  }
  // Back to start point 1 at FMAX, at the set-up clearance above Q227 (outside
  // the surface the blank may still stand up to Q227).
  function home(p){ go(p.u,p.v,RAPID); }
  // Cross positions of the paths, with the allowance a at a wall. On an open side
  // the tool center runs along the edge.
  function rows(a){
    var lo=wV0?R+a:0, hi=wV1?Wv-R-a:Wv;
    if(hi<lo-EPS||(wU0&&wU1&&Lu-2*(R+a)<-EPS)) return null;
    hi=Math.max(lo,hi);
    var n=hi-lo>EPS?Math.ceil((hi-lo)/step-1e-9):0, list=[];
    if(n>=PROGRAM_SEGMENT_LIMIT) throw programBudgetError(opts.line);
    for(var i=0;i<=n;i++) list.push(n?lo+(hi-lo)*i/n:lo);
    return list;
  }
  if(!rows(work.rough?side:0)){
    return fail('the tool (\u00d8 '+mm(2*R)+') is too large for the surface between the limits'+(work.rough&&side>0?' with the allowance Q368':''));
  }
  // Start point 1. Beside a wall the tool plunges on the open side of the first
  // path; in a corner between two walls it plunges into the material.
  function startPoint(a,r){
    var v0=rows(a)[0];
    if(!wU0||s===4) return {u:uOut,v:s===4?0:v0};
    if(wV0) return {u:R+a,v:v0};
    return {u:R+a,v:v0-Math.max(r,R+q357)};
  }
  if(wU0&&wV0) out.warnings.push('the limits enclose the start corner \u2014 the tool plunges into the material there');

  // Helical machining (Q389 = 4, p. 229): rectangles inwards with a constant
  // stepover, entered tangentially from start point 1, ending on the center line.
  function spiral(how){
    var tmax=Math.min(Lu,Wv)/2, n=Math.ceil(tmax/step-1e-9), d=tmax/n;
    if(n*4>=PROGRAM_SEGMENT_LIMIT) throw programBudgetError(opts.line);
    for(var i=0;i<n;i++){
      var t=i*d;
      go(Lu-t,t,how); go(Lu-t,Wv-t,how); go(t,Wv-t,how); go(t,t+d,how);
    }
    go(Lu-tmax,tmax,how); go(Lu-tmax,Wv-tmax,how);
  }
  // One infeed of 233 at the level z from start point 1, back there at the end.
  // before: height of the material around the tool, the level above this one.
  function level233(z,how,a,descend,before){
    var vs=rows(a), n=vs.length-1, P;
    if(limited){
      var uS=wU0?R+a:uOut, uE=wU1?Lu-R-a:far;
      var r=Math.max(0,Math.min(rho,(uE-uS)/(wU0&&wU1?2:1)));
      var rowR=function(i){ return wV0?Math.min(r,vs[i]-vs[0]):r; };
      P=startPoint(a,r);
      home(P); toZ(z,descend);
      for(var i=0;i<=n;i++){
        var ri=rowR(i);
        // Approach and departure on arcs of Q220 at a wall (p. 228).
        if(wU0){ go(uS,vs[i]-ri,how); arc(uS+ri,vs[i]-ri,ri,Math.PI,Math.PI/2,how); }
        if(wU1){ go(uE-ri,vs[i],how); arc(uE-ri,vs[i]-ri,ri,Math.PI/2,0,how); }
        else go(uE,vs[i],how);
        // Beside a wall the step to the next path lies in the material: never at FMAX (p. 232).
        // The arc left a corner at the start wall, so the last Q220 of the way back too.
        if(i<n){
          var slow=wU0&&pre.rapid?mill:pre;
          if(slow!==pre) go(uS+ri,lv,pre);
          go(uS,lv,slow); go(uS,vs[i+1]-(wU0?rowR(i+1):0),slow);
        }
      }
    } else {
      P=startPoint(a,0);
      home(P); toZ(z,descend);
      if(s===4) spiral(how);
      else {
        var turnS=wU0?R+a:near, turnE=wU1?Lu-R-a:far;
        if(wU0) go(turnS,vs[0],how);
        for(var j=0;j<=n;j++){
          // Back at FMAX across paths that still stand at the level before: Q200 above
          // that level. The manual (p. 227) says "above the current infeed depth", which
          // would hit them when Q202 is larger than Q200; to be checked on a machine.
          if(s>=2&&j){ toZ(above(before),RAPID); go(uOut,vs[j],RAPID); toZ(z,pre); }
          go(s<2&&j%2?turnS:turnE,vs[j],how);
          // Meander: stepover outside at Q253 (Q389 = 0), else in the material.
          if(s<2&&j<n) go(lu,vs[j+1],s===0&&(j%2?!wU0:!wU1)?pre:how);
        }
      }
    }
    toZ(safeZ,RAPID);
    return P;
  }
  // Side finishing of 233 at every wall (p. 229): from the allowance to the
  // finished wall and along it, Q338 per infeed down to the floor allowance.
  function sideFinish(bottom){
    var height=cy.Q227-bottom, st=Math.min(cy.Q338>0?cy.Q338:height,lcuts), zs=[];
    for(var done=0;done<height-EPS;){ done=Math.min(height,done+st); zs.push(cy.Q227-done); }
    var list=[];
    if(wV0) list.push({cross:true,at:0,dir:1});
    if(wV1) list.push({cross:true,at:Wv,dir:-1});
    if(wU0) list.push({cross:false,at:0,dir:1});
    if(wU1) list.push({cross:false,at:Lu,dir:-1});
    if(list.length*zs.length*6>=PROGRAM_SEGMENT_LIMIT) throw programBudgetError(opts.line);
    list.forEach(function(w){
      // Along the wall: to R before another wall, R + Q357 beyond an open end.
      var len=w.cross?Lu:Wv, w0=w.cross?wU0:wV0, w1=w.cross?wU1:wV1;
      var s0=w0?R:-(R+q357), s1=w1?len-R:len+R+q357, p0=w0?R+side:s0, p1=w1?len-R-side:s1;
      var fin=w.at+w.dir*R, off=w.at+w.dir*(R+side);
      function to(along,normal,how){ if(w.cross) go(along,normal,how); else go(normal,along,how); }
      zs.forEach(function(z){
        to(p0,off,RAPID); toZ(z,pre);
        to(s0,fin,finish); to(s1,fin,finish); to(p1,off,finish);
        toZ(safeZ,RAPID);
      });
    });
  }

  var roughDepth=total-(floor>0?floor:0), count=infeed>0?Math.ceil(roughDepth/infeed-1e-9):1, zs=[];
  if(count>=PROGRAM_SEGMENT_LIMIT) throw programBudgetError(opts.line);
  for(var k=1;k<=count;k++) zs.push(cy.Q227-roughDepth*k/count);
  if(f233){
    // From the current position to start point 1 in the plane, then to the set-up
    // clearance (p. 226); later infeeds start there at Q253 (Q207 beside a wall).
    var first=startPoint(work.rough?side:0,0), last=first;
    push(at(first.u,first.v),cur.z,RAPID,false); lu=first.u; lv=first.v;
    toZ(safeZ,RAPID);
    var started=false;
    var descendRate=function(){ var d=(!started||limited)&&millOk?mill:pre; started=true; return d; };
    if(work.rough) zs.forEach(function(z,zi){ last=level233(z,mill,side,descendRate(),zi?zs[zi-1]:cy.Q227); });
    if(work.side){ sideFinish(cy.Q386+(floor>0?floor:0)); started=true; }
    if(work.floor) last=level233(cy.Q386,finish,0,descendRate(),cy.Q386+floor);
    if(limited){
      // To the 2nd set-up clearance, then back to the position before the cycle (p. 228).
      toZ(top,RAPID); push({x:start.x,y:start.y},top,RAPID,false);
      out.end={x:start.x,y:start.y};
    } else {
      if(work.side&&!work.floor) last=startPoint(0,0);
      home(last); toZ(top,RAPID);
      out.end=at(last.u,last.v);
    }
    return out;
  }

  // Cycle 232: start point 1 with the positioning logic of p. 476, then each
  // infeed machines the surface in the reverse order of the one before.
  var vs=rows(0), n=vs.length-1, P={u:uOut,v:vs[0]}, levels=zs.map(function(z){ return {z:z,how:mill}; });
  if(floor>0) levels.push({z:cy.Q386,how:finish});
  if(cur.z>top+EPS){ push(at(P.u,P.v),cur.z,RAPID,false); toZ(safeZ,RAPID); }
  else { toZ(top,RAPID); push(at(P.u,P.v),top,RAPID,false); toZ(safeZ,RAPID); }
  lu=P.u; lv=P.v;
  var paths=[];
  for(var i=0;i<=n;i++) paths.push({i:i,d:s===2||i%2===0?1:-1});
  if(levels.length*paths.length*4>=PROGRAM_SEGMENT_LIMIT) throw programBudgetError(opts.line);
  levels.forEach(function(level,li){
    var list=li%2?paths.slice().reverse().map(function(p){ return {i:p.i,d:-p.d}; }):paths;
    toZ(level.z,li&&s===1?level.how:pre);
    list.forEach(function(p,j){
      var v=vs[p.i];
      if(s===2&&j){ toZ(above(level.z),RAPID); go(p.d>0?uOut:far,v,pre); toZ(level.z,pre); }
      else if(j) go(lu,v,s===0?pre:level.how);
      go(p.d>0?far:(s===2?uOut:near),v,level.how);
    });
  });
  toZ(top,RAPID);
  out.end=at(lu,lv);
  return out;
}

// Where Cycle 232 or 233 leaves the tool; NaN when the call is rejected.
function faceEndPoint(cy,start,effR,tool){
  var unknown={x:NaN,y:NaN,z:0};
  var unusable=cycleRangeIssues(cy).length||CYCLE_Q_PARAMS[cy.type].required.some(function(q){ return typeof cy[q]!=='number'&&cy[q]!=='FAUTO'&&cy[q]!=='FMAX'; });
  if(unusable) return unknown;
  try{
    var plan=facePlan(cy,{x:start.x,y:start.y,z:0},effR,tool,{});
    return plan.error?unknown:{x:plan.end.x,y:plan.end.y,z:0};
  } catch(e){ return unknown; }
}

// Points of the patterns 220 (p. 264) and 221 (p. 266-268, rows back and forth).
function patternCount(cy){ return cy.type===220?cy.Q241:cy.Q242*cy.Q243; }

function patternAngleStep(cy){
  if(cy.Q247) return cy.Q247;
  var span=cy.Q246-cy.Q245, full=Math.abs(span-Math.round(span/360)*360)<1e-9;
  return cy.Q241>1?span/(full?cy.Q241:cy.Q241-1):0;
}

function patternPoint(cy,index){
  if(cy.type===220)
    return transformPoint(buildTransform(['shift','rotation'],{x:cy.Q216,y:cy.Q217,z:0},null,cy.Q245+index*patternAngleStep(cy)),
      {x:cy.Q244/2,y:0,z:0});
  var row=Math.floor(index/cy.Q242), column=index%cy.Q242;
  if(row%2) column=cy.Q242-1-column;
  return transformPoint(buildTransform(['shift','rotation'],{x:cy.Q225,y:cy.Q226,z:0},null,cy.Q224),
    {x:column*cy.Q237,y:row*cy.Q238,z:0});
}

var PROGRAM_SEGMENT_LIMIT=100000;
var PROGRAM_LINE_LIMIT=20000;
function programBudgetError(line,msg){
  var e=new Error(msg||'Program exceeds the '+PROGRAM_SEGMENT_LIMIT+' segment/iteration budget — reduce cycle passes or split the program');
  e.programBudget=true; e.srcLine=line||0; return e;
}

function checkProgramSegmentCapacity(count,line){
  if(!isFinite(count)||count>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(line);
}

function parseProgram(code){
  try {
    var result=parseProgramBounded(code);
    if(result.compat) result.problems=softenCompatProblems(result.problems,result.compat);
    return result;
  }
  catch(e){
    if(!e.programBudget) throw e;
    var p={line:e.srcLine,sev:'err',msg:e.message};
    if(typeof probs!=='undefined') pushParseProblem(probs,p);
    // Reject the whole path: a truncated program must not look complete.
    return {blkMin:{x:0,y:0,z:0},blkMax:{x:100,y:80,z:40},blkCyl:null,
      hasStock:false,sub:[],problems:[p],totalBlocks:0,qSnapshots:[null],start:{x:0,y:0,z:90}};
  }
}

function resolveQLine(line, qVars){
  // Don't resolve the LHS of a Q assignment (Q1 = ...) or of a cycle row (Q208 FMAX)
  var assignMatch = line.match(/^(Q\d+\s*=?\s*)(.*)/i);
  if(assignMatch){
    // Only resolve RHS
    return assignMatch[1] + resolveQLineExpr(assignMatch[2], qVars);
  }
  return resolveQLineExpr(line, qVars);
}

function resolveQLineExpr(line, qVars){
  return line.replace(/([+-]?)Q(\d+)(?!\d|\s*=)/gi, function(m, sign, n){ // not Q200=... in a CYCL DEF row
    var v = qVars[parseInt(n)];
    if(v === undefined) return m;
    var num = parseFloat(v);
    if(sign === '-') num = -num;
    var text = qNumberText(num);
    return (text.charAt(0) === '-' ? '' : '+') + text;
  });
}

// Plain decimal text for a substituted Q value. String(3.06e-15) would leave
// an exponent in the NC block, which the coordinate regexes cut at "e" and
// read as 3.06 mm. Nine decimals is far below any machine resolution.
function qNumberText(num){
  if(!isFinite(num)) return String(num);
  var s = num.toFixed(9).replace(/\.?0+$/,'');
  return (s === '-0') ? '0' : s;
}

// Cycle Q-parameter access that respects an explicit zero (NOTES rule #2).
// `Q || default` silently drops a meaningful 0 (e.g. Q201=0 depth, Q204=0 2nd
// clearance); this helper only falls back when the parameter is genuinely
// absent. Kept tiny and side-effect free, and used only where the meaning of
// zero and of the default both match the Heidenhain documentation.
function cycleQ(cy, num, def){
  var v = cy ? cy['Q'+num] : undefined;
  return (v !== undefined && v !== null) ? v : def;
}

// One deterministic grid planner owns both live cutting and Refine. A fixed
// BLK FORM side limit is a poor memory guard: a long, thin blank can be cheap
// while a smaller cube can be expensive. Keep the requested isotropic detail
// whenever it fits, then binary-search the smallest coarser cell whose rounded
// dimensions stay inside the browser budget.
var LIVE_VOXEL_BUDGET = 24000000;
var REFINE_VOXEL_BUDGET = 64000000;

function planVoxelGrid(w,d,h,targetResolution,cellCap,budget){
  var vals=[w,d,h,targetResolution,cellCap,budget];
  for(var vi=0;vi<vals.length;vi++) if(!isFinite(vals[vi])) return null;
  if(w<=0||d<=0||h<=0||targetResolution<2||cellCap<=0||budget<64) return null;
  var maxDim=Math.max(w,d,h);
  var detailCell=Math.min(maxDim/(targetResolution-1),cellCap);
  if(!isFinite(detailCell)||detailCell<=0) return null;
  function atCell(cell){
    var nx=Math.max(4,Math.round(w/cell)+1);
    var ny=Math.max(4,Math.round(d/cell)+1);
    var nz=Math.max(4,Math.round(h/cell)+1);
    return {cell:cell,nx:nx,ny:ny,nz:nz,total:nx*ny*nz};
  }
  var plan=atCell(detailCell);
  var limited=plan.total>budget;
  if(limited){
    var low=detailCell, high=maxDim;
    // `high=maxDim` always produces the 4x4x4 minimum grid, so the upper
    // bound is known to fit. Fixed iterations make the result reproducible.
    for(var bi=0;bi<56;bi++){
      var mid=(low+high)/2;
      if(atCell(mid).total>budget) low=mid;
      else high=mid;
    }
    plan=atCell(high);
  }
  plan.detailCell=detailCell;
  plan.effectiveCell=Math.max(w/(plan.nx-1),d/(plan.ny-1),h/(plan.nz-1));
  plan.limited=limited;
  plan.budget=budget;
  return plan;
}

function planLiveVoxelGrid(w,d,h,quality){
  quality=Math.max(0,Math.min(2,quality===undefined?1:quality));
  return planVoxelGrid(w,d,h,[100,150,200][quality],[1.0,0.7,0.5][quality],LIVE_VOXEL_BUDGET);
}

function planRefineVoxelGrid(w,d,h,quality){
  quality=Math.max(0,Math.min(2,quality===undefined?1:quality));
  return planVoxelGrid(w,d,h,[300,400,500][quality],[0.5,0.4,0.3][quality],REFINE_VOXEL_BUDGET);
}

// Effective radius compensation, exactly like the real control:
//   R(table) + DR(table) + DR(TOOL CALL)
// This single value drives BOTH the final wall path and the radial stepover in
// cycles, so a programmed DR can never make the two disagree. The physical
// voxel tool shape (vxCut) still uses table geometry only — a programmed DR is
// a path allowance, it must not inflate the mesh.
function effectiveCompRadius(tool, drPgm){
  if(!tool) return TOOL_R;
  return (tool.R || 0) + (tool.DR || 0) + (drPgm || 0);
}

// Q parameters that the control itself fills (Klartext pp. 333-336): Q108 tool radius,
// Q109 tool axis, Q110 spindle, Q111 coolant, Q113 unit of measure, Q114 tool length
// and Q120 to Q122 rotary axes, which the simulator keeps at 0. What the PLC or a
// touch probe would set has no value here. QR parameters keep their value on the
// control after the program ends; the simulator starts them with 0.
// The returned function takes every executed block, with its Q values resolved.
var CONTROL_Q=[108,109,110,111,113,114,120,121,122];
function controlQTracker(q,lines){
  var tool=null, dl=0, dr=0;
  q[109]=q[110]=-1; q[111]=q[113]=q[120]=q[121]=q[122]=0;
  lines.forEach(function(text){
    if(text.indexOf('Q92')>=0) (text.match(/Q92\d{5}(?!\d)/g)||[]).forEach(function(name){ q[+name.slice(1)]=0; });
  });
  return function(u){
    if(u.indexOf('TOOL CALL')===0){
      var number=u.match(/^TOOL CALL (\d+)/), l=u.match(/\sDL([+-]?\d+(?:\.\d+)?)/), r=u.match(/\sDR([+-]?\d+(?:\.\d+)?)/);
      if(number){
        dl=dr=0;
        tool=typeof getToolByNum==='function'?getToolByNum(resolveParserToolCall(+number[1]).toolNum):null;
      }
      if(l) dl=+l[1];
      if(r) dr=+r[1];
      if(!tool) return;
      q[108]=effectiveCompRadius(tool,dr); q[109]=2; q[114]=(tool.L||0)+(tool.DL||0)+dl;
    } else (u.match(/(?:^|\s)M\d+(?=\s|$)/g)||[]).forEach(function(code){
      var n=+code.trim().slice(1);
      if(n===3||n===13) q[110]=0; else if(n===4||n===14) q[110]=1;
      else if((n===5||n===0||n===2||n===6||n===30)&&(q[110]===0||q[110]===1)) q[110]+=2;
      if(n===8||n===13||n===14) q[111]=1; else if(n===9||n===0||n===2||n===30) q[111]=0;
    });
  };
}
// Reason behind "Q160 has no value assigned".
function controlQHint(number){
  return number>=100&&number<=199?' (the control or a touch probe sets it, the simulator does not)':'';
}

// TOOL CALL without a number or name, for example TOOL CALL S5000 or TOOL CALL DL+0.1.
var SPEED_CALL=/^TOOL CALL(?: Z)?(?: (?:S|F|DL|DR)[+-]?\d+(?:\.\d*)?)+$/;
// TOOL CALL Q5 Z SQ6: tool number and speed as Q parameters, written without a sign.
function resolveToolCallQ(u,q){
  if(u.indexOf('TOOL CALL')!==0||u.indexOf('Q')<0) return u;
  return u.replace(/(^TOOL CALL |\sS)\+?Q(\d+)(?=\s|$)/g,function(m,word,n){
    return q[+n]>=0?word+qNumberText(q[+n]):m;
  });
}
function speedCallText(u,toolNum){
  return u.replace(/^TOOL CALL(?: Z)?/,'TOOL CALL '+toolNum+' Z');
}

// Parser tests and lightweight embeds can load this module without the full
// Tool Table UI module, so keep a small compatibility resolver here.
function resolveParserToolCall(n){
  if(typeof resolveToolCall==='function') return resolveToolCall(n);
  var requested=typeof getToolByNum==='function' ? getToolByNum(n) : null;
  if(!requested) return {requested:n,tool:null,toolNum:n,replacement:false,locked:false};
  if(!requested.TL) return {requested:n,tool:requested,toolNum:n,replacement:false,locked:false};
  var replacement=requested.RT && typeof getToolByNum==='function' ? getToolByNum(requested.RT) : null;
  if(replacement && replacement.T===requested.RT && !replacement.TL) return {requested:n,tool:replacement,toolNum:replacement.T,replacement:true,locked:true};
  return {requested:n,tool:requested,toolNum:n,replacement:false,locked:true};
}

// TNC 640 M-function grammar shared by static validation and simulation.
// A block may hold up to four M functions; the guided editor deliberately exposes
// two. Parameters belong to the M function that precedes them and therefore
// stay after the first M token at the end of a positioning block.
var TNC640_STANDARD_M = {
  0:1,1:1,2:1,3:1,4:1,5:1,6:1,8:1,9:1,13:1,14:1,30:1,
  89:1,91:1,92:1,94:1,97:1,98:1,99:1,101:1,102:1,103:1,
  107:1,108:1,109:1,110:1,111:1,116:1,117:1,118:1,120:1,
  126:1,127:1,128:1,129:1,130:1,134:1,135:1,136:1,137:1,
  138:1,140:1,141:1,143:1,144:1,145:1,148:1,149:1,197:1
};
// Modal M functions that exclude each other share a group.
var MODAL_M_GROUPS = {101:1,102:1,103:2,107:3,108:3,109:4,110:4,111:4,116:5,117:5,118:6,120:7,126:8,127:8,128:9,129:9,
  136:10,137:10,138:11,144:12,145:12,148:13,149:13,89:14,99:14};
var MODAL_M_CANCEL = {102:1,108:1,111:1,117:1,127:1,129:1,137:1,145:1,149:1,99:1};
var TNC640_FULLY_SIMULATED_M = {
  0:1,2:1,3:1,4:1,5:1,7:1,8:1,9:1,13:1,14:1,30:1,89:1,99:1
};

function mFunctionParameterIssue(code, params){
  var ok=true, msg='';
  if(code===103){
    ok=params.length===0 || (params.length===1 && /^F\+?\d+(?:\.\d+)?$/.test(params[0]));
    msg='M103 accepts an optional F percentage, e.g. M103 F20';
  } else if(code===118){
    ok=params.every(function(t){ return /^[XYZABC][+-]?\d+(?:\.\d+)?$/.test(t); });
    msg='M118 accepts axis values, e.g. M118 X1 Y1 B5';
  } else if(code===120){
    ok=params.length===0 || (params.length===1 && /^LA(?:[0-9]|[1-9][0-9])$/.test(params[0]));
    msg='M120 accepts optional LA0 to LA99';
  } else if(code===128){
    ok=params.length===0 || (params.length===1 && /^F\+?\d+(?:\.\d+)?$/.test(params[0]));
    msg='M128 accepts an optional F value';
  } else if(code===138){
    ok=params.every(function(t){ return /^[ABC]$/.test(t); });
    msg='M138 accepts rotary-axis letters A, B and/or C';
  } else if(code===140){
    ok=params.length>=2 && params[0]==='MB' &&
      (/^(?:MAX|[+-]?\d+(?:\.\d+)?)$/.test(params[1])) &&
      (params.length===2 || (params.length===3 && /^F\+?\d+(?:\.\d+)?$/.test(params[2])));
    msg='M140 requires MB plus a distance or MAX, optionally followed by F';
  } else if(code===197){
    ok=params.length===1 && /^DL\+?\d+(?:\.\d+)?$/.test(params[0]);
    msg='M197 requires DL, e.g. M197 DL0.876';
  } else if(params.length){
    ok=false;
    msg='M'+code+' does not use parameters known to the TNC 640 validator';
  }
  return ok ? null : msg;
}

function analyzeMFunctionTail(tokens, firstToken){
  var result={motionTokens:tokens.slice(),groups:[],codes:[],issues:[],firstM:-1};
  for(var i=firstToken;i<tokens.length;i++){
    if(/^M\d+$/.test(tokens[i])){ result.firstM=i; break; }
  }
  if(result.firstM<0) return result;
  result.motionTokens=tokens.slice(0,result.firstM);
  var group=null;
  for(var ti=result.firstM;ti<tokens.length;ti++){
    var tok=tokens[ti];
    if(/^M\d+$/.test(tok)){
      group={code:parseInt(tok.slice(1),10),token:tok,params:[]};
      result.groups.push(group);
      result.codes.push(tok);
    } else if(group){
      group.params.push(tok);
    }
  }
  if(result.groups.length>4)
    result.issues.push({sev:'err',msg:'At most four M functions are permitted in one block'});
  for(var gi=0;gi<result.groups.length;gi++){
    var g=result.groups[gi];
    var paramIssue=mFunctionParameterIssue(g.code,g.params);
    if(paramIssue){
      if(!TNC640_STANDARD_M[g.code] && g.params.length)
        result.issues.push({sev:'warn',msg:'Parameters of machine-specific M'+g.code+' are not validated or simulated'});
      else
        result.issues.push({sev:'err',msg:paramIssue});
    }
  }
  return result;
}

function positioningTextBeforeM(lineText){
  var tokens=String(lineText||'').trim().split(/\s+/);
  var analyzed=analyzeMFunctionTail(tokens,1);
  return analyzed.motionTokens.join(' ');
}

function normalizePositioningFeedText(lineText){
  // Official TNC 640 conversational programs render the TOOL CALL feed
  // selection as "F AUTO". Normalize that documented two-token form before
  // positioning blocks are tokenized so validation and simulation agree.
  return String(lineText||'').replace(/\bF\s+AUTO\b/gi,'FAUTO');
}

function normalizeNcBlockWhitespace(lineText){
  // Whitespace separates words in Klartext blocks; repeated spaces or tabs
  // do not change their meaning. Normalize outside comments before matching
  // multi-word commands such as BEGIN PGM, TOOL CALL, BLK FORM and CYCL DEF.
  // The manual also prints labels without a space (LBL1, p. 365).
  return String(lineText||'').replace(/^\uFEFF/,'').replace(/[ \t]+/g,' ').trim()
    .replace(/^((?:CALL )?LBL)(?=\d|Q)/i,'$1 ')
    .replace(/^((?:CALL )?LBL )0+(?=\d)/i,'$1'); // LBL 01 is LBL 1
}

function cycleAutoFeedParameter(cycleNum,qName){
  if(cycleNum===25) return qName==='Q11'||qName==='Q12';
  if(cycleNum===21) return qName==='Q11';
  if(cycleNum===22) return qName==='Q11'||qName==='Q12'||qName==='Q19'||qName==='Q208';
  if(cycleNum===23) return qName==='Q11'||qName==='Q12'||qName==='Q208';
  if(cycleNum===24) return qName==='Q11'||qName==='Q12';
  if(faceCycle(cycleNum)) return qName==='Q207'||qName==='Q385'||qName==='Q253';
  if(cycleNum===251||cycleNum===252||cycleNum===253||cycleNum===256||cycleNum===257) return qName==='Q206'||qName==='Q207'||qName==='Q385';
  if(cycleNum===203) return qName==='Q206'||qName==='Q208';
  if(cycleNum===205) return qName==='Q206'||qName==='Q208'||qName==='Q253'||qName==='Q373';
  if(cycleNum===240) return qName==='Q206'||qName==='Q253';
  if(cycleNum===201) return qName==='Q206'||qName==='Q208';
  return (cycleNum===200||cycleNum===206||cycleNum===208) && qName==='Q206';
}

// Feeds of the drilling cycles, the plunging feed of the studs, the pre-positioning
// feed of the face milling cycles and the retraction feed of Cycles 22 and 23 that the manual
// also allows as FMAX (pp. 92, 102, 103, 125, 211, 216, 232, 295, 299, 480). Elsewhere FMAX stays an
// error in the validator.
function cycleRapidParameter(cycleNum,qName){
  if(cycleNum===201||cycleNum===203||cycleNum===22||cycleNum===23) return qName==='Q208'; // 201: p. 83
  if(faceCycle(cycleNum)) return qName==='Q253';
  if(cycleNum===256||cycleNum===257) return qName==='Q206';
  if(cycleNum===205) return qName==='Q208'||qName==='Q253'||qName==='Q373';
  return cycleNum===240&&qName==='Q253';
}

// Number of the parameter (13, 18, 438) that a row gives as a tool name (QS18), or 0.
function cycleToolName(cycleNum,text){
  var m=String(text||'').match(/^QS(13|18|438)\s*=/), number=m?parseInt(m[1],10):0;
  return number===(cycleNum===21?13:cycleNum===24?438:cycleNum===22||cycleNum===25?18:-1)?number:0;
}

// Cycles 207 and 209 tap without a floating tap holder: the control synchronizes
// spindle and feed (feed = pitch x S), so they need S of the TOOL CALL.
function rigidTapping(cycleNum){
  return cycleNum===207||cycleNum===209;
}

// Parser value of FMAX in a cycle row. Older cycles keep reading it as 9999
// (the validator rejects it); in the drilling cycles it is no number at all.
function cycleRapidValue(cycleNum,qName){
  if(cycleRapidParameter(cycleNum,qName)) return 'FMAX';
  return contourCycle(cycleNum)||cycleNum===20||cycleNum===203||cycleNum===205||cycleNum===206||cycleNum===207||cycleNum===240||cycleNum===256||cycleNum===257||faceCycle(cycleNum)?NaN:9999;
}

// The parameter whose sign gives the working direction: Q201, or the centering
// diameter Q344 of Cycle 240 with Q343=1 (p. 123).
function cycleDepthParameter(cy){
  return cy&&cy.type===240&&cy.Q343===1?'Q344':'Q201';
}
// Infeeds of Cycles 203 and 205 as depths below the start of drilling, the last
// one is `total`. Q202=0 or Q202 >= total drills in one infeed. Each later
// infeed is Q212 smaller, but not smaller than Q205 (p. 89: 5, 4, 3, 3 for Q202=5,
// Q212=1, Q205=3) and never 0; an infeed never grows through Q205.
function drillInfeeds(total,q202,q212,q205,line){
  var list=[], done=0, step=q202>0?q202:total;
  while(done<total-1e-9){
    done=Math.min(total,done+step); list.push(done);
    if(list.length>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(line);
    if(q212>0){
      var next=Math.max(step-q212,Math.min(q205,step));
      if(next>1e-9) step=next;
    }
  }
  return list;
}

// Playback and the time estimate move FMAX at 20000 mm/min; a cycle feed at or
// above it (Q208=+99999 in the manual's examples) is a rapid move.
var CYCLE_RAPID_FEED=20000;

function cycleDepthSignMessage(name,value){
  return name==='Q344'?'Q344 centering diameter must be negative (below surface), got +'+value
    :'Q201 depth must be negative (below surface), got +'+value;
}

function validateProgram(code, liveEdit){
  // liveEdit=true suppresses radius-compensation completeness checks (a contour
  // that is still active because R0 has not been typed yet). While editing, an
  // in-progress RL/RR contour is normal and must not nag; those checks run at
  // simulation start instead (Run/Step pass liveEdit=false). Defaults to full
  // validation when called directly.
  // Real Heidenhain .H files (as exported by the control) prefix every block
  // with its block number, e.g. "12 TOOL CALL 5 Z S2000". Strip it so all the
  // startsWith-style keyword checks below (BEGIN PGM, LBL, CYCL DEF, ...) work
  // the same whether the program was typed fresh or imported from a machine.
  code = code.replace(/(\d),(\d)/g,'$1.$2');
  code = code.replace(/^[ \t]*\d+[ \t]+/gm, '');
  // Real programs: equivalent syntax rewritten, unsupported blocks emptied row by row.
  var compat = typeof adaptProgram==='function' ? adaptProgram(code) : null;
  if(compat) code = compat.code;
  var lines = code.split('\n');
  var probs = compat ? compat.notes.slice() : [];
  function rejectUnknownTokens(tokens,start,allowed,line){
    for(var ti=start;ti<tokens.length;ti++){
      var accepted=false;
      for(var pi=0;pi<allowed.length;pi++) if(allowed[pi].test(tokens[ti])){accepted=true;break;}
      if(!accepted) probs.push({line:line,sev:'err',msg:'Unsupported token "'+tokens[ti]+'" in this block'});
    }
  }
  function rejectDuplicateFields(tokens,start,line){
    var seen={};
    for(var di=start;di<tokens.length;di++){
      var token=tokens[di], key='', label='';
      var axis=token.match(/^I?([XYZ])(?=[+-]?\d)/);
      if(axis){ key='axis-'+axis[1]; label='coordinate '+axis[1]; }
      else if(/^F(?:MAX|AUTO|\+?\d)/.test(token)){ key='feed'; label='feed'; }
      else if(/^(?:RL|RR|R0)$/.test(token)){ key='radius-comp'; label='radius compensation'; }
      else if(/^DR[+-]$/.test(token)){ key='direction'; label='rotation direction DR'; }
      else if(/^R[+-]?\d/.test(token)){ key='radius'; label='circle radius R'; }
      else if(/^LEN[+-]?\d/.test(token)){ key='length'; label='length LEN'; }
      else if(/^CCA[+-]?\d/.test(token)){ key='center-angle'; label='center angle CCA'; }
      else if(/^LIN_[XYZABC][+-]?\d/.test(token)){ key='linear-superposition'; label='linear superposition'; }
      else if(/^I?PR[+-]?\d/.test(token)){ key='polar-radius'; label='polar radius PR/IPR'; }
      else if(/^(?:PA|IPA)[+-]?\d/.test(token)){ key='polar-angle'; label='polar angle PA/IPA'; }
      if(!key) continue;
      if(seen[key]) probs.push({line:line,sev:'err',msg:'Ambiguous block \u2014 '+label+' is programmed more than once'});
      else seen[key]=true;
    }
  }
  function validatePositioningFeed(tokens,line){
    for(var fi=1;fi<tokens.length;fi++){
      if(/^F/.test(tokens[fi])&&tokens[fi]!=='FMAX'&&tokens[fi]!=='FAUTO'){
        var strict=tokens[fi].match(/^F\+?(\d+(?:\.\d+)?)$/);
        if(!strict||parseFloat(strict[1])<=0)
          probs.push({line:line,sev:'err',msg:'Feed must be FMAX, FAUTO, or a number greater than 0'});
      }
    }
  }
  function validateMTail(mInfo,line,blockKind){
    for(var ii=0;ii<mInfo.issues.length;ii++)
      probs.push({line:line,sev:mInfo.issues[ii].sev,msg:mInfo.issues[ii].msg});
    for(var gi=0;gi<mInfo.groups.length;gi++){
      var g=mInfo.groups[gi], n=g.code;
      // M99 may also stand alone (Klartext p. 402) or beside other M functions.
      var callBlock=blockKind==='positioning'||(n===99&&blockKind==='standalone');
      if((n===89||n===99)&&!callBlock)
        probs.push({line:line,sev:'err',msg:'M'+n+' must be programmed at the end of a positioning block'});
      if((n===89||n===99)&&callBlock&&!hasCycleDef&&!valSkippedCycle)
        probs.push({line:line,sev:'err',msg:'M'+n+' without a defined cycle \u2014 CYCL DEF missing'});
      if((n===91||n===92||n===130)&&blockKind==='standalone')
        probs.push({line:line,sev:'err',msg:'M'+n+' is effective only inside a positioning block'});
      if(n===1)
        probs.push({line:line,sev:'warn',msg:'M1 is valid, but optional-stop mode is not simulated'});
      else if(n===6)
        probs.push({line:line,sev:'warn',msg:'M6 is valid; TNC Sim stops the spindle/program but does not perform a machine-specific tool change'});
      else if(!TNC640_FULLY_SIMULATED_M[n]){
        if((n===91||n===92)&&compat&&compat.notes.some(function(note){ return note.line===line&&note.msg.indexOf('M'+n+':')===0; })) continue; // reported with what it does
        if(TNC640_STANDARD_M[n])
          probs.push({line:line,sev:'warn',msg:'M'+n+' is valid TNC 640 syntax, but its machine effect is not simulated'});
        else
          probs.push({line:line,sev:'warn',msg:'Machine-specific M'+n+' is accepted, but its effect is not simulated'});
      }
    }
  }
  // M99 calls the cycle once, M89 after this and every later positioning block
  // until M99 or a new CYCL DEF (cycles manual p. 52). Cycles run with R0.
  function validateCycleCallByM(codes,line){
    var m89=codes.indexOf('M89')>=0, m99=codes.indexOf('M99')>=0;
    var callsCycle=hasCycleDef&&(m89||m99||valModalCycle);
    if(m89) valModalCycle=true;
    if(m99) valModalCycle=false;
    if(callsCycle){ valCycleRan=true; checkSpindleForCycle(line); checkChangedCycles(); validateContourCall(line); }
    if(callsCycle&&(valRcState==='RL'||valRcState==='RR'))
      probs.push({line:line,sev:'err',msg:'Radius comp. '+valRcState+' active \u2014 '+
        (m89||m99?'program R0 before the cycle call':'cancel the modal cycle call M89 with M99 first')});
  }
  function validateArcAxes(tokens,kind,line){
    for(var ai=1;ai<tokens.length;ai++) if(/^I?Z[+-]?\d/.test(tokens[ai])){
      probs.push({line:line,sev:'err',msg:kind==='C'?'Z in a C block needs a circle center in the same plane \u2014 program CC with X and Z or with Y and Z, or use LIN_Z for a simultaneous Z move (helix)':
        'Z in a '+kind+' block programs an arc in another plane, which is supported only for C and CP \u2014 use LIN_Z for a simultaneous Z move (helix)'});
      return;
    }
  }
  function validateArcEnd(end,line){
    if(end.incremental&&(end.x===null||end.y===null))
      probs.push({line:line,sev:'err',msg:'Incremental end point requires a preceding tool position'});
  }
  // C, CP and LP around a pole in the plane Z/X or Y/Z.
  function validateUprightMove(kind,text,line){
    var move=readUprightMove(kind,text,valPole,{x:valLastX,y:valLastY,z:valLastZ});
    move.errors.forEach(function(msg){ probs.push({line:line,sev:'err',msg:msg}); });
    if(!move.errors.length&&(valRcState==='RL'||valRcState==='RR')&&!/(?:^|\s)R0(?=\s|$)/.test(text))
      probs.push({line:line,sev:'err',msg:'Radius comp. '+valRcState+' active \u2014 it is not simulated in the plane '+valPole.plane+', program R0 first'});
    var moved=move.to&&valLastX!==null&&valLastY!==null&&Math.hypot(move.to.x-valLastX,move.to.y-valLastY)>1e-9;
    valHasXYTangent=kind==='LP'&&!!moved;
    if(move.to){ valLastX=move.to.x; valLastY=move.to.y; valLastZ=move.to.z; if(valLastZ!==null) valZ=valLastZ; }
    else POLE_PLANES[valPole.plane].forEach(function(a){ if(a==='x') valLastX=null; else if(a==='y') valLastY=null; else valLastZ=null; });
    noteUprightCorner(line,true);
  }
  // RND and CHF next to such a block. corner: a modifier block itself.
  function noteUprightCorner(line,upright,corner){
    if(corner){
      if(valUpright) probs.push({line:line,sev:'err',msg:corner+' next to an arc or a polar line in the plane Z/X or Y/Z is not supported'});
      valCorner={line:line,name:corner}; valUpright=false;
      return;
    }
    if(valCorner&&upright) probs.push({line:valCorner.line,sev:'err',msg:valCorner.name+' next to an arc or a polar line in the plane Z/X or Y/Z is not supported'});
    valCorner=null; valUpright=upright;
  }
  // A cycle needs M3 or M4 before its call (cycles manual p. 49); only rigid
  // tapping switches the spindle on itself. One report per TOOL CALL.
  function checkSpindleForCycle(line){
    if(valSpindleOn||valSpindleWarned||valProgramEnded||!hasToolCall||rigidTapping(valCallCycleNum)) return;
    valSpindleWarned=true;
    probs.push({line:line,sev:'warn',msg:'Spindle is not turning \u2014 program M3 or M4 after TOOL CALL, before the cycle call'});
  }
  function validateFirstPositioningMove(line,hasMotion,isRapid){
    if(!hasMotion) return;
    if(!isRapid&&firstCuttingMoveLine<0){
      if(!valSpindleOn&&hasToolCall&&!valSpindleWarned&&!valProgramEnded){
        valSpindleWarned=true;
        probs.push({line:line,sev:'warn',msg:'Spindle? \u2014 M3/M4 not programmed before first cutting move'});
      }
      firstCuttingMoveLine=line;
    }
    if(!hasToolCall)
      probs.push({line:line,sev:'warn',msg:'No tool active \u2014 TOOL CALL missing before this move'});
  }
  function applyValidatorMStart(codes){
    if(codes.some(function(m){ return m==='M3'||m==='M13'; })) valSpindleDir=1;
    if(codes.some(function(m){ return m==='M4'||m==='M14'; })) valSpindleDir=-1;
    if(codes.some(function(m){ return /^(?:M3|M4|M13|M14)$/.test(m); }))
      valSpindleOn=true;
  }
  function applyValidatorMEnd(codes){
    if(codes.some(function(m){ return m==='M2'||m==='M30'; })) valProgramEnded=true;
    if(codes.some(function(m){ return /^(?:M0|M2|M5|M6|M30)$/.test(m); })){ valSpindleOn=false; valSpindleDir=0; }
  }
  if(lines.length > PROGRAM_LINE_LIMIT)
    probs.push({line:PROGRAM_LINE_LIMIT,sev:'err',msg:'Program exceeds '+PROGRAM_LINE_LIMIT+' lines ('+lines.length+' lines) \u2014 simulator limit'});

  var hasBegin=false, hasEnd=false, hasBlk1=false, hasBlk2=false;
  var beginCount=0, endCount=0, seenEnd=false;
  var beginName='', endName='';
  var blkMin1={x:null,y:null,z:null};
  var blkMax1={x:null,y:null,z:null};
  var _cylPending=false, _cylZ0_val=0; // cylinder blank size check state
  var lastCC=false, ccLine=-1, valCCX=null, valCCY=null;
  // The pole with its plane; valCCX and valCCY are its coordinates in X/Y.
  var valPole={x:null,y:null,z:null,plane:'X/Y'}, valUpright=false, valCorner=null;
  var valRcState='';
  var valRcLine=-1;
  var lastRcWasArc=false;
  var hasToolCall=false;
  var toolCallLine=-1;
  var firstMoveLine=-1;
  var firstCuttingMoveLine=-1;
  var valToolNum=0, valToolDR=0; // DR of the TOOL CALL
  var valZ=null;
  var valSurfZ=null;
  var valLastX=null, valLastY=null; // tracks XY position for geometry and compensation checks
  var valLastZ=null; // programmed Z, null when it is not certain (valZ is the deepest one known)
  var valHasXYTangent=false;
  var valSpindleOn=false, valSpindleWarned=false;
  var valSpindleS=0;
  var qVarsVal={}, valControlQ=controlQTracker(qVarsVal,lines), valSetQ={}; // valSetQ: the QR parameters with a value of the program
  var valCycleQ={}, valCycleQSeen={};
  var valCycleLine=-1;
  var valCycleNum=0;
  var valInCycle=false;
  var blk1Line=-1;
  var activeCycleDef=false;
  var lastCycleLine=-1;
  var hasCycleDef=false, valModalCycle=false, valSkippedCycle=false; // a cycle without a simulation: its calls run nothing
  var pendingCC=true;
  // Same transform state as in parseProgramBounded. valCallCycleNum is the
  // cycle that CYCL CALL runs; Cycles 7, 8, 10 and 247 do not replace it.
  var valTransform=NO_TRANSFORM, valTransformDef=null, valTransformLine=-1;
  var valCallCycleNum=0, valPolePlace=null, valRotationMove=false, valPreset=null;
  // Parameters of that cycle, and whether the block before ran it: the XY
  // position after the call can differ (cycleEndPoint).
  var valCallCycle=null, valCycleRan=false;
  // Cycle 14 (labels of the contour), the data of Cycles 270 and 20, and the rows of
  // the contour subprograms, which the program run skips (slContourBodyLines).
  var valContour=null, valTrain=null, valContourData=null, valSpindleDir=0, valProgramEnded=false, valRough=null;
  var contourBodyVal=slContourBodyLines(lines), contourReachedReported={};
  var usesContourData=lines.some(function(l){ return /^\s*CYCL\s+DEF\s+20\b/i.test(l); }), contourDataQReported=false;
  function validateContourCall(line){
    var cy=valCallCycle, data=cy&&cy.type===25?valTrain:valContourData;
    if(!cy||!contourCycle(cy.type)||valCallCycleNum!==cy.type) return;
    cy._contourEnd=null;
    if(!cy._usable||(data&&!data._usable)) return;
    var lookup=typeof getToolByNum==='function'?getToolByNum:function(){ return null; }, tool=lookup(valToolNum);
    var known=valLastX!==null&&valLastY!==null, high=cy.type===25?cy.Q7:(data?data.Q7:0), run;
    try {
      run=(cy.type===25?contourTrainRun:slPocketRun)(lines,cy,data,valContour,qVarsVal,{start:{x:known?valLastX:0,y:known?valLastY:0,z:valZ!==null?valZ:high},
        effR:effectiveCompRadius(tool,valToolDR),tool:tool,spindleDir:valSpindleDir,mirrored:valTransform.mirrored,transform:valTransform,
        toolCallFeed:1,getTool:lookup,rough:valRough,line:line});
    } catch(e){
      if(!e.programBudget) throw e;
      run={problems:[{line:e.srcLine,sev:'err',msg:e.message}],plan:null};
    }
    for(var ri=0;ri<run.problems.length;ri++) probs.push(run.problems[ri]);
    if(run.rough) valRough=run.rough;
    if(run.plan&&(known||run.plan.moves.length)) cy._contourEnd=run.plan.end;
    else if(run.plan) cy._contourEnd={x:NaN,y:NaN};
  }
  function recordCycleQ(name,value,line){
    if(valCycleQSeen[name])
      probs.push({line:line,sev:'err',msg:name+' is programmed more than once in CYCL DEF '+valCycleNum});
    else valCycleQSeen[name]=true;
    valCycleQ[name]=value;
  }
  function recordCycleQExpression(name,expr,line){
    var keyword=String(expr||'').trim().toUpperCase();
    if(keyword==='AUTO'||keyword==='FAUTO'){
      if(cycleAutoFeedParameter(valCycleNum,name)) recordCycleQ(name,'FAUTO',line);
      else probs.push({line:line,sev:'err',msg:name+': AUTO is not supported for this cycle parameter'});
      return;
    }
    if(keyword==='FMAX'){
      if(cycleRapidParameter(valCycleNum,name)) recordCycleQ(name,'FMAX',line);
      else probs.push({line:line,sev:'err',msg:'FMAX is not supported as a cycle Q value'});
      return;
    }
    var inspection=inspectQExpr(expr,qVarsVal);
    if(!inspection.ok) probs.push({line:line,sev:'err',msg:name+': '+inspection.msg});
    else recordCycleQ(name,inspection.value,line);
  }

  function closeTransformDefinition(){
    if(valTransformDef&&valTransformDef.last===0)
      probs.push({line:valTransformLine,sev:'err',msg:'CYCL DEF '+valTransformDef.cycle+'.0 has no sub-block \u2014 program '+valTransformDef.example});
    valTransformDef=null;
  }
  // The tool stays where it is; its coordinates in the new system follow. An
  // axis stays unknown when it depends on an axis without a position.
  function changeValTransform(next){
    if(sameTransform(next,valTransform)) return;
    var old=valTransform, skew=function(tf){ return Math.abs(tf.m[1])>1e-12; };
    var known=valLastX!==null&&valLastY!==null, axisWise=!skew(old)&&!skew(next);
    var now=untransformPoint(next,transformPoint(old,{x:valLastX||0,y:valLastY||0,z:valZ||0}));
    if(valLastZ!==null) valLastZ+=old.t.z-next.t.z;
    if(!known&&!axisWise) valLastX=valLastY=null;
    if(valLastX!==null) valLastX=now.x;
    if(valLastY!==null) valLastY=now.y;
    if(valZ!==null) valZ=now.z;
    valTransform=next;
  }
  // Cycles 7, 8 and 247 may stand inside a compensated contour; the contour
  // then continues in another place. Reversing the direction of rotation there
  // would put the tool on the other side of it.
  function checkTransformUnderComp(next,name,line){
    if((valRcState!=='RL'&&valRcState!=='RR')||sameTransform(next,valTransform)) return;
    if(next.mirrored!==valTransform.mirrored)
      probs.push({line:line,sev:'err',msg:name+' reverses the machining direction while '+valRcState+' is active \u2014 cancel with R0 first'});
    else probs.push({line:line,sev:'warn',msg:name+' changes the coordinate system while '+valRcState+' is active \u2014 cancel with R0 first'});
  }
  // The coordinates of the pole refer to the current datum (Klartext p. 84).
  function checkPolePlace(line){
    if(!valPolePlace||!poleKnown(valPole)) return;
    var now=transformPoint(valTransform,{x:valPole.x||0,y:valPole.y||0,z:valPole.z||0});
    if(Math.hypot(now.x-valPolePlace.x,now.y-valPolePlace.y)>1e-6||(valPole.z!==null&&Math.abs(now.z-valPolePlace.z)>1e-6))
      probs.push({line:line,sev:'warn',msg:'The pole CC was defined before the coordinate transformation and now refers to the new datum \u2014 program CC again'});
    valPolePlace=now;
  }
  function checkMoveAfterRotation(text,line){
    var x=/(?:^|\s)I?X[+-]?\d/.test(text), y=/(?:^|\s)I?Y[+-]?\d/.test(text);
    if(!x&&!y) return;
    if(valRotationMove&&x!==y)
      probs.push({line:line,sev:'warn',msg:'First move after CYCL DEF 10: program both X and Y so that the rotation acts on both axes'});
    valRotationMove=false;
  }

  // Cycles 220 and 221 run the machining cycle at all points when defined.
  function validatePattern(pattern,complete){
    var name='CYCL DEF '+pattern.type;
    if(!hasCycleDef&&!valSkippedCycle) probs.push({line:valCycleLine,sev:'err',msg:'No machining cycle defined before '+name});
    if(contourCycle(valCallCycleNum)){ // pattern table, cycles manual p. 261
      probs.push({line:valCycleLine,sev:'err',msg:'Cycle '+valCallCycleNum+' '+{21:'PILOT DRILLING',22:'ROUGH-OUT',23:'FLOOR FINISHING',24:'SIDE FINISHING',25:'CONTOUR TRAIN'}[valCallCycleNum]+
        ' cannot be combined with '+name+' (cycles manual p. 261) \u2014 program the contour at its place'});
      return;
    }
    if(valRcState==='RL'||valRcState==='RR')
      probs.push({line:valCycleLine,sev:'err',msg:'Radius comp. '+valRcState+' active \u2014 program R0 before '+name});
    if(rigidTapping(valCallCycleNum)&&!(valSpindleS>0))
      probs.push({line:valCycleLine,sev:'err',msg:'CYCL '+valCallCycleNum+' requires a positive S on the current TOOL CALL'});
    if(hasCycleDef) checkSpindleForCycle(valCycleLine);
    checkChangedCycles();
    if(complete&&valCallCycle){ // Q200, Q203, Q204 and Q224 of the pattern replace those of the cycle (runPattern)
      var changed={}, allowed=(CYCLE_Q_PARAMS[valCallCycle.type]||{allowed:{}}).allowed, q;
      for(q in valCallCycle) changed[q]=valCallCycle[q];
      for(q in pattern) if(allowed[q]) changed[q]=pattern[q];
      valCallCycle=changed;
    }
    validateFirstPositioningMove(valCycleLine,true,true);
    if(firstMoveLine<0) firstMoveLine=valCycleLine;
    valRotationMove=false; valHasXYTangent=false; lastRcWasArc=false;
    if(!complete){ valLastX=valLastY=null; return; }
    var count=patternCount(pattern);
    if(!count){ probs.push({line:valCycleLine,sev:'warn',msg:'CYCL 221: Q242 or Q243 is 0 \u2014 the pattern has no points'}); return; }
    var last=patternPoint(pattern,count-1);
    valLastX=last.x; valLastY=last.y; valCycleRan=hasCycleDef;
  }
  function finishCycleValidation(){
    if(!valInCycle) return;
    valInCycle=false;
    var _cycleSpec=CYCLE_Q_PARAMS[valCycleNum], _cycle={type:valCycleNum}, _missing=false;
    for(var _cq in valCycleQ) _cycle[_cq]=valCycleQ[_cq];
    if(_cycleSpec){
      for(var _rq=0;_rq<_cycleSpec.required.length;_rq++){
        var _requiredQ=_cycleSpec.required[_rq];
        if(!valCycleQSeen[_requiredQ]){
          _missing=true;
          probs.push({line:valCycleLine,sev:'err',msg:'CYCL '+valCycleNum+': missing required parameter '+_requiredQ});
        }
      }
      for(var _seenQ in valCycleQSeen){
        if(!_cycleSpec.allowed[_seenQ])
          probs.push({line:valCycleLine,sev:'err',msg:'CYCL '+valCycleNum+': '+_seenQ+' is not supported by this simulated cycle'});
      }
    }
    var _late=addLateCycleDefaults(_cycle);
    if(_late.length&&!_missing) probs.push({line:valCycleLine,sev:'warn',msg:'CYCL '+valCycleNum+': '+_late.join(' and ')+
      (_late.length>1?' are':' is')+' missing, as in programs of older controls \u2014 simulated with '+_late.map(function(q){ return q+' = '+_cycle[q]; }).join(', ')});
    _cycle._complete=!_missing;
    // The control stores the parameters of a cycle as Q parameters.
    if(valCycleNum!==247) for(var _pq in _cycle) if(/^Q\d+$/.test(_pq)&&typeof _cycle[_pq]==='number') qVarsVal[_pq.slice(1)]=_cycle[_pq];
    var _rangeIssues=cycleRangeIssues(_cycle);
    for(var _ri=0;_ri<_rangeIssues.length;_ri++) probs.push({line:valCycleLine,sev:'err',msg:_rangeIssues[_ri]});
    if(valCycleNum===220||valCycleNum===221) validatePattern(_cycle,!_missing&&!_rangeIssues.length);
    else if(valCycleNum===270||valCycleNum===20){
      _cycle._usable=!_missing&&!_rangeIssues.length;
      if(valCycleNum===20) valContourData=_cycle; else valTrain=_cycle;
    }
    else if(valCycleNum!==247){ valCallCycle=_cycle; _cycle._usable=!_missing&&!_rangeIssues.length; }
    if(valCycleNum===247&&typeof valCycleQ.Q339==='number'){
      var _preset=valCycleQ.Q339;
      if(_preset%1!==0||_preset<0||_preset>65535) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 247: Q339 preset number must be a whole number within 0...65535'});
      else {
        if(valPreset!==null&&valPreset!==_preset) probs.push({line:valCycleLine,sev:'warn',msg:'CYCL 247: the simulator has no preset table \u2014 all presets have the same position'});
        valPreset=_preset;
      }
    }
    checkCycleValues(_cycle,valCycleLine);
  }
  // A parameter changed after the definition acts from the next call on.
  function changeCycleParameter(name,value,line){
    [valCallCycle,valContourData,valTrain].forEach(function(cy){
      if(!hasCycleParameter(cy,name)) return;
      cy[name]=value; cy._changed=line;
    });
  }
  function checkChangedCycles(){
    [valCallCycle,valContourData,valTrain].forEach(function(cy){
      if(!cy||cy._changed===undefined||(cy!==valCallCycle&&!contourCycle(valCallCycleNum))) return;
      var line=cy._changed, issues=cycleRangeIssues(cy);
      delete cy._changed;
      cy._usable=cy._complete&&!issues.length;
      issues.forEach(function(msg){ probs.push({line:line,sev:'err',msg:msg}); });
      checkCycleValues(cy,line);
    });
  }
  // Signs and values beside cycleRangeIssues().
  function checkCycleValues(_cycle,valCycleLine){
    var valCycleNum=_cycle.type, valCycleQ=_cycle;
    if(valCycleNum===25&&valCycleQ.Q1===0) probs.push({line:valCycleLine,sev:'warn',msg:'CYCL 25: Q1 = 0: cycle will not execute'});
    var _cQ200=valCycleQ['Q200'],_cQ204=valCycleQ['Q204'];
    // Cycle 240 with Q343=1 centers to the diameter Q344; Q201 is not used (p. 124).
    var _depthQ=cycleDepthParameter(_cycle), _cQ201=valCycleQ[_depthQ];
    if(_cQ200!==undefined&&typeof _cQ200==='number'&&_cQ200<0) probs.push({line:valCycleLine,sev:'err',msg:'Q200 safety clearance must be >= 0 (got '+_cQ200+')'});
    if(_cQ204!==undefined&&typeof _cQ204==='number'&&_cQ204<0) probs.push({line:valCycleLine,sev:'err',msg:'Q204 safety clearance must be >= 0 (got '+_cQ204+')'});
    if(_cQ201!==undefined&&typeof _cQ201==='number'&&_cQ201===0) probs.push({line:valCycleLine,sev:'warn',msg:_depthQ+' = 0: cycle will not execute'});
    if(_cQ201!==undefined&&typeof _cQ201==='number'&&_cQ201>0) probs.push({line:valCycleLine,sev:'err',msg:cycleDepthSignMessage(_depthQ,_cQ201)+' — the cycle will not cut'});
    if(faceCycle(valCycleNum)&&typeof valCycleQ.Q227==='number'&&valCycleQ.Q227===valCycleQ.Q386)
      probs.push({line:valCycleLine,sev:'warn',msg:'CYCL '+valCycleNum+': Q227 = Q386 (depth 0): cycle will not execute'});
    var _qNumBad=function(q,pred){ return typeof valCycleQ[q]==='number'&&pred(valCycleQ[q]); };
    if(valCycleNum===200){
      if(_qNumBad('Q206',function(v){return v<=0;})||_qNumBad('Q202',function(v){return v<0;})||_qNumBad('Q210',function(v){return v<0;})||_qNumBad('Q211',function(v){return v<0;})) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 200: Q206 must be > 0 and Q202/Q210/Q211 must be >= 0'});
      if(_qNumBad('Q395',function(v){return v!==0&&v!==1;})) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 200: Q395 must be 0 or 1'});
    } else if(valCycleNum===201){
      if(_qNumBad('Q206',function(v){return v<=0;})||_qNumBad('Q208',function(v){return v<0;})||_qNumBad('Q211',function(v){return v<0;})) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 201: Q206 must be > 0 and Q208/Q211 must be >= 0'});
    } else if(valCycleNum===208){
      if(_qNumBad('Q206',function(v){return v<=0;})||_qNumBad('Q334',function(v){return v<0;})||_qNumBad('Q335',function(v){return v<=0;})||_qNumBad('Q342',function(v){return v<0;})||_qNumBad('Q351',function(v){return v!==-1&&v!==0&&v!==1;})) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 208: invalid feed, diameter, pre-drill, infeed, or Q351 sign'});
      if(typeof valCycleQ.Q342==='number'&&typeof valCycleQ.Q335==='number'&&valCycleQ.Q342>valCycleQ.Q335) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 208: Q342 pre-drilled diameter must not exceed Q335 nominal diameter'});
      if(_qNumBad('Q370',function(v){return v<0||(v>0&&v<0.1)||v>1999;})) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 208: Q370 path overlap must be 0 or within 0.1...1999'});
    } else if(valCycleNum===209){
      if(_qNumBad('Q239',function(v){return v===0||Math.abs(v)>99.9999;})||_qNumBad('Q257',function(v){return v<0;})||_qNumBad('Q256',function(v){return v<0;})||_qNumBad('Q403',function(v){return v<0.0001||v>10;})) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 209: invalid pitch, chip-break, or retraction factor'});
      if(_qNumBad('Q336',function(v){return v<0||v>360;})) probs.push({line:valCycleLine,sev:'err',msg:'CYCL 209: Q336 spindle orientation must be within 0...360 degrees'});
    }
  }

  // Validate LBL structure on the original source. expandLblLines deliberately
  // removes LBL/CALL blocks, so doing this later made all label diagnostics
  // unreachable and missing labels were silently expanded to nothing.
  var definedLbls={}, duplicateLbls={};
  for(var _li2=0;_li2<lines.length;_li2++){
    var _lu=normalizeNcBlockWhitespace(lines[_li2].trim().toUpperCase().replace(/;.*$/,'').trim());
    var _lm=_lu.match(/^LBL\s+(\d+)\s*$/);
    if(/^LBL\b/.test(_lu)&&!_lm)
      probs.push({line:_li2,sev:'err',msg:'Faulty block \u2014 expected: LBL <0..65535>'});
    if(_lm && _lm[1]!=='0'){
      if(parseInt(_lm[1])>65535){
        probs.push({line:_li2,sev:'err',msg:'Label number must be within 1..65535'});
        continue;
      }
      if(definedLbls[_lm[1]]){
        duplicateLbls[_lm[1]]=_li2;
        probs.push({line:_li2,sev:'err',msg:'Label number allocated twice \u2014 LBL '+_lm[1]});
      }
      definedLbls[_lm[1]]=_li2+1;
    }
  }
  for(var _li3=0;_li3<lines.length;_li3++){
    var _callU=normalizeNcBlockWhitespace(lines[_li3].trim().toUpperCase().replace(/^[ \t]*\d+[ \t]+/,'').replace(/;.*$/,'').trim());
    var _callM=_callU.match(CALL_LBL);
    if(/^CALL\s+LBL\b/.test(_callU) && !_callM)
      probs.push({line:_li3,sev:'err',msg:'Faulty block \u2014 expected: CALL LBL <no.> [REP <count>]'});
    else if(_callM&&/Q/.test(_callM[1])) continue; // expandLblLines knows its value
    else if(_callM){
      if(parseInt(_callM[1])<1||parseInt(_callM[1])>65535)
        probs.push({line:_li3,sev:'err',msg:'Label number must be within 1..65535'});
      if(!definedLbls[_callM[1]]) probs.push({line:_li3,sev:'err',msg:'Label number not allocated \u2014 LBL '+_callM[1]+' missing'});
      if(_callM[2]!==undefined&&(parseInt(_callM[2])<1||parseInt(_callM[2])>65534)) probs.push({line:_li3,sev:'err',msg:'REP must be within 1..65534'});
    }
  }

  var expandedVal = expandLblLines(lines,probs);
  if(expandedVal.endlessLoop) return compat?softenCompatProblems(probs,compat):probs;

  // RND/CHF is a modifier between two contour moves in the implemented
  // parser.  Orphaned or trailing modifiers used to disappear without any
  // diagnostic, which is never an acceptable simulation result.
  var _meaningful=[];
  for(var _si=0;_si<expandedVal.length;_si++){
    var _su=normalizeNcBlockWhitespace(expandedVal[_si].text.trim().toUpperCase().replace(/^[ \t]*\d+[ \t]+/,'').replace(/;.*$/,'').trim());
    // CC and Q assignments are no contour elements; RND looks past them.
    if(/^(?:CC\b|(?:FN\s*[0-4]\s*:\s*)?Q\d+\s*=)/.test(_su)) continue;
    var _so=expandedVal[_si].originLine!==undefined?expandedVal[_si].originLine:expandedVal[_si].srcLine;
    if(contourBodyVal[expandedVal[_si].srcLine]!==undefined) continue; // checked by slContourFromLabels
    if(_su) _meaningful.push({u:_su,line:expandedVal[_si].srcLine});
  }
  for(var _sj=0;_sj<_meaningful.length;_sj++){
    if(/^(RND|CHF)\b/.test(_meaningful[_sj].u)){
      var _prevU=_sj>0?_meaningful[_sj-1].u:'';
      var _nextU=_sj+1<_meaningful.length?_meaningful[_sj+1].u:'';
      var _isRnd=/^RND/.test(_meaningful[_sj].u);
      if(_isRnd&&/^CT\b/.test(_nextU))
        probs.push({line:_meaningful[_sj].line,sev:'err',msg:'RND before CT is not possible \u2014 CT must directly follow the contour element it is tangent to'});
      else if(!_isRnd&&(/^(C|CR|CT|CP)\b/.test(_prevU)||/^(C|CR|CT|CP)\b/.test(_nextU)))
        probs.push({line:_meaningful[_sj].line,sev:'err',msg:'CHF is possible only between two straight lines \u2014 use RND next to an arc'});
      else if(!(_isRnd?/^(L|LP|C|CR|CT|CP)\b/:/^(L|LP)\b/).test(_prevU)||!(_isRnd?/^(L|LP|C|CR|CP)\b/:/^(L|LP)\b/).test(_nextU))
        probs.push({line:_meaningful[_sj].line,sev:'err',msg:_meaningful[_sj].u.split(/\s+/)[0]+' must be programmed between two supported contour moves'});
    }
  }

  for(var i=0;i<expandedVal.length;i++){
    var raw=expandedVal[i].text.trim();
    var srcI=expandedVal[i].srcLine;
    var u = (!raw||raw.charAt(0)===';') ? '' :
      normalizeNcBlockWhitespace(raw.toUpperCase().replace(/^[ \t]*\d+[ \t]+(?=[A-Z;*])/,'').split(';')[0]);
    var _toolName=valInCycle&&!expandedVal[i].cycleBreak&&cycleToolName(valCycleNum,u);
    if(_toolName){
      probs.push({line:srcI,sev:'err',msg:'QS'+_toolName+': a tool name is not supported by the simulator \u2014 enter the number of the '+
        (_toolName===18?'coarse roughing':'rough-out')+' tool in Q'+_toolName});
      continue;
    }
    if(valInCycle&&(expandedVal[i].cycleBreak||!/^Q\d+/.test(u))) finishCycleValidation();
    if(valCycleRan){
      valCycleRan=false; valLastZ=null;
      if(valLastX!==null&&valLastY!==null){
        var _cycleTool=typeof getToolByNum==='function'?getToolByNum(valToolNum):null;
        var _cycleEnd=cycleEndPoint(valCallCycle,{x:valLastX,y:valLastY},_cycleTool?effectiveCompRadius(_cycleTool,valToolDR):NaN,_cycleTool);
        valLastX=isFinite(_cycleEnd.x)?_cycleEnd.x:null; valLastY=isFinite(_cycleEnd.y)?_cycleEnd.y:null;
      }
    }
    if(expandedVal[i].cycleBreak) closeTransformDefinition();
    var _origin=expandedVal[i].originLine!==undefined?expandedVal[i].originLine:srcI;
    if(contourBodyVal[srcI]!==undefined){ // also a block that the contour calls
      _origin=srcI;
      if(u&&!valProgramEnded&&!contourReachedReported[contourBodyVal[_origin]]){
        contourReachedReported[contourBodyVal[_origin]]=true;
        probs.push({line:srcI,sev:'err',msg:'The contour subprogram LBL '+contourBodyVal[_origin]+' is reached in the program run \u2014 end the main program with M30 or M2 before the contour subprograms'});
      }
      continue;
    }
    if(!u) continue;
    if(valTransformDef&&!(new RegExp('^CYCL DEF '+valTransformDef.cycle+'\\.[1-9]')).test(u)) closeTransformDefinition();

    // Strip FN 0–4 prefix (FN 0 assign, FN 1 add, FN 2 sub, FN 3 mult, FN 4 div)
    if(/^FN\s*[0-4]\s*:/i.test(u)) u = u.replace(/^FN\s*[0-4]\s*:/i,'').trim();

    if(!hasBegin&&u.indexOf('BEGIN PGM')!==0)
      probs.push({line:srcI,sev:'err',msg:'Program block appears before BEGIN PGM'});
    if(seenEnd&&u.indexOf('END PGM')!==0)
      probs.push({line:srcI,sev:'err',msg:'Program block appears after END PGM'});

    (u.match(/Q92\d{5}(?!\d|\s*=)/g)||[]).forEach(function(name){
      if(valSetQ[name]) return;
      valSetQ[name]=true;
      probs.push({line:srcI,sev:'warn',msg:name+' has no value in this program: the control keeps QR parameters from earlier programs, the simulator starts with 0'});
    });
    // Q100-199 read-only check
    var _qValAssign = u.match(/^(Q\d+)\s*=\s*(.+)/);
    if(_qValAssign && !valInCycle){
      var _qNum2=parseInt(_qValAssign[1].slice(1));
      if(_qNum2>=1&&_qNum2<=20&&usesContourData&&!contourDataQReported){
        contourDataQReported=true;
        probs.push({line:srcI,sev:'warn',msg:_qValAssign[1]+': Q1 to Q20 must not be program parameters together with CYCL DEF 20 \u2014 the control overwrites them (p. 287)'});
      }
      if(_qNum2>=100&&_qNum2<=199) probs.push({line:srcI,sev:'warn',msg:_qValAssign[1]+' is in the reserved range Q100\u2013Q199 (measurement results \u2014 read-only)'});
      var _qNum = parseInt(_qValAssign[1].slice(1));
      var _qInspection=inspectQExpr(_qValAssign[2],qVarsVal);
      valSetQ[_qValAssign[1]]=true;
      if(!_qInspection.ok) probs.push({line:srcI,sev:'err',msg:_qValAssign[1]+': '+_qInspection.msg});
      else { qVarsVal[_qNum] = _qInspection.value; changeCycleParameter('Q'+_qNum,_qInspection.value,srcI); }
      continue;
    }
    u = resolveQLine(resolveToolCallQ(u,qVarsVal), qVarsVal);
    valControlQ(u);
    if(/^(L|C|CR|CT|LP|CP|APPR|DEP|RND|CHF|CYCL CALL)\b/.test(u)) u = normalizePositioningFeedText(u);

    var _noValue=u.match(/^TOOL CALL (?:.*\s)?(?:S|F|DL|DR)?[+-]?(Q\d+)(?=\s|$)/);
    if(_noValue) probs.push({line:srcI,sev:'err',msg:_noValue[1]+' has no value assigned'+controlQHint(+_noValue[1].slice(1))});
    // Undefined Q parameter in a movement line — coordinate would be silently ignored
    if(/^(L|C|CC|RND|CR|CT|LP|CP|APPR|DEP|CHF|CYCL CALL)\b/.test(u) &&
       /(?:I?[XYZ]|PR|PA|IPA|R|LEN|CCA|LIN_[XYZABC])[+-]?Q\d+/.test(u)){
      var _undefQ = u.match(/(?:I?[XYZ]|PR|PA|IPA|R|LEN|CCA|LIN_[XYZABC])[+-]?(Q\d+)/);
      probs.push({line:srcI,sev:'err',msg:_undefQ[1]+' has no value assigned'+controlQHint(+_undefQ[1].slice(1))+' \u2014 coordinate will be ignored'});
    }

    if(compat) u=resolveFeedUnits(u,valSpindleS,valToolNum);
    // TOOL CALL without a tool changes only the speed, feed or oversize (KT p. 128).
    var _speedCall=compat&&hasToolCall&&SPEED_CALL.test(u);
    if(_speedCall) u=speedCallText(u,valToolNum);
    var toks=u.split(/\s+/);
    if(/^(L|C|CR|CT|LP|CP|APPR|DEP|RND|CHF)\b/.test(u)){
      for(var _mfi=1;_mfi<toks.length;_mfi++){
        var _mf=toks[_mfi].match(/^F\+?(\d+(?:\.\d+)?)$/);
        if(_mf&&parseFloat(_mf[1])<=0) probs.push({line:srcI,sev:'err',msg:'Feed must be greater than 0'});
      }
    }

    // ── BEGIN PGM ──
    if(u.indexOf('BEGIN PGM')===0){
      hasBegin=true; beginCount++;
      if(beginCount>1) probs.push({line:srcI,sev:'err',msg:'BEGIN PGM may only appear once'});
      if(seenEnd) probs.push({line:srcI,sev:'err',msg:'BEGIN PGM may not appear after END PGM'});
      if(!/^BEGIN PGM .+ (MM|INCH)$/.test(u)) // a name may contain spaces
        probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: BEGIN PGM <name> MM'});
      else {
        beginName=u.slice(10).replace(/ (?:MM|INCH)$/,'');
        if(/\sINCH$/.test(u)) probs.push({line:srcI,sev:'err',msg:'INCH programs are not supported by the simulator \u2014 use MM'});
      }

    // ── END PGM ──
    } else if(u.indexOf('END PGM')===0){
      hasEnd=true; endCount++; seenEnd=true;
      if(!hasBegin) probs.push({line:srcI,sev:'err',msg:'END PGM appears before BEGIN PGM'});
      if(endCount>1) probs.push({line:srcI,sev:'err',msg:'END PGM may only appear once'});
      if(!/^END PGM .+ (MM|INCH)$/.test(u))
        probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: END PGM <name> MM'});
      else {
        endName=u.slice(8).replace(/ (?:MM|INCH)$/,'');
        if(/\sINCH$/.test(u)) probs.push({line:srcI,sev:'err',msg:'INCH programs are not supported by the simulator \u2014 use MM'});
        if(beginName && endName && beginName!==endName)
          probs.push({line:srcI,sev:'err',msg:'PGM name mismatch: END PGM "'+endName+'" \u2260 BEGIN PGM "'+beginName+'"'});
      }
      if((valRcState==='RL'||valRcState==='RR') && !liveEdit)
        probs.push({line:srcI,sev:'err',msg:'Radius comp. '+valRcState+' still active \u2014 program R0 before END PGM'});

    // ── BLK FORM 0.1 ──
    } else if(u.indexOf('BLK FORM 0.1')===0){
      hasBlk1=true; blk1Line=srcI;
      if(!/X[+-]?\d/.test(u)||!/Y[+-]?\d/.test(u)||!/Z[+-]?\d/.test(u))
        probs.push({line:srcI,sev:'warn',msg:'BLK FORM 0.1 incomplete \u2014 define X, Y and Z'});
      var _b1x=u.match(/X([+-]?[\d.]+)/),_b1y=u.match(/Y([+-]?[\d.]+)/),_b1z=u.match(/Z([+-]?[\d.]+)/);
      if(_b1x) blkMin1.x=parseFloat(_b1x[1]); if(_b1y) blkMin1.y=parseFloat(_b1y[1]); if(_b1z) blkMin1.z=parseFloat(_b1z[1]);

    // ── BLK FORM 0.2 ──
    } else if(u.indexOf('BLK FORM 0.2')===0){
      hasBlk2=true;
      var _bzm=u.match(/Z([+-]?\d+\.?\d*)/); if(_bzm) valSurfZ=parseFloat(_bzm[1]);
      if(_cylPending){
        // This 0.2 line is the cylinder's radius (X) and top Z — check diameter & height, not box sides.
        var _crl=u.match(/X([+-]?\d+\.?\d*)/), _cz1l=u.match(/Z([+-]?\d+\.?\d*)/);
        if(!_crl||!_cz1l) probs.push({line:srcI,sev:'err',msg:'BLK FORM CYLINDER 0.2 incomplete \u2014 define radius X and top Z'});
        var _crv=_crl?parseFloat(_crl[1]):NaN, _cz1v=_cz1l?parseFloat(_cz1l[1]):NaN;
        if((_crl&&!isFinite(_crv))||(_cz1l&&!isFinite(_cz1v))||!isFinite(_cylZ0_val))
          probs.push({line:srcI,sev:'err',msg:'BLK FORM CYLINDER dimensions must be finite numbers'});
        else {
          if(_crl&&_crv<=0) probs.push({line:srcI,sev:'err',msg:'BLK FORM CYLINDER radius X must be greater than 0'});
          if(_cz1l&&_cz1v<=_cylZ0_val) probs.push({line:srcI,sev:'err',msg:'BLK FORM CYLINDER top Z must be greater than bottom Z'});
          if(_crl&&_cz1l&&_crv>0&&_cz1v>_cylZ0_val){
            var _dia=Math.abs(_crv)*2, _ch=Math.abs(_cz1v-_cylZ0_val);
            var _cylPlan=planLiveVoxelGrid(_dia,_dia,_ch,1);
            if(_cylPlan&&_cylPlan.limited)
              probs.push({line:srcI,sev:'warn',msg:'BLK FORM: Default 3D detail will be reduced to about '+_cylPlan.effectiveCell.toFixed(2)+' mm/voxel to stay within browser memory limits'});
          }
        }
        _cylPending=false;
      }
      else if(!/X[+-]?\d/.test(u)||!/Y[+-]?\d/.test(u)||!/Z[+-]?\d/.test(u))
        probs.push({line:srcI,sev:'warn',msg:'BLK FORM 0.2 incomplete \u2014 define X, Y and Z'});
      else {
        var _bx=u.match(/X([+-]?\d+\.?\d*)/),_by=u.match(/Y([+-]?\d+\.?\d*)/),_bz=u.match(/Z([+-]?\d+\.?\d*)/);
        if(_bx) blkMax1.x=parseFloat(_bx[1]); if(_by) blkMax1.y=parseFloat(_by[1]); if(_bz) blkMax1.z=parseFloat(_bz[1]);
        var _zeroBox = blkMin1.x===0&&blkMin1.y===0&&blkMin1.z===0&&blkMax1.x===0&&blkMax1.y===0&&blkMax1.z===0;
        var _boxComplete=blkMin1.x!==null&&blkMin1.y!==null&&blkMin1.z!==null&&
          blkMax1.x!==null&&blkMax1.y!==null&&blkMax1.z!==null;
        var _boxFinite=_boxComplete&&isFinite(blkMin1.x)&&isFinite(blkMin1.y)&&isFinite(blkMin1.z)&&
          isFinite(blkMax1.x)&&isFinite(blkMax1.y)&&isFinite(blkMax1.z);
        if(_boxComplete){
          if(!_boxFinite) probs.push({line:srcI,sev:'err',msg:'BLK FORM dimensions must be finite numbers'});
          else {
            var _sx=Math.abs(blkMax1.x-blkMin1.x), _sy=Math.abs(blkMax1.y-blkMin1.y), _sz=Math.abs(blkMax1.z-blkMin1.z);
            if(!_zeroBox&&blkMax1.x<=blkMin1.x) probs.push({line:srcI,sev:'err',msg:'BLK FORM: X max ('+_bx[1]+') must be > X min ('+blkMin1.x+')'});
            if(!_zeroBox&&blkMax1.y<=blkMin1.y) probs.push({line:srcI,sev:'err',msg:'BLK FORM: Y max ('+_by[1]+') must be > Y min ('+blkMin1.y+')'});
            if(!_zeroBox&&blkMax1.z<=blkMin1.z) probs.push({line:srcI,sev:'err',msg:'BLK FORM: Z max ('+_bz[1]+') must be > Z min ('+blkMin1.z+')'});
            if(!_zeroBox&&blkMax1.x>blkMin1.x&&blkMax1.y>blkMin1.y&&blkMax1.z>blkMin1.z){
              var _boxPlan=planLiveVoxelGrid(_sx,_sy,_sz,1);
              if(_boxPlan&&_boxPlan.limited)
                probs.push({line:srcI,sev:'warn',msg:'BLK FORM: Default 3D detail will be reduced to about '+_boxPlan.effectiveCell.toFixed(2)+' mm/voxel to stay within browser memory limits'});
            }
          }
        }
      }

    } else if(u.indexOf('BLK FORM CYLINDER')===0){
      // Cylinder header: 0.1-style line holds center + Z0. Radius/height checked on the next 0.2 line.
      hasBlk1=true;
      var _cxl=u.match(/X([+-]?\d+\.?\d*)/), _cyl=u.match(/Y([+-]?\d+\.?\d*)/), _czl=u.match(/Z([+-]?\d+\.?\d*)/);
      if(!/X[+-]?\d/.test(u)||!/Y[+-]?\d/.test(u)||!_czl)
        probs.push({line:srcI,sev:'err',msg:'BLK FORM CYLINDER incomplete \u2014 define center X, Y and bottom Z'});
      if(_cxl&&_cyl&&_czl&&(!isFinite(parseFloat(_cxl[1]))||!isFinite(parseFloat(_cyl[1]))||!isFinite(parseFloat(_czl[1]))))
        probs.push({line:srcI,sev:'err',msg:'BLK FORM CYLINDER dimensions must be finite numbers'});
      _cylZ0_val = _czl?parseFloat(_czl[1]):0; _cylPending=true;

    } else if(u.indexOf('BLK FORM')===0){
      probs.push({line:srcI,sev:'err',msg:'This BLK FORM variant is not supported (supported: 0.1/0.2 box and CYLINDER)'});
      // other BLK FORM variants — no size check needed

    // ── TOOL CALL ──
    } else if(u.indexOf('TOOL CALL')===0){
      valLastZ=null;
      if(!/^TOOL CALL \d+/.test(u))
        probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: TOOL CALL <no.> Z S<rpm>'});
      if(!_speedCall&&(valRcState==='RL'||valRcState==='RR'))
        probs.push({line:srcI,sev:'err',msg:'Radius comp. '+valRcState+' active \u2014 program R0 before TOOL CALL'});
      if(!_speedCall&&!/\bS\d+/.test(u))
        probs.push({line:srcI,sev:'warn',msg:'Spindle speed S missing in TOOL CALL'});
      if(/\bS[+-]/.test(u)||/\bS0(?:\D|$)/.test(u))
        probs.push({line:srcI,sev:'err',msg:'TOOL CALL spindle speed S must be a positive number'});
      var _toolF=u.match(/\bF([+-]?\d+(?:\.\d+)?)/);
      if(_toolF&&parseFloat(_toolF[1])<=0) probs.push({line:srcI,sev:'err',msg:'TOOL CALL feed F must be greater than 0'});
      rejectUnknownTokens(toks,3,[/^Z$/, /^S[+-]?\d+(?:\.\d+)?$/, /^F[+-]?\d+(?:\.\d+)?$/, /^DL[+-]?\d+(?:\.\d+)?$/, /^DR[+-]?\d+(?:\.\d+)?$/],srcI);
      hasToolCall=true; toolCallLine=srcI;
      if(!_speedCall) valSpindleS=0;
      var _valSm=u.match(/\bS(\d+)/); if(_valSm) valSpindleS=parseInt(_valSm[1]);
      var _valDr=u.match(/\bDR([+-]?\d+(?:\.\d+)?)/); valToolDR=_valDr?parseFloat(_valDr[1]):(_speedCall?valToolDR:0);
      if(!_speedCall){ // the spindle stops; M3 or M4 is needed again
        valSpindleOn=false; valSpindleDir=0; valSpindleWarned=false; firstCuttingMoveLine=-1;
      }
      var _tm=u.match(/TOOL CALL (\d+)/);
      if(_tm){
        var _requestedTool=parseInt(_tm[1]);
        var _resolvedTool=resolveParserToolCall(_requestedTool);
        valToolNum=_resolvedTool.toolNum;
        if(!_resolvedTool.tool) probs.push({line:srcI,sev:'err',msg:'Tool T'+_requestedTool+' is missing from the Tool Table'});
        else if(_resolvedTool.locked&&!_resolvedTool.replacement) probs.push({line:srcI,sev:'err',msg:'Tool T'+_requestedTool+' is locked and has no available replacement tool'});
        else if(_resolvedTool.replacement) probs.push({line:srcI,sev:'warn',msg:'Tool T'+_requestedTool+' is locked — replacement T'+_resolvedTool.toolNum+' will be used'});
      }

    // ── TOOL DEF ──
    } else if(u.indexOf('TOOL DEF')===0){
      if(!/^TOOL DEF \d+$/.test(u))
        probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: TOOL DEF <no.>'});

    // ── CC ──
    } else if(toks[0]==='APPR'){
      // TNC 640 34059x-18 Klartext Programming (10/2023), pp. 150-157.
      var _apprVariant=toks[1]||'';
      var _apprPolar=/^P/.test(_apprVariant);
      var _apprForm=_apprVariant.replace(/^P/,'');
      if(!/^(?:LT|LN|CT|LCT|PLT|PLN|PCT|PLCT)$/.test(_apprVariant)){
        probs.push({line:srcI,sev:'err',msg:'Unsupported APPR path form — use LT, LN, CT or LCT'});
        continue;
      }
      var _apprAllowed=_apprPolar ?
        [/^PR[+-]?\d+(?:\.\d+)?$/, /^(?:PA|IPA)[+-]?\d+(?:\.\d+)?$/, /^I?Z[+-]?\d+(?:\.\d+)?$/,
         /^LEN\+?\d+(?:\.\d+)?$/, /^CCA\+?\d+(?:\.\d+)?$/, /^R[+-]?\d+(?:\.\d+)?$/,
         /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/] :
        [/^I?[XYZ][+-]?\d+(?:\.\d+)?$/, /^LEN\+?\d+(?:\.\d+)?$/, /^CCA\+?\d+(?:\.\d+)?$/,
         /^R[+-]?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/];
      rejectUnknownTokens(toks,2,_apprAllowed,srcI);
      if(_apprPolar){ checkPolePlace(srcI); valRotationMove=false; } else checkMoveAfterRotation(u,srcI);
      rejectDuplicateFields(toks,2,srcI);
      validatePositioningFeed(toks,srcI);
      if(valRcState==='RL'||valRcState==='RR')
        probs.push({line:srcI,sev:'err',msg:'APPR requires a starting point approached with R0'});
      var _apprRc='';
      for(var _ari=2;_ari<toks.length;_ari++) if(/^(?:RL|RR|R0)$/.test(toks[_ari])) _apprRc=toks[_ari];
      if(!_apprRc) probs.push({line:srcI,sev:'err',msg:'APPR requires radius compensation RL, RR or R0'});
      if((_apprForm==='LN'||_apprForm==='CT')&&_apprRc==='R0')
        probs.push({line:srcI,sev:'err',msg:'APPR '+_apprForm+' is not permitted with R0 — use RL or RR'});

      var _apprLen=u.match(/(?:^|\s)LEN\+?(\d+(?:\.\d+)?)/);
      var _apprCca=u.match(/(?:^|\s)CCA\+?(\d+(?:\.\d+)?)/);
      var _apprRad=u.match(/(?:^|\s)R([+-]?)(\d+(?:\.\d+)?)/);
      if((_apprForm==='LT'||_apprForm==='LN')&&(!_apprLen||parseFloat(_apprLen[1])<=0))
        probs.push({line:srcI,sev:'err',msg:'APPR '+_apprForm+' requires LEN greater than 0'});
      if(_apprForm==='CT'){
        if(!_apprCca||parseFloat(_apprCca[1])<=0||parseFloat(_apprCca[1])>360)
          probs.push({line:srcI,sev:'err',msg:'APPR CT requires CCA within 0...360 degrees'});
        if(!_apprRad||!_apprRad[1]||parseFloat(_apprRad[2])<=0)
          probs.push({line:srcI,sev:'err',msg:'APPR CT requires a non-zero signed radius R'});
      } else if(_apprForm==='LCT'&&(!_apprRad||_apprRad[1]==='-'||parseFloat(_apprRad[2])<=0)){
        probs.push({line:srcI,sev:'err',msg:'APPR LCT requires a positive radius R'});
      }

      if(_apprPolar){
        var _apr=u.match(/(?:^|\s)PR([+-]?\d+\.?\d*)/);
        var _apa=u.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/);
        var _aipa=u.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
        if(!lastCC) probs.push({line:srcI,sev:'err',msg:'Polar APPR requires a pole defined with CC'});
        else if(valPole.plane!=='X/Y') probs.push({line:srcI,sev:'err',msg:'Polar APPR requires a pole CC with X and Y'});
        if(!_apr||(!_apa&&!_aipa)) probs.push({line:srcI,sev:'err',msg:'Polar APPR requires PR and PA/IPA coordinates'});
        if(_apa&&_aipa) probs.push({line:srcI,sev:'err',msg:'Polar APPR may contain PA or IPA, not both'});
        if(_apr&&parseFloat(_apr[1])<0) probs.push({line:srcI,sev:'err',msg:'Polar radius PR must not be negative'});
        if(lastCC&&_apr&&(_apa||_aipa)){
          var _apprAng=_apa?parseFloat(_apa[1])*Math.PI/180:
            Math.atan2((valLastY===null?valCCY:valLastY)-valCCY,(valLastX===null?valCCX:valLastX)-valCCX)+parseFloat(_aipa[1])*Math.PI/180;
          valLastX=valCCX+parseFloat(_apr[1])*Math.cos(_apprAng);
          valLastY=valCCY+parseFloat(_apr[1])*Math.sin(_apprAng);
        }
      } else {
        var _apprIx=u.match(/(?:^|\s)IX([+-]?\d+\.?\d*)/), _apprIy=u.match(/(?:^|\s)IY([+-]?\d+\.?\d*)/);
        var _apprX=u.match(/(?:^|\s)X([+-]?\d+\.?\d*)/), _apprY=u.match(/(?:^|\s)Y([+-]?\d+\.?\d*)/);
        if(!_apprIx&&!_apprIy&&!_apprX&&!_apprY)
          probs.push({line:srcI,sev:'err',msg:'APPR requires coordinates of the first contour point'});
        if(_apprIx&&valLastX!==null) valLastX+=parseFloat(_apprIx[1]); else if(_apprX) valLastX=parseFloat(_apprX[1]);
        if(_apprIy&&valLastY!==null) valLastY+=parseFloat(_apprIy[1]); else if(_apprY) valLastY=parseFloat(_apprY[1]);
      }
      var _apprIz=u.match(/(?:^|\s)IZ([+-]?\d+\.?\d*)/), _apprZ=u.match(/(?:^|\s)Z([+-]?\d+\.?\d*)/);
      if(_apprIz) valLastZ=valLastZ===null?null:valLastZ+parseFloat(_apprIz[1]); else if(_apprZ) valLastZ=parseFloat(_apprZ[1]);
      noteUprightCorner(srcI,false);
      if(_apprIz) valZ=(valZ===null?0:valZ)+parseFloat(_apprIz[1]); else if(_apprZ) valZ=parseFloat(_apprZ[1]);
      valRcState=(_apprRc==='RL'||_apprRc==='RR')?_apprRc:'';
      valRcLine=valRcState?srcI:-1;
      valHasXYTangent=false;
      lastRcWasArc=false;
      validateFirstPositioningMove(srcI,true,/\bFMAX\b/.test(u));
      validateCycleCallByM([],srcI);
      if(firstMoveLine<0) firstMoveLine=srcI;

    } else if(toks[0]==='DEP'){
      // DEP automatically cancels radius compensation. Only LCT has a polar form.
      var _depVariant=toks[1]||'';
      var _depPolar=_depVariant==='PLCT';
      var _depForm=_depVariant.replace(/^P/,'');
      if(!/^(?:LT|LN|CT|LCT|PLCT)$/.test(_depVariant)){
        probs.push({line:srcI,sev:'err',msg:'Unsupported DEP path form — use LT, LN, CT or LCT'});
        continue;
      }
      var _depMInfo=analyzeMFunctionTail(toks,2), _depMotionTokens=_depMInfo.motionTokens;
      var _depMotion=_depMotionTokens.join(' '), _depMs=_depMInfo.codes;
      validateMTail(_depMInfo,srcI,'positioning');
      var _depAllowed=_depPolar ?
        [/^PR[+-]?\d+(?:\.\d+)?$/, /^(?:PA|IPA)[+-]?\d+(?:\.\d+)?$/, /^I?Z[+-]?\d+(?:\.\d+)?$/,
         /^R\+?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/] :
        [/^I?[XYZ][+-]?\d+(?:\.\d+)?$/, /^LEN\+?\d+(?:\.\d+)?$/, /^CCA\+?\d+(?:\.\d+)?$/,
         /^R[+-]?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/];
      rejectUnknownTokens(_depMotionTokens,2,_depAllowed,srcI);
      rejectDuplicateFields(_depMotionTokens,2,srcI);
      validatePositioningFeed(_depMotionTokens,srcI);
      if(valRcState!=='RL'&&valRcState!=='RR')
        probs.push({line:srcI,sev:'err',msg:'DEP requires an active RL or RR compensated contour'});
      var _depLen=_depMotion.match(/(?:^|\s)LEN\+?(\d+(?:\.\d+)?)/);
      var _depCca=_depMotion.match(/(?:^|\s)CCA\+?(\d+(?:\.\d+)?)/);
      var _depRad=_depMotion.match(/(?:^|\s)R([+-]?)(\d+(?:\.\d+)?)/);
      if((_depForm==='LT'||_depForm==='LN')&&(!_depLen||parseFloat(_depLen[1])<=0))
        probs.push({line:srcI,sev:'err',msg:'DEP '+_depForm+' requires LEN greater than 0'});
      if(_depForm==='CT'){
        if(!_depCca||parseFloat(_depCca[1])<=0||parseFloat(_depCca[1])>360)
          probs.push({line:srcI,sev:'err',msg:'DEP CT requires CCA within 0...360 degrees'});
        if(!_depRad||!_depRad[1]||parseFloat(_depRad[2])<=0)
          probs.push({line:srcI,sev:'err',msg:'DEP CT requires a non-zero signed radius R'});
      } else if(_depForm==='LCT'&&(!_depRad||_depRad[1]==='-'||parseFloat(_depRad[2])<=0)){
        probs.push({line:srcI,sev:'err',msg:'DEP LCT requires a positive radius R'});
      }
      if(_depForm==='LCT'){
        if(_depPolar){
          checkPolePlace(srcI);
          var _dpr=_depMotion.match(/(?:^|\s)PR([+-]?\d+\.?\d*)/);
          var _dpa=_depMotion.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/);
          var _dipa=_depMotion.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
          if(!lastCC) probs.push({line:srcI,sev:'err',msg:'DEP PLCT requires a pole defined with CC'});
          else if(valPole.plane!=='X/Y') probs.push({line:srcI,sev:'err',msg:'DEP PLCT requires a pole CC with X and Y'});
          if(!_dpr||(!_dpa&&!_dipa)) probs.push({line:srcI,sev:'err',msg:'DEP PLCT requires PR and PA/IPA coordinates'});
          if(_dpa&&_dipa) probs.push({line:srcI,sev:'err',msg:'DEP PLCT may contain PA or IPA, not both'});
          if(_dpr&&parseFloat(_dpr[1])<0) probs.push({line:srcI,sev:'err',msg:'Polar radius PR must not be negative'});
          if(lastCC&&_dpr&&(_dpa||_dipa)){
            var _depAng=_dpa?parseFloat(_dpa[1])*Math.PI/180:
              Math.atan2((valLastY===null?valCCY:valLastY)-valCCY,(valLastX===null?valCCX:valLastX)-valCCX)+parseFloat(_dipa[1])*Math.PI/180;
            valLastX=valCCX+parseFloat(_dpr[1])*Math.cos(_depAng);
            valLastY=valCCY+parseFloat(_dpr[1])*Math.sin(_depAng);
          }
        } else {
          var _depIx=_depMotion.match(/(?:^|\s)IX([+-]?\d+\.?\d*)/), _depIy=_depMotion.match(/(?:^|\s)IY([+-]?\d+\.?\d*)/);
          var _depX=_depMotion.match(/(?:^|\s)X([+-]?\d+\.?\d*)/), _depY=_depMotion.match(/(?:^|\s)Y([+-]?\d+\.?\d*)/);
          if(!_depIx&&!_depIy&&!_depX&&!_depY)
            probs.push({line:srcI,sev:'err',msg:'DEP LCT requires coordinates of end point PN'});
          if(_depIx&&valLastX!==null) valLastX+=parseFloat(_depIx[1]); else if(_depX) valLastX=parseFloat(_depX[1]);
          if(_depIy&&valLastY!==null) valLastY+=parseFloat(_depIy[1]); else if(_depY) valLastY=parseFloat(_depY[1]);
        }
        var _depIz=_depMotion.match(/(?:^|\s)IZ([+-]?\d+\.?\d*)/), _depZ=_depMotion.match(/(?:^|\s)Z([+-]?\d+\.?\d*)/);
        if(_depIz) valLastZ=valLastZ===null?null:valLastZ+parseFloat(_depIz[1]); else if(_depZ) valLastZ=parseFloat(_depZ[1]);
        if(_depIz) valZ=(valZ===null?0:valZ)+parseFloat(_depIz[1]); else if(_depZ) valZ=parseFloat(_depZ[1]);
      }
      applyValidatorMStart(_depMs);
      valRcState=''; valRcLine=-1;
      valHasXYTangent=false;
      lastRcWasArc=false;
      validateFirstPositioningMove(srcI,true,/\bFMAX\b/.test(_depMotion));
      validateCycleCallByM(_depMs,srcI);
      applyValidatorMEnd(_depMs);
      if(firstMoveLine<0) firstMoveLine=srcI;

    } else if(toks[0]==='CC'){
      rejectUnknownTokens(toks,1,[/^I?[XYZ][+-]?\d+(?:\.\d+)?$/],srcI);
      rejectDuplicateFields(toks,1,srcI);
      var _ccRead=readPole(u,{x:valLastX,y:valLastY,z:valLastZ},valPole);
      // An incremental Z after a cycle has a value only in the simulation.
      // A Q parameter without a value has its own message.
      if(_ccRead.error&&!/[XYZ][+-]?Q/.test(u)&&!(/(?:^|\s)IZ/.test(u)&&valLastZ===null&&/^Incremental/.test(_ccRead.error)))
        probs.push({line:srcI,sev:'err',msg:_ccRead.error});
      if(_ccRead.pole) valPole=_ccRead.pole;
      else if(/(?:^|\s)I?Z/.test(u)) valPole={x:null,y:null,z:null,plane:/(?:^|\s)I?Y/.test(u)?'Y/Z':'Z/X'};
      valCCX=valPole.plane==='X/Y'?valPole.x:null; valCCY=valPole.plane==='X/Y'?valPole.y:null;
      lastCC=true; ccLine=srcI; pendingCC=true;
      valPolePlace=poleKnown(valPole)?transformPoint(valTransform,{x:valPole.x||0,y:valPole.y||0,z:valPole.z||0}):null;

    // ── C arc ──
    } else if(/^C(\s|$)/.test(u)){
      var _cMInfo=analyzeMFunctionTail(toks,1), _cMotionTokens=_cMInfo.motionTokens;
      var _cMotion=_cMotionTokens.join(' '), _cEmbeddedMs=_cMInfo.codes;
      validateMTail(_cMInfo,srcI,'positioning');
      if(valPole.plane==='X/Y') validateArcAxes(_cMotionTokens,'C',srcI);
      rejectUnknownTokens(_cMotionTokens,1,[/^I?[XYZ][+-]?\d+(?:\.\d+)?$/, /^LIN_Z[+-]?\d+(?:\.\d+)?$/, /^DR[+-]$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/],srcI);
      rejectDuplicateFields(_cMotionTokens,1,srcI);
      validatePositioningFeed(_cMotionTokens,srcI);
      applyValidatorMStart(_cEmbeddedMs);
      if(!lastCC) probs.push({line:srcI,sev:'err',msg:'Circle center undefined \u2014 program CC first'});
      checkPolePlace(srcI);
      if(_cMotion.indexOf('DR+')<0&&_cMotion.indexOf('DR-')<0) probs.push({line:srcI,sev:'err',msg:'Rotation direction DR missing'});
      if(/\bRL\b/.test(_cMotion)||/\bRR\b/.test(_cMotion))
        probs.push({line:srcI,sev:'err',msg:'Radius comp. may not begin on an arc \u2014 activate RL/RR on an L block'});
      pendingCC=false; lastRcWasArc=true;
      if(valPole.plane!=='X/Y'){
        valRotationMove=false;
        validateUprightMove('C',_cMotion,srcI);
        validateFirstPositioningMove(srcI,true,/\bFMAX\b/.test(_cMotion));
        validateCycleCallByM(_cEmbeddedMs,srcI);
        applyValidatorMEnd(_cEmbeddedMs);
        if(firstMoveLine<0) firstMoveLine=srcI;
        continue;
      }
      noteUprightCorner(srcI,false);
      var _cEnd=cartesianArcEnd(_cMotion,{x:valLastX,y:valLastY,z:valZ}), _cEndX=_cEnd.x, _cEndY=_cEnd.y;
      validateArcEnd(_cEnd,srcI);
      checkMoveAfterRotation(_cMotion,srcI);
      // C DR+ without an end point is a full circle (official program 2150).
      if(valLastX!==null&&valLastY!==null&&valCCX!==null&&valCCY!==null&&_cEndX!==null&&_cEndY!==null){
        var _cStartR=Math.hypot(valLastX-valCCX,valLastY-valCCY);
        var _cEndR=Math.hypot(_cEndX-valCCX,_cEndY-valCCY);
        if(!onCircle(_cStartR,_cEndR))
          probs.push({line:srcI,sev:'err',msg:'C end point is not on the circle defined by the start point and CC'});
      }
      if(_cEndX!==null) valLastX=_cEndX; if(_cEndY!==null) valLastY=_cEndY;
      valZ=_cEnd.z; if(/(?:^|\s)LIN_Z/.test(_cMotion)) valLastZ=_cEnd.z;
      validateFirstPositioningMove(srcI,_cEnd.programmed,/\bFMAX\b/.test(_cMotion));
      validateCycleCallByM(_cEmbeddedMs,srcI);
      applyValidatorMEnd(_cEmbeddedMs);
      valHasXYTangent=true;
      if(firstMoveLine<0) firstMoveLine=srcI;

    // ── CR ──
    } else if(toks[0]==='CR'){
      var _crMInfo=analyzeMFunctionTail(toks,1), _crMotionTokens=_crMInfo.motionTokens;
      var _crMotion=_crMotionTokens.join(' '), _crEmbeddedMs=_crMInfo.codes;
      validateMTail(_crMInfo,srcI,'positioning');
      validateArcAxes(_crMotionTokens,'CR',srcI);
      rejectUnknownTokens(_crMotionTokens,1,[/^I?[XYZ][+-]?\d+(?:\.\d+)?$/, /^LIN_Z[+-]?\d+(?:\.\d+)?$/, /^R[+-]?\d+(?:\.\d+)?$/, /^DR[+-]$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/],srcI);
      rejectDuplicateFields(_crMotionTokens,1,srcI);
      validatePositioningFeed(_crMotionTokens,srcI);
      applyValidatorMStart(_crEmbeddedMs);
      if(!/(?:^|\s)R[+-]?\d/.test(_crMotion)) probs.push({line:srcI,sev:'err',msg:'Circle radius R missing'});
      if(_crMotion.indexOf('DR+')<0&&_crMotion.indexOf('DR-')<0) probs.push({line:srcI,sev:'err',msg:'Rotation direction DR missing'});
      if(/\bRL\b/.test(_crMotion)||/\bRR\b/.test(_crMotion))
        probs.push({line:srcI,sev:'err',msg:'Radius comp. may not begin on an arc \u2014 activate RL/RR on an L block'});
      var _crRm=_crMotion.match(/(?:^|\s)R[+-]?(\d+\.?\d*)/);
      var _crEnd=cartesianArcEnd(_crMotion,{x:valLastX,y:valLastY,z:valZ}), _crEndX=_crEnd.x, _crEndY=_crEnd.y;
      validateArcEnd(_crEnd,srcI);
      checkMoveAfterRotation(_crMotion,srcI);
      if(!_crEnd.programmed) probs.push({line:srcI,sev:'err',msg:'CR block has no end point'});
      if(_crRm&&valLastX!==null&&valLastY!==null&&_crEndX!==null&&_crEndY!==null){
        var _crChord=Math.hypot(_crEndX-valLastX,_crEndY-valLastY), _crRadius=parseFloat(_crRm[1]);
        if(_crRadius<=0||_crChord<1e-9||_crChord>2*_crRadius+1e-6)
          probs.push({line:srcI,sev:'err',msg:'CR geometry is impossible \u2014 end-point chord must be greater than 0 and no longer than 2R'});
      }
      if(_crEndX!==null) valLastX=_crEndX; if(_crEndY!==null) valLastY=_crEndY;
      valZ=_crEnd.z; if(/(?:^|\s)LIN_Z/.test(_crMotion)) valLastZ=_crEnd.z;
      noteUprightCorner(srcI,false);
      validateFirstPositioningMove(srcI,_crEnd.programmed,/\bFMAX\b/.test(_crMotion));
      validateCycleCallByM(_crEmbeddedMs,srcI);
      applyValidatorMEnd(_crEmbeddedMs);
      valHasXYTangent=true;
      lastRcWasArc=true;
      if(firstMoveLine<0) firstMoveLine=srcI;

    // ── CT ──
    } else if(toks[0]==='CT'){
      var _ctMInfo=analyzeMFunctionTail(toks,1), _ctMotionTokens=_ctMInfo.motionTokens;
      var _ctMotion=_ctMotionTokens.join(' '), _ctEmbeddedMs=_ctMInfo.codes;
      validateMTail(_ctMInfo,srcI,'positioning');
      validateArcAxes(_ctMotionTokens,'CT',srcI);
      rejectUnknownTokens(_ctMotionTokens,1,[/^I?[XYZ][+-]?\d+(?:\.\d+)?$/, /^LIN_Z[+-]?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/],srcI);
      rejectDuplicateFields(_ctMotionTokens,1,srcI);
      validatePositioningFeed(_ctMotionTokens,srcI);
      applyValidatorMStart(_ctEmbeddedMs);
      var _ctEnd=cartesianArcEnd(_ctMotion,{x:valLastX,y:valLastY,z:valZ});
      validateArcEnd(_ctEnd,srcI);
      checkMoveAfterRotation(_ctMotion,srcI);
      if(!_ctEnd.programmed)
        probs.push({line:srcI,sev:'warn',msg:'CT block without end point'});
      if(/\bRL\b/.test(_ctMotion)||/\bRR\b/.test(_ctMotion))
        probs.push({line:srcI,sev:'err',msg:'Radius comp. may not begin on an arc \u2014 activate RL/RR on an L block'});
      if(!valHasXYTangent) probs.push({line:srcI,sev:'err',msg:'CT requires a preceding XY contour move to define the tangent'});
      if(_ctEnd.x!==null) valLastX=_ctEnd.x; if(_ctEnd.y!==null) valLastY=_ctEnd.y;
      valZ=_ctEnd.z; if(/(?:^|\s)LIN_Z/.test(_ctMotion)) valLastZ=_ctEnd.z;
      noteUprightCorner(srcI,false);
      validateFirstPositioningMove(srcI,_ctEnd.programmed,/\bFMAX\b/.test(_ctMotion));
      validateCycleCallByM(_ctEmbeddedMs,srcI);
      applyValidatorMEnd(_ctEmbeddedMs);
      valHasXYTangent=true;
      lastRcWasArc=true;
      if(firstMoveLine<0) firstMoveLine=srcI;

    // ── LP / CP ──
    } else if(toks[0]==='LP'){
      var _lpMInfo=analyzeMFunctionTail(toks,1), _lpMotionTokens=_lpMInfo.motionTokens;
      var _lpMotion=_lpMotionTokens.join(' '), _lpEmbeddedMs=_lpMInfo.codes;
      validateMTail(_lpMInfo,srcI,'positioning');
      rejectUnknownTokens(_lpMotionTokens,1,[/^I?PR[+-]?\d+(?:\.\d+)?$/, /^(?:PA|IPA)[+-]?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/],srcI);
      rejectDuplicateFields(_lpMotionTokens,1,srcI);
      validatePositioningFeed(_lpMotionTokens,srcI);
      applyValidatorMStart(_lpEmbeddedMs);
      if(!lastCC) probs.push({line:srcI,sev:'err',msg:'Polar origin undefined \u2014 program CC before LP'});
      checkPolePlace(srcI); valRotationMove=false;
      if(valPole.plane!=='X/Y'){
        validateUprightMove('LP',_lpMotion,srcI);
        if(/\bR0\b/.test(_lpMotion)){ valRcState=''; valRcLine=-1; }
        validateFirstPositioningMove(srcI,true,/\bFMAX\b/.test(_lpMotion));
        validateCycleCallByM(_lpEmbeddedMs,srcI);
        applyValidatorMEnd(_lpEmbeddedMs);
        if(firstMoveLine<0) firstMoveLine=srcI;
        continue;
      }
      noteUprightCorner(srcI,false);
      var _vpr=_lpMotion.match(/(?:^|\s)I?PR([+-]?\d+\.?\d*)/), _vResolvedR=lpRadius(_lpMotion,null);
      var _vpa=_lpMotion.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/);
      var _vipa=_lpMotion.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
      if(_vpa&&_vipa) probs.push({line:srcI,sev:'err',msg:'LP may contain PA or IPA, not both'});
      if(!_vpr&&!_vpa&&!_vipa) probs.push({line:srcI,sev:'err',msg:'LP block has no polar end point'});
      if(valCCX!==null&&valCCY!==null){
        var _vcurR=(valLastX!==null&&valLastY!==null)?Math.hypot(valLastX-valCCX,valLastY-valCCY):null;
        var _vcurA=(valLastX!==null&&valLastY!==null)?Math.atan2(valLastY-valCCY,valLastX-valCCX):null;
        _vResolvedR=lpRadius(_lpMotion,_vcurR);
        var _vResolvedA=_vpa?parseFloat(_vpa[1])*Math.PI/180:(_vipa&&_vcurA!==null?_vcurA+parseFloat(_vipa[1])*Math.PI/180:_vcurA);
        if(_vResolvedR===null) probs.push({line:srcI,sev:'err',msg:'LP without absolute PR requires a preceding polar position'});
        if(_vResolvedA===null) probs.push({line:srcI,sev:'err',msg:'LP without absolute PA requires a preceding polar position'});
        if(_vResolvedR!==null&&_vResolvedR>=0&&_vResolvedA!==null){
          var _voldPX=valLastX,_voldPY=valLastY;
          valLastX=valCCX+_vResolvedR*Math.cos(_vResolvedA);
          valLastY=valCCY+_vResolvedR*Math.sin(_vResolvedA);
          if(_voldPX===null||_voldPY===null||Math.hypot(valLastX-_voldPX,valLastY-_voldPY)>1e-9) valHasXYTangent=true;
        }
      }
      if(_vpr&&_vResolvedR<0) probs.push({line:srcI,sev:'err',msg:'Polar radius PR must not be negative'});
      validateFirstPositioningMove(srcI,!!(_vpr||_vpa||_vipa),/\bFMAX\b/.test(_lpMotion));
      validateCycleCallByM(_lpEmbeddedMs,srcI);
      applyValidatorMEnd(_lpEmbeddedMs);
      if(firstMoveLine<0) firstMoveLine=srcI;
    } else if(toks[0]==='CP'){
      var _cpMInfo=analyzeMFunctionTail(toks,1), _cpMotionTokens=_cpMInfo.motionTokens;
      var _cpMotion=_cpMotionTokens.join(' '), _cpEmbeddedMs=_cpMInfo.codes;
      validateMTail(_cpMInfo,srcI,'positioning');
      rejectUnknownTokens(_cpMotionTokens,1,[/^(?:PA|IPA)[+-]?\d+(?:\.\d+)?$/, /^I?Z[+-]?\d+(?:\.\d+)?$/, /^DR[+-]$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/],srcI);
      rejectDuplicateFields(_cpMotionTokens,1,srcI);
      validatePositioningFeed(_cpMotionTokens,srcI);
      applyValidatorMStart(_cpEmbeddedMs);
      if(!lastCC) probs.push({line:srcI,sev:'err',msg:'Polar origin undefined \u2014 program CC before CP'});
      checkPolePlace(srcI); valRotationMove=false;
      if(valPole.plane!=='X/Y'){
        if(!/(?:^|\s)DR[+-]/.test(_cpMotion)) probs.push({line:srcI,sev:'err',msg:'Rotation direction DR missing'});
        validateUprightMove('CP',_cpMotion,srcI);
        validateFirstPositioningMove(srcI,true,/\bFMAX\b/.test(_cpMotion));
        validateCycleCallByM(_cpEmbeddedMs,srcI);
        applyValidatorMEnd(_cpEmbeddedMs);
        lastRcWasArc=true;
        if(firstMoveLine<0) firstMoveLine=srcI;
        continue;
      }
      noteUprightCorner(srcI,false);
      var _vcpa=_cpMotion.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/), _vcipa=_cpMotion.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
      if(_vcpa&&_vcipa) probs.push({line:srcI,sev:'err',msg:'CP may contain PA or IPA, not both'});
      if(_cpMotion.indexOf('DR+')<0&&_cpMotion.indexOf('DR-')<0) probs.push({line:srcI,sev:'err',msg:'Rotation direction DR missing'});
      if(_vcipa){
        var _vcipaNum=parseFloat(_vcipa[1]);
        var _vcDr=_cpMotion.indexOf('DR-')>=0?-1:1;
        if(Math.abs(_vcipaNum)<1e-12) probs.push({line:srcI,sev:'err',msg:'Incremental polar angle IPA must be non-zero'});
        else if(_vcipaNum*_vcDr<0) probs.push({line:srcI,sev:'err',msg:'For incremental CP, IPA and DR must have the same sign'});
      }
      if(/\bRL\b/.test(_cpMotion)||/\bRR\b/.test(_cpMotion))
        probs.push({line:srcI,sev:'err',msg:'Radius comp. not permitted on a CP block'});
      if(valCCX!==null&&valCCY!==null&&valLastX!==null&&valLastY!==null){
        var _vcR=Math.hypot(valLastX-valCCX,valLastY-valCCY);
        var _vcA0=Math.atan2(valLastY-valCCY,valLastX-valCCX);
        // An angle-less CP with DR is the documented/control-generated full
        // circle form (for example the floor pass in official NC11101).
        var _vcA1=_vcpa?parseFloat(_vcpa[1])*Math.PI/180:
          (_vcipa?_vcA0+parseFloat(_vcipa[1])*Math.PI/180:_vcA0);
        valLastX=valCCX+_vcR*Math.cos(_vcA1);
        valLastY=valCCY+_vcR*Math.sin(_vcA1);
        valHasXYTangent=true;
      }
      var _vcpiz=_cpMotion.match(/(?:^|\s)IZ([+-]?\d+\.?\d*)/), _vcpz=_cpMotion.match(/(?:^|\s)Z([+-]?\d+\.?\d*)/);
      if(_vcpiz) valZ=(valZ===null?0:valZ)+parseFloat(_vcpiz[1]);
      else if(_vcpz) valZ=parseFloat(_vcpz[1]);
      if(_vcpiz) valLastZ=valLastZ===null?null:valLastZ+parseFloat(_vcpiz[1]); else if(_vcpz) valLastZ=parseFloat(_vcpz[1]);
      validateFirstPositioningMove(srcI,!!(_vcpa||_vcipa||_vcpiz||_vcpz),/\bFMAX\b/.test(_cpMotion));
      validateCycleCallByM(_cpEmbeddedMs,srcI);
      applyValidatorMEnd(_cpEmbeddedMs);
      lastRcWasArc=true;
      if(firstMoveLine<0) firstMoveLine=srcI;

    // ── L ──
    } else if(toks[0]==='L'){
      var _li=srcI;
      var _lTokens=u.split(/\s+/);
      var _lMInfo=analyzeMFunctionTail(_lTokens,1), _lMotionTokens=_lMInfo.motionTokens;
      var _lMotion=_lMotionTokens.join(' '), _embeddedMs=_lMInfo.codes;
      validateMTail(_lMInfo,srcI,'positioning');
      var hasAxis=/I?[XYZ][+-]?\d/.test(_lMotion), _lStartsRc=false;
      var hasF=/\bF/.test(_lMotion);
      if(/(?:^|\s)I?[ABC](?=[+\-\d\s]|$)/.test(_lMotion))
        probs.push({line:srcI,sev:'err',msg:'Rotary axes A/B/C are not supported by the simulator'});
      rejectUnknownTokens(_lMotionTokens,1,[/^I?[XYZ][+-]?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/, /^(?:RL|RR|R0)$/, /^I?[ABC].*$/],srcI);
      rejectDuplicateFields(_lMotionTokens,1,srcI);
      validatePositioningFeed(_lMotionTokens,srcI);
      for(var _lti=1;_lti<_lMotionTokens.length;_lti++){
        var _lt=_lMotionTokens[_lti];
        if(/^I?[XYZABC]/.test(_lt)&&!/^I?[XYZ][+-]?\d+(?:\.\d+)?$/.test(_lt))
          probs.push({line:srcI,sev:'err',msg:'Malformed or unsupported coordinate token "'+_lt+'"'});
      }
      // Known start-of-block spindle functions affect this positioning move.
      // Other M numbers are intentionally accepted without inventing
      // machine-specific simulation semantics for them.
      applyValidatorMStart(_embeddedMs);
      // Z depth vs LCUTS check
      var _zm2=_lMotion.match(/\bZ([+-]?\d+\.?\d*)/);
      if(_zm2){ var _nz=parseFloat(_zm2[1]); if(valSurfZ!==null && _nz<valSurfZ) valZ=_nz; }
      if(!hasAxis&&!hasF)
        probs.push({line:srcI,sev:'warn',msg:'Empty L block \u2014 program X, Y, Z or F'});
      if(/\bFMAX\b/.test(_lMotion)&&(valRcState==='RL'||valRcState==='RR')&&!/\bR0\b/.test(_lMotion))
        probs.push({line:srcI,sev:'warn',msg:'FMAX with active radius comp. \u2014 program a feed rate for cutting'});
      // Evaluate each coordinate independently: a signed Y must not hide an
      // unsigned X in the same block.
      for(var _signI=1;_signI<_lMotionTokens.length;_signI++){
        if(/^I?[XYZ]\d/.test(_lMotionTokens[_signI])){
          probs.push({line:srcI,sev:'warn',msg:'Sign missing in '+_lMotionTokens[_signI]+' \u2014 TNC coordinates require + or -'});
          break;
        }
      }
      checkMoveAfterRotation(_lMotion,srcI);
      validateFirstPositioningMove(srcI,hasAxis,/\bFMAX\b/.test(_lMotion));
      // M5 takes effect at the end of the block, after the move above.
      applyValidatorMEnd(_embeddedMs);
      // RL/RR tracking
      if(/\bRL\b/.test(_lMotion)){
        _lStartsRc=!valRcState;
        if(valRcState==='RR') probs.push({line:srcI,sev:'err',msg:'Change of radius comp. RR \u2192 RL \u2014 cancel with R0 first'});
        valRcState='RL'; valRcLine=srcI; lastRcWasArc=false;
      } else if(/\bRR\b/.test(_lMotion)){
        _lStartsRc=!valRcState;
        if(valRcState==='RL') probs.push({line:srcI,sev:'err',msg:'Change of radius comp. RL \u2192 RR \u2014 cancel with R0 first'});
        valRcState='RR'; valRcLine=srcI; lastRcWasArc=false;
      } else if(/\bR0\b/.test(_lMotion)){
        valRcState=''; valRcLine=-1;
      }
      validateCycleCallByM(_embeddedMs,srcI);
      // RL/RR cannot start with a Z move: there is no lateral edge to offset
      // against. Later the tool plunges beside the contour (official program 2070).
      var _isIX4=/(?:^|\s)IX/.test(_lMotion), _isIY4=/(?:^|\s)IY/.test(_lMotion);
      var _xm4=_lMotion.match(/(?:^|\s)I?X([+-]?\d+\.?\d*)/), _ym4=_lMotion.match(/(?:^|\s)I?Y([+-]?\d+\.?\d*)/);
      var _oldVX4=valLastX, _oldVY4=valLastY;
      var _newVX4 = _xm4 ? (_isIX4 && valLastX!==null ? valLastX+parseFloat(_xm4[1]) : parseFloat(_xm4[1])) : valLastX;
      var _newVY4 = _ym4 ? (_isIY4 && valLastY!==null ? valLastY+parseFloat(_ym4[1]) : parseFloat(_ym4[1])) : valLastY;
      var _lHasCoord=/(?:^|\s)I?[XYZ][+-]?\d/.test(_lMotion);
      if(_lHasCoord&&_oldVX4!==null&&_oldVY4!==null&&_newVX4!==null&&_newVY4!==null)
        valHasXYTangent=Math.hypot(_newVX4-_oldVX4,_newVY4-_oldVY4)>1e-9;
      if(_lStartsRc &&
         /(?:^|\s)I?Z[+-]?\d/.test(_lMotion) &&
         _oldVX4!==null && _oldVY4!==null && _newVX4!==null && _newVY4!==null){
        if(Math.abs(_newVX4-_oldVX4)<1e-6 && Math.abs(_newVY4-_oldVY4)<1e-6)
          probs.push({line:srcI,sev:'err',msg:'Radius comp. '+valRcState+' on a pure Z move \u2014 comp needs XY motion'});
      }
      valLastX=_newVX4; valLastY=_newVY4;
      var _zm4=_lMotion.match(/(?:^|\s)(I?)Z([+-]?\d+\.?\d*)/);
      if(_zm4) valLastZ=!_zm4[1]?parseFloat(_zm4[2]):valLastZ===null?null:valLastZ+parseFloat(_zm4[2]);
      noteUprightCorner(srcI,false);
      if(!isNaN(parseFloat((_lMotion.match(/\bF\+?(\d+\.?\d*)/)||[])[1]))) {
        var _fv=parseFloat((_lMotion.match(/\bF\+?(\d+\.?\d*)/)||[0,0])[1]);
        if(_fv>100000) probs.push({line:srcI,sev:'warn',msg:'Feed rate F'+_fv+' exceeds 100000 mm/min'});
      }
      var _coords=(_lMotion.matchAll?Array.from(_lMotion.matchAll(/[XYZ]([+-]?\d+\.?\d*)/g)):(function(){var r=[],m,re=/[XYZ]([+-]?\d+\.?\d*)/g;while((m=re.exec(_lMotion)))r.push(m);return r;})());
      _coords.forEach(function(mc){var v=parseFloat(mc[1]);if(Math.abs(v)>10000) probs.push({line:srcI,sev:'warn',msg:'Coordinate '+mc[0]+' exceeds \xb110000 mm limit'});});
      if(firstMoveLine<0) firstMoveLine=srcI;

    // ── RND ──
    } else if(toks[0]==='RND'){
      rejectUnknownTokens(toks,1,[/^R\+?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/],srcI);
      rejectDuplicateFields(toks,1,srcI);
      validatePositioningFeed(toks,srcI);
      var _rndRm=u.match(/(?:^|\s)R\+?(\d+\.?\d*)/);
      if(!_rndRm||parseFloat(_rndRm[1])<=0)
        probs.push({line:srcI,sev:'err',msg:'Rounding radius must be greater than 0'});
      noteUprightCorner(srcI,false,'RND');

    // ── CHF ──
    } else if(toks[0]==='CHF'){
      rejectUnknownTokens(toks,1,[/^\+?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/],srcI);
      rejectDuplicateFields(toks,1,srcI);
      validatePositioningFeed(toks,srcI);
      var _chfm=u.match(/^CHF\s+\+?(\d+(?:\.\d+)?)(?:\s|$)/);
      if(!_chfm||parseFloat(_chfm[1])<=0)
        probs.push({line:srcI,sev:'err',msg:'Chamfer length must be greater than 0'});
      noteUprightCorner(srcI,false,'CHF');

    // ── CYCL DEF 7, 8, 10: act at once, the cycle armed for CYCL CALL stays ──
    } else if(/^(?:CYCL DEF (?:7|8|10)(?=[.\s]|$)|TRANS DATUM (?:AXIS|RESET)\b)/.test(u)){
      var _tfRow=readTransformRow(u,valTransformDef,valTransform);
      if(!_tfRow) probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: CYCL DEF <number>.<sub-block>'});
      else {
        for(var _tfi=0;_tfi<_tfRow.issues.length;_tfi++)
          probs.push({line:srcI,sev:_tfRow.issues[_tfi].sev,msg:_tfRow.issues[_tfi].msg});
        valTransformDef=_tfRow.open; valTransformLine=srcI;
        if(_tfRow.cycle===10&&(valRcState==='RL'||valRcState==='RR')){
          probs.push({line:srcI,sev:'warn',msg:'CYCL DEF 10 cancels the active radius comp. '+valRcState+' \u2014 program it again after the rotation'});
          valRcState=''; valRcLine=-1;
        }
        if(_tfRow.next){
          checkTransformUnderComp(_tfRow.next,'CYCL DEF '+_tfRow.cycle,srcI);
          if(_tfRow.next.angle!==valTransform.angle) valRotationMove=true;
          changeValTransform(_tfRow.next);
        }
      }

    // ── CYCL DEF 14: labels of the contour subprograms (p. 283) ──
    } else if(/^CYCL DEF 14(?=[.\s]|$)/.test(u)){
      var _c14=u.match(/^CYCL DEF 14\.(\d+)(?=\s|$)/);
      if(!_c14) probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: CYCL DEF 14.0 CONTOUR'});
      else if(_c14[1]==='0'){
        valContour={labels:[],line:srcI};
        var _c14Next='';
        for(var _c14j=i+1;_c14j<expandedVal.length&&!_c14Next;_c14j++)
          _c14Next=normalizeNcBlockWhitespace(expandedVal[_c14j].text.trim().toUpperCase().replace(/^[ \t]*\d+[ \t]+(?=[A-Z])/,'').split(';')[0]);
        if(!/^CYCL DEF 14\.[1-9]/.test(_c14Next))
          probs.push({line:srcI,sev:'err',msg:'CYCL DEF 14.0 has no sub-block \u2014 program CYCL DEF 14.1 CONTOUR LABEL1'});
      } else {
        var _c14Labels=slContourLabelList(u);
        if(!valContour) probs.push({line:srcI,sev:'err',msg:'CYCL DEF 14.'+_c14[1]+' without CYCL DEF 14.0 \u2014 program CYCL DEF 14.0 CONTOUR before it'});
        if(!_c14Labels) probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: CYCL DEF 14.1 CONTOUR LABEL<no.> /<no.> ...'});
        else {
          for(var _c14k=0;_c14k<_c14Labels.length;_c14k++){
            var _c14n=_c14Labels[_c14k];
            if(_c14n<1||_c14n>65535) probs.push({line:srcI,sev:'err',msg:'Label number must be within 1..65535'});
            else if(!definedLbls[String(_c14n)]) probs.push({line:srcI,sev:'err',msg:'Label number not allocated \u2014 LBL '+_c14n+' missing'});
          }
          if(valContour){
            valContour.labels=valContour.labels.concat(_c14Labels); valContour.labelLine=srcI;
            if(valContour.labels.length>12) probs.push({line:srcI,sev:'err',msg:'CYCL DEF 14: at most 12 labels can be programmed (p. 283)'});
          }
        }
      }

    // ── CYCL DEF ──
    } else if(u.indexOf('CYCL DEF')===0){
      var _cnum=u.match(/CYCL\s+DEF\s+(\d+)/);
      var _supportedCycle=_cnum&&!!CYCLE_Q_PARAMS[_cnum[1]], _isPreset=!!_cnum&&_cnum[1]==='247';
      var _isPattern=!!_cnum&&(_cnum[1]==='220'||_cnum[1]==='221'); // leaves the machining cycle and M89 active
      var _isContourData=!!_cnum&&(_cnum[1]==='270'||_cnum[1]==='20'); // data for Cycles 21 to 25, no machining cycles
      if(!_cnum) probs.push({line:srcI,sev:'err',msg:'Faulty block \u2014 expected: CYCL DEF <number>'});
      else if(!_supportedCycle&&!(compat&&skippedCycle(+_cnum[1]))) probs.push({line:srcI,sev:'err',msg:'CYCL DEF '+_cnum[1]+' is not supported by the simulator (supported: '+SUPPORTED_CYCLES+')'});
      var _qd=u.match(/Q200\s*=\s*([+-]?[\d.]+)/); if(_qd&&parseFloat(_qd[1])<0) probs.push({line:srcI,sev:'warn',msg:'Q200 (safety clearance) must be >= 0'});
      var _qd2=u.match(/Q201\s*=\s*([+-]?[\d.]+)/); if(_qd2&&parseFloat(_qd2[1])>0) probs.push({line:srcI,sev:'err',msg:'Q201 depth must be negative (below surface) — the cycle will not cut'});
      var _qd3=u.match(/Q335\s*=\s*([+-]?[\d.]+)/); if(_qd3&&parseFloat(_qd3[1])<=0) probs.push({line:srcI,sev:'err',msg:'Q335 bore diameter must be greater than 0'});
      var _qd4=u.match(/Q206\s*=\s*\+?(\d*\.?\d+)/); if(_qd4&&parseFloat(_qd4[1])===0) probs.push({line:srcI,sev:'err',msg:'Q206 feed rate may not be 0'});
      if(_isPreset){
        checkTransformUnderComp(NO_TRANSFORM,'CYCL DEF 247',srcI);
        valRotationMove=valTransform.angle!==0;
        changeValTransform(NO_TRANSFORM);
      } else if(!_isPattern&&!_isContourData){
        valModalCycle=false; // a new machining cycle cancels M89
        valSkippedCycle=!_supportedCycle&&!!_cnum&&!!compat&&skippedCycle(+_cnum[1]);
        hasCycleDef=!!_supportedCycle; lastCycleLine=srcI; activeCycleDef=!!_supportedCycle;
        valCallCycleNum=_cnum?parseInt(_cnum[1]):0;
      }
      valCycleQ={}; valCycleQSeen={}; valCycleLine=srcI; valCycleNum=_cnum?parseInt(_cnum[1]):0; valInCycle=true;
      var _inlineQRe=/Q(\d+)\s*=\s*(.*?)(?=\s+Q\d+\s*=|$)/ig, _inlineQm;
      while((_inlineQm=_inlineQRe.exec(u))){
        recordCycleQExpression('Q'+_inlineQm[1],_inlineQm[2],srcI);
      }

    // ── Q inside CYCL DEF ──
    } else if(/^\s*Q\d+/.test(u) && valInCycle){
      var qpm=u.match(/^Q(\d+)\s*(?:=\s*)?(.+)$/i);
      if(!qpm) probs.push({line:srcI,sev:'err',msg:'Faulty cycle parameter \u2014 expected: Q<number>=<value>'});
      else recordCycleQExpression('Q'+qpm[1],qpm[2],srcI);

    // ── CYCL CALL ──
    } else if(u.indexOf('CYCL CALL')===0){
      var _callPos=toks[2]==='POS', _callMInfo=analyzeMFunctionTail(toks,2);
      var _callTokens=_callMInfo.motionTokens, _callMotion=_callTokens.join(' ');
      validateMTail(_callMInfo,srcI,'cycle call');
      applyValidatorMStart(_callMInfo.codes);
      if(toks[2]==='PAT') probs.push({line:srcI,sev:'err',msg:'CYCL CALL PAT (PATTERN DEF, point tables) is not supported by the simulator'});
      else if(!_callPos){
        if(_callTokens.length>2) probs.push({line:srcI,sev:'err',msg:'Unsupported tokens after CYCL CALL'});
      } else {
        rejectUnknownTokens(_callTokens,3,[/^I?[XYZ][+-]?\d+(?:\.\d+)?$/, /^(?:FMAX|FAUTO|F\+?\d+(?:\.\d+)?)$/],srcI);
        rejectDuplicateFields(_callTokens,3,srcI);
        validatePositioningFeed(_callTokens,srcI);
        if(!/\sI?X[+-]?\d/.test(_callMotion)||!/\sI?Y[+-]?\d/.test(_callMotion)||!/\sI?Z[+-]?\d/.test(_callMotion))
          probs.push({line:srcI,sev:'err',msg:'CYCL CALL POS requires all three coordinates X, Y and Z'});
        var _callEnd=cartesianArcEnd(_callMotion,{x:valLastX,y:valLastY,z:null});
        validateArcEnd(_callEnd,srcI);
        valRotationMove=false; valLastZ=null;
        if(_callEnd.x!==null) valLastX=_callEnd.x; if(_callEnd.y!==null) valLastY=_callEnd.y;
        valHasXYTangent=false; lastRcWasArc=false;
        validateFirstPositioningMove(srcI,true,/\bFMAX\b/.test(_callMotion));
        if(firstMoveLine<0) firstMoveLine=srcI;
      }
      if(!hasCycleDef){ if(!valSkippedCycle) probs.push({line:srcI,sev:'err',msg:'No cycle defined \u2014 CYCL DEF missing before CYCL CALL'}); }
      else { valCycleRan=true; checkSpindleForCycle(srcI); checkChangedCycles(); validateContourCall(srcI); }
      if(valRcState==='RL'||valRcState==='RR')
        probs.push({line:srcI,sev:'err',msg:'Radius comp. '+valRcState+' active \u2014 program R0 before CYCL CALL'});
      if(rigidTapping(valCallCycleNum) && !(valSpindleS>0))
        probs.push({line:srcI,sev:'err',msg:'CYCL '+valCallCycleNum+' requires a positive S on the current TOOL CALL'});
      applyValidatorMEnd(_callMInfo.codes);

    // ── M functions ──
    } else if(/^M\d+/.test(u)){
      var _standaloneMInfo=analyzeMFunctionTail(toks,0);
      validateMTail(_standaloneMInfo,srcI,'standalone');
      applyValidatorMStart(_standaloneMInfo.codes);
      if(_standaloneMInfo.codes.indexOf('M99')>=0) validateCycleCallByM(_standaloneMInfo.codes,srcI);
      applyValidatorMEnd(_standaloneMInfo.codes);

    // ── LBL / CALL LBL ──
    } else if(toks[0]==='LBL'||u.indexOf('CALL LBL')===0){
      if(u.indexOf('CALL LBL')===0){
        var _cm=u.match(/CALL LBL\s+(\d+)/);
        if(_cm && !definedLbls[_cm[1]]) probs.push({line:srcI,sev:'err',msg:'Label number not allocated \u2014 LBL '+_cm[1]+' missing'});
        var _rep=u.match(/REP\s*([+-]?\d+)/);
        if(_rep&&parseInt(_rep[1])<1) probs.push({line:srcI,sev:'err',msg:'REP must be at least 1'});
      } else {
        var _ln=u.match(/^LBL\s+(\d+)/);
        if(_ln&&_ln[1]!=='0'&&duplicateLbls[_ln[1]]) probs.push({line:srcI,sev:'err',msg:'Label number allocated twice \u2014 LBL '+_ln[1]});
      }
    } else {
      probs.push({line:srcI,sev:'err',msg:'Block is not supported by the simulator: '+u});
    }
  }

  closeTransformDefinition();

  // Final checks
  if(!hasBegin) probs.push({line:0,sev:'err',msg:'BEGIN PGM missing'});
  if(!hasEnd)   probs.push({line:lines.length-1,sev:'err',msg:'END PGM missing'});
  if(!hasToolCall&&hasBegin) probs.push({line:firstMoveLine>0?firstMoveLine:1,sev:'warn',msg:'No TOOL CALL programmed'});
  // No BLK FORM is a supported toolpath-only mode. Warn only when the box
  // definition is genuinely half-finished.
  if(hasBlk1!==hasBlk2) probs.push({line:0,sev:'warn',msg:'BLK FORM incomplete'});
  if(_cylPending) probs.push({line:lines.length-1,sev:'err',msg:'BLK FORM CYLINDER is missing its 0.2 radius/top block'});
  if((valRcState==='RL'||valRcState==='RR') && !liveEdit) probs.push({line:valRcLine,sev:'err',msg:'Radius comp. '+valRcState+' still active at END PGM \u2014 cancel with R0'});

  // A block inside a jump loop or a repeated label is validated on every pass.
  var _seenProblem={};
  if(compat) probs=softenCompatProblems(probs,compat);
  return probs.filter(function(p){
    var key=p.line+'|'+p.sev+'|'+p.msg;
    if(_seenProblem[key]) return false;
    return _seenProblem[key]=true;
  });
}

// Keep diagnostics produced only while constructing the real toolpath (for
// example a geometrically unfit compensated corner) on the parse result.  The
// optional legacy global is mirrored for the existing VM regression harnesses;
// browser UI code reads result.problems and never depends on that global.
function pushParseProblem(list, problem){
  if(list) list.push(problem);
  if(typeof probs !== 'undefined' && probs !== list) probs.push(problem);
}

function parseProgramBounded(code){
  // Normalize: replace commas with dots in decimal numbers (0,5 → 0.5)
  code = code.replace(/(\d),(\d)/g, '$1.$2');
  // Strip leading block numbers from real exported .H files (see validateProgram).
  code = code.replace(/^[ \t]*\d+[ \t]+/gm, '');
  
  var compat = typeof adaptProgram==='function' ? adaptProgram(code) : null;
  if(compat) code = compat.code;

  var lines = code.split('\n');
  var parseProblems = [];
  var blkMin = {x:0,y:0,z:0};
  var blkMax = {x:100,y:80,z:40};
  var blkCyl = null; // {cx, cy, r, zMin, zMax} if cylindrical blank
  _WORKPIECE_TOP_Z = 0;
  var hasBlkDefinition = false;
  var boxMinComplete = false, boxMaxComplete = false;
  var ccx=null, ccy=null;
  var pole={x:null,y:null,z:null,plane:'X/Y'}; // ccx and ccy are its coordinates in X/Y, else null
  var feed = DEFAULT_FEED;
  lastDefinedFeed = DEFAULT_FEED;
  // FAUTO in the supported fixed cycles follows the feed from the current
  // TOOL CALL. Keep it separate from the ordinary modal feed, which later L/C
  // blocks are allowed to change without redefining the tool's automatic feed.
  var toolCallFeed = DEFAULT_FEED;
  var rcState = '';
  // Programmed deltas from the CURRENT TOOL CALL block (Heidenhain semantics:
  // these are ADDED to the tool-table deltas and affect only the tool PATH /
  // length compensation, never the physical cutting shape). Captured per-segment
  // so repeated TOOL CALLs of the same tool with different DL/DR each keep
  // their own values instead of "last call wins retroactively".
  var curDLpgm = 0, curDRpgm = 0;
  // M89 = MODAL cycle call: the active cycle runs after EVERY positioning block
  // until cancelled by M99 (which itself calls the cycle one last time).
  var modalCycleCall = false;
  var toolNum = 1;
  var spindleS = 0; // spindle speed from the CURRENT TOOL CALL S...
  var spindleOn = false;  // M3/M4 = true, M5 = false
  var spindleDir = 0;     // +1=M3/M13, -1=M4/M14, 0=stopped/not selected
  var activeThreadHand = 0; // +1 right-hand, -1 left-hand during CYCL 206, 207, 209
  var coolantOn = false;  // M7/M8 = true, M9 = false
  var qVars = {};         // Q parameter values {1:50, 2:30, ...}
  var qSnapshots = [null]; // immutable snapshots of qVars indexed by qSnapId (0 = empty)
  var curQSnapId = 0;
  var cycleOnlyQ = {};    // values that only a cycle definition or the control has set: not shown in Q-Watch
  var trackControlQ = controlQTracker(qVars,lines);
  CONTROL_Q.forEach(function(n){ cycleOnlyQ[n]=true; });
  var openCycle = null;   // the cycle whose Q rows are being read
  var curCC = null;       // latest CC pole {x, y} shared by reference across segments
  var _metaCC = null, _metaCycleType = 0, _metaQSnapId = 0, _metaOriginLine = 0;
  function _snapshotQVars(){
    var snap = {};
    for(var qk in qVars) if(Object.prototype.hasOwnProperty.call(qVars, qk)&&!cycleOnlyQ[qk]) snap[qk] = qVars[qk];
    qSnapshots.push(snap);
    return qSnapshots.length - 1;
  }
  var pendingDefTool = 0; // tool number from TOOL DEF
  var activeCycle = null; // current radius compensation: '', 'RL', 'RR', 'R0'
  // TOOL CALL is illegal while RL/RR is active. Once encountered, suppress
  // subsequent compensated motion until an explicit R0 instead of silently
  // drawing a plausible nominal path with the new tool.
  var radiusCompBlocked = false;
  // True only while still inside a CYCL DEF's own multi-line Q-parameter
  // continuation block (the Q200=.../Q201=... lines right after CYCL DEF).
  // Without this, activeCycle (which is never reset to null after the cycle
  // is defined) would keep redirecting EVERY later "Qnn = ..." assignment
  // anywhere in the rest of the program into the stale cycle object instead
  // of qVars — silently breaking any Q-parameter reused after a cycle.
  var inCycleParamBlock = false;
  // Cycles 7, 8, 10 and 247 act at once and leave activeCycle, the cycle armed
  // for CYCL CALL/M99/M89, alone. Everything below works in programmed
  // coordinates; appendSegment places the finished segment on the workpiece.
  var transform = NO_TRANSFORM;
  var transformDef = null;  // open CYCL DEF 7/8/10 definition (its .0 row was read)
  // Cycles 220, 221 and 247 act at once too, but after their Q rows: this object
  // receives them instead of activeCycle. A pattern then waits for runPattern().
  var defActiveParams = null;
  // Cycle 14 (labels of the contour) and Cycle 270 (contour train data) are DEF-active.
  var contourDef = null, trainDef = null, contourData = null, lastRough = null; // the tool of the last Cycle 22
  var pendingPattern = null;
  // start above the (default) stock; adjusted after we know blkMax
  var pos = {x:0,y:0,z:0};
  var sub = [];
  var generatedWork=0;
  function checkBudget(count,line){
    if(!isFinite(count)||count<0||generatedWork+count>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(line);
  }
  function placeSegment(segment){
    var tf=transform;
    segment.trans=tf;
    segment.from=transformPoint(tf,segment.from); segment.to=transformPoint(tf,segment.to);
    if(segment.rcGeom){
      // One copy per contour element: compensation groups segments by it.
      if(!segment.rcGeom.placed) segment.rcGeom.placed=placeGeom(tf,segment.rcGeom);
      segment.rcGeom=segment.rcGeom.placed;
    }
    if(segment.apprSpec) segment.apprSpec.programmedEnd=transformPoint(tf,segment.apprSpec.programmedEnd);
    if(segment.depSpec) segment.depSpec.end=transformPoint(tf,segment.depSpec.end);
    if(tf.mirrored){
      segment.rc=mirroredSide(segment.rc);
      if(segment.apprSpec) segment.apprSpec.side=mirroredSide(segment.apprSpec.side);
      if(segment.depSpec) segment.depSpec.side=mirroredSide(segment.depSpec.side);
    }
  }
  // The tool does not move: only its programmed coordinates change.
  function changeTransform(next){
    if(sameTransform(next,transform)) return;
    var place=transformPoint(transform,pos);
    transform=next;
    pos=untransformPoint(transform,place);
  }
  function appendSegment(segment){
    if(!transform.identity) placeSegment(segment);
    if(segment.cc===undefined) segment.cc=_metaCC;
    if(segment.cycleType===undefined) segment.cycleType=_metaCycleType;
    if(segment.qSnapId===undefined) segment.qSnapId=_metaQSnapId;
    if(segment.originLine===undefined) segment.originLine=_metaOriginLine;
    segment.modalM=modalM;
    checkBudget(1,segment.srcLine); generatedWork++; sub.push(segment);
  }
  // Modal M functions beside spindle and coolant, only for the status display
  // (KT pp. 233-235: which function cancels which).
  var modalM=[];
  function trackModalM(text){
    var re=/\bM(\d+)((?: (?!M\d)\S+)*)/g, m, next=modalM;
    while((m=re.exec(text))){
      var n=+m[1], group=MODAL_M_GROUPS[n];
      if(n===0||n===2||n===30) next=[];
      if(!group) continue;
      next=next.filter(function(c){ return MODAL_M_GROUPS[c.slice(1)]!==group; });
      if(!MODAL_M_CANCEL[n]&&!((n===103||n===118||n===120)&&!m[2])) next=next.concat('M'+n);
    }
    modalM=next;
  }
  var blockIndex = 0;
  var startSet = false;

  function embeddedMCodes(lineText){
    return (String(lineText||'').match(/\bM\d+\b/g)||[]).map(function(m){ return m.toUpperCase(); });
  }

  function beginPositioningFeed(blockText){
    var prior=feed;
    var rapid=/\bFMAX\b/.test(blockText);
    var automatic=/\bFAUTO\b/.test(blockText);
    var numeric=blockText.match(/\bF\+?(\d+(?:\.\d+)?)/);
    if(automatic) feed=toolCallFeed;
    else if(rapid) feed=9999;
    else if(numeric) feed=parseFloat(numeric[1]);
    if(!rapid&&!isNaN(feed)&&feed<9000) lastDefinedFeed=feed;
    return {prior:prior,rapid:rapid};
  }

  function endPositioningFeed(state){
    if(state&&state.rapid) feed=state.prior;
  }

  function applyKnownMStart(codes){
    for(var msi=0;msi<codes.length;msi++){
      if(codes[msi]==='M3'||codes[msi]==='M13'){ spindleOn=true; spindleDir=1; }
      else if(codes[msi]==='M4'||codes[msi]==='M14'){ spindleOn=true; spindleDir=-1; }
      if(codes[msi]==='M7'||codes[msi]==='M8'||codes[msi]==='M13'||codes[msi]==='M14')
        coolantOn=true;
    }
  }

  function applyKnownMEnd(codes){
    for(var mei=0;mei<codes.length;mei++){
      if(codes[mei]==='M0'||codes[mei]==='M2'||codes[mei]==='M30'){
        spindleOn=false; spindleDir=0; coolantOn=false;
      }
      else if(codes[mei]==='M5'||codes[mei]==='M6'){ spindleOn=false; spindleDir=0; }
      else if(codes[mei]==='M9') coolantOn=false;
    }
  }

  function cycleCallForMCodes(codes){
    var hasM89=codes.indexOf('M89')>=0, hasM99=codes.indexOf('M99')>=0;
    if(hasM89) modalCycleCall=true;
    var callCycle=hasM89||hasM99||modalCycleCall;
    if(hasM99) modalCycleCall=false;
    return callCycle;
  }

  function finishMControlBlock(codes,srcLine){
    var stopCode='';
    for(var mci=0;mci<codes.length;mci++){
      if(/^(?:M0|M2|M6|M30)$/.test(codes[mci])){ stopCode=codes[mci]; break; }
    }
    if(stopCode){
      appendSegment({from:{x:pos.x,y:pos.y,z:pos.z},to:{x:pos.x,y:pos.y,z:pos.z},
        rapid:true,feed:DEFAULT_FEED,len:0.001,blockIndex:blockIndex,srcLine:srcLine,
        rc:'',spindleOn:spindleOn,spindleDir:spindleDir,coolantOn:coolantOn,
        toolNum:toolNum,isMseg:true,stop:true,stopCode:stopCode});
      blockIndex++;
    }
    return codes.indexOf('M2')>=0||codes.indexOf('M30')>=0;
  }

  // first pass for BLK FORM so start Z is correct
  for(var p=0;p<lines.length;p++){
    var lu = normalizeNcBlockWhitespace(lines[p].trim().replace(/;.*$/,'').trim().toUpperCase());
    if(lu.indexOf('BLK FORM CYLINDER')===0){
      hasBlkDefinition = true;
      // CYL: 0.1 has center X Y and Z min; 0.2 has radius (X=Y=R) and Z max
      var cx=lu.match(/X([+-]?\d+\.?\d*)/),cy=lu.match(/Y([+-]?\d+\.?\d*)/),cz=lu.match(/Z([+-]?\d+\.?\d*)/);
      if(cx&&cy&&cz){
        var r=0; // radius comes from 0.2 line, read below
        blkMin.x=parseFloat(cx[1]); blkMin.y=parseFloat(cy[1]); blkMin.z=parseFloat(cz[1]);
      }
    } else if(lu.indexOf('BLK FORM 0.1')===0){
      hasBlkDefinition = true;
      var x1=lu.match(/X([+-]?\d+\.?\d*)/),y1=lu.match(/Y([+-]?\d+\.?\d*)/),z1=lu.match(/Z([+-]?\d+\.?\d*)/);
      boxMinComplete = !!(x1&&y1&&z1);
      if(x1)blkMin.x=parseFloat(x1[1]); if(y1)blkMin.y=parseFloat(y1[1]); if(z1)blkMin.z=parseFloat(z1[1]);
    } else if(lu.indexOf('BLK FORM 0.2')===0){
      hasBlkDefinition = true;
      var x2=lu.match(/X([+-]?\d+\.?\d*)/),y2=lu.match(/Y([+-]?\d+\.?\d*)/),z2=lu.match(/Z([+-]?\d+\.?\d*)/);
      boxMaxComplete = !!(x2&&y2&&z2);
      if(x2)blkMax.x=parseFloat(x2[1]); if(y2)blkMax.y=parseFloat(y2[1]); if(z2)blkMax.z=parseFloat(z2[1]);
      _WORKPIECE_TOP_Z = blkMax.z;
    }
  }
  // For CYLINDER: reconstruct bounding box from center+radius
  for(var p=0;p<lines.length;p++){
    var lu2 = normalizeNcBlockWhitespace(lines[p].trim().replace(/;.*$/,'').trim().toUpperCase());
    if(lu2.indexOf('BLK FORM CYLINDER')===0){
      var cxm=lu2.match(/X([+-]?\d+\.?\d*)/),cym=lu2.match(/Y([+-]?\d+\.?\d*)/),czm=lu2.match(/Z([+-]?\d+\.?\d*)/);
      var cylCx=cxm?parseFloat(cxm[1]):50, cylCy=cym?parseFloat(cym[1]):50, cylZ0=czm?parseFloat(czm[1]):0;
      for(var p2=p+1;p2<lines.length&&p2<p+3;p2++){
        var lu3=normalizeNcBlockWhitespace(lines[p2].trim().replace(/;.*$/,'').trim().toUpperCase());
        if(lu3.indexOf('BLK FORM 0.2')===0){
          var rx=lu3.match(/X([+-]?\d+\.?\d*)/),rz=lu3.match(/Z([+-]?\d+\.?\d*)/);
          var rad=rx?Math.abs(parseFloat(rx[1])):50;
          var cylZ1=rz?parseFloat(rz[1]):20;
          blkCyl={cx:cylCx, cy:cylCy, r:rad, zMin:cylZ0, zMax:cylZ1};
          blkMin.x=cylCx-rad; blkMax.x=cylCx+rad;
          blkMin.y=cylCy-rad; blkMax.y=cylCy+rad;
          blkMin.z=cylZ0;     blkMax.z=cylZ1;
          break;
        }
      }
      break;
    }
  }
  if(compat&&compat.cylinder&&!hasBlkDefinition){ // BLK FORM CYLINDER Z R L DIST
    blkCyl=compat.cylinder; hasBlkDefinition=true;
    blkMin={x:blkCyl.cx-blkCyl.r,y:blkCyl.cy-blkCyl.r,z:blkCyl.zMin};
    blkMax={x:blkCyl.cx+blkCyl.r,y:blkCyl.cy+blkCyl.r,z:blkCyl.zMax};
    _WORKPIECE_TOP_Z=blkMax.z;
  }
  var zeroBox = boxMinComplete&&boxMaxComplete&&blkMin.x===0&&blkMin.y===0&&blkMin.z===0&&blkMax.x===0&&blkMax.y===0&&blkMax.z===0;
  var hasStock = hasBlkDefinition&&!zeroBox&&(blkMax.x>blkMin.x)&&(blkMax.y>blkMin.y)&&(blkMax.z>blkMin.z);
  pos = {x:blkMin.x, y:blkMax.y, z:blkMax.z + 50}; // home: back-left corner, above block
  // push initial home position as virtual start
  appendSegment({from:{x:pos.x,y:pos.y,z:pos.z}, to:{x:pos.x,y:pos.y,z:pos.z}, rapid:true, feed:DEFAULT_FEED, len:0.001, blockIndex:0, srcLine:0, rc:''});

  var contourGeomSeq=0;

  function pointCopy(p){ return {x:p.x,y:p.y,z:p.z}; }

  function lineGeom(from,to,srcLine,kind){
    return {id:++contourGeomSeq,type:'line',kind:kind||'L',srcLine:srcLine,
      from:pointCopy(from),to:pointCopy(to)};
  }

  function arcGeom(from,to,cx,cy,r,a0,sweep,srcLine,kind){
    return {id:++contourGeomSeq,type:'arc',kind:kind||'C',srcLine:srcLine,
      from:pointCopy(from),to:pointCopy(to),cx:cx,cy:cy,r:r,a0:a0,sweep:sweep};
  }

  function pushSeg(to, rapid, srcLine, rc, safeRetract, ensureVisible, rcActivation, rcGeom){
    var from = {x:pos.x,y:pos.y,z:pos.z};
    if((rc||'') === 'R0') radiusCompBlocked = false;
    if(radiusCompBlocked){
      pos = {x:to.x,y:to.y,z:to.z};
      return;
    }
    var dx=to.x-from.x, dy=to.y-from.y, dz=to.z-from.z;
    var len = Math.sqrt(dx*dx+dy*dy+dz*dz);
    // An RL/RR activation block may be programmed at the current position.
    // Keep it as a zero-length marker: radius compensation replaces it with
    // the real approach to the first offset point.
    if(len > 1e-6 || (rcActivation && (rc==='RL'||rc==='RR'))){
      appendSegment({from:from, to:{x:to.x,y:to.y,z:to.z}, rapid:rapid, feed:feed, spindleS:spindleS, spindleOn:spindleOn, spindleDir:spindleDir, threadHand:activeThreadHand, coolantOn:coolantOn, len:len, blockIndex:blockIndex, srcLine:srcLine, rc:rc||'', toolNum:toolNum, pendingDef:pendingDefTool, safeRetract:!!safeRetract, ensureVisible:!!ensureVisible, rcActivation:!!rcActivation, rcGeom:rcGeom||null, dlPgm:curDLpgm, drPgm:curDRpgm});
    }
    pos = {x:to.x,y:to.y,z:to.z};
  }

  function pushContourLine(to,rapid,srcLine,rc,rcActivation,kind){
    var geom=lineGeom(pos,to,srcLine,kind||'L');
    pushSeg(to,rapid,srcLine,rc,false,false,rcActivation,geom);
    return geom;
  }

  function pushContourArc(geom,rapid,srcLine,rc,maxStep){
    var steps=Math.max(8,Math.ceil(Math.abs(geom.sweep)/(maxStep||Math.PI/32)));
    checkBudget(steps,srcLine);
    var endR=geom.open?Math.hypot(geom.to.x-geom.cx,geom.to.y-geom.cy):geom.r;
    for(var ai=1;ai<=steps;ai++){
      var t=ai/steps, ang=geom.a0+geom.sweep*t;
      var r=geom.r+(endR-geom.r)*t;
      var target={x:geom.cx+r*Math.cos(ang),y:geom.cy+r*Math.sin(ang),z:geom.from.z+(geom.to.z-geom.from.z)*t};
      if(ai===steps) target=pointCopy(geom.to);
      pushSeg(target,rapid,srcLine,rc,false,false,false,geom);
    }
  }

  // An arc in the plane Z/X or Y/Z becomes short 3D lines. It has no contour
  // element: compensation, RND and tangents work in X/Y only.
  function pushUprightArc(mv){
    var arc=mv.upright, axes=POLE_PLANES[arc.pole.plane], from=mv.from, count=sub.length;
    var steps=Math.max(8,Math.ceil(Math.abs(arc.sweep)/(2*Math.PI)*cycleArcSegments(Math.max(arc.r0,arc.r1))));
    checkBudget(steps,mv.srcLine);
    for(var i=1;i<=steps;i++){
      var t=i/steps, a=arc.a0+arc.sweep*t, r=arc.r0+(arc.r1-arc.r0)*t, to=pointCopy(i===steps?mv.target:from);
      if(i<steps){ to[axes[0]]=arc.pole[axes[0]]+r*Math.cos(a); to[axes[1]]=arc.pole[axes[1]]+r*Math.sin(a); }
      pushSeg(to,mv.rapid,mv.srcLine,mv.rc);
    }
    for(;count<sub.length;count++) sub[count].uprightArc=true;
  }

  function pushSpecialSegment(to,rapid,srcLine,rc,rcActivation,geom,extra){
    var from=pointCopy(pos);
    if(radiusCompBlocked){
      pos=pointCopy(to);
      return null;
    }
    var dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
    var seg={from:from,to:pointCopy(to),rapid:!!rapid,feed:feed,spindleS:spindleS,
      spindleOn:spindleOn,spindleDir:spindleDir,threadHand:activeThreadHand,
      coolantOn:coolantOn,len:Math.max(0.001,Math.sqrt(dx*dx+dy*dy+dz*dz)),
      blockIndex:blockIndex,srcLine:srcLine,rc:rc||'',toolNum:toolNum,
      pendingDef:pendingDefTool,rcActivation:!!rcActivation,rcGeom:geom||null,
      dlPgm:curDLpgm,drPgm:curDRpgm};
    if(extra) for(var key in extra) if(Object.prototype.hasOwnProperty.call(extra,key)) seg[key]=extra[key];
    appendSegment(seg);
    pos=pointCopy(to);
    return seg;
  }

  function lastPositioningSegment(){
    for(var si=sub.length-1;si>=0;si--){
      var seg=sub[si];
      if(seg.isMseg||seg.cycleEvent) continue;
      var dx=seg.to.x-seg.from.x,dy=seg.to.y-seg.from.y,dz=seg.to.z-seg.from.z;
      if(Math.sqrt(dx*dx+dy*dy+dz*dz)>1e-9) return seg;
    }
    return null;
  }

  function lastContourSegment(){
    for(var si=sub.length-1;si>=0;si--){
      var seg=sub[si];
      if(seg.rcGeom||seg.uprightArc) return seg;
    }
    return null;
  }

  // End direction of a finished segment in programmed coordinates.
  function programmedEndTangent(seg){
    var tangent=exactEndTangent(seg);
    return tangent&&!transform.identity?untransformVector(transform,tangent):tangent;
  }

  function exactEndTangent(seg){
    if(!seg||seg.uprightArc) return null;
    var dx=seg.to.x-seg.from.x,dy=seg.to.y-seg.from.y;
    if(Math.hypot(dx,dy)<1e-9) return null;
    if(seg.rcGeom){
      var primitive=_rcNominalPrimitive(seg.rcGeom);
      if(primitive){
        var tangent=_rcTangent(primitive,true);
        if(Math.hypot(tangent.x,tangent.y)>1e-9) return tangent;
      }
    }
    var length=Math.hypot(dx,dy);
    return {x:dx/length,y:dy/length};
  }

  function pushCycleEvent(kind, value, srcLine, rc, phase){
    appendSegment({from:{x:pos.x,y:pos.y,z:pos.z}, to:{x:pos.x,y:pos.y,z:pos.z},
      rapid:true, feed:feed, spindleS:spindleS, spindleOn:spindleOn,
      spindleDir:spindleDir, coolantOn:coolantOn, len:0.001,
      blockIndex:blockIndex, srcLine:srcLine, rc:rc||'', toolNum:toolNum,
      dlPgm:curDLpgm, drPgm:curDRpgm, cycleEvent:kind,
      cyclePhase:phase||'',
      dwellSeconds:kind==='dwell'?Math.max(0, Number(value)||0):0,
      eventValue:value});
  }

  // --- expand LBL/CALL LBL (shared helper) ---
  var expandedProg = expandLblLines(lines, parseProblems);
  var contourBodyLines = slContourBodyLines(lines);
  if(expandedProg.endlessLoop) throw programBudgetError(expandedProg.endlessLoop.line,expandedProg.endlessLoop.msg);
  // --- end LBL expansion ---

  var pendingMoves=[];

  function executeCycle(cy, srcLine, rc){
    if(radiusCompBlocked) return;
    if(contourCycle(cy.type)){ millContour(cy, srcLine, rc); return; }
    // ── Shared numeric & safety extraction for all four supported cycles ──
    // Zero is a valid Q value (NOTES rule #2): read Q200/Q203/Q204 clearances
    // and Q201 depth uniformly, never folding an explicit 0 into a default.
    var drilling = cy.type===203||cy.type===205||cy.type===240;
    if((drilling||cy.type===206||cy.type===207) && !cycleParamsUsable(cy)) return;
    var surfZ  = cycleQ(cy, 203, 0);
    var q200   = cycleQ(cy, 200, 2);
    var q204   = cycleQ(cy, 204, 50);
    var depthQ = cycleDepthParameter(cy);
    var q201   = cycleQ(cy, depthQ==='Q344' ? 344 : 201, cy.type===200 ? -20 : -10);
    var safeZ  = surfZ + q200;
    var safe2Z = surfZ + q204;
    if(q200 < 0 || q204 < 0){
      pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q200 and Q204 safety clearances must be >= 0 — no cycle path generated'});
      return;
    }
    // Face milling has no Q201/Q203: its depth runs from Q227 to Q386.
    if(faceCycle(cy.type)){ millFace(cy, srcLine, rc); return; }
    // A2: a positive programmed depth drives the tool the wrong way on a real
    // control (actual behavior depends on machine parameter displayDepthErr).
    // The safe simulator baseline is a validation error and NO cutting path —
    // never a silent sign flip (no Math.abs, no depth = -depth).
    if(typeof q201 === 'number' && q201 > 0){
      if(depthQ==='Q344') // the same report as in the validator, so that it appears once
        pushParseProblem(parseProblems, {line:cy.line, sev:'err', msg:cycleDepthSignMessage(depthQ,q201)+' \u2014 the cycle will not cut'});
      else pushParseProblem(parseProblems, {line:srcLine, sev:'err',
        msg:'CYCL '+cy.type+': Q201 depth must be negative (below surface); got +'+q201+' — no cutting path generated'});
      return;
    }
    // HEIDENHAIN: Q201=0 means the cycle is not executed. Do not even emit
    // approach/retract feed segments that could be mistaken for a cycle run.
    if(q201 === 0) return;
    var depth  = q201;            // <= 0  (A1: exactly 0 => no sub-surface motion)
    var depthZ = surfZ + depth;
    if(cy.type===251||cy.type===252||cy.type===253){
      millPocket(cy, srcLine, rc, {surfZ:surfZ, safeZ:safeZ, safe2Z:safe2Z, depthZ:depthZ, clearance:q200});
    }
    else if(cy.type===256||cy.type===257){
      millStud(cy, srcLine, rc, {surfZ:surfZ, safeZ:safeZ, safe2Z:safe2Z, depthZ:depthZ, clearance:q200});
    }
    else if(drilling){
      drillCycle(cy, srcLine, rc, {surfZ:surfZ, safeZ:safeZ, safe2Z:safe2Z, depth:depth, clearance:q200});
    }
    else if(cy.type===206){
      floatingTap(cy, srcLine, rc, {safeZ:safeZ, safe2Z:safe2Z, depthZ:depthZ});
    }
    else if(cy.type===200){
      /*
       * CYCL DEF 200 — Drilling (Heidenhain)
       * Q200 = safety clearance (incremental above Q203)
       * Q201 = depth (negative, incremental below Q203)
       * Q206 = feed rate for plunging (mm/min or FAUTO)
       * Q202 = plunging depth per peck (0 = full depth in one pass)
       * Q210 = dwell time at top after each peck retract (s — simulated as small pause)
       * Q203 = Z coordinate of workpiece surface (absolute)
       * Q204 = 2nd safety clearance (incremental above Q203 — final retract)
       * Q211 = dwell time at bottom of hole (s)
       */
      var pFeed  = (cy.Q206==='FAUTO') ? toolCallFeed : cycleQ(cy, 206, 150);
      if(!(pFeed > 0) || cycleQ(cy, 202, 0) < 0 || cycleQ(cy, 210, 0) < 0 || cycleQ(cy, 211, 0) < 0){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 200: Q206 must be > 0 and Q202/Q210/Q211 must be >= 0 — no cutting path generated'});
        return;
      }
      var dwellTop = Math.max(0, cycleQ(cy, 210, 0));
      var dwellDepth = Math.max(0, cycleQ(cy, 211, 0));
      depth = cycleTipDepth(cy, depth, srcLine);
      if(depth === null) return;
      depthZ = surfZ + depth;
      var peck = (cy.Q202 !== undefined && cy.Q202 > 0) ? cy.Q202 : Math.abs(depth);
      if(peck >= Math.abs(depth)) peck = Math.abs(depth); // single pass
      checkBudget(Math.ceil(Math.abs(depth)/peck)*5+3,srcLine);

      var oldFeed = feed;
      var cx2 = pos.x, cy2a = pos.y;

      // 1. Rapid to safeZ above hole
      appendSegment({from:{x:pos.x,y:pos.y,z:pos.z}, to:{x:cx2,y:cy2a,z:safeZ}, rapid:true, feed:9999, spindleS:spindleS, spindleOn:spindleOn, spindleDir:spindleDir, coolantOn:coolantOn, toolNum:toolNum, len:Math.sqrt(Math.pow(cx2-pos.x,2)+Math.pow(cy2a-pos.y,2)+Math.pow(safeZ-pos.z,2))||0.001, blockIndex:blockIndex, srcLine:srcLine, rc:rc||'', safeRetract:true});
      pos={x:cx2,y:cy2a,z:safeZ};

      // 2. Peck drilling loop
      feed = pFeed;
      var curZ = safeZ;
      var pecked = 0;
      while(pecked < Math.abs(depth) - 1e-6){
        var nextPeck = Math.min(Math.abs(depth), pecked + peck);
        var targetZ = surfZ - nextPeck;

        // Drill down to next peck depth
        pushSeg({x:cx2, y:cy2a, z:targetZ}, false, srcLine, rc);
        if(dwellDepth > 0) pushCycleEvent('dwell', dwellDepth, srcLine, rc, 'depth');
        pecked = nextPeck;

        if(pecked < Math.abs(depth) - 1e-6){
          // Not final depth — retract to safeZ for chip removal
          feed = 9999;
          pushSeg({x:cx2, y:cy2a, z:safeZ}, true, srcLine, rc, true, true);
          if(dwellTop > 0) pushCycleEvent('dwell', dwellTop, srcLine, rc, 'top');
          // Rapid back into the pre-drilled hole to Q200 above the previous
          // infeed depth (advanced stop distance), capped at the safe plane.
          pushSeg({x:cx2, y:cy2a, z:Math.min(safeZ, surfZ - pecked + q200)}, true, srcLine, rc, true, true);
          feed = pFeed;
        }
      }

      // 3. Retract to safeZ (rapid)
      feed = 9999;
      pushSeg({x:cx2, y:cy2a, z:safeZ}, true, srcLine, rc, true, true);

      // 4. Retract to 2nd safety clearance (rapid) — only when it is actually
      //    HIGHER than the first clearance. A3: an explicit Q204=0 (or any value
      //    that lands at/below safeZ) must never trigger a default nor a final
      //    rapid back DOWN toward the part.
      if(safe2Z > safeZ + 1e-6) pushSeg({x:cx2, y:cy2a, z:safe2Z}, true, srcLine, rc, true);

      feed = oldFeed;
    }
    else if(cy.type===208){
      /*
       * CYCL DEF 208 — Bore Milling (Heidenhain)
       *
       * Path model (matches the real control):
       *  - The whole cycle path is driven by ONE effective compensation radius
       *    effR = R(table) + DR(table) + DR(TOOL CALL). It drives BOTH the final
       *    wall path AND the radial stepover, so a programmed DR can never make
       *    the two disagree (A4). The physical voxel shape in vxCut stays
       *    table-only, so DR never inflates the mesh.
       *  - Each radial ring is entered from the bore centre on a semicircle at
       *    safeZ, descends as a constant-radius helix (<= Q334 per turn),
       *    finishes with a full circle at depth, then returns to the centre at
       *    working depth and only THEN retracts vertically at the centre (A5).
       */
      var pFeed  = (cy.Q206==='FAUTO') ? toolCallFeed : cycleQ(cy, 206, 150);
      if(!(pFeed > 0) || cycleQ(cy, 334, 0) < 0){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: Q206 must be > 0 and Q334 must be >= 0 — no cutting path generated'});
        return;
      }
      var rFeed  = 9999;
      // Q334 = max Z descent per full 360° helix (0 → whole depth in one turn).
      var zStep  = (cy.Q334 !== undefined && cy.Q334 > 0) ? cy.Q334 : Number.POSITIVE_INFINITY;
      // TNC 640 Cycle 208: Q370=0 lets the control distribute the paths
      // automatically; a positive Q370 multiplied by the active tool radius is
      // the radial stepover factor k. Values between 0 and 0.1 are not valid.
      var q370 = cycleQ(cy, 370, 0);
      if(!isFinite(q370) || q370 < 0 || (q370 > 0 && q370 < 0.1) || q370 > 1999){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: Q370 path overlap must be 0 or within 0.1...1999 — no cutting path generated'});
        return;
      }
      var q351 = cycleQ(cy, 351, 1);
      if(q351 !== -1 && q351 !== 0 && q351 !== 1){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: Q351 must be -1, 0, or +1 — no cutting path generated'});
        return;
      }
      // Q351 selects climb/conventional milling. M4 reverses the physical
      // spindle direction, so the XY helix direction must reverse as well.
      // Mirroring does not change the type of milling (cycles manual p. 84), so
      // the programmed direction is reversed before the mirror reverses it again.
      var dir = (q351 === -1 ? -1 : 1) * (spindleDir === -1 ? -1 : 1) * (transform.mirrored ? -1 : 1);
      var cx2 = pos.x, cy2 = pos.y;
      // Each ring chooses its own subdivision by radius and chord tolerance.
      var oldFeed = feed;

      // Effective compensation radius (path only — see effectiveCompRadius).
      var _ct208 = getToolByNum(toolNum);
      var effR = effectiveCompRadius(_ct208, curDRpgm);
      var maxPlungeAngle = _ct208 ? Number(_ct208.ANGLE)||0 : 0;
      var cornerR208 = _ct208 ? Math.max(0, (Number(_ct208.R2)||0) + (Number(_ct208.DR2)||0)) : 0;
      // A non-positive effective radius is an invalid tool/allowance combination
      // — validate explicitly instead of clamping it up to some minimum.
      if(!(effR > 0)){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err',
          msg:'CYCL 208: effective tool radius (R+DR) is '+effR.toFixed(3)+'mm — must be > 0'});
        feed = oldFeed;
      } else {
        var boreDia = cycleQ(cy, 335, 0);
        var preDia  = cycleQ(cy, 342, 0);
        var boreR   = boreDia / 2;
        var mR      = boreR - effR;            // outermost wall-path radius
        var _tol    = Math.max(1e-4, effR * 1e-3);
        var _geomEps = 1e-6;
        var totalZ  = Math.abs(depthZ - safeZ);

        if(!(boreDia > 0)){
          pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: Q335 nominal diameter must be > 0 — no cutting path generated'});
          feed = oldFeed;
          return;
        }
        if(preDia < 0 || preDia > boreDia + _geomEps){
          pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: Q342 pre-drilled diameter must be between 0 and Q335 — no cutting path generated'});
          feed = oldFeed;
          return;
        }
        if(mR < -_geomEps){
          pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: effective tool diameter exceeds Q335 nominal diameter — no cutting path generated'});
          feed = oldFeed;
          return;
        }
        // Older TNC 640 documentation limits solid machining without Q342 when
        // the nominal diameter exceeds twice the tool diameter. The 2021
        // baseline documents repeated radial paths, so simulate them but expose
        // the version-dependent restriction instead of silently claiming it is
        // accepted by every control generation.
        if(preDia === 0 && boreDia > 4*effR + _tol){
          pushParseProblem(parseProblems, {line:srcLine, sev:'warn', msg:'CYCL 208: Q342=0 with Q335 greater than twice the effective tool diameter is control-version dependent (older TNC 640 manuals reject it)'});
        }

        // One constant-radius helix ring: semicircle entry from the centre →
        // helix to depth → finishing circle → return to centre at depth →
        // vertical retract at the centre (A5). Leaves pos centred at safeZ.
        var boreRing = function(curR){
          var N_arc=cycleArcSegments(curR);
          feed = pFeed;
          // Tool-table ANGLE limits Q334. DR2 reduces the usable radial cutting
          // width and therefore tightens the permissible plunge without using
          // an arbitrary minimum radius.
          var ringStep = zStep;
          var radialWidthForAngle = effR-cornerR208;
          if(maxPlungeAngle > 0 && maxPlungeAngle < 90){
            var plungeRadius = curR * radialWidthForAngle / effR;
            var angleStep = 2*Math.PI*plungeRadius*Math.tan(maxPlungeAngle*Math.PI/180);
            if(angleStep > 0) ringStep = Math.min(ringStep, angleStep);
          }
          var numRevs = Math.max(1, Math.ceil(totalZ / ringStep));
          if(numRevs > 2000){
            pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: '+numRevs+' helix revolutions exceed the supported safety limit — check ANGLE/DR2/Q334'});
            return false;
          }
          checkBudget(N_arc*(numRevs+1.5)+2,srcLine);
          // semicircle entry from centre to (cx2+curR, cy2) at safeZ
          for(var ap=1; ap<=N_arc/2; ap++){
            var aa = Math.PI + dir*Math.PI*ap/(N_arc/2);
            pushSeg({x:cx2 + curR/2 + (curR/2)*Math.cos(aa), y:cy2 + (curR/2)*Math.sin(aa), z:safeZ}, false, srcLine, rc);
          }
          // constant-radius helical descent (<= Q334 per revolution)
          var zPerRev = totalZ / numRevs;
          var zCur = safeZ;
          for(var rev=0; rev<numRevs; rev++){
            var zEnd = (rev === numRevs-1) ? depthZ : (safeZ - (rev+1)*zPerRev);
            for(var k=1; k<=N_arc; k++){
              var a = dir * 2*Math.PI * k/N_arc;
              var zAt = zCur + (zEnd - zCur) * k/N_arc;
              pushSeg({x:cx2 + curR*Math.cos(a), y:cy2 + curR*Math.sin(a), z:zAt}, false, srcLine, rc);
            }
            zCur = zEnd;
          }
          // finishing circle at full depth
          for(var k=1; k<=N_arc; k++){
            var a = dir * 2*Math.PI * k/N_arc;
            pushSeg({x:cx2 + curR*Math.cos(a), y:cy2 + curR*Math.sin(a), z:depthZ}, false, srcLine, rc);
          }
          // A5: return XY to the centre at working depth, THEN a vertical
          // retract at the centre (rapid, held for a visible frame).
          pushSeg({x:cx2, y:cy2, z:depthZ}, false, srcLine, rc);
          pushSeg({x:cx2, y:cy2, z:safeZ}, true, srcLine, rc, true, true);
          return true;
        };

        // ── 1. Rapid to safeZ above centre ─────────────────────────────
        feed = rFeed;
        appendSegment({from:{x:pos.x,y:pos.y,z:pos.z}, to:{x:cx2,y:cy2,z:safeZ},
          rapid:true, feed:rFeed, spindleS:spindleS, spindleOn:spindleOn, spindleDir:spindleDir, coolantOn:coolantOn,
          len:Math.sqrt(Math.pow(cx2-pos.x,2)+Math.pow(cy2-pos.y,2)+Math.pow(safeZ-pos.z,2))||0.001,
          blockIndex:blockIndex, srcLine:srcLine, rc:rc||'', toolNum:toolNum, safeRetract:true});
        pos={x:cx2, y:cy2, z:safeZ};

        if(Math.abs(mR) <= _geomEps){
          // Direct plunge is valid only when Q335 matches the effective tool
          // diameter and the Tool Table marks center-cutting teeth (RCUTS).
          if(!(_ct208 && Number(_ct208.RCUTS)>0)){
            pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: direct boring requires RCUTS > 0 (center-cutting tool) — no cutting path generated'});
            feed = oldFeed;
            return;
          }
          feed = pFeed;
          pushSeg({x:cx2, y:cy2, z:depthZ}, false, srcLine, rc);
          pushSeg({x:cx2, y:cy2, z:safeZ}, true, srcLine, rc, true, true);
        } else {
          // Build evenly spaced rings from the innermost workable radius out to
          // the wall. For Q370>0 the documented stepover is Q370 times the
          // active radius. Q370=0 keeps the automatic distribution, where DR2
          // reduces the usable radial cutting width. The range is divided into
          // equal steps so there is never a near-zero final pass.
          var radialStep = q370 > 0 ? q370*effR : effR-cornerR208;
          if(!(radialStep > _tol)){
            pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 208: effective corner radius DR2 leaves no supported radial cutting width — full-radius overlap is not modeled; no cutting path generated'});
            feed = oldFeed;
            return;
          }
          var innerStart = (preDia > 0) ? Math.max(0, Math.min(mR, preDia/2 - effR)) : 0;
          var range = mR - innerStart;
          var nSteps = range <= _tol ? 1 : Math.max(1, Math.ceil(range / radialStep));
          // Hard guard against an unbounded pass count. With a correct effR this
          // never triggers; it is a safety net, not a substitute for geometry.
          if(nSteps > 2000){
            pushParseProblem(parseProblems, {line:srcLine, sev:'err',
              msg:'CYCL 208: '+nSteps+' radial passes for Ø'+boreDia+' with effective radius '+effR.toFixed(3)+'mm — aborted (check R/DR/Q335)'});
            nSteps = 0;
          }
          var step = range / Math.max(1, nSteps);
          for(var i=1; i<=nSteps; i++){
            if(!boreRing(range <= _tol ? mR : innerStart + i*step)) break; // innermost first
          }
        }

        // ── Final 2nd clearance ─────────────────────────────────────────
        // pos is already centred at safeZ. A3/A5: only rise to the 2nd
        // clearance when it is actually higher, never a rapid back down.
        if(safe2Z > safeZ + 1e-6){ feed = rFeed; pushSeg({x:cx2, y:cy2, z:safe2Z}, true, srcLine, rc); }

        feed = oldFeed;
      }
    }
    else if(cy.type===201){
      /*
       * CYCL DEF 201 — Reaming
       * Q200 = safety clearance (incr above Q203)
       * Q201 = depth (neg, incr below Q203)
       * Q206 = feed rate for reaming (mm/min, FAUTO)
       * Q211 = dwell time at bottom (s)
       * Q208 = retraction feed rate (0 = use Q206)
       * Q203 = Z coordinate of workpiece surface (abs)
       * Q204 = 2nd safety clearance (incr above Q203)
       *
       * Cycle run:
       * 1. Rapid to safeZ above hole center
       * 2. Feed at Q206 down to full depth in one pass (no pecking — reaming is always single pass)
       * 3. Dwell Q211 at bottom
       * 4. Retract at Q208 (or Q206 if Q208=0) to safeZ
       * 5. Rapid to 2nd safety clearance
       *
       * Workpiece shape: clean cylindrical hole at tool radius, smooth walls
       */
      var reamF  = (cy.Q206==='FAUTO') ? toolCallFeed : cycleQ(cy, 206, 100);
      var retRapid = cy.Q208 === 'FMAX';
      var retF   = retRapid ? 9999 : cy.Q208 === 'FAUTO' ? toolCallFeed : (cy.Q208 !== undefined && cy.Q208 > 0) ? cy.Q208 : reamF;
      if(!(reamF > 0) || cycleQ(cy, 208, 0) < 0 || cycleQ(cy, 211, 0) < 0){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 201: Q206 must be > 0 and Q208/Q211 must be >= 0 — no cutting path generated'});
        return;
      }
      var cx2 = pos.x, cy2a = pos.y;
      var oldFeed = feed;

      // 1. Rapid to safeZ
      appendSegment({from:{x:pos.x,y:pos.y,z:pos.z}, to:{x:cx2,y:cy2a,z:safeZ}, rapid:true, feed:9999, spindleS:spindleS, spindleOn:spindleOn, spindleDir:spindleDir, coolantOn:coolantOn, toolNum:toolNum, len:Math.sqrt(Math.pow(cx2-pos.x,2)+Math.pow(cy2a-pos.y,2)+Math.pow(safeZ-pos.z,2))||0.001, blockIndex:blockIndex, srcLine:srcLine, rc:rc||'', safeRetract:true});
      pos={x:cx2,y:cy2a,z:safeZ};

      // 2. Ream down in one pass
      feed = reamF;
      pushSeg({x:cx2, y:cy2a, z:depthZ}, false, srcLine, rc);

      var reamDwell = Math.max(0, cycleQ(cy, 211, 0));
      if(reamDwell > 0) pushCycleEvent('dwell', reamDwell, srcLine, rc, 'depth');

      // 3. Retract at Q208 — a FEED move (smooth reamer exit) unless Q208 is FMAX (p. 83)
      feed = retF;
      pushSeg({x:cx2, y:cy2a, z:safeZ}, retRapid, srcLine, rc, true, true);

      // 4. Rapid to 2nd safety clearance — only when higher than safeZ (A3).
      if(safe2Z > safeZ + 1e-6) pushSeg({x:cx2, y:cy2a, z:safe2Z}, true, srcLine, rc, true);

      feed = oldFeed;
    }
    else if(rigidTapping(cy.type)){
      /*
       * CYCL DEF 209 — Tapping with Chip Breaking
       * CYCL DEF 207 — Rigid Tapping is the same run without chip breaking
       * (cycles manual pp. 134-137): Q257, Q256, Q336 and Q403 do not exist
       * there, so Q257 reads 0 (one pass) and Q403 reads 1.
       * Q200 = safety clearance (incr above Q203)
       * Q201 = thread depth (neg, incr below Q203)
       * Q239 = thread pitch (+ right-hand, − left-hand)
       * Q203 = Z coordinate of workpiece surface (abs)
       * Q204 = 2nd safety clearance (incr above Q203)
       * Q257 = infeed depth per chip-break cycle (incr, 0 = single pass, no chip breaking)
       * Q256 = retract factor for chip breaking: TNC retracts by Q256 × Q239 (pitch).
       *        Q256 = 0 → full retract out of the hole to set-up clearance (Q200)
       * Q336 = spindle orientation angle (represented as an explicit cycle event)
       * Q403 = synchronized retract speed/feed factor
       *
       * Cycle run (per Heidenhain manual):
       * 1. Rapid to safeZ (set-up clearance)
       * 2. Tap down by Q257 at synchronized feed (pitch × RPM)
       * 3. Chip break: retract by Q256×pitch (stays in hole), or fully to safeZ if Q256=0.
       *    ALL motions inside the thread are at synchronized feed (spindle reverses) — never FMAX.
       * 4. Repeat until Q201 depth
       * 5. Retract out of hole to safeZ at synchronized feed
       * 6. FMAX to 2nd set-up clearance (Q204)
       *
       * Feed calculation: F = |pitch| × RPM; missing current S rejects the cycle
       * Workpiece: cylindrical hole at tool radius (thread profile not modeled in voxel sim)
       */
      // Q239 sign encodes thread hand (+ right / − left). Feed uses the pitch
      // magnitude; synchronized infeed/retract segments retain thread hand and
      // the corresponding forward/reverse spindle direction explicitly.
      var pitchSigned = cycleQ(cy, 239, 1.25);
      var pitch  = Math.abs(pitchSigned);
      if(!(pitch > 0) || pitch > 99.9999){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q239 thread pitch must be non-zero — no tapping path generated'});
        return;
      }
      // S belongs to the current TOOL CALL. A stale speed from a previous tool
      // must never make an otherwise invalid tapping cycle look synchronized.
      if(!(spindleS > 0)){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': current TOOL CALL has no positive spindle speed S — no tapping path generated'});
        return;
      }
      var tapFeed = pitch * spindleS;
      var retractFactor = cycleQ(cy, 403, 1);
      if(retractFactor < 0.0001 || retractFactor > 10){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q403 retraction factor must be within 0.0001...10 — no tapping path generated'});
        return;
      }
      var retractFeed = tapFeed * retractFactor;
      var orientation = cycleQ(cy, 336, 0);
      if(!isFinite(orientation) || orientation < 0 || orientation > 360){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q336 spindle orientation must be within 0...360 degrees — no tapping path generated'});
        return;
      }
      var tapTool = getToolByNum(toolNum);
      var tablePitch = tapTool ? Math.abs(Number(tapTool.PITCH)||0) : 0;
      if(tablePitch > 0 && Math.abs(tablePitch-pitch) > Math.max(1e-4, pitch*1e-3)){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q239 pitch ('+pitch+' mm) does not match tool T'+toolNum+' — tool-table PITCH ('+tablePitch+' mm) — no tapping path generated'});
        return;
      }
      var q257 = cycleQ(cy, 257, 0);
      if(q257 < 0){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q257 chip-break depth must be >= 0 — no tapping path generated'});
        return;
      }
      var chipDepth = q257 > 0 ? q257 : Math.abs(depth); // depth per chip-break step
      checkBudget(Math.ceil(Math.abs(depth)/chipDepth)*3+4,srcLine);
      // Q256 is a MULTIPLE of the pitch (Q256 × Q239), NOT a distance in mm.
      // Q256=0 → full retract out of the hole to Q200; Q256>0 → stay in the hole.
      var q256 = cycleQ(cy, 256, 0.2);
      if(q256 < 0){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q256 retract factor must be >= 0 — no tapping path generated'});
        return;
      }
      var chipFullRetract = (q256 === 0);
      var chipRetract = chipFullRetract ? 0 : Math.abs(pitch * q256);
      // Preserve even sub-millimetre retract factors exactly.
      var cx2 = pos.x, cy2a = pos.y;
      var oldFeed = feed;
      var oldSpindleOn = spindleOn;
      var oldSpindleDir = spindleDir;
      var oldSpindleS = spindleS;
      var threadDir = pitchSigned > 0 ? 1 : -1;
      activeThreadHand = threadDir;

      // 1. Rapid to safeZ
      appendSegment({from:{x:pos.x,y:pos.y,z:pos.z}, to:{x:cx2,y:cy2a,z:safeZ}, rapid:true, feed:9999, spindleS:spindleS, spindleOn:spindleOn, spindleDir:spindleDir, coolantOn:coolantOn, toolNum:toolNum, len:Math.sqrt(Math.pow(cx2-pos.x,2)+Math.pow(cy2a-pos.y,2)+Math.pow(safeZ-pos.z,2))||0.001, blockIndex:blockIndex, srcLine:srcLine, rc:rc||'', safeRetract:true});
      pos={x:cx2,y:cy2a,z:safeZ};
      if(orientation !== 0) pushCycleEvent('spindle-orientation', orientation, srcLine, rc, 'positioning');

      // 2. Chip-break tapping loop
      feed = tapFeed;
      spindleOn = true;
      spindleDir = threadDir;
      spindleS = oldSpindleS;
      var tapped = 0;
      var totalDepth = Math.abs(depth);
      while(tapped < totalDepth - 1e-6){
        var nextTap = Math.min(totalDepth, tapped + chipDepth);
        var targetZ = surfZ - nextTap;

        // Tap down to next chip-break depth
        pushSeg({x:cx2, y:cy2a, z:targetZ}, false, srcLine, rc, false);
        tapped = nextTap;

        if(tapped < totalDepth - 1e-6){
          if(chipFullRetract){
            // Q256=0: full retract to safeZ (synchronized feed — spindle reverses, tool follows thread)
            feed = retractFeed;
            spindleDir = -threadDir;
            spindleS = oldSpindleS*retractFactor;
            pushSeg({x:cx2, y:cy2a, z:safeZ}, false, srcLine, rc, true, true);
            // Re-tap down to just above last depth (synchronized feed — tool follows existing thread)
            feed = tapFeed;
            spindleDir = threadDir;
            spindleS = oldSpindleS;
            pushSeg({x:cx2, y:cy2a, z:Math.min(pos.z, targetZ + 0.1)}, false, srcLine, rc, true, true);
          } else {
            // Q256>0: retract by pitch*Q256, stays in hole (synchronized feed)
            var breakZ = Math.min(safeZ, targetZ + chipRetract);
            feed = retractFeed;
            spindleDir = -threadDir;
            spindleS = oldSpindleS*retractFactor;
            pushSeg({x:cx2, y:cy2a, z:breakZ}, false, srcLine, rc, true, true);
            feed = tapFeed;
            spindleDir = threadDir;
            spindleS = oldSpindleS;
            pushSeg({x:cx2, y:cy2a, z:Math.min(pos.z, targetZ + 0.1)}, false, srcLine, rc, true, true);
          }
        }
      }

      // 3. Full retract to safeZ — synchronized feed (spindle reverses, tool follows thread out)
      feed = retractFeed;
      spindleDir = -threadDir;
      spindleS = oldSpindleS*retractFactor;
      pushSeg({x:cx2, y:cy2a, z:safeZ}, false, srcLine, rc, true, true);

      // 4. Rapid to 2nd safety clearance (tool is out of the hole — FMAX allowed),
      //    only when it is actually higher than safeZ (A3).
      spindleOn = oldSpindleOn;
      spindleDir = oldSpindleDir;
      spindleS = oldSpindleS;
      activeThreadHand = 0;
      if(safe2Z > safeZ + 1e-6){
        feed = 9999;
        pushSeg({x:cx2, y:cy2a, z:safe2Z}, true, srcLine, rc, true);
      }

      feed = oldFeed;
    }
  }

  // Cycle 206 TAPPING with a floating tap holder (cycles manual pp. 131-133).
  // The control does not synchronize spindle and feed: it taps at Q206 with the
  // running spindle (M3 right-hand, M4 left-hand thread), dwells Q211, reverses the
  // spindle and goes back to the set-up clearance, where the spindle turns as
  // before. It neither switches the spindle on nor compares the tool table PITCH,
  // so both stay warnings here; a stopped spindle is then caught by NOTES rule 15.
  function floatingTap(cy, srcLine, rc, levels){
    var x = pos.x, y = pos.y, oldFeed = feed, oldDir = spindleDir;
    var tapFeed = cy.Q206 === 'FAUTO' ? toolCallFeed : cy.Q206;
    var hand = spindleOn ? (spindleDir < 0 ? -1 : 1) : 0;
    if(!spindleOn){
      pushParseProblem(parseProblems, {line:srcLine, sev:'warn', msg:'CYCL 206: the spindle is not running \u2014 program M3 (right-hand thread) or M4 (left-hand thread) before the cycle'});
    } else {
      var tool = getToolByNum(toolNum), tablePitch = tool ? Math.abs(Number(tool.PITCH)||0) : 0;
      var pitch = spindleS > 0 ? tapFeed / spindleS : 0;
      if(tablePitch > 0 && pitch > 0 && Math.abs(pitch - tablePitch) > Math.max(1e-4, tablePitch*0.01))
        pushParseProblem(parseProblems, {line:srcLine, sev:'warn', msg:'CYCL 206: Q206 / S gives a pitch of '+(+pitch.toFixed(4))+' mm, tool T'+toolNum+' has PITCH '+tablePitch+' mm \u2014 the floating tap holder must take up the difference'});
    }
    checkBudget(5, srcLine);
    feed = 9999;
    pushSeg({x:x, y:y, z:levels.safeZ}, true, srcLine, rc, true, true);
    activeThreadHand = hand;
    feed = tapFeed;
    pushSeg({x:x, y:y, z:levels.depthZ}, false, srcLine, rc, false);
    if(cy.Q211 > 0) pushCycleEvent('dwell', cy.Q211, srcLine, rc, 'depth');
    // Out of the thread with the spindle reversed, at the tapping feed.
    spindleDir = -oldDir;
    pushSeg({x:x, y:y, z:levels.safeZ}, false, srcLine, rc, true, true);
    spindleDir = oldDir;
    activeThreadHand = 0;
    if(levels.safe2Z > levels.safeZ + 1e-6){
      feed = 9999;
      pushSeg({x:x, y:y, z:levels.safe2Z}, true, srcLine, rc, true);
    }
    feed = oldFeed;
  }

  // Q395=1 defines the depth at the cylindrical part of a pointed drill, so the
  // tip goes deeper by the length of the point (Cycles 200, 203, 205). Returns
  // the depth of the tip, or null after an error.
  function cycleTipDepth(cy, depth, srcLine){
    var depthRef = cycleQ(cy, 395, 0);
    if(depthRef !== 0 && depthRef !== 1){
      pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q395 depth reference must be 0 or 1 — no cutting path generated'});
      return null;
    }
    if(depthRef === 0) return depth;
    var tool = getToolByNum(toolNum), angle = tool ? Number(tool.T_ANGLE) : 0;
    if(angle > 0 && angle < 180) return depth - Math.max(0, Number(tool.R)||0) / Math.tan(angle*Math.PI/360);
    pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL '+cy.type+': Q395=1 requires a valid tool-table T-ANGLE (0...180 deg) — no cutting path generated'});
    return null;
  }

  // Cycles 203 UNIVERSAL DRILLING (pp. 88-93), 205 UNIVERSAL PECKING (pp. 98-105)
  // and 240 CENTERING (pp. 122-125). The parameters are complete and in range
  // (cycleParamsUsable); levels.depth is Q201, or Q344 of Cycle 240 with Q343=1.
  function drillCycle(cy, srcLine, rc, levels){
    var x = pos.x, y = pos.y, oldFeed = feed;
    var surfZ = levels.surfZ, safeZ = levels.safeZ, topZ = Math.max(safeZ, levels.safe2Z);
    var plunge = {feed: cy.Q206 === 'FAUTO' ? toolCallFeed : cy.Q206};
    // FMAX, FAUTO or a feed; 0 means `zero` (Q208=0: the feed Q206).
    function rate(value, zero){
      if(value === 'FMAX') return {rapid:true};
      if(value === 'FAUTO') return {feed:toolCallFeed};
      if(!(value > 0)) return zero;
      return value >= CYCLE_RAPID_FEED ? {rapid:true} : {feed:value};
    }
    // Cutting moves go down at Q206; every other move is marked as a cycle
    // retract, so a reversal within one frame stays visible (NOTES rule 13).
    function move(z, how){
      feed = how.rapid ? 9999 : how.feed;
      var cutting = how === plunge && z < pos.z;
      pushSeg({x:x, y:y, z:z}, !!how.rapid, srcLine, rc, !cutting, !cutting);
    }
    function dwell(seconds, phase){ if(seconds > 0) pushCycleEvent('dwell', seconds, srcLine, rc, phase); }
    var rapid = {rapid:true};

    if(cy.type === 240){
      var tool = getToolByNum(toolNum), angle = tool ? Number(tool.T_ANGLE) : 0;
      var slope = angle > 0 && angle < 180 ? Math.tan(angle*Math.PI/360) : 0;
      if(!slope && (cy.Q343 === 1 || cy.Q342 > 0)){
        pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 240: '+(cy.Q343 === 1 ? 'Q343=1' : 'Q342')+' requires a valid tool-table T-ANGLE (0...180 deg) — no cutting path generated'});
        return;
      }
      // Q343=1: the tip goes as deep as the cone is wide Q344 at the surface.
      var bottomZ = surfZ + (cy.Q343 === 1 ? levels.depth / 2 / slope : levels.depth);
      var startZ = safeZ;
      if(cy.Q342 > 0){
        // The cone touches the edge of the pre-drilled hole at this depth.
        var contactZ = surfZ - cy.Q342 / 2 / slope;
        if(contactZ <= bottomZ + 1e-9){
          pushParseProblem(parseProblems, {line:srcLine, sev:'err', msg:'CYCL 240: the roughing diameter Q342 is not smaller than the centering diameter — the tool would not touch the workpiece; no cutting path generated'});
          return;
        }
        startZ = Math.min(safeZ, contactZ + levels.clearance);
      }
      if(cy.Q343 === 1 && tool){
        var reach = inferToolType(tool) === 'COUNTERSINK' ? 2*Math.max(Number(tool.R)||0, (Number(tool.LCUTS)||0)*slope) : 2*(Number(tool.R)||0);
        if(-levels.depth > reach + 1e-6)
          pushParseProblem(parseProblems, {line:srcLine, sev:'warn', msg:'CYCL 240: centering diameter '+(-levels.depth)+' mm is larger than the cone of T'+toolNum+' ('+(+reach.toFixed(3))+' mm)'});
      }
      checkBudget(5, srcLine);
      move(safeZ, rapid);
      if(startZ < safeZ) move(startZ, rate(cy.Q253, rapid));
      move(bottomZ, plunge);
      dwell(cy.Q211, 'depth');
      move(topZ, rapid);
      feed = oldFeed;
      return;
    }

    var depth = cycleTipDepth(cy, levels.depth, srcLine);
    if(depth === null) return;
    var retract = rate(cy.Q208, plunge);
    // Cycle 205 may start deeper, in a pilot hole (Q379); the infeeds count from there.
    var deepened = cy.type === 205 ? cy.Q379 : 0;
    var topOfHole = surfZ - deepened;
    var infeeds = drillInfeeds(-depth - deepened, cy.Q202, cy.Q212, cy.Q205, srcLine);
    checkBudget(infeeds.length*6 + 4, srcLine);
    move(safeZ, rapid);
    if(deepened > 0) move(Math.min(safeZ, topOfHole + levels.clearance), rate(cy.Q253, rapid));
    var previous = 0, breaks = 0, removal = 0;
    for(var i = 0; i < infeeds.length; i++){
      var last = i === infeeds.length - 1;
      if(cy.type === 205 && cy.Q257 > 0){
        // Chip breaking every Q257 within the infeed, counted from the last one.
        for(var at = previous + cy.Q257; at < infeeds[i] - 1e-9; at += cy.Q257){
          move(topOfHole - at, plunge);
          move(Math.min(safeZ, topOfHole - at + cy.Q256), retract);
        }
      }
      move(topOfHole - infeeds[i], plunge);
      previous = infeeds[i];
      if(last) break;
      if(cy.type === 203 && breaks < cy.Q213){
        // Chip breaking: back by Q256, then the next infeed at Q206 (p. 89).
        breaks++;
        move(Math.min(safeZ, topOfHole - previous + cy.Q256), retract);
        continue;
      }
      // Chip removal: out to the set-up clearance above Q203, dwell, back in.
      breaks = 0;
      move(safeZ, retract);
      var stopDistance;
      if(cy.type === 205){
        var removals = infeeds.length - 1;
        stopDistance = removals > 1 ? cy.Q258 + (cy.Q259 - cy.Q258) * removal / (removals - 1) : cy.Q258;
        removal++;
      } else {
        dwell(cy.Q210, 'top');
        stopDistance = cy.Q213 > 0 ? cy.Q256 : levels.clearance;
      }
      move(Math.min(safeZ, topOfHole - previous + stopDistance), cy.type === 205 ? rate(cycleQ(cy, 373, 0), rapid) : rapid);
    }
    dwell(cy.Q211, 'depth');
    // 203 leaves the hole at FMAX (p. 88), 205 at the retraction feed Q208 (p. 99).
    move(topZ, cy.type === 205 ? retract : rapid);
    feed = oldFeed;
  }

  // Checks the parameters of Cycles 220, 221 and 251-253. The text and the line are
  // those of the validator, so Problems shows each message once.
  function cycleParamsUsable(cy){
    var required=CYCLE_Q_PARAMS[cy.type].required;
    var issues=required.filter(function(q){ return cy[q]===undefined; })
      .map(function(q){ return 'CYCL '+cy.type+': missing required parameter '+q; }).concat(cycleRangeIssues(cy));
    issues.forEach(function(msg){ pushParseProblem(parseProblems,{line:cy.line,sev:'err',msg:msg}); });
    return !issues.length&&!Object.keys(cy).some(function(q){ return cy[q]!==cy[q]; });
  }

  // Cycles 251 RECTANGULAR POCKET, 252 CIRCULAR POCKET and 253 SLOT MILLING
  // (cycles manual pp. 179-200). All three contours are rectangles with rounded
  // corners; a circle and a slot have the largest possible corner radius. The path
  // is built in the local system of the contour (see pocketPlacement) and starts
  // and ends every lap at the left end (-u,0). The manual gives the order of the
  // operations and the approach; the laps between them are our interpretation.
  function millPocket(cy,srcLine,rc,levels){
    var name='CYCL '+cy.type, slot=cy.type===253, round=cy.type===252;
    if(!cycleParamsUsable(cy)) return;
    function warn(msg){ pushParseProblem(parseProblems,{line:srcLine,sev:'warn',msg:name+': '+msg}); }
    function fail(msg){ pushParseProblem(parseProblems,{line:srcLine,sev:'err',msg:name+': '+msg+' \u2014 no cutting path generated'}); }
    function mm(value){ return String(Math.round(value*1000)/1000)+' mm'; }

    var EPS=1e-6, work=pocketWork(cy), side=cy.Q368, floor=cy.Q369, depth=levels.surfZ-levels.depthZ;
    var tool=getToolByNum(toolNum), effR=effectiveCompRadius(tool,curDRpgm);
    var place=pocketPlacement(cy,pos), frame=place.frame, start={x:pos.x,y:pos.y};
    if(!(effR>0)){ fail('effective tool radius (R+DR) is '+mm(effR)+', must be greater than 0'); return; }
    if(slot&&cy.Q218<cy.Q219-EPS){ fail('the slot length Q218 must not be smaller than the slot width Q219'); return; }
    // Half sides of the finished contour as seen by the tool center.
    var endU=place.length/2-effR, endV=place.width/2-effR, size=round?'Q223':slot?'Q219':'Q218/Q219';
    if(endV-side<-EPS){
      fail('the tool (\u00d8 '+mm(2*effR)+') is too large for '+size+(side>0?' with the allowance Q368':'')); return;
    }
    var corner=slot||round?place.width/2:(cy.Q220||effR);
    if(corner>place.width/2+EPS){ fail('the corner radius Q220 is larger than half the shorter side'); return; }
    if(corner<effR-EPS) warn('the corner radius Q220 is smaller than the tool radius \u2014 the corners get '+mm(effR));
    if(!checkFloorAllowance(floor,depth,work,fail,warn)) return;
    if(!work.rough&&!work.side&&!work.floor){
      warn('Q215=2 finishes only the allowances Q368 and Q369; both are 0 \u2014 nothing is machined'); return;
    }
    var roughU=Math.max(0,endU-side), roughV=Math.max(0,endV-side);
    endU=Math.max(0,endU); endV=Math.max(0,endV);
    function cornerOffset(allowance){ return Math.max(0,corner-effR-allowance); }

    // Plunging (Q366, pp. 184-186, 191-193, 199). The tool table has no cutting
    // width RCUTS in mm, only the number of center-cutting teeth. So the helix
    // has the radius for an unknown width, and without enough room only a
    // center-cutting tool may take a shorter path.
    var strategy=cy.Q366, ramp=tool?Number(tool.ANGLE)||0:0, notCenterCutting=!!tool&&tool.RCUTS===0;
    var slope=Math.tan(Math.min(ramp,89)*Math.PI/180), helixR=0, stroke=0, infeed=cy.Q202;
    if(tool&&tool.LCUTS>0) infeed=Math.min(infeed,tool.LCUTS);
    if(work.rough){
      if(round&&strategy===0&&ramp!==0&&ramp!==90){
        fail('vertical plunging Q366=0 requires ANGLE 0 or 90 in the tool table (T'+toolNum+' has '+ramp+')'); return;
      }
      if(strategy>0&&!(ramp>0)){
        fail('Q366='+strategy+' requires a plunging angle ANGLE other than 0 in the tool table \u2014 enter the angle of the tool (e.g. 5) in the column ANGLE of T'+toolNum+', or program Q366=0'); return;
      }
      if(strategy===1&&!slot){
        helixR=Math.min(effR,roughV);
        if(helixR<effR-EPS){
          if(notCenterCutting){ fail('not enough room for helical plunging with T'+toolNum+' (RCUTS=0)'); return; }
          warn('not enough room for the full plunging helix \u2014 reduced to the radius '+mm(helixR)+'; the control does this only with suppressPlungeErr=on');
          if(helixR<0.01) helixR=0;
        }
      } else if(strategy>0){
        // At least twice the tool diameter in a pocket, the whole slot in a slot.
        var wanted=slot?Infinity:Math.max(4*effR,(infeed+levels.clearance)/slope);
        stroke=Math.min(wanted,slot?2*(roughU-roughV):2*roughU);
        if(stroke<0.01||(notCenterCutting&&stroke<(slot?2:4)*effR-EPS)){
          fail('not enough room for reciprocating plunging with T'+toolNum); return;
        }
      }
    }

    // Spindle direction, climb/up-cut and mirroring as in Cycle 208.
    var dir=(cy.Q351===-1?-1:1)*(spindleDir===-1?-1:1)*(transform.mirrored?-1:1);
    // At most 1.41 x R between two laps, so that sharp corners leave no material.
    var lap=(slot?1:Math.min(cy.Q370,1.41))*effR;
    var homeU=slot?(place.width-place.length)/2:0; // start of every infeed
    var oldFeed=feed;
    function feedRate(value){ return value==='FAUTO'?toolCallFeed:value; }
    // Q439: the feed refers to the tool center or, on arcs, to the cutting edge.
    var plungeOp={feed:feedRate(cy.Q206),edge:cy.Q439===3}, roughOp={feed:feedRate(cy.Q207),edge:cy.Q439===3};
    var finishFeed=feedRate(cycleQ(cy,385,cy.Q207));
    var sideOp={feed:finishFeed,edge:cy.Q439>=1}, floorOp={feed:finishFeed,edge:cy.Q439>=2};
    function arcFeed(op,r){ return op.edge?op.feed*Math.max(0.1,r/(r+effR)):op.feed; }

    function go(u,v,z,rapid){
      var target=transformPoint(frame,{x:u,y:v,z:z});
      pushSeg(target,!!rapid,srcLine,rc);
    }
    function line(u,v,op){ feed=op.feed; go(u,v,pos.z); }
    function arc(cu,cv,r,a0,sweep,z,op){
      var n=Math.max(2,Math.ceil(cycleArcSegments(r)*Math.abs(sweep)/(2*Math.PI))), z0=pos.z;
      feed=arcFeed(op,r);
      for(var k=1;k<=n;k++){
        var a=a0+sweep*k/n;
        go(cu+r*Math.cos(a),cv+r*Math.sin(a),z0+(z-z0)*k/n);
      }
    }
    function rapidZ(z){ feed=9999; pushSeg({x:pos.x,y:pos.y,z:z},true,srcLine,rc,true,true); }
    function rapidXY(u,v){ feed=9999; go(u,v,pos.z,true); }
    function above(z){ return Math.min(levels.safeZ,z+levels.clearance); }

    // One lap around the contour with the half sides u, v and the corner radius r.
    function lapAround(u,v,r,op){
      var corners=[[-1,-1,Math.PI],[1,-1,-Math.PI/2],[1,1,0],[-1,1,Math.PI/2]];
      for(var ci=0;ci<4;ci++){
        var cu=corners[ci][0]*(u-r), cv=corners[ci][1]*dir*(v-r), a0=corners[ci][2]*dir;
        line(cu+r*Math.cos(a0),cv+r*Math.sin(a0),op);
        if(r>EPS) arc(cu,cv,r,a0,dir*Math.PI/2,pos.z,op);
      }
      line(-u,0,op);
    }
    // Clears one level from the inside out. The tool has reached the depth on the
    // center line, having used the length `reach` to both sides of the center.
    function clearLevel(u,v,r,reach,op,atLeftEnd){
      var laps=v>EPS?Math.ceil((round?v-reach:v)/lap-1e-9):0, end=Math.max(u-v,reach);
      checkBudget(laps*8,srcLine);
      if(end>EPS){
        line(end,0,op);
        if(laps||!atLeftEnd) line(-end,0,op); // else the slot is finished at its right end
      }
      if(round){
        if(laps>0){
          var n=cycleArcSegments(v)*laps;
          for(var k=1;k<=n;k++){
            var rk=reach+(v-reach)*k/n, a=Math.PI+dir*2*Math.PI*laps*k/n;
            feed=arcFeed(op,rk); go(rk*Math.cos(a),rk*Math.sin(a),pos.z);
          }
        }
        if(v>EPS) arc(0,0,v,Math.PI,dir*2*Math.PI,pos.z,op);
        return;
      }
      for(var li=1;li<=laps;li++){
        var inset=v*(1-li/laps);
        line(-(u-inset),0,op);
        lapAround(u-inset,v-inset,Math.max(0,r-inset),op);
      }
    }
    // Semicircle between the wall at (-u,0) and the point `distance` away from it.
    function leaveWall(u,distance,op){ if(distance>EPS) arc(-u+distance/2,0,distance/2,Math.PI,dir*Math.PI,pos.z,op); }
    function approachWall(u,distance,op){ if(distance>EPS) arc(-u+distance/2,0,distance/2,0,dir*Math.PI,pos.z,op); }
    // Out of the pocket wall, up, and back to the start of the next infeed.
    function retract(u,v,z,op){
      if(v>EPS){ leaveWall(u,Math.min(levels.clearance,v),op); rapidZ(above(z)); }
      else rapidZ(levels.safeZ); // slot width = tool diameter (p. 194)
      rapidXY(homeU,0);
    }
    function plunge(z){
      if(helixR>0){
        line(helixR,0,plungeOp);
        var turns=Math.max(1,Math.ceil((pos.z-z)/(2*Math.PI*helixR*slope)-1e-9));
        arc(0,0,helixR,0,dir*2*Math.PI*turns,z,plungeOp);
        arc(0,0,helixR,0,dir*2*Math.PI,z,plungeOp);
        return helixR;
      }
      feed=plungeOp.feed;
      if(!stroke){ go(homeU,0,z); return 0; }
      var u=homeU, way=1;
      while(pos.z>z+1e-9){
        var left=way*stroke/2-u, drop=Math.abs(left)*slope;
        if(pos.z-drop<=z){ u+=way*(pos.z-z)/slope; go(u,0,z); }
        else { u=way*stroke/2; go(u,0,pos.z-drop); }
        way=-way;
      }
      return stroke/2;
    }
    function depthSteps(total,step){
      checkBudget(Math.ceil(total/step)*4,srcLine);
      var list=[];
      for(var done=0;done<total-EPS;){ done=Math.min(total,done+step); list.push(levels.surfZ-done); }
      return list;
    }

    // Pre-position: to another XY only at the 2nd set-up clearance or higher.
    var home=transformPoint(frame,{x:homeU,y:0,z:0}), top=Math.max(levels.safeZ,levels.safe2Z);
    if(Math.hypot(home.x-pos.x,home.y-pos.y)>EPS){
      if(pos.z<top) rapidZ(top);
      rapidXY(homeU,0);
    }
    rapidZ(levels.safeZ);

    var roughDepth=depth-floor, li2;
    if(work.rough){
      var steps=depthSteps(roughDepth,infeed), previous=levels.surfZ;
      for(li2=0;li2<steps.length;li2++){
        rapidZ(above(previous));
        var reach=plunge(steps[li2]);
        clearLevel(roughU,roughV,slot||round?roughV:cornerOffset(side),reach,roughOp,slot&&strategy===0);
        retract(roughU,roughV,steps[li2],roughOp);
        previous=steps[li2];
      }
    }
    if(work.side&&roughDepth>EPS){
      // First the walls, down to the allowance for floor (Q338 = infeed).
      var distance=Math.min(side+levels.clearance,endV), walls=depthSteps(roughDepth,cy.Q338||roughDepth);
      if(pos.z<above(walls[0])) rapidZ(above(walls[0]));
      rapidXY(-endU+distance,0);
      rapidZ(above(walls[0]));
      for(li2=0;li2<walls.length;li2++){
        feed=plungeOp.feed; go(-endU+distance,0,walls[li2]);
        approachWall(endU,distance,sideOp);
        lapAround(endU,endV,slot||round?endV:cornerOffset(0),sideOp);
        leaveWall(endU,distance,sideOp);
      }
      rapidZ(above(walls[walls.length-1]));
      rapidXY(homeU,0);
    }
    if(work.floor){
      // Then the floor in one infeed, approached tangentially in the Z plane.
      var dip=Math.min(floor+levels.clearance,slot?2*(roughU-roughV):roughU), dipU=slot?homeU:-dip;
      rapidZ(above(levels.depthZ+floor));
      rapidXY(dipU,0);
      feed=plungeOp.feed;
      go(dipU,0,Math.min(pos.z,levels.depthZ+dip));
      if(dip>EPS) for(var di=1,dn=Math.max(8,Math.ceil(cycleArcSegments(dip)/4));di<=dn;di++)
        go(dipU+dip*(1-Math.cos(Math.PI/2*di/dn)),0,levels.depthZ+dip*(1-Math.sin(Math.PI/2*di/dn)));
      clearLevel(endU,endV,slot||round?endV:cornerOffset(0),0,floorOp,false);
      retract(endU,endV,levels.depthZ,floorOp);
    }
    rapidZ(top);
    // The manual warns only for Cycle 253 that the end position can differ.
    if(!slot||!cy.Q367){ feed=9999; pushSeg({x:start.x,y:start.y,z:pos.z},true,srcLine,rc); }
    feed=oldFeed;
  }

  // Cycles 256 RECTANGULAR STUD and 257 CIRCULAR STUD (cycles manual pp. 208-218).
  // The tool plunges beside the blank, at the start position 2 mm outside it, and
  // mills inwards to the stud at every infeed: in laps with a stepover on the
  // start edge (256 with Q437=0) or on a spiral (256 from a corner, 257). It
  // reaches and leaves the contour on tangential semicircles and stays beside
  // the stud at the end (pp. 208, 214). The geometry is in studGeometry.
  function millStud(cy,srcLine,rc,levels){
    var name='CYCL '+cy.type;
    if(!cycleParamsUsable(cy)) return;
    function warn(msg){ pushParseProblem(parseProblems,{line:srcLine,sev:'warn',msg:name+': '+msg}); }
    function fail(msg){ pushParseProblem(parseProblems,{line:srcLine,sev:'err',msg:name+': '+msg+' \u2014 no cutting path generated'}); }
    function mm(value){ return String(Math.round(value*1000)/1000)+' mm'; }

    var EPS=1e-6, work=studWork(cy), side=cy.Q368, floor=cycleQ(cy,369,0), depth=levels.surfZ-levels.depthZ;
    var tool=getToolByNum(toolNum), effR=effectiveCompRadius(tool,curDRpgm);
    if(!(effR>0)){ fail('effective tool radius (R+DR) is '+mm(effR)+', must be greater than 0'); return; }
    var g=studGeometry(cy,pos), frame=g.frame, finished=g.finished, roughShape=studOffset(finished,side);
    if(roughShape.a<-EPS||roughShape.b<-EPS||!(Math.min(studExtent(roughShape).x,studExtent(roughShape).y)>EPS)) return; // cycleRangeIssues
    if(!checkFloorAllowance(floor,depth,work,fail,warn)) return;
    if(!work.rough&&!work.side&&!work.floor){
      warn('Q215=2 finishes only the allowances Q368 and Q369; neither is greater than 0 \u2014 nothing is machined'); return;
    }
    var floorShape=work.side?finished:roughShape;
    var infeed=cy.Q202;
    if(tool&&tool.LCUTS>0) infeed=Math.min(infeed,tool.LCUTS); // pp. 209, 215

    // Climb milling with M3 runs clockwise around a stud (the opposite of a pocket),
    // spindle direction and mirroring as in Cycle 208.
    var dir=(cy.Q351===-1?-1:1)*(spindleDir===-1?-1:1)*(transform.mirrored?-1:1), ccw=dir===-1;
    var stepover=cy.Q370*effR, outer=studOuter(g.blank,roughShape), approach=studOffset(outer,2);
    var arcSteps=Math.max(2,Math.ceil(cycleArcSegments(approach.rho+effR)/8)), lapPoints=8*(2+arcSteps);
    var normal=STUD_NORMALS[g.feature], tangent=ccw?[-normal[1],normal[0]]:[normal[1],-normal[0]];
    var start=studFeaturePoint(outer,effR,g.feature,2); // 2 mm beside the blank (p. 208)
    var finishStart=studFeaturePoint(finished,effR,g.feature,Math.max(0,side)+2);
    var oldFeed=feed;
    function feedRate(value){ return value==='FAUTO'?toolCallFeed:value; }
    var roughFeed=feedRate(cy.Q207), finishFeed=feedRate(cycleQ(cy,385,cy.Q207));

    function go(p,z,rapid){ pushSeg(transformPoint(frame,{x:p.x,y:p.y,z:z}),!!rapid,srcLine,rc); }
    function rapidZ(z){ feed=9999; pushSeg({x:pos.x,y:pos.y,z:z},true,srcLine,rc,true,true); }
    function rapidXY(p){ feed=9999; go(p,pos.z,true); }
    function above(z){ return Math.min(levels.safeZ,z+levels.clearance); }
    function plunge(z){
      if(cy.Q206==='FMAX'){ feed=9999; pushSeg({x:pos.x,y:pos.y,z:z},true,srcLine,rc); }
      else { feed=feedRate(cy.Q206); pushSeg({x:pos.x,y:pos.y,z:z},false,srcLine,rc); }
    }
    function follow(points,from){ for(var i=from;i<points.length;i++) go(points[i],pos.z); }
    // Semicircle from one point of the start ray to another; bulge -1 lies behind
    // the direction of travel (approach), +1 ahead of it (departure).
    function semicircle(from,to,bulge){
      var m={x:(from.x+to.x)/2,y:(from.y+to.y)/2}, h=Math.hypot(to.x-from.x,to.y-from.y)/2;
      if(h<EPS) return;
      var u={x:(from.x-m.x)/h,y:(from.y-m.y)/h}, steps=Math.max(8,Math.ceil(cycleArcSegments(h)/2));
      for(var s=1;s<=steps;s++){
        var c=Math.cos(Math.PI*s/steps), sn=bulge*Math.sin(Math.PI*s/steps);
        go({x:m.x+h*(u.x*c+tangent[0]*sn),y:m.y+h*(u.y*c+tangent[1]*sn)},pos.z);
      }
    }
    // One infeed from the start position to the contour `target`, then 2 mm away.
    function millLevel(target,rate){
      var from=g.spiral?approach:outer, count=studLapCount(from,target,effR,stepover,srcLine);
      checkBudget((count+1)*(lapPoints+2),srcLine);
      function lap(i){ return studLap(studBlend(from,target,i/count),effR,arcSteps,g.feature,ccw); }
      feed=rate;
      if(g.spiral){
        // Each turn blends the lap before into the next one; the last lap is closed.
        for(var i=1,before=lap(0);i<=count;i++){
          var next=lap(i);
          for(var k=1;k<=lapPoints;k++){
            var w=k/lapPoints;
            go({x:before[k].x+(next[k].x-before[k].x)*w,y:before[k].y+(next[k].y-before[k].y)*w},pos.z);
          }
          before=next;
        }
        follow(before,1);
      } else {
        for(var li=1;li<=count;li++){
          var points=lap(li);
          if(li===1) semicircle(start,points[0],-1);
          else go(points[0],pos.z); // stepover on the start edge (p. 208)
          follow(points,1);
        }
      }
      semicircle(studFeaturePoint(target,effR,g.feature,0),studFeaturePoint(target,effR,g.feature,2),1);
    }
    function depthSteps(total,step){
      checkBudget(Math.ceil(total/step)*4,srcLine);
      var list=[];
      for(var done=0;done<total-EPS;){ done=Math.min(total,done+step); list.push(levels.surfZ-done); }
      return list;
    }

    // Pre-position: to another XY only at the 2nd set-up clearance or higher.
    var first=work.rough||work.floor?start:finishStart, top=Math.max(levels.safeZ,levels.safe2Z);
    var firstAt=transformPoint(frame,{x:first.x,y:first.y,z:0});
    if(Math.hypot(firstAt.x-pos.x,firstAt.y-pos.y)>EPS){
      if(pos.z<top) rapidZ(top);
      rapidXY(first);
    }
    rapidZ(levels.safeZ);

    var roughDepth=depth-floor, li2;
    if(work.rough){
      var steps=depthSteps(roughDepth,infeed), previous=levels.surfZ;
      for(li2=0;li2<steps.length;li2++){
        if(li2) rapidXY(start);
        rapidZ(above(previous));
        plunge(steps[li2]);
        millLevel(roughShape,roughFeed);
        rapidZ(above(steps[li2]));
        previous=steps[li2];
      }
    }
    if(work.side&&roughDepth>EPS){
      // The side down to the allowance for floor, Q338 per infeed (pp. 209, 215).
      var walls=depthSteps(roughDepth,cy.Q338||roughDepth), lap=studLap(finished,effR,arcSteps,g.feature,ccw);
      checkBudget(walls.length*(lapPoints+40),srcLine);
      rapidXY(finishStart);
      rapidZ(above(walls[0]));
      feed=finishFeed;
      for(li2=0;li2<walls.length;li2++){
        plunge(walls[li2]);
        feed=finishFeed;
        semicircle(finishStart,lap[0],-1);
        follow(lap,1);
        semicircle(lap[0],finishStart,1);
      }
      rapidZ(above(walls[walls.length-1]));
    }
    if(work.floor){
      // The floor in one infeed (pp. 209, 215), again from the start position.
      rapidXY(start);
      rapidZ(above(levels.depthZ+floor));
      plunge(levels.depthZ);
      millLevel(floorShape,finishFeed);
      rapidZ(above(levels.depthZ));
    }
    rapidZ(top); // the tool stays beside the stud (pp. 208, 214)
    feed=oldFeed;
  }

  // Cycles 232 and 233 FACE MILLING: facePlan gives the moves.
  function millFace(cy,srcLine,rc){
    var name='CYCL '+cy.type;
    if(!cycleParamsUsable(cy)) return;
    var tool=getToolByNum(toolNum), plan=facePlan(cy,pos,effectiveCompRadius(tool,curDRpgm),tool,{toolCallFeed:toolCallFeed,line:srcLine});
    plan.warnings.forEach(function(msg){ pushParseProblem(parseProblems,{line:srcLine,sev:'warn',msg:name+': '+msg}); });
    if(plan.error){ pushParseProblem(parseProblems,{line:srcLine,sev:'err',msg:name+': '+plan.error+' \u2014 no cutting path generated'}); return; }
    checkBudget(plan.moves.length,srcLine);
    var oldFeed=feed;
    plan.moves.forEach(function(m){
      feed=m.feed;
      var retract=m.rapid&&m.vertical; // marked like the retracts of the other cycles
      pushSeg({x:m.x,y:m.y,z:m.z},m.rapid,srcLine,rc,retract,retract);
    });
    feed=oldFeed;
  }

  // The cycles for the contour of Cycle 14: 25 CONTOUR TRAIN with the data of Cycle
  // 270 (contourTrainPlan), 21 to 24 for the contour pocket with those of Cycle 20
  // (slPocketPlan, slSidePlan). The validator reports the same problems at the same rows.
  function millContour(cy,srcLine,rc){
    var data=cy.type===25?trainDef:cy._data||contourData, tool=getToolByNum(toolNum);
    if(!cycleParamsUsable(cy)||(data&&!cycleParamsUsable(data))) return;
    var run=(cy.type===25?contourTrainRun:slPocketRun)(lines,cy,data,contourDef,qVars,{start:pos,effR:effectiveCompRadius(tool,curDRpgm),tool:tool,
      spindleDir:spindleDir,mirrored:transform.mirrored,transform:transform,toolCallFeed:toolCallFeed,getTool:getToolByNum,rough:lastRough,line:srcLine});
    run.problems.forEach(function(p){ pushParseProblem(parseProblems,p); });
    if(run.rough) lastRough=run.rough;
    if(!run.plan) return;
    checkBudget(run.plan.moves.length,srcLine);
    var oldFeed=feed;
    run.plan.moves.forEach(function(m){
      feed=m.feed;
      var retract=m.rapid&&m.vertical;
      pushSeg({x:m.x,y:m.y,z:m.z},m.rapid,srcLine,rc,retract,retract);
    });
    feed=oldFeed;
  }

  // Cycles 220 and 221 are DEF-active: they call the last machining cycle at every
  // point as soon as their last parameter is read (cycles manual pp. 262-268).
  // Their Q200, Q203, Q204 and Q224 replace the same parameters of that cycle, also
  // for later calls (p. 263).
  function runPattern(){
    var pattern=pendingPattern; pendingPattern=null;
    if(!activeCycle||contourCycle(activeCycle.type)||rcState==='RL'||rcState==='RR'||radiusCompBlocked) return; // reported by the validator
    if(!cycleParamsUsable(pattern)) return;
    var line=pattern.line, q;
    var cycle={}, allowed=CYCLE_Q_PARAMS[activeCycle.type].allowed;
    for(q in activeCycle) cycle[q]=activeCycle[q];
    for(q in pattern) if(allowed[q]) cycle[q]=pattern[q];
    activeCycle=cycle;

    var count=patternCount(pattern), savedOrigin=_metaOriginLine, savedType=_metaCycleType, oldFeed=feed;
    checkBudget(count*2,line);
    _metaOriginLine=pattern.originLine; _metaCycleType=cycle.type;
    var surface=cycle[cycleSurfaceKey(cycle)]; // face milling: Q227, the pattern's Q203 does not apply
    var safeZ=surface+cycle.Q200, high=Math.max(safeZ,surface+cycle.Q204), low={};
    for(q in cycle) low[q]=cycle[q];
    low.Q204=cycle.Q200; // the tool stays at the set-up clearance between two points
    var previous=null, problemCount=parseProblems.length;
    for(var i=0;i<count;i++){
      var point=patternPoint(pattern,i);
      blockIndex++; // Single Block stops between the points (p. 262)
      feed=9999;
      if(!i) pushSeg({x:pos.x,y:pos.y,z:high},true,line,rcState,true);
      if(pattern.type===220&&pattern.Q365===1&&previous&&Math.hypot(pos.x-previous.x,pos.y-previous.y)<1e-6){
        var n=Math.ceil(cycleArcSegments(pattern.Q244/2)*Math.abs(patternAngleStep(pattern))/360);
        for(var k=1;k<n;k++){
          var between=patternPoint(pattern,i-1+k/n);
          pushSeg({x:between.x,y:between.y,z:pos.z},true,line,rcState);
        }
      }
      pushSeg({x:point.x,y:point.y,z:pos.z},true,line,rcState);
      executeCycle(pattern.Q301===0&&i<count-1?low:cycle,line,rcState);
      if(!i&&parseProblems.slice(problemCount).some(function(p){ return p.sev==='err'; })) break;
      previous=point;
    }
    feed=oldFeed;
    _metaOriginLine=savedOrigin; _metaCycleType=savedType;
  }

  // One waiting contour element: an exact arc (geom) or a straight line.
  function pushPendingMove(mv){
    if(mv.upright&&mv.upright.pole) return pushUprightArc(mv);
    if(!mv.geom) return pushContourLine(mv.target, mv.rapid, mv.srcLine, mv.rc, mv.rcActivation, mv.kind||'L');
    pushContourArc(mv.geom, mv.rapid, mv.srcLine, mv.rc, Math.PI/32);
    return mv.geom;
  }

  // RND between two contour elements of which at least one is an arc. All three
  // pieces stay exact primitives, so RL/RR is calculated analytically.
  function insertArcCorner(mv,nextMv,mod){
    var line=mod.line!=null?mod.line:mv.srcLine, corner=mv.target;
    var before=mv.geom||lineGeom(mv.from,corner,mv.srcLine,'L');
    var after=nextMv.geom||lineGeom(nextMv.from,nextMv.target,nextMv.srcLine,'L');
    var fit=null;
    if(mod.type==='CHF')
      pushParseProblem(parseProblems,{line:line,sev:'err',msg:'CHF is possible only between two straight lines \u2014 use RND next to an arc'});
    else {
      fit=_rndFit(_rcNominalPrimitive(before),_rcNominalPrimitive(after),mod.r);
      if(!fit) pushParseProblem(parseProblems,{line:line,sev:'err',msg:'RND does not fit between the adjacent contour moves \u2014 modifier ignored'});
    }
    if(!fit||fit.tangential){ pushPendingMove(mv); return; }
    var p1={x:fit.start.x,y:fit.start.y,z:corner.z}, p2={x:fit.end.x,y:fit.end.y,z:corner.z};
    if(mv.geom){
      var g=mv.geom;
      pushContourArc(arcGeom(g.from,p1,g.cx,g.cy,g.r,g.a0,g.sweep-fit.trimBefore,mv.srcLine,g.kind),mv.rapid,mv.srcLine,mv.rc,Math.PI/32);
    } else pushContourLine(p1,mv.rapid,mv.srcLine,mv.rc,mv.rcActivation,mv.kind||'L');
    var programmedFeed=feed, rapid=mod.rapid!=null?mod.rapid:mv.rapid;
    if(mod.feed!=null) feed=mod.feed;
    pushContourArc(arcGeom(p1,p2,fit.cx,fit.cy,mod.r,fit.a0,fit.sweep,line,'RND'),rapid,line,mv.rc,Math.PI/36);
    feed=programmedFeed;
    nextMv.from=pointCopy(p2);
    if(nextMv.geom){
      var h=nextMv.geom;
      nextMv.geom=arcGeom(p2,h.to,h.cx,h.cy,h.r,h.a0+fit.trimAfter,h.sweep-fit.trimAfter,nextMv.srcLine,h.kind);
    }
  }

  // The compensation reads the mark on the element that is in the toolpath.
  function markAfterDegenerateChf(geom){
    (geom.placed||geom).afterDegenerateChf=true;
  }

  // Behind its last Q row: the control has stored the parameters as Q parameters,
  // so the program can read them (FN 1: Q201 = Q201 + -2).
  function closeCycleDefinition(){
    var cy=openCycle, userValue=false; openCycle=null;
    addLateCycleDefaults(cy);
    if(cy.type===247) return; // the preset number is no program variable
    for(var q in cy){
      if(!/^Q\d+$/.test(q)||typeof cy[q]!=='number') continue;
      var n=q.slice(1);
      if(qVars[n]===undefined) cycleOnlyQ[n]=true;
      else if(!cycleOnlyQ[n]&&qVars[n]!==cy[q]) userValue=true;
      qVars[n]=cy[q];
    }
    if(userValue) _metaQSnapId=curQSnapId=_snapshotQVars();
  }

  // An assignment after the definition acts from the next call of the cycle on.
  function changeCycleParameter(name,value){
    if(pendingMoves.some(function(mv){ return mv.m99; })) flushPending(); // these calls came before it
    [activeCycle,trainDef,contourData].forEach(function(cy){ if(hasCycleParameter(cy,name)) cy[name]=value; });
  }

  function flushPending(){
    // Iterating the batch below reassigns the shared modal `feed` per move —
    // including 9999 for FMAX rapids and any per-move feed set inside a fixed
    // cycle. That is bookkeeping local to rendering; it must NOT leak back as
    // the main-loop modal feed. Otherwise a contour that ends in an FMAX
    // retract (or a fixed cycle) corrupts the modal feed to 9999, and the next
    // contour's first cutting move that omits F would run at rapid instead of
    // the last programmed / FAUTO feed. Preserve and restore it around the loop.
    var _modalFeed=feed;
    var _savedCC=_metaCC, _savedCycleType=_metaCycleType, _savedQSnapId=_metaQSnapId, _savedOriginLine=_metaOriginLine, _savedModalM=modalM;
    var _lastPendingMove=pendingMoves.length ? pendingMoves[pendingMoves.length-1] : null;
    for(var mi=0;mi<pendingMoves.length;mi++){
      var mv=pendingMoves[mi];
      feed=mv.feed; blockIndex=mv.blockIdx;
      _metaCC = mv.cc !== undefined ? mv.cc : _savedCC;
      _metaCycleType = mv.cycleType !== undefined ? mv.cycleType : _savedCycleType;
      _metaQSnapId = mv.qSnapId !== undefined ? mv.qSnapId : _savedQSnapId;
      _metaOriginLine = mv.originLine !== undefined ? mv.originLine : mv.srcLine;
      modalM = mv.modalM || _savedModalM;
      if(typeof mv.spindleOn !== 'undefined') spindleOn=mv.spindleOn;
      if(typeof mv.spindleDir !== 'undefined') spindleDir=mv.spindleDir;
      if(mv.spindleS && mv.spindleS > 0) spindleS=mv.spindleS;
      if(typeof mv.coolantOn !== 'undefined') coolantOn=mv.coolantOn;
      var mod=mv.modifier;
      // set pos to stored from position
      pos={x:mv.from.x, y:mv.from.y, z:mv.from.z};
      if(mod && mi+1>=pendingMoves.length){
        pushParseProblem(parseProblems,{line:mod.line!=null?mod.line:mv.srcLine,sev:'err',msg:mod.type+' has no following contour move \u2014 modifier ignored'});
        pushPendingMove(mv);
        if(mv.m99 && activeCycle) executeCycle(activeCycle, mv.srcLine, mv.rc);
        continue;
      }
      if(!mod){
        var plainGeom=pushPendingMove(mv);
        if(mv.afterDegenerateChf) markAfterDegenerateChf(plainGeom);
        if(mv.m99 && activeCycle) executeCycle(activeCycle, mv.srcLine, mv.rc);
        continue;
      }
      var nextMv=pendingMoves[mi+1];
      if(mv.upright||nextMv.upright){
        pushParseProblem(parseProblems,{line:mod.line!=null?mod.line:mv.srcLine,sev:'err',msg:mod.type+' next to an arc or a polar line in the plane Z/X or Y/Z is not supported \u2014 modifier ignored'});
        pushPendingMove(mv);
        continue;
      }
      if(mv.geom||nextMv.geom){ insertArcCorner(mv,nextMv,mod); continue; }
      var corner=mv.target;
      var in_dx=corner.x-pos.x, in_dy=corner.y-pos.y;
      var in_l=Math.sqrt(in_dx*in_dx+in_dy*in_dy);
      var out_dx=nextMv.target.x-corner.x, out_dy=nextMv.target.y-corner.y;
      var out_l=Math.sqrt(out_dx*out_dx+out_dy*out_dy);
      if(in_l<1e-6||out_l<1e-6){ pushContourLine(corner, mv.rapid, mv.srcLine, mv.rc, mv.rcActivation, 'L'); continue; }
      var u_in={x:in_dx/in_l, y:in_dy/in_l};
      var u_out={x:out_dx/out_l, y:out_dy/out_l};
      var r=mod.r;
      var dot=Math.max(-1,Math.min(1,u_in.x*u_out.x+u_in.y*u_out.y));
      var halfAngle=Math.acos(dot)/2;
      if(halfAngle<1e-4){ pushContourLine(corner, mv.rapid, mv.srcLine, mv.rc, mv.rcActivation, 'L'); continue; }
      // A tangential RND consumes r*tan(turn/2) along each adjacent contour
      // element. Using r/tan(turn/2) is only correct for a 90-degree corner and
      // distorts every shallow/obtuse HEIDENHAIN rounding arc.
      var requestedDist=mod.type==='CHF'?r:r*Math.tan(halfAngle);
      if(!(requestedDist>0)||requestedDist>=in_l-1e-6||requestedDist>=out_l-1e-6){
        pushParseProblem(parseProblems,{line:mod.line!=null?mod.line:mv.srcLine,sev:'err',msg:mod.type+' does not fit between the adjacent contour moves \u2014 modifier ignored'});
        pushContourLine(corner,mv.rapid,mv.srcLine,mv.rc,mv.rcActivation,'L');
        continue;
      }
      var dist=requestedDist;
      var p1={x:corner.x-u_in.x*dist, y:corner.y-u_in.y*dist, z:corner.z};
      var p2={x:corner.x+u_out.x*dist, y:corner.y+u_out.y*dist, z:corner.z};
      var incomingGeom=pushContourLine(p1, mv.rapid, mv.srcLine, mv.rc, mv.rcActivation, 'L');
      if(mv.afterDegenerateChf) markAfterDegenerateChf(incomingGeom);
      var _modifierFeed=feed;
      var _modifierRapid=mv.rapid;
      if(mod.feed!=null) feed=mod.feed;
      if(mod.rapid!=null) _modifierRapid=mod.rapid;
      if(mod.type==='CHF'){
        pushContourLine(p2, _modifierRapid, mod.line!=null?mod.line:mv.srcLine, mv.rc, false, 'CHF');
        if(Math.hypot(p2.x-p1.x,p2.y-p1.y)<1e-10) nextMv.afterDegenerateChf=true;
      }
      else {
        var cross=u_in.x*u_out.y-u_in.y*u_out.x;
        var sign=cross>=0?1:-1;
        var perp={x:-u_in.y*sign, y:u_in.x*sign};
        var cx3=p1.x+perp.x*r, cy3=p1.y+perp.y*r;
        var a0=Math.atan2(p1.y-cy3,p1.x-cx3);
        var a1t=Math.atan2(p2.y-cy3,p2.x-cx3);
        var sw; if(sign>0){sw=a1t-a0;while(sw<=-1e-4)sw+=2*Math.PI;}else{sw=a1t-a0;while(sw>=1e-4)sw-=2*Math.PI;}
        var rndGeom=arcGeom(p1,p2,cx3,cy3,r,a0,sw,mod.line!=null?mod.line:mv.srcLine,'RND');
        pushContourArc(rndGeom,_modifierRapid,mod.line!=null?mod.line:mv.srcLine,mv.rc,Math.PI/36);
      }
      feed=_modifierFeed;
      // CRITICAL: the outgoing block must start at the fillet/chamfer END (p2),
      // not at the original corner — otherwise an extra spike gets cut through
      // the corner AND the polyline gets a gap that corrupts radius comp runs.
      nextMv.from = {x:p2.x, y:p2.y, z:p2.z};
    }
    pendingMoves=[];
    // Pending contour rendering temporarily restores each block's start state.
    // Continue parsing with the state after the final block's end-effective M.
    if(_lastPendingMove){
      if(typeof _lastPendingMove.spindleAfter!=='undefined') spindleOn=_lastPendingMove.spindleAfter;
      if(typeof _lastPendingMove.spindleDirAfter!=='undefined') spindleDir=_lastPendingMove.spindleDirAfter;
      if(typeof _lastPendingMove.coolantAfter!=='undefined') coolantOn=_lastPendingMove.coolantAfter;
    }
    feed=_modalFeed; // restore modal feed (see note at top of flushPending)
    _metaCC=_savedCC; _metaCycleType=_savedCycleType; _metaQSnapId=_savedQSnapId; _metaOriginLine=_savedOriginLine; modalM=_savedModalM;
  }

  // True when the next contour-relevant block rounds or chamfers this corner.
  function cornerModifierFollows(index){
    for(var ni=index+1;ni<expandedProg.length;ni++){
      var text=normalizeNcBlockWhitespace(expandedProg[ni].text.toUpperCase().replace(/;.*$/,''))
        .replace(/^\d+ (?=[A-Z])/,'');
      if(!text||/^(?:CC\b|(?:FN\s*[0-4]\s*:\s*)?Q\d+\s*=)/.test(text)) continue;
      return /^(?:RND|CHF)\b/.test(text);
    }
    return false;
  }

  // An arc joins the waiting batch only for an RND next to it.
  function flushBeforeArc(){
    if(!(pendingMoves.length&&pendingMoves[pendingMoves.length-1].modifier)) flushPending();
  }

  // C, CP and LP around a pole in the plane Z/X or Y/Z. Returns true when the
  // block ends the program (M2/M30).
  function runUprightMove(index,kind,text,codes,callCycle,feedState,srcLine){
    var move=readUprightMove(kind,text,pole,pos), msg=move.errors[0]||'';
    if(/(?:^|\s)R0(?=\s|$)/.test(text)) rcState='R0';
    if(!msg&&(rcState==='RL'||rcState==='RR')) msg='Radius comp. '+rcState+' active \u2014 it is not simulated in the plane '+pole.plane;
    if(msg){
      pushParseProblem(parseProblems,{line:srcLine,sev:'err',msg:msg+' \u2014 '+kind+' block rejected'});
      applyKnownMEnd(codes);
      endPositioningFeed(feedState);
      return finishMControlBlock(codes,srcLine);
    }
    return finishArcBlock(index,null,move.to,kind,codes,callCycle,feedState,srcLine,move.arc||{});
  }

  // Returns true when the block ends the program (M2/M30).
  function finishArcBlock(index,geom,target,kind,codes,callCycle,feedState,srcLine,upright){
    var mv={from:pointCopy(pos),target:pointCopy(target),geom:geom,kind:kind,rapid:feedState.rapid,srcLine:srcLine,
      originLine:_metaOriginLine,rc:rcState,feed:feed,spindleOn:spindleOn,spindleDir:spindleDir,spindleS:spindleS,
      coolantOn:coolantOn,blockIdx:blockIndex,modifier:null,rcActivation:false,m99:callCycle,mCodes:codes.slice(),
      cc:curCC,cycleType:activeCycle?activeCycle.type:0,qSnapId:curQSnapId,upright:upright||null};
    pendingMoves.push(mv);
    pos=pointCopy(target);
    applyKnownMEnd(codes);
    mv.spindleAfter=spindleOn; mv.spindleDirAfter=spindleDir; mv.coolantAfter=coolantOn;
    endPositioningFeed(feedState);
    var stops=codes.some(function(m){ return /^(?:M0|M2|M6|M30)$/.test(m); });
    if(callCycle||stops||!cornerModifierFollows(index)) flushPending();
    return stops?finishMControlBlock(codes,srcLine):false;
  }

  // CYCL CALL [POS X Y Z F] [M]. Cycles manual pp. 50-51: POS moves to the start
  // position with positioning logic and R0, its feed applies only to that move,
  // and its tool-axis coordinate shifts the cycle like a datum. The cycle thus
  // sees the surface Q203 + Z, and the start position is never below its set-up
  // clearance (Z+0 with Q203=+10 would otherwise rapid into the workpiece).
  function callCycleBlock(text,srcLine){
    flushPending();
    var codes=embeddedMCodes(text), core=positioningTextBeforeM(text), isPos=/^CYCL CALL POS\b/.test(core);
    if(/^CYCL CALL PAT\b/.test(core)) return false; // unsupported, reported by the validator
    if(isPos) blockIndex++;
    applyKnownMStart(codes);
    if(activeCycle&&!isPos) executeCycle(activeCycle,srcLine,rcState);
    else if(activeCycle&&rcState!=='RL'&&rcState!=='RR'){
      var iz=core.match(/\sIZ([+-]?\d+\.?\d*)/), z=core.match(/\sZ([+-]?\d+\.?\d*)/);
      var end=cartesianArcEnd(core,pos), shift=iz?pos.z+parseFloat(iz[1]):(z?parseFloat(z[1]):0);
      var cycle={}, key;
      for(key in activeCycle) if(Object.prototype.hasOwnProperty.call(activeCycle,key)) cycle[key]=activeCycle[key];
      // Face milling: Z shifts both Q227 and Q386.
      var placed=cycle, clearance=200; // the definition with the surface: of 21 to 24 the data of Cycle 20
      if(pocketCycle(cycle.type)&&contourData){
        clearance=6; placed=cycle._data={};
        for(key in contourData) if(Object.prototype.hasOwnProperty.call(contourData,key)) placed[key]=contourData[key];
      }
      var surfaceKey=cycleSurfaceKey(activeCycle), surface=cycleQ(placed,+surfaceKey.slice(1),0)+shift;
      placed[surfaceKey]=surface;
      if(faceCycle(cycle.type)) cycle.Q386=cycleQ(activeCycle,386,0)+shift;
      if(contourCycle(cycle.type)) placed.Q7=cycleQ(placed,7,0)+shift; // the clearance height moves with the surface Q5
      var safeZ=surface+cycleQ(placed,clearance,2), startZ=Math.max(shift,safeZ);
      var previousFeed=feed, previousDefinedFeed=lastDefinedFeed, state=beginPositioningFeed(core);
      // At or below the surface the tool first retracts to the clearance height.
      if(pos.z<=surface+1e-9)
        pushSeg({x:pos.x,y:pos.y,z:Math.max(safeZ,contourCycle(cycle.type)?placed.Q7:surface+cycleQ(cycle,204,50))},state.rapid,srcLine,rcState);
      pushSeg({x:end.x,y:end.y,z:pos.z},state.rapid,srcLine,rcState);
      pushSeg({x:pos.x,y:pos.y,z:startZ},state.rapid,srcLine,rcState);
      feed=previousFeed; lastDefinedFeed=previousDefinedFeed;
      executeCycle(cycle,srcLine,rcState);
    }
    applyKnownMEnd(codes);
    return finishMControlBlock(codes,srcLine);
  }

  for(var i=0;i<expandedProg.length;i++){
    var raw = expandedProg[i].text.trim();
    var srcLineI = expandedProg[i].srcLine;
    _metaOriginLine = expandedProg[i].originLine !== undefined ? expandedProg[i].originLine : srcLineI;
    var line = raw.toUpperCase().replace(/;.*$/,'')
      .replace(/^[ \t]*\d+[ \t]+(?=[A-Z;*])/,'') // tolerate PASTED machine code with block numbers ("12 TOOL CALL 5") — file import strips them too
      .replace(/(\d),(?=\d)/g,'$1.') // Heidenhain decimal comma -> dot (Q1+0,5774, X+10,5); MUST happen before any regex/eval below
      .trim();
    line = normalizeNcBlockWhitespace(line);
    if(/^(L|C|CR|CT|LP|CP|APPR|DEP|RND|CHF|CYCL CALL)\b/.test(line)) line = normalizePositioningFeedText(line);
    if(inCycleParamBlock&&!openCycle) openCycle = defActiveParams||activeCycle; // the row before was CYCL DEF
    if(expandedProg[i].cycleBreak){ inCycleParamBlock = false; transformDef = null; } // an LBL, CALL LBL or FN jump stood here
    if(openCycle&&(expandedProg[i].cycleBreak||!(CYCLE_Q_ROW.test(line)||cycleToolName(openCycle.type,line)))) closeCycleDefinition();
    if(pendingPattern&&!openCycle) runPattern();
    // A contour subprogram of Cycle 14 is read by the contour cycle, not run (the
    // validator reports one that the program reaches before M2/M30).
    if(contourBodyLines[srcLineI]!==undefined){ inCycleParamBlock=false; continue; }
    if(!line || line.charAt(0)===';'){
      inCycleParamBlock = false;
      continue;
    }

    // Strip FN 0–4 prefix BEFORE Q resolution so the assignment LHS (Q1 = …) is protected.
    // FN 0: assign, FN 1: add, FN 2: subtract, FN 3: multiply, FN 4: divide —
    // Heidenhain writes the operator in the expression itself, so stripping the prefix suffices.
    // FN never belongs to a cycle definition.
    if(/^FN\s*[0-4]\s*:/i.test(line)){ line = line.replace(/^FN\s*[0-4]\s*:/i,'').trim(); inCycleParamBlock = false; }

    // Resolve Q parameters in line before parsing
    if(!/^Q\d/.test(line)){ line = resolveQLine(resolveToolCallQ(line,qVars), qVars); trackControlQ(line); }
    if(compat) line = resolveFeedUnits(line, spindleS, toolNum);
    if(line.indexOf('M')>=0&&/\bM\d/.test(line)) trackModalM(line);

    // Track whether THIS line is still part of the CURRENT CYCL DEF's own
    // Q-parameter continuation block (matches the same rule used by
    // computeBlockNumbers for the editor's gutter numbering): a Q-param
    // line counts as "in the block" only while it directly follows the
    // CYCL DEF line or another such Q-param line. _wasInCycleParamBlock is
    // the state BEFORE this line — that's what decides where THIS line's
    // own Q-assignment goes; inCycleParamBlock is then updated for the
    // NEXT line.
    var _toolName = inCycleParamBlock&&activeCycle&&!defActiveParams ? cycleToolName(activeCycle.type,line) : 0;
    if(_toolName){ activeCycle['Q'+_toolName]=NaN; continue; } // tool name: reported by the validator, nothing is machined
    var _wasInCycleParamBlock = inCycleParamBlock;
    var _isQParamLine = CYCLE_Q_ROW.test(line);
    if(CYCLE_WITH_Q_ROWS.test(line)) inCycleParamBlock = true;
    else if(!(inCycleParamBlock && _isQParamLine)) inCycleParamBlock = false;
    if(/^CYCL DEF\b/.test(line)) defActiveParams = null;
    var _paramCycle = _wasInCycleParamBlock ? (defActiveParams||activeCycle) : null;

    var _transformRow = readTransformRow(line,transformDef,transform);
    transformDef = _transformRow ? _transformRow.open : null;
    if(_transformRow){
      flushPending();
      // Cycle 10 cancels an active radius compensation (cycles manual p. 246).
      if(_transformRow.cycle===10&&(rcState==='RL'||rcState==='RR')) rcState='R0';
      if(_transformRow.next) changeTransform(_transformRow.next);
      continue;
    }

    if(line.indexOf('BLK FORM')===0){ continue; }

    // Q parameter assignment: Q1 = +50 / Q2 = Q1 + 10 / Q3 = SIN(Q1) etc.
    // (undefined-Q and reserved-range warnings are emitted by the validator, not here)
    var _qAssign = line.match(/^\s*(Q\d+)\s*=\s*(.+)/);
    if(_qAssign){
      var _qNum = parseInt(_qAssign[1].slice(1));
      var _qExpr = _qAssign[2].trim().replace(/;.*$/,'').trim();
      if(!/^(AUTO|FAUTO|FMAX)$/.test(_qExpr)){
        var qCheck=inspectQExpr(_qExpr,qVars);
        if(!qCheck.ok){
          pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:qCheck.msg});
          if(_paramCycle) _paramCycle['Q'+_qNum]=NaN; else changeCycleParameter('Q'+_qNum,NaN);
          qVars[_qNum]=NaN;
          continue;
        }
      }
      if(_paramCycle){
        // Inside cycle def — update cycle parameter (evalQExpr supports expressions like Q10+5)
        var _qKeyword=_qExpr.toUpperCase();
        var _qVal;
        if(_qKeyword==='AUTO'||_qKeyword==='FAUTO'){
          if(cycleAutoFeedParameter(_paramCycle.type,'Q'+_qNum)) _qVal='FAUTO';
          else {
            _qVal=NaN;
            pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'Q'+_qNum+': AUTO is not supported for this cycle parameter'});
          }
        } else {
          _qVal=_qKeyword==='FMAX'?cycleRapidValue(_paramCycle.type,'Q'+_qNum):evalQExpr(_qExpr,qVars);
        }
        _paramCycle['Q'+_qNum] = _qVal;
        // Basic sanity: Q200 must be >0, Q201 must be <=0
        if(_qNum===200 && typeof _qVal==='number' && _qVal<=0) console.warn('Q200 safety clearance should be positive, got '+_qVal);
        // A2: never silently negate a positive Q201. A positive depth is a
        // programming error; executeCycle validates it and refuses to cut.
        if(_qNum===201 && typeof _qVal==='number' && _qVal>0) console.warn('Q201 depth should be negative (below surface), got +'+_qVal);
      } else {
        qVars[_qNum] = evalQExpr(_qExpr, qVars);
        delete cycleOnlyQ[_qNum];
        changeCycleParameter('Q'+_qNum,qVars[_qNum]);
        curQSnapId = _snapshotQVars();
        _metaQSnapId = curQSnapId;
      }
      continue;
    }
    else if(/^\s*Q\d+/.test(line)){
      if(_paramCycle){
        var qpm=line.match(/Q(\d+)\s*=?\s*([+-]?[\d.]+|AUTO|FAUTO|FMAX)/i);
        if(qpm){
          var _qpmName='Q'+qpm[1], _qpmKeyword=qpm[2].toUpperCase();
          if(_qpmKeyword==='AUTO'||_qpmKeyword==='FAUTO'){
            if(cycleAutoFeedParameter(_paramCycle.type,_qpmName)) _paramCycle[_qpmName]='FAUTO';
            else pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:_qpmName+': AUTO is not supported for this cycle parameter'});
          } else {
            _paramCycle[_qpmName]=_qpmKeyword==='FMAX'?cycleRapidValue(_paramCycle.type,_qpmName):pFloat(qpm[2]);
          }
        }
      }
    }
    else if(/^CYCL DEF 14(?=[.\s]|$)/.test(line)){
      // Cycle 14 CONTOUR (p. 283): 14.0 begins the definition, 14.1 lists the labels.
      flushPending();
      var _c14=line.match(/^CYCL DEF 14\.(\d+)/), _c14Labels=slContourLabelList(line);
      if(_c14&&_c14[1]==='0') contourDef={labels:[],line:srcLineI};
      else if(_c14Labels&&contourDef){ contourDef.labels=contourDef.labels.concat(_c14Labels); contourDef.labelLine=srcLineI; }
    }
    else if(/^CYCL DEF 247\b/.test(line)){
      // Activating a preset resets datum shift, mirroring and rotation (cycles
      // manual p. 255). There is no preset table: the preset is the X0 Y0 Z0 of
      // the BLK FORM, whatever its number.
      flushPending();
      defActiveParams={type:247};
      changeTransform(NO_TRANSFORM);
    }
    else if(line.indexOf('CYCL DEF 200')===0){
      flushPending(); // execute any pending M99 with the CURRENT cycle before replacing it
      modalCycleCall=false; // a new CYCL DEF cancels modal M89
      var qm={}; var qr=line.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/g);
      if(qr) qr.forEach(function(q){ var m=q.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/); if(m) qm[m[1]]=pFloat(m[2]); });
      activeCycle={type:200, Q200:+(qm[200]!==undefined?qm[200]:2), Q201:+(qm[201]!==undefined?qm[201]:-20), Q206:+(qm[206]!==undefined?qm[206]:150), Q202:+(qm[202]!==undefined?qm[202]:0), Q210:+(qm[210]!==undefined?qm[210]:0), Q203:+(qm[203]!==undefined?qm[203]:0), Q204:+(qm[204]!==undefined?qm[204]:50), Q211:+(qm[211]!==undefined?qm[211]:0), Q395:+(qm[395]!==undefined?qm[395]:0)};
      _metaCycleType = 200;
    }
    else if(line.indexOf('CYCL DEF 201')===0){
      flushPending(); // execute any pending M99 with the CURRENT cycle before replacing it
      modalCycleCall=false;
      var qm={}; var qr=line.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/g);
      if(qr) qr.forEach(function(q){ var m=q.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/); if(m) qm[m[1]]=pFloat(m[2]); });
      // Zero is a valid Q value (NOTES rule #2): keep an explicit 0 for depth,
      // clearances and feeds instead of folding it into a default.
      activeCycle={type:201, Q200:+(qm[200]!==undefined?qm[200]:2), Q201:+(qm[201]!==undefined?qm[201]:-10), Q206:+(qm[206]!==undefined?qm[206]:80), Q211:+(qm[211]!==undefined?qm[211]:0), Q208:/Q208\s*=?\s*F?MAX/.test(line)?'FMAX':/Q208\s*=?\s*F?AUTO/.test(line)?'FAUTO':+(qm[208]!==undefined?qm[208]:0), Q203:+(qm[203]!==undefined?qm[203]:0), Q204:+(qm[204]!==undefined?qm[204]:50)};
      _metaCycleType = 201;
    }
    else if(line.indexOf('CYCL DEF 209')===0){
      flushPending(); // execute any pending M99 with the CURRENT cycle before replacing it
      modalCycleCall=false;
      var qm={}; var qr=line.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/g);
      if(qr) qr.forEach(function(q){ var m=q.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/); if(m) qm[m[1]]=pFloat(m[2]); });
      // Q256/Q257 defaults MUST use !==undefined (not ||): an explicit 0 is
      // meaningful and falsy — Q256=0 means full retract out of the hole, and
      // Q257=0 means a single pass (no chip breaking). `qm||default` would drop
      // both back to their defaults. See NOTES rule #2. (Cycle 200 already does this.)
      activeCycle={type:209, Q200:+(qm[200]!==undefined?qm[200]:2), Q201:+(qm[201]!==undefined?qm[201]:-10), Q239:+(qm[239]!==undefined?qm[239]:1.25), Q203:+(qm[203]!==undefined?qm[203]:0), Q204:+(qm[204]!==undefined?qm[204]:50), Q257:+(qm[257]!==undefined?qm[257]:5), Q256:+(qm[256]!==undefined?qm[256]:0.2), Q336:+(qm[336]!==undefined?qm[336]:0), Q403:+(qm[403]!==undefined?qm[403]:1)};
      _metaCycleType = 209;
    }
    else if(line.indexOf('CYCL DEF 208')===0){
      flushPending(); // execute any pending M99 with the CURRENT cycle before replacing it
      modalCycleCall=false;
      // parse Q params
      var qm={}; var qr=line.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/g);
      if(qr) qr.forEach(function(q){ var m=q.match(/Q(\d+)\s*=?\s*([+-]?\d+\.?\d*)/); if(m) qm[m[1]]=pFloat(m[2]); });
      // Zero is a valid Q value (NOTES rule #2): an explicit Q201=0 must stay 0
      // (no cut), and Q334=0 keeps its documented single-revolution meaning.
      activeCycle={type:208, Q200:+(qm[200]!==undefined?qm[200]:2), Q201:+(qm[201]!==undefined?qm[201]:-10), Q206:+(qm[206]!==undefined?qm[206]:150), Q203:+(qm[203]!==undefined?qm[203]:0), Q204:+(qm[204]!==undefined?qm[204]:50), Q334:+(qm[334]!==undefined?qm[334]:0), Q335:+(qm[335]!==undefined?qm[335]:10), Q342:+(qm[342]!==undefined?qm[342]:0), Q351:+(qm[351]!==undefined?qm[351]:1), Q370:+(qm[370]!==undefined?qm[370]:0)};
      _metaCycleType = 208;
    }
    else if(/^CYCL DEF (?:20|21|22|23|24|25|203|205|206|207|220|221|232|233|240|251|252|253|256|257|270)\b/.test(line)){
      flushPending(); // execute any pending M99 with the CURRENT cycle before replacing it
      var _newCycle={type:parseInt(line.slice(9),10), line:srcLineI, originLine:_metaOriginLine};
      (line.match(/Q\d+\s*=\s*[+-]?\d+\.?\d*/g)||[]).forEach(function(q){ var m=q.match(/^Q0*(\d+)\s*=\s*(.+)/); _newCycle['Q'+m[1]]=pFloat(m[2]); });
      // A pattern is no new machining cycle: the active one and M89 stay.
      if(_newCycle.type===220||_newCycle.type===221) defActiveParams=pendingPattern=_newCycle;
      else if(_newCycle.type===270) defActiveParams=trainDef=_newCycle; // data for Cycle 25, no machining cycle
      else if(_newCycle.type===20) defActiveParams=contourData=_newCycle; // data for Cycles 21 to 24
      else { modalCycleCall=false; activeCycle=_newCycle; _metaCycleType=_newCycle.type; }
    }
    else if(/^CYCL\s+DEF\s+\d+/.test(line)){
      // Unsupported cycle number (e.g. 203, 254...):
      // real behavior would differ — do NOT keep the previous cycle armed,
      // otherwise a later M99/CYCL CALL would silently run the WRONG cycle.
      flushPending();
      modalCycleCall=false;
      activeCycle = null;
      _metaCycleType = 0;
      var _unsup = line.match(/^CYCL\s+DEF\s+(\d+)/);
      if(!compat||!skippedCycle(+_unsup[1])) // else adaptProgram() has reported it
        pushParseProblem(parseProblems, {line:srcLineI, sev:'warn', msg:'CYCL DEF '+_unsup[1]+' is not supported by the simulator — cycle ignored (supported: '+SUPPORTED_CYCLES+')'});
    }
    else if(line.indexOf('CYCL CALL')===0){
      if(callCycleBlock(line,srcLineI)) break;
    }
    // M99 on L line is handled inside flushPending after the move
    else if(line.indexOf('TOOL DEF')===0){
      // TOOL DEF — store tool number in ALL subsequent segments until next TOOL CALL
      var tdm=line.match(/TOOL DEF\s+(\d+)/);
      if(tdm) pendingDefTool = parseInt(tdm[1]);
    }
    else if(line.indexOf('TOOL CALL')===0){
      flushPending();
      var _speedCall=!!compat&&SPEED_CALL.test(line);
      if(_speedCall) line=speedCallText(line,toolNum);
      var _toolCallUnderComp = !_speedCall && (rcState==='RL' || rcState==='RR');
      if(!_speedCall&&hasStock&&toolNum>0&&pos.z+transform.t.z<blkMax.z-1e-6&&rcState!=='RL'&&rcState!=='RR'){
        // Many programs change the tool at the depth of the last cut and go on with
        // L X Y FMAX: on the machine the tool-change macro moves the axis Z away.
        var _nextTool=line.match(/TOOL CALL (\d+)/);
        if(_nextTool&&resolveParserToolCall(parseInt(_nextTool[1])).toolNum!==toolNum){
          var _liftFeed=feed; feed=9999;
          pushSeg({x:pos.x,y:pos.y,z:blkMax.z+50-transform.t.z},true,srcLineI,'R0',true);
          feed=_liftFeed; blockIndex++;
          pushParseProblem(parseProblems, {line:srcLineI, sev:'warn', msg:'Tool change below the top of the blank \u2014 the tool is raised to a safe height first; on the machine this depends on the tool-change macro'});
        }
      }
      if(!_speedCall){ pendingDefTool=0; spindleOn=false; spindleDir=0; spindleS=0; coolantOn=false; }
      var tn=line.match(/TOOL CALL (\d+)/);
      var requestedToolNum=tn ? parseInt(tn[1]) : toolNum;
      var resolvedTool=resolveParserToolCall(requestedToolNum);
      toolNum=resolvedTool.toolNum;
      var tf=line.match(/\bF\+?(\d+(?:\.\d+)?)/); if(tf){ feed=parseFloat(tf[1]); lastDefinedFeed=feed; toolCallFeed=feed; }
      var ts=line.match(/\bS(\d+)/); if(ts) spindleS=parseInt(ts[1]);
      // DL/DR overrides from TOOL CALL line (override tool table values)
      // Accept both '.' and ',' as decimal separator (e.g. DL0.2 or DL0,2)
      var tdl=line.match(/\bDL([+-]?\d+[.,]?\d*)/);
      var tdr=line.match(/\bDR([+-]?\d+[.,]?\d*)/);
      // Heidenhain: TOOL CALL deltas are ADDED to the tool-table deltas, they do
      // NOT replace them. Table deltas describe the real (physical) tool; TOOL
      // CALL deltas are programmed allowances — the control adjusts the PATH
      // (and length compensation), the physical tool stays the same.
      curDLpgm = tdl ? parseFloat(tdl[1].replace(',', '.')) : (_speedCall ? curDLpgm : 0);
      curDRpgm = tdr ? parseFloat(tdr[1].replace(',', '.')) : (_speedCall ? curDRpgm : 0);
      if(_toolCallUnderComp){
        radiusCompBlocked = true;
        pushParseProblem(parseProblems, {line:srcLineI, sev:'err', msg:'TOOL CALL is not permitted while '+rcState+' is active — compensated motion suppressed until R0'});
      } else if(!_speedCall){
        rcState = '';
      }
      var tObj=getToolByNum(toolNum);
      if(tObj){
        // kept only for UI/status display of the last programmed deltas —
        // the cutting/compensation logic reads per-segment dlPgm/drPgm instead
        if(tdl||(_speedCall&&curDLpgm)) tObj._dlOverride=curDLpgm; else delete tObj._dlOverride;
        if(tdr||(_speedCall&&curDRpgm)) tObj._drOverride=curDRpgm; else delete tObj._drOverride;
        var _tObjType = inferToolType(tObj);
        var _drTabR = (_tObjType==='MILL') ? (tObj.DR||0) : 0;
        // TOOL_R = effective compensation radius: R(table) + DR(table) + DR(TOOL CALL)
        TOOL_R = tObj.R + _drTabR + curDRpgm;
      }
    }
    else if(/^M\d+\b/.test(line)){
      flushPending();
      var _standaloneInfo=analyzeMFunctionTail(line.split(/\s+/),0);
      var _standaloneCodes=_standaloneInfo.codes;
      applyKnownMStart(_standaloneCodes);
      if(_standaloneCodes.indexOf('M99')>=0){ // the cycle runs between M3 and M5 of the same block
        blockIndex++; // every call is a block of its own, also in a loop
        cycleCallForMCodes(_standaloneCodes);
        if(activeCycle) executeCycle(activeCycle,srcLineI,rcState);
      }
      applyKnownMEnd(_standaloneCodes);
      var _standaloneStops=_standaloneCodes.some(function(m){ return /^(?:M0|M2|M6|M30)$/.test(m); });
      if(!_standaloneStops && _standaloneCodes.some(function(m){ return /^(?:M3|M4|M5|M7|M8|M9|M13|M14)$/.test(m); })){
        appendSegment({from:{x:pos.x,y:pos.y,z:pos.z},to:{x:pos.x,y:pos.y,z:pos.z},
          rapid:true,feed:DEFAULT_FEED,len:0.001,blockIndex:blockIndex,srcLine:srcLineI,
          rc:'',spindleOn:spindleOn,spindleDir:spindleDir,coolantOn:coolantOn,
          toolNum:toolNum,isMseg:true});
        blockIndex++;
      }
      if(finishMControlBlock(_standaloneCodes,srcLineI)) break;
    }
    else if(/^APPR\s+/.test(line)){
      // TNC 640 34059x-18, Klartext Programming (10/2023), pp. 150-157.
      // Keep the programmed PA as an activation marker. Once the following
      // contour primitive is known, radius compensation can construct the
      // exact PS-PH-PA path from that primitive's analytic start tangent.
      flushPending();
      blockIndex++;
      var _apCore=line;
      var _apFeedState=beginPositioningFeed(_apCore);
      var _apVariant=(_apCore.match(/^APPR\s+(PLT|PLN|PCT|PLCT|LT|LN|CT|LCT)\b/)||[])[1]||'';
      var _apPolar=_apVariant.charAt(0)==='P';
      var _apForm=_apVariant.replace(/^P/,'');
      var _apSide=(/\bRR\b/.test(_apCore)?'RR':(/\bRL\b/.test(_apCore)?'RL':'R0'));
      var _apTarget=pointCopy(pos);
      if(_apPolar){
        var _apPr=_apCore.match(/(?:^|\s)PR([+-]?\d+\.?\d*)/);
        var _apPa=_apCore.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/);
        var _apIpa=_apCore.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
        if(ccx!==null&&ccy!==null&&_apPr&&(_apPa||_apIpa)){
          var _apAngle=_apPa?parseFloat(_apPa[1])*Math.PI/180:
            Math.atan2(pos.y-ccy,pos.x-ccx)+parseFloat(_apIpa[1])*Math.PI/180;
          _apTarget.x=ccx+parseFloat(_apPr[1])*Math.cos(_apAngle);
          _apTarget.y=ccy+parseFloat(_apPr[1])*Math.sin(_apAngle);
        }
      } else {
        var _apIx=_apCore.match(/(?:^|\s)IX([+-]?\d+\.?\d*)/),_apIy=_apCore.match(/(?:^|\s)IY([+-]?\d+\.?\d*)/);
        var _apX=_apCore.match(/(?:^|\s)X([+-]?\d+\.?\d*)/),_apY=_apCore.match(/(?:^|\s)Y([+-]?\d+\.?\d*)/);
        if(_apIx) _apTarget.x=pos.x+parseFloat(_apIx[1]); else if(_apX) _apTarget.x=parseFloat(_apX[1]);
        if(_apIy) _apTarget.y=pos.y+parseFloat(_apIy[1]); else if(_apY) _apTarget.y=parseFloat(_apY[1]);
      }
      var _apIz=_apCore.match(/(?:^|\s)IZ([+-]?\d+\.?\d*)/),_apZ=_apCore.match(/(?:^|\s)Z([+-]?\d+\.?\d*)/);
      if(_apIz) _apTarget.z=pos.z+parseFloat(_apIz[1]); else if(_apZ) _apTarget.z=parseFloat(_apZ[1]);
      var _apLenM=_apCore.match(/(?:^|\s)LEN\+?(\d+\.?\d*)/);
      var _apCcaM=_apCore.match(/(?:^|\s)CCA\+?(\d+\.?\d*)/);
      var _apRadM=_apCore.match(/(?:^|\s)R([+-]?)(\d+\.?\d*)/);
      var _apPriorSeg=lastPositioningSegment();
      var _apSpec={form:_apForm,side:_apSide,srcLine:srcLineI,
        len:_apLenM?parseFloat(_apLenM[1]):0,
        cca:_apCcaM?parseFloat(_apCcaM[1]):0,
        radius:_apRadM?parseFloat(_apRadM[2]):0,
        radiusSign:_apRadM&&_apRadM[1]==='-'?-1:1,
        feed:feed,rapid:_apFeedState.rapid,
        entryFeed:_apPriorSeg?_apPriorSeg.feed:_apFeedState.prior,
        entryRapid:_apPriorSeg?!!_apPriorSeg.rapid:false,
        programmedEnd:pointCopy(_apTarget)};
      rcState=_apSide;
      var _apGeom=lineGeom(pos,_apTarget,srcLineI,'APPR');
      pushSpecialSegment(_apTarget,_apFeedState.rapid,srcLineI,rcState,
        _apSide==='RL'||_apSide==='RR',_apGeom,{apprSpec:_apSpec});
      // M89 acts after every positioning block; with RL/RR it is an error.
      if(_apSide==='R0'&&cycleCallForMCodes([])&&activeCycle) executeCycle(activeCycle,srcLineI,'R0');
      endPositioningFeed(_apFeedState);
    }
    else if(/^DEP\s+/.test(line)){
      // DEP uses the exact end tangent of the preceding contour and cancels
      // compensation automatically after reaching PN.
      flushPending();
      blockIndex++;
      var _depCodes=embeddedMCodes(line);
      var _depCore=positioningTextBeforeM(line);
      var _depFeedState=beginPositioningFeed(_depCore);
      var _depVariant=(_depCore.match(/^DEP\s+(PLCT|LT|LN|CT|LCT)\b/)||[])[1]||'';
      var _depForm=_depVariant.replace(/^P/,'');
      var _depSide=rcState;
      var _depLastSeg=lastContourSegment();
      var _depTangent=programmedEndTangent(_depLastSeg);
      var _depLenM=_depCore.match(/(?:^|\s)LEN\+?(\d+\.?\d*)/);
      var _depCcaM=_depCore.match(/(?:^|\s)CCA\+?(\d+\.?\d*)/);
      var _depRadM=_depCore.match(/(?:^|\s)R([+-]?)(\d+\.?\d*)/);
      var _depEnd=pointCopy(pos);
      if(_depForm==='LCT'&&_depVariant==='PLCT'){
        var _depPr=_depCore.match(/(?:^|\s)PR([+-]?\d+\.?\d*)/);
        var _depPa=_depCore.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/);
        var _depIpa=_depCore.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
        if(ccx!==null&&ccy!==null&&_depPr&&(_depPa||_depIpa)){
          var _depAngle=_depPa?parseFloat(_depPa[1])*Math.PI/180:
            Math.atan2(pos.y-ccy,pos.x-ccx)+parseFloat(_depIpa[1])*Math.PI/180;
          _depEnd.x=ccx+parseFloat(_depPr[1])*Math.cos(_depAngle);
          _depEnd.y=ccy+parseFloat(_depPr[1])*Math.sin(_depAngle);
        }
      } else if(_depForm==='LCT'){
        var _depIx=_depCore.match(/(?:^|\s)IX([+-]?\d+\.?\d*)/),_depIy=_depCore.match(/(?:^|\s)IY([+-]?\d+\.?\d*)/);
        var _depX=_depCore.match(/(?:^|\s)X([+-]?\d+\.?\d*)/),_depY=_depCore.match(/(?:^|\s)Y([+-]?\d+\.?\d*)/);
        if(_depIx) _depEnd.x=pos.x+parseFloat(_depIx[1]); else if(_depX) _depEnd.x=parseFloat(_depX[1]);
        if(_depIy) _depEnd.y=pos.y+parseFloat(_depIy[1]); else if(_depY) _depEnd.y=parseFloat(_depY[1]);
      }
      if(_depForm==='LCT'){
        var _depIz=_depCore.match(/(?:^|\s)IZ([+-]?\d+\.?\d*)/),_depZ=_depCore.match(/(?:^|\s)Z([+-]?\d+\.?\d*)/);
        if(_depIz) _depEnd.z=pos.z+parseFloat(_depIz[1]); else if(_depZ) _depEnd.z=parseFloat(_depZ[1]);
      }
      var _depSpec={form:_depForm,side:_depSide,srcLine:srcLineI,
        len:_depLenM?parseFloat(_depLenM[1]):0,
        cca:_depCcaM?parseFloat(_depCcaM[1]):0,
        radius:_depRadM?parseFloat(_depRadM[2]):0,
        radiusSign:_depRadM&&_depRadM[1]==='-'?-1:1,
        feed:feed,rapid:_depFeedState.rapid,end:pointCopy(_depEnd)};
      var _depNominalPlan=_depTangent&&_adDeparturePlan(_depSpec,pos,_depTangent);
      if(_depNominalPlan&&_depNominalPlan.length)
        _depEnd=_rcPrimitiveEnd(_depNominalPlan[_depNominalPlan.length-1].prim);
      else
        pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'DEP geometry cannot form a tangential transition from the preceding contour element'});
      _depSpec.end=pointCopy(_depEnd);
      applyKnownMStart(_depCodes);
      var _depMarker=pushSpecialSegment(_depEnd,_depFeedState.rapid,srcLineI,'R0',false,null,{depSpec:_depSpec});
      var _depCallCycle=cycleCallForMCodes(_depCodes);
      if(_depMarker&&_depCallCycle&&activeCycle) executeCycle(activeCycle,srcLineI,'R0');
      applyKnownMEnd(_depCodes);
      rcState='R0';
      endPositioningFeed(_depFeedState);
      if(finishMControlBlock(_depCodes,srcLineI)) break;
    }
    else if(line.indexOf('CC')===0){
      var ccRead=readPole(line,pos,pole);
      if(ccRead.error) pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:ccRead.error});
      else {
        pole=ccRead.pole;
        ccx=pole.plane==='X/Y'?pole.x:null; ccy=pole.plane==='X/Y'?pole.y:null;
        curCC=pole.plane==='X/Y'?{x:ccx,y:ccy}:pole; _metaCC=curCC;
      }
    }
    else if(/^C(\s|$)/.test(line)){
      flushBeforeArc();
      blockIndex++;
      var _mCodesC=embeddedMCodes(line);
      applyKnownMStart(_mCodesC);
      var _callCycleC=cycleCallForMCodes(_mCodesC);
      var _cCore=positioningTextBeforeM(line);
      var _cFeedState=beginPositioningFeed(_cCore);
      if(pole.plane!=='X/Y'){
        if(runUprightMove(i,'C',_cCore,_mCodesC,_callCycleC,_cFeedState,srcLineI)) break;
        continue;
      }
      var cTo=cartesianArcEnd(_cCore,pos), endX=cTo.x, endY=cTo.y;
      var dr = _cCore.indexOf('DR-')>=0 ? -1 : 1;
      if(/\bRL\b/.test(_cCore)) rcState='RL'; else if(/\bRR\b/.test(_cCore)) rcState='RR'; else if(/(?:^|\s)R0(?=\s|$)/.test(_cCore)) rcState='R0'; // token match — 'R0.5' (CR radius) must NOT cancel compensation
      var _cGeom=null;
      if(ccx!==null && ccy!==null){
        var R = Math.sqrt((pos.x-ccx)*(pos.x-ccx)+(pos.y-ccy)*(pos.y-ccy));
        var _cEndRadius=Math.sqrt((endX-ccx)*(endX-ccx)+(endY-ccy)*(endY-ccy));
        if(!onCircle(R,_cEndRadius)){
          pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'C end point is not on the circle defined by the start point and CC \u2014 arc rejected'});
          applyKnownMEnd(_mCodesC);
          endPositioningFeed(_cFeedState);
          continue;
        }
        var cFrom=pointCopy(pos);
        var _cArc=centerArc(cFrom,cTo,ccx,ccy,dr);
        _cGeom=arcGeom(cFrom,cTo,_cArc.cx,_cArc.cy,_cArc.r,_cArc.a0,_cArc.sweep,srcLineI,'C');
        _cGeom.open=_cArc.open;
      } else pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'Circle center undefined \u2014 C block rejected'});
      if(_cGeom){
        if(finishArcBlock(i,_cGeom,_cGeom.to,'C',_mCodesC,_callCycleC,_cFeedState,srcLineI)) break;
        continue;
      }
      applyKnownMEnd(_mCodesC);
      endPositioningFeed(_cFeedState);
      if(finishMControlBlock(_mCodesC,srcLineI)) break;
    }
    else if(line.indexOf('LP')===0){
      // LP PR+30 PA+45 / LP IPR+5 IPA+60 — linear polar move. Omitted
      // coordinates retain the current polar radius/angle, as on TNC 640.
      blockIndex++;
      var _lpCore=positioningTextBeforeM(line), _mCodesLP=embeddedMCodes(line);
      applyKnownMStart(_mCodesLP);
      var _callCycleLP=cycleCallForMCodes(_mCodesLP);
      var _lpFeedState=beginPositioningFeed(_lpCore);
      var pr=_lpCore.match(/(?:^|\s)I?PR([+-]?\d+\.?\d*)/);
      var pa=_lpCore.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/);
      var ipa=_lpCore.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
      var fm=_lpCore.match(/\bF\+?(\d+\.?\d*)/); if(fm) feed=parseFloat(fm[1]);
      if(pole.plane!=='X/Y'){
        if(runUprightMove(i,'LP',_lpCore,_mCodesLP,_callCycleLP,_lpFeedState,srcLineI)) break;
        continue;
      }
      var _priorRcLP=rcState;
      if(ccx===null||ccy===null) pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'Polar origin undefined \u2014 LP block rejected'});
      if((pr||pa||ipa) && ccx!==null && ccy!==null){
        var curRad=Math.hypot(pos.x-ccx,pos.y-ccy);
        var curAng=Math.atan2(pos.y-ccy,pos.x-ccx);
        var rad=lpRadius(_lpCore,curRad);
        var ang=pa?parseFloat(pa[1])*Math.PI/180:(ipa?curAng+parseFloat(ipa[1])*Math.PI/180:curAng);
        if(rad<0){
          pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'Polar radius PR must not be negative \u2014 LP block rejected'});
          endPositioningFeed(_lpFeedState);
          continue;
        }
        var tx=ccx+rad*Math.cos(ang), ty=ccy+rad*Math.sin(ang);
        if(/\bRL\b/.test(_lpCore)) rcState='RL'; else if(/\bRR\b/.test(_lpCore)) rcState='RR'; else if(/(?:^|\s)R0(?=\s|$)/.test(_lpCore)) rcState='R0'; // token match — 'R0.5' (CR radius) must NOT cancel compensation
        if(!isNaN(feed)&&feed<9000) lastDefinedFeed=feed;
        var _pendingLP={from:{x:pos.x,y:pos.y,z:pos.z}, target:{x:tx,y:ty,z:pos.z}, rapid:_lpFeedState.rapid, srcLine:srcLineI, originLine:_metaOriginLine, modalM:modalM, rc:rcState, feed:feed, spindleOn:spindleOn,spindleDir:spindleDir, spindleS:spindleS, coolantOn:coolantOn, blockIdx:blockIndex, modifier:null, rcActivation:(rcState==='RL'||rcState==='RR')&&rcState!==_priorRcLP, m99:_callCycleLP,mCodes:_mCodesLP.slice(), cc:curCC, cycleType:activeCycle?activeCycle.type:0, qSnapId:curQSnapId};
        pendingMoves.push(_pendingLP);
        pos={x:tx,y:ty,z:pos.z};
        applyKnownMEnd(_mCodesLP);
        _pendingLP.spindleAfter=spindleOn;
        _pendingLP.spindleDirAfter=spindleDir;
        _pendingLP.coolantAfter=coolantOn;
        if(_mCodesLP.some(function(m){ return /^(?:M0|M2|M6|M30)$/.test(m); })){
          flushPending();
          if(finishMControlBlock(_mCodesLP,srcLineI)) break;
        }
      }
      endPositioningFeed(_lpFeedState);
    }
    else if(line.indexOf('CP')===0){
      // CP PA+180 or CP IPA+360 IZ+5 — polar arc / helix
      flushBeforeArc();
      blockIndex++;
      var _cpCore=positioningTextBeforeM(line), _mCodesCP=embeddedMCodes(line);
      applyKnownMStart(_mCodesCP);
      var _callCycleCP=cycleCallForMCodes(_mCodesCP), _cpGeom=null;
      var _cpFeedState=beginPositioningFeed(_cpCore);
      var pa2=_cpCore.match(/(?:^|\s)PA([+-]?\d+\.?\d*)/);
      var ipa2=_cpCore.match(/(?:^|\s)IPA([+-]?\d+\.?\d*)/);
      var cpiz=_cpCore.match(/(?:^|\s)IZ([+-]?\d+\.?\d*)/);
      var cpz=_cpCore.match(/(?:^|\s)Z([+-]?\d+\.?\d*)/);
      var fm2=_cpCore.match(/\bF\+?(\d+\.?\d*)/); if(fm2) feed=parseFloat(fm2[1]);
      var dr2=_cpCore.indexOf('DR-')>=0 ? -1 : 1;
      if(pole.plane!=='X/Y'){
        if(runUprightMove(i,'CP',_cpCore,_mCodesCP,_callCycleCP,_cpFeedState,srcLineI)) break;
        continue;
      }
      if(ccx===null||ccy===null) pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'Polar origin undefined \u2014 CP block rejected'});
      if(/\bRL\b/.test(_cpCore)) rcState='RL'; else if(/\bRR\b/.test(_cpCore)) rcState='RR'; else if(/(?:^|\s)R0(?=\s|$)/.test(_cpCore)) rcState='R0'; // token match — 'R0.5' (CR radius) must NOT cancel compensation
      if(ccx!==null && ccy!==null){
        var a0cp=Math.atan2(pos.y-ccy, pos.x-ccx);
        var Rcp=Math.sqrt((pos.x-ccx)*(pos.x-ccx)+(pos.y-ccy)*(pos.y-ccy));
        var cpFrom=pointCopy(pos);
        var sw,a1cp;
        if(ipa2){
          sw=parseFloat(ipa2[1])*Math.PI/180;
          if(Math.abs(sw)<1e-12||sw*dr2<0){
            pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'For incremental CP, IPA must be non-zero and have the same sign as DR \u2014 CP block rejected'});
            endPositioningFeed(_cpFeedState);
            continue;
          }
          a1cp=a0cp+sw;
        } else if(pa2) {
          a1cp=parseFloat(pa2[1])*Math.PI/180;
          sw=directedArcSweep(a0cp,a1cp,dr2);
        } else {
          // CP DR+ / CP DR- repeats the current polar radius for one complete
          // revolution. Keep a full 2π sweep instead of collapsing equal end
          // coordinates into a zero-length movement.
          sw=dr2*2*Math.PI;
          a1cp=a0cp+sw;
        }
        var cpEndZ=cpiz?cpFrom.z+parseFloat(cpiz[1]):(cpz?parseFloat(cpz[1]):cpFrom.z);
        var cpTo={x:ccx+Rcp*Math.cos(a1cp),y:ccy+Rcp*Math.sin(a1cp),z:cpEndZ};
        _cpGeom=arcGeom(cpFrom,cpTo,ccx,ccy,Rcp,a0cp,sw,srcLineI,'CP');
      }
      if(_cpGeom){
        if(finishArcBlock(i,_cpGeom,_cpGeom.to,'CP',_mCodesCP,_callCycleCP,_cpFeedState,srcLineI)) break;
        continue;
      }
      applyKnownMEnd(_mCodesCP);
      endPositioningFeed(_cpFeedState);
      if(finishMControlBlock(_mCodesCP,srcLineI)) break;
    }
    else if(/^CR(\s|$)/.test(line)){
      // CR — arc defined by radius and direction
      flushBeforeArc();
      blockIndex++;
      var _crCore=positioningTextBeforeM(line), _mCodesCR=embeddedMCodes(line);
      applyKnownMStart(_mCodesCR);
      var _callCycleCR=cycleCallForMCodes(_mCodesCR), _crGeom=null;
      var _crFeedState=beginPositioningFeed(_crCore);
      var crTo=cartesianArcEnd(_crCore,pos), endX=crTo.x, endY=crTo.y;
      // Heidenhain CR: the SIGN of R selects the arc — R+ = arc <= 180deg,
      // R- = arc > 180deg; DR+/- selects the rotation direction.
      var rm=_crCore.match(/(?:^|\s)R([+\-]?)(\d+\.?\d*)/);
      var dr = _crCore.indexOf('DR-')>=0 ? -1 : 1;
      if(/\bRL\b/.test(_crCore)) rcState='RL'; else if(/\bRR\b/.test(_crCore)) rcState='RR'; else if(/(?:^|\s)R0(?=\s|$)/.test(_crCore)) rcState='R0'; // token match — 'R0.5' (CR radius) must NOT cancel compensation
      if(rm){
        var R = parseFloat(rm[2]);
        var signR = (rm[1]==='-') ? -1 : 1; // R- selects the major (>180deg) arc
        var dx = endX-pos.x, dy = endY-pos.y;
        var d2 = dx*dx+dy*dy;
        if(d2 > 0 && R*R >= d2/4){
          var crFrom=pointCopy(pos);
          var d = Math.sqrt(d2);
          var h = Math.sqrt(R*R - d2/4);
          // Two circle centers exist (mid +- perpendicular*h). For the given
          // rotation DR, one yields the minor arc, the other the major arc:
          //   center = mid + perp*h*dr        -> arc <= 180deg  (R+)
          //   center = mid - perp*h*dr        -> arc  > 180deg  (R-)
          var px = -dy/d*h*dr*signR, py = dx/d*h*dr*signR;
          var cx2 = (pos.x+endX)/2 + px;
          var cy2 = (pos.y+endY)/2 + py;
          var a0 = Math.atan2(pos.y-cy2, pos.x-cx2);
          var a1 = Math.atan2(endY-cy2, endX-cx2);
          var sweep;
          sweep=directedArcSweep(a0,a1,dr);
          _crGeom=arcGeom(crFrom,crTo,cx2,cy2,R,a0,sweep,srcLineI,'CR');
        } else pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'CR geometry is impossible \u2014 arc rejected'});
      } else pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'CR radius R is missing \u2014 arc rejected'});
      if(_crGeom){
        if(finishArcBlock(i,_crGeom,_crGeom.to,'CR',_mCodesCR,_callCycleCR,_crFeedState,srcLineI)) break;
        continue;
      }
      applyKnownMEnd(_mCodesCR);
      endPositioningFeed(_crFeedState);
      if(finishMControlBlock(_mCodesCR,srcLineI)) break;
    }
    else if(/^CT(\s|$)/.test(line)){
      // CT — tangential arc (tangent to previous move)
      flushPending();
      blockIndex++;
      var _ctCore=positioningTextBeforeM(line), _mCodesCT=embeddedMCodes(line);
      applyKnownMStart(_mCodesCT);
      var _callCycleCT=cycleCallForMCodes(_mCodesCT), _ctGeom=null;
      var _ctFeedState=beginPositioningFeed(_ctCore);
      var ctTo=cartesianArcEnd(_ctCore,pos), endX=ctTo.x, endY=ctTo.y;
      if(/\bRL\b/.test(_ctCore)) rcState='RL'; else if(/\bRR\b/.test(_ctCore)) rcState='RR'; else if(/(?:^|\s)R0(?=\s|$)/.test(_ctCore)) rcState='R0'; // token match — 'R0.5' (CR radius) must NOT cancel compensation
      // compute tangent from the last segment that actually moved in XY —
      // a preceding Z-only plunge or retract must not reset the tangent
      var _ctPrevious=lastContourSegment();
      var _ctTangent=programmedEndTangent(_ctPrevious);
      if(!_ctTangent){
        pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'CT requires a preceding XY contour move to define the tangent \u2014 arc rejected'});
        endPositioningFeed(_ctFeedState);
        continue;
      }
      var tanX=_ctTangent.x,tanY=_ctTangent.y;
      var dx=endX-pos.x, dy=endY-pos.y;
      // center perpendicular to tangent, passing through pos
      // solve: center = pos + t*(-tanY, tanX), arc through endX,endY
      var denom = -tanY*dx + tanX*dy;
      if(Math.abs(denom)>1e-6){
        var ctFrom=pointCopy(pos);
        var t2=(dx*dx+dy*dy)/(2*denom);
        var cx2=pos.x-tanY*t2, cy2=pos.y+tanX*t2;
        var R=Math.sqrt((pos.x-cx2)*(pos.x-cx2)+(pos.y-cy2)*(pos.y-cy2));
        var a0=Math.atan2(pos.y-cy2,pos.x-cx2);
        var a1=Math.atan2(endY-cy2,endX-cx2);
        var dr2=denom>0?1:-1;
        var sweep;
        sweep=directedArcSweep(a0,a1,dr2);
        _ctGeom=arcGeom(ctFrom,ctTo,cx2,cy2,R,a0,sweep,srcLineI,'CT');
      }
      // Without a geometry the end point lies on the tangent: a straight line.
      if(finishArcBlock(i,_ctGeom,ctTo,_ctGeom?'CT':'CT-L',_mCodesCT,_callCycleCT,_ctFeedState,srcLineI)) break;
    }
    else if(line.indexOf('L ')===0 || line==='L'){
      blockIndex++;
      var _mCodesL=embeddedMCodes(line);
      applyKnownMStart(_mCodesL);
      var _lCore=positioningTextBeforeM(line);
      var _lFeedState=beginPositioningFeed(_lCore);
      var _priorRcL=rcState;
      if(/\bRL\b/.test(_lCore)) rcState='RL'; else if(/\bRR\b/.test(_lCore)) rcState='RR'; else if(/(?:^|\s)R0(?=\s|$)/.test(_lCore)) rcState='R0'; // token match — 'R0.5' (CR radius) must NOT cancel compensation
      var lx=_lCore.match(/IX([+-]?\d+\.?\d*)/), ly=_lCore.match(/IY([+-]?\d+\.?\d*)/), lz=_lCore.match(/IZ([+-]?\d+\.?\d*)/);
      // NOTE: no lookbehind here — (?<!...) is a SyntaxError on iOS Safari <16.4
      // and kills the WHOLE script at load. (?:^|[^I]) is equivalent for our lines.
      var lxa=_lCore.match(/(?:^|[^I])X([+-]?\d+\.?\d*)/), lya=_lCore.match(/(?:^|[^I])Y([+-]?\d+\.?\d*)/), lza=_lCore.match(/(?:^|[^I])Z([+-]?\d+\.?\d*)/);
      var target = {
        x: lx ? pos.x+parseFloat(lx[1]) : (lxa ? parseFloat(lxa[1]) : pos.x),
        y: ly ? pos.y+parseFloat(ly[1]) : (lya ? parseFloat(lya[1]) : pos.y),
        z: lz ? pos.z+parseFloat(lz[1]) : (lza ? parseFloat(lza[1]) : pos.z)
      };
      var hasM99=cycleCallForMCodes(_mCodesL);
      var isFmax = _lFeedState.rapid;
      var _pendingL={from:{x:pos.x,y:pos.y,z:pos.z}, target:{x:target.x,y:target.y,z:target.z}, rapid:isFmax, srcLine:srcLineI, originLine:_metaOriginLine, modalM:modalM, rc:rcState, feed:feed, spindleOn:spindleOn, spindleDir:spindleDir, spindleS:spindleS, coolantOn:coolantOn, blockIdx:blockIndex, modifier:null, rcActivation:(rcState==='RL'||rcState==='RR')&&rcState!==_priorRcL, m99:hasM99, mCodes:_mCodesL.slice(), cc:curCC, cycleType:activeCycle?activeCycle.type:0, qSnapId:curQSnapId};
      pendingMoves.push(_pendingL);
      applyKnownMEnd(_mCodesL);
      _pendingL.spindleAfter=spindleOn;
      _pendingL.spindleDirAfter=spindleDir;
      _pendingL.coolantAfter=coolantOn;
      endPositioningFeed(_lFeedState);
      pos = {x:target.x,y:target.y,z:target.z}; // track pos for incremental coords
      // A cycle call moves the tool (e.g. to Q204). Run it now so the next
      // block starts from the real post-cycle position; a deferred batch would
      // start it from the parse-time Z and teleport the tool between holes.
      if(hasM99) flushPending();
      if(_mCodesL.some(function(m){ return /^(?:M0|M2|M6|M30)$/.test(m); })){
        flushPending();
        if(finishMControlBlock(_mCodesL,srcLineI)) break;
      }
    }
    else if(line.indexOf('RND')===0){
      var rm=line.match(/(?:^|\s)R\+?(\d+\.?\d*)/); // RND R5, RND R+5 and a resolved RND RQ1
      var _rndFeedM=line.match(/\bF\+?(\d+\.?\d*)/);
      var _rndLocalFeed=/\bFMAX\b/.test(line)?9999:(/\bFAUTO\b/.test(line)?toolCallFeed:(_rndFeedM?parseFloat(_rndFeedM[1]):null));
      if(rm && pendingMoves.length>0) pendingMoves[pendingMoves.length-1].modifier={type:'RND',r:parseFloat(rm[1]),line:srcLineI,feed:_rndLocalFeed,rapid:_rndLocalFeed==null?null:/\bFMAX\b/.test(line)};
      else pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'RND has no preceding supported contour move \u2014 modifier ignored'});
    }
    else if(line.indexOf('CHF')===0){
      var cm=line.match(/(\d+\.?\d*)/);
      var _chfFeedM=line.match(/\bF\+?(\d+\.?\d*)/);
      var _chfLocalFeed=/\bFMAX\b/.test(line)?9999:(/\bFAUTO\b/.test(line)?toolCallFeed:(_chfFeedM?parseFloat(_chfFeedM[1]):null));
      if(cm && pendingMoves.length>0) pendingMoves[pendingMoves.length-1].modifier={type:'CHF',r:parseFloat(cm[1]),line:srcLineI,feed:_chfLocalFeed,rapid:_chfLocalFeed==null?null:/\bFMAX\b/.test(line)};
      else pushParseProblem(parseProblems,{line:srcLineI,sev:'err',msg:'CHF has no preceding supported contour move \u2014 modifier ignored'});
    }
  }

  if(inCycleParamBlock&&!openCycle) openCycle=defActiveParams||activeCycle;
  if(openCycle) closeCycleDefinition();
  if(pendingPattern) runPattern(); // the program ended with the pattern
  // flush remaining pendingMoves
  flushPending();

  // ============================================================
  // Radius compensation: proper polyline offset (Heidenhain CRC)
  // ============================================================
  // Process each contiguous run of RC-active segments. Within a run,
  // offset the polyline perpendicular by TOOL_R (left=RL, right=RR),
  // mitre at corners, and insert rounding arcs at convex outer corners.
  var nominalSub = [];
  applyRadiusComp(sub, parseProblems, nominalSub);

  // In toolpath-only mode, frame the viewers around the actual motion instead
  // of the unused default workpiece dimensions.
  var viewMin=blkMin, viewMax=blkMax;
  if(!hasStock&&sub.length){
    var mn={x:Infinity,y:Infinity,z:Infinity}, mx={x:-Infinity,y:-Infinity,z:-Infinity};
    sub.forEach(function(sm){
      [sm.from,sm.to].forEach(function(pt){
        mn.x=Math.min(mn.x,pt.x); mn.y=Math.min(mn.y,pt.y); mn.z=Math.min(mn.z,pt.z);
        mx.x=Math.max(mx.x,pt.x); mx.y=Math.max(mx.y,pt.y); mx.z=Math.max(mx.z,pt.z);
      });
    });
    var span=Math.max(mx.x-mn.x,mx.y-mn.y,mx.z-mn.z,20), pad=Math.max(10,span*0.1);
    viewMin={x:mn.x-pad,y:mn.y-pad,z:mn.z-pad};
    viewMax={x:mx.x+pad,y:mx.y+pad,z:mx.z+pad};
  }

  return {blkMin:blkMin, blkMax:blkMax, blkCyl:blkCyl, hasStock:hasStock, viewMin:viewMin, viewMax:viewMax, sub:sub, nominalSub:nominalSub, problems:parseProblems, compat:compat, totalBlocks:blockIndex, qSnapshots:qSnapshots, start:{x:blkMin.x,y:blkMax.y,z:blkMax.z+50}};
}

function _rcPoint(p){ return {x:p.x,y:p.y,z:p.z}; }
function _rcDist2(a,b){ var dx=a.x-b.x,dy=a.y-b.y; return dx*dx+dy*dy; }
function _rcCross(a,b){ return a.x*b.y-a.y*b.x; }
function _rcDot(a,b){ return a.x*b.x+a.y*b.y; }
function _rcDirectedAngle(a0,a1,dir){
  var d=a1-a0;
  if(dir>0){ while(d<0)d+=2*Math.PI; while(d>=2*Math.PI)d-=2*Math.PI; }
  else { while(d>0)d-=2*Math.PI; while(d<=-2*Math.PI)d+=2*Math.PI; }
  return d;
}
function _rcPrimitiveStart(p){
  if(p.type==='line') return _rcPoint(p.start);
  if(p.type==='point') return _rcPoint(p.point);
  return {x:p.cx+p.r*Math.cos(p.a0),y:p.cy+p.r*Math.sin(p.a0),z:p.z0};
}
function _rcPrimitiveEnd(p){
  if(p.type==='line') return _rcPoint(p.end);
  if(p.type==='point') return _rcPoint(p.point);
  var a=p.a0+p.sweep;
  return {x:p.cx+p.r*Math.cos(a),y:p.cy+p.r*Math.sin(a),z:p.z1};
}
function _rcTangent(p,atEnd){
  if(p.type==='line'){
    var dx=p.end.x-p.start.x,dy=p.end.y-p.start.y,l=Math.hypot(dx,dy);
    return l>1e-12?{x:dx/l,y:dy/l}:{x:0,y:0};
  }
  if(p.type==='point') return atEnd?p.endTangent:p.startTangent;
  var a=p.a0+(atEnd?p.sweep:0),dir=p.sweep>=0?1:-1;
  return {x:-Math.sin(a)*dir,y:Math.cos(a)*dir};
}
function _rcPointOnPrimitive(pt,p,tol){
  tol=tol||1e-6;
  if(p.type==='point') return _rcDist2(pt,p.point)<=tol*tol;
  if(p.type==='line'){
    var dx=p.end.x-p.start.x,dy=p.end.y-p.start.y,l2=dx*dx+dy*dy;
    if(l2<1e-16) return _rcDist2(pt,p.start)<=tol*tol;
    var t=((pt.x-p.start.x)*dx+(pt.y-p.start.y)*dy)/l2;
    var q={x:p.start.x+dx*t,y:p.start.y+dy*t};
    return t>=-tol&&t<=1+tol&&_rcDist2(pt,q)<=tol*tol;
  }
  var rr=Math.hypot(pt.x-p.cx,pt.y-p.cy);
  if(Math.abs(rr-p.r)>tol) return false;
  var dir=p.sweep>=0?1:-1;
  var rel=_rcDirectedAngle(p.a0,Math.atan2(pt.y-p.cy,pt.x-p.cx),dir);
  return Math.abs(rel)<=Math.abs(p.sweep)+tol/Math.max(p.r,1e-9);
}
function _rcSupportIntersections(a,b){
  var out=[];
  if(a.type==='point'){
    if(_rcPointOnPrimitive(a.point,b,1e-6)) out.push(_rcPoint(a.point));
    return out;
  }
  if(b.type==='point') return _rcSupportIntersections(b,a);
  if(a.type==='line'&&b.type==='line'){
    var r={x:a.end.x-a.start.x,y:a.end.y-a.start.y};
    var s={x:b.end.x-b.start.x,y:b.end.y-b.start.y};
    var den=_rcCross(r,s);
    if(Math.abs(den)<1e-12) return out;
    var qmp={x:b.start.x-a.start.x,y:b.start.y-a.start.y};
    var t=_rcCross(qmp,s)/den;
    out.push({x:a.start.x+r.x*t,y:a.start.y+r.y*t,z:a.end.z});
    return out;
  }
  if(a.type==='arc'&&b.type==='line') return _rcSupportIntersections(b,a);
  if(a.type==='line'&&b.type==='arc'){
    var dx=a.end.x-a.start.x,dy=a.end.y-a.start.y;
    var fx=a.start.x-b.cx,fy=a.start.y-b.cy;
    var qa=dx*dx+dy*dy,qb=2*(fx*dx+fy*dy),qc=fx*fx+fy*fy-b.r*b.r;
    var disc=qb*qb-4*qa*qc;
    if(qa<1e-16||disc<-1e-9) return out;
    disc=Math.sqrt(Math.max(0,disc));
    var t1=(-qb-disc)/(2*qa),t2=(-qb+disc)/(2*qa);
    out.push({x:a.start.x+dx*t1,y:a.start.y+dy*t1,z:a.end.z});
    if(Math.abs(t2-t1)>1e-10) out.push({x:a.start.x+dx*t2,y:a.start.y+dy*t2,z:a.end.z});
    return out;
  }
  var dx=b.cx-a.cx,dy=b.cy-a.cy,d=Math.hypot(dx,dy);
  if(d<1e-10&&Math.abs(a.r-b.r)<1e-8) return out;
  if(d>a.r+b.r+1e-8||d<Math.abs(a.r-b.r)-1e-8||d<1e-12) return out;
  var x=(a.r*a.r-b.r*b.r+d*d)/(2*d);
  var h=Math.sqrt(Math.max(0,a.r*a.r-x*x));
  var ux=dx/d,uy=dy/d,px=a.cx+ux*x,py=a.cy+uy*x;
  out.push({x:px-uy*h,y:py+ux*h,z:a.z1});
  if(h>1e-10) out.push({x:px+uy*h,y:py-ux*h,z:a.z1});
  return out;
}
// Rounding arc of radius r between contour primitive a and the next one b.
// Its center lies on both elements offset by r toward the inside of the corner;
// the contact points follow from the center. Headings are added up instead of
// reduced to 0..2*PI, which excludes a circle that touches the elements only
// after a loop. Returns null when it does not fit, {tangential:true} when there
// is no corner, else the arc and the signed sweeps it cuts off the two arcs.
function _rndFit(a,b,r){
  var t1=_rcTangent(a,true), t2=_rcTangent(b,false), turn=Math.atan2(_rcCross(t1,t2),_rcDot(t1,t2));
  if(Math.hypot(t1.x,t1.y)<1e-9||Math.hypot(t2.x,t2.y)<1e-9||Math.abs(turn)<2e-4) return {tangential:true};
  if(!(r>0)) return null;
  // In a cusp (reversal) the curvature decides on which side the arc fits.
  var sides=Math.abs(turn)>Math.PI-1e-9?[1,-1]:[turn>0?1:-1], best=null;
  function offset(p,side){
    if(p.type==='line'){
      var t=_rcTangent(p,false);
      return {type:'line',start:{x:p.start.x-t.y*side*r,y:p.start.y+t.x*side*r,z:0},end:{x:p.end.x-t.y*side*r,y:p.end.y+t.x*side*r,z:0}};
    }
    var radius=p.r-side*(p.sweep>=0?1:-1)*r;
    return Math.abs(radius)<1e-9?null:{type:'arc',cx:p.cx,cy:p.cy,r:Math.abs(radius),signed:radius,z0:0,z1:0};
  }
  // Contact point on p, the length cut off at the corner end and, for an arc,
  // the angle of that piece. null = outside the element or nothing is left.
  function contact(p,off,c,atEnd){
    if(p.type==='line'){
      var t=_rcTangent(p,false), corner=atEnd?p.end:p.start, back=atEnd?-1:1;
      var cut=((c.x-corner.x)*t.x+(c.y-corner.y)*t.y)*back;
      if(cut<=0||cut>=Math.hypot(p.end.x-p.start.x,p.end.y-p.start.y)-1e-6) return null;
      return {x:corner.x+t.x*cut*back,y:corner.y+t.y*cut*back,cut:cut,angle:0,heading:Math.atan2(t.y,t.x)};
    }
    var dir=p.sweep>=0?1:-1, at=Math.atan2((c.y-p.cy)/off.signed,(c.x-p.cx)/off.signed);
    var angle=atEnd?_rcDirectedAngle(at,p.a0+p.sweep,dir):_rcDirectedAngle(p.a0,at,dir);
    if(Math.abs(angle)*p.r>=Math.abs(p.sweep)*p.r-1e-6) return null;
    return {x:p.cx+p.r*Math.cos(at),y:p.cy+p.r*Math.sin(at),cut:Math.abs(angle)*p.r,angle:angle,heading:at+dir*Math.PI/2};
  }
  for(var si=0;si<sides.length;si++){
    var side=sides[si], oa=offset(a,side), ob=offset(b,side);
    if(!oa||!ob) continue;
    var centers=_rcSupportIntersections(oa,ob);
    for(var ci=0;ci<centers.length;ci++){
      var c=centers[ci], from=contact(a,oa,c,true), to=contact(b,ob,c,false);
      if(!from||!to) continue;
      var sweep=side*Math.abs(turn)+from.angle+to.angle, cut=from.cut+to.cut;
      if(sweep*side<=1e-9||sweep*side>=2*Math.PI||(best&&best.cut<=cut)) continue;
      best={cx:c.x,cy:c.y,a0:from.heading-side*Math.PI/2,sweep:sweep,cut:cut,
        start:{x:from.x,y:from.y},end:{x:to.x,y:to.y},trimBefore:from.angle,trimAfter:to.angle};
    }
  }
  return best;
}
function _rcFiniteIntersections(a,b){
  var c=_rcSupportIntersections(a,b),out=[];
  for(var i=0;i<c.length;i++) if(_rcPointOnPrimitive(c[i],a,1e-5)&&_rcPointOnPrimitive(c[i],b,1e-5)) out.push(c[i]);
  return out;
}
function _rcSetEnd(p,pt){
  if(p.type==='line'){ p.end=_rcPoint(pt); return; }
  if(p.type==='point'){ p.point=_rcPoint(pt); return; }
  var dir=p.sweep>=0?1:-1;
  var oldSweep=p.sweep;
  var remainder=_rcDirectedAngle(p.a0,Math.atan2(pt.y-p.cy,pt.x-p.cx),dir);
  // Keep the programmed number of complete revolutions when a compensated
  // CP helix or full circle is joined to its neighbor. Directed-angle
  // normalization alone collapses 2π (and every additional turn) to zero.
  var turns=Math.max(0,Math.round((oldSweep-remainder)/(dir*2*Math.PI)));
  p.sweep=remainder+dir*2*Math.PI*turns;
  p.z1=pt.z;
}
function _rcSetStart(p,pt){
  if(p.type==='line'){ p.start=_rcPoint(pt); return; }
  if(p.type==='point'){ p.point=_rcPoint(pt); return; }
  var endAngle=p.a0+p.sweep,dir=p.sweep>=0?1:-1;
  var oldSweep=p.sweep;
  p.a0=Math.atan2(pt.y-p.cy,pt.x-p.cx);
  var remainder=_rcDirectedAngle(p.a0,endAngle,dir);
  var turns=Math.max(0,Math.round((oldSweep-remainder)/(dir*2*Math.PI)));
  p.sweep=remainder+dir*2*Math.PI*turns;
  p.z0=pt.z;
}
function _rcSetZ(p,atEnd,z){
  if(p.type==='line') (atEnd?p.end:p.start).z=z;
  else if(p.type==='arc') p[atEnd?'z1':'z0']=z;
}
function _rcOffsetGeom(g,sideSign,radius){
  if(!g) return null;
  if(g.type==='line'){
    var dx=g.to.x-g.from.x,dy=g.to.y-g.from.y,l=Math.hypot(dx,dy);
    if(l<1e-10) return {type:'vertical',geom:g};
    var nx=-dy/l*sideSign,ny=dx/l*sideSign;
    return {type:'line',kind:g.kind,srcLine:g.srcLine,geom:g,
      start:{x:g.from.x+nx*radius,y:g.from.y+ny*radius,z:g.from.z},
      end:{x:g.to.x+nx*radius,y:g.to.y+ny*radius,z:g.to.z}};
  }
  var dir=g.sweep>=0?1:-1;
  var corrected=g.r-sideSign*dir*radius;
  if(corrected < -1e-8) return {type:'invalid',geom:g,srcLine:g.srcLine};
  if(Math.abs(corrected)<=1e-8){
    var endAngle=g.a0+g.sweep;
    return {type:'point',kind:g.kind,srcLine:g.srcLine,geom:g,
      point:{x:g.cx,y:g.cy,z:g.to.z},
      startTangent:{x:-Math.sin(g.a0)*dir,y:Math.cos(g.a0)*dir},
      endTangent:{x:-Math.sin(endAngle)*dir,y:Math.cos(endAngle)*dir}};
  }
  return {type:'arc',kind:g.kind,srcLine:g.srcLine,geom:g,cx:g.cx,cy:g.cy,r:corrected,a0:g.a0,sweep:g.sweep,z0:g.from.z,z1:g.to.z};
}
function _rcCloneSegment(template,from,to,side,extra){
  var s={},k;
  for(k in template) if(Object.prototype.hasOwnProperty.call(template,k)) s[k]=template[k];
  s.from=_rcPoint(from); s.to=_rcPoint(to); s.rc=side; s.rcActivation=false;
  var dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  s.len=Math.sqrt(dx*dx+dy*dy+dz*dz);
  if(extra) for(k in extra) if(Object.prototype.hasOwnProperty.call(extra,k)) s[k]=extra[k];
  return s;
}
function _rcEmitPrimitive(out,p,template,side){
  var start=_rcPrimitiveStart(p),end=_rcPrimitiveEnd(p);
  if(p.type==='point') return;
  if(p.type==='line'){
    checkProgramSegmentCapacity(out.length+1,template.srcLine);
    if(_rcDist2(start,end)>1e-16||Math.abs(start.z-end.z)>1e-9) out.push(_rcCloneSegment(template,start,end,side,{rcGeom:p}));
    return;
  }
  var steps=Math.max(8,Math.ceil(Math.abs(p.sweep)/(Math.PI/64))),prev=start;
  checkProgramSegmentCapacity(out.length+steps,template.srcLine);
  for(var i=1;i<=steps;i++){
    var t=i/steps,a=p.a0+p.sweep*t;
    var q={x:p.cx+p.r*Math.cos(a),y:p.cy+p.r*Math.sin(a),z:p.z0+(p.z1-p.z0)*t};
    if(i===steps) q=end;
    out.push(_rcCloneSegment(template,prev,q,side,{rcGeom:p,srcLine:p.srcLine}));
    prev=q;
  }
}
function _rcEffectiveRadius(seg){
  var tool=getToolByNum(seg.toolNum);
  return tool ? tool.R+(tool.DR||0)+(seg.drPgm||0) : TOOL_R;
}
function _rcNominalPrimitive(g){
  if(!g) return null;
  if(g.type==='line') return {type:'line',start:_rcPoint(g.from),end:_rcPoint(g.to),geom:g};
  return {type:'arc',cx:g.cx,cy:g.cy,r:g.r,a0:g.a0,sweep:g.sweep,z0:g.from.z,z1:g.to.z,geom:g};
}
function _rcNominalPairIntersects(a,b){
  // A transition arc belongs to both nominal elements meeting at its corner.
  // Comparing only the generated arc to a later offset element can mistake a
  // deliberate retrace of the nominal contour for a compensation-created loop.
  var aGeoms=a.nominalGeoms||(a.geom?[a.geom]:[]);
  var bGeoms=b.nominalGeoms||(b.geom?[b.geom]:[]);
  for(var ai=0;ai<aGeoms.length;ai++) for(var bi=0;bi<bGeoms.length;bi++){
    var na=_rcNominalPrimitive(aGeoms[ai]),nb=_rcNominalPrimitive(bGeoms[bi]);
    if(na.type==='arc'&&nb.type==='arc'&&Math.hypot(na.cx-nb.cx,na.cy-nb.cy)<1e-8&&Math.abs(na.r-nb.r)<1e-8) return true;
    if(na.type==='line'&&nb.type==='line'){
      var ax=na.end.x-na.start.x,ay=na.end.y-na.start.y;
      var bx=nb.end.x-nb.start.x,by=nb.end.y-nb.start.y;
      var al=Math.hypot(ax,ay),bl=Math.hypot(bx,by);
      if(al>1e-9&&bl>1e-9&&Math.abs(ax*by-ay*bx)<1e-8*al*bl&&
         Math.abs(ax*(nb.start.y-na.start.y)-ay*(nb.start.x-na.start.x))<1e-6*al){
        var t0=((nb.start.x-na.start.x)*ax+(nb.start.y-na.start.y)*ay)/al;
        var t1=((nb.end.x-na.start.x)*ax+(nb.end.y-na.start.y)*ay)/al;
        if(Math.min(al,Math.max(t0,t1))-Math.max(0,Math.min(t0,t1))>1e-6) return true;
      }
    }
    if(_rcFiniteIntersections(na,nb).length>0) return true;
  }
  return false;
}
function _rcReport(parseProblems,line,msg,incomplete){
  // incomplete=true marks a diagnostic that only means "the RL/RR contour is
  // not finished yet" (no following contour element). The editor defers those
  // to simulation start so a contour that is still being typed does not nag
  // (see runValidation). Genuine geometry errors (tool radius too large, etc.)
  // leave incomplete falsy and keep showing live.
  pushParseProblem(parseProblems,{line:line!=null?line:0,sev:'err',msg:msg,rcDefer:!!incomplete});
  console.warn('Line '+((line||0)+1)+': '+msg);
}
function _rcHasLoop(pieces){
  // An inside arc whose radius equals the tool radius collapses to a single
  // point that joins its neighbours. It adds no path, so its neighbours are
  // adjacent and their shared point is not a loop.
  pieces=pieces.filter(function(p){ return p.type!=='point'; });
  for(var i=0;i<pieces.length;i++) for(var j=i+1;j<pieces.length;j++){
    if(j===i+1) continue;
    // The first and last elements are the approach/departure boundary of the
    // compensated contour. HEIDENHAIN permits these paths to meet or overlap;
    // they are not a compensation-created interior loop.
    if(i===0&&j>=pieces.length-2) continue;
    if(pieces[i].type==='arc'&&pieces[j].type==='arc'&&Math.hypot(pieces[i].cx-pieces[j].cx,pieces[i].cy-pieces[j].cy)<1e-8&&Math.abs(pieces[i].r-pieces[j].r)<1e-8){
      if(!_rcNominalPairIntersects(pieces[i],pieces[j])) return true;
      continue;
    }
    var hits=_rcFiniteIntersections(pieces[i],pieces[j]);
    if(hits.length&&!_rcNominalPairIntersects(pieces[i],pieces[j])) return true;
  }
  return false;
}

function _adLinePrimitive(from,to,kind,srcLine){
  return {type:'line',kind:kind,srcLine:srcLine,start:_rcPoint(from),end:_rcPoint(to)};
}

function _adArcPrimitive(cx,cy,r,a0,sweep,z0,z1,kind,srcLine){
  return {type:'arc',kind:kind,srcLine:srcLine,cx:cx,cy:cy,r:r,a0:a0,sweep:sweep,z0:z0,z1:z1};
}

function _adUnit(v){
  var length=Math.hypot(v.x,v.y);
  return length>1e-12?{x:v.x/length,y:v.y/length}:null;
}

function _adTangentCandidates(point,cx,cy,r){
  var vx=point.x-cx,vy=point.y-cy,d2=vx*vx+vy*vy;
  if(d2<r*r-1e-8) return [];
  if(d2<=r*r+1e-8) return [{x:point.x,y:point.y}];
  var base=r*r/d2,scale=r*Math.sqrt(Math.max(0,d2-r*r))/d2;
  return [
    {x:cx+base*vx-scale*vy,y:cy+base*vy+scale*vx},
    {x:cx+base*vx+scale*vy,y:cy+base*vy-scale*vx}
  ];
}

function _adSelectTangent(point,cx,cy,r,dir,approach){
  var candidates=_adTangentCandidates(point,cx,cy,r),best=null;
  for(var i=0;i<candidates.length;i++){
    var h=candidates[i],lineDir=approach?_adUnit({x:h.x-point.x,y:h.y-point.y}):
      _adUnit({x:point.x-h.x,y:point.y-h.y});
    var radial=_adUnit({x:h.x-cx,y:h.y-cy});
    if(!radial) continue;
    var circleDir={x:-radial.y*dir,y:radial.x*dir};
    var alignment=lineDir?_rcDot(lineDir,circleDir):1;
    if(alignment>1-1e-6){
      best={x:h.x,y:h.y,alignment:alignment};
      break;
    }
  }
  return best;
}

function _adLctCandidate(start,end,tangent,r,centerSign,approach,srcLine){
  var nl={x:-tangent.y,y:tangent.x};
  var external=approach?start:end;
  var contourPoint=approach?end:start;
  var cx=contourPoint.x+centerSign*nl.x*r,cy=contourPoint.y+centerSign*nl.y*r;
  var h=_adSelectTangent(external,cx,cy,r,centerSign,approach);
  if(!h) return null;
  var contourAngle=Math.atan2(contourPoint.y-cy,contourPoint.x-cx);
  var tangentAngle=Math.atan2(h.y-cy,h.x-cx);
  var sweep=approach?_rcDirectedAngle(tangentAngle,contourAngle,centerSign):
    _rcDirectedAngle(contourAngle,tangentAngle,centerSign);
  var hPoint={x:h.x,y:h.y,z:contourPoint.z};
  var arc=approach?
    _adArcPrimitive(cx,cy,r,tangentAngle,sweep,contourPoint.z,contourPoint.z,'APPR-LCT',srcLine):
    _adArcPrimitive(cx,cy,r,contourAngle,sweep,contourPoint.z,contourPoint.z,'DEP-LCT',srcLine);
  var line=approach?_adLinePrimitive(start,hPoint,'APPR-LCT-L',srcLine):
    _adLinePrimitive(hPoint,end,'DEP-LCT-L',srcLine);
  return {line:line,arc:arc,score:Math.hypot(line.end.x-line.start.x,line.end.y-line.start.y)+Math.abs(sweep)*r};
}

function _adApproachPlan(spec,start,end,tangent){
  var t=_adUnit(tangent);
  if(!t) return null;
  var nl={x:-t.y,y:t.x},sideSign=spec.side==='RR'?-1:1;
  var blockFeed=spec.feed,blockRapid=!!spec.rapid;
  var entryFeed=spec.form==='LCT'?blockFeed:spec.entryFeed;
  var entryRapid=spec.form==='LCT'?blockRapid:!!spec.entryRapid;
  var plan=[],h;
  if(spec.form==='LT'){
    h={x:end.x-t.x*spec.len,y:end.y-t.y*spec.len,z:start.z};
    plan.push({prim:_adLinePrimitive(start,h,'APPR-LT-ENTRY',spec.srcLine),feed:entryFeed,rapid:entryRapid});
    plan.push({prim:_adLinePrimitive(h,end,'APPR-LT',spec.srcLine),feed:blockFeed,rapid:blockRapid});
  } else if(spec.form==='LN'){
    h={x:end.x+sideSign*nl.x*spec.len,y:end.y+sideSign*nl.y*spec.len,z:start.z};
    plan.push({prim:_adLinePrimitive(start,h,'APPR-LN-ENTRY',spec.srcLine),feed:entryFeed,rapid:entryRapid});
    plan.push({prim:_adLinePrimitive(h,end,'APPR-LN',spec.srcLine),feed:blockFeed,rapid:blockRapid});
  } else if(spec.form==='CT'){
    var dir=sideSign*spec.radiusSign;
    var cx=end.x+dir*nl.x*spec.radius,cy=end.y+dir*nl.y*spec.radius;
    var endAngle=Math.atan2(end.y-cy,end.x-cx);
    var sweep=dir*spec.cca*Math.PI/180;
    var startAngle=endAngle-sweep;
    h={x:cx+spec.radius*Math.cos(startAngle),y:cy+spec.radius*Math.sin(startAngle),z:start.z};
    plan.push({prim:_adLinePrimitive(start,h,'APPR-CT-ENTRY',spec.srcLine),feed:entryFeed,rapid:entryRapid});
    plan.push({prim:_adArcPrimitive(cx,cy,spec.radius,startAngle,sweep,start.z,end.z,'APPR-CT',spec.srcLine),feed:blockFeed,rapid:blockRapid});
  } else if(spec.form==='LCT'){
    var signs=spec.side==='R0'?[1,-1]:[sideSign],best=null;
    for(var si=0;si<signs.length;si++){
      var candidate=_adLctCandidate(start,end,t,spec.radius,signs[si],true,spec.srcLine);
      if(candidate&&(!best||candidate.score<best.score)) best=candidate;
    }
    if(!best) return null;
    plan.push({prim:best.line,feed:blockFeed,rapid:blockRapid});
    plan.push({prim:best.arc,feed:blockFeed,rapid:blockRapid});
  } else return null;
  return plan;
}

function _adDeparturePlan(spec,start,tangent){
  var t=_adUnit(tangent);
  if(!t) return null;
  var nl={x:-t.y,y:t.x},sideSign=spec.side==='RR'?-1:1;
  var plan=[],end;
  if(spec.form==='LT'){
    end={x:start.x+t.x*spec.len,y:start.y+t.y*spec.len,z:start.z};
    plan.push({prim:_adLinePrimitive(start,end,'DEP-LT',spec.srcLine),feed:spec.feed,rapid:!!spec.rapid});
  } else if(spec.form==='LN'){
    end={x:start.x+sideSign*nl.x*spec.len,y:start.y+sideSign*nl.y*spec.len,z:start.z};
    plan.push({prim:_adLinePrimitive(start,end,'DEP-LN',spec.srcLine),feed:spec.feed,rapid:!!spec.rapid});
  } else if(spec.form==='CT'){
    var dir=sideSign*spec.radiusSign;
    var cx=start.x+dir*nl.x*spec.radius,cy=start.y+dir*nl.y*spec.radius;
    var a0=Math.atan2(start.y-cy,start.x-cx);
    var sweep=dir*spec.cca*Math.PI/180;
    plan.push({prim:_adArcPrimitive(cx,cy,spec.radius,a0,sweep,start.z,start.z,'DEP-CT',spec.srcLine),feed:spec.feed,rapid:!!spec.rapid});
  } else if(spec.form==='LCT'){
    var candidate=_adLctCandidate(start,spec.end,t,spec.radius,sideSign,false,spec.srcLine);
    if(!candidate) return null;
    plan.push({prim:candidate.arc,feed:spec.feed,rapid:!!spec.rapid});
    plan.push({prim:candidate.line,feed:spec.feed,rapid:!!spec.rapid});
  } else return null;
  return plan;
}

function _adEmitPlan(plan,template,side,extra){
  var out=[];
  for(var i=0;i<plan.length;i++){
    var item=plan[i],meta={},key;
    for(key in template) if(Object.prototype.hasOwnProperty.call(template,key)) meta[key]=template[key];
    if(item.feed!=null) meta.feed=item.feed;
    meta.rapid=!!item.rapid;
    var before=out.length;
    _rcEmitPrimitive(out,item.prim,meta,side);
    for(var j=before;j<out.length;j++){
      out[j].pathFunction=item.prim.kind;
      if(extra) for(key in extra) if(Object.prototype.hasOwnProperty.call(extra,key)) out[j][key]=extra[key];
    }
  }
  return out;
}

function _expandUncompensatedApproaches(sub,parseProblems){
  for(var i=0;i<sub.length;i++){
    var marker=sub[i];
    if(!marker.apprSpec||marker.apprSpec.side!=='R0') continue;
    var following=null;
    for(var j=i+1;j<sub.length;j++){
      if(sub[j].rcGeom){ following=sub[j]; break; }
      if(sub[j].depSpec||sub[j].apprSpec) break;
    }
    var primitive=following&&_rcNominalPrimitive(following.rcGeom);
    var tangent=primitive&&_rcTangent(primitive,false);
    var plan=tangent&&_adApproachPlan(marker.apprSpec,marker.from,marker.to,tangent);
    if(!plan){
      _rcReport(parseProblems,marker.srcLine,'APPR geometry cannot form a tangential transition to the following contour element.');
      sub.splice(i,1); i--; continue;
    }
    var expanded=_adEmitPlan(plan,marker,'',{rcActivation:false,apprSpec:null});
    checkProgramSegmentCapacity(sub.length-1+expanded.length,marker.srcLine);
    sub.splice.apply(sub,[i,1].concat(expanded));
    i+=expanded.length-1;
  }
}

function applyRadiusComp(sub,parseProblems,nominalSub){
  _expandUncompensatedApproaches(sub,parseProblems);
  var hasAnalytic=false;
  for(var ai=0;ai<sub.length;ai++) if((sub[ai].rc==='RL'||sub[ai].rc==='RR')&&sub[ai].rcGeom){ hasAnalytic=true; break; }
  if(hasAnalytic) applyRadiusCompAnalytic(sub,parseProblems,nominalSub);
  else _applyRadiusCompPolylineFallback(sub,parseProblems,nominalSub);
}

// ---------- Contour subprograms: Cycle 14 CONTOUR, 270 and 25 CONTOUR TRAIN ----------
// Cycles manual pp. 280-283 and 304-310. A label listed in CYCL DEF 14 is read as
// a contour description, not run as motion: the first block is the starting point
// with both axes and the radius compensation, then L, C, CC, CR, CT, LP, CP, RND
// and CHF in the working plane, without spindle axis, feed rates or M functions.
// Cycles 21 to 24 read their subcontours with the same function.
function slContourRow(text){
  return normalizeNcBlockWhitespace(String(text||'').toUpperCase().replace(/;.*$/,'')
    .replace(/^[ \t]*\d+[ \t]+(?=[A-Z])/,'').replace(/(\d),(?=\d)/g,'$1.').trim())
    .replace(/^FN\s*[0-4]\s*:\s*/,'');
}

// Source rows of LBL n: the body runs from start to end (the LBL 0 row).
function slContourLabelRange(lines,label){
  var want=parseInt(label,10);
  if(!(want>0)) return null;
  for(var i=0;i<lines.length;i++){
    var m=slContourRow(lines[i]).match(/^LBL\s*(\d+)$/);
    if(!m||parseInt(m[1],10)!==want) continue;
    // A label inside belongs to the subprogram when a jump or a repeat there names it.
    for(var j=i+1,inner=[],goals={},byQ=false;j<lines.length;j++){
      var u=slContourRow(lines[j]), n=u.match(/^LBL\s*(\d+)$/), to=u.match(/(?:^FN .*GOTO LBL|^CALL LBL(?=.*REP)) \+?(Q?\d+)/);
      if(n&&parseInt(n[1],10)>0) inner.push({label:parseInt(n[1],10),row:j});
      else if(to){ if(to[1].charAt(0)==='Q') byQ=true; else goals[parseInt(to[1],10)]=true; }
      if((n&&!(parseInt(n[1],10)>0))||/^END PGM\b/.test(u)) break;
    }
    for(var k=0;k<inner.length&&!byQ;k++) if(!goals[inner[k].label]) return {line:i,start:i+1,end:inner[k].row,open:true};
    return n&&j<lines.length?{line:i,start:i+1,end:j}:{line:i,start:i+1,end:j,open:true};
  }
  return null;
}

// The program flow of a contour subprogram: the source rows in the order in which
// they run. FN 9 to FN 12 and CALL LBL work as in the program run (expandLblLines),
// with the current values q. The result gives the next row, or -1 at the end.
function slContourFlow(lines,range,q,err){
  var labels={}, stack=[], left={}, pc=range.start, steps=0, lastJump=range.line, rows=[];
  function row(i){ return rows[i]!==undefined?rows[i]:(rows[i]=slContourRow(lines[i])); }
  for(var i=0;i<lines.length;i++){ var l=row(i).match(/^LBL\s*(\d+)$/); if(l&&labels[+l[1]]===undefined) labels[+l[1]]=i; }
  function whole(text,at){
    var m=String(text).match(/^\+?Q(\d+)$/), v=m?q[+m[1]]:parseFloat(text);
    if(v!==undefined&&isFinite(v)&&Math.abs(v-Math.round(v))<1e-6) return Math.round(v);
    err(at,v===undefined||!isFinite(v)?'Q'+m[1]+' has no value assigned'+controlQHint(+m[1]):'Q'+m[1]+' = '+qNumberText(v)+' must be a whole number');
    return null;
  }
  function find(text,at){
    var n=whole(text,at);
    if(n===null||(n>0&&labels[n]!==undefined)) return n===null?-1:labels[n];
    err(at,'Label number not allocated \u2014 LBL '+n+' missing');
    return -1;
  }
  function call(u,at){
    var m=u.match(CALL_LBL), to=m?find(m[1],at):-1;
    if(!m) err(at,'Faulty block \u2014 expected: CALL LBL 1 or CALL LBL 1 REP2');
    if(to<0) return;
    var reps=m[2]===undefined?1:whole(m[2],at);
    if(reps===null||(reps===0&&/Q/.test(m[2]))) return;
    if(reps<1||reps>65534){ err(at,'REP must be within 1..65534'); return; }
    var section=m[2]!==undefined&&to<at;
    for(var k=to+1;section&&k<at;k++) if(/^LBL\s*0+$/.test(row(k))) section=false;
    if(section){ // program section repeat
      if(left[at]===undefined) left[at]=reps;
      if(left[at]-->0) pc=to+1; else delete left[at];
    } else if(stack.length>=32) err(at,'Nested label calls exceed the simulator limit of 32 levels');
    else { stack.push({start:to+1,back:pc,reps:reps}); pc=to+1; }
  }
  return function(){
    while(pc<lines.length){
      if(range.open&&!stack.length&&pc>=range.end) return -1;
      if(++steps>EXPANDED_BLOCK_LIMIT){
        err(lastJump,'the subprogram executes more than '+EXPANDED_BLOCK_LIMIT+' blocks \u2014 endless loop? Check the condition of the FN 9 to FN 12 jump');
        return -1;
      }
      var at=pc++, u=row(at), jump;
      if(!u) continue;
      if(/^END PGM\b/.test(u)) return -1;
      if(/^LBL\s*0+$/.test(u)){
        if(!stack.length) return -1;
        var frame=stack[stack.length-1];
        if(--frame.reps>0) pc=frame.start; else { pc=frame.back; stack.pop(); }
      } else if(/^LBL\s*\d+$/.test(u)) continue;
      else if(/^CALL LBL\b/.test(u)) call(u,at);
      else if((jump=parseFnJump(u))){
        var verdict=jump.error?jump:evaluateFnJump(jump,q), goal;
        lastJump=at;
        if(verdict.error) err(at,verdict.error);
        else if(verdict.jump&&(goal=find(jump.label,at))>=0) pc=goal+1;
      } else return at;
    }
    return -1;
  };
}

// What a contour block may hold: the token checks of the program run (rejectUnknownTokens).
var SL_CONTOUR_TOKENS=(function(){
  var xy='I?[XY][+-]?\\d+(?:\\.\\d+)?', n='[+-]?\\d+(?:\\.\\d+)?', dr='DR[+-]', rc='RL|RR|R0', all={L:[xy,rc],LP:['I?P[RA]'+n,rc],
    C:[xy,dr,rc],CP:['I?PA'+n,dr,rc],CR:[xy,'R'+n,dr,rc],CT:[xy,rc],CC:[xy],RND:['R\\+?\\d+(?:\\.\\d+)?'],CHF:['\\+?\\d+(?:\\.\\d+)?']};
  for(var k in all) all[k]=new RegExp('^(?:'+all[k].join('|')+')$');
  return all;
})();
// The first fault of a contour block, or ''.
function slContourTokenFault(head,u){
  var tokens=u.replace(/\sF\s*(?:MAX|AUTO|\+?\d+(?:\.\d+)?)(?=\s|$)/,'').split(/\s+/).slice(1), seen={}, inM=false;
  for(var i=0;i<tokens.length;i++){
    var t=tokens[i];
    if(/^M\d+$/.test(t)){ inM=true; continue; }
    if(inM&&/^(?:MB|MAX|[A-Z]+[+-]?\d+(?:\.\d+)?)$/.test(t)&&!/^I?[XY]/.test(t)) continue; // M functions are ignored
    if(inM||!SL_CONTOUR_TOKENS[head].test(t)) return 'Unsupported token "'+t+'" in this block';
    var key=/^R[LR0]$/.test(t)?'the radius compensation':/^DR/.test(t)?'DR':t.replace(/^I/,'').replace(/[+-]?[\d.]+$/,'')||head;
    if(seen[key]) return key+' is programmed more than once in this block';
    seen[key]=true;
  }
  return (head==='C'||head==='CP'||head==='CR')&&!seen.DR?'Rotation direction DR missing':'';
}

// Source rows of the bodies of all labels that a CYCL DEF 14.1 row names. They
// describe a contour and are no program blocks: the program run skips them.
function slContourBodyLines(lines){
  var out={}, done={}, list=[], rows=lines.map(slContourRow), byQ=false;
  rows.forEach(function(u){ list=list.concat(slContourLabelList(u)||[]); });
  read(list);
  // CALL LBL Q30 in a contour: the labels that nothing else in the program calls.
  if(byQ){
    var called={}, own=[];
    rows.forEach(function(u,k){ var m=out[k]===undefined&&u.match(/^CALL LBL (\d+)/); if(m) called[+m[1]]=true; });
    rows.forEach(function(u,k){ var m=out[k]===undefined&&u.match(/^LBL (\d+)$/); if(m&&+m[1]>0&&!called[+m[1]]) own.push(+m[1]); });
    read(own.filter(function(label){ var r=slContourLabelRange(lines,label); return r&&!r.open; }));
  }
  function read(labels){
    for(var n=0;n<labels.length;n++){ // the list grows
      var label=labels[n];
      if(done[label]) continue;
      done[label]=true;
      var r=slContourLabelRange(lines,label), called;
      if(r) for(var k=r.start;k<r.end;k++){
        out[k]=label;
        // A subprogram that the contour calls is a part of it.
        if((called=rows[k].match(/^CALL LBL (\d+)/))) labels.push(+called[1]);
        if(/^CALL LBL \+?Q/.test(rows[k])) byQ=true;
      }
    }
  }
  return out;
}

// Labels of a CYCL DEF 14.1 row: "CONTOUR LABEL1 /2 /3", in German dialog language
// "KONTURLABEL1 /2 /3". null = faulty row.
function slContourLabelList(u){
  var m=String(u||'').match(/^CYCL DEF 14\.[1-9]\d*\s+(?:CONTOUR|KONTUR)\s*LABEL\s*(.*)$/);
  if(!m) return null;
  var items=m[1].replace(/~\s*$/,'').split('/'), out=[];
  for(var i=0;i<items.length;i++){
    var t=items[i].trim();
    if(!/^\d+$/.test(t)) return null;
    out.push(parseInt(t,10));
  }
  return out;
}

// A subcontour that runs on along its own beginning (L Y-34 ... L Y-36, usual in real
// programs) ends at its starting point. True when the last element was shortened.
function slTrimOverlap(els,start){
  var a=els[els.length-1], b=els[0], TOL=0.002, rest;
  if(a.type!==b.type) return false;
  if(a.type==='line'){
    var ax=a.to.x-a.from.x, ay=a.to.y-a.from.y, bx=b.to.x-b.from.x, by=b.to.y-b.from.y, la=Math.hypot(ax,ay), lb=Math.hypot(bx,by);
    var along=((start.x-a.from.x)*ax+(start.y-a.from.y)*ay)/la, beside=((start.x-a.from.x)*ay-(start.y-a.from.y)*ax)/la;
    rest=la-along;
    if(ax*bx+ay*by<=0||Math.abs(ax*by-ay*bx)>1e-4*la*lb||Math.abs(beside)>TOL||along<=TOL||rest<=0||rest>lb) return false;
  } else {
    var dir=a.sweep>0?1:-1;
    if(a.sweep*b.sweep<=0||Math.hypot(a.cx-b.cx,a.cy-b.cy)>TOL||Math.abs(a.r-b.r)>TOL) return false;
    var full=a===b?2*Math.PI:_rcDirectedAngle(a.a0,Math.atan2(start.y-a.cy,start.x-a.cx),dir);
    rest=Math.abs(a.sweep)-full;
    if(full*a.r<=TOL||rest<=0||rest>Math.abs(b.sweep)) return false;
    a.sweep=dir*full;
  }
  a.to={x:start.x,y:start.y,z:0};
  return true;
}

// True when two elements of the contour cross each other away from their ends.
function slCrossesItself(elements){
  var prims=elements.map(function(e){ return slPiece(_rcNominalPrimitive(e),e.srcLine); }), E=1e-3;
  function inner(p,pt){ return Math.hypot(pt.x-p.s.x,pt.y-p.s.y)>E&&Math.hypot(pt.x-p.e.x,pt.y-p.e.y)>E; }
  function slope(p,pt){
    return p.type==='line'?_rcTangent(p,false):{x:-(pt.y-p.cy)/p.r,y:(pt.x-p.cx)/p.r};
  }
  for(var i=0;i<prims.length;i++) for(var j=i+1;j<prims.length;j++){
    var p=prims[i], q=prims[j];
    if(p.x0>q.x1||q.x0>p.x1||p.y0>q.y1||q.y0>p.y1) continue;
    var hits=_rcFiniteIntersections(p,q);
    for(var k=0;k<hits.length;k++)
      if(inner(p,hits[k])&&inner(q,hits[k])&&Math.abs(_rcCross(slope(p,hits[k]),slope(q,hits[k])))>1e-3) return true;
  }
  return false;
}

// Reads the contour of LBL `label` with the Q values qVars. Returns the exact
// elements (lines and arcs, z = 0) with RND and CHF already inserted, the radius
// compensation of the first block, whether the contour is closed, its signed
// area (> 0 counterclockwise) and the problems at their source rows.
// pocket (optional) is the coordinate transformation at the start of a subcontour
// of the SL pocket: it is closed with a straight line if necessary, and Cycles 7, 8
// and 10 may stand before its first block (p. 280); out.transform is the last one.
function slContourFromLabels(lines,label,qVars,pocket){
  var out={label:String(label),transform:pocket||null,line:-1,elements:[],side:'',sideLine:-1,closed:false,start:null,area:0,problems:[],ok:false,missing:false};
  var prefix='Contour LBL '+label+': ';
  var reported={}; // a block in a loop fails on every pass
  function report(line,sev,msg){
    if(reported[line+'|'+msg]) return;
    reported[line+'|'+msg]=true; out.problems.push({line:line,sev:sev,msg:prefix+msg});
  }
  function err(line,msg){ report(line,'err',msg); }
  function warn(line,msg){ report(line,'warn',msg); }
  var range=slContourLabelRange(lines,label);
  if(!range){ out.missing=true; return out; }
  out.line=range.line;
  if(range.open) err(range.line,'LBL 0 missing at the end of the contour subprogram');
  var q={}, key;
  for(key in qVars) if(Object.prototype.hasOwnProperty.call(qVars,key)) q[key]=qVars[key];
  var pos=null, cc=null, els=[], mods=[], warnedFeed=false, warnedM=false, li, open=null;
  // Returns true for a row of Cycle 7, 8 or 10.
  function transformRow(u,line){
    var row=pocket?readTransformRow(u,open,out.transform):null, had=open;
    if(had&&had.last===0&&(!row||!row.open||row.open!==had)) err(had.line,'CYCL DEF '+had.cycle+'.0 has no sub-block \u2014 program '+had.example);
    open=row?row.open:null;
    if(!row) return false;
    if(open&&open!==had) open.line=line;
    if(pos){ if(!open||open!==had) err(line,'program coordinate transformations before the first block of the contour'); return true; }
    row.issues.forEach(function(i){ (i.sev==='err'?err:warn)(line,i.msg); });
    if(row.next) out.transform=row.next;
    return true;
  }
  var NUM='([+-]?\\d+(?:\\.\\d+)?)';
  function value(u,name){ var m=u.match(new RegExp('(?:^|\\s)'+name+NUM)); return m?parseFloat(m[1]):null; }
  function point(x,y){ return {x:x,y:y,z:0}; }
  function addLine(to,line,kind){
    if(Math.hypot(to.x-pos.x,to.y-pos.y)<1e-9) return; // no movement in the plane: no element
    els.push({type:'line',kind:kind||'L',srcLine:line,from:point(pos.x,pos.y),to:point(to.x,to.y)});
    mods.push(null); pos=point(to.x,to.y);
  }
  function addArc(to,cx,cy,r,a0,sweep,line,kind){
    if(!(Math.abs(sweep)*r>1e-9)) return;
    els.push({type:'arc',kind:kind,srcLine:line,from:point(pos.x,pos.y),to:point(to.x,to.y),cx:cx,cy:cy,r:r,a0:a0,sweep:sweep});
    mods.push(null); pos=point(to.x,to.y);
  }
  var nextRow=slContourFlow(lines,range,q,err);
  while((li=nextRow())>=0){
    var u=slContourRow(lines[li]);
    var assign=u.match(/^Q(\d+)\s*=\s*(.+)$/);
    if(assign){
      var qr=inspectQExpr(assign[2],q);
      q[parseInt(assign[1],10)]=qr.ok?qr.value:NaN;
      if(!qr.ok) err(li,'Q'+assign[1]+': '+qr.msg);
      continue;
    }
    if(Object.keys(q).length) u=resolveQLine(u,q);
    if(transformRow(u,li)) continue;
    var head=(u.match(/^(L|LP|CC|CT|CR|CP|C|RND|CHF)(?=\s|$)/)||[])[1];
    if(!head){ err(li,'"'+u.split(/\s+/)[0]+'" is not allowed in a contour subprogram, only L, C, CC, CR, CT, LP, CP, RND and CHF, Q calculations, CALL LBL and FN 9 to FN 12'+(pocket?', and CYCL DEF 7, 8 and 10 before the first block':'')+' (pp. 280-281)'); continue; }
    if(/(?:^|[^A-Z])Q\d/.test(u)||/NAN/.test(u)){ err(li,'a Q parameter of this block has no value'); continue; }
    if(head!=='CC'&&/\sF(?:MAX|AUTO|\+?\d)/.test(u)&&!warnedFeed){ warnedFeed=true; warn(li,'feed rates in a contour subprogram are ignored (p. 280)'); }
    if(/\sM\d+/.test(u)&&!warnedM){ warnedM=true; warn(li,'M functions in a contour subprogram are ignored (p. 280)'); }
    var axisZ=head!=='RND'&&head!=='CHF'&&/(?:^|\s)(?:I?Z|LIN_Z)[+-]?\d/.test(u);
    if(axisZ){ err(li,'the spindle axis Z must not be programmed in a contour subprogram (p. 280)'); continue; }
    var fault=slContourTokenFault(head,u);
    if(fault){ err(li,fault); continue; }
    if(head==='RND'||head==='CHF'){
      var size=head==='RND'?(u.match(/^RND\s+R\+?(\d+(?:\.\d+)?)/)||[])[1]:(u.match(/^CHF\s+\+?(\d+(?:\.\d+)?)/)||[])[1];
      size=size===undefined?NaN:parseFloat(size);
      if(!(size>0)){ err(li,head+' needs a size greater than 0'); continue; }
      if(!els.length||mods[mods.length-1]){ err(li,head+' must follow a contour element'); continue; }
      mods[mods.length-1]={type:head,r:size,line:li};
      continue;
    }
    if(head==='CC'){
      var cix=value(u,'IX'), ciy=value(u,'IY'), cx=value(u,'X'), cy=value(u,'Y');
      var base=pos||{x:null,y:null};
      var ncx=cix!==null?(base.x===null?null:base.x+cix):(cx!==null?cx:(cc?cc.x:base.x));
      var ncy=ciy!==null?(base.y===null?null:base.y+ciy):(cy!==null?cy:(cc?cc.y:base.y));
      if(cix===null&&ciy===null&&cx===null&&cy===null){ ncx=base.x; ncy=base.y; }
      if(ncx===null||ncy===null){ err(li,'CC needs both coordinates before the starting point'); continue; }
      cc={x:ncx,y:ncy};
      continue;
    }
    var comp=/(?:^|\s)RL(?=\s|$)/.test(u)?'RL':(/(?:^|\s)RR(?=\s|$)/.test(u)?'RR':(/(?:^|\s)R0(?=\s|$)/.test(u)?'R0':''));
    if(!pos){
      // The first block is the starting point: always both axes (p. 280).
      var fx=value(u,'X'), fy=value(u,'Y'), pr=value(u,'PR'), pa=value(u,'PA');
      if(head==='L'&&fx!==null&&fy!==null&&value(u,'IX')===null&&value(u,'IY')===null) pos=point(fx,fy);
      else if(head==='LP'&&cc&&pr!==null&&pa!==null&&pr>=0) pos=point(cc.x+pr*Math.cos(pa*Math.PI/180),cc.y+pr*Math.sin(pa*Math.PI/180));
      else { err(li,'the first block must be an L block with both coordinates X and Y (p. 280)'); break; }
      out.start=point(pos.x,pos.y); out.side=comp; out.sideLine=li;
      continue;
    }
    if((comp==='RL'||comp==='RR')&&(!out.side||out.side==='R0')&&!els.length){
      // Real programs put RL into the second block; the whole contour gets it.
      out.side=comp; out.sideLine=li;
      warn(li,comp+' belongs in the first block of the contour (p. 280), it is applied to the whole contour');
    }
    if(comp&&comp!==(out.side||'R0')&&!(comp==='R0'&&!out.side)){
      err(li,'program the radius compensation in the first block of the contour only'); continue;
    }
    if(head==='L'){
      var ix=value(u,'IX'), iy=value(u,'IY'), ax=value(u,'X'), ay=value(u,'Y');
      addLine(point(ix!==null?pos.x+ix:(ax!==null?ax:pos.x),iy!==null?pos.y+iy:(ay!==null?ay:pos.y)),li,'L');
    } else if(head==='LP'){
      if(!cc){ err(li,'LP needs a pole CC'); continue; }
      var lpa=value(u,'PA'), lipa=value(u,'IPA');
      var rad=lpRadius(u,Math.hypot(pos.x-cc.x,pos.y-cc.y));
      var ang=lpa!==null?lpa*Math.PI/180:Math.atan2(pos.y-cc.y,pos.x-cc.x)+(lipa!==null?lipa*Math.PI/180:0);
      if(rad<0){ err(li,'the polar radius PR must not be negative'); continue; }
      addLine(point(cc.x+rad*Math.cos(ang),cc.y+rad*Math.sin(ang)),li,'LP');
    } else if(head==='C'){
      if(!cc){ err(li,'C needs a circle center CC'); continue; }
      var end=cartesianArcEnd(u,pos), r0=Math.hypot(pos.x-cc.x,pos.y-cc.y);
      var ca=onCircle(r0,Math.hypot(end.x-cc.x,end.y-cc.y))?centerArc(pos,end,cc.x,cc.y,/DR-/.test(u)?-1:1):null;
      if(!ca||ca.open){ err(li,'the end point of C is not on the circle around CC'); continue; }
      addArc(end,ca.cx,ca.cy,ca.r,ca.a0,ca.sweep,li,'C');
    } else if(head==='CP'){
      if(!cc){ err(li,'CP needs a pole CC'); continue; }
      var dr=/DR-/.test(u)?-1:1, cpa=value(u,'PA'), cipa=value(u,'IPA'), cr0=Math.hypot(pos.x-cc.x,pos.y-cc.y);
      var a0=Math.atan2(pos.y-cc.y,pos.x-cc.x), sw;
      if(cipa!==null){
        sw=cipa*Math.PI/180;
        if(Math.abs(sw)<1e-12||sw*dr<0){ err(li,'for an incremental CP, IPA must not be 0 and must have the sign of DR'); continue; }
      } else if(cpa!==null) sw=directedArcSweep(a0,cpa*Math.PI/180,dr);
      else sw=dr*2*Math.PI;
      addArc(point(cc.x+cr0*Math.cos(a0+sw),cc.y+cr0*Math.sin(a0+sw)),cc.x,cc.y,cr0,a0,sw,li,'CP');
    } else if(head==='CR'){
      var crEnd=cartesianArcEnd(u,pos), rm=u.match(/(?:^|\s)R([+\-]?)(\d+(?:\.\d+)?)/), crd=/DR-/.test(u)?-1:1;
      var dx=crEnd.x-pos.x, dy=crEnd.y-pos.y, d2=dx*dx+dy*dy;
      if(!rm){ err(li,'CR needs the radius R'); continue; }
      var R=parseFloat(rm[2]), sign=rm[1]==='-'?-1:1;
      if(!(d2>0)||R*R<d2/4){ err(li,'the CR arc is impossible'); continue; }
      var d=Math.sqrt(d2), h=Math.sqrt(R*R-d2/4);
      var ccx=(pos.x+crEnd.x)/2-dy/d*h*crd*sign, ccy=(pos.y+crEnd.y)/2+dx/d*h*crd*sign;
      var cra0=Math.atan2(pos.y-ccy,pos.x-ccx);
      addArc(crEnd,ccx,ccy,R,cra0,directedArcSweep(cra0,Math.atan2(crEnd.y-ccy,crEnd.x-ccx),crd),li,'CR');
    } else if(head==='CT'){
      if(!els.length){ err(li,'CT needs a contour element before it to define the tangent'); continue; }
      var t=_rcTangent(_rcNominalPrimitive(els[els.length-1]),true), ctEnd=cartesianArcEnd(u,pos);
      var tdx=ctEnd.x-pos.x, tdy=ctEnd.y-pos.y, den=-t.y*tdx+t.x*tdy;
      if(Math.abs(den)<=1e-6){ addLine(point(ctEnd.x,ctEnd.y),li,'CT-L'); continue; }
      var t2=(tdx*tdx+tdy*tdy)/(2*den), tcx=pos.x-t.y*t2, tcy=pos.y+t.x*t2;
      var ta0=Math.atan2(pos.y-tcy,pos.x-tcx);
      addArc(ctEnd,tcx,tcy,Math.hypot(pos.x-tcx,pos.y-tcy),ta0,directedArcSweep(ta0,Math.atan2(ctEnd.y-tcy,ctEnd.x-tcx),den>0?1:-1),li,'CT');
    }
  }
  transformRow('',range.end);
  if(!out.problems.some(function(p){ return p.sev==='err'; })){
    if(!pos) err(range.line,'the subprogram describes no contour');
    else if(!els.length) err(range.line,'the contour has no element after its starting point');
  }
  if(out.problems.some(function(p){ return p.sev==='err'; })) return out;
  var gap=Math.hypot(pos.x-out.start.x,pos.y-out.start.y);
  if(pocket&&gap>=0.002&&slTrimOverlap(els,out.start)){ pos=els[els.length-1].to; gap=0; }
  if(pocket&&gap>=1e-6){
    if(gap<0.002) pos=els[els.length-1].to=point(out.start.x,out.start.y); // rounded coordinates
    else addLine(out.start,els[els.length-1].srcLine,'L');
  }
  out.closed=Math.hypot(pos.x-out.start.x,pos.y-out.start.y)<1e-6;
  // RND and CHF are corners between the element they follow and the next one;
  // in a closed contour the last corner is the one at the starting point.
  els.forEach(function(e){ e.dir0=e.type==='line'?{x:e.to.x-e.from.x,y:e.to.y-e.from.y}:e.sweep; });
  var result=[];
  for(var ei=0;ei<els.length;ei++){
    var a=els[ei], mod=mods[ei];
    result.push(a);
    if(!mod) continue;
    var ni=ei+1<els.length?ei+1:(out.closed?0:-1);
    if(ni<0){ err(mod.line,mod.type+' has no following contour element'); continue; }
    var b=els[ni];
    if(mod.type==='CHF'){
      if(a.type!=='line'||b.type!=='line'){ err(mod.line,'CHF is possible only between two straight lines, use RND next to an arc'); continue; }
      var la=Math.hypot(a.to.x-a.from.x,a.to.y-a.from.y), lb=Math.hypot(b.to.x-b.from.x,b.to.y-b.from.y);
      var ua={x:(a.to.x-a.from.x)/la,y:(a.to.y-a.from.y)/la}, ub={x:(b.to.x-b.from.x)/lb,y:(b.to.y-b.from.y)/lb};
      if(Math.abs(_rcCross(ua,ub))<1e-9&&_rcDot(ua,ub)>0) continue;
      if(!(mod.r<la-1e-6&&mod.r<lb-1e-6)){ err(mod.line,'CHF does not fit between the adjacent contour elements'); continue; }
      var c1=point(a.to.x-ua.x*mod.r,a.to.y-ua.y*mod.r), c2=point(b.from.x+ub.x*mod.r,b.from.y+ub.y*mod.r);
      a.to=c1; b.from=c2;
      result.push({type:'line',kind:'CHF',srcLine:mod.line,from:point(c1.x,c1.y),to:point(c2.x,c2.y)});
    } else {
      if(ni===ei+1&&b.kind==='CT'){ err(mod.line,'RND before CT is not possible, CT must directly follow the contour element it is tangent to'); continue; }
      var fit=_rndFit(_rcNominalPrimitive(a),_rcNominalPrimitive(b),mod.r);
      if(!fit){ err(mod.line,'RND does not fit between the adjacent contour elements'); continue; }
      if(fit.tangential) continue;
      var p1=point(fit.start.x,fit.start.y), p2=point(fit.end.x,fit.end.y);
      if(a.type==='arc') a.sweep-=fit.trimBefore;
      a.to=p1;
      if(b.type==='arc'){ b.a0+=fit.trimAfter; b.sweep-=fit.trimAfter; }
      b.from=p2;
      result.push({type:'arc',kind:'RND',srcLine:mod.line,from:point(p1.x,p1.y),to:point(p2.x,p2.y),cx:fit.cx,cy:fit.cy,r:mod.r,a0:fit.a0,sweep:fit.sweep});
    }
  }
  // Two corners must not use up one element between them.
  for(var ci=0;ci<els.length;ci++){
    var e=els[ci], gone=e.type==='line'?
      _rcDot({x:e.to.x-e.from.x,y:e.to.y-e.from.y},e.dir0)<=1e-12:!(e.sweep*e.dir0>1e-12);
    if(gone) err(mods[ci]?mods[ci].line:e.srcLine,'RND or CHF does not fit: the contour element between two corners is too short');
    delete e.dir0;
  }
  if(out.problems.some(function(p){ return p.sev==='err'; })) return out;
  out.elements=result;
  out.start=point(result[0].from.x,result[0].from.y);
  var area=0;
  result.forEach(function(g){
    if(g.type==='line'){ area+=g.from.x*g.to.y-g.to.x*g.from.y; return; }
    var n=Math.max(8,Math.ceil(Math.abs(g.sweep)/(Math.PI/90))), prev=g.from;
    for(var k=1;k<=n;k++){
      var at=g.a0+g.sweep*k/n, cur=k===n?g.to:{x:g.cx+g.r*Math.cos(at),y:g.cy+g.r*Math.sin(at)};
      area+=prev.x*cur.y-cur.x*prev.y; prev=cur;
    }
  });
  out.area=out.closed?area/2:0;
  out.ok=true;
  return out;
}

// Tool center path of a contour. Every element is offset exactly and joined like an
// RL/RR run (_rcJoin), in a closed contour also at the starting point. Then each
// part of the path where the tool would cut into the contour elsewhere is dropped:
// a tool too large for an inside radius, a short step or a narrow passage leaves
// material there instead of damaging the contour (p. 306). R0 or a radius of 0
// keeps the contour itself. Returns {chains:[{pieces, closed}], trimmed}: trimmed is
// null or the source row of the first element that the tool does not reach; no
// chain is left when the tool fits nowhere.
function contourToolPath(elements,side,radius,closed){
  var nominal=elements.map(_rcNominalPrimitive), n=elements.length, i, j;
  if((side!=='RL'&&side!=='RR')||!(radius>0)) return {chains:[{pieces:nominal,closed:closed}],trimmed:null};
  var sideSign=side==='RL'?1:-1, trimmed=null, raw=[];
  function miss(line){ if(trimmed===null) trimmed=line; }
  var prims=elements.map(function(e){
    var p=_rcOffsetGeom(e,sideSign,radius);
    if(p.type==='invalid'){ miss(e.srcLine); return null; }
    return p;
  }), after=[];
  for(i=0;i<(closed?n:n-1);i++){
    j=(i+1)%n;
    if(!prims[i]) continue;
    if(!prims[j]){
      // The next arc is too small for the tool: its neighbors meet directly. Without
      // an intersection the check below finds the parts that remain.
      for(var skip=1;skip<n&&!prims[j]&&(closed||i+skip+1<n);skip++) j=(i+skip+1)%n;
      if(prims[j]&&i!==j&&sideSign*_rcCross(_rcTangent(prims[i],true),_rcTangent(prims[j],false))>0)
        _rcJoin(prims[i],prims[j],elements[i].to,sideSign,radius,elements[j].srcLine,null,false);
      continue;
    }
    var corner=elements[i].to, t1=_rcTangent(prims[i],true), t2=_rcTangent(prims[j],false);
    if(Math.abs(_rcCross(t1,t2))<1e-9&&_rcDot(t1,t2)<0){ // reversal: around the end point
      var turn=_rcPrimitiveEnd(prims[i]);
      after[i]={type:'arc',srcLine:elements[j].srcLine,cx:corner.x,cy:corner.y,r:radius,
        a0:Math.atan2(turn.y-corner.y,turn.x-corner.x),sweep:-sideSign*Math.PI,z0:0,z1:0};
      continue;
    }
    // One full circle: both ends belong to the same element.
    if(i===j) continue;
    var joined=_rcJoin(prims[i],prims[j],corner,sideSign,radius,elements[j].srcLine,[elements[i],elements[j]],false);
    if(joined.error) miss(elements[j].srcLine);
    else after[i]=joined.transition||null;
  }
  for(i=0;i<n;i++){
    if(prims[i]&&prims[i].type!=='point') raw.push(prims[i]);
    if(after[i]) raw.push(after[i]);
  }
  // The tool may stand where its distance to the whole contour is at least the
  // radius. That can change only where the path crosses a curve at this distance:
  // the offsets of an element on both sides and the circles around its ends.
  var EPS=2e-4, limits=[]; // C may end 0.0001 mm beside its circle
  elements.forEach(function(e){
    [1,-1].forEach(function(s){ var p=_rcOffsetGeom(e,s,radius); if(p.type==='line'||p.type==='arc') limits.push(p); });
    [e.from,e.to].forEach(function(v){ limits.push({type:'arc',cx:v.x,cy:v.y,r:radius,a0:0,sweep:2*Math.PI,z0:0,z1:0}); });
    if(e.type==='arc'&&radius>e.r) limits.push({type:'arc',cx:e.cx,cy:e.cy,r:radius-e.r,a0:0,sweep:2*Math.PI,z0:0,z1:0});
  });
  // The element that was too near for the last point is usually too near again.
  var boxes=limits.map(function(q){ return slPiece(q); }), near=0;
  function free(pt){
    for(var k=0;k<n;k++){
      var at=(near+(k%2?(k+1)/2:n-k/2))%n;
      if(cpDistance(pt,nominal[at])<radius-EPS){ near=at; return false; }
    }
    return true;
  }
  var kept=[];
  raw.forEach(function(p){
    var ts=[0,1], len=cpLength(p);
    if(!(len>1e-9)) return;
    var box=slPiece(p), M=1e-3;
    limits.forEach(function(q,qi){
      var b=boxes[qi];
      if(b.x0>box.x1+M||b.x1<box.x0-M||b.y0>box.y1+M||b.y1<box.y0-M) return;
      _rcFiniteIntersections(p,q).forEach(function(pt){
        var t=p.type==='line'?((pt.x-p.start.x)*(p.end.x-p.start.x)+(pt.y-p.start.y)*(p.end.y-p.start.y))/(len*len)
          :_rcDirectedAngle(p.a0,Math.atan2(pt.y-p.cy,pt.x-p.cx),p.sweep>=0?1:-1)/p.sweep;
        if(t>0&&t<1) ts.push(t);
      });
    });
    ts.sort(function(x,y){ return x-y; });
    var from=null, last=0, ok, whole=true, parts=[];
    for(var k=1;k<ts.length;k++){
      if((ts[k]-last)*len<1e-6&&k<ts.length-1) continue;
      ok=free(cpPoint(p,(last+ts[k])/2));
      if(ok&&from===null) from=last;
      if(!ok){ whole=false; if(from!==null) parts.push([from,last]); from=null; }
      last=ts[k];
    }
    if(from!==null) parts.push([from,1]);
    if(whole){ kept.push(p); return; }
    miss(p.srcLine);
    parts.forEach(function(r){ if((r[1]-r[0])*len>1e-6) kept.push(cpPart(p,r[0],r[1])); });
  });
  if(trimmed===null) return {chains:kept.length?[{pieces:kept,closed:closed}]:[],trimmed:null};
  // Connect the remaining parts in the order of the contour. A part behind a narrow
  // passage is a path of its own.
  var used=kept.map(function(){ return false; }), chains=[];
  function touches(p,q){ return Math.sqrt(_rcDist2(p,q))<0.01; } // EPS opens almost tangential corners by some um
  for(i=0;i<kept.length;i++) if(!used[i]){
    var chain=[kept[i]], at=i; used[i]=true;
    for(var next=0;next>=0;){
      next=-1;
      var end=_rcPrimitiveEnd(kept[at]);
      for(var step=1;step<kept.length&&next<0;step++){
        j=(at+step)%kept.length;
        if(!used[j]&&(closed||j>at)&&touches(end,_rcPrimitiveStart(kept[j]))) next=j;
      }
      if(next>=0){ used[next]=true; chain.push(kept[next]); at=next; }
    }
    chains.push({pieces:chain,closed:closed&&touches(_rcPrimitiveEnd(chain[chain.length-1]),_rcPrimitiveStart(chain[0]))});
  }
  return {chains:chains,trimmed:trimmed};
}

// Pieces of a tool path: lines {start,end} and arcs {cx,cy,r,a0,sweep}.
function cpLength(p){ return p.type==='line'?Math.hypot(p.end.x-p.start.x,p.end.y-p.start.y):Math.abs(p.sweep)*p.r; }
function cpPoint(p,t){
  if(p.type==='line') return {x:p.start.x+(p.end.x-p.start.x)*t,y:p.start.y+(p.end.y-p.start.y)*t,z:0};
  var a=p.a0+p.sweep*t;
  return {x:p.cx+p.r*Math.cos(a),y:p.cy+p.r*Math.sin(a),z:0};
}
function cpPart(p,t0,t1){
  if(p.type==='line') return {type:'line',start:cpPoint(p,t0),end:cpPoint(p,t1)};
  return {type:'arc',cx:p.cx,cy:p.cy,r:p.r,a0:p.a0+p.sweep*t0,sweep:p.sweep*(t1-t0),z0:0,z1:0};
}
function cpReverse(p){
  if(p.type==='line') return {type:'line',start:_rcPoint(p.end),end:_rcPoint(p.start)};
  return {type:'arc',cx:p.cx,cy:p.cy,r:p.r,a0:p.a0+p.sweep,sweep:-p.sweep,z0:0,z1:0};
}
function cpPathLength(pieces){ var s=0; for(var i=0;i<pieces.length;i++) s+=cpLength(pieces[i]); return s; }
function cpPathReverse(pieces){ return pieces.slice().reverse().map(cpReverse); }
// The part of a path from arc length s0 to s1 (0 <= s0 < s1 <= length).
function cpPathPart(pieces,s0,s1){
  var out=[], base=0;
  for(var i=0;i<pieces.length;i++){
    var l=cpLength(pieces[i]), a=Math.max(s0,base), b=Math.min(s1,base+l);
    if(l>0&&b-a>1e-9) out.push(cpPart(pieces[i],(a-base)/l,(b-base)/l));
    base+=l;
  }
  return out;
}
function cpDistance(pt,p){
  if(p.type==='line'){
    var dx=p.end.x-p.start.x, dy=p.end.y-p.start.y, l2=dx*dx+dy*dy;
    var t=l2>0?Math.max(0,Math.min(1,((pt.x-p.start.x)*dx+(pt.y-p.start.y)*dy)/l2)):0;
    return Math.hypot(pt.x-p.start.x-dx*t,pt.y-p.start.y-dy*t);
  }
  var dir=p.sweep>=0?1:-1, rel=_rcDirectedAngle(p.a0,Math.atan2(pt.y-p.cy,pt.x-p.cx),dir);
  if(Math.abs(rel)<=Math.abs(p.sweep)) return Math.abs(Math.hypot(pt.x-p.cx,pt.y-p.cy)-p.r);
  var e=cpPoint(p,1);
  return Math.min(Math.hypot(pt.x-p.cx-p.r*Math.cos(p.a0),pt.y-p.cy-p.r*Math.sin(p.a0)),Math.hypot(pt.x-e.x,pt.y-e.y));
}

// Residual material of Cycles 25 and 22 with Q18 (pp. 295, 309): where the disk of the
// current tool (radius rf) on its path `fine` reaches a point that the coarse roughing
// tool did not reach by more than `accept` (Q446). left(q, limit) is the distance of a
// point from the cleared area, negative inside; above `limit` it need not be exact.
// Areas closer than `connect` (Q447) are joined, each one is extended by `extend`
// (Q448) along the path. Returns [s0, s1] arc lengths of `fine`; in a closed path
// s1 may pass the end and continues from the start.
function contourResidualAreas(fine,left,rf,accept,connect,extend,closed){
  var L=cpPathLength(fine);
  if(!(L>0)) return [];
  var n=Math.min(100000,Math.ceil(L/Math.max(0.02,Math.min(0.25,rf/4)))), step=L/n, dirs=24, flags=[];
  for(var i=0,idx=0,base=0;i<n;i++){
    var s=(i+0.5)*step;
    while(idx<fine.length-1&&s>base+cpLength(fine[idx])){ base+=cpLength(fine[idx]); idx++; }
    var pl=cpLength(fine[idx]), p=cpPoint(fine[idx],pl>0?Math.min(1,(s-base)/pl):0), found=false;
    if(left(p,accept)>accept-rf) // else the whole disk is in the cleared area
      for(var d=0;d<dirs&&!found;d++){ var a=2*Math.PI*d/dirs; found=left({x:p.x+rf*Math.cos(a),y:p.y+rf*Math.sin(a)},accept)>accept; }
    flags.push(found);
  }
  var runs=[];
  for(i=0;i<n;i++) if(flags[i]){
    var j=i; while(j+1<n&&flags[j+1]) j++;
    runs.push([i*step,(j+1)*step]); i=j;
  }
  if(!runs.length) return [];
  function join(list){
    var out=[list[0]];
    for(var k=1;k<list.length;k++){
      var last=out[out.length-1];
      if(list[k][0]-last[1]<=connect+1e-9) last[1]=Math.max(last[1],list[k][1]); else out.push(list[k]);
    }
    return out;
  }
  runs=join(runs);
  if(closed&&runs.length>1&&runs[0][0]+L-runs[runs.length-1][1]<=connect+1e-9){
    runs[runs.length-1][1]=runs[0][1]+L; runs.shift();
  }
  runs.forEach(function(r){
    r[0]-=extend; r[1]+=extend;
    if(!closed){ r[0]=Math.max(0,r[0]); r[1]=Math.min(L,r[1]); }
    else if(r[0]<0){ r[0]+=L; r[1]+=L; }
  });
  runs.sort(function(x,y){ return x[0]-y[0]; });
  runs=join(runs);
  if(closed){
    if(runs.length>1&&runs[runs.length-1][1]-L>=runs[0][0]-1e-9){
      runs[runs.length-1][1]=Math.max(runs[runs.length-1][1],runs[0][1]+L); runs.shift();
    }
    for(i=0;i<runs.length;i++) if(runs[i][1]-runs[i][0]>=L-1e-9) return [[0,L]];
  }
  return runs;
}

// Writes the moves of a contour cycle into res.moves, from the tool position
// ctx.start; res.end is the position reached. The paths are pieces like those of
// cpPoint; an arc runs in chords of cycleArcSegments, the height evenly along the path.
function planMoves(res,ctx){
  res.end={x:ctx.start.x,y:ctx.start.y,z:ctx.start.z};
  function emit(x,y,z,feed,rapid,vertical){
    var cur=res.end;
    if(Math.abs(x-cur.x)<1e-9&&Math.abs(y-cur.y)<1e-9&&Math.abs(z-cur.z)<1e-9) return;
    var fast=!!rapid||!(feed<CYCLE_RAPID_FEED);
    res.moves.push({x:x,y:y,z:z,feed:fast?9999:feed,rapid:fast,vertical:!!vertical});
    res.end={x:x,y:y,z:z};
    if(res.moves.length>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(ctx.line);
  }
  function follow(pieces,z,feed){
    var from=res.end.z, total=Math.abs(z-from)>1e-9?cpPathLength(pieces):0, done=0;
    pieces.forEach(function(p){
      var steps=p.type==='line'?1:Math.max(2,Math.ceil(cycleArcSegments(p.r)*Math.abs(p.sweep)/(2*Math.PI))), len=total?cpLength(p):0;
      for(var s=1;s<=steps;s++){
        var q=cpPoint(p,s/steps);
        emit(q.x,q.y,total?from+(z-from)*Math.min(1,(done+len*s/steps)/total):z,feed,false,false);
      }
      done+=len;
    });
  }
  return {emit:emit,follow:follow};
}

// Cycle 25 CONTOUR TRAIN (pp. 306-310) with the data of Cycle 270 (pp. 304-305).
// ctx: contour (slContourFromLabels), start (tool position), effR (R + DR),
// spindleDir, mirrored, toolCallFeed, getTool, line. The moves are in programmed
// coordinates. The manual describes no cycle run for 25; the order of the moves
// follows the run of Cycle 276 (p. 317), see the M13 handoff for the details.
function contourTrainPlan(cy,ctx){
  var res={moves:[],warnings:[],error:null,errorLine:null,end:null};
  var EPS=1e-6, c=ctx.contour, train=cy.train||null;
  function mm(v){ return String(Math.round(v*1000)/1000)+' mm'; }
  function fail(msg,line){ res.error=msg; res.errorLine=line===undefined?null:line; return res; }
  var move=planMoves(res,ctx), emit=move.emit, follow=move.follow;
  if(cy.Q1>0) return fail('Q1 milling depth must be negative (below surface); got +'+cy.Q1);
  if(cy.Q1===0) return res; // p. 307: DEPTH = 0, the cycle is not run
  var side=c.side==='RL'||c.side==='RR'?c.side:'R0';
  if(train){
    if(side!=='R0') return fail('with Cycle 270 the contour subprogram must not contain RL or RR, Q391 sets the radius compensation (p. 304)',c.sideLine);
    side=['R0','RL','RR'][train.Q391]||'R0';
  }
  var allowance=cy.Q3, radius=0;
  if(side!=='R0'){
    radius=ctx.effR+allowance;
    // A negative radius puts the tool center on the other side of the contour (official programs 3120, 3250).
    if(allowance<0&&radius<-EPS) res.warnings.push('the tool radius plus the allowance for side Q3 is negative, the tool center runs on the other side of the contour');
    else if(!(radius>0)&&!(allowance<0)) return fail('the tool radius plus the allowance for side Q3 is '+mm(radius)+', it must be greater than 0');
  } else if(allowance) res.warnings.push('without radius compensation the allowance for side Q3 has no effect');
  function toolPath(r){ return contourToolPath(c.elements,r<0?mirroredSide(side):side,Math.abs(r),c.closed); }
  var path=toolPath(radius);
  if(!path.chains.length) return fail('tool radius too large: the tool (radius plus Q3 = '+mm(radius)+') does not fit anywhere on the contour');
  if(side!=='R0'&&slCrossesItself(c.elements))
    res.warnings.push({line:c.line,msg:'the contour crosses itself; the parts of the tool path that would damage the contour are left out, check the result'});
  else if(path.trimmed!==null) res.warnings.push({line:path.trimmed,msg:'the tool (radius plus Q3 = '+mm(radius)+') is too large for a part of the contour, material remains there; rework it with a smaller tool (p. 306)'});

  // Q18: only what the coarse roughing tool could not reach.
  var areas=path.chains.map(function(chain){ return {pieces:chain.pieces,whole:true}; }), q18=cy.Q18!==undefined?cy.Q18:0;
  if(q18>0){
    var coarseTool=ctx.getTool?ctx.getTool(q18):null;
    if(!coarseTool) return fail('the coarse roughing tool Q18 = '+q18+' is not in the tool table');
    var rc=(coarseTool.R||0)+(coarseTool.DR||0);
    if(side==='R0'){ res.warnings.push('without radius compensation a coarse roughing tool Q18 leaves no residual material, nothing is machined'); return res; }
    if(!(rc>ctx.effR+EPS)){ res.warnings.push('the coarse roughing tool T'+q18+' is not larger than the current tool, nothing is machined'); return res; }
    var coarse=toolPath(rc+allowance);
    var coarsePieces=[], found=[]; // empty when the coarse tool fits nowhere: the whole contour is left
    coarse.chains.forEach(function(chain){ coarsePieces=coarsePieces.concat(chain.pieces); });
    var left=function(q,limit){
      for(var c=0,best=Infinity;c<coarsePieces.length&&best>rc+limit;c++) best=Math.min(best,cpDistance(q,coarsePieces[c]));
      return best-rc;
    };
    path.chains.forEach(function(chain){
      var pieces=chain.pieces, L=cpPathLength(pieces);
      contourResidualAreas(pieces,left,ctx.effR,cy.Q446!==undefined?cy.Q446:0.01,cy.Q447!==undefined?cy.Q447:10,
        cy.Q448!==undefined?cy.Q448:2,chain.closed).forEach(function(span){
        found.push({whole:span[1]-span[0]>=L-1e-9,
          pieces:span[1]>L+1e-9?cpPathPart(pieces,span[0],L).concat(cpPathPart(pieces,0,span[1]-L)):cpPathPart(pieces,span[0],span[1])});
      });
    });
    if(!found.length){ res.warnings.push('the coarse roughing tool T'+q18+' left no residual material thicker than Q446, nothing is machined'); return res; }
    areas=found;
  }

  // Climb milling with M3 has the tool left of its direction of travel; Q15 keeps
  // the milling type, also when the contour is mirrored (p. 306), so the tool
  // runs the contour backwards on the same side when needed.
  var phys=ctx.mirrored?mirroredSide(side):side, spin=ctx.spindleDir===-1?-1:1;
  var natural=phys==='RL'?spin===1:(phys==='RR'?spin===-1:null);
  var reverse=natural!==null&&cy.Q15!==0&&(cy.Q15===1)!==natural;
  if(reverse)
    areas=areas.reverse().map(function(area){ return {pieces:cpPathReverse(area.pieces),whole:area.whole}; });

  var total=-cy.Q1, stepZ=Math.abs(cy.Q10), levels=[];
  if(!(stepZ>0)||stepZ>total) stepZ=total;
  for(var done=0;done<total-EPS;){
    done=Math.min(total,done+stepZ); levels.push(cy.Q5-done);
    if(levels.length*areas.length>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(ctx.line);
  }
  function rate(v){ return v==='FAUTO'?ctx.toolCallFeed:v; }
  var plungeF=rate(cy.Q11), millF=rate(cy.Q12), clear=cy.Q7;
  // Approach and departure of Cycle 270 (Q390 1 to 3) as APPR/DEP CT, LT, LN;
  // the tool is on the side of the compensation relative to its travel.
  var form=train&&train.Q390>=1&&train.Q390<=3?['','CT','LT','LN'][train.Q390]:'';
  function spec(reversed){
    return {form:form,side:reversed?mirroredSide(side):side,radius:train.Q392,radiusSign:1,cca:train.Q393,len:train.Q394,
      feed:millF,rapid:false,entryFeed:millF,entryRapid:false,srcLine:ctx.line};
  }
  function approach(pieces,reversed){
    var start=_rcPrimitiveStart(pieces[0]);
    if(!form) return {entry:start,prims:[]};
    var plan=_adApproachPlan(spec(reversed),start,start,_rcTangent(pieces[0],false));
    if(!plan) return {entry:start,prims:[]};
    return {entry:_rcPrimitiveEnd(plan[0].prim),prims:plan.slice(1).map(function(item){ return item.prim; })};
  }
  function departure(pieces,reversed){
    if(!form) return [];
    var last=pieces[pieces.length-1], plan=_adDeparturePlan(spec(reversed),_rcPrimitiveEnd(last),_rcTangent(last,true));
    return plan?plan.map(function(item){ return item.prim; }):[];
  }
  // A reversed path has the tool on the other side of its travel (Cycle 270 approach).
  var baseReversed=reverse;
  areas.forEach(function(area){
    for(var k=0;k<levels.length;k++){
      var flip=cy.Q15===0&&k%2===1, pieces=flip?cpPathReverse(area.pieces):area.pieces, reversed=baseReversed!==flip;
      var fresh=k===0||cy.Q15!==0, lastLevel=k===levels.length-1, z=levels[k];
      if(fresh){
        var a=area.whole?approach(pieces,reversed):{entry:_rcPrimitiveStart(pieces[0]),prims:[]};
        var prevZ=k===0?cy.Q5:levels[k-1], at=a.entry;
        if(res.end.z<clear-EPS) emit(res.end.x,res.end.y,clear,9999,true,true);
        emit(at.x,at.y,res.end.z,9999,true,false);
        if(res.end.z>prevZ+2+EPS) emit(at.x,at.y,prevZ+2,9999,true,true); // 2 mm above the last level: interpretation
        emit(at.x,at.y,z,plungeF,false,false);
        follow(a.prims,z,millF);
      } else emit(res.end.x,res.end.y,z,plungeF,false,false); // Q15=0: plunge at the end and go back
      follow(pieces,z,millF);
      if(cy.Q15!==0||lastLevel){
        if(area.whole) follow(departure(pieces,reversed),z,millF);
        emit(res.end.x,res.end.y,clear,9999,true,true);
      }
    }
  });
  return res;
}

// One call of Cycle 25 for the validator and the simulation, with the same
// messages at the same rows. contourDef: {labels, line, labelLine} of Cycle 14,
// train: Cycle 270 or null. ctx as for contourTrainPlan. Returns {problems, plan}
// where plan is null when nothing can be machined.
function contourTrainRun(lines,cy,train,contourDef,qVars,ctx){
  var out={problems:[],plan:null}, name='CYCL 25: ', key;
  function add(line,sev,msg){ out.problems.push({line:line,sev:sev,msg:msg}); }
  if(!contourDef||!contourDef.labels.length){
    add(ctx.line,'err',name+'no contour \u2014 program CYCL DEF 14 with the label of the contour subprogram before the cycle call');
    return out;
  }
  var label=contourDef.labels[0], labelLine=contourDef.labelLine!==undefined?contourDef.labelLine:contourDef.line;
  if(contourDef.labels.length>1)
    add(labelLine,'warn',name+'only the first label of CYCL DEF 14 (LBL '+label+') is machined, the other labels are ignored (p. 307)');
  var c=slContourFromLabels(lines,label,qVars);
  if(c.missing){ add(labelLine,'err','Label number not allocated \u2014 LBL '+label+' missing'); return out; }
  out.problems=out.problems.concat(c.problems);
  if(!c.ok) return out;
  var cyc={}, opts={contour:c};
  for(key in cy) if(Object.prototype.hasOwnProperty.call(cy,key)) cyc[key]=cy[key];
  for(key in ctx) if(Object.prototype.hasOwnProperty.call(ctx,key)) opts[key]=ctx[key];
  cyc.train=train||null;
  var plan=contourTrainPlan(cyc,opts);
  plan.warnings.forEach(function(w){ if(w.msg) add(w.line,'warn',name+w.msg); else add(ctx.line,'warn',name+w); });
  if(plan.error){ add(plan.errorLine!==null?plan.errorLine:ctx.line,'err',name+plan.error+' \u2014 no cutting path generated'); return out; }
  out.plan=plan;
  return out;
}

// ---------- SL contour pocket: Cycles 20 CONTOUR DATA, 21 PILOT DRILLING, 22 ROUGH-OUT,
// 23 FLOOR FINISHING, 24 SIDE FINISHING ----------
// Cycles manual pp. 280-303. The subcontours of Cycle 14 are combined to one area
// (slCombine). Its boundary stays exact: lines and arcs with the area on their left.
// The tool center runs on curves at a constant distance from the boundary (slOffset),
// again exact lines and arcs, so nothing is approximated before the path is played.
var SL_TOL=2e-4; // two times the input resolution: contours nearer than this touch

// Path piece (line or arc) with its end points s and e, length and bounding box.
function slPiece(p,line){
  var out={type:p.type,srcLine:line===undefined?p.srcLine:line};
  if(p.type==='line'){ out.start={x:p.start.x,y:p.start.y,z:0}; out.end={x:p.end.x,y:p.end.y,z:0}; }
  else { out.cx=p.cx; out.cy=p.cy; out.r=p.r; out.a0=p.a0; out.sweep=p.sweep; out.z0=out.z1=0; }
  out.s=cpPoint(out,0); out.e=cpPoint(out,1); out.len=cpLength(out);
  out.x0=Math.min(out.s.x,out.e.x); out.x1=Math.max(out.s.x,out.e.x);
  out.y0=Math.min(out.s.y,out.e.y); out.y1=Math.max(out.s.y,out.e.y);
  if(p.type==='arc'){
    var a=Math.min(p.a0,p.a0+p.sweep), b=Math.max(p.a0,p.a0+p.sweep), q=Math.ceil(a/(Math.PI/2)-1e-9);
    for(var k=0;k<4&&(q+k)*Math.PI/2<=b+1e-9;k++){
      var m=(((q+k)%4)+4)%4;
      if(m===0) out.x1=p.cx+p.r; else if(m===1) out.y1=p.cy+p.r; else if(m===2) out.x0=p.cx-p.r; else out.y0=p.cy-p.r;
    }
  }
  return out;
}
function slPart(p,t0,t1){
  if(t0<=0&&t1>=1) return p;
  var part=slPiece(cpPart(p,t0,t1),p.srcLine); part.from=p.from;
  return part;
}
function slReverse(p){ return slPiece(cpReverse(p),p.srcLine); }

// How often closed pieces run around a point (counterclockwise positive), exact
// for arcs: between an arc and its chord the arc passes on the other side.
function slWinding(pieces,pt){
  var sum=0;
  for(var i=0;i<pieces.length;i++){
    var p=pieces[i], arc=p.type==='arc', n=arc?Math.max(1,Math.ceil(Math.abs(p.sweep)/Math.PI-1e-9)):1;
    var ax=p.s.x-pt.x, ay=p.s.y-pt.y, within=arc&&Math.hypot(pt.x-p.cx,pt.y-p.cy)<p.r, dir=p.sweep>=0?1:-1;
    for(var k=1;k<=n;k++){
      var b=k===n?p.e:cpPoint(p,k/n), bx=b.x-pt.x, by=b.y-pt.y, turn=Math.atan2(ax*by-ay*bx,ax*bx+ay*by);
      if(within&&turn*dir<0) turn+=dir*2*Math.PI; // also -PI, a point on the chord
      sum+=turn;
      ax=bx; ay=by;
    }
  }
  return Math.round(sum/(2*Math.PI));
}

// Distance of a point from the nearest piece, at most `limit`.
function slDistance(pt,pieces,limit){
  var best=limit===undefined?Infinity:limit;
  for(var i=0;i<pieces.length;i++){
    var p=pieces[i], dx=Math.max(p.x0-pt.x,0,pt.x-p.x1), dy=Math.max(p.y0-pt.y,0,pt.y-p.y1);
    if(dx>=best||dy>=best||dx*dx+dy*dy>=best*best) continue;
    var d=cpDistance(pt,p);
    if(d<best) best=d;
  }
  return best;
}

// Parameters 0...1 at which the other pieces meet p, sorted, with 0 and 1.
function slCuts(p,list){
  var ts=[0,1], M=1e-3;
  function add(pt){
    var t=p.type==='line'?((pt.x-p.start.x)*(p.end.x-p.start.x)+(pt.y-p.start.y)*(p.end.y-p.start.y))/(p.len*p.len)
      :_rcDirectedAngle(p.a0,Math.atan2(pt.y-p.cy,pt.x-p.cx),p.sweep>=0?1:-1)/p.sweep;
    if(t>0&&t<1) ts.push(t);
  }
  for(var i=0;i<list.length;i++){
    var q=list[i];
    if(q===p||q.x0>p.x1+M||q.x1<p.x0-M||q.y0>p.y1+M||q.y1<p.y0-M) continue;
    _rcFiniteIntersections(p,q).forEach(add);
    if(cpDistance(q.s,p)<SL_TOL) add(q.s);
    if(cpDistance(q.e,p)<SL_TOL) add(q.e);
  }
  return ts.sort(function(a,b){ return a-b; });
}

function slLength(pieces){ var l=0; for(var i=0;i<pieces.length;i++) l+=pieces[i].len; return l; }
function slArea(pieces){
  var a=0;
  pieces.forEach(function(p){
    a+=p.s.x*p.e.y-p.e.x*p.s.y;
    if(p.type==='arc') a+=p.r*p.r*(p.sweep-Math.sin(p.sweep));
  });
  return a/2;
}

// Angle from the direction in which piece a ends to the one in which b starts,
// -PI to PI. When b goes straight back, the curvature tells on which side of a it
// lies: PI = the two pieces close a gap, -PI = they are the two sides of a tip.
function slTurn(a,b){
  var t=_rcTangent(a,true), u=_rcTangent(b,false), turn=Math.atan2(_rcCross(t,u),_rcDot(t,u));
  function bend(p){ return p.type==='line'?0:(p.sweep>=0?1:-1)/p.r; }
  return Math.abs(turn)>Math.PI-1e-4?(bend(a)+bend(b)<0?Math.PI:-Math.PI):turn;
}

// Connects pieces to closed loops with the area on their left. Where several pieces
// start, the loop takes the first one clockwise from where it came, which keeps
// areas that touch in one point apart. Splinters that lead nowhere are dropped.
function slChain(pieces){
  var loops=[], used=pieces.map(function(){ return false; });
  var order=pieces.map(function(p,i){ return i; }).sort(function(a,b){ return pieces[b].len-pieces[a].len; });
  function next(path,reach){
    var last=pieces[path[path.length-1]], best=-1, bestTurn=0;
    for(var j=0;j<pieces.length;j++){
      if((used[j]&&j!==path[0])||Math.abs(pieces[j].s.x-last.e.x)>reach||Math.abs(pieces[j].s.y-last.e.y)>reach) continue;
      var turn=slTurn(last,pieces[j]);
      if(best<0||turn>bestTurn){ best=j; bestTurn=turn; }
    }
    return best;
  }
  order.forEach(function(first){
    if(used[first]) return;
    var path=[first], closed=false; used[first]=true;
    while(path.length){
      var j=next(path,2*SL_TOL);
      if(j<0) j=next(path,0.01);
      if(j<0&&pieces[path[path.length-1]].len<0.05&&path.length>1){ path.pop(); continue; }
      if(j<0) j=next(path,0.1);
      if(j<0) break;
      if(j===first){ closed=true; break; }
      used[j]=true; path.push(j);
    }
    var list=path.map(function(k){ return pieces[k]; }), len=slLength(list);
    if(!closed&&len<0.05) return;
    loops.push({pieces:list,closed:closed,len:len,area:slArea(list)});
  });
  return loops;
}

// An area with its boundary pieces. A corner that points into the area has an arc
// of the tool center around it: joints are {x, y, a0, sweep}, clockwise.
function slRegion(pieces){
  var loops=slChain(pieces), joints=[], own=[];
  loops.forEach(function(loop){
    var n=loop.pieces.length;
    for(var i=0;i<n;i++){
      own.push(loop.pieces[i]);
      if(i===n-1&&!loop.closed) continue;
      var a=loop.pieces[i], b=loop.pieces[(i+1)%n], t=_rcTangent(a,true), turn=slTurn(a,b);
      if(turn<-1e-7) joints.push({x:a.e.x,y:a.e.y,a0:Math.atan2(t.x,-t.y),sweep:turn,srcLine:b.srcLine});
    }
  });
  return {pieces:own,loops:loops,joints:joints,closed:loops.every(function(l){ return l.closed; })};
}

// The curves of the area at the distance d from its boundary, as loops. Every curve
// at this distance belongs to the offset of an element or to an arc around a corner;
// of these the parts stay that are not nearer to another element. A larger tolerance
// is for contours that touch or fit the tool only within their last decimal.
// reached (optional) gets true for every boundary piece that has a part.
function slOffset(region,d,reached){
  var all=[], parts=[];
  region.pieces.forEach(function(p,i){
    var o;
    if(p.type==='line'){
      var nx=-(p.end.y-p.start.y)/p.len*d, ny=(p.end.x-p.start.x)/p.len*d;
      o={type:'line',start:{x:p.start.x+nx,y:p.start.y+ny},end:{x:p.end.x+nx,y:p.end.y+ny}};
    } else {
      var r=p.r-(p.sweep>=0?d:-d);
      if(r<1e-6) return;
      o={type:'arc',cx:p.cx,cy:p.cy,r:r,a0:p.a0,sweep:p.sweep};
    }
    o=slPiece(o,p.srcLine); o.from=i; all.push(o);
  });
  region.joints.forEach(function(j){ all.push(slPiece({type:'arc',cx:j.x,cy:j.y,r:d,a0:j.a0,sweep:j.sweep},j.srcLine)); });
  // Distance of a point from the boundary, exact only from d - SL_TOL on: the first
  // nearer element decides. It is usually the one that decided for the point before,
  // so a contour of several hundred elements stays fast.
  var near=0;
  function reach(pt){
    var best=d, n=region.pieces.length;
    for(var k=0;k<n;k++){ // outward from the last one: near, near+1, near-1, ...
      var i=(near+(k%2?(k+1)/2:n-k/2))%n, q=region.pieces[i], dx=Math.max(q.x0-pt.x,0,pt.x-q.x1), dy=Math.max(q.y0-pt.y,0,pt.y-q.y1);
      if(dx>=best||dy>=best||dx*dx+dy*dy>=best*best) continue;
      best=Math.min(best,cpDistance(pt,q));
      if(best<d-SL_TOL){ near=i; return 0; }
    }
    return best;
  }
  // Two points: where contours touch, one point may have the distance by chance.
  function distance(p,a,b){
    var one=reach(cpPoint(p,(a+b)/2));
    return one<d-SL_TOL?one:Math.min(one,reach(cpPoint(p,a+(b-a)*0.37)));
  }
  all.forEach(function(p){
    if(!(p.len>1e-7)) return;
    var ts=slCuts(p,all), last=0;
    for(var k=1;k<ts.length;k++){
      if((ts[k]-last)*p.len<1e-6&&k<ts.length-1) continue;
      var dist=distance(p,last,ts[k]);
      if(dist>=d-SL_TOL&&(ts[k]-last)*p.len>=1e-7) parts.push({p:p,t0:last,t1:ts[k],off:d-dist});
      last=ts[k];
    }
  });
  var best=null, bestOpen=Infinity;
  [2e-6,3e-5,SL_TOL].forEach(function(tol){
    if(!parts.length||bestOpen===0) return;
    var kept=[], run=null;
    function close(){ if(run) kept.push(slPart(run.p,run.t0,run.t1)); run=null; }
    parts.forEach(function(q){
      if(q.off>tol){ close(); return; }
      if(run&&run.p===q.p&&run.t1===q.t0) run.t1=q.t1;
      else { close(); run={p:q.p,t0:q.t0,t1:q.t1}; }
    });
    close();
    var loops=slChain(kept), open=loops.filter(function(l){ return !l.closed; }).length;
    if(loops.length&&open<bestOpen){ best=loops; bestOpen=open; }
  });
  if(best&&reached) best.forEach(function(l){ l.pieces.forEach(function(p){ if(p.from!==undefined) reached[p.from]=true; }); });
  return best||[];
}

// True when a loop lies in an outer loop; they may touch, so several points decide.
function slWithin(outer,loop){
  var votes=0, n=loop.pieces.length;
  for(var k=0;k<5;k++) votes+=slWinding(outer.pieces,cpPoint(loop.pieces[Math.floor(k*n/5)],0.13+0.17*k))!==0?1:-1;
  return votes>0;
}

// Connected areas of the tool center: each has one loop around it and a loop around
// every island in it. A path without an area (slot as wide as the tool) is one too.
function slAreas(loops,d){
  var areas=[], holes=[];
  loops.forEach(function(l){
    if(l.area<-1e-3*l.len) holes.push(l); else areas.push({d:d,outer:l,loops:[l],children:[]});
  });
  areas.sort(function(a,b){ return a.outer.area-b.outer.area; });
  holes.forEach(function(h){
    for(var i=0;i<areas.length;i++){
      if(slWithin(areas[i].outer,h)){ areas[i].loops.push(h); return; }
    }
  });
  return areas;
}

// All laps of the tool center: the areas at the distance first, first + step, ...,
// each area with the smaller areas inside it as children. With a step larger than
// the tool radius R one more lap clears the core that would stay in the middle.
function slLevels(region,first,step,R,line,reached){
  var root=slAreas(slOffset(region,first,reached),first), level=root, count=0;
  function attach(parents,children){
    children.forEach(function(c){
      for(var i=0;i<parents.length;i++) if(slWithin(parents[i].outer,c.outer)){ parents[i].children.push(c); return; }
    });
    return children;
  }
  for(var i=1;level.length;i++){
    count+=level.length;
    if(i>3000||count>20000) throw programBudgetError(line);
    var d=first+i*step, next=attach(level,slAreas(slOffset(region,d),d));
    if(step>R+1e-9){
      var ends=level.filter(function(a){ return !a.children.length; });
      if(ends.length){
        var rest=slAreas(slOffset(region,d-step+R+1e-3),0), core=null;
        ends.forEach(function(a){
          if(!rest.some(function(r){ return slWithin(a.outer,r.outer); })) return;
          if(!core) core=slAreas(slOffset(region,d-step/2),d-step/2);
          attach([a],core);
        });
      }
    }
    level=next;
  }
  return root;
}

// The point of an area farthest from the boundary, in a long passage its middle:
// where Cycle 22 plunges and Cycle 21 drills. {x, y, d}
function slDeepest(region,area){
  var x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity, low=area.d, loop0=area.outer, loop=loop0;
  loop.pieces.forEach(function(p){ x0=Math.min(x0,p.x0); x1=Math.max(x1,p.x1); y0=Math.min(y0,p.y0); y1=Math.max(y1,p.y1); });
  for(var high=low+Math.min(x1-x0,y1-y0)/2+0.01;high-low>0.005;){
    var d=(low+high)/2, found=null;
    slOffset(region,d).forEach(function(l){ if((!found||l.len>found.len)&&slWithin(loop0,l)) found=l; });
    if(found){ low=d; loop=found; } else high=d;
  }
  var longest=loop.pieces[0], best;
  loop.pieces.forEach(function(p){ if(p.len>longest.len+1e-6) longest=p; });
  if(loop.len<1&&low>area.d){ // around the deepest point
    x0=y0=Infinity; x1=y1=-Infinity;
    loop.pieces.forEach(function(p){ x0=Math.min(x0,p.x0); x1=Math.max(x1,p.x1); y0=Math.min(y0,p.y0); y1=Math.max(y1,p.y1); });
    best={x:(x0+x1)/2,y:(y0+y1)/2};
  } else best=cpPoint(longest,0.5);
  function round(v){ return Math.round(v*1e4)/1e4; }
  best={x:round(best.x),y:round(best.y)};
  best.d=slDistance(best,region.pieces);
  for(var h=low>area.d?0.0128:0;h>=1e-4;){
    var step=null;
    for(var k=0;k<8;k++){
      var a=k*Math.PI/4, q={x:round(best.x+h*Math.cos(a)),y:round(best.y+h*Math.sin(a))};
      q.d=slDistance(q,region.pieces);
      if(q.d>(step||best).d+1e-6) step=q;
    }
    if(step) best=step; else h/=2;
  }
  return best;
}

// Nearest point of a loop: its arc length s and place.
function slNearest(loop,pt){
  var best=null, base=0;
  loop.pieces.forEach(function(p){
    var t;
    if(p.type==='line'){
      var dx=p.end.x-p.start.x, dy=p.end.y-p.start.y, l2=dx*dx+dy*dy;
      t=l2>0?Math.max(0,Math.min(1,((pt.x-p.start.x)*dx+(pt.y-p.start.y)*dy)/l2)):0;
    } else {
      var rel=_rcDirectedAngle(p.a0,Math.atan2(pt.y-p.cy,pt.x-p.cx),p.sweep>=0?1:-1)/p.sweep;
      t=rel<=1?rel:(Math.hypot(pt.x-p.s.x,pt.y-p.s.y)<=Math.hypot(pt.x-p.e.x,pt.y-p.e.y)?0:1);
    }
    var q=cpPoint(p,t), d=Math.hypot(q.x-pt.x,q.y-pt.y);
    if(!best||d<best.dist-1e-9) best={s:base+t*p.len,x:q.x,y:q.y,dist:d,loop:loop};
    base+=p.len;
  });
  return best;
}
// The way along a loop from arc length s0 to s1, forwards or backwards.
function slAlong(loop,s0,s1,forward){
  if(!forward) return cpPathReverse(slAlong(loop,s1,s0,true));
  if(s1>=s0-1e-9||!loop.closed) return cpPathPart(loop.pieces,Math.min(s0,s1),Math.max(s0,s1));
  return cpPathPart(loop.pieces,s0,loop.len).concat(cpPathPart(loop.pieces,0,s1));
}
function slLine(a,b){ return {type:'line',start:{x:a.x,y:a.y,z:0},end:{x:b.x,y:b.y,z:0}}; }

// True when the tool center may go straight from a to b: at least d from the boundary.
function slClear(region,a,b,d){
  var l=slPiece(slLine(a,b)), limit=d-2*SL_TOL;
  if(l.len<1e-9) return true;
  for(var i=0;i<region.pieces.length;i++){
    var p=region.pieces[i];
    if(p.x0>l.x1+d||p.x1<l.x0-d||p.y0>l.y1+d||p.y1<l.y0-d) continue;
    if(cpDistance(a,p)<limit||cpDistance(b,p)<limit||cpDistance(p.s,l)<limit||cpDistance(p.e,l)<limit) return false;
    if(_rcFiniteIntersections(l,p).length) return false;
    if(p.type==='arc'){
      var t=((p.cx-a.x)*(b.x-a.x)+(p.cy-a.y)*(b.y-a.y))/(l.len*l.len);
      if(t>0&&t<1&&cpDistance(cpPoint(l,t),p)<limit) return false;
    }
  }
  return true;
}

// Shortest straight connections that make one net of all loops of an area.
function slBridges(area){
  if(area.bridges) return area.bridges;
  var loops=area.loops, pairs=[], group=loops.map(function(l,i){ return i; });
  function nearestPair(a,b){
    var best=null;
    function test(pt,from,to){
      var n=slNearest(to,pt);
      if(!best||n.dist<best.dist) best={dist:n.dist,ends:[slNearest(from,pt),n]};
    }
    a.pieces.forEach(function(p){ test(p.s,a,b); });
    b.pieces.forEach(function(p){ test(p.s,b,a); });
    // The nearest points of an arc lie on the line through its center.
    a.pieces.forEach(function(p){ if(p.type==='arc') test(slNearest(b,{x:p.cx,y:p.cy}),b,a); });
    b.pieces.forEach(function(p){ if(p.type==='arc') test(slNearest(a,{x:p.cx,y:p.cy}),a,b); });
    for(var k=0;k<4;k++){ var e=best.ends[1]; test({x:e.x,y:e.y},e.loop,best.ends[0].loop); }
    return best;
  }
  for(var i=0;i<loops.length;i++) for(var j=i+1;j<loops.length;j++){ var pair=nearestPair(loops[i],loops[j]); pair.i=i; pair.j=j; pairs.push(pair); }
  pairs.sort(function(a,b){ return a.dist-b.dist; });
  area.bridges=pairs.filter(function(p){
    var a=group[p.i], b=group[p.j];
    if(a===b) return false;
    group=group.map(function(g){ return g===b?a:g; });
    return true;
  });
  return area.bridges;
}

// Way of the tool center from a to b at depth, without leaving the area: straight
// where possible, otherwise along its loops around the islands. hug: follow the
// contour even where a straight line is possible (Q404 = 0).
function slRoute(region,area,a,b,hug){
  if(Math.hypot(a.x-b.x,a.y-b.y)<1e-9) return [];
  if(!hug&&slClear(region,a,b,area.d)) return [slLine(a,b)];
  function drop(pt){
    var best=null;
    area.loops.forEach(function(l){ var n=slNearest(l,pt); if(!best||n.dist<best.dist) best=n; });
    return best;
  }
  var from=drop(a), to=drop(b), nodes=[from,to], links=[];
  slBridges(area).forEach(function(p){ links.push([nodes.length,nodes.length+1]); nodes.push(p.ends[0],p.ends[1]); });
  var dist=nodes.map(function(){ return Infinity; }), done=[], via=[];
  dist[0]=0;
  for(;;){
    var k=-1, i;
    for(i=0;i<nodes.length;i++) if(!done[i]&&dist[i]<Infinity&&(k<0||dist[i]<dist[k])) k=i;
    if(k<0||k===1) break;
    done[k]=true;
    var reach=function(j,cost,way){ if(!done[j]&&dist[k]+cost<dist[j]){ dist[j]=dist[k]+cost; via[j]={from:k,way:way}; } };
    for(i=0;i<nodes.length;i++) if(i!==k&&nodes[i].loop===nodes[k].loop){
      var L=nodes[k].loop.len, ahead=nodes[i].s-nodes[k].s, closed=nodes[k].loop.closed;
      if(closed||ahead>=0) reach(i,(ahead+L)%L,1);
      if(closed||ahead<0) reach(i,(L-ahead)%L,-1);
    }
    links.forEach(function(l){ if(l[0]===k) reach(l[1],Math.hypot(nodes[l[0]].x-nodes[l[1]].x,nodes[l[0]].y-nodes[l[1]].y),0);
      if(l[1]===k) reach(l[0],Math.hypot(nodes[l[0]].x-nodes[l[1]].x,nodes[l[0]].y-nodes[l[1]].y),0); });
  }
  if(dist[1]===Infinity) return null;
  var way=[];
  for(var at=1;at!==0;at=via[at].from){
    var v=via[at], n0=nodes[v.from], n1=nodes[at];
    way=(v.way===0?[slLine(n0,n1)]:slAlong(n0.loop,n0.s,n1.s,v.way>0)).concat(way);
  }
  way=[slLine(a,from)].concat(way,[slLine(to,b)]).filter(function(p){ return cpLength(p)>1e-9; });
  if(hug) return way;
  // Straight past the corners that the way does not need.
  var out=[], cur=a;
  for(var w=0;w<way.length;w++){
    var far=-1;
    for(var j2=way.length-1;j2>w&&far<0;j2--) if(slClear(region,cur,cpPoint(way[j2],1),area.d)) far=j2;
    if(far>=0){ out.push(slLine(cur,cpPoint(way[far],1))); w=far; } else out.push(way[w]);
    cur=cpPoint(way[w],1);
  }
  return out;
}

// Boundary pieces of one subcontour, counterclockwise and without gaps: a programmed
// C may end 0.0001 mm beside its circle, its arc then runs through both end points.
function slBoundary(elements){
  var n=elements.length, pieces=elements.map(function(e,i){
    var from=elements[(i+n-1)%n].to, to=e.to, dx=to.x-from.x, dy=to.y-from.y, chord=Math.hypot(dx,dy);
    if(e.type==='line') return slPiece({type:'line',start:from,end:to},e.srcLine);
    if(chord<1e-6) return slPiece(_rcNominalPrimitive(e),e.srcLine);
    var mx=(from.x+to.x)/2, my=(from.y+to.y)/2, h=(dx*(e.cy-my)-dy*(e.cx-mx))/chord, cx=mx-dy/chord*h, cy=my+dx/chord*h;
    var a0=Math.atan2(from.y-cy,from.x-cx), sweep=_rcDirectedAngle(a0,Math.atan2(to.y-cy,to.x-cx),e.sweep>=0?1:-1);
    return slPiece({type:'arc',cx:cx,cy:cy,r:Math.hypot(chord/2,h),a0:a0,sweep:sweep},e.srcLine);
  }).filter(function(p){ return p.len>1e-7; });
  return slArea(pieces)<0?pieces.reverse().map(slReverse):pieces;
}

// Combines the subcontours of Cycle 14 to one area (pp. 284-286). contours: results
// of slContourFromLabels with `pocket`. Overlapping pockets: the sum when the first
// one starts outside the other, the intersection when it starts inside. Islands are
// taken away; an island and a pocket on it may lie in a pocket in any order.
// outside: islands without a pocket are milled around (Cycle 24, p. 301).
// Returns {region, problems}; region is null when nothing can be machined.
function slCombine(contours,outside){
  var out={region:null,problems:[]}, OFF=5e-4;
  function note(c,sev,msg){ out.problems.push({line:c.sideLine>=0?c.sideLine:c.line,sev:sev,msg:'Contour LBL '+c.label+': '+msg}); }
  var list=contours.map(function(c){
    var pieces=slBoundary(c.elements), b={x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity};
    pieces.forEach(function(p){ b.x0=Math.min(b.x0,p.x0); b.y0=Math.min(b.y0,p.y0); b.x1=Math.max(b.x1,p.x1); b.y1=Math.max(b.y1,p.y1); });
    return {c:c,pieces:pieces,box:b,pocket:c.pocket,start:c.start,parts:[]};
  }), all=[];
  list.forEach(function(s){ all=all.concat(s.pieces); });
  function within(s,pt){
    var b=s.box;
    return pt.x>b.x0&&pt.x<b.x1&&pt.y>b.y0&&pt.y<b.y1?slWinding(s.pieces,pt):0;
  }
  // Pieces between all points where the contours meet; every one lies completely
  // inside, outside or on each of the others.
  list.forEach(function(s,i){
    var crossed=false;
    s.pieces.forEach(function(p){
      var ts=slCuts(p,all), last=0;
      for(var k=1;k<ts.length;k++){
        if((ts[k]-last)*p.len<2e-3&&k<ts.length-1) continue;
        var part={p:p,t0:last,t1:ts[k],w:[]}, mid=cpPoint(p,(last+ts[k])/2);
        last=ts[k];
        var t=_rcTangent(slPart(p,part.t0,(part.t0+part.t1)/2),true);
        part.left={x:mid.x-t.y*OFF,y:mid.y+t.x*OFF}; part.right={x:mid.x+t.y*OFF,y:mid.y-t.x*OFF};
        for(var j=0;j<list.length;j++) part.w.push([within(list[j],part.left)!==0,within(list[j],part.right)!==0]);
        var l=within(s,part.left), r=within(s,part.right);
        if(l!==r&&(l!==1||r!==0)&&(part.t1-part.t0)*p.len>0.01) crossed=true;
        s.parts.push(part);
      }
    });
    if(crossed) note(s.c,'err','the contour crosses itself');
  });
  if(out.problems.length) return out;
  // How contour b lies to contour a.
  function relation(a,b){
    var i=list.indexOf(a), j=list.indexOf(b), seen={};
    a.parts.forEach(function(p){ var w=p.w[j]; seen[w[0]&&w[1]?'aIn':(w[0]||w[1]?'on':'aOut')]=true; });
    b.parts.forEach(function(p){ var w=p.w[i]; seen[w[0]&&w[1]?'bIn':(w[0]||w[1]?'on':'bOut')]=true; });
    if(!seen.aOut&&!seen.bIn) return seen.bOut||seen.aIn?'inside':'same'; // a lies in b
    if(!seen.bOut&&!seen.aIn) return 'around';
    return seen.aIn||seen.bIn||(seen.on&&a.parts.some(function(p){ return p.w[j][0]&&!p.w[j][1]; }))?'overlap':'apart';
  }
  function startsIn(a,b){
    return within(b,a.start)!==0&&slDistance(a.start,b.pieces,0.001)>=0.001;
  }
  function name(s){ return 'LBL '+s.c.label; }
  var pockets=list.filter(function(s){ return s.pocket; }), islands=list.filter(function(s){ return !s.pocket; });
  if(!pockets.length&&!outside){ note(list[0].c,'err','the contour has only islands \u2014 at least one subcontour must be a pocket (p. 280)'); return out; }
  // An island that lies in a pocket carries the pockets on top of it.
  function onIsland(p,q){
    return islands.some(function(i){ var a=relation(p,i), b=relation(i,q); return a==='inside'&&b==='inside'; });
  }
  // A group is a sum or an intersection of pockets: a function of the sides w.
  var groups=pockets.length?[]:[{members:[],test:function(){ return true; }}];
  pockets.forEach(function(p){
    var id=list.indexOf(p), hit=null, joined={members:[p],test:function(w){ return w[id]; }};
    groups=groups.filter(function(g){
      var over=g.members.filter(function(m){ return relation(m,p)!=='apart'&&!onIsland(m,p)&&!onIsland(p,m); });
      if(!over.length) return true;
      over.forEach(function(m){
        var r=relation(m,p), cut=startsIn(m,p);
        if(r==='same') note(p.c,'warn','is the same contour as '+name(m));
        else if(r!=='overlap'){
          var inner=r==='inside'?m:p, outer=r==='inside'?p:m;
          note(inner.c,'warn','the pocket lies completely in the pocket '+name(outer)+(cut?', only the inner one is machined':' and has no effect')+
            '; an island needs the other radius compensation (p. 280)');
        }
        if(hit===null) hit=cut;
        else if(hit!==cut) note(p.c,'warn','the pockets it overlaps ask for a sum and for an intersection, the first one decides (pp. 285-286)');
      });
      var a=g.test, b=joined.test;
      joined={members:g.members.concat(joined.members),test:hit?function(w){ return a(w)&&b(w); }:function(w){ return a(w)||b(w); }};
      return false;
    });
    groups.push(joined);
  });
  islands.forEach(function(i){
    i.cuts=groups.map(function(g){
      return !(g.members.every(function(m){ return relation(m,i)==='inside'; })&&pockets.some(function(p){ return relation(i,p)==='inside'; }));
    });
    if(!pockets.length) return;
    var over=pockets.filter(function(p){ return relation(i,p)!=='apart'; });
    if(!over.length) note(i.c,'warn','the island lies outside every pocket and has no effect');
    else if(!over.some(function(p){ return startsIn(i,p); }))
      note(i.c,'warn','the island must start inside the pocket (p. 286), its starting point lies outside');
  });
  function inside(w){
    return groups.some(function(g,gi){
      return g.test(w)&&!islands.some(function(i){ return i.cuts[gi]&&w[list.indexOf(i)]; });
    });
  }
  var pieces=[];
  list.forEach(function(s,si){
    var run=null;
    function close(){ if(run){ var q=slPart(run.p,run.t0,run.t1); pieces.push(run.flip?slReverse(q):q); } run=null; }
    s.parts.forEach(function(part){
      var l=inside(part.w.map(function(w){ return w[0]; })), r=inside(part.w.map(function(w){ return w[1]; }));
      // The same piece of an earlier contour stands for this one.
      var twin=l!==r&&list.some(function(o,oi){ return oi<si&&part.w[oi][0]!==part.w[oi][1]; });
      if(l===r||twin){ close(); return; }
      if(run&&(run.p!==part.p||run.flip!==r||run.t1!==part.t0)) close();
      if(!run) run={p:part.p,t0:part.t0,t1:part.t1,flip:r}; else run.t1=part.t1;
    });
    close();
  });
  if(!pieces.length){ note(pockets[0].c,'err','nothing is left to machine: islands or the intersection remove the whole pocket'); return out; }
  out.region=slRegion(pieces);
  return out;
}

// A full lap of a closed loop from arc length s, in its direction or backwards.
function slLap(loop,s,backwards){
  var pieces=s>1e-9&&s<loop.len-1e-9?cpPathPart(loop.pieces,s,loop.len).concat(cpPathPart(loop.pieces,0,s)):loop.pieces;
  return backwards?cpPathReverse(pieces):pieces;
}
function slTake(list,pt,distance){ // removes and returns the nearest item
  var at=0, best=Infinity;
  for(var i=0;i<list.length;i++){ var d=distance(list[i],pt); if(d<best){ best=d; at=i; } }
  return list.splice(at,1)[0];
}

// The way of the tool center through one area with all its laps, from the inside
// out: the smaller areas first, then the laps around the islands, then the one
// along the pocket contour (p. 292). Everything stays at depth. Returns steps
// {pieces, slow} or, where no way leads on, {jump}; slow = the tool cuts with its
// full width (Q401).
function slTrack(region,root,start,backwards){
  var track=[], cur=start;
  function lap(area,via,loop,slow){
    var at=slNearest(loop,cur), way=slRoute(region,via,cur,at,false);
    if(way===null) track.push({jump:{x:at.x,y:at.y}});
    else if(way.length) track.push({pieces:way,slow:true});
    track.push({pieces:slLap(loop,at.s,backwards),slow:slow}); cur=at;
  }
  function loopDistance(l,pt){ return slNearest(l,pt).dist; }
  (function clear(area,via){
    var rest=area.children.slice(), islands=area.loops.slice(1), leaf=!rest.length;
    while(rest.length){
      clear(slTake(rest,cur,function(a,pt){ return slWinding(a.outer.pieces,pt)!==0?0:loopDistance(a.outer,pt); }),via);
      via=area;
    }
    while(islands.length){ lap(area,via,slTake(islands,cur,loopDistance),leaf); leaf=false; via=area; }
    lap(area,via,area.outer,leaf);
  })(root,root);
  return track;
}

// Rounds the inside corners of the outermost laps to the radius Q8 of the tool
// center path (p. 281), where the arc fits.
function slRoundLaps(region,area,r){
  area.loops=area.loops.map(function(loop){
    var pieces=loop.pieces.slice(), n=pieces.length, out=[];
    if(n<2) return loop;
    for(var i=0;i<n;i++){
      var j=(i+1)%n, a=pieces[i], b=pieces[j], fit=slTurn(a,b)>1e-3?_rndFit(a,b,r):null, arc=null;
      if(fit&&!fit.tangential){
        arc=slPiece({type:'arc',cx:fit.cx,cy:fit.cy,r:r,a0:fit.a0,sweep:fit.sweep},b.srcLine);
        for(var k=1;k<8;k++) if(arc&&slDistance(cpPoint(arc,k/8),region.pieces,area.d)<area.d-SL_TOL) arc=null;
      }
      if(arc){
        pieces[i]=a.type==='line'?slPiece({type:'line',start:a.start,end:arc.s},a.srcLine):
          slPiece({type:'arc',cx:a.cx,cy:a.cy,r:a.r,a0:a.a0,sweep:a.sweep-fit.trimBefore},a.srcLine);
        pieces[j]=b.type==='line'?slPiece({type:'line',start:arc.e,end:b.end},b.srcLine):
          slPiece({type:'arc',cx:b.cx,cy:b.cy,r:b.r,a0:b.a0+fit.trimAfter,sweep:b.sweep-fit.trimAfter},b.srcLine);
      }
      out.push(arc);
    }
    var list=[];
    pieces.forEach(function(p,i){ list.push(p); if(out[i]) list.push(out[i]); });
    return {pieces:list,closed:loop.closed,len:slLength(list),area:slArea(list)};
  });
  area.outer=area.loops[0]; area.bridges=null;
}

// Fine roughing (Q18, pp. 295-296): of all laps in an area only the parts where the
// tool reaches material that the coarse tool left. left(q) = how far q lies from
// what the coarse tool cleared. Adjacent parts form one place; every place is
// entered from the side where the coarse tool has been, and milled from the inside
// out. along (Q404 = 0): from place to place along the contour at depth. Steps
// as in slTrack, the first one is a jump; {jump, ramp}: no way in from the side.
function slFineTrack(region,root,rf,stepover,left,along,backwards){
  var parts=[], track=[], cur=null;
  (function collect(area){
    area.children.forEach(collect);
    area.loops.slice(1).concat([area.outer]).forEach(function(loop){
      contourResidualAreas(loop.pieces,left,rf,0.01,1,1,loop.closed).forEach(function(span){
        var whole=span[1]-span[0]>=loop.len-1e-9, L=loop.len;
        var pieces=whole?loop.pieces:span[1]>L+1e-9?cpPathPart(loop.pieces,span[0],L).concat(cpPathPart(loop.pieces,0,span[1]-L)):cpPathPart(loop.pieces,span[0],span[1]);
        if(backwards&&!whole) pieces=cpPathReverse(pieces);
        parts.push({pieces:pieces.map(function(p){ return slPiece(p,p.srcLine); }),whole:whole,loop:loop,area:area,place:parts.length});
      });
    });
  })(root);
  parts.forEach(function(a,i){
    for(var j=0;j<i;j++){
      var b=parts[j];
      if(a.place===b.place) continue;
      var near=a.pieces.some(function(p){
        for(var k=0,n=Math.ceil(p.len);k<=n;k++) if(slDistance(cpPoint(p,k/n),b.pieces,stepover+0.1)<stepover+0.05) return true;
        return false;
      });
      if(near){ var from=b.place, to=a.place; parts.forEach(function(p){ if(p.place===from) p.place=to; }); }
    }
  });
  var places=[];
  parts.forEach(function(p){ (places[p.place]=places[p.place]||[]).push(p); });
  places=places.filter(function(p){ return p; });
  function ends(place){
    var out=[];
    place.forEach(function(p){ if(!p.whole) out.push(p.pieces[0].s,p.pieces[p.pieces.length-1].e); });
    return out;
  }
  function gap(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }
  while(places.length){
    var place=cur?slTake(places,cur,function(list,pt){
      return Math.min.apply(null,list.map(function(p){ return slDistance(pt,p.pieces); }));
    }):places.shift();
    var first=place[0], begin=first.whole?slNearest(first.loop,cur||ends(place)[0]||first.pieces[0].s):first.pieces[0].s;
    var doors=ends(place), door=doors.length?slTake(doors,begin,gap):null;
    if(!door){ track.push({jump:{x:begin.x,y:begin.y},ramp:first.loop}); cur=begin; }
    else {
      var way=cur&&along?slRoute(region,root,cur,door,true):null;
      if(way) track.push({pieces:way,slow:false}); else track.push({jump:{x:door.x,y:door.y}});
      cur=door;
    }
    place.forEach(function(p){
      var at=p.whole?slNearest(p.loop,cur):p.pieces[0].s, link=slRoute(region,root,cur,at,false);
      if(link===null) track.push({jump:{x:at.x,y:at.y}}); else if(link.length) track.push({pieces:link,slow:true});
      track.push({pieces:p.whole?slLap(p.loop,at.s,backwards):p.pieces,slow:false});
      cur=p.whole?at:p.pieces[p.pieces.length-1].e;
    });
  }
  return track;
}

// Floor of each infeed: steps of `step` (0 = one) from the surface to the bottom.
function slDepths(surface,bottom,step,line){
  var list=[], total=surface-bottom;
  if(!(total>1e-6)) return [bottom]; // p. 287: DEPTH = 0, the cycle runs at this depth
  if(!(step>0)||step>total) step=total;
  for(var done=0;done<total-1e-6;){
    done=Math.min(total,done+step); list.push(surface-done);
    if(list.length>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(line);
  }
  return list;
}

function slMm(v){ return String(Math.round(v*1000)/1000)+' mm'; }
// Why a tool cannot run at `radius` from the contour; q: the allowance in it (Q3, Q14).
function slNoFit(radius,tool,q){
  if(!(radius>0)) return 'the radius of '+tool+' plus the allowance for side '+q+' is '+slMm(radius)+', it must be greater than 0';
  return 'tool radius too large: '+tool+' (radius plus '+q+' = '+slMm(radius)+') does not fit into the pocket';
}
// Warns once at the first part of the contour that the tool did not reach (slOffset).
function slWarnUnreached(res,region,reached,radius,q,rework){
  for(var i=0;i<region.pieces.length;i++) if(!reached[i]&&region.pieces[i].len>0.01){
    res.warnings.push({line:region.pieces[i].srcLine,msg:'the tool (radius plus '+q+' = '+slMm(radius)+') is too large for a part of the contour, material remains there; rework it with a smaller tool'+rework});
    return;
  }
}
// To another place only at the clearance height Q7, then down to Q6 above `floor`.
function slAbove(move,res,data,x,y,floor){
  if(res.end.z<data.Q7-1e-6) move.emit(res.end.x,res.end.y,data.Q7,9999,true,true);
  move.emit(x,y,res.end.z,9999,true,false);
  var z=Math.min(res.end.z,floor+data.Q6);
  if(res.end.z>z+1e-6) move.emit(x,y,z,9999,true,true);
}
// True when the tool moves against the direction of the loops of slOffset: up-cut with
// M3. The milling type stays the same with M4 and in a mirrored system.
function slBackwards(q9,ctx){
  return (q9===-1)!==((ctx.spindleDir===-1)!==!!ctx.mirrored);
}
// What a roughing tool with this radius cleared: areas of its center and left(q) = how
// far q lies from the cleared material, negative inside.
function slCleared(region,radius,allowance){
  var d=radius+allowance, areas=slAreas(slOffset(region,d),d), pieces=[];
  areas.forEach(function(a){ a.loops.forEach(function(l){ pieces=pieces.concat(l.pieces); }); });
  return {areas:areas,left:function(q,limit){
    return slDistance(q,region.pieces,d)>=d-SL_TOL?-radius:slDistance(q,pieces,radius+limit+1)-radius;
  }};
}

// Cycles 21 PILOT DRILLING (pp. 290-291), 22 ROUGH-OUT (pp. 292-296) and 23 FLOOR
// FINISHING (pp. 297-299) in the area `region` with the data of Cycle 20. ctx: start
// (tool position), effR (R + DR), tool, spindleDir, mirrored, toolCallFeed, getTool,
// line. The moves are in programmed coordinates; the result is that of contourTrainPlan.
// Cycle 23 mills the laps of Cycle 22 once more, at the depth Q1.
function slPocketPlan(cy,data,region,ctx){
  var res={moves:[],warnings:[],error:null,errorLine:null,end:null}, EPS=1e-6, finish=cy.type===23;
  function fail(msg){ res.error=msg; return res; }
  function rate(v){ return v==='FAUTO'?ctx.toolCallFeed:v; }
  var move=planMoves(res,ctx), cur=function(){ return res.end; };
  var surface=data.Q5, clearance=surface+data.Q6, high=data.Q7, bottom=surface+data.Q1+(finish?0:data.Q4);
  if(data.Q1<0&&!(bottom<surface-EPS)) return fail('the allowance for floor Q4 must be smaller than the milling depth Q1');
  if(high<clearance-EPS) res.warnings.push('the clearance height Q7 lies below the set-up clearance Q6 above the surface');
  var levels=finish?[bottom]:slDepths(surface,bottom,Math.abs(cy.Q10),ctx.line);
  function above(x,y,k){ slAbove(move,res,data,x,y,k?levels[k-1]:surface); }

  if(cy.type===21){
    var rough=cy.Q13?ctx.getTool(cy.Q13):null, r=cy.Q13?0:ctx.effR;
    if(cy.Q13&&!rough) return fail('the rough-out tool Q13 = '+cy.Q13+' is not in the tool table');
    if(rough) r=(rough.R||0)+(rough.DR||0); // p. 290: DR of the TOOL CALL is not used
    var name=cy.Q13?'the rough-out tool T'+cy.Q13:'the current tool';
    var places=r+data.Q3>0?slAreas(slOffset(region,r+data.Q3),r+data.Q3):[];
    if(!places.length) return fail(slNoFit(r+data.Q3,name,'Q3'));
    var depth=surface-bottom, stop=depth>30?Math.min(7,depth/50):0.6;
    places=places.map(function(a){ return slDeepest(region,a); });
    while(places.length){
      var hole=slTake(places,cur(),function(p,pt){ return Math.hypot(p.x-pt.x,p.y-pt.y); });
      above(hole.x,hole.y,0);
      levels.forEach(function(z,k){
        if(k) move.emit(hole.x,hole.y,Math.min(clearance,levels[k-1]+stop),9999,true,true);
        move.emit(hole.x,hole.y,z,rate(cy.Q11),false,false);
        if(k<levels.length-1) move.emit(hole.x,hole.y,clearance,9999,true,true);
      });
      move.emit(hole.x,hole.y,high,9999,true,true);
    }
    return res;
  }

  var R=ctx.effR, first=R+data.Q3, stepover=data.Q2*R, reached={};
  var areas=first>0&&R>0?slLevels(region,first,stepover,R,ctx.line,reached):[];
  if(!areas.length) return fail(slNoFit(first,'the tool','Q3'));
  slWarnUnreached(res,region,reached,first,'Q3',finish?'':' (Q18)');
  var q18=cy.Q18||0, coarse=null, rc=0;
  if(q18>0){
    var coarseTool=ctx.getTool(q18);
    if(!coarseTool) return fail('the coarse roughing tool Q18 = '+q18+' is not in the tool table');
    rc=coarseTool.R||0; // p. 293: its wear DR is not taken into account
    if(!(rc>R+EPS)){ res.warnings.push('the coarse roughing tool T'+q18+' is not larger than the current tool, nothing is machined'); return res; }
    coarse=slCleared(region,rc,data.Q3);
  }
  // Plunging (p. 294): vertically with Q19 = 0 or ANGLE 90, else on a helix with
  // ANGLE and, without room for it, to and fro along a lap.
  var swing=rate(cy.Q19), ramp=swing>0, angle=ctx.tool?Number(ctx.tool.ANGLE)||0:0, plungeF=rate(cy.Q11);
  if(ramp&&!(angle>0)) return fail('Q19 needs a plunging angle ANGLE in the tool table (p. 294); enter it or set Q19 = 0 for vertical plunging');
  if(ramp&&angle>=90){ ramp=false; plungeF=swing; }
  var slope=Math.tan(angle*Math.PI/180), millF=rate(cy.Q12), slowF=millF*(cy.Q401!==undefined?cy.Q401:100)/100;
  var backF=cy.Q208===undefined?9999:rate(cy.Q208)||millF, backRapid=cy.Q208===undefined||!(backF<CYCLE_RAPID_FEED);
  var backwards=slBackwards(data.Q9,ctx);

  // Length of the way to and fro on a lap (p. 294).
  function swingLength(loop){ return Math.min(ctx.tool.LCUTS/slope,loop.len/2); }
  // Cycle 23 comes down on a quarter circle in a vertical plane, in the direction of
  // the first move; its radius is the tool radius, less only at a very small depth.
  function arcApproach(area,deep,track){
    var step=track.filter(function(s){ return s.pieces&&s.pieces.length; })[0], drop=Math.min(R,clearance-bottom), dirs=[];
    if(!step||!(drop>EPS)) return null;
    var angle=Math.acos(1-drop/R), t=_rcTangent(step.pieces[0],false);
    dirs.push(t,{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1});
    for(var n=0;n<dirs.length;n++){
      var from={x:deep.x-dirs[n].x*R*Math.sin(angle),y:deep.y-dirs[n].y*R*Math.sin(angle)};
      if(slClear(region,from,deep,area.d)) return {jump:from,arc:{to:deep,dir:dirs[n],angle:angle}};
    }
    return null;
  }
  var jobs=[], cramped=false, left=coarse&&coarse.left;
  areas.forEach(function(area){
    var deep=slDeepest(region,area); // before Q8 changes the lap: Cycle 21 drills there
    if(data.Q8>0) slRoundLaps(region,area,data.Q8);
    if(coarse&&coarse.areas.some(function(c){ return slWithin(area.outer,c.outer); })){
      var track=slFineTrack(region,area,R,stepover,left,cy.Q404!==1&&2*R>=rc-EPS,backwards);
      if(track.length) jobs.push(track);
      return;
    }
    var begin={jump:{x:deep.x,y:deep.y}};
    if(finish){
      var way=slTrack(region,area,begin.jump,backwards);
      jobs.push([arcApproach(area,deep,way)||begin].concat(way));
      return;
    }
    if(ramp&&deep.d-area.d>=R-0.01) begin={jump:{x:deep.x+R,y:deep.y},helix:deep};
    else if(ramp){
      // The first lap that is long enough, from the inside out.
      var chain=[area.outer], lap=null;
      for(var a=area;a.children.length;chain.push(a.outer))
        a=a.children.filter(function(c){ return slWinding(c.outer.pieces,deep)!==0; })[0]||a.children[0];
      while(chain.length&&(!lap||swingLength(lap)<ctx.tool.LCUTS/slope)){ var next=chain.pop(); if(!lap||next.len>lap.len) lap=next; }
      var at=slNearest(lap,deep);
      begin={jump:{x:at.x,y:at.y},ramp:lap};
    }
    jobs.push([begin].concat(slTrack(region,area,begin.jump,backwards)));
  });
  if(!jobs.length){ res.warnings.push('the coarse roughing tool T'+q18+' left no material, nothing is machined'); return res; }

  var milled=[];
  jobs.forEach(function(track){
    track.forEach(function(step){
      if(ramp&&step.ramp&&swingLength(step.ramp)<0.05) cramped=true;
      if(step.pieces) milled=milled.concat(step.pieces);
      else milled.push(ramp&&step.helix?{type:'arc',cx:step.helix.x,cy:step.helix.y,r:R,a0:0,sweep:2*Math.PI}:slLine(step.jump,step.jump));
    });
  });
  if(cramped) return fail('not enough room for a helical or reciprocating plunge (Q19); set Q19 = 0 and drill first with Cycle 21');
  var spot=data.Q2>1?slMissed(region,areas,first,stepover,R,milled,left):null;
  if(spot) res.warnings.push('the path overlap factor Q2 = '+data.Q2+' leaves material in an acute inside corner near X'+slMm(spot.x).replace(' mm','')+' Y'+slMm(spot.y).replace(' mm','')+'; use a smaller factor (p. 294)');
  function plunge(step,z){
    var from=cur().z, drop=from-z, way=backwards?-1:1, k;
    if(step.arc){
      var a=step.arc, n=Math.max(4,Math.ceil(cycleArcSegments(R)*a.angle/(2*Math.PI)));
      for(k=0;k<=n;k++){
        var turn=a.angle*(1-k/n), off=R*Math.sin(turn);
        move.emit(a.to.x-a.dir.x*off,a.to.y-a.dir.y*off,z+R*(1-Math.cos(turn)),plungeF,false,false);
      }
      return;
    }
    if(!ramp||!(drop>EPS)||!(step.helix||step.ramp)){ move.emit(cur().x,cur().y,z,plungeF,false,false); return; }
    if(step.helix){
      var turns=Math.max(1,Math.ceil(drop/(2*Math.PI*R*slope)-1e-9));
      move.follow([{type:'arc',cx:step.helix.x,cy:step.helix.y,r:R,a0:0,sweep:way*2*Math.PI*turns}],z,swing);
      move.follow([{type:'arc',cx:step.helix.x,cy:step.helix.y,r:R,a0:0,sweep:way*2*Math.PI}],z,swing);
      return;
    }
    // Whole strokes there and back, so that every infeed ends where it began.
    var strokes=2*Math.ceil(drop/(2*swingLength(step.ramp)*slope)-1e-9);
    var there=cpPathPart(slLap(step.ramp,slNearest(step.ramp,cur()).s,backwards),0,drop/(strokes*slope)), back=cpPathReverse(there);
    if(strokes>PROGRAM_SEGMENT_LIMIT) throw programBudgetError(ctx.line);
    for(k=1;k<=strokes;k++) move.follow(k%2?there:back,from-drop*k/strokes,swing);
  }
  jobs.forEach(function(track){
    levels.forEach(function(z,k){
      var start=(k?levels[k-1]:surface)+data.Q6;
      function lift(){ move.emit(cur().x,cur().y,Math.max(cur().z,Math.min(high,clearance)),backF,backRapid,true); }
      track.forEach(function(step,i){
        if(!step.jump){ move.follow(step.pieces,z,step.slow?slowF:millF); return; }
        if(i){ // to the next place at the set-up clearance (Q404 = 1)
          lift();
          move.emit(step.jump.x,step.jump.y,cur().z,9999,true,false);
          move.emit(cur().x,cur().y,Math.min(cur().z,start),9999,true,true);
        } else above(step.jump.x,step.jump.y,k);
        plunge(step,z);
      });
      lift();
      move.emit(cur().x,cur().y,high,9999,true,true);
    });
  });
  return res;
}

// Where Cycle 24 touches a loop of the tool center: a tangential arc from the side of
// the area needs a free circle of the radius r beside the loop. free(point) tells
// whether the tool stands there in cleared material. Returns {s, x, y, r, n (to the
// area), t (along the loop)}, the first long piece with the full radius `wanted`.
function slContact(region,loop,d,wanted,free,backwards){
  var best=null, base=0, list=loop.pieces.map(function(p){ var item={p:p,s:base}; base+=p.len; return item; });
  list.sort(function(a,b){ return b.p.len-a.p.len; });
  for(var i=0;i<list.length&&i<100;i++) for(var k=0;k<3;k++){
    var p=list[i].p, u=[0.5,0.25,0.75][k], at=cpPoint(p,u), t=_rcTangent(cpPart(p,u,1),false), n={x:-t.y,y:t.x};
    var room=function(r){ return slDistance({x:at.x+n.x*r,y:at.y+n.y*r},region.pieces,d+r)>=d+r-SL_TOL; };
    var r=wanted;
    if(!room(r)){ // the largest circle that fits
      r=0;
      for(var high=wanted;high-r>1e-4;){ var mid=(r+high)/2; if(room(mid)) r=mid; else high=mid; }
    }
    if(backwards) t={x:-t.x,y:-t.y};
    var open=r>0.01&&[-1,1].every(function(side){ return free({x:at.x+(n.x+side*t.x)*r,y:at.y+(n.y+side*t.y)*r}); });
    if(!best||(open?1:0)-(best.open?1:0)>0||(open===best.open&&r>best.r+1e-3)) best={s:list[i].s+u*p.len,x:at.x,y:at.y,r:r,n:n,t:t,open:open};
    if(open&&r===wanted) return best;
  }
  return best;
}

// Cycle 24 SIDE FINISHING (pp. 300-303): along every contour of the area once, in
// infeeds of Q10 down to Q1, on tangential arcs from and to the side of the area. The
// arcs also descend and rise a little (helix). ctx as for slPocketPlan, with
// rough: {tool, radius} of the last Cycle 22 or null.
function slSidePlan(cy,data,region,ctx){
  var res={moves:[],warnings:[],error:null,errorLine:null,end:null}, R=ctx.effR, d=R+cy.Q14, number=cy.Q438===undefined?-1:cy.Q438;
  function fail(msg){ res.error=msg; return res; }
  function rate(v){ return v==='FAUTO'?ctx.toolCallFeed:v; }
  var move=planMoves(res,ctx), surface=data.Q5, plungeF=rate(cy.Q11), millF=rate(cy.Q12);
  if(data.Q7<surface+data.Q6-1e-6) res.warnings.push('the clearance height Q7 lies below the set-up clearance Q6 above the surface');
  var rough={radius:0}, name='without a rough-out tool (Q438 = 0)'; // p. 303: a tool with the radius 0
  if(number>0){
    var roughTool=ctx.getTool(number);
    if(!roughTool) return fail('the rough-out tool Q438 = '+number+' is not in the tool table');
    rough={radius:(roughTool.R||0)+(roughTool.DR||0)}; name='rough-out tool T'+number;
  } else if(number<0){
    rough=ctx.rough||{radius:R}; name=ctx.rough?'T'+ctx.rough.tool+' of the last Cycle 22':'the current tool, as no Cycle 22 ran before';
  }
  if(!(R>0)||!(d>0)) return fail(slNoFit(d,'the tool','Q14'));
  if(!(d<data.Q3+rough.radius-1e-6)) return fail('tool radius too large: the radius of the tool plus Q14 ('+slMm(d)+
    ') must be smaller than the radius of the rough-out tool plus Q3 of Cycle 20 ('+slMm(data.Q3+rough.radius)+', '+name+') (p. 301)');
  var reached={}, side={d:d,loops:slOffset(region,d,reached)};
  if(!side.loops.length) return fail(slNoFit(d,'the tool','Q14'));
  slWarnUnreached(res,region,reached,d,'Q14','');
  if(data.Q8>0) slRoundLaps(region,side,data.Q8);
  var levels=slDepths(surface,surface+data.Q1,Math.abs(cy.Q10),ctx.line), backwards=slBackwards(cy.Q9,ctx);
  var spare=Math.max(0,data.Q3-cy.Q14), cleared=rough.radius>R&&rough.radius+data.Q3>0?slCleared(region,rough.radius,data.Q3):null;
  function free(q){ return cleared?cleared.left(q,0)<=0.001-R:slDistance(q,region.pieces,R+data.Q3)>=R+data.Q3-0.001; }
  var rest=side.loops.slice();
  while(rest.length){
    var loop=slTake(rest,res.end,function(l,pt){ return slNearest(l,pt).dist; });
    var at=loop.closed?slContact(region,loop,d,R+spare,free,backwards):null, path=slLap(loop,at?at.s:0,backwards);
    var arc=at&&at.r>0.01, first=arc?{x:at.x+(at.n.x-at.t.x)*at.r,y:at.y+(at.n.y-at.t.y)*at.r}:cpPoint(path[0],0);
    var turn=(backwards?-1:1)*Math.PI/2, center=arc&&{x:at.x+at.n.x*at.r,y:at.y+at.n.y*at.r};
    slAbove(move,res,data,first.x,first.y,surface);
    for(var k=0;k<levels.length;k++){
      var z=levels[k], lift=arc?Math.min(data.Q6/25,(k?levels[k-1]:surface)-z):0;
      if(k&&loop.closed) move.emit(first.x,first.y,res.end.z,millF,false,false); // across the free circle
      else if(k) slAbove(move,res,data,first.x,first.y,levels[k-1]);
      move.emit(first.x,first.y,z+lift,plungeF,false,false);
      if(arc) move.follow([{type:'arc',cx:center.x,cy:center.y,r:at.r,a0:Math.atan2(-at.t.y,-at.t.x),sweep:turn}],z,millF);
      move.follow(path,z,millF);
      if(arc) move.follow([{type:'arc',cx:center.x,cy:center.y,r:at.r,a0:Math.atan2(-at.n.y,-at.n.x),sweep:turn}],z+lift,millF);
    }
    move.emit(res.end.x,res.end.y,Math.max(res.end.z,data.Q7),9999,true,true);
  }
  return res;
}

// A place that a path overlap factor above 1 leaves uncut: in a corner the disk of the
// tool on one lap does not reach the next lap. milled: the way of the tool center;
// left (or null): the distance from what a coarse tool cleared.
function slMissed(region,areas,first,stepover,R,milled,left){
  var deepest=0, spot=null;
  (function collect(list){ list.forEach(function(a){ deepest=Math.max(deepest,a.d); collect(a.children); }); })(areas);
  for(var d=first+R+0.05;d<=deepest+R&&!spot;d+=stepover) // just beyond the reach of each lap
    slOffset(region,d).forEach(function(l){
      l.pieces.forEach(function(p){
        if(!spot&&slDistance(p.e,milled,R+0.02)>=R+0.02&&(!left||left(p.e,0.02)>=0.02)) spot=p.e;
      });
    });
  return spot;
}

// One call of Cycles 21 to 24 for the validator and the simulation, as contourTrainRun:
// the same messages at the same rows. data: Cycle 20 or null; ctx as for
// slSidePlan and transform, the active coordinate transformation. rough in the result:
// the tool of a Cycle 22 that machined something.
function slPocketRun(lines,cy,data,contourDef,qVars,ctx){
  var out={problems:[],plan:null}, name='CYCL '+cy.type+': ', failed=false;
  function add(line,sev,msg){ out.problems.push({line:line,sev:sev,msg:msg}); }
  if(!contourDef||!contourDef.labels.length){
    add(ctx.line,'err',name+'no contour \u2014 program CYCL DEF 14 with the labels of the contour subprograms before the cycle call');
    return out;
  }
  if(!data){ add(ctx.line,'err',name+'no contour data \u2014 program CYCL DEF 20 CONTOUR DATA before the cycle call (p. 287)'); return out; }
  var labelLine=contourDef.labelLine!==undefined?contourDef.labelLine:contourDef.line;
  var base=ctx.transform||NO_TRANSFORM, current=base, contours=[];
  contourDef.labels.forEach(function(label){
    // A transformation in a subprogram stays for the following ones (p. 280).
    var c=slContourFromLabels(lines,label,qVars,current);
    if(c.missing){ add(labelLine,'err','Label number not allocated \u2014 LBL '+label+' missing'); failed=true; return; }
    out.problems=out.problems.concat(c.problems);
    current=c.transform;
    if(!c.ok){ failed=true; return; }
    if(c.side!=='RL'&&c.side!=='RR'){
      add(c.sideLine,'err','Contour LBL '+label+': the first block needs RL or RR, which tells a pocket from an island (p. 280)'); failed=true; return;
    }
    if(Math.abs(c.area)<1e-3){ add(c.line,'err','Contour LBL '+label+': the contour encloses no area'); failed=true; return; }
    c.pocket=(c.side==='RL')===(c.area>0);
    if(!sameTransform(base,current)){
      // From the system of the subprogram to that of the cycle call.
      var shift=untransformVector(base,{x:current.t.x-base.t.x,y:current.t.y-base.t.y}), b=base.m, m=current.m;
      var tf={m:[b[0]*m[0]+b[2]*m[2],b[0]*m[1]+b[2]*m[3],b[1]*m[0]+b[3]*m[2],b[1]*m[1]+b[3]*m[3]],
        t:{x:shift.x,y:shift.y,z:0},mirrored:base.mirrored!==current.mirrored};
      c.elements=c.elements.map(function(e){ return placeGeom(tf,e); });
      c.start=transformPoint(tf,c.start);
    }
    contours.push(c);
  });
  if(failed) return out;
  var area=slCombine(contours,cy.type===24);
  out.problems=out.problems.concat(area.problems);
  if(!area.region) return out;
  var plan=(cy.type===24?slSidePlan:slPocketPlan)(cy,data,area.region,ctx);
  plan.warnings.forEach(function(w){ if(w.msg) add(w.line,'warn',name+w.msg); else add(ctx.line,'warn',name+w); });
  if(plan.error){ add(ctx.line,'err',name+plan.error+' \u2014 no cutting path generated'); return out; }
  out.plan=plan;
  if(cy.type===22&&plan.moves.length) out.rough={tool:ctx.tool?ctx.tool.T:0,radius:ctx.effR};
  return out;
}

function applyRadiusCompAnalytic(sub,parseProblems,nominalSub){
  var i=0;
  while(i<sub.length){
    if(sub[i].rc!=='RL'&&sub[i].rc!=='RR'){ i++; continue; }
    var side=sub[i].rc,j=i,held=[];
    while(j<sub.length){
      if(sub[j].rc===side){ j++; continue; }
      // A standalone M3/M8/... block between two compensated contour blocks
      // is a zero-length state event, not the end of RL/RR. Lift it out of the
      // run for the offset calculation and put it back afterwards.
      if(_rcIsHeldMEvent(sub[j])){
        var k=j; while(k<sub.length&&_rcIsHeldMEvent(sub[k])) k++;
        if(k<sub.length&&sub[k].rc===side){ held=held.concat(sub.splice(j,k-j)); continue; }
      }
      break;
    }
    var prev=i>0?sub[i-1]:null,next=j<sub.length?sub[j]:null;
    var newLen=_offsetRunAnalytic(sub,i,j-1,side,prev,next,parseProblems,nominalSub)||0;
    if(held.length) newLen+=_rcReinsertMEvents(sub,i,newLen,held);
    i+=newLen;
  }
}
function _rcIsHeldMEvent(s){ return !!(s&&s.isMseg&&!s.stop&&!s.cycleEvent); }
function _rcReinsertMEvents(sub,start,len,held){
  for(var h=0;h<held.length;h++){
    var ev=held[h],at=start;
    // The event was appended after every segment of its block index, so it
    // goes back after the last offset segment whose index is not greater.
    for(var s=start;s<start+len;s++) if(sub[s].blockIndex<=ev.blockIndex) at=s+1;
    var anchor=at>start?sub[at-1].to:(sub[at]?sub[at].from:ev.from);
    ev.from=_rcPoint(anchor); ev.to=_rcPoint(anchor);
    sub.splice(at,0,ev); len++;
  }
  return held.length;
}

// Joins two offset contour primitives p and q at the nominal corner nominalEnd:
// a tangential corner is snapped, an outside corner gets a transition arc of the
// radius around the corner, an inside corner is trimmed to the intersection.
// Returns {} or {transition} or {error}. RL/RR runs and the contour cycles share it.
function _rcJoin(p,q,nominalEnd,sideSign,radius,srcLine,nominalGeoms,terminalChfDeparture){
  var t1=_rcTangent(p,true),t2=_rcTangent(q,false),cross=_rcCross(t1,t2),dot=_rcDot(t1,t2);
  if(Math.abs(cross)<1e-9&&dot>0){
    var pe=_rcPrimitiveEnd(p),qs=_rcPrimitiveStart(q);
    var snap={x:(pe.x+qs.x)/2,y:(pe.y+qs.y)/2,z:(pe.z+qs.z)/2};
    _rcSetEnd(p,snap); _rcSetStart(q,snap);
    return {};
  }
  if(terminalChfDeparture){
    // A 180-degree CHF immediately before the final compensated line
    // collapses to one nominal point. The last line is then the programmed
    // departure toward R0, not another inside contour corner. Preserve the
    // established legacy-simulator behaviour for this reported compatibility
    // case by leading from the current offset endpoint to that line's offset
    // endpoint. The TNC 640 manual does not explicitly define a 180-degree
    // degenerate CHF departure.
    _rcSetStart(q,_rcPrimitiveEnd(p));
    return {};
  }
  if(sideSign*cross<0){
    var from=_rcPrimitiveEnd(p),to=_rcPrimitiveStart(q);
    var aa0=Math.atan2(from.y-nominalEnd.y,from.x-nominalEnd.x);
    var aa1=Math.atan2(to.y-nominalEnd.y,to.x-nominalEnd.x);
    var tsweep=_rcDirectedAngle(aa0,aa1,cross>0?1:-1);
    return {transition:{type:'arc',kind:'RC-TRANSITION',srcLine:srcLine,cx:nominalEnd.x,cy:nominalEnd.y,r:radius,a0:aa0,sweep:tsweep,z0:from.z,z1:to.z,
      nominalGeoms:nominalGeoms}};
  }
  var candidates=_rcSupportIntersections(p,q),best=null,bestScore=Infinity;
  var rawEnd=_rcPrimitiveEnd(p),rawStart=_rcPrimitiveStart(q);
  for(var ci=0;ci<candidates.length;ci++){
    if(!_rcPointOnPrimitive(candidates[ci],p,1e-5)||!_rcPointOnPrimitive(candidates[ci],q,1e-5)) continue;
    var score=_rcDist2(candidates[ci],rawEnd)+_rcDist2(candidates[ci],rawStart);
    if(score<bestScore){ best=candidates[ci]; bestScore=score; }
  }
  if(!best) return {error:'tool radius too large: the compensated inside contour elements have no valid intersection.'};
  best.z=nominalEnd.z;
  _rcSetEnd(p,best); _rcSetStart(q,best);
  return {};
}

function _offsetRunAnalytic(sub,a,b,side,prevSeg,nextSeg,parseProblems,nominalSub){
  var activation=sub[a]&&sub[a].rcActivation?sub[a]:null;
  if(!activation){
    var unsupported=false;
    for(var ui=a;ui<=b;ui++) if(!sub[ui].rcGeom){ unsupported=true; break; }
    if(unsupported) return _offsetRunPolylineFallback(sub,a,b,side,prevSeg,nextSeg,parseProblems,nominalSub);
    _rcReport(parseProblems,sub[a]?sub[a].srcLine:0,'Radius compensation must be activated in an L or LP block — compensated cutting run rejected.');
    sub.splice(a,b-a+1); return 0;
  }
  var radius=_rcEffectiveRadius(activation);
  if(!(radius>0)){
    _rcReport(parseProblems,activation.srcLine,'Radius compensation active with a non-positive effective tool radius (R+DR = '+radius.toFixed(3)+'mm) — compensated cutting run rejected.');
    sub.splice(a,b-a+1); return 0;
  }
  var groups=[],lastId=null;
  for(var si=a;si<=b;si++){
    var sg=sub[si],id=sg.rcGeom?sg.rcGeom.id:'seg-'+si;
    if(!groups.length||id!==lastId) groups.push({geom:sg.rcGeom,segments:[sg],template:sg,index:groups.length});
    else groups[groups.length-1].segments.push(sg);
    lastId=id;
  }
  var firstGroup=groups[0];
  if(!firstGroup.geom||!firstGroup.template.rcActivation){
    _rcReport(parseProblems,activation.srcLine,'Cannot calculate tool radius compensation at the programmed contour start.',true);
    sub.splice(a,b-a+1); return 0;
  }
  groups.shift();
  if(!groups.length){
    _rcReport(parseProblems,activation.srcLine,'Radius compensation has no following contour element — compensated cutting run rejected.',true);
    sub.splice(a,b-a+1); return 0;
  }
  var sideSign=side==='RL'?1:-1,items=[],xy=[];
  for(var gi=0;gi<groups.length;gi++){
    if(!groups[gi].geom) return _offsetRunPolylineFallback(sub,a,b,side,prevSeg,nextSeg,parseProblems,nominalSub);
    var prim=_rcOffsetGeom(groups[gi].geom,sideSign,radius);
    if(prim&&prim.type==='invalid'){
      _rcReport(parseProblems,prim.srcLine,'tool radius too large: inside contour radius is smaller than the effective tool radius ('+radius.toFixed(3)+'mm).');
      sub.splice(a,b-a+1); return 0;
    }
    var item={group:groups[gi],prim:prim,itemIndex:items.length};
    items.push(item); if(prim&&prim.type!=='vertical'){ xy.push(item); }
  }
  if(!xy.length){
    _rcReport(parseProblems,activation.srcLine,'Cannot calculate tool radius compensation without a following XY contour element.',true);
    sub.splice(a,b-a+1); return 0;
  }
  var transitionAfter={},pieces=[];
  for(var ji=0;ji<xy.length-1;ji++){
    var left=xy[ji],right=xy[ji+1],p=left.prim,q=right.prim;
    var nominalEnd=left.group.geom.to,nominalStart=right.group.geom.from;
    if(_rcDist2(nominalEnd,nominalStart)>1e-8){
      _rcReport(parseProblems,right.group.geom.srcLine,'Cannot calculate tool radius compensation: gap between contour elements.');
      sub.splice(a,b-a+1); return 0;
    }
    var t1=_rcTangent(p,true),t2=_rcTangent(q,false),cross=_rcCross(t1,t2),dot=_rcDot(t1,t2);
    var terminalChfDeparture=Math.abs(cross)<1e-9&&dot<0&&
      ji===xy.length-2&&right.itemIndex===items.length-1&&
      nextSeg&&nextSeg.rc==='R0'&&p.type==='line'&&q.type==='line'&&
      right.group.geom.afterDegenerateChf;
    var joined=_rcJoin(p,q,nominalEnd,sideSign,radius,right.group.geom.srcLine,[left.group.geom,right.group.geom],terminalChfDeparture);
    if(joined.error){
      _rcReport(parseProblems,right.group.geom.srcLine,joined.error);
      sub.splice(a,b-a+1); return 0;
    }
    if(joined.transition) transitionAfter[left.itemIndex]=joined.transition;
    if(right.itemIndex>left.itemIndex+1){
      // A Z move stands at this corner: the elements beside it keep their own Z.
      _rcSetZ(p,true,nominalEnd.z); _rcSetZ(q,false,nominalStart.z);
      if(joined.transition) _rcSetZ(joined.transition,true,nominalEnd.z);
    }
  }
  for(var pi=0;pi<items.length;pi++) if(items[pi].prim.type!=='vertical'){
    pieces.push(items[pi].prim);
    if(transitionAfter[pi]) pieces.push(transitionAfter[pi]);
  }
  if(_rcHasLoop(pieces)){
    _rcReport(parseProblems,activation.srcLine,'tool radius too large: compensation creates a loop in the path of the tool center.');
    sub.splice(a,b-a+1); return 0;
  }
  var out=[],firstStart=_rcPrimitiveStart(xy[0].prim);
  if(items[0].prim.type==='vertical') firstStart.z=activation.to.z; // the plunge follows the approach
  if(activation.apprSpec){
    var apprPlan=_adApproachPlan(activation.apprSpec,activation.from,firstStart,_rcTangent(xy[0].prim,false));
    if(!apprPlan){
      _rcReport(parseProblems,activation.srcLine,'APPR geometry cannot form a tangential transition to the following compensated contour element.');
      sub.splice(a,b-a+1); return 0;
    }
    out=_adEmitPlan(apprPlan,activation,side,{apprSpec:null});
    if(out.length){
      out[0].rcActivation=true;
      out[0].programmedTo=_rcPoint(activation.to);
    }
  } else {
    var approach=_rcCloneSegment(activation,activation.from,firstStart,side,{rcActivation:true,programmedTo:_rcPoint(activation.to),rcGeom:firstGroup.geom});
    if(approach.len>1e-9) out.push(approach);
  }
  if(nominalSub){
    for(var ni=0;ni<items.length;ni++){
      if(items[ni].prim.type==='vertical') continue;
      var nSegs=items[ni].group.segments;
      for(var ns=0;ns<nSegs.length;ns++){
        var nsg=nSegs[ns];
        nominalSub.push({from:_rcPoint(nsg.from),to:_rcPoint(nsg.to),srcLine:nsg.srcLine,blockIndex:nsg.blockIndex,toolNum:nsg.toolNum,rc:side});
      }
    }
  }
  var current=firstStart;
  for(var ii=0;ii<items.length;ii++){
    var it=items[ii];
    if(it.prim.type==='vertical'){
      var vg=it.group.geom;
      var vz={x:current.x,y:current.y,z:vg.to.z};
      if(Math.abs(vz.z-current.z)>1e-9) out.push(_rcCloneSegment(it.group.template,current,vz,side,{rcGeom:vg}));
      current=vz;
    } else {
      _rcEmitPrimitive(out,it.prim,it.group.template,side);
      current=_rcPrimitiveEnd(it.prim);
      if(transitionAfter[ii]){
        _rcEmitPrimitive(out,transitionAfter[ii],it.group.template,side);
        current=_rcPrimitiveEnd(transitionAfter[ii]);
      }
    }
  }
  var departureOut=null;
  if(nextSeg&&nextSeg.depSpec&&out.length){
    var departurePlan=_adDeparturePlan(nextSeg.depSpec,current,_rcTangent(xy[xy.length-1].prim,true));
    if(!departurePlan){
      _rcReport(parseProblems,nextSeg.srcLine,'DEP geometry cannot form a tangential transition from the compensated contour element.');
      departureOut=[];
    } else {
      departureOut=_adEmitPlan(departurePlan,nextSeg,'R0',{depSpec:null});
    }
  }
  checkProgramSegmentCapacity(sub.length-(b-a+1)+out.length,sub[a].srcLine);
  sub.splice.apply(sub,[a,b-a+1].concat(out));
  if(nextSeg&&nextSeg.depSpec){
    var depIndex=a+out.length;
    checkProgramSegmentCapacity(sub.length-1+(departureOut||[]).length,nextSeg.srcLine);
    sub.splice.apply(sub,[depIndex,1].concat(departureOut||[]));
    if(departureOut&&departureOut.length){
      var depEnd=departureOut[departureOut.length-1].to;
      var afterDep=sub[depIndex+departureOut.length];
      if(afterDep){
        var adx=afterDep.to.x-afterDep.from.x,ady=afterDep.to.y-afterDep.from.y;
        afterDep.from=_rcPoint(depEnd);
        if(Math.abs(adx)<1e-9&&Math.abs(ady)<1e-9){
          afterDep.to.x=depEnd.x; afterDep.to.y=depEnd.y; _recalcSegmentLen(afterDep);
          _carryPhysicalXY(sub,depIndex+departureOut.length+1,depEnd.x,depEnd.y);
        } else _recalcSegmentLen(afterDep);
      }
    }
  } else if(nextSeg&&out.length){
    var last=out[out.length-1].to;
    var ndx=nextSeg.to.x-nextSeg.from.x,ndy=nextSeg.to.y-nextSeg.from.y;
    var pureZ=nextSeg.rc==='R0'&&Math.abs(ndx)<1e-9&&Math.abs(ndy)<1e-9;
    nextSeg.from=_rcPoint(last);
    if(pureZ){
      nextSeg.to.x=last.x; nextSeg.to.y=last.y; _recalcSegmentLen(nextSeg);
      _carryPhysicalXY(sub,a+out.length+1,last.x,last.y);
    } else _recalcSegmentLen(nextSeg);
  }
  return out.length;
}

function _applyRadiusCompPolylineFallback(sub, parseProblems, nominalSub){
  _offsetRunPolylineFallback._gouged = {}; // reset fallback diagnostics for this parse
  _offsetRunPolylineFallback._badRadius = {};
  var i=0;
  while(i<sub.length){
    // Skip non-RC segments
    if(!sub[i].rc || sub[i].rc==='' || sub[i].rc==='R0'){ i++; continue; }
    // Find the end of this RC run (same compensation side)
    var side = sub[i].rc; // 'RL' or 'RR'
    var j=i;
    while(j<sub.length && sub[j].rc===side) j++;
    // Run is sub[i..j-1]
    var prevSeg = (i>0) ? sub[i-1] : null;
    var nextSeg = (j<sub.length) ? sub[j] : null;
    var newLen = _offsetRunPolylineFallback(sub, i, j-1, side, prevSeg, nextSeg, parseProblems, nominalSub);
    // offsetRun returns the new number of segments in the run
    i = i + (newLen||0);
  }
}

function _offsetRunPolylineFallback(sub, a, b, side, prevSeg, nextSeg, parseProblems, nominalSub){
  // Build vertex list from the run: V0=seg[a].from, V1=seg[a].to=seg[a+1].from, ...
  // Offset = the tool's reference-point radius R + DR (per-run tool, not global).
  // This positions the tool CENTER; the physical tool shape (cone/ball/flat) in
  // vxCut then removes exactly what it intersects from THAT position — matching
  // real-world cutting. For DRILL/COUNTERSINK, vxCut's cone shape uses R alone
  // (never +DR) — DR's entire effect is this path offset, never double-applied
  // to the cone's own radius.
  // Cone/countersink tools are set up with R≈0.001 (tip reference) in the tool
  // table, so DR alone carries the compensation amount — same convention TOOL CALL
  // uses for CYCL DEF 200/208 (see _cycleR there). DL is then chosen by the
  // operator (DL = -DR/tan(T-ANGLE/2)) so the cone's own sharp edge lands exactly
  // on that offset path.
  var _runTool = getToolByNum(sub[a].toolNum);
  var TR;
  if(_runTool){
    // Effective compensation radius, exactly like the real control:
    //   R (table) + DR (table = physical oversize) + DR (TOOL CALL = programmed
    //   allowance, captured per-segment at parse time as drPgm).
    // Per-segment capture means rough/finish passes that re-call the SAME tool
    // with different DR each keep their own offset. The physical cut (vxCut)
    // uses R + table-DR only, so a positive programmed DR leaves real stock.
    var _drTab = (_runTool.DR||0);
    var _drPgm = (sub[a].drPgm||0);
    // R1: the offset is the ACTUAL effective radius R+DR — no hidden 0.05 mm
    // floor. A 0.001 mm effective tool offsets the path by 0.001 mm.
    TR = _runTool.R + _drTab + _drPgm;
  } else {
    TR = TOOL_R;
  }
  // A non-positive effective radius cannot offset a contour. Report it and
  // remove the invalid compensated run rather than cutting the nominal path.
  if(!(TR > 0)){
    var _erLine = (sub[a] && sub[a].srcLine!=null) ? sub[a].srcLine : 0;
    if(!_offsetRunPolylineFallback._badRadius) _offsetRunPolylineFallback._badRadius = {};
    if(!_offsetRunPolylineFallback._badRadius[_erLine]){
      _offsetRunPolylineFallback._badRadius[_erLine] = true;
      var _erMsg = 'Radius compensation active with a non-positive effective tool radius (R+DR = '+TR.toFixed(3)+'mm) — compensated cutting run rejected.';
      pushParseProblem(parseProblems, {line:_erLine, sev:'err', msg:_erMsg});
      console.warn('Line '+(_erLine+1)+': '+_erMsg);
    }
    sub.splice(a, b-a+1);
    return 0;
  }
  var sgn = (side==='RR') ? -1 : 1; // RL: left normal (+), RR: right normal (-)
  var verts=[]; 
  verts.push({x:sub[a].from.x, y:sub[a].from.y, z:sub[a].from.z});
  for(var k=a;k<=b;k++) verts.push({x:sub[k].to.x, y:sub[k].to.y, z:sub[k].to.z});
  var nv=verts.length;
  if(nv<2) return (b-a+1); // nothing to offset — skip the run unchanged, don't stall the caller

  // Compute unit direction & left-normal of each edge between verts
  var edges=[];
  for(var e=0;e<nv-1;e++){
    var dx=verts[e+1].x-verts[e].x, dy=verts[e+1].y-verts[e].y;
    var L=Math.sqrt(dx*dx+dy*dy);
    if(L<1e-9){ edges.push(null); continue; }
    var ux=dx/L, uy=dy/L;
    edges.push({ux:ux, uy:uy, nx:-uy*sgn, ny:ux*sgn, L:L});
  }

  // The parser tessellates every C/RND/CR/CT primitive into many short line
  // segments, all carrying the source line of the original primitive.  Gouge
  // checks must therefore reason about that whole primitive, not treat the
  // first 2 mm chord of a large arc as an independent short contour edge.
  // Otherwise a perfectly valid L -> large C transition is rejected solely
  // because the display tessellation is fine-grained (Complete Part exposed
  // this with its 25 mm entry arc).
  var edgeGroup=[], primitiveGroups=[];
  var _lastGroup=-1, _lastGroupSrc=null, _lastGroupEdge=-2;
  for(var eg=0;eg<edges.length;eg++){
    if(!edges[eg]){ edgeGroup[eg]=-1; continue; }
    var _egSrc=sub[a+eg].srcLine;
    if(_lastGroup<0 || _egSrc!==_lastGroupSrc || eg!==_lastGroupEdge+1){
      _lastGroup=primitiveGroups.length;
      primitiveGroups.push({srcLine:_egSrc, len:0, startConsume:0, endConsume:0, cornerLine:_egSrc});
    }
    edgeGroup[eg]=_lastGroup;
    primitiveGroups[_lastGroup].len+=edges[eg].L;
    _lastGroupSrc=_egSrc;
    _lastGroupEdge=eg;
  }

  // Offset each vertex; build new point list (may insert corner arcs)
  var out=[]; // {x,y,z}
  var outSeg=[]; // parallel array: which ORIGINAL sub[] index each out[] point's metadata (rapid/feed/...) should come from
  var invalidRun=false;
  // find first/last valid edge
  var firstE=-1, lastE=-1;
  for(var e2=0;e2<edges.length;e2++){ if(edges[e2]){ if(firstE<0) firstE=e2; lastE=e2; } }
  if(firstE<0) return (b-a+1); // degenerate run (e.g. pure Z plunge under RL/RR, no XY motion) — skip, don't stall

  for(var v=0; v<nv; v++){
    // incoming edge = edges[v-1], outgoing edge = edges[v]
    var ein=null, eout=null;
    for(var pe=v-1; pe>=0; pe--){ if(edges[pe]){ ein=edges[pe]; break; } }
    for(var ne=v;   ne<edges.length; ne++){ if(edges[ne]){ eout=edges[ne]; break; } }
    // Which original sub[] segment "owns" this vertex's metadata (rapid, feed, ...):
    // prefer the outgoing edge (the move heading away from this point), else the
    // incoming edge (end vertex). This is what fixes material not being removed
    // when the move that *activates* RL/RR is a rapid (FMAX) plunge — only that
    // one segment should stay rapid; the cutting moves later in the same run must
    // keep their own feed/rapid metadata, not inherit the plunge's.
    var _segTag = eout ? (a+ne) : (ein ? (a+pe) : a);

    if(!ein && eout){
      // start vertex: offset by outgoing normal
      out.push({x:verts[v].x+eout.nx*TR, y:verts[v].y+eout.ny*TR, z:verts[v].z}); outSeg.push(_segTag);
    } else if(ein && !eout){
      // end vertex: offset by incoming normal
      out.push({x:verts[v].x+ein.nx*TR, y:verts[v].y+ein.ny*TR, z:verts[v].z}); outSeg.push(_segTag);
    } else if(ein && eout){
      // interior vertex: mitre between the two offset normals
      var bx=ein.nx+eout.nx, by=ein.ny+eout.ny;
      var bl=Math.sqrt(bx*bx+by*by);
      // cross product of incoming->outgoing to detect convex/concave
      var cross=ein.ux*eout.uy - ein.uy*eout.ux; // >0 left turn, <0 right turn
      var isConvex = (sgn>0) ? (cross < -1e-9) : (cross > 1e-9); // outer corner for this comp side
      if(bl<1e-6){
        // ~180° reversal: just offset by incoming normal
        out.push({x:verts[v].x+ein.nx*TR, y:verts[v].y+ein.ny*TR, z:verts[v].z}); outSeg.push(_segTag);
      } else {
        var mx=bx/bl, my=by/bl;
        var cosHalf = mx*ein.nx + my*ein.ny; // = cos(half turn angle)
        // ── Gouge detection (real TNC: "tool radius too large" error) ──────
        // At a concave corner the offset consumes TR*tan(turn/2) from each
        // adjacent programmed primitive.  Accumulate that consumption at the
        // primitive boundaries; the tool does not fit when the two ends use
        // all of the available primitive length.  Vertices inside one
        // tessellated arc are handled separately by a curvature-radius check.
        if(!isConvex){
          var _sinHalf = Math.sqrt(Math.max(0, 1 - cosHalf*cosHalf));
          var _consume = (cosHalf > 1e-6) ? TR * (_sinHalf/cosHalf) : TR*1e6;
          var _inGroup=edgeGroup[pe], _outGroup=edgeGroup[ne];
          if(_inGroup>=0 && _outGroup>=0 && _inGroup!==_outGroup){
            primitiveGroups[_inGroup].endConsume=Math.max(primitiveGroups[_inGroup].endConsume,_consume);
            primitiveGroups[_outGroup].startConsume=Math.max(primitiveGroups[_outGroup].startConsume,_consume);
            primitiveGroups[_inGroup].cornerLine=sub[a+pe].srcLine;
            primitiveGroups[_outGroup].cornerLine=sub[a+ne].srcLine;
          } else if(_inGroup>=0 && _inGroup===_outGroup && ne===pe+1){
            // Three consecutive points belonging to the same source primitive
            // describe its local curvature.  This reliably rejects a genuine
            // inner arc/fillet whose radius is smaller than the effective tool
            // radius without confusing chord length with feature size.
            var _pa=verts[pe], _pb=verts[pe+1], _pc=verts[ne+1];
            var _ab=Math.hypot(_pb.x-_pa.x,_pb.y-_pa.y);
            var _bc=Math.hypot(_pc.x-_pb.x,_pc.y-_pb.y);
            var _ca=Math.hypot(_pa.x-_pc.x,_pa.y-_pc.y);
            var _twiceArea=Math.abs((_pb.x-_pa.x)*(_pc.y-_pa.y)-(_pb.y-_pa.y)*(_pc.x-_pa.x));
            if(_twiceArea>1e-9){
              var _curveR=(_ab*_bc*_ca)/(2*_twiceArea);
              if(_curveR + 1e-6 < TR){ invalidRun=true; }
            }
          }
        }
        if(cosHalf > 0.9990){
          // Near-tangent junction (arc/straight tangency): use incoming normal exactly
          // Avoids bisector approximation error at RND arc entry/exit points
          out.push({x:verts[v].x+ein.nx*TR, y:verts[v].y+ein.ny*TR, z:verts[v].z}); outSeg.push(_segTag);
        } else if(isConvex){
          // Every non-tangent convex outer corner gets the control-style
          // transitional arc; shallow corners must not silently become mitres.
          var pA={x:verts[v].x+ein.nx*TR,  y:verts[v].y+ein.ny*TR};
          var pB={x:verts[v].x+eout.nx*TR, y:verts[v].y+eout.ny*TR};
          var aA=Math.atan2(pA.y-verts[v].y, pA.x-verts[v].x);
          var aB=Math.atan2(pB.y-verts[v].y, pB.x-verts[v].x);
          var sweep=aB-aA;
          if(sgn>0){ while(sweep>0) sweep-=2*Math.PI; while(sweep<=-2*Math.PI) sweep+=2*Math.PI; }
          else     { while(sweep<0) sweep+=2*Math.PI; while(sweep>=2*Math.PI) sweep-=2*Math.PI; }
          var steps=Math.max(4, Math.ceil(Math.abs(sweep)/(Math.PI/18)));
          for(var s=0;s<=steps;s++){
            var aa=aA+sweep*(s/steps);
            out.push({x:verts[v].x+TR*Math.cos(aa), y:verts[v].y+TR*Math.sin(aa), z:verts[v].z}); outSeg.push(_segTag);
          }
        } else {
          // Concave or shallow corner: mitre — cap at TR*3 to avoid huge spikes at tight angles
          var off=Math.min(TR/Math.max(0.25,cosHalf), TR*3);
          out.push({x:verts[v].x+mx*off, y:verts[v].y+my*off, z:verts[v].z}); outSeg.push(_segTag);
        }
      }
    } else {
      out.push({x:verts[v].x, y:verts[v].y, z:verts[v].z}); outSeg.push(_segTag);
    }
  }

  // A straight/arc primitive may be bounded by inner corners at both ends.
  // Reject only when their required tangential distances overlap (or leave no
  // usable length). Equality is deliberately treated as non-fitting: there is
  // no finite contour interval left between the two compensated transitions.
  for(var pg=0;pg<primitiveGroups.length;pg++){
    var _prim=primitiveGroups[pg];
    if(_prim.startConsume+_prim.endConsume >= _prim.len-1e-6 &&
       _prim.startConsume+_prim.endConsume>1e-9){
      invalidRun=true;
    }
  }

  if(invalidRun){
    var _gLine=(sub[a]&&sub[a].srcLine!=null)?sub[a].srcLine:0;
    if(!_offsetRunPolylineFallback._gouged) _offsetRunPolylineFallback._gouged = {};
    if(!_offsetRunPolylineFallback._gouged[_gLine]){
      _offsetRunPolylineFallback._gouged[_gLine]=true;
      var _gMsg='Inner corner/radius is smaller than the compensation radius ('+TR.toFixed(3)+'mm) — compensated cutting run rejected (tool radius too large).';
      pushParseProblem(parseProblems, {line:_gLine,sev:'err',msg:_gMsg});
      console.warn('Line '+(_gLine+1)+': '+_gMsg);
    }
    sub.splice(a, b-a+1);
    return 0;
  }

  if(nominalSub){
    var nStart = (sub[a] && sub[a].rcActivation) ? a+1 : a;
    for(var nk=nStart;nk<=b;nk++){
      var nOrig=sub[nk];
      nominalSub.push({from:{x:nOrig.from.x,y:nOrig.from.y,z:nOrig.from.z},to:{x:nOrig.to.x,y:nOrig.to.y,z:nOrig.to.z},srcLine:nOrig.srcLine,blockIndex:nOrig.blockIndex,toolNum:nOrig.toolNum,rc:side});
    }
  }

  // Rewrite the run's segments to follow the offset point list.
  // We have (b-a+1) original segments and 'out' has >= nv points.
  // Rebuild: replace segment endpoints, distributing extra arc points.
  // Connect boundaries: prev segment's 'to' → first offset point;
  // next segment's 'from' → last offset point (avoids jump/gouge at R0 transition).
  if(prevSeg && out.length>0){ prevSeg.to = {x:out[0].x, y:out[0].y, z:out[0].z}; var pdx=prevSeg.to.x-prevSeg.from.x,pdy=prevSeg.to.y-prevSeg.from.y,pdz=prevSeg.to.z-prevSeg.from.z; prevSeg.len=Math.sqrt(pdx*pdx+pdy*pdy+pdz*pdz); }
  if(nextSeg && out.length>0){
    var lp=out[out.length-1];
    var _nextDx=nextSeg.to.x-nextSeg.from.x, _nextDy=nextSeg.to.y-nextSeg.from.y;
    var _pureZCancel=nextSeg.rc==='R0' && Math.abs(_nextDx)<1e-9 && Math.abs(_nextDy)<1e-9;
    nextSeg.from = {x:lp.x, y:lp.y, z:lp.z};
    if(_pureZCancel){
      // R0 changes compensation state but a Z-only block has no lateral motion
      // with which to return the physical tool centre to the nominal contour.
      // Keep the retract vertical at the last compensated XY and carry that
      // real position through later Z/state-only segments. The first later XY
      // move can then perform the normal lead-out to its programmed target.
      nextSeg.to.x=lp.x; nextSeg.to.y=lp.y;
      _recalcSegmentLen(nextSeg);
      _carryPhysicalXY(sub, b+2, lp.x, lp.y);
    } else {
      _recalcSegmentLen(nextSeg);
    }
  }
  return rebuildRunSegments(sub, a, b, out, outSeg);
}

function _recalcSegmentLen(seg){
  var dx=seg.to.x-seg.from.x, dy=seg.to.y-seg.from.y, dz=seg.to.z-seg.from.z;
  seg.len=Math.sqrt(dx*dx+dy*dy+dz*dz);
}

function _carryPhysicalXY(sub, start, x, y){
  for(var i=start;i<sub.length;i++){
    var seg=sub[i];
    var dx=seg.to.x-seg.from.x, dy=seg.to.y-seg.from.y;
    seg.from={x:x,y:y,z:seg.from.z};
    if(Math.abs(dx)<1e-9 && Math.abs(dy)<1e-9){
      seg.to.x=x; seg.to.y=y;
      _recalcSegmentLen(seg);
      continue;
    }
    // First programmed XY move after the Z-only cancellation: start from the
    // actual carried position and lead out to the nominal programmed target.
    _recalcSegmentLen(seg);
    break;
  }
}

function rebuildRunSegments(sub, a, b, out, outSeg){
  // Replace sub[a..b] with new segments connecting consecutive 'out' points,
  // preserving per-segment metadata (feed, rapid, rc, toolNum...). Each new
  // segment pulls its metadata from the ORIGINAL sub[] segment it actually
  // came from (outSeg[p]), not blindly from sub[a] — otherwise a rapid
  // (FMAX) move that merely *activates* RL/RR would make every later
  // cutting move in the same run inherit rapid=true and silently stop
  // removing material.
  var newSegs=[];
  for(var p=0;p<out.length-1;p++){
    var f=out[p], t=out[p+1];
    var dx=t.x-f.x, dy=t.y-f.y, dz=t.z-f.z;
    var len=Math.sqrt(dx*dx+dy*dy+dz*dz);
    if(len<1e-9) continue;
    var meta = sub[outSeg[p]] || sub[a];
    newSegs.push({
      from:{x:f.x,y:f.y,z:f.z}, to:{x:t.x,y:t.y,z:t.z},
      rapid:meta.rapid, feed:meta.feed, spindleS:meta.spindleS, spindleOn:meta.spindleOn,
      spindleDir:meta.spindleDir, threadHand:meta.threadHand||0,
      coolantOn:meta.coolantOn, len:len, blockIndex:meta.blockIndex, srcLine:meta.srcLine,
      rc:meta.rc, toolNum:meta.toolNum, pendingDef:meta.pendingDef,
      safeRetract:!!meta.safeRetract, ensureVisible:!!meta.ensureVisible,
      dlPgm:meta.dlPgm||0, drPgm:meta.drPgm||0,
      cc:meta.cc||null, cycleType:meta.cycleType||0, qSnapId:meta.qSnapId||0,
      originLine:meta.originLine!==undefined?meta.originLine:meta.srcLine
    });
    if(meta.trans) newSegs[newSegs.length-1].trans=meta.trans;
  }
  // Splice newSegs into sub in place of [a..b]
  var args=[a, (b-a+1)].concat(newSegs);
  checkProgramSegmentCapacity(sub.length-(b-a+1)+newSegs.length,sub[a].srcLine);
  Array.prototype.splice.apply(sub, args);
  return newSegs.length;
}

var _refineJob = null;

function cancelRefine(){
  _refineJob = null; // Invalidate even callbacks already queued before terminate().
  if(typeof _refineWorker!=='undefined' && _refineWorker){
    _refineWorker.terminate();
    _refineWorker=null;
  }
  if(typeof _hideRefineIndicator==='function') _hideRefineIndicator();
  var btn=document.getElementById('refineBtnCanvas');
  if(btn){ btn.disabled=false; btn.textContent=refineButtonText(); }
}

function isCurrentRefine(job){
  return !!job && _refineJob===job && job.prog===prog && job.vx===VX &&
    job.index===subIndex && job.progress===subProgress &&
    !(typeof dirty!=='undefined' && dirty);
}

// ?perf=1 replaces the text with the timing (for phone tests): both together do
// not fit a phone's one-line status bar.
function _refineDoneText(job,where){
  if(typeof location!=='undefined' && /[?&]perf=1(&|$)/.test(location.search||''))
    return 'Refined in '+((Date.now()-job.started)/1000).toFixed(1)+' s ('+where+')';
  return 'Precise mesh ready \u2014 '+prog.totalBlocks+' simulation steps';
}

// The synchronous fallback freezes the page, so say so and let it paint first.
function _fallbackRefine(data, job){
  _showRefineIndicator('Refining without worker\u2026');
  if(typeof setTimeout==='function') setTimeout(function(){ if(!_refineIsStale(job)) _runRefineMainThread(data, job); }, 50);
  else _runRefineMainThread(data, job);
}

// True when the job can no longer be applied. If it is still the active one (the
// program was edited meanwhile), release the indicator and the button as well.
function _refineIsStale(job){
  if(isCurrentRefine(job)) return false;
  if(_refineJob===job) cancelRefine();
  return true;
}

function triggerRefine(){
  if(!VX || !prog) return;
  cancelRefine();
  var job={prog:prog,vx:VX,index:subIndex,progress:subProgress,started:Date.now()};
  _refineJob=job;
  var btn = document.getElementById('refineBtnCanvas');
  if(btn){ btn.disabled=true; btn.textContent='\u29d7 Refining\u2026'; }
  _showRefineIndicator('Refining mesh\u2026');
  updateStatus('\u2699\ufe0f Initialising refine\u2026', false);

  var min = prog.blkMin, max = prog.blkMax;
  var w = max.x-min.x, d = max.y-min.y, h = max.z-min.z;
  var hiPlan=planRefineVoxelGrid(w,d,h,VX_QUALITY);
  if(!hiPlan){
    if(btn){ btn.disabled=false; btn.textContent=refineButtonText(); }
    _hideRefineIndicator();
    updateStatus('Refine could not plan a valid voxel grid', false);
    return;
  }
  var nx=hiPlan.nx, ny=hiPlan.ny, nz=hiPlan.nz;
  var dx = w/(nx-1), dy = d/(ny-1), dz = h/(nz-1);
  // Edge lines (render3d) sample one cell of the mesh on screen apart.
  VX.refineCell = Math.max(dx, dy, dz);

  // Build tools map
  var toolsMap = {};
  // Table values only — physical tool. Programmed TOOL CALL deltas travel
  // per-segment (dlPgm) in subArr; DR(pgm) is already baked into the offset path.
  toolLibrary.forEach(function(t){ if(t&&t.T) toolsMap[t.T]={TYPE:(t.TYPE||inferToolType(t)),R:(t.R>=0?t.R:5),R2:t.R2||0,T_ANGLE:t.T_ANGLE||0,LCUTS:t.LCUTS||99999,L:t.L||0,DL:t.DL||0,DR:(t.DR||0),DR2:(t.DR2||0)}; });

  // Serialize sub[] — only what worker needs
  var executedCount = (mode==='idle'||mode==='done') ? (subIndex>0?subIndex:sub.length) : subIndex;
  if(mode==='done') executedCount=sub.length;
  var subArr = prog.sub.slice(0,executedCount).map(function(sm){
    return {from:{x:sm.from.x,y:sm.from.y,z:sm.from.z},to:{x:sm.to.x,y:sm.to.y,z:sm.to.z},rapid:!!sm.rapid,spindleOn:!!sm.spindleOn,isMseg:!!sm.isMseg,cycleEvent:!!sm.cycleEvent,toolNum:sm.toolNum||1,len:sm.len||0,dlPgm:sm.dlPgm||0};
  });

  // Try Worker first, fall back to main-thread chunked if blocked (e.g. sandboxed iframe)
  if(_refineWorker){ _refineWorker.terminate(); _refineWorker=null; }

  var _refineData = {
    type:'refine', min:min, max:max,
    nx:nx, ny:ny, nz:nz, dx:dx, dy:dy, dz:dz,
    subArr:subArr,
    blkCyl:prog.blkCyl||null, tools:toolsMap, palette:TOOL_CUT_COLORS.length
  };

  var _workerOk = false;
  try {
    var _wb = new Blob([REFINE_WORKER_CODE], {type:'application/javascript'});
    var _wu = URL.createObjectURL(_wb);
    var _w = new Worker(_wu);
    URL.revokeObjectURL(_wu);
    _w.onmessage = function(e){
      if(_refineIsStale(job) || _refineWorker!==_w) return;
      var msg = e.data;
      if(msg.type==='progress'){
        updateStatus('\u2699\ufe0f Refining\u2026 '+msg.pct+'%', false);
        _showRefineIndicator('Refining mesh\u2026 '+msg.pct+'%');
      } else if(msg.type==='done'){
        _w.terminate();
        _refineWorker=null;
        _refineJob=null;
        _applyRefinedMesh(new Float32Array(msg.verts), new Float32Array(msg.norms), new Int32Array(msg.colors));
        var btn2=document.getElementById('refineBtnCanvas');
        if(btn2){ btn2.disabled=false; btn2.textContent='\u2713 Refined'; }
        _hideRefineIndicator();
        updateStatus(_refineDoneText(job,'worker'), false);
      }
    };
    _w.onerror = function(err){
      if(_refineIsStale(job) || _refineWorker!==_w) return;
      _w.terminate();
      // Worker blocked (sandbox) — fall back to main thread
      _refineWorker=null;
      _fallbackRefine(_refineData, job);
    };
    _refineWorker = _w;
    _w.postMessage(_refineData, []);
    _workerOk = true;
  } catch(e) {
    // Blob URL blocked — run on main thread
  }
  if(!_workerOk){
    if(_refineWorker){ _refineWorker.terminate(); _refineWorker=null; }
    _fallbackRefine(_refineData, job);
  }
}

function resetState(){
  cancelRefine();
  if(typeof _cancelActiveATC==='function') _cancelActiveATC(); // before placeTool(), which waits for the change
  window._collisionActive=false;
  var statusEl=document.getElementById('statusMsg');
  if(statusEl){ statusEl.style.color=''; statusEl.style.fontWeight=''; }
  subIndex = 0; subProgress = 0; mode='idle';
  if(sub.length){ toolPos = {x:sub[0].from.x, y:sub[0].from.y, z:sub[0].from.z}; }
  else if(prog){ toolPos = {x:prog.start.x, y:prog.start.y, z:prog.start.z}; }
  if(THREE_OK){ bufClear(feedBuf); bufClear(rapidBuf); placeTool(); }
  updateStatus('Ready — press Run', false);
  var rbb=document.getElementById('refineBtnCanvas'); if(rbb){ rbb.style.display='none'; }
  var _tb=document.getElementById('activeToolBadge'); if(_tb){ _tb.style.display='none'; }
  clearSimInfoPanel();
  activeSrcLine=-1; highlightActiveLine(-1);
  if(typeof curView!=='undefined' && curView==='tools') renderToolsTab();
  // sync currentToolNum and tool mesh with program's first TOOL CALL
  if(sub && sub.length){
    var firstTool = sub[0].toolNum||1;
    if(firstTool !== currentToolNum){ currentToolNum=firstTool; var _ft=getToolByNum(firstTool); TOOL_R=_ft ? Math.max(0.1,_ft.R+((inferToolType(_ft)==='MILL')?(_ft.DR||0):0)) : 5; if(toolGroup) buildToolMesh(); }
  }
  atcAnim = null;
  if(typeof _advanceCarry!=='undefined') _advanceCarry = 0; // a new run starts on time
  if(typeof _bpConsumedBlockIndex!=='undefined') _bpConsumedBlockIndex = -1;
  if(atcArm) atcArm.visible=false;
  if(pendingToolGroup) pendingToolGroup.visible=false;
  pendingToolNum = 0;
  updatePos();
  if(typeof updateScrubberUI==='function') updateScrubberUI();
}

function updateATC(dt){
  if(!atcAnim || !toolGroup) return;
  // The change takes about 1.5 s at 1x and scales with the speed buttons like
  // the rest of the program; 0.15 s keeps it visible at the highest speeds.
  var _atcScale = (typeof simTimeScale==='function') ? simTimeScale() : 1;
  var spd = Math.min(0.65 * _atcScale, 1/0.15);
  atcAnim.t = Math.min(1, atcAnim.t + dt * spd);
  var t  = atcAnim.t;
  var ig = atcAnim.inGroup;
  var cx = atcAnim.cornerX, cy = atcAnim.cornerY, cz = atcAnim.cornerZ;

  if(t < 0.45){
    // outgoing moves from work pos to corner
    var p = easeInOut(t / 0.45);
    toolGroup.position.x = atcAnim.outX + (cx - atcAnim.outX) * p;
    toolGroup.position.y = atcAnim.outY + (cy - atcAnim.outY) * p;
    toolGroup.position.z = atcAnim.outZ + (cz - atcAnim.outZ) * p;
    // incoming waits at corner
    if(ig) ig.position.set(cx, cy, cz);

  } else if(t < 0.55){
    // both at corner — swap
    toolGroup.position.set(cx, cy, cz);
    if(!atcAnim.swapped){
      atcAnim.swapped = true;
      if(ig){ scene.remove(ig); atcAnim.inGroup = null; }
      currentToolNum = atcAnim.toT;
      var nt2 = getToolByNum(atcAnim.toT); if(nt2) TOOL_R = Math.max(0.1, nt2.R + ((inferToolType(nt2)==='MILL')?(nt2.DR||0):0));
      buildToolMesh();
      toolGroup.position.set(cx, cy, cz);
    }

  } else {
    // new tool moves from corner to work pos
    var p3 = easeInOut((t - 0.55) / 0.45);
    toolGroup.position.x = cx + (atcAnim.endX - cx) * p3;
    toolGroup.position.y = cy + (atcAnim.endY - cy) * p3;
    toolGroup.position.z = cz + (atcAnim.endZ - cz) * p3;
    if(t >= 1){
      atcAnim = null;
      placeTool();
    }
  }
}

function buildToolMesh(){
  // clear existing children
  while(toolGroup.children.length) toolGroup.remove(toolGroup.children[0]);


  // use currentToolNum (set by simulation) or TOOL_R
  var activeToolNum = currentToolNum || 1;
  var t = getToolByNum(activeToolNum) || null;

  var R       = t ? t.R      : TOOL_R;
  var R2      = t ? (t.R2||0): 0;
  var L       = t ? t.L      : 50;
  var TANGLE  = t ? (t.T_ANGLE||0) : 0;
  // Tool color from TOOL_CUT_COLORS based on tool number
  var shaftColor = getToolColor3(activeToolNum);

  // Update global TOOL_R
  // Physical tool only: table deltas describe the real tool (so they resize the
  // mesh); TOOL CALL deltas offset the PATH, not the tool, so they must not.
  // DR still doesn't reshape DRILL/COUNTERSINK (path/tip-reference convention).
  var _ttypeMesh = t ? inferToolType(t) : 'MILL';
  var DR = t ? (t.DR||0) : 0;
  if(_ttypeMesh!=='MILL') DR = 0;
  var DL = t ? (t.DL||0) : 0;
  TOOL_R = Math.max(0.1, R + DR);
  var Rcomp = TOOL_R;
  var Lcomp = Math.max(1,   (L + DL) / 2); // show half length in viewport

  var shaftMat  = new THREE.MeshPhongMaterial({color:0xcfd3da, shininess:80, specular:0x666666});
  var cuttingMat= new THREE.MeshPhongMaterial({color:shaftColor, shininess:90, specular:0x888888});
  var tipMat    = new THREE.MeshPhongMaterial({color:0x888888, shininess:60, specular:0x444444});
  var seg = 32;

  // ── Shank (upper, grey) ─────────────────────────────────────
  // shank = top portion above cutting length
  var LCUTS = t ? (t.LCUTS||Lcomp*0.4) : Lcomp*0.4;
  LCUTS = Math.min(LCUTS, Lcomp);
  var shankLen = Math.max(1, Lcomp - LCUTS);

  var shankGeo = new THREE.CylinderGeometry(Rcomp*0.85, Rcomp*0.85, shankLen, seg);
  shankGeo.rotateX(Math.PI/2);
  shankGeo.translate(0, 0, LCUTS + shankLen/2);
  toolGroup.add(new THREE.Mesh(shankGeo, shaftMat));

  // ── Cutting flute area ───────────────────────────────────────
  if(R2 > 0 && R2 <= R){
    // Match the physical cutting profile, including measured corner delta.
    // Nominal ball/torus classification stays consistent with live and Refine.
    var cornerR=Math.max(0.01,R2+(t ? (t.DR2||0) : 0));
    var isBall=R2>=R;
    var coreR=isBall ? 0 : Rcomp-cornerR;
    var profile=[new THREE.Vector2(0,0)];
    if(coreR>0) profile.push(new THREE.Vector2(coreR,0));
    var cornerHeight=Math.min(cornerR,LCUTS);
    var endAngle=Math.acos(1-cornerHeight/cornerR);
    for(var pi=1;pi<=16;pi++){
      var angle=endAngle*pi/16;
      profile.push(new THREE.Vector2(coreR+cornerR*Math.sin(angle),cornerR*(1-Math.cos(angle))));
    }
    // Above the rounded corner, the cutting body has the physical tool radius.
    if(LCUTS>cornerR){
      profile.push(new THREE.Vector2(Rcomp,cornerR));
      profile.push(new THREE.Vector2(Rcomp,LCUTS));
    }
    profile.push(new THREE.Vector2(0,LCUTS));
    var roundedGeo=new THREE.LatheGeometry(profile,seg);
    roundedGeo.rotateX(Math.PI/2); // Lathe Y axis becomes the tool's Z axis.
    toolGroup.add(new THREE.Mesh(roundedGeo,cuttingMat));

  } else if(TANGLE > 0 && TANGLE <= 180){
    var halfAngleRad = (TANGLE/2) * Math.PI/180;
    if(_ttypeMesh==='DRILL'){
      // Drill / reamer / center drill: point widens from the tip up to the tool's
      // REAL radius R (Rcomp, no DR), then a cylindrical body up to LCUTS (flute length).
      var pointDepth = Math.min(LCUTS, Math.max(0.05, Rcomp / Math.tan(halfAngleRad)));
      var coneGeoD = new THREE.CylinderGeometry(Rcomp, 0, pointDepth, seg);
      coneGeoD.rotateX(Math.PI/2);
      coneGeoD.translate(0, 0, pointDepth/2);
      toolGroup.add(new THREE.Mesh(coneGeoD, cuttingMat));

      var bodyLen4 = LCUTS - pointDepth;
      if(bodyLen4 > 0.05){
        var bodyGeo4 = new THREE.CylinderGeometry(Rcomp, Rcomp, bodyLen4, seg);
        bodyGeo4.rotateX(Math.PI/2);
        bodyGeo4.translate(0, 0, pointDepth + bodyLen4/2);
        toolGroup.add(new THREE.Mesh(bodyGeo4, cuttingMat));
      }
    } else {
      // Countersink / chamfer: Rcomp (R+DR) is the tool's OWN tip radius — ≈0 for
      // a sharp point, or a real value for a flat/truncated tip (frustum). The cone
      // surface starts at Rcomp and widens upward; PHYSICAL max diameter is defined
      // by angle + cutting-edge height (LCUTS), independent of Rcomp.
      var coneH = LCUTS;                                  // cutting cone height = cutting edge length
      var coneMaxR = coneH * Math.tan(halfAngleRad);      // physical max radius at top of cutting edge
      coneMaxR = Math.max(coneMaxR, 0.2, Rcomp + 0.05);

      // Physical (visible) height: the flat tip is already "buried" apexOffset
      // above the imaginary sharp apex, so less height remains to reach coneMaxR.
      var apexOffset = Rcomp / Math.tan(halfAngleRad);
      var frustumH = Math.max(0.15, coneH - apexOffset);

      // Frustum — flat tip (radius Rcomp) at Z=0, full width (coneMaxR) at Z=frustumH
      var coneGeo = new THREE.CylinderGeometry(coneMaxR, Rcomp, frustumH, seg);
      coneGeo.rotateX(Math.PI/2);
      coneGeo.translate(0, 0, frustumH/2);
      toolGroup.add(new THREE.Mesh(coneGeo, cuttingMat));
    }

  } else {
    // Flat end mill — closed cylinder (caps included)
    var fluteGeo = new THREE.CylinderGeometry(Rcomp, Rcomp, LCUTS, seg, 1, false);
    fluteGeo.rotateX(Math.PI/2);
    fluteGeo.translate(0, 0, LCUTS/2);
    toolGroup.add(new THREE.Mesh(fluteGeo, cuttingMat));
  }

  // ── Tool holder collar ───────────────────────────────────────
  var collarGeo = new THREE.CylinderGeometry(Rcomp*1.4, Rcomp*1.4, 4, seg);
  collarGeo.rotateX(Math.PI/2);
  collarGeo.translate(0, 0, Lcomp + 2);
  toolGroup.add(new THREE.Mesh(collarGeo, shaftMat));
}

// Shank/holder contact carried across consecutive feed segments (see vxCut).
var _cutContact = {tool:0, pending:[], active:0, confirmed:0, touched:false};
function resetCutContact(){ _cutContact = {tool:0, pending:[], active:0, confirmed:0, touched:false}; }

function commitSeg(sm){
  if(THREE_OK){ bufAppend(sm.rapid?rapidBuf:feedBuf, sm.from, sm.to); }
  // Update M state only from dedicated M segments (len=0.001 and no movement)
  if(sm.isMseg){
    currentSpindleOn = !!sm.spindleOn;
    currentCoolantOn = !!sm.coolantOn;
    // currentSpindle keeps last S value — only display changes
  }
  // TOOL DEF — show pending tool from segment's pendingDef
  if(sm.pendingDef && sm.pendingDef !== pendingToolNum){
    pendingToolNum = sm.pendingDef;
    if(THREE_OK && prog) showPendingTool(sm.pendingDef);
  }
  if(sm.toolNum && sm.toolNum !== currentToolNum){
    currentSpindleOn = false;
    currentCoolantOn = false;
    if(!(typeof _simSeeking!=='undefined' && _simSeeking)){
      startATC(currentToolNum, sm.toolNum);
    }
    currentToolNum = sm.toolNum;
    pendingToolNum = 0;
  } else if(sm.toolNum){
    currentToolNum = sm.toolNum;
  }
  if(sm.cycleEvent) return;
  var _ct = getToolByNum(currentToolNum);
  // Z shift of the cut: ONLY the TOOL CALL DL (programmed allowance), taken
  // per-segment (sm.dlPgm). Table DL is the MEASURED length delta — the
  // control fully compensates it (L+DL), so it never shows on the workpiece.
  var _dl = sm.dlPgm || 0;
  var _ttype = _ct ? inferToolType(_ct) : 'MILL';
  // Physical cutting shape = tool table only. Table DR describes the real
  // oversize of a MILL tool (so it DOES cut wider); TOOL CALL DR is a pure
  // PATH offset (applied in offsetRun / cycles) and must never reshape the
  // cut — that's exactly how the control behaves ("the simulated tool size
  // remains the same"). DR2 (table) is the physical corner-radius delta.
  var _drTab = (_ttype==='MILL' && _ct) ? (_ct.DR||0) : 0;
  var _dr2Tab = _ct ? (_ct.DR2||0) : 0;
  var _shape = null;
  var _lcuts = (_ct && _ct.LCUTS) || 99999; // no value: no shank, as in Refine
  if(_ct && _ct.R2 > 0 && _ct.R2 < _ct.R){
    _shape = {type:'torus', r2:Math.max(0.01, _ct.R2 + _dr2Tab), lcuts:_lcuts};
  } else if(_ct && _ct.R2 > 0 && _ct.R2 >= _ct.R){
    var _r2p = Math.max(0.01, _ct.R2 + _dr2Tab); // physical ball radius
    _shape = {type:'ball', r2:_r2p, r2orig:_r2p, lcuts:_lcuts};
  } else if(_ct && _ct.T_ANGLE > 0){
    _shape = {type:'cone', angle:_ct.T_ANGLE, mode:(_ttype==='DRILL'?'drill':'countersink'), lcuts:_lcuts};
  } else {
    _shape = {type:'flat', lcuts:_lcuts};
  }
  var _toolR = (_ct ? _ct.R : TOOL_R) + _drTab;
  // The tool table fixes LCUTS of a full ball nose to R2 (no input), so there it
  // says nothing about the flutes and must not raise shank collisions.
  _shape.lcutsAuto = _shape.type==='ball' && _lcuts <= _ct.R2;
  var _lcomp = _ct && _ct.L>0 ? _ct.L + (_ct.DL||0) : 0;
  if(VX && _lcomp>0 && Math.min(sm.from.z,sm.to.z)+_dl+_lcomp<VX.maxZ){
    // Holder collar as drawn by buildToolMesh, from the gauge length L+DL upwards;
    // left out when it stays above the stock, which spares a test per cut layer.
    _shape.lcomp = _lcomp;
    _shape.holderR = 1.4*(_shape.type==='cone' && _shape.mode!=='drill' ? Math.max(_toolR, _lcuts*Math.tan(_ct.T_ANGLE*Math.PI/360)) : _toolR);
  }
  if(sm.rapid || _cutContact.tool!==currentToolNum){ resetCutContact(); _cutContact.tool=currentToolNum; }
  // Check all rapid directions and feed motion with a stopped spindle.
  if(VX && !sm.isMseg && (sm.rapid || !sm.spindleOn)){
    var cellSize=Math.min(VX.dx,VX.dy,VX.dz);
    var steps=Math.max(2,Math.ceil(sm.len/cellSize));
    for(var si=0;si<=steps;si++){
      var t=si/steps;
      var cx=sm.from.x+(sm.to.x-sm.from.x)*t;
      var cy=sm.from.y+(sm.to.y-sm.from.y)*t;
      var cz=sm.from.z+(sm.to.z-sm.from.z)*t;
      if(vxCollides(cx,cy,cz + _dl,_toolR,_shape)){
        rapidCollision(sm, cx, cy, cz);
        break;
      }
    }
  }
  if(VX && !sm.rapid && sm.spindleOn && !sm.isMseg){
    var cellSize=Math.min(VX.dx,VX.dy);
    var steps=Math.max(2, Math.ceil(sm.len/cellSize*1.5));
    if(sm.threadHand || (_ct && _ct.RCUTS===0)) plungeWarnings(sm, _ct, _toolR, _dl);
    _cutContact.touched=false;
    for(var si=0;si<=steps;si++){
      var t=si/steps;
      var cx=sm.from.x+(sm.to.x-sm.from.x)*t;
      var cy=sm.from.y+(sm.to.y-sm.from.y)*t;
      var cz=sm.from.z+(sm.to.z-sm.from.z)*t;
      vxCut(cx, cy, cz + _dl, _toolR, _shape, _cutContact);
      if(_cutContact.confirmed){
        toolBodyCollision(_cutContact.confirmed, sm, _shape, cx, cy, cz);
        _cutContact.confirmed=0;
      }
    }
    if(!_cutContact.touched) _cutContact.active=0; // the body is clear of the stock again
  }
}

// Program rows, active labels, and logical block numbers, rebuilt only when
// the text changes: playback and breakpoints ask for them every frame.
var _rowsCache = {src:null, rows:[], lbl:[], blockNo:[], last:null};
function _programRows(){
  var src = codeEl.value;
  if(_rowsCache.src!==src){
    var rows = src.split('\n'), lbl = [], blockNo = [], active = null;
    var model = (typeof analyzeProgramRows === 'function') ? analyzeProgramRows(rows) : null;
    for(var i=0;i<rows.length;i++){
      var u = rows[i].trim().replace(/;.*$/,'').trim().toUpperCase();
      // Expanded CALL LBL body blocks deliberately point at the CALL line so the
      // editor highlights the instruction that started the subprogram. That line
      // is outside the LBL body, therefore recover its explicit target first.
      var call = u.match(/^CALL\s+LBL\s*(\d+|"[^"]*")/);
      if(/^LBL\s+0/.test(u)) active = null;
      else { var m = u.match(/^LBL\s*(\d+|"[^"]*")/); if(m) active = m[1]; }
      lbl.push(call ? call[1] : active);
      var mr = model && model.rows[i];
      blockNo.push(mr && mr.blockNo !== null ? mr.blockNo : i);
    }
    _rowsCache = {src:src, rows:rows, lbl:lbl, blockNo:blockNo, last:active};
  }
  return _rowsCache;
}

function getLblAtLine(srcLine){
  if(!codeEl || typeof srcLine!=='number' || !(srcLine>=0)) return null;
  var c = _programRows();
  return srcLine<c.lbl.length ? c.lbl[srcLine] : c.last;
}

function getBlockNoAtLine(srcLine){
  if(!codeEl || typeof srcLine!=='number' || !(srcLine>=0)) return -1;
  var c = _programRows();
  if(!c.blockNo.length) return -1;
  return srcLine<c.blockNo.length ? c.blockNo[srcLine] : c.blockNo[c.blockNo.length-1];
}
