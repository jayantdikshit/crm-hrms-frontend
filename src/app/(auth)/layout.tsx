import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In – CRM + HRMS Enterprise Suite",
  description: "Sign in to your enterprise workspace",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted/30 to-background flex items-center justify-center p-4">
      {children}
    </div>
  );
}
