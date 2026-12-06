"use client";

import { AlertDialog, Button, Spinner, toast, Typography } from "@heroui/react";
import { useState, useTransition } from "react";

import { FormAlert } from "@/components/form-alert";
import type { CategoryDTO } from "@/lib/data/categories";
import { messages } from "@/lib/validation/messages";
import type { FormError } from "@/lib/validation/results";

import { deleteCategoryAction } from "../actions";

type Props = {
  isOpen: boolean;
  category: CategoryDTO | null;
  onClose: () => void;
};

/** Delete confirmation for an unused category (docs/UI.md §4.5–4.6). */
export function DeleteCategoryDialog({ isOpen, category, onClose }: Props) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<FormError>();

  function handleOpenChange(open: boolean) {
    if (open || isPending) return;
    setError(undefined);
    onClose();
  }

  function handleDelete() {
    if (!category || isPending) return;
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await deleteCategoryAction({ id: category.id });
        if (!result.ok) {
          setError(result.formError ?? { title: messages.form.unexpectedTitle });
          return;
        }
        toast("Category deleted");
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
            <AlertDialog.Heading>Delete this category?</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="flex flex-col gap-3">
            <FormAlert error={error} />
            {category ? (
              <Typography.Paragraph size="sm">
                “{category.name}” will be permanently deleted.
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
