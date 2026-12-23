"use strict";
/* ---------- Views ---------- */
const DECK_IDS = ["home", "log", "add", "plans", "report"];
const PAGE_IDS = [...DECK_IDS, "more"];
const pageEl = v => document.getElementById("page-" + v);
const pageBody = v => { const pg = pageEl(v); return pg && pg.querySelector(".page-body"); };
const pageSkeleton = v => { const pg = pageEl(v); return pg && pg.querySelector(".page-skeleton"); };
const pageReady = {};
let navPillReady = false, navRaf = 0;
let pageCommitT = 0, pagePreview = "", warmToken = 0, warmIdle = 0, warmRaf = 0, warmT = 0, pagesBooted = false, renderingPage = "";
const renderPending = new Set();
function moveNavPill(instant){
  const nav = $("#nav"), pill = nav && nav.querySelector(".nav-pill"); if (!nav || !pill) return;
  const active = nav.querySelector("button.on");
  if (!active) { pill.classList.add("off"); return; }
  const noAnim = instant || !navPillReady;
  if (noAnim) pill.classList.add("no-anim");
  pill.classList.remove("off");
  pill.style.width = active.offsetWidth + "px";
  pill.style.height = active.offsetHeight + "px";
  pill.style.top = active.offsetTop + "px";
  pill.style.transform = `translateX(${active.offsetLeft}px)`;
  if (noAnim) { void pill.offsetWidth; requestAnimationFrame(() => { pill.classList.remove("no-anim"); navPillReady = true; }); }
}
function syncUniquePageIds(v){
  // Home and Settings both offer "save a copy"; only the visible page keeps the canonical id.
  const homeBtn = pageEl("home") && pageEl("home").querySelector("[data-bak-copy]");
  const moreBtn = pageEl("more") && pageEl("more").querySelector("[data-bak-copy]");
  if (homeBtn) homeBtn.id = v === "home" ? "bakCopy" : "bakCopyHome";
  if (moreBtn) moreBtn.id = v === "more" ? "bakCopy" : "bakCopyMore";
}
function updateNavUI(v){
  document.querySelectorAll("#nav button").forEach(b => {
    const on = b.dataset.v === v;
    b.classList.toggle("on", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  moveNavPill(false);
  const gb = document.querySelector(".gear[data-open]"); if (gb) gb.classList.toggle("open", v === "more");
}
function setPageCurrent(v){
  const ae = document.activeElement, modalOpen = !!document.querySelector(".sheet-bg.show, .rep-drawer-bg.show");
  PAGE_IDS.forEach(id => {
    const el = pageEl(id); if (!el) return;
    const on = id === v;
    el.classList.toggle("active", on);
    if (!on && ae && el.contains(ae) && !modalOpen && ae.blur) ae.blur();
    el.inert = !on;
    if (on) el.removeAttribute("aria-hidden"); else el.setAttribute("aria-hidden", "true");
  });
  syncUniquePageIds(v);
}
function showPageSkeleton(v){
  const pg = pageEl(v), sk = pageSkeleton(v);
  if (pg) pg.setAttribute("aria-busy", "true");
  if (sk) sk.classList.remove("done");
}
function finishPageSkeleton(v){
  const sk = pageSkeleton(v), pg = pageEl(v);
  if (sk) sk.classList.add("done");
  if (pg) pg.setAttribute("aria-busy", "false");
}
function pageRendered(v){
  if (!PAGE_IDS.includes(v)) return;
  pageReady[v] = true;
  finishPageSkeleton(v);
}
function invalidatePage(v){
  if (!PAGE_IDS.includes(v)) return;
  pageReady[v] = false;
  const body = pageBody(v);
  if (body && body.firstChild) body.innerHTML = "";
  showPageSkeleton(v);
}
function invalidateOtherPages(keep){
  // Never blank the page the user is currently looking at; only its cached neighbours go stale.
  for (const id of PAGE_IDS) if (id !== keep && id !== view) invalidatePage(id);
}
function renderPage(v){
  const fn = ({home:renderHome, log:renderLog, add:renderAdd, plans:renderPlans, report:renderReport, more:renderMore})[v];
  if (!fn) return;
  showPageSkeleton(v);
  renderingPage = v;
  try { fn(); } finally { renderingPage = ""; }
  pageRendered(v);
  const pg = pageEl(v);
  if (pg) { enhanceBento(pg); a11y(pg); }
  syncUniquePageIds(view);
}
function ensurePage(v){
  if (!PAGE_IDS.includes(v)) return;
  if (!pageReady[v]) renderPage(v);
}
function cancelWarm(){
  warmToken++;
  if (warmIdle && window.cancelIdleCallback) { cancelIdleCallback(warmIdle); warmIdle = 0; }
  if (warmRaf) { cancelAnimationFrame(warmRaf); warmRaf = 0; }
  clearTimeout(warmT); warmT = 0;
}
function renderSoon(v){
  if (!PAGE_IDS.includes(v) || pageReady[v] || renderPending.has(v)) return;
  renderPending.add(v);
  requestAnimationFrame(() => {
    renderPending.delete(v);
    if (!pageReady[v] && pageEl(v)) renderPage(v);
  });
}
function schedulePrewarm(){
  cancelWarm();
  if (!pagesBooted) return;
  const token = warmToken;
  const i = DECK_IDS.indexOf(view);
  const queue = i < 0 ? [] : [DECK_IDS[i - 1], DECK_IDS[i + 1]].filter(v => v && !pageReady[v] && pageEl(v));
  if (!queue.length) return;
  const scheduleNext = () => {
    if (window.requestIdleCallback) warmIdle = requestIdleCallback(step, {timeout: 650});
    else if (window.requestAnimationFrame) warmRaf = requestAnimationFrame(step);
    else warmT = setTimeout(step, 80);
  };
  const step = () => {
    warmIdle = 0; warmRaf = 0; warmT = 0;
    if (token !== warmToken || !pagesBooted) return;
    const next = queue.shift();
    if (next && next !== view && !pageReady[next] && pageEl(next)) renderPage(next);
    if (queue.length) scheduleNext();
  };
  scheduleNext();
}
const pagesEl = () => document.getElementById("view");
const pageIndex = v => Math.max(0, DECK_IDS.indexOf(v));
function visiblePageIndex(){
  const c = pagesEl(); if (!c || !c.clientWidth) return pageIndex(view);
  return Math.max(0, Math.min(DECK_IDS.length - 1, Math.round(c.scrollLeft / c.clientWidth)));
}
function jumpDeck(c, target){
  // Programmatic tab switches jump instantly even though the deck uses CSS smooth scrolling for native snaps.
  try { c.scrollTo({left: target, behavior: "instant"}); } catch (_) {}
  if (Math.abs(c.scrollLeft - target) > 1) {
    const prev = c.style.scrollBehavior;
    c.style.scrollBehavior = "auto";
    c.scrollLeft = target;
    c.style.scrollBehavior = prev;
  }
}
function scrollToPage(v){
  if (!DECK_IDS.includes(v)) return;
  const c = pagesEl(); if (!c) return;
  const target = pageIndex(v) * c.clientWidth;
  if (Math.abs(c.scrollLeft - target) >= 1) jumpDeck(c, target);
}
function navToSwipePage(v, settled){
  if (!PAGE_IDS.includes(v)) return;
  if (v !== view) {
    const prev = view;
    if (v !== "report" && typeof closeRepDrawer === "function") closeRepDrawer({focus:false});
    const resetMore = v === "more" && prev !== "more";
    if (resetMore) { SET.tab = "overview"; SET.q = ""; SET.jump = true; }
    view = v;
    document.body.dataset.view = v;
    updateNavUI(v);
    setPageCurrent(v);
    if (resetMore) renderPage(v); else ensurePage(v);
    syncUniquePageIds(v);
    if (typeof syncHeaderScroll === "function") syncHeaderScroll();
    if (typeof wakePageScrollbar === "function") wakePageScrollbar(true);
    schedulePrewarm();
  } else if (settled) {
    ensurePage(v);
    syncUniquePageIds(v);
  }
}
function settlePageFromScroll(){
  clearTimeout(pageCommitT); pageCommitT = 0;
  pagePreview = "";
  const v = PAGE_IDS[visiblePageIndex()];
  navToSwipePage(v, true);
  updateNavUI(view);
  if (v === view) alignPagesToActive(true);
}
function onPagesScroll(){
  const v = PAGE_IDS[visiblePageIndex()];
  if (pagesBooted && !pageReady[v]) renderSoon(v);
  if (v !== view) {
    // Preview the nav highlight while the page is moving; commit the active page once it settles.
    if (pagePreview !== v) { pagePreview = v; updateNavUI(v); }
  } else if (pagePreview) { pagePreview = ""; updateNavUI(view); }
  clearTimeout(pageCommitT);
  pageCommitT = setTimeout(settlePageFromScroll, 150);
}
function setView(v, opts = {}){
  if (!PAGE_IDS.includes(v)) v = "home";
  pagesBooted = true;
  const prev = view;
  clearTimeout(pageCommitT); pageCommitT = 0; pagePreview = "";
  if (v !== "report" && typeof closeRepDrawer === "function") closeRepDrawer({focus:false});
  if (v === "more" && prev !== "more") { SET.tab = "overview"; SET.q = ""; SET.jump = true; }
  view = v;
  document.body.dataset.view = v;
  updateNavUI(v);
  setPageCurrent(v);
  renderPage(v);
  scrollToPage(v);
  const pg = pageEl(v), deck = pagesEl();
  if (deck) {
    deck.classList.remove("enter"); void deck.offsetWidth; deck.classList.add("enter");
    clearTimeout(deck.enterT); deck.enterT = setTimeout(() => deck.classList.remove("enter"), 900);
  }
  if (pg) {
    if (typeof opts.scrollTop === "number") pg.scrollTop = opts.scrollTop;
    else if (!opts.keepScroll) pg.scrollTop = 0;
    pg.classList.remove("enter"); void pg.offsetWidth; pg.classList.add("enter");
    clearTimeout(pg.enterT); pg.enterT = setTimeout(() => pg.classList.remove("enter"), 900);
  }
  syncUniquePageIds(v);
  if (typeof syncHeaderScroll === "function") syncHeaderScroll();
  if (typeof wakePageScrollbar === "function") wakePageScrollbar(true);
  schedulePrewarm();
}
function alignPagesToActive(smooth){
  const c = pagesEl(); if (!c || !DECK_IDS.includes(view)) return;
  const target = pageIndex(view) * c.clientWidth;
  if (Math.abs(c.scrollLeft - target) <= 1) return;
  if (smooth && typeof c.scrollTo === "function") {
    try { c.scrollTo({left: target, behavior: "smooth"}); return; } catch (_) {}
  }
  jumpDeck(c, target);
}
let pageObserver = null;
function initPageObserver(){
  const c = pagesEl();
  if (!c || !window.IntersectionObserver || pageObserver) return;
  pageObserver = new IntersectionObserver(entries => {
    if (!pagesBooted) return;
    const root = c.getBoundingClientRect();
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const pg = en.target, v = pg.dataset.page;
      if (!PAGE_IDS.includes(v)) continue;
      if (pageReady[v]) { finishPageSkeleton(v); continue; }
      const r = pg.getBoundingClientRect();
      const visible = r.right > root.left + 1 && r.left < root.right - 1;
      showPageSkeleton(v);
      if (visible) renderSoon(v);
      else if (Math.abs(DECK_IDS.indexOf(v) - DECK_IDS.indexOf(view)) === 1) schedulePrewarm();
    }
  }, {root: c, rootMargin: "0px 100% 0px 100%", threshold: 0});
  DECK_IDS.forEach(id => { const el = pageEl(id); if (el) pageObserver.observe(el); });
}
window.addEventListener("resize", () => { cancelAnimationFrame(navRaf); navRaf = requestAnimationFrame(() => { moveNavPill(true); alignPagesToActive(); }); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveNavPill(true));
window.addEventListener("load", () => moveNavPill(true));
(function(){
  const c = pagesEl(); if (!c) return;
  c.addEventListener("scroll", onPagesScroll, {passive: true});
  c.addEventListener("scrollend", () => { if (pageCommitT) settlePageFromScroll(); });

  // Mouse/pen drag-to-scroll (touch and trackpads use native horizontal panning).
  let drag = null, suppressClick = 0;
  const nestedHScroll = t => {
    for (let el = t; el && el !== c; el = el.parentElement) {
      if (el.scrollWidth <= el.clientWidth + 1) continue;
      const ox = getComputedStyle(el).overflowX;
      if (ox === "auto" || ox === "scroll") return true;
    }
    return false;
  };
  c.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || (e.button !== undefined && e.button !== 0)) return;
    if (e.target && e.target.closest && e.target.closest("input,textarea,select,[contenteditable='true']")) return;
    if (nestedHScroll(e.target) || document.querySelector(".sheet-bg.show, .rep-drawer-bg.show")) return;
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, left: c.scrollLeft, active: false};
  });
  c.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      drag.active = true;
      c.classList.add("dragging");
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
    }
    e.preventDefault();
    c.scrollLeft = drag.left - dx;
  });
  const endDrag = e => {
    if (!drag || (e && e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    const was = drag.active;
    drag = null;
    c.classList.remove("dragging");
    if (!was) return;
    suppressClick = performance.now() + 120;
    if (e) { try { c.releasePointerCapture(e.pointerId); } catch (_) {} }
    onPagesScroll();
  };
  c.addEventListener("pointerup", endDrag);
  c.addEventListener("pointercancel", endDrag);
  window.addEventListener("blur", () => endDrag());
  c.addEventListener("click", e => {
    if (suppressClick && performance.now() < suppressClick) { suppressClick = 0; e.preventDefault(); e.stopPropagation(); }
  }, true);

  // Keyboard: left/right arrows switch pages unless typing, inside a dialog, or on a settings tab list.
  window.addEventListener("keydown", e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (document.querySelector(".sheet-bg.show, .rep-drawer-bg.show")) return;
    const t = e.target;
    if (t && t.closest && t.closest("input,textarea,select,[contenteditable='true'],.set-nav,#nav")) return;
    if (!DECK_IDS.includes(view)) return;
    const i = pageIndex(view) + (e.key === "ArrowRight" ? 1 : -1);
    if (i < 0 || i >= DECK_IDS.length) return;
    e.preventDefault();
    setView(DECK_IDS[i]);
  });
})();
initPageObserver();
function render(){
  hideSplitTip();
  $("#appTitle").textContent = S.title;
  $("#subtitle").textContent = people().map(nameOf).join(" & ");
  invalidateOtherPages(view);
  renderPage(view);
  updateBell(); checkGoals().then(checkReceipts); pinSummary(); maybeBackup();
  if (typeof wakePageScrollbar === "function") wakePageScrollbar(true);
  schedulePrewarm();
}

