"use strict";
/* ---------- Plans, sync ids, CSV helpers ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const isoLocal = ts => { const d = new Date(ts), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const mkKey = t => `${Math.floor(t.ts / 60000)}|${t.person}|${t.type}${t.dir || ""}|${t.amount.toFixed(2)}|${String(t.cat).toLowerCase()}`;
async function migrate(){
  for (const p of PLANS) {
    if (!p.uid) p.uid = uid();
    if (p.cat && p.cat !== p.name && !PLANS.some(q => q !== p && q.name === p.cat))
      for (const t of TX) if (t.cat === p.cat) { t.cat = p.name; await put("tx", t); }
    delete p.cat; await put("plans", p);
  }
  for (const c of new Set([...TX.map(t => t.cat), "General"]))
    if (c && !PLANS.some(p => p.name === c)) { const p = {uid:uid(), name:c, date:"", target:0, notes:"", minLock:0, upd:Date.now()}; p.id = await put("plans", p); PLANS.push(p); }
  for (const t of TX) if (!t.uid) { t.uid = uid(); await put("tx", t); }
}
const planOpts = sel => PLANS.filter(p => !p.closed || p.name === sel).map(p => `<option ${p.name === sel ? "selected" : ""}>${esc(p.name)}</option>`).join("") + `<option value="__new">＋ New plan…</option>`;
function planHint(n){
  const p = PLANS.find(x => x.name === n); if (!p) return "";
  const c = net(TX.filter(t => t.cat === n)), g = Number(p.target) || 0;
  return g ? `${n}: ${money(c)} of ${money(g)} (${Math.round(Math.min(Math.max(c / g, 0), 1) * 100)}%)` : `${n}: ${money(c)} saved. No goal set for this plan.`;
}
function parseCsv(text){
  text = text.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/)[0], d = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i+1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === d) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i+1] === "\n") i++; row.push(cur); cur = ""; if (row.some(x => x !== "")) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some(x => x !== "")) rows.push(row);
  return rows;
}
async function downloadCsv(name, rows, secure){
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`, text = "\uFEFF" + rows.map(r => r.map(q).join(",")).join("\r\n");
  const f = secure ? await protectText(name, text) : {name, text}; if (!f) return false;
  download(f.name, f.text, "text/csv"); return true;
}

/* ---------- password and cognitive-password security ---------- */
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const rndSalt = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return hex(a); };
const norm = s => String(s).trim().toLowerCase().replace(/\s+/g, " ");
async function hashSecret(secret, salt, alg){
  if (alg === "p") {
    if (!(window.crypto && crypto.subtle)) throw new Error("nosubtle");
    const k = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({name:"PBKDF2", salt:enc.encode(salt), iterations:150000, hash:"SHA-256"}, k, 256));
  }
  // Fallback for browsers without WebCrypto: a salted, repeated mixing hash (weaker).
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57; const s = salt + "|" + secret;
  for (let r = 0; r < 3000; r++) for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
}
const newAlg = () => (window.crypto && crypto.subtle) ? "p" : "f";
async function makeHash(secret){ const s = rndSalt(), alg = newAlg(); return {h: await hashSecret(secret, s, alg), s, alg}; }
async function setCp(p, pw, nosave){ const a = A(p); a.cs = rndSalt(); a.pl = pw.length; a.cp = []; for (let i = 0; i < pw.length; i++) a.cp.push(await fprint(a.cs + "|" + (i + 1) + "|" + pw[i])); if (!nosave) await saveAuth(); }
async function setPin(p, pin){ const a = A(p); a.pin = await makeHash(pin); a.fails = 0; a.until = 0; await setCp(p, pin, true); await saveAuth(); }
async function setRecovery(p, q, a){ const x = A(p); x.q = q; x.ans = await makeHash(norm(a)); x.mustChange = false; await saveAuth(); }
const hasPin = p => !!(AUTH[p] && AUTH[p].pin);
const lockLeft = p => Math.max(0, Math.ceil(((AUTH[p] && AUTH[p].until) || 0) - Date.now()) / 1000);
const lockSecs = p => Math.ceil(lockLeft(p));
async function verifySecret(p, kind, val){
  const a = A(p), rec = kind === "pin" ? a.pin : a.ans;
  const good = (await hashSecret(kind === "pin" ? val : norm(val), rec.s, rec.alg)) === rec.h;
  if (good) a.fails = 0;
  else {
    a.fails = (a.fails || 0) + 1;
    await logSec("auth_fail", p, kind === "pin" ? "Wrong password" : "Wrong cognitive password answer");
    if (a.fails >= 5) { a.until = Date.now() + 60000; a.fails = 0; await logSec("locked", p, "Locked for 1 minute after 5 wrong tries"); }
  }
  await saveAuth();
  return good;
}
async function verifyPiece(p, pos, str){
  const a = A(p); let good = str.length === pos.length;
  for (let i = 0; good && i < pos.length; i++) good = (await fprint(a.cs + "|" + pos[i] + "|" + str[i])) === a.cp[pos[i] - 1];
  if (good) a.fails = 0;
  else { a.fails = (a.fails || 0) + 1; await logSec("auth_fail", p, "Wrong password characters"); if (a.fails >= 5) { a.until = Date.now() + 60000; a.fails = 0; await logSec("locked", p, "Locked for 1 minute after 5 wrong tries"); } }
  await saveAuth(); return good;
}
const METHOD = {pin:"Password", recovery:"cognitive password", setup:"Password just created", absent:"absent, cognitive password"};
const apprText = ap => Object.entries(ap || {}).filter(([k]) => /^p\d+$/.test(k)).map(([p, m]) => `${nameOf(p)} (${METHOD[m] || m})`).join(" · ");

