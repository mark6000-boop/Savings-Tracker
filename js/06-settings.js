"use strict";
/* ---------- Settings ---------- */
async function fillBakList(){
  const el = $("#bakList"); if (!el) return;
  const L = (await getAll("bak")).sort((a, b) => b.ts - a.ts);
  el.innerHTML = L.length ? L.map(x => `<div class="bak-item"><b>${fmtDate(x.ts)} ${fmtTime(x.ts)}</b><div class="muted">${esc(x.kind)} · ${x.n} entries · ${Math.max(1, Math.round(x.bytes / 1024))} KB</div>
    <div class="chips" style="margin:6px 0 0"><button class="chip" data-bkr="${x.id}">Restore</button><button class="chip" data-bkd="${x.id}">Download</button><button class="chip" data-bkx="${x.id}" aria-label="Delete">✕</button></div></div>`).join("") : `<div class="muted">No backups yet.</div>`;
}
function renderMore(){
  const wasReady = !!pageReady.more;
  const side = $(".set-side"), mainEl = $(".set-main"), jump = SET.jump, keepSide = SET.keepSide;
  const morePg = pageEl("more");
  const sy = side ? side.scrollTop : 0, my = mainEl ? mainEl.scrollTop : 0, wy = morePg ? morePg.scrollTop : 0;
  SET.jump = false; SET.keepSide = false;
  renderMore0(); fillBakList(); a11y(pageEl("more"));
  pageRendered("more");
  if (wasReady && renderingPage !== "more") {
    if (typeof invalidateOtherPages === "function") invalidateOtherPages("more");
  }
  const ns = $(".set-side"), nm = $(".set-main");
  if (SET.focus) {
    const root = $(".settings-view"); let el = root && root.querySelector(SET.focus);
    if (!el || !el.offsetParent) el = root && (root.querySelector(".set-detail-bar .set-back") || root.querySelector("#set-tab-overview"));
    SET.focus = ""; if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); } }
  }
  if (jump) { if (nm) nm.scrollTop = 0; if (ns) ns.scrollTop = keepSide ? sy : 0; if (morePg) morePg.scrollTop = 0; }
  else {
    if (ns) ns.scrollTop = sy;
    if (nm) nm.scrollTop = my;
    if (morePg && Math.abs(morePg.scrollTop - wy) > 1) morePg.scrollTop = wy;
  }
}
function setHit(q, hay){ const s = String(hay || "").toLowerCase(); return String(q || "").trim().toLowerCase().split(/\s+/).every(w => s.includes(w)); }
function filterSettings(){
  const root = $(".settings-view"); if (!root) return;
  const q = String(SET.q || "").trim();
  root.querySelectorAll(".set-nav[data-set-go]").forEach(b => { b.hidden = !!q && !setHit(q, (b.dataset.search || "") + " " + b.textContent); });
  root.querySelectorAll(".set-group").forEach(g => { const any = [...g.querySelectorAll(".set-nav")].some(b => !b.hidden); g.classList.toggle("hit-off", !any); });
  root.querySelectorAll(".set-quick,.set-row").forEach(el => { el.classList.toggle("hit-off", !!q && !setHit(q, (el.dataset.search || "") + " " + el.textContent)); });
  const hasVis = sel => [...root.querySelectorAll(sel)].some(el => !el.hidden && !el.classList.contains("hit-off"));
  const quickOn = hasVis(".set-quick"), rowsOn = hasVis(".set-row"), navOn = hasVis(".set-nav[data-set-go]");
  root.querySelectorAll(".set-quick-grid").forEach(el => el.classList.toggle("hit-off", !!q && !quickOn));
  root.querySelectorAll(".set-more-card").forEach(el => el.classList.toggle("hit-off", !!q && !rowsOn));
  root.querySelectorAll('.set-section-title[data-for="quick"]').forEach(el => el.classList.toggle("hit-off", !!q && !quickOn));
  root.querySelectorAll('.set-section-title[data-for="rows"]').forEach(el => el.classList.toggle("hit-off", !!q && !rowsOn));
  root.querySelectorAll(".set-panel").forEach(p => { const hit = !q || setHit(q, (p.dataset.search || "") + " " + p.textContent); p.classList.toggle("hit-off", !!q && SET.tab === "overview" && !hit); });
  root.querySelectorAll(".set-suggest-btn").forEach(b => { b.classList.toggle("hit-off", !!q && !setHit(q, (b.dataset.search || "") + " " + b.textContent)); });
  root.querySelectorAll(".set-suggest").forEach(s => { const any = [...s.querySelectorAll(".set-suggest-btn")].some(b => !b.classList.contains("hit-off")); s.classList.toggle("hit-off", !!q && !any); });
  const anyHit = navOn || quickOn || rowsOn;
  root.querySelectorAll(".set-overview .set-empty").forEach(el => { el.hidden = !q || anyHit; });
  root.querySelectorAll(".set-menu-empty").forEach(el => { el.hidden = !q || navOn; });
}
function renderMore0(){
  if (!SET.tab) SET.tab = "overview";
  const secPerson = p => {
    const a = AUTH[p] || {}, has = !!a.pin;
    return `<div class="person-sec">
      <div class="person-sec-info"><b style="color:${colorOf(p)}">${esc(nameOf(p))}</b><div class="muted">${has ? "Password set" + (a.ans ? " · cognitive password set" : "") : "No password yet"}</div></div>
      <div class="chips">${has
        ? `<button class="chip" data-sec="pin:${p}">Change password</button><button class="chip" data-sec="rec:${p}">Change cognitive password</button>`
        : `<button class="chip on" data-sec="full:${p}">Set up</button>`}</div></div>`;
  };
  const cg = (label, chips) => `<div class="setting-group"><div class="field-label">${label}</div><div class="chips">${chips}</div></div>`;
  const secMap = Object.fromEntries(SET_SECS.map(s => [s.id, s]));
  const searchOf = s => esc(`${s.label} ${s.sub} ${s.kw}`);
  const suggestOf = id => {
    const items = (SET_NEXT[id] || []).map(it => {
      if (it.go) {
        const s = secMap[it.go];
        return `<button type="button" class="set-suggest-btn" data-set-go="${it.go}" data-search="${esc(`${it.label} ${s.label} ${s.kw}`)}"><span class="set-suggest-ico">${ico(s.icon)}</span><span class="set-suggest-txt">${esc(it.label)}</span>${ico("chev")}</button>`;
      }
      const m = SET_ACT_META[it.act] || {icon:"chev"};
      const kw = it.act === "seclog" ? "security log password log" : it.act === "health" ? "data health check privacy" : "person colors make it yours";
      return `<button type="button" class="set-suggest-btn" data-set-act="${it.act}" data-search="${esc(`${it.label} ${kw}`)}"><span class="set-suggest-ico">${ico(m.icon)}</span><span class="set-suggest-txt">${esc(it.label)}</span>${ico("chev")}</button>`;
    }).join("");
    return `<div class="set-suggest"><div class="set-suggest-title">${ico("sparkles")}<span>Suggested next</span></div><div class="set-suggest-list">${items}</div></div>`;
  };
  const panel = (id, inner, extra = "") => `<section class="card set-panel${extra ? " " + extra : ""}${SET.tab === id ? " on" : ""}" id="set-panel-${id}" data-panel="${id}" role="tabpanel" aria-labelledby="set-tab-${id}" data-search="${searchOf(secMap[id])}">${inner}${suggestOf(id)}</section>`;
  const panels = {
    security: panel("security", `<h2>Security: passwords</h2>
      <p class="settings-lead">To withdraw, each present person types 2 random characters of their own password (a new pair every time). With 3 or more people, at least 70% (rounded) must be present. Anyone absent is approved with their cognitive password, and must change it afterwards. Deleting entries, restoring backups and erasing data need everyone's full password. With one person, your password alone approves.</p>
      <div class="people-sec" style="margin-top:8px">${people().map(secPerson).join("")}</div>
      <button class="btn alt sm" id="secLog">View password and security log</button>`, "set-panel-security"),
    general: panel("general", `<h2>General</h2>
      <div class="form-field"><label style="margin-top:0">App title</label><input id="sTitle" value="${esc(S.title)}"></div>
      <div class="form-field"><span class="field-label">People (${people().length} active)</span>
        <div class="people-settings">${(S.ids || ["p1", "p2"]).map(p => `<div class="person-setting"><input data-nm="${p}" value="${esc(nameOf(p))}" class="${S.off && S.off[p] ? "off" : ""}" aria-label="${esc(nameOf(p))} name"><button type="button" class="chip ${S.off && S.off[p] ? "" : "on"}" data-pact="${p}">${S.off && S.off[p] ? "Inactive" : "Active"}</button></div>`).join("")}</div>
        <button class="btn alt sm" id="addPerson">+ Add a person</button>
        <div class="form-hint">Inactive people keep their history but are left out of withdrawals. Use Save settings after renaming.</div>
      </div>
      <div class="form-grid two">
        <div class="form-field"><label>Main savings goal <span class="opt">(leave empty for none)</span></label><input id="sGoal" inputmode="decimal" value="${S.goal || ""}"></div>
        <div class="form-field"><label>Currency symbol</label><input id="sCur" value="${esc(S.currency)}" maxlength="4"></div>
      </div>
      <div class="form-grid one">
        <div class="form-field"><label>When “Both” is chosen</label><select id="sBoth"><option value="full" ${S.bothMode==="full"?"selected":""}>Full amount for each person (as in your sheet)</option><option value="split" ${S.bothMode==="split"?"selected":""}>Split the amount evenly</option></select></div>
      </div>
      <button class="btn" id="sSave">Save settings</button>`, "set-panel-general"),
    privacy: panel("privacy", `<h2>Privacy and protection</h2>
      <p class="settings-lead">Your data stays on this device. Nothing leaves it unless you export or share a file.</p>
      <div class="kv"><span class="muted">Encrypt backup and sync files</span><button class="chip ${S.encFiles ? "on" : ""}" id="encTog">${S.encFiles ? "On" : "Off"}</button></div>
      <div class="kv"><span class="muted">Hide the app in recent apps</span><button class="chip ${S.cover === false ? "" : "on"}" id="coverTog">${S.cover === false ? "Off" : "On"}</button></div>
      <div class="form-field"><span class="field-label">Lock the app after being away</span><div class="chips">${[["0", "Never"], ["1", "1 min"], ["5", "5 min"], ["15", "15 min"]].map(([k, l]) => `<button class="chip ${String(S.lockMin || 0) === k ? "on" : ""}" data-cu="lockMin:${k}">${l}</button>`).join("")}</div></div>
      <div class="form-field"><label>Delete receipt photos older than (days)</label><input id="purgeDays" inputmode="numeric" value="365"><button class="btn alt sm" id="purge">Delete old receipt photos</button></div>
      <button class="btn alt sm" id="privInfo">Privacy notice and data inventory</button>
      <button class="btn sm" id="health">Run data health check</button>
      <div class="settings-note">${S.healthLast ? `Last check ${fmtDate(S.healthLast.ts)}: ${S.healthLast.ok} passed, ${S.healthLast.warn} to review, ${S.healthLast.fail} failed. ` : ""}Version ${APP_VERSION}</div>`, "set-panel-privacy"),
    personalize: panel("personalize", `<h2>Make it yours</h2>
      <div class="chip-groups">
        ${cg("Color theme", PALS.map(p => `<button class="chip ${(S.pal || "teal") === p[0] ? "on" : ""}" data-cu="pal:${p[0]}">${p[2]} ${p[1]}</button>`).join(""))}
        ${cg("Mascot on the home screen", MASC.map(m => `<button class="chip ${(S.mascot || "🐷") === m ? "on" : ""}" data-cu="mascot:${m}">${m}</button>`).join(""))}
        ${people().map(p => cg(`${esc(nameOf(p))}'s avatar`, AVS.map(a => `<button class="chip ${(S.av && S.av[p] || "") === a ? "on" : ""}" data-cu="av${p}:${a}">${a || "Aa"}</button>`).join(""))).join("")}
        ${cg("Corners", [["soft", "Soft"], ["round", "Round"], ["sharp", "Sharp"]].map(([k, l]) => `<button class="chip ${(S.rad || "soft") === k ? "on" : ""}" data-cu="rad:${k}">${l}</button>`).join(""))}
        ${cg("Font", [["system", "Default"], ["rounded", "Rounded"], ["classic", "Classic"], ["playful", "Playful"]].map(([k, l]) => `<button class="chip ${(S.font || "system") === k ? "on" : ""}" data-cu="font:${k}">${l}</button>`).join(""))}
        ${cg("Animations", [["full", "Full"], ["calm", "Calm"], ["off", "Off"]].map(([k, l]) => `<button class="chip ${(S.anim || "full") === k ? "on" : ""}" data-cu="anim:${k}">${l}</button>`).join(""))}
        <div class="setting-group"><div class="field-label">Person colors</div><div class="color-row">${people().map(p => `<input data-pcol="${p}" type="color" value="${(S.pc && S.pc[p]) || defHex(p)}" aria-label="${esc(nameOf(p))} color">`).join("")}</div><button class="btn alt sm" data-cu="pcreset:1">Reset person colors</button></div>
      </div>`, "set-panel-personalize"),
    backups: panel("backups", `<h2>Automatic backups</h2>
      <p class="settings-lead">The app saves a backup on this phone about every 10 days (around 3 a month), keeps the latest 6, and keeps a safety backup before every restore or erase. Clearing the browser's site data deletes these too, so save a copy outside the app when it reminds you. Snapshots hold your entries, plans, receipts info and logs. Receipt photos are in the full copy.</p>
      <div class="kv"><span class="muted">Automatic backups</span><button class="chip ${S.autoBak === false ? "" : "on"}" id="bakTog">${S.autoBak === false ? "Off" : "On"}</button></div>
      <div class="kv"><span class="muted">Last automatic backup</span><b>${S.bakLast ? fmtDate(S.bakLast) : "None yet"}</b></div>
      <div class="kv"><span class="muted">Last copy saved outside the app</span><b>${S.copyLast ? fmtDate(S.copyLast) : "Never"}</b></div>
      <button class="btn sm" id="bakNow">Back up now</button><button class="btn alt sm" id="bakCopy">Save a copy outside the app</button>
      <div id="bakList" class="bak-list muted">Loading backups…</div>`, "set-panel-backups"),
    categories: panel("categories", `<h2>Spending categories</h2>
      <p class="settings-lead">Choose which spending needs a receipt. Fares and similar spending can be set to no receipt needed.</p>
      ${S.spend.map((x, i) => `<div class="kv"><span>${esc(x.n)}</span><span class="row-actions"><button class="chip ${x.r ? "on" : ""}" data-scr="${i}">${x.r ? "Receipt needed" : "No receipt"}</button><button class="chip" data-scd="${i}" aria-label="Remove ${esc(x.n)}">✕</button></span></div>`).join("")}
      <div class="inline-add"><input id="scName" placeholder="New category" aria-label="New category"><button class="btn" id="scAdd">Add</button></div>
      <div class="form-field"><label>Days allowed to attach a receipt</label><input id="rcDays" inputmode="numeric" value="${S.rcDays || 3}"></div>`, "set-panel-categories"),
    alerts: panel("alerts", `<h2>Alerts and notifications</h2>
      <p class="settings-lead">Goal milestones (25, 50, 75, 90%), reached goals, missed dates and at-risk plans always appear under the Alerts bell. Phone notifications are sent when you use the app; it cannot check goals while it is fully closed.</p>
      <div class="kv"><span class="muted">Phone notifications</span><b>${!("Notification" in window) ? "Not supported" : Notification.permission === "granted" ? "On" : Notification.permission === "denied" ? "Blocked in browser" : "Not allowed yet"}</b></div>
      <button class="btn sm" id="notifAllow">Allow phone notifications</button>
      <button class="btn alt sm" id="pinTog">Pinned summary notification: ${S.pin ? "On" : "Off"}</button>`, "set-panel-alerts"),
    share: panel("share", `<h2>Share with your partner (CSV)</h2>
      <p class="settings-lead">Export a sync file and send it to your partner. She taps Import on her phone to get your entries, plans and plan goals. Importing is safe to repeat: entries already on the phone are skipped. Do it in both directions to stay on the same page.</p>
      <button class="btn sm" id="exSync">Export sync file (CSV)</button>
      <button class="btn alt sm" id="imCsv">Import from CSV</button>`, "set-panel-share"),
    data: panel("data", `<h2>Your data</h2>
      <p class="settings-lead">Everything is stored on this phone, in this browser. Back it up now and then. Passwords are not included in backups, so after a restore on a new phone you set them again.</p>
      <button class="btn alt sm" id="exJson">Download backup (JSON)</button>
      <button class="btn alt sm" id="imJson">Restore from backup ${ico("lock")}</button>`, "set-panel-data"),
    danger: panel("danger", `<h2>Danger zone</h2>
      <p class="settings-lead">Do not reset unless you really have to. This permanently erases the whole logbook on this device and needs both passwords.</p>
      <button class="btn danger sm" id="reset">Erase all data ${ico("lock")}</button>`, "danger-card set-panel-danger")
  };
  const quickIds = ["security", "privacy", "personalize"];
  const quickMeta = {
    security: {icon:"shield", title:"Security & passwords", desc:"Change passwords and review the security log."},
    privacy: {icon:"eye", title:"Privacy & protection", desc:"Encryption, app lock, photo clean-up and health check."},
    personalize: {icon:"palette", title:"Make it yours", desc:"Theme, mascot, avatars, corners and fonts."}
  };
  const detail = SET.tab !== "overview";
  const detailSec = secMap[SET.tab];
  const userNames = people().map(nameOf);
  const navGroups = SET_GROUPS.map(g => {
    const items = SET_SECS.filter(s => s.group === g).map(s => `<button type="button" id="set-tab-${s.id}" class="set-nav${SET.tab === s.id ? " on" : ""}" role="tab" aria-selected="${SET.tab === s.id}" aria-controls="set-panel-${s.id}" tabindex="${SET.tab === s.id ? 0 : -1}" data-set-go="${s.id}" data-search="${searchOf(s)}"><span class="set-nav-ico">${ico(s.icon)}</span><span class="set-nav-txt"><b>${esc(s.label)}</b><small>${esc(s.sub)}</small></span>${ico("chev", "set-nav-chev")}</button>`).join("");
    return `<div class="set-group" role="presentation"><div class="set-group-label">${esc(g)}</div>${items}</div>`;
  }).join("");
  const quickCards = quickIds.map(id => {
    const s = secMap[id], m = quickMeta[id];
    return `<button type="button" class="card set-quick" data-set-go="${id}" data-search="${searchOf(s)} ${esc(m.title + " " + m.desc)}"><span class="set-quick-ico">${ico(m.icon)}</span><b>${esc(m.title)}</b><span class="set-quick-desc">${esc(m.desc)}</span><em>Open ${ico("chev")}</em></button>`;
  }).join("");
  const moreRows = SET_SECS.filter(s => !quickIds.includes(s.id)).map(s => `<button type="button" class="set-row" data-set-go="${s.id}" data-search="${searchOf(s)}"><span class="set-nav-ico">${ico(s.icon)}</span><span class="set-row-txt"><b>${esc(s.label)}</b><small>${esc(s.sub)}</small></span>${ico("chev")}</button>`).join("");
  const body = pageBody("more"); if (!body) return;
  body.innerHTML = `<div class="settings-view" data-tab="${esc(SET.tab)}" data-detail="${detail ? 1 : 0}">
    <div class="set-shell">
      <aside class="set-side" aria-label="Settings navigation">
        <div class="set-overview-block">
          <div class="set-side-head"><h1>Settings</h1><p>People, security, appearance, backups, and your data.</p></div>
          <label class="set-search"><span class="set-search-ico">${ico("search")}</span><input type="search" data-setq value="${esc(SET.q)}" placeholder="Search settings" aria-label="Search settings" autocomplete="off"></label>
          <div class="set-profile">
            <div class="set-profile-top">
              <span class="set-avatars" aria-hidden="true">${people().map(p => `<span class="set-avatar" style="--pc:${colorOf(p)}">${esc((nameOf(p)[0] || "?").toUpperCase())}</span>`).join("")}</span>
              <div class="set-profile-txt"><b>${esc(userNames.join(" & "))}</b><span>Security &amp; account</span></div>
            </div>
            <div class="set-profile-links">
              <button type="button" data-set-go="security">Passwords</button>
              <button type="button" data-set-go="privacy">Privacy</button>
              <button type="button" data-set-go="backups">Backups</button>
            </div>
          </div>
        </div>
        <div class="set-menu" role="tablist" aria-label="Settings sections" aria-orientation="vertical">
          <button type="button" id="set-tab-overview" class="set-nav set-nav-overview${SET.tab === "overview" ? " on" : ""}" role="tab" aria-selected="${SET.tab === "overview"}" aria-controls="set-overview" tabindex="${SET.tab === "overview" ? 0 : -1}" data-set-go="overview" data-search="overview all settings home search shortcuts"><span class="set-nav-ico">${ico("home")}</span><span class="set-nav-txt"><b>Overview</b><small>Search and shortcuts</small></span>${ico("chev", "set-nav-chev")}</button>
          ${navGroups}
        </div>
        <div class="set-empty set-menu-empty" hidden>No settings match your search.</div>
      </aside>
      <section class="set-main" aria-label="Settings content">
        <div class="set-main-inner">
          <div class="set-detail-bar"><button type="button" class="set-back" data-set-back>${ico("chev")}<span>Back to menu</span></button><span class="set-detail-name">${esc(detailSec ? detailSec.label : "")}</span></div>
          <div class="set-overview${SET.tab === "overview" ? " on" : ""}" id="set-overview" role="tabpanel" aria-labelledby="set-tab-overview">
            <div class="set-overview-head"><h2>Settings overview</h2><p>Find a setting quickly, jump to the ones you use most, or browse every section from the menu.</p></div>
            <div class="card set-search-card">
              <label class="set-search-big"><span class="set-search-ico">${ico("search")}</span><input type="search" data-setq value="${esc(SET.q)}" placeholder="Search settings (passwords, backups, theme…)" aria-label="Search settings" autocomplete="off"></label>
              <div class="set-search-hint">Try “password”, “backup”, “theme”, or “receipt”.</div>
            </div>
            <div class="set-section-title" data-for="quick"><h3>Most visited settings</h3></div>
            <div class="set-quick-grid">${quickCards}</div>
            <div class="set-section-title" data-for="rows"><h3>Looking for something else?</h3></div>
            <div class="card set-more-card set-more-list">${moreRows}</div>
            <div class="set-empty" hidden>No settings match your search.</div>
          </div>
          <div class="set-panels${SET.tab === "overview" ? " set-panels-overview" : ""}">${SET_SECS.map(s => panels[s.id]).join("")}</div>
        </div>
      </section>
    </div>
  </div>`;
  if (SET.q) filterSettings();
}


/* ---------- Backup / restore ---------- */
function download(name, text, type){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type}));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const stamp = () => new Date().toISOString().slice(0, 10);
async function buildBackup(photos){
  return {app:"savings-tracker", v:3, ts:Date.now(), settings:S, tx:TX.slice().reverse(), plans:PLANS, sec:(await getAll("sec")).sort((a, b) => a.id - b.id), env:ENV, ...(photos ? {rcpt:await getAll("rcpt")} : {})};
}
async function markCopy(){ S.copyDue = false; S.copyLast = Date.now(); await saveSettings(); }
async function exportJson(){
  const f = await protectText(`savings-backup-${stamp()}.json`, JSON.stringify(await buildBackup(true), null, 1)); if (!f) return;
  download(f.name, f.text, "application/json");
  await markCopy(); toast("Backup downloaded"); if (view === "home" || view === "more") render();
}
async function shareBackup(){
  const f0 = await protectText(`savings-backup-${stamp()}.json`, JSON.stringify(await buildBackup(true))); if (!f0) return;
  const f = new File([f0.text], f0.name, {type:"application/json"});
  if (navigator.canShare && navigator.canShare({files:[f]})) {
    try { await navigator.share({files:[f], title:"Savings backup"}); await markCopy(); toast("Backup copy shared"); if (view === "home" || view === "more") render(); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  exportJson();
}
async function takeSnapshot(kind){
  const json = JSON.stringify(await buildBackup(false));
  await put("bak", {ts:Date.now(), kind, n:TX.length, bytes:json.length, data:json, h:await fprint(json)});
  if (kind === "auto") { S.bakLast = Date.now(); S.copyDue = true; await saveSettings(); }
  const all = await getAll("bak");
  for (const [grp, keep] of [[["auto", "manual"], 6], [["before restore", "before erase"], 3]])
    for (const x of all.filter(x => grp.includes(x.kind)).sort((a, b) => b.ts - a.ts).slice(keep)) await del("bak", x.id);
}
let bakBusy = false;
async function maybeBackup(){
  if (bakBusy || S.autoBak === false || !TX.length || Date.now() - (S.bakLast || 0) < 10 * 864e5) return;
  bakBusy = true;
  try { await takeSnapshot("auto"); await pushNote("backup", "Backup saved", "A backup was saved on this phone. Save a copy outside the app from Home or Settings."); if (view === "home") renderHome(); }
  finally { bakBusy = false; }
}
async function exportSync(){
  const rows = [["Record", "UID", "Timestamp", "Date", "PersonKey", "Person", "Type", "Amount", "Plan", "Note", "ApprovedBy", "ApprovalData", "Direction", "TransferID", "MovedBy", "Locked", "LockedAmount", "MinLock"]];
  PLANS.forEach(p => {
    const floor = planFloorOf(p);
    rows.push(["PLAN", p.uid, p.upd || 0, p.date || "", "", "", p.closed ? "Closed" : "", (Number(p.target) || 0).toFixed(2), p.name, p.notes || "", "", "", "", "", "", "", "", floor.toFixed(2)]);
  });
  TX.slice().reverse().forEach(t => {
    const la = t.type === "Deposit" ? txLockedAmount(t) : 0;
    rows.push(["ENTRY", t.uid, t.ts, isoLocal(t.ts), t.person, nameOf(t.person), t.type, t.amount.toFixed(2), t.cat, t.note || "", apprText(t.appr),
      Object.entries(t.appr || {}).filter(([k]) => /^p\d+$/.test(k)).map(([k, v]) => k + ":" + v).join(";"), t.dir || "", t.xid || "",
      t.movedBy || "", la > 0.004 ? "yes" : "", la > 0.004 ? la.toFixed(2) : "", ""]);
  });
  if (!(await downloadCsv(`savings-sync-${stamp()}.csv`, rows, true))) return; S.lastExport = Date.now(); saveSettings(); toast("Sync file exported");
}
async function importCsv(file){
  let rows; try { rows = parseCsv(await readFileText(file)); } catch (e) { return e === "cancel" ? null : toast("Could not read that file"); }
  const norm = r => r.map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const hi = rows.findIndex(r => { const n = norm(r); return n.includes("amount") && (n.includes("person") || n.includes("personkey")); });
  if (hi < 0) return openSheet(`<h3>No entries found</h3><div class="muted">This file has no entry list. From Reports, turn on <b>Entry list</b> before exporting, or use Settings, Export sync file (CSV).</div><button class="btn" onclick="closeSheet()">OK</button>`);
  rows = rows.slice(hi);
  const H = norm(rows[0]);
  const col = (r, ...ns) => { for (const n of ns) { const i = H.indexOf(n); if (i >= 0) return (r[i] ?? "").trim(); } return ""; };
  const haveUid = new Set(TX.map(t => t.uid)), keyN = new Map();
  const fileUids = new Set(rows.slice(1).map(r => col(r, "uid")).filter(Boolean));
  TX.filter(t => !fileUids.has(t.uid)).forEach(t => keyN.set(mkKey(t), (keyN.get(mkKey(t)) || 0) + 1));
  const newTx = [], plansIn = [], newPpl = {}; let dup = 0, bad = 0;
  const hasMinLockCol = H.includes("minlock");
  for (const r of rows.slice(1)) {
    if (col(r, "record").toUpperCase() === "PLAN") { plansIn.push({uid:col(r, "uid"), name:col(r, "plan"), target:validAmount(col(r, "amount").replace(/[^0-9.]/g, "")) || 0, date:col(r, "date"), notes:col(r, "note"), upd:Number(col(r, "timestamp")) || 0, closed:/^c/i.test(col(r, "type")), minLock:hasMinLockCol ? Math.max(0, validAmount(col(r, "minlock").replace(/[^0-9.-]/g, "")) || 0) : 0}); continue; }
    let person = col(r, "personkey");
    if (!/^p\d+$/.test(person)) { const nm = col(r, "person").toLowerCase(); person = (S.ids || []).find(p => nameOf(p).toLowerCase() === nm) || ""; }
    else if (!(S.ids || []).includes(person)) newPpl[person] = col(r, "person") || ("Person " + person.slice(1));
    const ty = col(r, "type"), ra = col(r, "amount");
    if (!person && !ty) continue;
    const type = /^w/i.test(ty) ? "Withdrawal" : /^d/i.test(ty) ? "Deposit" : /^t/i.test(ty) ? "Transfer" : !ty && /^\s*[-−]/.test(ra) ? "Withdrawal" : !ty && ra ? "Deposit" : "";
    const amount = validAmount(col(r, "amount").replace(/[^0-9.]/g, ""));
    let ts = Number(col(r, "timestamp")); if (!(ts > 1e11)) ts = Date.parse(col(r, "date", "datetime"));
    const cat = col(r, "plan", "category") || "General";
    if (!person || !type || !amount || !isFinite(ts)) { bad++; continue; }
    const u = col(r, "uid"), t = {uid:u || uid(), ts, person, type, amount, cat, note:col(r, "note")};
    if (type === "Transfer") {
      const dr = col(r, "direction"); t.dir = /^o/i.test(dr) ? "out" : /^i/i.test(dr) ? "in" : /^\s*[-−]/.test(ra) ? "out" : "in";
      const x = col(r, "transferid"); if (x) t.xid = x;
      let mb = col(r, "movedby");
      if (mb && !/^p\d+$/.test(mb)) { const nm = mb.toLowerCase(); mb = (S.ids || []).find(p => nameOf(p).toLowerCase() === nm) || ""; }
      if (/^p\d+$/.test(mb)) t.movedBy = mb;
    }
    if (type === "Deposit") {
      const la = validAmount(col(r, "lockedamount").replace(/[^0-9.]/g, ""));
      const lf = /^(yes|true|1|y)$/i.test(col(r, "locked"));
      if (la > 0) { t.locked = true; t.lockedAmount = Math.min(amount, la); }
      else if (lf) { t.locked = true; t.lockedAmount = amount; }
      else { t.locked = false; t.lockedAmount = 0; }
    }
    const ad = col(r, "approvaldata");
    if (type !== "Deposit" && ad) { const a = Object.fromEntries(ad.split(";").map(x => x.split(":")).filter(x => /^p\d+$/.test(x[0]))); if (Object.keys(a).length) t.appr = a; }
    const k = mkKey(t);
    if (u && haveUid.has(u)) { dup++; continue; }
    if (keyN.get(k) > 0) { keyN.set(k, keyN.get(k) - 1); dup++; continue; }
    haveUid.add(t.uid); newTx.push(t);
  }
  const blank = q => !Number(q.target) && !q.date && !q.notes && !q.closed && !Number(q.minLock);
  const wins = (p, q) => p.upd > (q.upd || 0) || (blank(q) && !blank(p));
  const findPlan = p => PLANS.find(q => (p.uid && q.uid === p.uid) || q.name.toLowerCase() === p.name.toLowerCase());
  const pNew = plansIn.filter(p => p.name && !findPlan(p)).length, pUpd = plansIn.filter(p => { const q = p.name && findPlan(p); return q && wins(p, q); }).length;
  const nd = newTx.filter(t => t.type === "Deposit").length;
  if (!newTx.length && !pNew && !pUpd) return openSheet(`<h3>Already up to date</h3><div class="muted">${dup} entr${dup === 1 ? "y is" : "ies are"} already on this phone${bad ? ` and ${bad} row${bad === 1 ? " was" : "s were"} skipped` : ""}. Nothing new to import.</div><button class="btn" onclick="closeSheet()">OK</button>`);
  openSheet(`<h3>Import from CSV</h3>
    <div class="kv"><span class="muted">New entries</span><b>${newTx.length} (${nd} deposit${nd === 1 ? "" : "s"}, ${newTx.length - nd} withdrawal${newTx.length - nd === 1 ? "" : "s"})</b></div>
    <div class="kv"><span class="muted">Already here (skipped)</span><b>${dup}</b></div>
    <div class="kv"><span class="muted">New plans</span><b>${pNew}</b></div>
    <div class="kv"><span class="muted">Plan goals updated</span><b>${pUpd}</b></div>
    ${bad ? `<div class="kv"><span class="muted">Unreadable rows (skipped)</span><b>${bad}</b></div>` : ""}
    <div class="note">Imported withdrawals keep the approvals recorded on the other phone. People are matched by their slot (${people().map(p => esc(nameOf(p))).join(" / ")}). New people in the file are added.</div>
    <button class="btn" id="imGo">Import ${newTx.length} entr${newTx.length === 1 ? "y" : "ies"}</button><button class="btn alt sm" onclick="closeSheet()">Cancel</button>`);
  $("#imGo").onclick = async () => {
    $("#imGo").disabled = true;
    for (const [id, nm] of Object.entries(newPpl)) { S.ids = [...S.ids, id]; S.names = {...S.names, [id]:nm}; A(id); }
    if (Object.keys(newPpl).length) { await saveSettings(); await saveAuth(); }
    for (const p of plansIn) {
      if (!p.name) continue; let q = findPlan(p);
      if (!q) { q = {uid:p.uid || uid(), name:p.name, target:p.target, date:p.date, notes:p.notes, upd:p.upd || Date.now(), closed:p.closed, minLock:p.minLock || 0}; q.id = await put("plans", q); PLANS.push(q); }
      else { if (p.uid && !q.uid) q.uid = p.uid; if (wins(p, q)) { q.target = p.target; q.date = p.date; q.notes = p.notes; q.upd = p.upd; q.closed = p.closed; if (hasMinLockCol) q.minLock = p.minLock || 0; } await put("plans", q); }
    }
    for (const t of newTx) {
      let q = PLANS.find(p => p.name.toLowerCase() === t.cat.toLowerCase());
      if (!q) { q = {uid:uid(), name:t.cat, target:0, date:"", notes:"", minLock:0, upd:Date.now()}; q.id = await put("plans", q); PLANS.push(q); }
      t.cat = q.name; await put("tx", t);
    }
    TX = sortTx(await getAll("tx")); PLANS = await getAll("plans");
    await logSec("imported", "", `${newTx.length} entries, ${pNew} new plans, ${pUpd} goal updates from ${file.name}`);
    S.lastImport = {ts:Date.now(), n:newTx.length}; await saveSettings();
    closeSheet(); render(); toast(`Imported ${newTx.length} entr${newTx.length === 1 ? "y" : "ies"}`);
  };
}
async function applyBackup(d){
  await takeSnapshot("before restore");
  await clearStore("tx"); await clearStore("plans"); await clearStore("env");
  if (d.rcpt) { await clearStore("rcpt"); for (const r of d.rcpt) await put("rcpt", r); }
  for (const e of (d.env || [])) await put("env", e);
  if (Array.isArray(d.sec)) { await clearStore("sec"); for (const e of d.sec) await put("sec", e); }
  S = {...DEFAULTS, ...d.settings, names:{...DEFAULTS.names, ...(d.settings?.names || {})}};
  await saveSettings();
  for (const t of d.tx) await put("tx", t);
  for (const p of (d.plans || [])) await put("plans", p);
  await loadAll();
  await logSec("restored", "", `${d.tx.length} entries restored`);
  applyTheme(); render(); toast("Backup restored");
}
async function restoreFrom(d){
  if (d.app !== "savings-tracker" || !Array.isArray(d.tx)) throw 0;
  if (!confirm(`Restore ${d.tx.length} entries? This replaces everything currently on this device. A safety backup of what is here now is kept first.`)) return;
  const appr = await requireAuth(people(), "Approve restore", "Restoring replaces every entry on this device.", {setup:false});
  if (!appr) return toast("Cancelled");
  await applyBackup(d);
}
async function importJson(file){
  try { await restoreFrom(JSON.parse(await readFileText(file))); } catch (e) { if (e !== "cancel") toast("That file is not a valid backup"); }
}

/* ---------- Split bar tooltip ---------- */
const splitTipEl = $("#splitTip");
let splitTipT = 0;
function showSplitTip(seg){
  if (!splitTipEl) return;
  splitTipEl.querySelector("i").style.background = seg.style.background || getComputedStyle(seg).backgroundColor;
  splitTipEl.querySelector("span").textContent = seg.dataset.tip || "";
  splitTipEl.querySelector("b").textContent = seg.dataset.pct || "";
  splitTipEl.classList.add("show"); splitTipEl.removeAttribute("aria-hidden");
  const r = seg.getBoundingClientRect(), tw = splitTipEl.offsetWidth, th = splitTipEl.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
  const top = r.top - th - 8 >= 8 ? r.top - th - 8 : Math.min(window.innerHeight - th - 8, r.bottom + 8);
  splitTipEl.style.left = Math.round(left) + "px"; splitTipEl.style.top = Math.round(top) + "px";
}
function hideSplitTip(){
  clearTimeout(splitTipT);
  if (splitTipEl) { splitTipEl.classList.remove("show"); splitTipEl.setAttribute("aria-hidden", "true"); }
}
const splitSegOf = e => e.target && e.target.closest ? e.target.closest(".sbar > .sseg") : null;
document.addEventListener("pointerover", e => { const s = splitSegOf(e); if (!s || e.pointerType === "touch") return; clearTimeout(splitTipT); showSplitTip(s); });
document.addEventListener("pointerout", e => { const s = splitSegOf(e); if (!s || e.pointerType === "touch") return; clearTimeout(splitTipT); splitTipT = setTimeout(hideSplitTip, 60); });
document.addEventListener("pointerdown", e => {
  const s = splitSegOf(e);
  if (s && e.pointerType === "touch") { clearTimeout(splitTipT); showSplitTip(s); splitTipT = setTimeout(hideSplitTip, 2800); }
  else if (!s) hideSplitTip();
});
window.addEventListener("scroll", hideSplitTip, { passive: true });
window.addEventListener("resize", hideSplitTip);