function txItem(t, clickable = true){
  const sign = signed(t) >= 0 ? "+" : "−";
  const env = t.wid ? envOf(t.wid) : null;
  const marks = `${env ? (envState(env) === "ok" ? " " + ico("receipt") : " " + ico("alert", "warn")) : ""}${t.appr ? " " + ico("lock") : ""}`;
  return `<div class="item" ${clickable ? `data-tx="${t.id}"` : ""}>
    <div class="dot" style="background:${colorOf(t.person)}">${avOf(t.person) || esc(nameOf(t.person)[0] || "?").toUpperCase()}</div>
    <div class="mid"><div class="t">${esc(t.note) || esc(t.cat)}${marks}</div>
    <div class="muted">${esc(nameOf(t.person))} · ${esc(t.cat)} · ${fmtDate(t.ts)}</div></div>
    <div class="amt ${signed(t) >= 0 ? "dep" : "wd"}">${sign}${money(t.amount)}</div></div>`;
}

let lastTotal = null;
function countUp(el, to){
  const from = lastTotal === null ? 0 : lastTotal; lastTotal = to;
  if (!el || S.anim === "off" || from === to) return;
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 750); el.textContent = money(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); else el.textContent = money(to); };
  requestAnimationFrame(step);
}
function burst(emoji, n = 8){
  if (S.anim === "off" || S.anim === "calm") return;
  for (let i = 0; i < n; i++) { const e = document.createElement("span"); e.className = "fx"; e.textContent = emoji; e.style.left = (12 + Math.random() * 72) + "vw"; e.style.top = (52 + Math.random() * 22) + "vh"; e.style.animationDelay = i * 60 + "ms"; document.body.appendChild(e); setTimeout(() => e.remove(), 1500 + i * 60); }
  navigator.vibrate && navigator.vibrate(30);
}
function renderHome(){ renderHome0(); countUp(pageEl("home").querySelector(".hero .big"), net(TX)); }
function renderHome0(){
  const total = net(TX);
  const a = net(TX.filter(t => t.person === "p1"));
  const b = net(TX.filter(t => t.person === "p2"));
  const goal = Number(S.goal) || 0;
  const pct = goal ? Math.min(Math.max(total / goal, 0), 1) : 0;
  const share = (a + b) > 0 ? Math.max(0, a) / (Math.max(0, a) + Math.max(0, b)) : 0.5;
  const yr = new Date().getFullYear();
  const months = MONTHS.map((m, i) => {
    const l = TX.filter(t => { const d = new Date(t.ts); return d.getFullYear() === yr && d.getMonth() === i; });
    return {m, dep: sumBy(l, "Deposit"), wd: sumBy(l, "Withdrawal"), net: net(l)};
  });
  const maxM = Math.max(1, ...months.map(x => Math.abs(x.net)));
  const curM = new Date().getMonth();
  const W = TX.filter(t => t.type === "Withdrawal");
  const wAll = W.reduce((s,t) => s + t.amount, 0);
  const wMonth = W.filter(t => ymKey(t.ts) === ymKey(Date.now())).reduce((s,t) => s + t.amount, 0);
  const planRows = PLANS.filter(p => !p.closed).map(p => { const c = planBal(p.name), g = Number(p.target) || 0;
    return `<div class="plan-row"><div class="plan-row-top"><span class="plan-row-name">${esc(p.name)}</span><span class="plan-row-val"><b>${money(c)}</b>${g ? " / " + money(g) : ""}</span></div>${g ? splitBar(splitParts(t => t.cat === p.name), Math.min(Math.max(c / g, 0), 1) * 100, p.name + " progress") : ""}</div>`; }).join("");
  const cs = splitParts(() => true);
  const unread = NOTIFS.list.filter(x => !x.read).length;
  const wg = PLANS.filter(p => Number(p.target) > 0 && !p.closed).map(p => ({p, i:paceInfo(p)})).filter(x => !x.i.done);
  const behind = wg.filter(x => x.i.missed || x.i.behind).length;
  const nxt = wg.slice().sort((a, b) => (a.p.date || "9999").localeCompare(b.p.date || "9999") || (b.i.cur / b.i.tgt) - (a.i.cur / a.i.tgt))[0];
  const since = TX.filter(t => t.ts > (S.lastExport || 0)).length;
  const pace = nxt ? paceText(nxt.p) : "";
  const pplN = ppl().length;
  const body = pageBody("home"); if (!body) return;
  body.innerHTML = `
    <div class="home-view">
      <section class="card hero home-hero" aria-labelledby="homeTotalLabel">
        <div class="hero-top">
          <div class="hero-label" id="homeTotalLabel">Total savings<span class="mascot">${esc(S.mascot || "🐷")}</span></div>
          <div class="hero-people"><span class="hp-dots" aria-hidden="true">${ppl().map(p => `<span class="hp-dot" style="--pc:${colorOf(p)}">${esc((nameOf(p)[0] || "?").toUpperCase())}</span>`).join("")}</span>${pplN === 1 ? "Personal" : "Shared"}</div>
        </div>
        <div class="big">${money(total)}</div>
        <div class="hero-sub">${TX.length} transaction${TX.length === 1 ? "" : "s"} logged</div>
      </section>
      <div class="quick-actions">
        <button class="btn quick-primary" data-quick="Deposit">Deposit</button>
        <button class="btn quick-secondary" data-quick="Withdrawal">${ico("lock")}Withdraw</button>
      </div>
      <div class="focus-grid">
        <section class="card goal-card">
          <div class="card-head">${ico("target")}<h2>Main savings goal</h2></div>
          ${goal ? `<div class="goal-top"><div class="goal-pct">${Math.round(pct*100)}%</div><div class="goal-of">of ${money(goal)}</div></div>
          <div class="bar" role="progressbar" aria-label="Main savings goal progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct*100)}"><i style="width:${pct*100}%"></i></div>
          <div class="goal-foot"><span>${money(total)} saved</span><b class="${total >= goal ? "reached" : ""}">${total >= goal ? ico("check") + "Goal reached" : money(goal - total) + " to go"}</b></div>`
            : `<div class="muted">No goal set yet. You can add one in Settings.</div>`}
        </section>
        <section class="card split-card">
          <div class="card-head">${ico("users")}<h2>Savings split</h2></div>
          <div class="mini-grid">${ppl().map(p => `<div class="mini" style="--pc:${colorOf(p)}"><div class="nm"><i class="pdot" aria-hidden="true"></i>${avOf(p) ? `<span class="av" aria-hidden="true">${avOf(p)}</span>` : ""}<span class="pn">${esc(nameOf(p))}</span></div><div class="v">${money(net(TX.filter(t => t.person === p)))}</div></div>`).join("")}</div>
          <div class="contrib">${splitBar(cs, 100, "Savings split")}</div>
        </section>
      </div>
      ${people().filter(p => A(p).mustChange).map(p => `<div class="notice-card alert"><div><h2>Action needed</h2><p>${esc(nameOf(p))}'s cognitive password was used while they were absent. It must be changed before the next withdrawal.</p></div><div class="notice-actions"><button class="btn sm" data-fixcog="${p}">Change it now</button></div></div>`).join("")}
      ${S.copyDue ? `<div class="notice-card"><div><h2>Backup ready</h2><p>Save a copy outside the app (Drive, Messenger or email). If the browser's data is ever cleared, this copy is how you get everything back.</p></div><div class="notice-actions"><button class="btn alt sm" id="bakCopy">Save a copy</button><button class="link" id="bakLater">Later</button></div></div>` : ""}
      <div class="home-grid">
        <div class="home-col">
          <section class="card">
            <div class="card-head">${ico("list")}<h2>Recent transactions</h2>${TX.length > 8 ? `<button class="link" data-go="log">See all</button>` : ""}</div>
            <div class="list">${TX.slice(0, 8).map(t => txItem(t)).join("") || `<div class="empty">Nothing yet. Tap <b>Deposit</b> to log your first saving.</div>`}</div>
          </section>
          <section class="card">
            <div class="card-head">${ico("flag")}<h2>Plans</h2></div>
            ${planRows || `<div class="muted">No plans yet.</div>`}
            <button class="btn alt sm" data-go="plans">Manage plans and goals</button>
          </section>
        </div>
        <div class="home-col">
          <section class="card">
            <div class="card-head">${ico("chart")}<h2>Monthly savings · ${yr}</h2></div>
            <div class="chart-caption">Net saved each month</div>
            <div class="mbar">${months.map((x,i) => `<div class="${i === curM ? "cur" : ""}" style="height:${Math.max(3, Math.abs(x.net)/maxM*100)}%;${x.net < 0 ? "background:var(--wd)" : ""}"></div>`).join("")}</div>
            <div class="mlab">${MONTHS.map(m => `<span>${m[0]}</span>`).join("")}</div>
            <button class="btn alt sm" data-go="report">Full history in Reports</button>
          </section>
          ${envHomeCard()}
          <section class="card">
            <div class="card-head">${ico("up")}<h2>Withdrawals monitor</h2></div>
            <div class="kv" style="padding-top:0"><span class="muted">This month</span><b class="wd">${money(wMonth)}</b></div>
            <div class="kv"><span class="muted">All time (${W.length} withdrawal${W.length === 1 ? "" : "s"})</span><b class="wd">${money(wAll)}</b></div>
            <div class="kv"><span class="muted">Last withdrawal</span>${W[0] ? `<b>${money(W[0].amount)} · ${fmtDate(W[0].ts)}</b>` : `<b class="quiet">None yet</b>`}</div>
            <button class="btn alt sm" data-go="report">Open reports</button>
          </section>
        </div>
      </div>
      <section class="card glance-card">
        <div class="card-head">${ico("eye")}<h2>At a glance</h2></div>
        <div class="glance-grid">
          <div class="glance-item"><span class="gl">Next goal</span><span class="glance-v">${nxt ? `<span class="gv">${esc(nxt.p.name)} · ${money(nxt.i.left)} to go</span>${pace ? `<span class="gm">${esc(pace)}</span>` : ""}` : `<span class="gv quiet">No open plan goals</span>`}</span></div>
          <div class="glance-item"><span class="gl">Pace</span><span class="glance-v">${behind ? `<span class="gv wd">${behind} plan${behind === 1 ? "" : "s"} behind</span>` : `<span class="gv">All plans on track</span>`}</span></div>
          <div class="glance-item"><span class="gl">Alerts</span><span class="glance-v">${unread ? `<span class="gv">${unread} new</span>` : `<span class="gv quiet">None new</span>`}</span></div>
          <div class="glance-item"><span class="gl">Not yet shared with partner</span><span class="glance-v">${S.lastExport ? `<span class="gv">${since} entr${since === 1 ? "y" : "ies"}</span>` : `<span class="gv quiet">Never exported</span>`}<span class="gm">Last import: ${S.lastImport ? S.lastImport.n + " entries · " + fmtDate(S.lastImport.ts) : "None yet"}</span></span></div>
        </div>
      </section>
    </div>`;
  pageRendered("home");
}

function renderLog(){
  const f = logFilter;
  if (!f.who) f.who = "all";
  if (!f.type) f.type = "all";
  if (!f.plan) f.plan = "all";
  if (f.amtMin == null) f.amtMin = "";
  if (f.amtMax == null) f.amtMax = "";
  const q = f.q.trim().toLowerCase();
  const parseAmt = v => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) && n >= 0 ? n : null; };
  const minA = parseAmt(f.amtMin), maxA = parseAmt(f.amtMax);
  const mn = minA == null ? 0 : minA, mx = maxA == null ? Infinity : maxA;
  const list = TX.filter(t =>
    (f.who === "all" || t.person === f.who) &&
    (f.type === "all" || t.type === f.type) &&
    (f.plan === "all" || t.cat === f.plan) &&
    (!f.ym || ymKey(t.ts) === f.ym) &&
    t.amount >= mn && t.amount <= mx &&
    (!q || (t.note + " " + t.cat).toLowerCase().includes(q)));
  const ymLabel = k => MONTHS_LONG[+k.slice(5) - 1] + " " + k.slice(0, 4);
  const planNames = [...new Set([...PLANS.map(p => p.name), ...TX.map(t => t.cat)])].filter(Boolean);
  if (f.plan !== "all" && !planNames.includes(f.plan)) planNames.push(f.plan);
  const ymOpts = [...new Set(TX.map(t => ymKey(t.ts)).concat(f.ym ? [f.ym] : []))].sort().reverse();
  const active = [f.who !== "all", f.type !== "all", f.plan !== "all", !!f.ym, !!f.q.trim(), minA != null || maxA != null].filter(Boolean).length;
  const secActive = [f.plan !== "all", !!f.ym, minA != null && minA > 0, maxA != null].filter(Boolean).length;
  let html = `<div class="log-view">
    <div class="page-head"><div><h1>Logbook</h1><p>Every deposit, withdrawal, and move, newest first. Tap an entry for details, a reversal, or to delete it.</p></div></div>
    <div class="card log-filters">
      <div class="log-filters-head">
        <div class="search-wrap"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="q" type="search" placeholder="Search notes or plans" value="${esc(f.q)}" aria-label="Search notes or plans"></div>
        <button type="button" class="log-filter-toggle" id="logFiltersToggle" aria-expanded="${logFiltersOpen ? "true" : "false"}" aria-controls="logFilterPanel">Filters${secActive ? `<span class="log-filter-badge" aria-label="${secActive} active secondary filter${secActive === 1 ? "" : "s"}">${secActive}</span>` : ""}${ico("chev", "log-filter-chev")}</button>
      </div>
      <div class="log-quick-row">
        <div class="filter-group"><span class="filter-label">Who</span><div class="chips" role="group" aria-label="Who">${[["all","All"], ...ppl().map(p => [p, nameOf(p)])].map(([k,l]) => `<button type="button" class="chip ${f.who===k?"on":""}" data-who="${k}" aria-pressed="${f.who===k ? "true" : "false"}">${esc(l)}</button>`).join("")}</div></div>
        <span class="log-quick-divider" aria-hidden="true"></span>
        <div class="filter-group"><span class="filter-label">Type</span><div class="chips" role="group" aria-label="Type">${[["all","Any type"],["Deposit","Deposits"],["Withdrawal","Withdrawals"],["Transfer","Moves"]].map(([k,l]) => `<button type="button" class="chip ${f.type===k?"on":""}" data-type="${k}" aria-pressed="${f.type===k ? "true" : "false"}">${l}</button>`).join("")}</div></div>
      </div>
      <div class="log-filter-drawer" id="logFilterPanel" ${logFiltersOpen ? "" : "hidden"}>
        <div class="log-filter-grid">
          <div class="form-field log-filter-plan"><label for="logPlan">Plan</label><span class="select-wrap"><select id="logPlan"><option value="all" ${f.plan === "all" ? "selected" : ""}>All plans</option>${planNames.map(n => `<option value="${esc(n)}" ${f.plan === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>${ico("chev", "select-chev")}</span></div>
          <div class="form-field log-filter-month"><label for="logYm">Month</label><span class="select-wrap"><select id="logYm"><option value="" ${!f.ym ? "selected" : ""}>Any month</option>${ymOpts.map(k => `<option value="${k}" ${f.ym === k ? "selected" : ""}>${ymLabel(k)}</option>`).join("")}</select>${ico("chev", "select-chev")}</span></div>
          <div class="form-field log-filter-min"><label for="logMin">Min amount</label><input id="logMin" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(f.amtMin)}"></div>
          <div class="form-field log-filter-max"><label for="logMax">Max amount</label><input id="logMax" inputmode="decimal" autocomplete="off" placeholder="Any" value="${esc(f.amtMax)}"></div>
        </div>
        ${f.ym ? `<div class="log-filter-ym"><button type="button" class="chip on" data-clearym="1">${ymLabel(f.ym)} ✕</button></div>` : ""}
      </div>
      ${active ? `<div class="log-filter-foot"><button type="button" class="link" data-lclear="1">Clear all filters</button></div>` : ""}
    </div>
    <div class="log-summary"><span><b>${list.length}</b> entr${list.length === 1 ? "y" : "ies"}</span><span>Net <b class="${net(list) < 0 ? "wd" : "dep"}">${money(net(list))}</b></span></div>`;
  if (!list.length) html += `<div class="card empty">No matching entries.</div>`;
  let last = "", open = false;
  for (const t of list.slice(0, f.max || 150)) {
    const k = dayKey(t.ts);
    if (k !== last) {
      if (open) html += `</div>`;
      html += `<div class="date-h">${fmtDate(t.ts)}</div><div class="card list log-day">`;
      last = k; open = true;
    }
    html += txItem(t);
  }
  if (open) html += `</div>`;
  if (list.length > (f.max || 150)) html += `<button class="btn alt" id="logMore">Show more (${list.length - (f.max || 150)} left)</button>`;
  html += `</div>`;
  const logBody = pageBody("log"); if (!logBody) return;
  logBody.innerHTML = html;
  pageRendered("log");
}

function addState(){ return renderAdd.st || (renderAdd.st = {who:"both", type:"Deposit", cat:"General"}); }
function renderAdd(){
  const st = addState();
  if (people().length < 2) st.who = people()[0]; else if (st.who !== "both" && !people().includes(st.who)) st.who = "both";
  if (!PLANS.some(p => p.name === st.cat && !p.closed)) st.cat = (PLANS.find(p => !p.closed) || PLANS[0] || {name:"General"}).name;
  const body = pageBody("add"); if (!body) return;
  body.innerHTML = `<div class="add-view">
    <div class="page-head"><div><h1>Add entry</h1><p>Record a deposit, or start an approved withdrawal.</p></div></div>
    <div class="add-layout">
      <div class="card entry-form">
        <div class="form-field" style="display:${people().length < 2 ? "none" : "block"};margin-top:0">
          <label style="margin-top:0">Who</label>
          <div class="seg" id="segWho">${[["both", allName()], ...people().map(p => [p, nameOf(p)])].map(([k,l]) => `<button type="button" data-k="${k}" class="${st.who===k?"on":""}">${esc(l)}</button>`).join("")}</div>
          <div class="muted" id="bothHint" style="margin-top:6px"></div>
        </div>
        <div class="form-grid two">
          <div class="form-field">
            <label style="margin-top:0">Type</label>
            <div class="seg" id="segType"><button type="button" data-k="Deposit">Deposit</button><button type="button" data-k="Withdrawal" class="wdb">Withdrawal ${ico("lock")}</button></div>
            <div class="muted" id="typeHint" style="margin-top:6px"></div>
          </div>
          <div class="form-field">
            <label style="margin-top:0">Plan</label>
            <span class="select-wrap"><select id="cat">${planOpts(st.cat)}</select>${ico("chev","select-chev")}</span>
            <div class="muted" id="planHint" style="margin-top:6px"></div>
          </div>
        </div>
        <div class="form-field">
          <label>Amount (${esc(S.currency)})</label>
          <div class="amtwrap">
            <button type="button" id="ac" aria-label="Clear all">AC</button>
            <div class="amt"><span class="amt-prefix" aria-hidden="true">${esc(S.currency)}</span><input class="amount" id="amt" inputmode="decimal" placeholder="0.00" autocomplete="off"></div>
            <button type="button" id="bs" aria-label="Delete last digit">⌫</button>
          </div>
          <div class="amount-chips">${[100,200,500,1000,2000].map(n => `<button type="button" class="chip" data-amt="${n}">+${nf.format(n).replace(".00","")}</button>`).join("")}</div>
        </div>
        <div class="form-field">
          <label>Note (optional)</label>
          <input id="note" placeholder="e.g. Payday savings" autocomplete="off">
        </div>
        <div class="note" id="lockNote">Withdrawals need <b>both</b> of your passwords.</div>
        <div class="muted" id="entrySummary" style="margin-top:10px"></div>
        <button class="btn save-btn" id="save" type="button" aria-live="polite">
          <span class="badge" aria-hidden="true"></span>
          <span class="icon-container" aria-hidden="true"></span>
          <span class="label-container">
            <span class="label-measure" aria-hidden="true">Save entry</span>
            <span class="label">Save entry</span>
          </span>
        </button>
      </div>
      <aside class="add-aside">
        <div class="card aside-card">
          <h2>Good to know</h2>
          <p class="aside-text"><b>Deposits</b> go straight into the plan you pick and show up on Home and in the Logbook.</p>
          <p class="aside-text"><b>Withdrawals</b> need approval, then open a spending envelope so you can log receipts and return unspent money.</p>
          <p class="aside-text">Amounts accept centavos, for example 1250.50.</p>
        </div>
        <div class="card aside-card">
          <h2>Entry preview</h2>
          <div class="kv"><span class="muted">Type</span><b id="prevType">Deposit</b></div>
          <div class="kv"><span class="muted">Plan</span><b id="prevPlan">General</b></div>
          <div class="kv"><span class="muted">Who</span><b id="prevWho">Both</b></div>
          <div class="kv"><span class="muted">Amount</span><b id="prevAmt" class="num">—</b></div>
          <div class="kv"><span class="muted">Note</span><b id="prevNote" class="quiet">—</b></div>
        </div>
      </aside>
    </div>
  </div>`;
  const sync = () => {
    $("#segWho").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === st.who));
    $("#segType").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === st.type));
    const amount = validAmount($("#amt").value) || 0;
    let hint = "";
    if (st.who === "both") {
      hint = S.bothMode === "split" ? "The amount is split evenly between everyone." : "Each person gets a record for the full amount.";
      if (st.type === "Withdrawal" && amount) hint += ` Total leaving savings: ${money(S.bothMode === "split" ? amount : amount * people().length)}.`;
    }
    $("#bothHint").textContent = hint; $("#bothHint").style.display = hint ? "" : "none";
    const w = st.type === "Withdrawal";
    $("#lockNote").style.display = w ? "" : "none";
    const ids = people(), nd = needOf(ids.length);
    $("#lockNote").innerHTML = !ids.every(hasPin) ? `This is your first withdrawal, so you will each set a private password next.`
      : ids.length === 1 ? `Withdrawals need your password.` : ids.length === 2 ? `Withdrawals need <b>both</b> of you, each typing a few random characters of your own password.`
      : `Withdrawals need at least <b>${nd} of ${ids.length}</b> people, each typing a few random characters of their password.`;
    if (saveBtn.dataset.state === "idle") {
      saveLabel.textContent = w ? "Continue to approve" : "Save entry";
      saveBtn.classList.toggle("is-muted", !amount);
    }
    saveBtn.classList.toggle("danger", w);
    $("#typeHint").textContent = w ? "Requires approval" : "Added straight to plan";
    $("#planHint").textContent = planHint(st.cat);
    const sum = entrySummary(amount);
    $("#entrySummary").textContent = sum;
    $("#entrySummary").style.display = sum ? "" : "none";
    $("#prevType").textContent = w ? "Withdrawal" : "Deposit";
    $("#prevPlan").textContent = st.cat;
    $("#prevWho").textContent = st.who === "both" ? allName() : nameOf(st.who);
    $("#prevAmt").textContent = amount ? money(amount) : "—";
    const nv = $("#note").value.trim();
    $("#prevNote").textContent = nv ? esc(nv) : "—";
    $("#prevNote").className = nv ? "" : "quiet";
  };

  function entrySummary(amount){
    if (!amount) return "";
    const n = people().length;
    if (st.type === "Withdrawal") {
      const total = st.who === "both" && S.bothMode === "full" ? amount * n : amount;
      return st.who === "both" && S.bothMode === "full"
        ? `Withdrawing ${money(amount)} from ${st.cat} (${money(total)} total)`
        : `Withdrawing ${money(amount)} from ${st.cat}`;
    }
    if (st.who === "both") {
      const each = S.bothMode === "split" ? amount / n : amount;
      const total = S.bothMode === "split" ? amount : amount * n;
      return `Recording ${money(each)} each for ${people().map(nameOf).join(" & ")} (${money(total)} total)`;
    }
    return `Recording ${money(amount)} for ${nameOf(st.who)}`;
  }
  const seg = (id, key) => $(id).addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; st[key] = b.dataset.k; sync();
  });
  seg("#segWho", "who"); seg("#segType", "type");
  $("#cat").addEventListener("change", async e => {
    if (e.target.value === "__new") {
      const n = (prompt("Name of the new plan") || "").trim();
      if (n && !PLANS.some(p => p.name.toLowerCase() === n.toLowerCase())) { const p = {uid:uid(), name:n, date:"", target:0, notes:"", upd:Date.now()}; p.id = await put("plans", p); PLANS.push(p); st.cat = n; }
      e.target.innerHTML = planOpts(st.cat);
    } else st.cat = e.target.value;
    sync();
  });
  $("#amt").addEventListener("input", sync);
  document.querySelectorAll("[data-amt]").forEach(b => b.addEventListener("click", () => {
    const cur = validAmount($("#amt").value) || 0;
    $("#amt").value = (cur + Number(b.dataset.amt)).toFixed(2); sync();
  }));
  $("#bs").addEventListener("click", () => { const a = $("#amt"); a.value = a.value.slice(0, -1); a.focus(); sync(); });
  $("#ac").addEventListener("click", () => {
    $("#amt").value = ""; $("#note").value = ""; $("#amt").focus(); sync();
    navigator.vibrate && navigator.vibrate(15);
  });
  $("#note").addEventListener("input", sync);
  const saveBtn = $("#save");
  const saveIcon = saveBtn.querySelector(".icon-container");
  const saveLabel = saveBtn.querySelector(".label");
  const saveMeasure = saveBtn.querySelector(".label-measure");
  const saveLabelContainer = saveBtn.querySelector(".label-container");
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let swapGen = 0, swapT = 0, resetT = 0;
  const clearSaveTimers = () => { clearTimeout(swapT); clearTimeout(resetT); swapT = 0; resetT = 0; };
  const saveSpinner = `<svg class="spinner" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.4" stroke-dasharray="26 40"/></svg>`;
  const saveCheck = `<svg class="check" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke-dasharray="24" stroke-dashoffset="24"/></svg>`;
  const saveCross = `<svg class="cross" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6 18 18"/></svg>`;
  function saveSetIcon(html){
    if (html) { saveIcon.innerHTML = html; saveIcon.classList.add("has-icon"); }
    else { saveIcon.innerHTML = ""; saveIcon.classList.remove("has-icon"); }
  }
  function saveMeasureWidth(){ if (saveBtn.isConnected) saveLabelContainer.style.width = Math.ceil(saveMeasure.getBoundingClientRect().width) + "px"; }
  function saveSwapLabel(text, done){
    clearSaveTimers();
    const gen = ++swapGen;
    const finish = () => { if (gen === swapGen && saveBtn.isConnected && typeof done === "function") done(); };
    if (reduced) { saveLabel.textContent = text; saveMeasureWidth(); finish(); return; }
    saveLabel.style.transition = "none";
    saveLabel.style.opacity = "0";
    saveLabel.style.transform = "translateY(-6px)";
    saveLabel.style.filter = "blur(2px)";
    swapT = setTimeout(() => {
      if (gen !== swapGen || !saveBtn.isConnected) return;
      saveLabel.textContent = text;
      saveLabel.style.transform = "translateY(6px)";
      saveLabel.style.opacity = "0";
      saveLabel.style.filter = "blur(2px)";
      saveMeasureWidth();
      requestAnimationFrame(() => {
        if (gen !== swapGen || !saveBtn.isConnected) return;
        saveLabel.style.transition = "";
        saveLabel.style.transform = "translateY(0)";
        saveLabel.style.opacity = "1";
        saveLabel.style.filter = "none";
        swapT = setTimeout(finish, 170);
      });
    }, 100);
  }
  function saveSetState(state, text){
    clearSaveTimers();
    if (!saveBtn.isConnected) return;
    saveBtn.dataset.state = state;
    saveBtn.toggleAttribute("aria-busy", state === "processing");
    saveBtn.disabled = state === "processing" || state === "success";
    const w = st.type === "Withdrawal";
    const amount = validAmount($("#amt").value) || 0;
    saveBtn.classList.remove("is-success", "is-error", "is-shaking");
    if (state === "idle") {
      saveBtn.classList.toggle("danger", w);
      saveBtn.classList.toggle("is-muted", !amount);
      saveSetIcon("");
      saveSwapLabel(text || (w ? "Continue to approve" : "Save entry"));
    } else if (state === "processing") {
      saveBtn.classList.remove("danger", "is-muted");
      saveSetIcon(saveSpinner);
      saveSwapLabel(text || "Saving...");
    } else if (state === "success") {
      saveBtn.classList.remove("danger", "is-muted");
      saveBtn.classList.add("is-success");
      saveSetIcon(saveCheck);
      saveSwapLabel(text || "Saved");
      resetT = setTimeout(() => saveSetState("idle"), 2000);
    } else if (state === "error") {
      saveBtn.classList.remove("danger", "is-muted");
      saveBtn.classList.add("is-error");
      saveSetIcon(saveCross);
      saveBtn.classList.remove("is-shaking");
      void saveBtn.offsetWidth;
      saveBtn.classList.add("is-shaking");
      saveSwapLabel(text || "Couldn't save");
      resetT = setTimeout(() => saveSetState("idle"), 2300);
    }
  }

  $("#save").addEventListener("click", async () => {
    if (saveBtn.dataset.state === "processing") return;
    const amount = validAmount($("#amt").value);
    if (!amount) { saveSetState("error", "Enter an amount"); $("#amt").focus(); return; }
    const cat = $("#cat").value, note = $("#note").value.trim();
    saveSetState("processing");
    try {
      if (st.type === "Withdrawal") {
        const target = st.who === "both" ? net(TX) : net(TX.filter(t => t.person === st.who));
        const need = st.who === "both" && S.bothMode === "full" ? amount * 2 : amount;
        if (need > target + 0.001 && !confirm("This withdrawal is more than the current savings. Continue anyway?")) { saveSetState("idle"); return; }
        const pb = net(TX.filter(t => t.cat === cat));
        if (need > pb + 0.001 && !confirm(`This is more than the ${cat} plan has saved (${money(pb)}). Continue anyway?`)) { saveSetState("idle"); return; }
        const total = st.who === "both" && S.bothMode === "full" ? amount * people().length : amount;
        const info = `Withdraw <b>${money(amount)}</b> from <b>${esc(cat)}</b> ${st.who === "both" ? (S.bothMode === "split" ? "(split between everyone)" : "for each person") : "for " + esc(nameOf(st.who))}. Total leaving savings: <b>${money(total)}</b>.`;
        const appr = await withdrawAuth("Approve withdrawal", info);
        if (!appr) { saveSetState("idle"); toast("Withdrawal cancelled"); return; }
        const wid = uid(), t = await addTx({who:st.who, type:"Withdrawal", amount, cat, note, appr, wid});
        await newEnvelope({wid, who:st.who, total:t, plan:cat, note});
        await logSec("withdrawal", st.who === "both" ? "" : st.who, `${money(t)} withdrawn (${st.who === "both" ? "both" : nameOf(st.who)}). Approved by ${apprText(appr)}`);
        navigator.vibrate && navigator.vibrate(30);
        toast("Withdrawal approved and saved");
        saveSetState("success");
        st.type = "Deposit";
        setTimeout(() => { const e = envOf(wid); e ? envSheet(e, () => planPrompt(cat)) : planPrompt(cat); }, 400);
        return setView("home");
      }
      const t0 = performance.now();
      const tot = await addTx({who:st.who, type:"Deposit", amount, cat, note}), ids = addTx.last;
      await new Promise(res => setTimeout(res, Math.max(0, 300 - (performance.now() - t0))));
      navigator.vibrate && navigator.vibrate(20);
      burst("🪙"); toast("Saved to " + cat);
      undoBar(`Saved ${money(tot)} to ${cat}`, async () => { for (const i of ids) await del("tx", i); TX = sortTx(await getAll("tx")); await logSec("undo", "", `Deposit of ${money(tot)} to ${cat} undone seconds after saving`); render(); toast("Undone"); });
      saveSetState("success");
      await new Promise(res => setTimeout(res, 1200));
      if (view === "add") setView("home");
    } catch (e) {
      saveSetState("error", "Couldn't save");
    }
  });

  saveBtn.dataset.state = "idle";
  saveBtn.classList.toggle("danger", st.type === "Withdrawal");
  saveBtn.classList.toggle("is-muted", !(validAmount($("#amt").value) > 0));
  saveMeasureWidth();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (saveBtn.isConnected) saveMeasureWidth(); });
  sync();
}

