(function () {
    "use strict";
    var app = window.SavingsTracker;
    var card = document.getElementById("reportSettings");
    if (!app || !card) return;
    var memberSelect = document.getElementById("reportMember");
    function updateMembers() {
        var selected = memberSelect.value || "all";
        memberSelect.innerHTML = '<option value="all">All members</option>' + app.activeMembers().map(function (member) { return '<option value="' + app.escapeHtml(member.id) + '">' + app.escapeHtml(member.name) + '</option>'; }).join("");
        memberSelect.value = app.activeMembers().some(function (member) { return member.id === selected; }) ? selected : "all";
    }
    function render() {
        var period = document.getElementById("reportPeriod").value;
        var who = memberSelect.value;
        var type = document.getElementById("reportType").value;
        var start = period === "month" ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime() : period === "30" ? Date.now() - 30 * 86400000 : 0;
        var rows = app.data.transactions.filter(function (tx) {
            var ts = new Date(tx.date + "T12:00:00").getTime();
            return ts >= start && (who === "all" || tx.memberId === who) && (type === "all" || tx.type === type);
        });
        var deposits = rows.filter(function (tx) { return tx.type === "Deposit"; }).reduce(function (sum, tx) { return sum + Number(tx.amount); }, 0);
        var withdrawals = rows.filter(function (tx) { return tx.type === "Withdrawal"; }).reduce(function (sum, tx) { return sum + Number(tx.amount); }, 0);
        document.getElementById("reportNet").textContent = app.money(deposits - withdrawals);
        document.getElementById("reportDeposits").textContent = app.money(deposits);
        document.getElementById("reportWithdrawals").textContent = app.money(withdrawals);
        document.getElementById("reportCount").textContent = String(rows.length);
        document.getElementById("reportFilterSummary").textContent = (period === "all" ? "All activity" : period === "month" ? "This month" : "Last 30 days") + " • " + (who === "all" ? "All members" : (app.data.members.find(function (member) { return member.id === who; }) || {}).name || "Member") + " • " + (type === "all" ? "All types" : type + "s");
        document.getElementById("reportEntries").innerHTML = rows.slice().sort(function (a, b) { return b.createdAt - a.createdAt; }).map(function (tx) {
            var member = app.data.members.find(function (item) { return item.id === tx.memberId; });
            return '<div class="summary-line"><span>' + app.escapeHtml(tx.date + " · " + (member ? member.name : "Member") + " · " + (tx.note || tx.plan)) + '</span><b>' + (tx.type === "Deposit" ? "+" : "−") + app.escapeHtml(app.money(tx.amount)) + '</b></div>';
        }).join("") || '<p class="empty-state">No entries match the selected filters.</p>';
    }
    document.getElementById("applyReportFilters").addEventListener("click", render);
    var summary = card.querySelector("summary");
    var hint = card.querySelector(".accordion-title em");
    summary.setAttribute("aria-expanded", String(card.open));
    card.addEventListener("toggle", function () { summary.setAttribute("aria-expanded", String(card.open)); hint.textContent = card.open ? "" : "Tap to filter"; });
    document.addEventListener("workspace:changed", function () { updateMembers(); render(); });
    updateMembers(); render();
}());
