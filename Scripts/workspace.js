(function () {
    "use strict";
    var KEY = "savingsTracker.workspace";
    var base = { version: 1, onboardingComplete: false, settings: { appTitle: "Savings Tracker", currency: "₱", goal: 0, theme: "teal", mode: "dark", motion: "full", splitMode: "split" }, members: [], plans: [], transactions: [], schedules: [], securityLog: [] };
    var data;
    function clone(value) { return JSON.parse(JSON.stringify(value)); }
    function load() {
        var raw = localStorage.getItem(KEY);
        if (!raw) return clone(base);
        var parsed = JSON.parse(raw);
        return Object.assign(clone(base), parsed, { settings: Object.assign({}, base.settings, parsed.settings || {}) });
    }
    try { data = load(); }
    catch (error) {
        data = clone(base);
        window.setTimeout(function () { window.alert("Savings Tracker could not read its saved local data. Export or restore a valid backup before making changes."); }, 0);
        console.error("Unable to parse the local workspace data", error);
    }
    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(data));
            applyAppearance();
            renderHeader();
            renderHome();
            document.dispatchEvent(new CustomEvent("workspace:changed"));
            return true;
        } catch (error) {
            toast("Could not save local data. Check available browser storage.", true);
            console.error("Unable to save the local workspace", error);
            return false;
        }
    }
    function applyAppearance() {
        var root = document.documentElement;
        root.dataset.theme = data.settings.theme || "teal";
        root.dataset.mode = data.settings.mode || "dark";
        root.dataset.motion = data.settings.motion || "full";
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = root.dataset.mode === "dark" ? "#111516" : "#F1F5F9";
    }
    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[ch]; });
    }
    function money(value) {
        var currency = data.settings.currency || "₱";
        return currency + (Number(value) || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function net(transactions) {
        var total = (transactions || data.transactions).reduce(function (sum, tx) { return sum + (tx.type === "Deposit" ? Number(tx.amount) : -Number(tx.amount)); }, 0);
        return Math.round(total * 100) / 100;
    }
    function activeMembers() { return data.members.filter(function (member) { return member.active !== false; }); }
    function renderHeader() {
        var title = document.getElementById("appBrandTitle");
        var subtitle = document.getElementById("memberSubtitle");
        if (title) title.textContent = data.settings.appTitle || "Savings Tracker";
        if (subtitle) subtitle.textContent = activeMembers().map(function (member) { return member.avatar + " " + member.name; }).join(" · ") || "Local-first savings";
    }
    function renderHome() {
        var total = net();
        var totalEl = document.getElementById("homeTotal");
        if (!totalEl) return;
        totalEl.textContent = money(total);
        document.getElementById("homeMemberCount").textContent = String(activeMembers().length);
        document.getElementById("homeTransactionCount").textContent = String(data.transactions.length);
        var balances = document.getElementById("homeMemberBalances");
        balances.innerHTML = activeMembers().map(function (member) {
            var amount = net(data.transactions.filter(function (tx) { return tx.memberId === member.id; }));
            return '<div class="balance-card"><b title="' + escapeHtml(member.name) + '">' + escapeHtml(member.avatar || "👤") + ' ' + escapeHtml(member.name) + '</b><small>' + escapeHtml(money(amount)) + '</small></div>';
        }).join("") || '<p class="muted">Complete setup to add members.</p>';
        var goal = Number(data.settings.goal) || 0;
        var pct = goal > 0 ? Math.max(0, Math.min(100, total / goal * 100)) : 0;
        document.getElementById("homeGoalLabel").textContent = goal > 0 ? money(total) + " of " + money(goal) : "No goal set";
        document.getElementById("homeGoalProgress").textContent = Math.round(pct) + "%";
        document.getElementById("homeGoalBar").style.width = pct + "%";
        document.getElementById("homeSubtext").textContent = data.transactions.length + " transaction" + (data.transactions.length === 1 ? "" : "s") + " logged";
        var plans = document.getElementById("homePlans");
        if (plans) plans.innerHTML = data.plans.map(function (plan) {
            var current = net(data.transactions.filter(function (tx) { return tx.plan === plan.name; }));
            var target = Number(plan.target) || 0;
            return '<div class="plan-line"><b>' + escapeHtml(plan.name) + '</b><span>' + escapeHtml(money(current)) + (target ? ' / ' + escapeHtml(money(target)) : '') + '</span></div>';
        }).join("") || '<p class="muted">Create a plan to start organizing savings.</p>';
        var recent = document.getElementById("homeRecentTransactions");
        if (recent) recent.innerHTML = data.transactions.slice().sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 6).map(function (tx) {
            var member = data.members.find(function (item) { return item.id === tx.memberId; });
            var positive = tx.type === "Deposit";
            return '<div class="summary-line"><span>' + escapeHtml((member ? member.avatar + " " + member.name : "Member") + " · " + (tx.note || tx.plan)) + '</span><b style="color:var(' + (positive ? "--accent-text" : "--danger-color") + ')">' + (positive ? "+" : "−") + escapeHtml(money(tx.amount)) + '</b></div>';
        }).join("") || '<p class="empty-state">No transactions yet. Add your first deposit.</p>';
        var deposits = data.transactions.filter(function (tx) { return tx.type === "Deposit"; }).reduce(function (sum, tx) { return sum + Number(tx.amount); }, 0);
        var withdrawals = data.transactions.filter(function (tx) { return tx.type === "Withdrawal"; }).reduce(function (sum, tx) { return sum + Number(tx.amount); }, 0);
        var dEl = document.getElementById("homeDeposits"); if (dEl) dEl.textContent = money(deposits);
        var wEl = document.getElementById("homeWithdrawals"); if (wEl) wEl.textContent = money(withdrawals);
    }
    function toast(message, error) {
        var target = document.getElementById("appToast");
        if (!target) { if (error) window.alert(message); return; }
        target.textContent = message;
        target.hidden = false;
        target.classList.toggle("is-error", !!error);
        window.clearTimeout(target._timer);
        target._timer = window.setTimeout(function () { target.hidden = true; }, 2800);
    }
    function token() {
        var input = document.querySelector('#antiForgeryHost input[name="__RequestVerificationToken"]');
        return input ? input.value : "";
    }
    function postForm(url, fields) {
        var form = new URLSearchParams();
        form.set("__RequestVerificationToken", token());
        Object.keys(fields || {}).forEach(function (key) {
            var value = fields[key];
            if (Array.isArray(value)) value.forEach(function (item) { form.append(key, item); });
            else if (value !== undefined && value !== null) form.set(key, String(value));
        });
        return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" }, body: form.toString() }).then(function (response) {
            if (!response.ok) throw new Error("The server could not validate this request. Reload and try again.");
            return response.json();
        });
    }
    window.SavingsTracker = { data: data, save: save, load: load, money: money, net: net, escapeHtml: escapeHtml, activeMembers: activeMembers, toast: toast, postForm: postForm, token: token, applyAppearance: applyAppearance, renderHome: renderHome };
    applyAppearance();
    document.addEventListener("DOMContentLoaded", function () { renderHeader(); renderHome(); });
    window.addEventListener("storage", function (event) {
        if (event.key !== KEY) return;
        try { data = load(); window.SavingsTracker.data = data; applyAppearance(); renderHeader(); renderHome(); document.dispatchEvent(new CustomEvent("workspace:changed")); }
        catch (error) { toast("A change from another tab could not be loaded.", true); }
    });
}());
