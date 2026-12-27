

// ---- Version: single source of truth (see NOTES.md "Versioning") ----
// Feeds the header badge, the About popup, and the bug-report info.
var APP_VERSION = '1.017';
(function(){
  var b = document.getElementById('verBadge');
  if(b) b.textContent = 'v' + APP_VERSION + ' · 3D';
})();

/* Core owns all Learn markup. The web host only synchronizes the editor chrome
   that sits outside #learnPanel, so no rendered lesson DOM is moved or rebuilt. */
window.learnHostUpdate = function(){
  var open = typeof LEARN !== 'undefined' && LEARN.open;
  var active = open && LEARN.lesson >= 0 && LEARN.task >= 0;
  document.body.classList.toggle('learn-desktop-open', open);
  document.body.classList.toggle('learn-desktop-practice', active);

  var head = document.getElementById('learnAnswerHead');
  var code = document.getElementById('code');
  if(code){
    if(active) code.setAttribute('aria-describedby', 'learnAnswerTitle learnAnswerDirection');
    else code.removeAttribute('aria-describedby');
  }
  if(!head) return;
  head.setAttribute('aria-hidden', active ? 'false' : 'true');
  if(!active) return;

  var lesson = LESSONS[LEARN.lesson];
  var task = lesson && lesson.tasks[LEARN.task];
  var kicker = document.getElementById('learnAnswerKicker');
  var title = document.getElementById('learnAnswerTitle');
  var direction = document.getElementById('learnAnswerDirection');
  if(kicker) kicker.textContent = t('learn.question', 'QUESTION') + ' '
    + (LEARN.task + 1) + '/' + lesson.tasks.length;
  if(title) title.innerHTML = task ? task.prompt : '';
  var answerHint = typeof learnAnswerHint === 'function' ? learnAnswerHint() : '';
  if(direction) direction.textContent = (answerHint ? answerHint + ' ' : '')
    + t('learn.answerThenCheck', 'After writing your answer, press Check.');
};

// ===== constants.js =====
// TNC Sim — Constants: CYCLES, BUILDERS, KEYS, defaults


// Q parameter panel (fixed above textarea)
var _qPopupLine = -1;






// qPanelInput keydown is added dynamically in openQPopup

// BLK FORM panel state
var BLK = {
  shape: 'BOX',
  x0:0, y0:0, z0:0,
  x1:100, y1:100, z1:20,
  cx:50, cy:50, cz0:0, cz1:20, cr:50,
  step: 0, typing: false, active: false
};

var BLK_FIELDS_BOX = [
  {id:'x0', lbl:'X0', prompt:'Min X (BLK FORM 0.1)', key:'x0'},
  {id:'y0', lbl:'Y0', prompt:'Min Y (BLK FORM 0.1)', key:'y0'},
  {id:'z0', lbl:'Z0', prompt:'Min Z — bottom of block', key:'z0'},
  {id:'x1', lbl:'X1', prompt:'Max X (BLK FORM 0.2)', key:'x1'},
  {id:'y1', lbl:'Y1', prompt:'Max Y (BLK FORM 0.2)', key:'y1'},
  {id:'z1', lbl:'Z1', prompt:'Max Z — top surface', key:'z1'},
];
var BLK_FIELDS_CYL = [
  {id:'cx',  lbl:'X',  prompt:'Center X of cylinder', key:'cx'},
  {id:'cy',  lbl:'Y',  prompt:'Center Y of cylinder', key:'cy'},
  {id:'cz0', lbl:'Z0', prompt:'Min Z — bottom of cylinder', key:'cz0'},
  {id:'cz1', lbl:'Z1', prompt:'Max Z — top of cylinder', key:'cz1'},
  {id:'cr',  lbl:'R',  prompt:'Radius of cylinder', key:'cr'},
];

// Given a BLK FORM line's text and a caret offset within it, return which axis
// letter (X/Y/Z) the click landed on/nearest to — looks only at the real value
// tokens (X+50, not the bare "Z" axis-flag in "BLK FORM 0.1 Z X+0 Y+0 Z+0").

document.addEventListener('keydown', function(e){
  if(!BLK.active || BLK.step < 1) return;
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'||(e.target.tagName==='TEXTAREA'&&e.target!==codeEl)) return;
  if(e.key==='Escape'){ e.preventDefault(); closeCtxPanel(); return; }
  if(e.key==='Enter'||e.key==='Tab'){ e.preventDefault(); e.shiftKey?blkStepRel(-1):blkConfirmStep(); return; }
  if(e.key==='ArrowRight'){ e.preventDefault(); blkStepRel(1); return; }
  if(e.key==='ArrowLeft'){ e.preventDefault(); blkStepRel(-1); return; }
  var fields = BLK.shape==='BOX' ? BLK_FIELDS_BOX : BLK_FIELDS_CYL;
  var f = fields[BLK.step-1]; if(!f) return;

  if(e.key==='Backspace'){
    e.preventDefault();
    if(!BLK.typing){ BLK._str='0'; BLK.typing=true; }
    else { BLK._str = BLK._str.slice(0,-1) || '0'; }
    BLK[f.key] = BLK._str;
    blkRefresh(); return;
  }

  if(e.key==='-' || e.key==='+'){
    e.preventDefault();
    // toggle/set sign on existing value
    var cur = String(BLK[f.key]||'0').replace(/^[+\-]/,'');
    BLK._str = (e.key==='-' ? '-' : '') + cur;
    BLK[f.key] = BLK._str;
    BLK.typing = true;
    blkRefresh(); return;
  }

  if(e.key.length===1 && /[0-9.,]/.test(e.key)){
    e.preventDefault();
    var ch = e.key===',' ? '.' : e.key;
    if(!BLK.typing){
      // first keypress — clear the default value, preserve sign if already negative
      var sign = String(BLK[f.key]).charAt(0)==='-' ? '-' : '';
      BLK._str = sign + ch;
      BLK.typing = true;
    } else {
      BLK._str = String(BLK[f.key]) + ch;
    }
    BLK[f.key] = BLK._str;
    blkRefresh(); return;
  }
});


var M_DEFS = [
  {m:'M0',   desc:'Program stop; spindle and coolant OFF'},
  {m:'M1',   desc:'Optional program stop (machine configuration dependent)'},
  {m:'M2',   desc:'Program end; spindle and coolant OFF — same as M30'},
  {m:'M3',   desc:'Spindle ON — clockwise'},
  {m:'M4',   desc:'Spindle ON — counter-clockwise'},
  {m:'M5',   desc:'Spindle OFF'},
  {m:'M6',   desc:'Tool change / program stop / spindle OFF (machine-dependent)'},
  {m:'M7',   desc:'Coolant ON — mist (machine-specific; not a standard TNC 640 M function)'},
  {m:'M8',   desc:'Coolant ON — flood'},
  {m:'M9',   desc:'Coolant OFF'},
  {m:'M13',  desc:'Spindle ON clockwise + Coolant ON'},
  {m:'M14',  desc:'Spindle ON counter-clockwise + Coolant ON'},
  {m:'M30',  desc:'End of program'},
  {m:'M89',  desc:'Modal cycle call after every positioning block, until M99 or a new CYCL DEF'},
  {m:'M91',  desc:'Coordinates referenced to machine datum, not workpiece origin'},
  {m:'M92',  desc:'Coordinates referenced to machine-builder reference point (e.g. tool change position)'},
  {m:'M94',  desc:'Reduce rotary axis display to a value below 360°'},
  {m:'M97',  desc:'Machine small contour steps cleanly'},
  {m:'M98',  desc:'Machine open contour corners completely'},
  {m:'M99',  desc:'Blockwise (non-modal) cycle call'},
  {m:'M101', desc:'Auto tool change with replacement tool when tool life expires'},
  {m:'M102', desc:'Reset M101'},
  {m:'M103', desc:'Reduce feed rate during plunging, by factor F (%)'},
  {m:'M107', desc:'Suppress error message for oversized replacement tools'},
  {m:'M108', desc:'Reset M107'},
  {m:'M109', desc:'Constant contouring speed at tool cutting edge — increase & decrease feed'},
  {m:'M110', desc:'Constant contouring speed at tool cutting edge — decrease feed only'},
  {m:'M111', desc:'Reset M109/M110'},
  {m:'M116', desc:'Rotary axis feed rate in mm/min instead of °/min'},
  {m:'M117', desc:'Reset M116'},
  {m:'M118', desc:'Superimpose handwheel positioning during program run'},
  {m:'M120', desc:'Look-ahead — precalculate radius-compensated contour'},
  {m:'M126', desc:'Shortest-path traverse of rotary axes'},
  {m:'M127', desc:'Reset M126'},
  {m:'M128', desc:'TCPM — keep tool-tip position when positioning tilted axes'},
  {m:'M129', desc:'Reset M128'},
  {m:'M130', desc:'Move to position in untilted system with tilted working plane'},
  {m:'M134', desc:'Exact stop at non-tangential contour transitions with rotary axes'},
  {m:'M135', desc:'Reset M134'},
  {m:'M136', desc:'Feed rate F in mm per spindle revolution'},
  {m:'M137', desc:'Reset M136'},
  {m:'M138', desc:'Select which axes M128/M114 act on'},
  {m:'M140', desc:'Retract from contour along the tool axis'},
  {m:'M141', desc:'Suppress touch-probe monitoring'},
  {m:'M143', desc:'Delete basic rotation'},
  {m:'M144', desc:'Compensate machine kinematics in ACTUAL/NOMINAL position at block end'},
  {m:'M145', desc:'Reset M144'},
  {m:'M148', desc:'Auto-retract tool from contour at an NC stop'},
  {m:'M149', desc:'Reset M148'},
  {m:'M197', desc:'Reduce corner rounding with a blockwise DL extension'},
];

// ── M list / auto-insert comment: deutsche Übersetzung ───────────
// M_DEFS.desc feeds three places at once (M list popup, the comment
// auto-inserted when picking an M code, and the manual-entry lookup) —
// overlaying .desc here in place covers all three.
var M_DEFS_DE = {
  M0:  'Programm-Halt; Spindel und Kühlmittel AUS',
  M1:  'Wahlweiser Programm-Halt (maschinenabhängig)',
  M2:  'Programm-Ende; Spindel und Kühlmittel AUS — wie M30',
  M3:  'Spindel EIN — im Uhrzeigersinn',
  M4:  'Spindel EIN — gegen den Uhrzeigersinn',
  M5:  'Spindel AUS',
  M6:  'Werkzeugwechsel / Programm-Halt / Spindel AUS (maschinenabhängig)',
  M7:  'Kühlmittel EIN — Sprühnebel (maschinenspezifisch; keine Standardfunktion der TNC 640)',
  M8:  'Kühlmittel EIN — Flutung',
  M9:  'Kühlmittel AUS',
  M13: 'Spindel EIN im Uhrzeigersinn + Kühlmittel EIN',
  M14: 'Spindel EIN gegen den Uhrzeigersinn + Kühlmittel EIN',
  M30: 'Programm-Ende',
  M89: 'Modaler Zyklusaufruf nach jedem Positioniersatz, bis M99 oder ein neuer CYCL DEF folgt',
  M91: 'Koordinaten bezogen auf Maschinen-Nullpunkt, nicht auf Werkstück-Nullpunkt',
  M92: 'Koordinaten bezogen auf den vom Maschinenhersteller festgelegten Bezugspunkt (z. B. Werkzeugwechselposition)',
  M94: 'Anzeige der Rundachse auf einen Wert unter 360° reduzieren',
  M97: 'Kleine Konturstufen sauber bearbeiten',
  M98: 'Offene Konturecken vollständig bearbeiten',
  M99: 'Satzweiser (nicht modaler) Zyklusaufruf',
  M101:'Automatischer Werkzeugwechsel mit Schwesterwerkzeug bei Ablauf der Standzeit',
  M102:'M101 zurücksetzen',
  M103:'Vorschub beim Eintauchen um den Faktor F (%) reduzieren',
  M107:'Fehlermeldung bei übergroßen Schwesterwerkzeugen unterdrücken',
  M108:'M107 zurücksetzen',
  M109:'Konstante Bahngeschwindigkeit an der Werkzeugschneide — Vorschub erhöhen & verringern',
  M110:'Konstante Bahngeschwindigkeit an der Werkzeugschneide — nur Vorschub verringern',
  M111:'M109/M110 zurücksetzen',
  M116:'Vorschub der Rundachse in mm/min statt °/min',
  M117:'M116 zurücksetzen',
  M118:'Handrad-Positionierung während des Programmlaufs überlagern',
  M120:'Vorausschau — radiuskorrigierte Kontur vorausberechnen',
  M126:'Rundachsen auf kürzestem Weg verfahren',
  M127:'M126 zurücksetzen',
  M128:'TCPM — Werkzeugspitzenposition beim Schwenken beibehalten',
  M129:'M128 zurücksetzen',
  M130:'Verfahren zur Position im ungeschwenkten System bei geschwenkter Bearbeitungsebene',
  M134:'Genauhalt an nicht-tangentialen Konturübergängen mit Rundachsen',
  M135:'M134 zurücksetzen',
  M136:'Vorschub F in mm pro Spindelumdrehung',
  M137:'M136 zurücksetzen',
  M138:'Auswahl der Achsen, auf die M128/M114 wirken',
  M140:'Rückzug von der Kontur in Richtung Werkzeugachse',
  M141:'Tastsystem-Überwachung unterdrücken',
  M143:'Grunddrehung löschen',
  M144:'Maschinenkinematik in IST/SOLL-Position am Satzende kompensieren',
  M145:'M144 zurücksetzen',
  M148:'Werkzeug bei NC-Stopp automatisch von der Kontur abheben',
  M149:'M148 zurücksetzen',
  M197:'Eckenrundung mit satzweiser DL-Verlängerung reduzieren'
};
(function(){
  if (window.I18N && I18N.getLang() === 'de') {
    for (var _mi=0; _mi<M_DEFS.length; _mi++){
      var _md = M_DEFS[_mi];
      if (M_DEFS_DE[_md.m]) _md.desc = M_DEFS_DE[_md.m];
    }
  }
})();

// Popup listing every M function we have defined (the full M_DEFS table above) —
// purely a reference list, opened from the "M list" toolbar button.

// ── Q parameter panel ────────────────────────────────────────────
var QP = { num:'1', op:'=', val:'', fn:'', step:0 };

var QP_OPS = [
  {op:'=',    label:'=',        desc:'Assign value'},
  {op:'=+',   label:'= +',      desc:'Add'},
  {op:'=-',   label:'= -',      desc:'Subtract'},
  {op:'=*',   label:'= ×',      desc:'Multiply'},
  {op:'=/',   label:'= ÷',      desc:'Divide'},
];
var QP_FNS = [
  {fn:'SIN',  label:'SIN'},
  {fn:'COS',  label:'COS'},
  {fn:'TAN',  label:'TAN'},
  {fn:'ASIN', label:'ASIN'},
  {fn:'ACOS', label:'ACOS'},
  {fn:'ATAN', label:'ATAN'},
  {fn:'SQRT', label:'√'},
  {fn:'ABS',  label:'ABS'},
  {fn:'INT',  label:'INT'},
  {fn:'FRAC', label:'FRAC'},
];




// keyboard for QP panel
document.addEventListener('keydown', function(e){
  if(!document.getElementById('ctxPanel') || !document.getElementById('qpFbarVal')) return;
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'||(e.target.tagName==='TEXTAREA'&&e.target!==codeEl)) return;
  if(e.key==='Escape'){ e.preventDefault(); closeCtxPanel(); return; }
  if(e.key==='Enter'||e.key==='Tab'){
    e.preventDefault();
    if(QP.step===0){ QP.step=1; renderQParamPanel(); }
    else if(QP.step===1){ QP.step=2; renderQParamPanel(); }
    else { qpInsert(); }
    return;
  }
  // typing into val or num
  var target = QP.step===0 ? 'num' : (QP.step===2 ? 'val' : null);
  if(!target) return;
  if(e.key==='Backspace'){
    e.preventDefault();
    QP[target] = String(QP[target]).slice(0,-1) || (target==='num'?'1':'0');
    document.getElementById('qpFbarVal').textContent = QP[target];
    return;
  }
  // Same characters as the mobile handler: q types Q, a decimal comma a dot.
  var allowed = target==='num' ? /[0-9]/ : /[0-9Qq.,+\-*\/()]/;
  if(e.key.length===1 && allowed.test(e.key)){
    e.preventDefault();
    if(QP[target]==='0'||QP[target]==='1'&&target==='num') QP[target]='';
    QP[target] = String(QP[target]) + (e.key==='q' ? 'Q' : e.key===',' ? '.' : e.key);
    document.getElementById('qpFbarVal').textContent = QP[target];
  }
});
// ────────────────────────────────────────────────────────────────

// ── Context help ─────────────────────────────────────────────────
var kpHelpMode = false;

