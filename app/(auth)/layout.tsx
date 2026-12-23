export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-4 py-12 font-sans dark:bg-black">
      <p className="mb-8 text-lg font-semibold tracking-tight">
        Expense Tracker
      </p>
      {children}
    </main>
  );
}
