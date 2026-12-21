const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const c=await b.newContext({viewport:{width:390,height:800},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept("test reason"));
 await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);
 await p.evaluate(async()=>{await put("tx",{uid:uid(),ts:Date.now()-1e6,person:"p1",type:"Deposit",amount:1000,cat:"Weekly Savings",note:"seed"});TX=sortTx(await getAll("tx"));window.requireAuth=async()=>({p1:"pin",p2:"pin"});window.withdrawAuth=async()=>({p1:"pin",p2:"pin"});addState().type="Withdrawal";addState().who="p1";addState().cat="Weekly Savings";setView("add");});
 await p.waitForTimeout(300);await p.fill("#amt","300");await p.click("#save");await p.waitForTimeout(1500);
 ok(await p.locator("#elAdd").count()===1,"envelope sheet opens after withdrawal: "+await p.evaluate(()=>document.querySelector(".sheet h3")?.textContent));
 // line 1 no-receipt category
 await p.selectOption("#elCat","Jeepney fare");await p.fill("#elAmt","120");await p.click("#elAdd");await p.waitForTimeout(500);
 // line 2 food, later
 await p.selectOption("#elCat","Food");await p.fill("#elAmt","100");await p.fill("#elPay","Mang Inasal");await p.click("#elAdd");await p.waitForTimeout(500);
 // line 3 food with photo
 await p.selectOption("#elCat","Food");await p.fill("#elAmt","50");await p.setInputFiles("#elFile","tests/r.png");await p.click("#elAdd");await p.waitForTimeout(900);
 let r=await p.evaluate(()=>{const e=ENV[0];return {n:e.lines.length,rc:e.lines.map(l=>l.rc),diff:envDiff(e),st:envState(e),h:e.lines[2].rh?.length}});
 ok(r.n===3&&r.rc.join()==="none,pending,have"&&r.diff===30&&r.st==="open"&&r.h===64,"lines + receipt statuses "+JSON.stringify(r));
 // no-receipt without reason blocked, then with reason
 await p.selectOption("#elCat","Bills");await p.fill("#elAmt","10");await p.selectOption("#elMode","none");await p.click("#elAdd");await p.waitForTimeout(300);
 ok(await p.evaluate(()=>ENV[0].lines.length)===3,"no-receipt line needs a reason");
 await p.fill("#elWhy","Paid at market stall");await p.click("#elAdd");await p.waitForTimeout(500);
 r=await p.evaluate(()=>ENV[0].lines[3].rc+"|"+ENV[0].lines[3].waive);ok(r==="waived|Paid at market stall","waived line "+r);
 // view receipt + fingerprint
 await p.click("[data-vr]");await p.waitForTimeout(400);
 ok((await p.evaluate(()=>document.querySelector(".sheet").innerText)).includes("Fingerprint matches"),"receipt viewer verifies fingerprint");
 await p.click("#rcBack");await p.waitForTimeout(300);
 // void the waived 10
 await p.locator("[data-vo]").nth(3).click();await p.waitForTimeout(500);
 r=await p.evaluate(()=>({v:ENV[0].lines[3].void,diff:envDiff(ENV[0])}));ok(r.v===true&&r.diff===30,"void with reason "+JSON.stringify(r));
 // return 30 to General
 await p.selectOption("#rtPlan","General");await p.click("#rtGo");await p.waitForTimeout(700);
 r=await p.evaluate(()=>({diff:envDiff(ENV[0]),st:envState(ENV[0]),gen:planBal("General"),tot:net(TX),ret:TX.filter(t=>t.ret).length}));
 ok(r.diff===0&&r.st==="pending"&&r.gen===30&&r.tot===730&&r.ret===1,"return unspent to another plan "+JSON.stringify(r));
 // attach receipt later -> ok
 await p.evaluate(async()=>{const e=ENV[0],l=e.lines[1];await attachPhoto(e,l,"data:image/jpeg;base64,AAAA");await saveEnv(e);});
 ok(await p.evaluate(()=>envState(ENV[0]))==="ok","state ok after receipt attached");
 // chain intact then tamper
 let ch=await p.evaluate(()=>chainStatus());ok(ch.ok&&ch.n>=6,"chain intact "+JSON.stringify(ch));
 await p.evaluate(async()=>{const a=await getAll("sec");const t=a.find(x=>x.kind==="env_line");t.detail="edited";await put("sec",t);});
 ch=await p.evaluate(()=>chainStatus());ok(!ch.ok,"tamper detected "+JSON.stringify(ch));
 // restore the chain for later steps is not needed. Missing receipt alert
 await p.evaluate(async()=>{const e=ENV[0];e.lines[1].rc="pending";e.ts=Date.now()-5*864e5;await saveEnv(e);NOTIFS.fired={};await checkReceipts();});
 r=await p.evaluate(()=>({st:envState(ENV[0]),n:NOTIFS.list.filter(x=>x.kind==="receipt").length}));ok(r.st==="missing"&&r.n===1,"missing receipt + alert "+JSON.stringify(r));
 // delete guard
 const id=await p.evaluate(()=>TX.find(t=>t.wid&&t.type==="Withdrawal").id);
 await p.evaluate(i=>{closeSheet();txSheet(TX.find(t=>t.id===i))},id);await p.click("#delTx");await p.waitForTimeout(400);
 ok(await p.evaluate(()=>TX.some(t=>t.wid&&t.type==="Withdrawal")),"cannot delete withdrawal that has spending lines");
 // audit tab + csv + home card + settings
 await p.evaluate(()=>{closeSheet();REP.tab="aud";setView("report")});await p.waitForTimeout(400);
 ok((await p.locator("#view").innerText()).includes("Receipt coverage"),"audit tab renders");
 const [d]=await Promise.all([p.waitForEvent("download"),p.click("#audCsv")]);await d.saveAs("/tmp/e2e/audit.csv");
 for(const v of ["home","log","add","plans","report","more"]){await p.evaluate(v=>setView(v),v);await p.waitForTimeout(150);}
 // backup & restore incl env + receipts
 const [d2]=await Promise.all([p.waitForEvent("download"),p.evaluate(()=>exportJson())]);await d2.saveAs("/tmp/e2e/bk.json");
 const bk=JSON.parse(require("fs").readFileSync("/tmp/e2e/bk.json","utf8"));ok(bk.env.length===1&&bk.rcpt.length===2&&bk.v===3,"backup has envelopes and receipts "+bk.env.length+"/"+bk.rcpt.length);
 const c2=await b.newContext({viewport:{width:390,height:800}});const q=await c2.newPage();q.on("pageerror",e=>console.log("PAGEERR2",e.message));q.on("dialog",d=>d.accept());
 await q.goto("http://localhost:8123/index.html");await q.waitForTimeout(900);
 await q.setInputFiles("#fileIn","/tmp/e2e/bk.json");await q.waitForTimeout(1500);
 r=await q.evaluate(async()=>({env:ENV.length,rc:(await getAll("rcpt")).length,tx:TX.length,net:net(TX)}));ok(r.env===1&&r.rc===2&&r.tx===3&&r.net===730,"restore brings back envelopes/receipts "+JSON.stringify(r));
 await b.close();
})();
