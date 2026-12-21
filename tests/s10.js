const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b};
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const mk=async(scheme="light")=>{const c=await b.newContext({viewport:{width:390,height:900},colorScheme:scheme});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());
  p.on("console",m=>{if(/Content Security Policy|violat/i.test(m.text()))console.log("CSP-CONSOLE",m.text().slice(0,160));});
  await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);return p;};
 const p=await mk();
 // exact money: 10,000 random centavo entries
 const t0=Date.now();
 const r=await p.evaluate(async()=>{
   let seed=12345;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
   const names=["p1","p2"],cats=PLANS.map(x=>x.name);let cents=0;
   const db_=db.transaction("tx","readwrite").objectStore("tx");
   const batch=[];
   for(let i=0;i<10000;i++){const c=1+Math.floor(rnd()*99999),dep=rnd()<0.7,amt=c/100;cents+=dep?c:-c;
     batch.push({uid:uid(),ts:Date.now()-i*36e5,person:names[i%2],type:dep?"Deposit":"Withdrawal",amount:amt,cat:cats[i%cats.length],note:"n"+i,...(dep?{}:{appr:{p1:"pin",p2:"pin"}})});}
   await new Promise((res,rej)=>{const t=db.transaction("tx","readwrite"),s=t.objectStore("tx");batch.forEach(x=>s.put(x));t.oncomplete=res;t.onerror=rej;});
   TX=sortTx(await getAll("tx"));
   const naive=TX.reduce((a,t)=>a+(t.type==="Deposit"?1:-1)*t.amount,0);
   return {n:TX.length,exact:cents/100,net:net(TX),naiveDrift:Math.abs(naive-cents/100)};
 });
 ok(r.net===r.exact,"10,000 entries: total equals exact centavo sum "+JSON.stringify(r));
 // performance
 const T=await p.evaluate(async()=>{const tm=async(f)=>{const s=performance.now();await f();return Math.round(performance.now()-s)};
   const o={};o.home=await tm(()=>renderHome());o.log=await tm(()=>renderLog());o.logRows=document.querySelectorAll("#view .item").length;
   o.report=await tm(()=>{REP.cfg={...CFG0,period:"all",group:"month",detail:true};REP.tab="build";renderReport()});
   o.audit=await tm(()=>{const m=repModel({...CFG0,period:"all",group:"plan"});return m});
   o.logSec20=await tm(async()=>{for(let i=0;i<20;i++)await logSec("test","","perf "+i)});
   o.health=await tm(()=>healthChecks());o.snapshot=await tm(()=>takeSnapshot("manual"));return o;});
 console.log("timings(ms):",JSON.stringify(T));
 ok(T.home<400&&T.log<600&&T.logRows<=160&&T.report<1500&&T.logSec20<4000,"fast enough with 10,000 entries");
 const t1=Date.now();await p.reload();await p.waitForFunction(()=>typeof TX!=="undefined"&&TX.length>=10000,null,{timeout:20000});console.log("cold load with 10,000 entries (ms):",Date.now()-t1);
 // contrast
 const rows=[];
 for(const scheme of ["light","dark"]) for(const pal of ["teal","rose","lavender","sunset","ocean","cocoa"]){
   const q=await mk(scheme);
   const v=await q.evaluate(async(pal)=>{S.pal=pal;applyTheme();const cs=getComputedStyle(document.documentElement),g=n=>cs.getPropertyValue(n).trim();
     const rgb=(h)=>{const m=h.replace("#","");const f=m.length===3?m.split("").map(x=>x+x).join(""):m;return [0,2,4].map(i=>parseInt(f.slice(i,i+2),16))};
     return {muted:rgb(g("--muted")),card:rgb(g("--card")),ink:rgb(g("--ink")),bg:rgb(g("--bg")),acc:rgb(g("--accent")),accInk:rgb(g("--accent-ink")),p1:rgb(g("--p1")),p2:rgb(g("--p2")),dep:rgb(g("--dep")),wd:rgb(g("--wd"))}},pal);
   rows.push([scheme,pal,ratio(v.muted,v.card),ratio(v.ink,v.card),ratio(v.accInk,v.acc),ratio(v.p1,v.card),ratio(v.p2,v.card),ratio(v.dep,v.card),ratio(v.wd,v.card),ratio(v.muted,v.bg)]);
   await q.context().close();
 }
 const low=[];rows.forEach(r=>{const names=["muted/card","ink/card","button text","p1/card","p2/card","deposit","withdrawal","muted/bg"];r.slice(2).forEach((x,i)=>{if(x<(i===0||i===7?4.5:i===3||i===4?3:4.5))low.push(`${r[0]}-${r[1]} ${names[i]} ${x.toFixed(2)}`)})});
 console.log(low.length?"LOW CONTRAST: "+low.join("; "):"contrast OK on all palettes");
 await b.close();
})();
