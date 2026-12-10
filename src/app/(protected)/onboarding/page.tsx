"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  FileCheck2,
  FileText,
  Landmark,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import {
  completeMyOnboardingProfile,
  employeeKeys,
  getMyOnboardingDetails,
  getMyOnboardingDocumentDownloadUrl,
  invalidateOnboardingQueries,
  submitMyOnboardingBankDetails,
  uploadMyOnboardingDocument,
} from "@/features/hr/employees/employeesService";
import type {
  Gender,
  OnboardingDetailsResponse,
  OnboardingDocumentCategory,
  OnboardingStatus,
} from "@/features/hr/employees/types";
import {
  ALLOWED_ONBOARDING_DOCUMENT_MIME_TYPES,
  CompleteEmployeeProfileSchema,
  EssBankDetailsFormSchema,
  MAX_ONBOARDING_DOCUMENT_FILE_SIZE,
  ONBOARDING_DOCUMENT_CATEGORIES,
} from "@/schemas/employee.schema";
import {
  getErrorMessage,
  getErrorStatus,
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
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const ONBOARDING_STATUS_BADGE: Record<
  OnboardingStatus,
  { label: string; variant: "secondary" | "info" | "warning" | "success" }
> = {
  pending_invite: { label: "Pending Invite", variant: "secondary" },
  invited: { label: "Invited", variant: "info" },
  in_progress: { label: "In Progress", variant: "warning" },
  completed: { label: "Submitted / Completed", variant: "success" },
};

const DOCUMENT_CATEGORY_LABELS: Record<OnboardingDocumentCategory, string> = {
  ID_PROOF: "Government ID Proof (Mandatory)",
  RESUME: "Resume / CV (Optional)",
  ADDRESS_PROOF: "Address Proof (Optional)",
  EDUCATION_CERTIFICATE: "Education Certificate (Optional)",
  EXPERIENCE_LETTER: "Experience Letter (Optional)",
};

const SECTION_LABELS: Record<string, string> = {
  profile: "Personal Profile & Emergency Contact",
  bank_details: "Bank Account Details",
  documents: "Mandatory ID Proof Document",
};

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(1)} ${units[idx]}`;
}

function toDateInputValue(iso?: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function parseCommaList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

type ProfileFieldKey =
  | "dateOfBirth"
  | "gender"
  | "phoneNumber"
  | "address"
  | "emergencyContactName"
  | "emergencyContactRelationship"
  | "emergencyContactPhoneNumber";

type BankFieldKey =
  | "accountHolderName"
  | "bankName"
  | "accountNumber"
  | "confirmAccountNumber"
  | "ifscCode"
  | "branchName";

export default function EmployeeOnboardingPage() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: isAuthLoading, hasHrmsAccess } = useAuth();
  const {
    employeeProfile,
    employmentStatus,
    restrictionReason,
    isChecking: isCheckingEligibility,
  } = useHrmsEligibility();

  const canQueryOnboarding = Boolean(
    isAuthenticated &&
      user?.id &&
      hasHrmsAccess &&
      !isAuthLoading &&
      !isCheckingEligibility &&
      employeeProfile?.id,
  );

  const {
    data: onboarding,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: employeeKeys.myOnboarding(user?.id ?? null),
    queryFn: ({ signal }) => getMyOnboardingDetails({ signal }),
    enabled: canQueryOnboarding,
    retry: false,
  });

  // ── Profile Form State ──────────────────────────────────────────────────────
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [gender, setGender] = React.useState<Gender>("male");
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [emergencyName, setEmergencyName] = React.useState("");
  const [emergencyRelationship, setEmergencyRelationship] = React.useState("");
  const [emergencyPhone, setEmergencyPhone] = React.useState("");
  const [skillsText, setSkillsText] = React.useState("");
  const [certificationsText, setCertificationsText] = React.useState("");
  const [profileErrors, setProfileErrors] = React.useState<
    Partial<Record<ProfileFieldKey, string>>
  >({});

  // ── Bank Details State ──────────────────────────────────────────────────────
  const [isEditingBank, setIsEditingBank] = React.useState(false);
  const [accountHolderName, setAccountHolderName] = React.useState("");
  const [bankName, setBankName] = React.useState("");
  const [accountNumber, setAccountNumber] = React.useState("");
  const [confirmAccountNumber, setConfirmAccountNumber] = React.useState("");
  const [ifscCode, setIfscCode] = React.useState("");
  const [branchName, setBranchName] = React.useState("");
  const [bankErrors, setBankErrors] = React.useState<
    Partial<Record<BankFieldKey, string>>
  >({});

  // ── Document Upload State ───────────────────────────────────────────────────
  const [docCategory, setDocCategory] =
    React.useState<OnboardingDocumentCategory>("ID_PROOF");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null,
  );
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const hydratedProfileRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!onboarding) return;
    // Populate form state from backend snapshot on initial load or new submission snapshot
    const snapshotKey = JSON.stringify({
      id: onboarding.employeeId,
      dob: onboarding.profile.dateOfBirth,
      gender: onboarding.profile.gender,
      phone: onboarding.profile.phoneNumber,
      addr: onboarding.profile.address,
      ec: onboarding.profile.emergencyContact,
      skills: onboarding.profile.skills,
      certs: onboarding.profile.certifications,
    });
    if (hydratedProfileRef.current !== snapshotKey) {
      hydratedProfileRef.current = snapshotKey;
      setDateOfBirth(toDateInputValue(onboarding.profile.dateOfBirth));
      setGender(onboarding.profile.gender || "male");
      setPhoneNumber(onboarding.profile.phoneNumber || "");
      setAddress(onboarding.profile.address || "");
      setEmergencyName(onboarding.profile.emergencyContact?.name || "");
      setEmergencyRelationship(
        onboarding.profile.emergencyContact?.relationship || "",
      );
      setEmergencyPhone(
        onboarding.profile.emergencyContact?.phoneNumber || "",
      );
      setSkillsText((onboarding.profile.skills || []).join(", "));
      setCertificationsText(
        (onboarding.profile.certifications || []).join(", "),
      );
    }

    if (onboarding.bankDetails) {
      setAccountHolderName(onboarding.bankDetails.accountHolderName || "");
      setBankName(onboarding.bankDetails.bankName || "");
      setIfscCode(onboarding.bankDetails.ifscCode || "");
      setBranchName(onboarding.bankDetails.branchName || "");
      setIsEditingBank(false);
    } else {
      setIsEditingBank(true);
    }
  }, [onboarding]);

  React.useEffect(() => {
    if (!selectedFile || !selectedFile.type.startsWith("image/")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  const updateOnboardingCache = React.useCallback(
    async (updated: OnboardingDetailsResponse) => {
      queryClient.setQueryData(employeeKeys.myOnboarding(user?.id ?? null), updated);
      await invalidateOnboardingQueries(queryClient, updated.employeeId);
    },
    [queryClient, user?.id],
  );

  // ── Profile Mutation ────────────────────────────────────────────────────────
  const profileMutation = useMutation({
    mutationFn: completeMyOnboardingProfile,
    onSuccess: async (updated) => {
      setProfileErrors({});
      await updateOnboardingCache(updated);
      toast.success("Profile Details Saved", {
        description:
          updated.onboardingStatus === "completed"
            ? "All mandatory onboarding sections are complete and ready for HR review."
            : "Your profile milestone has been updated.",
      });
    },
    onError: (err: unknown) => {
      const mapped = mapValidationIssuesToFields(err, [
        "dateOfBirth",
        "gender",
        "phoneNumber",
        "address",
      ] as const);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setProfileErrors(mapped.fieldErrors);
      }
      toast.error("Failed to save profile", {
        description: getErrorMessage(err),
      });
    },
  });

  // ── Bank Details Mutation ───────────────────────────────────────────────────
  const bankMutation = useMutation({
    mutationFn: submitMyOnboardingBankDetails,
    onSuccess: async (updated) => {
      setBankErrors({});
      setAccountNumber("");
      setConfirmAccountNumber("");
      setIsEditingBank(false);
      await updateOnboardingCache(updated);
      toast.success("Bank Details Saved", {
        description: "Your masked bank summary has been updated securely.",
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
        setBankErrors(mapped.fieldErrors);
      }
      toast.error("Failed to save bank details", {
        description: getErrorMessage(err),
      });
    },
  });

  // ── Document Upload Mutation ────────────────────────────────────────────────
  const uploadMutation = useMutation({
    mutationFn: ({
      file,
      category,
    }: {
      file: File;
      category: OnboardingDocumentCategory;
    }) => uploadMyOnboardingDocument(file, category),
    onSuccess: async (updated) => {
      setSelectedFile(null);
      setFileError(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      await updateOnboardingCache(updated);
      toast.success("Document Uploaded", {
        description:
          updated.onboardingStatus === "completed"
            ? "All onboarding steps are submitted for HR verification."
            : "Document saved and checklist refreshed.",
      });
    },
    onError: (err: unknown) => {
      toast.error("Document upload failed", {
        description: getErrorMessage(err),
      });
    },
  });

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (profileMutation.isPending) return;

    const ecName = emergencyName.trim();
    const ecRel = emergencyRelationship.trim();
    const ecPhone = emergencyPhone.trim();
    const hasAnyEc = Boolean(ecName || ecRel || ecPhone);

    const nextErrors: Partial<Record<ProfileFieldKey, string>> = {};
    if (hasAnyEc) {
      if (!ecName) nextErrors.emergencyContactName = "Contact name is required";
      if (!ecRel) {
        nextErrors.emergencyContactRelationship = "Relationship is required";
      }
      if (!ecPhone) {
        nextErrors.emergencyContactPhoneNumber =
          "Emergency phone number is required";
      }
    }

    const candidate = {
      dateOfBirth,
      gender,
      phoneNumber,
      address,
      ...(hasAnyEc && ecName && ecRel && ecPhone
        ? {
            emergencyContact: {
              name: ecName,
              relationship: ecRel,
              phoneNumber: ecPhone,
            },
          }
        : {}),
      skills: parseCommaList(skillsText),
      certifications: parseCommaList(certificationsText),
    };

    const parsed = CompleteEmployeeProfileSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const [first, second] = issue.path;
        if (first === "emergencyContact" && typeof second === "string") {
          const map: Record<string, ProfileFieldKey> = {
            name: "emergencyContactName",
            relationship: "emergencyContactRelationship",
            phoneNumber: "emergencyContactPhoneNumber",
          };
          const mappedKey = map[second];
          if (mappedKey && !nextErrors[mappedKey]) {
            nextErrors[mappedKey] = issue.message;
          }
        } else if (typeof first === "string") {
          const key = first as ProfileFieldKey;
          if (!nextErrors[key]) {
            nextErrors[key] = issue.message;
          }
        }
      }
    }

    if (Object.keys(nextErrors).length > 0 || !parsed.success) {
      setProfileErrors(nextErrors);
      return;
    }

    setProfileErrors({});
    profileMutation.mutate(parsed.data);
  };

  const handleBankSubmit = (e: React.FormEvent) => {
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
      setBankErrors(nextErrors);
      return;
    }

    setBankErrors({});
    bankMutation.mutate({
      accountHolderName: parsed.data.accountHolderName,
      bankName: parsed.data.bankName,
      accountNumber: parsed.data.accountNumber,
      ifscCode: parsed.data.ifscCode,
      branchName: parsed.data.branchName,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (
      !ALLOWED_ONBOARDING_DOCUMENT_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_ONBOARDING_DOCUMENT_MIME_TYPES)[number],
      )
    ) {
      setSelectedFile(null);
      setFileError("Only PDF, JPEG, and PNG files are allowed.");
      return;
    }

    if (file.size <= 0) {
      setSelectedFile(null);
      setFileError("Selected file cannot be empty.");
      return;
    }

    if (file.size > MAX_ONBOARDING_DOCUMENT_FILE_SIZE) {
      setSelectedFile(null);
      setFileError("File size must not exceed 10 MB.");
      return;
    }

    setSelectedFile(file);
  };

  const handleDocumentUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadMutation.isPending) return;
    if (!selectedFile) {
      setFileError("Please select a valid PDF, JPEG, or PNG file.");
      return;
    }
    uploadMutation.mutate({ file: selectedFile, category: docCategory });
  };

  const handleDownloadDocument = async (documentId: string) => {
    setDownloadingDocId(documentId);
    try {
      const url = await getMyOnboardingDocumentDownloadUrl(documentId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: unknown) {
      toast.error("Unable to download document", {
        description: getErrorMessage(
          err,
          "The signed download link could not be generated. Please retry.",
        ),
      });
    } finally {
      setDownloadingDocId(null);
    }
  };

  if (isAuthLoading || isCheckingEligibility || (canQueryOnboarding && isLoading)) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm font-medium">Loading your onboarding workspace…</p>
      </div>
    );
  }

  if (!isAuthenticated || !hasHrmsAccess || !employeeProfile?.id) {
    return (
      <div className="py-10 flex items-center justify-center">
        <Card className="max-w-lg w-full border-amber-500/30 bg-amber-500/5">
          <CardHeader>
            <div className="flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <CardTitle className="text-base">
                {!hasHrmsAccess
                  ? "Onboarding Access Restricted"
                  : "No Linked Employee Profile"}
              </CardTitle>
            </div>
            <CardDescription>
              {!hasHrmsAccess
                ? "HRMS access is required to view or complete employee onboarding."
                : "No employee onboarding record is linked to your account."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                Return to Dashboard
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isError || !onboarding) {
    const status = getErrorStatus(error);
    const errMsg = getErrorMessage(
      error,
      "Unable to load employee onboarding details.",
    );

    return (
      <div className="py-10 flex items-center justify-center">
        <Card className="max-w-lg w-full border-amber-500/30 bg-amber-500/5">
          <CardHeader>
            <div className="flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <CardTitle className="text-base">
                {status === 403
                  ? "Onboarding Access Restricted"
                  : status === 404
                    ? "No Linked Employee Profile"
                    : "Unable to Load Onboarding"}
              </CardTitle>
            </div>
            <CardDescription>{errMsg}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-muted-foreground">
            {!hasHrmsAccess && (
              <p>
                Signed in as <strong>{user?.email}</strong>. Your assigned role
                currently lacks HRMS module permissions required for employee
                onboarding. Please contact your Super Admin or HR administrator.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link href="/">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Return to Dashboard
                </Link>
              </Button>
              {status !== 403 && status !== 404 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isFetching}
                  className="gap-1.5"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
                  />
                  Retry
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const checklist = onboarding.onboardingChecklist;
  const isVerified = Boolean(checklist.verifiedAt);
  const isRejected = Boolean(checklist.rejectedAt) && !isVerified;
  const hasResubmittedSinceRejection = Boolean(
    isRejected &&
      checklist.resubmittedAt &&
      checklist.rejectedAt &&
      new Date(checklist.resubmittedAt).getTime() >
        new Date(checklist.rejectedAt).getTime(),
  );
  const statusInfo = ONBOARDING_STATUS_BADGE[onboarding.onboardingStatus];

  const checklistItems = [
    {
      key: "accountActivated",
      label: "Account Activated",
      done: Boolean(checklist.accountActivated),
      optional: false,
      helper: "Invitation accepted and login account linked",
    },
    {
      key: "profileCompleted",
      label: "Personal Profile",
      done: Boolean(checklist.profileCompleted),
      optional: false,
      helper: "DOB, gender, phone, and residential address",
    },
    {
      key: "bankDetailsSubmitted",
      label: "Bank Details",
      done: Boolean(checklist.bankDetailsSubmitted),
      optional: true,
      helper: "Optional for onboarding — add now or later from My Profile",
    },
    {
      key: "documentsSubmitted",
      label: "Mandatory ID Proof",
      done: Boolean(checklist.documentsSubmitted),
      optional: false,
      helper: "Active ID_PROOF document uploaded (PDF/JPG/PNG)",
    },
  ];
  const requiredChecklistItems = checklistItems.filter((c) => !c.optional);
  const completedRequiredCount = requiredChecklistItems.filter((c) => c.done).length;

  const existingDocInSelectedCategory = onboarding.documents.find(
    (d) => d.category === docCategory,
  );

  return (
    <div className="space-y-6 pb-12 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Employee Self-Service Onboarding
            </h1>
            <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
            {employmentStatus && (
              <Badge variant="outline" className="capitalize">
                Employment: {employmentStatus.replace("_", " ")}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {onboarding.firstName} {onboarding.lastName} &bull;{" "}
            <span className="font-mono">{onboarding.employeeCode}</span> &bull;{" "}
            {onboarding.workEmail}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh Status
          </Button>
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
          </Button>
        </div>
      </div>

      {/* HR Verification / Rejection / Pending Status Banners */}
      {isVerified && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
          <BadgeCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <p className="font-bold text-foreground">
              Onboarding Verified &amp; Approved
            </p>
            <p className="text-muted-foreground">
              Verified on{" "}
              <strong>
                {new Date(checklist.verifiedAt!).toLocaleString()}
              </strong>
              .{" "}
              {checklist.remarks && (
                <span>
                  HR Remarks: <strong>{checklist.remarks}</strong>
                </span>
              )}
            </p>
          </div>
        </div>
      )}

      {isRejected && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-bold text-foreground">
                HR Requested Corrections Before Approval
              </p>
              {hasResubmittedSinceRejection ? (
                <Badge variant="info" className="text-[10px]">
                  Resubmitted on{" "}
                  {new Date(checklist.resubmittedAt!).toLocaleString()}
                </Badge>
              ) : (
                <Badge variant="destructive" className="text-[10px]">
                  Action Required
                </Badge>
              )}
            </div>
            <p className="text-foreground">
              <strong>Rejection Reason:</strong>{" "}
              {checklist.rejectionReason || "Please review and update your details."}
            </p>
            <p className="text-muted-foreground">
              Rejected on {new Date(checklist.rejectedAt!).toLocaleString()}.
              Update the affected section(s) below to notify HR for re-review.
            </p>
          </div>
        </div>
      )}

      {!isVerified &&
        !isRejected &&
        onboarding.onboardingStatus === "completed" &&
        restrictionReason === "PENDING_APPROVAL" && (
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 flex items-start gap-3">
            <Clock className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-bold text-foreground">
                Submitted — Awaiting HR Verification
              </p>
              <p className="text-muted-foreground">
                All mandatory onboarding milestones are complete. HR will review your
                profile and documents (plus optional bank details if provided) to
                activate your full HRMS modules (attendance, leaves, and payroll).
              </p>
            </div>
          </div>
        )}

      {/* Backend 4-Condition Checklist */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                Onboarding Checklist
              </CardTitle>
              <CardDescription className="text-xs">
                {onboarding.incompleteSections.length === 0
                  ? "All required onboarding sections are completed."
                  : `Remaining sections: ${onboarding.incompleteSections
                      .map((s) => SECTION_LABELS[s] || s)
                      .join(", ")}`}
              </CardDescription>
            </div>
            <Badge
              variant={
                onboarding.incompleteSections.length === 0
                  ? "success"
                  : "secondary"
              }
              className="w-fit"
            >
              {completedRequiredCount} / {requiredChecklistItems.length} Required Complete
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {checklistItems.map((item) => (
              <div
                key={item.key}
                className={`p-3 rounded-lg border text-xs space-y-1 ${
                  item.done
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-border bg-muted/20"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {item.label}
                    {item.optional && !item.done && (
                      <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                        (Optional)
                      </span>
                    )}
                  </span>
                  {item.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">{item.helper}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Section 1: Personal Profile & Emergency Contact */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-indigo-600" />
                1. Personal Profile &amp; Emergency Contact
              </CardTitle>
              <CardDescription className="text-xs">
                Date of birth, gender, phone, residential address, and optional
                emergency contact, skills, and certifications.
              </CardDescription>
            </div>
            <Badge
              variant={checklist.profileCompleted ? "success" : "secondary"}
            >
              {checklist.profileCompleted ? "Completed" : "Required"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {/* Read-only HR Placement Context */}
          <div className="mb-5 rounded-lg border border-border/70 bg-muted/20 p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground block text-[11px]">
                Date of Joining
              </span>
              <strong>
                {new Date(onboarding.profile.dateOfJoining).toLocaleDateString()}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">
                Department
              </span>
              <strong className="flex items-center gap-1">
                <Building2 className="h-3 w-3 text-muted-foreground" />
                {employeeProfile?.departmentName || "Assigned by HR"}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">
                Designation
              </span>
              <strong>
                {employeeProfile?.designationName || "Assigned by HR"}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">
                Branch
              </span>
              <strong>{employeeProfile?.branchName || "Assigned by HR"}</strong>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Date of Birth"
                type="date"
                required
                disabled={profileMutation.isPending}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                error={profileErrors.dateOfBirth}
              />
              <Select
                label="Gender"
                required
                disabled={profileMutation.isPending}
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                error={profileErrors.gender}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </Select>
              <Input
                label="Phone Number"
                placeholder="+91 9876543210"
                required
                disabled={profileMutation.isPending}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                error={profileErrors.phoneNumber}
              />
              <Input
                label="Skills"
                optional
                placeholder="TypeScript, NestJS, React (comma-separated)"
                disabled={profileMutation.isPending}
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
              />
            </div>

            <Textarea
              label="Residential Address"
              required
              placeholder="House/Flat No, Street, City, State, PIN Code"
              disabled={profileMutation.isPending}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              error={profileErrors.address}
            />

            <Input
              label="Certifications"
              optional
              placeholder="AWS Solutions Architect, PMP (comma-separated)"
              disabled={profileMutation.isPending}
              value={certificationsText}
              onChange={(e) => setCertificationsText(e.target.value)}
            />

            <div className="rounded-lg border border-border/70 p-4 space-y-3">
              <p className="text-xs font-semibold text-foreground">
                Emergency Contact{" "}
                <span className="font-normal text-muted-foreground">
                  (Optional — fill all three fields if adding)
                </span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Contact Name"
                  placeholder="e.g. Jane Doe"
                  disabled={profileMutation.isPending}
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  error={profileErrors.emergencyContactName}
                />
                <Input
                  label="Relationship"
                  placeholder="e.g. Spouse / Parent"
                  disabled={profileMutation.isPending}
                  value={emergencyRelationship}
                  onChange={(e) => setEmergencyRelationship(e.target.value)}
                  error={profileErrors.emergencyContactRelationship}
                />
                <Input
                  label="Emergency Phone"
                  placeholder="+91 9876543211"
                  disabled={profileMutation.isPending}
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  error={profileErrors.emergencyContactPhoneNumber}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={profileMutation.isPending}
                className="gap-1.5"
              >
                {profileMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                {checklist.profileCompleted
                  ? "Update Profile Details"
                  : "Save Profile Details"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Section 2: Bank Details */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Landmark className="h-4 w-4 text-indigo-600" />
                2. Payroll Bank Details
              </CardTitle>
              <CardDescription className="text-xs">
                Optional during onboarding — used for salary disbursement. You
                can submit these now or add/update them anytime from My Profile.
                Saved account numbers are masked automatically.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant={checklist.bankDetailsSubmitted ? "success" : "secondary"}
              >
                {checklist.bankDetailsSubmitted ? "Submitted" : "Optional"}
              </Badge>
              {onboarding.bankDetails && !isEditingBank && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAccountNumber("");
                    setConfirmAccountNumber("");
                    setBankErrors({});
                    setIsEditingBank(true);
                  }}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <Pencil className="h-3 w-3" />
                  Update Bank Details
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {onboarding.bankDetails && !isEditingBank ? (
            <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Bank details are stored securely. You do not need to re-enter
                  your account number unless you want to replace it.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground block">
                    Account Holder
                  </span>
                  <strong>{onboarding.bankDetails.accountHolderName || "—"}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">Bank Name</span>
                  <strong>{onboarding.bankDetails.bankName || "—"}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">
                    Account Number (Masked)
                  </span>
                  <strong className="font-mono">
                    {onboarding.bankDetails.accountNumber || "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">IFSC Code</span>
                  <strong className="font-mono">
                    {onboarding.bankDetails.ifscCode || "—"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">Branch</span>
                  <strong>{onboarding.bankDetails.branchName || "—"}</strong>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBankSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Account Holder Name"
                  required
                  placeholder="Full name as printed on bank records"
                  disabled={bankMutation.isPending}
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  error={bankErrors.accountHolderName}
                />
                <Input
                  label="Bank Name"
                  required
                  placeholder="e.g. HDFC Bank"
                  disabled={bankMutation.isPending}
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  error={bankErrors.bankName}
                />
                <Input
                  label="Account Number"
                  required
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={
                    onboarding.bankDetails?.accountNumber
                      ? `Current: ${onboarding.bankDetails.accountNumber} — enter 9–18 digits`
                      : "Enter 9 to 18 digit account number"
                  }
                  disabled={bankMutation.isPending}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  error={bankErrors.accountNumber}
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
                  error={bankErrors.confirmAccountNumber}
                />
                <Input
                  label="IFSC Code"
                  required
                  placeholder="e.g. HDFC0001234"
                  disabled={bankMutation.isPending}
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  error={bankErrors.ifscCode}
                />
                <Input
                  label="Branch Name"
                  optional
                  placeholder="e.g. Koramangala Branch"
                  disabled={bankMutation.isPending}
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  error={bankErrors.branchName}
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                {onboarding.bankDetails && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={bankMutation.isPending}
                    onClick={() => {
                      setIsEditingBank(false);
                      setAccountNumber("");
                      setConfirmAccountNumber("");
                      setBankErrors({});
                    }}
                  >
                    Cancel
                  </Button>
                )}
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
          )}
        </CardContent>
      </Card>

      {/* Section 3: Onboarding Documents */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-indigo-600" />
                3. Onboarding Documents
              </CardTitle>
              <CardDescription className="text-xs">
                Upload a valid Government ID Proof (mandatory) and any optional
                supporting documents. PDF, JPEG, or PNG up to 10 MB each.
              </CardDescription>
            </div>
            <Badge
              variant={checklist.documentsSubmitted ? "success" : "secondary"}
            >
              {checklist.documentsSubmitted ? "ID Proof Uploaded" : "ID Proof Required"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <form
            onSubmit={handleDocumentUpload}
            className="rounded-lg border border-border bg-muted/20 p-4 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <Select
                label="Document Category"
                required
                disabled={uploadMutation.isPending}
                value={docCategory}
                onChange={(e) =>
                  setDocCategory(e.target.value as OnboardingDocumentCategory)
                }
              >
                {ONBOARDING_DOCUMENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {DOCUMENT_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </Select>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="onboarding-doc-file"
                  className="text-sm font-medium text-foreground leading-snug"
                >
                  Select File (PDF, JPEG, PNG &bull; Max 10 MB)
                  <span className="text-destructive ml-1" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  ref={fileInputRef}
                  id="onboarding-doc-file"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  disabled={uploadMutation.isPending}
                  onChange={handleFileChange}
                  className="block w-full text-xs text-muted-foreground file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-input file:bg-background file:text-xs file:font-medium file:text-foreground hover:file:bg-accent cursor-pointer"
                />
                {fileError && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-destructive flex items-center gap-1"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {fileError}
                  </p>
                )}
              </div>
            </div>

            {existingDocInSelectedCategory && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                Uploading a new <strong>{docCategory}</strong> file will replace
                your currently uploaded{" "}
                <strong>{existingDocInSelectedCategory.originalFileName}</strong>.
              </div>
            )}

            {selectedFile && (
              <div className="rounded-lg border border-border bg-card p-3 flex items-center gap-3">
                {previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt="Selected document preview"
                    className="h-14 w-14 rounded object-cover border border-border shrink-0"
                  />
                ) : (
                  <div className="h-14 w-14 rounded bg-muted flex items-center justify-center shrink-0">
                    <FileText className="h-6 w-6 text-indigo-600" />
                  </div>
                )}
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-foreground truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-muted-foreground">
                    {formatBytes(selectedFile.size)} &bull; {selectedFile.type}
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={uploadMutation.isPending || !selectedFile}
                className="gap-1.5"
              >
                {uploadMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Uploading Document…
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    Upload {docCategory.replace(/_/g, " ")}
                  </>
                )}
              </Button>
            </div>
          </form>

          {/* Uploaded Documents List */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-foreground">
              Submitted Documents ({onboarding.documents.length})
            </h4>
            {onboarding.documents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No onboarding documents uploaded yet. Upload your{" "}
                <strong>ID_PROOF</strong> to fulfill the document milestone.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {onboarding.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-foreground truncate">
                            {doc.originalFileName}
                          </span>
                          <Badge variant="info" className="text-[10px]">
                            {doc.category}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {formatBytes(doc.fileSize)} &bull; Uploaded{" "}
                          {new Date(doc.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={downloadingDocId === doc.id}
                      onClick={() => handleDownloadDocument(doc.id)}
                      className="h-7 px-2.5 text-xs gap-1"
                    >
                      {downloadingDocId === doc.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      Download
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
