"use strict";
/* ---------- Local database (IndexedDB) ---------- */
const DB_NAME = "savings_tracker_db";
let db;
function openDB(){
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 4);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("tx")) d.createObjectStore("tx", {keyPath:"id", autoIncrement:true});
      if (!d.objectStoreNames.contains("plans")) d.createObjectStore("plans", {keyPath:"id", autoIncrement:true});
      if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv", {keyPath:"k"});
      if (!d.objectStoreNames.contains("sec")) d.createObjectStore("sec", {keyPath:"id", autoIncrement:true});
      if (!d.objectStoreNames.contains("env")) d.createObjectStore("env", {keyPath:"id", autoIncrement:true});
      if (!d.objectStoreNames.contains("bak")) d.createObjectStore("bak", {keyPath:"id", autoIncrement:true});
      if (!d.objectStoreNames.contains("rcpt")) d.createObjectStore("rcpt", {keyPath:"id", autoIncrement:true});
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const store = (n, mode="readonly") => db.transaction(n, mode).objectStore(n);
const getAll = n => req(store(n).getAll());
const put = (n, v) => req(store(n, "readwrite").put(v));
const del = (n, k) => req(store(n, "readwrite").delete(k));
const clearStore = n => req(store(n, "readwrite").clear());

/* ---------- State ---------- */
const DEFAULTS = {
  title: "Savings Tracker",
  names: {p1: "Atiya", p2: "Marky"}, ids: ["p1", "p2"], off: {},
  goal: 10000,
  currency: "₱",
  theme: "dark",
  bothMode: "full",
  rcDays: 3, autoBak: true, encFiles: false, cover: true, lockMin: 0, pal:"teal", anim:"full", mascot:"🐷", rad:"soft", font:"system", av:{p1:"", p2:""}, pc:{},
  spend: [{n:"Jeepney fare", r:false}, {n:"Load", r:false}, {n:"Food", r:true}, {n:"Bills", r:true}, {n:"Medicine", r:true}, {n:"Other", r:true}]
};
let S = {...DEFAULTS};
let TX = [], PLANS = [], SEC = [], AUTH = {p1:{}, p2:{}};
let view = "home";
const freshLogFilter = () => ({who:[], type:[], q:"", ym:"", plan:"all", amtMin:"", amtMax:""});
let logFilter = freshLogFilter();
let logFiltersOpen = false;
let BD = null;
const CFG0 = {title:"Savings report", period:"year", from:"", to:"", who:"all", type:"all", plans:[], min:"", max:"", q:"", group:"month", sort:"new", chart:true, totals:true, detail:false, seclog:false, cols:["date","person","type","plan","note","amount"]};
let back = {v:"home", y:0};
let ENV = [];
let audF = "all";
let NOTIFS = {list:[], fired:{}, base:false};
let REP = {cfg:{...CFG0}, res:true, secMore:false, tpl:[], tab:"build", drawer:false};
let SET = {tab:"overview", q:"", jump:false, keepSide:false, focus:""};
const SET_SECS = [
  {id:"security", label:"Security", sub:"Passwords & security log", icon:"lock", group:"Security & Privacy", kw:"security passwords password pin cognitive log atiya marky change security log"},
  {id:"privacy", label:"Privacy and protection", sub:"Encryption, lock & health check", icon:"eye", group:"Security & Privacy", kw:"privacy protection encryption files recent apps auto lock cover receipt photos purge health check privacy notice version data inventory"},
  {id:"general", label:"General", sub:"App title, people, goal, currency", icon:"sliders", group:"Preferences", kw:"general app title people active inactive add person names goal currency both split save settings"},
  {id:"personalize", label:"Make it yours", sub:"Theme, mascot, avatars, fonts", icon:"palette", group:"Preferences", kw:"make it yours color theme palette rose mascot avatar corners round sharp soft font classic rounded playful animations person colors"},
  {id:"alerts", label:"Alerts and notifications", sub:"Alerts bell & phone alerts", icon:"bell", group:"Preferences", kw:"alerts notifications bell phone notification pinned summary allow milestones"},
  {id:"backups", label:"Automatic backups", sub:"Snapshots and copies", icon:"backup", group:"Data & Backups", kw:"automatic backups snapshots backup now save copy outside app restore download snapshots"},
  {id:"categories", label:"Spending categories", sub:"Receipt requirements", icon:"tag", group:"Data & Backups", kw:"spending categories receipt needed days allowed categories add remove receipt photos"},
  {id:"share", label:"Share with your partner (CSV)", sub:"Sync file export & import", icon:"share", group:"Data & Backups", kw:"share partner csv sync file export import entries plans"},
  {id:"data", label:"Your data", sub:"Backup download and restore", icon:"download", group:"Data & Backups", kw:"your data download backup json restore import file"},
  {id:"danger", label:"Danger zone", sub:"Erase all data", icon:"alert", group:"Data & Backups", kw:"danger zone erase reset delete all data permanently"}
];
const SET_GROUPS = ["Security & Privacy", "Preferences", "Data & Backups"];
/* Contextual "Suggested next" links for every focused settings panel. go = another section; act = an in-app action. */
const SET_NEXT = {
  security: [{label:"Privacy and protection", go:"privacy"}, {label:"Security log", act:"seclog"}, {label:"Automatic backups", go:"backups"}],
  privacy: [{label:"Security (passwords)", go:"security"}, {label:"Automatic backups", go:"backups"}, {label:"Data health check", act:"health"}],
  general: [{label:"Make it yours", go:"personalize"}, {label:"Spending categories", go:"categories"}, {label:"Alerts and notifications", go:"alerts"}],
  personalize: [{label:"General (goal & people)", go:"general"}, {label:"Alerts and notifications", go:"alerts"}, {label:"Person colors", act:"pcolors"}],
  alerts: [{label:"General", go:"general"}, {label:"Automatic backups", go:"backups"}, {label:"Security", go:"security"}],
  backups: [{label:"Share with your partner (CSV)", go:"share"}, {label:"Your data (JSON)", go:"data"}, {label:"Privacy and protection", go:"privacy"}],
  categories: [{label:"General", go:"general"}, {label:"Share with your partner (CSV)", go:"share"}, {label:"Automatic backups", go:"backups"}],
  share: [{label:"Automatic backups", go:"backups"}, {label:"Your data (JSON)", go:"data"}, {label:"Privacy and protection", go:"privacy"}],
  data: [{label:"Automatic backups", go:"backups"}, {label:"Share with your partner (CSV)", go:"share"}, {label:"Danger zone", go:"danger"}],
  danger: [{label:"Your data (JSON)", go:"data"}, {label:"Automatic backups", go:"backups"}, {label:"Security", go:"security"}]
};
const SET_ACT_META = {seclog:{icon:"receipt", go:"report"}, health:{icon:"shield", go:"privacy"}, pcolors:{icon:"palette", go:"personalize"}};
const sortTx = l => l.sort((a,b) => b.ts - a.ts || b.id - a.id);

