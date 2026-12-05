/** User-facing text for shared validation rules (docs/errors-and-validation.md §5.4). */
export const messages = {
  email: {
    required: "Enter your email address.",
    invalid: "Enter an email address like name@example.com.",
    tooLong: "Use an email address under 254 characters.",
  },
  password: {
    required: "Enter your password.",
    tooShort: "Use at least 12 characters.",
    tooLong: "Use 128 characters or fewer.",
  },
  name: {
    required: "Enter your name.",
    tooLong: "Keep your name under 100 characters.",
  },
  timezone: {
    invalid: "Choose a valid time zone.",
  },
  form: {
    checkFields: "Check the highlighted fields",
    unexpectedTitle: "Something went wrong",
    unexpectedDescription: "Your changes weren't saved. Please try again.",
    network: "We couldn't reach the server. Check your connection and try again.",
  },
} as const;

export function fieldsNeedAttention(count: number): string {
  return count === 1 ? "1 field needs attention." : `${count} fields need attention.`;
}
