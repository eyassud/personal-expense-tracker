"use client";

import { CircleInfo, Ellipsis } from "@gravity-ui/icons";
import { Button, Dropdown, Label, Table, Tooltip } from "@heroui/react";

import type { CategoryDTO } from "@/lib/data/categories";
import type { ExpenseDTO } from "@/lib/data/expenses";
import { formatExpenseDate, formatMoney } from "@/lib/format";

import { CategoryChips } from "@/components/category-chips";

type Props = {
  expenses: ExpenseDTO[];
  categoriesById: Map<string, CategoryDTO>;
  currency: string;
  todayYmd: string;
  onEdit: (expense: ExpenseDTO) => void;
  onDelete: (expense: ExpenseDTO) => void;
};

/** Expense list for md and up (docs/UI.md §4.3). */
export function ExpenseTable({
  expenses,
  categoriesById,
  currency,
  todayYmd,
  onEdit,
  onDelete,
}: Props) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Expenses">
          <Table.Header>
            <Table.Column>Date</Table.Column>
            <Table.Column isRowHeader>Description</Table.Column>
            <Table.Column>Category</Table.Column>
            <Table.Column className="text-end">Amount</Table.Column>
            <Table.Column>
              <span className="sr-only">Actions</span>
            </Table.Column>
          </Table.Header>
          <Table.Body>
            {expenses.map((expense) => (
              <Table.Row key={expense.id} id={expense.id}>
                <Table.Cell className="whitespace-nowrap">
                  {formatExpenseDate(expense.date, todayYmd)}
                </Table.Cell>
                <Table.Cell>
                  <div className="flex items-center gap-1">
                    <span className="truncate">{expense.description}</span>
                    {expense.notes ? (
                      <Tooltip delay={0}>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          aria-label={`Notes for ${expense.description}`}
                        >
                          <CircleInfo aria-hidden />
                        </Button>
                        <Tooltip.Content>
                          <p>{expense.notes}</p>
                        </Tooltip.Content>
                      </Tooltip>
                    ) : null}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <CategoryChips category={categoriesById.get(expense.categoryId)} />
                </Table.Cell>
                <Table.Cell className="text-end tabular-nums">
                  {formatMoney(expense.amount, currency)}
                </Table.Cell>
                <Table.Cell className="text-end">
                  <Dropdown>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      aria-label={`Actions for ${expense.description}`}
                    >
                      <Ellipsis aria-hidden />
                    </Button>
                    <Dropdown.Popover placement="bottom end">
                      <Dropdown.Menu
                        aria-label={`Actions for ${expense.description}`}
                        onAction={(key) => {
                          if (key === "edit") onEdit(expense);
                          if (key === "delete") onDelete(expense);
                        }}
                      >
                        <Dropdown.Item id="edit" textValue="Edit">
                          <Label>Edit</Label>
                        </Dropdown.Item>
                        <Dropdown.Item id="delete" textValue="Delete" variant="danger">
                          <Label>Delete</Label>
                        </Dropdown.Item>
                      </Dropdown.Menu>
                    </Dropdown.Popover>
                  </Dropdown>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
