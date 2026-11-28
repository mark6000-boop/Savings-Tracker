(function () {
    "use strict";
    var app = window.SavingsTracker;
    if (!app || !document.getElementById("settingsAccordions")) return;
    var currency = document.getElementById("currencySymbol");
    function addSecurityEvent(text) { app.data.securityLog.unshift({ at: new Date().toISOString(), event: text }); }
    function renderMembers() {
        var members = app.data.members;
        document.getElementById("peopleSummary").textContent = app.activeMembers().length + " active member" + (app.activeMembers().length === 1 ? "" : "s");
        document.getElementById("settingsMembers").innerHTML = members.map(function (member) {
            return '<div class="member-row" data-member-row="' + app.escapeHtml(member.id) + '"><span class="member-avatar" aria-hidden="true">' + app.escapeHtml(member.avatar || "👤") + '</span><input class="member-name" data-member-name="' + app.escapeHtml(member.id) + '" value="' + app.escapeHtml(member.name) + '" maxlength="80" aria-label="Rename ' + app.escapeHtml(member.name) + '"><input type="color" data-member-color="' + app.escapeHtml(member.id) + '" value="' + app.escapeHtml(member.color || "#2EE6C5") + '" aria-label="' + app.escapeHtml(member.name) + ' accent color"><div class="member-actions"><select data-member-avatar="' + app.escapeHtml(member.id) + '" aria-label="' + app.escapeHtml(member.name) + ' avatar">' + ["🐷", "🐱", "🐶", "🐰", "🦊", "🐼", "🐻", "🦄", "🌻", "⭐"].map(function (avatar) { return '<option value="' + avatar + '" ' + (avatar === member.avatar ? "selected" : "") + '>' + avatar + '</option>'; }).join("") + '</select><button type="button" class="button-secondary" data-toggle-active="' + app.escapeHtml(member.id) + '">' + (member.active === false ? "Inactive" : "Active") + '</button></div></div>';
        }).join("") || '<p class="muted">No members configured. Run the setup assistant to add a saver.</p>';
        var ready = members.filter(function (member) { return !!member.passwordHash; }).length;
        var active = app.activeMembers().length;
        var quorum = active >= 3 ? "70% quorum" : (active === 2 ? "both required" : "1-person approval");
        document.getElementById("securitySummary").textContent = ready + " of " + members.length + " passwords set • " + quorum;
        document.getElementById("goalSummary").textContent = "Main goal: " + app.money(app.data.settings.goal || 0);
        var theme = app.data.settings.theme || "teal";
        document.querySelectorAll("#settingsThemes .theme-swatch").forEach(function (button) { button.classList.toggle("is-selected", button.dataset.theme === theme); });
        document.querySelectorAll("#settingsMode [data-mode]").forEach(function (button) { button.classList.toggle("is-active", button.dataset.mode === (app.data.settings.mode || "dark")); });
        document.getElementById("appearanceSummary").textContent = theme.charAt(0).toUpperCase() + theme.slice(1) + " • " + (app.data.settings.mode || "dark").charAt(0).toUpperCase() + (app.data.settings.mode || "dark").slice(1) + " Mode • " + (app.data.settings.motion || "full").charAt(0).toUpperCase() + (app.data.settings.motion || "full").slice(1) + " Motion";
        document.getElementById("appTitle").value = app.data.settings.appTitle || "Savings Tracker";
        document.getElementById("mainGoal").value = Number(app.data.settings.goal) || 0;
        currency.value = app.data.settings.currency || "₱";
        document.getElementById("motionSetting").value = app.data.settings.motion || "full";
        document.getElementById("securityMembers").innerHTML = members.map(function (member) {
            return '<div class="member-row"><div class="member-identity"><span aria-hidden="true">' + app.escapeHtml(member.avatar || "👤") + '</span><span class="member-name" title="' + app.escapeHtml(member.name) + '">' + app.escapeHtml(member.name) + '</span></div><span class="muted">' + (member.passwordHash ? "Password set" : "Not set") + '</span><button type="button" class="button-secondary" data-password="' + app.escapeHtml(member.id) + '">' + (member.passwordHash ? "Change" : "Set up") + '</button></div>';
        }).join("") || '<p class="muted">No members configured.</p>';
    }
    function changePassword(member) {
        var first = window.prompt("Set a password for " + member.name + " (at least 4 characters):");
        if (first === null) return;
        if (first.length < 4) return app.toast("Use at least 4 characters.", true);
        var confirm = window.prompt("Type the password again:");
        if (confirm === null) return;
        if (first !== confirm) return app.toast("The passwords do not match.", true);
        var wasSet = !!member.passwordHash;
        app.hashPassword(first).then(function (secret) {
            Object.assign(member, secret);
            addSecurityEvent(member.name + " password " + (wasSet ? "changed" : "set"));
            if (app.save()) { renderMembers(); app.toast("Password stored as a salted hash."); }
        }).catch(function (error) { app.toast(error.message || "Password setup failed.", true); });
    }
    function exportEncrypted() {
        if (!window.crypto || !crypto.subtle) return app.toast("Encrypted backup needs a modern browser with Web Crypto.", true);
        var passphrase = window.prompt("Create a backup passphrase (at least 8 characters). It cannot be recovered.");
        if (passphrase === null) return;
        if (passphrase.length < 8) return app.toast("Use at least 8 characters for the backup passphrase.", true);
        var salt = crypto.getRandomValues(new Uint8Array(16));
        var iv = crypto.getRandomValues(new Uint8Array(12));
        crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]).then(function (baseKey) {
            return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: 250000, hash: "SHA-256" }, baseKey, { name: "AES-GCM", length: 256 }, false, ["encrypt"]).then(function (key) {
                var plain = new TextEncoder().encode(JSON.stringify(app.data));
                return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, plain);
            });
        }).then(function (encrypted) {
            var toBase64 = function (bytes) {
                var view = new Uint8Array(bytes);
                var binary = "";
                for (var offset = 0; offset < view.length; offset += 0x8000) {
                    binary += String.fromCharCode.apply(null, view.subarray(offset, offset + 0x8000));
                }
                return btoa(binary);
            };
            var payload = { format: "savings-tracker-encrypted-v1", kdf: "PBKDF2-SHA256-250000", cipher: "AES-GCM-256", salt: toBase64(salt), iv: toBase64(iv), data: toBase64(encrypted) };
            var link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: "application/json" }));
            link.download = "savings-tracker-backup.json"; link.click(); URL.revokeObjectURL(link.href);
            app.toast("Encrypted backup exported.");
        }).catch(function () { app.toast("Backup encryption failed. No file was exported.", true); });
    }
    function importEncrypted(file) {
        file.text().then(function (text) {
            var payload = JSON.parse(text);
            if (payload.format !== "savings-tracker-encrypted-v1") throw new Error("This is not a supported encrypted backup.");
            var passphrase = window.prompt("Enter the backup passphrase:");
            if (passphrase === null) return null;
            var fromBase64 = function (value) { return Uint8Array.from(atob(value), function (char) { return char.charCodeAt(0); }); };
            return crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]).then(function (baseKey) {
                return crypto.subtle.deriveKey({ name: "PBKDF2", salt: fromBase64(payload.salt), iterations: 250000, hash: "SHA-256" }, baseKey, { name: "AES-GCM", length: 256 }, false, ["decrypt"]).then(function (key) {
                    return crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(payload.iv) }, key, fromBase64(payload.data));
                });
            }).then(function (plain) {
                var restored = JSON.parse(new TextDecoder().decode(plain));
                if (!restored || !Array.isArray(restored.members) || !Array.isArray(restored.transactions)) throw new Error("Backup data is incomplete.");
                if (!window.confirm("Import this backup and replace the current local workspace?")) return null;
                Object.keys(app.data).forEach(function (key) { delete app.data[key]; });
                Object.assign(app.data, restored);
                if (!app.save()) throw new Error("The backup could not be stored in this browser.");
                renderMembers();
                app.toast("Backup restored.");
                return null;
            });
        }).catch(function (error) { app.toast(error.message || "The passphrase is wrong or the backup is damaged.", true); });
    }
    function healthCheck() {
        var total = app.net();
        var byPlan = app.data.plans.reduce(function (sum, plan) { return sum + app.net(app.data.transactions.filter(function (tx) { return tx.plan === plan.name; })); }, 0);
        var precision = app.data.transactions.every(function (tx) { return Number.isFinite(Number(tx.amount)) && Math.round(Number(tx.amount) * 100) === Number(tx.amount) * 100; });
        var summary = ["Transactions: " + app.data.transactions.length, "Savings total: " + app.money(total), "Plan totals: " + app.money(byPlan), "Cent precision: " + (precision ? "valid" : "review needed"), "Members: " + app.data.members.length, "Schedules: " + app.data.schedules.length].join("\n");
        document.getElementById("settingsFeedback").textContent = summary;
        app.toast("Financial health check complete.");
    }
    document.getElementById("addSettingsMember").addEventListener("click", function () {
        if (app.data.members.length >= 10) return app.toast("A workspace can have at most 10 members.", true);
        var name = window.prompt("New member name:");
        if (!name || !name.trim()) return;
        app.data.members.push({ id: "member-" + Date.now().toString(36), name: name.trim(), color: "#2EE6C5", avatar: "👤", active: true });
        addSecurityEvent(name.trim() + " added to workspace");
        if (app.save()) renderMembers();
    });
    document.getElementById("settingsMembers").addEventListener("change", function (event) {
        var id = event.target.dataset.memberName || event.target.dataset.memberColor || event.target.dataset.memberAvatar;
        if (!id) return;
        var member = app.data.members.find(function (item) { return item.id === id; });
        if (event.target.dataset.memberName) member.name = event.target.value.trim() || member.name;
        if (event.target.dataset.memberColor) member.color = event.target.value;
        if (event.target.dataset.memberAvatar) member.avatar = event.target.value;
        app.save(); renderMembers();
    });
    document.getElementById("settingsMembers").addEventListener("click", function (event) {
        var button = event.target.closest("[data-toggle-active]");
        if (!button) return;
        var member = app.data.members.find(function (item) { return item.id === button.dataset.toggleActive; });
        if (member.active !== false && app.activeMembers().length <= 1) return app.toast("At least one member must remain active.", true);
        member.active = member.active === false;
        addSecurityEvent(member.name + (member.active ? " activated" : " made inactive"));
        app.save(); renderMembers();
    });
    document.getElementById("securityMembers").addEventListener("click", function (event) {
        var button = event.target.closest("[data-password]");
        if (!button) return;
        var member = app.data.members.find(function (item) { return item.id === button.dataset.password; });
        changePassword(member);
    });
    document.getElementById("settingsThemes").addEventListener("click", function (event) {
        var button = event.target.closest("[data-theme]");
        if (!button) return;
        app.data.settings.theme = button.dataset.theme;
        document.documentElement.dataset.theme = button.dataset.theme;
        renderMembers();
    });
    document.getElementById("settingsMode").addEventListener("click", function (event) {
        var button = event.target.closest("[data-mode]");
        if (!button) return;
        app.data.settings.mode = button.dataset.mode;
        document.documentElement.dataset.mode = button.dataset.mode;
        renderMembers();
    });
    document.getElementById("motionSetting").addEventListener("change", function (event) { app.data.settings.motion = event.target.value; document.documentElement.dataset.motion = event.target.value; renderMembers(); });
    document.getElementById("saveSettings").addEventListener("click", function () {
        app.data.settings.appTitle = document.getElementById("appTitle").value.trim() || "Savings Tracker";
        app.data.settings.goal = Number(document.getElementById("mainGoal").value) || 0;
        app.data.settings.currency = currency.value;
        app.data.settings.motion = document.getElementById("motionSetting").value;
        if (app.save()) { renderMembers(); document.getElementById("settingsSaveStatus").textContent = "Saved locally."; }
    });
    document.getElementById("viewSecurityLog").addEventListener("click", function () {
        var log = document.getElementById("securityLog");
        log.hidden = !log.hidden;
        log.innerHTML = app.data.securityLog.length ? app.data.securityLog.map(function (item) { return '<div class="summary-line"><span>' + app.escapeHtml(item.event) + '</span><small>' + app.escapeHtml(new Date(item.at).toLocaleString()) + '</small></div>'; }).join("") : '<p class="muted">No password or security events recorded.</p>';
    });
    document.getElementById("exportBackup").addEventListener("click", exportEncrypted);
    document.getElementById("importBackup").addEventListener("change", function (event) { if (event.target.files[0]) importEncrypted(event.target.files[0]); event.target.value = ""; });
    document.getElementById("runHealthCheck").addEventListener("click", healthCheck);
    document.getElementById("showPrivacy").addEventListener("click", function () { window.alert("Savings Tracker stores workspace data in this browser's local storage. No account or cloud service is used. Keep an encrypted backup passphrase safe; it cannot be recovered."); });
    document.getElementById("wipeData").addEventListener("click", function () {
        if (!window.confirm("Permanently erase all local transactions, members, schedules, and settings? Export an encrypted backup first if you need one.")) return;
        localStorage.removeItem("savingsTracker.workspace");
        window.location.href = "/Home/Index";
    });
    document.getElementById("rerunOnboarding").addEventListener("click", function () {
        if (!window.confirm("Rerun setup? Existing data stays on this device.")) return;
        app.data.onboardingComplete = false;
        app.save();
        app.postForm("/Onboarding/Reset", {}).then(function (response) {
            if (!response.ok) throw new Error("The server could not reset the setup state.");
            window.SavingsTracker.openOnboarding();
        }).catch(function (error) { app.toast(error.message || "Could not restart setup.", true); });
    });
    document.querySelectorAll(".accordion-card").forEach(function (item) {
        var summary = item.querySelector("summary");
        var hint = item.querySelector(".accordion-title em");
        summary.setAttribute("aria-expanded", String(item.open));
        item.addEventListener("toggle", function () {
            summary.setAttribute("aria-expanded", String(item.open));
            if (hint) hint.textContent = item.open ? "" : "Tap to expand";
        });
    });
    renderMembers();
}());
