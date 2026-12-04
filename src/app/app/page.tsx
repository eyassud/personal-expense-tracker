import { Card, Skeleton, Typography } from "@heroui/react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { getCurrentUser } from "@/lib/data/auth";

export const metadata: Metadata = { title: "Overview" };

async function Greeting() {
  const user = await getCurrentUser();
  return <Card.Title>Welcome, {user.name}</Card.Title>;
}

/** Placeholder until the dashboard feature lands (docs/UI.md §4.2). */
export default function OverviewPage() {
  return (
    <div className="flex flex-col gap-6">
      <Typography.Heading level={1}>Overview</Typography.Heading>
      <Card>
        <Card.Header>
          <Suspense fallback={<Skeleton className="h-6 w-48 rounded-lg" />}>
            <Greeting />
          </Suspense>
          <Card.Description>Your spending summary will appear here.</Card.Description>
        </Card.Header>
      </Card>
    </div>
  );
}
