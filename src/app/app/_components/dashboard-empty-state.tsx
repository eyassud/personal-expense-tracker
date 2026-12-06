import { Plus } from "@gravity-ui/icons";
import { buttonVariants, Card, EmptyState, Typography } from "@heroui/react";
import NextLink from "next/link";

/**
 * First run: the user has no expenses yet. The add dialog lives on
 * /app/expenses (docs/routing.md §5), so the button links there.
 */
export function DashboardEmptyState() {
  return (
    <Card>
      <Card.Content>
        <EmptyState className="flex flex-col items-center gap-4 py-12 text-center">
          <Typography.Heading level={2}>No expenses yet</Typography.Heading>
          <Typography.Paragraph color="muted">
            Add your first expense to see where your money goes.
          </Typography.Paragraph>
          <NextLink href="/app/expenses" className={buttonVariants({ variant: "primary" })}>
            <Plus aria-hidden />
            Add expense
          </NextLink>
        </EmptyState>
      </Card.Content>
    </Card>
  );
}
