# UI specification

The interface for the expense tracker, built only from [HeroUI v3](https://heroui.com/docs/react/components) components with the default theme. Checked against `@heroui/react` 3.2.9.

HeroUI is set up, and `/login`, `/signup`, a minimal `/dashboard` and the header with its account menu are built. The rest describes the target.

## 1. Rules

1. **Every visible element is a HeroUI component.** If HeroUI has no component for something, change the design; do not build one.
2. **No custom CSS.** `globals.css` contains two imports and nothing else. No CSS modules, `style` props, theme overrides, `tv()` variants or arbitrary Tailwind values such as `w-[347px]`.
3. **Appearance comes from component props** (`variant`, `size`, `color`, `status`), never from classes.
4. **App components only compose HeroUI components** and hold data or behaviour. `AddExpense` is fine; `FancyButton` is not.

HeroUI has no grid, stack, container or navbar component, so arranging components needs a little more:

| Allowed | For |
| --- | --- |
| Unstyled `header`, `nav`, `main`, `section`, `ul`, `li`, `div` | Page structure and landmarks |
| Tailwind layout utilities: `flex`, `grid`, `gap-*`, `p-*`, `m*-auto`, `max-w-*`, `w-full`, `h-*` on `Skeleton`, `sticky`, `top-0`, `z-10`, `hidden`, breakpoint prefixes | Arranging components |
| `text-end`, `tabular-nums` | Aligning amounts |
| `sr-only`, `focus:not-sr-only` | Screen-reader text and the skip link |
| `bg-background text-foreground` on `<body>` | HeroUI's required page setup |
| `text-danger-soft-foreground` on `FieldError` | Readable error text (section 7) |
| `buttonVariants()` / `linkVariants()` on `next/link` | HeroUI's documented way to style router links |
| `@gravity-ui/icons` | The icon set HeroUI's docs use |

Colour, border, radius, shadow and font-size utilities are not allowed anywhere else.

## 2. Setup

```bash
npm i @heroui/react @heroui/styles @gravity-ui/icons next-themes
```

`next-themes` is what HeroUI recommends for dark mode in Next.js. The existing `@tailwindcss/turbopack` loader needs no change.

`app/globals.css`, in full (import order matters):

```css
@import "tailwindcss";
@import "@heroui/styles";
```

`app/providers.tsx`:

```tsx
"use client";

import { I18nProvider, Toast } from "@heroui/react";
import { ThemeProvider } from "next-themes";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <I18nProvider locale="en-US">
        {children}
        <Toast.Provider placement="bottom end" />
      </I18nProvider>
    </ThemeProvider>
  );
}
```

`app/layout.tsx` (keep the real `metadata` export here too):

```tsx
import { Geist } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const geist = Geist({ subsets: ["latin"] });

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-US" suppressHydrationWarning>
      <body className={`${geist.className} bg-background text-foreground`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

- `geist.className` applies the font without any CSS.
- Keep the locale fixed. HeroUI's guide reads it from `headers()`, but doing that in the root layout makes every route wait for the request and defeats the static shell.
- Components with a `render` prop or event handlers must be in a `"use client"` file. Passing a `render` function from a server component fails the build.

## 3. App shell

Signed-in routes share one layout: a skip link, a sticky header and one `<main id="main">`.

| Part | Components | Below `md` (768px) | `md` and up |
| --- | --- | --- | --- |
| Header | `Surface` around `<header>` | Menu button, app name, **Add expense**, account menu | App name, nav links, **Add expense**, account menu |
| Navigation | `next/link` + `buttonVariants` | In a `Drawer` with `placement="left"` | Inline |
| Account | `Dropdown` with an `Avatar` trigger | Avatar only | Avatar and name |
| Page | `<main>` | `px-4 py-6`, one column | `px-6`, centred, `max-w-6xl` |

The account menu shows the name and email, then Settings and Log out. If the profile cannot be loaded, it is labelled "Account" and still offers Log out.

Built so far: the app name, which links to `/dashboard`, and the account menu without Settings. Add the navigation links, the drawer, **Add expense** and Settings along with the features they lead to.

Navigation is Dashboard, Expenses and Categories. The current page has `aria-current="page"` as well as a different variant:

```tsx
"use client";

import { buttonVariants } from "@heroui/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: string }) {
  const isCurrent = usePathname() === href;

  return (
    <Link
      href={href}
      aria-current={isCurrent ? "page" : undefined}
      className={buttonVariants({ variant: isCurrent ? "secondary" : "ghost" })}
    >
      {children}
    </Link>
  );
}
```

Do not use `Tabs` for page navigation; it announces panels, not pages. Close the drawer when a link is followed.

**Add expense** is in the header on every page and screen size, because it is the most frequent action.

## 4. Pages

Each page has one `Typography type="h1"`, then content in `flex flex-col gap-6`. `Card.Title` renders an `h3` by default; render it as `h2` when it sits directly under the page title.

### Log in and sign up

Centred `Card`, `max-w-sm`, on an otherwise empty page.

- `Form` with `TextField`, `Label`, `Input` and `FieldError` for name and email.
- Password uses `InputGroup` with an icon-only `Button` in the suffix, labelled "Show password" / "Hide password". Sign up adds a `Description`: "Use at least 15 characters."
- Full-width submit `Button` with `isPending`. A `Link` below switches between the two pages.
- Wrong credentials show one `Alert`: "Email or password is incorrect." Never say which.
- Keep what the current pages already do: `method="post"`, the `autoComplete` values, and clearing the password when the route is hidden.

### Dashboard (`/dashboard`)

| Section | Components | Layout |
| --- | --- | --- |
| Summary: spent this month, last month, number of expenses | Three `Card`s, value in `Typography` | 1 column, 3 from `sm` |
| Spending by category | `Card` with one `Meter` per category, largest first | Full width, half from `lg` |
| Recent expenses (5) | `Card` with an expense list and a "View all" link | Full width, half from `lg` |

HeroUI has no charts. Each `Meter` shows a category's share of the month: `maxValue` is the month's total, and the label shows the category name and amount. `Meter` cannot take a category's own colour, so put a `ColorSwatch` beside the label and leave every bar the same colour.

Write comparisons as text ("$120 more than November"). Spending more is not an error, so do not colour it as one.

### Expenses (`/expenses`)

**Filters:** `SearchField` for description, `Select` for category, `DateRangePicker` for dates. From `md` they sit in a row; below that, search stays visible and a **Filters** button opens the rest in a bottom `Drawer`. Filters and page number live in the URL, so they survive reload and can be shared. Active filters appear in a removable `TagGroup`.

**Results:** a table does not fit a phone, so there are two layouts of the same data. Hide one with `hidden md:block` / `md:hidden`, which also hides it from screen readers.

| Below `md` | `md` and up |
| --- | --- |
| `ul` of `Card`s: description and amount on the first line, category and date on the second, actions menu at the end | `Table`: Date, Description (row header), Category, Amount (end-aligned), Actions |

- Newest first. Show the category name when an expense has no description.
- Category is a `ColorSwatch` plus its name.
- Row actions are a `Dropdown` with Edit and Delete. Its icon-only trigger is labelled per row: "Actions for Lunch, $12.50".
- `Pagination` with a `Summary` ("1–25 of 120"); previous and next only below `md`.

### Categories (`/categories`)

A responsive grid of `Card`s (1, 2, then 3 columns), each with swatch, name, number of expenses and an actions `Dropdown`.

- The form is a `Modal` with a `TextField` for the name (50 characters at most) and a `ColorSwatchPicker` of preset colours. Give each swatch a readable name.
- Categories with expenses offer **Archive**; unused ones offer **Delete**. Archived categories go in a collapsed `Disclosure` with **Restore**.
- A duplicate name, ignoring case, is a `FieldError` on the name.

### Settings (`/settings`)

One `Card` per group:

- **Profile:** name `TextField`; email is read-only.
- **Currency:** `ComboBox`. Disabled once any expense exists, with a `Description` saying why: amounts are not converted.
- **Appearance:** `RadioGroup` with System, Light and Dark. Render it after mount, because the server does not know the theme.

## 5. Forms

Adding and editing use the same `Modal`, which HeroUI already fits to small screens and the on-screen keyboard. This is the reference pattern:

```tsx
"use client";

