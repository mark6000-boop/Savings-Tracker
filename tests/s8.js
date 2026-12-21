const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:900},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);return p;};
 // legacy two-person PINs (digits, no per-character data) still work and get upgraded
 const p=await mk();
 await p.evaluate(async()=>{for(const id of ["p1","p2"]){await setPin(id,id==="p1"?"1234":"987654");await setRecovery(id,"Q for "+id+"?","a"+id);delete AUTH[id].cp;delete AUTH[id].cs;delete AUTH[id].pl;}await saveAuth();
  await put("tx",{uid:uid(),ts:Date.now()-1e6,person:"p1",type:"Deposit",amount:900,cat:"General",note:"seed"});TX=sortTx(await getAll("tx"));addState().type="Withdrawal";addState().who="both";setView("add")});
 await p.waitForTimeout(300);await p.fill("#amt","100");await p.click("#save");await p.waitForTimeout(700);
 ok(await p.locator("#in-p1").count()===1&&(await p.locator("#blk-p1 label").textContent()).includes("password"),"legacy PIN asks for the full password");
 await p.fill("#in-p1","1234");await p.fill("#in-p2","987654");await p.click("#apOk");await p.waitForTimeout(1800);
 const r=await p.evaluate(()=>({cp1:!!AUTH.p1.cp,cp2:!!AUTH.p2.cp,w:TX.filter(t=>t.type==="Withdrawal").length,tot:net(TX)}));
 ok(r.cp1&&r.cp2&&r.w===2&&r.tot===700,"legacy people upgraded after one full entry; 'Both' = 2 records "+JSON.stringify(r));
 await p.evaluate(()=>{closeSheet();closeSheet();});
 // now random pieces: next withdrawal asks for 2 characters each
 await p.evaluate(()=>{addState().type="Withdrawal";addState().who="p1";setView("add")});await p.waitForTimeout(300);await p.fill("#amt","10");await p.click("#save");await p.waitForTimeout(700);
 ok((await p.locator("#blk-p1 label").textContent()).includes("characters of your"),"after the upgrade it asks for 2 random characters");
 await p.evaluate(()=>closeSheet());
 // sync with a third person: export from a 3-person phone, import on a 2-person phone
 await p.evaluate(async()=>{S.ids=[...S.ids,"p3"];S.names={...S.names,p3:"Lola"};A("p3");await saveSettings();await put("tx",{uid:uid(),ts:Date.now()-5e5,person:"p3",type:"Deposit",amount:250,cat:"General",note:"from lola"});TX=sortTx(await getAll("tx"));});
 const [d]=await Promise.all([p.waitForEvent("download"),p.evaluate(()=>exportSync())]);await d.saveAs("/tmp/e2e/p3.csv");
 const q=await mk();await q.setInputFiles("#fileCsv","/tmp/e2e/p3.csv");await q.waitForTimeout(600);await q.click("#imGo");await q.waitForTimeout(1200);
 const s=await q.evaluate(()=>({ids:S.ids.join(),name:nameOf("p3"),n:TX.length,lola:net(TX.filter(t=>t.person==="p3")),tot:net(TX)}));
 ok(s.ids==="p1,p2,p3"&&s.name==="Lola"&&s.lola===250&&s.n===4,"import adds the third person and their entries "+JSON.stringify(s));
 for(const v of ["home","log","add","plans","report","more"]){await q.evaluate(v=>setView(v),v);await q.waitForTimeout(150);}
 await q.screenshot({path:"/tmp/e2e/people_home.png"});
 await b.close();
})();