/* Setup / change sheet. mode: full (password + cognitive password), pin, rec */
function setupSheet(p, mode, intro){
  return new Promise(resolve => {
    let done = false;
    const needPin = mode !== "rec", needRec = mode !== "pin";
    const title = mode === "full" ? "Create your password" : mode === "pin" ? "Change your password" : "Change your cognitive password";
    openSheet(`<h3><span style="color:${colorOf(p)}">${esc(nameOf(p))}</span> · ${title}</h3>
      <div class="muted">${intro || ""}</div>
      ${needPin ? `<label>New password (at least 4 characters)</label><input id="sp1" class="pin" type="password" maxlength="40" autocomplete="off">
      <label>Confirm password</label><input id="sp2" class="pin" type="password" maxlength="40" autocomplete="off">` : ""}
      ${needRec ? `<label>Cognitive password: your question</label>
      <input id="sq" list="qs" value="${esc(AUTH[p].q || "")}" placeholder="A question only you can answer" autocomplete="off">
      <datalist id="qs"><option value="What was your first pet's name?"><option value="What street did you grow up on?"><option value="What is a nickname only we use?"><option value="What was the first place we saved for?"></datalist>
      <label>Your answer</label><input id="sa" autocomplete="off" placeholder="Not case sensitive">
      <div class="note">The cognitive password lets you approve a withdrawal if you forget your password. Choose an answer you will always remember. It is shown as you type here so you can check it.</div>` : ""}
      <div class="err" id="spErr"></div>
      <button class="btn" id="spOk">Save</button><button class="btn alt sm" id="spNo">Cancel</button>`,
      () => { if (!done) resolve(false); });
    const first = $("#sp1") || $("#sq"); if (first) setTimeout(() => first.focus(), 80);
    $("#spNo").onclick = () => closeSheet();
    $("#spOk").onclick = async () => {
      const err = $("#spErr"); err.textContent = "";
      let pin, q, a;
      if (needPin) {
        pin = $("#sp1").value;
        if (pin.length < 4) return err.textContent = "The password must be at least 4 characters.";
        if (pin !== $("#sp2").value) return err.textContent = "The two passwords do not match.";
      }
      if (needRec) {
        q = $("#sq").value.trim(); a = $("#sa").value;
        if (q.length < 6) return err.textContent = "Write a question of at least a few words.";
        if (norm(a).length < 2) return err.textContent = "Enter an answer you will remember.";
      }
      $("#spOk").disabled = true;
      const hadPin = hasPin(p), hadRec = !!(AUTH[p] && AUTH[p].ans);
      if (needPin) { await setPin(p, pin); await logSec(hadPin ? "pin_changed" : "pin_set", p, ""); }
      if (needRec) { await setRecovery(p, q, a); await logSec(hadRec ? "recovery_changed" : "recovery_set", p, ""); }
      done = true; closeSheet(); resolve(true);
    };
  });
}