var HELP_MAP = {
  'run':      {title:'Run', desc:'Starts the simulation from the current position. The tool moves through all blocks continuously. Use the speed control (- / +) to adjust playback speed.', ex:''},
  'step':     {title:'Step', desc:'Executes one block at a time. Each click advances to the next NC block. Useful for inspecting individual moves.', ex:''},
  'stop':     {title:'Stop', desc:'Pauses the simulation at the current position. Press Run to continue. After stopping you can also trigger Refine to see the high-resolution mesh.', ex:''},
  'reset':    {title:'Reset', desc:'Resets the simulation back to the beginning. The workpiece returns to its original shape and the tool goes to the start position.', ex:''},
  'q-low':    {title:'Quality: Low (100 vox)', desc:'Targets cells up to 1mm. Fastest option for weaker devices and quick toolpath checks. Fine features below ~1mm may not appear. Refine targets up to 300 voxels and 0.5mm cells; very large blanks adapt to the memory budget.', ex:''},
  'q-med':    {title:'Quality: Default (150 vox)', desc:'Targets balanced 0.7mm cells and up to 150 voxels on the longest side. Recommended for normal simulation. Refine targets 400 voxels and 0.4mm cells; very large blanks adapt to the memory budget.', ex:''},
  'q-high':   {title:'Quality: High (200 vox)', desc:'Targets 0.5mm cells and up to 200 voxels on the longest side for finer live detail. It needs more memory and processing time. Refine targets 500 voxels and 0.3mm cells; very large blanks adapt to the memory budget.', ex:''},
  'view-3d':  {title:'3D view', desc:'Interactive 3D rendering of the workpiece and tool. Drag to orbit, scroll to zoom, right-drag to pan. Use Refine after simulation for a high-resolution mesh.', ex:''},
  'view-2d':  {title:'XY toolpath', desc:'Top-down 2D view of the tool path. Orange = feed moves, blue = rapid moves. Useful for verifying the tool path geometry before running the full simulation.', ex:''},
  'view-tools':{title:'Tool Table', desc:'Define tools with their geometry: radius R, length L, cutting edge length, tip angle, ball nose radius R2, DL/DR offsets. Tools are referenced by number in TOOL CALL.', ex:'TOOL CALL 1 Z S3000 F800'},
  'view-presets':{title:'View cube & projection', desc:'The cube turns with the 3D view and shows which side you look from. Click a side to see it straight on, centred and fitted, or a corner to look from that corner; the arrows beside the cube lead to the next side. The house returns to the isometric view. Persp/Ortho switches the projection while keeping the target and size.', ex:''},
  'path':     {title:'Path — toolpath visibility', desc:'Toggles the 3D toolpath lines on/off. Orange lines = cutting moves (feed), blue lines = rapid traverses (FMAX).', ex:''},
  'P':        {title:'P — Polar coordinates', desc:'Switches input to polar mode. PR = radius from CC; PA = absolute angle. Use I for incremental values: IPR counts from the current radius, IPA from the current angle. Set CC first.', ex:'LP PR+30 PA+0\nLP IPR+5 IPA+60'},
  'I':        {title:'I — Incremental toggle', desc:'Toggles selected coordinate token between absolute (X+50) and incremental (IX+50). Incremental values are relative to the current position.', ex:'L X+50 F800'},
  'L':        {title:'L — Linear move', desc:'Moves the tool in a straight line to the given coordinates. Omit any axis to keep its current position. F sets feed in mm/min, FMAX is rapid traverse.', ex:'L X+50 Y+20 Z+0 F800'},
  'C':        {title:'C — Circular arc (CC center)', desc:'Arc move around the last CC center point to the endpoint. DR+ = counter-clockwise, DR- = clockwise. IX/IY count from the last position. Without an end point it is a full circle. LIN_Z adds a simultaneous linear Z movement (helix). If CC lies in the plane X/Z or Y/Z, the arc stands upright: give the end point with Z, without LIN_Z, RL or RR.', ex:'C X+80 Y+50 DR+ F800\nC IX+20 IY+0 LIN_Z-5 DR-\nCC X+30 Z+0\nC X+30 Z-10 DR-'},
  'CC':       {title:'CC — Circle center', desc:'Defines the center point for the next C arc or polar origin for LP/CP. IX/IY are relative to the last tool position. CC without coordinates takes the last position. The two axes choose the plane: X and Y as usual, X and Z or Y and Z for upright arcs with C and CP. One axis alone keeps the plane.', ex:'CC IX+10 IY+0\nCC X+30 Z+0'},
  'CR':       {title:'CR — Circular arc (radius)', desc:'Arc defined by radius R. DR+ = CCW, DR- = CW. R+ selects an arc up to 180°, R- an arc greater than 180°. IX/IY count from the last position. LIN_Z adds a simultaneous linear Z movement.', ex:'CR X+60 Y+30 R+20 DR+ F800'},
  'CT':       {title:'CT — Tangential arc', desc:'Arc tangent to the immediately preceding contour element. IX/IY count from the last position. LIN_Z adds a simultaneous linear Z movement while tangency remains in the XY plane.', ex:'CT X+60 Y+70 LIN_Z-5 F800'},
  'RND':      {title:'RND — Corner rounding', desc:'Inserts a tangential rounding arc of radius R between two contour elements, straight lines or arcs. It cannot stand directly before CT. An optional F applies only to the RND block.', ex:'RND R5 F150'},
  'CHF':      {title:'CHF — Chamfer', desc:'Inserts a straight chamfer of the given length at the corner between two straight lines. Next to an arc use RND. An optional F applies only to the CHF block.', ex:'CHF 2 F150'},
  'APPR/DEP': {title:'APPR/DEP — Approach and departure', desc:'Replaces the editor control strip with the APPR/DEP function family while leaving the program text visible. Select APPR or DEP, then LT, LN, CT or LCT; press APPR/DEP again to close the panel.', ex:'APPR LCT X+5 Y+5 R5 RL F300\nDEP LCT X-20 Y-20 R5 F1000'},
  'APPR LT':  {title:'APPR LT — Tangential straight approach', desc:'Moves from starting point PS to auxiliary point PH, then approaches first contour point PA on a tangent straight line of length LEN. R0, RL and RR are permitted.', ex:'APPR LT X+20 Y+20 Z-10 LEN15 RR F100'},
  'APPR LN':  {title:'APPR LN — Perpendicular straight approach', desc:'Approaches PA on a straight line of length LEN perpendicular to the first contour element. Requires RL or RR.', ex:'APPR LN X+10 Y+20 Z-10 LEN+15 RR F100'},
  'APPR CT':  {title:'APPR CT — Tangential circular approach', desc:'Approaches PA on a tangential circle defined by signed R and center angle CCA. Requires RL or RR.', ex:'APPR CT X+10 Y+20 Z-10 CCA180 R+10 RR F100'},
  'APPR LCT': {title:'APPR LCT — Line and tangential circle approach', desc:'Moves from PS to PH on a straight line and from PH to PA on a circle tangent to both that line and the first contour element. R must be positive.', ex:'APPR LCT X+5 Y+5 R5 RL F300'},
  'DEP LT':   {title:'DEP LT — Tangential straight departure', desc:'Leaves the last contour point PE on a tangent straight line of length LEN and cancels radius compensation automatically.', ex:'DEP LT LEN12.5 F100'},
  'DEP LN':   {title:'DEP LN — Perpendicular straight departure', desc:'Leaves PE on a straight line of length LEN perpendicular to the last contour element and cancels radius compensation automatically.', ex:'DEP LN LEN+20 F100'},
  'DEP CT':   {title:'DEP CT — Tangential circular departure', desc:'Leaves PE on a tangential circle defined by signed R and center angle CCA, then cancels radius compensation automatically.', ex:'DEP CT CCA180 R+8 F100'},
  'DEP LCT':  {title:'DEP LCT — Tangential circle and line departure', desc:'Leaves PE on a tangential circle, then continues tangentially to programmed end point PN. R must be positive; compensation is cancelled automatically.', ex:'DEP LCT X-20 Y-20 R5 F1000'},
  'LP':       {title:'LP — Linear polar', desc:'Linear polar move. PR may be omitted to retain the current radius; IPR changes the radius and IPA the angle from the current position. The angle counts from the X axis; with CC in X/Z it counts from Z towards X, in Y/Z from Y towards Z.', ex:'LP PR+30 PA+0\nLP IPA+60'},
  'CP':       {title:'CP — Circular polar', desc:'Polar arc around CC. Use PA for an absolute target angle or IPA for an incremental sweep. Without an angle it is a full circle. IZ adds a simultaneous tool-axis move for a helix; IPA and DR need the same sign. With CC in X/Z or Y/Z the arc stands upright, for example to enter a thread; IZ does not work there. RL and RR belong in the L or LP block before.', ex:'CP IPA+360 IZ+5 DR+ F800\nCC X+30 Z+0\nCP IPA-90 DR-'},
  'BLK FORM': {title:'BLK FORM — Workpiece blank', desc:'Defines the raw stock as a rectangular box. 0.1 is the minimum corner, 0.2 is the maximum corner. Z+ is the top surface.', ex:'BLK FORM 0.1 Z X+0 Y+0 Z+0\nBLK FORM 0.2 X+100 Y+100 Z+20'},
  'TOOL CALL':{title:'TOOL CALL — Select tool', desc:'Activates a tool by number. Z = spindle axis. S = spindle speed in RPM. F = feed rate in mm/min. Without a tool number, TOOL CALL S5000 only changes the speed. If the tool stands below the top of the blank, the simulator raises it first and warns; on the machine this depends on the tool change program.', ex:'TOOL CALL 1 Z S3000 F800\nTOOL CALL S5000'},
  'TOOL DEF': {title:'TOOL DEF — Pre-define tool', desc:'Pre-loads a tool into the magazine so it is ready for the next TOOL CALL without a full ATC cycle.', ex:'TOOL DEF 2'},
  'CYCL DEF': {title:'CYCL DEF — Define cycle', desc:'Defines a fixed drilling/milling cycle with Q parameters. The cycle runs when CYCL CALL is executed at each hole position. Cycles 7, 8, 10 and 247 change the coordinate system instead, Cycles 220 and 221 run the machining cycle on a pattern: they act at once and keep the machining cycle that is defined.', ex:'CYCL DEF 200 ;Drilling'},
  'CYCL DEF 7': {title:'CYCL DEF 7 — Datum shift', desc:'Moves the datum for all following blocks. X, Y and Z count from the preset, IX, IY and IZ from the current shift. Axes that are not programmed keep their shift. X+0 Y+0 Z+0 resets it.', ex:'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+60\nCYCL DEF 7.2 Y+40'},
  'CYCL DEF 8': {title:'CYCL DEF 8 — Mirroring', desc:'Mirrors the working plane about the active datum. One mirrored axis reverses the machining direction: RL works like RR and DR+ like DR-. Two axes keep it. CYCL DEF 8.1 without an axis resets it.', ex:'CYCL DEF 8.0 MIRRORING\nCYCL DEF 8.1 X'},
  'CYCL DEF 10': {title:'CYCL DEF 10 — Rotation', desc:'Rotates the working plane about the active datum, counterclockwise for positive angles. IROT adds to the current angle. It cancels an active RL/RR; move both X and Y afterwards. ROT+0 resets it. The order of Cycles 7, 8 and 10 matters: shift, then rotate turns about the shifted datum.', ex:'CYCL DEF 10.0 ROTATION\nCYCL DEF 10.1 ROT+35'},
  'CYCL DEF 247': {title:'CYCL DEF 247 — Presetting', desc:'Activates a preset and resets datum shift, mirroring and rotation. The simulator has no preset table: every number means the X0 Y0 Z0 of the BLK FORM.', ex:'CYCL DEF 247 ;Presetting\n  Q339=+0 ;Preset number'},
  'CYCL DEF 203': {title:'CYCL DEF 203 — Universal drilling', desc:'Drills in infeeds Q202 that get Q212 smaller down to Q205. After Q213 chip breaks (back by Q256) the tool leaves the hole at Q208 for chip removal, dwells Q210 and returns at FMAX. Q211 is the dwell at the bottom; the tool then leaves at FMAX. Q208 may be FMAX; 0 means Q206.', ex:'CYCL DEF 203 ;Universal Drilling\n  Q200=+2\n  Q201=-20\n  Q206=+150\n  Q202=+5\n  ...\nL X+30 Y+20 R0 FMAX M3 M99'},
  'CYCL DEF 205': {title:'CYCL DEF 205 — Universal pecking', desc:'Drills with chip removal after each plunging depth Q202 and chip breaking every Q257 (back by Q256). After a removal the tool returns at Q373 (0 = FMAX) to an advanced stop distance that goes from Q258 to Q259. Q379 starts drilling deeper, in a pilot hole, reached at Q253. The tool leaves the hole at Q208.', ex:'CYCL DEF 205 ;Universal Pecking\n  Q200=+2\n  Q201=-20\n  Q206=+150\n  Q202=+5\n  ...\nL X+30 Y+20 R0 FMAX M3 M99'},
  'CYCL DEF 240': {title:'CYCL DEF 240 — Centering', desc:'Centers to the depth Q201 (Q343 = 0) or until the cone is Q344 wide at the surface (Q343 = 1, needs T-ANGLE in the tool table). With a pre-drilled hole Q342 the tool goes at Q253 down to where its cone touches the hole. It leaves at FMAX.', ex:'CYCL DEF 240 ;Centering\n  Q200=+2\n  Q343=+1\n  Q201=-2\n  Q344=-10\n  ...\nL X+30 Y+20 R0 FMAX M3 M99'},
  'CYCL DEF 206': {title:'CYCL DEF 206 — Tapping', desc:'Taps with a floating tap holder in one movement at the feed Q206 = S × pitch. The thread hand comes from the running spindle: M3 right-hand, M4 left-hand. At the bottom the tool dwells Q211, the spindle reverses and the tool goes back to the set-up clearance at Q206. The control does not switch the spindle on: a stopped spindle or a pitch Q206 / S that differs from the PITCH of the tool gives a warning.', ex:'TOOL CALL 7 Z S120\nM3\nCYCL DEF 206 ;Tapping\n  Q200=+2\n  Q201=-18\n  Q206=+150\n  ...\nL X+30 Y+20 R0 FMAX M99'},
  'CYCL DEF 207': {title:'CYCL DEF 207 — Rigid tapping', desc:'Taps without a floating tap holder in one pass. Spindle and feed are synchronized: feed = |Q239| × S, the sign of Q239 gives the thread hand (+ right, − left). The cycle turns the spindle itself; after it the spindle runs only if M3 or M4 was on before. Q239 must match a PITCH in the tool table.', ex:'CYCL DEF 207 ;Rigid Tapping\n  Q200=+2\n  Q201=-18\n  Q239=+1.25\n  ...\nL X+30 Y+20 R0 FMAX M99'},
  'CYCL DEF 251': {title:'CYCL DEF 251 — Rectangular pocket', desc:'Mills a rectangular pocket: Q215 selects roughing, finishing or both. Q218 and Q219 are the sides, Q220 the corner radius, Q367 the tool position (0 = center). Finishing runs only with an allowance Q368 (side) or Q369 (floor); Q369 may be as large as the whole depth. Q366 = 1 (helix) and 2 (back and forth) need a tool with ANGLE greater than 0.', ex:'CYCL DEF 251 ;Rectangular Pocket\n  Q215=+0\n  Q218=+60\n  Q219=+20\n  ...\nL X+50 Y+50 R0 FMAX M3 M99'},
  'CYCL DEF 252': {title:'CYCL DEF 252 — Circular pocket', desc:'Mills a circular pocket with the diameter Q223 around the tool position. Operations, allowances (Q369 up to the whole depth) and plunging as in Cycle 251; vertical plunging (Q366 = 0) needs a tool with ANGLE 0 or 90.', ex:'CYCL DEF 252 ;Circular Pocket\n  Q215=+0\n  Q223=+50\n  ...\nL X+50 Y+50 R0 FMAX M3 M99'},
  'CYCL DEF 253': {title:'CYCL DEF 253 — Slot milling', desc:'Mills a straight slot: Q218 is the whole length, Q219 the width, Q374 the angle and Q367 the tool position (0 = center). A slot as wide as the tool is milled along its center only. With Q367 other than 0 the tool stays at the center of the left slot arc after the cycle.', ex:'CYCL DEF 253 ;Slot Milling\n  Q215=+0\n  Q218=+60\n  Q219=+10\n  ...\nL X+50 Y+50 R0 FMAX M3 M99'},
  'CYCL DEF 256': {title:'CYCL DEF 256 — Rectangular stud', desc:'Mills a rectangular stud Q218 x Q219 from the blank Q424 x Q425 inwards. The tool plunges beside the blank, 2 mm to the right of it (Q437 = 0), and mills laps with a stepover of at most Q370 x R; from a corner (Q437 = 1 to 4) it mills on a spiral. Q220 rounds (+) or chamfers (-) the corners, Q224 rotates the stud and Q367 tells where the tool stands at the call. After the cycle the tool stays beside the stud.', ex:'CYCL DEF 256 ;Rectangular Stud\n  Q218=+60\n  Q424=+75\n  Q219=+20\n  Q425=+60\n  ...\nL X+50 Y+50 R0 FMAX M3 M99'},
  'CYCL DEF 257': {title:'CYCL DEF 257 — Circular stud', desc:'Mills a circular stud Q223 from the blank diameter Q222 inwards on a spiral, with a stepover of at most Q370 x R. The tool plunges 2 mm outside the blank at the polar angle Q376 (-1 = automatic; the simulator starts on +X) and leaves the stud tangentially by 2 mm. After the cycle the tool stays beside the stud.', ex:'CYCL DEF 257 ;Circular Stud\n  Q223=+50\n  Q222=+52\n  ...\nL X+50 Y+50 R0 FMAX M3 M99'},
  'CYCL DEF 233': {title:'CYCL DEF 233 — Face milling', desc:'Face-mills the rectangle Q218 x Q219 from Q227 down to Q386 in equal infeeds of at most Q202; the last infeed mills the allowance Q369 at Q385. Q389 chooses meander (0, 1), line by line (2, 3) or a spiral inwards (4); Q350 = 2 runs the paths along Y. Q367 tells where the tool stands at the call (-1 = start corner; the signs of Q218 and Q219 point into the surface). The limits Q347 to Q349 mark sides with a wall: the paths stop there, leave Q368 when roughing and finish the wall.', ex:'CYCL DEF 233 ;Face Milling\n  Q215=+0\n  Q389=+2\n  Q350=+1\n  Q218=+60\n  Q219=+20\n  Q227=+0\n  Q386=-1\n  ...\nL X+0 Y+0 R0 FMAX M3 M99'},
  'CYCL DEF 232': {title:'CYCL DEF 232 — Face milling', desc:'Face-mills the rectangle Q218 x Q219 from the start corner Q225/Q226 (absolute), from Q227 down to Q386 in equal infeeds of at most Q202, the last one with the allowance Q369 at Q385. If Q369 is the whole height, only this one runs. Q389 = 0 and 1 mill a meander, 2 line by line; every next infeed runs back the other way. A corner radius R2 of the tool reduces the stepover Q370 x R.', ex:'CYCL DEF 232 ;Face Milling\n  Q389=+2\n  Q225=+0\n  Q226=+0\n  Q227=+2.5\n  Q386=+0\n  ...\nCYCL CALL'},
  'CYCL DEF 14': {title:'CYCL DEF 14 — Contour', desc:'Names the labels that describe the contour; it acts at once. Cycle 25 uses only the first label, Cycles 21 to 24 all of them. Put the subprograms after M30: the first block is the starting point with X and Y and RL or RR, then L, C, CC, CR, CT, LP, CP, RND and CHF, without Z, feed rates or M functions. RL or RR in the second block applies to the whole contour too. Q calculations, CALL LBL and the jumps FN 9 to FN 12 may build the contour, for example an ellipse. LBL 0 ends the contour; its end may overlap the start. For a pocket the compensated tool runs inside the contour (clockwise with RR, counterclockwise with RL), for an island outside.', ex:'CYCL DEF 14.0 CONTOUR\nCYCL DEF 14.1 CONTOUR LABEL1\n...\nM30\nLBL 1\nL X+0 Y+15 RL\nL X+50 Y+40\nLBL 0'},
  'CYCL DEF 20': {title:'CYCL DEF 20 — Contour data', desc:'Data for Cycles 21 to 24; it acts at once. Q1 is the depth below the surface Q5, Q2 the stepover as a factor of the tool radius, Q3 and Q4 the allowances for side and floor, Q6 the safety clearance and Q7 the absolute clearance height. Q8 rounds the inside corners of the outermost path, Q9 = +1 is climb and -1 up-cut milling. Do not use Q1 to Q20 as program parameters.', ex:'CYCL DEF 20 ;Contour Data\n  Q1=-20\n  Q2=+1\n  Q3=+0.2\n  Q4=+0.1\n  Q5=+0\n  Q6=+2\n  Q7=+50\n  Q8=+0\n  Q9=+1'},
  'CYCL DEF 21': {title:'CYCL DEF 21 — Pilot drilling', desc:'Drills a hole at every point where Cycle 22 plunges into the contour pocket, down to the allowance Q4, in infeeds of Q10. Q13 is the number of the tool that Cycle 22 will use (0 = the current tool). Define Cycles 14 and 20 first.', ex:'CYCL DEF 21 ;Pilot Drilling\n  Q10=-5\n  Q11=+150\n  Q13=+1\nCYCL CALL'},
  'CYCL DEF 22': {title:'CYCL DEF 22 — Rough-out', desc:'Roughs the pocket of Cycle 14 from the inside out and around its islands. Pockets and islands may overlap: two pockets are added when the first one starts outside the second, only their common part is milled when it starts inside. Q10 is the infeed, Q401 slows down full-width cuts. Q19 with ANGLE of the tool plunges on a helix, Q19 = 0 vertically. With the number of a larger tool in Q18 it mills only the material that tool left.', ex:'CYCL DEF 22 ;Rough-Out\n  Q10=-5\n  Q11=+150\n  Q12=+500\n  Q18=+0\n  Q19=+0\n  ...\nCYCL CALL'},
  'CYCL DEF 23': {title:'CYCL DEF 23 — Floor finishing', desc:'Finishes the floor of the contour pocket: it mills the laps of Cycle 22 once more, at the depth Q1, and so takes away the allowance Q4 of Cycle 20. The allowance Q3 at the side stays for Cycle 24. The tool comes down to the floor on a vertical arc where there is room, otherwise straight.', ex:'CYCL DEF 23 ;Floor Finishing\n  Q11=+150\n  Q12=+500\n  Q208=+99999\nCYCL CALL'},
  'CYCL DEF 24': {title:'CYCL DEF 24 — Side finishing', desc:'Finishes the walls of the contour pocket and its islands, each contour on its own in infeeds of Q10, with a tangential arc to and from the wall. Q14 is the allowance that stays. The tool radius plus Q14 must be smaller than the radius of the rough-out tool Q438 plus Q3 of Cycle 20, so Q3 must not be 0 when one tool does both. To mill around a contour from outside, define only an island, Q438 = 0 and Q3 larger than the tool radius plus Q14.', ex:'CYCL DEF 24 ;Side Finishing\n  Q9=+1\n  Q10=+5\n  Q11=+150\n  Q12=+500\n  Q14=+0\n  Q438=-1\nCYCL CALL'},
  'CYCL DEF 270': {title:'CYCL DEF 270 — Contour train data', desc:'Sets the approach and departure of Cycle 25; define it first. Q390 = 1 approaches on a tangential arc (radius Q392, angle Q393), 2 on a tangential line and 3 at a right angle (length Q394). Q391 sets the radius compensation (0 = R0, 1 = RL, 2 = RR); the contour subprogram must then have no RL or RR.', ex:'CYCL DEF 270 ;Contour Train Data\n  Q390=+1\n  Q391=+1\n  Q392=+5\n  Q393=+90\n  Q394=+0'},
  'CYCL DEF 25': {title:'CYCL DEF 25 — Contour train', desc:'Mills along the open or closed contour of Cycle 14, from Q5 down by Q1 in infeeds of Q10, and leaves the allowance Q3. RL or RR in the subprogram (or Cycle 270) sets the side; Q15 sets climb (+1), up-cut (-1) or back and forth (0). With the number of a larger tool in Q18 it mills only the material that tool left.', ex:'CYCL DEF 25 ;Contour Train\n  Q1=-20\n  Q3=+0\n  Q5=+0\n  Q7=+50\n  Q10=-5\n  ...\nCYCL CALL'},
  'CYCL DEF 220': {title:'CYCL DEF 220 — Polar pattern', desc:'Runs the last machining cycle at points on a circle, at once and without CYCL CALL. Q216 and Q217 are the center, Q244 the diameter, Q245 and Q246 the first and last angle, Q241 the number of points. Its Q200, Q203 and Q204 replace those of the machining cycle.', ex:'CYCL DEF 220 ;Polar Pattern\n  Q216=+50\n  Q217=+50\n  Q244=+60\n  ...'},
  'CYCL DEF 221': {title:'CYCL DEF 221 — Cartesian pattern', desc:'Runs the last machining cycle at points in lines and columns, at once and without CYCL CALL. Q225 and Q226 are the first point, Q237 and Q238 the spacing, Q242 the columns, Q243 the lines, Q224 the rotation. Every second line runs backwards. Its Q200, Q203 and Q204 replace those of the machining cycle, its Q224 also that of Cycle 251.', ex:'CYCL DEF 221 ;Cartesian Pattern\n  Q225=+15\n  Q226=+15\n  Q237=+10\n  ...'},
  'CYCL CALL':{title:'CYCL CALL — Execute cycle', desc:'Executes the last defined CYCL DEF at the current X/Y position. Move to the hole position with FMAX before calling. M99 at the end of a positioning block or alone in a block does the same. Switch the spindle on with M3 or M4 first. CYCL CALL POS moves to X, Y and Z itself; its Z shifts the workpiece surface of the cycle and its F applies only to that move.', ex:'L X+50 Y+50 FMAX\nCYCL CALL\nCYCL CALL POS X+80 Y+50 Z+0 FMAX'},
  'LBL':      {title:'LBL — Label (subroutine)', desc:'Marks the start of a subroutine block. LBL 0 marks the end. Labels can be called and repeated with CALL LBL.', ex:'LBL 1\n... moves ...\nLBL 0'},
  'CALL LBL': {title:'CALL LBL — Call label', desc:'Executes a labeled subroutine. REP N repeats it N times (1 REP = 2 executions total). Label and repeats may be Q parameters.', ex:'CALL LBL 1 REP 5\nCALL LBL 1 REP Q5'},
  'FN 9':     {title:'FN 9 to FN 12 — Conditional jump', desc:'Jumps to a label if the condition is true, otherwise the next block follows. FN 9 = equal (EQU) or IS DEFINED / IS UNDEFINED, FN 10 = not equal (NE), FN 11 = greater than (GT), FN 12 = less than (LT).', ex:'FN 12: IF +Q1 LT +5 GOTO LBL 1\nFN 9: IF +Q2 EQU +0 GOTO LBL 9'},
  'M0':       {title:'M0 — Program stop', desc:'Pauses the program. Press Run to continue. Useful for checking tool position or changing fixtures.', ex:'M0 ; Check position'},
  'M3':       {title:'M3 — Spindle ON clockwise', desc:'Starts the spindle rotating clockwise (standard for right-hand tools). Use after TOOL CALL.', ex:'M3'},
  'M4':       {title:'M4 — Spindle ON counter-clockwise', desc:'Starts the spindle rotating counter-clockwise. Used for left-hand tools.', ex:'M4'},
  'M5':       {title:'M5 — Spindle OFF', desc:'Stops the spindle. Use before tool change.', ex:'M5'},
  'M7':       {title:'M7 — Coolant ON (mist)', desc:'Activates mist coolant.', ex:'M7'},
  'M8':       {title:'M8 — Coolant ON (flood)', desc:'Activates flood coolant. Use after TOOL CALL.', ex:'M8'},
  'M9':       {title:'M9 — Coolant OFF', desc:'Turns off all coolant. Use before tool change.', ex:'M9'},
  'M30':      {title:'M30 — End of program', desc:'Ends the program and resets to the beginning. Equivalent to END PGM.', ex:'M30'},
  'M':        {title:'M — Miscellaneous function', desc:'M functions control machine auxiliaries: spindle (M3/M4/M5), coolant (M7/M8/M9), program stop (M0), end of program (M30). M99 calls the cycle once, also alone in a block. Always add M3 and M8 after TOOL CALL, and M5+M9 before tool change.', ex:'M3\nL X+20 Y+20 FMAX M99'},
  'Q':        {title:'Q — Parameter assignment', desc:'Assigns a value or expression to a Q variable. Q variables can be used anywhere in place of numeric values. Supports SIN, COS, TAN, SQRT, ABS and arithmetic.', ex:'Q1 = +50'},
  'Q200':     {title:'Q200 — Safety clearance', desc:'Incremental distance above the workpiece surface where the tool approaches at rapid speed before feeding down.', ex:'Q200=+5'},
  'Q201':     {title:'Q201 — Depth', desc:'Machining depth as a negative incremental value from Q203 (workpiece surface). E.g. -20 = 20mm below surface.', ex:'Q201=-20'},
  'Q206':     {title:'Q206 — Plunging feed', desc:'Feed rate for the downward cutting movement. Use FAUTO to use the feed defined in TOOL CALL.', ex:'Q206 FAUTO'},
  'Q202':     {title:'Q202 — Plunging depth', desc:'Depth of each peck (infeed per pass). Set to 0 or >= |Q201| for single-pass drilling.', ex:'Q202=+5'},
  'Q203':     {title:'Q203 — Surface coordinate', desc:'Absolute Z coordinate of the workpiece surface. Usually the top of BLK FORM 0.2 Z value.', ex:'Q203=+20'},
  'Q204':     {title:'Q204 — 2nd safety clearance', desc:'Incremental height above surface for final retract after the cycle. Tool returns here at FMAX.', ex:'Q204=+50'},
  'Q208':     {title:'Q208 — Retraction feed', desc:'Feed rate for retracting from the hole. Set to 0 to use the same feed as Q206.', ex:'Q208=+0'},
  'Q239':     {title:'Q239 — Thread pitch', desc:'Thread pitch in mm. Positive = right-hand thread, negative = left-hand thread. Feed = pitch × RPM.', ex:'Q239=+1.25'},
  'Q257':     {title:'Q257 — Depth per chip break', desc:'How deep the tap goes before retracting slightly to break chips. 0 = no chip breaking.', ex:'Q257=+5'},
  'Q256':     {title:'Q256 — Chip break retract factor', desc:'Multiplier of thread pitch Q239 used for a short chip-breaking retract (retract = Q256 × Q239). Set 0 for a full retract out of the hole.', ex:'Q256=+0.5'},
  'measure':  {title:'◎ Measure', desc:'Click to enter measure mode. Point records X/Y/Z on the surface, Distance measures two points, and Circle Ø fits a circle from three clicks on a hole wall or boss (spread the 3 points around the full circumference — points close together give an inaccurate result). Click again to exit measure mode.', ex:''},
  'section':  {title:'◐ Section', desc:'Slices the workpiece with a movable X, Y or Z cross-section plane so you can inspect internal holes and pockets. The tool and toolpath stay whole. Drag the slider to move the cut and use Flip to swap the kept side.', ex:''},
  'bug-report':{title:'Bug report', desc:'Opens the bug report dialog. Describe what went wrong; your program is included automatically.', ex:''},
  'editor':   {title:'NC Program editor', desc:'Write your Heidenhain Klartext NC program here. Click any line to activate the inline field editor. Use the keypad buttons above to insert commands. Lines starting with ; are comments.', ex:'; This is a comment'},
  'export':   {title:'Export', desc:'Downloads the current NC program as a .H file (Heidenhain format). Keep it as a backup, or check it carefully before you load it into a real TNC control.', ex:''},
  'share':    {title:'Share', desc:'Copies a link that contains the program, its name and the tools it calls. The program is inside the link after #, so it is not uploaded anywhere. Whoever opens the link is asked first; their own program stays available with Undo, and tools that differ from theirs can be kept. Some mail and chat programs cut links longer than about 8000 characters; for a long program use Export.', ex:''},
  'speed':    {title:'Simulation speed', desc:'Controls how fast the simulation plays. − slows down, + speeds up. Range from 0.25× (slow, for watching single moves) to 500× (fast preview). Speed does not affect accuracy.', ex:''},
  'line-nums':{title:'Line numbers', desc:'Shows the block number of each NC line. Orange = currently executing block. Red = error, yellow = warning. Hover to reveal the delete (✕) button for that line. Click a line number to jump to it.', ex:''},

  // ── Tool Table columns ──
  'tt-T':       {title:'T — Tool number', desc:'Tool number used in TOOL CALL. The currently active tool (selected by the last TOOL CALL in the program) is highlighted with ▶.', ex:'TOOL CALL 1 Z S3000 F800'},
  'tt-TYPE':    {title:'TYPE — Tool type', desc:'Mill (flat end mill or ball nose, cuts with R/R2), Drill (twist drill or reamer, fixed radius = R), or Countersink (chamfer/deburring, any angle, R\u22480.001 tip-reference — diameter set by DR in TOOL CALL). Decides which fields matter and how the simulator cuts.', ex:''},
  'tt-NAME':    {title:'NAME — Tool name', desc:'A short identifying label for the tool, e.g. END_MILL_D10. Max 16 characters, no spaces. Purely descriptive — not used by the NC program itself.', ex:''},
  'tt-L':       {title:'L — Tool length (mm)', desc:'Distance from the spindle gauge line to the tool tip. Used for Z-axis length compensation.', ex:''},
  'tt-R':       {title:'R — Tool radius (mm)', desc:'MILL: cutting radius = diameter / 2, used for RL/RR compensation. DRILL/REAMER: the real, fixed cutting radius — the largest radius outside the tip; DR/RR/RL are not applied. COUNTERSINK: usually \u22480.001 (sharp tip); a real R gives a flat/truncated tip of that radius — the cone still widens above it to the LCUTS/T-ANGLE max diameter. Does not change with DR (DR is path-offset only).', ex:''},
  'tt-R2':      {title:'R2 — Corner radius (mm)', desc:'Radius of the rounded cutting corner (toroidal / ball-nose cutter). 0 = flat end mill. R2 = R makes a full ball-nose cutter.', ex:''},
  'tt-DL':      {title:'DL — Length oversize (mm)', desc:'Delta value added to the tool length L. Positive = tool cuts shallower, negative = tool cuts deeper. Used for wear / length compensation in TOOL CALL.', ex:'TOOL CALL 1 Z S3000 F800 DL-0.2'},
  'tt-DR':      {title:'DR — Radius oversize (mm)', desc:'Table DR = physical oversize of the real MILL tool (cuts wider). DR in a TOOL CALL = programmed allowance, ADDED to the table value; it offsets only the tool PATH (RL/RR, cycles) while the physical cut stays the same — e.g. TOOL CALL DR+0.2 leaves 0.2 mm finishing stock on the wall, exactly like the real control. DRILL/REAMER: never reshapes the cut. COUNTERSINK: does NOT reshape the cone — path offset only (RL/RR, CYCL DEF 208). Pair with DL = -DR/tan(T-ANGLE/2) so the cone\u2019s own edge meets that offset path.', ex:'TOOL CALL 1 Z S3000 F800 DR+0.1'},
  'tt-DR2':     {title:'DR2 — R2 oversize (mm)', desc:'Delta value added to the corner radius R2 — the same idea as DR, but for the rounded corner of a toroidal / ball-nose cutter.', ex:''},
  'tt-CUT':     {title:'CUT — Number of teeth', desc:'Reference number of cutting edges (flutes). It is stored and exported but does not change calculations or cut geometry in the simulator.', ex:''},
  'tt-RCUTS':   {title:'RCUTS — Center-cutting teeth', desc:'Number of cutting edges that reach the tool center. Cycle 208 permits direct axial boring only when RCUTS is greater than 0, Cycles 251 to 253 then also plunge where the room is short; a MILL tool with RCUTS 0 that plunges vertically into solid stock raises a warning.', ex:''},
  'tt-LCUTS':   {title:'LCUTS — Tooth length (mm)', desc:'MILL: cutting-edge length along the tool axis — how far up the flutes cut (full ball-nose auto-uses R2). DRILL/REAMER: the real cutting/flute height, no link to R or T-ANGLE (rule of thumb: ~6\u00d7 diameter for a standard drill). The shank above LCUTS does not cut: stock it touches turns red with a collision warning (not checked for the automatic ball-nose value). COUNTERSINK: required, together with T-ANGLE — sets the tool\u2019s max diameter for simulation: \u00d8 = 2\u00d7LCUTS\u00d7tan(T-ANGLE/2), measured from the imaginary sharp apex (independent of R).', ex:''},
  'tt-ANGLE':   {title:'ANGLE — Max ramp angle (°)', desc:'Maximum helical plunge / ramp-in angle. In Cycle 208 a non-zero value limits the programmed Q334 descent per revolution. Cycles 251 to 253 use it for helical and reciprocating plunging (Q366 = 1 or 2).', ex:''},
  'tt-TANGLE':  {title:'T-ANGLE — Tool point angle (°)', desc:'Full included angle of a pointed tool tip — drill 118° (default for new DRILL tools), center drill 142°, countersink/chamfer — any angle (required, together with LCUTS). 0 disables the conical tip (flat end mill / ball nose). DRILL: point widens up to the real R, then a constant-R shank. COUNTERSINK: widens from R (usually \u22480.001) up to the LCUTS-derived max diameter.', ex:''},
  'tt-PITCH':   {title:'PITCH — Thread pitch (mm)', desc:'Optional Tool Table pitch for taps. When non-zero, Cycles 207 and 209 require |Q239| to match it before generating a synchronized tapping path; Cycle 206 warns when Q206 / S does not match it.', ex:'PITCH 1.25 for an M8×1.25 tap'},
  'tt-TL':      {title:'TL — Tool locked', desc:'When set, TOOL CALL cannot use this tool. If RT names an unlocked replacement, the simulator uses it automatically; otherwise validation stops the run.', ex:''},
  'tt-RT':      {title:'RT — Replacement tool', desc:'Tool number of an unlocked twin / sister tool used automatically when this tool is locked. 0 = no replacement.', ex:''},
  'tt-TIME2':   {title:'TIME2 — Tool life limit (min)', desc:'Cutting-time limit for the completed simulation. Reaching it locks the tool for the next run. 0 = no limit.', ex:''},
  'tt-CURTIME': {title:'CUR.TIME — Current run cutting time', desc:'Cutting time calculated for the most recently completed simulation, shown against TIME2. It is recalculated rather than added again when the same program is rerun.', ex:''},
  'tt-DOC':     {title:'DOC — Documentation note', desc:'A free-text note about the tool (e.g. manufacturer, part number, special notes). Purely informational.', ex:''},
  'undo':       {title:'↺ Undo', desc:'Reverts the last editing change. Snapshots are taken before destructive edits (typing a new line, deleting, pasting, entering field mode on a line). The number in parentheses is how many undo steps are available.', ex:''},
  'redo':       {title:'↻ Redo', desc:'Re-applies a change that was just undone. Available only right after an Undo — any new edit clears the redo stack.', ex:''},
  'editor-reset':{title:'↺ Reset', desc:'Discards all changes and restores the default starter program. Asks for confirmation first.', ex:''},
  'editor-clear':{title:'✕ Clear', desc:'Erases the program body but keeps the BEGIN PGM / END PGM lines, so the validator stays happy. Asks for confirmation first.', ex:''},
  'editor-zoom':{title:'A− / A+ — Editor text size', desc:'Shrinks or enlarges the font size of the code editor and line numbers. Purely a display preference — has no effect on the program itself.', ex:''},
};



