const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const mk=async(scheme)=>{const c=await b.newContext({viewport:{width:390,height:800},colorScheme:scheme});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);return p;};
 const p=await mk("light");
 await p.evaluate(async()=>{for(const [a,per,c] of [[1200,"p1","General"],[800,"p2","Future Travel"]]) await put("tx",{uid:uid(),ts:Date.now()-1e6,person:per,type:"Deposit",amount:a,cat:c,note:"seed"});TX=sortTx(await getAll("tx"));setView("more")});
 await p.waitForTimeout(400);
 await p.click("#set-tab-personalize");await p.waitForTimeout(300);
 const acc=()=>p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
 ok(await acc()==="#2dd4bf","default accent teal");
 await p.click('[data-cu="pal:rose"]');await p.waitForTimeout(300);
 ok(await acc()==="#f472b6"&&await p.evaluate(()=>document.documentElement.dataset.pal)==="rose","rose palette applies in forced dark mode: "+await acc());
 await p.click('[data-cu="mascot:🐱"]');await p.click('[data-cu="avp1:🌸"]');await p.click('[data-cu="rad:round"]');await p.click('[data-cu="font:rounded"]');await p.waitForTimeout(300);
 await p.fill("[data-pcol=p1]","#00aa55");await p.waitForTimeout(300);
 let r=await p.evaluate(()=>({p1:getComputedStyle(document.documentElement).getPropertyValue("--p1").trim(),rad:getComputedStyle(document.documentElement).getPropertyValue("--rad").trim(),font:getComputedStyle(document.body).fontFamily.slice(0,20),pc:JSON.stringify(S.pc)}));
 ok(r.p1==="#00aa55"&&r.rad==="28px"&&/rounded|Rounded/i.test(r.font),"person color, corners, font "+JSON.stringify(r));
 await p.screenshot({path:"/tmp/e2e/settings.png",fullPage:false});
 await p.evaluate(()=>setView("home"));await p.waitForTimeout(1300);
 r=await p.evaluate(()=>({hero:document.querySelector(".hero .big").textContent,tot:money(net(TX)),mas:document.querySelector(".mascot").textContent,nm:[...document.querySelectorAll(".mini .nm")].map(x=>x.textContent.trim()).join("|"),enter:document.getElementById("view").classList.contains("enter")}));
 ok(r.hero===r.tot&&r.mas==="🐱"&&r.nm.includes("🌸"),"home: count-up ends at total, mascot, avatar "+JSON.stringify(r));
 await p.screenshot({path:"/tmp/e2e/home_rose.png"});
 // deposit burst
 await p.evaluate(()=>{addState().type="Deposit";addState().who="p1";addState().cat="General";setView("add")});await p.waitForTimeout(400);
 await p.fill("#amt","50");await p.click("#save");await p.waitForTimeout(400);
 ok(await p.locator(".fx").count()>=6,"coin burst on deposit save");
 // log dot avatar
 await p.evaluate(()=>setView("log"));await p.waitForTimeout(400);
 ok((await p.locator(".dot").first().textContent()).trim().length>0&&(await p.locator(".dot").allTextContents()).some(t=>t.includes("🌸")),"logbook avatar");
 // animations off
 await p.evaluate(()=>setView("more"));await p.waitForTimeout(300);await p.click("#set-tab-personalize");await p.waitForTimeout(300);await p.click('[data-cu="anim:off"]');await p.waitForTimeout(300);
 r=await p.evaluate(()=>({a:document.documentElement.dataset.anim,n:getComputedStyle(document.querySelector(".card")).animationName}));ok(r.a==="off"&&r.n==="none","animations off "+JSON.stringify(r));
 await p.click('[data-cu="anim:full"]');
 // persistence on reload
 await p.reload();await p.waitForTimeout(1000);
 ok(await p.evaluate(()=>document.documentElement.dataset.pal+"|"+S.mascot)==="rose|🐱","settings persist after reload");
 // dark mode with rose palette
 const d=await mk("dark");await d.evaluate(async()=>{S.pal="rose";S.mascot="🐰";await saveSettings();applyTheme();await put("tx",{uid:uid(),ts:Date.now()-5e5,person:"p1",type:"Deposit",amount:900,cat:"General",note:"x"});TX=sortTx(await getAll("tx"));setView("home")});await d.waitForTimeout(1200);
 ok(await d.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())==="#f472b6","rose in dark mode uses dark accent");
 await d.screenshot({path:"/tmp/e2e/home_dark.png"});
 for(const v of ["home","log","add","plans","report","more"]){await p.evaluate(v=>setView(v),v);await p.waitForTimeout(150);}
 await b.close();
})();
