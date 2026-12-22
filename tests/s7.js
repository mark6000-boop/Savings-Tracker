const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
const PW={p1:"12345",p2:"mama",p3:"helloworld",p4:"13579",p5:"hihello"};
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const c=await b.newContext({viewport:{width:390,height:900}});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());
 await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);
 // add 3 more people through the UI (no PINs yet -> no approval needed)
 await p.evaluate(()=>setView("more"));await p.waitForTimeout(300);
 await p.click("#set-tab-general");await p.waitForTimeout(300);
 for(let i=0;i<3;i++){await p.click("#addPerson");await p.waitForTimeout(500);}
 ok(await p.evaluate(()=>people().length)===5,"five people after adding three");
 // set passwords + cognitive answers
 await p.evaluate(async(PW)=>{for(const id of people()){await setPin(id,PW[id]);await setRecovery(id,"Question for "+id+"?","ans-"+id);}
   await put("tx",{uid:uid(),ts:Date.now()-1e6,person:"p1",type:"Deposit",amount:5000,cat:"General",note:"seed"});TX=sortTx(await getAll("tx"));render();},PW);
 ok(await p.evaluate(()=>[1,2,3,4,5].map(n=>needOf(n)).join())==="1,2,2,3,4","70% rule rounded: need for 1..5 people = "+await p.evaluate(()=>[1,2,3,4,5].map(n=>needOf(n)).join()));
 // home shows five people cards
 await p.evaluate(()=>setView("home"));await p.waitForTimeout(600);
 ok(await p.locator(".mini").count()===5,"home shows 5 people cards");
 // withdrawal flow
 const startW=async(amt)=>{await p.evaluate(()=>{addState().type="Withdrawal";addState().who="p1";addState().cat="General";setView("add")});await p.waitForTimeout(300);await p.fill("#amt",String(amt));await p.click("#save");await p.waitForTimeout(700);};
 const labelsOf=()=>p.evaluate(()=>[...document.querySelectorAll("#sheet label")].map(l=>l.textContent));
 const fillPieces=async()=>{const L=await labelsOf();const names=await p.evaluate(()=>Object.fromEntries(people().map(i=>[i,nameOf(i)])));for(const id of ["p1","p2","p3","p4","p5"]){const lab=L.find(t=>t.includes(" characters of your")&&t.startsWith(names[id]+":"));if(!lab)continue;const nums=[...lab.matchAll(/(\d+)(?:st|nd|rd|th)/g)].map(m=>+m[1]);await p.fill("#in-"+id,nums.map(n=>PW[id][n-1]).join(""));}};
 await startW(500);
 ok(await p.locator("#prOk").count()===1&&(await p.locator("#prOk").textContent()).includes("Everyone is here"),"presence prompt appears first");
 await p.click("#prOk");await p.waitForTimeout(400);
 const L1=await labelsOf();ok(L1.filter(t=>t.includes("characters of your")).length===5,"five labeled boxes, one per person: "+L1.filter(t=>t.includes("characters")).map(t=>t.slice(0,48)).join(" | ").slice(0,200));
 // wrong characters first
 await p.fill("#in-p2","zz");await p.click("#apOk");await p.waitForTimeout(500);
 ok((await p.locator("#err-p2").textContent()).includes("not correct"),"wrong characters rejected");
 await fillPieces();await p.click("#apOk");await p.waitForTimeout(1800);
 let r=await p.evaluate(()=>({env:ENV.length,w:TX.filter(t=>t.type==="Withdrawal").length,appr:Object.keys(TX.find(t=>t.type==="Withdrawal").appr||{}).join(),tot:net(TX)}));
 ok(r.env===1&&r.w===1&&r.appr==="p1,p2,p3,p4,p5"&&r.tot===4500,"withdrawal approved by all 5 people "+JSON.stringify(r));
 await p.evaluate(()=>closeSheet());await p.waitForTimeout(300);await p.evaluate(()=>closeSheet());
 // absent: p2 absent
 await startW(100);
 await p.click('[data-pr="p2"]');ok((await p.locator("#prOk").textContent()).includes("1 absent"),"marking someone absent updates button");
 await p.click("#prOk");await p.waitForTimeout(400);
 ok((await labelsOf()).some(t=>t.includes("Marky is absent")||t.includes("is absent")),"absent person gets a cognitive-password box");
 await fillPieces();await p.fill("#in-p2","ans-p2");await p.click("#apOk");await p.waitForTimeout(1800);
 r=await p.evaluate(()=>({mc:AUTH.p2.mustChange,appr:TX.filter(t=>t.type==="Withdrawal").sort((a,b)=>b.ts-a.ts)[0].appr.p2,note:NOTIFS.list.some(n=>n.kind==="security"),sec:SEC.some(e=>e.kind==="absent_cog")}));
 ok(r.mc===true&&r.appr==="absent"&&r.note&&r.sec,"absent person approved by cognitive password, flagged to change "+JSON.stringify(r));
 await p.evaluate(()=>{closeSheet();closeSheet();setView("home")});await p.waitForTimeout(500);
 ok((await p.locator("[data-fixcog]").count())===1,"home shows action-needed card");
 // next withdrawal blocked
 await startW(50);
 ok(await p.locator("#mcGo").count()===1,"next withdrawal blocked until the cognitive password is changed");
 await p.evaluate(async()=>{closeSheet();await setRecovery("p2","New question?","newans");});
 ok(await p.evaluate(()=>!AUTH.p2.mustChange),"changing it clears the block");
 // too many absent (2 of 5 -> 3 present < 4)
 await startW(50);await p.click('[data-pr="p1"]');await p.click('[data-pr="p3"]');await p.click("#prOk");await p.waitForTimeout(300);
 ok((await p.locator("#prErr").textContent()).includes("Not enough people"),"blocked when fewer than 70% are present");
 // absent without cognitive password
 await p.evaluate(async()=>{await put("tx",{uid:uid(),ts:Date.now(),person:"p1",type:"Deposit",amount:1,cat:"General",note:"x"});delete AUTH.p4.ans;});
 await p.click('[data-pr="p1"]');await p.click('[data-pr="p3"]');await p.click('[data-pr="p4"]');await p.click("#prOk");await p.waitForTimeout(300);
 ok((await p.locator("#prErr").textContent()).includes("no cognitive password"),"absent person must have a cognitive password");
 await p.evaluate(()=>closeSheet());
 // single person mode: deactivate everyone but p1
 await p.evaluate(async()=>{S.off={p2:true,p3:true,p4:true,p5:true};await saveSettings();renderAdd.st=null;setView("add")});await p.waitForTimeout(400);
 ok(await p.evaluate(()=>getComputedStyle(document.getElementById("segWho").parentElement).display)==="none","single person: 'Who' selector hidden");
 await p.fill("#amt","20");await p.evaluate(()=>{addState().type="Withdrawal";});await p.click("#segType button[data-k=Withdrawal]");await p.fill("#amt","20");await p.click("#save");await p.waitForTimeout(700);
 ok(await p.locator("#apOk").count()===1&&await p.locator("#in-p1").count()===0&&await p.locator("#pin-p1").count()===1,"single person approves with their full password only");
 await p.fill("#pin-p1","12345");await p.click("#apOk");await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>TX.filter(t=>t.type==="Withdrawal"&&t.amount===20).length)===1,"single-person withdrawal recorded once");
 await b.close();
})();
