using System;
using System.Web;

namespace SavingsTracker.Services
{
    public sealed class WorkspaceSetupService : IWorkspaceSetupService
    {
        private const string SessionKey = "SavingsTracker.OnboardingComplete";
        private const string CookieName = "SavingsTracker.SetupComplete";

        public bool HasCompletedOnboarding(HttpContextBase context)
        {
            if (context == null) throw new ArgumentNullException("context");
            var inSession = context.Session != null && Equals(context.Session[SessionKey], true);
            var cookie = context.Request.Cookies[CookieName];
            return inSession || (cookie != null && cookie.Value == "1");
        }

        public void MarkOnboardingComplete(HttpContextBase context)
        {
            if (context == null) throw new ArgumentNullException("context");
            if (context.Session != null) context.Session[SessionKey] = true;
            var cookie = new HttpCookie(CookieName, "1")
            {
                HttpOnly = true,
                Secure = context.Request.IsSecureConnection,
                Expires = DateTime.UtcNow.AddYears(1),
                Path = "/"
            };
            context.Response.Cookies.Set(cookie);
        }

        public void ResetOnboarding(HttpContextBase context)
        {
            if (context == null) throw new ArgumentNullException("context");
            if (context.Session != null) context.Session.Remove(SessionKey);
            context.Response.Cookies.Set(new HttpCookie(CookieName, String.Empty)
            {
                HttpOnly = true,
                Secure = context.Request.IsSecureConnection,
                Expires = DateTime.UtcNow.AddDays(-1),
                Path = "/"
            });
        }
    }
}
