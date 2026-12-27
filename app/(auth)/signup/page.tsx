import type { Metadata } from "next";
import { AuthCard } from "../_components/auth-card";
import { SignupForm } from "../_components/signup-form";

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
      <SignupForm />
    </AuthCard>
  );
}
