"use client";

import { Button, Card, Typography } from "@heroui/react";

import type { CategoryDTO } from "@/lib/data/categories";
import type { ExpenseDTO } from "@/lib/data/expenses";
import { formatDayHeading, formatMoney } from "@/lib/format";

import { CategoryChips } from "@/components/category-chips";

type Props = {
  expenses: ExpenseDTO[];
  categoriesById: Map<string, CategoryDTO>;
  currency: string;
  todayYmd: string;
  onEdit: (expense: ExpenseDTO) => void;
};

/** Expense list below md: cards grouped by day; a card opens the edit sheet (UI.md §4.3). */
export function ExpenseCardList({ expenses, categoriesById, currency, todayYmd, onEdit }: Props) {
  // Expenses arrive newest first, so each day's rows are already together.
  const days: { date: string; expenses: ExpenseDTO[] }[] = [];
  for (const expense of expenses) {
    const last = days[days.length - 1];
    if (last?.date === expense.date) last.expenses.push(expense);
    else days.push({ date: expense.date, expenses: [expense] });
  }

  return (
    <div className="flex flex-col gap-6">
      {days.map((day) => (
        <section key={day.date} className="flex flex-col gap-2">
          <Typography.Heading level={2}>{formatDayHeading(day.date, todayYmd)}</Typography.Heading>
          <ul className="flex flex-col gap-2">
            {day.expenses.map((expense) => (
              <li key={expense.id}>
                <Card variant="secondary">
                  <Button
                    variant="ghost"
                    fullWidth
                    className="h-auto justify-between gap-3 p-3"
                    aria-label={`Edit ${expense.description}, ${formatMoney(expense.amount, currency)}`}
                    onPress={() => onEdit(expense)}
                  >
                    <div className="flex min-w-0 flex-col items-start gap-1">
                      <span className="max-w-full truncate">{expense.description}</span>
                      <CategoryChips category={categoriesById.get(expense.categoryId)} />
                    </div>
                    <span className="tabular-nums">{formatMoney(expense.amount, currency)}</span>
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