// ── Kontexthilfe: deutsche Übersetzung (Overlay) ─────────────────
// Das englische HELP_MAP oben bleibt die Quelle. Hier werden nur title/desc
// lokalisiert; ex (Klartext-NC-Code) bleibt unverändert. Terminologie nach
// HEIDENHAIN Benutzer-Handbuch Klartext-Dialog / Zyklen (TNC 640/620).
var HELP_MAP_DE = {
  'run':      {title:'Start', desc:'Startet die Simulation ab der aktuellen Position. Das Werkzeug durchläuft alle Sätze fortlaufend. Mit der Tempo-Steuerung (− / +) passt du die Abspielgeschwindigkeit an.'},
  'step':     {title:'Schritt', desc:'Führt jeweils einen Satz aus. Jeder Klick springt zum nächsten NC-Satz. Nützlich, um einzelne Bewegungen zu prüfen.'},
  'stop':     {title:'Stopp', desc:'Hält die Simulation an der aktuellen Position an. Zum Fortsetzen Start drücken. Nach dem Anhalten kannst du auch Verfeinern auslösen, um das hochauflösende Netz zu sehen.'},
  'reset':    {title:'Reset', desc:'Setzt die Simulation an den Anfang zurück. Das Werkstück nimmt wieder seine Ausgangsform an und das Werkzeug fährt auf die Startposition.'},
  'q-low':    {title:'Qualität: Niedrig (100 vox)', desc:'Zielt auf Zellen bis 1 mm. Schnellste Option für schwächere Geräte und rasche Bahnprüfungen. Feine Details unter ~1 mm erscheinen evtl. nicht. Bei sehr großen Rohteilen passt sich das Gitter an das Speicherbudget an.'},
  'q-med':    {title:'Qualität: Standard (150 vox)', desc:'Zielt auf ausgewogene 0,7-mm-Zellen und bis zu 150 Voxel an der längsten Seite. Empfohlen für die normale Simulation. Bei sehr großen Rohteilen passt sich das Gitter an das Speicherbudget an.'},
  'q-high':   {title:'Qualität: Hoch (200 vox)', desc:'Zielt auf 0,5-mm-Zellen und bis zu 200 Voxel an der längsten Seite. Braucht mehr Speicher und Rechenzeit. Bei sehr großen Rohteilen passt sich das Gitter an das Speicherbudget an.'},
  'view-3d':  {title:'3D-Ansicht', desc:'Interaktive 3D-Darstellung von Werkstück und Werkzeug. Ziehen zum Drehen, Scrollen zum Zoomen, Rechtsziehen zum Verschieben. Nach der Simulation Verfeinern für ein hochauflösendes Netz nutzen.'},
  'view-2d':  {title:'XY-Werkzeugbahn', desc:'Draufsicht (2D) der Werkzeugbahn. Orange = Vorschubwege, Blau = Eilgangwege. Nützlich, um die Bahngeometrie vor der vollen Simulation zu prüfen.'},
  'view-tools':{title:'Werkzeugtabelle', desc:'Werkzeuge mit ihrer Geometrie definieren: Radius R, Länge L, Schneidenlänge, Spitzenwinkel, Kugelradius R2, DL/DR-Aufmaße. Werkzeuge werden im TOOL CALL über die Nummer aufgerufen.'},
  'view-presets':{title:'Ansichtswürfel & Projektion', desc:'Der Würfel dreht sich mit der 3D-Ansicht und zeigt, von welcher Seite du schaust. Ein Klick auf eine Seite zeigt sie gerade von vorn, zentriert und eingepasst, ein Klick auf eine Ecke die Ansicht von dieser Ecke; die Pfeile neben dem Würfel führen zur nächsten Seite. Das Haus stellt die isometrische Ansicht wieder her. Persp/Ortho wechselt die Projektion bei gleichem Zielpunkt und gleicher Größe.'},
  'path':     {title:'Bahn — Werkzeugbahn-Anzeige', desc:'Schaltet die 3D-Werkzeugbahnlinien ein/aus. Orange Linien = Zerspanungswege (Vorschub), blaue Linien = Eilgangbewegungen (FMAX).'},
  'P':        {title:'P — Polarkoordinaten', desc:'Schaltet in den Polarmodus. PR ist der Radius, PA der absolute Winkel; I macht einen Wert inkremental: IPR zählt vom aktuellen Radius, IPA vom aktuellen Winkel. Zuerst CC setzen.'},
  'I':        {title:'I — Inkremental umschalten', desc:'Schaltet den gewählten Koordinaten-Token zwischen absolut (X+50) und inkremental (IX+50) um. Inkrementale Werte beziehen sich auf die aktuelle Position.'},
  'L':        {title:'L — Gerade', desc:'Verfährt das Werkzeug geradlinig zu den angegebenen Koordinaten. Weggelassene Achsen behalten ihre Position. F setzt den Vorschub in mm/min, FMAX ist Eilgang.'},
  'C':        {title:'C — Kreisbahn (um CC)', desc:'Kreisbewegung um den zuletzt gesetzten CC-Mittelpunkt zum Endpunkt. DR+ = gegen den Uhrzeigersinn, DR− = im Uhrzeigersinn. IX/IY zählen ab der letzten Position. Ohne Endpunkt entsteht ein Vollkreis. LIN_Z überlagert eine lineare Z-Bewegung (Helix). Liegt CC in der Ebene X/Z oder Y/Z, steht der Bogen senkrecht: Gib den Endpunkt mit Z an, ohne LIN_Z, RL und RR.'},
  'CC':       {title:'CC — Kreismittelpunkt', desc:'Legt Mittelpunkt bzw. Pol fest. IX/IY beziehen sich auf die letzte Werkzeugposition; CC ohne Koordinaten übernimmt diese Position. Die zwei Achsen wählen die Ebene: X und Y wie üblich, X und Z oder Y und Z für senkrechte Bögen mit C und CP. Eine Achse allein behält die Ebene bei.'},
  'CR':       {title:'CR — Kreisbahn (Radius)', desc:'Kreisbahn über den Radius R definiert. DR+ = gegen den Uhrzeigersinn, DR− = im Uhrzeigersinn. R+ wählt einen Bogen bis 180°, R− einen Bogen über 180°. IX/IY zählen ab der letzten Position. LIN_Z überlagert eine lineare Z-Bewegung.'},
  'CT':       {title:'CT — Tangentiale Kreisbahn', desc:'Kreisbahn, die tangential an das unmittelbar vorhergehende Konturelement anschließt. IX/IY zählen ab der letzten Position. LIN_Z überlagert eine lineare Z-Bewegung; die Tangentialität bleibt in der XY-Ebene.'},
  'RND':      {title:'RND — Ecken-Runden', desc:'Fügt einen tangentialen Rundungsbogen mit Radius R zwischen zwei Konturelemente ein, Geraden oder Kreisbögen. Direkt vor CT ist er nicht möglich. Ein optionales F gilt nur im RND-Satz.'},
  'CHF':      {title:'CHF — Fase', desc:'Fügt eine gerade Fase der angegebenen Länge zwischen zwei Geraden ein. Neben einem Kreisbogen RND verwenden. Ein optionales F gilt nur im CHF-Satz.'},
  'APPR/DEP': {title:'APPR/DEP — Anfahren und Wegfahren', desc:'Ersetzt die Bedienleiste des Editors durch die APPR/DEP-Funktionsfamilie, während der Programmtext sichtbar bleibt. APPR oder DEP und danach LT, LN, CT oder LCT wählen; erneutes Drücken von APPR/DEP schließt die Auswahl.'},
  'APPR LT':  {title:'APPR LT — Tangentiales Anfahren auf einer Geraden', desc:'Fährt von PS über PH und nähert PA tangential auf einer Geraden der Länge LEN. R0, RL und RR sind erlaubt.'},
  'APPR LN':  {title:'APPR LN — Senkrechtes Anfahren auf einer Geraden', desc:'Nähert PA auf einer Geraden der Länge LEN senkrecht zum ersten Konturelement. Erfordert RL oder RR.'},
  'APPR CT':  {title:'APPR CT — Tangentiales Anfahren auf einer Kreisbahn', desc:'Nähert PA tangential auf einer Kreisbahn mit vorzeichenbehaftetem R und Zentriwinkel CCA. Erfordert RL oder RR.'},
  'APPR LCT': {title:'APPR LCT — Anfahren auf Gerade und Kreisbahn', desc:'Fährt von PS nach PH auf einer Geraden und von PH nach PA auf einem Kreis, der an Gerade und erstes Konturelement tangiert. R muss positiv sein.'},
  'DEP LT':   {title:'DEP LT — Tangentiales Wegfahren auf einer Geraden', desc:'Verlässt PE tangential auf einer Geraden der Länge LEN und hebt die Radiuskorrektur automatisch auf.'},
  'DEP LN':   {title:'DEP LN — Senkrechtes Wegfahren auf einer Geraden', desc:'Verlässt PE auf einer Geraden der Länge LEN senkrecht zum letzten Konturelement und hebt die Radiuskorrektur automatisch auf.'},
  'DEP CT':   {title:'DEP CT — Tangentiales Wegfahren auf einer Kreisbahn', desc:'Verlässt PE tangential auf einer Kreisbahn mit vorzeichenbehaftetem R und Zentriwinkel CCA und hebt die Radiuskorrektur automatisch auf.'},
  'DEP LCT':  {title:'DEP LCT — Wegfahren auf Kreisbahn und Gerade', desc:'Verlässt PE auf einer tangentialen Kreisbahn und fährt anschließend tangential zum programmierten Endpunkt PN. R muss positiv sein; die Radiuskorrektur wird automatisch aufgehoben.'},
  'LP':       {title:'LP — Gerade polar', desc:'Polare Gerade. Ohne PR bleibt der aktuelle Radius erhalten; IPR ändert den Radius und IPA den Winkel ab der aktuellen Position. Der Winkel zählt ab der X-Achse; mit CC in X/Z zählt er von Z nach X, in Y/Z von Y nach Z.'},
  'CP':       {title:'CP — Kreisbahn polar', desc:'Polare Kreisbahn um CC. PA ist absolut, IPA inkremental; ohne Winkel entsteht ein Vollkreis. IZ erzeugt zusammen mit IPA eine Helix. IPA und DR brauchen dasselbe Vorzeichen. Mit CC in X/Z oder Y/Z steht der Bogen senkrecht, zum Beispiel beim Einfahren in ein Gewinde; IZ geht dort nicht. RL und RR gehören in den Satz L oder LP davor.'},
  'BLK FORM': {title:'BLK FORM — Rohteil', desc:'Definiert das Rohteil als rechteckigen Quader. 0.1 ist die MIN-Ecke, 0.2 die MAX-Ecke. Z+ ist die Oberfläche.'},
  'TOOL CALL':{title:'TOOL CALL — Werkzeug-Aufruf', desc:'Ruft ein Werkzeug über die Nummer auf. Z = Spindelachse. S = Spindeldrehzahl in U/min. F = Vorschub in mm/min. Ohne Werkzeugnummer ändert TOOL CALL S5000 nur die Drehzahl. Steht das Werkzeug unter der Rohteil-Oberkante, hebt der Simulator es zuerst an und warnt; an der Maschine hängt das vom Werkzeugwechsel-Programm ab.'},
  'TOOL DEF': {title:'TOOL DEF — Werkzeug vordefinieren', desc:'Lädt ein Werkzeug ins Magazin vor, damit es ohne vollen Werkzeugwechsel für den nächsten TOOL CALL bereitsteht.'},
  'CYCL DEF': {title:'CYCL DEF — Zyklus definieren', desc:'Definiert einen festen Bohr-/Fräszyklus mit Q-Parametern. Der Zyklus läuft, wenn er mit CYCL CALL an jeder Bohrposition aufgerufen wird. Die Zyklen 7, 8, 10 und 247 ändern stattdessen das Koordinatensystem, 220 und 221 führen den Bearbeitungszyklus auf einem Muster aus: Sie wirken sofort, der definierte Bearbeitungszyklus bleibt erhalten.'},
  'CYCL DEF 7': {title:'CYCL DEF 7 — Nullpunkt-Verschiebung', desc:'Verschiebt den Nullpunkt für alle folgenden Sätze. X, Y und Z beziehen sich auf den Bezugspunkt, IX, IY und IZ auf die aktuelle Verschiebung. Nicht programmierte Achsen behalten ihre Verschiebung. X+0 Y+0 Z+0 setzt sie zurück.'},
  'CYCL DEF 8': {title:'CYCL DEF 8 — Spiegelung', desc:'Spiegelt die Bearbeitungsebene am aktiven Nullpunkt. Eine gespiegelte Achse kehrt den Umlaufsinn um: RL wirkt wie RR und DR+ wie DR-. Bei zwei Achsen bleibt er erhalten. CYCL DEF 8.1 ohne Achse setzt die Spiegelung zurück.'},
  'CYCL DEF 10': {title:'CYCL DEF 10 — Drehung', desc:'Dreht die Bearbeitungsebene um den aktiven Nullpunkt, positive Winkel gegen den Uhrzeigersinn. IROT addiert zum aktuellen Winkel. Eine aktive RL/RR wird aufgehoben; danach X und Y verfahren. ROT+0 setzt die Drehung zurück. Die Reihenfolge der Zyklen 7, 8 und 10 zählt: Erst verschieben, dann drehen heißt Drehung um den verschobenen Nullpunkt.'},
  'CYCL DEF 247': {title:'CYCL DEF 247 — Bezugspunkt setzen', desc:'Aktiviert einen Bezugspunkt und setzt Nullpunkt-Verschiebung, Spiegelung und Drehung zurück. Der Simulator hat keine Bezugspunkt-Tabelle: Jede Nummer bedeutet X0 Y0 Z0 der BLK FORM.'},
  'CYCL DEF 203': {title:'CYCL DEF 203 — Universal-Bohren', desc:'Bohrt in Zustellungen Q202, die jeweils um Q212 kleiner werden, aber nicht kleiner als Q205. Nach Q213 Spanbrüchen (Rückzug um Q256) fährt das Werkzeug mit Q208 zum Entspanen aus der Bohrung, verweilt Q210 und fährt mit FMAX zurück. Q211 ist die Verweilzeit unten; danach fährt das Werkzeug mit FMAX heraus. Q208 darf FMAX sein; 0 bedeutet Q206.'},
  'CYCL DEF 205': {title:'CYCL DEF 205 — Universal-Tiefbohren', desc:'Bohrt mit Entspanen nach jeder Zustelltiefe Q202 und Spanbruch alle Q257 (Rückzug um Q256). Nach dem Entspanen fährt das Werkzeug mit Q373 (0 = FMAX) auf einen Vorhalteabstand, der von Q258 bis Q259 geht. Mit Q379 beginnt das Bohren tiefer, in einer Pilotbohrung, angefahren mit Q253. Herausgefahren wird mit Q208.'},
  'CYCL DEF 240': {title:'CYCL DEF 240 — Zentrieren', desc:'Zentriert auf die Tiefe Q201 (Q343 = 0) oder bis der Kegel an der Oberfläche Q344 breit ist (Q343 = 1, braucht T-ANGLE in der Werkzeugtabelle). Bei einer Vorbohrung Q342 fährt das Werkzeug mit Q253 bis dorthin, wo sein Kegel die Bohrung berührt. Herausgefahren wird mit FMAX.'},
  'CYCL DEF 206': {title:'CYCL DEF 206 — Gewindebohren', desc:'Bohrt ein Gewinde mit Ausgleichsfutter in einer Bewegung mit dem Vorschub Q206 = S × Steigung. Die Gangrichtung kommt von der laufenden Spindel: M3 Rechtsgewinde, M4 Linksgewinde. Unten verweilt das Werkzeug Q211, die Spindel kehrt um und das Werkzeug fährt mit Q206 auf den Sicherheitsabstand. Die Steuerung schaltet die Spindel nicht ein: Eine stehende Spindel oder eine Steigung Q206 / S, die nicht zur PITCH des Werkzeugs passt, ergibt eine Warnung.'},
  'CYCL DEF 207': {title:'CYCL DEF 207 — Gewindebohren ohne Ausgleichsfutter', desc:'Bohrt ein Gewinde ohne Ausgleichsfutter in einem Durchgang. Spindel und Vorschub laufen synchron: Vorschub = |Q239| × S, das Vorzeichen von Q239 gibt die Gangrichtung (+ rechts, − links). Der Zyklus dreht die Spindel selbst; danach läuft sie nur, wenn vorher M3 oder M4 aktiv war. Q239 muss zu einer PITCH in der Werkzeugtabelle passen.'},
  'CYCL DEF 251': {title:'CYCL DEF 251 — Rechtecktasche', desc:'Fräst eine Rechtecktasche: Q215 wählt Schruppen, Schlichten oder beides. Q218 und Q219 sind die Seiten, Q220 der Eckenradius, Q367 die Werkzeugposition (0 = Mitte). Geschlichtet wird nur mit Aufmaß Q368 (Seite) oder Q369 (Tiefe); Q369 darf so groß sein wie die ganze Tiefe. Q366 = 1 (Helix) und 2 (pendelnd) brauchen ein Werkzeug mit ANGLE größer als 0.'},
  'CYCL DEF 252': {title:'CYCL DEF 252 — Kreistasche', desc:'Fräst eine Kreistasche mit dem Durchmesser Q223 um die Werkzeugposition. Umfang, Aufmaße (Q369 bis zur ganzen Tiefe) und Eintauchen wie in Zyklus 251; senkrechtes Eintauchen (Q366 = 0) braucht ein Werkzeug mit ANGLE 0 oder 90.'},
  'CYCL DEF 253': {title:'CYCL DEF 253 — Nutenfräsen', desc:'Fräst eine gerade Nut: Q218 ist die Gesamtlänge, Q219 die Breite, Q374 die Drehlage und Q367 die Werkzeugposition (0 = Mitte). Eine Nut in Werkzeugbreite wird nur entlang der Mitte gefräst. Bei Q367 ungleich 0 bleibt das Werkzeug nach dem Zyklus im Zentrum des linken Nutkreises.'},
  'CYCL DEF 256': {title:'CYCL DEF 256 — Rechteckzapfen', desc:'Fräst einen Rechteckzapfen Q218 x Q219 vom Rohteil Q424 x Q425 nach innen. Das Werkzeug taucht neben dem Rohteil ein, 2 mm rechts davon (Q437 = 0), und fräst Umläufe mit einer Zustellung von höchstens Q370 x R; von einer Ecke aus (Q437 = 1 bis 4) fräst es auf einer Spirale. Q220 rundet (+) oder fast (-) die Ecken, Q224 dreht den Zapfen und Q367 sagt, wo das Werkzeug beim Aufruf steht. Nach dem Zyklus bleibt das Werkzeug neben dem Zapfen.'},
  'CYCL DEF 257': {title:'CYCL DEF 257 — Kreiszapfen', desc:'Fräst einen Kreiszapfen Q223 vom Rohteil-Durchmesser Q222 nach innen auf einer Spirale, mit einer Zustellung von höchstens Q370 x R. Das Werkzeug taucht 2 mm außerhalb des Rohteils beim Polarwinkel Q376 ein (-1 = automatisch; der Simulator beginnt auf +X) und verlässt den Zapfen tangential um 2 mm. Nach dem Zyklus bleibt das Werkzeug neben dem Zapfen.'},
  'CYCL DEF 233': {title:'CYCL DEF 233 — Planfräsen', desc:'Planfräst das Rechteck Q218 x Q219 von Q227 bis Q386 in gleichen Zustellungen von höchstens Q202; die letzte Zustellung fräst das Aufmaß Q369 mit Q385. Q389 wählt mäanderförmig (0, 1), zeilenweise (2, 3) oder spiralförmig nach innen (4); Q350 = 2 legt die Bahnen in Y. Q367 sagt, wo das Werkzeug beim Aufruf steht (-1 = Startecke; die Vorzeichen von Q218 und Q219 zeigen in die Fläche). Die Begrenzungen Q347 bis Q349 markieren Seiten mit einer Wand: dort enden die Bahnen, beim Schruppen bleibt Q368 stehen und die Wand wird geschlichtet.'},
  'CYCL DEF 232': {title:'CYCL DEF 232 — Planfräsen', desc:'Planfräst das Rechteck Q218 x Q219 ab der Startecke Q225/Q226 (absolut), von Q227 bis Q386 in gleichen Zustellungen von höchstens Q202, die letzte mit dem Aufmaß Q369 und Q385. Ist Q369 die ganze Höhe, läuft nur diese. Q389 = 0 und 1 fräsen mäanderförmig, 2 zeilenweise; jede weitere Zustellung läuft in Gegenrichtung. Ein Eckenradius R2 des Werkzeugs verkleinert die Zustellung Q370 x R.'},
  'CYCL DEF 14': {title:'CYCL DEF 14 — Kontur', desc:'Nennt die Label, die die Kontur beschreiben; wirkt sofort. Zyklus 25 verwendet nur das erste Label, die Zyklen 21 bis 24 alle. Die Unterprogramme stehen nach M30: Der erste Satz ist der Startpunkt mit X und Y und RL oder RR, danach L, C, CC, CR, CT, LP, CP, RND und CHF, ohne Z, Vorschub und M-Funktionen. RL oder RR im zweiten Satz gilt ebenfalls für die ganze Kontur. Q-Berechnungen, CALL LBL und die Sprünge FN 9 bis FN 12 dürfen die Kontur aufbauen, zum Beispiel eine Ellipse. LBL 0 beendet die Kontur; ihr Ende darf den Anfang überlappen. Bei einer Tasche läuft das korrigierte Werkzeug innen an der Kontur (im Uhrzeigersinn mit RR, gegen den Uhrzeigersinn mit RL), bei einer Insel außen.'},
  'CYCL DEF 20': {title:'CYCL DEF 20 — Kontur-Daten', desc:'Daten für die Zyklen 21 bis 24; wirkt sofort. Q1 ist die Tiefe unter der Oberfläche Q5, Q2 die seitliche Zustellung als Faktor des Werkzeugradius, Q3 und Q4 sind die Aufmaße für Seite und Tiefe, Q6 der Sicherheits-Abstand und Q7 die absolute sichere Höhe. Q8 rundet die Innenecken der äußersten Bahn, Q9 = +1 ist Gleichlauf und -1 Gegenlauf. Q1 bis Q20 nicht als Programm-Parameter verwenden.'},
  'CYCL DEF 21': {title:'CYCL DEF 21 — Vorbohren', desc:'Bohrt an jedem Punkt, an dem Zyklus 22 in die Konturtasche eintaucht, bis zum Aufmaß Q4, in Zustellungen von Q10. Q13 ist die Nummer des Werkzeugs für Zyklus 22 (0 = aktuelles Werkzeug). Vorher die Zyklen 14 und 20 definieren.'},
  'CYCL DEF 22': {title:'CYCL DEF 22 — Räumen', desc:'Räumt die Tasche aus Zyklus 14 von innen nach außen und um ihre Inseln herum. Taschen und Inseln dürfen sich überlagern: Zwei Taschen werden addiert, wenn die erste außerhalb der zweiten beginnt; beginnt sie innerhalb, wird nur die gemeinsame Fläche gefräst. Q10 ist die Zustellung, Q401 verringert den Vorschub bei vollem Eingriff. Q19 mit ANGLE des Werkzeugs taucht auf einer Schraubenlinie ein, Q19 = 0 senkrecht. Mit der Nummer eines größeren Werkzeugs in Q18 wird nur das Material gefräst, das dieses Werkzeug stehen ließ.'},
  'CYCL DEF 23': {title:'CYCL DEF 23 — Schlichten Tiefe', desc:'Schlichtet den Boden der Konturtasche: Fräst die Bahnen von Zyklus 22 noch einmal auf der Tiefe Q1 und nimmt so das Aufmaß Q4 aus Zyklus 20 weg. Das Aufmaß Q3 an der Seite bleibt für Zyklus 24. Das Werkzeug fährt auf einem senkrechten Kreisbogen auf den Boden, wenn genug Platz ist, sonst gerade.'},
  'CYCL DEF 24': {title:'CYCL DEF 24 — Schlichten Seite', desc:'Schlichtet die Wände der Konturtasche und ihrer Inseln, jede Kontur einzeln in Zustellungen von Q10, mit einem tangentialen Kreisbogen an die Wand und von ihr weg. Q14 ist das Aufmaß, das stehen bleibt. Der Werkzeugradius plus Q14 muss kleiner sein als der Radius des Ausräum-Werkzeugs Q438 plus Q3 aus Zyklus 20; mit nur einem Werkzeug darf Q3 also nicht 0 sein. Um eine Kontur von außen zu fräsen, nur eine Insel definieren, Q438 = 0 und Q3 größer als Werkzeugradius plus Q14.'},
  'CYCL DEF 270': {title:'CYCL DEF 270 — Konturzug-Daten', desc:'Legt das An- und Wegfahren von Zyklus 25 fest; vorher definieren. Q390 = 1 fährt auf einem tangentialen Kreisbogen an (Radius Q392, Winkel Q393), 2 auf einer tangentialen Geraden und 3 senkrecht (Länge Q394). Q391 ist die Radiuskorrektur (0 = R0, 1 = RL, 2 = RR); das Kontur-Unterprogramm darf dann kein RL oder RR enthalten.'},
  'CYCL DEF 25': {title:'CYCL DEF 25 — Konturzug', desc:'Fräst entlang der offenen oder geschlossenen Kontur aus Zyklus 14, von Q5 um Q1 nach unten in Zustellungen von Q10, und lässt das Aufmaß Q3 stehen. RL oder RR im Unterprogramm (oder Zyklus 270) bestimmt die Seite; Q15 wählt Gleichlauf (+1), Gegenlauf (-1) oder Pendeln (0). Mit der Nummer eines größeren Werkzeugs in Q18 wird nur das Material gefräst, das dieses Werkzeug stehen ließ.'},
  'CYCL DEF 220': {title:'CYCL DEF 220 — Muster Kreis', desc:'Führt den letzten Bearbeitungszyklus an Punkten auf einem Kreis aus, sofort und ohne CYCL CALL. Q216 und Q217 sind die Mitte, Q244 der Durchmesser, Q245 und Q246 der erste und letzte Winkel, Q241 die Anzahl. Q200, Q203 und Q204 ersetzen die Werte des Bearbeitungszyklus.'},
  'CYCL DEF 221': {title:'CYCL DEF 221 — Muster Linien', desc:'Führt den letzten Bearbeitungszyklus an Punkten in Zeilen und Spalten aus, sofort und ohne CYCL CALL. Q225 und Q226 sind der erste Punkt, Q237 und Q238 die Abstände, Q242 die Spalten, Q243 die Zeilen, Q224 die Drehlage. Jede zweite Zeile läuft rückwärts. Q200, Q203 und Q204 ersetzen die Werte des Bearbeitungszyklus, Q224 auch den Wert von Zyklus 251.'},
  'CYCL CALL':{title:'CYCL CALL — Zyklus aufrufen', desc:'Führt den zuletzt definierten CYCL DEF an der aktuellen X/Y-Position aus. Vor dem Aufruf mit FMAX auf die Bohrposition fahren. M99 am Ende eines Positioniersatzes oder allein in einem Satz macht dasselbe. Schalte vorher die Spindel mit M3 oder M4 ein. CYCL CALL POS fährt X, Y und Z selbst an; Z verschiebt die Werkstück-Oberfläche des Zyklus, F gilt nur für diese Anfahrt.'},
  'LBL':      {title:'LBL — Label (Unterprogramm)', desc:'Markiert den Beginn eines Unterprogramms. LBL 0 markiert das Ende. Labels lassen sich mit CALL LBL aufrufen und wiederholen.'},
  'CALL LBL': {title:'CALL LBL — Label aufrufen', desc:'Führt ein Unterprogramm mit Label aus. REP N wiederholt es N-mal (1 REP = insgesamt 2 Ausführungen). Label und Wiederholungen dürfen Q-Parameter sein.'},
  'FN 9':     {title:'FN 9 bis FN 12 — Bedingter Sprung', desc:'Springt zu einem Label, wenn die Bedingung erfüllt ist, sonst folgt der nächste Satz. FN 9 = gleich (EQU) oder IS DEFINED / IS UNDEFINED, FN 10 = ungleich (NE), FN 11 = größer (GT), FN 12 = kleiner (LT).'},
  'M0':       {title:'M0 — Programm-Halt', desc:'Hält das Programm an. Zum Fortsetzen Start drücken. Nützlich zum Prüfen der Werkzeugposition oder für einen Spannmittelwechsel.'},
  'M3':       {title:'M3 — Spindel EIN im Uhrzeigersinn', desc:'Startet die Spindel im Uhrzeigersinn (Standard für rechtsschneidende Werkzeuge). Nach TOOL CALL verwenden.'},
  'M4':       {title:'M4 — Spindel EIN gegen den Uhrzeigersinn', desc:'Startet die Spindel gegen den Uhrzeigersinn. Für linksschneidende Werkzeuge.'},
  'M5':       {title:'M5 — Spindel STOPP', desc:'Hält die Spindel an. Vor dem Werkzeugwechsel verwenden.'},
  'M7':       {title:'M7 — Kühlmittel EIN (Sprühnebel)', desc:'Schaltet die Sprühnebel-Kühlung ein.'},
  'M8':       {title:'M8 — Kühlmittel EIN (Flutung)', desc:'Schaltet die Flutkühlung ein. Nach TOOL CALL verwenden.'},
  'M9':       {title:'M9 — Kühlmittel AUS', desc:'Schaltet alle Kühlmittel aus. Vor dem Werkzeugwechsel verwenden.'},
  'M30':      {title:'M30 — Programm-Ende', desc:'Beendet das Programm und setzt es an den Anfang zurück. Entspricht END PGM.'},
  'M':        {title:'M — Zusatzfunktion', desc:'M-Funktionen steuern Maschinen-Zusatzfunktionen: Spindel (M3/M4/M5), Kühlmittel (M7/M8/M9), Programm-Halt (M0), Programm-Ende (M30). M99 ruft den Zyklus einmal auf, auch allein in einem Satz. Nach TOOL CALL immer M3 und M8, vor dem Werkzeugwechsel M5 und M9.'},
  'Q':        {title:'Q — Parameterzuweisung', desc:'Weist einer Q-Variablen einen Wert oder Ausdruck zu. Q-Variablen lassen sich überall statt Zahlenwerten verwenden. Unterstützt SIN, COS, TAN, SQRT, ABS und Arithmetik.'},
  'Q200':     {title:'Q200 — Sicherheits-Abstand', desc:'Inkrementaler Abstand über der Werkstück-Oberfläche, in dem das Werkzeug im Eilgang anfährt, bevor es auf Tiefe zustellt.'},
  'Q201':     {title:'Q201 — Tiefe', desc:'Bearbeitungstiefe als negativer inkrementaler Wert ab Q203 (Werkstück-Oberfläche). Z. B. −20 = 20 mm unter der Oberfläche.'},
  'Q206':     {title:'Q206 — Vorschub Tiefenzustellung', desc:'Vorschub für die zustellende Abwärtsbewegung. FAUTO nutzt den im TOOL CALL definierten Vorschub.'},
  'Q202':     {title:'Q202 — Zustell-Tiefe', desc:'Tiefe je Zustellung (Zustellung pro Schnitt). Auf 0 oder ≥ |Q201| setzen für einschrittiges Bohren.'},
  'Q203':     {title:'Q203 — Koord. Werkstück-Oberfläche', desc:'Absolute Z-Koordinate der Werkstück-Oberfläche. Meist der obere Z-Wert von BLK FORM 0.2.'},
  'Q204':     {title:'Q204 — 2. Sicherheits-Abstand', desc:'Inkrementale Höhe über der Oberfläche für den Endrückzug nach dem Zyklus. Das Werkzeug fährt im Eilgang hierher zurück.'},
  'Q208':     {title:'Q208 — Vorschub Rückzug', desc:'Vorschub für den Rückzug aus der Bohrung. 0 nutzt denselben Vorschub wie Q206.'},
  'Q239':     {title:'Q239 — Gewindesteigung', desc:'Gewindesteigung in mm. Positiv = Rechtsgewinde, negativ = Linksgewinde. Vorschub = Steigung × Drehzahl.'},
  'Q257':     {title:'Q257 — Bohrtiefe Spanbruch', desc:'Tiefe, die der Gewindebohrer vorrückt, bevor er zum Spanbruch leicht zurückzieht. 0 = kein Spanbruch.'},
  'Q256':     {title:'Q256 — Rückzugsfaktor bei Spanbruch', desc:'Faktor der Gewindesteigung Q239 für den kurzen Spanbruch-Rückzug (Rückzug = Q256 × Q239). 0 bewirkt den vollständigen Rückzug aus der Bohrung.'},
  'measure':  {title:'◎ Messen', desc:'Klick zum Aktivieren des Messmodus. Punkt erfasst X/Y/Z auf der Oberfläche, Abstand misst zwischen zwei Punkten, und Kreis Ø berechnet einen Kreis aus drei Klicks an Bohrung oder Zapfen (die 3 Punkte über den ganzen Umfang verteilen — Punkte eng beieinander liefern ein ungenaues Ergebnis). Erneut klicken zum Verlassen.'},
  'section':  {title:'◐ Schnitt', desc:'Schneidet das Werkstück mit einer verschiebbaren X-, Y- oder Z-Ebene auf, um innere Bohrungen und Taschen zu prüfen. Werkzeug und Werkzeugbahn bleiben ganz. Mit dem Regler verschieben und mit Umkehren die Seite wechseln.'},
  'bug-report':{title:'Fehlerbericht', desc:'Öffnet den Fehlerbericht-Dialog. Beschreibe, was schiefging; dein Programm wird automatisch mitgeschickt.'},
  'editor':   {title:'NC-Programm-Editor', desc:'Schreibe hier dein Heidenhain-Klartext-NC-Programm. Klicke eine Zeile für den Inline-Feldeditor. Nutze die Tastenfeld-Schaltflächen oben zum Einfügen von Befehlen. Zeilen, die mit ; beginnen, sind Kommentare.'},
  'export':   {title:'Export', desc:'Lädt das aktuelle NC-Programm als .H-Datei (Heidenhain-Format) herunter. Behalte sie als Sicherung oder prüfe sie sorgfältig, bevor du sie in eine echte TNC-Steuerung lädst.'},
  'share':    {title:'Teilen', desc:'Kopiert einen Link mit dem Programm, seinem Namen und den aufgerufenen Werkzeugen. Das Programm steckt nach # im Link selbst und wird nirgends hochgeladen. Wer den Link öffnet, wird zuerst gefragt; sein eigenes Programm bleibt mit Rückgängig erreichbar, und abweichende Werkzeuge kann er behalten. Manche Mail- und Chatprogramme kürzen Links über etwa 8000 Zeichen; ein langes Programm besser mit Export senden.'},
  'speed':    {title:'Simulationsgeschwindigkeit', desc:'Steuert das Abspieltempo der Simulation. − verlangsamt, + beschleunigt. Bereich 0,25× (langsam, um einzelne Bewegungen zu beobachten) bis 500× (schnelle Vorschau). Das Tempo beeinflusst die Genauigkeit nicht.'},
  'line-nums':{title:'Satznummern', desc:'Zeigt die Satznummer jeder NC-Zeile. Orange = gerade laufender Satz. Rot = Fehler, Gelb = Warnung. Zeige mit der Maus darauf, um die Löschen-Schaltfläche (✕) der Zeile einzublenden. Klick auf eine Satznummer springt dorthin.'},

  // ── Werkzeugtabelle-Spalten ──
  'tt-T':       {title:'T — Werkzeug-Nummer', desc:'Werkzeugnummer, die im TOOL CALL verwendet wird. Das aktive Werkzeug (durch den letzten TOOL CALL im Programm gewählt) ist mit ▶ hervorgehoben.'},
  'tt-TYPE':    {title:'TYPE — Werkzeugtyp', desc:'Fräser (Schaft- oder Kugelfräser, schneidet mit R/R2), Bohrer (Spiralbohrer oder Reibahle, fester Radius = R) oder Senker (Fase/Entgraten, beliebiger Winkel, R≈0,001 spitzenbezogen — Durchmesser über DR im TOOL CALL). Legt fest, welche Felder zählen und wie der Simulator zerspant.'},
  'tt-NAME':    {title:'NAME — Werkzeugname', desc:'Kurzer Bezeichner für das Werkzeug, z. B. END_MILL_D10. Max. 16 Zeichen, keine Leerzeichen. Rein beschreibend — vom NC-Programm selbst nicht genutzt.'},
  'tt-L':       {title:'L — Werkzeug-Länge (mm)', desc:'Abstand von der Spindel-Bezugsebene bis zur Werkzeugspitze. Für die Längenkorrektur in der Z-Achse.'},
  'tt-R':       {title:'R — Werkzeug-Radius (mm)', desc:'FRÄSER: Schneidenradius = Durchmesser / 2, für die RL/RR-Korrektur. BOHRER/REIBAHLE: der reale, feste Schneidenradius — der größte Radius außerhalb der Spitze; DR/RR/RL werden nicht angewandt. SENKER: meist ≈0,001 (scharfe Spitze); ein realer R ergibt eine flache/abgeschnittene Spitze dieses Radius — der Kegel weitet sich darüber weiter bis zum LCUTS/T-ANGLE-Maximaldurchmesser. Ändert sich nicht durch DR (DR ist nur Bahnversatz).'},
  'tt-R2':      {title:'R2 — Eckenradius (mm)', desc:'Radius der gerundeten Schneidenecke (Torus-/Kugelfräser). 0 = Schaftfräser mit flacher Stirn. R2 = R ergibt einen vollen Kugelfräser.'},
  'tt-DL':      {title:'DL — Aufmaß Länge (mm)', desc:'Delta-Wert, der zur Werkzeug-Länge L addiert wird. Positiv = Werkzeug schneidet flacher, negativ = tiefer. Für Verschleiß-/Längenkorrektur im TOOL CALL.'},
  'tt-DR':      {title:'DR — Aufmaß Radius (mm)', desc:'Tabellen-DR = physisches Aufmaß des realen FRÄSERS (schneidet breiter). DR im TOOL CALL = programmiertes Aufmaß, ADDIERT zum Tabellenwert; es versetzt nur die Werkzeug-BAHN (RL/RR, Zyklen), der physische Schnitt bleibt gleich — z. B. TOOL CALL DR+0.2 lässt 0,2 mm Schlichtaufmaß an der Wand stehen, genau wie an der echten Steuerung. BOHRER/REIBAHLE: verändert den Schnitt nie. SENKER: verformt den Kegel NICHT — nur Bahnversatz (RL/RR, CYCL DEF 208). Kombiniere mit DL = −DR/tan(T-ANGLE/2), damit die Kegelkante genau auf diese versetzte Bahn trifft.'},
  'tt-DR2':     {title:'DR2 — Aufmaß R2 (mm)', desc:'Delta-Wert, der zum Eckenradius R2 addiert wird — dasselbe Prinzip wie DR, aber für die gerundete Ecke eines Torus-/Kugelfräsers.'},
  'tt-CUT':     {title:'CUT — Anzahl der Schneiden', desc:'Referenzzahl der Schneiden. Wird gespeichert und exportiert, ändert im Simulator aber weder Berechnungen noch Schnittgeometrie.'},
  'tt-RCUTS':   {title:'RCUTS — über Mitte schneidende Schneiden', desc:'Anzahl der Schneiden, die bis zur Werkzeugmitte reichen. Zyklus 208 erlaubt direktes axiales Eintauchen nur, wenn RCUTS größer als 0 ist, die Zyklen 251 bis 253 tauchen dann auch bei wenig Platz ein; ein Fräser mit RCUTS 0, der senkrecht ins volle Material eintaucht, löst eine Warnung aus.'},
  'tt-LCUTS':   {title:'LCUTS — Schneidenlänge (mm)', desc:'FRÄSER: Schneidenlänge entlang der Werkzeugachse — wie weit die Schneiden hochschneiden (voller Kugelfräser nutzt automatisch R2). BOHRER/REIBAHLE: die reale Schneiden-/Nuthöhe, ohne Bezug zu R oder T-ANGLE (Faustregel: ~6× Durchmesser bei einem Standardbohrer). Der Schaft oberhalb von LCUTS schneidet nicht: berührtes Material wird rot und als Kollision gemeldet (nicht beim automatischen Kugelfräser-Wert). SENKER: erforderlich, zusammen mit T-ANGLE — legt den Maximaldurchmesser für die Simulation fest: Ø = 2×LCUTS×tan(T-ANGLE/2), gemessen ab der gedachten scharfen Spitze (unabhängig von R).'},
  'tt-ANGLE':   {title:'ANGLE — Max. Eintauchwinkel (°)', desc:'Maximaler Winkel für helikales Eintauchen / Rampen. In Zyklus 208 begrenzt ein Wert ≠ 0 die programmierte Q334-Zustellung pro Umdrehung. Die Zyklen 251 bis 253 nutzen ihn zum helixförmigen und pendelnden Eintauchen (Q366 = 1 oder 2).'},
  'tt-TANGLE':  {title:'T-ANGLE — Spitzenwinkel (°)', desc:'Voller Spitzenwinkel eines spitzen Werkzeugs — Bohrer 118° (Standard für neue BOHRER), Zentrierbohrer 142°, Senker/Fase — beliebiger Winkel (erforderlich, zusammen mit LCUTS). 0 deaktiviert die kegelige Spitze (Schaftfräser / Kugelfräser). BOHRER: Spitze weitet sich bis zum realen R, dann konstanter Schaft-R. SENKER: weitet sich von R (meist ≈0,001) bis zum aus LCUTS abgeleiteten Maximaldurchmesser.'},
  'tt-PITCH':   {title:'PITCH — Gewindesteigung (mm)', desc:'Optionale Gewindesteigung der Werkzeugtabelle für Gewindebohrer. Bei einem Wert ≠ 0 verlangen die Zyklen 207 und 209, dass |Q239| damit übereinstimmt, bevor eine synchronisierte Gewindebohrbahn erzeugt wird; Zyklus 206 warnt, wenn Q206 / S nicht übereinstimmt.'},
  'tt-TL':      {title:'TL — Werkzeug gesperrt', desc:'Wenn gesetzt, kann TOOL CALL dieses Werkzeug nicht verwenden. Nennt RT ein entsperrtes Ersatzwerkzeug, nutzt der Simulator es automatisch; sonst stoppt die Prüfung den Ablauf.'},
  'tt-RT':      {title:'RT — Schwester-Werkzeug', desc:'Werkzeugnummer eines entsperrten Schwester-Werkzeugs, das automatisch verwendet wird, wenn dieses Werkzeug gesperrt ist. 0 = kein Ersatz.'},
  'tt-TIME2':   {title:'TIME2 — Standzeit-Grenze (min)', desc:'Standzeit-Grenze für die abgeschlossene Simulation. Beim Erreichen wird das Werkzeug für den nächsten Ablauf gesperrt. 0 = keine Grenze.'},
  'tt-CURTIME': {title:'CUR.TIME — Aktuelle Standzeit', desc:'Für die zuletzt abgeschlossene Simulation berechnete Zerspanungszeit, angezeigt gegen TIME2. Bei erneutem Ablauf desselben Programms wird sie neu berechnet, nicht erneut addiert.'},
  'tt-DOC':     {title:'DOC — Dokumentationshinweis', desc:'Freitext-Notiz zum Werkzeug (z. B. Hersteller, Teilenummer, Besonderheiten). Rein informativ.'},
  'undo':       {title:'↺ Rückgängig', desc:'Macht die letzte Editieränderung rückgängig. Vor destruktiven Änderungen (neue Zeile tippen, Löschen, Einfügen, Feldmodus einer Zeile) werden Schnappschüsse angelegt. Die Zahl in Klammern zeigt die Anzahl der verfügbaren Rückgängig-Schritte.'},
  'redo':       {title:'↻ Wiederholen', desc:'Wendet eine gerade rückgängig gemachte Änderung erneut an. Nur direkt nach einem Rückgängig verfügbar — jede neue Änderung leert den Wiederholen-Speicher.'},
  'editor-reset':{title:'↺ Reset', desc:'Verwirft alle Änderungen und stellt das Standard-Startprogramm wieder her. Fragt zuerst nach Bestätigung.'},
  'editor-clear':{title:'✕ Leeren', desc:'Löscht den Programmkörper, behält aber die Zeilen BEGIN PGM / END PGM, damit die Prüfung zufrieden bleibt. Fragt zuerst nach Bestätigung.'},
  'editor-zoom':{title:'A− / A+ — Editor-Textgröße', desc:'Verkleinert oder vergrößert die Schriftgröße von Code-Editor und Satznummern. Reine Anzeigeeinstellung — ohne Wirkung auf das Programm selbst.'},
};

