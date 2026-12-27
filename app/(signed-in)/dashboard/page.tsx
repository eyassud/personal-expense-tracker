import { Skeleton, Typography } from "@heroui/react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getProfile } from "@/lib/data/profile";

export const metadata: Metadata = { title: "Dashboard | Expense Tracker" };

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <Typography type="h1">Dashboard</Typography>
      <Suspense fallback={<Skeleton className="h-6 max-w-sm" />}>
        <Greeting />
      </Suspense>
    </div>
  );
}

async function Greeting() {
  const { name } = await getProfile();
  return <Typography>Welcome, {name}.</Typography>;
}
