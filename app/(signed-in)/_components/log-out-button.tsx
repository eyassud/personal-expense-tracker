"use client";

import { Button } from "@heroui/react";
import { useFormStatus } from "react-dom";

export function LogOutButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="ghost" isPending={pending}>
      Log out
    </Button>
  );
}
