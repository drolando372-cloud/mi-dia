'use strict';
const KEY='midia.v1', PX=1.8, COLORS=['azul','verde','naranja','lila','rosa'];
const DOW=['D','L','M','X','J','V','S'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const diff=(a,b)=>{const u=s=>{const d=parse(s);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())};return Math.round((u(b)-u(a))/864e5)};
const today=()=>iso(new Date());
const mins=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const hhmm=m=>{m=Math.max(0,Math.min(1439,m));return pad(Math.floor(m/60))+':'+pad(m%60)};
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};
const fmt=(s,o)=>parse(s).toLocaleDateString('es-CO',o);
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

/* ---------- datos ---------- */
const isDate=s=>/^\d{4}-\d\d-\d\d$/.test(s), isTime=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const num=(v,d,a,b)=>Number.isFinite(+v)?Math.max(a,Math.min(b,Math.round(+v))):d;
const obj=o=>o&&typeof o==='object'&&!Array.isArray(o)?o:{};
const list=a=>Array.isArray(a)?a.filter(x=>x&&typeof x==='object'):[];
const base=x=>({id:typeof x.id==='string'&&/^[a-z0-9]+$/.test(x.id)?x.id:uid(),title:String(x.title||'Sin título').slice(0,120)});
/* Toda entrada (guardada o importada) pasa por aquí */
function clean(raw){
  raw=obj(raw);
  const block=x=>({...base(x),start:isTime(x.start)?x.start:'09:00',dur:num(x.dur,30,5,1440),color:COLORS.includes(x.color)?x.color:'azul',remind:num(x.remind,-1,-1,1440),alarm:x.alarm!==false});
  return {
    items:list(raw.items).map(x=>({...block(x),type:x.type==='event'?'event':'task',date:isDate(x.date)?x.date:'',place:String(x.place||'').slice(0,120),done:!!x.done})),
    routines:list(raw.routines).map(x=>({...block(x),mode:x.mode==='interval'?'interval':'week',days:Array.isArray(x.days)?x.days.map(Number).filter(n=>n>=0&&n<7):[1,2,3,4,5],every:num(x.every,2,1,365),from:isDate(x.from)?x.from:today(),done:obj(x.done),skip:obj(x.skip),moved:obj(x.moved)})),
    dates:list(raw.dates).map(x=>({...base(x),month:num(x.month,1,1,12),day:num(x.day,1,1,31),year:num(x.year,0,0,2200),lead:num(x.lead,7,0,60),kind:['cumple','aniversario','evento'].includes(x.kind)?x.kind:'cumple',alarm:x.alarm!==false}))
  };
}
let db;
try{db=clean(JSON.parse(localStorage.getItem(KEY)))}catch(e){db=clean({})}
function save(){localStorage.setItem(KEY,JSON.stringify(db));schedule();render()}

function occursOn(r,date){
  if(date<r.from||r.skip[date])return false;
  return r.mode==='week'?r.days.includes(parse(date).getDay()):diff(r.from,date)%r.every===0;
}
function blocksOn(date){
  const a=db.items.filter(i=>i.date===date).map(i=>({id:i.id,kind:i.type,title:i.title,s:mins(i.start),dur:i.dur,color:i.color,done:i.done,place:i.place,remind:i.remind,alarm:i.alarm}));
  const b=db.routines.filter(r=>occursOn(r,date)).map(r=>{const m=r.moved[date]||{};return{id:r.id,kind:'routine',title:r.title,s:mins(isTime(m.start)?m.start:r.start),dur:num(m.dur,r.dur,5,1440),color:r.color,done:!!r.done[date],place:'',remind:r.remind,alarm:r.alarm}});
  return a.concat(b).sort((x,y)=>x.s-y.s||x.dur-y.dur);
}
function setTime(b,date,start,dur){
  if(b.kind==='routine'){db.routines.find(r=>r.id===b.id).moved[date]={start:hhmm(start),dur}}
  else Object.assign(db.items.find(i=>i.id===b.id),{start:hhmm(start),dur});
}
function toggle(kind,id,date){
  if(kind==='routine'){const r=db.routines.find(r=>r.id===id);r.done[date]?delete r.done[date]:r.done[date]=true}
  else{const i=db.items.find(i=>i.id===id);i.done=!i.done}
  save();
}
/* Empuja solo las tareas pendientes que chocan; eventos y rutinas no se mueven */
function reflow(date,movedId){
  const all=blocksOn(date), m=all.find(b=>b.id===movedId); if(!m)return null;
  const fixed=all.filter(b=>b.id===movedId||b.kind!=='task'||b.done).map(b=>[b.s,b.s+b.dur]);
  const changes=[];
  for(const t of all.filter(b=>b.id!==movedId&&b.kind==='task'&&!b.done&&b.s+b.dur>m.s)){
    let s=t.s,hit;
    while((hit=fixed.find(([a,z])=>s<z&&s+t.dur>a)))s=hit[1];
    if(s+t.dur>1440)continue;
    fixed.push([s,s+t.dur]);
    if(s!==t.s)changes.push([t,s]);
  }
  return changes;
}
function offerReflow(date,id){
  const c=reflow(date,id);
  if(c&&c.length)toast(`Chocan ${c.length} tarea(s)`,'Ajustar el resto',()=>{c.forEach(([t,s])=>setTime(t,date,s,t.dur));save()});
}

