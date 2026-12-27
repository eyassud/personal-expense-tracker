import { Card, linkVariants, Typography } from "@heroui/react";
import Link from "next/link";

type AuthCardProps = {
  title: string;
  description: string;
  footer: { text: string; linkLabel: string; href: "/login" | "/signup" };
  children: React.ReactNode;
};

export function AuthCard({
  title,
  description,
  footer,
  children,
}: AuthCardProps) {
  return (
    <Card className="w-full max-w-sm">
      <Card.Header>
        <Typography type="h1">{title}</Typography>
        <Card.Description>{description}</Card.Description>
      </Card.Header>
      <Card.Content>{children}</Card.Content>
      <Card.Footer className="flex justify-center gap-1">
        <Typography>{footer.text}</Typography>
        <Link href={footer.href} className={linkVariants().base()}>
          {footer.linkLabel}
        </Link>
      </Card.Footer>
    </Card>
  );
}
