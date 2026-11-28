using System.Web;

namespace SavingsTracker.Services
{
    public interface IWorkspaceSetupService
    {
        bool HasCompletedOnboarding(HttpContextBase context);
        void MarkOnboardingComplete(HttpContextBase context);
        void ResetOnboarding(HttpContextBase context);
    }
}
