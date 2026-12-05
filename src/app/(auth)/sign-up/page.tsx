import { Card, linkVariants } from "@heroui/react";
import type { Metadata } from "next";
import NextLink from "next/link";
import { Suspense } from "react";

import { RedirectIfSignedIn } from "../redirect-if-signed-in";
import { SignUpForm } from "./_components/sign-up-form";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <Card className="w-full max-w-sm">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <Card.Header>
        <Card.Title>Create your account</Card.Title>
        <Card.Description>Start tracking where your money goes.</Card.Description>
      </Card.Header>
      <Card.Content>
        <SignUpForm />
      </Card.Content>
      <Card.Footer className="text-sm">
        Already have an account?&nbsp;
        <NextLink href="/sign-in" className={linkVariants().base()}>
          Sign in
        </NextLink>
      </Card.Footer>
    </Card>
  );
}
