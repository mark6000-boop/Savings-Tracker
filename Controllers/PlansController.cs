using System.Web.Mvc;

namespace SavingsTracker.Controllers
{
    public class PlansController : Controller
    {
        [HttpGet]
        public ActionResult Index()
        {
            return View();
        }
    }
}
