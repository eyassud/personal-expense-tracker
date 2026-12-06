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
  amount: {
    required: "Enter an amount.",
    invalid: "Enter an amount like 12.34.",
    tooSmall: "Amount must be at least 0.01.",
    tooLarge: "Amount must be 1,000,000,000 or less.",
  },
  date: {
    required: "Choose a date.",
    invalid: "Choose a valid date.",
    future: "The date can't be in the future.",
  },
  category: {
    required: "Choose a category.",
    unavailable: "Choose one of your active categories.",
  },
  categoryName: {
    required: "Enter a category name.",
    tooLong: "Keep the name under 50 characters.",
  },
  description: {
    required: "Enter a description.",
    tooLong: "Keep the description under 200 characters.",
  },
  notes: {
    tooLong: "Keep notes under 1,000 characters.",
  },
  form: {
    checkFields: "Check the highlighted fields",
    unexpectedTitle: "Something went wrong",
    unexpectedDescription: "Your changes weren't saved. Please try again.",
    network: "We couldn't reach the server. Check your connection and try again.",
  },
} as const;

export function categoryNameTaken(name: string): string {
  return `You already have a category called “${name}”.`;
}

export function categoryInUse(count: number): string {
  const expenses = count === 1 ? "1 expense" : `${count} expenses`;
  return `Used by ${expenses}. Archive it instead.`;
}

export function fieldsNeedAttention(count: number): string {
  return count === 1 ? "1 field needs attention." : `${count} fields need attention.`;
}
