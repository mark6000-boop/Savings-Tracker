using System.ComponentModel.DataAnnotations;

namespace SavingsTracker.Models
{
    public class MemberSetupViewModel
    {
        [Required, StringLength(80, MinimumLength = 1)]
        public string Name { get; set; }

        [Required, RegularExpression("^#[0-9A-Fa-f]{6}$")]
        public string AccentColor { get; set; }

        [StringLength(8)]
        public string EmojiAvatar { get; set; }

        [Required, MinLength(4), StringLength(100)]
        public string WithdrawalPassword { get; set; }

        public bool IsActive { get; set; }
    }
}