/* ---------- fechas especiales ---------- */
function nextDate(d,from=today()){
  let y=parse(from).getFullYear();
  const make=y=>iso(new Date(y,d.month-1,Math.min(d.day,new Date(y,d.month,0).getDate())));
  if(d.kind==='evento'&&d.year)return make(d.year);
  let n=make(y);return n<from?make(y+1):n;
}

/* ---------- notificaciones ---------- */
function reminders(){
  const out=[],now=Date.now(),t=today();
  const at=(date,min)=>{const d=parse(date);d.setHours(0,min,0,0);return d.getTime()};
  const push=(when,title,text,alarm)=>{if(when>now)out.push({when,title,text,alarm:!!alarm})};
  for(let i=0;i<=30;i++){
    const date=addDays(t,i);
    for(const b of blocksOn(date))if(!b.done&&b.remind>=0)
      push(at(date,b.s-b.remind),b.title,(b.remind?`En ${b.remind} min`:'Es ahora')+` · ${hhmm(b.s)}`+(b.place?` · ${b.place}`:''),b.alarm);
  }
  for(const d of db.dates){
    const n=nextDate(d);
    push(at(n,9*60),d.title,'Hoy es el día',d.alarm);
    if(d.lead)push(at(addDays(n,-d.lead),9*60),d.title,`Faltan ${d.lead} días. `+(d.kind==='evento'?'Prepárate.':'¿Ya tienes el regalo?'),false);
  }
  return out.sort((a,b)=>a.when-b.when).slice(0,300);
}
function schedule(){if(window.Android)window.Android.schedule(JSON.stringify(reminders()))}

/* ---------- vistas ---------- */
let tab='hoy', day=today(), month=today().slice(0,7), clock=false;
const TABS=[['hoy','☀','Hoy'],['cal','▦','Calendario'],['rut','↻','Rutinas'],['fec','♥','Fechas'],['aj','⚙','Ajustes']];

