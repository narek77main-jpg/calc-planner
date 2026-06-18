/* ============================================================
   app.js — state, persistence, views, settings
   Single-user. All state in localStorage. No backend.
   ============================================================ */
'use strict';

/* ---------- Storage keys & state ---------- */
const LS_SETTINGS = 'calcPlanner.settings.v1';
const LS_WEEKS    = 'calcPlanner.weeks.v1';
const DEFAULT_SETTINGS = { firstMonday: '2026-06-22' };

let settings = loadJSON(LS_SETTINGS, DEFAULT_SETTINGS);
let weekData = loadJSON(LS_WEEKS, {});   // { [weekNum]: { [blockId]: {status,notes,label} } }
let currentView = 'pacing';
let activeWeek  = 1;

function loadJSON(key, fallback){
  try{
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : structuredCloneSafe(fallback);
  }catch(e){ return structuredCloneSafe(fallback); }
}
function structuredCloneSafe(o){ return JSON.parse(JSON.stringify(o)); }
function saveSettings(){ localStorage.setItem(LS_SETTINGS, JSON.stringify(settings)); }
function saveWeeks(){ localStorage.setItem(LS_WEEKS, JSON.stringify(weekData)); }

/* ---------- Date helpers (timezone-safe, local) ---------- */
function parseDate(str){
  const [y,m,d] = str.split('-').map(Number);
  return new Date(y, m-1, d);
}
function addDays(date, n){
  const d = new Date(date.getTime());
  d.setDate(d.getDate()+n);
  return d;
}
function fmt(date){
  return date.toLocaleDateString(undefined,{month:'short',day:'numeric'});
}
function fmtLong(date){
  return date.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
}
function weekStart(n){ return addDays(parseDate(settings.firstMonday), (n-1)*7); }
function weekEnd(n){ return addDays(weekStart(n), 6); }

/* current week from today's date, or null if out of term */
function detectCurrentWeek(){
  const today = new Date();
  today.setHours(0,0,0,0);
  for(let n=1;n<=W;n++){
    const s = weekStart(n), e = addDays(weekEnd(n), 1); // exclusive end
    if(today >= s && today < e) return n;
  }
  return null;
}

/* ---------- Block template for a given week/day ---------- */
function dayBlocks(weekNum, dayIdx){
  const pace = PACING[weekNum-1];
  const isSun = dayIdx === 6;
  const out = [];
  if(isSun){
    out.push({id:`d${dayIdx}-church`, name:'Church', time:'9:00–12:00 PM', min:180, kind:'locked', actionable:false});
  }
  out.push({id:`d${dayIdx}-morning`, name:'Morning Routine', time:isSun?'12:00–12:45 PM':'9:00–9:45 AM', min:BUFFERS.morning, kind:'action', actionable:true});
  out.push({id:`d${dayIdx}-calc`, name:`Calc AB — ${pace.units}`, time:pace.title, min:pace.dailyMin, kind:'calc', actionable:true});
  const gym = GYM_DEFAULT[dayIdx];
  out.push({id:`d${dayIdx}-gym`, name:'Gym (PPL)', time:'', min:gym==='OFF'?0:75, kind:'gym', label:gym, actionable:gym!=='OFF'});
  out.push({id:`d${dayIdx}-meals`,     name:'Meals + Kitchen', time:'', min:BUFFERS.meals,     kind:'buffer', actionable:false});
  out.push({id:`d${dayIdx}-free`,      name:'Free Buffer',     time:'never schedule over', min:BUFFERS.free, kind:'buffer', actionable:false});
  out.push({id:`d${dayIdx}-winddown`,  name:'Wind-down',       time:'', min:BUFFERS.winddown,  kind:'buffer', actionable:false});
  out.push({id:`d${dayIdx}-transport`, name:'Transport / Misc',time:'', min:BUFFERS.transport, kind:'buffer', actionable:false});
  return out;
}

/* read/write a single block override */
function getOverride(weekNum, blockId){
  return (weekData[weekNum] && weekData[weekNum][blockId]) || {};
}
function setOverride(weekNum, blockId, patch){
  if(!weekData[weekNum]) weekData[weekNum] = {};
  weekData[weekNum][blockId] = Object.assign({}, weekData[weekNum][blockId], patch);
  saveWeeks();
}

