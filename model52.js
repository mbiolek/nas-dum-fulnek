(function(global){
const ok=Number.isFinite,day=86400000,H=3600000,median=a=>a.length?[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)]:null
function intervals(rows){
 let prev=null,res=[]
 for(let a of rows.filter(x=>ok(x[1])&&ok(Date.parse(x[0]))).sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]))){
 if(prev){const t=Date.parse(a[0]),hours=(t-Date.parse(prev[0]))/H,r=(a[1]-prev[1])/hours
 if(hours>=.45&&hours<=4&&Math.abs(r)<=1.5)res.push({r,t,hours})}
 prev=a
 }return res
}
function learn(room,manual,weather=[],fires=[]){
 const raw=manual.map(x=>[x.dt,x.living]),past=manual.filter(x=>ok(x.out)).map(x=>[Date.parse(x.dt),x.out])
 const tempAt=t=>median([...past,...weather].filter(a=>Math.abs(a[0]-t)<2*H&&ok(a[1])).map(a=>a[1]))
 const points=(a)=>intervals(a).filter(x=>!fires.some(t=>t<=x.t&&t+4*H>x.t-x.hours*H)).map(x=>({...x,out:tempAt(x.t)}))
 return {prizemi:[...points(raw),...points(room.prizemi||[])],patro:points(room.patro||[])}
}
function plan({learned,now,arrival,goal,actual,out,forecast,lower,moist}){
 if(![goal,out,arrival,now,lower,...actual].every(ok)||actual.length!==2||arrival<=now||moist==null)return {why:'Chybí aktuální teploty, vlhkost nebo platný čas návratu.'}
 if(moist>=70)return {why:'Vysoká vlhkost. Neprohlubujte útlum bez kontroly domu.'}
 const remain=(arrival-now)/H,ft=forecast.filter(([t,v])=>ok(v)&&t>=now&&t<=arrival).map(r=>r[1])
 const ambient=ft.length?(out+median(ft))/2:out
 let lead=0
 for(let [i,key] of ['prizemi','patro'].entries()){
 const a=learned[key].filter(x=>ok(x.out)&&Math.abs(x.out-ambient)<=6)
 const hot=a.filter(x=>x.r>.04),cold=a.filter(x=>x.r<-.04)
 if(hot.length<4||cold.length<4||new Set(a.map(x=>Math.floor(x.t/day))).size<3)return {why:'Pro každé patro potřebuji alespoň čtyři růsty a čtyři poklesy za srovnatelného počasí a tři dny historie.'}
 const heat=median(hot.map(x=>x.r)),cool=-median(cold.map(x=>x.r))
 const wait=Math.max(0,(actual[i]-lower)/cool)
 const duration=Math.max(0,(goal-Math.min(actual[i],lower))/heat > 0 ? Math.min((goal-Math.min(actual[i],lower))/heat,(goal-actual[i]+remain*cool)/(heat+cool)):0)
 lead=Math.max(lead,duration,wait===0?Math.max(0,goal-actual[i])/heat:0)
 }
 return {start:arrival-lead*H,lead,weather:ft.length>0,ambient}
}
function budget(c,meter,manual,now=Date.now(),months=[],daily=[]){
 const start=Date.parse(c.start),end=Date.parse(c.end),budget=c.advance*12
 if(!ok(start)||!ok(end)||end<=start||Math.abs((end-start)/day-365)>2)return {error:'Vyberte roční období. Konec je první den dalšího období.'}
 const base={budget},tariff=[c.price,c.delivery,c.fixed,c.vat,c.factor,c.reserve].every(ok)&&c.factor>0&&c.price+c.delivery>0
 const rows=meter.filter(x=>ok(x.value)&&Date.parse(x.dt)>=start&&Date.parse(x.dt)<=Math.min(now,end)).sort((a,b)=>Date.parse(a.dt)-Date.parse(b.dt))
 const first=rows[0],last=rows.at(-1),delta=rows.length>1&&rows.every((r,i)=>!i||r.value>=rows[i-1].value)?last.value-first.value:null
 const exact=ok(delta)&&first.dt.slice(0,10)===c.start
 let a=manual.filter(x=>ok(x.heat)&&ok(x.water)&&Date.parse(x.dt)<=now).sort((x,y)=>Date.parse(x.dt)-Date.parse(y.dt))
 let pairs=[]
 for(let j=1;j<a.length;j++){
 let l=a[j-1],r=a[j],days=(Date.parse(r.dt)-Date.parse(l.dt))/day
 if(days>=.35&&days<=5&&r.heat>=l.heat&&r.water>=l.water){
 let out=median(manual.filter(x=>x.dt>=l.dt&&x.dt<=r.dt&&ok(x.out)).map(x=>x.out))
 if(ok(out))pairs.push([(r.heat-l.heat)/days/Math.max(1,18-out),(r.water-l.water)/days])
 }}
 for(const x of daily)if([x.outside,x.heat,x.water].every(ok)&&x.heat>=0&&x.water>=0&&x.outside<17)pairs.push([x.heat/(18-x.outside),x.water])
 const slope=median(pairs.map(r=>r[0])),baseWater=median(pairs.map(r=>r[1]))
 const series=[]
 let total=0,weight=0
 for(let t=start;t<end;t+=day){
 const d=new Date(t),m=d.getUTCMonth(),idx=(m-new Date(start).getUTCMonth()+12)%12
 // Editable seasonal scenario, not an observed climate normal
 const ambient=ok(c.temps?.[m])?c.temps[m]:9-10*Math.cos(2*Math.PI*m/12)
 const k=ok(slope)?slope*Math.max(0,18-ambient)+baseWater:null
 const s=series[idx]??={m,estimate:0,weight:0,actual:null}
 if(ok(k)){s.estimate+=k;total+=k;if(!exact||t>=Date.parse(last.dt))weight+=k}
 s.weight+=ok(k)?k:Math.max(0,18-ambient)+2
 }
 for(const r of months){let d=new Date(r.a),v=series.find(x=>x.m===d.getMonth());if(v&&+d>=start&&+d<end&&r.n>=2&&!r.reset&&ok(r.total))v.actual=r.total}
 const sum=series.reduce((v,s)=>v+s.weight,0)
 for(let s of series){s.limit=(budget-c.reserve)*s.weight/sum;if(!ok(slope))s.estimate=null}
 const info={slope,baseWater,...base,series,delta,exact,pairs:pairs.length,tariff,first,last}
 if(!tariff)return info
 const price=(c.price+c.delivery)*(1+c.vat/100),fixed=c.fixed*(1+c.vat/100)
 const used=ok(delta)?delta*c.factor:null
 const cost=exact?used*price+fixed*12*(Date.parse(last.dt)-start)/(end-start):null
 const expected=ok(slope)?((exact?used:0)+weight)*price+fixed*12:null
 const kwh=exact?Math.max(0,(budget-c.reserve-fixed*12)/price-used):null
 return {...info,price,used,cost,expected,kwh,m3:ok(kwh)?kwh/c.factor:null,left:ok(cost)?budget-c.reserve-cost:null,save:ok(expected)?Math.max(0,expected-budget+c.reserve):null}
}
global.FulnekModel={learn,intervals,plan,budget,median}
})(globalThis)