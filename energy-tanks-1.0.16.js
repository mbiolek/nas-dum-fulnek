/* Data-driven animated energy reservoirs. */
(function tanks(root){
 const fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:d}):'—', safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const defs={gas:{title:'Spotřeba plynu',unit:'kWh/den',goal:140,mult:1,source:'Hlavní plynoměr',color:'#ffad29',symbol:'M21 2C23 13 9 15 13 25c-8-4-10-10-9-13C-5 28 8 40 20 38c20-3 19-23 1-36Z'},electric:{title:'Spotřeba elektřiny',unit:'kWh/den',goal:12,mult:1,source:'Elektroměr',color:'#ffd43e',symbol:'M23 1 4 22h13l-4 17 23-25H22Z'},water:{title:'Spotřeba vody',unit:'m³/30 dní',goal:8,mult:30,source:'Vodoměr',color:'#24b8ff',symbol:'M20 1C14 12 4 20 4 27a16 16 0 0032 0C36 20 26 12 20 1Z'}};
 function stats(k,ints,goal,now=Date.now()){
  const d=defs[k],ok=i=>i?.valid&&Number.isFinite(i.days)&&i.days>0&&Number.isFinite(i.delta)&&i.delta>=0&&(k!=='gas'||(Number.isFinite(i.units)&&i.units>=0&&i.cost!==null))&&Number.isFinite(Date.parse(i.b.dt))&&Date.parse(i.b.dt)<=now;
  const amount=i=>k==='gas'?i.units:i.delta;
  const last=ints.at(-1),selected=[];
  if(ok(last)){selected.unshift(last);let days=last.days;for(let j=ints.length-2;j>=0&&days<1;j--){const i=ints[j];if(!ok(i)||i.b.dt!==selected[0].a.dt||days+i.days>7)break;selected.unshift(i);days+=i.days}}
  const days=selected.reduce((s,i)=>s+i.days,0),total=selected.reduce((s,i)=>s+amount(i),0),value=days>0?total/days*d.mult:null;
  const history=ints.filter(ok).slice(-8).map(i=>({x:Date.parse(i.b.dt),y:amount(i)/i.days*d.mult}));
  const age=selected.length?(now-Date.parse(last.b.dt))/86400000:null;
  return {d,goal:Number.isFinite(goal)&&goal>0?goal:d.goal,custom:Number.isFinite(goal)&&goal>0,value,days,from:selected[0]?.a.dt,to:selected.at(-1)?.b.dt,history,age};
 }
 function render(k,ints,goal,id='detail',compact=false){
  const p=stats(k,ints,goal),d=p.d,known=p.value!==null,met=known&&p.value<=p.goal,shortPeriod=known&&p.days<0.95,longPeriod=known&&p.days>(k==='water'?62:7),stale=known&&p.age>(k==='water'?45:7);
  const verified=known&&!shortPeriod&&!longPeriod&&!stale,green=met&&verified;
  const c=green?'#57ef82':known?d.color:'#73949c',g= p.goal,step=Math.max(g/4,Math.max(g,p.value??0)/5),max=Math.ceil(Math.max(g*1.35,p.value??0)/step)*step;
  const y=v=>195-126*Math.min(1,Math.max(0,v/max)),level=y(p.value??0),target=y(g),u='ndf-'+k+'-'+id;
  const sym=d.symbol, label=known?fmt(p.value,2)+' '+d.unit:'Bez odečtů', status=!known?'Čekáme na platné odečty':green?'Cíl splněn':met?'Pod cílem – orientačně':fmt(p.value-g,2)+' '+d.unit+' nad cílem';
  const ticks=Array.from({length:5},(_,i)=>max*i/4).filter(v=>Math.abs(y(v)-target)>9);
  const pts=p.history,hi=Math.max(g,...pts.map(x=>x.y),1)*1.1,xmin=pts[0]?.x??0,xmax=pts.at(-1)?.x??0,px=x=>254+(xmax===xmin?39:(x-xmin)/(xmax-xmin)*94),py=v=>266-42*v/hi;
  const bg=`<svg viewBox="0 0 390 286" class="ndf-tank-svg" role="img" aria-label="${safe(d.title+': '+label+', cíl '+fmt(g,2)+' '+d.unit)}"><defs>
  <linearGradient id="${u}-bg" x2="0" y2="1"><stop stop-color="#092b34"/><stop offset="1" stop-color="#02161e"/></linearGradient>
  <linearGradient id="${u}-metal" x2=".28" y2="1"><stop stop-color="#d4e7e8"/><stop offset=".16" stop-color="#5a8797"/><stop offset=".35" stop-color="#b3d3d8"/><stop offset=".6" stop-color="#244651"/><stop offset=".85" stop-color="#17313a"/><stop offset="1" stop-color="#9abac1"/></linearGradient>
  <linearGradient id="${u}-glass" x2="0" y2="1"><stop stop-color="#c1f5ff" stop-opacity=".48"/><stop offset=".19" stop-color="#497f8f" stop-opacity=".12"/><stop offset=".55" stop-color="#0b2932" stop-opacity=".35"/><stop offset=".88" stop-color="#3e9ab4" stop-opacity=".18"/><stop offset="1" stop-color="#a7eaff" stop-opacity=".6"/></linearGradient>
  <linearGradient id="${u}-fluid" x2="0" y2="1"><stop stop-color="${c}" stop-opacity=".92"/><stop offset=".56" stop-color="${c}" stop-opacity=".40"/><stop offset="1" stop-color="${c}" stop-opacity=".88"/></linearGradient>
  <radialGradient id="${u}-cap" cx=".28" cy=".2" r=".95"><stop stop-color="#5f9aad"/><stop offset=".55" stop-color="#153b4a"/><stop offset="1" stop-color="#08232c"/></radialGradient>
  <clipPath id="${u}-clip"><path d="M92 69H265C305 69 321 102 321 132S305 195 265 195H92Z"/></clipPath>
  <filter id="${u}-glow" x="-35%" y="-70%" width="170%" height="240%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs><rect x="1" y="1" width="388" height="284" rx="17" fill="url(#${u}-bg)" stroke="#35606a"/>
  <text x="15" y="27" fill="#eefaff" font-size="16" font-weight="700">${safe(d.title)}</text>
  <rect x="249" y="9" width="126" height="26" rx="10" stroke="${green?c:'#3a7180'}" fill="${green?'#103f2c':'#08252f'}"/>
  <text x="312" y="26" text-anchor="middle" fill="${green?c:'#d1e6e9'}" font-size="12" font-weight="700">Cíl ${safe(fmt(g,2))} ${k==='water'?'m³':'kWh'}</text>
  <ellipse cx="176" cy="210" rx="146" ry="12" fill="#000" opacity=".48"/>
  <ellipse cx="176" cy="207" rx="112" ry="6" fill="${c}" opacity="${green?.34:.12}"/>
  <path d="M95 185 85 210H110L121 185M254 185 263 210H286L278 185" fill="url(#${u}-metal)" stroke="#8ab7c0"/>
  <path d="M83 70V57Q83 51 90 51H126V42" fill="none" stroke="#8aadb9" stroke-width="8" stroke-linecap="round"/>
  <rect x="112" y="43" width="27" height="26" rx="4" fill="url(#${u}-metal)"/>
  <ellipse cx="125" cy="42" rx="19" ry="5" fill="${d.color}" stroke="#f5f4b4"/><path d="M125 37V47" stroke="#a9cbd0" stroke-width="3"/>
  <path d="M92 69H265C305 69 321 102 321 132S305 195 265 195H92Z" fill="#082b36" stroke="#699da9" stroke-width="2"/>
  <g clip-path="url(#${u}-clip)">
  ${known?`<g class="ndf-level" style="--ndf-start:${Math.min(18,Math.max(0,195-level))}px"><path d="M65 ${level} Q103 ${level-4} 142 ${level}T220 ${level}T298 ${level}T350 ${level}V201H65Z" fill="url(#${u}-fluid)"/><path class="ndf-wave" d="M65 ${level}Q103 ${level-4} 142 ${level}T220 ${level}T298 ${level}T350 ${level}" fill="none" stroke="${c}" stroke-width="2.8" filter="url(#${u}-glow)"/>${k==='electric'?`<g class="ndf-sparks" stroke="${c}" stroke-width="1.2" fill="none" opacity=".8"><path d="M128 ${Math.min(194,level+13)}l28 12-10 8 30 10M230 ${Math.min(194,level+7)}l-19 18 18 8-29 12"/></g>`:''}${k==='water'?`<g fill="#c7f5ff" opacity=".45">${[0,1,2,3,4,5].map(i=>`<circle cx="${145+i*24}" cy="${Math.min(192,level+8+(i%3)*9)}" r="${1+i%3*.45}"/>`).join('')}</g>`:''}</g>`:''}
  <path d="M92 69H265C305 69 321 102 321 132S305 195 265 195H92Z" fill="url(#${u}-glass)"/>
  <path d="M115 76H264Q288 77 300 94" stroke="#e1fbff" opacity=".6" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M121 190H263Q292 189 306 168" stroke="#a9f3ff" opacity=".4" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M265 70C309 90 309 174 265 195" stroke="#a0d4df" opacity=".45" fill="none" stroke-width="3"/>
  </g><path d="M92 69H265C305 69 321 102 321 132S305 195 265 195H92" fill="none" stroke="#a6d6de" stroke-width="2"/>
  <ellipse cx="88" cy="132" rx="45" ry="64" fill="url(#${u}-metal)" stroke="#b3d6dd"/><ellipse cx="76" cy="132" rx="43" ry="61" fill="url(#${u}-cap)" stroke="#7ab5c5" stroke-width="2"/><path d="${sym}" transform="translate(57 112)" fill="${k==='electric'?'#ffda45':'#aad4e0'}" opacity=".93"/>
  <path d="M120 ${target} H333" stroke="#7eea8c" stroke-width="${green?2.2:1.6}" stroke-dasharray="5 4" ${green?`filter="url(#${u}-glow)"`:''}/>
  <path d="M333 69V195" stroke="#9abfc9" fill="none"/>${ticks.map(v=>`<path d="M333 ${y(v)}h6" stroke="#b5d1d8"/><text x="343" y="${y(v)+4}" fill="#b5d1d8" font-size="10">${safe(fmt(v,1))}</text>`).join('')}<text x="343" y="${target+4}" fill="#7eea8c" font-weight="bold" font-size="11">${safe(fmt(g,2))}</text>
  <rect x="12" y="220" width="222" height="53" rx="10" stroke="${green?c:'#356775'}" fill="#08242e"/><text x="23" y="243" fill="${known?c:'#b8d0d5'}" font-size="19" font-weight="bold">${safe(label)}</text><text x="23" y="260" fill="#cee3e8" font-size="10.5">${safe(status)}</text>
  <rect x="242" y="220" width="135" height="53" rx="10" stroke="#356775" fill="#08242e"/>
  ${pts.length?`<path d="M254 ${py(g)}H348" stroke="#7eea8c" opacity=".55" stroke-dasharray="3 3"/><polyline points="${pts.map(t=>px(t.x)+','+py(t.y)).join(' ')}" stroke="${c}" stroke-width="1.8" fill="none"/>${pts.map(t=>`<circle cx="${px(t.x)}" cy="${py(t.y)}" r="2.4" fill="${c}"/>`).join('')}`:'<text x="309" y="248" text-anchor="middle" font-size="10" fill="#a5c1ca">Bez historie</text>'}
  </svg>`;
  const note=known?`${d.source} · ${fmt(p.days,2)} dne měření · ${new Date(p.from).toLocaleString('cs-CZ',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})} – ${new Date(p.to).toLocaleString('cs-CZ',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}. ${shortPeriod?'Krátký interval, předběžný přepočet. ':''}${longPeriod?'Dlouhodobý průměr, ne aktuální den. ':''}${stale?'Starší odečet. ':''}`:'Pro výpočet jsou nutné dva platné odečty.';
  return `<div class="ndf-tank ${compact?'ndf-tank-compact':''}">${bg}<p class="ndf-tank-note">${safe(note)} ${k==='water'?'Přepočet na 30 dní.':'Přepočet na 24 hodin.'}${k==='gas'?' Zobrazuje plynoměr, nikoli odhad kotle.':''}</p>${!compact?`<form id="tankGoalForm"><label for="tankGoal">Cíl spotřeby (${safe(d.unit)})${!p.custom&&k!=='gas'?' – výchozí návrh':''}</label><div class="ndf-goal-row"><input id="tankGoal" name="goal" type="number" min="0.01" step="0.01" required value="${g}"><button type="submit">Uložit cíl</button></div></form>`:k!=='gas'&&!p.custom?'<small>Výchozí cíl lze upravit v detailu.</small>':''}</div>`;
 }
 root.NDFTanks={stats,render};
})(window);
