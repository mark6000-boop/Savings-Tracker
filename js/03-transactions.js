"use strict";
/* ---------- Writing transactions ---------- */
async function addTx({who, type, amount, cat, note, appr, wid, lockAmount}){
  const ts = Date.now();
  let parts;
  if (who === "both") parts = S.bothMode === "split" ? splitAmt(amount, people()) : people().map(p => [p, amount]);
  else parts = [[who, amount]];
  const ids = [];
  const depTotalC = parts.reduce((s, x) => s + centsOf(x[1]), 0);
  const lockC = type === "Deposit" ? Math.min(Math.max(0, centsOf(lockAmount)), depTotalC) : 0;
  const lockParts = lockC > 0 ? apportionCents(lockC, parts.map(x => centsOf(x[1]))) : [];
  for (let i = 0; i < parts.length; i++) {
    const [p, a] = parts[i];
    const rec = {uid:uid(), ts, person:p, type, amount:a, cat, note, ...(wid ? {wid} : {})};
    if (type === "Deposit") {
      const lc = Math.min(lockParts[i] || 0, centsOf(a));
      rec.locked = lc > 0; rec.lockedAmount = fromCents(lc);
    }
    if (type === "Withdrawal" && appr && !appr.skipped) rec.appr = appr;
    ids.push(await put("tx", rec));
  }
  TX = sortTx(await getAll("tx"));
  if (lockC > 0) await logSec("deposit_lock", who === "both" ? "" : who, `${money(fromCents(lockC))} locked on a deposit to ${cat}${ids.length ? ` (#${ids.join(", #")})` : ""}`);
  if (typeof invalidateOtherPages === "function") invalidateOtherPages("add");
  addTx.last = ids; return r2(parts.reduce((s, x) => s + x[1], 0));
}
/* Lock part or all of an existing deposit (amount 0 unlocks it). Logged to the security log. */
async function updateDepositLock(t, amount){
  if (!t || t.type !== "Deposit") return false;
  const prevC = centsOf(txLockedAmount(t)), maxC = Math.max(0, centsOf(t.amount));
  const nextC = Math.max(0, Math.min(maxC, centsOf(amount)));
  if (nextC <= 0) return clearDepositLock(t);
  if (prevC === nextC) return false;
  const prev = fromCents(prevC);
  t.locked = true; t.lockedAmount = fromCents(nextC);
  await put("tx", t);
  TX = sortTx(await getAll("tx"));
  if (nextC < prevC) await logSec("deposit_unlock", t.person, `Deposit #${t.id} in ${t.cat}: lock reduced from ${money(prev)} to ${money(t.lockedAmount)}`);
  else await logSec("deposit_lock", t.person, prevC > 0
    ? `Deposit #${t.id} in ${t.cat}: lock changed from ${money(prev)} to ${money(t.lockedAmount)}`
    : `${money(t.lockedAmount)} of deposit #${t.id} (${money(t.amount)}) locked in ${t.cat}`);
  return true;
}
async function clearDepositLock(t){
  if (!t || t.type !== "Deposit") return false;
  const prev = txLockedAmount(t);
  if (!(prev > 0.004)) return false;
  t.locked = false; t.lockedAmount = 0;
  await put("tx", t);
  TX = sortTx(await getAll("tx"));
  await logSec("deposit_unlock", t.person, `${money(prev)} unlocked on deposit #${t.id} in ${t.cat}; now available to withdraw or move`);
  return true;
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
  const body = pageBody("report"); if (!body) return;
  body.innerHTML = tabs + `<div class="card"><h2>Receipts audit</h2>
    ${kv("Withdrawn through envelopes", money(sum(L.map(e => e.total))))}${kv("Spent", money(sum(L.map(envSpent))))}${kv("Returned", money(sum(L.map(envRets))))}${kv("Not accounted", money(sum(L.map(e => Math.max(0, envDiff(e))))))}
    ${kv("Receipt coverage", (need ? Math.round(have / need * 100) : 100) + "% of receipt-needed spending")}
    <div class="muted" id="chain" style="margin-top:10px">Checking log integrity…</div></div>
    <div class="card"><h2>Spending by category</h2>${Object.keys(cats).length ? Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => kv(esc(k), money(v))).join("") : `<div class="empty">No spending lines yet.</div>`}</div>
    <div class="chips" style="margin:0 0 12px">${[["all", "All"], ...Object.entries(ENV_LABEL)].map(([k, l]) => `<button class="chip ${audF === k ? "on" : ""}" data-af="${k}">${l}</button>`).join("")}</div>
    ${shown.map(e => `<div class="card env-audit-card" data-env="${e.uid}"><div class="top"><b>${money(e.total)} · ${esc(e.plan)}</b><span class="muted">${fmtDate(e.ts)}</span></div><div class="muted" style="margin-top:4px">${e.lines.filter(l => !l.void).length} line(s) · spent ${money(envSpent(e))} · returned ${money(envRets(e))}</div><div class="state">${ENV_LABEL[envState(e)]}</div></div>`).join("") || `<div class="card empty">Nothing matches.</div>`}
    <button class="btn alt noprint" id="audCsv">Export spending lines (CSV)</button>`;
  pageRendered("report");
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

/* ---------- Magic Bento cards: pointer spotlight, border glow, tilt, ripples and touch ambient drift ---------- */
const bentoReduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : {matches:false};
const bentoCoarse = window.matchMedia ? window.matchMedia("(pointer: coarse)") : {matches:false};
const bentoAnim = () => document.documentElement.getAttribute("data-anim") || "full";
const bentoMotionOff = () => bentoReduce.matches || bentoAnim() === "off";
const BENTO_T = {
  ambientOpacity: 0.3,
  ambientInner: 0.45,
  ambientBorder: 1,
  ambientPeriod: 12000,
  ambientFadeIn: 600,
  ambientFadeOut: 500,
  tapHold: 500,
  activeFadeIn: 100,
  activeFadeOut: 450,
  scrollFadeOut: 420,
  idleDelay: 1650,
  scrollThreshold: 9,
  dragThreshold: 6,
  mouseFade: 300
};
const bentoEase = {
  out: t => 1 - Math.pow(1 - t, 3),
  inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  linear: t => t
};
const BENTO = {
  cards: new Set(),
  raf: 0,
  lastTs: 0,
  phase: 0,
  touchMode: !!bentoCoarse.matches,
  ambientReady: !!bentoCoarse.matches && !bentoMotionOff() && !document.hidden,
  ambientRunning: false,
  scrolling: false,
  inputFocused: false,
  hidden: !!document.hidden,
  idleTimer: 0,
  holdTimer: 0,
  focusTimer: 0,
  rippleTimers: new Set(),
  pointer: null,
  active: null,
  lastTilt: null,
  touchRipple: null
};

function bentoState(el){
  let st = el.__bentoState;
  if (!st) {
    st = el.__bentoState = {
      el, x: -999, y: -999, appliedX: -999, appliedY: -999,
      op: 0, target: 0, appliedOp: 0,
      inner: 1, border: 1, appliedInner: null, appliedBorder: null,
      mode: "none", fade: null, leaveHandler: null
    };
  }
  return st;
}

function bentoRequestTick(){
  if (!BENTO.raf && !BENTO.hidden && !document.hidden) BENTO.raf = requestAnimationFrame(bentoTick);
}

function bentoCurrentOp(st, now){
  if (!st.fade) return st.op;
  const f = st.fade;
  if (f.dur <= 0) return f.to;
  const t = Math.min(1, Math.max(0, (now - f.start) / f.dur));
  return f.from + (f.to - f.from) * bentoEase[f.ease](t);
}

function bentoFade(st, to, dur, easeName){
  if (!st) return;
  if (st.fade && st.fade.to === to && st.target === to) return;
  if (!st.fade && Math.abs(st.op - to) < 0.0001) { st.target = to; st.op = to; return; }
  const now = performance.now();
  const from = bentoCurrentOp(st, now);
  const d = bentoMotionOff() ? 0 : Math.max(0, dur || 0);
  st.target = to;
  if (d <= 0) {
    st.fade = null;
    st.op = to;
    bentoOnFadeDone(st);
    bentoRequestTick();
    return;
  }
  st.fade = {from, to, start: now, dur: d, ease: bentoEase[easeName] ? easeName : "out"};
  bentoRequestTick();
}

function bentoOnFadeDone(st){
  if (st.op <= 0.0001) {
    st.op = 0;
    if (st.mode === "active") {
      if (BENTO.active && BENTO.active.card === st.el && BENTO.active.phase === "fading") BENTO.active = null;
      if (!BENTO.active || BENTO.active.card !== st.el) st.mode = "none";
    } else if (st.mode === "ambient" || st.mode === "desktop") {
      st.mode = "none";
    }
  }
}

function bentoApplyState(st){
  const el = st.el;
  if (st.x !== st.appliedX || st.y !== st.appliedY) {
    const xs = `${st.x}px`, ys = `${st.y}px`;
    el.style.setProperty("--glow-x", xs);
    el.style.setProperty("--glow-y", ys);
    el.style.setProperty("--mouse-x", xs);
    el.style.setProperty("--mouse-y", ys);
    st.appliedX = st.x; st.appliedY = st.y;
  }
  if (st.op !== st.appliedOp) {
    const oval = Math.round(st.op * 1000) / 1000;
    el.style.setProperty("--glow-opacity", String(oval));
    st.op = oval;
    st.appliedOp = oval;
  }
  if (st.inner !== st.appliedInner) {
    el.style.setProperty("--glow-inner", String(st.inner));
    st.appliedInner = st.inner;
  }
  if (st.border !== st.appliedBorder) {
    el.style.setProperty("--glow-border", String(st.border));
    st.appliedBorder = st.border;
  }
}

function bentoSetAmbientPosition(card, st){
  const rect = card.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const theta = (BENTO.phase / BENTO_T.ambientPeriod) * Math.PI * 2;
  st.x = rect.width / 2 + Math.cos(theta) * rect.width * 0.43;
  st.y = rect.height / 2 + Math.sin(theta) * rect.height * 0.43;
}

function bentoStartAmbientCard(card){
  const st = bentoState(card);
  if (st.mode === "active" || st.mode === "desktop") return;
  st.mode = "ambient";
  st.inner = BENTO_T.ambientInner;
  st.border = BENTO_T.ambientBorder;
  bentoSetAmbientPosition(card, st);
  bentoFade(st, BENTO_T.ambientOpacity, BENTO_T.ambientFadeIn, "inOut");
}

function bentoShouldAmbient(){
  return !!BENTO.touchMode && BENTO.ambientReady && !BENTO.scrolling &&
    !BENTO.pointer && !BENTO.active && !BENTO.inputFocused &&
    !BENTO.hidden && !document.hidden && !bentoMotionOff();
}

function bentoStopAmbient(){
  BENTO.ambientReady = false;
  BENTO.ambientRunning = false;
  BENTO.cards.forEach(card => {
    if (!card.isConnected) return;
    const st = bentoState(card);
    if (st.mode === "ambient") bentoFade(st, 0, BENTO_T.ambientFadeOut, "out");
  });
  bentoRequestTick();
}

function bentoSyncAmbient(){
  const want = bentoShouldAmbient();
  if (want) {
    if (!BENTO.ambientRunning) BENTO.ambientRunning = true;
    BENTO.cards.forEach(card => {
      if (!card.isConnected) return;
      const st = bentoState(card);
      if (st.mode === "none" || (st.mode === "ambient" && st.target !== BENTO_T.ambientOpacity)) bentoStartAmbientCard(card);
    });
    bentoRequestTick();
  } else {
    const was = BENTO.ambientRunning;
    BENTO.ambientRunning = false;
    BENTO.cards.forEach(card => {
      if (!card.isConnected) return;
      const st = bentoState(card);
      if (st.mode === "ambient") bentoFade(st, 0, BENTO_T.ambientFadeOut, "out");
    });
    if (was) bentoRequestTick();
  }
}

function bentoRemoveCard(card){
  const st = card.__bentoState;
  if (st && st.leaveHandler) card.removeEventListener("pointerleave", st.leaveHandler);
  delete card.__bentoState;
  delete card.__bentoLayer;
  BENTO.cards.delete(card);
  if (BENTO.lastTilt === card) BENTO.lastTilt = null;
  if (BENTO.active && BENTO.active.card === card) BENTO.active = null;
  if (BENTO.pointer && BENTO.pointer.card === card) {
    BENTO.pointer.card = null;
    BENTO.pointer.scroll = true;
  }
}

function bentoPrune(){
  for (const card of Array.from(BENTO.cards)) if (!card.isConnected) bentoRemoveCard(card);
}

function bentoLayer(card){
  let layer = card.__bentoLayer;
  if (!layer || layer.parentNode !== card) {
    layer = null;
    for (const ch of card.children) {
      if (ch.classList && ch.classList.contains("magic-bento-layer")) { layer = ch; break; }
    }
    if (!layer) {
      layer = document.createElement("span");
      layer.className = "magic-bento-layer";
      layer.setAttribute("aria-hidden", "true");
      card.appendChild(layer);
    }
    card.__bentoLayer = layer;
  }
  return layer;
}

function bentoSpawnRipple(card, clientX, clientY, keyboard){
  if (!card || !card.isConnected || bentoMotionOff()) return;
  const rect = card.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  let px = clientX - rect.left;
  let py = clientY - rect.top;
  if (keyboard || !isFinite(px) || !isFinite(py)) { px = rect.width / 2; py = rect.height / 2; }
  const size = Math.max(rect.width, rect.height) * 0.5;
  const ripple = document.createElement("span");
  ripple.className = "magic-bento-ripple";
  ripple.setAttribute("aria-hidden", "true");
  ripple.style.width = ripple.style.height = `${size}px`;
  ripple.style.left = `${px - size / 2}px`;
  ripple.style.top = `${py - size / 2}px`;
  if (bentoAnim() === "calm") ripple.style.animationDuration = ".42s";
  bentoLayer(card).appendChild(ripple);
  const timer = setTimeout(() => {
    BENTO.rippleTimers.delete(timer);
    ripple.remove();
  }, bentoAnim() === "calm" ? 480 : 640);
  BENTO.rippleTimers.add(timer);
}

function bentoResetTilt(el){
  if (el) el.style.transform = "perspective(800px) rotateX(0deg) rotateY(0deg)";
}

function bentoClearTilt(){
  if (BENTO.lastTilt) { bentoResetTilt(BENTO.lastTilt); BENTO.lastTilt = null; }
}

function bentoTilt(e){
  const card = e.target && e.target.closest ? e.target.closest(".magic-bento") : null;
  if (!card) { bentoClearTilt(); return; }
  if (BENTO.lastTilt && BENTO.lastTilt !== card) bentoResetTilt(BENTO.lastTilt);
  BENTO.lastTilt = card;
  const a = bentoAnim();
  if (bentoReduce.matches || a === "off") {
    bentoResetTilt(card);
    return;
  }
  const rect = card.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const k = a === "calm" ? 0.45 : 1;
  const rotateX = (((e.clientY - rect.top) / rect.height - 0.5) * -6 * k);
  const rotateY = (((e.clientX - rect.left) / rect.width - 0.5) * 6 * k);
  card.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
}

function bentoBind(el){
  if (!el || el.dataset.bento) return;
  el.dataset.bento = "1";
  bentoLayer(el);
  const st = bentoState(el);
  st.leaveHandler = (e) => {
    if (!bentoIsDesktopMouse(e)) return;
    if (BENTO.lastTilt === el) { bentoResetTilt(el); BENTO.lastTilt = null; }
  };
  el.addEventListener("pointerleave", st.leaveHandler, {passive:true});
  BENTO.cards.add(el);
  if (BENTO.ambientRunning && bentoShouldAmbient()) bentoStartAmbientCard(el);
  bentoRequestTick();
}

function enhanceBento(root){
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll(".card, .notice-card").forEach(el => {
    if (!el.classList.contains("magic-bento")) el.classList.add("magic-bento");
    bentoBind(el);
  });
  bentoPrune();
  if (BENTO.inputFocused && !bentoActiveInput()) {
    BENTO.inputFocused = false;
    if (BENTO.touchMode && !BENTO.hidden) bentoScheduleIdle();
  }
  bentoSyncAmbient();
  bentoRequestTick();
}

function bentoIsTouchPointer(e){
  if (!e) return false;
  if (e.pointerType === "touch" || e.pointerType === "pen") return true;
  return !!bentoCoarse.matches;
}

function bentoIsDesktopMouse(e){
  if (!e) return false;
  if (bentoCoarse.matches) return false;
  return e.pointerType === "mouse" || !e.pointerType;
}

function bentoInputTarget(el){
  if (!el || !el.tagName || !el.closest) return false;
  const tag = el.tagName;
  let ok = false;
  if (tag === "INPUT") {
    const type = (el.getAttribute("type") || "text").toLowerCase();
    ok = !/^(checkbox|radio|button|submit|reset|range|file|color|hidden|image)$/.test(type);
  } else if (tag === "SELECT" || tag === "TEXTAREA") ok = true;
  if (!ok) return false;
  return !!el.closest(".magic-bento");
}

function bentoActiveInput(){
  const el = document.activeElement;
  if (!bentoInputTarget(el)) return null;
  try { if (el.getClientRects && !el.getClientRects().length) return null; } catch (_) {}
  return el;
}

function bentoScheduleIdle(delay){
  clearTimeout(BENTO.idleTimer);
  BENTO.idleTimer = setTimeout(bentoOnIdle, typeof delay === "number" ? delay : BENTO_T.idleDelay);
}

function bentoOnIdle(){
  BENTO.idleTimer = 0;
  if (document.hidden || BENTO.inputFocused || BENTO.pointer) return;
  if (BENTO.active) { BENTO.idleTimer = setTimeout(bentoOnIdle, 120); return; }
  if (!BENTO.touchMode || bentoMotionOff()) return;
  BENTO.scrolling = false;
  BENTO.ambientReady = true;
  bentoSyncAmbient();
  bentoRequestTick();
}

function bentoEnterScroll(){
  if (!BENTO.touchMode && !BENTO.pointer && !BENTO.active) return;
  BENTO.scrolling = true;
  BENTO.ambientReady = false;
  clearTimeout(BENTO.holdTimer); BENTO.holdTimer = 0;
  if (BENTO.pointer) BENTO.pointer.scroll = true;
  bentoStopAmbient();
  if (BENTO.active) bentoFadeActiveOut(BENTO.active, BENTO_T.scrollFadeOut);
  bentoScheduleIdle();
  bentoRequestTick();
}

function bentoOnScroll(){
  if (!BENTO.touchMode && !BENTO.pointer && !BENTO.active) return;
  bentoEnterScroll();
}

function bentoStopDesktopGlow(){
  bentoClearTilt();
  BENTO.cards.forEach(card => {
    if (!card.isConnected) return;
    const st = bentoState(card);
    if (st.mode === "desktop") bentoFade(st, 0, BENTO_T.mouseFade, "out");
  });
  bentoRequestTick();
}

function bentoUpdateDesktop(e){
  if (BENTO.inputFocused && bentoActiveInput()) return;
  if (BENTO.touchMode) {
    BENTO.touchMode = false;
    BENTO.ambientReady = false;
    BENTO.scrolling = false;
    clearTimeout(BENTO.idleTimer); BENTO.idleTimer = 0;
    bentoStopAmbient();
    bentoClearTilt();
  }
  if (!BENTO.cards.size) return;
  BENTO.cards.forEach(card => {
    if (!card.isConnected) return;
    const st = bentoState(card);
    const rect = card.getBoundingClientRect();
    st.x = e.clientX - rect.left;
    st.y = e.clientY - rect.top;
    const wasDesktop = st.mode === "desktop";
    if (!wasDesktop) {
      st.mode = "desktop";
      st.inner = 1; st.border = 1;
      bentoFade(st, 1, BENTO_T.mouseFade, "out");
    } else {
      st.inner = 1; st.border = 1;
      if (st.target !== 1) bentoFade(st, 1, BENTO_T.mouseFade, "out");
    }
  });
  bentoRequestTick();
}

function bentoSetCardPoint(card, clientX, clientY){
  const rect = card.getBoundingClientRect();
  const st = bentoState(card);
  st.x = clientX - rect.left;
  st.y = clientY - rect.top;
}

function bentoFadeActiveOut(a, dur){
  if (!a) return;
  clearTimeout(BENTO.holdTimer); BENTO.holdTimer = 0;
  a.phase = "fading";
  const st = bentoState(a.card);
  st.mode = "active";
  st.inner = 1; st.border = 1;
  bentoFade(st, 0, typeof dur === "number" ? dur : BENTO_T.activeFadeOut, "out");
  bentoRequestTick();
}

function bentoOnPointerDown(e){
  if (BENTO.pointer && e.pointerType === "touch" && e.pointerId !== BENTO.pointer.id) return;
  if (BENTO.inputFocused && !bentoActiveInput()) BENTO.inputFocused = false;
  const target = e.target && e.target.closest ? e.target.closest(".magic-bento") : null;
  if (bentoIsTouchPointer(e)) {
    BENTO.touchMode = true;
    BENTO.scrolling = false;
    BENTO.ambientReady = false;
    clearTimeout(BENTO.idleTimer); BENTO.idleTimer = 0;
    clearTimeout(BENTO.holdTimer); BENTO.holdTimer = 0;
    bentoStopAmbient();
    bentoStopDesktopGlow();
    const oldActive = BENTO.active;
    if (oldActive && oldActive.card !== target) bentoFadeActiveOut(oldActive, 260);
    BENTO.pointer = {
      id: e.pointerId, card: target,
      downAt: performance.now(), downX: e.clientX, downY: e.clientY,
      moved: false, scroll: false
    };
    if (target) {
      const active = {card: target, phase: "pressing", id: e.pointerId};
      BENTO.active = active;
      const st = bentoState(target);
      st.mode = "active";
      st.inner = 1; st.border = 1;
      bentoSetCardPoint(target, e.clientX, e.clientY);
      bentoFade(st, 1, BENTO_T.activeFadeIn, "out");
      bentoSpawnRipple(target, e.clientX, e.clientY, false);
      BENTO.touchRipple = {card: target, ts: performance.now()};
    } else if (BENTO.active) {
      bentoFadeActiveOut(BENTO.active, 260);
    }
    bentoRequestTick();
    return;
  }
  if (bentoIsDesktopMouse(e)) {
    if (e.button !== undefined && e.button !== 0) return;
    if (BENTO.inputFocused && bentoActiveInput()) return;
    BENTO.touchRipple = null;
    bentoUpdateDesktop(e);
  }
}

function bentoOnPointerMove(e){
  if (BENTO.pointer && bentoIsTouchPointer(e) && e.pointerId === BENTO.pointer.id) {
    bentoHandleTouchMove(e);
    return;
  }
  if (bentoIsDesktopMouse(e)) {
    if (BENTO.inputFocused && bentoActiveInput()) return;
    if (BENTO.inputFocused && !bentoActiveInput()) {
      BENTO.inputFocused = false;
      if (BENTO.touchMode) bentoScheduleIdle();
    }
    bentoUpdateDesktop(e);
    bentoTilt(e);
  }
}

function bentoHandleTouchMove(e){
  const p = BENTO.pointer; if (!p) return;
  const dx = e.clientX - p.downX;
  const dy = e.clientY - p.downY;
  if (!p.scroll && Math.abs(dy) > BENTO_T.scrollThreshold) {
    p.scroll = true;
    bentoEnterScroll();
    return;
  }
  if (p.scroll) return;
  if (Math.hypot(dx, dy) > BENTO_T.dragThreshold) p.moved = true;
  if (p.card && BENTO.active && BENTO.active.card === p.card && BENTO.active.phase === "pressing") {
    bentoSetCardPoint(p.card, e.clientX, e.clientY);
    bentoRequestTick();
  }
}

function bentoFinishTouchPointer(cancelled){
  const p = BENTO.pointer; if (!p) return;
  BENTO.pointer = null;
  const a = p.card && BENTO.active && BENTO.active.card === p.card ? BENTO.active : null;
  if (p.scroll || cancelled) {
    if (a) bentoFadeActiveOut(a, BENTO_T.scrollFadeOut);
  } else if (a) {
    if (p.moved) {
      bentoFadeActiveOut(a);
    } else {
      const remaining = Math.max(0, BENTO_T.tapHold - (performance.now() - p.downAt));
      if (remaining <= 0) bentoFadeActiveOut(a);
      else {
        a.phase = "holding";
        clearTimeout(BENTO.holdTimer);
        BENTO.holdTimer = setTimeout(() => {
          BENTO.holdTimer = 0;
          if (BENTO.active === a) bentoFadeActiveOut(a);
        }, remaining);
      }
    }
  }
  bentoScheduleIdle();
  bentoRequestTick();
}

function bentoOnPointerUp(e){
  if (!BENTO.pointer || !bentoIsTouchPointer(e)) return;
  if (BENTO.pointer.id !== e.pointerId) return;
  bentoFinishTouchPointer(false);
}

function bentoOnPointerCancel(e){
  if (!BENTO.pointer || !bentoIsTouchPointer(e)) return;
  if (BENTO.pointer.id !== e.pointerId) return;
  BENTO.pointer.scroll = true;
  BENTO.pointer = null;
  bentoEnterScroll();
}

function bentoOnPointerLeave(e){
  if (!bentoIsDesktopMouse(e)) return;
  const t = e.target;
  if (t && t !== document && t !== document.documentElement && t !== window) return;
  bentoClearTilt();
  BENTO.cards.forEach(card => {
    if (!card.isConnected) return;
    const st = bentoState(card);
    if (st.mode === "desktop") bentoFade(st, 0, BENTO_T.mouseFade, "out");
  });
  bentoRequestTick();
}

function bentoOnClick(e){
  const card = e.target && e.target.closest ? e.target.closest(".magic-bento") : null;
  if (!card || bentoMotionOff()) return;
  const now = performance.now();
  if (BENTO.touchRipple && BENTO.touchRipple.card === card && now - BENTO.touchRipple.ts < 4000) {
    BENTO.touchRipple = null;
    return;
  }
  const keyboard = e.detail === 0 && !e.clientX && !e.clientY;
  bentoSpawnRipple(card, e.clientX, e.clientY, keyboard);
}

function bentoPauseForInput(){
  BENTO.inputFocused = true;
  clearTimeout(BENTO.idleTimer); BENTO.idleTimer = 0;
  clearTimeout(BENTO.holdTimer); BENTO.holdTimer = 0;
  BENTO.ambientReady = false;
  BENTO.pointer = null;
  bentoStopAmbient();
  if (BENTO.active) bentoFadeActiveOut(BENTO.active, 300);
  BENTO.cards.forEach(card => {
    if (!card.isConnected) return;
    const st = bentoState(card);
    if (st.mode === "desktop") bentoFade(st, 0, 200, "out");
  });
  bentoClearTilt();
  bentoRequestTick();
}

function bentoOnFocusIn(e){
  if (BENTO.hidden) return;
  if (bentoInputTarget(e.target)) bentoPauseForInput();
}

function bentoOnFocusOut(){
  if (!BENTO.inputFocused) return;
  clearTimeout(BENTO.focusTimer);
  BENTO.focusTimer = setTimeout(() => {
    BENTO.focusTimer = 0;
    if (!BENTO.inputFocused || bentoActiveInput()) return;
    BENTO.inputFocused = false;
    if (BENTO.touchMode) bentoScheduleIdle();
    bentoRequestTick();
  }, 0);
}

function bentoOnVisibility(){
  if (document.hidden) {
    BENTO.hidden = true;
    clearTimeout(BENTO.idleTimer); BENTO.idleTimer = 0;
    clearTimeout(BENTO.holdTimer); BENTO.holdTimer = 0;
    cancelAnimationFrame(BENTO.raf); BENTO.raf = 0; BENTO.lastTs = 0;
    BENTO.pointer = null;
    BENTO.active = null;
    BENTO.ambientRunning = false;
    BENTO.ambientReady = false;
    BENTO.scrolling = false;
    bentoClearTilt();
    BENTO.cards.forEach(card => {
      if (!card.isConnected) return;
      const st = bentoState(card);
      st.fade = null; st.op = 0; st.target = 0; st.mode = "none";
      bentoApplyState(st);
    });
  } else {
    BENTO.hidden = false;
    BENTO.lastTs = 0;
    if (BENTO.inputFocused && !bentoActiveInput()) BENTO.inputFocused = false;
    if (BENTO.touchMode && !BENTO.inputFocused && !bentoMotionOff() && !BENTO.scrolling) {
      BENTO.ambientReady = true;
      bentoSyncAmbient();
    }
    bentoRequestTick();
  }
}

function bentoOnMotionChange(){
  if (bentoMotionOff()) {
    BENTO.ambientReady = false;
    BENTO.ambientRunning = false;
    clearTimeout(BENTO.idleTimer); BENTO.idleTimer = 0;
    BENTO.cards.forEach(card => {
      if (!card.isConnected) return;
      const st = bentoState(card);
      if (st.mode === "ambient" || st.mode === "desktop") bentoFade(st, 0, 0, "linear");
    });
    bentoClearTilt();
  } else if (BENTO.touchMode && !BENTO.inputFocused && !BENTO.pointer && !BENTO.active && !BENTO.scrolling && !BENTO.hidden) {
    if (!BENTO.ambientReady) bentoScheduleIdle();
  }
  bentoRequestTick();
}

function bentoOnCoarseChange(){
  if (bentoCoarse.matches) {
    BENTO.touchMode = true;
    if (!bentoMotionOff() && !BENTO.inputFocused && !BENTO.hidden && !BENTO.scrolling && !BENTO.pointer && !BENTO.active && !BENTO.ambientReady) {
      BENTO.ambientReady = true;
      bentoSyncAmbient();
    }
  }
  bentoRequestTick();
}

function bentoTick(ts){
  BENTO.raf = 0;
  if (BENTO.hidden || document.hidden) { BENTO.lastTs = 0; return; }
  const prev = BENTO.lastTs || ts;
  let dt = ts - prev;
  if (dt < 0) dt = 0;
  if (dt > 120) dt = 120;
  BENTO.lastTs = ts;
  if (bentoMotionOff()) {
    if (BENTO.ambientRunning) { BENTO.ambientRunning = false; BENTO.ambientReady = false; }
    BENTO.cards.forEach(card => {
      if (!card.isConnected) return;
      const st = bentoState(card);
      if (st.mode === "ambient") bentoFade(st, 0, 0, "linear");
    });
  }
  if (BENTO.ambientRunning && BENTO.cards.size) BENTO.phase = (BENTO.phase + dt) % BENTO_T.ambientPeriod;
  const now = performance.now();
  let animating = false;
  for (const card of Array.from(BENTO.cards)) {
    if (!card.isConnected) { bentoRemoveCard(card); continue; }
    const st = bentoState(card);
    if (st.mode === "ambient" && BENTO.ambientRunning) {
      bentoSetAmbientPosition(card, st);
      animating = true;
    }
    if (st.fade) {
      const f = st.fade;
      const t = f.dur > 0 ? Math.min(1, Math.max(0, (now - f.start) / f.dur)) : 1;
      st.op = t >= 1 ? f.to : f.from + (f.to - f.from) * bentoEase[f.ease](t);
      if (t >= 1) { st.fade = null; bentoOnFadeDone(st); } else animating = true;
    }
    bentoApplyState(st);
  }
  if (!BENTO.ambientRunning && bentoShouldAmbient()) { bentoSyncAmbient(); animating = true; }
  if ((animating || (BENTO.ambientRunning && BENTO.cards.size)) && !BENTO.hidden && !document.hidden) bentoRequestTick();
  else if (!animating) BENTO.lastTs = 0;
}

const BENTO_CAPTURE = {passive:true, capture:true};
const BENTO_PASSIVE = {passive:true};
let bentoObs = null;
if (typeof MutationObserver !== "undefined") {
  bentoObs = new MutationObserver(bentoOnMotionChange);
  bentoObs.observe(document.documentElement, {attributes:true, attributeFilter:["data-anim"]});
}

function bentoBindMedia(mq, fn){
  if (!mq) return () => {};
  if (mq.addEventListener) { mq.addEventListener("change", fn); return () => mq.removeEventListener("change", fn); }
  if (mq.addListener) { mq.addListener(fn); return () => mq.removeListener(fn); }
  return () => {};
}
const bentoUnbindReduce = bentoBindMedia(bentoReduce, bentoOnMotionChange);
const bentoUnbindCoarse = bentoBindMedia(bentoCoarse, bentoOnCoarseChange);

document.addEventListener("pointerdown", bentoOnPointerDown, BENTO_CAPTURE);
document.addEventListener("pointermove", bentoOnPointerMove, BENTO_CAPTURE);
document.addEventListener("pointerup", bentoOnPointerUp, BENTO_CAPTURE);
document.addEventListener("pointercancel", bentoOnPointerCancel, BENTO_CAPTURE);
document.addEventListener("click", bentoOnClick, BENTO_CAPTURE);
document.addEventListener("pointerleave", bentoOnPointerLeave, BENTO_PASSIVE);
document.documentElement.addEventListener("pointerleave", bentoOnPointerLeave, BENTO_PASSIVE);
document.addEventListener("focusin", bentoOnFocusIn, BENTO_PASSIVE);
document.addEventListener("focusout", bentoOnFocusOut, BENTO_PASSIVE);
document.addEventListener("visibilitychange", bentoOnVisibility, BENTO_PASSIVE);
window.addEventListener("scroll", bentoOnScroll, BENTO_PASSIVE);
document.addEventListener("scroll", bentoOnScroll, BENTO_CAPTURE);
window.addEventListener("pagehide", bentoCleanup, {passive:true, once:true});

function bentoCleanup(){
  if (bentoObs) { bentoObs.disconnect(); bentoObs = null; }
  bentoUnbindReduce();
  bentoUnbindCoarse();
  cancelAnimationFrame(BENTO.raf); BENTO.raf = 0;
  clearTimeout(BENTO.idleTimer); BENTO.idleTimer = 0;
  clearTimeout(BENTO.holdTimer); BENTO.holdTimer = 0;
  clearTimeout(BENTO.focusTimer); BENTO.focusTimer = 0;
  BENTO.rippleTimers.forEach(t => clearTimeout(t));
  BENTO.rippleTimers.clear();
  document.removeEventListener("pointerdown", bentoOnPointerDown, BENTO_CAPTURE);
  document.removeEventListener("pointermove", bentoOnPointerMove, BENTO_CAPTURE);
  document.removeEventListener("pointerup", bentoOnPointerUp, BENTO_CAPTURE);
  document.removeEventListener("pointercancel", bentoOnPointerCancel, BENTO_CAPTURE);
  document.removeEventListener("click", bentoOnClick, BENTO_CAPTURE);
  document.removeEventListener("pointerleave", bentoOnPointerLeave, BENTO_PASSIVE);
  document.documentElement.removeEventListener("pointerleave", bentoOnPointerLeave, BENTO_PASSIVE);
  document.removeEventListener("focusin", bentoOnFocusIn, BENTO_PASSIVE);
  document.removeEventListener("focusout", bentoOnFocusOut, BENTO_PASSIVE);
  document.removeEventListener("visibilitychange", bentoOnVisibility, BENTO_PASSIVE);
  window.removeEventListener("scroll", bentoOnScroll, BENTO_PASSIVE);
  document.removeEventListener("scroll", bentoOnScroll, BENTO_CAPTURE);
  window.removeEventListener("pagehide", bentoCleanup, BENTO_PASSIVE);
  bentoClearTilt();
  BENTO.cards.forEach(card => {
    const st = card.__bentoState;
    if (st && st.leaveHandler) card.removeEventListener("pointerleave", st.leaveHandler);
  });
  BENTO.cards.clear();
}