function render(){
  $('#nav').innerHTML=TABS.map(([k,i,n])=>`<button data-tab="${k}" class="${k===tab?'on':''}"><span>${i}</span>${n}</button>`).join('');
  $('#view').innerHTML={hoy:vToday,cal:vCal,rut:vRoutines,fec:vDates,aj:vSettings}[tab]();
  $('#fab').hidden=tab==='aj';
  renderNow();
}
function vToday(){
  const bl=blocksOn(day), nr=bl.filter(b=>b.kind==='routine').length, h=new Date().getHours();
  const hello=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches';
  const done=bl.filter(b=>b.done).length, left=bl.length-done, isToday=day===today();
  const inbox=db.items.filter(i=>!i.date&&!i.done);
  const soon=db.dates.map(d=>[d,diff(today(),nextDate(d))]).filter(([d,n])=>n>=0&&n<=d.lead);
  let out=`<section class="hero">
    <div class="row"><button data-day="-1" aria-label="Día anterior">‹</button><div class="grow center"><div class="kick">${isToday?hello:'Otro día'}</div><h1>${esc(cap(fmt(day,{weekday:'long',day:'numeric',month:'long'})))}</h1></div><button data-day="1" aria-label="Día siguiente">›</button></div>
    <div class="stats"><div><b>${left}</b><span>por hacer</span></div><div><b>${nr}</b><span>rutinas</span></div><div><b>${done}</b><span>listos</span></div></div>
    <div class="row chips"><button class="pri" data-new="task">+ Bloque</button><button data-act="clock">${clock?'Vista lineal':'Vista reloj'}</button>${isToday?'':'<button data-act="today">Volver a hoy</button>'}</div>
  </section>`;
  out+=soon.map(([d,n])=>`<div class="card c-rosa row"><span class="ico">♥</span><div class="grow"><b>${esc(d.title)}</b><div class="mut">${n?`Faltan ${n} día(s)`:'¡Es hoy!'}</div></div></div>`).join('');
  if(inbox.length)out+=`<h2>Bandeja de entrada (${inbox.length})</h2>`+inbox.map(i=>`<div class="card row"><button class="chk" data-done="${i.id}" data-kind="task" aria-label="Completar"></button><div class="grow">${esc(i.title)}</div><button data-edit="${i.id}" data-kind="task">Agendar</button></div>`).join('');
  return out+(clock?vClock(bl):vTimeline(bl));
}
function vTimeline(bl){
  const first=Math.min(6,...bl.map(b=>Math.floor(b.s/60)),day===today()?new Date().getHours():6);
  const top=m=>(m-first*60)*PX;
  /* columnas para bloques que se solapan */
  const groups=[];let end=-1;
  for(const b of bl){
    const h=Math.max(b.dur,24);
    if(b.s>=end)groups.push({cols:[],all:[]});
    const g=groups[groups.length-1];
    let c=g.cols.findIndex(z=>z<=b.s);if(c<0)c=g.cols.length;
    g.cols[c]=b.s+h;g.all.push([b,c]);end=Math.max(end,b.s+h);
  }
  const last=Math.max(24*60,end);
  let out=`<div id="timeline" data-first="${first}" style="height:${top(last)+20}px">`;
  for(let h=first;h<24;h++)out+=`<div class="hour" style="top:${top(h*60)}px">${pad(h)}:00</div>`;
  for(const g of groups)for(const[b,c]of g.all){
    const w=`(100% - 42px) / ${g.cols.length}`;
    out+=`<div class="blk c-${b.color} ${b.kind} ${b.done?'done':''}" data-id="${b.id}" data-kind="${b.kind}" style="top:${top(b.s)}px;height:${Math.max(b.dur,24)*PX-2}px;left:calc(42px + ${c} * (${w}));width:calc(${w} - 3px)">
    ${b.kind==='event'?'':`<button class="chk" data-done="${b.id}" data-kind="${b.kind}" aria-label="Completar">${b.done?'✓':''}</button>`}
    <div class="txt" data-edit="${b.id}" data-kind="${b.kind}"><b>${b.kind==='routine'?'↻ ':''}${esc(b.title)}</b><small>${hhmm(b.s)}–${hhmm(b.s+b.dur)}${b.place?' · ⌖ '+esc(b.place):''}</small></div>
    <div class="grip" data-drag="move" aria-label="Mover">≡</div>${b.dur>=30?'<div class="size" data-drag="size"></div>':''}</div>`;
  }
  if(day===today())out+=`<div class="nowline" style="top:${top(nowMin())}px"></div>`;
  return out+'</div>';
}
function vClock(bl){
  const pt=(m,r)=>{const a=m/1440*2*Math.PI-Math.PI/2;return`${(150+r*Math.cos(a)).toFixed(1)},${(150+r*Math.sin(a)).toFixed(1)}`};
  let s='<svg viewBox="0 0 300 300" role="img" aria-label="Día en forma de reloj de 24 horas"><circle cx="150" cy="150" r="120" fill="var(--card)" stroke="var(--line)"/>';
  for(const b of bl){const z=Math.min(b.s+b.dur,b.s+1439);s+=`<path d="M150,150 L${pt(b.s,120)} A120,120 0 ${z-b.s>720?1:0} 1 ${pt(z,120)} Z" fill="var(--${b.color}-f)" opacity="${b.done?.3:.7}"/>`}
  for(let h=0;h<24;h+=3){const[x,y]=pt(h*60,135).split(',');s+=`<text x="${x}" y="${+y+4}" text-anchor="middle">${h}</text>`}
  if(day===today())s+=`<line x1="150" y1="150" x2="${pt(nowMin(),125).split(',')[0]}" y2="${pt(nowMin(),125).split(',')[1]}" stroke="var(--now)" stroke-width="3"/>`;
  return s+'</svg>'+bl.map(b=>`<div class="card c-${b.color}" data-edit="${b.id}" data-kind="${b.kind}">${hhmm(b.s)} · <b>${esc(b.title)}</b></div>`).join('');
}
function renderNow(){
  const el=$('#now');
  if(tab!=='hoy'||day!==today()){el.innerHTML='';return}
  const m=nowMin(), pending=blocksOn(today()).filter(b=>!b.done);
  const cur=pending.find(b=>b.s<=m&&m<b.s+b.dur), next=pending.find(b=>b.s>m);
  if(cur)el.innerHTML=`<div class="card row"><div class="grow"><b>Ahora: ${esc(cur.title)}</b><div class="mut">${cur.s+cur.dur-m} min restantes</div></div>${cur.kind==='event'?'':`<button class="pri" data-done="${cur.id}" data-kind="${cur.kind}">Completar</button>`}<button data-snooze="${cur.id}">+15 min</button></div>`;
  else if(next)el.innerHTML=`<div class="card"><b>Sigue: ${esc(next.title)}</b><div class="mut">A las ${hhmm(next.s)}</div></div>`;
  else el.innerHTML='';
}
function vCal(){
  const[y,m]=month.split('-').map(Number), offset=(new Date(y,m-1,1).getDay()+6)%7, n=new Date(y,m,0).getDate();
  let out=`<div class="row"><button data-month="-1" aria-label="Mes anterior">‹</button><div class="grow"><h1>${esc(cap(fmt(month+'-01',{month:'long',year:'numeric'})))}</h1></div><button data-month="1" aria-label="Mes siguiente">›</button></div><div class="month">`;
  out+=['L','M','X','J','V','S','D'].map(d=>`<div class="mut">${d}</div>`).join('')+'<div></div>'.repeat(offset);
  for(let d=1;d<=n;d++){const date=`${month}-${pad(d)}`,c=db.items.filter(i=>i.date===date).length+db.dates.filter(x=>nextDate(x,date)===date).length;
    out+=`<button data-pick="${date}" class="${date===today()?'today':''} ${date===day?'sel':''}">${d}<div class="dots">${'·'.repeat(Math.min(c,3))}</div></button>`}
  out+='</div><h2>Semana del día seleccionado</h2>';
  const monday=addDays(day,-((parse(day).getDay()+6)%7));
  for(let i=0;i<7;i++){const date=addDays(monday,i),bl=blocksOn(date);
    out+=`<div class="card" data-open="${date}"><b>${esc(cap(fmt(date,{weekday:'long',day:'numeric'})))}</b><div class="row" style="margin-top:6px">${db.dates.filter(x=>nextDate(x,date)===date).map(x=>`<span class="card c-rosa" style="margin:0;padding:3px 9px;font-size:12px">♥ ${esc(x.title)}</span>`).join('')}${bl.map(b=>`<span class="card c-${b.color}" style="margin:0;padding:2px 8px;font-size:12px">${hhmm(b.s)} ${esc(b.title)}</span>`).join('')||'<span class="mut">Libre</span>'}</div></div>`}
  return out;
}
function streak(r){
  let n=0;
  for(let i=0;i<400;i++){const d=addDays(today(),-i);if(d<r.from)break;if(!occursOn(r,d))continue;if(r.done[d])n++;else if(i)break}
  return n;
}
function vRoutines(){
  return `<h1>Rutinas</h1><div class="mut">Hábitos que se repiten. Un día sin marcar no se acumula como pendiente.</div><p><button class="pri" data-new="routine">+ Rutina</button></p>`+
  (db.routines.map(r=>`<div class="card c-${r.color} row" data-edit="${r.id}" data-kind="routine"><div class="grow"><b>↻ ${esc(r.title)}</b><div class="mut">${r.start} · ${r.dur} min · ${r.mode==='week'?r.days.map(d=>DOW[d]).join(' '):`cada ${r.every} día(s)`}</div></div><b>${streak(r)} 🔥</b></div>`).join('')||'<div class="card mut">Aún no tienes rutinas. Crea la primera, por ejemplo "Lectura".</div>');
}
function vDates(){
  const rows=db.dates.map(d=>[d,nextDate(d)]).sort((a,b)=>a[1].localeCompare(b[1]));
  return `<h1>Fechas especiales</h1><p><button class="pri" data-new="date">+ Fecha</button></p>`+
  (rows.map(([d,n])=>{const left=diff(today(),n),age=d.year&&d.kind!=='evento'?parse(n).getFullYear()-d.year:0;
    return`<div class="card row" data-edit="${d.id}" data-kind="date"><div class="grow"><b>${esc(d.title)}</b><div class="mut">${esc(d.kind)} · ${esc(fmt(n,{day:'numeric',month:'long'}))}${age>0?` · ${age} años`:''}</div></div><b>${left<0?'Pasó':left?left+' días':'¡Hoy!'}</b></div>`}).join('')||'<div class="card mut">Guarda cumpleaños y aniversarios. Te avisamos con días de anticipación.</div>');
}
function vSettings(){
  const tone=window.Android?Android.toneName():'solo en la app Android';
  return `<h1>Ajustes</h1>
  <h2>Alarmas</h2><div class="mut">Suenan aunque el teléfono esté en silencio, vibran y ocupan la pantalla hasta que elijas una opción.</div>
  <p class="row"><button data-act="tone">Tono: ${esc(tone)}</button><button data-act="test">Probar alarma (5 s)</button></p>
  <p><button data-act="battery">Permitir en segundo plano</button></p>
  <h2>Copia de seguridad</h2><div class="mut">Tus datos viven solo en este teléfono.</div>
  <p class="row"><button data-act="export" class="pri">Exportar</button><button data-act="import">Importar</button></p>
  <h2>Permisos</h2><div class="mut">Si una alarma no suena, quita la optimización de batería para Mi Día.</div><p><button data-act="notif">Abrir permisos del sistema</button></p>`;
}

