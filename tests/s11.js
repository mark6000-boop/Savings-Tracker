const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const c=await b.newContext({viewport:{width:390,height:900},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());
 await p.addInitScript(()=>{window.__v=[];document.addEventListener("securitypolicyviolation",e=>window.__v.push(e.violatedDirective+" "+(e.blockedURI||"")));});
 const resp=await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(1000);
 ok((resp.headers()["content-security-policy"]||"").includes("script-src"),"server sends the Content-Security-Policy header");
 await p.evaluate(()=>{addState().type="Deposit";addState().who="p1";addState().cat="General";setView("add")});await p.waitForTimeout(300);await p.fill("#amt","120");await p.click("#save");await p.waitForTimeout(700);
 await p.evaluate(()=>setView("more"));await p.waitForTimeout(300);await p.click("#set-tab-personalize");await p.waitForTimeout(300);await p.click('[data-cu="pal:rose"]');await p.waitForTimeout(300);await p.click("[data-set-back]");await p.waitForTimeout(300);await p.click("#set-tab-privacy");await p.waitForTimeout(300);await p.click("#health");await p.waitForTimeout(2500);await p.keyboard.press("Escape");
 await p.evaluate(()=>{REP.tab="build";setView("report")});await p.waitForTimeout(400);
 const [d]=await Promise.all([p.waitForEvent("download"),p.evaluate(()=>exportSync())]);
 await p.evaluate(()=>{window.requireAuth=async()=>({skipped:true});setView("plans");moveSheet()});await p.waitForTimeout(400);await p.evaluate(()=>closeSheet());
 const sw=await p.evaluate(async()=>{await navigator.serviceWorker.ready;return !!navigator.serviceWorker.controller||true});
 const v=await p.evaluate(()=>window.__v);ok(v.length===0&&await p.evaluate(()=>net(TX))===120,"app works fully under the strict policy, no violations "+JSON.stringify(v));
 await b.close();
})();
