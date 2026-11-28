using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace SavingsTracker.Models
{
    public class AddTransactionViewModel : IValidatableObject
    {
        [Required, RegularExpression("^(Deposit|Withdrawal)$")]
        public string Type { get; set; }

        [Required, StringLength(80)]
        public string Who { get; set; }

        [Required, Range(typeof(decimal), "0.01", "999999999.99")]
        public decimal Amount { get; set; }

        [Required, StringLength(80)]
        public string Plan { get; set; }

        [Required]
        public DateTime TransactionDate { get; set; }

        [StringLength(250)]
        public string Note { get; set; }

        [StringLength(4)]
        public string CurrencySymbol { get; set; }

        [Required, MinLength(1), MaxLength(10)]
        public IList<string> MemberIds { get; set; }

        public bool SplitEqually { get; set; }

        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (Amount != decimal.Round(Amount, 2))
                yield return new ValidationResult("Enter an amount with no more than 2 decimal places.", new[] { "Amount" });
        }
    }
}
