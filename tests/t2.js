const {chromium}=require('playwright');
(async()=>{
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
