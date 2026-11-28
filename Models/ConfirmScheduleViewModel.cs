using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace SavingsTracker.Models
{
    public class ConfirmScheduleViewModel : IValidatableObject
    {
        [Required]
        public string ScheduleId { get; set; }

        [Required, MinLength(1), MaxLength(10)]
        public IList<ScheduledMemberConfirmationViewModel> Members { get; set; }

        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (Members == null) yield break;
            foreach (var member in Members)
            {
                if (member.Amount != decimal.Round(member.Amount, 2) || (member.Deposited && member.Amount <= 0m))
                    yield return new ValidationResult("Selected deposits require a positive amount with at most 2 decimal places.", new[] { "Members" });
                if (!member.Deposited && member.Amount < 0m)
                    yield return new ValidationResult("Skipped member amounts cannot be negative.", new[] { "Members" });
            }
        }
    }

    public class ScheduledMemberConfirmationViewModel
    {
        [Required]
        public string MemberId { get; set; }

        public bool Deposited { get; set; }

        [Range(typeof(decimal), "0.00", "999999999.99")]
        public decimal Amount { get; set; }
    }
}
