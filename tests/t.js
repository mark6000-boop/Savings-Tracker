const {chromium}=require('playwright');
const URL="http://localhost:8123/index.html";
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const fresh=async()=>{const c=await b.newContext({viewport:{width:390,height:800},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));await p.goto(URL);await p.waitForTimeout(900);return p;};
 const A=await fresh();
 await A.evaluate(async()=>{
  const L=[["Deposit",500,"p1","General",0],["Deposit",300,"p2","Future Travel",1],["Withdrawal",120,"p1","General",2],["Deposit",80.5,"p2","Weekly Savings",3]];
  for(const x of L) await put("tx",{uid:uid(),ts:Date.now()-x[4]*3600e3,person:x[2],type:x[0],amount:x[1],cat:x[3],note:"note, "+x[4]+' "q"',...(x[0]==="Withdrawal"?{appr:{p1:"pin",p2:"recovery"}}:{})});
  TX=sortTx(await getAll("tx"));
 });
 const dl=async(fn,path)=>{const [d]=await Promise.all([A.waitForEvent("download"),A.evaluate(fn)]);await d.saveAs(path);};
 await dl(()=>exportSync(),"/tmp/e2e/sync.csv");
 await dl(()=>{REP.cfg={...CFG0,detail:true,period:"all",group:"month"};REP.last=repModel(REP.cfg);repCsv(REP.last);},"/tmp/e2e/report.csv");
 await dl(()=>{REP.cfg={...CFG0,detail:true,period:"all",group:"none",cols:["date","person","type","plan","amount"]};REP.last=repModel(REP.cfg);repCsv(REP.last);},"/tmp/e2e/report2.csv");
 for(const f of ["sync","report","report2"]){
  const B=await fresh();
  const before=await B.evaluate(()=>TX.length);
  await B.setInputFiles("#fileCsv",`/tmp/e2e/${f}.csv`);
  await B.waitForTimeout(600);
  const go=await B.locator("#imGo").count();
  const toast=await B.evaluate(()=>document.querySelector(".toast")?.textContent||"");
  let after=before;
  if(go){await B.click("#imGo");await B.waitForTimeout(800);after=await B.evaluate(()=>TX.length);}
  const sum=await B.evaluate(()=>({n:TX.length,p:PLANS.map(p=>p.name),w:TX.filter(t=>t.type==="Withdrawal").map(t=>[t.amount,JSON.stringify(t.appr)]),tot:net(TX)}));
  console.log(f,"| importBtn:",go,"| toast:",toast,"| before/after:",before,after,JSON.stringify(sum));
 }
 await b.close();
})();
