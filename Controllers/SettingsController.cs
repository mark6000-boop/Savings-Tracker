using System.Collections.Generic;
using System.Web.Mvc;
using SavingsTracker.Models;

namespace SavingsTracker.Controllers
{
    public class SettingsController : Controller
    {
        [HttpGet]
        public ActionResult Index()
        {
            return View(new SettingsViewModel
            {
                AppTitle = "Savings Tracker",
                Members = new List<MemberSetupViewModel>(),
                CurrencySymbol = "₱",
                MainSavingsGoal = 0m,
                Theme = "teal",
                Mode = "dark",
                Motion = "full"
            });
        }
    }
}
