using System.Web.Mvc;
using SavingsTracker.Services;

namespace SavingsTracker.Controllers
{
    public class OnboardingController : Controller
    {
        private readonly IWorkspaceSetupService _setupService;

        public OnboardingController() : this(new WorkspaceSetupService()) { }

        public OnboardingController(IWorkspaceSetupService setupService)
        {
            _setupService = setupService;
        }

        [HttpGet]
        public JsonResult Status()
        {
            return Json(new { hasCompletedOnboarding = _setupService.HasCompletedOnboarding(HttpContext) }, JsonRequestBehavior.AllowGet);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public JsonResult Complete(bool completed, string savingsMode, int memberCount)
        {
            if (!completed) return Json(new { ok = false, message = "Finish the setup steps before continuing." });
            if (memberCount < 1 || memberCount > 10 ||
                (savingsMode == "Solo" && memberCount != 1) ||
                (savingsMode == "Shared" && memberCount < 2) ||
                (savingsMode != "Solo" && savingsMode != "Shared"))
            {
                return Json(new { ok = false, message = "Choose Solo for one member or Shared for 2–10 members." });
            }

            _setupService.MarkOnboardingComplete(HttpContext);
            return Json(new { ok = true });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public JsonResult Reset()
        {
            _setupService.ResetOnboarding(HttpContext);
            return Json(new { ok = true });
        }
    }
}
