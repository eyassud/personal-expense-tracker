"use client";

import {
  AlertDialog,
  Button,
  Modal,
  Sheet,
  Spinner,
  toast,
  Typography,
} from "@heroui/react";
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";

import { useFormResult } from "@/components/use-form-result";
import type { UserPreferences } from "@/lib/data/auth";
import type { CategoryDTO } from "@/lib/data/categories";
import type { ExpenseDTO } from "@/lib/data/expenses";
import { createExpenseSchema, updateExpenseSchema } from "@/lib/validation/expense";
import { messages } from "@/lib/validation/messages";
import type { FormError } from "@/lib/validation/results";

import { createExpenseAction, deleteExpenseAction, updateExpenseAction } from "../actions";
import {
  ExpenseFormFields,
  initialExpenseValues,
  sameExpenseValues,
  toExpenseInput,
  type ExpenseFormValues,
} from "./expense-form";

const FORM_ID = "expense-form";

type Props = {
  isOpen: boolean;
  /** null → add a new expense. */
  expense: ExpenseDTO | null;
  categories: CategoryDTO[];
  preferences: UserPreferences;
  todayYmd: string;
  isDesktop: boolean;
  onClose: () => void;
  onDeleteRequest: (expense: ExpenseDTO) => void;
  onUndoError: (error: FormError) => void;
};

/** "Expense added" with a 5-second Undo, which is itself a Server Action (data-mutations.md §6.3). */
function showCreatedToast(expenseId: string, onUndoError: (error: FormError) => void) {
  async function undo() {
    try {
      const result = await deleteExpenseAction({ id: expenseId });
      if (result.ok) toast("Expense removed");
      else onUndoError(result.formError ?? { title: messages.form.unexpectedTitle });
    } catch {
      onUndoError({ title: messages.form.network });
    }
  }

  const toastId = toast.success("Expense added", {
    timeout: 5000,
    actionProps: {
      children: "Undo",
      onPress: () => {
        toast.close(toastId);
        void undo();
      },
    },
  });
}

/**
 * Add / edit expense in a Modal (md and up) or a bottom Sheet (below md),
 * as local state on the list page (docs/UI.md §4.4, docs/routing.md §5).
 */
export function ExpenseFormDialog({
  isOpen,
  expense,
  categories,
  preferences,
  todayYmd,
  isDesktop,
  onClose,
  onDeleteRequest,
  onUndoError,
}: Props) {
  const [initial] = useState(() => initialExpenseValues(expense, todayYmd));
  const [values, setValues] = useState<ExpenseFormValues>(initial);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const form = useFormResult(formRef);

  const isDirty = !sameExpenseValues(values, initial);
  const title = expense ? "Edit expense" : "Add expense";

  function requestClose() {
    if (isPending) return;
    if (isDirty) setConfirmDiscard(true);
    else onClose();
  }

  function handleOpenChange(open: boolean) {
    if (!open) requestClose();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    const input = toExpenseInput(values);
    // Instant feedback with the same schema; the server validates again.
    const checked = expense
      ? form.validate(updateExpenseSchema, { id: expense.id, ...input })
      : form.validate(createExpenseSchema, input);
    if (!checked) return;

    form.clear();
    startTransition(async () => {
      try {
        if (expense) {
          const result = await updateExpenseAction({ id: expense.id, ...input });
          if (!result.ok) return form.showResult(result);
          toast.success("Expense updated");
        } else {
          const result = await createExpenseAction(input);
          if (!result.ok) return form.showResult(result);
          showCreatedToast(result.data.id, onUndoError);
        }
        onClose();
      } catch {
        form.showNetworkError();
      }
    });
  }

  const fields = (
    <ExpenseFormFields
      formId={FORM_ID}
      formRef={formRef}
      values={values}
      onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
      onSubmit={handleSubmit}
      fieldErrors={form.fieldErrors}
      formError={form.formError}
      categories={categories}
      currency={preferences.currency}
      todayYmd={todayYmd}
      currentCategoryId={expense?.categoryId ?? null}
      isEdit={expense !== null}
    />
  );

  const footer = (
    <>
      {expense ? (
        <Button
          variant="danger-soft"
          className="me-auto"
          isDisabled={isPending}
          onPress={() => onDeleteRequest(expense)}
        >
          Delete
        </Button>
      ) : null}
      <Button variant="tertiary" isDisabled={isPending} onPress={requestClose}>
        Cancel
      </Button>
      <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>
        {isPending ? <Spinner size="sm" color="current" /> : null}
        Save expense
      </Button>
    </>
  );

  let container: ReactNode;
  if (isDesktop) {
    container = (
      <Modal.Backdrop
        isOpen={isOpen}
        onOpenChange={handleOpenChange}
        isDismissable={!isPending}
        isKeyboardDismissDisabled={isPending}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-lg">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>{title}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>{fields}</Modal.Body>
            <Modal.Footer>{footer}</Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    );
  } else {
    container = (
      <Sheet isOpen={isOpen} onOpenChange={handleOpenChange} isDismissable={!isPending}>
        <Sheet.Backdrop>
          <Sheet.Content className="max-h-dvh">
            <Sheet.Dialog>
              <Sheet.Handle />
              <Sheet.CloseTrigger isDisabled={isPending} />
              <Sheet.Header>
                <Sheet.Heading>{title}</Sheet.Heading>
              </Sheet.Header>
              <Sheet.Body>{fields}</Sheet.Body>
              <Sheet.Footer>{footer}</Sheet.Footer>
            </Sheet.Dialog>
          </Sheet.Content>
        </Sheet.Backdrop>
      </Sheet>
    );
  }

  return (
    <>
      {container}
      <AlertDialog.Backdrop isOpen={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-md">
            <AlertDialog.Header>
              <AlertDialog.Icon status="warning" />
              <AlertDialog.Heading>Discard changes?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <Typography.Paragraph size="sm">
                Your changes to this expense won&apos;t be saved.
              </Typography.Paragraph>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" autoFocus>
                Keep editing
              </Button>
              <Button
                variant="danger"
                onPress={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
              >
                Discard
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
