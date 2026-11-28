using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace SavingsTracker.Models
{
    public class OnboardingViewModel : IValidatableObject
    {
        [Required]
        [RegularExpression("^(Solo|Shared)$")]
        public string SavingsMode { get; set; }

        [Required]
        [RegularExpression("^(₱|\\$|€|£)$")]
        public string CurrencySymbol { get; set; }

        [Range(typeof(decimal), "0.00", "999999999.99")]
        public decimal MainSavingsGoal { get; set; }

        [StringLength(80)]
        public string FirstPlanName { get; set; }

        [Required, MinLength(1), MaxLength(10)]
        public IList<MemberSetupViewModel> Members { get; set; }

        public string Theme { get; set; }
        public string Mode { get; set; }
        public string Motion { get; set; }

        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (Members == null || Members.Count < 1 || Members.Count > 10)
                yield return new ValidationResult("Add between 1 and 10 members.", new[] { "Members" });
            if (MainSavingsGoal != decimal.Round(MainSavingsGoal, 2))
                yield return new ValidationResult("The main goal must have no more than 2 decimal places.", new[] { "MainSavingsGoal" });
            if (string.Equals(SavingsMode, "Solo", System.StringComparison.OrdinalIgnoreCase) && Members != null && Members.Count != 1)
                yield return new ValidationResult("Solo Saver uses exactly one member.", new[] { "Members" });
            if (string.Equals(SavingsMode, "Shared", System.StringComparison.OrdinalIgnoreCase) && Members != null && Members.Count < 2)
                yield return new ValidationResult("Shared mode requires at least two members.", new[] { "Members" });
        }
    }
}
