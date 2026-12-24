import type { Metadata } from "next";
import { AuthCard } from "../_components/auth-card";
import { AuthForm } from "../_components/auth-form";
import { PasswordField, TextField } from "../_components/fields";

export const metadata: Metadata = {
  title: "Sign up | Expense Tracker",
  description: "Create your Expense Tracker account.",
};

export default function SignupPage() {
  return (
    <AuthCard
      title="Create your account"
      description="Start tracking your expenses in one place."
      footer={{
        text: "Already have an account?",
        linkLabel: "Log in",
        href: "/login",
      }}
    >
      <AuthForm submitLabel="Create account">
        <TextField label="Name" name="name" autoComplete="name" />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
        />
        <PasswordField autoComplete="new-password" minLength={15} />
      </AuthForm>
    </AuthCard>
  );
}
