const {chromium}=require('playwright');
const ok=(c,m)=>console.log(c?"PASS":"FAIL",m);
(async()=>{
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:800},acceptDownloads:true});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));p.on("dialog",d=>d.accept());await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);return p;};

 // ---------- 1. Asymmetric proportional move, attribution labels, undo and group delete ----------
 const A=await mk();
 await A.evaluate(async()=>{
  window.requireAuth=async()=>({skipped:true});
  for(const [a,per,cat,age] of [[700,"p1","Family",300],[300,"p2","Family",200],[50,"p2","Holiday",100]])
   await put("tx",{uid:uid(),ts:Date.now()-age*1000,person:per,type:"Deposit",amount:a,cat,note:"seed"});
  for(const n of ["Family","Holiday"]){const q={uid:uid(),name:n,date:"",target:0,notes:"",minLock:0,upd:Date.now()};q.id=await put("plans",q);}
  TX=sortTx(await getAll("tx"));PLANS=await getAll("plans");setView("plans");
 });
 await A.waitForTimeout(300);
 await A.evaluate(()=>moveSheet(PLANS.find(p=>p.name==="Family"),false));
 await A.waitForTimeout(250);
 let sheetTxt=await A.locator("#sheet").innerText();
 ok(sheetTxt.includes("Who is moving it")&&sheetTxt.includes("This only records who made the move")&&sheetTxt.includes("split across people by their share of the source plan"),"move sheet has concise actor-only helper copy");
 await A.selectOption("#mvTo","Holiday");
 await A.selectOption("#mvWho","p2");
 await A.fill("#mvAmt","100");
 await A.waitForTimeout(120);
 const splitTxt=await A.locator("#mvSplit").innerText();
 ok(splitTxt.includes("Split by contribution in Family")&&splitTxt.includes("Atiya ₱70.00")&&splitTxt.includes("Marky ₱30.00"),"move sheet previews proportional split: "+splitTxt);
 await A.click("#mvGo");
 await A.waitForTimeout(700);
 let r=await A.evaluate(()=>{
  const out=TX.filter(t=>t.type==="Transfer"&&t.dir==="out"),inn=TX.filter(t=>t.type==="Transfer"&&t.dir==="in");
  const share=l=>l.map(t=>[t.person,t.amount]).sort((x,y)=>x[0].localeCompare(y[0]));
  const sec=SEC.find(e=>e.kind==="transfer");
  return {out:share(out),inn:share(inn),movedBy:[...new Set([...out,...inn].map(t=>t.movedBy))],xids:[...new Set([...out,...inn].map(t=>t.xid))].length,
   fam:planBal("Family"),hol:planBal("Holiday"),p1:net(TX.filter(t=>t.person==="p1")),p2:net(TX.filter(t=>t.person==="p2")),
   secPerson:sec&&sec.person,secDetail:sec&&sec.detail};
 });
 ok(r.out.length===2&&r.out[0][0]==="p1"&&r.out[0][1]===70&&r.out[1][0]==="p2"&&r.out[1][1]===30,"outbound rounds proportionally 70/30: "+JSON.stringify(r.out));
 ok(r.inn.length===2&&r.inn[0][0]==="p1"&&r.inn[0][1]===70&&r.inn[1][0]==="p2"&&r.inn[1][1]===30,"inbound shares match outbound 70/30: "+JSON.stringify(r.inn));
 ok(r.movedBy.length===1&&r.movedBy[0]==="p2","Marky is audit actor only on all transfer records: "+JSON.stringify(r.movedBy));
 ok(r.xids===1&&r.fam===900&&r.hol===150&&r.p1===700&&r.p2===350,"balances and global person totals unchanged "+JSON.stringify(r));
 ok(r.secPerson==="p2"&&r.secDetail.includes("Atiya ₱70.00")&&r.secDetail.includes("Marky ₱30.00"),"security log records actor and split: "+r.secDetail);
 const hc=await A.evaluate(()=>healthChecks());
 ok(hc.find(x=>x.t==="Moves between plans are paired").st==="ok","health check accepts multi-record transfer group");
 await A.evaluate(()=>setView("log"));await A.waitForTimeout(400);
 const logTxtA=await A.locator("#page-log").innerText();
 ok((logTxtA.match(/Move Out/g)||[]).length>=2&&(logTxtA.match(/Move In/g)||[]).length>=2&&logTxtA.includes("by Marky"),"logbook shows Move Out / Move In with by Marky");
 await A.evaluate(()=>openPlanBreakdown(PLANS.find(p=>p.name==="Family").id));await A.waitForTimeout(300);
 const bdTxtA=await A.locator("#sheet").innerText();
 ok(bdTxtA.includes("Move Out")&&bdTxtA.includes("by Marky"),"plan breakdown transactions show Move Out with by Marky");
 await A.screenshot({path:"/tmp/e2e/s12_move_breakdown.png"});
 await A.evaluate(()=>closeSheet());
 // undo proportional transfer
 const outId=await A.evaluate(()=>TX.find(t=>t.type==="Transfer"&&t.dir==="out"&&t.cat==="Family").id);
 await A.evaluate(i=>txSheet(TX.find(t=>t.id===i)),outId);await A.waitForTimeout(150);
 const txTxt=await A.locator("#sheet").innerText();
 ok(txTxt.includes("Share owner")&&txTxt.includes("Moved by")&&txTxt.includes("Marky"),"transfer entry sheet shows share owner and moved by");
 await A.click("#rev");await A.waitForTimeout(600);
 r=await A.evaluate(()=>({tr:TX.filter(t=>t.type==="Transfer").length,fam:planBal("Family"),hol:planBal("Holiday"),p1:net(TX.filter(t=>t.person==="p1")),p2:net(TX.filter(t=>t.person==="p2")),sec:SEC.filter(e=>e.kind==="transfer").length}));
 ok(r.tr===8&&r.fam===1000&&r.hol===50&&r.p1===700&&r.p2===350&&r.sec===2,"undo reverses every split share and keeps totals "+JSON.stringify(r));
 // delete multi-record group
 const xid=await A.evaluate(async()=>{await recordTransfer("Family","Holiday",10,"p2","delete me",{skipped:true});const t=TX.find(x=>x.type==="Transfer"&&x.note==="delete me"&&x.dir==="out");return {id:t.id,xid:t.xid};});
 await A.evaluate(i=>txSheet(TX.find(t=>t.id===i)),xid.id);await A.waitForTimeout(100);
 await A.click("#delTx");await A.waitForTimeout(500);
 r=await A.evaluate(x=>({left:TX.filter(t=>t.xid===x).length,tr:TX.filter(t=>t.type==="Transfer").length,fam:planBal("Family"),hol:planBal("Holiday"),sec:SEC.filter(e=>e.kind==="deleted").length}),xid.xid);
 ok(r.left===0&&r.tr===8&&r.fam===1000&&r.hol===50&&r.sec===1,"deleting a transfer removes the whole split group "+JSON.stringify(r));

 // ---------- 2. Centavo-safe rounding, fallback equal split, never mover-only ----------
 const B=await mk();
 await B.evaluate(async()=>{
  window.requireAuth=async()=>({skipped:true});
  S.ids=["p1","p2","p3"];S.names={...S.names,p3:"Jules"};S.off={};A("p3");await saveSettings();
  for(const n of ["Round","Round2","Box","Mystery"]){const q={uid:uid(),name:n,date:"",target:0,notes:"",minLock:0,upd:Date.now()};q.id=await put("plans",q);}
  for(const cat of ["Round","Round2"])for(const p of ["p1","p2","p3"])
   await put("tx",{uid:uid(),ts:Date.now()-5e6,person:p,type:"Deposit",amount:1,cat,note:"seed"});
  await put("tx",{uid:uid(),ts:Date.now()-4e6,person:"",type:"Deposit",amount:100,cat:"Mystery",note:"legacy no person"});
  TX=sortTx(await getAll("tx"));PLANS=await getAll("plans");
 });
 r=await B.evaluate(async()=>{
  const before=Object.fromEntries(S.ids.map(p=>[p,net(TX.filter(t=>t.person===p))]));
  await recordTransfer("Round","Box",1,"p1","one peso",{skipped:true});
  await recordTransfer("Round2","Box",0.05,"p2","five cents",{skipped:true});
  const after=Object.fromEntries(S.ids.map(p=>[p,net(TX.filter(t=>t.person===p))]));
  const one=TX.filter(t=>t.note==="one peso"&&t.dir==="out").map(t=>[t.person,t.amount]).sort((a,b)=>a[0].localeCompare(b[0]));
  const five=TX.filter(t=>t.note==="five cents"&&t.dir==="out").map(t=>[t.person,t.amount]).sort((a,b)=>a[0].localeCompare(b[0]));
  const apportion=apportionCents(5,[1,1,1]);
  const fallbackPlan=moveShares("No Such Plan",10);
  await recordTransfer("Mystery","Box",60,"p2","fallback",{skipped:true});
  const fb=TX.filter(t=>t.note==="fallback"&&t.type==="Transfer");
  return {before,after,one,five,apportion,
   sumOne:r2(one.reduce((s,x)=>s+x[1],0)),sumFive:r2(five.reduce((s,x)=>s+x[1],0)),
   fallbackPlan,fbOut:fb.filter(t=>t.dir==="out").map(t=>[t.person,t.amount]).sort((a,b)=>a[0].localeCompare(b[0])),
   fbIn:fb.filter(t=>t.dir==="in").map(t=>[t.person,t.amount]).sort((a,b)=>a[0].localeCompare(b[0])),
   fbMoved:[...new Set(fb.map(t=>t.movedBy))],box:planBal("Box"),mystery:planBal("Mystery")};
 });
 ok(r.one.length===3&&r.one[0][1]===0.34&&r.one[1][1]===0.33&&r.one[2][1]===0.33&&r.sumOne===1,"1.00 split across three people is 0.34/0.33/0.33 = "+JSON.stringify(r.one));
 ok(r.five.length===3&&r.five[0][1]===0.02&&r.five[1][1]===0.02&&r.five[2][1]===0.01&&r.sumFive===0.05,"0.05 split across three people is 0.02/0.02/0.01 = "+JSON.stringify(r.five));
 ok(JSON.stringify(r.apportion)==="[2,2,1]","apportionCents keeps exact centavos: "+JSON.stringify(r.apportion));
 ok(JSON.stringify(r.before)===JSON.stringify(r.after),"global person totals unchanged by proportional moves "+JSON.stringify(r.after));
 ok(r.fallbackPlan.source==="equal"&&r.fallbackPlan.shares.length===3&&r.fallbackPlan.shares.map(x=>x[1]).join(",")==="3.34,3.33,3.33","empty history fallback splits equally across all people, not mover-only "+JSON.stringify(r.fallbackPlan));
 ok(r.fbOut.length===3&&r.fbIn.length===3&&r.fbOut.every(x=>x[1]===20)&&r.fbIn.every(x=>x[1]===20)&&r.fbMoved.length===1&&r.fbMoved[0]==="p2","unknown-source fallback writes equal 20 shares for everyone and actor Marky "+JSON.stringify({o:r.fbOut,i:r.fbIn,m:r.fbMoved}));
 ok(r.box===61.05&&r.mystery===40,"fallback and rounded moves keep plan balances exact: "+r.box+" / "+r.mystery);

 // ---------- 3. Deposit locks, plan floor, UI notices, withdrawal + move blocking ----------
 const C=await mk();
 await C.evaluate(async()=>{
  window.__wa=0;
  window.requireAuth=async()=>({p1:"pin",p2:"pin"});
  window.withdrawAuth=async()=>{window.__wa++;return {p1:"pin",p2:"pin"};};
  for(const n of ["LockBox","MoveSrc"]){const q={uid:uid(),name:n,date:"",target:0,notes:"",minLock:0,upd:Date.now()};q.id=await put("plans",q);}
  PLANS=await getAll("plans");setView("add");
 });
 await C.waitForTimeout(350);
 await C.evaluate(()=>{const st=addState();st.who="p1";st.type="Deposit";st.cat="LockBox";st.lockMode="none";st.lockAmt="";setView("add");});
 await C.waitForTimeout(350);
 await C.fill("#amt","500");
 await C.click('#segLock button[data-k="full"]');
 await C.waitForTimeout(100);
 let hintC=await C.locator("#lockHint").innerText();
 ok(hintC.includes("Locks the full deposit: ₱500.00")&&hintC.includes("After saving: Locked ₱500.00 · Available to withdraw ₱0.00"),"Add entry previews full lock and post-save locked/available: "+hintC);
 await C.screenshot({path:"/tmp/e2e/s12_lock_add.png"});
 await C.click("#save");
 await C.waitForFunction(()=>TX.some(t=>t.type==="Deposit"&&t.cat==="LockBox"&&t.amount===500));
 await C.waitForTimeout(1450);
 r=await C.evaluate(()=>{const t=TX.find(t=>t.cat==="LockBox"&&t.amount===500),li=planLockInfo("LockBox");return {locked:t.locked,la:t.lockedAmount,li,sec:SEC.filter(e=>e.kind==="deposit_lock").map(e=>e.detail)};});
 ok(r.locked===true&&r.la===500&&r.li.lockedAmount===500&&r.li.availableToWithdraw===0&&r.sec.some(x=>x.includes("₱500.00")&&x.includes("LockBox")),"full deposit lock stored and logged "+JSON.stringify(r));
 // partial lock validation via second Add entry
 await C.evaluate(()=>{const st=addState();st.who="p1";st.type="Deposit";st.cat="LockBox";st.lockMode="none";st.lockAmt="";setView("add");});
 await C.waitForTimeout(350);
 await C.fill("#amt","300");
 await C.click('#segLock button[data-k="part"]');
 await C.fill("#lockAmt","400");
 await C.click("#save");
 await C.waitForTimeout(200);
 let tmsg=await C.evaluate(()=>document.querySelector("#toast").textContent);
 ok(tmsg.includes("can't be more than the deposit (₱300.00)")&&await C.evaluate(()=>TX.filter(t=>t.cat==="LockBox").length===1),"partial lock larger than deposit is rejected: "+tmsg);
 await C.fill("#lockAmt","");
 await C.click("#save");await C.waitForTimeout(150);
 tmsg=await C.evaluate(()=>document.querySelector("#toast").textContent);
 ok(tmsg.includes("Enter how much of this deposit to lock")&&await C.evaluate(()=>TX.filter(t=>t.cat==="LockBox").length===1),"partial lock requires an amount: "+tmsg);
 // save second deposit unlocked
 await C.click('#segLock button[data-k="none"]');
 await C.fill("#amt","300");
 await C.click("#save");
 await C.waitForFunction(()=>TX.filter(t=>t.cat==="LockBox"&&t.type==="Deposit").length===2);
 await C.waitForTimeout(1450);
 r=await C.evaluate(()=>{const li=planLockInfo("LockBox");return li;});
 ok(r.balance===800&&r.lockedDeposits===500&&r.lockedAmount===500&&r.availableToWithdraw===300,"locked amount and availableToWithdraw computed "+JSON.stringify(r));
 // Logbook + breakdown lock badge and notices
 await C.evaluate(()=>setView("log"));await C.waitForTimeout(400);
 let logTxtC=await C.locator("#page-log").innerText();
 ok(logTxtC.includes("Locked ₱500.00"),"Logbook badges locked deposit");
 await C.evaluate(()=>openPlanBreakdown(PLANS.find(p=>p.name==="LockBox").id));await C.waitForTimeout(300);
 let bdTxtC=await C.locator("#sheet").innerText();
 ok(bdTxtC.includes("Locked: ₱500.00")&&bdTxtC.includes("Available to withdraw: ₱300.00")&&bdTxtC.includes("Locked ₱500.00"),"Plan breakdown header lists Locked and Available to withdraw and badges locked deposit");
 await C.screenshot({path:"/tmp/e2e/s12_breakdown_lock.png"});
 await C.click("#bd-tab-summary");await C.waitForTimeout(150);
 let sumTxtC=await C.locator("#bd-panel-summary").innerText();
 ok(sumTxtC.includes("Withdrawal lock")&&sumTxtC.includes("₱500.00")&&sumTxtC.includes("Available to withdraw")&&sumTxtC.includes("₱300.00"),"Plan breakdown Summary tab lists Locked and Available to withdraw");
 await C.evaluate(()=>closeSheet());
 // lock edit/full/unlock controls in txSheet
 await C.evaluate(()=>{const t=TX.find(t=>t.cat==="LockBox"&&t.amount===500);txSheet(t);});await C.waitForTimeout(150);
 let txTxtC=await C.locator("#sheet").innerText();
 ok(txTxtC.includes("Change deposit lock")&&txTxtC.includes("Unlock")&&txTxtC.includes("Locked")&&txTxtC.includes("₱500.00"),"tx sheet offers deposit lock controls");
 await C.fill("#txLockAmt","200");await C.click("#txLockSave");await C.waitForTimeout(300);
 r=await C.evaluate(()=>{const t=TX.find(t=>t.cat==="LockBox"&&t.amount===500);return {la:txLockedAmount(t),li:planLockInfo("LockBox"),sec:SEC.filter(e=>e.kind==="deposit_unlock").map(e=>e.detail)};});
 ok(r.la===200&&r.li.lockedAmount===200&&r.li.availableToWithdraw===600&&r.sec.some(x=>x.includes("reduced from ₱500.00 to ₱200.00")),"partial lock update reduces locked and logs deposit_unlock "+JSON.stringify(r));
 await C.click("#txLockFull");await C.waitForTimeout(300);
 r=await C.evaluate(()=>{const t=TX.find(t=>t.cat==="LockBox"&&t.amount===500);return {la:txLockedAmount(t),sec:SEC.filter(e=>e.kind==="deposit_lock").map(e=>e.detail)};});
 ok(r.la===500&&r.sec.some(x=>x.includes("changed from ₱200.00 to ₱500.00")),"full lock update logs deposit_lock change "+JSON.stringify(r));
 await C.click("#txUnlock");await C.waitForTimeout(300);
 r=await C.evaluate(()=>{const t=TX.find(t=>t.cat==="LockBox"&&t.amount===500);return {la:txLockedAmount(t),li:planLockInfo("LockBox"),sec:SEC.filter(e=>e.kind==="deposit_unlock").map(e=>e.detail)};});
 ok(r.la===0&&r.li.lockedAmount===0&&r.li.availableToWithdraw===800&&r.sec.some(x=>x.includes("now available to withdraw or move")),"unlock logs deposit_unlock and frees available "+JSON.stringify(r));
 await C.evaluate(()=>closeSheet());
 // plan minimum floor
 await C.evaluate(()=>planSheet(PLANS.find(p=>p.name==="LockBox")));await C.waitForTimeout(150);
 await C.fill("#pmin","600");await C.click("#pSave");await C.waitForTimeout(350);
 r=await C.evaluate(()=>{const p=PLANS.find(p=>p.name==="LockBox"),li=planLockInfo("LockBox");return {minLock:p.minLock,li,sec:SEC.filter(e=>e.kind==="plan_floor").map(e=>e.detail)};});
 ok(r.minLock===600&&r.li.planFloor===600&&r.li.lockedAmount===600&&r.li.availableToWithdraw===200&&r.sec.some(x=>x.includes("set to ₱600.00")),"plan minimum floor updates available and logs plan_floor "+JSON.stringify(r));
 // relock 500 deposit -> max(500,600), not sum
 await C.evaluate(()=>{const t=TX.find(t=>t.cat==="LockBox"&&t.amount===500);txSheet(t);});await C.waitForTimeout(150);
 await C.click("#txLockFull");await C.waitForTimeout(300);
 await C.evaluate(()=>closeSheet());
 r=await C.evaluate(()=>planLockInfo("LockBox"));
 ok(r.lockedDeposits===500&&r.planFloor===600&&r.lockedAmount===600&&r.availableToWithdraw===200,"locked amount uses max(locked deposits, plan floor), no double reserve "+JSON.stringify(r));
 // withdrawal over available blocked before auth
 await C.evaluate(()=>{window.__wa=0;addState().who="p1";addState().type="Withdrawal";addState().cat="LockBox";addState().lockMode="none";addState().lockAmt="";setView("add");});
 await C.waitForTimeout(400);
 await C.fill("#amt","250");await C.waitForTimeout(120);
 const wli=await C.locator("#withdrawLockInfo").innerText();
 ok(await C.locator("#withdrawLockInfo").isVisible()&&wli.includes("Locked: ₱600.00")&&wli.includes("Available to withdraw: ₱200.00")&&wli.includes("over the available amount")&&wli.includes("Max you can withdraw: ₱200.00"),"Add withdrawal shows visible lock info and live warning: "+wli.replace(/\s+/g," "));
 await C.screenshot({path:"/tmp/e2e/s12_withdraw_form.png"});
 await C.click("#save");await C.waitForTimeout(350);
 let blockTxt=await C.locator("#sheet").innerText();
 r=await C.evaluate(()=>({wa:window.__wa,w:TX.filter(t=>t.type==="Withdrawal").length}));
 ok(blockTxt.includes("Withdrawal blocked by lock")&&blockTxt.includes("Max you can withdraw: ₱200.00")&&blockTxt.includes("Use max ₱200.00")&&r.wa===0&&r.w===0,"over-available withdrawal blocked with actionable max and no auth call "+JSON.stringify(r));
 await C.screenshot({path:"/tmp/e2e/s12_withdraw_block.png"});
 await C.click("#wdUseMax");await C.waitForTimeout(150);
 ok(await C.inputValue("#amt")==="200.00","Use max fills the available amount");
 await C.click("#save");
 await C.waitForFunction(()=>TX.some(t=>t.type==="Withdrawal"&&t.cat==="LockBox"));
 await C.waitForTimeout(950);
 await C.evaluate(()=>closeSheet());
 r=await C.evaluate(()=>{const li=planLockInfo("LockBox");return {li,wa:window.__wa,w:TX.filter(t=>t.type==="Withdrawal").length,env:ENV.length,sec:SEC.filter(e=>e.kind==="withdrawal").length};});
 ok(r.wa===1&&r.w===1&&r.env===1&&r.li.balance===600&&r.li.lockedAmount===600&&r.li.availableToWithdraw===0&&r.sec===1,"withdrawal of exactly available succeeds and plan stays at floor "+JSON.stringify(r));
 // locked source blocks outbound move
 await C.evaluate(async()=>{await addTx({who:"p1",type:"Deposit",amount:1000,cat:"MoveSrc",note:"seed",lockAmount:400});});
 await C.evaluate(()=>moveSheet(PLANS.find(p=>p.name==="MoveSrc"),false));await C.waitForTimeout(300);
 await C.selectOption("#mvWho","p2");await C.fill("#mvAmt","700");await C.waitForTimeout(120);
 const mvTxt=await C.locator("#sheet").innerText();
 ok(mvTxt.includes("Locked: ₱400.00")&&mvTxt.includes("Available to move: ₱600.00")&&mvTxt.includes("Max you can move: ₱600.00"),"move sheet shows locked source max");
 await C.screenshot({path:"/tmp/e2e/s12_move_block.png"});
 await C.click("#mvGo");await C.waitForTimeout(350);
 r=await C.evaluate(()=>({tr:TX.filter(t=>t.type==="Transfer").length,toast:document.querySelector("#toast").textContent}));
 ok(r.tr===0&&r.toast.includes("Max you can move from MoveSrc: ₱600.00"),"outbound move over available is blocked with message: "+r.toast);
 await C.fill("#mvAmt","600");await C.click("#mvGo");await C.waitForTimeout(600);
 r=await C.evaluate(()=>{const tr=TX.filter(t=>t.type==="Transfer"),out=tr.find(t=>t.dir==="out"),inn=tr.find(t=>t.dir==="in"),li=planLockInfo("MoveSrc");return {n:tr.length,out:out&&[out.cat,out.amount,out.movedBy],inn:inn&&[inn.cat,inn.amount,inn.movedBy],li};});
 ok(r.n===2&&r.out[0]==="MoveSrc"&&r.out[1]===600&&r.out[2]==="p2"&&r.inn[1]===600&&r.inn[2]==="p2"&&r.li.balance===400&&r.li.lockedAmount===400&&r.li.availableToWithdraw===0,"move up to available succeeds and leaves locked floor "+JSON.stringify(r));

 // ---------- 4. Legacy records, sync CSV round trip, backup round trip ----------
 const D=await mk();
 await D.evaluate(async()=>{
  const legacy={uid:uid(),name:"Graduation Fam Date",date:"",target:0,notes:""};legacy.id=await put("plans",legacy);
  await put("plans",{uid:uid(),name:"Savings",date:"",target:0,notes:"",minLock:0,upd:Date.now()});
  await put("tx",{uid:uid(),ts:Date.now()-9e6,person:"p1",type:"Deposit",amount:500,cat:"Graduation Fam Date",note:"legacy"});
  await put("tx",{uid:uid(),ts:Date.now()-8e6,person:"p1",type:"Deposit",amount:300,cat:"Savings",note:"legacy"});
  window.requireAuth=async()=>({skipped:true});
  for(const n of ["LockedPlan","Other"]){const q={uid:uid(),name:n,date:"",target:0,notes:"",minLock:n==="LockedPlan"?250:0,upd:Date.now()};q.id=await put("plans",q);}
  await loadAll();
 });
 r=await D.evaluate(async()=>{
  const p=PLANS.find(p=>p.name==="Graduation Fam Date");
  const raw=(await getAll("plans")).find(q=>q.name==="Graduation Fam Date");
  const dep=TX.find(t=>t.cat==="Graduation Fam Date");
  const before=planBal("Graduation Fam Date");
  const li=planLockInfo("Graduation Fam Date");
  return {before,after:planBal("Graduation Fam Date"),minLock:p&&p.minLock,rawMinLock:raw&&raw.minLock,depLocked:dep&&dep.locked,depTxLocked:txLockedAmount(dep),li,savings:planBal("Savings")};
 });
 ok(r.before===500&&r.after===500&&r.savings===300&&r.minLock===0&&r.rawMinLock===undefined&&r.depLocked===undefined&&r.depTxLocked===0&&r.li.lockedAmount===0&&r.li.availableToWithdraw===500,"legacy plans/entries read as unlocked and zero floor without rewriting or changing balances "+JSON.stringify(r));
 await D.evaluate(async()=>{
  await addTx({who:"p1",type:"Deposit",amount:500,cat:"LockedPlan",note:"locked",lockAmount:500});
  await addTx({who:"p1",type:"Deposit",amount:300,cat:"LockedPlan",note:"free"});
  await recordTransfer("LockedPlan","Other",100,"p2","sync move",{skipped:true});
 });
 const [dl]=await Promise.all([D.waitForEvent("download"),D.evaluate(()=>exportSync())]);
 await dl.saveAs("/tmp/e2e/s12_sync.csv");
 const E=await mk();
 await E.setInputFiles("#fileCsv","/tmp/e2e/s12_sync.csv");
 await E.waitForTimeout(700);
 ok(await E.locator("#imGo").count()===1,"sync CSV opens import confirmation");
 await E.click("#imGo");await E.waitForTimeout(1100);
 r=await E.evaluate(()=>{
  const p=PLANS.find(x=>x.name==="LockedPlan"),dep=TX.find(t=>t.note==="locked"),tr=TX.find(t=>t.type==="Transfer"),li=planLockInfo("LockedPlan");
  return {minLock:p&&p.minLock,locked:dep&&dep.locked,la:dep&&dep.lockedAmount,movedBy:tr&&tr.movedBy,trAmt:tr&&tr.amount,other:planBal("Other"),li,tot:net(TX)};
 });
 ok(r.minLock===250&&r.locked===true&&r.la===500&&r.movedBy==="p2"&&r.trAmt===100&&r.other===100&&r.li.lockedAmount===500&&r.li.availableToWithdraw===200,"sync CSV round-trip keeps lock, floor, movedBy and balances "+JSON.stringify(r));
 // backup build/apply round-trip preserves lock metadata and movedBy
 r=await E.evaluate(async()=>{
  const bk=await buildBackup(false);
  const snapshot={hasLock:bk.tx.some(t=>t.locked===true&&t.lockedAmount===500),hasMovedBy:bk.tx.some(t=>t.type==="Transfer"&&t.movedBy==="p2"),hasFloor:bk.plans.some(p=>p.name==="LockedPlan"&&p.minLock===250)};
  await applyBackup(JSON.parse(JSON.stringify(bk)));
  const dep=TX.find(t=>t.note==="locked"),tr=TX.find(t=>t.type==="Transfer"),li=planLockInfo("LockedPlan");
  return {snapshot,after:{locked:dep&&dep.locked,la:dep&&dep.lockedAmount,movedBy:tr&&tr.movedBy,minLock:(PLANS.find(p=>p.name==="LockedPlan")||{}).minLock,li}};
 });
 ok(r.snapshot.hasLock&&r.snapshot.hasMovedBy&&r.snapshot.hasFloor&&r.after.locked===true&&r.after.la===500&&r.after.movedBy==="p2"&&r.after.minLock===250&&r.after.li.lockedAmount===500&&r.after.li.availableToWithdraw===200,"backup round-trip keeps deposit lock, plan floor and movedBy "+JSON.stringify(r));
 // old-format CSV without new columns stays compatible and defaults unlocked / zero floor
 const F=await mk();
 const oldCsv=[
  ["Record","UID","Timestamp","Date","PersonKey","Person","Type","Amount","Plan","Note","ApprovedBy","ApprovalData","Direction","TransferID"],
  ["PLAN","legplan","1700000000000","","","","","0.00","LegacyPlan","old plan","","","",""],
  ["ENTRY","legtx1","1699999990000","2023-11-14T12:00","p1","Atiya","Deposit","250.00","LegacyPlan","legacy deposit","","","",""],
  ["ENTRY","legtx2","1699999980000","2023-11-14T11:00","p2","Marky","Deposit","100.00","LegacyPlan","legacy deposit 2","","","",""]
 ].map(row=>row.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
 await F.setInputFiles("#fileCsv",{name:"old-legacy.csv",mimeType:"text/csv",buffer:Buffer.from(oldCsv)});
 await F.waitForTimeout(700);
 await F.click("#imGo");await F.waitForTimeout(1000);
 r=await F.evaluate(()=>{
  const p=PLANS.find(x=>x.name==="LegacyPlan"),ds=TX.filter(t=>t.cat==="LegacyPlan"),li=planLockInfo("LegacyPlan");
  return {minLock:p&&p.minLock,n:ds.length,unlocked:ds.every(t=>t.locked===false&&t.lockedAmount===0),li,tot:net(ds)};
 });
 ok(r.n===2&&r.tot===350&&r.minLock===0&&r.unlocked&&r.li.lockedAmount===0&&r.li.availableToWithdraw===350,"old-format sync CSV imports with unlocked deposits and zero floor "+JSON.stringify(r));
 await b.close();
})();
