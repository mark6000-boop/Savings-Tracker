using System.Linq;
using System.Web.Mvc;
using SavingsTracker.Models;

namespace SavingsTracker.Controllers
{
    public class SchedulesController : Controller
    {
        [HttpPost]
        [ValidateAntiForgeryToken]
        public JsonResult Create(ScheduledDepositViewModel model)
        {
            if (model == null || !ModelState.IsValid)
                return Json(new { ok = false, message = "Check the schedule details and try again.", errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage) });

            return Json(new
            {
                ok = true,
                schedule = new
                {
                    model.Name,
                    model.TargetPlan,
                    nextDueDate = model.StartDueDate.ToString("yyyy-MM-dd"),
                    model.Frequency,
                    members = model.ParticipatingMembers,
                    expectedAmountPerMember = model.ExpectedAmountPerMember
                }
            });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public JsonResult Confirm(ConfirmScheduleViewModel model)
        {
            if (model == null || !ModelState.IsValid || model.Members.Any(m => m.Amount < 0m || (m.Deposited && m.Amount <= 0m)))
                return Json(new { ok = false, message = "Selected deposits must have a positive amount; skipped members may be zero." });

            return Json(new { ok = true, scheduleId = model.ScheduleId, confirmedMembers = model.Members.Count(m => m.Deposited) });
        }
    }
}