/* Approval sheet: every listed person must enter their password (or use the cognitive password). */
function authSheet(persons, title, info){
  return new Promise(resolve => {
    const mode = {}, ok = {}; let done = false;
    persons.forEach(p => mode[p] = "pin");
    const blk = p => {
      const c = colorOf(p), nm = esc(nameOf(p));
      if (ok[p]) return `<b style="color:${c}">${nm}</b> <span class="dep" style="font-weight:700">✓ Verified</span>`;
      const left = lockSecs(p);
      const lock = left ? `<div class="err">Too many wrong tries. Wait ${left} seconds.</div>` : "";
      if (mode[p] === "pin") return `<label style="color:${c}">${nm}'s password</label>
        <input id="pin-${p}" class="pin" type="password" maxlength="40" autocomplete="off" placeholder="••••">
        <div class="err" id="err-${p}"></div>${lock}
        <button type="button" class="link" data-fg="${p}">Forgot password?</button>`;
      return `<label style="color:${c}">${nm}'s cognitive password</label>
        <div class="q">${esc(AUTH[p].q || "")}</div>
        <input id="ans-${p}" type="password" autocomplete="off" placeholder="Your answer">
        <label>New password (optional)</label>
        <input id="np-${p}" class="pin" type="password" maxlength="40" autocomplete="off" placeholder="Set a new password">
        <div class="err" id="err-${p}"></div>${lock}
        <button type="button" class="link" data-fg="${p}">Use password instead</button>`;
    };
    const paint = p => { $(`#blk-${p}`).innerHTML = blk(p); };
    openSheet(`<h3>${title}</h3><div class="muted">${info || ""}</div>
      ${persons.map(p => `<div class="blk" id="blk-${p}">${blk(p)}</div>`).join("")}
      <button class="btn" id="apOk">Approve</button>
      <button class="btn alt sm" id="apNo">Cancel</button>`,
      () => { if (!done) resolve(null); });
    const focusFirst = () => { const f = persons.find(p => !ok[p]); const el = f && ($(`#pin-${f}`) || $(`#ans-${f}`)); if (el) el.focus(); };
    setTimeout(focusFirst, 80);
    $("#sheet").onclick = e => {
      const g = e.target.closest("[data-fg]"); if (!g) return;
      const p = g.dataset.fg;
      if (mode[p] === "pin" && !(AUTH[p].ans && AUTH[p].q)) { $(`#err-${p}`).textContent = "No cognitive password was set for this person."; return; }
      mode[p] = mode[p] === "pin" ? "rec" : "pin"; paint(p);
      const el = $(`#pin-${p}`) || $(`#ans-${p}`); if (el) el.focus();
    };
    $("#apNo").onclick = () => closeSheet();
    $("#apOk").onclick = async () => {
      const btn = $("#apOk"); btn.disabled = true;
      try {
        for (const p of persons) {
          if (ok[p]) continue;
          const err = $(`#err-${p}`); err.textContent = "";
          if (lockSecs(p)) { paint(p); continue; }
          if (mode[p] === "pin") {
            const v = $(`#pin-${p}`).value;
            if (v.length < 4) { err.textContent = "Enter your password (at least 4 characters)."; continue; }
            if (await verifySecret(p, "pin", v)) { ok[p] = "pin"; if (!A(p).cp) await setCp(p, v); }
            else { err.textContent = lockSecs(p) ? "Too many wrong tries. Locked for 1 minute." : "That password is not correct."; }
          } else {
            const v = $(`#ans-${p}`).value, np = $(`#np-${p}`).value;
            if (np && np.length < 4) { err.textContent = "A new password must be at least 4 characters, or leave it empty."; continue; }
            if (norm(v).length < 1) { err.textContent = "Type your answer."; continue; }
            if (await verifySecret(p, "ans", v)) {
              ok[p] = "recovery";
              await logSec("recovery_used", p, "Cognitive password used to approve: " + title);
              if (np) { await setPin(p, np); await logSec("pin_reset_recovery", p, "New password set after using the cognitive password"); }
            } else err.textContent = lockSecs(p) ? "Too many wrong tries. Locked for 1 minute." : "That answer is not correct.";
          }
          if (ok[p]) paint(p);
        }
      } catch (e) {
        toast(e.message === "nosubtle" ? "Open the app from the same address you set the password on" : "Something went wrong. Try again.");
      }
      btn.disabled = false;
      if (persons.every(p => ok[p])) {
        done = true; closeSheet(); resolve(ok);
      }
    };
  });
}

/* Gate. opts.setup: true = people without a password set one first (used by withdrawals). */
async function requireAuth(persons, title, info, opts = {}){
  const unset = persons.filter(p => !hasPin(p));
  if (unset.length && !opts.setup) return {skipped:true};
  const res = {};
  for (const p of unset) {
    const intro = unset.length === persons.length && persons.length === 2
      ? "This is your first withdrawal, so you each set a private password now. After this, every withdrawal needs both passwords."
      : "Set your private password before continuing.";
    const okSetup = await setupSheet(p, "full", intro);
    if (!okSetup) return null;
    res[p] = "setup";
  }
  const rest = persons.filter(p => !unset.includes(p));
  if (rest.length) {
    const r = await authSheet(rest, title, info);
    if (!r) return null;
    Object.assign(res, r);
  }
  await logSec("auth_ok", "", title + " · " + apprText(res));
  return res;
}


