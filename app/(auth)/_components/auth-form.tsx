"use client";

type AuthFormProps = {
  submitLabel: string;
  children: React.ReactNode;
};

export function AuthForm({ submitLabel, children }: AuthFormProps) {
  return (
    // method="post" keeps credentials out of the URL if the form is submitted
    // before hydration.
    <form
      method="post"
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        // TODO: connect to authentication once a backend exists.
        event.preventDefault();
      }}
    >
      {children}
      <button
        type="submit"
        className="h-11 rounded-lg bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        {submitLabel}
      </button>
    </form>
  );
}