/* resolve a day's blocks with overrides applied */
function resolvedDay(weekNum, dayIdx){
  return dayBlocks(weekNum, dayIdx).map(b=>{
    const ov = getOverride(weekNum, b.id);
    const label = (b.kind==='gym' && ov.label) ? ov.label : b.label;
    const actionable = b.kind==='gym' ? (label!=='OFF') : b.actionable;
    return Object.assign({}, b, {
      status: ov.status || 'Not Started',
      notes:  ov.notes  || '',
      label, actionable,
      min: (b.kind==='gym') ? (label==='OFF'?0:75) : b.min,
    });
  });
}

/* week-level stats */
function weekStats(weekNum){
  let actionable=0, done=0;
  for(let d=0; d<7; d++){
    resolvedDay(weekNum, d).forEach(b=>{
      if(b.actionable){ actionable++; if(b.status==='Done') done++; }
    });
  }
  const pct = actionable ? Math.round(done/actionable*100) : 0;
  return {actionable, done, pct};
}
/* gym sessions completed in a week (Done, non-OFF) */
function gymDone(weekNum){
  let n=0;
  for(let d=0; d<7; d++){
    resolvedDay(weekNum, d).forEach(b=>{
      if(b.kind==='gym' && b.label!=='OFF' && b.status==='Done') n++;
    });
  }
  return n;
}
/* a week counts as a completed Calc unit when all its Calc blocks are Done */
function calcWeekDone(weekNum){
  let all=true, any=false;
  for(let d=0; d<7; d++){
    resolvedDay(weekNum, d).forEach(b=>{
      if(b.kind==='calc'){ any=true; if(b.status!=='Done') all=false; }
    });
  }
  return any && all;
}

