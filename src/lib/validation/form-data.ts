/**
 * Turns FormData into a plain object for Zod. Keys listed in `arrays` collect
 * every value; other keys take the last string value. File values are skipped.
 */
export function formDataToObject(
  formData: FormData,
  options: { arrays?: readonly string[] } = {},
): Record<string, string | string[]> {
  const arrays = new Set(options.arrays ?? []);
  const result: Record<string, string | string[]> = {};

  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    // React adds hidden $ACTION_* fields to forms that post to Server Actions.
    if (key.startsWith("$ACTION")) continue;
    if (arrays.has(key)) {
      const existing = result[key];
      result[key] = Array.isArray(existing) ? [...existing, value] : [value];
    } else {
      result[key] = value;
    }
  }

  for (const key of arrays) result[key] ??= [];
  return result;
}
