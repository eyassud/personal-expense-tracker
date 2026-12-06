"use client";

import {
  Button,
  Calendar,
  DateField,
  DatePicker,
  Description,
  Disclosure,
  FieldError,
  Form,
  Input,
  Label,
  linkVariants,
  ListBox,
  NumberField,
  Select,
  TextArea,
  TextField,
} from "@heroui/react";
import { parseDate, type CalendarDate, type DateValue } from "@internationalized/date";
import NextLink from "next/link";
import { useState, type FormEvent, type RefObject } from "react";

import { FormAlert } from "@/components/form-alert";
import type { CategoryDTO } from "@/lib/data/categories";
import type { ExpenseDTO } from "@/lib/data/expenses";
import { centsToDecimalString } from "@/lib/format";
import type { CreateExpenseInput } from "@/lib/validation/expense";
import type { FormError } from "@/lib/validation/results";

/** Typed form state (docs/data-mutations.md §6.1). */
export type ExpenseFormValues = {
  /** In currency units as the NumberField reports it; undefined when empty. */
  amount: number | undefined;
  categoryId: string | null;
  description: string;
  date: CalendarDate | null;
  notes: string;
};

export function initialExpenseValues(
  expense: ExpenseDTO | null,
  todayYmd: string,
): ExpenseFormValues {
  if (!expense) {
    return {
      amount: undefined,
      categoryId: null,
      description: "",
      date: parseDate(todayYmd),
      notes: "",
    };
  }
  return {
    amount: Number(centsToDecimalString(expense.amount)),
    categoryId: expense.categoryId,
    description: expense.description,
    date: parseDate(expense.date),
    notes: expense.notes ?? "",
  };
}

/**
 * Form state → the action's input. Amount goes as a decimal string and the date
 * as "YYYY-MM-DD"; the shared schema converts them (cents, UTC midnight on the server).
 */
export function toExpenseInput(values: ExpenseFormValues): CreateExpenseInput {
  return {
    amount:
      values.amount === undefined || Number.isNaN(values.amount) ? "" : values.amount.toFixed(2),
    date: values.date?.toString() ?? "",
    categoryId: values.categoryId ?? "",
    description: values.description,
    notes: values.notes,
  };
}

export function sameExpenseValues(a: ExpenseFormValues, b: ExpenseFormValues): boolean {
  const x = toExpenseInput(a);
  const y = toExpenseInput(b);
  return (
    x.amount === y.amount &&
    x.date === y.date &&
    x.categoryId === y.categoryId &&
    x.description === y.description &&
    x.notes === y.notes
  );
}

