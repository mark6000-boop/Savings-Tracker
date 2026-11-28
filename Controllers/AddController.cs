using System;
using System.Web.Mvc;
using SavingsTracker.Models;

namespace SavingsTracker.Controllers
{
    public class AddController : Controller
    {
        [HttpGet]
        public ActionResult Index()
        {
            return View(new AddTransactionViewModel { Type = "Deposit", Who = "all", Plan = "General", TransactionDate = DateTime.Today, CurrencySymbol = "₱" });
        }
    }
}
