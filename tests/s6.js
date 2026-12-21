const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:["--no-sandbox"]});
const p=await(await b.newContext({viewport:{width:390,height:800}})).newPage();p.on("pageerror",e=>console.log("PAGEERR",e.message));
await p.goto("http://localhost:8123/index.html");await p.waitForTimeout(800);
const r=await p.evaluate(async()=>{setView("plans");const a=document.getElementById("view").classList.contains("enter");await new Promise(r=>setTimeout(r,1100));return [a,document.getElementById("view").classList.contains("enter")]});
console.log(r[0]&&!r[1]?"PASS":"FAIL","enter class added on tab change and removed after",r);await b.close();})();
