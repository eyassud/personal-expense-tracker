"use client";

import { AlertDialog, Button, Spinner, toast, Typography } from "@heroui/react";
import { useState, useTransition } from "react";

import { FormAlert } from "@/components/form-alert";
import type { ExpenseDTO } from "@/lib/data/expenses";
import { formatMoney } from "@/lib/format";
import { messages } from "@/lib/validation/messages";
import type { FormError } from "@/lib/validation/results";

import { deleteExpenseAction } from "../actions";

type Props = {
  isOpen: boolean;
  expense: ExpenseDTO | null;
  currency: string;
  onClose: () => void;
  /** Called after a successful delete, e.g. to close the edit dialog behind this one. */
  onDeleted: () => void;
};

/** Delete confirmation (docs/UI.md §4.5). */
export function DeleteExpenseDialog({ isOpen, expense, currency, onClose, onDeleted }: Props) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<FormError>();

  function handleOpenChange(open: boolean) {
    if (open || isPending) return;
    setError(undefined);
    onClose();
  }

  function handleDelete() {
    if (!expense || isPending) return;
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await deleteExpenseAction({ id: expense.id });
        if (!result.ok) {
          setError(result.formError ?? { title: messages.form.unexpectedTitle });
          return;
        }
        toast("Expense deleted");
        onDeleted();
        onClose();
      } catch {
        setError({ title: messages.form.network });
      }
    });
  }

  return (
    <AlertDialog.Backdrop
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      isDismissable={!isPending}
      isKeyboardDismissDisabled={isPending}
    >
      <AlertDialog.Container>
        <AlertDialog.Dialog className="sm:max-w-md">
          <AlertDialog.Header>
            <AlertDialog.Icon status="danger" />
            <AlertDialog.Heading>Delete this expense?</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="flex flex-col gap-3">
            <FormAlert error={error} />
            {expense ? (
              <Typography.Paragraph size="sm">
                “{expense.description}” · {formatMoney(expense.amount, currency)} will be
                permanently deleted.
              </Typography.Paragraph>
            ) : null}
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button slot="close" variant="tertiary" autoFocus isDisabled={isPending}>
              Cancel
            </Button>
            <Button variant="danger" isPending={isPending} onPress={handleDelete}>
              {isPending ? <Spinner size="sm" color="current" /> : null}
              Delete
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
