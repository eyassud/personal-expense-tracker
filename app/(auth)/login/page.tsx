import type { Metadata } from "next";
import { AuthCard } from "../_components/auth-card";
import { LoginForm } from "../_components/login-form";

export const metadata: Metadata = {
  title: "Log in | Expense Tracker",
  description: "Log in to your Expense Tracker account.",
};

export default function LoginPage() {
  return (
    <AuthCard
      title="Welcome back"
      description="Log in to keep track of your spending."
      footer={{
        text: "Don’t have an account?",
        linkLabel: "Sign up",
        href: "/signup",
      }}
    >
      <LoginForm />
    </AuthCard>
  );
}
