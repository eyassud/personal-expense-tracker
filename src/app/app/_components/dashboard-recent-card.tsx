"use client";

import { Card, EmptyState, Link, Table, Typography } from "@heroui/react";
import { linkVariants } from "@heroui/styles";
import NextLink from "next/link";
import { useMemo } from "react";

import { CategoryChips } from "@/components/category-chips";
import type { CategoryDTO } from "@/lib/data/categories";
import type { ExpenseDTO } from "@/lib/data/expenses";
import { formatExpenseDate, formatMoney } from "@/lib/format";

type Props = {
  expenses: ExpenseDTO[];
  /** Only the categories these expenses use. */
  categories: CategoryDTO[];
  currency: string;
  todayYmd: string;
  monthLabel: string;
};

/** "Recent expenses" card: compact, read-only table (docs/UI.md §4.2). */
export function DashboardRecentCard({ expenses, categories, currency, todayYmd, monthLabel }: Props) {
  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const link = linkVariants();

  return (
    <Card className="md:col-span-2 lg:col-span-3">
      <Card.Header>
        <Card.Title>Recent expenses</Card.Title>
      </Card.Header>
      <Card.Content>
        {expenses.length === 0 ? (
          <EmptyState className="flex flex-col items-center gap-2 py-8 text-center">
            <Typography.Paragraph>No expenses in {monthLabel}.</Typography.Paragraph>
          </EmptyState>
        ) : (
          <Table>
            <Table.ScrollContainer>
              <Table.Content aria-label="Recent expenses">
                <Table.Header>
                  <Table.Column>Date</Table.Column>
                  <Table.Column isRowHeader>Description</Table.Column>
                  <Table.Column>Category</Table.Column>
                  <Table.Column className="text-end">Amount</Table.Column>
                </Table.Header>
                <Table.Body>
                  {expenses.map((expense) => (
                    <Table.Row key={expense.id} id={expense.id}>
                      <Table.Cell className="whitespace-nowrap">
                        {formatExpenseDate(expense.date, todayYmd)}
                      </Table.Cell>
                      <Table.Cell>
                        <span className="truncate">{expense.description}</span>
                      </Table.Cell>
                      <Table.Cell>
                        <CategoryChips category={categoriesById.get(expense.categoryId)} />
                      </Table.Cell>
                      <Table.Cell className="text-end tabular-nums">
                        {formatMoney(expense.amount, currency)}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        )}
      </Card.Content>
      <Card.Footer>
        <NextLink href="/app/expenses" className={link.base()}>
          View all expenses
          <Link.Icon className={link.icon()} />
        </NextLink>
      </Card.Footer>
    </Card>
  );
}
