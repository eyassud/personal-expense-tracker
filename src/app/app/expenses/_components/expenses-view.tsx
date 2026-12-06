"use client";

import { Plus } from "@gravity-ui/icons";
import { Button, EmptyState, Typography } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { FormAlert } from "@/components/form-alert";
import { DESKTOP_QUERY, useMediaQuery } from "@/components/use-media-query";
import type { UserPreferences } from "@/lib/data/auth";
import type { CategoryDTO } from "@/lib/data/categories";
import type { ExpenseDTO, ExpensePage } from "@/lib/data/expenses";
import type { FormError } from "@/lib/validation/results";

import { DeleteExpenseDialog } from "./delete-expense-dialog";
import { ExpenseCardList } from "./expense-card-list";
import { ExpenseFormDialog } from "./expense-form-dialog";
import { ExpensePagination } from "./expense-pagination";
import { ExpenseTable } from "./expense-table";

type Props = {
  page: ExpensePage;
  isFirstPage: boolean;
  categories: CategoryDTO[];
  preferences: UserPreferences;
  todayYmd: string;
};

/** A dialog session: `session` gives each opening fresh form state. */
type FormDialogState = { isOpen: boolean; session: number; expense: ExpenseDTO | null };
type DeleteDialogState = { isOpen: boolean; expense: ExpenseDTO | null };

/**
 * The interactive part of /app/expenses. Data arrives as props from the server;
 * after a mutation the Server Action's refresh() sends new props. Dialogs are
 * local state, not routes (docs/routing.md §5).
 */
export function ExpensesView({ page, isFirstPage, categories, preferences, todayYmd }: Props) {
  const router = useRouter();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [isNavigating, startNavigation] = useTransition();
  const [formDialog, setFormDialog] = useState<FormDialogState>({
    isOpen: false,
    session: 0,
    expense: null,
  });
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState>({
    isOpen: false,
    expense: null,
  });
  // Failures of actions that have no form of their own (Undo), docs/UI.md §7.1.
  const [pageError, setPageError] = useState<FormError>();

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const openCreate = () => {
    setPageError(undefined);
    setFormDialog((s) => ({ isOpen: true, session: s.session + 1, expense: null }));
  };
  const openEdit = (expense: ExpenseDTO) => {
    setPageError(undefined);
    setFormDialog((s) => ({ isOpen: true, session: s.session + 1, expense }));
  };
  const closeForm = () => setFormDialog((s) => ({ ...s, isOpen: false }));
  const openDelete = (expense: ExpenseDTO) => {
    setPageError(undefined);
    setDeleteDialog({ isOpen: true, expense });
  };

  const goToPage = (cursor: string | null) => {
    startNavigation(() => {
      router.push(cursor ? `/app/expenses?cursor=${encodeURIComponent(cursor)}` : "/app/expenses");
    });
  };

  const hasExpenses = page.items.length > 0;

  return (
    <div className="flex flex-col gap-4" aria-busy={isNavigating || undefined}>
      <div className="flex justify-end">
        <Button variant="primary" onPress={openCreate}>
          <Plus aria-hidden />
          Add expense
        </Button>
      </div>

      <FormAlert error={pageError} />

      {hasExpenses ? (
        isDesktop ? (
          <ExpenseTable
            expenses={page.items}
            categoriesById={categoriesById}
            currency={preferences.currency}
            todayYmd={todayYmd}
            onEdit={openEdit}
            onDelete={openDelete}
          />
        ) : (
          <ExpenseCardList
            expenses={page.items}
            categoriesById={categoriesById}
            currency={preferences.currency}
            todayYmd={todayYmd}
            onEdit={openEdit}
          />
        )
      ) : isFirstPage ? (
        <EmptyState className="flex flex-col items-center gap-4 py-12 text-center">
          <Typography.Paragraph>
            No expenses yet. Add your first one to start tracking your spending.
          </Typography.Paragraph>
          <Button variant="secondary" onPress={openCreate}>
            Add your first expense
          </Button>
        </EmptyState>
      ) : (
        <EmptyState className="flex flex-col items-center gap-4 py-12 text-center">
          <Typography.Paragraph>There are no more expenses on this page.</Typography.Paragraph>
          <Button variant="secondary" onPress={() => goToPage(null)}>
            Back to newest
          </Button>
        </EmptyState>
      )}

      <ExpensePagination
        prevCursor={isFirstPage ? null : page.prevCursor}
        nextCursor={page.nextCursor}
        isPending={isNavigating}
        onNavigate={goToPage}
      />

      <ExpenseFormDialog
        key={formDialog.session}
        isOpen={formDialog.isOpen}
        expense={formDialog.expense}
        categories={categories}
        preferences={preferences}
        todayYmd={todayYmd}
        isDesktop={isDesktop}
        onClose={closeForm}
        onDeleteRequest={openDelete}
        onUndoError={setPageError}
      />

      <DeleteExpenseDialog
        isOpen={deleteDialog.isOpen}
        expense={deleteDialog.expense}
        currency={preferences.currency}
        onClose={() => setDeleteDialog((s) => ({ ...s, isOpen: false }))}
        onDeleted={closeForm}
      />
    </div>
  );
}