// Overlay anwenden, wenn die UI-Sprache Deutsch ist (English bleibt Fallback).
(function(){
  if (window.I18N && I18N.getLang() === 'de') {
    for (var _k in HELP_MAP_DE) {
      if (HELP_MAP[_k]) { HELP_MAP[_k].title = HELP_MAP_DE[_k].title; HELP_MAP[_k].desc = HELP_MAP_DE[_k].desc; }
    }
  }
})();

var _helpPopup = null;



// ── keypad click — intercept for help mode ────────────────────────

var _mEditLine = -1;
// Look up the known description for an M code (e.g. 'M3' -> 'Spindle ON — clockwise'), or null.
// M codes shown in the panel dropdown — the ones actually used on a 3-axis mill.
// (M_DEFS above stays the full reference table — it's still used to look up a
// description for whatever custom/non-standard M the person types by hand.)
var M_PANEL_CODES = ['M0','M3','M4','M5','M7','M8','M9','M30'];


// Keep the description line in sync with whatever M number is currently in the manual
// field (typing) or was just picked from the dropdown — looks up the full M_DEFS table,
// so it also resolves descriptions for codes outside the curated panel list.

// Resolve the panel's current value — manual input wins if it has something typed,
// otherwise fall back to whatever's selected in the dropdown — then commit it.
// Commit an M code — replace in edit mode, insert otherwise. Looks up a description
// in the full M_DEFS table (covers both the curated panel codes and any custom M).
// Replace the M command on the currently-edited line.
// - Known description for the new code → comment is always rewritten to match it
//   (that's the point of picking an M here — the comment should describe the M you end up with).
// - Unknown/custom new code → leave whatever comment was there (nothing better to put).






// ── Bug report ───────────────────────────────────────────────────
var _bugErrors = [];
(function(){
  var _origErr = window.onerror;
  window.onerror = function(msg, src, line, col, err){
    _bugErrors.push('['+new Date().toISOString().slice(11,19)+'] '+msg+(line?' ('+line+':'+col+')':''));
    if(_bugErrors.length > 20) _bugErrors.shift();
    if(_origErr) return _origErr.apply(this, arguments);
  };
  var _origUnhandled = window.onunhandledrejection;
  window.addEventListener('unhandledrejection', function(e){
    _bugErrors.push('['+new Date().toISOString().slice(11,19)+'] Unhandled promise: '+(e.reason||''));
    if(_bugErrors.length > 20) _bugErrors.shift();
  });
})();







// ────────────────────────────────────────────────────────────────


// ---------- keypad (Heidenhain-style path/program keys) ----------
var PATH_KEYS=[
  {l:'L',        code:'L X+0 Y+0 F500',         icon:'line', sup:true},
  {l:'CHF',      code:'CHF 0',                  icon:'chf', sup:true},
  {l:'CC',       code:'CC X+0 Y+0',             icon:'cc'},
  {l:'C',        code:'C X+0 Y+0 DR+ R0 F500',  icon:'arc'},
  {l:'CR',       code:'CR X+0 Y+0 R0 DR+ F500', icon:'cr'},
  {l:'CT',       code:'CT X+0 Y+0 F500',        icon:'ct'},
  {l:'RND',      code:'RND R0',                 icon:'rnd', sup:true},
  {l:'APPR/DEP', code:'APPR/DEP', apprDepPicker:true}
];

// The documented APPR/DEP soft-key order: approach functions first, followed
// by departure functions; each group progresses LT, LN, CT, LCT.
var APPR_DEP_PICKER_GROUPS=[
  {label:'APPR', functions:['APPR LT','APPR LN','APPR CT','APPR LCT']},
  {label:'DEP',  functions:['DEP LT','DEP LN','DEP CT','DEP LCT']}
];

function openApprDepPicker(){
  var panel=document.getElementById('ctxPanel');
  if(!panel) return;
  closeCtxPanel();
  var panelHeight=panel.getBoundingClientRect ? panel.getBoundingClientRect().height : panel.offsetHeight;
  if(panelHeight) panel.style.height=Math.ceil(panelHeight)+'px';
  var text=typeof uiText==='function'?uiText:String;

  var groups=APPR_DEP_PICKER_GROUPS.map(function(group){
    var buttons=group.functions.map(function(builderKey){
      var shortLabel=builderKey.slice(group.label.length+1);
      return '<button type="button" class="appr-dep-picker-btn" data-appr-dep-builder="'+builderKey+'" aria-label="'+builderKey+'">'+shortLabel+'</button>';
    }).join('');
    return '<div class="appr-dep-picker-group" role="group" aria-label="'+group.label+' '+text('functions')+'">'
      +'<span class="appr-dep-picker-label">'+group.label+'</span>'+buttons+'</div>';
  }).join('');

  var picker=document.createElement('div');
  picker.id='apprDepPicker';
  picker.className='appr-dep-picker';
  picker.setAttribute('role','dialog');
  picker.setAttribute('aria-label',text('APPR/DEP functions'));
  picker.innerHTML=groups;
  panel.innerHTML='';
  panel.appendChild(picker);

  setApprDepPickerExpanded(true);
  var buttons=picker.querySelectorAll('[data-appr-dep-builder]');
  for(var i=0;i<buttons.length;i++){
    buttons[i].addEventListener('click', function(){
      selectApprDepFunction(this.getAttribute('data-appr-dep-builder'));
    });
  }
  if(buttons.length&&buttons[0].focus){
    try{ buttons[0].focus({preventScroll:true}); }
    catch(e){ try{ buttons[0].focus(); }catch(e2){} }
  }
}

function setApprDepPickerExpanded(expanded){
  var trigger=document.getElementById('apprDepKey');
  if(trigger) trigger.setAttribute('aria-expanded',expanded?'true':'false');
}

function closeApprDepPicker(restoreFocus){
  closeCtxPanel();
  setApprDepPickerExpanded(false);
  if(!restoreFocus) return;
  var trigger=document.getElementById('apprDepKey');
  if(!trigger) return;
  setTimeout(function(){
    try{ trigger.focus({preventScroll:true}); }
    catch(e){ try{ trigger.focus(); }catch(e2){} }
  },0);
}

function toggleApprDepPicker(){
  if(document.getElementById('apprDepPicker')) closeApprDepPicker(false);
  else openApprDepPicker();
}

function selectApprDepFunction(builderKey){
  if(typeof BUILDERS==='undefined'||!BUILDERS[builderKey]) return;
  closeApprDepPicker(false);
  enterFieldMode(builderKey);
}

document.addEventListener('keydown', function(e){
  if(e.key!=='Escape'||!document.getElementById('apprDepPicker')) return;
  e.preventDefault();
  closeApprDepPicker(true);
});

var PROG_KEYS=[
  {l:'BLK FORM', code:'BLK FORM', blkForm:true},
  {l:'CYCL DEF',  code:'CYCL DEF 208',     bld:'CYCL DEF 208', cyclPicker:true},
  {l:'CYCL CALL', code:'CYCL CALL'},
  {l:'TOOL CALL', code:'TOOL CALL 1 Z S3000 F500', bld:'TOOL CALL'},
  {l:'TOOL DEF', code:'TOOL DEF', toolDef:true},
  {l:'LBL SET',   code:'LBL 1', bld:'LBL'},
  {l:'LBL CALL',  code:'CALL LBL 1', bld:'LBL CALL'},
];
var PI_KEYS=[
  {l:'P', sub:'polar LP',    code:'LP PR+0 PA+0 F500', icon:'polar'},
  {l:'I', sub:'increm.',     code:'L IX+0 IY+0 F500',  icon:'incr'},
  {l:'M', sub:'M function',  code:'M', mPicker:true},
  {l:'Q', sub:'Q parameter', code:'Q', qParam:true},
];
var ALL_KEYS=[];


// ── Tool library ──────────────────────────────────────────────────
var toolLibrary = [
  {T:1, TYPE:'MILL',        NAME:'END_MILL_D10', L:80,  R:5,   R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:4, RCUTS:4, LCUTS:30,    ANGLE:0, T_ANGLE:0,   DOC:'End mill D10'},
  {T:2, TYPE:'MILL',        NAME:'BALL_MILL_D8', L:70,  R:4,   R2:4, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:2, LCUTS:4,    ANGLE:0, T_ANGLE:0,   DOC:'Ball nose D8 (R4)'},
  {T:3, TYPE:'DRILL',       NAME:'CENTER_D6',    L:60,  R:3,   R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:2, LCUTS:8,    ANGLE:0, T_ANGLE:142, DOC:'Center drill D6 142°'},
  {T:4, TYPE:'DRILL',       NAME:'DRILL_D6_8',   L:100, R:3.4, R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:2, LCUTS:40.8, ANGLE:0, T_ANGLE:118, DOC:'Drill D6.8 118°'},
  {T:5, TYPE:'COUNTERSINK', NAME:'CSINK_D8_90',  L:60,  R:0.001, R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:4, RCUTS:4, LCUTS:4, ANGLE:0, T_ANGLE:90,  DOC:'Countersink D8 90° (tip ref)'},
  {T:6, TYPE:'DRILL',       NAME:'REAMER_7H7',   L:100, R:3.5, R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:6, RCUTS:0, LCUTS:25,   ANGLE:0, T_ANGLE:0,   DOC:'Reamer 7H7 D7'},
  {T:7, TYPE:'DRILL',       NAME:'TAP_M8',       L:80,  R:4,   R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:0, LCUTS:18,   ANGLE:0, T_ANGLE:0, PITCH:1.25, DOC:'Tap M8x1.25'},
  {T:9, TYPE:'DRILL',       NAME:'SPOT_D12_90',  L:70,  R:6,   R2:0, DL:0, DR:0, DR2:0, TL:false, RT:0, TIME2:0, CUR_TIME:0, CUT:2, RCUTS:2, LCUTS:20,   ANGLE:0, T_ANGLE:90,  DOC:'NC spot drill D12 90°'},
];
var TOOL_R = 5;
var TOOL_NUM = 1;
var editingTool = null;
var TOOL_TYPES = ['MILL','DRILL','COUNTERSINK'];
var TOOL_TYPE_LABEL = {MILL:'Mill', DRILL:'Drill', COUNTERSINK:'Countersink'};
var TOOL_TYPE_COLOR = {MILL:'#3b82f6', DRILL:'#5dcaa5', COUNTERSINK:'#e8a23a'};

// Backward-compat: derive TYPE for tools that don't have one yet (older saves / imported .tnt files)




// Re-render the form when TYPE is changed, preserving whatever the user already typed











// Fixed description for TOOL DEF — same text regardless of which tool number is picked.
var TOOL_DEF_DESC = 'Pre-load tool in magazine for next TOOL CALL';



// Edit an existing TOOL DEF line in place (tapped in the editor)
var _toolDefEditLine = -1;


document.addEventListener('keydown', function(e){
  if(e.key==='Escape'){ closeHelp(); closeBugReport(); exitFieldMode(); }
});

// ---------- guided block builder (Heidenhain-style conversational entry) ----------
var BUILDERS = {
  'L':  {title:'L — straight line', fields:[
    {p:'X', prompt:'X coordinate', type:'coord', opt:true},
    {p:'Y', prompt:'Y coordinate', type:'coord', opt:true},
    {p:'Z', prompt:'Z coordinate', type:'coord', opt:true},
    {p:'', prompt:'Radius compensation', type:'rc', opt:true},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function M (e.g. 3,4,5,6,99)', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function M (optional)', type:'mval', opt:true}
  ]},
  'C':  {title:'C — circular arc', fields:[
    {p:'X', prompt:'End point X', type:'coord', opt:true},
    {p:'Y', prompt:'End point Y', type:'coord', opt:true},
    {p:'Z', prompt:'End point Z (arc in an upright plane)', type:'coord', opt:true}, // builderFields(): only here or LIN_Z
    {p:'LIN_Z', prompt:'Superimposed linear Z end coordinate', type:'coord', opt:true},
    {p:'DR',prompt:'Rotation direction', type:'dr', opt:false},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'', prompt:'Radius compensation', type:'rc', opt:true},
    {p:'M', prompt:'First miscellaneous function M (e.g. 3,4,5,6,99)', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function M (optional)', type:'mval', opt:true}
  ]},
  'CC': {title:'CC — circle center', fields:[
    {p:'X', prompt:'Center X', type:'coord', opt:true},
    {p:'Y', prompt:'Center Y', type:'coord', opt:true},
    {p:'Z', prompt:'Center Z (upright plane: give X and Z, or Y and Z)', type:'coord', opt:true}
  ]},
  'CR': {title:'CR — arc by radius', fields:[
    {p:'X', prompt:'End point X', type:'coord', opt:true},
    {p:'Y', prompt:'End point Y', type:'coord', opt:true},
    {p:'LIN_Z', prompt:'Superimposed linear Z end coordinate', type:'coord', opt:true},
    {p:'R', prompt:'Radius', type:'num', opt:false},
    {p:'DR',prompt:'Rotation direction', type:'dr', opt:false},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function M (e.g. 3,4,5,6,99)', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function M (optional)', type:'mval', opt:true}
  ]},
  'CT': {title:'CT — tangential arc', fields:[
    {p:'X', prompt:'End point X', type:'coord', opt:true},
    {p:'Y', prompt:'End point Y', type:'coord', opt:true},
    {p:'LIN_Z', prompt:'Superimposed linear Z end coordinate', type:'coord', opt:true},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function M (e.g. 3,4,5,6,99)', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function M (optional)', type:'mval', opt:true}
  ]},
  'APPR LT': {title:'APPR LT — tangential straight approach', cmd:'APPR LT', fields:[
    {p:'X', prompt:'First contour point PA, X', type:'coord', opt:true},
    {p:'Y', prompt:'First contour point PA, Y', type:'coord', opt:true},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'LEN', prompt:'Length of the tangential approach segment', type:'num', opt:false},
    {p:'', prompt:'Radius compensation at the contour', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate from PH to PA', type:'feed', opt:true}
  ]},
  'APPR LN': {title:'APPR LN — perpendicular straight approach', cmd:'APPR LN', fields:[
    {p:'X', prompt:'First contour point PA, X', type:'coord', opt:true},
    {p:'Y', prompt:'First contour point PA, Y', type:'coord', opt:true},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'LEN', prompt:'Length of the perpendicular approach segment', type:'num', opt:false},
    {p:'', prompt:'Radius compensation RL or RR', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate from PH to PA', type:'feed', opt:true}
  ]},
  'APPR CT': {title:'APPR CT — tangential circular approach', cmd:'APPR CT', fields:[
    {p:'X', prompt:'First contour point PA, X', type:'coord', opt:true},
    {p:'Y', prompt:'First contour point PA, Y', type:'coord', opt:true},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'CCA', prompt:'Center angle (0 to 360 degrees)', type:'num', opt:false},
    {p:'R', prompt:'Signed approach radius', type:'num', opt:false},
    {p:'', prompt:'Radius compensation RL or RR', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate from PH to PA', type:'feed', opt:true}
  ]},
  'APPR LCT': {title:'APPR LCT — line and tangential circular approach', cmd:'APPR LCT', fields:[
    {p:'X', prompt:'First contour point PA, X', type:'coord', opt:true},
    {p:'Y', prompt:'First contour point PA, Y', type:'coord', opt:true},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'R', prompt:'Positive transition radius', type:'num', opt:false},
    {p:'', prompt:'Radius compensation at the contour', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate for the complete PS to PA path', type:'feed', opt:true}
  ]},
  'APPR PLT': {title:'APPR PLT — polar tangential straight approach', cmd:'APPR PLT', fields:[
    {p:'PR', prompt:'Polar radius of PA', type:'coord', opt:false},
    {p:'PA', prompt:'Polar angle of PA (I toggles IPA)', type:'coord', opt:false},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'LEN', prompt:'Length of the tangential approach segment', type:'num', opt:false},
    {p:'', prompt:'Radius compensation at the contour', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate from PH to PA', type:'feed', opt:true}
  ]},
  'APPR PLN': {title:'APPR PLN — polar perpendicular straight approach', cmd:'APPR PLN', fields:[
    {p:'PR', prompt:'Polar radius of PA', type:'coord', opt:false},
    {p:'PA', prompt:'Polar angle of PA (I toggles IPA)', type:'coord', opt:false},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'LEN', prompt:'Length of the perpendicular approach segment', type:'num', opt:false},
    {p:'', prompt:'Radius compensation RL or RR', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate from PH to PA', type:'feed', opt:true}
  ]},
  'APPR PCT': {title:'APPR PCT — polar tangential circular approach', cmd:'APPR PCT', fields:[
    {p:'PR', prompt:'Polar radius of PA', type:'coord', opt:false},
    {p:'PA', prompt:'Polar angle of PA (I toggles IPA)', type:'coord', opt:false},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'CCA', prompt:'Center angle (0 to 360 degrees)', type:'num', opt:false},
    {p:'R', prompt:'Signed approach radius', type:'num', opt:false},
    {p:'', prompt:'Radius compensation RL or RR', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate from PH to PA', type:'feed', opt:true}
  ]},
  'APPR PLCT': {title:'APPR PLCT — polar line and circular approach', cmd:'APPR PLCT', fields:[
    {p:'PR', prompt:'Polar radius of PA', type:'coord', opt:false},
    {p:'PA', prompt:'Polar angle of PA (I toggles IPA)', type:'coord', opt:false},
    {p:'Z', prompt:'First contour point PA, Z', type:'coord', opt:true},
    {p:'R', prompt:'Positive transition radius', type:'num', opt:false},
    {p:'', prompt:'Radius compensation at the contour', type:'rc', opt:false},
    {p:'F', prompt:'Feed rate for the complete PS to PA path', type:'feed', opt:true}
  ]},
  'DEP LT': {title:'DEP LT — tangential straight departure', cmd:'DEP LT', fields:[
    {p:'LEN', prompt:'Length of the tangential departure segment', type:'num', opt:false},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function (optional)', type:'mval', opt:true}
  ]},
  'DEP LN': {title:'DEP LN — perpendicular straight departure', cmd:'DEP LN', fields:[
    {p:'LEN', prompt:'Length of the perpendicular departure segment', type:'num', opt:false},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function (optional)', type:'mval', opt:true}
  ]},
  'DEP CT': {title:'DEP CT — tangential circular departure', cmd:'DEP CT', fields:[
    {p:'CCA', prompt:'Center angle (0 to 360 degrees)', type:'num', opt:false},
    {p:'R', prompt:'Signed departure radius', type:'num', opt:false},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function (optional)', type:'mval', opt:true}
  ]},
  'DEP LCT': {title:'DEP LCT — tangential circle and line departure', cmd:'DEP LCT', fields:[
    {p:'X', prompt:'Departure end point PN, X', type:'coord', opt:true},
    {p:'Y', prompt:'Departure end point PN, Y', type:'coord', opt:true},
    {p:'Z', prompt:'Departure end point PN, Z', type:'coord', opt:true},
    {p:'R', prompt:'Positive transition radius', type:'num', opt:false},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function (optional)', type:'mval', opt:true}
  ]},
  'DEP PLCT': {title:'DEP PLCT — polar tangential circle and line departure', cmd:'DEP PLCT', fields:[
    {p:'PR', prompt:'Polar radius of PN', type:'coord', opt:false},
    {p:'PA', prompt:'Polar angle of PN (I toggles IPA)', type:'coord', opt:false},
    {p:'Z', prompt:'Departure end point PN, Z', type:'coord', opt:true},
    {p:'R', prompt:'Positive transition radius', type:'num', opt:false},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function (optional)', type:'mval', opt:true}
  ]},
  'CYCL DEF 201':{title:'CYCL DEF 201 — Reaming', cmd:'CYCL DEF 201', fields:[
    {p:'Q200', prompt:'Safety clearance (mm)', type:'num', opt:false},
    {p:'Q201', prompt:'Depth (mm, negative)', type:'num', opt:false},
    {p:'Q206', prompt:'Feed rate for reaming (mm/min)', type:'num', opt:false},
    {p:'Q211', prompt:'Dwell time at depth (s)', type:'num', opt:false},
    {p:'Q208', prompt:'Retraction feed rate (0 = Q206)', type:'num', opt:false},
    {p:'Q203', prompt:'Surface coordinate (mm)', type:'num', opt:false},
    {p:'Q204', prompt:'2nd safety clearance (mm)', type:'num', opt:false},
  ]},
  'CYCL DEF 209':{title:'CYCL DEF 209 — Tapping with Chip Breaking', cmd:'CYCL DEF 209', fields:[
    {p:'Q200', prompt:'Safety clearance (mm)', type:'num', opt:false},
    {p:'Q201', prompt:'Thread depth (mm, negative)', type:'num', opt:false},
    {p:'Q239', prompt:'Thread pitch (mm, + right-hand / - left-hand)', type:'num', opt:false},
    {p:'Q203', prompt:'Surface coordinate (mm)', type:'num', opt:false},
    {p:'Q204', prompt:'2nd safety clearance (mm)', type:'num', opt:false},
    {p:'Q257', prompt:'Depth per chip break (mm)', type:'num', opt:false},
    {p:'Q256', prompt:'Chip break retract factor (× thread pitch Q239; 0 = full retract)', type:'num', opt:false},
    {p:'Q336', prompt:'Spindle orientation angle (deg)', type:'num', opt:false},
    {p:'Q403', prompt:'Retraction speed factor', type:'num', opt:false},
  ]},
  'CYCL DEF 200':{title:'CYCL DEF 200 — Drilling', cmd:'CYCL DEF 200', fields:[
    {p:'Q200', prompt:'Safety clearance (mm)', type:'num', opt:false},
    {p:'Q201', prompt:'Depth (mm, negative)', type:'num', opt:false},
    {p:'Q206', prompt:'Feed rate for plunging (mm/min)', type:'num', opt:false},
    {p:'Q202', prompt:'Plunging depth per peck (mm)', type:'num', opt:false},
    {p:'Q210', prompt:'Dwell time at top (s)', type:'num', opt:false},
    {p:'Q203', prompt:'Surface coordinate (mm)', type:'num', opt:false},
    {p:'Q204', prompt:'2nd safety clearance (mm)', type:'num', opt:false},
    {p:'Q211', prompt:'Dwell time at depth (s)', type:'num', opt:false},
  ]},
  'CYCL DEF 208':{title:'CYCL DEF 208 — Bore Milling', cmd:'CYCL DEF 208', fields:[
    {p:'Q200', prompt:'Safety clearance (mm)', type:'num', opt:false},
    {p:'Q201', prompt:'Depth (mm, negative)', type:'num', opt:false},
    {p:'Q206', prompt:'Feed rate for plunging (mm/min)', type:'num', opt:false},
    {p:'Q334', prompt:'Infeed per helix revolution (mm)', type:'num', opt:false},
    {p:'Q203', prompt:'Surface coordinate (mm)', type:'num', opt:false},
    {p:'Q204', prompt:'2nd safety clearance (mm)', type:'num', opt:false},
    {p:'Q335', prompt:'Nominal diameter (mm)', type:'num', opt:false},
    {p:'Q342', prompt:'Pre-drilled diameter (mm)', type:'num', opt:false},
    {p:'Q351', prompt:'Milling mode (+1 climb, -1 conventional)', type:'num', opt:false},
    {p:'Q370', prompt:'Path overlap factor (× tool radius; 0 = automatic)', type:'num', opt:false},
  ]},

  'TOOL CALL':{title:'TOOL CALL — select tool', cmd:'TOOL CALL', fields:[
    {p:'',   prompt:'Tool number',     type:'tool',  opt:false, lbl:'T'},
    {p:'S',  prompt:'Spindle speed (rpm)', type:'num', opt:false},
    {p:'F',  prompt:'Feed rate (mm/min)',  type:'num', opt:true},
    {p:'DL', prompt:'DL — length offset (mm, e.g. -2)', type:'coord', opt:true},
    {p:'DR', prompt:'DR — radius offset (mm, e.g. +2)', type:'coord', opt:true},
  ], postprocess:function(text){ return text.replace(/^TOOL CALL (\d+)/,'TOOL CALL $1 Z'); }},
  'LBL':{title:'LBL — Label (subroutine)', cmd:'LBL', fields:[
    {p:'',  prompt:'Label number (1–999)', type:'num', opt:false}
  ]},
  'LBL CALL':{title:'CALL LBL — call label', cmd:'CALL LBL', fields:[
    {p:'',  prompt:'Label number', type:'num', opt:false},
    {p:'REP', prompt:'Repeat count (omit = run once)', type:'num', opt:true}
  ]},
  'RND':{title:'RND — corner rounding', fields:[
    {p:'R', prompt:'Rounding radius', type:'num', opt:false},
    {p:'F', prompt:'Feed rate for the rounding block', type:'feed', opt:true}
  ]},
  'CHF':{title:'CHF — chamfer', fields:[
    {p:'', prompt:'Chamfer size', type:'num', opt:false},
    {p:'F', prompt:'Feed rate for the chamfer block', type:'feed', opt:true}
  ]},
  'CP': {title:'CP — polar circular arc', cmd:'CP', fields:[
    {p:'PA', prompt:'Target angle (degrees)', type:'coord', opt:false},
    {p:'Z',  prompt:'Helix height / tool-axis coordinate', type:'coord', opt:true},
    {p:'DR', prompt:'Rotation direction', type:'dr', opt:false},
    {p:'F',  prompt:'Feed rate', type:'feed', opt:true},
    {p:'M',  prompt:'First miscellaneous function', type:'mval', opt:true},
    {p:'M',  prompt:'Second miscellaneous function (optional)', type:'mval', opt:true}
  ]},
  'P':  {title:'LP — polar straight line', cmd:'LP', fields:[
    {p:'PR',prompt:'Polar radius (mm; omit to keep current radius; I toggles IPR)', type:'coord', opt:true},
    {p:'PA',prompt:'Polar angle (degrees; I toggles IPA)', type:'coord', opt:true},
    {p:'', prompt:'Radius compensation', type:'rc', opt:true},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function (optional)', type:'mval', opt:true}
  ]},
  'I':  {title:'L — incremental move', cmd:'L', fields:[
    {p:'IX',prompt:'Incremental X', type:'coord', opt:true},
    {p:'IY',prompt:'Incremental Y', type:'coord', opt:true},
    {p:'IZ',prompt:'Incremental Z', type:'coord', opt:true},
    {p:'F', prompt:'Feed rate', type:'feed', opt:true},
    {p:'M', prompt:'First miscellaneous function M (e.g. 3,4,5,6,99)', type:'mval', opt:true},
    {p:'M', prompt:'Second miscellaneous function M (optional)', type:'mval', opt:true}
  ]}
};

