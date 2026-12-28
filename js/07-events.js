"use strict";
/* ---------- Events ---------- */
document.addEventListener("click", async e => {
  const t = e.target;
  const nav = t.closest("#nav button"); if (nav) return setView(nav.dataset.v);
  if (t.closest("#repSettingsBtn")) { if (REP.drawer) return closeRepDrawer(); return openRepDrawer(); }
  if (t.closest("#repDrawerClose")) return closeRepDrawer();
  const op = t.closest("[data-open]");
  if (op) {
    if (view === "more") { const b = back; return setView(b.v, {scrollTop:b.y}); }
    back = {v:view, y:(pageEl(view) || {}).scrollTop || 0}; return setView(op.dataset.open);
  }
  const go = t.closest("[data-go]"); if (go) return setView(go.dataset.go);
  const sact = t.closest("[data-set-act]");
  if (sact) {
    const a = sact.dataset.setAct;
    if (a === "seclog") { const b = $("#secLog"); if (b) b.click(); return; }
    if (a === "health") { const b = $("#health"); if (b) b.click(); return; }
    if (a === "pcolors") {
      const root = $(".settings-view"), input = root && root.querySelector("[data-pcol]");
      const grp = input && input.closest(".setting-group");
      if (grp) {
        grp.classList.remove("flash"); void grp.offsetWidth; grp.classList.add("flash");
        setTimeout(() => grp.classList.remove("flash"), 1600);
        try { input.scrollIntoView({block:"center"}); } catch (_) { input.scrollIntoView(); }
        if (input.focus) { try { input.focus({preventScroll:true}); } catch (_) { input.focus(); } }
      }
    }
    return;
  }
  const sgo = t.closest("[data-set-go]");
  if (sgo) { const k = sgo.dataset.setGo; if (!k || k === SET.tab) return; SET.tab = k === "overview" || SET_SECS.some(s => s.id === k) ? k : "overview"; SET.q = ""; SET.jump = true; SET.keepSide = true; SET.focus = SET.tab === "overview" ? "#set-tab-overview" : "#set-tab-" + SET.tab; return renderMore(); }
  if (t.closest("[data-set-back]")) { SET.tab = "overview"; SET.q = ""; SET.jump = true; SET.focus = "#set-tab-overview"; return renderMore(); }
  const qk = t.closest("[data-quick]"); if (qk) { addState().type = qk.dataset.quick; return setView("add"); }
  const tx = t.closest("[data-tx]"); if (tx) return txSheet(TX.find(x => x.id === +tx.dataset.tx));
  const pl = t.closest("[data-plan]"); if (pl) return openPlanBreakdown(+pl.dataset.plan);
  const cu = t.closest("[data-cu]");
  if (cu) {
    const i = cu.dataset.cu.indexOf(":"), k = cu.dataset.cu.slice(0, i), v = cu.dataset.cu.slice(i + 1);
    if (/^avp\d+$/.test(k)) S.av = {...S.av, [k.slice(2)]:v};
    else if (k === "pcreset") S.pc = {};
    else S[k] = v;
    await saveSettings(); applyTheme(); renderMore(); if (k === "anim" && v === "full") burst("✨", 5); return;
  }
  const fx = t.closest("[data-fixcog]");
  if (fx) { const p = fx.dataset.fixcog; if (await requireAuth([p], "Confirm it is you", "", {setup:false})) { await setupSheet(p, "rec", "Choose a new cognitive password."); render(); } return; }
  const pa = t.closest("[data-pact]");
  if (pa) {
    const p = pa.dataset.pact, goingOff = !(S.off && S.off[p]);
    if (goingOff && people().length < 2) return toast("At least one person must stay active");
    if (!(await requireAuth(people(), "Approve change of people", `${goingOff ? "Make " + esc(nameOf(p)) + " inactive" : "Make " + esc(nameOf(p)) + " active again"}.`, {setup:false}))) return toast("Cancelled");
    S.off = {...S.off, [p]:goingOff}; await saveSettings(); await logSec(goingOff ? "person_off" : "person_on", p, nameOf(p)); renderAdd.st = null; return renderMore();
  }
  const bk = t.closest("[data-bkr],[data-bkd],[data-bkx]");
  if (bk) {
    const id = +(bk.dataset.bkr || bk.dataset.bkd || bk.dataset.bkx), rec = await req(store("bak").get(id)); if (!rec) return;
    if (bk.dataset.bkd) return download(`savings-snapshot-${isoLocal(rec.ts).replace(/[ :]/g, "-")}.json`, rec.data, "application/json");
    if (bk.dataset.bkx) { if (confirm("Delete this backup from the phone?")) { await del("bak", id); renderMore(); } return; }
    try { return await restoreFrom(JSON.parse(rec.data)); } catch { return toast("This backup could not be restored"); }
  }
  const ev = t.closest("[data-env]"); if (ev && envOf(ev.dataset.env)) return envSheet(envOf(ev.dataset.env));
  const af = t.closest("[data-af]"); if (af) { audF = af.dataset.af; return renderReport(); }
  const sr = t.closest("[data-scr]"); if (sr) { S.spend = S.spend.map((x, j) => j === +sr.dataset.scr ? {...x, r:!x.r} : x); await saveSettings(); return renderMore(); }
  const sd = t.closest("[data-scd]"); if (sd) { S.spend = S.spend.filter((x, j) => j !== +sd.dataset.scd); await saveSettings(); return renderMore(); }
  const tg = t.closest("[data-tg]"); if (tg) { tg.classList.toggle("on"); repSyncSummary(); return; }
  const rtab = t.closest("[data-reptab]"); if (rtab) { REP.tab = rtab.dataset.reptab; return renderReport(); }
  const tp = t.closest("[data-tpl]"); if (tp) { REP.cfg = {...CFG0, ...REP.tpl[+tp.dataset.tpl].cfg}; REP.res = true; REP.drawer = false; renderReport(); closeRepDrawer(); return; }
  const td = t.closest("[data-tpldel]"); if (td) { REP.tpl.splice(+td.dataset.tpldel, 1); await put("kv", {k:"reports", v:REP.tpl}); return renderReport(); }
  const ym = t.closest("[data-ym]"); if (ym) { logFilter = freshLogFilter(); logFilter.ym = ym.dataset.ym; return setView("log"); }
  if (t.closest("#logFiltersToggle") && view === "log") { logFiltersOpen = !logFiltersOpen; return renderLog("#logFiltersToggle"); }
  if (t.closest("[data-clearym]") && view === "log") { logFilter.ym = ""; return renderLog(logFiltersOpen ? "#logYm" : "#logFiltersToggle"); }
  const fperson = t.closest('.fchip-strip [data-fperson]');
  if (fperson && view === "log") {
    const v = fperson.dataset.fperson; toggleFilterValue(logFilter, "who", v);
    return renderLog(`.fchip-strip [data-fperson="${v}"]`);
  }
  const ftype = t.closest('.fchip-strip [data-ftype]');
  if (ftype && view === "log") {
    const v = ftype.dataset.ftype; toggleFilterValue(logFilter, "type", v);
    return renderLog(`.fchip-strip [data-ftype="${v}"]`);
  }
  const fplan = t.closest('.fchip-strip [data-fplan]');
  if (fplan && view === "log") { logFilter.plan = "all"; return renderLog(logFiltersOpen ? "#logPlan" : "#logFiltersToggle"); }
  const fclear = t.closest('.fchip-strip [data-fclear="log"]');
  if (fclear && view === "log") {
    logFilter.who = []; logFilter.type = []; logFilter.plan = "all";
    return renderLog(".fchip-strip [data-fperson]");
  }
  if (t.closest("[data-lreset]") && view === "log") { logFilter = freshLogFilter(); return renderLog("#q"); }
  const sc = t.closest("[data-sec]");
  if (sc) {
    const [m, p] = sc.dataset.sec.split(":");
    if (m === "full") { if (await setupSheet(p, "full", "Set this up now. Otherwise you will be asked at your first withdrawal.")) { renderMore(); toast("Saved"); } return; }
    const ap = await requireAuth([p], m === "pin" ? "Change password" : "Change cognitive password", "Confirm it is you first.", {setup:false});
    if (!ap) return;
    if (await setupSheet(p, m, "")) { renderMore(); toast("Saved and logged"); }
    return;
  }
  if (t.closest("#bell")) return bellSheet();
  switch (t.id) {
    case "notifAllow": {
      if (!("Notification" in window)) return toast("This browser has no notifications");
      const r = await Notification.requestPermission(); renderMore(); pinSummary();
      return toast(r === "granted" ? "Phone notifications on" : "Notifications were not allowed");
    }
    case "pinTog": {
      S.pin = !S.pin; await saveSettings();
      if (!S.pin) navigator.serviceWorker?.ready.then(r => r.getNotifications({tag:"summary"}).then(a => a.forEach(n => n.close())));
      else if (!("Notification" in window) || Notification.permission !== "granted") toast("Allow phone notifications first");
      renderMore(); return pinSummary();
    }
    case "newPlan": return planSheet();
    case "moveBtn": return moveSheet();
    case "exJson": return exportJson();
    case "exSync": return exportSync();
    case "audCsv": return audCsv();
    case "encTog": S.encFiles = !S.encFiles; await saveSettings(); return renderMore();
    case "coverTog": S.cover = S.cover === false; await saveSettings(); return renderMore();
    case "privInfo": return privacySheet();
    case "health": return healthSheet();
    case "purge": return purgePhotos(Math.max(1, parseInt($("#purgeDays").value) || 365));
    case "logMore": logFilter.max = (logFilter.max || 150) + 150; return renderLog();
    case "addPerson": {
      const ids = S.ids || ["p1", "p2"]; if (ids.length >= 10) return toast("Up to 10 people");
      if (!(await requireAuth(people(), "Approve new person", "Someone new will share the savings and withdrawals.", {setup:false}))) return toast("Cancelled");
      const id = "p" + (Math.max(...ids.map(x => +x.slice(1))) + 1);
      S.ids = [...ids, id]; S.names = {...S.names, [id]:"Person " + id.slice(1)}; A(id); await saveSettings(); await saveAuth(); await logSec("person_added", id, nameOf(id)); renderAdd.st = null; return renderMore();
    }
    case "bakTog": S.autoBak = S.autoBak === false; await saveSettings(); return renderMore();
    case "bakNow": await takeSnapshot("manual"); toast("Backup saved on this phone"); return renderMore();
    case "bakCopy": return shareBackup();
    case "bakLater": S.copyDue = false; await saveSettings(); return render();
    case "goAud": REP.tab = "aud"; return setView("report");
    case "scAdd": { const n = $("#scName").value.trim(); if (!n || S.spend.some(x => x.n.toLowerCase() === n.toLowerCase())) return toast("Enter a new category name"); S.spend = [...S.spend, {n, r:true}]; await saveSettings(); return renderMore(); }
    case "imCsv": return $("#fileCsv").click();
    case "repGo": REP.cfg = repCfg(); REP.res = true; REP.drawer = false; renderReport(); { const rp = pageEl("report"); if (rp) rp.scrollTop = 0; } closeRepDrawer(); return;
    case "repReset": {
      const d = $("#repDrawer"); if (!d) return;
      const c = {...CFG0};
      [["rTitle", c.title], ["rPeriod", c.period], ["rGroup", c.group], ["rFrom", c.from], ["rTo", c.to], ["rWho", c.who], ["rType", c.type], ["rMin", c.min], ["rMax", c.max], ["rSort", c.sort], ["rQ", c.q]].forEach(([id, v]) => { const el = d.querySelector("#" + id); if (el) el.value = v; });
      const custom = d.querySelector("#rCustom"); if (custom) custom.style.display = c.period === "custom" ? "" : "none";
      d.querySelectorAll("[data-tg]").forEach(b => {
        const key = b.dataset.tg, i = key.indexOf(":"), p = key.slice(0, i), v = key.slice(i + 1);
        b.classList.toggle("on", p === "plan" ? c.plans.includes(v) : p === "opt" ? !!c[v] : p === "col" ? c.cols.includes(v) : false);
      });
      const tn = d.querySelector("#tplName"); if (tn) tn.value = "";
      repSyncSummary(); return toast("Settings reset");
    }
    case "repCsv": return repCsv(REP.last);
    case "repPrint": return window.print();
    case "tplSave": {
      const n = $("#tplName").value.trim(); if (!n) return toast("Name the template first");
      const cfg = repCfg(), i = REP.tpl.findIndex(x => x.name.toLowerCase() === n.toLowerCase());
      if (i >= 0) REP.tpl[i] = {name:n, cfg}; else REP.tpl.push({name:n, cfg});
      REP.cfg = cfg; await put("kv", {k:"reports", v:REP.tpl}); const tn = $("#tplName"); if (tn) tn.value = ""; renderReport(); return toast("Template saved");
    }
    case "imJson": return $("#fileIn").click();
    case "secMore": REP.secMore = !REP.secMore; return renderReport();
    case "secLog": REP.tab = "sec"; return setView("report");
    case "sSave": {
      S.title = $("#sTitle").value.trim() || DEFAULTS.title;
      document.querySelectorAll("[data-nm]").forEach(i => { S.names = {...S.names, [i.dataset.nm]:i.value.trim() || ("Person " + i.dataset.nm.slice(1))}; });
      S.goal = validAmount($("#sGoal").value) || 0;
      S.currency = $("#sCur").value.trim() || "₱";
      S.bothMode = $("#sBoth").value;
      await saveSettings(); applyTheme(); render(); return toast("Settings saved");
    }
    case "reset": {
      if (!confirm("Erase ALL savings data on this device? A safety backup is kept under Automatic backups in Settings; delete it there if you want everything gone.")) return;
      const appr = await requireAuth(people(), "Approve erase", "Everything on this device will be permanently erased.", {setup:false});
      if (!appr) return toast("Cancelled");
      await takeSnapshot("before erase");
      await clearStore("tx"); await clearStore("plans"); await clearStore("sec"); await clearStore("kv"); await clearStore("env"); await clearStore("rcpt"); ENV = [];
      S = {...DEFAULTS}; AUTH = {}; secTail = undefined; renderAdd.st = null; NOTIFS = {list:[], fired:{}, base:false}; REP = {cfg:{...CFG0}, res:true, secMore:false, tpl:[], tab:"build", drawer:false};
      logFilter = freshLogFilter();
      logFiltersOpen = false;
      await loadAll(); await logSec("erased", "", "All data was erased"); applyTheme(); setView("home"); toast("All data erased");
    }
  }
});
document.addEventListener("input", e => {
  if (e.target.matches("[data-setq]")) {
    SET.q = e.target.value;
    document.querySelectorAll("[data-setq]").forEach(i => { if (i !== e.target && i.value !== SET.q) i.value = SET.q; });
    filterSettings(); return;
  }
  if (e.target.id === "q") { logFilter.q = e.target.value; const p = e.target.selectionStart; renderLog(); const n = $("#q"); n.focus(); n.setSelectionRange(p, p); }
});
document.addEventListener("keydown", e => {
  const tab = e.target.closest && e.target.closest(".set-nav");
  if (!tab || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  const list = [...tab.closest(".set-menu").querySelectorAll(".set-nav:not([hidden])")];
  if (!list.length) return;
  const i = list.indexOf(tab);
  const next = e.key === "Home" ? list[0] : e.key === "End" ? list[list.length - 1] : list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length];
  e.preventDefault(); if (next !== tab) { next.focus(); next.click(); }
});
document.addEventListener("change", async e => { if (e.target.dataset.pcol) { S.pc = {...S.pc, [e.target.dataset.pcol]:e.target.value}; await saveSettings(); applyTheme(); return; }
  if (e.target.id === "rcDays") { S.rcDays = Math.max(1, parseInt(e.target.value) || 3); await saveSettings(); }
  if (e.target.id === "rPeriod") { $("#rCustom").style.display = e.target.value === "custom" ? "" : "none"; repSyncSummary(); }
  else if (["rGroup", "rFrom", "rTo"].includes(e.target.id)) repSyncSummary();
  if (view === "log" && e.target.id === "logPlan") { logFilter.plan = e.target.value; return renderLog("#logPlan"); }
  if (view === "log" && e.target.id === "logYm") { logFilter.ym = e.target.value; return renderLog("#logYm"); }
  if (view === "log" && e.target.id === "logMin") { logFilter.amtMin = e.target.value.trim(); return renderLog("#logMin"); }
  if (view === "log" && e.target.id === "logMax") { logFilter.amtMax = e.target.value.trim(); return renderLog("#logMax"); } });