import {
  Alert, Button, Calendar, ColorSwatch, DateField, DatePicker, FieldError,
  Form, Input, Label, ListBox, Modal, NumberField, Select, TextField,
} from "@heroui/react";
import {
  getLocalTimeZone, today, type DateValue,
} from "@internationalized/date";
import { useLayoutEffect, useState } from "react";
import type { ExpenseInput } from "@/lib/validation/expense";

type Category = { id: string; name: string; color: string };

type AddExpenseProps = {
  categories: Category[];
  currency: string;
  formError?: string;
  isPending: boolean;
  onSubmit: (input: ExpenseInput) => void;
};

export function AddExpense({
  categories, currency, formError, isPending, onSubmit,
}: AddExpenseProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState(NaN); // NaN is an empty NumberField.
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState<DateValue | null>(null);
  const [description, setDescription] = useState("");

  function open() {
    setAmount(NaN);
    setCategoryId("");
    setDate(today(getLocalTimeZone()));
    setDescription("");
    setIsOpen(true);
  }

  // Next.js hides routes instead of unmounting them, so close on leave.
  useLayoutEffect(() => () => setIsOpen(false), []);

  return (
    <Modal>
      <Button variant="secondary" onPress={open}>
        Add expense
      </Button>
      <Modal.Backdrop
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        isDismissable={false}
      >
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>Add expense</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <Form
                id="add-expense"
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  onSubmit({
                    amount,
                    categoryId,
                    date: date?.toString() ?? "",
                    description,
                  });
                }}
              >
                {formError && (
                  <Alert status="danger" role="alert">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Title>{formError}</Alert.Title>
                    </Alert.Content>
                  </Alert>
                )}

                <NumberField
                  name="amount"
                  isRequired
                  fullWidth
                  variant="secondary"
                  minValue={0.01}
                  value={amount}
                  onChange={setAmount}
                  formatOptions={{ style: "currency", currency }}
                >
                  <Label>Amount</Label>
                  <NumberField.Group>
                    <NumberField.Input />
                  </NumberField.Group>
                  <FieldError className="text-danger-soft-foreground" />
                </NumberField>

                <Select
                  name="categoryId"
                  isRequired
                  fullWidth
                  variant="secondary"
                  value={categoryId || null}
                  onChange={(id) => setCategoryId(String(id ?? ""))}
                >
                  <Label>Category</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {categories.map(({ id, name, color }) => (
                        <ListBox.Item key={id} id={id} textValue={name}>
                          <ColorSwatch color={color} size="xs" aria-hidden />
                          {name}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                  <FieldError className="text-danger-soft-foreground" />
                </Select>

                <DatePicker name="date" isRequired value={date} onChange={setDate}>
                  <Label>Date</Label>
                  <DateField.Group fullWidth variant="secondary">
                    <DateField.Input>
                      {(segment) => <DateField.Segment segment={segment} />}
                    </DateField.Input>
                    <DateField.Suffix>
                      <DatePicker.Trigger>
                        <DatePicker.TriggerIndicator />
                      </DatePicker.Trigger>
                    </DateField.Suffix>
                  </DateField.Group>
                  <FieldError className="text-danger-soft-foreground" />
                  <DatePicker.Popover>
                    <Calendar aria-label="Expense date">
                      <Calendar.Header>
                        <Calendar.Heading />
                        <Calendar.NavButton slot="previous" />
                        <Calendar.NavButton slot="next" />
                      </Calendar.Header>
                      <Calendar.Grid>
                        <Calendar.GridHeader>
                          {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
                        </Calendar.GridHeader>
                        <Calendar.GridBody>
                          {(date) => <Calendar.Cell date={date} />}
                        </Calendar.GridBody>
                      </Calendar.Grid>
                    </Calendar>
                  </DatePicker.Popover>
                </DatePicker>

                <TextField
                  name="description"
                  maxLength={500}
                  fullWidth
                  variant="secondary"
                  value={description}
                  onChange={setDescription}
                >
                  <Label>Description (optional)</Label>
                  <Input />
                  <FieldError className="text-danger-soft-foreground" />
                </TextField>
              </Form>
            </Modal.Body>
            <Modal.Footer>
              <Button slot="close" variant="ghost">Cancel</Button>
              <Button
                type="submit"
                form="add-expense"
                variant="secondary"
                isPending={isPending}
              >
                Save expense
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
```

- **Values** live in typed state and are sent as a plain object, never `FormData` (`docs/data-mutations.md`, section 6). Keep `name` on each field so server errors find it.
- **Labels** are always visible. Placeholders are never the only hint. Mark optional fields "(optional)".
- **Validation** runs on submit, and HeroUI focuses the first invalid field. Return server errors through the `Form`'s `validationErrors`, keyed by field name. Each invalid field shows a `FieldError`.
- **Every failed submit** also shows an `Alert` with `role="alert"` at the top of the form: "Check the highlighted fields." for invalid fields, or the specific problem. Keep everything the user typed. The code is in `docs/errors-and-validation.md`, section 5.
- **Accidental loss:** form modals set `isDismissable={false}` so a stray tap outside does not close them. Escape, Cancel and the close button still work.
- **Fields inside cards and modals** use `variant="secondary"`, which stays visible on a white surface.

Values at the edges:

| Field | Form sends | Server stores |
| --- | --- | --- |
| Amount | Major units, `12.57` | `amountMinor: 1257`. Round to an integer using the currency's own decimal places (JPY has 0). Set `minValue` to its smallest unit too. |
| Date | `2026-12-24` | Midnight UTC. Format with `timeZone: "UTC"` or it can show the wrong day. |
| Category | Category id | Check that it belongs to the signed-in user. |

When adding, default the date to today in the browser's time zone, set as the modal opens. When editing, still offer the expense's current category if it has been archived.

## 6. States

| State | Pattern |
| --- | --- |
| Loading | `Skeleton`s matching the final layout, as the `<Suspense>` fallback. The shell, title and filters show immediately. |
| Saving | `isPending` on the pressed `Button`, which also blocks a second submit. |
| Saved | Close the modal, then `toast.success("Expense added")`. |
| No expenses yet | `EmptyState` with one sentence and an **Add expense** button. |
| No matches | `EmptyState` with **Clear filters**. |
| Failed to load | `Alert status="danger"` with **Try again**, in place of that section only. |
| Deleting | `AlertDialog` naming the item: "Delete Lunch, $12.50? This can't be undone." Buttons: Cancel and Delete. |

- Toasts disappear after 4 seconds, so use them only for confirmations. Errors stay on the page.
- After a delete, move focus to the page heading or the next row, since the trigger no longer exists.
- Next.js hides routes instead of unmounting them. Every page that owns a modal, drawer or menu must close it on leave, as `AddExpense` does. Filters may keep their state.

## 7. Accessibility

Target: WCAG 2.2 AA. HeroUI supplies focus trapping and return, keyboard support, roles and reduced motion. The app is responsible for the rest.

- Everything works by keyboard, with HeroUI's focus ring left alone.
- Icon-only buttons have an `aria-label`. Decorative icons and swatches have `aria-hidden`.
- Colour never carries meaning alone: categories always show a name, errors always show text.
- Headings go in order, every page has a unique `<title>`, and `nav` elements are labelled.
- Buttons stay at `md` or `lg` on touch layouts (40px or more). `sm` is for dense desktop use only.

### Contrast

Body text needs 4.5:1. HeroUI's default theme misses that in places. Ratios below are calculated from the theme's colour values, light / dark:

| Use | Ratio | Instead of | Ratio |
| --- | --- | --- | --- |
| `Button variant="secondary"` for the main action | 5.1 / 6.0 | `primary` | 3.6 / 3.6 |
| `Button variant="danger-soft"` for destructive actions | 5.5 / 5.5 | `danger` | 3.5 / 4.4 |
| `text-danger-soft-foreground` on `FieldError` | 6.7 / 6.3 | Default `FieldError` text | 3.6 / 4.0 |
| Muted text on a `Card` | 4.8 / 6.7 | Muted text on the page background | 4.4 / 7.7 |

Use `ghost` for the quieter action beside a main one, such as Cancel. Allow one main action per view or dialog.

**Known gaps.** These come from the default theme and cannot be fixed under the no-CSS rule:

- Labels and date placeholders turn red when a field is invalid (3.6 in light mode).
- Table column headers are muted text on grey (4.2 in light mode).
- The selected day in a calendar is white on blue (3.6).

Closing them means overriding a few theme colours (`--accent`, `--danger`, `--muted`) in `globals.css`. That is HeroUI's supported theming method, but it is custom CSS, so it needs a deliberate exception to rule 2. With it, `primary` and `danger` buttons become usable too. Until then, do not claim full AA conformance.

## 8. Responsive behaviour

Design for 320px first, then add columns.

| Width | Layout |
| --- | --- |
| Under 640px | One column, drawer navigation, expense cards |
| `sm` 640px | Summary and category grids gain columns |
| `md` 768px | Inline navigation, inline filters, expense table |
| `lg` 1024px | Dashboard sections side by side |

- Nothing scrolls sideways at 320px or at 400% zoom, except inside `Table.ScrollContainer`.
- Fields are `fullWidth` in forms. Long names wrap or use `Typography truncate`; amounts never truncate.
- Nothing depends on hover.

## 9. Writing

- Sentence case. Buttons say what they do: "Save expense", not "Submit".
- Say "expense" and "category" everywhere, never "transaction" or "tag".
- Errors say what to do next: "Enter an amount greater than 0."
- Format money with `Intl.NumberFormat` and the user's currency.

## 10. Before merging a UI change

- [ ] Only HeroUI components and the utilities in section 1; `globals.css` is still two lines
- [ ] Checked at 320, 768 and 1280px, in light and dark
- [ ] Completed the main task using only the keyboard
- [ ] Loading, empty, error and saving states exist
- [ ] Overlays are closed after navigating away and back
- [ ] An automated check such as axe reports nothing beyond the known gaps
- [ ] `npm run lint` and `npm run build` pass
