const {chromium}=require('playwright');
const fs=require("fs");const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:900},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);return p;};
 const A=await mk();
 await A.evaluate(async()=>{for(const [a,c] of [[1234.5,"General"],[800,"Future Travel"]]) await put("tx",{uid:uid(),ts:Date.now()-1e6,person:"p1",type:"Deposit",amount:a,cat:c,note:"secret-note"});TX=sortTx(await getAll("tx"));S.encFiles=true;await saveSettings();});
 // encrypted backup
 const exportEnc=async(fn,path)=>{const dl=A.waitForEvent("download");await A.evaluate(fn);await A.waitForSelector("#ph1");await A.fill("#ph1","correct horse battery");await A.fill("#ph2","correct horse battery");await A.click("#phOk");const d=await dl;await d.saveAs(path);};
 await exportEnc(()=>{exportJson()},"/tmp/e2e/enc.svenc");
 const raw=fs.readFileSync("/tmp/e2e/enc.svenc","utf8");
 ok(raw.startsWith('{"enc":"sv1"')&&!raw.includes("secret-note")&&!raw.includes("1234"),"backup file is encrypted (no readable notes or amounts)");
 // short passphrase rejected
 await A.evaluate(()=>{exportJson()});await A.waitForSelector("#ph1");await A.fill("#ph1","short");await A.fill("#ph2","short");await A.click("#phOk");
 ok((await A.locator("#phErr").textContent()).includes("at least 8"),"short passphrase rejected");await A.evaluate(()=>closeSheet());
 // restore: wrong then right passphrase
 const B=await mk();await B.setInputFiles("#fileIn","/tmp/e2e/enc.svenc");await B.waitForSelector("#ph1");await B.fill("#ph1","wrong passphrase!");await B.click("#phOk");await B.waitForTimeout(800);
 ok(await B.evaluate(()=>TX.length)===0,"wrong passphrase restores nothing");
 await B.setInputFiles("#fileIn","/tmp/e2e/enc.svenc");await B.waitForSelector("#ph1");await B.fill("#ph1","correct horse battery");await B.click("#phOk");await B.waitForTimeout(2000);
 ok(await B.evaluate(()=>TX.length===2&&net(TX)===2034.5),"correct passphrase restores everything");
 // encrypted sync file round trip
 await exportEnc(()=>{exportSync()},"/tmp/e2e/sync.svenc");
 const C=await mk();await C.setInputFiles("#fileCsv","/tmp/e2e/sync.svenc");await C.waitForSelector("#ph1");await C.fill("#ph1","correct horse battery");await C.click("#phOk");await C.waitForSelector("#imGo");await C.click("#imGo");await C.waitForTimeout(1000);
 ok(await C.evaluate(()=>TX.length===2&&net(TX)===2034.5),"encrypted sync file imports on another phone");
 // undo bar
 await C.evaluate(()=>{addState().type="Deposit";addState().who="p1";addState().cat="General";setView("add")});await C.waitForTimeout(300);await C.fill("#amt","75");await C.click("#save");await C.waitForTimeout(600);
 ok(await C.locator("#undoBtn").isVisible(),"undo bar appears after saving a deposit");
 await C.click("#undoBtn");await C.waitForTimeout(600);
 let r=await C.evaluate(async()=>({n:TX.length,net:net(TX),undo:SEC.some(e=>e.kind==="undo"),chain:(await chainStatus()).ok}));
 ok(r.n===2&&r.net===2034.5&&r.undo&&r.chain,"undo removes the deposit, is logged, chain intact "+JSON.stringify(r));
 // lock + cover
 await C.evaluate(async()=>{await setPin("p1","1234");await setRecovery("p1","Q?","a");S.lockMin=1;await saveSettings();hiddenAt=Date.now()-120000;checkLock();});await C.waitForTimeout(300);
 ok(await C.locator("#lock").isVisible(),"app locks after being away");
 await C.fill("#lkPw","nope");await C.click("#lkOk");await C.waitForTimeout(600);ok((await C.locator("#lkErr").textContent()).includes("not correct"),"wrong password stays locked");
 await C.fill("#lkPw","1234");await C.click("#lkOk");await C.waitForTimeout(600);ok(!(await C.locator("#lock").isVisible()),"correct password unlocks");
 await C.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});document.dispatchEvent(new Event("visibilitychange"));});
 ok(await C.evaluate(()=>getComputedStyle(document.getElementById("cover")).display)==="flex","cover hides the app in recent apps");
 await C.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>false});document.dispatchEvent(new Event("visibilitychange"));});
 // health check
 await C.evaluate(()=>{S.lockMin=0;});
 let hc=await C.evaluate(()=>healthChecks());ok(hc.every(x=>x.st!=="fail"),"health check: no failures on clean data ("+hc.filter(x=>x.st==="warn").length+" warnings)");
 await C.evaluate(async()=>{await put("tx",{uid:uid(),ts:Date.now(),person:"p1",type:"Deposit",amount:5,cat:"Ghost plan",note:"x"});await put("rcpt",{eid:"e",lid:"l",data:"data:image/jpeg;base64,AAAA",hash:"bad",ts:Date.now()-800*864e5});TX=sortTx(await getAll("tx"));});
 hc=await C.evaluate(()=>healthChecks());ok(hc.filter(x=>x.st==="fail").map(x=>x.t).join("|").includes("belongs to a plan")&&hc.some(x=>x.st==="fail"&&x.t.includes("photos")),"health check catches orphan entry and altered photo");
 await C.evaluate(()=>{setView("more")});await C.waitForTimeout(300);await C.click("#set-tab-privacy");await C.waitForTimeout(300);await C.click("#health");await C.waitForTimeout(2500);
 ok((await C.locator("#sheet").innerText()).includes("failed"),"health check sheet shows results");await C.evaluate(()=>closeSheet());
 // escape closes sheet, privacy sheet
 await C.click("#privInfo");await C.waitForTimeout(600);ok((await C.locator("#sheet").innerText()).includes("Receipt photos"),"privacy sheet with data inventory");await C.keyboard.press("Escape");await C.waitForTimeout(300);
 ok(!(await C.locator("#sheetBg").evaluate(e=>e.classList.contains("show"))),"Escape closes sheets");
 // purge old photos
 await C.evaluate(()=>{window.requireAuth=async()=>({p1:"pin"})});await C.evaluate(()=>purgePhotos(365));await C.waitForTimeout(800);
 ok(await C.evaluate(async()=>(await getAll("rcpt")).length)===0,"old receipt photos purged and logged: "+await C.evaluate(()=>SEC.some(e=>e.kind==="photos_purged")));
 // a11y: labels linked
 for(const v of ["add","more","plans","report"]){await C.evaluate(v=>setView(v),v);await C.waitForTimeout(250);}
 await C.evaluate(()=>setView("add"));await C.waitForTimeout(300);
 r=await C.evaluate(()=>{const ls=[...document.querySelectorAll("#view label[for]")];return {linked:ls.length,broken:ls.filter(l=>!document.getElementById(l.htmlFor)).length,dlg:document.getElementById("sheet").getAttribute("role"),live:document.getElementById("toast").getAttribute("aria-live")}});
 ok(r.linked>=3&&r.broken===0&&r.dlg==="dialog"&&r.live==="polite","labels linked to fields, dialog and live-region roles "+JSON.stringify(r));
 await b.close();
})();
