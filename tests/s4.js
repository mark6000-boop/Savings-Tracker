const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const c=await b.newContext({viewport:{width:390,height:800},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());
 await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);
 const snaps=()=>p.evaluate(async()=>(await getAll("bak")).map(x=>x.kind));
 ok((await snaps()).length===0,"no snapshot on an empty fresh app");
 await p.evaluate(async()=>{window.requireAuth=async()=>({p1:"pin",p2:"pin"});window.withdrawAuth=async()=>({p1:"pin",p2:"pin"});for(const [a,per] of [[500,"p1"],[250,"p2"]]) await put("tx",{uid:uid(),ts:Date.now()-1e6,person:per,type:"Deposit",amount:a,cat:"General",note:"d"+a});TX=sortTx(await getAll("tx"));await put("rcpt",{eid:"x",lid:"y",data:"data:image/jpeg;base64,AAAA",hash:"h",ts:1});S.bakLast=0;render();});
 await p.waitForTimeout(1200);
 let k=await snaps();ok(k.join()==="auto","first automatic snapshot with data: "+k);
 ok(await p.locator("#bakCopy").count()>=1,"home shows 'save a copy' banner");
 await p.evaluate(()=>render());await p.waitForTimeout(500);ok((await snaps()).length===1,"no second snapshot within 10 days");
 await p.evaluate(async()=>{S.bakLast=Date.now()-11*864e5;await saveSettings();render();});await p.waitForTimeout(1000);
 ok((await snaps()).length===2,"new automatic snapshot after 10 days");
 await p.evaluate(async()=>{for(let i=0;i<8;i++)await takeSnapshot("manual");});
 k=await snaps();ok(k.length===6,"keeps latest 6 of auto/manual: "+k.length);
 // settings list
 await p.evaluate(()=>setView("more"));await p.waitForTimeout(400);
 await p.click("#set-tab-backups");await p.waitForTimeout(400);
 ok((await p.locator("[data-bkr]").count())===6,"settings lists snapshots with Restore");
 // damage data then restore from a snapshot via UI
 await p.evaluate(async()=>{await del("tx",TX[0].id);TX=sortTx(await getAll("tx"));});
 ok(await p.evaluate(()=>TX.length)===1,"data damaged (1 entry left)");
 await p.locator("[data-bkr]").first().click();await p.waitForTimeout(1800);
 let r=await p.evaluate(async()=>({tx:TX.length,net:net(TX),rc:(await getAll("rcpt")).length,kinds:(await getAll("bak")).map(x=>x.kind)}));
 ok(r.tx===2&&r.net===750&&r.rc===1&&r.kinds.includes("before restore"),"restore from snapshot keeps photos and makes a safety backup "+JSON.stringify(r));
 // erase keeps a safety snapshot; restore it
 await p.evaluate(()=>{SET.tab="overview";SET.q="";setView("more")});await p.waitForTimeout(300);await p.click("#set-tab-danger");await p.waitForTimeout(300);await p.click("#reset");await p.waitForTimeout(2000);
 r=await p.evaluate(async()=>({tx:TX.length,kinds:(await getAll("bak")).map(x=>x.kind)}));
 ok(r.tx===0&&r.kinds.includes("before erase"),"erase leaves a safety snapshot "+JSON.stringify(r.kinds));
 await p.evaluate(()=>{window.requireAuth=async()=>({p1:"pin",p2:"pin"});window.withdrawAuth=async()=>({p1:"pin",p2:"pin"});setView("more")});await p.waitForTimeout(400);
 await p.click("#set-tab-backups");await p.waitForTimeout(400);
 const id=await p.evaluate(async()=>(await getAll("bak")).find(x=>x.kind==="before erase").id);
 await p.locator(`[data-bkr="${id}"]`).click();await p.waitForTimeout(1800);
 ok(await p.evaluate(()=>net(TX))===750,"recovered everything after erase");
 // copy to outside app (download fallback)
 await p.evaluate(()=>{SET.tab="overview";SET.q="";setView("more")});await p.waitForTimeout(300);
 await p.click("#set-tab-backups");await p.waitForTimeout(400);
 const [d]=await Promise.all([p.waitForEvent("download"),p.click("#bakCopy")]);await d.saveAs("/tmp/e2e/copy.json");
 const j=JSON.parse(require("fs").readFileSync("/tmp/e2e/copy.json","utf8"));ok(j.app==="savings-tracker"&&j.tx.length===2&&Array.isArray(j.rcpt),"copy file valid, includes photos");
 ok(await p.evaluate(()=>!S.copyDue&&!!S.copyLast),"copy reminder cleared");
 // toggle
 await p.click("#bakTog");await p.waitForTimeout(300);ok(await p.evaluate(()=>S.autoBak===false),"can switch automatic backups off");
 for(const v of ["home","log","add","plans","report","more"]){await p.evaluate(v=>setView(v),v);await p.waitForTimeout(150);}
 await b.close();
})();
