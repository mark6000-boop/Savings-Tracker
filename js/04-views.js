"use strict";
/* ---------- Views ---------- */
const DECK_IDS = ["home", "log", "add", "plans", "report"];
const PAGE_IDS = [...DECK_IDS, "more"];
const pageEl = v => document.getElementById("page-" + v);
const pageBody = v => { const pg = pageEl(v); return pg && pg.querySelector(".page-body"); };
const pageSkeleton = v => { const pg = pageEl(v); return pg && pg.querySelector(".page-skeleton"); };
const pageReady = {};
let navPillReady = false, navRaf = 0, navPillMetrics = null;
let pageCommitT = 0, pagePreview = "", warmToken = 0, warmIdle = 0, warmRaf = 0, warmT = 0, pagesBooted = false, renderingPage = "";
let deckScrolling = false, deckTouch = false, deckRaf = 0;
const renderPending = new Set();
function measureNavPill(){
  // Cache nav item geometry so scroll previews never force a synchronous layout.
  const nav = $("#nav"); if (!nav) return;
  const m = {};
  nav.querySelectorAll("button[data-v]").forEach(b => {
    m[b.dataset.v] = {w:b.offsetWidth, h:b.offsetHeight, t:b.offsetTop, l:b.offsetLeft};
  });
  navPillMetrics = m;
}
function moveNavPill(instant){
  const nav = $("#nav"), pill = nav && nav.querySelector(".nav-pill"); if (!nav || !pill) return;
  const active = nav.querySelector("button.on");
  if (!active) { pill.classList.add("off"); return; }
  if (!navPillMetrics) measureNavPill();
  const g = navPillMetrics && navPillMetrics[active.dataset.v];
  if (!g) return;
  const noAnim = instant || !navPillReady;
  if (noAnim) pill.classList.add("no-anim");
  pill.classList.remove("off");
  pill.style.width = g.w + "px";
  pill.style.height = g.h + "px";
  pill.style.top = g.t + "px";
  pill.style.transform = `translateX(${g.l}px)`;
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
  if (deckScrolling) return; // Render after the deck settles so heavy pages never stall the snap animation.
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
    if (deckScrolling) { warmT = setTimeout(step, 120); return; }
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
  // Programmatic tab switches jump instantly; native snaps still animate the deck.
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
function queueDeckSettle(delay = 150){
  clearTimeout(pageCommitT);
  pageCommitT = setTimeout(() => { pageCommitT = 0; settlePageFromScroll(); }, delay);
}
function settlePageFromScroll(){
  clearTimeout(pageCommitT); pageCommitT = 0;
  if (deckTouch) { queueDeckSettle(120); return; }
  if (deckRaf) { cancelAnimationFrame(deckRaf); deckRaf = 0; }
  pagePreview = "";
  const v = PAGE_IDS[visiblePageIndex()];
  deckScrolling = false;
  navToSwipePage(v, true);
  updateNavUI(view);
  if (v === view) alignPagesToActive();
}
function processPagesScroll(){
  deckRaf = 0;
  const v = PAGE_IDS[visiblePageIndex()];
  if (v !== view) {
    // Preview the nav highlight while the page is moving; commit the active page once it settles.
    if (pagePreview !== v) { pagePreview = v; updateNavUI(v); }
  } else if (pagePreview) { pagePreview = ""; updateNavUI(view); }
}
function onPagesScroll(){
  deckScrolling = true;
  if (!deckRaf) deckRaf = requestAnimationFrame(processPagesScroll);
  queueDeckSettle(150);
}
function setView(v, opts = {}){
  if (!PAGE_IDS.includes(v)) v = "home";
  pagesBooted = true;
  const prev = view;
  clearTimeout(pageCommitT); pageCommitT = 0; pagePreview = "";
  if (deckRaf) { cancelAnimationFrame(deckRaf); deckRaf = 0; }
  deckScrolling = false;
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
function alignPagesToActive(){
  const c = pagesEl(); if (!c || !DECK_IDS.includes(view)) return;
  const target = pageIndex(view) * c.clientWidth;
  if (Math.abs(c.scrollLeft - target) > 1) jumpDeck(c, target);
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
window.addEventListener("resize", () => { cancelAnimationFrame(navRaf); navRaf = requestAnimationFrame(() => { measureNavPill(); moveNavPill(true); alignPagesToActive(); }); });
if (window.ResizeObserver) { const nav = $("#nav"); if (nav) new ResizeObserver(() => { measureNavPill(); moveNavPill(true); }).observe(nav); }
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureNavPill(); moveNavPill(true); });
window.addEventListener("load", () => { measureNavPill(); moveNavPill(true); });
(function(){
  const c = pagesEl(); if (!c) return;
  c.addEventListener("scroll", onPagesScroll, {passive: true});
  c.addEventListener("scrollend", () => { if (pageCommitT) settlePageFromScroll(); });
  const touchPointer = e => e.pointerType === "touch" || e.pointerType === "pen";
  c.addEventListener("pointerdown", e => { if (touchPointer(e)) deckTouch = true; }, {passive: true});
  const endDeckTouch = e => {
    if (!touchPointer(e) || !deckTouch) return;
    deckTouch = false;
    if (deckScrolling) queueDeckSettle(150);
  };
  c.addEventListener("pointerup", endDeckTouch, {passive: true});
  c.addEventListener("pointercancel", endDeckTouch, {passive: true});
  window.addEventListener("blur", () => { deckTouch = false; });
})();
initPageObserver();
function render(){
  hideSplitTip();
  $("#appTitle").textContent = S.title;
  $("#subtitle").textContent = people().map(nameOf).join(" & ");
  invalidateOtherPages(view);
  renderPage(view);
  if (typeof refreshPlanBreakdown === "function") refreshPlanBreakdown();
  updateBell(); checkGoals().then(checkReceipts); pinSummary(); maybeBackup();
  if (typeof wakePageScrollbar === "function") wakePageScrollbar(true);
  schedulePrewarm();
}

function txItem(t, clickable = true){
  const sign = signed(t) >= 0 ? "+" : "−";
  const env = t.wid ? envOf(t.wid) : null;
  const move = t.type === "Transfer"
    ? `<span class="tag move-tag ${t.dir === "in" ? "move-in" : "move-out"}">${t.dir === "in" ? "Move In" : "Move Out"}</span><span class="move-by">by ${esc(nameOf(t.movedBy || t.person))}</span>`
    : "";
  const lockC = t.type === "Deposit" ? txLockedAmount(t) : 0;
  const lockTag = lockC > 0.004 ? `<span class="tag lock-tag">${ico("lock")}Locked ${money(lockC)}</span>` : "";
  const marks = `${env ? (envState(env) === "ok" ? " " + ico("receipt") : " " + ico("alert", "warn")) : ""}${t.appr ? " " + ico("lock") : ""}`;
  return `<div class="item" ${clickable ? `data-tx="${t.id}"` : ""}>
    <div class="dot" style="background:${colorOf(t.person)}">${avOf(t.person) || esc(nameOf(t.person)[0] || "?").toUpperCase()}</div>
    <div class="mid"><div class="t">${esc(t.note) || esc(t.cat)}${marks}</div>
    <div class="muted">${move}${lockTag}${esc(nameOf(t.person))} · ${esc(t.cat)} · ${fmtDate(t.ts)}</div></div>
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
    return `<div class="plan-row" role="button" tabindex="0" data-plan="${p.id}" aria-haspopup="dialog"><div class="plan-row-top"><span class="plan-row-name">${esc(p.name)}</span><span class="plan-row-val"><b>${money(c)}</b>${g ? " / " + money(g) : ""}</span></div>${g ? splitBar(splitParts(t => t.cat === p.name), Math.min(Math.max(c / g, 0), 1) * 100, p.name + " progress") : ""}</div>`; }).join("");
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

/* ---------- Shared filter chips (Logbook filter bar + Plan Breakdown transactions) ---------- */
const FILTER_TYPES = [
  {key:"Deposit", label:"Deposits", icon:"up", cls:"fchip-ft-dep"},
  {key:"Withdrawal", label:"Withdrawals", icon:"down", cls:"fchip-ft-wd"},
  {key:"Transfer", label:"Moves", icon:"swap", cls:"fchip-ft-move"}
];
const filterSel = v => Array.isArray(v) ? v : (v && v !== "all" ? [v] : []);
function filterPeopleList(){
  return [...new Set([...(S.ids || ["p1", "p2"]), ...TX.map(t => t.person)].filter(Boolean))];
}
function normFilterState(f){
  f.who = filterSel(f.who);
  f.type = filterSel(f.type);
  return f;
}
function toggleFilterValue(f, key, value){
  normFilterState(f);
  const list = f[key], i = list.indexOf(value);
  if (i >= 0) list.splice(i, 1); else list.push(value);
}
function matchWhoType(t, f){
  const who = filterSel(f.who), types = filterSel(f.type);
  return (!who.length || who.includes(t.person)) && (!types.length || types.includes(t.type));
}
function filterStripHtml(f, opts = {}){
  normFilterState(f);
  const plan = opts.includePlan && f.plan && f.plan !== "all" ? f.plan : "";
  const activeCount = f.who.length + f.type.length + (plan ? 1 : 0);
  const scope = opts.scope || "log";
  let chips = "";
  for (const person of filterPeopleList()) {
    const on = f.who.includes(person);
    chips += `<button type="button" class="fchip fchip-person${on ? " on" : ""}" data-fperson="${esc(person)}" aria-pressed="${on ? "true" : "false"}"><span class="fchip-dot" style="background:${colorOf(person)}" aria-hidden="true"></span><span class="fchip-txt">${esc(nameOf(person))}</span>${on ? `<span class="fchip-x" aria-hidden="true">${ico("x")}</span>` : ""}</button>`;
  }
  for (const tp of FILTER_TYPES) {
    const on = f.type.includes(tp.key);
    chips += `<button type="button" class="fchip fchip-type ${tp.cls}${on ? " on" : ""}" data-ftype="${tp.key}" aria-pressed="${on ? "true" : "false"}">${ico(tp.icon, "fchip-ico")}<span class="fchip-txt">${tp.label}</span>${on ? `<span class="fchip-x" aria-hidden="true">${ico("x")}</span>` : ""}</button>`;
  }
  if (plan) chips += `<button type="button" class="fchip fchip-plan on" data-fplan="${esc(plan)}" aria-pressed="true" title="Plan filter">${ico("flag", "fchip-ico")}<span class="fchip-txt">${esc(plan)}</span><span class="fchip-x" aria-hidden="true">${ico("x")}</span></button>`;
  const clear = activeCount >= 2 ? `<button type="button" class="fchip-clear" data-fclear="${esc(scope)}">Clear all</button>` : "";
  return `<div class="fchip-strip" role="group" aria-label="Filter by contributor and type">${chips}${clear}</div>`;
}

function renderLog(focusSel){
  const f = normFilterState(logFilter);
  if (!f.plan) f.plan = "all";
  if (f.amtMin == null) f.amtMin = "";
  if (f.amtMax == null) f.amtMax = "";
  const q = f.q.trim().toLowerCase();
  const parseAmt = v => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) && n >= 0 ? n : null; };
  const minA = parseAmt(f.amtMin), maxA = parseAmt(f.amtMax);
  const mn = minA == null ? 0 : minA, mx = maxA == null ? Infinity : maxA;
  const list = TX.filter(t =>
    matchWhoType(t, f) &&
    (f.plan === "all" || t.cat === f.plan) &&
    (!f.ym || ymKey(t.ts) === f.ym) &&
    t.amount >= mn && t.amount <= mx &&
    (!q || (t.note + " " + t.cat).toLowerCase().includes(q)));
  const ymLabel = k => MONTHS_LONG[+k.slice(5) - 1] + " " + k.slice(0, 4);
  const planNames = [...new Set([...PLANS.map(p => p.name), ...TX.map(t => t.cat)])].filter(Boolean);
  if (f.plan !== "all" && !planNames.includes(f.plan)) planNames.push(f.plan);
  const ymOpts = [...new Set(TX.map(t => ymKey(t.ts)).concat(f.ym ? [f.ym] : []))].sort().reverse();
  const filtersActive = [f.who.length > 0, f.type.length > 0, f.plan !== "all", !!f.ym, !!f.q.trim(), minA != null || maxA != null].some(Boolean);
  const secActive = [f.plan !== "all", !!f.ym, minA != null && minA > 0, maxA != null].filter(Boolean).length;
  let html = `<div class="log-view">
    <div class="page-head"><div><h1>Logbook</h1><p>Every deposit, withdrawal, and move, newest first. Tap an entry for details, a reversal, or to delete it.</p></div></div>
    <div class="card log-filters">
      <div class="log-filters-head">
        <div class="search-wrap"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="q" type="search" placeholder="Search notes or plans" value="${esc(f.q)}" aria-label="Search notes or plans"></div>
        <button type="button" class="log-filter-toggle" id="logFiltersToggle" aria-expanded="${logFiltersOpen ? "true" : "false"}" aria-controls="logFilterPanel">Filters${secActive ? `<span class="log-filter-badge" aria-label="${secActive} active secondary filter${secActive === 1 ? "" : "s"}">${secActive}</span>` : ""}${ico("chev", "log-filter-chev")}</button>
      </div>
      <div class="log-chip-row">${filterStripHtml(f, {includePlan:true, scope:"log"})}</div>
      <div class="log-filter-drawer" id="logFilterPanel" ${logFiltersOpen ? "" : "hidden"}>
        <div class="log-filter-grid">
          <div class="form-field log-filter-plan"><label for="logPlan">Plan</label><span class="select-wrap"><select id="logPlan"><option value="all" ${f.plan === "all" ? "selected" : ""}>All plans</option>${planNames.map(n => `<option value="${esc(n)}" ${f.plan === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>${ico("chev", "select-chev")}</span></div>
          <div class="form-field log-filter-month"><label for="logYm">Month</label><span class="select-wrap"><select id="logYm"><option value="" ${!f.ym ? "selected" : ""}>Any month</option>${ymOpts.map(k => `<option value="${k}" ${f.ym === k ? "selected" : ""}>${ymLabel(k)}</option>`).join("")}</select>${ico("chev", "select-chev")}</span></div>
          <div class="form-field log-filter-min"><label for="logMin">Min amount</label><input id="logMin" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(f.amtMin)}"></div>
          <div class="form-field log-filter-max"><label for="logMax">Max amount</label><input id="logMax" inputmode="decimal" autocomplete="off" placeholder="Any" value="${esc(f.amtMax)}"></div>
        </div>
        ${f.ym ? `<div class="log-filter-ym"><button type="button" class="fchip on" data-clearym="1">${ico("target", "fchip-ico")}<span class="fchip-txt">${ymLabel(f.ym)}</span><span class="fchip-x" aria-hidden="true">${ico("x")}</span></button></div>` : ""}
      </div>
    </div>
    <div class="log-summary"><span><b>${list.length}</b> entr${list.length === 1 ? "y" : "ies"}</span><span>Net <b class="${net(list) < 0 ? "wd" : "dep"}">${money(net(list))}</b></span></div>`;
  if (!list.length) {
    html += (!TX.length || !filtersActive)
      ? `<div class="card empty log-empty"><b>No entries yet</b><span>Deposits, withdrawals, and moves will show up here.</span></div>`
      : `<div class="card empty log-empty"><b>No matches for active filters</b><span>Try removing a filter or widening your search.</span><button type="button" class="btn alt sm" data-lreset="1">Reset filters</button></div>`;
  }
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
  if (focusSel) {
    const el = logBody.querySelector(focusSel);
    if (el && el.focus) { try { el.focus({preventScroll:true}); } catch (_) { el.focus(); } }
  }
}

function addState(){ return renderAdd.st || (renderAdd.st = {who:"both", type:"Deposit", cat:"General", lockMode:"none", lockAmt:""}); }
function renderAdd(){
  const st = addState();
  if (!st.lockMode) st.lockMode = "none";
  if (st.lockAmt == null) st.lockAmt = "";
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
        <div class="lock-info" id="withdrawLockInfo" hidden></div>
        <div class="form-field" id="depLockField">
          <label style="margin-top:0">Protect this deposit</label>
          <div class="seg lock-seg" id="segLock" role="group" aria-label="Deposit protection">
            <button type="button" data-k="none" class="${st.lockMode === "none" ? "on" : ""}">Unlocked</button>
            <button type="button" data-k="full" class="${st.lockMode === "full" ? "on" : ""}">Lock full</button>
            <button type="button" data-k="part" class="${st.lockMode === "part" ? "on" : ""}">Lock part</button>
          </div>
          <div class="amtwrap lock-amt-wrap" id="lockAmtWrap" style="display:none;margin-top:8px">
            <div class="amt"><span class="amt-prefix" aria-hidden="true">${esc(S.currency)}</span><input class="amount" id="lockAmt" inputmode="decimal" placeholder="0.00" autocomplete="off" value="${esc(st.lockAmt)}" aria-label="Amount to lock"></div>
          </div>
          <div class="field-hint" id="lockHint">Locked money stays in this plan and can’t be withdrawn or moved until you unlock it.</div>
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
    const nPeople = people().length;
    const depTotal = st.who === "both" && S.bothMode === "full" ? r2(amount * nPeople) : amount;
    const lockRaw = st.lockMode === "full" ? depTotal : st.lockMode === "part" ? (validAmount($("#lockAmt").value) || 0) : 0;
    const lockC = st.lockMode === "part" && lockRaw > depTotal + 0.001 && depTotal > 0 ? centsOf(depTotal) : Math.min(centsOf(lockRaw), centsOf(depTotal));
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
    const lockField = $("#depLockField");
    if (lockField) lockField.style.display = w ? "none" : "";
    if ($("#segLock")) $("#segLock").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === st.lockMode));
    if ($("#lockAmtWrap")) $("#lockAmtWrap").style.display = st.lockMode === "part" ? "" : "none";
    const info = planLockInfo(st.cat);
    if ($("#lockHint")) {
      let lh = "Locked money stays in this plan and can’t be withdrawn or moved until you unlock it.";
      if (st.lockMode === "full") lh = depTotal ? `Locks the full deposit: ${money(depTotal)}.` : "Locks the full deposit you enter above.";
      else if (st.lockMode === "part") {
        const raw = validAmount($("#lockAmt").value);
        if (!raw) lh = "Enter how much of this deposit to lock.";
        else if (depTotal > 0 && raw > depTotal + 0.001) lh = `That is more than the deposit total (${money(depTotal)}).`;
        else if (depTotal > 0) lh = `Locks ${money(Math.min(raw, depTotal))} of ${money(depTotal)}.`;
        else lh = "Enter the deposit amount above too.";
      }
      if (!w && amount > 0) {
        const newLockedC = Math.max(centsOf(info.planFloor), centsOf(info.lockedDeposits) + lockC);
        const newAvailC = Math.max(0, centsOf(info.balance) + centsOf(depTotal) - newLockedC);
        lh += ` After saving: Locked ${money(fromCents(newLockedC))} · Available to withdraw ${money(fromCents(newAvailC))}.`;
      }
      $("#lockHint").textContent = lh;
    }
    const wli = $("#withdrawLockInfo");
    if (wli) {
      if (w) {
        const totalLeaving = st.who === "both" && S.bothMode === "full" && amount ? r2(amount * nPeople) : amount;
        const bits = [];
        if (info.lockedDeposits > 0.004) bits.push(`locked deposits ${money(info.lockedDeposits)}${info.lockedDepositCount ? ` (${info.lockedDepositCount})` : ""}`);
        if (info.planFloor > 0.004) bits.push(`plan minimum ${money(info.planFloor)}`);
        const detail = bits.length ? `${bits.join(" · ")}${bits.length > 1 ? " · the larger amount applies" : ""}` : "No locked deposits or plan minimum.";
        wli.innerHTML = `<div class="lock-info-row"><span class="lock-info-ico">${ico("lock")}</span><span>Locked: <b>${money(info.lockedAmount)}</b></span></div>
          <div class="lock-info-row"><span>Available to withdraw: <b class="dep">${money(info.availableToWithdraw)}</b></span></div>
          <div class="lock-info-sub">${esc(detail)}</div>${amount > 0 && totalLeaving > info.availableToWithdraw + 0.001 ? `<div class="lock-warn">This withdrawal is ${money(r2(totalLeaving - info.availableToWithdraw))} over the available amount. Max you can withdraw: ${money(info.availableToWithdraw)}.</div>` : ""}`;
        wli.hidden = false;
      } else { wli.hidden = true; wli.innerHTML = ""; }
    }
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
  $("#segLock").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    st.lockMode = b.dataset.k; sync();
  });
  $("#lockAmt").addEventListener("input", e => { st.lockAmt = e.target.value; sync(); });
  $("#cat").addEventListener("change", async e => {
    if (e.target.value === "__new") {
      const n = (prompt("Name of the new plan") || "").trim();
      if (n && !PLANS.some(p => p.name.toLowerCase() === n.toLowerCase())) { const p = {uid:uid(), name:n, date:"", target:0, notes:"", minLock:0, upd:Date.now()}; p.id = await put("plans", p); PLANS.push(p); st.cat = n; }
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
    $("#amt").value = ""; $("#note").value = ""; st.lockAmt = ""; $("#lockAmt").value = ""; $("#amt").focus(); sync();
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
        const nP = Math.max(1, people().length);
        const total = st.who === "both" && S.bothMode === "full" ? r2(amount * nP) : amount;
        const lock = planLockInfo(cat);
        if (total > lock.availableToWithdraw + 0.001) {
          saveSetState("idle");
          const max = lock.availableToWithdraw;
          const maxPer = st.who === "both" && S.bothMode === "full" ? fromCents(Math.floor(centsOf(max) / nP)) : max;
          const lockedBit = lock.lockedAmount > 0.004
            ? `${esc(cat)} has <b>${money(lock.lockedAmount)}</b> locked (locked deposits and/or plan minimum).`
            : `${esc(cat)} has ${money(lock.balance)} saved.`;
          openSheet(`<h3>Withdrawal blocked by lock</h3>
            <div class="muted">${lockedBit} Available to withdraw: <b>${money(max)}</b>.</div>
            <div class="lock-warn">This withdrawal would take ${money(total)}, which is more than is available. Max you can withdraw: <b>${money(max)}</b>.</div>
            <div class="muted">Reduce the amount, unlock a deposit from its Logbook entry, or lower the plan minimum in Edit Plan.</div>
            ${maxPer > 0 ? `<button class="btn" id="wdUseMax">Use max ${money(maxPer)}${st.who === "both" && S.bothMode === "full" && nP > 1 ? " each" : ""}</button>` : ""}
            <button class="btn alt sm" id="wdBlockClose">Close</button>`);
          if ($("#wdUseMax")) $("#wdUseMax").onclick = () => { closeSheet(); const a = $("#amt"); if (a) { a.value = maxPer.toFixed(2); a.focus(); sync(); } };
          $("#wdBlockClose").onclick = closeSheet;
          return;
        }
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
      const nP = Math.max(1, people().length);
      const depTotal = st.who === "both" && S.bothMode === "full" ? r2(amount * nP) : amount;
      let lockAmount = 0;
      if (st.lockMode === "full") lockAmount = depTotal;
      else if (st.lockMode === "part") {
        const raw = validAmount($("#lockAmt").value);
        if (!raw) { saveSetState("idle"); toast("Enter how much of this deposit to lock"); $("#lockAmt").focus(); return; }
        if (raw > depTotal + 0.001) { saveSetState("idle"); toast(`Lock amount can't be more than the deposit (${money(depTotal)})`); $("#lockAmt").focus(); return; }
        lockAmount = raw;
      }
      const t0 = performance.now();
      const tot = await addTx({who:st.who, type:"Deposit", amount, cat, note, lockAmount}), ids = addTx.last;
      st.lockMode = "none"; st.lockAmt = "";
      await new Promise(res => setTimeout(res, Math.max(0, 300 - (performance.now() - t0))));
      navigator.vibrate && navigator.vibrate(20);
      burst("🪙"); toast("Saved to " + cat);
      const undoWho = st.who;
      undoBar(`Saved ${money(tot)} to ${cat}`, async () => {
        const locked = ids.reduce((s, i) => s + txLockedAmount(TX.find(t => t.id === i)), 0);
        for (const i of ids) await del("tx", i);
        TX = sortTx(await getAll("tx"));
        await logSec("undo", "", `Deposit of ${money(tot)} to ${cat} undone seconds after saving`);
        if (locked > 0.004) await logSec("deposit_unlock", undoWho === "both" ? "" : undoWho, `${money(locked)} unlocked because the deposit was undone`);
        render(); toast("Undone");
      });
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
  return `<div class="card plan${p.closed ? " closed" : ""}" role="button" tabindex="0" aria-haspopup="dialog" data-plan="${p.id}">
    <div class="head"><span class="name">${esc(p.name)}</span><span class="entries">${p.closed ? "Closed · " : ""}${TX.filter(t => t.cat === p.name).length} entries</span></div>
    <div class="amount">${money(cur)}${tgt ? ` <span class="muted">/ ${money(tgt)}</span>` : ""}</div>
    ${tgt ? `${splitBar(splitParts(t => t.cat === p.name), pct * 100, p.name + " progress")}<div class="plan-next">${cur >= tgt ? "Plan goal reached" : money(tgt - cur) + " to go"}</div>${paceText(p) ? `<div class="plan-pace">${esc(paceText(p))}</div>` : ""}` : `<div class="plan-next">No goal for this plan yet</div>`}
    <div class="plan-meta">${p.date ? "Target " + fmtDate(p.date + "T00:00:00") + " · " + due : "No target date"}${p.notes ? "<br>" + esc(p.notes) : ""}</div>
  </div>`;
}
/* ---------- Plan breakdown: centered modal on desktop, bottom sheet on mobile/tablet ---------- */
const BD_TABS = [
  {id:"tx", label:"Transactions"},
  {id:"summary", label:"Summary"},
  {id:"coach", label:"Coach"}
];
const planBdFind = () => BD ? PLANS.find(x => x.id === BD.id) : null;
function planBdCoach(p, cur, tgt){
  const info = paceInfo(p), left = info ? info.left : Math.max(0, tgt - cur);
  if (tgt > 0 && cur >= tgt) {
    const over = r2(cur - tgt);
    return {
      pace: "Goal reached",
      nudge: over > 0.005
        ? `${money(cur)} saved — ${money(over)} above your ${money(tgt)} goal. Raise the target or move the extra to another plan.`
        : `${money(cur)} saved — you hit your ${money(tgt)} goal. Start another plan or raise this one in Edit Plan.`,
      tip: "Keep the habit going: a small regular deposit keeps your savings growing."
    };
  }
  if (!tgt) return {
    pace: "No goal set for this plan yet",
    nudge: `${money(cur)} saved so far. Add a goal amount and target date in Edit Plan to track progress.`,
    tip: "A clear target makes it easier to save regularly — try setting one this week."
  };
  if (info && info.missed) return {
    pace: paceText(p) || `Missed by ${money(left)}`,
    nudge: `The target date has passed with ${money(left)} left to save. Move the date or keep adding what you can.`,
    tip: `Every deposit still counts — add what you can toward the ${money(left)} gap.`
  };
  if (info && info.need != null) {
    const behind = !!info.behind, gap = Math.max(0, r2((info.need || 0) - (info.rate || 0)));
    return {
      pace: paceText(p) || `Save ${money(info.need)}/week to finish on time`,
      nudge: behind
        ? `${money(left)} to go — about ${money(gap)}/week short of the pace.`
        : `${money(left)} to go — you're on track${p.date ? " for " + fmtDate(p.date + "T00:00:00") : ""}.`,
      tip: behind
        ? (gap > 0 ? `Trim one small spend this week and add ${money(gap)} to catch up.` : "Keep deposits coming this week to stay on pace.")
        : (info.rate > 0 ? `You're averaging ${money(info.rate)}/week — keep it steady to finish on time.` : `Set aside ${money(info.need)}/week to stay on track.`)
    };
  }
  return {
    pace: `${money(left)} to go`,
    nudge: `You've saved ${Math.max(0, Math.round(cur / tgt * 100))}% of ${money(tgt)}. Set a target date in Edit Plan to see a weekly pace.`,
    tip: "Pick a target date and Plan Coach will show how much to set aside each week."
  };
}
function planBdSplit(p){
  const sp = splitParts(t => t.cat === p.name);
  const posVals = sp.map(([, v]) => Math.max(0, r2(v) || 0));
  const posSum = r2(posVals.reduce((s, v) => s + v, 0));
  const shares = posVals.map(() => 0);
  if (posSum > 0) {
    const raw = posVals.map(v => v / posSum * 100);
    const fl = raw.map(x => Math.floor(x));
    let rem = 100 - fl.reduce((s, x) => s + x, 0);
    raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rem > 0) { fl[i]++; rem--; } });
    fl.forEach((x, i) => { shares[i] = x; });
  }
  return {sp, shares, posSum};
}
function planBdHtml(p){
  const all = TX.filter(t => t.cat === p.name).slice().sort((a, b) => b.ts - a.ts || b.id - a.id);
  const cur = net(all), tgt = Number(p.target) || 0;
  const dep = sumBy(all, "Deposit"), wd = sumBy(all, "Withdrawal");
  const tin = r2(all.filter(t => t.type === "Transfer" && t.dir === "in").reduce((s, t) => s + t.amount, 0));
  const tout = r2(all.filter(t => t.type === "Transfer" && t.dir === "out").reduce((s, t) => s + t.amount, 0));
  const reached = tgt > 0 && cur >= tgt;
  const rawPct = tgt > 0 ? cur / tgt * 100 : 0;
  const pctLabel = tgt > 0 ? (reached ? Math.max(100, Math.round(rawPct)) : Math.min(99, Math.max(0, Math.round(rawPct)))) : 0;
  const fillPct = Math.max(0, Math.min(100, rawPct));
  let dateLine = "";
  if (p.date) {
    const days = Math.ceil((new Date(p.date + "T23:59:59") - Date.now()) / 864e5);
    if (Number.isFinite(days)) {
      let rel = days > 0 ? `${days} day${days === 1 ? "" : "s"} left` : days === 0 ? "Due today" : `${-days} day${-days === 1 ? "" : "s"} overdue`;
      if (reached) rel = "Goal reached";
      dateLine = `<span class="bd-goal-date">${ico("target")}<span>Target date ${esc(fmtDate(p.date + "T00:00:00"))} · ${esc(rel)}</span></span>`;
    }
  }
  const lockInfo = planLockInfo(p);
  const lockBits = [];
  if (lockInfo.lockedDeposits > 0.004) lockBits.push(`${lockInfo.lockedDepositCount} locked deposit${lockInfo.lockedDepositCount === 1 ? "" : "s"} (${money(lockInfo.lockedDeposits)})`);
  if (lockInfo.planFloor > 0.004) lockBits.push(`plan minimum (${money(lockInfo.planFloor)})`);
  const lockDetail = lockBits.length
    ? `${lockBits.join(" · ")}${lockBits.length > 1 ? ". The larger amount applies." : "."}`
    : "No locked deposits and no plan minimum.";
  const lockHtml = `<div class="bd-lockline">
    <span class="bd-lock-item"><span class="bd-lock-ico">${ico("lock")}</span><span>Locked: <b>${money(lockInfo.lockedAmount)}</b></span></span>
    <span class="bd-lock-item avail"><span>Available to withdraw: <b>${money(lockInfo.availableToWithdraw)}</b></span></span>
  </div>`;
  const goalHtml = tgt > 0 ? `
    <div class="bd-goal-top">
      <div><span class="bd-label">Balance</span><div class="bd-saved">${money(cur)}</div></div>
      <div class="bd-goal-right"><span class="bd-pct">${pctLabel}%</span><span class="bd-of">of ${money(tgt)}</span></div>
    </div>
    <div class="bar bd-bar" role="progressbar" aria-label="${esc(p.name)} goal progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, pctLabel)}"><i style="width:${fillPct.toFixed(2)}%"></i></div>
    <div class="bd-goal-foot">
      <span class="bd-goal-left">${reached ? `<b class="reached">${ico("check")}Goal reached${cur - tgt > 0.005 ? " · " + money(cur - tgt) + " over" : ""}</b>` : `<b>${money(tgt - cur)} to go</b>`}</span>
      ${dateLine}
    </div>` : `
    <div class="bd-goal-top">
      <div><span class="bd-label">Balance</span><div class="bd-saved">${money(cur)}</div></div>
      <div class="bd-goal-right"><span class="bd-of">No goal set</span></div>
    </div>
    ${dateLine ? `<div class="bd-goal-foot"><span class="bd-goal-left"></span>${dateLine}</div>` : ""}`;

  const {sp, shares, posSum} = planBdSplit(p);
  const splitHtml = `<div class="bd-split-head"><h3>Split contribution</h3><span class="bd-split-hint">${posSum > 0 ? "Share of saved balance" : "Nothing saved yet"}</span></div>
    <div class="bd-split-grid">${sp.map(([person, v], idx) => {
      const val = r2(v) || 0;
      return `<div class="bd-person" style="--pc:${colorOf(person)}">
        <div class="bd-person-name"><i class="pdot" aria-hidden="true"></i>${avOf(person) ? `<span class="av" aria-hidden="true">${esc(avOf(person))}</span>` : ""}<span>${esc(nameOf(person))}</span></div>
        <div class="bd-person-val${val < 0 ? " wd" : ""}">${money(val)}</div>
        <div class="bd-person-share">${shares[idx]}% of plan${val < 0 ? " · net withdrawn" : ""}</div>
      </div>`;
    }).join("")}</div>
    <div class="bd-split-bar">${splitBar(sp, 100, p.name + " contribution split", "bd-sbar")}</div>`;

  const actionBtns = !p.closed
    ? `<button type="button" class="btn bd-add" data-bd-act="add">+ Add Deposit</button><button type="button" class="btn alt" data-bd-act="edit">Edit Plan</button><button type="button" class="btn alt" data-bd-act="move">Move Funds</button>`
    : `<button type="button" class="btn" data-bd-act="edit">Edit Plan</button>`;

  const activeTab = BD && BD_TABS.some(x => x.id === BD.tab) ? BD.tab : "tx";
  const f = normFilterState(BD || {who:[], type:[]});
  const knownPeople = filterPeopleList();
  f.who = f.who.filter(id => knownPeople.includes(id));
  const rows = all.filter(t => matchWhoType(t, f));
  const filtered = f.who.length > 0 || f.type.length > 0;
  const countTxt = filtered ? `${rows.length} of ${all.length} entr${all.length === 1 ? "y" : "ies"}` : `${all.length} entr${all.length === 1 ? "y" : "ies"}`;
  let txHtml;
  if (!all.length) {
    txHtml = `<div class="bd-empty"><b>No entries yet</b><span>Deposits, withdrawals, and moves for ${esc(p.name)} will show here.</span>${!p.closed ? `<button type="button" class="btn" data-bd-act="add">+ Add Deposit</button>` : ""}</div>`;
  } else if (!rows.length) {
    txHtml = `<div class="bd-empty"><b>No matches for active filters</b><span>Try removing a contributor or type filter.</span><button type="button" class="btn alt" data-bd-reset="1">Reset filters</button></div>`;
  } else {
    txHtml = `<div class="list bd-tx-list">${rows.map(t => txItem(t)).join("")}</div>`;
  }
  const txPanel = `<section class="bd-panel" id="bd-panel-tx" role="tabpanel" aria-labelledby="bd-tab-tx" ${activeTab === "tx" ? "" : "hidden"}>
    <div class="bd-tx-summary"><span><b>${esc(countTxt)}</b></span><span>Net <b class="${net(rows) < 0 ? "wd" : "dep"}">${money(net(rows))}</b></span></div>
    ${filterStripHtml(f, {includePlan:false, scope:"bd"})}
    ${txHtml}
  </section>`;

  const statsHtml = `<div class="bd-stats" role="group" aria-label="Plan summary">
    <div class="bd-stat"><span class="bd-stat-label">Total Deposits</span><b class="dep">${money(dep)}</b>${tin > 0.005 ? `<small>incl. ${money(tin)} moved in</small>` : ""}</div>
    <div class="bd-stat"><span class="bd-stat-label">Total Withdrawals</span><b class="${wd > 0 ? "wd" : ""}">${money(wd)}</b>${tout > 0.005 ? `<small>incl. ${money(tout)} moved out</small>` : ""}</div>
    <div class="bd-stat"><span class="bd-stat-label">Net Saved</span><b class="${cur < 0 ? "wd" : ""}">${money(cur)}</b><small>current balance</small></div>
    <div class="bd-stat"><span class="bd-stat-label">Entry Count</span><b>${all.length}</b><small>all entries</small></div>
  </div>`;
  const splitNotes = sp.map(([person, v], idx) => {
    const val = r2(v) || 0;
    return `<li><span class="bd-note-person"><i class="pdot" style="background:${colorOf(person)}" aria-hidden="true"></i>${avOf(person) ? `<span class="av" aria-hidden="true">${esc(avOf(person))}</span>` : ""}<span>${esc(nameOf(person))}</span></span><span class="bd-note-val${val < 0 ? " wd" : ""}"><b>${money(val)}</b><small>${shares[idx]}% of plan</small></span></li>`;
  }).join("");
  const splitBrief = posSum > 0
    ? `${sp.map(([person], i) => `<b>${esc(nameOf(person))}</b> ${shares[i]}%`).join(" · ")} — shares are based on positive net contributions.`
    : "Nothing saved yet — contributions will appear once deposits are added.";
  const summaryPanel = `<section class="bd-panel" id="bd-panel-summary" role="tabpanel" aria-labelledby="bd-tab-summary" ${activeTab === "summary" ? "" : "hidden"}>
    ${statsHtml}
    <section class="bd-card bd-lock-card" aria-label="Withdrawal lock">
      <div class="bd-sec-head">${ico("lock")}<h3>Withdrawal lock</h3></div>
      <div class="kv"><span class="muted">Locked</span><b>${money(lockInfo.lockedAmount)}</b></div>
      <div class="kv"><span class="muted">Available to withdraw</span><b class="dep">${money(lockInfo.availableToWithdraw)}</b></div>
      <p class="bd-split-note">${esc(lockDetail)} Lock or unlock a deposit from its entry, or set a plan minimum in Edit Plan.</p>
    </section>
    <section class="bd-card bd-split-notes" aria-label="Split notes">
      <div class="bd-sec-head">${ico("users")}<h3>Split notes</h3></div>
      <ul class="bd-notes-list">${splitNotes}</ul>
      <p class="bd-split-note">${splitBrief}</p>
      ${p.notes ? `<p class="bd-plan-note">${esc(p.notes)}</p>` : ""}
    </section>
  </section>`;

  const coach = planBdCoach(p, cur, tgt);
  const coachPanel = `<section class="bd-panel" id="bd-panel-coach" role="tabpanel" aria-labelledby="bd-tab-coach" ${activeTab === "coach" ? "" : "hidden"}>
    <div class="bd-card bd-coach" aria-label="Plan Coach">
      <div class="bd-sec-head">${ico("sparkles")}<h3>Plan Coach</h3></div>
      <p class="bd-coach-pace">${esc(coach.pace)}</p>
      <div class="bd-coach-row"><span class="bd-coach-tag">Goal nudge</span><span>${esc(coach.nudge)}</span></div>
      <div class="bd-coach-row"><span class="bd-coach-tag">Saving tip</span><span>${esc(coach.tip)}</span></div>
    </div>
  </section>`;

  const tabsHtml = BD_TABS.map(x => {
    const on = x.id === activeTab;
    return `<button type="button" class="bd-tab${on ? " on" : ""}" id="bd-tab-${x.id}" role="tab" aria-selected="${on ? "true" : "false"}" aria-controls="bd-panel-${x.id}" tabindex="${on ? "0" : "-1"}" data-bd-tab="${x.id}">${x.label}</button>`;
  }).join("");

  return `<div class="bd-handle" aria-hidden="true"></div>
  <header class="bd-head">
    <div class="bd-head-main">
      <span class="bd-mark" aria-hidden="true">${ico("flag")}</span>
      <div class="bd-title-wrap">
        <span class="bd-kicker">Plan breakdown${p.closed ? " · Closed" : ""}</span>
        <h2 id="bdTitle">${esc(p.name)}</h2>
      </div>
    </div>
    <button type="button" class="bd-close" id="bdClose" aria-label="Close plan breakdown">${ico("x")}</button>
  </header>
  <div class="bd-top">
    <section class="bd-overview" aria-label="${esc(p.name)} balance and goal">${goalHtml}${lockHtml}</section>
    <section class="bd-split" aria-label="Split contribution">${splitHtml}</section>
    <div class="bd-actions${p.closed ? " single" : ""}" role="group" aria-label="Quick actions">${actionBtns}</div>
  </div>
  <div class="bd-tabs" role="tablist" aria-label="Plan breakdown sections">${tabsHtml}</div>
  <div class="bd-body" id="bdBody">${txPanel}${summaryPanel}${coachPanel}</div>`;
}
function planBdPaint(p, focusSel, opts = {}){
  const sh = $("#sheet"); if (!sh || !sh.classList.contains("plan-bd")) return;
  const prevBody = sh.querySelector("#bdBody"), sy = prevBody ? prevBody.scrollTop : 0;
  const ae = sh.contains(document.activeElement) ? document.activeElement : null;
  const aeId = ae && ae.id ? ae.id : "";
  sh.innerHTML = planBdHtml(p);
  a11y(sh);
  const body = sh.querySelector("#bdBody"); if (body) body.scrollTop = opts.resetScroll ? 0 : sy;
  const target = focusSel ? sh.querySelector(focusSel) : (aeId ? sh.querySelector("#" + aeId) : null);
  if (target && target.focus) { try { target.focus({preventScroll:true}); } catch (_) { target.focus(); } }
}
function planBdTab(tab){
  if (!BD || !BD_TABS.some(x => x.id === tab)) return;
  BD.tab = tab;
  const p = planBdFind(); if (p) planBdPaint(p, `#bd-tab-${tab}`, {resetScroll:true});
}
function planBdAdd(p){
  const st = addState();
  st.type = "Deposit";
  st.cat = p.name;
  if (st.who !== "both" && !people().includes(st.who)) st.who = people().length >= 2 ? "both" : people()[0];
  closeSheet();
  setView("add");
  const a = $("#amt"); if (a) a.focus({preventScroll:true});
}
function bindPlanBd(){
  const sh = $("#sheet"); if (!sh) return;
  sh.onclick = e => {
    const t = e.target; if (!t || !t.closest) return;
    if (t.closest("#bdClose")) { e.stopPropagation(); closeSheet(); return; }
    const tabBtn = t.closest("[data-bd-tab]");
    if (tabBtn && BD) { e.stopPropagation(); planBdTab(tabBtn.dataset.bdTab); return; }
    const fp = t.closest(".fchip-strip [data-fperson]");
    if (fp && BD) {
      e.stopPropagation();
      const v = fp.dataset.fperson; toggleFilterValue(BD, "who", v);
      const p = planBdFind(); if (p) planBdPaint(p, `[data-fperson="${v}"]`);
      return;
    }
    const ft = t.closest(".fchip-strip [data-ftype]");
    if (ft && BD) {
      e.stopPropagation();
      const v = ft.dataset.ftype; toggleFilterValue(BD, "type", v);
      const p = planBdFind(); if (p) planBdPaint(p, `[data-ftype="${v}"]`);
      return;
    }
    if (t.closest('.fchip-strip [data-fclear="bd"]') && BD) {
      e.stopPropagation();
      BD.who = []; BD.type = [];
      const p = planBdFind(); if (p) planBdPaint(p, "#bd-panel-tx .fchip");
      return;
    }
    if (t.closest("[data-bd-reset]") && BD) {
      e.stopPropagation();
      BD.who = []; BD.type = [];
      const p = planBdFind(); if (p) planBdPaint(p, "#bd-panel-tx .fchip");
      return;
    }
    const act = t.closest("[data-bd-act]");
    if (act && BD) {
      e.stopPropagation();
      const p = planBdFind(); if (!p) return;
      const a = act.dataset.bdAct;
      if (a === "add") return planBdAdd(p);
      if (a === "edit") return planSheet(p);
      if (a === "move") return moveSheet(p);
    }
  };
  sh.onkeydown = e => {
    if (!BD) return;
    const tabBtn = e.target && e.target.closest && e.target.closest("[data-bd-tab]");
    if (!tabBtn) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const ids = BD_TABS.map(x => x.id);
    const i = ids.indexOf(tabBtn.dataset.bdTab);
    const next = e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length;
    if (next !== i) planBdTab(ids[next]);
  };
}
function openPlanBreakdown(id){
  const p = PLANS.find(x => x.id === id);
  if (!p) return toast("Plan not found");
  const trigger = document.activeElement;
  BD = {id:p.id, tab:"tx", who:[], type:[]};
  openSheet(planBdHtml(p), () => {
    BD = null;
    if (trigger && trigger.isConnected && trigger !== document.body && trigger.focus) {
      try { trigger.focus({preventScroll:true}); } catch (_) { trigger.focus(); }
    }
  }, {cls:"plan-bd", keepBd:true, label:`${p.name} plan breakdown`});
  bindPlanBd();
}
function refreshPlanBreakdown(){
  if (!BD) return;
  const bg = $("#sheetBg"), sh = $("#sheet");
  if (!bg || !sh || !bg.classList.contains("show") || !sh.classList.contains("plan-bd")) return;
  const p = planBdFind();
  if (!p) { closeSheet(); return; }
  planBdPaint(p);
}
function renderPlans(){
  const list = [...PLANS.filter(p => !p.closed), ...PLANS.filter(p => p.closed)];
  const body = pageBody("plans"); if (!body) return;
  body.innerHTML = `<div class="plans-view">
    <div class="page-head">
      <div><h1>Savings plans</h1><p>Every deposit is saved into a plan. Each plan has its own goal you can change any time. Your main savings goal stays on Home. Tap a plan to see its breakdown, edit it, or move funds.</p></div>
      <div class="page-actions"><button class="btn alt" id="moveBtn">Move funds</button><button class="btn" id="newPlan">+ Add a plan</button></div>
    </div>
    ${list.length ? `<div class="plans-grid">${list.map(planCard).join("")}</div>` : `<div class="card empty">No plans yet.</div>`}
  </div>`;
}