async function loadAll(){
  const kv = await getAll("kv");
  const saved = kv.find(x => x.k === "settings");
  if (saved) S = {...DEFAULTS, ...saved.v, names: {...DEFAULTS.names, ...(saved.v.names||{})}};
  else {
    S.v3 = 1; await saveSettings();
    for (const n of ["General", "Weekly Savings", "Future Travel", "Future Date"])
      await put("plans", {uid:uid(), name:n, date:"", target:0, notes:"", minLock:0, upd:Date.now()});
  }
  const au = kv.find(x => x.k === "auth");
  AUTH = au ? au.v : {}; for (const p of (S.ids || ["p1", "p2"])) A(p);
  TX = sortTx(await getAll("tx"));
  PLANS = await getAll("plans");
  if (!S.v3) { await migrate(); S.v3 = 1; await saveSettings(); TX = sortTx(TX); }
  // Legacy plans and entries have no lock fields; read them as unlocked / zero floor without rewriting every record.
  for (const p of PLANS) if (p.minLock == null) p.minLock = 0;
  const nt = kv.find(x => x.k === "notifs"); NOTIFS = nt ? nt.v : {list:[], fired:{}, base:false};
  secTail = undefined; ENV = await getAll("env");
  const rt = kv.find(x => x.k === "reports"); REP.tpl = rt ? rt.v : [];
  SEC = (await getAll("sec")).sort((a,b) => b.ts - a.ts || b.id - a.id);
}
const saveSettings = () => put("kv", {k:"settings", v:S});
const saveAuth = () => put("kv", {k:"auth", v:AUTH});
const fprint = async txt => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)))].map(x => x.toString(16).padStart(2, "0")).join("");
const secHash = e => fprint([e.prev, e.ts, e.kind, e.person, e.detail].join("|"));
let secQ = Promise.resolve(), secTail;
function logSec(kind, person, detail){
  return secQ = secQ.then(async () => {
    if (secTail === undefined) secTail = (await getAll("sec")).reduce((m, x) => (!m || x.id > m.id) ? x : m, null);
    const e = {ts:Date.now(), kind, person:person || "", detail:detail || "", prev:(secTail && secTail.h) || ""};
    try { e.h = await secHash(e); } catch { e.prev = ""; }
    e.id = await put("sec", e); secTail = e; SEC.unshift(e);
  });
}
async function chainStatus(){
  const all = (await getAll("sec")).sort((a, b) => a.id - b.id); let prev = "", n = 0;
  for (const e of all) {
    if (!e.h) { prev = ""; continue; }
    if (e.prev !== prev || await secHash(e) !== e.h) return {ok:false, n, bad:e.id};
    prev = e.h; n++;
  }
  return {ok:true, n};
}
const showChain = r => { const c = $("#chain"); if (c) c.innerHTML = r.ok ? `✔ Log chain intact (${r.n} protected entries)` : `<b class="wd">⚠ The log was changed: chain breaks at entry #${r.bad}</b>`; };

