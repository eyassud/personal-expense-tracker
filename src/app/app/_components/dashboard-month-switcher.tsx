"use client";

import { ChevronLeft, ChevronRight } from "@gravity-ui/icons";
import { Button, ButtonGroup, Typography } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { formatMonth, shiftMonth } from "@/lib/format";

type Props = {
  /** Shown month, "YYYY-MM". */
  month: string;
  /** Current month in the user's time zone, "YYYY-MM". */
  currentMonth: string;
};

/**
 * The month label inside the ButtonGroup. A component, not a bare <div>, so
 * ButtonGroup's internal child prop (`__button_group_child`) isn't written to the DOM.
 */
function MonthLabel({ month }: { month: string }) {
  return (
    <div className="flex min-w-36 items-center justify-center px-3" aria-live="polite">
      <Typography.Paragraph weight="medium">{formatMonth(month, "full")}</Typography.Paragraph>
    </div>
  );
}

/** Previous / next month on the Overview (docs/UI.md §4.2). The month lives in the URL. */
export function DashboardMonthSwitcher({ month, currentMonth }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const goTo = (target: string) => {
    startTransition(() => {
      // The current month is the default, so it stays out of the URL (routing.md §4.3).
      router.push(target === currentMonth ? "/app" : `/app?month=${target}`, { scroll: false });
    });
  };

  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);

  return (
    <ButtonGroup aria-busy={isPending || undefined}>
      <Button
        isIconOnly
        variant="secondary"
        aria-label={`Previous month, ${formatMonth(previous, "full")}`}
        onPress={() => goTo(previous)}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <MonthLabel month={month} />
      <Button
        isIconOnly
        variant="secondary"
        aria-label={`Next month, ${formatMonth(next, "full")}`}
        isDisabled={month >= currentMonth}
        onPress={() => goTo(next)}
      >
        <ChevronRight aria-hidden />
      </Button>
    </ButtonGroup>
  );
}