function planCard(p){
  const cur = net(TX.filter(t => t.cat === p.name));
  const tgt = Number(p.target) || 0;
  const pct = tgt ? Math.min(Math.max(cur / tgt, 0), 1) : 0;
  let due = "";
  if (p.date) {
    const days = Math.ceil((new Date(p.date + "T23:59:59") - Date.now()) / 864e5);
    due = days >= 0 ? `${days} day${days === 1 ? "" : "s"} left` : `${-days} day${days === -1 ? "" : "s"} overdue`;
  }
  return `<div class="card plan${p.closed ? " closed" : ""}" data-plan="${p.id}">
    <div class="head"><span class="name">${esc(p.name)}</span><span class="entries">${p.closed ? "Closed · " : ""}${TX.filter(t => t.cat === p.name).length} entries</span></div>
    <div class="amount">${money(cur)}${tgt ? ` <span class="muted">/ ${money(tgt)}</span>` : ""}</div>
    ${tgt ? `${splitBar(splitParts(t => t.cat === p.name), pct * 100, p.name + " progress")}<div class="plan-next">${cur >= tgt ? "Plan goal reached" : money(tgt - cur) + " to go"}</div>${paceText(p) ? `<div class="plan-pace">${esc(paceText(p))}</div>` : ""}` : `<div class="plan-next">No goal for this plan yet</div>`}
    <div class="plan-meta">${p.date ? "Target " + fmtDate(p.date + "T00:00:00") + " · " + due : "No target date"}${p.notes ? "<br>" + esc(p.notes) : ""}</div>
  </div>`;
}
function renderPlans(){
  const list = [...PLANS.filter(p => !p.closed), ...PLANS.filter(p => p.closed)];
  const body = pageBody("plans"); if (!body) return;
  body.innerHTML = `<div class="plans-view">
    <div class="page-head">
      <div><h1>Savings plans</h1><p>Every deposit is saved into a plan. Each plan has its own goal you can change any time. Your main savings goal stays on Home. Tap a plan to edit it.</p></div>
      <div class="page-actions"><button class="btn alt" id="moveBtn">Move funds</button><button class="btn" id="newPlan">+ Add a plan</button></div>
    </div>
    ${list.length ? `<div class="plans-grid">${list.map(planCard).join("")}</div>` : `<div class="card empty">No plans yet.</div>`}
  </div>`;
}

