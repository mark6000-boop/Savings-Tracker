using System.Linq;
using System.Web.Mvc;
using SavingsTracker.Models;

namespace SavingsTracker.Controllers
{
    public class TransactionsController : Controller
    {
        [HttpPost]
        [ValidateAntiForgeryToken]
        public JsonResult Save(AddTransactionViewModel model)
        {
            if (model == null || !ModelState.IsValid)
                return Json(new { ok = false, message = "Check the transaction details and try again.", errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage) });

            return Json(new
            {
                ok = true,
                transaction = new
                {
                    model.Type,
                    model.Who,
                    amount = model.Amount,
                    model.Plan,
                    date = model.TransactionDate.ToString("yyyy-MM-dd"),
                    model.Note,
                    memberIds = model.MemberIds ?? new string[0],
                    model.SplitEqually
                }
            });
        }
    }
}