/* ---------- Helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nf = new Intl.NumberFormat("en-PH", {minimumFractionDigits:2, maximumFractionDigits:2});
const money = n => (n < 0 ? "-" : "") + S.currency + nf.format(Math.abs(n));
const signed = t => (t.type === "Deposit" || (t.type === "Transfer" && t.dir === "in") ? 1 : -1) * t.amount;
const APP_VERSION = "2.1.0";
const r2 = x => Math.round(x * 100) / 100;
const net = list => r2(list.reduce((a,t) => a + signed(t), 0));
const sumBy = (list, type) => r2(list.filter(t => t.type === type).reduce((s,t) => s + t.amount, 0));
const nameOf = p => S.names[p] || ("Person " + String(p).slice(1));
const DEFC = ["#e11d74", "#2563eb", "#16a34a", "#f59e0b", "#7c3aed", "#0891b2", "#dc2626", "#65a30d", "#c026d3", "#0d9488"];
const defHex = p => DEFC[(+String(p).slice(1) - 1) % DEFC.length];
const people = () => (S.ids || ["p1", "p2"]).filter(p => !(S.off && S.off[p]));
const ppl = () => (S.ids || ["p1", "p2"]).filter(p => !(S.off && S.off[p]) || TX.some(t => t.person === p));
const A = p => (AUTH[p] = AUTH[p] || {});
const allName = () => people().length > 2 ? "Everyone" : "Both";
const needOf = n => n <= 2 ? n : Math.floor(n * 0.7 + 0.5);
const splitAmt = (total, ids) => { const c = Math.round(total * 100), b = Math.floor(c / ids.length); return ids.map((p, i) => [p, (b + (i === 0 ? c - b * ids.length : 0)) / 100]); };
const colorOf = p => p === "p1" ? "var(--p1)" : p === "p2" ? "var(--p2)" : ((S.pc && S.pc[p]) || defHex(p));

/* ---------- Deposit locks, withdrawal floor and proportional move shares ---------- */
const centsOf = n => Math.round((Number(n) || 0) * 100);
const fromCents = c => c / 100;
const planFloorOf = p => Math.max(0, Number(p && p.minLock) || 0);
function txLockedAmount(t){
  if (!t || t.type !== "Deposit") return 0;
  const amt = Math.max(0, centsOf(t.amount)), la = centsOf(t.lockedAmount);
  if (!(la > 0)) return t.locked ? fromCents(amt) : 0;
  return fromCents(Math.min(amt, la));
}
const isLockedDeposit = t => txLockedAmount(t) > 0.004;
function planLockInfo(planOrName){
  const name = typeof planOrName === "string" ? planOrName : (planOrName && planOrName.name) || "";
  const p = (typeof planOrName === "object" && planOrName) || PLANS.find(x => x.name === name) || null;
  const balance = net(TX.filter(t => t.cat === name));
  let lockedDepositsC = 0, lockedCount = 0;
  for (const t of TX) if (t.cat === name && t.type === "Deposit") {
    const la = centsOf(txLockedAmount(t));
    if (la > 0) { lockedDepositsC += la; lockedCount++; }
  }
  const planFloorC = centsOf(planFloorOf(p)), lockedC = Math.max(lockedDepositsC, planFloorC);
  return {
    balance, lockedDeposits: fromCents(lockedDepositsC), lockedDepositCount: lockedCount, planFloor: fromCents(planFloorC),
    lockedAmount: fromCents(lockedC), availableToWithdraw: fromCents(Math.max(0, centsOf(balance) - lockedC))
  };
}
/* Split totalCents across integer weights using largest-remainder rounding; the result always sums exactly to totalCents. */
function apportionCents(totalCents, weights){
  const ws = weights.map(w => Math.max(0, Math.round(Number(w) || 0)));
  const sum = ws.reduce((a, b) => a + b, 0);
  if (totalCents <= 0 || sum <= 0) return ws.map(() => 0);
  const raw = ws.map(w => totalCents * w / sum), base = raw.map(Math.floor);
  const rem = totalCents - base.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < rem; k++) base[order[k % order.length][1]]++;
  return base;
}
/* Positive net contribution weights (deposits minus withdrawals/outbound moves plus inbound moves) for a plan. */
function planContributorWeights(planName){
  const by = new Map();
  for (const t of TX) if (t.cat === planName && t.person) by.set(t.person, (by.get(t.person) || 0) + centsOf(signed(t)));
  const order = [...(S.ids || ["p1", "p2"])];
  for (const p of [...by.keys()].sort()) if (!order.includes(p)) order.push(p);
  const out = [];
  for (const p of order) { const c = by.get(p) || 0; if (c > 0) out.push({person:p, cents:c}); }
  return out;
}
function moveShares(planName, amount, fallbackIds){
  const totalCents = centsOf(amount);
  if (!(totalCents > 0)) return {source:"none", shares:[]};
  let weights = planContributorWeights(planName), source = "ratio";
  if (!weights.length) {
    source = "equal";
    const ids = (fallbackIds && fallbackIds.length ? fallbackIds : ((S.ids && S.ids.length) ? S.ids : people()));
    const list = [...new Set(ids.filter(Boolean))];
    const seen = [...new Set(TX.map(t => t.person).filter(Boolean))];
    const all = [...new Set([...list, ...seen])];
    weights = (all.length ? all : ["p1"]).map(p => ({person:p, cents:1}));
  }
  const cs = apportionCents(totalCents, weights.map(w => w.cents)), shares = [];
  weights.forEach((w, i) => { if (cs[i] > 0) shares.push([w.person, fromCents(cs[i])]); });
  return {source, shares};
}
/* Per-person net for a set of entries (negatives are shown as zero in the bar). */
function splitParts(match){
  const by = {};
  for (const t of TX) if (match(t)) by[t.person] = (by[t.person] || 0) + signed(t);
  return ppl().map(p => [p, by[p] || 0]);
}
/* Split progress bar: each person's colored segment fills their share of fillPct. */
function splitBar(parts, fillPct, label, extraCls = ""){
  const shown = parts.map(([p, v]) => [p, Math.max(0, r2(v) || 0)]).filter(x => x[1] > 0);
  const sum = shown.reduce((s, x) => s + x[1], 0);
  const pctOf = v => Math.round(v / sum * 100);
  const segs = shown.map(([p, v]) => `<span class="sseg" style="width:${(fillPct * v / sum).toFixed(3)}%;background:${colorOf(p)}" data-tip="${esc(nameOf(p))}" data-pct="${pctOf(v)}%"></span>`).join("");
  const summary = shown.length ? shown.map(([p, v]) => `${nameOf(p)} ${pctOf(v)}%`).join(", ") : "nothing saved yet";
  return `<div class="sbar${extraCls ? " " + extraCls : ""}" role="img" aria-label="${esc(label)}: ${esc(summary)}">${segs}</div>`;
}
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_LONG = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const fmtDate = ts => new Date(ts).toLocaleDateString("en-PH", {month:"short", day:"numeric", year:"numeric"});
const fmtTime = ts => new Date(ts).toLocaleTimeString("en-PH", {hour:"numeric", minute:"2-digit"});
const dayKey = ts => new Date(ts).toDateString();
const ymKey = ts => { const d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
function toast(msg){
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 2400);
}
let sheetOnClose = null;
function openSheet(html, onClose, opts = {}){
  hideSplitTip();
  if (BD && !opts.keepBd) BD = null;
  sheetOnClose = onClose || null;
  const sheet = $("#sheet"), bg = $("#sheetBg");
  sheet.onclick = null;
  sheet.onkeydown = null;
  if (opts.label) sheet.setAttribute("aria-label", opts.label); else sheet.removeAttribute("aria-label");
  const cls = opts.cls ? " " + opts.cls : "";
  bg.className = "sheet-bg" + cls;
  sheet.className = "sheet" + cls;
  sheet.innerHTML = html;
  enhanceBento(sheet);
  bg.classList.add("show");
  a11y(sheet); setTimeout(() => { if (!bg.classList.contains("show")) return; const f = sheet.querySelector("input:not([type=file]),select,textarea") || sheet.querySelector("button"); if (f && !sheet.contains(document.activeElement)) f.focus({preventScroll:true}); }, 60);
}
function closeSheet(){
  const bg = $("#sheetBg"), sheet = $("#sheet");
  bg.classList.remove("show");
  BD = null;
  const f = sheetOnClose; sheetOnClose = null; if (f) f();
  sheet.onclick = null;
  sheet.onkeydown = null;
  sheet.className = "sheet";
  bg.className = "sheet-bg";
  sheet.removeAttribute("aria-label");
}
$("#sheetBg").addEventListener("click", e => { if (e.target.id === "sheetBg") closeSheet(); });
const PALS = [["teal", "Teal", "🌿"], ["rose", "Rose", "🌸", ["#db2777", "#fff", "#fce7f3", "#fdf4f8"], ["#f472b6", "#3b0a24", "#3a1a2b", "#1a0f15", "#251720"]],
  ["lavender", "Lavender", "🔮", ["#7c3aed", "#fff", "#ede9fe", "#f6f3fd"], ["#a78bfa", "#1e1033", "#2a2240", "#120e1c", "#1c1730"]],
  ["sunset", "Sunset", "🌅", ["#c2410c", "#fff", "#ffedd5", "#fdf6f0"], ["#fb923c", "#2a1204", "#3a2316", "#1a120d", "#251a14"]],
  ["ocean", "Ocean", "🌊", ["#0369a1", "#fff", "#e0f2fe", "#f1f7fb"], ["#38bdf8", "#04202e", "#14303f", "#0b1419", "#131f27"]],
  ["cocoa", "Cocoa", "🍫", ["#92400e", "#fff", "#fbeccf", "#f2e7d8"], ["#d6a15e", "#2a1a08", "#2a2018", "#0f0a07", "#1f1812"]]];