$("#fileCsv").addEventListener("change", e => { if (e.target.files[0]) importCsv(e.target.files[0]); e.target.value = ""; });
$("#fileIn").addEventListener("change", e => { if (e.target.files[0]) importJson(e.target.files[0]); e.target.value = ""; });
window.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches('[data-plan][role="button"]')) { e.preventDefault(); e.target.click(); return; }
  if (e.key === "Escape" && REP.drawer) { e.preventDefault(); closeRepDrawer(); return; }
  if (e.key === "Tab" && REP.drawer) { trapRepDrawerFocus(e); return; }
  if (e.key === "Escape") closeSheet();
});

/* ---------- Sticky header: frosted glass once the active page is scrolled ---------- */
function syncHeaderScroll(){
  const h = document.querySelector("header.top"); if (!h) return;
  const pg = document.querySelector(".page.active");
  h.classList.toggle("scrolled", !!(pg && pg.scrollTop > 4));
}
(function(){
  const h = document.querySelector("header.top"); if (!h) return;
  let raf = 0;
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; syncHeaderScroll(); }); };
  PAGE_IDS.forEach(id => { const pg = pageEl(id); if (pg) pg.addEventListener("scroll", onScroll, { passive: true }); });
  window.addEventListener("resize", onScroll, { passive: true });
  window.addEventListener("pageshow", onScroll);
  syncHeaderScroll();
})();

