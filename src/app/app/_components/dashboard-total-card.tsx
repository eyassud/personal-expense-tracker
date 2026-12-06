import { Card, Chip, Typography } from "@heroui/react";

import { formatMonth, formatMoney, shiftMonth } from "@/lib/format";

type Props = {
  month: string;
  totalAmount: number;
  previousTotal: number;
  expenseCount: number;
  currency: string;
};

const plural = new Intl.PluralRules("en-US");

/** Change vs the month before. Hidden when nothing was spent then (no meaningful %). */
function ChangeChip({ month, totalAmount, previousTotal }: Omit<Props, "expenseCount" | "currency">) {
  if (previousTotal <= 0) return null;
  const previousLabel = formatMonth(shiftMonth(month, -1), "short");
  const percent = Math.round(((totalAmount - previousTotal) / previousTotal) * 100);

  if (percent === 0) {
    return <Chip size="sm">No change vs {previousLabel}</Chip>;
  }
  const isUp = percent > 0;
  return (
    <Chip size="sm" color={isUp ? "danger" : "success"}>
      <span aria-hidden>{isUp ? "▲" : "▼"}</span>
      <span className="sr-only">{isUp ? "Up" : "Down"}</span> {Math.abs(percent)}% vs {previousLabel}
    </Chip>
  );
}

/** "Total this month" card (docs/UI.md §4.2). */
export function DashboardTotalCard({
  month,
  totalAmount,
  previousTotal,
  expenseCount,
  currency,
}: Props) {
  return (
    <Card className="lg:col-span-1">
      <Card.Header>
        <Card.Title>Total</Card.Title>
        <Card.Description>Spent in {formatMonth(month, "long")}</Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col items-start gap-2">
        <Typography.Heading level={2} className="tabular-nums">
          {formatMoney(totalAmount, currency)}
        </Typography.Heading>
        <ChangeChip month={month} totalAmount={totalAmount} previousTotal={previousTotal} />
        <Typography.Paragraph size="sm" color="muted">
          {expenseCount} {plural.select(expenseCount) === "one" ? "expense" : "expenses"}
        </Typography.Paragraph>
      </Card.Content>
    </Card>
  );
}