type Props = {
  formId: string;
  formRef: RefObject<HTMLFormElement | null>;
  values: ExpenseFormValues;
  onChange: (patch: Partial<ExpenseFormValues>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  fieldErrors: Record<string, string[]>;
  formError?: FormError;
  categories: CategoryDTO[];
  currency: string;
  todayYmd: string;
  /** The category the expense has now; shown even if archived (UI.md §4.4). */
  currentCategoryId: string | null;
  isEdit: boolean;
};

/** The add / edit expense fields (docs/UI.md §4.4). Submit buttons live in the dialog footer. */
export function ExpenseFormFields({
  formId,
  formRef,
  values,
  onChange,
  onSubmit,
  fieldErrors,
  formError,
  categories,
  currency,
  todayYmd,
  currentCategoryId,
  isEdit,
}: Props) {
  const [notesOpen, setNotesOpen] = useState(isEdit && values.notes.length > 0);
  const options = categories.filter((c) => !c.isArchived || c.id === currentCategoryId);

  return (
    <Form
      id={formId}
      ref={formRef}
      className="flex flex-col gap-4"
      validationBehavior="aria"
      validationErrors={fieldErrors}
      onSubmit={onSubmit}
    >
      <FormAlert error={formError} />

      <NumberField
        isRequired
        fullWidth
        autoFocus
        name="amount"
        value={values.amount ?? Number.NaN}
        onChange={(amount) =>
          onChange({ amount: amount === undefined || Number.isNaN(amount) ? undefined : amount })
        }
        formatOptions={{ style: "currency", currency }}
        minValue={0.01}
        maxValue={1_000_000_000}
      >
        <Label>Amount</Label>
        <NumberField.Group>
          <NumberField.Input />
        </NumberField.Group>
        <FieldError />
      </NumberField>

      <Select
        isRequired
        fullWidth
        name="categoryId"
        placeholder="Choose a category"
        value={values.categoryId}
        onChange={(key) => onChange({ categoryId: key == null ? null : String(key) })}
      >
        <Label>Category</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        {options.length === 0 ? (
          <Description>You don&apos;t have any active categories.</Description>
        ) : null}
        <Select.Popover>
          <ListBox>
            {options.map((category) => (
              <ListBox.Item key={category.id} id={category.id} textValue={category.name}>
                <Label>{category.name}</Label>
                {category.isArchived ? <Description>Archived</Description> : null}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
        <FieldError />
      </Select>
      <NextLink href="/app/expenses/categories" className={`${linkVariants().base()} -mt-2 text-sm`}>
        Manage categories
      </NextLink>

      <TextField
        isRequired
        fullWidth
        name="description"
        maxLength={200}
        value={values.description}
        onChange={(description) => onChange({ description })}
      >
        <Label>Description</Label>
        <Input />
        {values.description.length > 150 ? (
          <Description>{values.description.length} / 200 characters</Description>
        ) : null}
        <FieldError />
      </TextField>

      <DatePicker
        isRequired
        name="date"
        value={values.date}
        maxValue={parseDate(todayYmd)}
        onChange={(date: DateValue | null) => onChange({ date: date as CalendarDate | null })}
      >
        <Label>Date</Label>
        <DateField.Group fullWidth>
          <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
          <DateField.Suffix>
            <DatePicker.Trigger>
              <DatePicker.TriggerIndicator />
            </DatePicker.Trigger>
          </DateField.Suffix>
        </DateField.Group>
        <FieldError />
        <DatePicker.Popover>
          <Calendar aria-label="Expense date">
            <Calendar.Header>
              <Calendar.YearPickerTrigger>
                <Calendar.YearPickerTriggerHeading />
                <Calendar.YearPickerTriggerIndicator />
              </Calendar.YearPickerTrigger>
              <Calendar.NavButton slot="previous" />
              <Calendar.NavButton slot="next" />
            </Calendar.Header>
            <Calendar.Grid>
              <Calendar.GridHeader>
                {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
              </Calendar.GridHeader>
              <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
            </Calendar.Grid>
            <Calendar.YearPickerGrid>
              <Calendar.YearPickerGridBody>
                {({ year }) => <Calendar.YearPickerCell year={year} />}
              </Calendar.YearPickerGridBody>
            </Calendar.YearPickerGrid>
          </Calendar>
        </DatePicker.Popover>
      </DatePicker>

      <Disclosure
        isExpanded={notesOpen || Boolean(fieldErrors.notes)}
        onExpandedChange={setNotesOpen}
      >
        <Disclosure.Heading>
          <Button slot="trigger" variant="ghost" size="sm">
            {isEdit ? "Notes" : "Add notes"}
            <Disclosure.Indicator />
          </Button>
        </Disclosure.Heading>
        <Disclosure.Content>
          <Disclosure.Body>
            <TextField
              fullWidth
              name="notes"
              maxLength={1000}
              value={values.notes}
              onChange={(notes) => onChange({ notes })}
            >
              <Label>Notes</Label>
              <TextArea rows={3} />
              <FieldError />
            </TextField>
          </Disclosure.Body>
        </Disclosure.Content>
      </Disclosure>
    </Form>
  );
}
