import { Card, linkVariants, Skeleton } from "@heroui/react";
import type { Metadata } from "next";
import NextLink from "next/link";
import { Suspense } from "react";

import { RedirectIfSignedIn } from "../redirect-if-signed-in";
import { SignInForm } from "./_components/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <Card className="w-full max-w-sm">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <Card.Header>
        <Card.Title>Sign in</Card.Title>
        <Card.Description>Welcome back. Sign in to see your expenses.</Card.Description>
      </Card.Header>
      <Card.Content>
        {/* The form reads ?callbackUrl and ?reason, which are only known at request time. */}
        <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
          <SignInForm />
        </Suspense>
      </Card.Content>
      <Card.Footer className="text-sm">
        No account?&nbsp;
        <NextLink href="/sign-up" className={linkVariants().base()}>
          Create one
        </NextLink>
      </Card.Footer>
    </Card>
  );
}