/* ---------- formularios ---------- */
const opt=(list,v)=>list.map(([k,n])=>`<option value="${k}" ${String(k)===String(v)?'selected':''}>${n}</option>`).join('');
const REMIND=[[-1,'Sin aviso'],[0,'A la hora'],[5,'5 min antes'],[15,'15 min antes'],[30,'30 min antes'],[60,'1 hora antes']];
const field=(label,html)=>`<label>${label}${html}</label>`;
const inp=(name,type,v,extra='')=>`<input name="${name}" type="${type}" value="${esc(v)}" ${extra}>`;
const sel=(name,list,v)=>`<select name="${name}">${opt(list,v)}</select>`;
function openSheet(html,onSubmit){
  const s=$('#sheet');s.innerHTML=`<form>${html}</form>`;s.hidden=false;
  s.firstChild.onsubmit=e=>{e.preventDefault();if(onSubmit(new FormData(e.target))!==false)closeSheet()};
}
function closeSheet(){$('#sheet').hidden=true;$('#sheet').innerHTML=''}
const buttons=existing=>`<p class="row"><button class="pri">Guardar</button><button type="button" data-act="close">Cancelar</button>${existing?'<button type="button" class="del" data-act="delete">Eliminar</button>':''}</p>`;
let editing=null;

function edit(kind,id){
  const coll=kind==='routine'?'routines':kind==='date'?'dates':'items';
  const old=db[coll].find(x=>x.id===id); editing=old?{coll,id}:null;
  const x=old||{title:'',start:hhmm(Math.min(1410,Math.ceil(nowMin()/30)*30)),dur:30,color:'azul',remind:0,type:'task',date:day,place:'',mode:'week',days:[1,2,3,4,5],every:2,from:today(),kind:'cumple',lead:7,month:parse(today()).getMonth()+1,day:parse(today()).getDate(),year:0};
  let h=`<h2>${old?'Editar':'Nuevo'} ${kind==='routine'?'rutina':kind==='date'?'fecha':'bloque'}</h2>`+field('Título',inp('title','text',x.title,'required maxlength="120"'));
  if(kind==='date'){
    h+=field('Tipo',sel('kind',[['cumple','Cumpleaños'],['aniversario','Aniversario'],['evento','Evento (cuenta atrás)']],x.kind))+
    field('Fecha (con año de nacimiento o de inicio)',inp('when','date',`${x.year||new Date().getFullYear()}-${pad(x.month)}-${pad(x.day)}`,'required'))+
    field('Avisar con anticipación',sel('lead',[[0,'Solo ese día'],[1,'1 día'],[3,'3 días'],[7,'7 días'],[15,'15 días'],[30,'30 días']],x.lead));
  }else{
    if(kind!=='routine')h+=field('Tipo',sel('type',[['task','Tarea'],['event','Evento fijo']],x.type))+field('Día (vacío = bandeja de entrada)',inp('date','date',x.date||''));
    h+=`<div class="row"><div class="grow">${field('Hora',inp('start','time',x.start,'required'))}</div><div class="grow">${field('Duración (min)',inp('dur','number',x.dur,'min="5" max="1440" required'))}</div></div>`;
    if(kind==='routine')h+=field('Repetición',sel('mode',[['week','Días de la semana'],['interval','Cada N días']],x.mode))+
      `<label>Días (si es semanal)</label><div class="days">${[1,2,3,4,5,6,0].map(d=>`<label>${DOW[d]}<input type="checkbox" name="days" value="${d}" ${x.days.includes(d)?'checked':''}></label>`).join('')}</div>`+
      `<div class="row"><div class="grow">${field('Cada N días',inp('every','number',x.every,'min="1" max="365"'))}</div><div class="grow">${field('Desde',inp('from','date',x.from,'required'))}</div></div>`;
    else h+=field('Lugar (opcional)',inp('place','text',x.place));
    h+=field('Color',sel('color',[['azul','Azul · trabajo'],['verde','Verde · salud'],['naranja','Naranja · personal'],['lila','Lila · estudio'],['rosa','Rosa · social']],x.color))+field('Aviso',sel('remind',REMIND,x.remind));
  }
  h+=`<label class="check"><input type="checkbox" name="alarm" value="1" ${x.alarm!==false?'checked':''}> Alarma: suena fuerte y ocupa la pantalla</label>`;
  openSheet(h+buttons(!!old),f=>{
    const v=Object.fromEntries(f);
    v.alarm=f.has('alarm');
    if(kind==='date'){const d=parse(v.when);Object.assign(v,{month:d.getMonth()+1,day:d.getDate(),year:d.getFullYear()})}
    if(kind==='routine'){v.days=f.getAll('days').map(Number);if(v.mode==='week'&&!v.days.length){toast('Elige al menos un día');return false}}
    const merged={...(old||{id:uid()}),...v};
    if(kind==='routine'&&old&&(v.start!==old.start||+v.dur!==old.dur))merged.moved={};
    const item=clean({[coll]:[merged]})[coll][0];
    old?db[coll][db[coll].indexOf(old)]=item:db[coll].push(item);
    save();
    if(coll==='items'&&item.date)offerReflow(item.date,item.id);
  });
}
function capture(){
  editing=null;
  openSheet(`<h2>Captura rápida</h2>${field('Se guarda en la bandeja de entrada',inp('title','text','','required maxlength="120" placeholder="Ej. Comprar leche"'))}${buttons(false)}`,f=>{
    db.items.push(clean({items:[{title:f.get('title'),date:''}]}).items[0]);tab='hoy';save();toast('Guardado en la bandeja');
  });
  $('#sheet input').focus();
}
let toastTimer;
function toast(msg,action,fn){
  const t=$('#toast');t.innerHTML=`<span>${esc(msg)}</span>`;
  if(action){const b=document.createElement('button');b.textContent=action;b.onclick=()=>{t.hidden=true;fn()};t.appendChild(b)}
  t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,action?7000:2500);
}

