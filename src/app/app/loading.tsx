import { Skeleton } from "@heroui/react";

export default function AppLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-48 rounded-lg" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
