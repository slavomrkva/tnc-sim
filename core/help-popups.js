// help-popups -- web reference; the added Quality, CT and APPR/DEP entries in
// openHelp (audit 2026-11-26) are not yet ported to Android.

// German text of an interface string (web/i18n.js); English without it.
function _helpT(s){ return typeof uiText==='function' ? uiText(s) : s; }

function toggleKpHelp(){
  // Mobile: open full reference modal directly
  if(window.matchMedia('(pointer:coarse)').matches){
    openHelp();
    return;
  }
  // Desktop: toggle hover popup mode
  kpHelpMode = !kpHelpMode;
  var btn = document.getElementById('kpHelpBtn');
  if(btn){
    btn.style.background = kpHelpMode ? 'var(--accent)' : 'rgba(var(--accent-rgb),.14)';
    btn.style.color = kpHelpMode ? '#fff' : 'var(--accent)';
    btn.style.borderColor = kpHelpMode ? 'var(--accent)' : 'rgba(var(--accent-rgb),.4)';
    btn.textContent = (kpHelpMode ? '✕ ' : '? ') + _helpT('Help');
  }
  document.body.style.cursor = kpHelpMode ? 'help' : '';
  if(!kpHelpMode) hideHelpPopup();
}

function hideHelpPopup(){
  if(_helpPopup){ _helpPopup.remove(); _helpPopup = null; }
}

function openHelp(){
  exitFieldMode();
  closeCtxPanel();
  var b=document.getElementById('helpBody');
  var h='<p style="font-size:12px;color:var(--text3);margin-bottom:16px;line-height:1.6">'+_helpT('Quick reference for TNC Sim. On desktop choose <b style="color:var(--text2);">Help → Hover help</b> and move the pointer over any button.')+'</p>';
  var groups=[
    {label:'Simulation controls',keys:['run','step','stop','reset','speed','path','measure','section']},
    {label:'Views',keys:['view-3d','view-2d','view-tools','view-presets']},
    {label:'Quality',keys:['q-low','q-med','q-high']},
    {label:'Editor',keys:['editor','line-nums','export','share','bug-report']},
    {label:'Motion commands',keys:['L','C','CC','CR','CT','RND','CHF','LP','CP','P','I']},
    {label:'Approach and departure',keys:['APPR/DEP','APPR LT','APPR LN','APPR CT','APPR LCT','DEP LT','DEP LN','DEP CT','DEP LCT']},
    {label:'Program structure',keys:['BLK FORM','TOOL CALL','TOOL DEF','CYCL DEF','CYCL CALL','CYCL DEF 7','CYCL DEF 8','CYCL DEF 10','CYCL DEF 14','CYCL DEF 20','CYCL DEF 21','CYCL DEF 22','CYCL DEF 23','CYCL DEF 24','CYCL DEF 270','CYCL DEF 25','CYCL DEF 247','CYCL DEF 203','CYCL DEF 205','CYCL DEF 240','CYCL DEF 206','CYCL DEF 207','CYCL DEF 251','CYCL DEF 252','CYCL DEF 253','CYCL DEF 256','CYCL DEF 257','CYCL DEF 233','CYCL DEF 232','CYCL DEF 220','CYCL DEF 221','LBL','CALL LBL','FN 9','M','M0','M3','M4','M5','M7','M8','M9','M30']},
    {label:'Q parameters',keys:['Q','Q200','Q201','Q202','Q203','Q204','Q206','Q208','Q239','Q256','Q257']},
  ];
  groups.forEach(function(g){
    h+='<div style="margin:0 0 4px;padding:8px 0 4px;border-bottom:1px solid var(--border);font-family:var(--mono);font-size:9px;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;">'+_helpT(g.label)+'</div>';
    g.keys.forEach(function(k){
      var e=HELP_MAP[k]; if(!e) return;
      h+='<div class="help-cmd"><code>'+e.title+'</code><p>'+e.desc+'</p>'+(e.ex?'<div class="ex">'+_helpT('e.g.')+' <code>'+e.ex.replace(/\n/g,'<br>')+'</code></div>':'')+'</div>';
    });
  });
  b.innerHTML=h;
  document.getElementById('helpOverlay').classList.add('open');
}

function closeHelp(){ document.getElementById('helpOverlay').classList.remove('open'); }