// Helper functions to normalize commas to dots in decimal numbers


// Format signed numeric value: normalize comma, extract sign, return proper format

var SPEEDS = [0.25,0.5,1,2,5,10,20,50,100,500];
var speedIdx = 2; // 1x at start = machine time

// ---------- parser ----------
// produces { blkMin, blkMax, sub:[ {from,to,rapid,feed,blockIndex,srcLine} ], totalBlocks }

// ===== editor.js =====
// TNC Sim — Editor: DOM refs, line numbers, validator, Q popup


// --- shared LBL expansion helper (used by both validator and parser) ---
/* ===MAIN_START=== */
"use strict";

// ---------- theme (dark/light) ----------
_applyThemeUI(document.documentElement.getAttribute('data-theme')==='light' ? 'light' : 'dark');

// About popup — shows the disclaimer text, opened from the "About" button next to the theme toggle.

// ---------- DOM ----------
var codeEl = document.getElementById('code');

// ── German comment overlay for the starter program ──────────────
// Feeds the initial editor content, the "Complete Part" demo entry below and
// the editor-reset action (all three read DEFAULT_CODE). Klartext is
// byte-identical to the English source; only text after `;` is translated.
var DEFAULT_CODE_DE = `BEGIN PGM PROGRAM MM
;==================================================
; TNC SIM - DEMOPROGRAMM
; Rohteil: 100 x 100 x 20 mm
; Enthält: Konturfräsen, Bohren, Reiben,
;           Kantenfasen und Gewindebohren
;==================================================
BLK FORM 0.1 Z X-50 Y-50 Z+0
BLK FORM 0.2 X+50 Y+50 Z+20
;
;--------------------------------------------------
; T1 - Schaftfräser D16 (Konturschruppen)
; Außenkontur bis 20mm Tiefe fräsen
;--------------------------------------------------
TOOL CALL 1 Z S18000 F3500
TOOL DEF 3 ; Werkzeug fürs nächste TOOL CALL ins Magazin vorladen
M3 ; Spindel EIN — im Uhrzeigersinn
M8 ; Kühlmittel EIN — Flutung
L X+0 Y+90 Z+50 FMAX R0
L X+0 Y+90 Z+0 F2000
L Y+100 RL ; linke Radiuskorrektur aktivieren
CC X+0 Y+75 ; Kreismittelpunkt für tangentialen Einfahrbogen
C X+0 Y+50 DR+ ; fährt tangential auf die Kontur (vermeidet eine Werkzeugmarke durch direktes Eintauchen)
L X+50
RND R20 ; Eckenverrundung
L Y-50
RND R20
L X-50
RND R20
L Y+50
RND R20
L X+10
CC X+10 Y+75 ; Kreismittelpunkt für tangentialen Ausfahrbogen
C X+10 Y+100 DR+ ; fährt tangential von der Kontur weg
L Z+100 FMAX R0
; Mittlere Kreistasche D20 fräsen
CYCL DEF 208 ;Bohrfräsen
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-20 ;Tiefe [mm]
  Q206 FAUTO ;Vorschub Zustellung [mm/min]
  Q334=+2 ;Zustellung pro Schnitt [mm]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
  Q335=+20 ;SOLL-Durchmesser [mm]
  Q342=+0 ;Vorbohrdurchmesser [mm]
  Q351=+1 ;Frässtrategie
  Q370=+1 ;Bahnüberlappungsfaktor
L X+0 Y+0 FMAX M99
M5 ; Spindel AUS
M9 ; Kühlmittel AUS
;
;--------------------------------------------------
; T3 - Zentrierbohrer D8 (Bohrungsmitten ankörnen)
; LBL 1 = rechte Bohrungen, LBL 2 = linke Bohrungen
;--------------------------------------------------
TOOL CALL 3 Z S18000 F300
TOOL DEF 4 ; Werkzeug fürs nächste TOOL CALL ins Magazin vorladen
M3 ; Spindel EIN — im Uhrzeigersinn
M8 ; Kühlmittel EIN — Flutung
CYCL DEF 200 ;Bohren
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-1 ;Tiefe [mm]
  Q206=+150 ;Vorschub Zustellung [mm/min]
  Q202=+1 ;Zustelltiefe [mm]
  Q210=+0 ;Verweilzeit oben [s]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
  Q211=+0 ;Verweilzeit unten [s]
LBL 1
; Bohrungspositionen für Reiben 7H7
L X+30 Y+30 FMAX R0 M99
L X+30 Y-30 FMAX R0 M99
LBL 0
LBL 2
; Bohrungspositionen für M8-Gewinde
L X-30 Y-30 FMAX R0 M99
L X-30 Y+30 FMAX R0 M99
LBL 0
M5 ; Spindel AUS
M9 ; Kühlmittel AUS
;
;--------------------------------------------------
; T4 - Bohrer D7 (Bohren vor Reiben und Gewindebohren)
; Tiefe 24mm durch das gesamte Rohteil + Durchbruch
;--------------------------------------------------
TOOL CALL 4 Z S14000 F300
TOOL DEF 5 ; Werkzeug fürs nächste TOOL CALL ins Magazin vorladen
M3 ; Spindel EIN — im Uhrzeigersinn
M8 ; Kühlmittel EIN — Flutung
CYCL DEF 200 ;Bohren
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-24 ;Tiefe [mm]
  Q206 FAUTO ;Vorschub Zustellung [mm/min]
  Q202=+11.5 ;Zustelltiefe [mm]
  Q210=+0 ;Verweilzeit oben [s]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
  Q211=+0 ;Verweilzeit unten [s]
CALL LBL 1 ; rechte Bohrungen bohren
CALL LBL 2 ; linke Bohrungen bohren
M5 ; Spindel AUS
M9 ; Kühlmittel AUS
;
;--------------------------------------------------
; T5 - Fase / Senker 90° D8
; DL-2 DR+2 = Spitzen-Offset für 1x45°-Fase
; Alle Bohrungskanten mit Zyklus 208 fasen
;--------------------------------------------------
TOOL CALL 5 Z S18000 F1000 DL-2 DR+2
TOOL DEF 6 ; Werkzeug fürs nächste TOOL CALL ins Magazin vorladen
M3 ; Spindel EIN — im Uhrzeigersinn
M8 ; Kühlmittel EIN — Flutung
L X+0 Y+90 Z+50 FMAX R0
L X+0 Y+90 Z+19 F2000
L Y+100 RL
CC X+0 Y+75 ; Kreismittelpunkt für tangentialen Einfahrbogen
C X+0 Y+50 DR+ ; fährt tangential auf die Kontur (vermeidet eine Werkzeugmarke durch direktes Eintauchen)
L X+50
RND R20
L Y-50
RND R20
L X-50
RND R20
L Y+50
RND R20
L X+10
CC X+10 Y+75 ; Kreismittelpunkt für tangentialen Ausfahrbogen
C X+10 Y+100 DR+ ; fährt tangential von der Kontur weg
L Z+100 FMAX R0
; Kante der mittleren Bohrung D20 fasen
CYCL DEF 208 ;Bohrfräsen
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-1 ;Tiefe [mm]
  Q206 FAUTO ;Vorschub Zustellung [mm/min]
  Q334=+0 ;Zustellung pro Schnitt [mm]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
  Q335=+20 ;SOLL-Durchmesser [mm]
  Q342=+19.9999 ;Vorbohrdurchmesser [mm]
  Q351=+1 ;Frässtrategie
  Q370=+1 ;Bahnüberlappungsfaktor
L X+0 Y+0 FMAX M99
; Kanten der D7-Bohrungen fasen (Reiben)
CYCL DEF 208 ;Bohrfräsen
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-1 ;Tiefe [mm]
  Q206=+150 ;Vorschub Zustellung [mm/min]
  Q334=+0 ;Zustellung pro Schnitt [mm]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
  Q335=+7 ;SOLL-Durchmesser [mm]
  Q342=+6.999 ;Vorbohrdurchmesser [mm]
  Q351=+1 ;Frässtrategie
  Q370=+1 ;Bahnüberlappungsfaktor
CALL LBL 1
; Kanten der D8-Bohrungen fasen (Gewinde)
CYCL DEF 208 ;Bohrfräsen
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-1 ;Tiefe [mm]
  Q206=+150 ;Vorschub Zustellung [mm/min]
  Q334=+0 ;Zustellung pro Schnitt [mm]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
  Q335=+8 ;SOLL-Durchmesser [mm]
  Q342=+7.999 ;Vorbohrdurchmesser [mm]
  Q351=+1 ;Frässtrategie
  Q370=+1 ;Bahnüberlappungsfaktor
CALL LBL 2
M5 ; Spindel AUS
M9 ; Kühlmittel AUS
;
;--------------------------------------------------
; T6 - Reibahle D7 H7 (Präzisionsreiben der Bohrungen)
; nur rechte Bohrungen (LBL 1)
;--------------------------------------------------
TOOL CALL 6 Z S12200 F300
TOOL DEF 7 ; Werkzeug fürs nächste TOOL CALL ins Magazin vorladen
M3 ; Spindel EIN — im Uhrzeigersinn
M8 ; Kühlmittel EIN — Flutung
CYCL DEF 201 ;Reiben
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-22 ;Tiefe [mm]
  Q206 FAUTO ;Vorschub Reiben [mm/min]
  Q211=+0 ;Verweilzeit unten [s]
  Q208=+0 ;Vorschub Rückzug [mm/min]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
CALL LBL 1
M5 ; Spindel AUS
M9 ; Kühlmittel AUS
;
;--------------------------------------------------
; T7 - Gewindebohrer M8 (Gewindebohren mit Spanbruch)
; Q257=11 Zustelltiefe, Q256=0 vollständiger Rückzug aus der Bohrung
; nur linke Bohrungen (LBL 2)
;--------------------------------------------------
TOOL CALL 7 Z S350
M3 ; Spindel EIN — im Uhrzeigersinn
M8 ; Kühlmittel EIN — Flutung
CYCL DEF 209 ;Gewindebohren mit Spanbruch
  Q200=+2 ;Sicherheits-Abstand [mm]
  Q201=-22 ;Gewindetiefe [mm]
  Q239=+1.25 ;Gewindesteigung [mm]
  Q203=+20 ;Oberflächen-Koordinate [mm]
  Q204=+50 ;2. Sicherheits-Abstand [mm]
  Q257=+11 ;Zustelltiefe für Spanbruch [mm]
  Q256=+0 ;Rückzugsfaktor (x Steigung; 0 = voller Rückzug)
  Q336=+0 ;Spindelwinkel [deg]
CALL LBL 2
M5 ; Spindel AUS
M9 ; Kühlmittel AUS
END PGM PROGRAM MM`;

// `value` can be restored by the browser from the previous language reload.
// `defaultValue` always stays tied to the English textarea markup, so it is the
// canonical source for Reset and for returning from the German default demo.
function _selectDefaultDemoCode(el, lang, deCode){
  var enCode = el ? el.defaultValue : '';
  if(!el) return lang === 'de' ? deCode : enCode;
  if(lang === 'de'){
    el.value = deCode;
    return deCode;
  }
  // Preserve a user's own restored program. Only swap the exact DE starter
  // program back to its English counterpart after an EN language reload.
  if(el.value === deCode) el.value = enCode;
  return enCode;
}
var DEFAULT_CODE = _selectDefaultDemoCode(
  codeEl,
  (window.I18N && I18N.getLang()) || 'en',
  DEFAULT_CODE_DE
);

// ---------- Demo program library ----------
// Complete Part is shipped in the editor; APPR/DEP Contour stays second.
// To add more demos later, append { name:'...', code:'...' } to this array.
var _angleMillDE = `BEGIN PGM PROGRAM MM
; Schrägenfräsen - 30°-Rampe, zwei Durchgänge
; T1: Schaftfräser schruppt eine 22-stufige Treppe als Annäherung an die Rampe (X=Q2 0..21, Z=Q1),
;     DL+0.2 lässt 0,2mm Aufmaß auf der Fläche für die Schlichtbearbeitung.
; T2: Kugelfräser (R2=4) nutzt dasselbe Treppen-Makro erneut. DL-0.536 DR-2 verschieben die Kugel-
;     spitze/den Mittelpunkt so, dass sie an jeder Stufe exakt tangential zur idealen 30°-Ebene liegt
;     (kein Übermaß, kein Restaufmaß) - siehe DL=-R2*(1-cos A), DR=-R2*(1-sin A).
; Hinweis: Die gefräste Fläche wirkt in der 3D-Ansicht weiterhin gestuft/treppig, wegen
;     der Auflösungsgrenze der Simulation (Voxelgittergröße), nicht wegen der Werkzeugbahn selbst.
BLK FORM 0.1 Z X+0.5 Y+0 Z+0
BLK FORM 0.2 X+50 Y+50 Z+20
TOOL CALL 1 Z S10000 F5000 DL+0.2 ; T1 Schaftfräser - Schrupp-Durchgang
M8
M3
Q1=+10 ; Z-Starttiefe
Q2=+0 ; X-Startposition
L X-10 Y-10 Z+40 FMAX R0
LBL 1 ; eine Rampenstufe: eintauchen, über Y schneiden, zurückziehen, zurückfahren
L X+Q2 Y-10 Z+Q1 FMAX RL
L Y+60
L Z+40 FMAX R0
L Y-10 FMAX
Q1 = Q1+0,5774 ; tan(30°) Z-Schritt -> exakte 30°-Steigung
Q2 = Q2+1 ; 1mm X-Schritt
LBL 0
CALL LBL 1 REP 21 ; 22 Stufen insgesamt (X=0..21)
TOOL CALL 2 Z S2000 F5000 DL-0.536 DR-2 ; T2 Kugelfräser - kontaktpunktkorrigierter Schlicht-Durchgang
M3
M8
L X-10 Y-10 Z+40 FMAX R0
Q1=+10
Q2=+0
CALL LBL 1 REP 22
END PGM PROGRAM MM`;
var DEMO_PROGRAMS = [
  { name: 'Complete Part', code: DEFAULT_CODE },
  APPR_DEP_DEMO_PROGRAM,
  { name: 'Angle Mill', code: 'BEGIN PGM PROGRAM MM\n; Angle Mill - 30deg ramp, two passes\n; T1: end mill roughs a 22-step staircase approximating the ramp (X=Q2 0..21, Z=Q1),\n;     DL+0.2 leaves 0.2mm stock on the face for finishing.\n; T2: ball nose (R2=4) reuses the SAME staircase macro. DL-0.536 DR-2 shift the ball\n;     tip/center so it is exactly tangent to the ideal 30deg plane at each step\n;     (no gouge, no leftover stock) - see DL=-R2*(1-cos A), DR=-R2*(1-sin A).\n; Note: the milled surface still looks stepped/staircase in the 3D view because of\n;     the simulation resolution limit (voxel grid size), not the toolpath itself.\nBLK FORM 0.1 Z X+0.5 Y+0 Z+0\nBLK FORM 0.2 X+50 Y+50 Z+20\nTOOL CALL 1 Z S10000 F5000 DL+0.2 ; T1 end mill - roughing pass\nM8\nM3\nQ1=+10 ; Z start depth\nQ2=+0 ; X start position\nL X-10 Y-10 Z+40 FMAX R0\nLBL 1 ; one ramp step: plunge, cut across Y, retract, return\nL X+Q2 Y-10 Z+Q1 FMAX RL\nL Y+60\nL Z+40 FMAX R0\nL Y-10 FMAX\nQ1 = Q1+0,5774 ; tan(30deg) Z step -> exact 30deg slope\nQ2 = Q2+1 ; 1mm X step\nLBL 0\nCALL LBL 1 REP 21 ; 22 steps total (X=0..21)\nTOOL CALL 2 Z S2000 F5000 DL-0.536 DR-2 ; T2 ball nose - contact-point corrected finishing pass\nM3\nM8\nL X-10 Y-10 Z+40 FMAX R0\nQ1=+10\nQ2=+0\nCALL LBL 1 REP 22\nEND PGM PROGRAM MM' }
].concat(typeof EXTRA_DEMO_PROGRAMS!=='undefined' ? EXTRA_DEMO_PROGRAMS : []);
if (window.I18N && I18N.getLang() === 'de') DEMO_PROGRAMS[2].code = _angleMillDE;
var _currentDemoIdx = 0; // textarea starts out as DEMO_PROGRAMS[0] ("Complete Part")
// Seed the header document name with the starter demo (editor-core declares _docName).
if(typeof _setDocName==='function' && DEMO_PROGRAMS[0]) _setDocName(DEMO_PROGRAMS[0].name);

// push undo snapshot on typing (debounced — 1.5s after last keystroke)
var _undoLastVal = null;
var _editorBeforeInput = null;
if(codeEl){
  // snapshot BEFORE destructive keystrokes (delete, backspace, enter)
  codeEl.addEventListener('keydown', function(e){
    if(e.key==='Enter' && !e.isComposing && e.keyCode!==229
       && !(typeof FM!=='undefined'&&FM.active) && !(typeof BLK!=='undefined'&&BLK.active)){
      e.preventDefault();
      editorInsertBlankAfterActiveBlock();
      return;
    }
    if(e.key==='Backspace'||e.key==='Delete'){
      var cur = codeEl.value;
      if(cur !== _undoLastVal){
        _undoPush();
        _undoLastVal = cur;
        renderIdlePanel();
      }
    }
  });
  // also snapshot on paste/cut
  codeEl.addEventListener('paste',  function(){ _undoPush(); _undoLastVal=codeEl.value; renderIdlePanel(); });
  codeEl.addEventListener('cut',    function(){ _undoPush(); _undoLastVal=codeEl.value; renderIdlePanel(); });

  // Fully lock cycle blocks: the CYCL DEF anchor line AND its Q-param
  // continuation lines are all protected from any DELETE-type input
  // (Backspace, Delete, Cut, word/line deletion) — no exceptions. There are
  // exactly two ways to remove a cycle: the ✕ button in the gutter, or
  // selecting one or more WHOLE lines that touch the cycle and pressing
  // Backspace/Delete — both remove the ENTIRE block (anchor + all its
  // continuation lines) as a unit. Typing/overwriting a value (select
  // digits + type new ones, or just type at the caret) stays allowed within
  // a single line, since that's how individual parameters get edited — but
  // it's blocked if it would insert a newline (Enter), since splitting a
  // locked line in two would corrupt the cycle's fixed line count. In the
  // sub-block rows of CYCL DEF 7, 8 and 10 the values may also be deleted. No
  // toast/popup — a blocked keystroke just silently does nothing.
  codeEl.addEventListener('beforeinput', function(e){
    var type = e.inputType || '';
    var isDeletion = type.indexOf('delete') === 0;
    var isInsertion = type.indexOf('insert') === 0;
    if(!isDeletion && !isInsertion) return;

    var val = codeEl.value;
    var s = codeEl.selectionStart, en = codeEl.selectionEnd;
    _editorBeforeInput = {value:val,start:s,end:en,inputType:type};
    var inserted = (typeof e.data === 'string' && e.data) ? e.data
      : (e.dataTransfer ? (e.dataTransfer.getData('text/plain') || '') : '');
    var isLogicalEnter = type === 'insertLineBreak' || type === 'insertParagraph'
      || (type === 'insertText' && (inserted.indexOf('\n') >= 0 || inserted.indexOf('\r') >= 0));
    // Learn practice: only the answer lines accept native edits.
    if(typeof learnLineLocked === 'function' && learnLineLocked(-1)){
      var lockFrom = s, lockTo = en;
      if(isDeletion && s === en){
        if(type === 'deleteContentBackward') lockFrom = Math.max(0, s - 1);
        else if(type === 'deleteContentForward') lockTo = Math.min(val.length, en + 1);
      }
      var lockA = val.slice(0, lockFrom).split('\n').length - 1;
      var lockB = val.slice(0, lockTo).split('\n').length - 1;
      if(learnLineLocked(lockA) || learnLineLocked(lockB)){
        e.preventDefault();
        _editorBeforeInput = null;
        if(typeof learnEnforceLock === 'function') learnLockCaret();
        return;
      }
    }
    if(isInsertion && isLogicalEnter){
      e.preventDefault();
      _editorBeforeInput = null;
      editorInsertBlankAfterActiveBlock();
      return;
    }

    var lines = val.split('\n');
    var model = analyzeProgramRows(lines);
    function lineIdxAt(pos){ return val.slice(0, pos).split('\n').length - 1; }
    function lineStartOffset(idx){ var p=0; for(var i=0;i<idx;i++) p+=lines[i].length+1; return p; }
    function blockAt(idx){ var row=model.rows[idx]; return row&&row.blockIndex!==null?model.blocks[row.blockIndex]:null; }
    function isLockedLine(idx){
      var row=model.rows[idx], block=blockAt(idx);
      return !!(row && row.kind!=='trailing-artifact' &&
        (row.kind==='continuation'||(block&&(block.type==='cycle'||block.type==='begin'||block.type==='end'))));
    }

    // A Learn answer row stays a row. Characters inside it use native editing,
    // but Backspace/Delete at its outer edge must not merge it with a protected
    // BEGIN/BLK/END neighbour and shift the highlighted answer range.
    var answerRange = typeof learnAnswerLineRange === 'function' ? learnAnswerLineRange() : null;
    if(isDeletion && s === en && answerRange){
      var answerLine = lineIdxAt(s);
      var answerStart = lineStartOffset(answerLine);
      var answerEnd = answerStart + (lines[answerLine] || '').length;
      var atProtectedStart = type === 'deleteContentBackward'
        && answerLine === answerRange.start && s === answerStart;
      var atProtectedEnd = type === 'deleteContentForward'
        && answerLine === answerRange.end && s === answerEnd;
      if(atProtectedStart || atProtectedEnd){
        e.preventDefault();
        return;
      }
    }

    // ---- Path 1: a whole-line (or whole multi-line) selection touching a
    // cycle, with Backspace/Delete/Cut pressed -> delete the ENTIRE block. ----
    if(isDeletion && s !== en){
      var selStart = lineIdxAt(s), selEnd = lineIdxAt(en - 1);
      var selStartOff = lineStartOffset(selStart);
      var selEndContentOff = lineStartOffset(selEnd) + lines[selEnd].length;
      var hasNL = selEnd < lines.length - 1;
      var isWholeLineSel = (s === selStartOff) && (en === selEndContentOff || (hasNL && en === selEndContentOff + 1));
      if(isWholeLineSel){
        var lockedLine=-1, structural=false;
        for(var lj=selStart; lj<=selEnd; lj++){
          if(isLockedLine(lj)){
            lockedLine=lj;
            var lockedBlock=blockAt(lj);
            structural=!!(lockedBlock&&(lockedBlock.type==='begin'||lockedBlock.type==='end'));
            break;
          }
        }
        if(lockedLine>=0){
          e.preventDefault();
          if(!structural) deleteLineN(lockedLine);
          return;
        }
      }
    }

    // ---- Path 2: anything else touching a locked line -> fully blocked
    // (deletions) or confined to safe in-line edits (insertions). ----
    var idxStart = lineIdxAt(s), idxEnd = lineIdxAt(en);
    if(isDeletion && s === en){
      if(type === 'deleteContentBackward'){ if(s===0) return; idxStart = lineIdxAt(s-1); }
      else if(type === 'deleteContentForward'){ if(en===val.length) return; idxEnd = lineIdxAt(en+1); }
    }

    var touchesLocked = false, touchesStructural = false;
    for(var li=idxStart; li<=idxEnd; li++){
      if(isLockedLine(li)){
        touchesLocked = true;
        var touchedBlock=blockAt(li);
        if(touchedBlock&&(touchedBlock.type==='begin'||touchedBlock.type==='end'))
          touchesStructural=true;
      }
    }
    if(!touchesLocked) return;

    // The values of CYCL DEF 7.1, 8.1 or 10.1 have no fixed Q parameters, so
    // they may be deleted inside their row; its start and line count stay.
    if(isDeletion && idxStart===idxEnd && model.rows[idxStart].kind==='subblock'){
      var subHead = lines[idxStart].match(/^\s*CYCL\s+DEF\s+\d+\.\d+\s?/i);
      var delFrom = s===en && type==='deleteContentBackward' ? s-1 : s;
      var oneStep = s!==en || type==='deleteContentBackward' || type==='deleteContentForward';
      if(subHead && oneStep && delFrom >= lineStartOffset(idxStart)+subHead[0].length) return;
    }

    if(isDeletion||touchesStructural){ e.preventDefault(); return; }

    var introducesNewline = inserted.indexOf('\n') >= 0
      || inserted.indexOf('\r') >= 0;
    if(idxStart !== idxEnd || introducesNewline){
      e.preventDefault();
    }
  });
}

// ---- editor undo/redo stack ----
var _undoStack = [];
var _redoStack = [];
var _undoMax = 50;

// ---------- Editor text size (A-/A+ buttons) ----------
var _editorFs = 12;          // px — base editor font size
var _EDITOR_FS_MIN = 8, _EDITOR_FS_MAX = 28;



var lineNums = document.getElementById('lineNums');
var blockCountEl = document.getElementById('blockCount');
var statusMsg = document.getElementById('statusMsg');
var statusDot = document.getElementById('statusDot');
var posDisplay = document.getElementById('posDisplay');
var speedValEl = document.getElementById('speedVal');
var runBtn = document.getElementById('runBtn');
var view3dEl = document.getElementById('view3d');
var view2dEl = document.getElementById('view2d');
var canvas2d = document.getElementById('sim2d');
var ctx2d = canvas2d.getContext('2d');

// ---------- line numbers ----------
var problemsData = [];
var problemsOpen = true;
/* Heidenhain-like behaviour: a real TNC evaluates a block when you confirm
   it, not on every keystroke. While the user is typing on a line, problems
   for THAT line are hidden; they appear the moment the caret leaves the line
   (Enter / click elsewhere) or the editor loses focus. */
var _liveEditLine = -1;

// Computes real Heidenhain block numbers for a program's lines.
// Rules (matching the control): numbering starts at 0 (BEGIN PGM = block 0),
// and a line is a continuation of the PREVIOUS block (no number of its own)
// when EITHER (a) the previous line ends with '~' — the Klartext line-
// continuation marker used by real exported .H files — OR (b) it's a Q-param
// line (Q123=...) immediately following a CYCL DEF, since our own "Insert
// cycle" panel (selectCycle()) builds those without a literal '~'. A lone
// trailing empty line (textarea artifact of a final newline) is unnumbered.
// Left-justifies a block number per the control's listing format: minimum
// 2-character field, then always exactly one separating space (so "0" -> "0  ",
// "12" -> "12 ", "164" -> "164 ").

// Derives the displayed/exported file name from BEGIN PGM <name>, falling
// back to 'program.H' if the program has no (valid) BEGIN PGM line yet.


if(typeof ResizeObserver!=='undefined'){
  new ResizeObserver(function(){
    var hl=document.getElementById('hlLayer');
    if(hl && codeEl){ hl.style.width=codeEl.offsetWidth+'px'; hl.style.height=codeEl.offsetHeight+'px'; }
    fitEditorLayers();
    syncScrollToLineNums();
  }).observe(codeEl);
}


var fixedProblems = {};
var validateTimer = null;







// ===== fieldmode.js =====
// TNC Sim — Field Mode (guided block entry)

// ---------- inline field editing (Heidenhain-style) ----------
var FM={active:false};

var lastMobileVal='';

function _fieldAcceptsSign(f){
  // CR and APPR/DEP CT radii use their sign to select documented geometry,
  // just like coordinates use it for direction. Other numeric fields stay unsigned.
  return !!f && (f.type==='coord' ||
    (f.p==='R'&&(FM.builderKey==='CR'||FM.builderKey==='APPR CT'||
      FM.builderKey==='APPR PCT'||FM.builderKey==='DEP CT')));
}

function _setFieldSign(f, sign){
  f.val=applyNumericSign(f.val,sign);
  FM.typing=true;
  refreshSelection();
}

var SUGS={
  feed:[['100','F100'],['500','F500'],['1000','F1000'],['2000','F2000'],['MAX','FMAX']],
  num:[['5','5'],['10','10'],['25','25'],['50','50']],
  coord:[['+','+ sign'],['-','- sign']]
};




// return focus to codeEl when clicking ctx-panel buttons (so keydown still works)
document.getElementById('ctxPanel').addEventListener('mousedown', function(e){
  // don't intercept clicks on idle panel buttons
  if(e.target && e.target.closest && e.target.closest('.btn')) return;
  // Buttons inside an active mobile field/Q editor must not steal focus from
  // the hidden input. Completion actions explicitly end the input session.
  if(isMobile() && e.target && e.target.closest && e.target.closest('button') &&
     (FM.active || _qpPanelOpen())) e.preventDefault();
  saveLastSel();
});
document.getElementById('ctxPanel').addEventListener('mouseup', function(e){
  if(e.target && e.target.closest && e.target.closest('#fbarVal')) return;
  if(FM.active && !isMobile()){
    setTimeout(function(){
      // Crumb/nav/mode actions may have opened and focused the real field
      // input during their click handler. Do not steal that focus back.
      if(document.activeElement && document.activeElement.id==='fbarVal') return;
      codeEl.focus();
    }, 0);
  }
});

