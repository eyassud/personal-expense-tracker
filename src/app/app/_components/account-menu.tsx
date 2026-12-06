"use client";

import { Avatar, Button, Dropdown, Label, Separator, Typography } from "@heroui/react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** Account menu in the app header (docs/UI.md §3.1). */
export function AccountMenu({ name, email }: { name: string; email: string }) {
  const router = useRouter();

  return (
    <Dropdown>
      <Button variant="ghost" isIconOnly aria-label="Account menu">
        <Avatar size="sm">
          <Avatar.Fallback>{initials(name)}</Avatar.Fallback>
        </Avatar>
      </Button>
      <Dropdown.Popover placement="bottom end">
        <div className="px-3 pt-2 pb-1">
          <Typography.Paragraph size="sm" weight="medium" truncate>
            {name}
          </Typography.Paragraph>
          <Typography.Paragraph size="xs" color="muted" truncate>
            {email}
          </Typography.Paragraph>
        </div>
        <Separator />
        <Dropdown.Menu
          aria-label="Account"
          onAction={(key) => {
            if (key === "settings") router.push("/app/settings");
            if (key === "categories") router.push("/app/expenses/categories");
            if (key === "sign-out") void signOut({ callbackUrl: "/sign-in" });
          }}
        >
          <Dropdown.Item id="settings" textValue="Settings">
            <Label>Settings</Label>
          </Dropdown.Item>
          <Dropdown.Item id="categories" textValue="Categories">
            <Label>Categories</Label>
          </Dropdown.Item>
          <Dropdown.Item id="sign-out" textValue="Sign out" variant="danger">
            <Label>Sign out</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