function planSheet(p){
  const isNew = !p;
  p = p || {name:"", date:"", target:"", notes:"", minLock:0};
  const floorNow = planFloorOf(p);
  let cleanupMenu = null;
  const menuHtml = isNew ? "" : `<div class="plan-edit-menu-wrap">
      <button type="button" class="sheet-icon-btn plan-edit-more" id="pMore" aria-label="More plan actions" title="More plan actions" aria-haspopup="menu" aria-expanded="false" aria-controls="pActionsMenu"><span class="plan-edit-more-glyph" aria-hidden="true">⋮</span></button>
      <div class="plan-edit-menu" id="pActionsMenu" role="menu" aria-labelledby="pMore" hidden>
        <button type="button" class="plan-edit-item" id="pMove" role="menuitem" tabindex="-1">${ico("swap")}<span>Move funds</span></button>
        <div class="plan-edit-divider" role="separator"></div>
        <button type="button" class="plan-edit-item" id="pClose" role="menuitem" tabindex="-1">${ico("archive")}<span>${p.closed ? "Reopen this plan" : "Close this plan"}</span></button>
        <button type="button" class="plan-edit-item danger" id="pDel" role="menuitem" tabindex="-1">${ico("trash")}<span>Remove this plan</span></button>
      </div>
    </div>`;
  openSheet(`<div class="plan-edit-head">
      <h3>${isNew ? "New plan" : "Edit plan"}</h3>
      <div class="plan-edit-head-actions">${menuHtml}<button type="button" class="sheet-icon-btn plan-edit-close" id="pEditClose" aria-label="Close">${ico("x")}</button></div>
    </div>
    <label>Plan name</label><input id="pn" value="${esc(p.name)}" placeholder="e.g. Japan trip">
    <label>Goal for this plan</label><input id="pt" inputmode="decimal" value="${p.target || ""}" placeholder="Optional. You can change it any time">
    <label>Target date</label><input id="pd" type="date" value="${esc(p.date)}">
    <label>Withdrawal floor (optional)</label><input id="pmin" inputmode="decimal" value="${floorNow ? floorNow.toFixed(2) : ""}" placeholder="0 — keep nothing locked">
    <div class="field-hint">A minimum balance to keep locked in this plan. Withdrawals and outbound moves can't take the plan below this floor. Leave empty for no floor. Changes are written to the security log.</div>
    <label>Notes</label><input id="pno" value="${esc(p.notes)}">
    <button type="button" class="btn" id="pSave">Save</button>`, () => { if (cleanupMenu) { cleanupMenu(); cleanupMenu = null; } });
  $("#pEditClose").onclick = closeSheet;
  $("#pSave").onclick = async () => {
    const name = $("#pn").value.trim();
    if (!name) { toast("Give the plan a name"); return; }
    if (PLANS.some(q => q !== p && q.id !== p.id && q.name.toLowerCase() === name.toLowerCase())) { toast("A plan with that name exists"); return; }
    if (!isNew && name !== p.name) for (const t of TX) if (t.cat === p.name) { t.cat = name; await put("tx", t); }
    const nextFloor = Math.max(0, validAmount($("#pmin").value) || 0);
    const rec = {...(isNew ? {} : p), uid:p.uid || uid(), name, target:validAmount($("#pt").value) || 0, date:$("#pd").value, notes:$("#pno").value.trim(), minLock:nextFloor, upd:Date.now()};
    await put("plans", rec);
    if (nextFloor !== floorNow) await logSec("plan_floor", "", `${name}: withdrawal floor ${floorNow > 0 ? "changed from " + money(floorNow) : "set"} to ${money(nextFloor)}`);
    PLANS = await getAll("plans"); TX = sortTx(await getAll("tx")); closeSheet(); render(); toast("Plan saved");
  };
  if (!isNew) {
    cleanupMenu = bindPlanActionsMenu();
    $("#pMove").onclick = () => moveSheet(p);
    $("#pClose").onclick = () => p.closed ? closePlan(p, true) : planBal(p.name) > 0.005 ? moveSheet(p, true, true) : closePlan(p);
    $("#pDel").onclick = async () => {
      if (TX.some(t => t.cat === p.name)) return toast("This plan has entries, so it can only be renamed");
      if (!confirm("Remove this plan?")) return;
      await del("plans", p.id); PLANS = await getAll("plans"); closeSheet(); render();
    };
  }
}
function bindPlanActionsMenu(){
  const trigger = $("#pMore"), menu = $("#pActionsMenu"), sheet = $("#sheet");
  if (!trigger || !menu || !sheet) return () => {};
  const items = () => [...menu.querySelectorAll('[role="menuitem"]:not([disabled])')];
  let open = false, docBound = false;
  const focusItem = which => {
    const list = items(); if (!list.length) return;
    const el = which === "last" ? list[list.length - 1] : which === "first" || !which ? list[0] : which;
    if (el) { try { el.focus({preventScroll:true}); } catch (_) { el.focus(); } }
  };
  const onDocPointer = e => {
    if (!open) return;
    if (trigger.contains(e.target) || menu.contains(e.target)) return;
    closeMenu(false);
  };
  const onDocKey = e => {
    if (!open || e.key !== "Escape") return;
    e.preventDefault(); e.stopImmediatePropagation();
    closeMenu(true);
  };
  const bindDoc = () => {
    if (docBound) return;
    docBound = true;
    document.addEventListener("pointerdown", onDocPointer, true);
    document.addEventListener("keydown", onDocKey, true);
  };
  const unbindDoc = () => {
    if (!docBound) return;
    docBound = false;
    document.removeEventListener("pointerdown", onDocPointer, true);
    document.removeEventListener("keydown", onDocKey, true);
  };
  function closeMenu(restoreFocus){
    if (!open) return;
    open = false;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.classList.remove("open");
    unbindDoc();
    if (restoreFocus && trigger.isConnected) {
      try { trigger.focus({preventScroll:true}); } catch (_) { trigger.focus(); }
    }
  }
  function openMenu(which){
    if (open) return;
    open = true;
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    trigger.classList.add("open");
    bindDoc();
    focusItem(which || "first");
  }
  trigger.addEventListener("click", e => {
    e.preventDefault(); e.stopPropagation();
    if (open) closeMenu(false); else openMenu("first");
  });
  trigger.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); e.stopPropagation();
      if (open) focusItem(e.key === "ArrowDown" ? "first" : "last");
      else openMenu(e.key === "ArrowDown" ? "first" : "last");
    } else if (e.key === "Escape" && open) {
      e.preventDefault(); e.stopPropagation(); closeMenu(true);
    }
  });
  menu.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); return; }
    const list = items(); if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); list[(i + 1 + list.length) % list.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === "Home") { e.preventDefault(); e.stopPropagation(); list[0].focus(); }
    else if (e.key === "End") { e.preventDefault(); e.stopPropagation(); list[list.length - 1].focus(); }
    else if (e.key === "Tab") {
      e.preventDefault(); e.stopPropagation();
      const tabbables = [...sheet.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')]
        .filter(el => !menu.contains(el) && !el.hidden && el.getClientRects().length);
      const ti = tabbables.indexOf(trigger);
      const next = tabbables[(ti + (e.shiftKey ? -1 : 1) + tabbables.length) % tabbables.length] || trigger;
      closeMenu(false);
      try { next.focus({preventScroll:true}); } catch (_) { next.focus(); }
    }
  });
  menu.addEventListener("click", e => {
    const item = e.target.closest('[role="menuitem"]');
    if (!item) return;
    closeMenu(false);
    requestAnimationFrame(() => {
      if (open || !trigger.isConnected || !$("#sheetBg").classList.contains("show")) return;
      const ae = document.activeElement;
      if (!ae || ae === document.body || menu.contains(ae)) {
        try { trigger.focus({preventScroll:true}); } catch (_) { trigger.focus(); }
      }
    });
  }, true);
  return () => closeMenu(false);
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
async function recordTransferShares(f, to, shares, who, note, appr){
  const list = [];
  for (const [person, a] of shares) { const amt = r2(a); if (amt > 0.004) list.push([person, amt]); }
  if (!list.length) return 0;
  const ts = Date.now(), xid = uid(), why = note || `Moved ${f} to ${to}`;
  const total = r2(list.reduce((s, x) => s + x[1], 0));
  const ap = appr && !appr.skipped ? appr : null;
  for (const [person, amt] of list) {
    await put("tx", {uid:uid(), ts, person, type:"Transfer", dir:"out", xid, amount:amt, cat:f, note:why, movedBy:who, ...(ap ? {appr:ap} : {})});
    await put("tx", {uid:uid(), ts, person, type:"Transfer", dir:"in", xid, amount:amt, cat:to, note:why, movedBy:who});
  }
  TX = sortTx(await getAll("tx"));
  const splitNote = list.length > 1 ? ` Split by contribution: ${list.map(([p, a]) => `${nameOf(p)} ${money(a)}`).join(", ")}.` : "";
  await logSec("transfer", who, `${money(total)} from ${f} to ${to}.${splitNote} ${ap ? "Approved by " + apprText(ap) : "No password set yet"}`);
  return total;
}
async function recordTransfer(f, to, a, who, note, appr){
  const mv = moveShares(f, a);
  return recordTransferShares(f, to, mv.shares, who, note, appr);
}
function moveSheet(from, all, closeAfter){
  const open = PLANS.filter(p => !p.closed);
  const src = (from && !from.closed ? from : null) || open.find(p => planBal(p.name) > 0.005) || open[0];
  if (!src) return toast("No plans yet");
  const bal = planBal(src.name), lock0 = planLockInfo(src.name);
  const prefill = all && bal > 0 ? (lock0.lockedAmount > 0.004 ? Math.min(bal, lock0.availableToWithdraw) : bal) : "";
  const dests = ex => PLANS.filter(p => !p.closed && p.name !== ex).map(p => `<option>${esc(p.name)}</option>`).join("") + `<option value="__new">＋ New plan…</option>`;
  openSheet(`<h3>Move funds</h3>
    <label>From plan</label><select id="mvFrom">${open.map(p => `<option ${p.name === src.name ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
    <div class="muted" id="mvBal" style="margin-top:6px"></div>
    <div class="lock-info" id="mvLockInfo" style="display:none"></div>
    <label>To plan</label><select id="mvTo">${dests(src.name)}</select>
    <label>Amount</label><input id="mvAmt" inputmode="decimal" value="${prefill !== "" ? prefill : ""}">
    <label>Who is moving it</label><select id="mvWho">${people().map(p => `<option value="${p}">${esc(nameOf(p))}</option>`).join("")}</select>
    <div class="field-hint">This only records who made the move. The amount is split across people by their share of the source plan (equal split if it has no contributor history yet).</div>
    <div class="field-hint" id="mvSplit"></div>
    <label>Reason (optional)</label><input id="mvNote">
    <label>After moving</label><select id="mvAfter"><option value="keep">Keep the plan</option><option value="close" ${closeAfter ? "selected" : ""}>Close the plan if it is empty</option></select>
    <button class="btn" id="mvGo">Move funds</button>
    <div class="muted" style="margin-top:8px">Your total savings stay the same. The move is written to the logbook and the security log.</div>`);
  const upd = () => {
    const f = $("#mvFrom").value, a = validAmount($("#mvAmt").value);
    const balF = planBal(f), li = planLockInfo(f);
    $("#mvBal").textContent = `${f} has ${money(balF)} · Locked ${money(li.lockedAmount)} · Available to move ${money(li.availableToWithdraw)}`;
    const liEl = $("#mvLockInfo");
    if (liEl) {
      const over = !!a && a > li.availableToWithdraw + 0.001;
      if (li.lockedAmount > 0.004 || over) {
        let h = li.lockedAmount > 0.004 ? `<div class="lock-info-row"><span class="lock-info-ico">${ico("lock")}</span><span>Locked: <b>${money(li.lockedAmount)}</b> · Available to move: <b class="dep">${money(li.availableToWithdraw)}</b></span></div>` : "";
        if (over) h += `<div class="lock-warn">Max you can move: ${money(li.availableToWithdraw)}. Unlock a deposit or lower the plan minimum first.</div>`;
        liEl.innerHTML = h; liEl.style.display = "";
      } else { liEl.innerHTML = ""; liEl.style.display = "none"; }
    }
    const sp = $("#mvSplit");
    if (sp) {
      if (!a) sp.textContent = "";
      else {
        const mv = moveShares(f, a);
        sp.textContent = (mv.source === "equal"
          ? `No contribution history in ${f}, so this splits equally: `
          : `Split by contribution in ${f}: `) + mv.shares.map(([p, x]) => `${nameOf(p)} ${money(x)}`).join(" · ");
      }
    }
  };
  $("#mvFrom").onchange = () => { $("#mvTo").innerHTML = dests($("#mvFrom").value); upd(); };
  $("#mvAmt").addEventListener("input", upd);
  $("#mvTo").onchange = async e => {
    if (e.target.value !== "__new") return;
    const n = (prompt("Name of the new plan") || "").trim();
    if (n && !PLANS.some(p => p.name.toLowerCase() === n.toLowerCase())) { const q = {uid:uid(), name:n, date:"", target:0, notes:"", minLock:0, upd:Date.now()}; q.id = await put("plans", q); PLANS.push(q); }
    $("#mvTo").innerHTML = dests($("#mvFrom").value);
    const m = PLANS.find(p => p.name.toLowerCase() === n.toLowerCase()); if (m) $("#mvTo").value = m.name;
  };
  upd();
  $("#mvGo").onclick = async () => {
    const f = $("#mvFrom").value, to = $("#mvTo").value, a = validAmount($("#mvAmt").value), who = $("#mvWho").value;
    if (!a) return toast("Enter an amount");
    if (!to || to === "__new" || to === f) return toast("Pick a different plan to move to");
    const lock = planLockInfo(f);
    if (a > planBal(f) + 0.001) return toast("That is more than " + f + " has");
    if (a > lock.availableToWithdraw + 0.001) return toast(`Max you can move from ${f}: ${money(lock.availableToWithdraw)}${lock.lockedAmount > 0.004 ? ` (${money(lock.lockedAmount)} locked)` : ""}. Unlock a deposit or lower the plan minimum first.`);
    const appr = await requireAuth([who], "Approve move", `Move <b>${money(a)}</b> from <b>${esc(f)}</b> to <b>${esc(to)}</b>. Your total savings stay the same.`, {setup:false});
    if (!appr) return toast("Cancelled");
    await recordTransfer(f, to, a, who, $("#mvNote").value.trim(), appr);
    const sp = PLANS.find(p => p.name === f);
    if ($("#mvAfter").value === "close" && planBal(f) <= 0.005) { sp.closed = true; sp.upd = Date.now(); await put("plans", sp); await logSec("plan_closed", "", f); }
    closeSheet(); render(); toast(`Moved ${money(a)} to ${to}`);
  };
}
async function undoTransfer(t){
  const grp = t.xid ? TX.filter(x => x.xid === t.xid && x.type === "Transfer") : [t];
  const outs = grp.filter(x => x.dir === "out"), ins = grp.filter(x => x.dir === "in");
  if (!outs.length || !ins.length) return toast("The linked entry was not found");
  const src = outs[0].cat, dest = ins[0].cat;
  const total = r2(outs.reduce((s, x) => s + x.amount, 0));
  const who = t.movedBy || outs[0].movedBy || t.person;
  const dLock = planLockInfo(dest);
  if (total > dLock.availableToWithdraw + 0.001) return toast(`Can't undo: ${dest} has only ${money(dLock.availableToWithdraw)} available to move (${money(dLock.lockedAmount)} locked). Unlock a deposit or lower the plan minimum first.`);
  const appr = await requireAuth([who], "Approve undo", `Move <b>${money(total)}</b> back from <b>${esc(dest)}</b> to <b>${esc(src)}</b>.`, {setup:false});
  if (!appr) return toast("Cancelled");
  await recordTransferShares(dest, src, outs.map(x => [x.person, x.amount]), who, `Undo of move #${Math.min(...grp.map(x => x.id))}`, appr);
  closeSheet(); render(); toast("Move undone");
}

function txSheet(t){
  const isDep = t.type === "Deposit", lockC = isDep ? txLockedAmount(t) : 0;
  openSheet(`<h3>${t.type === "Transfer" ? "Move " + t.dir : t.type} · ${money(t.amount)}</h3>
    <div class="kv"><span class="muted">${t.type === "Transfer" ? "Share owner" : "Person"}</span><b>${esc(nameOf(t.person))}</b></div>
    ${t.type === "Transfer" ? `<div class="kv"><span class="muted">Moved by</span><b>${esc(nameOf(t.movedBy || t.person))}</b></div>` : ""}
    <div class="kv"><span class="muted">Plan</span><b>${esc(t.cat)}</b></div>
    <div class="kv"><span class="muted">Date</span><b>${fmtDate(t.ts)} ${fmtTime(t.ts)}</b></div>
    <div class="kv"><span class="muted">Note</span><b>${esc(t.note) || "—"}</b></div>
    ${t.appr ? `<div class="kv"><span class="muted">Approved by</span><b>${esc(apprText(t.appr))}</b></div>` : ""}
    ${isDep ? `<div class="kv"><span class="muted">Locked</span><b>${lockC > 0.004 ? money(lockC) : "Not locked"}</b></div>
      <div class="form-field tx-lock-field">
        <label style="margin-top:0">${lockC > 0.004 ? "Change deposit lock" : "Protect this deposit"}</label>
        <input id="txLockAmt" inputmode="decimal" autocomplete="off" placeholder="Amount to lock (up to ${money(t.amount)})" value="${lockC > 0.004 ? fromCents(centsOf(lockC)).toFixed(2) : ""}" aria-label="Deposit lock amount">
        <div class="chips tx-lock-chips">
          <button type="button" class="chip" id="txLockFull">Lock full ${money(t.amount)}</button>
          <button type="button" class="chip on" id="txLockSave">${lockC > 0.004 ? "Update lock" : "Lock deposit"}</button>
          ${lockC > 0.004 ? `<button type="button" class="chip" id="txUnlock">Unlock</button>` : ""}
        </div>
        <div class="field-hint">Locked money stays in the plan and can’t be withdrawn or moved until unlocked. Changes are written to the security log.</div>
      </div>` : ""}
    <div class="kv"><span class="muted">Entry ID</span><b>#${t.id}</b></div>
    ${t.wid && envOf(t.wid) ? `<button class="btn sm" id="openEnv">${ico("receipt")}Spending lines and receipts</button>` : ""}
    <button class="btn alt sm" id="rev">Add a reversal entry</button>
    <button class="btn danger sm" id="delTx">Delete this entry ${ico("lock")}</button>
    <div class="muted" style="margin-top:8px">A reversal keeps the history and corrects the total. Deleting removes the entry for good and needs both passwords. Both actions are written to the security log.</div>`);
  if ($("#openEnv")) $("#openEnv").onclick = () => envSheet(envOf(t.wid));
  if (isDep) {
    const setLock = async amt => {
      const changed = await updateDepositLock(t, amt);
      closeSheet(); render(); txSheet(TX.find(x => x.id === t.id));
      toast(changed ? (amt > 0 ? `Deposit locked (${money(amt)})` : "Deposit unlocked") : "Lock unchanged");
    };
    $("#txLockFull").onclick = () => setLock(t.amount);
    $("#txLockSave").onclick = () => {
      const raw = validAmount($("#txLockAmt").value);
      if (!raw) return toast("Enter an amount to lock, or use Unlock");
      if (raw > t.amount + 0.001) return toast(`Can't lock more than the deposit (${money(t.amount)})`);
      return setLock(raw);
    };
    if ($("#txUnlock")) $("#txUnlock").onclick = () => setLock(0);
  }
  $("#rev").onclick = async () => {
    if (t.type === "Transfer") return undoTransfer(t);
    const type = t.type === "Deposit" ? "Withdrawal" : "Deposit";
    let appr;
    if (type === "Withdrawal") {
      if (txLockedAmount(t) > 0.004) return toast("Unlock this deposit before adding a reversal entry");
      const lk = planLockInfo(t.cat);
      if (t.amount > lk.availableToWithdraw + 0.001) return toast(`Blocked by lock: max available to withdraw from ${t.cat} is ${money(lk.availableToWithdraw)}. Unlock a deposit or lower the plan minimum first.`);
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
    if (txLockedAmount(t) > 0.004) await logSec("deposit_unlock", t.person, `Deposit #${t.id} deleted; its ${money(txLockedAmount(t))} lock was removed`);
    closeSheet(); render(); toast("Entry deleted");
  };
}

