"use client";

import {
  Button,
  FieldError,
  Form,
  Input,
  Label,
  Modal,
  Spinner,
  TextField,
  toast,
} from "@heroui/react";
import { useRef, useState, useTransition, type FormEvent } from "react";

import { FormAlert } from "@/components/form-alert";
import { useFormResult } from "@/components/use-form-result";
import type { CategoryDTO } from "@/lib/data/categories";
import {
  CATEGORY_NAME_MAX,
  createCategorySchema,
  renameCategorySchema,
} from "@/lib/validation/category";

import { createCategoryAction, renameCategoryAction } from "../actions";

const FORM_ID = "category-name-form";

type Props = {
  isOpen: boolean;
  /** null → create a new category. */
  category: CategoryDTO | null;
  onClose: () => void;
};

/** Create / rename a category in a small Modal with one field (docs/UI.md §4.6). */
export function CategoryNameDialog({ isOpen, category, onClose }: Props) {
  const [name, setName] = useState(category?.name ?? "");
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const form = useFormResult(formRef);

  const title = category ? "Rename category" : "New category";

  function handleOpenChange(open: boolean) {
    if (!open && !isPending) onClose();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    // Instant feedback with the same schema; the server validates again.
    const checked = category
      ? form.validate(renameCategorySchema, { id: category.id, name })
      : form.validate(createCategorySchema, { name });
    if (!checked) return;

    form.clear();
    startTransition(async () => {
      try {
        const result = category
          ? await renameCategoryAction({ id: category.id, name })
          : await createCategoryAction({ name });
        if (!result.ok) return form.showResult(result);
        toast.success(category ? "Category renamed" : "Category created");
        onClose();
      } catch {
        form.showNetworkError();
      }
    });
  }

  return (
    <Modal.Backdrop
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      isDismissable={!isPending}
      isKeyboardDismissDisabled={isPending}
    >
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-md">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{title}</Modal.Heading>
          </Modal.Header>
          <Modal.Body>
            <Form
              id={FORM_ID}
              ref={formRef}
              className="flex flex-col gap-4"
              validationBehavior="aria"
              validationErrors={form.fieldErrors}
              onSubmit={handleSubmit}
            >
              <FormAlert error={form.formError} />
              <TextField
                isRequired
                fullWidth
                autoFocus
                name="name"
                maxLength={CATEGORY_NAME_MAX}
                value={name}
                onChange={setName}
              >
                <Label>Name</Label>
                <Input />
                <FieldError />
              </TextField>
            </Form>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" isDisabled={isPending} onPress={onClose}>
              Cancel
            </Button>
            <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>
              {isPending ? <Spinner size="sm" color="current" /> : null}
              {category ? "Save name" : "Create category"}
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
