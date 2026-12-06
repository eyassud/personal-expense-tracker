# UI Specification

This is the user interface spec for the personal expense tracker. The whole UI is built from **HeroUI v3** (`@heroui/react` + `@heroui/styles`, 3.2.x) components on their default theme. Every screen below is made only from HeroUI parts, so the result stays consistent, accessible, and easy to maintain.

> HeroUI v3 is very different from v2: components are compound (`Card.Header`), there's no provider, and forms share `Label` / `Description` / `FieldError`. Before using a component, read its page in `node_modules/@heroui/react/docs/components/` (the entry point is `node_modules/@heroui/react/docs/llms.txt`). Don't rely on v2 knowledge or on memory.

---

## 1. Ground rules

### 1.1 What "HeroUI only" means

| Allowed | Not allowed |
|---|---|
| HeroUI components and their compound parts, with their documented props (`variant`, `size`, `color`, `status`, `placement`, …) | Hand-built widgets: custom buttons, cards, dropdowns, modals, toggles, badges, charts, etc. (charts use `react-chartjs-2`, see §1.3) |
| Semantic HTML landmarks for structure only: `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, `<ul>/<li>` for nav lists | `<div onClick>`, `<span role="button">`, or any element that copies a HeroUI control |
| Tailwind **layout** utilities on `className`: `flex`, `grid`, `gap-*`, `p-*`, `m-*`, `w-*`, `max-w-*`, `min-w-*`, `h-*`, `items-*`, `justify-*`, `col-span-*`, `hidden`, `sm:/md:/lg:` responsive prefixes, `sr-only`, `truncate`, `tabular-nums` | Tailwind **visual** utilities that restyle components: custom colors, `bg-*`, `border-*`, `rounded-*`, `shadow-*`, gradients, arbitrary values such as `bg-[#123]` |
| HeroUI's semantic token classes on the app shell, as its docs require: `bg-background text-foreground` on `<body>` | Any CSS file, CSS module, `style={{…}}`, `@layer` rule, or override of HeroUI BEM classes or CSS variables |
| HeroUI's documented `buttonVariants()` / `linkVariants()` from `@heroui/styles` to give a `next/link` HeroUI styling (see §3.3) | `tailwind-variants` wrappers that add new variants |
| Icons from `@gravity-ui/icons` (the icon set HeroUI's own docs use), always `aria-hidden` and next to a text label or `aria-label` | Decorative SVGs, illustrations, emoji used as icons |

If something can't be built from HeroUI components, simplify the design. Don't invent a component.

### 1.3 The one exception: charts

Charts are drawn with Chart.js through `react-chartjs-2`, the only non-HeroUI visual component allowed. A chart always sits inside a HeroUI `Card`, takes its colors only from HeroUI theme tokens read at runtime (no custom palette, no hex values, no `style` prop), and keeps its title, legend, empty, loading and text-alternative parts in HeroUI. The rules are in `docs/charts.md`.

### 1.2 Design principles

1. **Clear at a glance.** The first screen answers "how much have I spent this month, and on what?" without scrolling on a phone.
2. **One primary action per view.** HeroUI's variant hierarchy is the visual language: `primary` (at most one per context) → `secondary` → `tertiary` (dismiss / cancel) → `danger` / `danger-soft` (destructive).
3. **Fast entry.** Adding an expense takes three fields and one tap: amount, category, description. Date defaults to today.
4. **Forgiving.** Destructive actions are confirmed with `AlertDialog`. Every mutation reports back with a `toast`.
5. **Accessible by default.** HeroUI's React Aria base provides keyboard, focus, and screen-reader behavior. Our job is not to break it (§8).
6. **Mobile-first.** Design for 360 px wide, then enhance at `sm` (640), `md` (768), and `lg` (1024).

---

## 2. Setup

### 2.1 Packages

```bash
npm i @heroui/react @heroui/styles @gravity-ui/icons next-themes
```

Peer dependencies (`react-aria-components`, `@internationalized/date`, etc.) are listed in HeroUI's `package.json`. Install whichever ones npm reports as missing.

### 2.2 `src/app/globals.css`, the only CSS in the app

```css
@import "tailwindcss";
@import "@heroui/styles";
```

Import order matters: Tailwind first. Delete the starter's `:root` variables, `@theme inline` block, `prefers-color-scheme` block, and `body { … }` rule. HeroUI's theme supplies the light and dark tokens. To keep Geist, put `font-sans` on `<body>` and keep the `--font-sans` mapping only if HeroUI's theming guide allows it without custom CSS. Otherwise use HeroUI's default font stack.

### 2.3 Theme and dark mode

- Use HeroUI's **built-in light and dark themes, unmodified**. No custom palette and no radius overrides.
- Follow `docs/guides/dark-mode.md`: `next-themes` with `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`. Add `suppressHydrationWarning` on `<html>` and `className="bg-background text-foreground font-sans"` on `<body>`.
- Theme choice is a `ToggleButtonGroup` (Light / System / Dark) on the Settings page (§4.7).
- The header also has a **dark-mode `Switch`** with no visible text: it is named by `aria-label="Dark mode"`, and the `Sun` / `Moon` icon in its thumb shows the state. `Switch.Control` must sit inside `Switch.Content` (the clickable part), as in HeroUI's "Without Label" example. It is on when the page is dark, including dark via System. Flipping it sets an explicit Light or Dark, and the Settings picker then shows that choice. Returning to System is done on Settings.
- Both controls render only in the browser (`use(browser())` inside `<Suspense>` with a same-size `Skeleton`), because the theme in effect isn't known on the server. Don't use a `mounted` effect (`docs/best-practices.md` §6.5).

### 2.4 Global providers (`src/app/providers.tsx`, `"use client"`)

- `next-themes` `ThemeProvider`
- `Toast.Provider` with `placement="bottom"` on mobile. One provider, mounted once.
- React Aria `RouterProvider` (from `react-aria-components`) wired to `useRouter().push`, so `href` on HeroUI collection items (`Dropdown.Item`, `Breadcrumbs.Item`, `ListBox.Item`) navigates client-side.
- Locale: follow the Next.js section of `docs/guides/frameworks.md` so the server and client render the same locale.

### 2.5 Server vs client components

HeroUI components are interactive, so the files that render them are client components. Pages stay server components that fetch through `src/lib/data/` and pass plain, serializable props into small client components (`ExpenseTable`, `ExpenseForm`, …). With `cacheComponents` on, wrap each data-dependent region in `<Suspense>` with a matching `Skeleton` fallback (§7.2).

---

## 3. App shell and navigation

### 3.1 Layout

```
┌──────────────────────────────────────────────────────────┐
│ <header>  Logo/Title     [Nav links ≥md]   [+ Add] (◉)   │  ← sticky top
├──────────────────────────────────────────────────────────┤
│ <main className="mx-auto w-full max-w-6xl p-4 md:p-8">   │
│   Page header: Typography.Heading + actions              │
│   Page content                                           │
└──────────────────────────────────────────────────────────┘
```

- **`<header>`**: `flex items-center justify-between gap-4 p-4`, with a `Separator` below it.
  - Left: app name as `Typography.Heading level={1}` on auth pages; on app pages it's a home link (§3.3), not an `h1`.
  - Center, `md` and up: primary nav links (§3.2).
  - Right: **Add expense** button (`variant="primary"`; icon-only with `aria-label="Add expense"` below `sm`), then the **dark-mode switch** (`Switch aria-label="Dark mode"` with a `Sun` / `Moon` `Switch.Icon`, no visible text; §2.3), then the **account menu**: `Dropdown` whose trigger is a `Button variant="ghost" isIconOnly aria-label="Account menu"` wrapping an `Avatar size="sm"` with `Avatar.Fallback` initials. Menu items: *Settings*, *Categories*, `Separator`, *Sign out* (danger).
  - Below `md`: a `Button variant="ghost" isIconOnly aria-label="Open navigation"` opens a **`Drawer`** (`placement="left"`) that contains the same nav links in a `<nav aria-label="Primary">` list.
- **Skip link:** the first focusable element is a `Link` with `className="sr-only focus:not-sr-only"` that points to `#main` ("Skip to content").
- **`<main id="main">`** holds one `Typography.Heading level={1}` per page.

### 3.2 Routes

| Route | Purpose | Nav label |
|---|---|---|
| `/sign-in`, `/sign-up` | Auth (no app shell, centered card) | n/a |
| `/app` | Dashboard: this month at a glance | Overview |
| `/app/expenses` | Full list: search, filter, sort, paginate | Expenses |
| `/app/expenses/categories` | Manage categories | Categories |
| `/app/settings` | Profile, currency, timezone, theme, sessions, danger zone | Settings |

The active route is marked with `aria-current="page"`, and the link uses the `primary` button variant instead of `ghost`.

### 3.3 Links that look like buttons

HeroUI v3 `Button` is an action, not a link. For navigation that should look like a button, use the documented composition pattern:

```tsx
import NextLink from "next/link";
import { buttonVariants } from "@heroui/styles";

<NextLink href="/expenses" className={buttonVariants({ variant: "ghost" })}>Expenses</NextLink>
```

For inline text links, use HeroUI `Link`, or `next/link` with `linkVariants()`.

---

## 4. Screens

### 4.1 Sign in / Sign up

- Centered column: `<main className="flex min-h-dvh items-center justify-center p-4">`.
- One `Card` (`className="w-full max-w-sm"`):
  - `Card.Header`: `Card.Title` "Sign in" / "Create your account", plus `Card.Description` with one line of context.
  - `Card.Content`: a `Form` with `validationBehavior="aria"` and `validationErrors` from the server action.
    - Sign up: `TextField` **Name** (`autoComplete="name"`, max 100), `TextField` **Email** (`type="email"`, `autoComplete="email"`), `TextField` **Password** (`type="password"`, `autoComplete="new-password"`, `Description` stating the rule). Each field has `Label`, `Input`, `Description` when helpful, and `FieldError`.
    - Sign in: **Email**, **Password** (`autoComplete="current-password"`).
    - Form-level error (bad credentials): `Alert status="danger"` above the fields, with `Alert.Title` "Email or password is incorrect". Never say which of the two was wrong.
    - Submit: `Button type="submit" variant="primary" className="w-full" isPending={pending}`, with a `Spinner size="sm" color="current"` while pending. The label stays visible ("Signing in…").
  - `Card.Footer`: "No account? **Create one**" as a `Link`.
- Password field: an `InputGroup` with `InputGroup.Suffix` holding a `ToggleButton isIconOnly aria-label="Show password"` that switches the input type.

### 4.2 Dashboard (`/app`)

The page header shows `Typography.Heading level={1}` "Overview" and a **month switcher**: `ButtonGroup` with *Previous month* (`isIconOnly`, `aria-label`), a centered `Typography.Paragraph` "December 2026" in an `aria-live="polite"` region, and *Next month* (disabled on the current month).

The grid is `grid gap-4 md:grid-cols-2 lg:grid-cols-3`:

1. **Total this month** (`Card`, `lg:col-span-1`)
   - `Card.Description` "Spent in December", then the amount as a `Typography.Heading level={2}` with `tabular-nums`, formatted by `Intl.NumberFormat(locale, { style: "currency", currency: user.currency })` from cents.
   - Below: a `Chip size="sm"` showing the change vs last month, e.g. "▲ 12% vs Nov". Use `color="danger"` when spending went up and `color="success"` when it went down. The arrow and words carry the meaning too, so color is never the only signal. Equal totals show "No change vs Nov". The chip is hidden when last month had no spending (a change from zero has no meaningful percentage).
   - `Typography.Paragraph size="sm" color="muted"`: "38 expenses".
2. **Spending by category** (`Card`, `lg:col-span-2`)
   - One row per category with spend, sorted descending. Each row is a `Meter` (`value` = share of month total) with `Label` set to the category name and `valueLabel` set to the formatted amount and share, e.g. "$412.50 · 31%", so the amount is announced, not only the percentage.
   - Show the top 6 categories, then a `Disclosure` "Show all categories" for the rest.
   - Data comes from `monthlySummaries.byCategory`, never by summing expenses on the client.
3. **Monthly spending** (`Card`, `md:col-span-2 lg:col-span-2`), a chart (`docs/charts.md`)
   - `Card.Title` "Monthly spending", `Card.Description` "Up to December 2026".
   - Vertical bars of the 12 months ending at the selected month (6 below `md`), from `monthlySummaries`. The selected month is full `--accent`, earlier months lighter. Tooltips show the full month and exact amount.
   - A `sr-only` table of all 12 months and amounts. `EmptyState` when all 12 months are 0.
4. **This month vs last** (`Card`, `md:col-span-2 lg:col-span-1`), a chart (`docs/charts.md`)
   - `Card.Title` "December vs November", `Card.Description` "Top categories", and a legend of two `Chip`s (selected month `primary`/`accent`, previous month `secondary`).
   - Horizontal bars per category: the selected month's top 5, then "Other" for the rest of either month. Selected month in `--accent`, previous in `--muted`. Long names are shortened on the axis below `md`; the tooltip shows the full name.
   - A `sr-only` table (category, both months). `EmptyState` when the selected month has no spending.
5. **Recent expenses** (`Card`, `md:col-span-2 lg:col-span-3`)
   - The last 5 expenses **of the selected month** in a compact, read-only table (Date, Description, Category, Amount; no actions), no pagination. An `EmptyState` when the month has none.
   - `Card.Footer`: a "View all expenses" link to `/app/expenses`.

**First-run empty state** (no expenses yet): instead of the grid, one `Card` holding an `EmptyState` with an icon, the heading "No expenses yet", the line "Add your first expense to see where your money goes.", and a primary **Add expense** link (styled with `buttonVariants`) to `/app/expenses`, where the add dialog lives (`docs/routing.md` §5).

### 4.3 Expenses (`/app/expenses`)

**Page header:** `h1` "Expenses", then a primary **Add expense** button above the list on every screen size (the header's global button isn't built: routing.md §5).

**Toolbar** (`Toolbar aria-label="Filter expenses"`, `flex flex-col gap-3 md:flex-row md:items-end`):
- `SearchField` (label "Search", visually hidden with `sr-only` on `Label`) that filters description and notes, debounced at 300 ms.
- `DateRangePicker` labeled "Date range", defaulting to the current month.
- `Select` with `selectionMode="multiple"` labeled "Categories". It lists active categories, then archived ones in a `ListBox.Section` titled "Archived".
- A `Button variant="tertiary"` "Clear filters" shown only when filters are set.
- Filters live in the URL query string, so results can be shared and the back button works.
- Below `md`, the filters (not the search) collapse into a `Disclosure` "Filters", with a `Badge` that counts active filters.

**Summary line** (`aria-live="polite"`): "24 expenses · $1,284.10".

**Results, `md` and up:** `Table`
- `Table.ScrollContainer` > `Table.Content aria-label="Expenses"` with `sortDescriptor` / `onSortChange`.
- Columns: **Date** (`allowsSorting`, default descending), **Description** (`isRowHeader`, `truncate`, with notes shown via `Tooltip` on an info icon if present), **Category** (`Chip size="sm" variant="soft"`; archived categories get an extra "Archived" `Chip`), **Amount** (`allowsSorting`, right-aligned, `tabular-nums`), **Actions** (column header `sr-only` "Actions").
- Actions cell: a `Dropdown` triggered by `Button isIconOnly variant="ghost" aria-label="Actions for {description}"` with **Edit** and **Delete** (danger).
- `Table.Body renderEmptyState` → `EmptyState` "No expenses match these filters" plus a **Clear filters** button.
- Below the table: `Pagination` with 25 per page, cursor-based on `{ date, _id }`: **Newer** / **Older** (Previous / Next). Cursor pages have no page numbers.

**Results, below `md`:** don't squeeze the table. Render a list of `Card variant="secondary"` rows, grouped under a `Typography.Heading level={2}` per day ("Today", "Yesterday", "Mon, Nov 30"):
- Row: description (`truncate`) and category `Chip` on the left, amount (`tabular-nums`) on the right. The whole card is one button that opens the edit `Sheet`.
- Delete is in the edit sheet's footer, not a swipe gesture (swipe can't be discovered and isn't accessible).
- Use the same Newer / Older `Pagination` as on desktop. ("Load more" was dropped: it would keep a growing copy of server data on the client, which docs/data-fetching.md rules out.)

### 4.4 Add / edit expense

One expense form, opened as a dialog on `/app/expenses` from **Add expense**, a row's **Edit** action, or a tapped card. It is local state, not a route (`docs/routing.md` §5). It is shown in two overlay containers:
- **`md` and up:** `Modal` (`Modal.Dialog className="sm:max-w-lg"`) with `Modal.Heading` "Add expense" / "Edit expense" and a `Modal.CloseTrigger`.
- **Below `md`:** `Sheet` from the bottom, with `Sheet.Handle` and `Sheet.Heading`, and the footer pinned above the keyboard.

Fields, in order:

| Field | Component | Rules |
|---|---|---|
| Amount | `NumberField` with `formatOptions={{ style: "currency", currency: user.currency }}`, `minValue={0.01}`, `maxValue={1_000_000_000}`, `isRequired`, `autoFocus` | Shown as currency, converted to whole cents with `Math.round(value * 100)` before submit. `inputMode="decimal"`. No stepper buttons on mobile. |
| Category | `Select` (or `ComboBox` when there are more than 10 categories), `isRequired` | Active categories only. When editing an expense whose category is archived, show that category as the current value with an "Archived" description. A "Manage categories" link to `/app/expenses/categories` sits under the field. |
| Description | `TextField`, `isRequired`, `maxLength={200}` | `Description` shows a character count only after 150 characters. |
| Date | `DatePicker`, `isRequired`, `maxValue={today}` | Defaults to today **in the user's timezone** (`today(user.timezone)` from `@internationalized/date`). Converted to UTC midnight of that calendar day before submit. |
| Notes | `TextField` with `TextArea`, `maxLength={1000}`, optional | Collapsed under a `Disclosure` "Add notes" on create. Open on edit if notes exist. |

Footer: `Button variant="tertiary" slot="close"` **Cancel**, and `Button type="submit" variant="primary" isPending` **Save expense**. In edit mode, a `Button variant="danger-soft"` **Delete** sits at the far start of the footer.

Behavior:
- Validate on submit, then live after the first submit. Server errors come back through `validationErrors` and land on the right `FieldError`.
- On success: close the overlay, show `toast.success("Expense added")`, and update the list (revalidate). After create, the toast offers an **Undo** action (`actionProps`) for 5 s.
- When the user dismisses a dirty form, confirm with `AlertDialog` ("Discard changes?").

### 4.5 Delete confirmation

`AlertDialog` with a danger icon, the heading "Delete this expense?", and a body naming the expense and amount: "“Lunch with Sam” · $18.40 will be permanently deleted." Buttons: **Cancel** (`tertiary`, default focus) and **Delete** (`danger`, `isPending`). On success: `toast("Expense deleted")`.

### 4.6 Categories (`/app/expenses/categories`)

- Header: `h1` "Categories" and a **New category** button (`secondary`).
- `Tabs` with **Active** and **Archived** (count in a `Chip size="sm"` inside each tab).
- Each tab: one `Card` holding a semantic `<ul aria-label="Active categories">` (not a `ListBox`: its options can't contain interactive elements such as the actions menu). Each `<li>` has the name, muted text with "12 expenses this month" (current month in the user's timezone), and a trailing actions `Dropdown`, with a `Separator` between rows:
  - Active: **Rename**, **Archive**, **Delete**. *Delete* is disabled when the category is in use, and the item's `Description` reads "Used by 42 expenses. Archive it instead." (a `Tooltip` would never show, because disabled menu items get no hover or focus). This matches the rule that categories with expenses are archived, never deleted.
  - Archived: **Restore**, **Delete** (only when unused).
- Create and rename happen in a small `Modal` with one `TextField` (max 50, `isRequired`). A case-insensitive duplicate name returns the `FieldError` "You already have a category called “Groceries”".
- Empty active tab: `EmptyState` with a **New category** button. Empty archived tab: `EmptyState` with the text "Archived categories appear here. They keep their past expenses but can't be picked for new ones."

### 4.7 Settings (`/app/settings`)

Single column, `max-w-2xl`, made of stacked `Card`s, each with a `Form` and its own **Save** button (`primary`, disabled until the card has changes):

1. **Profile:** `TextField` Name; Email as a read-only `TextField` with a `Description`.
2. **Preferences:**
   - Currency: `ComboBox` searchable over `Intl.supportedValuesOf("currency")`, showing "USD — US Dollar" via `Intl.DisplayNames`. `Alert status="warning"` under it: "Changing currency only relabels existing amounts. Nothing is converted."
   - Timezone: `ComboBox` over `Intl.supportedValuesOf("timeZone")`, pre-filled from the browser on sign up.
   - Theme: `ToggleButtonGroup` with `selectionMode="single"` (Light / System / Dark). It applies immediately, with no save step.
3. **Security:** a **Change password** `Form` (current password, new password with the 12–128 character rule in its `Description`), and a `Button variant="secondary"` **Sign out of all devices** confirmed by an `AlertDialog`. Behavior is in `docs/auth.md` §6.4.
4. **Danger zone:** `Card` with `Card.Title` "Delete account", a description of exactly what is deleted, and a `Button variant="danger"` that opens an `AlertDialog` requiring the user to type their email and enter their current password (two `TextField`s) before **Delete account** is enabled (re-authentication; see `docs/auth.md` §6.4).

---

## 5. Responsive behavior

| Concern | < 640 (`base`) | ≥ 640 (`sm`) | ≥ 768 (`md`) | ≥ 1024 (`lg`) |
|---|---|---|---|---|
| Navigation | `Drawer` (left) | `Drawer` | Inline header links | Inline header links |
| Add expense | Icon-only header button | Labeled header button | Labeled | Labeled |
| Expense form | Bottom `Sheet` | Bottom `Sheet` | `Modal` | `Modal` |
| Expense list | Day-grouped `Card`s + `Pagination` | Same | `Table` + `Pagination` | `Table` + `Pagination` |
| Filters | `Disclosure` | `Disclosure` | Inline `Toolbar` | Inline `Toolbar` |
| Dashboard grid | 1 column | 1 column | 2 columns | 3 columns |
| Page padding | `p-4` | `p-4` | `p-8` | `p-8` |

Rules:
- Use `min-h-dvh`, not `h-screen`, so mobile browser toolbars don't clip content.
- Nothing scrolls sideways at 320 px. Wide content uses `Table.ScrollContainer` or `ScrollShadow`.
- Aim for 44×44 px touch targets: keep HeroUI's default `md` size for controls on touch screens (check on a device). Use `size="sm"` only for chips and dense table actions on pointer devices, never for primary actions.
- Swap components for different breakpoints at the component level (render `Table` or the card list), not by hiding duplicated DOM with CSS. Use a `useMediaQuery` hook, and render the mobile variant on the server to avoid layout shift.

---

## 6. Content and formatting

- **Money:** always format from cents with `Intl.NumberFormat` and the user's currency. Never hard-code `$`. Use `tabular-nums` on every amount so columns line up.
- **Dates:** `Intl.DateTimeFormat` with the app's fixed `en-US` locale (`src/lib/format.ts`), so server and client render the same text. Lists use relative group headings ("Today", "Yesterday"), then "Mon, Nov 30", plus the year when it isn't the current year ("Sun, Nov 30, 2025"). Stored dates are UTC calendar days, so format them with `timeZone: "UTC"` to avoid off-by-one days.
- **Voice:** short, plain, sentence case. Buttons are verbs ("Save expense", not "OK"). Errors say what happened and what to do: "Amount must be at least $0.01."
- **Numbers in copy:** "1 expense" / "2 expenses" via `Intl.PluralRules`.

---

## 7. States

### 7.1 Feedback

| Situation | Component |
|---|---|
| Mutation succeeded | `toast.success(…)`, auto-dismiss, with an Undo action where possible |
| Mutation failed (network/server) | `Alert status="danger"` at the top of the form (or under the page `h1` for actions with no form), with a **Try again** action. The form stays open with its values kept. **No error toasts** (see `docs/errors-and-validation.md` §5) |
| Field validation | `FieldError` on the field **plus** a danger `Alert` summary at the top of the form ("Check the highlighted fields"). Focus moves to the first invalid field on submit |
| Form-level / auth error | `Alert status="danger"` at the top of the form |
| Persistent page notice | `Alert status="warning"` or `status="accent"` inside the page, never a toast |
| In-flight button | `isPending` + `Spinner size="sm" color="current"`, label kept |

### 7.2 Loading

- Every `<Suspense>` fallback copies the final layout with `Skeleton` (`Skeleton` blocks sized with layout utilities) so nothing jumps when data arrives: the summary card, 6 meter rows, two chart cards (`ChartSkeleton`, the same height as the charts), and 5 table rows.
- Show a `Spinner` only for actions under one second. Use `ProgressBar` with `isIndeterminate` for longer jobs (e.g. account deletion).

### 7.3 Empty and error

- Empty collections always use `EmptyState`, with a sentence and the next action, never a bare "No data".
- Route errors (`error.tsx`): a centered `Card` with `Alert status="danger"`, "Something went wrong", and a **Try again** button (`primary`, calls `retry()`), plus the error reference (`error.digest`). `not-found.tsx`: `Card` with `Alert status="warning"` and a link back to Overview. Details: `docs/errors-and-validation.md` §6.

---

## 8. Accessibility checklist (WCAG 2.2 AA)

HeroUI handles ARIA roles, keyboard interaction, focus trapping in overlays, and focus return. We are responsible for:

- [ ] **Every field has a visible `Label`.** Placeholders are examples, never labels. Fields with a hidden label (search) still render `Label` with `sr-only`.
- [ ] **Every icon-only `Button` has an `aria-label`** that includes context ("Actions for Lunch with Sam"). Icons are `aria-hidden`.
- [ ] **Every `Table`, `ListBox`, `Tabs.List`, `Toolbar`, and `Meter` has an accessible name** (`aria-label` or `Label`).
- [ ] **One `h1` per page and no skipped heading levels.** Use `Typography.Heading level`, and use `Card.Title` for card titles.
- [ ] **Landmarks:** `header`, `nav aria-label="Primary"`, `main id="main"`, plus a skip link.
- [ ] **Color is never the only signal:** spend changes have arrows and words, archived categories have a text chip, errors have text.
- [ ] **Contrast:** HeroUI's default tokens meet AA. Don't lower contrast with custom classes (also banned by §1.1).
- [ ] **Focus is never removed.** Keep HeroUI's focus rings. After a dialog closes, focus returns to its trigger (React Aria default). After deleting a row, move focus to the next row, or to the summary line if the list is now empty.
- [ ] **Live regions:** result counts and the month label use `aria-live="polite"`. Toasts are announced by HeroUI.
- [ ] **Motion:** HeroUI respects `prefers-reduced-motion`. Add no extra animation.
- [ ] **Zoom and reflow:** usable at 200% zoom and 320 px width with no lost content.
- [ ] **Forms:** `autoComplete` on identity fields, `inputMode="decimal"` for amounts, and errors announced and linked through `FieldError`.
- [ ] **Keyboard only:** every flow in §4 can be finished with Tab / Shift+Tab / Enter / Space / Esc / arrow keys. Check this manually before merging each screen.
- [ ] **Screen reader smoke test:** VoiceOver (macOS + iOS) on add, edit, and delete expense, and on sign in.

---

## 9. Component map

| Need | HeroUI component |
|---|---|
| Containers / sections | `Card` (`default`, `secondary`, `transparent`), `Surface`, `Separator` |
| Text | `Typography.Heading`, `Typography.Paragraph`, `Label`, `Description` |
| Actions | `Button`, `ButtonGroup`, `ToggleButton`, `ToggleButtonGroup`, `CloseButton`, `Link` |
| Menus | `Dropdown`, `ListBox` |
| Overlays | `Modal`, `Sheet`, `Drawer`, `AlertDialog`, `Popover`, `Tooltip` |
| Forms | `Form`, `TextField`, `Input`, `InputGroup`, `TextArea`, `NumberField`, `Select`, `ComboBox`, `SearchField`, `DatePicker`, `DateRangePicker`, `Switch`, `Checkbox`, `FieldError` |
| Data | `Table`, `Pagination`, `Chip`, `Badge`, `Meter`, `Avatar`, `EmptyState` |
| Feedback | `toast` / `Toast.Provider`, `Alert`, `Spinner`, `Skeleton`, `ProgressBar` |
| Layout helpers | `Tabs`, `Disclosure`, `Accordion`, `Toolbar`, `ScrollShadow` |

Not in HeroUI: charts, which use `react-chartjs-2` under the rules in `docs/charts.md` (category share still uses `Meter`; charts are for trends and comparisons). Deliberately left out: a navbar component (built from landmarks, `Link`, `Dropdown`, and `Drawer`), and data grids beyond `Table`.

---

## 10. Definition of done for any UI change

1. Uses only components from §9 (plus `react-chartjs-2` charts per §1.3) and only the utilities allowed in §1.1. No new CSS, no `style` prop. Charts also pass the `docs/charts.md` §11 checklist.
2. Works at 320, 768, and 1280 px, in light and dark mode.
3. Has loading (`Skeleton`), empty (`EmptyState`), and error states.
4. Passes the §8 checklist, including a keyboard-only run.
5. `npm run lint` and `npm run build` pass.
