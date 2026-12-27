import { Alert, buttonVariants, Typography } from "@heroui/react";
import Link from "next/link";

export function NotFoundMessage() {
  return (
    <div className="flex flex-col items-start gap-6">
      <Typography type="h1">Page not found</Typography>
      <Alert status="warning">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>This page does not exist.</Alert.Title>
          <Alert.Description>
            The link may be old, or the address may be mistyped.
          </Alert.Description>
        </Alert.Content>
      </Alert>
      <Link
        href="/dashboard"
        className={buttonVariants({ variant: "secondary" })}
      >
        Go to dashboard
      </Link>
    </div>
  );
}