var validateTimer=null;
var lastSel = {start:0, end:0};
codeEl.addEventListener('mouseup', saveLastSel);
codeEl.addEventListener('keyup',   saveLastSel);
/* live-edit problem suppression (see _liveEditLine above) */
codeEl.addEventListener('input', function(){
  // Some mobile browsers report Enter as insertText with null data. Roll back
  // only that mutation; desktop paste/drop keeps its native multi-line input.
  var before=_editorBeforeInput;
  _editorBeforeInput=null;
  if(before && before.inputType==='insertText'){
    var prefix=before.value.slice(0,before.start);
    var suffix=before.value.slice(before.end);
    var current=codeEl.value;
    if(current.slice(0,prefix.length)===prefix
       && current.slice(current.length-suffix.length)===suffix){
      var insertedEnd=current.length-suffix.length;
      var actualInserted=current.slice(prefix.length,insertedEnd);
      if(actualInserted.indexOf('\n')>=0||actualInserted.indexOf('\r')>=0){
        codeEl.value=before.value;
        syncEditorSelection(before.start,before.end);
        editorInsertBlankAfterActiveBlock();
      }
    }
  }
  saveLastSel();
  updateSelectedLine();
  if(document.activeElement===codeEl) _liveEditLine = _caretLineIdx();
});
codeEl.addEventListener('keyup', function(){
  if(_liveEditLine!==-1 && _caretLineIdx()!==_liveEditLine) _liveEditClear();
});
codeEl.addEventListener('click', function(){
  if(_liveEditLine!==-1 && _caretLineIdx()!==_liveEditLine) _liveEditClear();
});
codeEl.addEventListener('blur', _liveEditClear);
var _selectedLine = -1;
// data-help hover popups
document.addEventListener('mouseover', function(e){
  if(!kpHelpMode) return;
  var h = _getHelpElAndKey(e.target);
  if(h) showKpHelp(h.key, h.el);
  else hideHelpPopup();
});
document.addEventListener('mouseout', function(e){
  if(!kpHelpMode) return;
  var to = e.relatedTarget;
  if(!to){ hideHelpPopup(); return; }
  var h = to.closest ? _getHelpElAndKey(to) : null;
  if(!h) hideHelpPopup();
});
// click on data-help: show popup but don't block the action
document.addEventListener('click', function(e){
  if(!kpHelpMode) return;
  // The Help toggle button manages kpHelpMode itself via its own onclick — don't
  // let this generic handler immediately undo that on the same click.
  if(e.target.closest && e.target.closest('#kpHelpBtn')) return;
  var h = _getHelpElAndKey(e.target);
  if(h) showKpHelp(h.key, h.el);
  // Clicking an actual control means the person is done exploring and wants to
  // use it — turn help mode off so this and subsequent clicks act normally
  // instead of staying stuck with the "?" cursor.
  var isControl = e.target.closest && e.target.closest('button, .tab, a[href], select, input');
  if(isControl) toggleKpHelp();
});
codeEl.addEventListener('click', updateSelectedLine);
codeEl.addEventListener('click', saveLastSel);
codeEl.addEventListener('click', function(e){
  if(!kpHelpMode) return;
  var pos2 = codeEl.selectionStart;
  var lineText = codeEl.value.slice(0, pos2).split('\n');
  var line2 = lineText[lineText.length-1] || '';
  // also get full current line
  var allLines = codeEl.value.split('\n');
  line2 = allLines[lineText.length-1] || line2;
  var u2 = line2.trim().toUpperCase().replace(/;.*$/,'').trim();
  // extract first word / command
  var key2 = u2.split(/\s+/)[0] || '';
  // try Q param key (Q200, Q201...)
  var qm2 = u2.match(/^(Q\d+)/);
  if(qm2 && HELP_MAP[qm2[1]]) key2 = qm2[1];
  // try 2-word commands
  if(!HELP_MAP[key2]){
    var two = u2.split(/\s+/).slice(0,2).join(' ');
    if(HELP_MAP[two]) key2 = two;
  }
  if(key2) showKpHelp(key2, codeEl);
});
codeEl.addEventListener('keyup', updateSelectedLine);
codeEl.addEventListener('focus', updateSelectedLine);
codeEl.addEventListener('select',  saveLastSel);
codeEl.addEventListener('input', function(){
  dirty=true;
  updateLineNums();
  if(validateTimer) clearTimeout(validateTimer);
  validateTimer=setTimeout(runValidation, 350);
  syncScrollToLineNums();
  // Editing the program invalidates the current 3D sim/cut — same as editing
  // a tool (see toolSave). Without this, the canvas keeps showing the OLD
  // result and it looks like the edit (e.g. a changed Q value) had no effect,
  // when really the sim just hasn't been re-run yet.
  if(mode==='done' || mode==='stepping' || mode==='idle' || mode==='paused' || mode==='running'){
    var _stale = document.getElementById('staleSimWarning');
    if(_stale) _stale.style.display='';
  }
});
codeEl.addEventListener('scroll', function(){
  syncScrollToLineNums();
});
document.addEventListener('keydown', function(e){
  if(!FM.active) return;
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'||e.target.tagName==='TEXTAREA'&&e.target!==codeEl) return;
  if(_feedMenuOpen && e.key==='Escape'){ e.preventDefault(); closeFeedMenu(); return; }
  // ak je označený viac ako jeden znak, exit field mode a nechaj browser mazať normálne
  if(codeEl.selectionStart !== codeEl.selectionEnd &&
     (e.key==='Delete' || e.key==='Backspace')) {
    exitFieldMode(true);
    return;
  }
  var f=FM.fields[FM.idx];
  if(e.key==='Escape'){ e.preventDefault(); exitFieldMode(); return; }
  // Enter = DONE (finish editing); Tab / Shift+Tab step between fields
  if(e.key==='Enter'){ e.preventDefault(); exitFieldMode(); return; }
  if(e.key==='Tab'){ e.preventDefault(); e.shiftKey?fieldPrev():fieldNext(); return; }
  if(e.key==='ArrowRight'){ e.preventDefault(); fieldNext(); return; }
  if(e.key==='ArrowLeft'){ e.preventDefault(); fieldPrev(); return; }
  if(e.key==='ArrowUp'){ e.preventDefault(); fieldPrev(); return; }
  if(e.key==='ArrowDown'){ e.preventDefault(); fieldNext(); return; }
  if(e.key==='Backspace'||e.key==='Delete'){
    e.preventDefault();
    if(e.key==='Delete'){
    // if all fields are null/empty, delete the entire line
    var allEmpty=FM.fields.every(function(ff){ return ff.val===null||ff.val===''||ff.val==='0'; });
    if(allEmpty){ exitFieldMode(false); deleteLineN(codeEl.value.slice(0,FM.lineStart).split('\n').length-1); return; }
    if(f.opt && f.type==='coord'){ f.val=null; FM.typing=false; refreshSelection(); return; }
    return;
  }
    if(f.val===null){ refreshSelection(); return; }
    if(!FM.typing){ f.val=''; FM.typing=true; }
    else { f.val=f.val.slice(0,-1); if(f.val===''&&f.opt&&(f.type==='coord'||f.type==='feed'||f.type==='mval')) f.val=null; }
    refreshSelection(); return;
  }
  if(e.key.length===1){
    e.preventDefault();
    var ch=e.key;
    if(f.type==='dr'){
      if(ch==='+'||ch==='-') setFieldVal(ch);
      return;
    }
    var patterns={coord:/[0-9.,+\-QqAaBbCc]/,num:/[0-9.,Qq]/,feed:/[0-9.QqFfAaXxUuTtOoMm]/,mfunc:/[0-9]/,mval:/[0-9]/};
    if(patterns[f.type] && !patterns[f.type].test(ch)) return;
    if(f.type==='feed' && /[mMaAxXfFuUtToO]/.test(ch)) ch=ch.toUpperCase();
    // + a - na coord poli len zmenia znamienko, nezahadzujú číslo
    if(_fieldAcceptsSign(f) && (ch==='+'||ch==='-')){
      _setFieldSign(f,ch); return;
    }
    if(!FM.typing){ f.val=''; FM.typing=true; }
    f.val+=ch;
    f.val=sanitizeVal(f.val,f.type);
    refreshSelection(); return;
  }
});
// Mobile input handling via hidden input
var mobileInput = document.getElementById('mobileInput');
if(mobileInput){
  // keep mobileInput focused when FM is active
  var MI_SENTINEL = '​'; // zero-width space as sentinel

  function resetMobileInput(){
    mobileInput.value = MI_SENTINEL;
    lastMobileVal = MI_SENTINEL;
  }

  // Mobile Enter in a guided block editor behaves like desktop Enter after a
  // block: commit the fields, open an empty row below the block and park the
  // caret there without the text keyboard, so the next key fills that row.
  mobileInput.addEventListener('keydown', function(e){
    if(!e || e.key!=='Enter' || e.isComposing) return;
    if(!FM.active || _qpPanelOpen()) return;
    e.preventDefault();
    exitFieldMode();
    if(typeof editorInsertBlankAfterActiveBlock==='function') editorInsertBlankAfterActiveBlock();
    saveLastSel();
    try{ codeEl.blur(); }catch(e2){}
  });

  mobileInput.addEventListener('beforeinput', function(e){
    if(!e || (e.data!=='-' && e.data!=='+')) return;
    if(_qpPanelOpen()){
      // Q expressions can contain an internal subtraction. Toggle only a
      // simple numeric or Q-reference value.
      if(QP.step===2 && /^[+\-]?(?:\d*(?:\.\d*)?|Q\d*)$/i.test(String(QP.val||''))){
        e.preventDefault();
        QP.val=applyNumericSign(QP.val,e.data);
        QP._typing=true;
        var qEl=document.getElementById('qpFbarVal'); if(qEl) qEl.textContent=QP.val||'0';
      }
      return;
    }
    if(!FM.active) return;
    var field=FM.fields[FM.idx];
    if(!_fieldAcceptsSign(field)) return;
    e.preventDefault();
    _setFieldSign(field,e.data);
  });

  mobileInput.addEventListener('input', function(){
    // ── QP (Q parameter) panel routing — takes priority when open ──
    if(_qpPanelOpen()){
      var qTarget = QP.step===0 ? 'num' : (QP.step===2 ? 'val' : null);
      var nv=mobileInput.value;
      if(qTarget){
        if(nv.length < lastMobileVal.length){
          // backspace
          QP[qTarget] = String(QP[qTarget]).slice(0,-1);
          if(QP[qTarget]==='') QP[qTarget] = (qTarget==='num'?'':'');
          var el0=document.getElementById('qpFbarVal'); if(el0) el0.textContent=QP[qTarget]||(qTarget==='num'?'1':'0');
          resetMobileInput(); return;
        }
        var qDiff=nv.replace(MI_SENTINEL,'');
        resetMobileInput();
        if(!qDiff) return;
        var qAllowed = qTarget==='num' ? /[0-9]/ : /[0-9Qq.,+\-*\/()]/;
        for(var qi=0;qi<qDiff.length;qi++){
          var qch=qDiff[qi];
          if(qch===MI_SENTINEL || !qAllowed.test(qch)) continue;
          // first typed char replaces the predefined value
          if(!QP._typing){ QP[qTarget]=''; QP._typing=true; }
          QP[qTarget]=String(QP[qTarget])+(qch==='q'?'Q':qch===','?'.':qch);
        }
        var el1=document.getElementById('qpFbarVal'); if(el1) el1.textContent=QP[qTarget]||(qTarget==='num'?'1':'0');
      } else {
        resetMobileInput();
      }
      return;
    }
    if(!FM.active) return;
    var f=FM.fields[FM.idx];
    var newVal=mobileInput.value;

    if(newVal.length < lastMobileVal.length){
      // backspace detected
      if(f.val!==null && f.val!==''){
        if(f.type==='mval') f.mParams='';
        f.val=String(f.val).slice(0,-1);
        if(f.val===''&&f.opt&&(f.type==='coord'||f.type==='feed')) f.val=null;
        FM.typing=true;
        refreshSelection();
      }
      resetMobileInput(); return;
    }

    // chars added — strip sentinel
    var diff=newVal.replace(MI_SENTINEL,'');
    resetMobileInput();
    if(!diff) return;

    for(var di=0;di<diff.length;di++){
      var ch=diff[di];
      if(ch===MI_SENTINEL) continue;
      if(f.type==='dr'){ if(ch==='+'||ch==='-') setFieldVal(ch); continue; }
      if(f.type==='tool') continue; // handled by select element
      var patterns={coord:/[0-9.,+\-QqAaBbCc]/,num:/[0-9.,Qq]/,feed:/[0-9.QqFfAaXxUuTtOoMm]/,mfunc:/[0-9]/,mval:/[0-9]/};
      if(patterns[f.type] && !patterns[f.type].test(ch)) continue;
      if(_fieldAcceptsSign(f) && (ch==='+'||ch==='-')){
        _setFieldSign(f,ch); continue;
      }
      if(f.type==='mval') f.mParams='';
      if(!FM.typing || f.type==='qval'){ f.val=''; FM.typing=true; }
      f.val+=ch;
      if(f.type==='qval') f.val=f.val.replace(/q/g,'Q').replace(/[^0-9.+\-QAUTOauto]/g,'');
      else f.val=sanitizeVal(f.val,f.type);
      refreshSelection();
    }
  });
}

var _editorHitCanvas = null;
function _editorTapMetrics(event,lineText){
  if(!event || typeof event.clientX!=='number' || !codeEl
    || typeof codeEl.getBoundingClientRect!=='function'
    || !window.getComputedStyle || !document.createElement) return null;
  var rect=codeEl.getBoundingClientRect();
  var css=window.getComputedStyle(codeEl);
  if(!_editorHitCanvas) _editorHitCanvas=document.createElement('canvas');
  var ctx=_editorHitCanvas.getContext && _editorHitCanvas.getContext('2d');
  if(!ctx) return null;
  ctx.font=css.font || ((css.fontSize||'16px')+' '+(css.fontFamily||'monospace'));
  var paddingLeft=parseFloat(css.paddingLeft)||0;
  var borderLeft=parseFloat(css.borderLeftWidth)||0;
  var contentX=event.clientX-rect.left-borderLeft+(codeEl.scrollLeft||0)-paddingLeft;
  var text=String(lineText||'');
  var textEnd=text.replace(/\s+$/,'').length;
  var endWidth=ctx.measureText(text.slice(0,textEnd)).width;
  if(contentX>endWidth) return {index:textEnd,past:true};
  if(textEnd===0) return {index:0,past:contentX>0};

  // Find the character cell actually clicked. A textarea reports the same
  // selectionStart for the right side of the last glyph and for empty space
  // after it, so selectionStart alone cannot distinguish those two actions.
  var lo=0, hi=textEnd;
  while(lo<hi){
    var mid=(lo+hi)>>1;
    if(ctx.measureText(text.slice(0,mid+1)).width>contentX) hi=mid;
    else lo=mid+1;
  }
  return {index:Math.min(lo,textEnd-1),past:false};
}

codeEl.addEventListener('click', function(e){
  closeQPopup();
  if(FM.active) exitFieldMode(true);
  if(codeEl.selectionStart !== codeEl.selectionEnd) return;
  // Learn practice: a locked block opens no editor; the caret goes to the answer.
  if(typeof learnLockCaret === 'function' && learnLockCaret()) return;
  var pos=codeEl.selectionStart, val=codeEl.value;
  var ls=val.lastIndexOf('\n',pos-1)+1;
  var lineEnd = val.indexOf('\n',pos); if(lineEnd<0) lineEnd=val.length;
  var lineText=val.slice(ls, lineEnd);

  // Position of the tap within the line + inline comment index (used by several branches)
  var posInLine = pos - ls;
  var ci = lineText.indexOf(';');
  var trimmedEnd = lineText.replace(/\s+$/,'').length;
  var tapMetrics = _editorTapMetrics(e,lineText);
  var hitPosInLine = tapMetrics ? tapMetrics.index : posInLine;
  var commandEnd = (ci>=0?lineText.slice(0,ci):lineText).replace(/\s+$/,'').length;

  // Q line (cycle parameter)
  if(/^\s*Q\d+/i.test(lineText)){
    // Tap on the comment part (at/after ';') → edit text directly in the textarea.
    if(ci >= 0 && hitPosInLine >= ci){
      codeEl.readOnly = false;
      try{ codeEl.focus({preventScroll:true}); }catch(e){ codeEl.focus(); }
      saveLastSel();
      return;
    }
    // Tap PAST the value (no comment) → blinking caret at end, so Enter inserts
    // a new line below — same behavior every other line type already gets.
    if(ci < 0 && (tapMetrics ? tapMetrics.past : posInLine >= trimmedEnd)){
      try{ codeEl.setSelectionRange(lineEnd, lineEnd); }catch(e){}
      saveLastSel();
      return;
    }
    // Tap ON the Q parameter or its value → Q popup for one plain value. An
    // expression (Q1 = Q1+0,5774) has no single value: edit it in the text.
    var lineIdx = val.slice(0,pos).split('\n').length - 1;
    if(openQPopup(lineIdx)) return;
    codeEl.readOnly = false;
    try{ codeEl.focus({preventScroll:true}); }catch(e){ codeEl.focus(); }
    saveLastSel();
    return;
  }

  // Other line metrics
  var lineIdxNow = val.slice(0,pos).split('\n').length - 1;
  var lt = lineText.trim().toUpperCase();

  // Comment line (starts with ;) → edit directly in the textarea.
  // Give the textarea native focus so the on-screen keyboard appears and the
  // caret stays exactly where tapped; no panel, no field editor.
  if(/^\s*;/.test(lineText)){
    codeEl.readOnly = false;
    try{ codeEl.focus({preventScroll:true}); }catch(e){ codeEl.focus(); }
    saveLastSel();
    return;
  }
  // Empty line → keep caret so Enter adds another line.
  if(lineText.trim()===''){
    codeEl.readOnly = false;
    try{ codeEl.focus({preventScroll:true}); }catch(e){ codeEl.focus(); }
    saveLastSel();
    return;
  }

  // Inline comment: if the line has a ';' and the tap landed AT or AFTER it,
  // edit the comment text directly in the textarea (don't open the command editor).
  if(ci >= 0 && hitPosInLine >= ci){
    codeEl.readOnly = false;
    try{ codeEl.focus({preventScroll:true}); }catch(e){ codeEl.focus(); }
    saveLastSel();
    return;
  }

  // BEGIN PGM stays structurally protected by beforeinput, but keeps a caret at
  // its end so Enter can insert the first program block after Clear.
  if(/^BEGIN PGM\b/.test(lt)){
    try{ codeEl.setSelectionRange(lineEnd,lineEnd); }catch(e){}
    codeEl.readOnly=false;
    try{ codeEl.focus({preventScroll:true}); }catch(e){ codeEl.focus(); }
    saveLastSel();
    return;
  }
  // END PGM remains protected and a strict no-op target for Enter.
  if(/^END PGM\b/.test(lt)){
    try{ codeEl.setSelectionRange(lineEnd,lineEnd); }catch(e){}
    saveLastSel();
    try{ codeEl.blur(); }catch(e){}
    return;
  }

  // A visual click after the command text is a normal caret placement. Use the
  // measured character cell because selectionStart is clamped to lineEnd and
  // cannot distinguish the final glyph from empty space to its right.
  var _tapPastCommand = ci<0
    ? (tapMetrics ? tapMetrics.past : posInLine>=trimmedEnd)
    : (hitPosInLine>=commandEnd && hitPosInLine<ci);
  if(_tapPastCommand){
    // Mobile: a caret alone would hand the editable textarea to the phone's full
    // text keyboard. Open the guided editor of the tapped block instead (same
    // as tapping its last parameter); keypad insertion still targets this row.
    if(isMobile()){
      try{ codeEl.setSelectionRange(ls+commandEnd, ls+commandEnd); }catch(e){}
      var _pastInfo=getCaretLine();
      if(_pastInfo){ saveLastSel(); enterFieldModeOnLine(_pastInfo); return; }
      if(openQPopup(lineIdxNow)){ saveLastSel(); return; } // sub-block of CYCL DEF 7, 8, 10
    }
    var _afterCommandCaret=ci<0 ? lineEnd : ls+hitPosInLine;
    try{ codeEl.setSelectionRange(_afterCommandCaret,_afterCommandCaret); }catch(e){}
    saveLastSel();
    return;
  }

  // An M token inside a positioning block belongs to the complete guided block editor.
  // This also selects the correct first/second M field when the token itself
  // was clicked, while free space to its right keeps the normal caret.
  var _clickedM=(typeof mTokenAt==='function')?mTokenAt(lineText,hitPosInLine):null;
  if(_clickedM && /^(?:L|C|CR|CT|LP|CP)(?:\s|$)/.test(lt)){
    var _pathInfo=getCaretLine();
    if(_pathInfo){ enterFieldModeOnLine(_pathInfo); return; }
  }
  // M tokens outside a supported positioning block retain the standalone editor.
  if(_clickedM && typeof openMPanelEdit==='function'){
    openMPanelEdit(lineIdxNow,_clickedM);
    return;
  }

  // Tap ON the token → open the right editor for this line type.
  // BLK FORM → blank-size wizard, jump straight to the tapped field
  if(/^BLK FORM/.test(lt)){
    var _blkRoleM = /^BLK FORM 0\.2/i.test(lt) ? 'second' : 'first';
    var _blkAxisM = getBlkClickedAxis(lineText, posInLine);
    openBlkFormPanel(lineText.trim(), lineIdxNow, _blkAxisM, _blkRoleM);
    return;
  }
  // M function line (M, M3, M8, M0 …) → M picker (edit in place)
  if(/^M\d*(\s|$|\/)/.test(lt) || lt==='M'){
    if(typeof openMPanelEdit==='function'){ openMPanelEdit(lineIdxNow); return; }
  }
  // TOOL DEF → open the tool picker. Same model as CALL LBL and the other builder
  // commands below: a click anywhere on the command text opens the editor. We also
  // explicitly highlight the command text here (same mechanism selectField uses for
  // CALL LBL) so the native caret can't just sit blinking wherever was clicked.
  if(/^TOOL DEF/.test(lt)){
    if(typeof openToolDefEdit==='function'){
      if(!isMobile()){
        var _tdEnd = ci>=0 ? ci : trimmedEnd;
        try{ codeEl.setSelectionRange(ls, ls+_tdEnd); }catch(e){}
      }
      openToolDefEdit(lineIdxNow); return;
    }
  }
  // Sub-block of CYCL DEF 7, 8 or 10 → value or axis popup
  if(openQPopup(lineIdxNow)) return;
  // Command with a builder → field editor
  var info = getCaretLine();
  if(info){ enterFieldModeOnLine(info); return; }

  // Anything else (inline comment after a command, unknown token) → caret where tapped.
  saveLastSel();
});

// ---------- speed ----------

// ===== parser.js =====
// TNC Sim — Parser

var DEFAULT_FEED = 500;
var lastDefinedFeed = DEFAULT_FEED; // tracks the ordinary modal F value
var TOOL_R = 5; // tool radius mm — used for radius compensation offset
var _WORKPIECE_TOP_Z = 20; // top surface Z, set during parsing — used for cone chamfer offset
var TOOL_NUM = 1; // current tool number
var currentToolNum = 1;
var currentFeed = 0;
var currentSpindle = 0;
var currentLBL = null;
var currentSpindleOn = false;
var currentCoolantOn = false;
var atcArm = null;
var atcAnim = null; // {phase, t, fromTool, toTool, toolPos}
// tool cut colors - each tool gets a different surface color



// Evaluate a Q expression: "+50", "Q1 + 10", "SIN(Q1)", etc.

// Replace Q references in a line with their current values


var AXIS_TOKENS = /^(I?[XYZABC][+-]?\d+\.?\d*|F[+]?\d+\.?\d*|FMAX|RL|RR|R0|M\d+|DR[+-]|R[+-]?\d+\.?\d*|I?PR[+-]?\d+\.?\d*|I?PA[+-]?\d+\.?\d*)$/;




// ── Radius-compensation post-processor ────────────────────────────
// Treats every maximal run of RC-active segments as a polyline and
// offsets it correctly with mitre joins + convex corner arcs.




// ===== renderer3d.js =====
// TNC Sim — 3D Renderer (Three.js + Voxel/Marching Cubes)

// ---------- Three.js scene ----------
var scene, camera, renderer, controls, toolGroup, blockMesh, blockEdges;
var feedLine, rapidLine, feedBuf, rapidBuf;
var _idleFrames = 0;
// ---------- voxel + marching cubes ----------
var VX = null; // voxel grid
var VX_QUALITY = 1; // 0=low, 1=default, 2=high
var VX_RES_LEVELS = [100, 150, 200];
var VX_RES = VX_RES_LEVELS[VX_QUALITY];

