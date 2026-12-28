import Link from "next/link";
import { AUTH_LINK, AuthCard } from "../auth-card";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password">
      <ForgotPasswordForm />
      <Link href="/login" className={AUTH_LINK}>
        Back to sign in
      </Link>
    </AuthCard>
  );
}