const MASC = ["🐷", "🐱", "🐶", "🐰", "🦊", "🐼", "🐥", "⭐", "🌈", "🪙"], AVS = ["", "🌸", "🐻", "🦊", "🐰", "🐱", "🐶", "🌙", "⭐"];
const FONTS = {system:'"Instrument Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', rounded:'ui-rounded,"SF Pro Rounded","Nunito","Varela Round",system-ui,sans-serif', classic:'Georgia,"Times New Roman",serif', playful:'"Comic Sans MS","Comic Neue","Chalkboard SE",cursive,system-ui'};
const FONTD = {system:'"Fraunces",Georgia,"Times New Roman",serif', rounded:'ui-rounded,"SF Pro Rounded","Nunito","Varela Round",system-ui,sans-serif', classic:'Georgia,"Times New Roman",serif', playful:'"Comic Sans MS","Comic Neue","Chalkboard SE",cursive,system-ui'};
(function(){ let css = ""; for (const [id, , , , D] of PALS) { if (!D) continue;
  const d = `--accent:${D[0]};--accent-ink:${D[1]};--soft:${D[2]};--bg:${D[3]};--card:${D[4]};`;
  css += `html[data-pal="${id}"]{${d}}`; }
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); })();
const avOf = p => (S.av && S.av[p]) || "";
/* Monochrome line icons (1.5 thin stroke, same weight as the bottom navigation) */
const ICO = {
  peso: '<circle cx="12" cy="12" r="9"/><path d="M9 17V7h3.3a3 3 0 0 1 0 6H9M8 11h7.5M8 13.5h7.5"/>',
  target: '<path d="M15 4V2M15 4V6M15 4H10.5M3 10V19C3 20.1046 3.89543 21 5 21H19C20.1046 21 21 20.1046 21 19V10H3Z"/><path d="M3 10V6C3 4.89543 3.89543 4 5 4H7"/><path d="M7 2V6"/><path d="M21 10V6C21 4.89543 20.1046 4 19 4H18.5"/>',
  users: '<path d="M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19"/><circle cx="10" cy="8" r="3.5"/><path d="M20 19v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.4 4.7a3.5 3.5 0 0 1 0 6.6"/>',
  flag: '<path d="M6 4v16"/><path d="M6 5h10.5a1 1 0 0 1 .9 1.4L16 9l1.4 2.6a1 1 0 0 1-.9 1.4H6"/>',
  list: '<path d="M4 19V5C4 3.89543 4.89543 3 6 3H19.4C19.7314 3 20 3.26863 20 3.6V16.7143"/><path d="M6 17L20 17"/><path d="M6 21L20 21"/><path d="M6 21C4.89543 21 4 20.1046 4 19C4 17.8954 4.89543 17 6 17"/><path d="M9 7L15 7"/>',
  chart: '<path d="M9 21H15M9 21V16M9 21H3.6C3.26863 21 3 20.7314 3 20.4V16.6C3 16.2686 3.26863 16 3.6 16H9M15 21V9M15 21H20.4C20.7314 21 21 20.7314 21 20.4V3.6C21 3.26863 20.7314 3 20.4 3H15.6C15.2686 3 15 3.26863 15 3.6V9M15 9H9.6C9.26863 9 9 9.26863 9 9.6V16"/>',
  receipt: '<path d="M6.5 3.5h11v17l-2.75-1.6L12 20.5l-2.75-1.6L6.5 20.5z"/><path d="M9.5 8.5h5M9.5 12.5h5"/>',
  up: '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17h.01"/>',
  minus: '<path d="M5 12h14"/>',
  home: '<path d="M9 21H7C4.79086 21 3 19.2091 3 17V10.7076C3 9.30887 3.73061 8.01175 4.92679 7.28679L9.92679 4.25649C11.2011 3.48421 12.7989 3.48421 14.0732 4.25649L19.0732 7.28679C20.2694 8.01175 21 9.30887 21 10.7076V17C21 19.2091 19.2091 21 17 21H15M9 21V17C9 15.3431 10.3431 14 12 14V14C13.6569 14 15 15.3431 15 17V21M9 21H15"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  sliders: '<path d="M4 6h8M16 6h4M4 12h3M11 12h9M4 18h10M18 18h2"/><circle cx="14" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H13a2 2 0 0 1 0-4h4.5A3.5 3.5 0 0 0 21 9.5C21 5.9 17 3 12 3z"/><circle cx="7.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="10.5" cy="6.8" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="7" r="1" fill="currentColor" stroke="none"/>',
  backup: '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M12 12v5M9.5 14.5 12 12l2.5 2.5"/>',
  tag: '<path d="m20 13-7 7-9-9V4h7z"/><circle cx="8" cy="8" r="1.2"/>',
  bell: '<path d="M18.1336 11C18.7155 16.3755 21 18 21 18H3C3 18 6 15.8667 6 8.4C6 6.70261 6.63214 5.07475 7.75736 3.87452C8.88258 2.67428 10.4087 2 12 2C12.3373 2 12.6717 2.0303 13 2.08949"/><path d="M19 8C20.6569 8 22 6.65685 22 5C22 3.34315 20.6569 2 19 2C17.3431 2 16 3.34315 16 5C16 6.65685 17.3431 8 19 8Z"/><path d="M13.73 21C13.5542 21.3031 13.3019 21.5547 12.9982 21.7295C12.6946 21.9044 12.3504 21.9965 12 21.9965C11.6496 21.9965 11.3054 21.9044 11.0018 21.7295C10.6982 21.5547 10.4458 21.3031 10.27 21"/>',
  share: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M5 20h14"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  sparkles: '<path d="M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7z"/><path d="M18.5 14.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  down: '<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5"/>',
  swap: '<path d="M4 8h15M15.5 4.5 19 8l-3.5 3.5M20 16H5M8.5 12.5 5 16l3.5 3.5"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>'
};
const ico = (name, cls = "") => `<svg class="ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[name] || ""}</svg>`;
function applyTheme(){
  const r = document.documentElement;
  if (S.pal && S.pal !== "teal") r.setAttribute("data-pal", S.pal); else r.removeAttribute("data-pal");
  r.setAttribute("data-anim", S.anim || "full");
  r.style.setProperty("--rad", {soft:"18px", round:"28px", sharp:"6px"}[S.rad || "soft"]);
  r.style.setProperty("--font", FONTS[S.font || "system"]);
  r.style.setProperty("--font-display", FONTD[S.font || "system"]);
  for (const p of ["p1", "p2"]) { const c = S.pc && S.pc[p]; if (c) r.style.setProperty("--" + p, c); else r.style.removeProperty("--" + p); }
  applyTheme0();
  if (typeof moveNavPill === "function") requestAnimationFrame(() => moveNavPill(true));
}
function applyTheme0(){
  document.documentElement.setAttribute("data-theme", "dark");
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#2dd4bf";
}
function validAmount(v){
  const n = Math.round(parseFloat(String(v).replace(/,/g, "")) * 100) / 100;
  return isFinite(n) && n > 0 ? n : null;
}

