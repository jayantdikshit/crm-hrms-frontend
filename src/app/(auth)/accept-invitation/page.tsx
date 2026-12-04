"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  KeyRound,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  AcceptInviteFormSchema,
  PASSWORD_POLICY_RULES,
  type AcceptInviteFormValues,
} from "@/schemas/auth.schema";
import { useAuth } from "@/hooks/useAuth";
import { FormPasswordInput } from "@/components/forms/FormPasswordInput";
import { Button } from "@/components/ui/button";
import { ApiError, getErrorMessage, getErrorStatus } from "@/lib/error/apiError";

function mapAcceptInviteError(err: unknown): {
  title: string;
  description: string;
} {
  const status = getErrorStatus(err);
  const raw = getErrorMessage(
    err,
    "Unable to accept invitation. Please try again.",
  );
  const lower = raw.toLowerCase();

  if (lower.includes("expired")) {
    return {
      title: "Invitation Expired",
      description:
        "This onboarding invitation link has expired. Please contact HR to issue a new invitation.",
    };
  }
  if (lower.includes("already been accepted")) {
    return {
      title: "Invitation Already Used",
      description:
        "This invitation has already been accepted. Please sign in with your email and password.",
    };
  }
  if (lower.includes("revoked")) {
    return {
      title: "Invitation Revoked",
      description:
        "This invitation is no longer valid. Please contact your HR administrator.",
    };
  }
  if (lower.includes("email snapshot") || lower.includes("work email")) {
    return {
      title: "Invitation Email Mismatch",
      description:
        "Your employee work email changed after this invitation was generated. Contact HR for an updated invitation.",
    };
  }
  if (status === 401 || lower.includes("existing user account")) {
    return {
      title: "Password Verification Failed",
      description:
        "An active account already exists for your work email. Please enter your existing account password to link your employee profile.",
    };
  }
  if (status === 409 || lower.includes("already linked")) {
    return {
      title: "Account Conflict",
      description:
        "This invitation or user account is already linked to an employee profile. Try signing in directly.",
    };
  }
  if (status === 403 || lower.includes("offboarded")) {
    return {
      title: "Access Not Permitted",
      description: raw,
    };
  }
  if (status === 500 || lower.includes("default employee role")) {
    return {
      title: "System Configuration Pending",
      description:
        "Default Employee role configuration is missing on the server. Please notify your administrator.",
    };
  }
  if (err instanceof ApiError && status === 400) {
    return {
      title: "Invalid Invitation or Password",
      description: raw,
    };
  }

  return {
    title: "Invitation Acceptance Failed",
    description: raw,
  };
}

function AcceptInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { acceptInvite } = useAuth();

  const rawToken = (searchParams.get("token") || "").trim();
  const isTokenMalformed =
    !rawToken || rawToken.length < 16 || /\s/.test(rawToken);

  const [submitError, setSubmitError] = React.useState<{
    title: string;
    description: string;
  } | null>(null);
  const [isSuccess, setIsSuccess] = React.useState(false);

  const methods = useForm<AcceptInviteFormValues>({
    resolver: zodResolver(AcceptInviteFormSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
    mode: "onChange",
  });

  const {
    handleSubmit,
    watch,
    formState: { isSubmitting },
  } = methods;

  const passwordValue = watch("password") || "";

  const onSubmit = async (values: AcceptInviteFormValues) => {
    if (isTokenMalformed) return;
    setSubmitError(null);

    try {
      queryClient.clear();
      await acceptInvite({
        token: rawToken,
        password: values.password,
      });

      setIsSuccess(true);
      toast.success("Account Activated", {
        description: "Redirecting you to your employee onboarding checklist…",
      });
      router.replace("/onboarding");
    } catch (err: unknown) {
      const mapped = mapAcceptInviteError(err);
      setSubmitError(mapped);
      toast.error(mapped.title, { description: mapped.description });
    }
  };

  if (isTokenMalformed) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-card shadow-sm p-6 space-y-4 text-center">
        <div className="mx-auto h-11 w-11 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-foreground">
            Invalid or Missing Invitation Link
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The invitation token in this URL is missing or malformed. Please open
            the exact link from your onboarding email or contact HR for assistance.
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="w-full">
          <Link href="/login">Go to Sign In</Link>
        </Button>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="rounded-xl border border-emerald-500/30 bg-card shadow-sm p-6 space-y-4 text-center">
        <div className="mx-auto h-11 w-11 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-foreground">
            Invitation Accepted!
          </h2>
          <p className="text-xs text-muted-foreground">
            Your account is active. Taking you to your onboarding workspace…
          </p>
        </div>
        <Button asChild size="sm" className="w-full">
          <Link href="/onboarding">Continue to Onboarding</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm p-6 space-y-5">
      <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3 text-xs text-muted-foreground flex items-start gap-2.5">
        <KeyRound className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
        <span>
          Create a strong password to activate your employee account. If your
          work email already has an active CRM account, enter your existing
          password to link your employee profile.
        </span>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive space-y-1"
        >
          <div className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{submitError.title}</span>
          </div>
          <p className="text-[11px] leading-relaxed">{submitError.description}</p>
        </div>
      )}

      <FormProvider {...methods}>
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
          aria-label="Accept onboarding invitation form"
        >
          <FormPasswordInput
            name="password"
            label="Password"
            placeholder="Create a strong password"
            required
            disabled={isSubmitting}
          />

          {/* Password Policy Checklist */}
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-1.5">
            <p className="text-[11px] font-semibold text-foreground">
              Password Requirements
            </p>
            <ul className="space-y-1">
              {PASSWORD_POLICY_RULES.map((rule) => {
                const satisfied = rule.test(passwordValue);
                return (
                  <li
                    key={rule.id}
                    className={`flex items-center gap-1.5 text-[11px] ${
                      satisfied
                        ? "text-emerald-600 dark:text-emerald-400 font-medium"
                        : "text-muted-foreground"
                    }`}
                  >
                    {satisfied ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{rule.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <FormPasswordInput
            name="confirmPassword"
            label="Confirm Password"
            placeholder="Re-enter your password"
            required
            disabled={isSubmitting}
          />

          <Button
            type="submit"
            className="w-full font-semibold"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Activating Account…
              </>
            ) : (
              <>
                Accept Invitation &amp; Continue
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        </form>
      </FormProvider>

      <div className="text-center pt-1">
        <Link
          href="/login"
          className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          Already activated? Sign in here
        </Link>
      </div>
    </div>
  );
}

function AcceptInvitationSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card shadow-sm p-6 space-y-4 animate-pulse">
      <div className="h-12 bg-muted rounded-lg" />
      <div className="h-9 bg-muted rounded-md" />
      <div className="h-24 bg-muted rounded-lg" />
      <div className="h-9 bg-muted rounded-md" />
      <div className="h-9 bg-muted rounded-md" />
    </div>
  );
}

export default function AcceptInvitationPage() {
  return (
    <div className="w-full max-w-md space-y-6">
      <div className="text-center space-y-2">
        <div className="mx-auto h-12 w-12 rounded-xl bg-primary flex items-center justify-center shadow-lg">
          <ShieldCheck className="h-6 w-6 text-primary-foreground" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Accept Employee Invitation
        </h1>
        <p className="text-sm text-muted-foreground">
          Set your password to start onboarding in CRM + HRMS Enterprise Suite
        </p>
      </div>

      <React.Suspense fallback={<AcceptInvitationSkeleton />}>
        <AcceptInvitationContent />
      </React.Suspense>

      <p className="text-center text-xs text-muted-foreground">
        Your session is protected by HttpOnly cookie authentication.
      </p>
    </div>
  );
}
