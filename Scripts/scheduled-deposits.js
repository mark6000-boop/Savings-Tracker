(function () {
    "use strict";
    var app = window.SavingsTracker;
    if (!app) return;
    var modal = document.getElementById("confirmScheduleModal");
    var activeScheduleId = null;
    var confirmationReturnFocus = null;
    function todayKey() {
        var date = new Date();
        return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
    }
    function dueSchedules() {
        var today = todayKey();
        return app.data.schedules.filter(function (schedule) { return schedule.status === "Pending" && schedule.nextDueDate <= today; });
    }
    function renderBellAndBanner() {
        var due = dueSchedules();
        var count = document.getElementById("notificationCount");
        if (count) { count.textContent = due.length > 9 ? "9+" : String(due.length); count.hidden = due.length === 0; }
        var bell = document.getElementById("notificationBell");
        if (bell) bell.setAttribute("aria-label", due.length ? "Scheduled deposit alerts, " + due.length + " due" : "Scheduled deposit alerts");
        var banner = document.getElementById("scheduledDueBanner");
        if (banner) {
            banner.hidden = due.length === 0;
            if (due.length) document.getElementById("scheduledDueText").textContent = due.length + " schedule" + (due.length === 1 ? "" : "s") + " due. Confirm each member's deposit.";
        }
        var next = document.getElementById("homeNextDue");
        if (next) next.textContent = due.length ? due[0].name + " · " + due[0].nextDueDate : "None";
    }
    function selectedMembersMarkup() {
        return app.activeMembers().map(function (member) {
            return '<label class="member-pill"><input type="checkbox" value="' + app.escapeHtml(member.id) + '" checked><span aria-hidden="true">' + app.escapeHtml(member.avatar || "👤") + '</span><span class="member-name" title="' + app.escapeHtml(member.name) + '">' + app.escapeHtml(member.name) + '</span></label>';
        }).join("") || '<p class="muted">Add an active member in Settings first.</p>';
    }
    function advanceDate(dateString, frequency) {
        var date = new Date(dateString + "T12:00:00");
        if (frequency === "Weekly") date.setDate(date.getDate() + 7);
        else if (frequency === "Bi-weekly") date.setDate(date.getDate() + 14);
        else if (frequency === "Monthly") {
            var day = date.getDate();
            date.setDate(1);
            date.setMonth(date.getMonth() + 1);
            var last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
            date.setDate(Math.min(day, last));
        }
        return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
    }
    function renderSchedules() {
        var container = document.getElementById("scheduleList");
        if (!container) return;
        container.innerHTML = app.data.schedules.map(function (schedule) {
            var names = (schedule.members || []).map(function (id) { var member = app.data.members.find(function (item) { return item.id === id; }); return member ? member.name : "Removed member"; }).join(", ");
            var history = (schedule.history || []).slice().reverse().slice(0, 5).map(function (event) {
                return '<div>' + app.escapeHtml(event.date) + ' · ' + app.escapeHtml(event.memberName) + ' · ' + (event.status === "Paid" ? 'Paid ' + app.escapeHtml(app.money(event.amount)) : 'Missed · ' + app.escapeHtml(event.note)) + '</div>';
            }).join("");
            return '<article class="schedule-card"><div class="schedule-card-header"><div><b>' + app.escapeHtml(schedule.name) + '</b><div class="muted">' + app.escapeHtml(schedule.targetPlan) + ' · ' + app.escapeHtml(schedule.frequency) + ' · ' + (schedule.status === "Completed" ? 'Completed' : 'Next due ' + app.escapeHtml(schedule.nextDueDate)) + '</div></div><b>' + app.escapeHtml(app.money(schedule.amountPerMember)) + ' each</b></div><div class="muted">' + app.escapeHtml(names) + '</div>' + (history ? '<div class="schedule-history"><b>Recent history</b>' + history + '</div>' : '') + (schedule.status === "Pending" && schedule.nextDueDate <= todayKey() ? '<button type="button" class="button-primary confirm-due-schedule" data-schedule-id="' + app.escapeHtml(schedule.id) + '">Confirm due deposit</button>' : '') + '</article>';
        }).join("") || '<p class="muted">No schedules yet. Add one to set a due date.</p>';
    }
    function openConfirmation(scheduleId) {
        var schedule = app.data.schedules.find(function (item) { return item.id === scheduleId; });
        if (!schedule || schedule.status !== "Pending") return;
        confirmationReturnFocus = document.activeElement;
        activeScheduleId = schedule.id;
        document.getElementById("confirmScheduleSubtitle").textContent = schedule.name + " · " + schedule.nextDueDate + " · " + schedule.targetPlan;
        var members = (schedule.members || []).map(function (id) { return app.data.members.find(function (item) { return item.id === id; }); }).filter(Boolean);
        document.getElementById("scheduleMemberConfirmations").innerHTML = members.map(function (member, index) {
            return '<div class="scheduled-member-row"><label><input type="checkbox" data-confirm-member="' + app.escapeHtml(member.id) + '" checked><span>' + app.escapeHtml(member.avatar || "👤") + ' ' + app.escapeHtml(member.name) + '</span></label><input type="number" min="0" step="0.01" inputmode="decimal" data-confirm-amount="' + app.escapeHtml(member.id) + '" value="' + Number(schedule.amountPerMember).toFixed(2) + '" aria-label="' + app.escapeHtml(member.name) + ' deposited amount"></div>';
        }).join("") || '<p class="muted">No scheduled members are active. Update the schedule in Settings.</p>';
        document.getElementById("scheduleConfirmError").hidden = true;
        modal.hidden = false;
        modal.dataset.open = "true";
        var focus = modal.querySelector("input"); if (focus) focus.focus();
    }
    function closeConfirmation() {
        modal.hidden = true;
        modal.removeAttribute("data-open");
        activeScheduleId = null;
        if (confirmationReturnFocus && typeof confirmationReturnFocus.focus === "function") confirmationReturnFocus.focus();
        confirmationReturnFocus = null;
    }
    function makeSchedule(form) {
        var selected = Array.prototype.slice.call(form.querySelectorAll("#scheduleMembers input:checked")).map(function (input) { return input.value; });
        var amount = Number(document.getElementById("scheduleAmount").value);
        var name = document.getElementById("scheduleName").value.trim();
        var dueDate = document.getElementById("scheduleStart").value;
        var message = document.getElementById("scheduleFormError");
        if (!name || !dueDate || selected.length < 1 || selected.length > 10 || !Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
            message.textContent = "Add a name, due date, positive per-member amount with no more than 2 decimal places, and 1–10 participating members.";
            message.hidden = false;
            return;
        }
        message.hidden = true;
        var fields = { Name: name, TargetPlan: document.getElementById("schedulePlan").value, StartDueDate: dueDate, Frequency: document.getElementById("scheduleFrequency").value, ExpectedAmountPerMember: amount.toFixed(2) };
        selected.forEach(function (id, index) { fields["ParticipatingMembers[" + index + "]"] = id; });
        var button = document.getElementById("saveSchedule"); button.disabled = true;
        app.postForm("/Schedules/Create", fields).then(function (response) {
            if (!response.ok) throw new Error(response.message || "The schedule could not be saved.");
            var schedule = { id: "schedule-" + Date.now().toString(36), name: name, targetPlan: fields.TargetPlan, nextDueDate: dueDate, frequency: fields.Frequency, members: selected, amountPerMember: amount, status: "Pending", history: [] };
            app.data.schedules.push(schedule);
            if (!app.save()) { app.data.schedules.pop(); throw new Error("The schedule could not be saved in browser storage."); }
            form.reset();
            document.getElementById("scheduleStart").value = todayKey();
            form.hidden = true;
            renderSchedules();
            renderBellAndBanner();
            app.toast("Schedule saved locally.");
        }).catch(function (error) { message.textContent = error.message || "Could not save this schedule."; message.hidden = false; }).finally(function () { button.disabled = false; });
    }
    function confirmDeposits() {
        var schedule = app.data.schedules.find(function (item) { return item.id === activeScheduleId; });
        if (!schedule) return closeConfirmation();
        var members = (schedule.members || []).map(function (id) { return app.data.members.find(function (item) { return item.id === id; }); }).filter(Boolean);
        var fields = { ScheduleId: schedule.id };
        var candidates = [];
        members.forEach(function (member, index) {
            var checked = modal.querySelector('[data-confirm-member="' + member.id + '"]').checked;
            var amount = Number(modal.querySelector('[data-confirm-amount="' + member.id + '"]').value);
            if (checked && (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100)) {
                document.getElementById("scheduleConfirmError").textContent = "Enter a positive amount with no more than 2 decimal places, or uncheck that member.";
                document.getElementById("scheduleConfirmError").hidden = false;
                return;
            }
            fields["Members[" + index + "].MemberId"] = member.id;
            fields["Members[" + index + "].Deposited"] = checked;
            fields["Members[" + index + "].Amount"] = checked ? amount.toFixed(2) : "0.00";
            candidates.push({ member: member, checked: checked, amount: checked ? amount : 0 });
        });
        if (candidates.length !== members.length) return;
        var button = document.getElementById("submitScheduleConfirm"); button.disabled = true;
        app.postForm("/Schedules/Confirm", fields).then(function (response) {
            if (!response.ok) throw new Error(response.message || "The scheduled deposits could not be confirmed.");
            var previousTransactions = app.data.transactions.slice();
            var previousSchedule = JSON.parse(JSON.stringify(schedule));
            candidates.forEach(function (candidate) {
                if (candidate.checked) app.data.transactions.push({ id: "tx-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), type: "Deposit", memberId: candidate.member.id, amount: candidate.amount, plan: schedule.targetPlan, date: schedule.nextDueDate, note: "Scheduled: " + schedule.name, scheduleId: schedule.id, createdAt: Date.now() });
                schedule.history.push({ date: schedule.nextDueDate, memberId: candidate.member.id, memberName: candidate.member.name, status: candidate.checked ? "Paid" : "Missed", amount: candidate.amount, note: candidate.checked ? "Scheduled deposit confirmed" : "Missed scheduled deposit on " + schedule.nextDueDate });
            });
            if (schedule.frequency === "One-time") schedule.status = "Completed";
            else schedule.nextDueDate = advanceDate(schedule.nextDueDate, schedule.frequency);
            if (!app.save()) {
                app.data.transactions = previousTransactions;
                Object.assign(schedule, previousSchedule);
                throw new Error("The confirmation could not be saved in browser storage.");
            }
            closeConfirmation();
            renderSchedules();
            renderBellAndBanner();
            app.toast("Scheduled deposits confirmed. Missed members were recorded without changing balances.");
        }).catch(function (error) { document.getElementById("scheduleConfirmError").textContent = error.message || "Could not confirm these deposits."; document.getElementById("scheduleConfirmError").hidden = false; }).finally(function () { button.disabled = false; });
    }
    document.addEventListener("DOMContentLoaded", function () {
        var form = document.getElementById("scheduleForm");
        if (form) {
            document.getElementById("scheduleMembers").innerHTML = selectedMembersMarkup();
            var planSelect = document.getElementById("schedulePlan");
            if (app.data.plans.length) planSelect.innerHTML = app.data.plans.map(function (plan) { return '<option>' + app.escapeHtml(plan.name) + '</option>'; }).join("");
            document.getElementById("scheduleStart").value = todayKey();
            document.getElementById("toggleScheduleForm").addEventListener("click", function () { form.hidden = !form.hidden; if (!form.hidden) document.getElementById("scheduleName").focus(); });
            form.addEventListener("submit", function (event) { event.preventDefault(); makeSchedule(form); });
            document.getElementById("createPlan").addEventListener("click", function () {
                var nameInput = document.getElementById("newPlanName");
                var name = nameInput.value.trim();
                if (!name) { nameInput.focus(); return app.toast("Enter a plan name.", true); }
                if (app.data.plans.some(function (plan) { return plan.name.toLowerCase() === name.toLowerCase(); })) return app.toast("That plan already exists.", true);
                app.data.plans.push({ id: "plan-" + Date.now().toString(36), name: name, target: Number(document.getElementById("newPlanTarget").value) || 0 });
                app.save(); nameInput.value = ""; document.getElementById("newPlanTarget").value = ""; renderSchedules();
                var option = document.createElement("option"); option.textContent = name; document.getElementById("schedulePlan").appendChild(option);
            });
            document.addEventListener("click", function (event) { var target = event.target.closest(".confirm-due-schedule"); if (target) openConfirmation(target.dataset.scheduleId); });
        }
        if (modal) {
            document.getElementById("closeScheduleModal").addEventListener("click", closeConfirmation);
            document.getElementById("cancelScheduleConfirm").addEventListener("click", closeConfirmation);
            document.getElementById("submitScheduleConfirm").addEventListener("click", confirmDeposits);
            modal.addEventListener("click", function (event) { if (event.target === modal) closeConfirmation(); });
            modal.addEventListener("keydown", function (event) {
                if (event.key === "Escape") { event.preventDefault(); closeConfirmation(); return; }
                if (event.key !== "Tab") return;
                var controls = Array.prototype.slice.call(modal.querySelectorAll("button:not(:disabled),input:not(:disabled)"));
                if (!controls.length) return;
                if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus(); }
                else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus(); }
            });
        }
        var bell = document.getElementById("notificationBell");
        if (bell) bell.addEventListener("click", function () { var due = dueSchedules(); if (due.length) openConfirmation(due[0].id); else app.toast("No scheduled deposits are due."); });
        var homeButton = document.getElementById("openDueSchedules");
        if (homeButton) homeButton.addEventListener("click", function () { var due = dueSchedules(); if (due.length) openConfirmation(due[0].id); });
        renderSchedules();
        renderBellAndBanner();
    });
    document.addEventListener("workspace:changed", function () { renderSchedules(); renderBellAndBanner(); });
}());
