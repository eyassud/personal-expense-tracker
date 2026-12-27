"use client";

import { Avatar, Button, Dropdown, Form, Typography } from "@heroui/react";
import { useLayoutEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { logOut } from "../../(auth)/actions";

type AccountMenuProps = {
  /** Null when the profile could not be loaded. Logging out still works. */
  profile: { name: string; email: string } | null;
};

export function AccountMenu({ profile }: AccountMenuProps) {
  const formRef = useRef<HTMLFormElement>(null);

  // The form is outside the popover, which unmounts as soon as an item is
  // chosen.
  return (
    <Form ref={formRef} action={logOut}>
      <AccountDropdown
        profile={profile}
        onLogOut={() => formRef.current?.requestSubmit()}
      />
    </Form>
  );
}

function AccountDropdown({
  profile,
  onLogOut,
}: AccountMenuProps & { onLogOut: () => void }) {
  const { pending } = useFormStatus();
  const [isOpen, setIsOpen] = useState(false);

  // Next.js hides routes instead of unmounting them, so close on leave.
  useLayoutEffect(() => () => setIsOpen(false), []);

  const name = profile?.name ?? "Account";

  return (
    <Dropdown isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button
        variant="ghost"
        size="lg"
        aria-label={profile ? `Account menu for ${name}` : "Account menu"}
        isPending={pending}
      >
        <Avatar size="sm" aria-hidden>
          <Avatar.Fallback>{getInitials(name)}</Avatar.Fallback>
        </Avatar>
        <span className="hidden max-w-40 md:block">
          <Typography truncate>{name}</Typography>
        </span>
      </Button>
      <Dropdown.Popover placement="bottom end">
        {profile ? (
          <div className="max-w-2xs px-4 pt-3">
            <Typography weight="semibold" truncate>
              {profile.name}
            </Typography>
            <Typography type="body-sm" truncate>
              {profile.email}
            </Typography>
          </div>
        ) : null}
        <Dropdown.Menu aria-label="Account">
          <Dropdown.Item id="log-out" textValue="Log out" onAction={onLogOut}>
            Log out
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

/** "Ada King Lovelace" gives "AL"; a single name gives one letter. */
function getInitials(name: string) {
  const words = name.trim().split(/\s+/);
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  // Array.from keeps characters outside the basic Unicode range whole.
  return ends.map((word) => Array.from(word)[0] ?? "").join("").toUpperCase();
}
