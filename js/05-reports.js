"use strict";
/* ---------- Reports ---------- */
const SEC_LABEL = {
  pin_set:"Password created", pin_changed:"Password changed", pin_reset_recovery:"Password reset with cognitive password",
  recovery_set:"Cognitive password created", recovery_changed:"Cognitive password changed", recovery_used:"Cognitive password used",
  auth_ok:"Approval granted", auth_fail:"Wrong attempt", locked:"Locked for 1 minute", withdrawal:"Withdrawal logged",
  deleted:"Entry deleted", undo:"Deposit undone", photos_purged:"Old receipt photos deleted", health:"Data health check run", absent_cog:"Cognitive password used while absent", person_added:"Person added", person_off:"Person made inactive", person_on:"Person made active again", env_open:"Spending envelope opened", env_line:"Spending line added", env_void:"Spending line voided", env_receipt:"Receipt attached", env_return:"Unspent money returned", transfer:"Funds moved between plans", plan_closed:"Plan closed", plan_reopened:"Plan reopened", plan_floor:"Plan withdrawal floor updated", deposit_lock:"Deposit locked", deposit_unlock:"Deposit unlocked or lock changed", imported:"Partner data imported", erased:"All data erased", restored:"Backup restored"
};
function secRow(e){
  return `<div class="sec"><div class="when">${fmtDate(e.ts)}<br>${fmtTime(e.ts)}</div>
    <div><b>${SEC_LABEL[e.kind] || esc(e.kind)}</b>${e.person ? ` <span class="pill" style="color:${colorOf(e.person)}">${esc(nameOf(e.person))}</span>` : ""}
    ${e.detail ? `<div class="muted">${esc(e.detail)}</div>` : ""}</div></div>`;
}
const COLS = [["date","Date"],["person","Person"],["type","Type"],["plan","Plan"],["note","Note"],["amount","Amount"],["appr","Approved by"],["run","Running total"]];
const GROUPS = {none:"No grouping", plan:"Plan", person:"Person", type:"Type", month:"Month", year:"Year", day:"Day"};
const PERIODS = [["all","All time"],["month","This month"],["lastm","Last month"],["30","Last 30 days"],["year","This year"],["lasty","Last year"],["custom","Custom range"]];
const periodLabel = c => c.period === "custom" ? (c.from || "start") + " to " + (c.to || "today") : PERIODS.find(p => p[0] === c.period)[1];
function range(c){
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), d = (a, b, e) => new Date(a, b, e).getTime();
  switch (c.period) {
    case "month": return [d(y, m, 1), d(y, m + 1, 1)];
    case "lastm": return [d(y, m - 1, 1), d(y, m, 1)];
    case "30": return [Date.now() - 30 * 864e5, Infinity];
    case "year": return [d(y, 0, 1), d(y + 1, 0, 1)];
    case "lasty": return [d(y - 1, 0, 1), d(y, 0, 1)];
    case "custom": return [c.from ? new Date(c.from + "T00:00:00").getTime() : -Infinity, c.to ? new Date(c.to + "T00:00:00").getTime() + 864e5 : Infinity];
    default: return [-Infinity, Infinity];
  }
}
function gKey(t, g){
  const d = new Date(t.ts);
  return g === "plan" ? t.cat : g === "person" ? nameOf(t.person) : g === "type" ? t.type : g === "year" ? String(d.getFullYear()) : g === "month" ? ymKey(t.ts) : ymKey(t.ts) + "-" + String(d.getDate()).padStart(2, "0");
}
const gLabel = (k, g) => g === "month" ? MONTHS[+k.slice(5) - 1] + " " + k.slice(0, 4) : g === "day" ? fmtDate(k + "T00:00:00") : k;
function repModel(c){
  const [a, b] = range(c), q = c.q.trim().toLowerCase(), mn = Number(c.min) || 0, mx = Number(c.max) || Infinity;
  const scope = t => (c.who === "all" || t.person === c.who) && (!c.plans.length || c.plans.includes(t.cat));
  const data = TX.filter(t => t.ts >= a && t.ts < b && scope(t) && (c.type === "all" || t.type === c.type) && t.amount >= mn && t.amount <= mx && (!q || (t.note + " " + t.cat).toLowerCase().includes(q)));
  const opening = isFinite(a) ? net(TX.filter(t => t.ts < a && scope(t))) : 0;
  const asc = data.slice().sort((x, y) => x.ts - y.ts || x.id - y.id);
  let r = opening; const run = new Map(); asc.forEach(t => { r += signed(t); run.set(t.id, r); });
  const d = sumBy(data, "Deposit"), w = sumBy(data, "Withdrawal");
  const retd = data.filter(t => t.ret).reduce((x, t) => x + t.amount, 0);
  const tin = data.filter(t => t.type === "Transfer" && t.dir === "in").reduce((x, t) => x + t.amount, 0), tout = data.filter(t => t.type === "Transfer" && t.dir === "out").reduce((x, t) => x + t.amount, 0);
  const timed = ["month", "year", "day"].includes(c.group);
  let groups = [];
  if (c.group !== "none") {
    const mp = new Map();
    asc.forEach(t => { const k = gKey(t, c.group); if (!mp.has(k)) mp.set(k, {k, label:gLabel(k, c.group), d:0, w:0, x:0, n:0, end:0}); const g = mp.get(k); if (t.type === "Deposit") g.d += t.amount; else if (t.type === "Withdrawal") g.w += t.amount; else g.x += signed(t); g.n++; g.end = run.get(t.id); });
    groups = [...mp.values()];
    if (!timed) groups.sort((x, y) => (y.d - y.w) - (x.d - x.w));
  }
  const sorter = {old:(x, y) => x.ts - y.ts || x.id - y.id, big:(x, y) => y.amount - x.amount, small:(x, y) => x.amount - y.amount}[c.sort] || ((x, y) => y.ts - x.ts || y.id - x.id);
  return {c, data, opening, d, w, net:r2(d - w + tin - tout), closing:r2(opening + d - w + tin - tout), tin, tout, retd, groups, timed, run, sorted:data.slice().sort(sorter), cols:c.cols.length ? c.cols : ["date","person","type","plan","note","amount"], range:[a, b]};
}
function cell(t, k, m){
  switch (k) {
    case "date": return fmtDate(t.ts) + " " + fmtTime(t.ts);
    case "person": return nameOf(t.person);
    case "type": return t.ret ? "Deposit (returned)" : t.type;
    case "plan": return t.cat;
    case "note": return t.note || "";
    case "amount": return (signed(t) >= 0 ? "+" : "−") + nf.format(t.amount);
    case "appr": return apprText(t.appr);
    case "run": return nf.format(m.run.get(t.id));
  }
}
function repCfg(){
  const g = s => $(s).value;
  const on = p => [...document.querySelectorAll(`[data-tg^="${p}:"].on`)].map(b => b.dataset.tg.slice(p.length + 1));
  const o = on("opt"), cols = on("col");
  return {title:g("#rTitle").trim() || CFG0.title, period:g("#rPeriod"), from:g("#rFrom"), to:g("#rTo"), who:g("#rWho"), type:g("#rType"), plans:on("plan"),
    min:g("#rMin"), max:g("#rMax"), q:g("#rQ"), group:g("#rGroup"), sort:g("#rSort"),
    chart:o.includes("chart"), totals:o.includes("totals"), detail:o.includes("detail"), seclog:o.includes("seclog"), cols:COLS.map(x => x[0]).filter(k => cols.includes(k))};
}
function repHtml(m){
  const c = m.c, showList = c.detail || !m.groups.length;
  const sub = [periodLabel(c), c.who === "all" ? (ppl().length > 2 ? "Everyone" : "Both") : nameOf(c.who), c.type === "all" ? "Deposits & withdrawals" : c.type + "s", c.plans.length ? c.plans.join(", ") : "All plans"].join(" · ");
  const kv = (l, v, k = "") => `<div class="kv"><span class="muted">${l}</span><b class="${k}">${v}</b></div>`;
  let h = `<div id="repOut"><div class="card hero rep-hero"><h2>${esc(c.title)}</h2><div class="big">${money(m.net)}</div>
    <div class="hero-sub">net · ${m.data.length} entr${m.data.length === 1 ? "y" : "ies"}<br>${esc(sub)}</div></div>
    <div class="card"><h2>Summary</h2>${kv("Opening balance", money(m.opening))}${kv("Deposits", "+" + money(m.d), "dep")}${m.retd ? kv("Returned from withdrawals", money(m.retd)) : ""}${kv("Withdrawals", "−" + money(m.w), "wd")}${m.tin || m.tout ? kv("Moved between plans (in / out)", "+" + money(m.tin) + " / −" + money(m.tout)) : ""}${kv("Net movement", money(m.net))}${kv("Closing balance", money(m.closing))}</div>`;
  if (c.who === "all") h += `<div class="mini-row">${ppl().map(p => { const l = m.data.filter(t => t.person === p);
    return `<div class="rmini"><div class="nm" style="color:${colorOf(p)}">${avOf(p)} ${esc(nameOf(p))}</div><div class="v">${money(net(l))}</div><div class="muted"><span class="dep">+${nf.format(sumBy(l, "Deposit"))}</span> · <span class="wd">−${nf.format(sumBy(l, "Withdrawal"))}</span></div></div>`; }).join("")}</div>`;
  if (m.groups.length) {
    const G = m.groups, V = G.slice(-24), mx = Math.max(1, ...V.map(g => Math.max(g.d, g.w)));
    if (c.chart) h += `<div class="card"><h2>By ${GROUPS[c.group].toLowerCase()}</h2><div class="chart-scroll"><div class="dbar" style="min-width:${V.length * 26}px">${V.map(g => `<div class="dc"><i class="d" style="height:${g.d / mx * 100}%"></i><i class="w" style="height:${g.w / mx * 100}%"></i></div>`).join("")}</div>
      ${V.length <= 12 ? `<div class="mlab" style="margin-top:4px">${V.map(g => `<span>${esc(g.label.slice(0, 3))}</span>`).join("")}</div>` : ""}</div>
      <div class="legend"><span><b style="background:var(--dep)"></b>Deposits</span><span><b style="background:var(--wd)"></b>Withdrawals</span></div></div>`;
    h += `<div class="card"><h2>${GROUPS[c.group]} breakdown</h2><div class="rt"><table><thead><tr><th>${GROUPS[c.group]}</th><th>Deposits</th><th>Withdrawn</th><th>Net</th>${m.timed ? "<th>Balance</th>" : ""}</tr></thead><tbody>
      ${G.map(g => `<tr ${c.group === "month" ? `data-ym="${g.k}"` : ""}><td><b>${esc(g.label)}</b></td><td class="dep">${nf.format(g.d)}</td><td class="wd">${nf.format(g.w)}</td><td><b>${nf.format(g.d - g.w + g.x)}</b></td>${m.timed ? `<td>${nf.format(g.end)}</td>` : ""}</tr>`).join("")}
      ${c.totals ? `<tr><td><b>Total</b></td><td class="dep"><b>${nf.format(m.d)}</b></td><td class="wd"><b>${nf.format(m.w)}</b></td><td><b>${nf.format(m.net)}</b></td>${m.timed ? `<td><b>${nf.format(m.closing)}</b></td>` : ""}</tr>` : ""}</tbody></table></div>
      ${c.group === "month" ? `<div class="muted noprint" style="margin-top:10px">Tap a month to open its entries in the Logbook.</div>` : ""}</div>`;
  }
  if (showList) h += `<div class="card"><h2>Entries · ${m.sorted.length}</h2>${m.sorted.length ? `<div class="rt"><table><thead><tr>${m.cols.map(k => `<th>${COLS.find(x => x[0] === k)[1]}</th>`).join("")}</tr></thead><tbody>
    ${m.sorted.slice(0, 400).map(t => `<tr data-tx="${t.id}">${m.cols.map(k => `<td class="${k === "amount" ? (signed(t) >= 0 ? "dep" : "wd") : k === "note" ? "nt" : ""}">${esc(cell(t, k, m))}</td>`).join("")}</tr>`).join("")}
    ${c.totals ? `<tr><td><b>Net total</b></td>${m.cols.slice(1).map(k => `<td>${k === "amount" ? `<b>${nf.format(m.net)}</b>` : ""}</td>`).join("")}</tr>` : ""}</tbody></table></div>
    ${m.sorted.length > 400 ? `<div class="muted" style="margin-top:8px">Showing 400 of ${m.sorted.length}. The CSV export has them all.</div>` : ""}` : `<div class="empty">No entries match these settings.</div>`}</div>`;
  if (c.seclog) { const l = SEC.filter(e => e.ts >= m.range[0] && e.ts < m.range[1]); h += `<div class="card"><h2>Security log · ${esc(periodLabel(c))}</h2>${l.length ? l.map(secRow).join("") : `<div class="empty">No events in this period.</div>`}</div>`; }
  return h + `<div class="rep-foot">Generated ${fmtDate(Date.now())} ${fmtTime(Date.now())} · ${esc(S.title)}</div></div>`;
}