/* Withdrawals: each present person types a few random characters of their own password. Absent people (up to 30%) are approved with their cognitive password. */
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10 < 4 ? n % 10 : 0]);
const pickPos = len => { const q = new Set(); while (q.size < 2) q.add(1 + Math.floor(Math.random() * len)); return [...q].sort((a, b) => a - b); };
function presenceSheet(ids, need, fixed){
  return new Promise(resolve => {
    const on = new Set(ids); let done = false;
    const total = ids.length + fixed, lbl = () => on.size === ids.length ? "Everyone is here" : `Continue (${ids.length - on.size} absent)`;
    openSheet(`<h3>Who is here?</h3><div class="muted">At least ${need} of ${total} people must be present. Tap anyone who is absent. Absent people are approved with their cognitive password.</div>
      <div class="chips" id="prChips">${ids.map(p => `<button type="button" class="chip on" data-pr="${p}" style="border-color:${colorOf(p)}">${avOf(p)} ${esc(nameOf(p))}</button>`).join("")}</div>
      <div class="err" id="prErr"></div><button class="btn" id="prOk">${lbl()}</button><button class="btn alt sm" id="prNo">Cancel</button>`, () => { if (!done) resolve(null); });
    $("#prChips").onclick = e => { const b = e.target.closest("[data-pr]"); if (!b) return; const p = b.dataset.pr; on.has(p) ? on.delete(p) : on.add(p); b.classList.toggle("on", on.has(p)); $("#prOk").textContent = lbl(); };
    $("#prNo").onclick = () => closeSheet();
    $("#prOk").onclick = () => {
      const present = ids.filter(p => on.has(p)), absent = ids.filter(p => !on.has(p)), err = $("#prErr");
      if (present.length + fixed < need) return err.textContent = `Not enough people. At least ${need} of ${total} must be present.`;
      const nocog = absent.find(p => !(A(p).ans && A(p).q)); if (nocog) return err.textContent = `${nameOf(nocog)} has no cognitive password, so they must be present.`;
      done = true; closeSheet(); resolve({present, absent});
    };
  });
}
function pieceSheet(present, absent, title, info){
  return new Promise(resolve => {
    const ok = {}, pos = {}, mode = {}, base = {}; let done = false;
    present.forEach(p => { const a = A(p); base[p] = mode[p] = a.cp && a.pl >= 4 ? "piece" : "full"; if (mode[p] === "piece") pos[p] = pickPos(a.pl); });
    const blk = p => {
      const c = colorOf(p), nm = esc(nameOf(p)), isAbs = absent.includes(p), left = lockSecs(p);
      if (ok[p]) return `<b style="color:${c}">${nm}</b> <span class="dep" style="font-weight:700">✓ Verified${isAbs ? " (absent)" : ""}</span>`;
      const lock = left ? `<div class="err">Too many wrong tries. Wait ${left} seconds.</div>` : "";
      if (isAbs || mode[p] === "rec") return `<label style="color:${c}">${isAbs ? nm + " is absent. Enter their cognitive password" : nm + "'s cognitive password"}</label><div class="q">${esc(A(p).q || "")}</div>
        <input id="in-${p}" type="password" autocomplete="off" placeholder="Answer">${isAbs ? "" : `<label>New password (optional)</label><input id="np-${p}" class="pin" type="password" maxlength="40" autocomplete="off" placeholder="Set a new password">`}
        <div class="err" id="err-${p}"></div>${lock}${isAbs ? "" : `<button type="button" class="link" data-fg="${p}">Use password instead</button>`}`;
      if (mode[p] === "piece") return `<label style="color:${c}">${nm}: type the ${pos[p].map(ord).join(" and ")} characters of your password</label>
        <input id="in-${p}" class="pin" type="password" autocomplete="off" maxlength="2" placeholder="••"><div class="err" id="err-${p}"></div>${lock}<button type="button" class="link" data-fg="${p}">Forgot password?</button>`;
      return `<label style="color:${c}">${nm}'s password</label><input id="in-${p}" class="pin" type="password" maxlength="40" autocomplete="off" placeholder="Your password">
        <div class="err" id="err-${p}"></div>${lock}<button type="button" class="link" data-fg="${p}">Forgot password?</button>`;
    };
    const all = [...present, ...absent];
    openSheet(`<h3>${title}</h3><div class="muted">${info || ""}</div>${all.map(p => `<div class="blk" id="blk-${p}">${blk(p)}</div>`).join("")}
      <button class="btn" id="apOk">Approve</button><button class="btn alt sm" id="apNo">Cancel</button>`, () => { if (!done) resolve(null); });
    setTimeout(() => { const f = all.find(p => !ok[p]); const el = f && $(`#in-${f}`); if (el) el.focus(); }, 80);
    $("#sheet").onclick = e => {
      const g = e.target.closest("[data-fg]"); if (!g) return; const p = g.dataset.fg;
      if (mode[p] !== "rec" && !(A(p).ans && A(p).q)) { $(`#err-${p}`).textContent = "No cognitive password was set for this person."; return; }
      mode[p] = mode[p] === "rec" ? base[p] : "rec"; $(`#blk-${p}`).innerHTML = blk(p); const el = $(`#in-${p}`); if (el) el.focus();
    };
    $("#apNo").onclick = () => closeSheet();
    $("#apOk").onclick = async () => {
      const btn = $("#apOk"); btn.disabled = true;
      try {
        for (const p of all) {
          if (ok[p]) continue;
          const err = $(`#err-${p}`); err.textContent = "";
          if (lockSecs(p)) { $(`#blk-${p}`).innerHTML = blk(p); continue; }
          const v = $(`#in-${p}`).value, isAbs = absent.includes(p), fail = m => err.textContent = lockSecs(p) ? "Too many wrong tries. Locked for 1 minute." : m;
          if (isAbs || mode[p] === "rec") {
            const np = isAbs ? "" : $(`#np-${p}`).value;
            if (np && np.length < 4) { err.textContent = "A new password must be at least 4 characters, or leave it empty."; continue; }
            if (norm(v).length < 1) { err.textContent = "Type the answer."; continue; }
            if (await verifySecret(p, "ans", v)) {
              ok[p] = isAbs ? "absent" : "recovery";
              if (!isAbs) { await logSec("recovery_used", p, "Cognitive password used to approve: " + title); if (np) { await setPin(p, np); await logSec("pin_reset_recovery", p, "New password set after using the cognitive password"); } }
            } else fail("That answer is not correct.");
          } else if (mode[p] === "piece") {
            if (v.length !== 2) { err.textContent = "Type exactly 2 characters."; continue; }
            if (await verifyPiece(p, pos[p], v)) ok[p] = "pin"; else fail("Those characters are not correct.");
          } else {
            if (v.length < 4) { err.textContent = "Enter your password."; continue; }
            if (await verifySecret(p, "pin", v)) { ok[p] = "pin"; if (!A(p).cp) await setCp(p, v); } else fail("That password is not correct.");
          }
          if (ok[p]) $(`#blk-${p}`).innerHTML = blk(p);
        }
      } catch (e) { toast(e.message === "nosubtle" ? "Open the app from the same address you set the password on" : "Something went wrong. Try again."); }
      btn.disabled = false;
      if (all.every(p => ok[p])) { done = true; closeSheet(); resolve(ok); }
    };
  });
}
async function withdrawAuth(title, info){
  const ids = people();
  if (ids.length < 2) return requireAuth(ids, title, info, {setup:true});
  const mc = ids.find(p => A(p).mustChange);
  if (mc) {
    openSheet(`<h3>One more step first</h3><div class="muted">${esc(nameOf(mc))}'s cognitive password was used while they were absent, so it must be changed before the next withdrawal.</div><button class="btn" id="mcGo">Change it now</button><button class="btn alt sm" onclick="closeSheet()">Cancel</button>`);
    $("#mcGo").onclick = async () => { closeSheet(); const ok = await requireAuth([mc], "Confirm it is you", "", {setup:false}); if (ok) { await setupSheet(mc, "rec", "Choose a new cognitive password."); render(); } };
    return null;
  }
  const unset = ids.filter(p => !hasPin(p)), res = {};
  for (const p of unset) { if (!(await setupSheet(p, "full", "Set your private password and cognitive password before continuing."))) return null; res[p] = "setup"; }
  const rest = ids.filter(p => !unset.includes(p));
  let present = rest, absent = [];
  if (ids.length >= 3 && rest.length) { const r = await presenceSheet(rest, needOf(ids.length), unset.length); if (!r) return null; present = r.present; absent = r.absent; }
  if (rest.length) { const r = await pieceSheet(present, absent, title, info); if (!r) return null; Object.assign(res, r); }
  for (const p of absent) {
    A(p).mustChange = true; await saveAuth();
    await logSec("absent_cog", p, `Cognitive password used while absent. ${nameOf(p)} must change it before the next withdrawal.`);
    await pushNote("security", `${nameOf(p)} must change their cognitive password`, "It was used to approve a withdrawal while they were absent. Change it in Settings before the next withdrawal.");
  }
  await logSec("auth_ok", "", title + " · " + apprText(res));
  return res;
}