function planSheet(p){
  const isNew = !p;
  p = p || {name:"", date:"", target:"", notes:""};
  openSheet(`<h3>${isNew ? "New plan" : "Edit plan"}</h3>
    <label>Plan name</label><input id="pn" value="${esc(p.name)}" placeholder="e.g. Japan trip">
    <label>Goal for this plan</label><input id="pt" inputmode="decimal" value="${p.target || ""}" placeholder="Optional. You can change it any time">
    <label>Target date</label><input id="pd" type="date" value="${esc(p.date)}">
    <label>Notes</label><input id="pno" value="${esc(p.notes)}">
    <button class="btn" id="pSave">Save</button>
    ${isNew ? "" : `<button class="btn alt sm" id="pMove">Move funds</button><button class="btn alt sm" id="pClose">${p.closed ? "Reopen this plan" : "Close this plan"}</button><button class="btn alt sm" id="pDel">Remove this plan</button>`}`);
  $("#pSave").onclick = async () => {
    const name = $("#pn").value.trim();
    if (!name) { toast("Give the plan a name"); return; }
    if (PLANS.some(q => q !== p && q.id !== p.id && q.name.toLowerCase() === name.toLowerCase())) { toast("A plan with that name exists"); return; }
    if (!isNew && name !== p.name) for (const t of TX) if (t.cat === p.name) { t.cat = name; await put("tx", t); }
    const rec = {...(isNew ? {} : p), uid:p.uid || uid(), name, target:validAmount($("#pt").value) || 0, date:$("#pd").value, notes:$("#pno").value.trim(), upd:Date.now()};
    await put("plans", rec);
    PLANS = await getAll("plans"); TX = sortTx(await getAll("tx")); closeSheet(); render(); toast("Plan saved");
  };
  if (!isNew) { $("#pMove").onclick = () => moveSheet(p); $("#pClose").onclick = () => p.closed ? closePlan(p, true) : planBal(p.name) > 0.005 ? moveSheet(p, true, true) : closePlan(p); }
  if (!isNew) $("#pDel").onclick = async () => {
    if (TX.some(t => t.cat === p.name)) return toast("This plan has entries, so it can only be renamed");
    if (!confirm("Remove this plan?")) return;
    await del("plans", p.id); PLANS = await getAll("plans"); closeSheet(); render();
  };
}

