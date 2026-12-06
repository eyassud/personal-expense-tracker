"use client";

import { Ellipsis } from "@gravity-ui/icons";
import {
  Button,
  Card,
  Description,
  Dropdown,
  EmptyState,
  Label,
  Separator,
  Typography,
} from "@heroui/react";
import type { CategoryDTO, CategoryWithUsageDTO } from "@/lib/data/categories";
import { categoryInUse } from "@/lib/validation/messages";

type Props = {
  /** Accessible name of the list, e.g. "Active categories". */
  label: string;
  categories: CategoryWithUsageDTO[];
  emptyText: string;
  /** When given, the empty state offers a "New category" button. */
  onCreate?: () => void;
  onRename: (category: CategoryDTO) => void;
  onArchive: (category: CategoryDTO) => void;
  onRestore: (category: CategoryDTO) => void;
  onDelete: (category: CategoryDTO) => void;
};

function usageText(monthCount: number): string {
  if (monthCount === 0) return "No expenses this month";
  return monthCount === 1 ? "1 expense this month" : `${monthCount} expenses this month`;
}

/**
 * One tab's categories (docs/UI.md §4.6): a Card holding a semantic list. Each
 * row has a trailing actions Dropdown. A plain list is used instead of ListBox
 * because ListBox options can't contain interactive elements.
 */
export function CategoryList({
  label,
  categories,
  emptyText,
  onCreate,
  onRename,
  onArchive,
  onRestore,
  onDelete,
}: Props) {
  if (categories.length === 0) {
    return (
      <EmptyState className="flex flex-col items-center gap-4 py-12 text-center">
        <Typography.Paragraph>{emptyText}</Typography.Paragraph>
        {onCreate ? (
          <Button variant="secondary" onPress={onCreate}>
            New category
          </Button>
        ) : null}
      </EmptyState>
    );
  }

  return (
    <Card>
      <Card.Content>
        <ul aria-label={label} className="flex flex-col">
          {categories.map((category, index) => {
            const inUse = category.totalCount > 0;
            return (
              <li key={category.id} className="flex flex-col">
                {index > 0 ? <Separator /> : null}
                <div className="flex items-center gap-3 py-3">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Typography.Paragraph weight="medium" truncate>
                      {category.name}
                    </Typography.Paragraph>
                    <Typography.Paragraph size="sm" color="muted">
                      {usageText(category.monthCount)}
                    </Typography.Paragraph>
                  </div>
                  <Dropdown>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      aria-label={`Actions for ${category.name}`}
                    >
                      <Ellipsis aria-hidden />
                    </Button>
                    <Dropdown.Popover placement="bottom end">
                      <Dropdown.Menu
                        aria-label={`Actions for ${category.name}`}
                        disabledKeys={inUse ? ["delete"] : []}
                        onAction={(key) => {
                          if (key === "rename") onRename(category);
                          if (key === "archive") onArchive(category);
                          if (key === "restore") onRestore(category);
                          if (key === "delete") onDelete(category);
                        }}
                      >
                        {category.isArchived ? (
                          <Dropdown.Item id="restore" textValue="Restore">
                            <Label>Restore</Label>
                          </Dropdown.Item>
                        ) : (
                          <>
                            <Dropdown.Item id="rename" textValue="Rename">
                              <Label>Rename</Label>
                            </Dropdown.Item>
                            <Dropdown.Item id="archive" textValue="Archive">
                              <Label>Archive</Label>
                            </Dropdown.Item>
                          </>
                        )}
                        <Dropdown.Item id="delete" textValue="Delete" variant="danger">
                          <div className="flex flex-col">
                            <Label>Delete</Label>
                            {inUse ? (
                              <Description>{categoryInUse(category.totalCount)}</Description>
                            ) : null}
                          </div>
                        </Dropdown.Item>
                      </Dropdown.Menu>
                    </Dropdown.Popover>
                  </Dropdown>
                </div>
              </li>
            );
          })}
        </ul>
      </Card.Content>
    </Card>
  );
}
