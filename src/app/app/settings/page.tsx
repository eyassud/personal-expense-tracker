import { Card, Skeleton, Typography } from "@heroui/react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { getCurrentUser } from "@/lib/data/auth";

import { ChangePasswordForm } from "./_components/change-password-form";
import { DeleteAccountDialog } from "./_components/delete-account-dialog";
import { SignOutEverywhere } from "./_components/sign-out-everywhere";
import { ThemePicker } from "./_components/theme-picker";

export const metadata: Metadata = { title: "Settings" };

async function AccountDetails() {
  const user = await getCurrentUser();
  return (
    <Card.Content className="flex flex-col gap-1">
      <Typography.Paragraph weight="medium">{user.name}</Typography.Paragraph>
      <Typography.Paragraph size="sm" color="muted">
        {user.email}
      </Typography.Paragraph>
    </Card.Content>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Typography.Heading level={1}>Settings</Typography.Heading>

      <Card>
        <Card.Header>
          <Card.Title>Account</Card.Title>
        </Card.Header>
        <Suspense fallback={<Skeleton className="mx-4 mb-4 h-12 rounded-lg" />}>
          <AccountDetails />
        </Suspense>
      </Card>

      <Card>
        <Card.Header>
          <Card.Title>Preferences</Card.Title>
          <Card.Description>Theme applies right away on this device.</Card.Description>
        </Card.Header>
        <Card.Content>
          <Suspense fallback={<Skeleton className="h-10 w-72 max-w-full rounded-lg" />}>
            <ThemePicker />
          </Suspense>
        </Card.Content>
      </Card>

      <Card>
        <Card.Header>
          <Card.Title>Change password</Card.Title>
          <Card.Description>You&apos;ll be signed out on every device and sign in again.</Card.Description>
        </Card.Header>
        <Card.Content>
          <ChangePasswordForm />
        </Card.Content>
      </Card>

      <Card>
        <Card.Header>
          <Card.Title>Sessions</Card.Title>
          <Card.Description>Sign out of every device where you&apos;re signed in, including this one.</Card.Description>
        </Card.Header>
        <Card.Content>
          <SignOutEverywhere />
        </Card.Content>
      </Card>

      <Card>
        <Card.Header>
          <Card.Title>Delete account</Card.Title>
          <Card.Description>Permanently delete your account and all of its expenses. This can&apos;t be undone.</Card.Description>
        </Card.Header>
        <Card.Content>
          <DeleteAccountDialog />
        </Card.Content>
      </Card>
    </div>
  );
}
