const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:800},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);return p;};
 const P=await mk();
 await P.evaluate(async()=>{for(const [a,c,per] of [[1000,"Future Travel","p1"],[500,"General","p2"]]) await put("tx",{uid:uid(),ts:Date.now()-5e6,person:per,type:"Deposit",amount:a,cat:c,note:"seed"});TX=sortTx(await getAll("tx"));setView("plans");});
 await P.waitForTimeout(300);
 // move funds via UI
 await P.click("#moveBtn");await P.waitForTimeout(200);
 await P.selectOption("#mvFrom","Future Travel");await P.selectOption("#mvTo","General");await P.fill("#mvAmt","400");await P.click("#mvGo");await P.waitForTimeout(600);
 let r=await P.evaluate(()=>({ft:planBal("Future Travel"),g:planBal("General"),tot:net(TX),tr:TX.filter(t=>t.type==="Transfer").length,sec:SEC.filter(e=>e.kind==="transfer").length}));
 ok(r.ft===600&&r.g===900&&r.tot===1500&&r.tr===2&&r.sec===1,"move funds "+JSON.stringify(r));
 // prompt after withdrawal (partial)
 await P.evaluate(()=>planPrompt("General"));await P.waitForTimeout(200);
 ok(await P.locator("#ppEdit").count()===1&&await P.locator("#ppMove").count()===1,"prompt shows keep/edit/new/move for plan with money");
 await P.click("#ppEdit");await P.fill("#ppT","5000");await P.fill("#ppD","2027-01-31");await P.click("#ppSave");await P.waitForTimeout(400);
 r=await P.evaluate(()=>{const p=PLANS.find(x=>x.name==="General");return [p.target,p.date]});ok(r[0]===5000&&r[1]==="2027-01-31","keep plan, new amount and date "+r);
 // used up -> close
 await P.evaluate(async()=>{await put("tx",{uid:uid(),ts:Date.now(),person:"p1",type:"Withdrawal",amount:600,cat:"Future Travel",note:"all",appr:{p1:"pin",p2:"pin"}});TX=sortTx(await getAll("tx"));planPrompt("Future Travel");});
 await P.waitForTimeout(200);
 ok(await P.locator("#ppClose").count()===1,"used-up prompt offers close");
 await P.click("#ppClose");await P.waitForTimeout(400);
 r=await P.evaluate(()=>({c:PLANS.find(x=>x.name==="Future Travel").closed,opts:planOpts("General").includes("Future Travel")}));
 ok(r.c===true&&r.opts===false,"plan closed and hidden from picker "+JSON.stringify(r));
 // close with leftover via plan sheet -> move sheet
 await P.evaluate(()=>{setView("plans");});await P.waitForTimeout(200);
 await P.evaluate(()=>moveSheet(PLANS.find(x=>x.name==="Weekly Savings"),true,true));
 // reports with transfers
 r=await P.evaluate(()=>{const c={...CFG0,period:"all",group:"plan",detail:true};const m=repModel(c);return {net:m.net,closing:m.closing,tin:m.tin,tout:m.tout,gs:m.groups.map(g=>[g.label,g.d,g.w,g.x])};});
 ok(r.net===900&&r.tin===400&&r.tout===400,"report totals "+JSON.stringify(r));
 await P.evaluate(()=>{REP.tab="build";setView("report");});await P.waitForTimeout(300);
 ok(await P.locator("#repOut").count()===1,"report renders");
 // undo transfer
 const id=await P.evaluate(()=>TX.find(t=>t.type==="Transfer"&&t.dir==="out").id);
 await P.evaluate(i=>txSheet(TX.find(t=>t.id===i)),id);await P.click("#rev");await P.waitForTimeout(600);
 r=await P.evaluate(()=>({g:planBal("General"),ft:planBal("Future Travel"),tr:TX.filter(t=>t.type==="Transfer").length}));
 ok(r.tr===4&&r.g===500&&r.ft===400,"undo transfer "+JSON.stringify(r));
 // export / import round trip incl. closed plan and transfers
 const [d]=await Promise.all([P.waitForEvent("download"),P.evaluate(()=>exportSync())]);await d.saveAs("/tmp/e2e/s1.csv");
 const Q=await mk();
 await Q.setInputFiles("#fileCsv","/tmp/e2e/s1.csv");await Q.waitForTimeout(600);await Q.click("#imGo");await Q.waitForTimeout(900);
 const a=await P.evaluate(()=>({n:TX.length,net:net(TX),ft:planBal("Future Travel"),g:planBal("General")}));
 const q=await Q.evaluate(()=>({n:TX.length,net:net(TX),ft:planBal("Future Travel"),g:planBal("General"),closed:PLANS.find(x=>x.name==="Future Travel").closed,dirs:TX.filter(t=>t.type==="Transfer").map(t=>t.dir).sort().join()}));
 ok(a.n===q.n&&a.net===q.net&&a.g===q.g&&q.closed===true,"sync round trip with transfers + closed plan "+JSON.stringify(q)+" vs "+JSON.stringify(a));
 // delete transfer pair
 const id2=await P.evaluate(()=>TX.find(t=>t.type==="Transfer").id);
 await P.evaluate(i=>txSheet(TX.find(t=>t.id===i)),id2);await P.click("#delTx");await P.waitForTimeout(700);
 r=await P.evaluate(()=>TX.filter(t=>t.type==="Transfer").length);ok(r===2,"delete removes both sides of a move "+r);
 // render all tabs no errors
 for(const v of ["home","log","add","plans","report","more"]){await P.evaluate(v=>setView(v),v);await P.waitForTimeout(150);}
 console.log("tabs ok");
 await b.close();
})();
