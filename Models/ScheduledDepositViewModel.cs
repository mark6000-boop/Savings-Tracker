using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace SavingsTracker.Models
{
    public class ScheduledDepositViewModel : IValidatableObject
    {
        [Required, StringLength(80, MinimumLength = 1)]
        public string Name { get; set; }

        [Required, StringLength(80)]
        public string TargetPlan { get; set; }

        [Required, DataType(DataType.Date)]
        public DateTime StartDueDate { get; set; }

        [Required, RegularExpression("^(One-time|Weekly|Bi-weekly|Monthly)$")]
        public string Frequency { get; set; }

        [Required, MinLength(1), MaxLength(10)]
        public IList<string> ParticipatingMembers { get; set; }

        [Required, Range(typeof(decimal), "0.01", "999999999.99")]
        public decimal ExpectedAmountPerMember { get; set; }

        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (ParticipatingMembers == null || ParticipatingMembers.Count < 1 || ParticipatingMembers.Count > 10)
                yield return new ValidationResult("Choose between 1 and 10 participating members.", new[] { "ParticipatingMembers" });
            if (ExpectedAmountPerMember != decimal.Round(ExpectedAmountPerMember, 2))
                yield return new ValidationResult("Enter a per-member amount with no more than 2 decimal places.", new[] { "ExpectedAmountPerMember" });
        }
    }
}
