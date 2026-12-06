"use client";

import { Pagination } from "@heroui/react";

type Props = {
  prevCursor: string | null;
  nextCursor: string | null;
  isPending: boolean;
  onNavigate: (cursor: string | null) => void;
};

/**
 * Previous / Next through cursor pages, on every screen size (docs/UI.md §4.3).
 * "Previous" with no cursor of its own goes back to the newest page.
 */
export function ExpensePagination({ prevCursor, nextCursor, isPending, onNavigate }: Props) {
  if (!prevCursor && !nextCursor) return null;

  return (
    <Pagination className="w-full justify-center">
      <Pagination.Content>
        <Pagination.Item>
          <Pagination.Previous
            isDisabled={!prevCursor || isPending}
            onPress={() => onNavigate(prevCursor)}
          >
            <Pagination.PreviousIcon />
            <span>Newer</span>
          </Pagination.Previous>
        </Pagination.Item>
        <Pagination.Item>
          <Pagination.Next
            isDisabled={!nextCursor || isPending}
            onPress={() => onNavigate(nextCursor)}
          >
            <span>Older</span>
            <Pagination.NextIcon />
          </Pagination.Next>
        </Pagination.Item>
      </Pagination.Content>
    </Pagination>
  );
}
