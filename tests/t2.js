const {chromium}=require('playwright');
const fs=require('fs');
(async()=>{
 // Old-format fixture (pre-lock columns) so this suite is self-contained; sync.csv comes from t.js.
 const dir="/tmp/e2e"; if(!fs.existsSync(dir)) fs.mkdirSync(dir,{recursive:true});
 const fixture=dir+"/legacy.csv";
 if(!fs.existsSync(fixture)) fs.writeFileSync(fixture,[
  ["Record","UID","Timestamp","Date","PersonKey","Person","Type","Amount","Plan","Note","ApprovedBy","ApprovalData","Direction","TransferID"],
  ["PLAN","legplan","1700000000000","","","","","0.00","Legacy Plan","old plan","","","",""],
  ["ENTRY","legtx1","1699999990000","2023-11-14T12:00","p1","Atiya","Deposit","250.00","Legacy Plan","old deposit","","","",""],
  ["ENTRY","legtx2","1699999980000","2023-11-14T11:00","p2","Marky","Deposit","100.00","Legacy Plan","old deposit 2","","","",""]
 ].map(row=>row.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n"));
 const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
 const c=await b.newContext({viewport:{width:390,height:800}});const p=await c.newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));
 await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(900);
 for(const f of ["legacy","legacy","sync"]){
  await p.setInputFiles("#fileCsv",`/tmp/e2e/${f}.csv`);await p.waitForTimeout(600);
  const go=await p.locator("#imGo").count();
  const sheet=await p.evaluate(()=>document.querySelector(".sheet")?.innerText.replace(/\s+/g," ").slice(0,160)||"");
  if(go){await p.click("#imGo");await p.waitForTimeout(800);}
  console.log(f,"| button:",go,"|",sheet,"| TX:",await p.evaluate(()=>TX.length),"net",await p.evaluate(()=>net(TX)));
  await p.evaluate(()=>closeSheet());
 }
 await b.close();
})();