/* ---------- View: Calc Pacing ---------- */
function renderPacing(){
  const el = document.getElementById('view-pacing');
  let cards = PACING.map(p=>{
    const s = weekStart(p.week), e = weekEnd(p.week);
    return `
      <div class="pace-card ${p.heavy?'heavy':''}">
        ${p.heavy?'<span class="heavy-tag">HEAVY</span>':''}
        <div class="wk">Week ${p.week}</div>
        <span class="unit">${p.units}</span>
        <h3>${p.title}</h3>
        <div class="dates">${fmt(s)} – ${fmt(e)}</div>
        <div class="topics"><b>Key topics:</b> ${p.topics}</div>
        <div class="meta">Daily block: <span class="block-min">${p.dailyMin} min</span></div>
        <div class="meta">${p.notes}</div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <h1 class="view-title">Calc AB Pacing</h1>
    <p class="view-sub">8 College Board units across ${W} weeks · dark-green cards = heavy units (2, 5, 6). Read-only reference.</p>
    <div class="card-grid">${cards}</div>
    <div class="callout">
      ⚠ <b>Spill flag:</b> If you're behind by <b>Week ${SPILL_WEEK}</b> (${fmt(weekStart(SPILL_WEEK))}),
      Units 6–8 (Integration &amp; Applications of Integration) will carry into the school year —
      prioritize review and timed FRQs to catch up.
    </div>`;
}

/* ---------- View: Weekly Planner ---------- */
function statusClass(st){
  return {'Done':'s-done','In Progress':'s-progress','Behind':'s-behind','Skipped':'s-skipped'}[st]||'';
}
function renderPlanner(){
  const el = document.getElementById('view-planner');
  const pace = PACING[activeWeek-1];
  const s = weekStart(activeWeek), e = weekEnd(activeWeek);
  const stats = weekStats(activeWeek);

  let weekOptions = '';
  for(let n=1;n<=W;n++){
    weekOptions += `<option value="${n}" ${n===activeWeek?'selected':''}>Week ${n} — ${PACING[n-1].units}</option>`;
  }

  let dayCards = DAYS.map((dname, di)=>{
    const blocks = resolvedDay(activeWeek, di);
    const date = addDays(s, di);
    const sched = blocks.filter(b=>b.kind!=='buffer' && b.kind!=='locked').reduce((a,b)=>a+b.min,0);
    const limit = di===6 ? NET_SUNDAY : NET_WEEKDAY;
    const over = sched > limit;

    let rows = blocks.map(b=>{
      if(b.kind==='locked' || b.kind==='buffer'){
        return `
          <div class="block locked">
            <div><div class="bname">${b.name}</div>${b.time?`<div class="btime">${b.time}</div>`:''}</div>
            <div class="bmin">${b.min?b.min+'m':''}</div>
            <div class="controls"><span class="lock-tag">🔒 locked</span></div>
          </div>`;
      }
      // actionable block
      const statusSel = STATUSES.map(st=>`<option ${st===b.status?'selected':''}>${st}</option>`).join('');
      let gymSel = '';
      if(b.kind==='gym'){
        gymSel = `<select class="gym-sel" data-block="${b.id}" data-field="label">
          ${['Push','Pull','Legs','OFF'].map(g=>`<option ${g===b.label?'selected':''}>${g}</option>`).join('')}
        </select>`;
      }
      return `
        <div class="block ${statusClass(b.status)}">
          <div><div class="bname">${b.name}</div>${b.time?`<div class="btime">${b.time}</div>`:''}</div>
          <div class="bmin">${b.min?b.min+'m':'—'}</div>
          <div class="controls">
            ${gymSel}
            <select data-block="${b.id}" data-field="status">${statusSel}</select>
            <input type="text" placeholder="Notes…" value="${escapeAttr(b.notes)}" data-block="${b.id}" data-field="notes" />
          </div>
        </div>`;
    }).join('');

    return `
      <div class="day-card">
        <div class="day-head">
          <span>${dname}<span class="dnum"> · ${fmt(date)}</span></span>
          <span class="day-min ${over?'over':''}" title="Scheduled work vs ${limit}m net">${sched}m / ${limit}m</span>
        </div>
        <div class="blocks">${rows}</div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <h1 class="view-title">Weekly Planner</h1>
    <p class="view-sub">Week ${activeWeek} of ${W} · ${pace.units} — ${pace.title}</p>
    <div class="week-bar">
      <button class="btn-nav" id="prevWeek" ${activeWeek===1?'disabled':''}>‹</button>
      <select id="weekSelect">${weekOptions}</select>
      <button class="btn-nav" id="nextWeek" ${activeWeek===W?'disabled':''}>›</button>
      <span class="range">${fmtLong(s)} → ${fmtLong(e)}</span>
      <span class="spacer"></span>
      <span class="pill">Completion ${stats.pct}% (${stats.done}/${stats.actionable})</span>
    </div>
    <div class="days-grid">${dayCards}</div>`;

  // wire controls
  document.getElementById('prevWeek').onclick = ()=>{ if(activeWeek>1){activeWeek--; renderPlanner();} };
  document.getElementById('nextWeek').onclick = ()=>{ if(activeWeek<W){activeWeek++; renderPlanner();} };
  document.getElementById('weekSelect').onchange = (ev)=>{ activeWeek = +ev.target.value; renderPlanner(); };

  el.querySelectorAll('select[data-field], input[data-field]').forEach(node=>{
    const evt = node.tagName==='INPUT' ? 'input' : 'change';
    node.addEventListener(evt, (ev)=>{
      const id = ev.target.getAttribute('data-block');
      const field = ev.target.getAttribute('data-field');
      setOverride(activeWeek, id, {[field]: ev.target.value});
      // status, label affect completion/min → re-render; notes need not (keep focus)
      if(field !== 'notes') renderPlanner();
    });
  });
}

/* ---------- View: Dashboard ---------- */
function renderDashboard(){
  const el = document.getElementById('view-dashboard');
  const cur = detectCurrentWeek();

  let unitsDone = 0;
  for(let n=1;n<=W;n++) if(calcWeekDone(n)) unitsDone++;

  const curPct = cur ? weekStats(cur).pct : 0;
  const curGym = cur ? gymDone(cur) : 0;
  const curLabel = cur ? `Week ${cur}` : 'Out of term';

  let rows = '';
  for(let n=1;n<=W;n++){
    const p = PACING[n-1];
    const st = weekStats(n);
    const s = weekStart(n), e = weekEnd(n);
    let track = '—';
    if(st.pct>=80) track = '✅';
    else if(st.pct>0) track = '⏳';
    rows += `
      <tr class="${n===cur?'current':''}">
        <td>Week ${n}${n===cur?' <small>(now)</small>':''}</td>
        <td>${fmt(s)} – ${fmt(e)}</td>
        <td>${p.units}</td>
        <td>
          <div class="bar"><i style="width:${st.pct}%"></i></div>
          <small>${st.pct}%</small>
        </td>
        <td class="ontrack">${track}</td>
      </tr>`;
  }

  el.innerHTML = `
    <h1 class="view-title">Dashboard</h1>
    <p class="view-sub">Auto-detected: <b>${curLabel}</b> ${cur?`(${fmt(weekStart(cur))} – ${fmt(weekEnd(cur))})`:''}. Read-only — reflects your Weekly Planner entries.</p>
    <div class="stat-grid">
      <div class="stat-card">
        <div class="label">Calc Units Done</div>
        <div class="value"><span class="accent">${unitsDone}</span><small>/ ${W} weeks</small></div>
      </div>
      <div class="stat-card">
        <div class="label">This Week Completion</div>
        <div class="value">${curPct}<small>%</small></div>
      </div>
      <div class="stat-card">
        <div class="label">Gym This Week</div>
        <div class="value"><span class="accent">${curGym}</span><small>/ 6</small></div>
      </div>
    </div>
    <table class="track-table">
      <thead><tr><th>Week</th><th>Dates</th><th>Unit</th><th>% Done</th><th>On Track</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

/* ---------- View switching ---------- */
function showView(name){
  currentView = name;
  ['pacing','planner','dashboard'].forEach(v=>{
    document.getElementById('view-'+v).classList.toggle('hidden', v!==name);
  });
  document.querySelectorAll('.nav-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.view===name);
  });
  if(name==='pacing') renderPacing();
  if(name==='planner') renderPlanner();
  if(name==='dashboard') renderDashboard();
}

/* ---------- Settings modal ---------- */
function openSettings(){
  document.getElementById('firstMonday').value = settings.firstMonday;
  updateDowHint();
  document.getElementById('settingsModal').classList.remove('hidden');
}
function closeSettings(){ document.getElementById('settingsModal').classList.add('hidden'); }
function updateDowHint(){
  const val = document.getElementById('firstMonday').value;
  const hint = document.getElementById('dowHint');
  if(!val){ hint.textContent=''; return; }
  const dow = parseDate(val).toLocaleDateString(undefined,{weekday:'long'});
  if(dow==='Monday'){
    hint.className='hint';
    hint.textContent=`✓ ${val} is a Monday. All ${W} weeks flow from this date.`;
  }else{
    hint.className='hint warn';
    hint.textContent=`⚠ ${val} is a ${dow}, not a Monday. Pick the actual Monday (e.g. 2026-06-22) so weeks align.`;
  }
}

/* ---------- Export / Import / Reset ---------- */
function exportJSON(){
  const blob = new Blob([JSON.stringify({settings, weekData}, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `calc-planner-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
function importJSON(file){
  const reader = new FileReader();
  reader.onload = ()=>{
    try{
      const data = JSON.parse(reader.result);
      if(data.settings) settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
      if(data.weekData) weekData = data.weekData;
      saveSettings(); saveWeeks();
      closeSettings();
      showView(currentView);
      alert('Backup imported successfully.');
    }catch(e){ alert('Could not import: invalid JSON file.'); }
  };
  reader.readAsText(file);
}
function resetAll(){
  if(!confirm('Reset ALL planner data? This clears every week you have edited and cannot be undone.')) return;
  settings = structuredCloneSafe(DEFAULT_SETTINGS);
  weekData = {};
  saveSettings(); saveWeeks();
  closeSettings();
  activeWeek = 1;
  showView(currentView);
}

/* ---------- utils ---------- */
function escapeAttr(s){ return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'); }

/* ---------- init ---------- */
function init(){
  document.getElementById('nav').addEventListener('click', e=>{
    if(e.target.classList.contains('nav-btn')) showView(e.target.dataset.view);
  });
  document.getElementById('openSettings').onclick = openSettings;
  document.getElementById('closeSettings').onclick = closeSettings;
  document.getElementById('settingsModal').addEventListener('click', e=>{
    if(e.target.id==='settingsModal') closeSettings();
  });
  document.getElementById('firstMonday').addEventListener('change', e=>{
    settings.firstMonday = e.target.value || DEFAULT_SETTINGS.firstMonday;
    saveSettings(); updateDowHint(); showView(currentView);
  });
  document.getElementById('exportBtn').onclick = exportJSON;
  document.getElementById('importBtn').onclick = ()=>document.getElementById('importFile').click();
  document.getElementById('importFile').addEventListener('change', e=>{
    if(e.target.files[0]) importJSON(e.target.files[0]);
    e.target.value='';
  });
  document.getElementById('resetBtn').onclick = resetAll;

  // start on current week if in term
  const cur = detectCurrentWeek();
  if(cur) activeWeek = cur;
  showView('pacing');
}
document.addEventListener('DOMContentLoaded', init);
