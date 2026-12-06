/**
 * Money and date helpers shared by the server and the client (docs/UI.md §6).
 * One fixed locale, so server-rendered and hydrated text always match.
 */

const LOCALE = "en-US";

/** 1234 → "$12.34" in the user's currency. */
export function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency }).format(cents / 100);
}

/** 1234 → "12.34": the decimal string the expense schemas accept. */
export function centsToDecimalString(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}

/** Today's calendar day in a time zone, as "YYYY-MM-DD". */
export function todayInTimeZone(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function ymdToUtcDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

/**
 * "2026-11-30" → "Mon, 30 Nov", with the year when it differs from today's.
 * Stored dates are UTC calendar days, so they're formatted in UTC.
 */
export function formatExpenseDate(ymd: string, todayYmd: string): string {
  const sameYear = ymd.slice(0, 4) === todayYmd.slice(0, 4);
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  }).format(ymdToUtcDate(ymd));
}

/** Day group heading: "Today", "Yesterday", or the formatted date. */
export function formatDayHeading(ymd: string, todayYmd: string): string {
  if (ymd === todayYmd) return "Today";
  const yesterday = ymdToUtcDate(todayYmd);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (ymd === yesterday.toISOString().slice(0, 10)) return "Yesterday";
  return formatExpenseDate(ymd, todayYmd);
}