/* ---------- File encryption, app lock, privacy, health check ---------- */
const b64enc = buf => { const u = new Uint8Array(buf); let x = ""; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(x); };
const b64dec = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
async function deriveKey(pass, salt){
  const k = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2", salt, iterations:250000, hash:"SHA-256"}, k, {name:"AES-GCM", length:256}, false, ["encrypt", "decrypt"]);
}
async function encryptText(plain, pass){
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), key = await deriveKey(pass, salt);
  const ct = await crypto.subtle.encrypt({name:"AES-GCM", iv}, key, enc.encode(plain));
  return JSON.stringify({enc:"sv1", kdf:"pbkdf2-sha256-250000", cipher:"aes-256-gcm", s:b64enc(salt), iv:b64enc(iv), ct:b64enc(ct)});
}
async function decryptText(json, pass){
  const o = JSON.parse(json), key = await deriveKey(pass, b64dec(o.s));
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM", iv:b64dec(o.iv)}, key, b64dec(o.ct)));
}
function askPass(title, confirmToo){
  return new Promise(res => {
    let done = false;
    openSheet(`<h3>${title}</h3><label>Passphrase</label><input id="ph1" type="password" autocomplete="off" maxlength="100">
      ${confirmToo ? `<label>Type it again</label><input id="ph2" type="password" autocomplete="off" maxlength="100"><div class="note">Use at least 8 characters. The app does not keep this passphrase, and nobody can recover the file without it.</div>` : ""}
      <div class="err" id="phErr"></div><button class="btn" id="phOk">Continue</button><button class="btn alt sm" id="phNo">Cancel</button>`, () => { if (!done) res(null); });
    $("#phNo").onclick = () => closeSheet();
    $("#phOk").onclick = () => {
      const a = $("#ph1").value;
      if (confirmToo && a.length < 8) return $("#phErr").textContent = "Use at least 8 characters.";
      if (confirmToo && a !== $("#ph2").value) return $("#phErr").textContent = "The two passphrases do not match.";
      if (!a) return $("#phErr").textContent = "Enter the passphrase.";
      done = true; closeSheet(); res(a);
    };
  });
}
async function protectText(name, text){
  if (!S.encFiles) return {name, text};
  const pass = await askPass("Encrypt this file", true); if (pass === null) return null;
  return {name:name + ".svenc", text:await encryptText(text, pass)};
}
async function readFileText(file){
  let t = await file.text();
  if (t.trimStart().startsWith('{"enc":"sv1"')) {
    const pass = await askPass("This file is encrypted", false); if (pass === null) throw "cancel";
    try { t = await decryptText(t.trim(), pass); } catch { toast("Wrong passphrase, or the file is damaged"); throw "cancel"; }
  }
  return t;
}
/* app lock and recent-apps cover */
let hiddenAt = 0;
function showLock(){
  const ids = people().filter(hasPin); if (!ids.length) return;
  const L = $("#lock"); L.hidden = false;
  L.innerHTML = `<div class="lockbox"><div class="lock-mark"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M9 10V7a4 4 0 0 1 8 0v3"/></svg></div><h3>${esc(S.title)} is locked</h3>
    <p class="muted" style="text-align:center;margin-bottom:4px">Enter your password to continue.</p>
    <label for="lkWho">Who is unlocking?</label><select id="lkWho">${ids.map(p => `<option value="${p}">${esc(nameOf(p))}</option>`).join("")}</select>
    <label for="lkPw">Password</label><input id="lkPw" type="password" class="pin" autocomplete="off" maxlength="40"><div class="err" id="lkErr"></div>
    <button class="btn" id="lkOk">Unlock</button></div>`;
  $("#lkPw").focus();
  $("#lkOk").onclick = async () => {
    const p = $("#lkWho").value, v = $("#lkPw").value, err = $("#lkErr");
    if (lockSecs(p)) return err.textContent = `Too many wrong tries. Wait ${lockSecs(p)} seconds.`;
    try {
      if (await verifySecret(p, "pin", v)) { if (!A(p).cp) await setCp(p, v); L.hidden = true; L.innerHTML = ""; hiddenAt = 0; }
      else err.textContent = lockSecs(p) ? "Too many wrong tries. Locked for 1 minute." : "That password is not correct.";
    } catch { err.textContent = "Open the app from the same address you set the password on."; }
  };
  $("#lkPw").onkeydown = e => { if (e.key === "Enter") $("#lkOk").click(); };
}
function checkLock(force){
  const m = Number(S.lockMin) || 0; if (!m || !people().some(hasPin)) return;
  if (force || (hiddenAt && Date.now() - hiddenAt >= m * 6e4)) showLock();
}
document.addEventListener("visibilitychange", () => {
  const c = $("#cover");
  if (document.hidden) { hiddenAt = Date.now(); if (S.cover !== false && c) c.style.display = "flex"; }
  else { if (c) c.style.display = "none"; checkLock(); }
});
/* undo bar */
let undoT;
function undoBar(msg, fn){
  let u = $("#undo"); if (!u) { u = document.createElement("div"); u.id = "undo"; u.setAttribute("role", "status"); document.body.appendChild(u); }
  u.innerHTML = `<span>${esc(msg)}</span><button type="button" id="undoBtn">Undo</button>`; u.classList.add("show"); clearTimeout(undoT);
  $("#undoBtn").onclick = async () => { u.classList.remove("show"); clearTimeout(undoT); await fn(); };
  undoT = setTimeout(() => u.classList.remove("show"), 7000);
}
/* error log */
async function logErr(m){ try { const cur = ((await getAll("kv")).find(x => x.k === "errlog") || {v:[]}).v; cur.unshift({ts:Date.now(), m:String(m).slice(0, 200)}); await put("kv", {k:"errlog", v:cur.slice(0, 50)}); } catch {} }
window.addEventListener("error", e => logErr((e.message || "Error") + (e.lineno ? " @" + e.lineno : "")));
window.addEventListener("unhandledrejection", e => logErr("Promise: " + ((e.reason && e.reason.message) || e.reason)));
/* accessibility helpers */
function a11y(root){
  if (!root) return; let n = 0;
  root.querySelectorAll("label:not([for])").forEach(l => {
    const e = l.nextElementSibling, t = e && (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? e : e.querySelector && e.querySelector("input,select,textarea"));
    if (t) { if (!t.id) t.id = "f" + (++n) + Math.random().toString(36).slice(2, 5); l.htmlFor = t.id; }
  });
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#sheetBg").classList.contains("show")) closeSheet(); });
/* data health check */
async function healthChecks(){
  const out = [], add = (st, t, d) => out.push({st, t, d});
  const bal = net(TX), planSum = r2(PLANS.reduce((x, p) => x + planBal(p.name), 0));
  add(Math.abs(bal - planSum) < 0.005 ? "ok" : "fail", "Plan balances add up to total savings", `Total ${money(bal)}, plans ${money(planSum)}`);
  const orphan = TX.filter(t => !PLANS.some(p => p.name === t.cat)).length; add(orphan ? "fail" : "ok", "Every entry belongs to a plan", orphan ? orphan + " entries have no plan" : "All entries matched");
  const bad = TX.filter(t => !(t.amount > 0) || Math.abs(t.amount * 100 - Math.round(t.amount * 100)) > 1e-6).length; add(bad ? "fail" : "ok", "Amounts are valid centavo values", bad ? bad + " invalid" : "All positive with 2 decimals");
  const uids = new Set(TX.map(t => t.uid)); add(uids.size === TX.length ? "ok" : "warn", "No duplicate entry IDs", `${TX.length - uids.size} duplicates among ${TX.length} entries`);
  const xs = {}; TX.filter(t => t.type === "Transfer").forEach(t => { (xs[t.xid || "x" + t.id] = xs[t.xid || "x" + t.id] || []).push(t); });
  const sumDir = (g, d) => r2(g.filter(x => x.dir === d).reduce((s, x) => s + x.amount, 0));
  const badX = Object.values(xs).filter(g => {
    const io = sumDir(g, "out"), ii = sumDir(g, "in");
    return !g.some(x => x.dir === "out") || !g.some(x => x.dir === "in") || Math.abs(io - ii) > 0.005;
  }).length; add(badX ? "fail" : "ok", "Moves between plans are paired", badX ? badX + " unpaired" : "Every move has an in and an out");
  const noEnv = TX.filter(t => t.type === "Withdrawal" && t.wid && !envOf(t.wid)).length; add(noEnv ? "fail" : "ok", "Withdrawals have their spending envelope", noEnv ? noEnv + " missing" : "All present");
  const envBad = ENV.filter(e => Math.abs(r2(TX.filter(t => t.wid === e.uid && t.type === "Withdrawal").reduce((x, t) => x + t.amount, 0)) - e.total) > 0.005).length; add(envBad ? "fail" : "ok", "Envelope totals match their withdrawals", envBad ? envBad + " differ" : "All match");
  const retBad = ENV.filter(e => Math.abs(r2(TX.filter(t => t.wid === e.uid && t.ret).reduce((x, t) => x + t.amount, 0)) - envRets(e)) > 0.005).length; add(retBad ? "fail" : "ok", "Returned money matches its deposits", retBad ? retBad + " differ" : "All match");
  const open = ENV.filter(e => envState(e) !== "ok").length; add(open ? "warn" : "ok", "Envelopes balanced and receipts in", open ? open + " need attention" : "All balanced");
  const ch = await chainStatus(); add(ch.ok ? "ok" : "fail", "Security log chain", ch.ok ? `${ch.n} protected entries intact` : `Broken at entry #${ch.bad}`);
  const rc = await getAll("rcpt"); let badP = 0; for (const r of rc) if (await fprint(r.data) !== r.hash) badP++; add(badP ? "fail" : "ok", "Receipt photos match their fingerprints", `${rc.length} checked${badP ? ", " + badP + " changed" : ""}`);
  const bk = await getAll("bak"); let badB = 0; for (const b of bk) if (b.h && await fprint(b.data) !== b.h) badB++; add(!bk.length ? "warn" : badB ? "fail" : "ok", "Automatic backups are readable", !bk.length ? "None yet" : `${bk.length} checked${badB ? ", " + badB + " damaged" : ""}`);
  const age = S.bakLast ? Math.floor((Date.now() - S.bakLast) / 864e5) : null; add(age === null || age > 14 ? "warn" : "ok", "Recent automatic backup", age === null ? "None yet" : age + " days ago");
  const cage = S.copyLast ? Math.floor((Date.now() - S.copyLast) / 864e5) : null; add(cage === null || cage > 35 ? "warn" : "ok", "A copy is saved outside the app", cage === null ? "Never. Save one from Home or Settings." : cage + " days ago");
  add(people().every(hasPin) ? "ok" : "warn", "Everyone has a password", people().every(hasPin) ? "Yes" : "Someone has not set one yet");
  add(people().every(p => A(p).ans) ? "ok" : "warn", "Everyone has a cognitive password", people().every(p => A(p).ans) ? "Yes" : "Someone has not set one yet");
  const pers = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
  add(pers ? "ok" : "warn", "The browser will keep your data", pers === null ? "Unknown" : pers ? "Protected from automatic clearing" : "Not guaranteed. Install the app and keep copies outside it.");
  add(window.isSecureContext ? "ok" : "fail", "Secure connection", window.isSecureContext ? "HTTPS or local" : "Not secure. Passwords and encryption need HTTPS.");
  add(navigator.serviceWorker && navigator.serviceWorker.controller ? "ok" : "warn", "Works offline", navigator.serviceWorker && navigator.serviceWorker.controller ? "Yes" : "Not active yet. Reload once.");
  const errs = ((await getAll("kv")).find(x => x.k === "errlog") || {v:[]}).v; add(errs.length ? "warn" : "ok", "No recent app errors", errs.length ? `${errs.length} recorded. Latest: ${errs[0].m}` : "None recorded");
  return out;
}
async function healthSheet(){
  openSheet(`<h3>Data health check</h3><div class="muted">Checking…</div>`);
  const r = await healthChecks(), c = {ok:0, warn:0, fail:0}; r.forEach(x => c[x.st]++);
  S.healthLast = {ts:Date.now(), ...c}; await saveSettings(); await logSec("health", "", `${c.ok} passed, ${c.warn} to review, ${c.fail} failed`);
  openSheet(`<h3>Data health check</h3><div class="sheet-lead">${c.ok} passed · ${c.warn} to review · ${c.fail} failed</div>
    ${r.map(x => `<div class="sec health-row"><span class="status-dot ${x.st}"></span><div class="grow"><b>${esc(x.t)}</b><div class="muted">${esc(x.d)}</div></div></div>`).join("")}
    <button class="btn alt sm" id="hcCopy">Copy report</button><button class="btn sm" onclick="closeSheet()">Close</button>`);
  $("#hcCopy").onclick = async () => { const txt = `Savings Tracker ${APP_VERSION} health check ${new Date().toLocaleString("en-PH")}\n` + r.map(x => `${x.st.toUpperCase()}: ${x.t} (${x.d})`).join("\n"); try { await navigator.clipboard.writeText(txt); toast("Report copied"); } catch { toast("Could not copy"); } };
}
/* privacy notice and data inventory */
async function privacySheet(){
  const [rc, bk, sc] = [await getAll("rcpt"), await getAll("bak"), await getAll("sec")], kb = Math.round(rc.reduce((x, r) => x + r.data.length, 0) / 1024);
  openSheet(`<h3>Privacy and your data</h3>
    <div class="muted">Everything stays on this device, in this browser's storage. There is no account and no server. Nothing is sent anywhere unless you export, share or sync a file yourself.</div>
    <div class="kv"><span class="muted">Entries</span><b>${TX.length}</b></div><div class="kv"><span class="muted">Plans</span><b>${PLANS.length}</b></div>
    <div class="kv"><span class="muted">People</span><b>${(S.ids || []).length}</b></div><div class="kv"><span class="muted">Receipt photos</span><b>${rc.length} (${kb} KB)</b></div>
    <div class="kv"><span class="muted">Security log entries</span><b>${sc.length}</b></div><div class="kv"><span class="muted">Backups kept on this phone</span><b>${bk.length}</b></div>
    <h3 class="sheet-sub">What is protected</h3>
    <div class="muted">Passwords and cognitive answers are stored only as slow salted hashes, plus a per-character check used for withdrawals. Receipt photos have their location data removed. Backup and sync files can be encrypted with your own passphrase.</div>
    <h3 class="sheet-sub">Your choices</h3>
    <div class="muted">Export everything any time (Settings, Your data). Delete old receipt photos in Settings. Erase all data removes everything, but a safety backup is kept in Automatic backups until you delete it there. Clearing the browser's site data also removes everything, including backups kept on the phone.</div>
    <button class="btn" onclick="closeSheet()">Close</button>`);
}
async function purgePhotos(days){
  const cut = Date.now() - days * 864e5, old = (await getAll("rcpt")).filter(r => r.ts < cut);
  if (!old.length) return toast("No photos that old");
  if (!confirm(`Delete ${old.length} receipt photo(s) older than ${days} days? The receipt records and fingerprints stay. Only the pictures are removed.`)) return;
  if (!(await requireAuth(people(), "Approve deleting receipt photos", `${old.length} photos will be permanently deleted.`, {setup:false}))) return toast("Cancelled");
  for (const r of old) await del("rcpt", r.id);
  await logSec("photos_purged", "", `${old.length} receipt photos older than ${days} days deleted`); toast("Photos deleted"); renderMore();
}