/* ---------- interacción ---------- */
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-tab],[data-done],[data-snooze],[data-edit],[data-new],[data-day],[data-month],[data-pick],[data-open],[data-act],#fab');
  if(!el){if(e.target.id==='sheet')closeSheet();return}
  const d=el.dataset;
  if(el.id==='fab')capture();
  else if(d.tab){tab=d.tab;if(tab==='hoy')day=today();render();scrollTo(0,0)}
  else if(d.done)toggle(d.kind,d.done,day);
  else if(d.snooze){const b=blocksOn(day).find(b=>b.id===d.snooze);if(b){setTime(b,day,Math.min(b.s+15,1435),b.dur);save();offerReflow(day,b.id)}}
  else if(d.edit)edit(d.kind,d.edit);
  else if(d.new)edit(d.new);
  else if(d.day){day=addDays(day,+d.day);render()}
  else if(d.month){const x=parse(month+'-01');x.setMonth(x.getMonth()+ +d.month);month=iso(x).slice(0,7);render()}
  else if(d.pick){day=d.pick;render()}
  else if(d.open){day=d.open;tab='hoy';render();scrollTo(0,0)}
  else act(d.act,el);
});
function act(a,el){
  if(a==='clock'){clock=!clock;render()}
  else if(a==='today'){day=today();render()}
  else if(a==='close')closeSheet();
  else if(a==='delete'){
    if(!el.dataset.sure){el.dataset.sure=1;el.textContent='Toca otra vez para eliminar';return}
    db[editing.coll]=db[editing.coll].filter(x=>x.id!==editing.id);closeSheet();save();
  }
  else if(a==='export'){
    const text=JSON.stringify(db);
    if(window.Android)window.Android.share(text);
    else openSheet(`<h2>Tu copia</h2><textarea readonly>${esc(text)}</textarea><p><button type="button" data-act="close">Cerrar</button></p>`,()=>{});
  }
  else if(a==='import')openSheet(`<h2>Importar copia</h2><div class="mut">Reemplaza todos los datos actuales.</div><textarea name="t" required></textarea>${buttons(false)}`,f=>{
    let raw;try{raw=JSON.parse(f.get('t'))}catch(e){raw=null}
    if(!raw||!['items','routines','dates'].every(k=>Array.isArray(raw[k]))){toast('Ese texto no es una copia válida');return false}
    db=clean(raw);save();toast('Copia restaurada');
  });
  else if(a==='battery'){if(window.Android)Android.battery();else toast('Disponible en la app Android')}
  else if(a==='tone'){if(window.Android)Android.pickTone();else toast('Disponible en la app Android')}
  else if(a==='test'){if(window.Android)Android.testAlarm();else toast('Disponible en la app Android')}
  else if(a==='notif'){if(window.Android)window.Android.askNotifications();else toast('Disponible en la app Android')}
}
let dragging=false;
/* arrastrar (≡) y estirar (borde inferior) en pasos de 5 min */
document.addEventListener('pointerdown',e=>{
  const h=e.target.closest('[data-drag]');if(!h)return;
  const el=h.closest('.blk'), b=blocksOn(day).find(x=>x.id===el.dataset.id);if(!b)return;
  e.preventDefault();dragging=true;
  const move=h.dataset.drag==='move', y0=e.clientY+scrollY, top0=parseFloat(el.style.top);
  let delta=0;
  const onMove=ev=>{
    delta=Math.round((ev.clientY+scrollY-y0)/PX/5)*5;
    delta=move?Math.max(-b.s,Math.min(1435-b.s,delta)):Math.max(5-b.dur,Math.min(1440-b.dur,delta));
    if(move)el.style.top=top0+delta*PX+'px';else el.style.height=Math.max(24,b.dur+delta)*PX-2+'px';
    el.querySelector('small').textContent=`${hhmm(b.s+(move?delta:0))}–${hhmm(b.s+b.dur+delta)}`;
    if(ev.clientY<80)scrollBy(0,-10);else if(ev.clientY>innerHeight-100)scrollBy(0,10);
  };
  const stop=ev=>{
    dragging=false;
    removeEventListener('pointermove',onMove);removeEventListener('pointerup',stop);removeEventListener('pointercancel',stop);
    if(ev.type==='pointerup'&&delta){setTime(b,day,b.s+(move?delta:0),b.dur+(move?0:delta));save();offerReflow(day,b.id)}else render();
  };
  addEventListener('pointermove',onMove);addEventListener('pointerup',stop);addEventListener('pointercancel',stop);
});
/* botón atrás de Android */
window.onBack=()=>{
  if(!$('#sheet').hidden){closeSheet();return true}
  if(tab!=='hoy'||day!==today()){tab='hoy';day=today();render();return true}
  return false;
};
let lastDay=today();
function tick(){
  if(!$('#sheet').hidden||dragging)return;
  if(today()!==lastDay){if(day===lastDay)day=today();lastDay=today();schedule()}
  render();
}
setInterval(tick,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();schedule()}});
window.setTone=n=>{const b=document.querySelector('[data-act=tone]');if(b)b.textContent='Tono: '+n};
render();schedule();
if(window.Android&&Android.needsBattery&&Android.needsBattery())setTimeout(()=>toast('Para que suenen con la app cerrada','Permitir',()=>Android.battery()),800);
if(day===today()){const l=$('.nowline');if(l&&l.offsetTop>400)scrollTo(0,Math.max(0,l.offsetTop-150))}
