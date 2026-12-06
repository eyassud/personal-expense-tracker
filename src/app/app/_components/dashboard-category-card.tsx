"use client";

import { Button, Card, Disclosure, EmptyState, Label, Meter, Typography } from "@heroui/react";

import { formatMoney } from "@/lib/format";

export type CategorySpendRow = {
  categoryId: string;
  name: string;
  /** Whole cents. */
  total: number;
  /** Share of the month's total, 0–100. */
  share: number;
};

type Props = {
  rows: CategorySpendRow[];
  currency: string;
  monthLabel: string;
};

const TOP_COUNT = 6;

function CategoryMeters({ rows, currency }: Pick<Props, "rows" | "currency">) {
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => (
        <li key={row.categoryId}>
          <Meter
            value={row.share}
            valueLabel={`${formatMoney(row.total, currency)} · ${Math.round(row.share)}%`}
            className="w-full"
          >
            <Label>{row.name}</Label>
            <Meter.Output className="tabular-nums" />
            <Meter.Track>
              <Meter.Fill />
            </Meter.Track>
          </Meter>
        </li>
      ))}
    </ul>
  );
}

/** "Spending by category" card: top 6, the rest behind a Disclosure (docs/UI.md §4.2). */
export function DashboardCategoryCard({ rows, currency, monthLabel }: Props) {
  const top = rows.slice(0, TOP_COUNT);
  const rest = rows.slice(TOP_COUNT);

  return (
    <Card className="md:col-span-1 lg:col-span-2">
      <Card.Header>
        <Card.Title>Spending by category</Card.Title>
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        {rows.length === 0 ? (
          <EmptyState className="flex flex-col items-center gap-2 py-8 text-center">
            <Typography.Paragraph>No spending in {monthLabel}.</Typography.Paragraph>
          </EmptyState>
        ) : (
          <>
            <CategoryMeters rows={top} currency={currency} />
            {rest.length > 0 ? (
              <Disclosure>
                <Disclosure.Heading>
                  <Button slot="trigger" variant="tertiary">
                    Show all categories
                    <Disclosure.Indicator />
                  </Button>
                </Disclosure.Heading>
                <Disclosure.Content>
                  <Disclosure.Body className="pt-4">
                    <CategoryMeters rows={rest} currency={currency} />
                  </Disclosure.Body>
                </Disclosure.Content>
              </Disclosure>
            ) : null}
          </>
        )}
      </Card.Content>
    </Card>
  );
}
