
"use client";

import PasswordResetForm from "@/components/auth/PasswordResetForm";
// ThemeToggle ya no es necesario
// import { ThemeToggle } from "@/components/ThemeToggle";

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background to-secondary p-4">
      {/* ThemeToggle eliminado de aquí */}
      <PasswordResetForm />
    </div>
  );
}
