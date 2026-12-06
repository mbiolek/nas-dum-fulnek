/* Energy offer comparison, independent of active tariffs. */
(function comparator(root){
const num=Number.isFinite,fmt=(n,d=0)=>num(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:d}):'—',esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const presets=()=>[{name:'ČEZ 2026',price:1125.3,dist:413.24,other:4.91,fixed:154.88,regFixed:268.85,extra:0},{name:'Innogy 2027',price:979.4,dist:429.55,other:4.49,fixed:157,regFixed:279.44,extra:0}];
const blank=()=>({name:'Nová nabídka',price:null,low:null,dist:null,distLow:null,other:null,fixed:null,regFixed:null,extra:0});
function calculate(o,vt,nt=0){
 if(!num(vt)||vt<0||!num(nt)||nt<0||vt+nt<=0)return null;
 if(!['price','dist','other','fixed','regFixed','extra',...(nt>0?['low','distLow']:[])].every(k=>num(o[k])&&(k==='extra'||o[k]>=0)))return null;
 const variable=vt*(o.price+o.dist+o.other)+nt*(nt>0?o.low+o.distLow+o.other:0),fixed=12*(o.fixed+o.regFixed),total=variable+fixed+o.extra;
 return {variable,fixed,total,month:total/12,unit:total/(vt+nt)};
}
function mount(node,k,stored,onSave){
 const gas=k==='gas';
 let model=stored&&Array.isArray(stored.offers)&&stored.offers.length?structuredClone(stored):{vt:gas?23:null,nt:0,offers:gas?presets():[blank(),blank()]};
 if(gas)model.nt=0;
 const fields=[['name','Dodavatel / nabídka'],['price',gas?'Obchodní cena plynu (Kč/MWh)':'Obchodní cena VT (Kč/MWh)'],...(!gas?[['low','Obchodní cena NT (Kč/MWh)']]:[]),['dist',gas?'Distribuce (Kč/MWh)':'Distribuce VT (Kč/MWh)'],...(!gas?[['distLow','Distribuce NT (Kč/MWh)']]:[]),['other','Ostatní variabilní poplatky (Kč/MWh)'],['fixed','Stálý plat dodavateli (Kč/měs.)'],['regFixed','Stálé regulované platby (Kč/měs.)'],['extra','Další roční náklady / bonus (Kč; bonus záporně)']];
 const value=x=>num(x)?String(x):'';
 function result(){
 const rs=model.offers.map(o=>calculate(o,model.vt,model.nt)),valid=rs.filter(Boolean),min=valid.length?Math.min(...valid.map(r=>r.total)):null,base=rs[0];
 node.querySelector('[data-results]').innerHTML='<div style="overflow:auto"><table class="budget-table"><thead><tr><th>Nabídka</th><th>Ročně</th><th>Průměr/měsíc</th><th>Rozdíl proti první</th></tr></thead><tbody>'+model.offers.map((o,i)=>{const r=rs[i];return '<tr><th>'+esc(o.name)+(r&&r.total===min?' (nejnižší cena)':'')+'</th><td>'+(r?fmt(r.total)+' Kč':'—')+'</td><td>'+(r?fmt(r.month)+' Kč':'—')+'</td><td>'+(r&&base?(r.total>base.total?'+':'')+fmt(r.total-base.total)+' Kč':'—')+'</td></tr>'}).join('')+'</tbody></table></div>'+model.offers.map((o,i)=>rs[i]?'<div style="margin:8px 0"><small>'+esc(o.name)+' · '+fmt(rs[i].total)+' Kč/rok</small><div style="height:16px;border-radius:4px;background:var(--line)"><div style="height:100%;border-radius:4px;background:#27988a;width:'+Math.max(0,Math.min(100,100*rs[i].total/Math.max(1,...valid.map(r=>r.total))))+'%"></div></div></div>':'').join('');
 node.querySelector('[data-warn]').textContent=gas&&num(model.vt)&&(model.vt<=15||model.vt>25)?'Pozor: předvolby odpovídají pásmu nad 15 do 25 MWh. Ověř skutečné přidělené pásmo a uprav distribuci.':'';
 }
 function render(){
 node.innerHTML='<h2>Srovnávač nabídek – '+(gas?'plyn':'elektřina')+'</h2><p class="muted">Všechny ceny včetně DPH. Stejná roční spotřeba pro všechny nabídky. Srovnání nemění aktivní smlouvy ani zálohy.</p><div class="grid"><div><label>Roční spotřeba '+(gas?'plynu':'VT')+' (MWh)</label><input data-cons="vt" type="number" min="0" step="0.001" value="'+value(model.vt)+'"></div>'+(!gas?'<div><label>Roční spotřeba NT (MWh; 0 pro jeden tarif)</label><input data-cons="nt" type="number" min="0" step="0.001" value="'+value(model.nt)+'"></div>':'')+'</div><p class="muted" data-warn></p><div data-results></div><p class="muted">Rozdíl = nabídka minus první nabídka. Měsíční průměr není záloha. Nezadané ceny nejsou nuly.</p>'+model.offers.map((o,i)=>'<details '+(i===0?'open':'')+'><summary>'+esc(o.name||'Nabídka '+(i+1))+'</summary><div class="grid">'+fields.map(([f,l])=>'<div><label>'+esc(l)+'</label><input data-i="'+i+'" data-field="'+f+'" '+(f==='name'?'type="text" maxlength="100"':'type="number" step="0.01" '+(f==='extra'?'':'min="0"'))+' value="'+esc(f==='name'?o[f]:value(o[f]))+'"></div>').join('')+'</div><button type="button" class="danger" data-remove="'+i+'" '+(model.offers.length<=1?'disabled':'')+'>Odebrat nabídku</button></details>').join('')+'<div class="actions"><button type="button" data-add>Přidat nabídku</button>'+(gas?'<button type="button" class="alt" data-preset>Obnovit ČEZ a Innogy</button>':'')+'<button type="button" data-save>Uložit srovnání</button></div>'+(gas?'<p class="muted">Předvolby: GasNet, pásmo nad 15 do 25 MWh, ČEZ 2026 a Innogy 2027. Stálý plat Innogy 157 Kč předpokládán vč. DPH. <a href="https://eru.gov.cz/energeticky-regulacni-vestnik-122026" target="_blank" rel="noopener noreferrer">ERÚ 2027</a> · <a href="https://www.gasnet.cz/pro-obchodniky-a-odberatele/legislativa-a-ceniky/cenik-distribuce" target="_blank" rel="noopener noreferrer">GasNet</a>. Výchozí spotřeba 23 MWh je model.</p>':'<p class="muted">Doplň údaje z faktury včetně jističe, systémových služeb, dalších regulovaných poplatků a daně. POZE zahrň podle platného ceníku; pokud má zvláštní strop, vypočti jej samostatně do dalších ročních nákladů. Neexistující položka = 0.</p>');
 result();
 }
 node.oninput=ev=>{const el=ev.target,d=el.dataset,v=el.value===''?null:Number(el.value);if(d.cons)model[d.cons]=v;else if(d.field)model.offers[+d.i][d.field]=d.field==='name'?el.value:v;else return;result()};
 node.onclick=ev=>{const b=ev.target.closest('button');if(!b)return;if(b.hasAttribute('data-add')){model.offers.push(blank());render();node.querySelector('details:last-of-type')?.setAttribute('open','')}else if(b.hasAttribute('data-remove')){model.offers.splice(+b.dataset.remove,1);render()}else if(b.hasAttribute('data-preset')){if(root.confirm('Nahradit seznam přednastavenými nabídkami?')){model.offers=presets();render()}}else if(b.hasAttribute('data-save'))onSave(structuredClone(model))};
 render();
}
root.NDFCompare={calculate,presets,mount};
})(window);
