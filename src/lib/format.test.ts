import { afterEach, describe, expect, it, vi } from "vitest";

import {
  centsToDecimalString,
  formatDayHeading,
  formatExpenseDate,
  formatMoney,
  formatMoneyCompact,
  todayInTimeZone,
} from "./format";
import { MAX_AMOUNT_CENTS, money } from "./validation/primitives";

afterEach(() => {
  vi.useRealTimers();
});

describe("formatMoneyCompact", () => {
  it("abbreviates thousands and millions", () => {
    expect(formatMoneyCompact(123_456, "USD")).toBe("$1.2K");
    expect(formatMoneyCompact(250_000_000, "USD")).toBe("$2.5M");
  });

  it("keeps small amounts short", () => {
    expect(formatMoneyCompact(0, "USD")).toBe("$0");
    expect(formatMoneyCompact(5_000, "USD")).toBe("$50");
  });

  it("uses the currency's own symbol", () => {
    expect(formatMoneyCompact(123_456, "EUR")).toBe("€1.2K");
  });
});

describe("formatMoney", () => {
  it("formats cents in the user's currency", () => {
    expect(formatMoney(1234, "USD")).toBe("$12.34");
  });

  it("formats a single cent", () => {
    expect(formatMoney(1, "USD")).toBe("$0.01");
  });

  it("groups thousands for the maximum amount", () => {
    expect(formatMoney(MAX_AMOUNT_CENTS, "USD")).toBe("$1,000,000,000.00");
  });

  it("uses the currency's own symbol", () => {
    expect(formatMoney(1234, "EUR")).toBe("€12.34");
  });

  // Suspected bug: format.ts:10 always divides by 100 and primitives.ts:59 always
  // allows 2 decimals, but users may pick any Intl currency (user.ts:12). JPY has
  // no minor unit, so 1234 stored units should show as ¥1,234, not ¥12.
  it.fails("formats a zero-decimal currency (JPY) by its own minor unit", () => {
    expect(formatMoney(1234, "JPY")).toBe("¥1,234");
  });
});

describe("centsToDecimalString", () => {
  it.each([
    [1234, "12.34"],
    [1, "0.01"],
    [5, "0.05"],
    [100, "1.00"],
    [MAX_AMOUNT_CENTS, "1000000000.00"],
  ])("turns %d into %j", (cents, text) => {
    expect(centsToDecimalString(cents)).toBe(text);
  });

  it.each([1, 29, 115, 1999, 123456, MAX_AMOUNT_CENTS])(
    "round-trips %d through the money schema",
    (cents) => {
      expect(money.parse(centsToDecimalString(cents))).toBe(cents);
    },
  );
});

describe("todayInTimeZone", () => {
  it("returns the UTC calendar day", () => {
    expect(todayInTimeZone("UTC", new Date("2026-12-06T23:59:59Z"))).toBe("2026-12-06");
  });

  it("is still the previous day west of UTC", () => {
    expect(todayInTimeZone("America/Los_Angeles", new Date("2026-12-07T05:00:00Z"))).toBe(
      "2026-12-06",
    );
  });

  it("is already the next day far east of UTC", () => {
    expect(todayInTimeZone("Pacific/Kiritimati", new Date("2026-12-06T12:00:00Z"))).toBe(
      "2026-12-07",
    );
  });

  it("rolls over the year in the user's time zone", () => {
    expect(todayInTimeZone("Asia/Tokyo", new Date("2026-12-31T16:00:00Z"))).toBe("2027-01-01");
  });

  it("handles a DST transition day", () => {
    // US DST ends 2026-11-01 at 09:00Z (02:00 PDT).
    expect(todayInTimeZone("America/Los_Angeles", new Date("2026-11-01T10:00:00Z"))).toBe(
      "2026-11-01",
    );
  });

  it("uses the current time by default", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
    expect(todayInTimeZone("UTC")).toBe("2026-12-06");
  });

  it("throws on an unknown time zone", () => {
    expect(() => todayInTimeZone("Mars/Olympus_Mons")).toThrow(RangeError);
  });
});

describe("formatExpenseDate", () => {
  it("omits the year when it is the current year", () => {
    expect(formatExpenseDate("2026-11-30", "2026-12-06")).toBe("Mon, Nov 30");
  });

  it("adds the year when it differs from the current year", () => {
    expect(formatExpenseDate("2025-11-30", "2026-12-06")).toBe("Sun, Nov 30, 2025");
  });

  it("never shifts the stored UTC day", () => {
    expect(formatExpenseDate("2026-01-01", "2026-12-06")).toBe("Thu, Jan 1");
    expect(formatExpenseDate("2026-12-31", "2026-12-31")).toBe("Thu, Dec 31");
  });
});

describe("formatDayHeading", () => {
  it("labels today's date as Today", () => {
    expect(formatDayHeading("2026-12-06", "2026-12-06")).toBe("Today");
  });

  it.each([
    ["2026-12-05", "2026-12-06"],
    ["2026-11-30", "2026-12-01"],
    ["2026-12-31", "2027-01-01"],
    ["2024-02-29", "2024-03-01"],
  ])("labels %s as Yesterday when today is %s", (ymd, today) => {
    expect(formatDayHeading(ymd, today)).toBe("Yesterday");
  });

  it("formats older days as a date", () => {
    expect(formatDayHeading("2026-12-04", "2026-12-06")).toBe("Fri, Dec 4");
  });

  it("formats an older day in a previous year with the year", () => {
    expect(formatDayHeading("2026-12-30", "2027-01-01")).toBe("Wed, Dec 30, 2026");
  });
});
