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
    <div className="w-full max-w-sm">
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          {description}
        </p>
        <div className="mt-6">{children}</div>
      </div>
      <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
        {footer.text}{" "}
        <Link
          href={footer.href}
          className="rounded-sm font-medium text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          {footer.linkLabel}
        </Link>
      </p>
    </div>
  );
}
