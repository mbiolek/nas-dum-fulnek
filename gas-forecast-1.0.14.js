/* Shared gas forecast; no stored personal readings. */
(function makeGas(root){
  const day=86400000, keys=['comfort','setback','slope','shift'];
  const num=Number.isFinite, ts=r=>Date.parse(r.dt);
  const fmt=(n,d=0)=>num(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:d}):'—';
  const cash=n=>num(n)?fmt(n)+' Kč':'—';
  const quantity=(n,u,d=0)=>num(n)?fmt(n,d)+' '+u:'—';
  const date=t=>new Date(t).toLocaleString('cs-CZ',{day:'numeric',month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function calculate(e,b,now=Date.now()){
    const d=new Date(now), today=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    const t=(e?.tariffs||[]).filter(t=>t&&typeof t.from==='string'&&t.from<=today).sort((a,b)=>a.from.localeCompare(b.from)).at(-1);
    const rows=(Array.isArray(b?.rows)?b.rows:[]).filter(r=>r&&num(ts(r))&&ts(r)<=now).sort((a,b)=>ts(a)-ts(b));
    const counters=rows.filter(r=>num(r.total)&&r.total>=0), a=counters.at(-2), z=counters.at(-1), span=a&&z?(ts(z)-ts(a))/day:null;
    const rate=span>0&&z.total>=a.total&&!z.reset?(z.total-a.total)/span:null;
    let settings={},lastChange=null;
    for(const r of rows)for(const k of keys)if(num(r[k])){if(num(settings[k])&&settings[k]!==r[k])lastChange=ts(r);settings[k]=r[k]}
    const mixed=!!(a&&lastChange!==null&&lastChange>ts(a));
    const daily=mixed?null:rate, month=daily===null?null:daily*30;
    const validPrice=!!(t&&num(t.price)&&t.price>=0&&num(t.fixed)&&t.fixed>=0);
    const price=validPrice?t.price:null,fixed=validPrice?t.fixed:null;
    const period=[1,3,6,12].includes(t?.advanceMonths)?t.advanceMonths:1;
    const count=Number.isInteger(t?.paymentsPerYear)&&t.paymentsPerYear>=1&&t.paymentsPerYear<=12/period?t.paymentsPerYear:12/period;
    const advance=num(t?.advance)&&t.advance>=0?t.advance:null, paid=advance===null?null:advance*count;
    const season=num(b?.budget?.season)&&b.budget.season>0&&b.budget.season<=365?b.budget.season:151;
    const water=span>0&&num(a?.water)&&num(z?.water)&&z.water>=a.water&&rate!==null&&(z.water-a.water)/span<=rate?(z.water-a.water)/span:null;
    const summer=water!==null?water:num(b?.budget?.summer)&&b.budget.summer>=0?b.budget.summer:null;
    const energy=daily!==null&&summer!==null?daily*season+summer*(365-season):null;
    const monthlyCost=month!==null&&validPrice?month*price+fixed:null, yearCost=energy!==null&&validPrice?energy*price+fixed*12:null;
    return {t,a,z,span,rate,daily,mixed,settings,month,monthlyCost,price,fixed,period,count,advance,paid,season,summer,summerMeasured:water!==null,energy,yearCost,balance:yearCost!==null&&paid!==null?paid-yearCost:null};
  }
  function render(p,options={}){
    const tile=(label,value,sub='')=>'<div class="tile"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></div>';
    const notes=p.mixed?'Nastavení se změnilo po začátku posledního intervalu. Pro nový odhad ulož další odečet 8380.':p.rate===null?'Pro výpočet jsou nutné dva platné odečty parametru 8380.':'Podklad: '+date(ts(p.a))+' – '+date(ts(p.z))+' ('+fmt(p.span,2)+' dne). Předpoklad stejného tempa spotřeby; počasí a teploty mohou výsledek změnit.';
    const setting=keys.map((k,i)=>['Komfort','Útlum','Strmost','Posun'][i]+': '+quantity(p.settings[k],k==='slope'?'':'°C',2)).join(' · ');
    const balance=p.balance===null?'Roční porovnání zatím není možné':p.balance>=0?'Modelová rezerva '+cash(p.balance):'Modelově chybí '+cash(-p.balance);
    const currentTariff=p.t?'Sazba platná dnes: '+esc(p.t.supplier||'')+' · '+cash(null).replace('—',fmt(p.price,5)+' Kč/kWh')+' + '+cash(p.fixed)+'/měsíc.':'Chybí sazba plynu platná dnes.';
    const main=options.annualOnly?'':'<section class="quarter-panel"><h2>Předpokládaná spotřeba – podle kotle</h2><p class="muted">Poslední známé nastavení: '+esc(setting)+'</p><div class="grid">'+tile('Spotřeba za den',quantity(p.daily,'kWh',1))+tile('Odhad za 30 dní',quantity(p.month,'kWh'))+tile('Náklady za 30 dní',cash(p.monthlyCost),'včetně stálých poplatků')+tile('Předepsaná záloha',cash(p.advance),p.advance===null?'':p.count+'× ročně')+'</div><p class="muted">'+esc(notes)+'</p><p class="muted">'+currentTariff+'</p><a class="button" href="kotel/index.html">Odečty a nastavení kotle</a></section>';
    return main+'<section class="quarter-panel"><h2>Vejdeme se do záloh?</h2><div class="grid">'+tile('Odhad za celý rok',quantity(p.energy,'kWh'))+tile('Odhad ročních nákladů',cash(p.yearCost))+tile('Roční rozpočet záloh',cash(p.paid),p.advance===null?'':p.count+' × '+cash(p.advance))+'</div><p class="quarter-result '+(p.balance===null?'':p.balance>=0?'quarter-ok':'quarter-over')+'">'+esc(balance)+'</p><p class="muted">'+esc('Model: '+fmt(p.season)+' dní topení při '+quantity(p.daily,'kWh/den',1)+' a '+fmt(365-p.season)+' dní mimo sezónu při '+quantity(p.summer,'kWh/den',1)+'. '+(p.summerMeasured?'Mimo sezónu použita spotřeba na teplou vodu z posledního intervalu.':'Mimo sezónu použit ruční odhad z rozpočtu kotle, pokud je vyplněn.')+' Celý rok je oceněn dnešní sazbou. Zálohy jsou rozpočet, ne potvrzené platby. Při změně dodavatele nebo distribučního pásma se výsledek změní. Nejde o skutečné vyúčtování.')+'</p></section>';
  }
  root.NDFGas={calculate,render};
})(typeof window==='undefined'?globalThis:window);
