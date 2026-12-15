"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  Landmark,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { employeeDashboardKeys } from "@/features/dashboard/dashboardService";
import {
  employeeKeys,
  getMyOnboardingDetails,
  submitMyOnboardingBankDetails,
} from "@/features/hr/employees/employeesService";
import { EssBankDetailsFormSchema } from "@/schemas/employee.schema";
import {
  getErrorMessage,
  mapValidationIssuesToFields,
} from "@/lib/error/apiError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { OwnEmployeeProfile } from "../types/employeeProfile.types";

type BankFieldKey =
  | "accountHolderName"
  | "bankName"
  | "accountNumber"
  | "confirmAccountNumber"
  | "ifscCode"
  | "branchName";

export interface MyBankDetailsCardProps {
  profile: OwnEmployeeProfile;
}

export function MyBankDetailsCard({ profile }: MyBankDetailsCardProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;

  const isOffboarded =
    profile.employmentStatus === "resigned" ||
    profile.employmentStatus === "terminated";

  const {
    data: onboarding,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: employeeKeys.myOnboarding(userId),
    queryFn: ({ signal }) => getMyOnboardingDetails({ signal }),
    enabled: Boolean(userId) && !isOffboarded,
    staleTime: 60_000,
    retry: 1,
  });

  const [isEditing, setIsEditing] = React.useState(false);
  const [accountHolderName, setAccountHolderName] = React.useState("");
  const [bankName, setBankName] = React.useState("");
  const [accountNumber, setAccountNumber] = React.useState("");
  const [confirmAccountNumber, setConfirmAccountNumber] = React.useState("");
  const [ifscCode, setIfscCode] = React.useState("");
  const [branchName, setBranchName] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<BankFieldKey, string>>
  >({});

  const bankDetails = onboarding?.bankDetails ?? null;

  const openEditor = () => {
    setAccountHolderName(
      bankDetails?.accountHolderName ||
        `${profile.firstName} ${profile.lastName}`.trim(),
    );
    setBankName(bankDetails?.bankName || "");
    setAccountNumber("");
    setConfirmAccountNumber("");
    setIfscCode(bankDetails?.ifscCode || "");
    setBranchName(bankDetails?.branchName || "");
    setFieldErrors({});
    setIsEditing(true);
  };

  const bankMutation = useMutation({
    mutationFn: submitMyOnboardingBankDetails,
    onSuccess: async (updated) => {
      setFieldErrors({});
      setAccountNumber("");
      setConfirmAccountNumber("");
      setIsEditing(false);
      queryClient.setQueryData(employeeKeys.myOnboarding(userId), updated);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: employeeKeys.myOnboarding(userId),
        }),
        queryClient.invalidateQueries({
          queryKey: employeeDashboardKeys.detail(userId),
        }),
      ]);
      toast.success("Bank Details Saved", {
        description: "Your masked bank account summary has been updated.",
      });
    },
    onError: (err: unknown) => {
      const mapped = mapValidationIssuesToFields(err, [
        "accountHolderName",
        "bankName",
        "accountNumber",
        "ifscCode",
        "branchName",
      ] as const);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
      }
      toast.error("Failed to save bank details", {
        description: getErrorMessage(err),
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (bankMutation.isPending) return;

    const parsed = EssBankDetailsFormSchema.safeParse({
      accountHolderName,
      bankName,
      accountNumber,
      confirmAccountNumber,
      ifscCode,
      branchName,
    });

    if (!parsed.success) {
      const nextErrors: Partial<Record<BankFieldKey, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !nextErrors[key as BankFieldKey]) {
          nextErrors[key as BankFieldKey] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    bankMutation.mutate({
      accountHolderName: parsed.data.accountHolderName,
      bankName: parsed.data.bankName,
      accountNumber: parsed.data.accountNumber,
      ifscCode: parsed.data.ifscCode,
      branchName: parsed.data.branchName,
    });
  };

  return (
    <Card className="border-border">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Landmark className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <span>Bank Details</span>
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Optional payroll account details. Account numbers are masked on
              display for your security.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {!isOffboarded && (
              <Badge variant={bankDetails ? "success" : "secondary"}>
                {bankDetails ? "On File" : "Optional"}
              </Badge>
            )}
            {!isOffboarded && !isLoading && !isError && !isEditing && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={openEditor}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <Pencil className="h-3 w-3" />
                {bankDetails ? "Update Bank Details" : "Add Bank Details"}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isOffboarded ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
            Self-service bank detail updates are disabled for separated
            employees. Contact HR for payroll settlement questions.
          </div>
        ) : isLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Loading bank details…</span>
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs space-y-2">
            <div className="flex items-center gap-2 text-destructive font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {getErrorMessage(error, "Unable to load bank details.")}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isFetching}
              onClick={() => void refetch()}
              className="h-7 px-2.5 text-xs gap-1"
            >
              <RefreshCw
                className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`}
              />
              Retry
            </Button>
          </div>
        ) : isEditing ? (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Account Holder Name"
                required
                placeholder="Full name as printed on bank records"
                disabled={bankMutation.isPending}
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                error={fieldErrors.accountHolderName}
              />
              <Input
                label="Bank Name"
                required
                placeholder="e.g. HDFC Bank"
                disabled={bankMutation.isPending}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                error={fieldErrors.bankName}
              />
              <Input
                label="Account Number"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder={
                  bankDetails?.accountNumber
                    ? `Current: ${bankDetails.accountNumber} — enter 9–18 digits`
                    : "Enter 9 to 18 digit account number"
                }
                disabled={bankMutation.isPending}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                error={fieldErrors.accountNumber}
              />
              <Input
                label="Confirm Account Number"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder="Re-enter account number"
                disabled={bankMutation.isPending}
                value={confirmAccountNumber}
                onChange={(e) => setConfirmAccountNumber(e.target.value)}
                error={fieldErrors.confirmAccountNumber}
              />
              <Input
                label="IFSC Code"
                required
                placeholder="e.g. HDFC0001234"
                disabled={bankMutation.isPending}
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                error={fieldErrors.ifscCode}
              />
              <Input
                label="Branch Name"
                optional
                placeholder="e.g. Koramangala Branch"
                disabled={bankMutation.isPending}
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                error={fieldErrors.branchName}
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={bankMutation.isPending}
                onClick={() => {
                  setIsEditing(false);
                  setAccountNumber("");
                  setConfirmAccountNumber("");
                  setFieldErrors({});
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={bankMutation.isPending}
                className="gap-1.5"
              >
                {bankMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Save Bank Details
              </Button>
            </div>
          </form>
        ) : bankDetails ? (
          <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>
                Your bank details are stored securely and masked on display.
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-muted-foreground block">
                  Account Holder
                </span>
                <strong>{bankDetails.accountHolderName || "—"}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Bank Name</span>
                <strong>{bankDetails.bankName || "—"}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Account Number (Masked)
                </span>
                <strong className="font-mono">
                  {bankDetails.accountNumber || "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">IFSC Code</span>
                <strong className="font-mono">
                  {bankDetails.ifscCode || "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Branch</span>
                <strong>{bankDetails.branchName || "—"}</strong>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              No bank details added yet
            </p>
            <p className="mt-1">
              Bank details are optional for onboarding. Click{" "}
              <strong>Add Bank Details</strong> whenever you are ready to set up
              your payroll account.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
