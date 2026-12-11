"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ShieldCheck, ArrowRight, Loader2 } from "lucide-react";
import { LoginSchema, type LoginInput } from "@/schemas/auth.schema";
import { useAuth } from "@/hooks/useAuth";
import { useUIStore } from "@/stores/uiStore";
import { FormInput } from "@/components/forms/FormInput";
import { FormPasswordInput } from "@/components/forms/FormPasswordInput";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/error/apiError";

function resolvePostLoginRedirect(rawRedirectTo: string | null): string {
  if (
    rawRedirectTo &&
    rawRedirectTo.startsWith("/") &&
    !rawRedirectTo.startsWith("//") &&
    !rawRedirectTo.startsWith("/login") &&
    rawRedirectTo !== "/"
  ) {
    return rawRedirectTo;
  }
  return "/workspace";
}

// ─── Inner form (uses useSearchParams – must be inside Suspense) ─────────────
function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const redirectTo = resolvePostLoginRedirect(searchParams.get("redirectTo"));
  const { login, isLoading, isAuthenticated } = useAuth();
  const resetWorkspace = useUIStore((s) => s.resetWorkspace);

  React.useEffect(() => {
    if (isAuthenticated) {
      router.replace(redirectTo);
    }
  }, [isAuthenticated, router, redirectTo]);

  const methods = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });

  const { handleSubmit, formState } = methods;

  const onSubmit = async (data: LoginInput) => {
    try {
      resetWorkspace();
      queryClient.clear();
      await login(data);
      toast.success("Welcome back!", {
        description: "Successfully authenticated. Redirecting…",
      });
      router.replace(redirectTo);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error && err.name === "ZodError"
          ? "Unable to verify session profile. Please try again."
          : err instanceof Error && err.message
          ? err.message
          : "Authentication failed. Please try again.";
      toast.error("Authentication Failed", { description: message });
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm p-6 space-y-5">
      <FormProvider {...methods}>
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
          aria-label="Login form"
        >
          <FormInput
            name="email"
            label="Email Address"
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
            required
            disabled={isLoading}
          />

          <FormPasswordInput
            name="password"
            label="Password"
            placeholder="Enter your password"
            required
            disabled={isLoading}
          />

          <Button
            type="submit"
            className="w-full font-semibold"
            disabled={isLoading || formState.isSubmitting}
            size="default"
          >
            {isLoading || formState.isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Signing In…
              </>
            ) : (
              <>
                Sign In
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        </form>
      </FormProvider>
    </div>
  );
}

// ─── Fallback skeleton shown during Suspense hydration ───────────────────────
function LoginFormSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card shadow-sm p-6 space-y-5 animate-pulse">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="h-4 w-24 bg-muted rounded" />
          <div className="h-9 w-full bg-muted rounded-md" />
        </div>
        <div className="space-y-1.5">
          <div className="h-4 w-20 bg-muted rounded" />
          <div className="h-9 w-full bg-muted rounded-md" />
        </div>
        <div className="h-9 w-full bg-muted rounded-md" />
      </div>
    </div>
  );
}

// ─── Page export (Suspense wraps the client component using useSearchParams) ──
export default function LoginPage() {
  return (
    <div className="w-full max-w-sm space-y-6">
      {/* Logo & Title */}
      <div className="text-center space-y-2">
        <div className="mx-auto h-12 w-12 rounded-xl bg-primary flex items-center justify-center shadow-lg">
          <ShieldCheck className="h-6 w-6 text-primary-foreground" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Sign In
        </h1>
        <p className="text-sm text-muted-foreground">
          CRM + HRMS Enterprise Suite v3.1
        </p>
      </div>

      {/* Login Form wrapped in Suspense (required by Next.js 15 for useSearchParams) */}
      <React.Suspense fallback={<LoginFormSkeleton />}>
        <LoginForm />
      </React.Suspense>

      {/* Footer note */}
      <p className="text-center text-xs text-muted-foreground">
        Access is restricted to authorized personnel only.
        <br />
        Your session is protected by HttpOnly cookie authentication.
      </p>
    </div>
  );
}
