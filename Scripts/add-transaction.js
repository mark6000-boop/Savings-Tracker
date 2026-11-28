(function () {
    "use strict";
    var app = window.SavingsTracker;
    var form = document.getElementById("transactionForm");
    if (!app || !form) return;
    var selected = "all";
    var type = new URLSearchParams(window.location.search).get("type") === "Withdrawal" ? "Withdrawal" : "Deposit";
    var splitMode = "split";
    var cents = function (value) { return Math.round((Number(value) || 0) * 100); };
    var amountField = document.getElementById("transactionAmount");
    var errorBox = document.getElementById("transactionError");
    document.querySelector('label[for="transactionAmount"]').textContent = "Amount (" + (app.data.settings.currency || "₱") + ")";
    function activeMembers() { return app.activeMembers(); }
    function renderMembers() {
        var members = activeMembers();
        if (!members.length) {
            document.getElementById("memberSelector").innerHTML = '<p class="muted">Add an active member in Settings before saving.</p>';
            return;
        }
        if (!members.some(function (member) { return member.id === selected; }) && selected !== "all") selected = members[0].id;
        if (members.length < 2) selected = members[0].id;
        var options = members.length > 1 ? [{ id: "all", name: "Both / All", avatar: "👥" }].concat(members) : members;
        document.getElementById("memberSelector").innerHTML = options.map(function (member) {
            var active = selected === member.id;
            return '<button type="button" class="member-pill ' + (active ? "is-selected" : "") + '" data-member="' + app.escapeHtml(member.id) + '" aria-pressed="' + active + '" title="' + app.escapeHtml(member.name) + '"><span aria-hidden="true">' + app.escapeHtml(member.avatar || "👤") + '</span><span class="member-name">' + app.escapeHtml(member.name) + '</span></button>';
        }).join("");
    }
    function sync() {
        var amount = Number(amountField.value) || 0;
        var banner = document.getElementById("splitBanner");
        var button = document.getElementById("submitTransaction");
        document.querySelectorAll("#transactionType [data-type]").forEach(function (item) {
            var active = item.dataset.type === type;
            item.classList.toggle("is-active", active);
            item.setAttribute("aria-pressed", String(active));
        });
        button.textContent = type === "Withdrawal" ? "Verify & Withdraw 🔒" : "Save Deposit";
        button.classList.toggle("is-danger", type === "Withdrawal");
        banner.hidden = selected !== "all" || activeMembers().length < 2 || amount <= 0;
        if (!banner.hidden) {
            var count = activeMembers().length;
            var perPerson = splitMode === "split" ? Math.floor(cents(amount) / count) / 100 : amount;
            document.getElementById("splitDescription").textContent = splitMode === "split"
                ? "Splits " + app.money(perPerson) + " per person (" + count + " active members)"
                : "Each person deposits " + app.money(amount) + " (" + count + " active members)";
            banner.querySelectorAll("[data-split]").forEach(function (item) { item.classList.toggle("is-active", item.dataset.split === splitMode); });
        }
    }
    function challengePositions(length) {
        var first = Math.floor(Math.random() * length);
        var second = Math.floor(Math.random() * (length - 1));
        if (second >= first) second++;
        return [first, second].sort(function (a, b) { return a - b; });
    }
    function sha(value) {
        return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then(function (buffer) {
            return Array.prototype.map.call(new Uint8Array(buffer), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
        });
    }
    function authorizeWithdrawal(memberIds) {
        var members = memberIds.map(function (id) { return app.data.members.find(function (item) { return item.id === id; }); }).filter(Boolean);
        var quorum = members.length < 3 ? members.length : Math.round(members.length * 0.7);
        if (!members.every(function (member) { return member.characterChecks && member.passwordLength >= 4; })) {
            app.toast("Every approving member must set a password in Settings first.", true);
            return Promise.resolve(false);
        }
        var challenges = members.map(function (member) { return { member: member, positions: challengePositions(member.passwordLength) }; });
        var dialog = document.createElement("dialog");
        dialog.className = "app-modal withdrawal-challenge";
        dialog.setAttribute("aria-labelledby", "withdrawalChallengeTitle");
        dialog.innerHTML = '<h2 id="withdrawalChallengeTitle">Withdrawal approval</h2><p class="muted">At least ' + quorum + ' of ' + members.length + ' member' + (members.length === 1 ? "" : "s") + ' must enter their requested password characters.</p>' + challenges.map(function (challenge, index) {
            return '<label class="challenge-row"><span>' + app.escapeHtml(challenge.member.avatar || "👤") + ' ' + app.escapeHtml(challenge.member.name) + ': characters ' + challenge.positions.map(function (position) { return position + 1; }).join(" and ") + '</span><input type="password" inputmode="text" autocomplete="off" maxlength="2" data-challenge="' + index + '" aria-label="' + app.escapeHtml(challenge.member.name) + ' requested password characters"></label>';
        }).join("") + '<div class="form-error" data-challenge-error role="alert" hidden></div><div class="modal-actions"><button type="button" class="button-secondary" data-challenge-cancel>Cancel</button><button type="button" class="button-danger" data-challenge-submit>Verify withdrawal</button></div>';
        document.body.appendChild(dialog);
        var finish = function (result) { dialog.close(); dialog.remove(); resolve(result); };
        var resolve;
        var promise = new Promise(function (done) { resolve = done; });
        dialog.addEventListener("click", function (event) {
            if (event.target.closest("[data-challenge-cancel]")) return finish(false);
            if (!event.target.closest("[data-challenge-submit]")) return;
            var submit = dialog.querySelector("[data-challenge-submit]");
            submit.disabled = true;
            Promise.all(challenges.map(function (challenge, index) {
                var value = dialog.querySelector('[data-challenge="' + index + '"]').value;
                if (value.length !== 2) return false;
                return Promise.all(challenge.positions.map(function (position, slot) {
                    return sha(challenge.member.passwordSalt + "|" + (position + 1) + "|" + value[slot]).then(function (hash) { return hash === challenge.member.characterChecks[position]; });
                })).then(function (checks) { return checks.every(Boolean); });
            })).then(function (verified) {
                if (verified.filter(Boolean).length < quorum) {
                    dialog.querySelector("[data-challenge-error]").textContent = "Not enough approvals. Check the requested characters and try again.";
                    dialog.querySelector("[data-challenge-error]").hidden = false;
                    submit.disabled = false;
                    return;
                }
                app.data.securityLog.unshift({ at: new Date().toISOString(), event: "Withdrawal approved", approvals: verified.filter(Boolean).length });
                finish(true);
            }).catch(function () {
                dialog.querySelector("[data-challenge-error]").textContent = "Password verification failed. Ensure this page is served over HTTPS and try again.";
                dialog.querySelector("[data-challenge-error]").hidden = false;
                submit.disabled = false;
            });
        });
        dialog.addEventListener("cancel", function (event) { event.preventDefault(); finish(false); });
        dialog.showModal();
        dialog.querySelector("input").focus();
        return promise;
    }
    function selectedMembers() {
        return selected === "all" ? activeMembers() : activeMembers().filter(function (member) { return member.id === selected; });
    }
    function buildTransactions(amount, date, plan, note) {
        var members = selectedMembers();
        var result = [];
        if (selected === "all" && splitMode === "split") {
            var eachCents = Math.floor(cents(amount) / members.length);
            var remainder = cents(amount) - eachCents * members.length;
            members.forEach(function (member, index) { result.push({ member: member, amount: (eachCents + (index === 0 ? remainder : 0)) / 100 }); });
        } else members.forEach(function (member) { result.push({ member: member, amount: amount }); });
        return result.map(function (entry) { return { id: "tx-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), type: type, memberId: entry.member.id, amount: entry.amount, plan: plan, date: date, note: note, createdAt: Date.now() }; });
    }
    document.getElementById("memberSelector").addEventListener("click", function (event) {
        var button = event.target.closest("[data-member]");
        if (!button) return;
        selected = button.dataset.member;
        renderMembers();
        sync();
    });
    document.getElementById("transactionType").addEventListener("click", function (event) {
        var button = event.target.closest("[data-type]");
        if (!button) return;
        type = button.dataset.type;
        sync();
    });
    document.getElementById("splitBanner").addEventListener("click", function (event) {
        var button = event.target.closest("[data-split]");
        if (!button) return;
        splitMode = button.dataset.split;
        app.data.settings.splitMode = splitMode;
        app.save();
        sync();
    });
    amountField.addEventListener("input", sync);
    document.querySelectorAll("[data-add]").forEach(function (button) { button.addEventListener("click", function () { amountField.value = ((cents(amountField.value) + Number(button.dataset.add) * 100) / 100).toFixed(2); amountField.dispatchEvent(new Event("input", { bubbles: true })); amountField.focus(); }); });
    document.getElementById("clearAmount").addEventListener("click", function () { amountField.value = ""; document.getElementById("transactionNote").value = ""; sync(); amountField.focus(); });
    document.getElementById("backspaceAmount").addEventListener("click", function () { amountField.value = amountField.value.slice(0, -1); sync(); amountField.focus(); });
    document.querySelector(".suggestion-chips").addEventListener("click", function (event) { var chip = event.target.closest("[data-note]"); if (chip) document.getElementById("transactionNote").value = chip.dataset.note; });
    form.addEventListener("submit", function (event) {
        event.preventDefault();
        errorBox.hidden = true;
        var amount = Number(amountField.value);
        if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) { errorBox.textContent = "Enter an amount greater than zero with no more than 2 decimal places."; errorBox.hidden = false; amountField.focus(); return; }
        var members = selectedMembers();
        if (!members.length) { errorBox.textContent = "Choose an active member."; errorBox.hidden = false; return; }
        var approve = type === "Withdrawal" ? authorizeWithdrawal(members.map(function (member) { return member.id; })) : Promise.resolve(true);
        approve.then(function (authorized) {
            if (!authorized) return;
            var date = document.getElementById("transactionDate").value;
            var plan = document.getElementById("transactionPlan").value;
            var note = document.getElementById("transactionNote").value.trim();
            var memberIds = members.map(function (member) { return member.id; });
            var payload = { Type: type, Who: selected, Amount: amount.toFixed(2), Plan: plan, TransactionDate: date, Note: note, SplitEqually: selected === "all" && splitMode === "split" };
            memberIds.forEach(function (id, index) { payload["MemberIds[" + index + "]"] = id; });
            var submit = document.getElementById("submitTransaction");
            submit.disabled = true;
            app.postForm("/Transactions/Save", payload).then(function (response) {
                if (!response.ok) throw new Error(response.message || "The transaction was not accepted.");
                var previousTransactions = app.data.transactions;
                var transactions = buildTransactions(amount, date, plan, note);
                app.data.transactions = previousTransactions.concat(transactions);
                if (!app.save()) { app.data.transactions = previousTransactions; throw new Error("The transaction could not be saved in browser storage."); }
                app.toast(type === "Deposit" ? "Deposit saved locally." : "Withdrawal recorded.");
                window.location.href = "/Home/Index";
            }).catch(function (error) {
                errorBox.textContent = error.message || "Could not save this transaction.";
                errorBox.hidden = false;
                submit.disabled = false;
            });
        });
    });
    var dateInput = document.getElementById("transactionDate");
    var today = new Date();
    dateInput.value = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
    if (app.data.settings.splitMode) splitMode = app.data.settings.splitMode;
    document.querySelectorAll("#transactionType [data-type]").forEach(function (button) { if (button.dataset.type === type) button.classList.add("is-active"); });
    document.getElementById("transactionPlan").innerHTML = (app.data.plans.length ? app.data.plans : [{ name: "General" }]).map(function (plan) { return '<option>' + app.escapeHtml(plan.name) + '</option>'; }).join("");
    renderMembers();
    sync();
}());