function repCsv(m){
  const c = m.c, gen = new Date().toLocaleString("en-PH");
  const rows = [[c.title], ["Period", periodLabel(c)], ["Person", c.who === "all" ? "Both" : nameOf(c.who)], ["Type", c.type === "all" ? "All" : c.type], ["Plans", c.plans.length ? c.plans.join(" / ") : "All"], ["Generated", gen], [],
    ["Opening balance", m.opening.toFixed(2)], ["Deposits", m.d.toFixed(2)], ["Withdrawals", m.w.toFixed(2)], ["Moved in", m.tin.toFixed(2)], ["Moved out", m.tout.toFixed(2)], ["Net movement", m.net.toFixed(2)], ["Closing balance", m.closing.toFixed(2)], []];
  if (m.groups.length) {
    rows.push([GROUPS[c.group], "Deposits", "Withdrawn", "Net", "Entries"].concat(m.timed ? ["Balance"] : []));
    m.groups.forEach(g => rows.push([g.label, g.d.toFixed(2), g.w.toFixed(2), (g.d - g.w + g.x).toFixed(2), g.n].concat(m.timed ? [g.end.toFixed(2)] : [])));
    if (c.totals) rows.push(["Total", m.d.toFixed(2), m.w.toFixed(2), m.net.toFixed(2), m.data.length].concat(m.timed ? [m.closing.toFixed(2)] : []));
    rows.push([]);
  }
  if (c.detail || !m.groups.length) {
    rows.push(m.cols.map(k => COLS.find(x => x[0] === k)[1]).concat(["UID", "Timestamp", "PersonKey", "ApprovalData", "Direction", "TransferID"]));
    m.sorted.forEach(t => rows.push(m.cols.map(k => k === "amount" ? signed(t).toFixed(2) : k === "date" ? isoLocal(t.ts) : k === "run" ? m.run.get(t.id).toFixed(2) : cell(t, k, m)).concat([t.uid, t.ts, t.person, Object.entries(t.appr || {}).filter(([k]) => /^p\d+$/.test(k)).map(([k, v]) => k + ":" + v).join(";"), t.dir || "", t.xid || ""])));
  }
  downloadCsv(`report-${stamp()}.csv`, rows); toast("Report exported");
}
const repSel = (id, opts, v) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}" ${k === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
const repTg = (key, label, on) => `<button type="button" class="chip ${on ? "on" : ""}" data-tg="${esc(key)}">${esc(label)}</button>`;
const repSummaryLabel = c => `${periodLabel(c)} · ${GROUPS[c.group]}`;
function repSyncSummary(){
  const el = $("#repSummary"); if (!el || !$("#rGroup")) return;
  el.textContent = repSummaryLabel(repCfg());
}
function repDrawerBodyHtml(c){
  return `
    <div class="form-field"><label for="rTitle" style="margin-top:0">Report title</label><input id="rTitle" value="${esc(c.title)}"></div>
    <div class="form-grid two">
      <div class="form-field"><label for="rPeriod">Period</label>${repSel("rPeriod", PERIODS, c.period)}</div>
      <div class="form-field"><label for="rGroup">Group by</label>${repSel("rGroup", Object.entries(GROUPS), c.group)}</div>
    </div>
    <div class="form-grid two" id="rCustom" style="display:${c.period === "custom" ? "" : "none"}"><div class="form-field"><label for="rFrom">From</label><input id="rFrom" type="date" value="${esc(c.from)}"></div><div class="form-field"><label for="rTo">To</label><input id="rTo" type="date" value="${esc(c.to)}"></div></div>
    <div class="form-grid two">
      <div class="form-field"><label for="rWho">Person</label>${repSel("rWho", [["all", "Everyone"], ...ppl().map(p => [p, nameOf(p)])], c.who)}</div>
      <div class="form-field"><label for="rType">Type</label>${repSel("rType", [["all", "All"], ["Deposit", "Deposits"], ["Withdrawal", "Withdrawals"], ["Transfer", "Moves between plans"]], c.type)}</div>
    </div>
    <div class="form-grid two">
      <div class="form-field"><label for="rMin">Min amount</label><input id="rMin" inputmode="decimal" value="${esc(c.min)}"></div>
      <div class="form-field"><label for="rMax">Max amount</label><input id="rMax" inputmode="decimal" value="${esc(c.max)}"></div>
    </div>
    <div class="form-grid two">
      <div class="form-field"><label for="rSort">Sort entries</label>${repSel("rSort", [["new", "Newest first"], ["old", "Oldest first"], ["big", "Largest first"], ["small", "Smallest first"]], c.sort)}</div>
      <div class="form-field"><label for="rQ">Note or plan contains</label><input id="rQ" value="${esc(c.q)}"></div>
    </div>
    <div class="form-field"><span class="field-label">Plans (none selected = all plans)</span><div class="chips" style="margin-top:0">${PLANS.map(p => repTg("plan:" + p.name, p.name, c.plans.includes(p.name))).join("")}</div></div>
    <div class="form-field"><span class="field-label">Include</span><div class="chips" style="margin-top:0">${repTg("opt:chart", "Chart", c.chart)}${repTg("opt:totals", "Totals row", c.totals)}${repTg("opt:detail", "Entry list", c.detail)}${repTg("opt:seclog", "Security log", c.seclog)}</div></div>
    <div class="form-field"><span class="field-label">Entry list columns</span><div class="chips" style="margin-top:0">${COLS.map(([k, l]) => repTg("col:" + k, l, c.cols.includes(k))).join("")}</div></div>
    <div class="form-field rep-tpl-field"><span class="field-label">Saved templates</span>
      ${REP.tpl.length ? `<div class="chips" style="margin-top:8px">${REP.tpl.map((x, i) => `<span style="display:inline-flex;gap:4px"><button type="button" class="chip" data-tpl="${i}">${esc(x.name)}</button><button type="button" class="chip" data-tpldel="${i}" aria-label="Delete template">✕</button></span>`).join("")}</div>` : `<div class="muted" style="margin-top:6px">None yet. Set up a report, name it in the footer and save it to reuse later.</div>`}
    </div>`;
}
function mountRepDrawer(){
  let bg = $("#repDrawerBg");
  if (!bg) {
    bg = document.createElement("div");
    bg.id = "repDrawerBg";
    bg.className = "rep-drawer-bg noprint";
    bg.innerHTML = `<aside class="rep-drawer" id="repDrawer" role="dialog" aria-modal="true" aria-labelledby="repDrawerTitle" tabindex="-1">
      <header class="rep-drawer-head">
        <div><span class="rep-drawer-kicker">Report builder</span><h2 id="repDrawerTitle">Report settings</h2></div>
        <button type="button" class="rep-drawer-close" id="repDrawerClose" aria-label="Close report settings">✕</button>
      </header>
      <div class="rep-drawer-body" id="repDrawerBody"></div>
      <footer class="rep-drawer-foot">
        <div class="rep-foot-tpl"><input id="tplName" placeholder="Template name" aria-label="Template name"><button type="button" class="btn alt" id="tplSave">Save template</button></div>
        <div class="rep-foot-actions"><button type="button" class="btn alt" id="repReset">Reset</button><button type="button" class="btn" id="repGo">Generate report</button></div>
      </footer>
    </aside>`;
    document.body.appendChild(bg);
    bg.addEventListener("click", e => { if (e.target === bg) closeRepDrawer(); });
  }
  const body = $("#repDrawerBody");
  if (body) {
    const y = body.scrollTop, activeId = document.activeElement && document.activeElement.id;
    body.innerHTML = repDrawerBodyHtml(REP.cfg);
    if (bg.classList.contains("show")) {
      body.scrollTop = y;
      if (activeId && $("#" + activeId) && body.contains($("#" + activeId))) {
        try { $("#" + activeId).focus({preventScroll:true}); } catch { $("#" + activeId).focus(); }
      }
    }
  }
}
let repDrawerPrevFocus = null;
function openRepDrawer(){
  const bg = $("#repDrawerBg"); if (!bg) return;
  repDrawerPrevFocus = $("#repSettingsBtn") || document.activeElement;
  REP.drawer = true;
  const trig = $("#repSettingsBtn"); if (trig) trig.setAttribute("aria-expanded", "true");
  bg.classList.add("show");
  document.documentElement.classList.add("rep-drawer-lock");
  setTimeout(() => {
    if (!REP.drawer) return;
    const f = $("#repDrawerClose");
    if (f) { try { f.focus({preventScroll:true}); } catch { f.focus(); } }
  }, 50);
}
function closeRepDrawer(opts = {}){
  const bg = $("#repDrawerBg");
  REP.drawer = false;
  if (bg) bg.classList.remove("show");
  document.documentElement.classList.remove("rep-drawer-lock");
  const trig = $("#repSettingsBtn"); if (trig) trig.setAttribute("aria-expanded", "false");
  if (opts.focus === false) { repDrawerPrevFocus = null; return; }
  const target = $("#repSettingsBtn") || repDrawerPrevFocus; repDrawerPrevFocus = null;
  if (target && target.focus) { try { target.focus({preventScroll:true}); } catch { target.focus(); } }
}
function trapRepDrawerFocus(e){
  if (!REP.drawer || e.key !== "Tab") return;
  const d = $("#repDrawer"); if (!d) return;
  const f = [...d.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')].filter(el => el.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1], a = document.activeElement;
  if (e.shiftKey && (a === first || !d.contains(a))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (a === last || !d.contains(a))) { e.preventDefault(); first.focus(); }
}
function renderReport(){
  const c = REP.cfg;
  const head = `<div class="page-head noprint"><div><h1>Reports</h1><p>Build a report, review the security log, or audit receipts and spending.</p></div></div>`;
  const tabs = `<div class="seg rep-tabs noprint"><button type="button" data-reptab="build" class="${REP.tab === "build" ? "on" : ""}">Report builder</button><button type="button" data-reptab="sec" class="${REP.tab === "sec" ? "on" : ""}">Security log</button><button type="button" data-reptab="aud" class="${REP.tab === "aud" ? "on" : ""}">Receipts</button></div>`;
  const top = head + tabs;
  if (REP.tab === "aud") { closeRepDrawer({focus:false}); return renderAudit(top); }
  if (REP.tab === "sec") {
    closeRepDrawer({focus:false});
    const secs = REP.secMore ? SEC : SEC.slice(0, 12);
    const secBody = pageBody("report"); if (!secBody) return;
    secBody.innerHTML = top + `<div class="card" id="secLogCard"><h2>Password and security log</h2><div class="status-line"><span>Log integrity</span><span id="chain" class="muted">Checking log integrity…</span></div>
      ${SEC.length ? secs.map(secRow).join("") : `<div class="empty">Nothing recorded yet.</div>`}
      ${SEC.length > 12 ? `<button class="btn alt sm" id="secMore">${REP.secMore ? "Show fewer" : "Show all " + SEC.length + " events"}</button>` : ""}</div>`;
    pageRendered("report");
    chainStatus().then(showChain);
    return;
  }
  const m = repModel(c); REP.last = m;
  const open = !!REP.drawer;
  const reportBody = pageBody("report"); if (!reportBody) return;
  reportBody.innerHTML = top + `<div class="card noprint rb-card"><button type="button" class="rb-trigger" id="repSettingsBtn" aria-haspopup="dialog" aria-controls="repDrawer" aria-expanded="${open ? "true" : "false"}"><span class="rb-title">Report settings</span><span class="rb-meta"><span class="muted" id="repSummary">${esc(repSummaryLabel(c))}</span>${ico("chev", "rb-chev")}</span></button></div>` + repHtml(m) + `<div class="row noprint"><button class="btn alt" id="repCsv">Export CSV</button><button class="btn alt" id="repPrint">Print / PDF</button></div>`;
  mountRepDrawer();
  const bg = $("#repDrawerBg");
  if (open) {
    if (bg) bg.classList.add("show");
    document.documentElement.classList.add("rep-drawer-lock");
  } else {
    if (bg) bg.classList.remove("show");
    document.documentElement.classList.remove("rep-drawer-lock");
  }
  pageRendered("report");
}

