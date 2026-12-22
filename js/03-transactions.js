"use strict";
/* ---------- Writing transactions ---------- */
async function addTx({who, type, amount, cat, note, appr, wid}){
  const ts = Date.now();
  let parts;
  if (who === "both") parts = S.bothMode === "split" ? splitAmt(amount, people()) : people().map(p => [p, amount]);
  else parts = [[who, amount]];
  const ids = [];
  for (const [p, a] of parts) {
    const rec = {uid:uid(), ts, person:p, type, amount:a, cat, note, ...(wid ? {wid} : {})};
    if (type === "Withdrawal" && appr && !appr.skipped) rec.appr = appr;
    ids.push(await put("tx", rec));
  }
  TX = sortTx(await getAll("tx"));
  addTx.last = ids; return r2(parts.reduce((s, x) => s + x[1], 0));
}

/* ---------- Withdrawal envelopes, receipts, audit ---------- */
const ENV_LABEL = {open:"Not fully accounted", over:"Overspent", missing:"Missing receipt", pending:"Receipts pending", ok:"Balanced"};
const envOf = id => ENV.find(e => e.uid === id);
const envSpent = e => r2(e.lines.filter(l => !l.void).reduce((x, l) => x + l.amount, 0));
const envRets = e => r2(e.rets.reduce((x, r) => x + r.amount, 0));
const envDiff = e => Math.round((e.total - envSpent(e) - envRets(e)) * 100) / 100;
const envDue = e => e.ts + (S.rcDays || 3) * 864e5;
const lineRc = (e, l) => l.rc === "pending" && Date.now() > envDue(e) ? "missing" : l.rc;
function envState(e){
  const d = envDiff(e), ls = e.lines.filter(l => !l.void);
  return d > 0.005 ? "open" : d < -0.005 ? "over" : ls.some(l => lineRc(e, l) === "missing") ? "missing" : ls.some(l => l.rc === "pending") ? "pending" : "ok";
}
async function saveEnv(e){ e.id = await put("env", e); ENV = await getAll("env"); }
async function newEnvelope({wid, who, total, plan, note}){
  await saveEnv({uid:wid, ts:Date.now(), who, total, plan, note, lines:[], rets:[]});
  await logSec("env_open", who === "both" ? "" : who, `Envelope ${wid.slice(-5)}: ${money(total)} withdrawn from ${plan}`);
}
const shrink = f => new Promise((res, rej) => { const im = new Image(), u = URL.createObjectURL(f); im.onload = () => { const k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL("image/jpeg", .7)); }; im.onerror = rej; im.src = u; });
function pickPhoto(cb){ const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.setAttribute("capture", "environment"); i.onchange = async () => { if (i.files[0]) { try { cb(await shrink(i.files[0])); } catch { toast("Could not read that photo"); } } }; i.click(); }
async function attachPhoto(e, l, data){
  const h = await fprint(data); l.rid = await put("rcpt", {eid:e.uid, lid:l.id, data, hash:h, ts:Date.now()}); l.rh = h; l.rc = "have";
}
async function viewReceipt(e, l, back){
  const r = await req(store("rcpt").get(l.rid)); const ok = r && await fprint(r.data) === l.rh;
  openSheet(`<h3>Receipt · ${esc(l.cat)} ${money(l.amount)}</h3>${r ? `<img class="receipt-img" src="${r.data}" alt="Receipt">` : `<div class="empty">The photo is missing.</div>`}
    <div class="receipt-note">${ok ? `<span class="rc-stat">${ico("check")}Fingerprint matches the photo saved on ${fmtDate(r.ts)}</span>` : `<b class="wd rc-stat">${ico("alert")}This photo does not match its saved fingerprint.</b>`}</div>
    <button class="btn alt" id="rcBack">Back</button>`);
  $("#rcBack").onclick = back;
}
function envSheet(e, after){
  e = envOf(e.uid) || e;
  const diff = envDiff(e), draw = () => envSheet(e, after);
  const rcTxt = l => ({have:`<span class="rc-stat">${ico("check")}Receipt attached</span>`, none:`<span class="rc-stat">${ico("minus")}No receipt needed</span>`, waived:`<span class="rc-stat">${ico("alert", "warn")}No receipt: ${esc(l.waive)}</span>`, pending:`<span class="rc-stat">${ico("receipt")}Receipt pending</span>`, missing:`<span class="rc-stat">${ico("alert", "warn")}Missing receipt (past ${S.rcDays || 3} days)</span>`})[lineRc(e, l)];
  const open = PLANS.filter(p => !p.closed);
  openSheet(`<h3>Where did the money go?</h3>
    <div class="muted">${esc(e.plan)} · ${fmtDate(e.ts)} · receipts due by ${fmtDate(envDue(e))}</div>
    <div class="kv"><span class="muted">Withdrawn</span><b>${money(e.total)}</b></div>
    <div class="kv"><span class="muted">Spent</span><b>${money(envSpent(e))}</b></div>
    <div class="kv"><span class="muted">Returned</span><b>${money(envRets(e))}</b></div>
    <div class="kv"><span class="muted">${diff < -0.005 ? "Overspent by" : "Not yet accounted"}</span><b class="${Math.abs(diff) > 0.005 ? "wd" : "dep"}">${money(Math.abs(diff))}</b></div>
    <div class="status-line" style="margin:8px 0"><span>Status</span><b>${ENV_LABEL[envState(e)]}</b></div>
    ${e.lines.map(l => `<div class="env-line${l.void ? " void" : ""}"><div class="env-line-head"><b>${esc(l.cat)} · ${money(l.amount)}</b>${l.void ? `<span class="muted">Void</span>` : ""}</div>${l.void ? `<div class="muted">Void: ${esc(l.vreason)}</div>` : ""}<div class="muted">${esc(l.payee || "")}${l.note ? " · " + esc(l.note) : ""}</div><div class="muted">${rcTxt(l)}</div>
      ${l.void ? "" : `<div class="chips" style="margin:8px 0 0">${l.rid ? `<button class="chip" data-vr="${l.id}">View receipt</button>` : ""}${l.rc === "pending" ? `<button class="chip" data-ar="${l.id}">Add receipt</button>` : ""}<button class="chip" data-vo="${l.id}">Void</button></div>`}</div>`).join("")}
    <h3 class="sheet-sub">Add a spending line</h3>
    <label>Category</label><select id="elCat">${S.spend.map(x => `<option>${esc(x.n)}</option>`).join("")}</select>
    <label>Amount</label><input id="elAmt" inputmode="decimal" value="">
    <label>Paid to or shop (optional)</label><input id="elPay"><label>Note (optional)</label><input id="elNote">
    <div id="elRc"><label>Receipt photo</label><input id="elFile" type="file" accept="image/*" capture="environment">
      <label>If there is no photo now</label><select id="elMode"><option value="later">I will attach it later</option><option value="none">No receipt available</option></select>
      <input id="elWhy" placeholder="Reason (required if no receipt)" style="display:none;margin-top:8px"></div>
    <button class="btn" id="elAdd">Add spending line</button>
    ${diff > 0.005 ? `<h3 class="sheet-sub">Return unspent money</h3><div class="row"><input id="rtAmt" inputmode="decimal" value="${diff}"><select id="rtPlan">${open.map(p => `<option ${p.name === e.plan ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div><button class="btn alt" id="rtGo">Return to this plan</button>` : ""}
    <button class="btn alt sm" id="elDone">${diff > 0.005 ? "Fill in later" : "Done"}</button>`, after);
  const need = () => (S.spend.find(x => x.n === $("#elCat").value) || {r:true}).r;
  const sync = () => { $("#elRc").style.display = need() ? "" : "none"; $("#elWhy").style.display = $("#elMode").value === "none" ? "" : "none"; };
  $("#elCat").onchange = sync; $("#elMode").onchange = sync; sync();
  $("#elDone").onclick = closeSheet;
  const keep = after; // closing via buttons should not run `after` twice
  $("#elAdd").onclick = async () => {
    const a = validAmount($("#elAmt").value), cat = $("#elCat").value, why = $("#elWhy").value.trim(), f = $("#elFile").files[0];
    if (!a) return toast("Enter the amount spent");
    if (a > diff + 0.001 && !confirm("This is more than what is left from the withdrawal. Add it anyway?")) return;
    if (need() && !f && $("#elMode").value === "none" && !why) return toast("Give a reason for no receipt");
    const l = {id:uid(), ts:Date.now(), cat, amount:a, payee:$("#elPay").value.trim(), note:$("#elNote").value.trim(), rc:need() ? ($("#elMode").value === "none" && !f ? "waived" : "pending") : "none", waive:why};
    if (need() && f) { try { await attachPhoto(e, l, await shrink(f)); } catch { return toast("Could not read that photo"); } }
    e.lines.push(l); await saveEnv(e);
    await logSec("env_line", e.who === "both" ? "" : e.who, `Envelope ${e.uid.slice(-5)}: ${money(a)} ${cat}${l.payee ? " at " + l.payee : ""}, receipt ${l.rc}${l.rh ? " (fp " + l.rh.slice(0, 8) + ")" : ""}`);
    draw();
  };
  if ($("#rtGo")) $("#rtGo").onclick = async () => {
    const a = validAmount($("#rtAmt").value), plan = $("#rtPlan").value;
    if (!a || a > diff + 0.001) return toast("Enter an amount up to " + money(diff));
    const parts = e.who === "both" ? splitAmt(a, people()) : [[e.who, a]], ts = Date.now();
    for (const [p, x] of parts) await put("tx", {uid:uid(), ts, person:p, type:"Deposit", amount:x, cat:plan, note:"Returned from withdrawal " + e.uid.slice(-5), ret:true, wid:e.uid});
    TX = sortTx(await getAll("tx")); e.rets.push({id:uid(), ts, amount:a, plan}); await saveEnv(e);
    await logSec("env_return", e.who === "both" ? "" : e.who, `Envelope ${e.uid.slice(-5)}: ${money(a)} returned to ${plan}`);
    render(); draw();
  };
  const q = a => [...$("#sheet").querySelectorAll(`[data-${a}]`)], line = b => e.lines.find(l => l.id === b.dataset[Object.keys(b.dataset)[0]]);
  q("vr").forEach(b => b.onclick = () => viewReceipt(e, line(b), draw));
  q("ar").forEach(b => b.onclick = () => pickPhoto(async d => { const l = line(b); await attachPhoto(e, l, d); await saveEnv(e); await logSec("env_receipt", e.who === "both" ? "" : e.who, `Envelope ${e.uid.slice(-5)}: receipt attached to ${l.cat} ${money(l.amount)} (fp ${l.rh.slice(0, 8)})`); render(); draw(); }));
  q("vo").forEach(b => b.onclick = async () => {
    const r = (prompt("Why is this line being voided?") || "").trim(); if (!r) return toast("A reason is required");
    const l = line(b); l.void = true; l.vreason = r; await saveEnv(e);
    await logSec("env_void", e.who === "both" ? "" : e.who, `Envelope ${e.uid.slice(-5)}: voided ${l.cat} ${money(l.amount)}. Reason: ${r}`); render(); draw();
  });
}
async function checkReceipts(){
  let ch = false;
  for (const e of ENV) for (const l of e.lines) if (!l.void && lineRc(e, l) === "missing" && !NOTIFS.fired["rc:" + l.id]) {
    NOTIFS.fired["rc:" + l.id] = 1; ch = true;
    await pushNote("receipt", "Missing receipt", `${money(l.amount)} ${l.cat} from ${fmtDate(e.ts)} still needs a receipt.`);
  }
  if (ch) await saveNotifs();
}
function envHomeCard(){
  if (!ENV.length) return "";
  const att = ENV.filter(e => envState(e) !== "ok").sort((a, b) => b.ts - a.ts);
  const miss = ENV.reduce((n, e) => n + e.lines.filter(l => !l.void && lineRc(e, l) === "missing").length, 0);
  return `<div class="card"><div class="card-head">${ico("receipt")}<h2>Receipts and spending</h2></div>
    <div class="kv" style="padding-top:0"><span class="muted">Envelopes needing attention</span><b class="${att.length ? "wd" : ""}">${att.length}</b></div>
    <div class="kv"><span class="muted">Missing receipts</span><b class="${miss ? "wd" : ""}">${miss}</b></div>
    ${att.length ? `<div class="list">${att.slice(0, 3).map(e => `<div class="item env-item" data-env="${e.uid}"><div class="mid"><div class="t">${money(e.total)} · ${esc(e.plan)}</div><div class="muted">${fmtDate(e.ts)} · ${ENV_LABEL[envState(e)]}</div></div></div>`).join("")}</div>` : ""}
    <button class="btn alt sm" id="goAud">Open receipts audit</button></div>`;
}

function renderAudit(tabs){
  const L = ENV.slice().sort((a, b) => b.ts - a.ts), shown = L.filter(e => audF === "all" || envState(e) === audF);
  const sum = a => a.reduce((x, y) => x + y, 0), live = e => e.lines.filter(l => !l.void);
  const need = sum(L.flatMap(e => live(e).filter(l => l.rc !== "none").map(l => l.amount))), have = sum(L.flatMap(e => live(e).filter(l => l.rc === "have").map(l => l.amount)));
  const cats = {}; L.forEach(e => live(e).forEach(l => { cats[l.cat] = (cats[l.cat] || 0) + l.amount; }));
  const kv = (a, b) => `<div class="kv"><span class="muted">${a}</span><b>${b}</b></div>`;
  $("#view").innerHTML = tabs + `<div class="card"><h2>Receipts audit</h2>
    ${kv("Withdrawn through envelopes", money(sum(L.map(e => e.total))))}${kv("Spent", money(sum(L.map(envSpent))))}${kv("Returned", money(sum(L.map(envRets))))}${kv("Not accounted", money(sum(L.map(e => Math.max(0, envDiff(e))))))}
    ${kv("Receipt coverage", (need ? Math.round(have / need * 100) : 100) + "% of receipt-needed spending")}
    <div class="muted" id="chain" style="margin-top:10px">Checking log integrity…</div></div>
    <div class="card"><h2>Spending by category</h2>${Object.keys(cats).length ? Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => kv(esc(k), money(v))).join("") : `<div class="empty">No spending lines yet.</div>`}</div>
    <div class="chips" style="margin:0 0 12px">${[["all", "All"], ...Object.entries(ENV_LABEL)].map(([k, l]) => `<button class="chip ${audF === k ? "on" : ""}" data-af="${k}">${l}</button>`).join("")}</div>
    ${shown.map(e => `<div class="card env-audit-card" data-env="${e.uid}"><div class="top"><b>${money(e.total)} · ${esc(e.plan)}</b><span class="muted">${fmtDate(e.ts)}</span></div><div class="muted" style="margin-top:4px">${e.lines.filter(l => !l.void).length} line(s) · spent ${money(envSpent(e))} · returned ${money(envRets(e))}</div><div class="state">${ENV_LABEL[envState(e)]}</div></div>`).join("") || `<div class="card empty">Nothing matches.</div>`}
    <button class="btn alt noprint" id="audCsv">Export spending lines (CSV)</button>`;
  chainStatus().then(showChain);
}

async function audCsv(){
  const ch = await chainStatus(), rows = [["Receipts and spending audit"], ["Generated", new Date().toLocaleString("en-PH")], ["Log chain", ch.ok ? "intact (" + ch.n + " protected entries)" : "BROKEN at entry #" + ch.bad], [],
    ["Envelope", "Withdrawn on", "People", "Plan", "Withdrawal total", "Approved by", "Line date", "Category", "Payee", "Note", "Amount", "Receipt", "Receipt fingerprint", "Reason", "Void", "Envelope status", "Spent", "Returned", "Not accounted"]];
  ENV.slice().sort((a, b) => a.ts - b.ts).forEach(e => {
    const ap = TX.find(t => t.wid === e.uid && t.appr), head = [e.uid.slice(-5), isoLocal(e.ts), e.who === "both" ? "Both" : nameOf(e.who), e.plan, e.total.toFixed(2), ap ? apprText(ap.appr) : ""], tail = [ENV_LABEL[envState(e)], envSpent(e).toFixed(2), envRets(e).toFixed(2), envDiff(e).toFixed(2)];
    if (!e.lines.length) rows.push([...head, "", "", "", "", "", "", "", "", "", ...tail]);
    e.lines.forEach(l => rows.push([...head, isoLocal(l.ts), l.cat, l.payee || "", l.note || "", l.amount.toFixed(2), lineRc(e, l), l.rh || "", l.void ? l.vreason : l.waive || "", l.void ? "VOID" : "", ...tail]));
  });
  rows.push([], ["Returns", "Envelope", "Date", "Amount", "Plan"]);
  ENV.forEach(e => e.rets.forEach(r => rows.push(["", e.uid.slice(-5), isoLocal(r.ts), r.amount.toFixed(2), r.plan])));
  downloadCsv(`spending-audit-${stamp()}.csv`, rows); toast("Audit exported");
}

/* ---------- Alerts, pace coach, pinned summary ---------- */
const saveNotifs = () => put("kv", {k:"notifs", v:NOTIFS});
function updateBell(){ const n = NOTIFS.list.filter(x => !x.read).length, b = $("#bellN"); if (b) { b.textContent = n > 9 ? "9+" : n; b.style.display = n ? "grid" : "none"; } }
async function pushNote(kind, title, body){
  NOTIFS.list.unshift({id:uid(), ts:Date.now(), kind, title, body, read:false}); NOTIFS.list.length = Math.min(NOTIFS.list.length, 100);
  await saveNotifs(); updateBell(); toast(title);
  if ("Notification" in window && Notification.permission === "granted" && navigator.serviceWorker) {
    try { (await navigator.serviceWorker.ready).showNotification(title, {body, icon:"icon-192.png", badge:"icon-192.png", tag:"n-" + kind + "-" + Date.now()}); } catch {}
  }
}
function paceInfo(p){
  const tgt = Number(p.target) || 0; if (!tgt) return null;
  const cur = net(TX.filter(t => t.cat === p.name)), left = tgt - cur;
  if (left <= 0) return {done:true, cur, tgt, left:0};
  if (!p.date) return {cur, tgt, left};
  const days = Math.ceil((new Date(p.date + "T23:59:59") - Date.now()) / 864e5);
  if (days < 0) return {cur, tgt, left, missed:true};
  const rate = sumBy(TX.filter(t => t.cat === p.name && t.ts > Date.now() - 56 * 864e5), "Deposit") / 8;
  const need = left / Math.max(days / 7, 1 / 7);
  return {cur, tgt, left, days, need, rate, behind:need > rate + 0.01};
}
function paceText(p){
  const i = paceInfo(p); if (!i || i.done) return "";
  if (i.missed) return `Missed by ${money(i.left)}`;
  if (i.need == null) return "";
  return `Save ${money(i.need)}/week to finish on time · ${i.behind ? "behind, you average " + money(i.rate) + "/week" : "on track (" + money(i.rate) + "/week lately)"}`;
}
function celebrate(it){
  const dep = TX.filter(t => t.type === "Deposit" && (it.key === "main" || t.cat === it.name));
  const who = ppl().map(p => `<span style="color:${colorOf(p)}">${esc(nameOf(p))} ${money(sumBy(dep.filter(t => t.person === p), "Deposit"))}</span>`).join(" · ");
  const conf = Array.from({length:36}, () => `<i style="left:${Math.random() * 100}%;background:hsl(${Math.random() * 360},80%,55%);animation-delay:${Math.random() * .8}s"></i>`).join("");
  openSheet(`<div class="conf">${conf}</div><div class="celebrate"><div class="celebrate-mark"><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg></div><h3>${esc(it.name)} reached!</h3>
    <div class="muted">${money(it.cur)} saved of ${money(it.tgt)}</div><div class="who">${who}</div></div>
    <button class="btn" onclick="closeSheet()">Yay!</button>`);
  navigator.vibrate && navigator.vibrate([60, 40, 60]);
}
let checking = false;
async function checkGoals(){
  if (checking) return; checking = true;
  try {
    const F = NOTIFS.fired, quiet = !NOTIFS.base; let changed = false, celeb = null;
    const mark = (k, on) => { if (on && !F[k]) { F[k] = 1; changed = true; return true; } if (!on && F[k]) { delete F[k]; changed = true; } return false; };
    const items = PLANS.filter(p => Number(p.target) > 0 && !p.closed).map(p => ({key:p.uid, name:p.name, cur:net(TX.filter(t => t.cat === p.name)), tgt:Number(p.target), p}));
    const g = Number(S.goal) || 0; if (g) items.push({key:"main", name:"Main savings goal", cur:net(TX), tgt:g});
    for (const it of items) {
      const pct = it.cur / it.tgt * 100; let top = 0;
      for (const th of [25, 50, 75, 90, 100]) if (mark(`${it.key}:${th}`, pct >= th)) top = th;
      if (top && !quiet) {
        if (top === 100) { await pushNote("goal", `${it.name} reached`, `${money(it.cur)} of ${money(it.tgt)} saved.`); celeb = it; }
        else await pushNote("milestone", `${it.name}: ${top}% there`, `${money(it.cur)} of ${money(it.tgt)}. ${money(it.tgt - it.cur)} to go.`);
      }
      if (it.p && it.p.date && pct < 100) {
        const i = paceInfo(it.p);
        if (i.missed && mark(`miss:${it.key}:${it.p.date}`, true) && !quiet) await pushNote("missed", `${it.name} missed its date`, `Short by ${money(i.left)}. Change the goal or date in Plans.`);
        if (!i.missed && i.days <= 14 && i.behind && mark(`risk:${it.key}:${it.p.date}`, true) && !quiet) await pushNote("risk", `${it.name} is at risk`, `${i.days} day${i.days === 1 ? "" : "s"} left. You need ${money(i.need)}/week.`);
      }
    }
    if (!NOTIFS.base) { NOTIFS.base = true; changed = true; }
    if (changed) await saveNotifs();
    if (celeb && !$("#sheetBg").classList.contains("show")) celebrate(celeb);
  } finally { checking = false; }
}
function bellSheet(){
  const L = NOTIFS.list;
  openSheet(`<h3>Alerts</h3>${L.length ? L.slice(0, 40).map(n => `<div class="sec"><div class="when">${fmtDate(n.ts)}<br>${fmtTime(n.ts)}</div><div><b>${esc(n.title)}</b>${n.read ? "" : ' <span class="pill">new</span>'}<div class="muted">${esc(n.body)}</div></div></div>`).join("") : `<div class="empty">No alerts yet. Milestones, reached goals and missed dates will show here.</div>`}
    <button class="btn alt sm" onclick="closeSheet()">Close</button>`, async () => { L.forEach(n => n.read = true); await saveNotifs(); updateBell(); if (view === "home") renderHome(); });
}
let pinT;
function pinSummary(){
  if (!S.pin || !("Notification" in window) || Notification.permission !== "granted" || !navigator.serviceWorker) return;
  clearTimeout(pinT); pinT = setTimeout(async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const top = PLANS.filter(p => Number(p.target) > 0 && !p.closed).map(p => ({n:p.name, c:net(TX.filter(t => t.cat === p.name)), g:Number(p.target)})).sort((a, b) => b.c / b.g - a.c / a.g).slice(0, 3);
      const W = TX.filter(t => t.type === "Withdrawal" && ymKey(t.ts) === ymKey(Date.now())).reduce((s, t) => s + t.amount, 0);
      reg.showNotification(`${money(net(TX))} saved`, {body:(top.map(x => `${x.n} ${Math.round(Math.min(Math.max(x.c / x.g, 0), 1) * 100)}%`).join(" · ") || "No plan goals yet") + `\nWithdrawn this month: ${money(W)}`, tag:"summary", renotify:false, silent:true, requireInteraction:true, icon:"icon-192.png", badge:"icon-192.png"});
    } catch {}
  }, 600);
}

/* ---------- Magic Bento cards: global-cursor spotlight, border glow, tilt and click ripple ---------- */
const bentoReduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : {matches:false};
const bentoAnim = () => document.documentElement.getAttribute("data-anim") || "full";

function bentoBind(el){
  if (!el || el.dataset.bento) return;
  el.dataset.bento = "1";
  el.addEventListener("mousemove", (e) => {
    const a = bentoAnim();
    if (bentoReduce.matches || a === "off") {
      el.style.transform = "perspective(800px) rotateX(0deg) rotateY(0deg)";
      return;
    }
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const k = a === "calm" ? 0.45 : 1;
    const rotateX = (((e.clientY - rect.top) / rect.height - 0.5) * -6 * k);
    const rotateY = (((e.clientX - rect.left) / rect.width - 0.5) * 6 * k);
    el.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
  });
  el.addEventListener("mouseleave", () => {
    el.style.transform = "perspective(800px) rotateX(0deg) rotateY(0deg)";
  });
  el.addEventListener("click", (e) => {
    if (bentoReduce.matches || bentoAnim() === "off") return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const size = Math.max(rect.width, rect.height) * 0.5;
    const ripple = document.createElement("span");
    ripple.className = "magic-bento-ripple";
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
    if (bentoAnim() === "calm") ripple.style.animationDuration = ".42s";
    el.appendChild(ripple);
    setTimeout(() => ripple.remove(), 600);
  });
}

function enhanceBento(root){
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll(".card, .notice-card").forEach(el => {
    if (!el.classList.contains("magic-bento")) el.classList.add("magic-bento");
    bentoBind(el);
  });
}

// One global tracker: every card reads the cursor in its own coordinate space, so a card
// next to the pointer lights up along the shared edge without the pointer touching it.
document.addEventListener("mousemove", (e) => {
  document.querySelectorAll(".magic-bento").forEach((card) => {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty("--mouse-x", `${x}px`);
    card.style.setProperty("--mouse-y", `${y}px`);
    card.style.setProperty("--glow-opacity", "1");
  });
});

document.addEventListener("mouseleave", () => {
  document.querySelectorAll(".magic-bento").forEach((card) => {
    card.style.setProperty("--glow-opacity", "0");
  });
});

