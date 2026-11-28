(function () {
    "use strict";
    var app = window.SavingsTracker;
    if (!app) return;
    var modal = document.getElementById("onboardingModal");
    if (!modal) return;
    var step = 1;
    var returnFocus = null;
    var colors = ["#2EE6C5", "#F472B6", "#A78BFA", "#FB923C", "#38BDF8", "#D6A278", "#F2706B", "#84CC16", "#60A5FA", "#FACC15"];
    var avatars = ["🐷", "🐱", "🐶", "🐰", "🦊", "🐼", "🐻", "🦄", "🌻", "⭐"];
    function digest(value) {
        return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then(function (buffer) {
            return Array.prototype.map.call(new Uint8Array(buffer), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
        });
    }
    function hashPassword(password) {
        if (!window.crypto || !crypto.subtle) return Promise.reject(new Error("Secure password setup requires a modern browser with Web Crypto enabled."));
        var bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        var salt = Array.prototype.map.call(bytes, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
        return crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]).then(function (key) {
            return crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 150000, hash: "SHA-256" }, key, 256);
        }).then(function (hash) {
            var full = Array.prototype.map.call(new Uint8Array(hash), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
            return Promise.all(password.split("").map(function (char, index) { return digest(salt + "|" + (index + 1) + "|" + char); })).then(function (checks) {
                return { passwordSalt: salt, passwordHash: full, passwordLength: password.length, characterChecks: checks };
            });
        });
    }
    app.hashPassword = hashPassword;
    function memberCount() { return modal.querySelectorAll(".setup-member").length; }
    function addMember(name, color, avatar, memberId, isActive) {
        if (memberCount() >= 10) return;
        var index = memberCount();
        var row = document.createElement("div");
        row.className = "setup-member";
        if (memberId) row.dataset.memberId = memberId;
        row.dataset.memberActive = isActive === false ? "false" : "true";
        row.innerHTML = '<input class="setup-name" maxlength="80" aria-label="Member ' + (index + 1) + ' name" placeholder="Name" value="' + app.escapeHtml(name || "") + '"><input class="setup-color" type="color" aria-label="Member ' + (index + 1) + ' accent color" value="' + (color || colors[index % colors.length]) + '"><select class="setup-avatar" aria-label="Member ' + (index + 1) + ' emoji avatar">' + avatars.map(function (item) { return '<option value="' + item + '" ' + (item === (avatar || avatars[index]) ? "selected" : "") + '>' + item + '</option>'; }).join("") + '</select><input class="setup-password password-field" type="password" minlength="4" maxlength="100" autocomplete="new-password" aria-label="' + app.escapeHtml(name || "Member " + (index + 1)) + ' withdrawal password" placeholder="Individual password (min 4 characters)"><button type="button" class="remove-member button-secondary" aria-label="Remove member ' + (index + 1) + '">Remove</button>';
        row.querySelector(".remove-member").addEventListener("click", function () { if (memberCount() > 1) { row.remove(); refreshMembers(); } });
        row.querySelector(".setup-name").addEventListener("input", function (event) { row.querySelector(".setup-password").setAttribute("aria-label", event.target.value + " withdrawal password"); });
        modal.querySelector("#onboardingMembers").appendChild(row);
        refreshMembers();
    }
    function refreshMembers() {
        modal.querySelectorAll(".setup-member").forEach(function (row, index) {
            row.querySelector(".setup-name").setAttribute("aria-label", "Member " + (index + 1) + " name");
            row.querySelector(".remove-member").disabled = memberCount() <= 1;
        });
        modal.querySelector("#addOnboardingMember").disabled = memberCount() >= 10;
        modal.querySelector("#quorumNotice").hidden = memberCount() < 3;
    }
    function showStep(next) {
        step = Math.max(1, Math.min(5, next));
        modal.querySelectorAll(".wizard-step").forEach(function (section) { section.hidden = Number(section.dataset.step) !== step; });
        modal.querySelector("#onboardingStatus").textContent = "Step " + step + " of 5";
        modal.querySelector("#onboardingProgress").style.width = (step * 20) + "%";
        modal.querySelector("#onboardingBack").hidden = step === 1;
        modal.querySelector("#onboardingNext").textContent = step === 5 ? "Start Saving" : "Next";
        var focus = modal.querySelector('.wizard-step[data-step="' + step + '"] input, .wizard-step[data-step="' + step + '"] button, .wizard-step[data-step="' + step + '"] select');
        if (focus) focus.focus({ preventScroll: true });
    }
    function setTheme(theme) {
        app.data.settings.theme = theme;
        document.documentElement.dataset.theme = theme;
        modal.querySelectorAll(".theme-swatch").forEach(function (button) { button.classList.toggle("is-selected", button.dataset.theme === theme); });
    }
    function open() {
        returnFocus = document.activeElement;
        var editor = modal.querySelector("#onboardingMembers");
        if (app.data.members.length) {
            editor.innerHTML = "";
            app.data.members.forEach(function (member) { addMember(member.name, member.color, member.avatar, member.id, member.active); });
            var mode = app.data.members.length === 1 ? "Solo" : "Shared";
            modal.querySelector('input[name="savingsMode"][value="' + mode + '"]').checked = true;
            modal.querySelector("#onboardingCurrency").value = app.data.settings.currency || "₱";
            modal.querySelector("#onboardingCurrencyPrefix").textContent = app.data.settings.currency || "₱";
            modal.querySelector("#onboardingGoal").value = Number(app.data.settings.goal) || 0;
            modal.querySelector("#onboardingPlan").value = app.data.plans[0] ? app.data.plans[0].name : "Emergency Fund";
            modal.querySelector('input[name="appearanceMode"][value="' + (app.data.settings.mode || "dark") + '"]').checked = true;
            modal.querySelector("#onboardingMotion").value = app.data.settings.motion || "full";
            setTheme(app.data.settings.theme || "teal");
        }
        modal.hidden = false;
        modal.dataset.open = "true";
        showStep(1);
    }
    function close() {
        modal.hidden = true;
        modal.removeAttribute("data-open");
        if (returnFocus && typeof returnFocus.focus === "function") returnFocus.focus();
        returnFocus = null;
    }
    function validateCurrentStep() {
        var error = modal.querySelector("#onboardingError");
        error.hidden = true;
        error.textContent = "";
        if (step === 2) {
            var mode = modal.querySelector('input[name="savingsMode"]:checked').value;
            var rows = Array.prototype.slice.call(modal.querySelectorAll(".setup-member"));
            if ((mode === "Solo" && rows.length !== 1) || (mode === "Shared" && rows.length < 2)) return showError(mode === "Solo" ? "Solo Saver needs exactly one member." : "Shared mode needs at least two members.");
            for (var i = 0; i < rows.length; i++) {
                if (!rows[i].querySelector(".setup-name").value.trim()) return showError("Enter a name for every member.", rows[i].querySelector(".setup-name"));
                if (rows[i].querySelector(".setup-password").value.length < 4) return showError("Every member password must contain at least 4 characters.", rows[i].querySelector(".setup-password"));
            }
        }
        if (step === 3) {
            var goal = Number(modal.querySelector("#onboardingGoal").value);
            if (!Number.isFinite(goal) || goal < 0 || Math.round(goal * 100) !== goal * 100) return showError("Enter a non-negative goal with no more than 2 decimal places.", modal.querySelector("#onboardingGoal"));
        }
        return true;
    }
    function showError(message, target) {
        var error = modal.querySelector("#onboardingError");
        error.textContent = message;
        error.hidden = false;
        if (target) target.focus();
        return false;
    }
    function finish() {
        var rows = Array.prototype.slice.call(modal.querySelectorAll(".setup-member"));
        var button = modal.querySelector("#onboardingNext");
        button.disabled = true;
        Promise.all(rows.map(function (row, index) {
            var name = row.querySelector(".setup-name").value.trim();
            return hashPassword(row.querySelector(".setup-password").value).then(function (secret) {
                return { id: row.dataset.memberId || "member-" + (index + 1), name: name, color: row.querySelector(".setup-color").value, avatar: row.querySelector(".setup-avatar").value, active: row.dataset.memberActive !== "false", passwordSalt: secret.passwordSalt, passwordHash: secret.passwordHash, passwordLength: secret.passwordLength, characterChecks: secret.characterChecks };
            });
        })).then(function (members) {
            var currency = modal.querySelector("#onboardingCurrency").value;
            var planName = modal.querySelector("#onboardingPlan").value.trim() || "Emergency Fund";
            app.data.settings = Object.assign({}, app.data.settings, { appTitle: "Savings Tracker", savingsMode: modal.querySelector('input[name="savingsMode"]:checked').value, currency: currency, goal: Number(modal.querySelector("#onboardingGoal").value) || 0, theme: document.documentElement.dataset.theme || "teal", mode: modal.querySelector('input[name="appearanceMode"]:checked').value, motion: modal.querySelector("#onboardingMotion").value });
            app.data.members = members;
            app.data.plans = app.data.plans.length ? app.data.plans : [{ id: "plan-" + Date.now(), name: planName, target: 0 }];
            app.data.onboardingComplete = true;
            if (!app.save()) throw new Error("Setup could not be saved in this browser.");
            return app.postForm("/Onboarding/Complete", { completed: true, savingsMode: app.data.settings.savingsMode, memberCount: members.length });
        }).then(function (response) {
            if (!response.ok) throw new Error(response.message || "The workspace setup was not confirmed by the server.");
            close();
            app.toast("Your savings workspace is ready.");
        }).catch(function (error) {
            showError(error.message || "Could not finish setup. Check your connection and try again.");
        }).finally(function () { button.disabled = false; });
    }
    modal.querySelector("#onboardingNext").addEventListener("click", function () {
        if (!validateCurrentStep()) return;
        if (step === 5) finish(); else showStep(step + 1);
    });
    modal.querySelector("#onboardingBack").addEventListener("click", function () { showStep(step - 1); });
    modal.querySelector("#addOnboardingMember").addEventListener("click", function () { addMember(); });
    modal.querySelectorAll('input[name="savingsMode"]').forEach(function (radio) {
        radio.addEventListener("change", function () {
            var target = radio.value === "Solo" ? 1 : 2;
            while (memberCount() < target) addMember();
            while (radio.value === "Solo" && memberCount() > 1) modal.querySelector(".setup-member:last-child").remove();
            refreshMembers();
        });
    });
    modal.querySelectorAll(".theme-swatch").forEach(function (button) { button.addEventListener("click", function () { setTheme(button.dataset.theme); }); });
    modal.querySelectorAll('input[name="appearanceMode"]').forEach(function (radio) { radio.addEventListener("change", function () { document.documentElement.dataset.mode = radio.value; }); });
    modal.querySelector("#onboardingMotion").addEventListener("change", function (event) { document.documentElement.dataset.motion = event.target.value; });
    modal.querySelector("#onboardingCurrency").addEventListener("change", function (event) { modal.querySelector("#onboardingCurrencyPrefix").textContent = event.target.value; });
    modal.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && modal.dataset.open !== "true") return;
        if (event.key !== "Tab") return;
        var items = Array.prototype.slice.call(modal.querySelectorAll("button:not(:disabled),input:not(:disabled),select:not(:disabled)")).filter(function (el) { return !el.closest("[hidden]"); });
        if (!items.length) return;
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1].focus(); }
        else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
    });
    window.SavingsTracker.openOnboarding = open;
    addMember("", colors[0], avatars[0]);
    document.addEventListener("DOMContentLoaded", function () {
        if (app.data.onboardingComplete && app.data.members.length) return;
        fetch("/Onboarding/Status", { credentials: "same-origin" }).then(function (response) {
            if (!response.ok) throw new Error("Could not check the setup state.");
            return response.json();
        }).then(function (status) { if (!status.hasCompletedOnboarding || !app.data.members.length) open(); })
            .catch(function () { open(); });
    });
}());