// Marching Cubes lookup tables and implementation
// Based on Paul Bourke's algorithm (public domain)
var MC_EDGE_TABLE = new Int32Array([0x0, 0x109, 0x203, 0x30a, 0x406, 0x50f, 0x605, 0x70c, 0x80c, 0x905, 0xa0f, 0xb06, 0xc0a, 0xd03, 0xe09, 0xf00, 0x190, 0x99, 0x393, 0x29a, 0x596, 0x49f, 0x795, 0x69c, 0x99c, 0x895, 0xb9f, 0xa96, 0xd9a, 0xc93, 0xf99, 0xe90, 0x230, 0x339, 0x33, 0x13a, 0x636, 0x73f, 0x435, 0x53c, 0xa3c, 0xb35, 0x83f, 0x936, 0xe3a, 0xf33, 0xc39, 0xd30, 0x3a0, 0x2a9, 0x1a3, 0xaa, 0x7a6, 0x6af, 0x5a5, 0x4ac, 0xbac, 0xaa5, 0x9af, 0x8a6, 0xfaa, 0xea3, 0xda9, 0xca0, 0x460, 0x569, 0x663, 0x76a, 0x66, 0x16f, 0x265, 0x36c, 0xc6c, 0xd65, 0xe6f, 0xf66, 0x86a, 0x963, 0xa69, 0xb60, 0x5f0, 0x4f9, 0x7f3, 0x6fa, 0x1f6, 0xff, 0x3f5, 0x2fc, 0xdfc, 0xcf5, 0xfff, 0xef6, 0x9fa, 0x8f3, 0xbf9, 0xaf0, 0x650, 0x759, 0x453, 0x55a, 0x256, 0x35f, 0x55, 0x15c, 0xe5c, 0xf55, 0xc5f, 0xd56, 0xa5a, 0xb53, 0x859, 0x950, 0x7c0, 0x6c9, 0x5c3, 0x4ca, 0x3c6, 0x2cf, 0x1c5, 0xcc, 0xfcc, 0xec5, 0xdcf, 0xcc6, 0xbca, 0xac3, 0x9c9, 0x8c0, 0x8c0, 0x9c9, 0xac3, 0xbca, 0xcc6, 0xdcf, 0xec5, 0xfcc, 0xcc, 0x1c5, 0x2cf, 0x3c6, 0x4ca, 0x5c3, 0x6c9, 0x7c0, 0x950, 0x859, 0xb53, 0xa5a, 0xd56, 0xc5f, 0xf55, 0xe5c, 0x15c, 0x55, 0x35f, 0x256, 0x55a, 0x453, 0x759, 0x650, 0xaf0, 0xbf9, 0x8f3, 0x9fa, 0xef6, 0xfff, 0xcf5, 0xdfc, 0x2fc, 0x3f5, 0xff, 0x1f6, 0x6fa, 0x7f3, 0x4f9, 0x5f0, 0xb60, 0xa69, 0x963, 0x86a, 0xf66, 0xe6f, 0xd65, 0xc6c, 0x36c, 0x265, 0x16f, 0x66, 0x76a, 0x663, 0x569, 0x460, 0xca0, 0xda9, 0xea3, 0xfaa, 0x8a6, 0x9af, 0xaa5, 0xbac, 0x4ac, 0x5a5, 0x6af, 0x7a6, 0xaa, 0x1a3, 0x2a9, 0x3a0, 0xd30, 0xc39, 0xf33, 0xe3a, 0x936, 0x83f, 0xb35, 0xa3c, 0x53c, 0x435, 0x73f, 0x636, 0x13a, 0x33, 0x339, 0x230, 0xe90, 0xf99, 0xc93, 0xd9a, 0xa96, 0xb9f, 0x895, 0x99c, 0x69c, 0x795, 0x49f, 0x596, 0x29a, 0x393, 0x99, 0x190, 0xf00, 0xe09, 0xd03, 0xc0a, 0xb06, 0xa0f, 0x905, 0x80c, 0x70c, 0x605, 0x50f, 0x406, 0x30a, 0x203, 0x109, 0x0]);
var MC_TRI_TABLE = new Int32Array([- 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 8, 3, 9, 8, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 2, 10, 0, 2, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 8, 3, 2, 10, 8, 10, 9, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 11, 2, 8, 11, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 9, 0, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 11, 2, 1, 9, 11, 9, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 10, 1, 11, 10, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 10, 1, 0, 8, 10, 8, 11, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 9, 0, 3, 11, 9, 11, 10, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 8, 10, 10, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 3, 0, 7, 3, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 1, 9, 4, 7, 1, 7, 3, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 4, 7, 3, 0, 4, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 2, 10, 9, 0, 2, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 10, 9, 2, 9, 7, 2, 7, 3, 7, 9, 4, - 1, - 1, - 1, - 1, 8, 4, 7, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 4, 7, 11, 2, 4, 2, 0, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 0, 1, 8, 4, 7, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 7, 11, 9, 4, 11, 9, 11, 2, 9, 2, 1, - 1, - 1, - 1, - 1, 3, 10, 1, 3, 11, 10, 7, 8, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 11, 10, 1, 4, 11, 1, 0, 4, 7, 11, 4, - 1, - 1, - 1, - 1, 4, 7, 8, 9, 0, 11, 9, 11, 10, 11, 0, 3, - 1, - 1, - 1, - 1, 4, 7, 11, 4, 11, 9, 9, 11, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 4, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 5, 4, 1, 5, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 5, 4, 8, 3, 5, 3, 1, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 8, 1, 2, 10, 4, 9, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 2, 10, 5, 4, 2, 4, 0, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 10, 5, 3, 2, 5, 3, 5, 4, 3, 4, 8, - 1, - 1, - 1, - 1, 9, 5, 4, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 11, 2, 0, 8, 11, 4, 9, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 5, 4, 0, 1, 5, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 1, 5, 2, 5, 8, 2, 8, 11, 4, 8, 5, - 1, - 1, - 1, - 1, 10, 3, 11, 10, 1, 3, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 5, 0, 8, 1, 8, 10, 1, 8, 11, 10, - 1, - 1, - 1, - 1, 5, 4, 0, 5, 0, 11, 5, 11, 10, 11, 0, 3, - 1, - 1, - 1, - 1, 5, 4, 8, 5, 8, 10, 10, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 7, 8, 5, 7, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 3, 0, 9, 5, 3, 5, 7, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 7, 8, 0, 1, 7, 1, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 5, 3, 3, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 7, 8, 9, 5, 7, 10, 1, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 1, 2, 9, 5, 0, 5, 3, 0, 5, 7, 3, - 1, - 1, - 1, - 1, 8, 0, 2, 8, 2, 5, 8, 5, 7, 10, 5, 2, - 1, - 1, - 1, - 1, 2, 10, 5, 2, 5, 3, 3, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 9, 5, 7, 8, 9, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 7, 9, 7, 2, 9, 2, 0, 2, 7, 11, - 1, - 1, - 1, - 1, 2, 3, 11, 0, 1, 8, 1, 7, 8, 1, 5, 7, - 1, - 1, - 1, - 1, 11, 2, 1, 11, 1, 7, 7, 1, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 8, 8, 5, 7, 10, 1, 3, 10, 3, 11, - 1, - 1, - 1, - 1, 5, 7, 0, 5, 0, 9, 7, 11, 0, 1, 0, 10, 11, 10, 0, - 1, 11, 10, 0, 11, 0, 3, 10, 5, 0, 8, 0, 7, 5, 7, 0, - 1, 11, 10, 5, 7, 11, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 0, 1, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 8, 3, 1, 9, 8, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 6, 5, 2, 6, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 6, 5, 1, 2, 6, 3, 0, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 6, 5, 9, 0, 6, 0, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 9, 8, 5, 8, 2, 5, 2, 6, 3, 2, 8, - 1, - 1, - 1, - 1, 2, 3, 11, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 0, 8, 11, 2, 0, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, 2, 3, 11, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 10, 6, 1, 9, 2, 9, 11, 2, 9, 8, 11, - 1, - 1, - 1, - 1, 6, 3, 11, 6, 5, 3, 5, 1, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 11, 0, 11, 5, 0, 5, 1, 5, 11, 6, - 1, - 1, - 1, - 1, 3, 11, 6, 0, 3, 6, 0, 6, 5, 0, 5, 9, - 1, - 1, - 1, - 1, 6, 5, 9, 6, 9, 11, 11, 9, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 10, 6, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 3, 0, 4, 7, 3, 6, 5, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 9, 0, 5, 10, 6, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 6, 5, 1, 9, 7, 1, 7, 3, 7, 9, 4, - 1, - 1, - 1, - 1, 6, 1, 2, 6, 5, 1, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 5, 5, 2, 6, 3, 0, 4, 3, 4, 7, - 1, - 1, - 1, - 1, 8, 4, 7, 9, 0, 5, 0, 6, 5, 0, 2, 6, - 1, - 1, - 1, - 1, 7, 3, 9, 7, 9, 4, 3, 2, 9, 5, 9, 6, 2, 6, 9, - 1, 3, 11, 2, 7, 8, 4, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 10, 6, 4, 7, 2, 4, 2, 0, 2, 7, 11, - 1, - 1, - 1, - 1, 0, 1, 9, 4, 7, 8, 2, 3, 11, 5, 10, 6, - 1, - 1, - 1, - 1, 9, 2, 1, 9, 11, 2, 9, 4, 11, 7, 11, 4, 5, 10, 6, - 1, 8, 4, 7, 3, 11, 5, 3, 5, 1, 5, 11, 6, - 1, - 1, - 1, - 1, 5, 1, 11, 5, 11, 6, 1, 0, 11, 7, 11, 4, 0, 4, 11, - 1, 0, 5, 9, 0, 6, 5, 0, 3, 6, 11, 6, 3, 8, 4, 7, - 1, 6, 5, 9, 6, 9, 11, 4, 7, 9, 7, 11, 9, - 1, - 1, - 1, - 1, 10, 4, 9, 6, 4, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 10, 6, 4, 9, 10, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 0, 1, 10, 6, 0, 6, 4, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 3, 1, 8, 1, 6, 8, 6, 4, 6, 1, 10, - 1, - 1, - 1, - 1, 1, 4, 9, 1, 2, 4, 2, 6, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 8, 1, 2, 9, 2, 4, 9, 2, 6, 4, - 1, - 1, - 1, - 1, 0, 2, 4, 4, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 3, 2, 8, 2, 4, 4, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 4, 9, 10, 6, 4, 11, 2, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 2, 2, 8, 11, 4, 9, 10, 4, 10, 6, - 1, - 1, - 1, - 1, 3, 11, 2, 0, 1, 6, 0, 6, 4, 6, 1, 10, - 1, - 1, - 1, - 1, 6, 4, 1, 6, 1, 10, 4, 8, 1, 2, 1, 11, 8, 11, 1, - 1, 9, 6, 4, 9, 3, 6, 9, 1, 3, 11, 6, 3, - 1, - 1, - 1, - 1, 8, 11, 1, 8, 1, 0, 11, 6, 1, 9, 1, 4, 6, 4, 1, - 1, 3, 11, 6, 3, 6, 0, 0, 6, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 4, 8, 11, 6, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 10, 6, 7, 8, 10, 8, 9, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 7, 3, 0, 10, 7, 0, 9, 10, 6, 7, 10, - 1, - 1, - 1, - 1, 10, 6, 7, 1, 10, 7, 1, 7, 8, 1, 8, 0, - 1, - 1, - 1, - 1, 10, 6, 7, 10, 7, 1, 1, 7, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 6, 1, 6, 8, 1, 8, 9, 8, 6, 7, - 1, - 1, - 1, - 1, 2, 6, 9, 2, 9, 1, 6, 7, 9, 0, 9, 3, 7, 3, 9, - 1, 7, 8, 0, 7, 0, 6, 6, 0, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 3, 2, 6, 7, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 3, 11, 10, 6, 8, 10, 8, 9, 8, 6, 7, - 1, - 1, - 1, - 1, 2, 0, 7, 2, 7, 11, 0, 9, 7, 6, 7, 10, 9, 10, 7, - 1, 1, 8, 0, 1, 7, 8, 1, 10, 7, 6, 7, 10, 2, 3, 11, - 1, 11, 2, 1, 11, 1, 7, 10, 6, 1, 6, 7, 1, - 1, - 1, - 1, - 1, 8, 9, 6, 8, 6, 7, 9, 1, 6, 11, 6, 3, 1, 3, 6, - 1, 0, 9, 1, 11, 6, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 8, 0, 7, 0, 6, 3, 11, 0, 11, 6, 0, - 1, - 1, - 1, - 1, 7, 11, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 8, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 1, 9, 8, 3, 1, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 1, 2, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 3, 0, 8, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 9, 0, 2, 10, 9, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 11, 7, 2, 10, 3, 10, 8, 3, 10, 9, 8, - 1, - 1, - 1, - 1, 7, 2, 3, 6, 2, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 0, 8, 7, 6, 0, 6, 2, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 7, 6, 2, 3, 7, 0, 1, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 6, 2, 1, 8, 6, 1, 9, 8, 8, 7, 6, - 1, - 1, - 1, - 1, 10, 7, 6, 10, 1, 7, 1, 3, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 7, 6, 1, 7, 10, 1, 8, 7, 1, 0, 8, - 1, - 1, - 1, - 1, 0, 3, 7, 0, 7, 10, 0, 10, 9, 6, 10, 7, - 1, - 1, - 1, - 1, 7, 6, 10, 7, 10, 8, 8, 10, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 8, 4, 11, 8, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 6, 11, 3, 0, 6, 0, 4, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 6, 11, 8, 4, 6, 9, 0, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 4, 6, 9, 6, 3, 9, 3, 1, 11, 3, 6, - 1, - 1, - 1, - 1, 6, 8, 4, 6, 11, 8, 2, 10, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 3, 0, 11, 0, 6, 11, 0, 4, 6, - 1, - 1, - 1, - 1, 4, 11, 8, 4, 6, 11, 0, 2, 9, 2, 10, 9, - 1, - 1, - 1, - 1, 10, 9, 3, 10, 3, 2, 9, 4, 3, 11, 3, 6, 4, 6, 3, - 1, 8, 2, 3, 8, 4, 2, 4, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 4, 2, 4, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 9, 0, 2, 3, 4, 2, 4, 6, 4, 3, 8, - 1, - 1, - 1, - 1, 1, 9, 4, 1, 4, 2, 2, 4, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 1, 3, 8, 6, 1, 8, 4, 6, 6, 10, 1, - 1, - 1, - 1, - 1, 10, 1, 0, 10, 0, 6, 6, 0, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 6, 3, 4, 3, 8, 6, 10, 3, 0, 3, 9, 10, 9, 3, - 1, 10, 9, 4, 6, 10, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 5, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 4, 9, 5, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 0, 1, 5, 4, 0, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 7, 6, 8, 3, 4, 3, 5, 4, 3, 1, 5, - 1, - 1, - 1, - 1, 9, 5, 4, 10, 1, 2, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 11, 7, 1, 2, 10, 0, 8, 3, 4, 9, 5, - 1, - 1, - 1, - 1, 7, 6, 11, 5, 4, 10, 4, 2, 10, 4, 0, 2, - 1, - 1, - 1, - 1, 3, 4, 8, 3, 5, 4, 3, 2, 5, 10, 5, 2, 11, 7, 6, - 1, 7, 2, 3, 7, 6, 2, 5, 4, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 4, 0, 8, 6, 0, 6, 2, 6, 8, 7, - 1, - 1, - 1, - 1, 3, 6, 2, 3, 7, 6, 1, 5, 0, 5, 4, 0, - 1, - 1, - 1, - 1, 6, 2, 8, 6, 8, 7, 2, 1, 8, 4, 8, 5, 1, 5, 8, - 1, 9, 5, 4, 10, 1, 6, 1, 7, 6, 1, 3, 7, - 1, - 1, - 1, - 1, 1, 6, 10, 1, 7, 6, 1, 0, 7, 8, 7, 0, 9, 5, 4, - 1, 4, 0, 10, 4, 10, 5, 0, 3, 10, 6, 10, 7, 3, 7, 10, - 1, 7, 6, 10, 7, 10, 8, 5, 4, 10, 4, 8, 10, - 1, - 1, - 1, - 1, 6, 9, 5, 6, 11, 9, 11, 8, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 6, 11, 0, 6, 3, 0, 5, 6, 0, 9, 5, - 1, - 1, - 1, - 1, 0, 11, 8, 0, 5, 11, 0, 1, 5, 5, 6, 11, - 1, - 1, - 1, - 1, 6, 11, 3, 6, 3, 5, 5, 3, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 9, 5, 11, 9, 11, 8, 11, 5, 6, - 1, - 1, - 1, - 1, 0, 11, 3, 0, 6, 11, 0, 9, 6, 5, 6, 9, 1, 2, 10, - 1, 11, 8, 5, 11, 5, 6, 8, 0, 5, 10, 5, 2, 0, 2, 5, - 1, 6, 11, 3, 6, 3, 5, 2, 10, 3, 10, 5, 3, - 1, - 1, - 1, - 1, 5, 8, 9, 5, 2, 8, 5, 6, 2, 3, 8, 2, - 1, - 1, - 1, - 1, 9, 5, 6, 9, 6, 0, 0, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 5, 8, 1, 8, 0, 5, 6, 8, 3, 8, 2, 6, 2, 8, - 1, 1, 5, 6, 2, 1, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 3, 6, 1, 6, 10, 3, 8, 6, 5, 6, 9, 8, 9, 6, - 1, 10, 1, 0, 10, 0, 6, 9, 5, 0, 5, 6, 0, - 1, - 1, - 1, - 1, 0, 3, 8, 5, 6, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 5, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 5, 10, 7, 5, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 5, 10, 11, 7, 5, 8, 3, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 11, 7, 5, 10, 11, 1, 9, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 7, 5, 10, 11, 7, 9, 8, 1, 8, 3, 1, - 1, - 1, - 1, - 1, 11, 1, 2, 11, 7, 1, 7, 5, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 1, 2, 7, 1, 7, 5, 7, 2, 11, - 1, - 1, - 1, - 1, 9, 7, 5, 9, 2, 7, 9, 0, 2, 2, 11, 7, - 1, - 1, - 1, - 1, 7, 5, 2, 7, 2, 11, 5, 9, 2, 3, 2, 8, 9, 8, 2, - 1, 2, 5, 10, 2, 3, 5, 3, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 2, 0, 8, 5, 2, 8, 7, 5, 10, 2, 5, - 1, - 1, - 1, - 1, 9, 0, 1, 5, 10, 3, 5, 3, 7, 3, 10, 2, - 1, - 1, - 1, - 1, 9, 8, 2, 9, 2, 1, 8, 7, 2, 10, 2, 5, 7, 5, 2, - 1, 1, 3, 5, 3, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 7, 0, 7, 1, 1, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 0, 3, 9, 3, 5, 5, 3, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 8, 7, 5, 9, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 8, 4, 5, 10, 8, 10, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 0, 4, 5, 11, 0, 5, 10, 11, 11, 3, 0, - 1, - 1, - 1, - 1, 0, 1, 9, 8, 4, 10, 8, 10, 11, 10, 4, 5, - 1, - 1, - 1, - 1, 10, 11, 4, 10, 4, 5, 11, 3, 4, 9, 4, 1, 3, 1, 4, - 1, 2, 5, 1, 2, 8, 5, 2, 11, 8, 4, 5, 8, - 1, - 1, - 1, - 1, 0, 4, 11, 0, 11, 3, 4, 5, 11, 2, 11, 1, 5, 1, 11, - 1, 0, 2, 5, 0, 5, 9, 2, 11, 5, 4, 5, 8, 11, 8, 5, - 1, 9, 4, 5, 2, 11, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 5, 10, 3, 5, 2, 3, 4, 5, 3, 8, 4, - 1, - 1, - 1, - 1, 5, 10, 2, 5, 2, 4, 4, 2, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 10, 2, 3, 5, 10, 3, 8, 5, 4, 5, 8, 0, 1, 9, - 1, 5, 10, 2, 5, 2, 4, 1, 9, 2, 9, 4, 2, - 1, - 1, - 1, - 1, 8, 4, 5, 8, 5, 3, 3, 5, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 4, 5, 1, 0, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 4, 5, 8, 5, 3, 9, 0, 5, 0, 3, 5, - 1, - 1, - 1, - 1, 9, 4, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 11, 7, 4, 9, 11, 9, 10, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 4, 9, 7, 9, 11, 7, 9, 10, 11, - 1, - 1, - 1, - 1, 1, 10, 11, 1, 11, 4, 1, 4, 0, 7, 4, 11, - 1, - 1, - 1, - 1, 3, 1, 4, 3, 4, 8, 1, 10, 4, 7, 4, 11, 10, 11, 4, - 1, 4, 11, 7, 9, 11, 4, 9, 2, 11, 9, 1, 2, - 1, - 1, - 1, - 1, 9, 7, 4, 9, 11, 7, 9, 1, 11, 2, 11, 1, 0, 8, 3, - 1, 11, 7, 4, 11, 4, 2, 2, 4, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 7, 4, 11, 4, 2, 8, 3, 4, 3, 2, 4, - 1, - 1, - 1, - 1, 2, 9, 10, 2, 7, 9, 2, 3, 7, 7, 4, 9, - 1, - 1, - 1, - 1, 9, 10, 7, 9, 7, 4, 10, 2, 7, 8, 7, 0, 2, 0, 7, - 1, 3, 7, 10, 3, 10, 2, 7, 4, 10, 1, 10, 0, 4, 0, 10, - 1, 1, 10, 2, 8, 7, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 1, 4, 1, 7, 7, 1, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 1, 4, 1, 7, 0, 8, 1, 8, 7, 1, - 1, - 1, - 1, - 1, 4, 0, 3, 7, 4, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 8, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 10, 8, 10, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 9, 3, 9, 11, 11, 9, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 10, 0, 10, 8, 8, 10, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 1, 10, 11, 3, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 11, 1, 11, 9, 9, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 9, 3, 9, 11, 1, 2, 9, 2, 11, 9, - 1, - 1, - 1, - 1, 0, 2, 11, 8, 0, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 2, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 3, 8, 2, 8, 10, 10, 8, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 10, 2, 0, 9, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 3, 8, 2, 8, 10, 0, 1, 8, 1, 10, 8, - 1, - 1, - 1, - 1, 1, 10, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 3, 8, 9, 1, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 9, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 3, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1]);

var THREE_OK = (typeof THREE !== 'undefined');
var glContextLost = false;
var TOOL_COLOR = 0xe8530a;
// 1x plays the program in machine time, matching the time estimate.
var RAPID_MMS = 20000/60;   // FMAX in mm/s: the same 20000 mm/min as calcEstTime()
var VISUAL_GAIN = 1;        // no hidden speed-up: the speed buttons are the only factor


// Uncut stock (workpiece) colour — darker in light theme so it stands out
// against the light 3D stage instead of blending into it.

// ---------- dexel implementation ----------
// Each column (ix,iy) stores a sorted list of [zTop, zBot] segments (material present between zBot and zTop)
// On init: one segment [maxZ, minZ] = full block
// On cut: remove material from zBot_cut to zTop (tool tip to top of block within tool radius)




// Marching Cubes mesh generation


// ---------- high-res precise mesh (chunked main-thread) ----------
var _refineChunks = null;