/* ---------- Floating page scrollbar (overlay, takes no layout space) ---------- */
(function(){
  const sb = $("#sb"), th = sb.firstElementChild;
  let hideT = 0, drag = null;
  const activePage = () => document.querySelector(".page.active");
  const metrics = () => {
    const pg = activePage();
    if (!pg) return { vh: 1, sh: 1, max: 0, y: 0, pg: null };
    const vh = pg.clientHeight, sh = Math.max(pg.scrollHeight, vh), max = sh - vh;
    return { vh, sh, max, y: pg.scrollTop || 0, pg };
  };
  const paint = () => {
    if (drag) return;
    const m = metrics();
    if (m.max < 2) { sb.classList.remove("on"); return; }
    const h = Math.max(36, Math.round(m.vh * m.vh / m.sh)), top = Math.round(m.y / m.max * (m.vh - h));
    th.style.height = h + "px"; th.style.top = top + "px";
  };
  const wake = () => {
    const m = metrics();
    if (m.max < 2) { sb.classList.remove("on"); return; }
    paint(); sb.classList.add("on");
    clearTimeout(hideT);
    hideT = setTimeout(() => { if (!drag && !sb.matches(":hover")) sb.classList.remove("on"); }, 1100);
  };
  window.wakePageScrollbar = wake;
  PAGE_IDS.forEach(id => { const pg = pageEl(id); if (pg) pg.addEventListener("scroll", wake, { passive: true }); });
  window.addEventListener("resize", wake, { passive: true });
  window.addEventListener("load", wake);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => { if (sb.classList.contains("on")) paint(); });
    PAGE_IDS.forEach(id => { const pg = pageEl(id); if (pg) ro.observe(pg); });
  }
  document.addEventListener("mousemove", e => { if (e.clientX >= window.innerWidth - 18) wake(); }, { passive: true });
  sb.addEventListener("mouseenter", wake);
  sb.addEventListener("mouseleave", () => { if (drag) return; clearTimeout(hideT); hideT = setTimeout(() => sb.classList.remove("on"), 600); });
  th.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || e.button) return;
    const m = metrics(); if (m.max < 2) return;
    drag = { id: e.pointerId, startY: e.clientY, startTop: parseFloat(th.style.top) || 0, pg: m.pg };
    try { th.setPointerCapture(e.pointerId); } catch {}
    sb.classList.add("drag", "on"); clearTimeout(hideT); paint();
    e.preventDefault();
  });
  th.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const m = metrics(), h = th.offsetHeight, track = Math.max(1, m.vh - h);
    const top = Math.max(0, Math.min(track, drag.startTop + e.clientY - drag.startY));
    th.style.top = top + "px";
    if (drag.pg) drag.pg.scrollTop = top / track * m.max;
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; sb.classList.remove("drag");
    try { th.releasePointerCapture(e.pointerId); } catch {}
    wake();
  };
  th.addEventListener("pointerup", end);
  th.addEventListener("pointercancel", end);
  th.addEventListener("lostpointercapture", () => { if (drag) { drag = null; sb.classList.remove("drag"); } });
})();

/* ---------- Start ---------- */
(async function init(){
  try {
    db = await openDB();
    await loadAll();
    if (navigator.storage?.persist) navigator.storage.persist();
  } catch (err) {
    pageBody("home").innerHTML = `<div class="card"><h2>Storage unavailable</h2>This browser blocked local storage, so entries could not be saved. Open the app in Chrome, not in a private tab or an in-app viewer.</div>`;
    if (typeof pageRendered === "function") pageRendered("home");
    return;
  }
  applyTheme();
  setView("home");
  if (Number(S.lockMin)) checkLock(true);
  const qs = new URLSearchParams(location.search), go = qs.get("go");
  if (go) {
    if (go === "add") addState().type = qs.get("type") === "Withdrawal" ? "Withdrawal" : "Deposit";
    if (["add", "plans", "report", "log"].includes(go)) setView(go);
    history.replaceState(null, "", location.pathname);
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
