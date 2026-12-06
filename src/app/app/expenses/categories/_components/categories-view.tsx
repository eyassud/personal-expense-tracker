"use client";

import { Plus } from "@gravity-ui/icons";
import { Button, Chip, Tabs, toast } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FormAlert } from "@/components/form-alert";
import type { CategoryDTO, CategoryWithUsageDTO } from "@/lib/data/categories";
import type { CategoriesTab } from "@/lib/validation/category";
import { messages } from "@/lib/validation/messages";
import type { FormError } from "@/lib/validation/results";

import { archiveCategoryAction, restoreCategoryAction } from "../actions";
import { CategoryList } from "./category-list";
import { CategoryNameDialog } from "./category-name-dialog";
import { DeleteCategoryDialog } from "./delete-category-dialog";

type Props = {
  categories: CategoryWithUsageDTO[];
  initialTab: CategoriesTab;
};

/** A dialog session: `session` gives each opening fresh form state. */
type NameDialogState = { isOpen: boolean; session: number; category: CategoryDTO | null };
type DeleteDialogState = { isOpen: boolean; category: CategoryDTO | null };

const PATH = "/app/expenses/categories";

/**
 * The interactive part of /app/expenses/categories. Data arrives as props from
 * the server; after a mutation the Server Action's refresh() sends new props.
 * Dialogs are local state, not routes (docs/routing.md §5).
 */
export function CategoriesView({ categories, initialTab }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<CategoriesTab>(initialTab);
  const [, startNavigation] = useTransition();
  const [isUpdating, startUpdate] = useTransition();
  const [nameDialog, setNameDialog] = useState<NameDialogState>({
    isOpen: false,
    session: 0,
    category: null,
  });
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState>({
    isOpen: false,
    category: null,
  });
  // Failures of actions that have no form of their own (archive, restore), UI.md §7.1.
  const [pageError, setPageError] = useState<FormError>();

  const active = categories.filter((c) => !c.isArchived);
  const archived = categories.filter((c) => c.isArchived);

  function changeTab(next: CategoriesTab) {
    setTab(next);
    // View state lives in the URL; the default stays out of it (routing.md §4.3).
    startNavigation(() => {
      router.replace(next === "active" ? PATH : `${PATH}?tab=${next}`, { scroll: false });
    });
  }

  const openCreate = () => {
    setPageError(undefined);
    setNameDialog((s) => ({ isOpen: true, session: s.session + 1, category: null }));
  };
  const openRename = (category: CategoryDTO) => {
    setPageError(undefined);
    setNameDialog((s) => ({ isOpen: true, session: s.session + 1, category }));
  };
  const openDelete = (category: CategoryDTO) => {
    setPageError(undefined);
    setDeleteDialog({ isOpen: true, category });
  };

  function setArchived(category: CategoryDTO, archive: boolean) {
    if (isUpdating) return;
    setPageError(undefined);
    startUpdate(async () => {
      try {
        const result = archive
          ? await archiveCategoryAction({ id: category.id })
          : await restoreCategoryAction({ id: category.id });
        if (!result.ok) {
          setPageError(result.formError ?? { title: messages.form.unexpectedTitle });
          return;
        }
        toast.success(archive ? "Category archived" : "Category restored");
      } catch {
        setPageError({ title: messages.form.network });
      }
    });
  }

  return (
    <div className="flex flex-col gap-4" aria-busy={isUpdating || undefined}>
      <div className="flex justify-end">
        <Button variant="secondary" onPress={openCreate}>
          <Plus aria-hidden />
          New category
        </Button>
      </div>

      <FormAlert error={pageError} />

      <Tabs
        selectedKey={tab}
        onSelectionChange={(key) => changeTab(key === "archived" ? "archived" : "active")}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Category status">
            <Tabs.Tab id="active">
              <span className="flex items-center gap-2">
                Active
                <Chip size="sm">{active.length}</Chip>
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="archived">
              <span className="flex items-center gap-2">
                Archived
                <Chip size="sm">{archived.length}</Chip>
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
        <Tabs.Panel id="active" className="pt-4">
          <CategoryList
            label="Active categories"
            categories={active}
            emptyText="You don't have any active categories. Create one to start sorting your expenses."
            onCreate={openCreate}
            onRename={openRename}
            onArchive={(category) => setArchived(category, true)}
            onRestore={(category) => setArchived(category, false)}
            onDelete={openDelete}
          />
        </Tabs.Panel>
        <Tabs.Panel id="archived" className="pt-4">
          <CategoryList
            label="Archived categories"
            categories={archived}
            emptyText="Archived categories appear here. They keep their past expenses but can't be picked for new ones."
            onRename={openRename}
            onArchive={(category) => setArchived(category, true)}
            onRestore={(category) => setArchived(category, false)}
            onDelete={openDelete}
          />
        </Tabs.Panel>
      </Tabs>

      <CategoryNameDialog
        key={nameDialog.session}
        isOpen={nameDialog.isOpen}
        category={nameDialog.category}
        onClose={() => setNameDialog((s) => ({ ...s, isOpen: false }))}
      />

      <DeleteCategoryDialog
        isOpen={deleteDialog.isOpen}
        category={deleteDialog.category}
        onClose={() => setDeleteDialog((s) => ({ ...s, isOpen: false }))}
      />
    </div>
  );
}