const planBal = n => net(TX.filter(t => t.cat === n));
function planPrompt(name){
  const p = PLANS.find(x => x.name === name); if (!p) return;
  const bal = planBal(name), used = bal <= 0.005;
  openSheet(`<h3>${used ? esc(name) + " is used up" : esc(name) + " now has " + money(bal)}</h3>
    <div class="muted">What would you like to do with this plan?</div>
    <button class="btn alt" id="ppKeep">Keep the plan as it is</button>
    <button class="btn alt" id="ppEdit">Keep it, change the amount and target date</button>
    <button class="btn alt" id="ppNew">Start another plan</button>
    ${used ? `<button class="btn alt" id="ppClose">Close this plan</button>` : `<button class="btn alt" id="ppMove">Move the leftover to another plan</button>`}`);
  $("#ppKeep").onclick = closeSheet;
  $("#ppNew").onclick = () => planSheet();
  $("#ppEdit").onclick = () => {
    openSheet(`<h3>Update ${esc(name)}</h3><label>New goal amount</label><input id="ppT" inputmode="decimal" value="${p.target || ""}"><label>New target date</label><input id="ppD" type="date" value="${esc(p.date || "")}"><button class="btn" id="ppSave">Save</button>`);
    $("#ppSave").onclick = async () => { Object.assign(p, {target:validAmount($("#ppT").value) || 0, date:$("#ppD").value, upd:Date.now()}); await put("plans", p); closeSheet(); render(); toast("Plan updated"); };
  };
  if (used) $("#ppClose").onclick = () => closePlan(p); else $("#ppMove").onclick = () => moveSheet(p, true);
}
async function closePlan(p, reopen){
  p.closed = !reopen; p.upd = Date.now(); await put("plans", p);
  await logSec(reopen ? "plan_reopened" : "plan_closed", "", p.name);
  closeSheet(); render(); toast(reopen ? "Plan reopened" : "Plan closed");
}
async function recordTransfer(f, to, a, who, note, appr){
  const ts = Date.now(), xid = uid(), why = note || `Moved ${f} to ${to}`;
  await put("tx", {uid:uid(), ts, person:who, type:"Transfer", dir:"out", xid, amount:a, cat:f, note:why, ...(appr && !appr.skipped ? {appr} : {})});
  await put("tx", {uid:uid(), ts, person:who, type:"Transfer", dir:"in", xid, amount:a, cat:to, note:why});
  TX = sortTx(await getAll("tx"));
  await logSec("transfer", who, `${money(a)} from ${f} to ${to}. ${appr && !appr.skipped ? "Approved by " + apprText(appr) : "No password set yet"}`);
}
function moveSheet(from, all, closeAfter){
  const open = PLANS.filter(p => !p.closed);
  const src = (from && !from.closed ? from : null) || open.find(p => planBal(p.name) > 0.005) || open[0];
  if (!src) return toast("No plans yet");
  const bal = planBal(src.name);
  const dests = ex => PLANS.filter(p => !p.closed && p.name !== ex).map(p => `<option>${esc(p.name)}</option>`).join("") + `<option value="__new">＋ New plan…</option>`;
  openSheet(`<h3>Move funds</h3>
    <label>From plan</label><select id="mvFrom">${open.map(p => `<option ${p.name === src.name ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
    <div class="muted" id="mvBal" style="margin-top:6px"></div>
    <label>To plan</label><select id="mvTo">${dests(src.name)}</select>
    <label>Amount</label><input id="mvAmt" inputmode="decimal" value="${all && bal > 0 ? bal : ""}">
    <label>Who is moving it</label><select id="mvWho">${people().map(p => `<option value="${p}">${esc(nameOf(p))}</option>`).join("")}</select>
    <label>Reason (optional)</label><input id="mvNote">
    <label>After moving</label><select id="mvAfter"><option value="keep">Keep the plan</option><option value="close" ${closeAfter ? "selected" : ""}>Close the plan if it is empty</option></select>
    <button class="btn" id="mvGo">Move funds</button>
    <div class="muted" style="margin-top:8px">Your total savings stay the same. The move is written to the logbook and the security log.</div>`);
  const upd = () => { const f = $("#mvFrom").value; $("#mvBal").textContent = f + " has " + money(planBal(f)); };
  $("#mvFrom").onchange = () => { $("#mvTo").innerHTML = dests($("#mvFrom").value); upd(); };
  $("#mvTo").onchange = async e => {
    if (e.target.value !== "__new") return;
    const n = (prompt("Name of the new plan") || "").trim();
    if (n && !PLANS.some(p => p.name.toLowerCase() === n.toLowerCase())) { const q = {uid:uid(), name:n, date:"", target:0, notes:"", upd:Date.now()}; q.id = await put("plans", q); PLANS.push(q); }
    $("#mvTo").innerHTML = dests($("#mvFrom").value);
    const m = PLANS.find(p => p.name.toLowerCase() === n.toLowerCase()); if (m) $("#mvTo").value = m.name;
  };
  upd();
  $("#mvGo").onclick = async () => {
    const f = $("#mvFrom").value, to = $("#mvTo").value, a = validAmount($("#mvAmt").value), who = $("#mvWho").value;
    if (!a) return toast("Enter an amount");
    if (!to || to === "__new" || to === f) return toast("Pick a different plan to move to");
    if (a > planBal(f) + 0.001) return toast("That is more than " + f + " has");
    const appr = await requireAuth([who], "Approve move", `Move <b>${money(a)}</b> from <b>${esc(f)}</b> to <b>${esc(to)}</b>. Your total savings stay the same.`, {setup:false});
    if (!appr) return toast("Cancelled");
    await recordTransfer(f, to, a, who, $("#mvNote").value.trim(), appr);
    const sp = PLANS.find(p => p.name === f);
    if ($("#mvAfter").value === "close" && planBal(f) <= 0.005) { sp.closed = true; sp.upd = Date.now(); await put("plans", sp); await logSec("plan_closed", "", f); }
    closeSheet(); render(); toast(`Moved ${money(a)} to ${to}`);
  };
}
async function undoTransfer(t){
  const pr = t.xid && TX.find(x => x.xid === t.xid && x.id !== t.id);
  if (!pr) return toast("The linked entry was not found");
  const out = t.dir === "out" ? t : pr, inn = t.dir === "out" ? pr : t;
  const appr = await requireAuth([t.person], "Approve undo", `Move <b>${money(out.amount)}</b> back from <b>${esc(inn.cat)}</b> to <b>${esc(out.cat)}</b>.`, {setup:false});
  if (!appr) return toast("Cancelled");
  await recordTransfer(inn.cat, out.cat, out.amount, t.person, `Undo of move #${out.id}`, appr);
  closeSheet(); render(); toast("Move undone");
}

function txSheet(t){
  openSheet(`<h3>${t.type === "Transfer" ? "Move " + t.dir : t.type} · ${money(t.amount)}</h3>
    <div class="kv"><span class="muted">Person</span><b>${esc(nameOf(t.person))}</b></div>
    <div class="kv"><span class="muted">Plan</span><b>${esc(t.cat)}</b></div>
    <div class="kv"><span class="muted">Date</span><b>${fmtDate(t.ts)} ${fmtTime(t.ts)}</b></div>
    <div class="kv"><span class="muted">Note</span><b>${esc(t.note) || "—"}</b></div>
    ${t.appr ? `<div class="kv"><span class="muted">Approved by</span><b>${esc(apprText(t.appr))}</b></div>` : ""}
    <div class="kv"><span class="muted">Entry ID</span><b>#${t.id}</b></div>
    ${t.wid && envOf(t.wid) ? `<button class="btn sm" id="openEnv">${ico("receipt")}Spending lines and receipts</button>` : ""}
    <button class="btn alt sm" id="rev">Add a reversal entry</button>
    <button class="btn danger sm" id="delTx">Delete this entry ${ico("lock")}</button>
    <div class="muted" style="margin-top:8px">A reversal keeps the history and corrects the total. Deleting removes the entry for good and needs both passwords. Both actions are written to the security log.</div>`);
  if ($("#openEnv")) $("#openEnv").onclick = () => envSheet(envOf(t.wid));
  $("#rev").onclick = async () => {
    if (t.type === "Transfer") return undoTransfer(t);
    const type = t.type === "Deposit" ? "Withdrawal" : "Deposit";
    let appr;
    if (type === "Withdrawal") {
      appr = await requireAuth(people(), "Approve reversal", `Reversing this deposit takes <b>${money(t.amount)}</b> out of savings.`, {setup:true});
      if (!appr) return toast("Cancelled");
    }
    const rec = {uid:uid(), ts:Date.now(), person:t.person, type, amount:t.amount, cat:t.cat, note:`Reversal of #${t.id}`};
    if (appr) rec.appr = appr;
    await put("tx", rec);
    TX = sortTx(await getAll("tx"));
    if (appr) await logSec("withdrawal", t.person, `${money(t.amount)} reversal of #${t.id}. Approved by ${apprText(appr)}`);
    closeSheet(); render(); toast("Reversal added");
  };
  $("#delTx").onclick = async () => {
    if (t.wid && envOf(t.wid) && envOf(t.wid).lines.length) return toast("This withdrawal has spending records. Add a reversal instead.");
    const appr = await requireAuth(people(), "Approve delete", `Delete entry <b>#${t.id}</b> (${t.type} ${money(t.amount)}, ${esc(nameOf(t.person))}). This cannot be undone.`, {setup:false});
    if (!appr) return toast("Cancelled");
    if (appr.skipped && !confirm(`Delete entry #${t.id} (${t.type} ${money(t.amount)})? This cannot be undone.`)) return;
    const ids = t.type === "Transfer" && t.xid ? TX.filter(x => x.xid === t.xid).map(x => x.id) : [t.id];
    for (const i of ids) await del("tx", i);
    TX = TX.filter(x => !ids.includes(x.id));
    await logSec("deleted", t.person, `Entry #${t.id}: ${t.type} ${money(t.amount)} (${t.cat}${t.note ? ", " + t.note : ""}) deleted`);
    closeSheet(); render(); toast("Entry deleted");
  };
}