var REFINE_WORKER_CODE = "'use strict';\nvar MC_EDGE_TABLE = new Int32Array([0x0, 0x109, 0x203, 0x30a, 0x406, 0x50f, 0x605, 0x70c, 0x80c, 0x905, 0xa0f, 0xb06, 0xc0a, 0xd03, 0xe09, 0xf00, 0x190, 0x99, 0x393, 0x29a, 0x596, 0x49f, 0x795, 0x69c, 0x99c, 0x895, 0xb9f, 0xa96, 0xd9a, 0xc93, 0xf99, 0xe90, 0x230, 0x339, 0x33, 0x13a, 0x636, 0x73f, 0x435, 0x53c, 0xa3c, 0xb35, 0x83f, 0x936, 0xe3a, 0xf33, 0xc39, 0xd30, 0x3a0, 0x2a9, 0x1a3, 0xaa, 0x7a6, 0x6af, 0x5a5, 0x4ac, 0xbac, 0xaa5, 0x9af, 0x8a6, 0xfaa, 0xea3, 0xda9, 0xca0, 0x460, 0x569, 0x663, 0x76a, 0x66, 0x16f, 0x265, 0x36c, 0xc6c, 0xd65, 0xe6f, 0xf66, 0x86a, 0x963, 0xa69, 0xb60, 0x5f0, 0x4f9, 0x7f3, 0x6fa, 0x1f6, 0xff, 0x3f5, 0x2fc, 0xdfc, 0xcf5, 0xfff, 0xef6, 0x9fa, 0x8f3, 0xbf9, 0xaf0, 0x650, 0x759, 0x453, 0x55a, 0x256, 0x35f, 0x55, 0x15c, 0xe5c, 0xf55, 0xc5f, 0xd56, 0xa5a, 0xb53, 0x859, 0x950, 0x7c0, 0x6c9, 0x5c3, 0x4ca, 0x3c6, 0x2cf, 0x1c5, 0xcc, 0xfcc, 0xec5, 0xdcf, 0xcc6, 0xbca, 0xac3, 0x9c9, 0x8c0, 0x8c0, 0x9c9, 0xac3, 0xbca, 0xcc6, 0xdcf, 0xec5, 0xfcc, 0xcc, 0x1c5, 0x2cf, 0x3c6, 0x4ca, 0x5c3, 0x6c9, 0x7c0, 0x950, 0x859, 0xb53, 0xa5a, 0xd56, 0xc5f, 0xf55, 0xe5c, 0x15c, 0x55, 0x35f, 0x256, 0x55a, 0x453, 0x759, 0x650, 0xaf0, 0xbf9, 0x8f3, 0x9fa, 0xef6, 0xfff, 0xcf5, 0xdfc, 0x2fc, 0x3f5, 0xff, 0x1f6, 0x6fa, 0x7f3, 0x4f9, 0x5f0, 0xb60, 0xa69, 0x963, 0x86a, 0xf66, 0xe6f, 0xd65, 0xc6c, 0x36c, 0x265, 0x16f, 0x66, 0x76a, 0x663, 0x569, 0x460, 0xca0, 0xda9, 0xea3, 0xfaa, 0x8a6, 0x9af, 0xaa5, 0xbac, 0x4ac, 0x5a5, 0x6af, 0x7a6, 0xaa, 0x1a3, 0x2a9, 0x3a0, 0xd30, 0xc39, 0xf33, 0xe3a, 0x936, 0x83f, 0xb35, 0xa3c, 0x53c, 0x435, 0x73f, 0x636, 0x13a, 0x33, 0x339, 0x230, 0xe90, 0xf99, 0xc93, 0xd9a, 0xa96, 0xb9f, 0x895, 0x99c, 0x69c, 0x795, 0x49f, 0x596, 0x29a, 0x393, 0x99, 0x190, 0xf00, 0xe09, 0xd03, 0xc0a, 0xb06, 0xa0f, 0x905, 0x80c, 0x70c, 0x605, 0x50f, 0x406, 0x30a, 0x203, 0x109, 0x0]);\nvar MC_TRI_TABLE = new Int32Array([- 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 8, 3, 9, 8, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 2, 10, 0, 2, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 8, 3, 2, 10, 8, 10, 9, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 11, 2, 8, 11, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 9, 0, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 11, 2, 1, 9, 11, 9, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 10, 1, 11, 10, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 10, 1, 0, 8, 10, 8, 11, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 9, 0, 3, 11, 9, 11, 10, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 8, 10, 10, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 3, 0, 7, 3, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 1, 9, 4, 7, 1, 7, 3, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 4, 7, 3, 0, 4, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 2, 10, 9, 0, 2, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 10, 9, 2, 9, 7, 2, 7, 3, 7, 9, 4, - 1, - 1, - 1, - 1, 8, 4, 7, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 4, 7, 11, 2, 4, 2, 0, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 0, 1, 8, 4, 7, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 7, 11, 9, 4, 11, 9, 11, 2, 9, 2, 1, - 1, - 1, - 1, - 1, 3, 10, 1, 3, 11, 10, 7, 8, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 11, 10, 1, 4, 11, 1, 0, 4, 7, 11, 4, - 1, - 1, - 1, - 1, 4, 7, 8, 9, 0, 11, 9, 11, 10, 11, 0, 3, - 1, - 1, - 1, - 1, 4, 7, 11, 4, 11, 9, 9, 11, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 4, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 5, 4, 1, 5, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 5, 4, 8, 3, 5, 3, 1, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 8, 1, 2, 10, 4, 9, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 2, 10, 5, 4, 2, 4, 0, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 10, 5, 3, 2, 5, 3, 5, 4, 3, 4, 8, - 1, - 1, - 1, - 1, 9, 5, 4, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 11, 2, 0, 8, 11, 4, 9, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 5, 4, 0, 1, 5, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 1, 5, 2, 5, 8, 2, 8, 11, 4, 8, 5, - 1, - 1, - 1, - 1, 10, 3, 11, 10, 1, 3, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 5, 0, 8, 1, 8, 10, 1, 8, 11, 10, - 1, - 1, - 1, - 1, 5, 4, 0, 5, 0, 11, 5, 11, 10, 11, 0, 3, - 1, - 1, - 1, - 1, 5, 4, 8, 5, 8, 10, 10, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 7, 8, 5, 7, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 3, 0, 9, 5, 3, 5, 7, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 7, 8, 0, 1, 7, 1, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 5, 3, 3, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 7, 8, 9, 5, 7, 10, 1, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 1, 2, 9, 5, 0, 5, 3, 0, 5, 7, 3, - 1, - 1, - 1, - 1, 8, 0, 2, 8, 2, 5, 8, 5, 7, 10, 5, 2, - 1, - 1, - 1, - 1, 2, 10, 5, 2, 5, 3, 3, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 9, 5, 7, 8, 9, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 7, 9, 7, 2, 9, 2, 0, 2, 7, 11, - 1, - 1, - 1, - 1, 2, 3, 11, 0, 1, 8, 1, 7, 8, 1, 5, 7, - 1, - 1, - 1, - 1, 11, 2, 1, 11, 1, 7, 7, 1, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 8, 8, 5, 7, 10, 1, 3, 10, 3, 11, - 1, - 1, - 1, - 1, 5, 7, 0, 5, 0, 9, 7, 11, 0, 1, 0, 10, 11, 10, 0, - 1, 11, 10, 0, 11, 0, 3, 10, 5, 0, 8, 0, 7, 5, 7, 0, - 1, 11, 10, 5, 7, 11, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 0, 1, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 8, 3, 1, 9, 8, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 6, 5, 2, 6, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 6, 5, 1, 2, 6, 3, 0, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 6, 5, 9, 0, 6, 0, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 9, 8, 5, 8, 2, 5, 2, 6, 3, 2, 8, - 1, - 1, - 1, - 1, 2, 3, 11, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 0, 8, 11, 2, 0, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, 2, 3, 11, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 10, 6, 1, 9, 2, 9, 11, 2, 9, 8, 11, - 1, - 1, - 1, - 1, 6, 3, 11, 6, 5, 3, 5, 1, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 11, 0, 11, 5, 0, 5, 1, 5, 11, 6, - 1, - 1, - 1, - 1, 3, 11, 6, 0, 3, 6, 0, 6, 5, 0, 5, 9, - 1, - 1, - 1, - 1, 6, 5, 9, 6, 9, 11, 11, 9, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 10, 6, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 3, 0, 4, 7, 3, 6, 5, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 9, 0, 5, 10, 6, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 6, 5, 1, 9, 7, 1, 7, 3, 7, 9, 4, - 1, - 1, - 1, - 1, 6, 1, 2, 6, 5, 1, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 5, 5, 2, 6, 3, 0, 4, 3, 4, 7, - 1, - 1, - 1, - 1, 8, 4, 7, 9, 0, 5, 0, 6, 5, 0, 2, 6, - 1, - 1, - 1, - 1, 7, 3, 9, 7, 9, 4, 3, 2, 9, 5, 9, 6, 2, 6, 9, - 1, 3, 11, 2, 7, 8, 4, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 10, 6, 4, 7, 2, 4, 2, 0, 2, 7, 11, - 1, - 1, - 1, - 1, 0, 1, 9, 4, 7, 8, 2, 3, 11, 5, 10, 6, - 1, - 1, - 1, - 1, 9, 2, 1, 9, 11, 2, 9, 4, 11, 7, 11, 4, 5, 10, 6, - 1, 8, 4, 7, 3, 11, 5, 3, 5, 1, 5, 11, 6, - 1, - 1, - 1, - 1, 5, 1, 11, 5, 11, 6, 1, 0, 11, 7, 11, 4, 0, 4, 11, - 1, 0, 5, 9, 0, 6, 5, 0, 3, 6, 11, 6, 3, 8, 4, 7, - 1, 6, 5, 9, 6, 9, 11, 4, 7, 9, 7, 11, 9, - 1, - 1, - 1, - 1, 10, 4, 9, 6, 4, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 10, 6, 4, 9, 10, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 0, 1, 10, 6, 0, 6, 4, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 3, 1, 8, 1, 6, 8, 6, 4, 6, 1, 10, - 1, - 1, - 1, - 1, 1, 4, 9, 1, 2, 4, 2, 6, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 8, 1, 2, 9, 2, 4, 9, 2, 6, 4, - 1, - 1, - 1, - 1, 0, 2, 4, 4, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 3, 2, 8, 2, 4, 4, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 4, 9, 10, 6, 4, 11, 2, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 2, 2, 8, 11, 4, 9, 10, 4, 10, 6, - 1, - 1, - 1, - 1, 3, 11, 2, 0, 1, 6, 0, 6, 4, 6, 1, 10, - 1, - 1, - 1, - 1, 6, 4, 1, 6, 1, 10, 4, 8, 1, 2, 1, 11, 8, 11, 1, - 1, 9, 6, 4, 9, 3, 6, 9, 1, 3, 11, 6, 3, - 1, - 1, - 1, - 1, 8, 11, 1, 8, 1, 0, 11, 6, 1, 9, 1, 4, 6, 4, 1, - 1, 3, 11, 6, 3, 6, 0, 0, 6, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 4, 8, 11, 6, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 10, 6, 7, 8, 10, 8, 9, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 7, 3, 0, 10, 7, 0, 9, 10, 6, 7, 10, - 1, - 1, - 1, - 1, 10, 6, 7, 1, 10, 7, 1, 7, 8, 1, 8, 0, - 1, - 1, - 1, - 1, 10, 6, 7, 10, 7, 1, 1, 7, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 6, 1, 6, 8, 1, 8, 9, 8, 6, 7, - 1, - 1, - 1, - 1, 2, 6, 9, 2, 9, 1, 6, 7, 9, 0, 9, 3, 7, 3, 9, - 1, 7, 8, 0, 7, 0, 6, 6, 0, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 3, 2, 6, 7, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 3, 11, 10, 6, 8, 10, 8, 9, 8, 6, 7, - 1, - 1, - 1, - 1, 2, 0, 7, 2, 7, 11, 0, 9, 7, 6, 7, 10, 9, 10, 7, - 1, 1, 8, 0, 1, 7, 8, 1, 10, 7, 6, 7, 10, 2, 3, 11, - 1, 11, 2, 1, 11, 1, 7, 10, 6, 1, 6, 7, 1, - 1, - 1, - 1, - 1, 8, 9, 6, 8, 6, 7, 9, 1, 6, 11, 6, 3, 1, 3, 6, - 1, 0, 9, 1, 11, 6, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 8, 0, 7, 0, 6, 3, 11, 0, 11, 6, 0, - 1, - 1, - 1, - 1, 7, 11, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 8, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 9, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 1, 9, 8, 3, 1, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 1, 2, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 3, 0, 8, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 9, 0, 2, 10, 9, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 11, 7, 2, 10, 3, 10, 8, 3, 10, 9, 8, - 1, - 1, - 1, - 1, 7, 2, 3, 6, 2, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 7, 0, 8, 7, 6, 0, 6, 2, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 7, 6, 2, 3, 7, 0, 1, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 6, 2, 1, 8, 6, 1, 9, 8, 8, 7, 6, - 1, - 1, - 1, - 1, 10, 7, 6, 10, 1, 7, 1, 3, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 7, 6, 1, 7, 10, 1, 8, 7, 1, 0, 8, - 1, - 1, - 1, - 1, 0, 3, 7, 0, 7, 10, 0, 10, 9, 6, 10, 7, - 1, - 1, - 1, - 1, 7, 6, 10, 7, 10, 8, 8, 10, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 8, 4, 11, 8, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 6, 11, 3, 0, 6, 0, 4, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 6, 11, 8, 4, 6, 9, 0, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 4, 6, 9, 6, 3, 9, 3, 1, 11, 3, 6, - 1, - 1, - 1, - 1, 6, 8, 4, 6, 11, 8, 2, 10, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 3, 0, 11, 0, 6, 11, 0, 4, 6, - 1, - 1, - 1, - 1, 4, 11, 8, 4, 6, 11, 0, 2, 9, 2, 10, 9, - 1, - 1, - 1, - 1, 10, 9, 3, 10, 3, 2, 9, 4, 3, 11, 3, 6, 4, 6, 3, - 1, 8, 2, 3, 8, 4, 2, 4, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 4, 2, 4, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 9, 0, 2, 3, 4, 2, 4, 6, 4, 3, 8, - 1, - 1, - 1, - 1, 1, 9, 4, 1, 4, 2, 2, 4, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 1, 3, 8, 6, 1, 8, 4, 6, 6, 10, 1, - 1, - 1, - 1, - 1, 10, 1, 0, 10, 0, 6, 6, 0, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 6, 3, 4, 3, 8, 6, 10, 3, 0, 3, 9, 10, 9, 3, - 1, 10, 9, 4, 6, 10, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 5, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 4, 9, 5, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 0, 1, 5, 4, 0, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 7, 6, 8, 3, 4, 3, 5, 4, 3, 1, 5, - 1, - 1, - 1, - 1, 9, 5, 4, 10, 1, 2, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 6, 11, 7, 1, 2, 10, 0, 8, 3, 4, 9, 5, - 1, - 1, - 1, - 1, 7, 6, 11, 5, 4, 10, 4, 2, 10, 4, 0, 2, - 1, - 1, - 1, - 1, 3, 4, 8, 3, 5, 4, 3, 2, 5, 10, 5, 2, 11, 7, 6, - 1, 7, 2, 3, 7, 6, 2, 5, 4, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 5, 4, 0, 8, 6, 0, 6, 2, 6, 8, 7, - 1, - 1, - 1, - 1, 3, 6, 2, 3, 7, 6, 1, 5, 0, 5, 4, 0, - 1, - 1, - 1, - 1, 6, 2, 8, 6, 8, 7, 2, 1, 8, 4, 8, 5, 1, 5, 8, - 1, 9, 5, 4, 10, 1, 6, 1, 7, 6, 1, 3, 7, - 1, - 1, - 1, - 1, 1, 6, 10, 1, 7, 6, 1, 0, 7, 8, 7, 0, 9, 5, 4, - 1, 4, 0, 10, 4, 10, 5, 0, 3, 10, 6, 10, 7, 3, 7, 10, - 1, 7, 6, 10, 7, 10, 8, 5, 4, 10, 4, 8, 10, - 1, - 1, - 1, - 1, 6, 9, 5, 6, 11, 9, 11, 8, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 6, 11, 0, 6, 3, 0, 5, 6, 0, 9, 5, - 1, - 1, - 1, - 1, 0, 11, 8, 0, 5, 11, 0, 1, 5, 5, 6, 11, - 1, - 1, - 1, - 1, 6, 11, 3, 6, 3, 5, 5, 3, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 10, 9, 5, 11, 9, 11, 8, 11, 5, 6, - 1, - 1, - 1, - 1, 0, 11, 3, 0, 6, 11, 0, 9, 6, 5, 6, 9, 1, 2, 10, - 1, 11, 8, 5, 11, 5, 6, 8, 0, 5, 10, 5, 2, 0, 2, 5, - 1, 6, 11, 3, 6, 3, 5, 2, 10, 3, 10, 5, 3, - 1, - 1, - 1, - 1, 5, 8, 9, 5, 2, 8, 5, 6, 2, 3, 8, 2, - 1, - 1, - 1, - 1, 9, 5, 6, 9, 6, 0, 0, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 5, 8, 1, 8, 0, 5, 6, 8, 3, 8, 2, 6, 2, 8, - 1, 1, 5, 6, 2, 1, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 3, 6, 1, 6, 10, 3, 8, 6, 5, 6, 9, 8, 9, 6, - 1, 10, 1, 0, 10, 0, 6, 9, 5, 0, 5, 6, 0, - 1, - 1, - 1, - 1, 0, 3, 8, 5, 6, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 5, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 5, 10, 7, 5, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 5, 10, 11, 7, 5, 8, 3, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 11, 7, 5, 10, 11, 1, 9, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 10, 7, 5, 10, 11, 7, 9, 8, 1, 8, 3, 1, - 1, - 1, - 1, - 1, 11, 1, 2, 11, 7, 1, 7, 5, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 1, 2, 7, 1, 7, 5, 7, 2, 11, - 1, - 1, - 1, - 1, 9, 7, 5, 9, 2, 7, 9, 0, 2, 2, 11, 7, - 1, - 1, - 1, - 1, 7, 5, 2, 7, 2, 11, 5, 9, 2, 3, 2, 8, 9, 8, 2, - 1, 2, 5, 10, 2, 3, 5, 3, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 2, 0, 8, 5, 2, 8, 7, 5, 10, 2, 5, - 1, - 1, - 1, - 1, 9, 0, 1, 5, 10, 3, 5, 3, 7, 3, 10, 2, - 1, - 1, - 1, - 1, 9, 8, 2, 9, 2, 1, 8, 7, 2, 10, 2, 5, 7, 5, 2, - 1, 1, 3, 5, 3, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 7, 0, 7, 1, 1, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 0, 3, 9, 3, 5, 5, 3, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 8, 7, 5, 9, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 8, 4, 5, 10, 8, 10, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 5, 0, 4, 5, 11, 0, 5, 10, 11, 11, 3, 0, - 1, - 1, - 1, - 1, 0, 1, 9, 8, 4, 10, 8, 10, 11, 10, 4, 5, - 1, - 1, - 1, - 1, 10, 11, 4, 10, 4, 5, 11, 3, 4, 9, 4, 1, 3, 1, 4, - 1, 2, 5, 1, 2, 8, 5, 2, 11, 8, 4, 5, 8, - 1, - 1, - 1, - 1, 0, 4, 11, 0, 11, 3, 4, 5, 11, 2, 11, 1, 5, 1, 11, - 1, 0, 2, 5, 0, 5, 9, 2, 11, 5, 4, 5, 8, 11, 8, 5, - 1, 9, 4, 5, 2, 11, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 5, 10, 3, 5, 2, 3, 4, 5, 3, 8, 4, - 1, - 1, - 1, - 1, 5, 10, 2, 5, 2, 4, 4, 2, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 10, 2, 3, 5, 10, 3, 8, 5, 4, 5, 8, 0, 1, 9, - 1, 5, 10, 2, 5, 2, 4, 1, 9, 2, 9, 4, 2, - 1, - 1, - 1, - 1, 8, 4, 5, 8, 5, 3, 3, 5, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 4, 5, 1, 0, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 8, 4, 5, 8, 5, 3, 9, 0, 5, 0, 3, 5, - 1, - 1, - 1, - 1, 9, 4, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 11, 7, 4, 9, 11, 9, 10, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 8, 3, 4, 9, 7, 9, 11, 7, 9, 10, 11, - 1, - 1, - 1, - 1, 1, 10, 11, 1, 11, 4, 1, 4, 0, 7, 4, 11, - 1, - 1, - 1, - 1, 3, 1, 4, 3, 4, 8, 1, 10, 4, 7, 4, 11, 10, 11, 4, - 1, 4, 11, 7, 9, 11, 4, 9, 2, 11, 9, 1, 2, - 1, - 1, - 1, - 1, 9, 7, 4, 9, 11, 7, 9, 1, 11, 2, 11, 1, 0, 8, 3, - 1, 11, 7, 4, 11, 4, 2, 2, 4, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 11, 7, 4, 11, 4, 2, 8, 3, 4, 3, 2, 4, - 1, - 1, - 1, - 1, 2, 9, 10, 2, 7, 9, 2, 3, 7, 7, 4, 9, - 1, - 1, - 1, - 1, 9, 10, 7, 9, 7, 4, 10, 2, 7, 8, 7, 0, 2, 0, 7, - 1, 3, 7, 10, 3, 10, 2, 7, 4, 10, 1, 10, 0, 4, 0, 10, - 1, 1, 10, 2, 8, 7, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 1, 4, 1, 7, 7, 1, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 9, 1, 4, 1, 7, 0, 8, 1, 8, 7, 1, - 1, - 1, - 1, - 1, 4, 0, 3, 7, 4, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 4, 8, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 10, 8, 10, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 9, 3, 9, 11, 11, 9, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 1, 10, 0, 10, 8, 8, 10, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 1, 10, 11, 3, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 2, 11, 1, 11, 9, 9, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 0, 9, 3, 9, 11, 1, 2, 9, 2, 11, 9, - 1, - 1, - 1, - 1, 0, 2, 11, 8, 0, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 3, 2, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 3, 8, 2, 8, 10, 10, 8, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 9, 10, 2, 0, 9, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 2, 3, 8, 2, 8, 10, 0, 1, 8, 1, 10, 8, - 1, - 1, - 1, - 1, 1, 10, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 1, 3, 8, 9, 1, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 9, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, 0, 3, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1]);\n\n// Highest possibly-solid layer per XY column. Cutting only ever clears voxels,\n// so everything above it is known to be air and never has to be visited again.\n//\n// cutGrid codes match VX.cut: 254 = collision of the shank (above LCUTS) or the\n// holder (above L+DL), 255 = removed without its own color. Contacts are\n// confirmed exactly as in vxCut/vxConfirmContact of core/voxel-cutting.js.\nfunction applyCuts(d, grid, cutGrid){\n  var EPS = 1e-6, palette = d.palette||1;\n  var pending = [], active = false, contactTool = 0;\n  var min = d.min, max = d.max;\n  var nx = d.nx, ny = d.ny, nz = d.nz, nxy = nx*ny;\n  var dx = d.dx, dy = d.dy, dz = d.dz;\n  var subArr = d.subArr, tools = d.tools;\n  var colTop = new Int32Array(nxy).fill(nz-1);\n  var layerR2 = new Float64Array(nz), layerColor = new Uint8Array(nz), layerZone = new Uint8Array(nz);\n  var nSub = subArr.length;\n  for(var si=0;si<nSub;si++){\n    var sm = subArr[si];\n    var tnum = sm.toolNum||1;\n    if(!sm.cycleEvent && (sm.rapid || contactTool!==tnum)){ pending=[]; active=false; contactTool=tnum; }\n    if(sm.rapid || !sm.spindleOn || sm.isMseg || sm.cycleEvent) continue;\n    var toolCode = tnum<254 ? tnum : (tnum-1)%palette+1;\n    var touched = false;\n    var _ct = tools[tnum] || null;\n    var _isDrill = _ct && _ct.TYPE==='DRILL';\n    var _isMillT = _ct && (_ct.TYPE==='MILL' || !_ct.TYPE);\n    var _dlOv = sm.dlPgm||0;\n    var _drTab = _isMillT ? ((_ct&&_ct.DR)||0) : 0;\n    var toolR = _ct ? (_ct.R + _drTab) : 5;\n    var r2base = toolR*toolR;\n    var _isBall  = _ct && _ct.R2>0 && _ct.R2>=_ct.R;\n    var _isTorus = _ct && _ct.R2>0 && _ct.R2<_ct.R;\n    var _isCone  = _ct && _ct.T_ANGLE>0 && !(_ct.R2>0);\n    var _ballR2  = (_isBall||_isTorus) ? Math.max(0.01,_ct.R2+(_ct.DR2||0)) : 0;\n    var _tCore   = _isTorus ? (toolR-_ballR2) : 0;\n    var _coneTan = _isCone  ? Math.tan((_ct.T_ANGLE/2)*Math.PI/180) : 0;\n    var _lcuts   = _ct ? (_ct.LCUTS||99999) : 99999;\n    var _coneCap = (_lcuts||9999)*_coneTan;\n\n    // scan range\n    var scanR = toolR;\n    if(_isCone && !_isDrill) scanR=Math.max(toolR,_coneCap);\n    var _lcomp   = _ct && _ct.L>0 ? _ct.L+(_ct.DL||0) : 0;\n    var _holderR = 1.4*scanR;\n    var _lcutsAuto = _isBall && _lcuts<=_ct.R2;\n    var bodyR = scanR;\n    var segLen = sm.len || 0;\n    var steps = Math.max(2, Math.ceil(segLen/Math.min(dx,dy)*1.5));\n\n    for(var st=0;st<=steps;st++){\n      var t=st/steps;\n      var tx=sm.from.x+(sm.to.x-sm.from.x)*t;\n      var ty=sm.from.y+(sm.to.y-sm.from.y)*t;\n      var tz=sm.from.z+(sm.to.z-sm.from.z)*t + _dlOv;\n      if(tz>max.z) continue;\n      scanR = _lcomp>0 && tz+_lcomp<max.z ? _holderR : bodyR;\n\n      var ixMin=Math.max(0,Math.floor((tx-scanR-min.x)/dx)-1);\n      var ixMax=Math.min(nx-1,Math.ceil((tx+scanR-min.x)/dx)+1);\n      var iyMin=Math.max(0,Math.floor((ty-scanR-min.y)/dy)-1);\n      var iyMax=Math.min(ny-1,Math.ceil((ty+scanR-min.y)/dy)+1);\n      var izMin=Math.max(0,Math.floor((tz-min.z)/dz)-1);\n\n      // Tool radius and color per layer. The whole tool height counts: the\n      // shank above LCUTS and the holder above L+DL remove stock too.\n      for(var vz=izMin;vz<nz;vz++){\n        var pz=min.z+vz*dz;\n        if(pz<tz-dz*0.5){ layerR2[vz]=-1; continue; }\n        var _dzRef=pz-tz;\n        var effR2=r2base;\n        if(_isBall && _dzRef<_ballR2){\n          var _frac=_dzRef/_ballR2;\n          var _eR=_ballR2*Math.sqrt(Math.max(0,1-(1-_frac)*(1-_frac)));\n          effR2=_eR*_eR;\n        } else if(_isTorus && _dzRef<_ballR2){\n          var _eRt=_tCore+Math.sqrt(Math.max(0,_ballR2*_ballR2-(_ballR2-_dzRef)*(_ballR2-_dzRef)));\n          effR2=_eRt*_eRt;\n        } else if(_isCone){\n          var _eRc=_isDrill ? Math.min(toolR,_dzRef*_coneTan) : Math.min(_coneCap,toolR+_dzRef*_coneTan);\n          effR2=_eRc*_eRc;\n        }\n        var _zone = _lcomp>0 && _dzRef>_lcomp+EPS ? 2 : (_dzRef>_lcuts+EPS && !_lcutsAuto ? 1 : 0);\n        if(_zone===2) effR2=_holderR*_holderR;\n        layerR2[vz]=effR2;\n        layerZone[vz]=_zone;\n        layerColor[vz]=_zone ? (active?254:255) : (_dzRef<=_lcuts+EPS ? toolCode : 255);\n      }\n\n      for(var vy=iyMin;vy<=iyMax;vy++){\n        var ddy=min.y+vy*dy-ty, ddy2=ddy*ddy, row=vy*nx;\n        for(var vx=ixMin;vx<=ixMax;vx++){\n          var col=row+vx, top=colTop[col];\n          if(top<izMin) continue;\n          var ddx=min.x+vx*dx-tx, dist2=ddx*ddx+ddy2;\n          var hit=false;\n          for(var z=izMin, gi=izMin*nxy+col;z<=top;z++, gi+=nxy){\n            if(dist2<=layerR2[z] && grid[gi]){ \n              grid[gi]=0; cutGrid[gi]=layerColor[z]; hit=true;\n              if(layerZone[z]){ touched=true; if(!active) pending.push([gi,vx,vy,z]); }\n            }\n          }\n          if(hit){\n            while(top>=0 && !grid[top*nxy+col]) top--;\n            colTop[col]=top;\n          }\n        }\n      }\n\n      // Confirm a contact once the body is a quarter cell inside a removed voxel.\n      if(pending.length){\n        var keep=[], cell=Math.min(dx,dy), found=false, pi;\n        for(pi=0;pi<pending.length;pi++){\n          var p=pending[pi];\n          if(min.z+p[3]*dz<tz-dz*0.5 || !layerZone[p[3]]) continue;\n          var br=Math.sqrt(layerR2[p[3]]), bd=Math.hypot(min.x+p[1]*dx-tx, min.y+p[2]*dy-ty);\n          if(bd<=br-Math.min(0.25*cell,br/2)) found=true;\n          if(bd<=br+cell) keep.push(p);\n        }\n        if(found){\n          for(pi=0;pi<pending.length;pi++) cutGrid[pending[pi][0]]=254;\n          pending=[]; active=true;\n        } else pending=keep;\n      }\n    }\n    if(!touched) active=false;\n    if(si%50===0) self.postMessage({type:'progress', pct:10+Math.round(si/nSub*40)});\n  }\n}\n\n// Marching Cubes in two steps: find the surface cells, then emit triangles into\n// exactly sized typed arrays. No per-cell objects and no large JS arrays.\nfunction buildMesh(d, grid, cutGrid){\n  var min = d.min;\n  var nx = d.nx, ny = d.ny, nz = d.nz, nxy = nx*ny;\n  var dx = d.dx, dy = d.dy, dz = d.dz;\n  var iso = 0.5;\n  var e, ti;\n  var triCount = new Uint8Array(256);\n  for(var tc=0;tc<256;tc++){\n    for(ti=0;ti<15;ti+=3){ if(MC_TRI_TABLE[tc*16+ti]<0) break; triCount[tc]++; }\n  }\n  var cells = new Uint32Array(1<<18), cases = new Uint8Array(1<<18), nCells = 0, nTri = 0;\n  for(var sz=0;sz<nz-1;sz++){\n    for(var sy=0;sy<ny-1;sy++){\n      var o = sz*nxy+sy*nx;\n      // Bits of the shared face carry over from one cell to the next along X.\n      var left = grid[o]|(grid[o+nx]<<3)|(grid[o+nxy]<<4)|(grid[o+nxy+nx]<<7);\n      for(var sx=0;sx<nx-1;sx++,o++){\n        var right = (grid[o+1]<<1)|(grid[o+1+nx]<<2)|(grid[o+1+nxy]<<5)|(grid[o+1+nxy+nx]<<6);\n        var ci = left|right;\n        left = ((right&0x22)>>1)|((right&0x44)<<1);\n        if(ci===0||ci===255) continue;\n        if(nCells===cells.length){\n          var moreCells = new Uint32Array(nCells*2); moreCells.set(cells); cells = moreCells;\n          var moreCases = new Uint8Array(nCells*2); moreCases.set(cases); cases = moreCases;\n        }\n        cells[nCells]=o; cases[nCells++]=ci;\n        nTri += triCount[ci];\n      }\n    }\n    if(sz%50===0) self.postMessage({type:'progress', pct:50+Math.round(sz/(nz-1)*30)});\n  }\n\n  var verts = new Float32Array(nTri*9), norms = new Float32Array(nTri*9), colors = new Int32Array(nTri);\n  var edgeA = new Uint8Array([0,1,2,3,4,5,6,7,0,1,2,3]), edgeB = new Uint8Array([1,2,3,0,5,6,7,4,4,5,6,7]);\n  var cornerX = new Float64Array(8), cornerY = new Float64Array(8), cornerZ = new Float64Array(8);\n  var epX = new Float64Array(12), epY = new Float64Array(12), epZ = new Float64Array(12);\n  var v = 0, tri = 0;\n  for(var n=0;n<nCells;n++){\n    var cell=cells[n], ci2=cases[n];\n    var miz=Math.floor(cell/nxy), rest=cell-miz*nxy, miy=Math.floor(rest/nx), mix=rest-miy*nx;\n    var x0=min.x+mix*dx,y0=min.y+miy*dy,z0=min.z+miz*dz;\n    var x1=x0+dx,y1=y0+dy,z1=z0+dz;\n    cornerX[0]=x0;cornerX[1]=x1;cornerX[2]=x1;cornerX[3]=x0;cornerX[4]=x0;cornerX[5]=x1;cornerX[6]=x1;cornerX[7]=x0;\n    cornerY[0]=y0;cornerY[1]=y0;cornerY[2]=y1;cornerY[3]=y1;cornerY[4]=y0;cornerY[5]=y0;cornerY[6]=y1;cornerY[7]=y1;\n    cornerZ[0]=z0;cornerZ[1]=z0;cornerZ[2]=z0;cornerZ[3]=z0;cornerZ[4]=z1;cornerZ[5]=z1;cornerZ[6]=z1;cornerZ[7]=z1;\n    var et=MC_EDGE_TABLE[ci2];\n    for(e=0;e<12;e++){\n      if(et&(1<<e)){\n        // A crossed edge joins a 0 and a 1 corner, so the crossing is at iso.\n        var ea=edgeA[e], eb=edgeB[e];\n        epX[e]=cornerX[ea]+iso*(cornerX[eb]-cornerX[ea]);\n        epY[e]=cornerY[ea]+iso*(cornerY[eb]-cornerY[ea]);\n        epZ[e]=cornerZ[ea]+iso*(cornerZ[eb]-cornerZ[ea]);\n      }\n    }\n    // Color of the cell as in vxBuildGeometryRange of core/voxel-cutting.js:\n    // collision 254, then the tool of the nearest voxel or of a removed corner, then 255.\n    var cellTool=0, cc=0;\n    for(e=0;e<8&&cellTool!==254;e++){\n      cc=cutGrid[cell+(e&1)+(e&2?nx:0)+(e&4?nxy:0)];\n      if(cc===254||!cellTool||(cellTool===255&&cc)) cellTool=cc;\n    }\n    var triBase=ci2*16, tEnd=triBase+triCount[ci2]*3;\n    for(ti=triBase;ti<tEnd;ti+=3){\n      var a=MC_TRI_TABLE[ti], b=MC_TRI_TABLE[ti+1], c=MC_TRI_TABLE[ti+2];\n      var pax=epX[a],pay=epY[a],paz=epZ[a],pbx=epX[b],pby=epY[b],pbz=epZ[b],pcx=epX[c],pcy=epY[c],pcz=epZ[c];\n      var ax=pbx-pax,ay=pby-pay,az=pbz-paz;\n      var bx=pcx-pax,by=pcy-pay,bz=pcz-paz;\n      var nnx=ay*bz-az*by,nny=az*bx-ax*bz,nnz=ax*by-ay*bx;\n      var nl=Math.sqrt(nnx*nnx+nny*nny+nnz*nnz)||1;\n      nnx/=nl;nny/=nl;nnz/=nl;\n      verts[v]=pax;verts[v+1]=pay;verts[v+2]=paz;\n      verts[v+3]=pbx;verts[v+4]=pby;verts[v+5]=pbz;\n      verts[v+6]=pcx;verts[v+7]=pcy;verts[v+8]=pcz;\n      norms[v]=nnx;norms[v+1]=nny;norms[v+2]=nnz;\n      norms[v+3]=nnx;norms[v+4]=nny;norms[v+5]=nnz;\n      norms[v+6]=nnx;norms[v+7]=nny;norms[v+8]=nnz;\n      v+=9;\n      var triTool=cellTool;\n      if(cellTool&&cellTool<254){\n        var cutX=Math.round(((pax+pbx+pcx)/3-min.x)/dx), cutY=Math.round(((pay+pby+pcy)/3-min.y)/dy), cutZ=Math.round(((paz+pbz+pcz)/3-min.z)/dz);\n        cc=cutX>=0&&cutX<nx&&cutY>=0&&cutY<ny&&cutZ>=0&&cutZ<nz ? cutGrid[cutZ*nxy+cutY*nx+cutX] : 0;\n        if(cc&&cc<254) triTool=cc;\n      }\n      colors[tri++]=triTool;\n    }\n    if(n%100000===0) self.postMessage({type:'progress', pct:80+Math.round(n/nCells*20)});\n  }\n  return {verts:verts, norms:norms, colors:colors};\n}\n\nself.onmessage = function(e){\n  var d = e.data;\n\n  if(d.type === 'refine'){\n    var min = d.min;\n    var nx = d.nx, ny = d.ny, nz = d.nz, nxy = nx*ny;\n    var dx = d.dx, dy = d.dy, dz = d.dz;\n    var blkCyl = d.blkCyl || null;\n\n    // ── Phase 1: init grid ──────────────────────────────────────────────\n    var grid    = new Uint8Array(nxy*nz);\n    var cutGrid = new Uint8Array(nxy*nz);\n\n    // One solid/air layer: every inner layer has the same XY shape.\n    var layer = new Uint8Array(nxy);\n    for(var iy=1;iy<ny-1;iy++) for(var ix=1;ix<nx-1;ix++){\n      var inShape=true;\n      if(blkCyl){\n        var rddx=min.x+ix*dx-blkCyl.cx, rddy=min.y+iy*dy-blkCyl.cy;\n        inShape=(rddx*rddx+rddy*rddy)<=(blkCyl.r-dx)*(blkCyl.r-dx);\n      }\n      layer[iy*nx+ix]=inShape?1:0;\n    }\n    for(var iz=1;iz<nz-1;iz++) grid.set(layer, iz*nxy);\n    self.postMessage({type:'progress', pct:10});\n\n    // ── Phase 2: apply cuts ─────────────────────────────────────────────\n    applyCuts(d, grid, cutGrid);\n    self.postMessage({type:'progress', pct:50});\n\n    // ── Phase 3: Marching Cubes ─────────────────────────────────────────\n    var mesh = buildMesh(d, grid, cutGrid);\n\n    self.postMessage({\n      type: 'done',\n      verts:  mesh.verts.buffer,\n      norms:  mesh.norms.buffer,\n      colors: mesh.colors.buffer\n    }, [mesh.verts.buffer, mesh.norms.buffer, mesh.colors.buffer]);\n  }\n};\n";

var _refineWorker = null;













// ===== renderer2d.js =====
// TNC Sim — 2D XY Toolpath View

// ---------- 2D XY view ----------


// ===== app.js =====
// TNC Sim — App: simulation state, UI handlers, boot

// ---------- animation state ----------
var prog = null;
var sub = [];
var subIndex = 0;
var activeSrcLine = -1;
var subProgress = 0;
var leftoverApplied = false;
var mode = 'idle';            // idle | running | stepping | paused | done
var stepTargetBlock = -1;
var dirty = true;
var clock = THREE_OK ? new THREE.Clock() : null;
var toolPos = {x:0,y:0,z:0};





var pendingToolGroup = null;
var pendingToolNum = 0; // tool number waiting in magazine









var pathsVisible = true;
var stockVisible = true;

function updateStockToggle(){
  var btn=document.getElementById('stockToggle');
  if(!btn) return;
  var hasStock=!!(prog&&prog.hasStock!==false);
  btn.disabled=!hasStock;
  btn.textContent=stockVisible?_simTr('blkform.off','BLKFORM OFF'):_simTr('blkform.on','BLKFORM ON');
  btn.setAttribute('aria-pressed',stockVisible?'false':'true');
  btn.title=hasStock
    ? (stockVisible?_simTr('blkform.title','Hide workpiece and show only the toolpath'):_simTr('blkform.showTitle','Show the current machined workpiece'))
    : _simTr('blkform.none','No BLK FORM workpiece in this program');
}

function applyStockVisibility(){
  var hasStock=!!(prog&&prog.hasStock!==false);
  var show=hasStock&&stockVisible;
  if(VX&&VX.mesh) VX.mesh.visible=show;
  if(blockMesh) blockMesh.visible=show&&!(VX&&VX.mesh);
  if(blockEdges) blockEdges.visible=show&&(!VX||!VX.hasCut);
  if(!show&&measureMode) toggleMeasure();
  var measureBtn=document.getElementById('measureBtn');
  if(measureBtn) measureBtn.disabled=!show;
  if(!show&&typeof SECTION!=='undefined'&&SECTION&&SECTION.on&&typeof toggleSection==='function') toggleSection();
  var sectionBtn=document.getElementById('sectionBtn');
  if(sectionBtn) sectionBtn.disabled=!show;
  updateStockToggle();
  if(typeof curView!=='undefined'&&curView==='2d') draw2dFull(true);
}

function toggleStockVisibility(){
  ensurePrepared();
  if(!prog||prog.hasStock===false){ updateStockToggle(); return; }
  stockVisible=!stockVisible;
  applyStockVisibility();
  // Make a tap visibly take effect immediately even while the idle renderer is
  // throttled; the animation loop continues to enforce the same state later.
  if(THREE_OK&&renderer&&scene&&camera) render3dFrame();
}












// ---------- UI handlers ----------





// ---------- view switch ----------
var curView='3d';


// ---------- panel resize ----------
(function(){
  var handle = document.getElementById('panelResize');
  var panel  = handle && handle.closest('.editor-panel');
  if(!handle || !panel) return;
  var startX, startW;
  handle.addEventListener('mousedown', function(e){
    startX = e.clientX;
    startW = panel.getBoundingClientRect().width;
    handle.classList.add('dragging');
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    e.preventDefault();
  });
  function onMove(e){
    var w = Math.min(700, Math.max(260, startW + (e.clientX - startX)));
    panel.style.width = w + 'px';
  }
  function onUp(){
    handle.classList.remove('dragging');
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  }
})();

// ---------- measure ----------
var measureMode = false;
var measureSubMode = 'point'; // 'point' | 'dist' | 'circle'
var measureItems = [];   // {type:'point'|'dist'|'circle', data, markers:[]}
var measurePending = null; // unfinished distance or circle clicks
var measureMouseDown = null;
var measureRaycaster = null;













// ---------- boot ----------
if(typeof initProgramAutosave === 'function') initProgramAutosave();
updateLineNums();
runValidation();
buildKeypad();
renderIdlePanel();
// A share link (#p=...) is offered only after the autosaved draft is back,
// so the user's own program stays the Undo step behind the shared one.
if(typeof initShareLink === 'function') initShareLink();

// Keep the tool readout below the canvas buttons when they wrap (narrow screens).
(function(){
  var row = document.getElementById('canvasTopButtons');
  var info = document.getElementById('simInfoPanel');
  if(!row || !info || typeof ResizeObserver === 'undefined') return;
  new ResizeObserver(function(){
    if(row.offsetHeight) info.style.top = Math.max(44, row.offsetTop + row.offsetHeight + 6) + 'px';
  }).observe(row);
})();

updateViewHint();
if(THREE_OK) init3D();
// A loaded THREE library does not imply a usable WebGL renderer. All legacy
// render guards must reflect actual availability before preparation/playback.
THREE_OK=!!(THREE_OK && renderer && controls);
if(THREE_OK){
  initMeasureRaycaster();
  prepare();
  loop();
} else {
  // fallback: 2D only
  document.getElementById('tab3d').style.display='none';
  switchView('2d');
  prepare();
  draw2dFull(false);
  updateStatus('3D unavailable — using XY view', false);
  // loop() (which calls advance() to actually progress the simulation) is gated
  // behind THREE_OK/renderer and is never started in this branch — without this,
  // Run/Step would set mode='running'/'stepping' and just sit there forever.
  // Drive playback independently here, redrawing the 2D canvas each frame.
  (function loop2d(){
    requestAnimationFrame(loop2d);
    var now = performance.now();
    var dt = Math.min((now - (loop2d._last || now)) / 1000, 0.25); // same bound as loop()
    loop2d._last = now;
    if(mode==='running' || mode==='stepping'){
      advance(dt);
      if(curView==='2d') draw2dFull(true);
    }
  })();
}

/* ===MAIN_END=== */




/* ══════════════════════════════════════════════════════════════════
   LEARN MODE — interactive beginner lessons
   Slides teach one concept, then 3 tasks are solved in the REAL editor
   and verified by running the actual parser over the student's code.
   ══════════════════════════════════════════════════════════════════ */

/* Parametric SVG: isometric blank with labeled MIN/MAX corners */

/* Syntax-highlight a multi-line snippet using the editor's own highlighter */

/* Top-view toolpath drawn by the REAL parser — diagrams that can't lie.
   dashed grey = FMAX, orange = cutting (below surface), green = feed above. */

/* Cross-section: a 90° countersink breaking an edge. The workpiece edge is cut
   by the SIDE (cutting face) of the cone, not the tip. DL-2 drops the tip below
   the surface, DR+2 shifts the tool path off the edge; both are equal (2 mm). */
/* Side view: a tap / threaded hole — shows PITCH (one turn = one pitch deeper)
   and the spindle rotation direction locked to the downfeed. */

/* Side view: mill with L (length) and R (radius) dimensions */

/* Side view: safe approach — rapid high, rapid to clearance, feed below surface */

/* Top view: RL / RR — tool circle left/right of motion direction */

/* Two corners side by side: RND radius arc vs CHF chamfer */

/* Dimensioned exam drawing: top view of the cover plate */

/* Dimensioned engineering drawing of the parametric-depth contour part (lesson 15):
   a 90x90 profile (X5..X95) with an R15 rounded corner top-left and a 15x45 chamfer
   bottom-right, inside a 100x100 blank with 5 mm of stock (top Z+5, floor Z0). */

/* Polar diagram: pole CC, radius PR, angle PA — with concrete values */

/* Bolt circle diagram: three holes at the same PR, angles stepped 120\u00b0 */

/* Section view: counterbore for a screw head in a pre-drilled hole */

/* Arc by centre: CC + C with concrete values (like the polar diagrams) */

/* Arc by radius: CR with concrete values — no centre needed */

/* Side view: cycle 200 depths with Q labels */

/* ── Lesson content ─────────────────────────────────────────── */

/* ── Check engine (pure: code string + task -> results) ─────── */

/* ── State + persistence ────────────────────────────────────── */
var LEARN = { open:false, lesson:-1, slide:0, task:-1, savedCode:null, lastResults:null };

/* ── Mobile bottom-tab controller (no-op on desktop) ──
   Establish the default before processing a Learn deep link. On mobile,
   openLearn() can then make "learn" the final tab state instead of having it
   overwritten by a later default-to-editor assignment. */
document.body.setAttribute('data-mtab','editor');

// Static Learn guide pages link back to the matching interactive lesson.
// This must run after LEARN is initialized, because openLearn() writes to it.
(function openRequestedLearnLesson(){
  var requested = null;
  try {
    requested = new URLSearchParams(window.location.search).get('learn');
  } catch(e) {
    return;
  }
  if(!requested || typeof LESSONS === 'undefined') return;
  for(var i=0; i<LESSONS.length; i++){
    if(String(LESSONS[i].id) === requested){
      openLearn();
      learnOpenLesson(i);
      return;
    }
  }
})();

/* ── UI: docked Learn panel (list / slides / task in one column) ── */

/* 3D blank visibility in Learn mode: no BLK FORM written yet -> no blank shown.
   The moment both BLK FORM lines parse, rebuild + reveal the block so the
   student SEES their blank appear. Outside Learn mode: always visible. */
var _learnBlankShown = null; // tri-state so we only rebuild on transitions

// Never register the service worker inside the Capacitor Android app: the app
// ships its own bundled files, and a SW-cached old index.html would keep being
// served after an app update (masking it). Web/PWA only.
if('serviceWorker' in navigator && !window.Capacitor){
  window.addEventListener('load', function(){
    navigator.serviceWorker.register('/service-worker.js').then(function(reg){
      reg.addEventListener('updatefound', function(){
        var newWorker = reg.installing;
        if(!newWorker) return;
        newWorker.addEventListener('statechange', function(){
          if(newWorker.state === 'installed' && navigator.serviceWorker.controller){
            // A new version is cached and will take over on the next launch.
            console.log('TNC Sim: update ready, will be used next launch.');
          }
        });
      });
    }).catch(function(err){ console.warn('Service worker registration failed:', err); });
  });
}
