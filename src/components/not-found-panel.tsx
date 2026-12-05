import { Alert, buttonVariants, Card } from "@heroui/react";
import NextLink from "next/link";

/** Shown for missing pages and for records that don't exist or aren't yours. */
export function NotFoundPanel({ href, linkLabel }: { href: string; linkLabel: string }) {
  return (
    <div className="flex w-full justify-center p-4 md:p-8">
      <Card className="w-full max-w-lg">
        <Card.Content className="flex flex-col gap-4">
          <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>We couldn&apos;t find that page or item</Alert.Title>
              <Alert.Description>It may have been moved or deleted.</Alert.Description>
            </Alert.Content>
          </Alert>
          <NextLink href={href} className={`${buttonVariants({ variant: "secondary" })} self-start`}>
            {linkLabel}
          </NextLink>
        </Card.Content>
      </Card>
    </div>
  );
}
