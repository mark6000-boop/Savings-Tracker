using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace SavingsTracker.Models
{
    public class SettingsViewModel
    {
        [Required, StringLength(60)]
        public string AppTitle { get; set; }

        [Required, MinLength(1), MaxLength(10)]
        public IList<MemberSetupViewModel> Members { get; set; }

        [Required, RegularExpression("^(₱|\\$|€|£)$")]
        public string CurrencySymbol { get; set; }

        [Range(typeof(decimal), "0.00", "999999999.99")]
        public decimal MainSavingsGoal { get; set; }

        public string Theme { get; set; }
        public string Mode { get; set; }
        public string Motion { get; set; }
    }
}
