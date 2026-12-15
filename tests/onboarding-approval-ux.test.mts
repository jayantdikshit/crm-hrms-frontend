import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

if (typeof module.registerHooks === "function") {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        const candidates = [
          path.join(root, "src", `${rel}.ts`),
          path.join(root, "src", `${rel}.tsx`),
          path.join(root, "src", rel, "index.ts"),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { resendEmployeeInvite } = await import(
  "../src/features/hr/employees/employeesService.ts"
);
const {
  formatDocumentCategoryLabel,
  formatEmploymentStatusLabel,
  hasUnresolvedOnboardingRejection,
  mapOnboardingApprovalError,
  mapOnboardingInviteError,
  mapOnboardingRejectError,
  resolveOnboardingReviewGuidance,
} = await import("../src/features/hr/employees/onboardingReviewHelpers.ts");

function makeDetails(
  overrides: Partial<{
    onboardingStatus: "pending_invite" | "invited" | "in_progress" | "completed";
    onboardingChecklist: Partial<{
      accountActivated: boolean;
      profileCompleted: boolean;
      bankDetailsSubmitted: boolean;
      documentsSubmitted: boolean;
      verifiedAt: string | null;
      verifiedBy: string | null;
      remarks: string | null;
      rejectedAt: string | null;
      rejectedBy: string | null;
      rejectionReason: string | null;
      resubmittedAt: string | null;
    }>;
    incompleteSections: string[];
  }> = {},
) {
  return {
    employeeId: "65b1c9e8d4a3e2f1a8b9c101",
    employeeCode: "EMP-0001",
    firstName: "Priya",
    lastName: "Sharma",
    workEmail: "priya@company.com",
    onboardingStatus: overrides.onboardingStatus ?? "completed",
    onboardingChecklist: {
      accountActivated: true,
      profileCompleted: true,
      bankDetailsSubmitted: true,
      documentsSubmitted: true,
      verifiedAt: null,
      verifiedBy: null,
      remarks: null,
      rejectedAt: null,
      rejectedBy: null,
      rejectionReason: null,
      resubmittedAt: null,
      ...(overrides.onboardingChecklist || {}),
    },
    incompleteSections: overrides.incompleteSections ?? [],
    profile: {
      dateOfJoining: "2026-01-15T00:00:00.000Z",
      departmentId: "65b1c9e8d4a3e2f1a8b9c104",
      designationId: "65b1c9e8d4a3e2f1a8b9c105",
      branchId: "65b1c9e8d4a3e2f1a8b9c106",
    },
    bankDetails: null,
    documents: [],
  };
}

test("1. Scenario 1 & 2: pending_invite, invited, and in_progress disable approval and show next-step guidance", () => {
  const pendingInvite = resolveOnboardingReviewGuidance(
    makeDetails({
      onboardingStatus: "pending_invite",
      onboardingChecklist: {
        accountActivated: false,
        profileCompleted: false,
        bankDetailsSubmitted: false,
        documentsSubmitted: false,
      },
      incompleteSections: ["profile", "documents"],
    }),
    "pending_approval",
  );
  assert.equal(pendingInvite.stage, "pending_invite");
  assert.equal(pendingInvite.title, "Invitation Pending");
  assert.equal(
    pendingInvite.message,
    "This employee hasn't accepted their invitation yet. They need to accept the invitation and complete their onboarding before you can approve them.",
  );
  assert.equal(pendingInvite.inviteAction, "send");
  assert.equal(pendingInvite.canApprove, false);
  assert.equal(pendingInvite.canReject, false);

  const invited = resolveOnboardingReviewGuidance(
    makeDetails({
      onboardingStatus: "invited",
      onboardingChecklist: {
        accountActivated: false,
        profileCompleted: false,
        bankDetailsSubmitted: false,
        documentsSubmitted: false,
      },
    }),
    "pending_approval",
  );
  assert.equal(invited.stage, "invited");
  assert.equal(invited.title, "Invitation Pending");
  assert.equal(invited.inviteAction, "resend");
  assert.equal(invited.canApprove, false);

  const inProgress = resolveOnboardingReviewGuidance(
    makeDetails({
      onboardingStatus: "in_progress",
      onboardingChecklist: {
        accountActivated: true,
        profileCompleted: true,
        bankDetailsSubmitted: false,
        documentsSubmitted: false,
      },
      incompleteSections: ["documents"],
    }),
    "pending_approval",
  );
  assert.equal(inProgress.stage, "in_progress");
  assert.equal(inProgress.title, "Onboarding In Progress");
  assert.equal(inProgress.canApprove, false);
  assert.deepEqual(inProgress.pendingItems, ["ID Proof Document"]);

  const completedWithoutBank = resolveOnboardingReviewGuidance(
    makeDetails({
      onboardingStatus: "completed",
      onboardingChecklist: {
        accountActivated: true,
        profileCompleted: true,
        bankDetailsSubmitted: false,
        documentsSubmitted: true,
      },
      incompleteSections: [],
    }),
    "pending_approval",
  );
  assert.equal(completedWithoutBank.stage, "ready_for_verification");
  assert.equal(completedWithoutBank.canApprove, true);
  assert.deepEqual(completedWithoutBank.pendingItems, []);
});

test("2. Scenario 3, 4 & 5: completed enables approval; rejected enforces resubmittedAt > rejectedAt; live status update unlocks approval", () => {
  const completedReady = resolveOnboardingReviewGuidance(
    makeDetails({ onboardingStatus: "completed" }),
    "pending_approval",
  );
  assert.equal(completedReady.stage, "ready_for_verification");
  assert.equal(completedReady.title, "Ready for HR Verification");
  assert.equal(completedReady.canApprove, true);
  assert.equal(completedReady.canReject, true);

  // Rejected without resubmission (resubmittedAt null)
  const rejectedUnresolved = resolveOnboardingReviewGuidance(
    makeDetails({
      onboardingStatus: "completed",
      onboardingChecklist: {
        rejectedAt: "2026-12-01T10:00:00.000Z",
        rejectionReason: "ID scan blurry",
        resubmittedAt: null,
      },
    }),
    "pending_approval",
  );
  assert.equal(rejectedUnresolved.stage, "changes_required");
  assert.equal(rejectedUnresolved.title, "Changes Required");
  assert.equal(rejectedUnresolved.canApprove, false);
  assert.equal(rejectedUnresolved.hasUnresolvedRejection, true);

  // Rejected with stale resubmittedAt <= rejectedAt remains blocked
  assert.equal(
    hasUnresolvedOnboardingRejection({
      rejectedAt: "2026-12-01T10:00:00.000Z",
      resubmittedAt: "2026-12-01T09:59:00.000Z",
    }),
    true,
  );

  // After resubmission (resubmittedAt > rejectedAt), transitions cleanly to ready_for_verification
  const resubmitted = resolveOnboardingReviewGuidance(
    makeDetails({
      onboardingStatus: "completed",
      onboardingChecklist: {
        rejectedAt: "2026-12-01T10:00:00.000Z",
        rejectionReason: "ID scan blurry",
        resubmittedAt: "2026-12-01T11:00:00.000Z",
      },
    }),
    "pending_approval",
  );
  assert.equal(resubmitted.stage, "ready_for_verification");
  assert.equal(resubmitted.canApprove, true);
  assert.equal(resubmitted.hasUnresolvedRejection, false);

  // Completed checklist but employmentStatus already active -> approval disabled
  const alreadyActive = resolveOnboardingReviewGuidance(
    makeDetails({ onboardingStatus: "completed" }),
    "active",
  );
  assert.equal(alreadyActive.stage, "not_pending_approval");
  assert.equal(alreadyActive.canApprove, false);
});

test("3. Scenario 6, 7 & 8: Approval error mapper translates backend errors without leaking raw internals", () => {
  const mkBackendError = (status: number, code: string, message: string) =>
    new ApiError({
      status,
      message,
      error: code,
      details: {
        success: false,
        error: { code, message },
      },
    });

  const pendingInviteErr = mapOnboardingApprovalError(
    mkBackendError(
      400,
      "VALIDATION_ERROR",
      "Cannot approve onboarding: onboardingStatus is 'pending_invite'. Expected 'completed'.",
    ),
  );
  assert.equal(
    pendingInviteErr.message,
    "This employee hasn't accepted the invitation yet. Send or resend the invitation to continue.",
  );
  assert.equal(pendingInviteErr.shouldRefresh, true);
  assert.equal(pendingInviteErr.message.includes("Expected"), false);

  const inProgressErr = mapOnboardingApprovalError(
    mkBackendError(
      400,
      "VALIDATION_ERROR",
      "Cannot approve onboarding: onboardingStatus is 'in_progress'. Expected 'completed'.",
    ),
  );
  assert.equal(
    inProgressErr.message,
    "Onboarding is not complete yet. The employee must submit all required information first.",
  );
  assert.equal(inProgressErr.shouldRefresh, true);

  const incompleteChecklistErr = mapOnboardingApprovalError(
    mkBackendError(
      400,
      "VALIDATION_ERROR",
      "Cannot approve onboarding: all mandatory onboarding milestones (accountActivated, profileCompleted, bankDetailsSubmitted, documentsSubmitted) must be completed.",
    ),
  );
  assert.equal(
    incompleteChecklistErr.message,
    "Some onboarding information is still missing. Please review the pending items.",
  );
  assert.equal(incompleteChecklistErr.shouldRefresh, true);

  const unresubmittedRejectionErr = mapOnboardingApprovalError(
    mkBackendError(
      400,
      "VALIDATION_ERROR",
      "Cannot approve onboarding: submission was rejected and employee has not yet resubmitted corrected information.",
    ),
  );
  assert.equal(
    unresubmittedRejectionErr.message,
    "The employee hasn't resubmitted the requested changes yet.",
  );
  assert.equal(unresubmittedRejectionErr.shouldRefresh, true);

  const genuineValidationErr = mapOnboardingApprovalError(
    new ApiError({
      status: 400,
      message: "Request validation failed",
      details: {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: [
            {
              path: "remarks",
              message: "Remarks must be at most 500 characters",
            },
          ],
        },
      },
    }),
  );
  assert.equal(
    genuineValidationErr.message,
    "Remarks must be at most 500 characters",
  );
  assert.equal(genuineValidationErr.shouldRefresh, false);

  const unauthorizedErr = mapOnboardingApprovalError(
    mkBackendError(403, "FORBIDDEN", "Insufficient permissions"),
  );
  assert.equal(
    unauthorizedErr.message,
    "You don't have permission to approve this employee.",
  );
  assert.equal(unauthorizedErr.isPermissionError, true);

  const networkErr = mapOnboardingApprovalError(
    new ApiError({ status: 0, message: "Failed to fetch" }),
  );
  assert.equal(
    networkErr.message,
    "We couldn't connect to the server. Please check your connection and try again.",
  );
  assert.equal(networkErr.isNetworkError, true);

  const serverErr = mapOnboardingApprovalError(
    mkBackendError(500, "INTERNAL_SERVER_ERROR", "Mongoose session crashed"),
  );
  assert.equal(
    serverErr.message,
    "Something went wrong while processing approval. Please try again or contact support.",
  );
  assert.equal(serverErr.message.includes("Mongoose"), false);

  assert.equal(
    mapOnboardingRejectError(
      mkBackendError(403, "FORBIDDEN", "Forbidden resource"),
    ).isPermissionError,
    true,
  );
  assert.equal(
    mapOnboardingInviteError(
      mkBackendError(409, "RESOURCE_ALREADY_EXISTS", "Already linked"),
    ).shouldRefresh,
    true,
  );
});

test("4. Labels, resendEmployeeInvite endpoint, and OnboardingReviewModal wiring cover permissions and stale refresh", async () => {
  assert.equal(formatEmploymentStatusLabel("pending_approval"), "Pending Approval");
  assert.equal(formatDocumentCategoryLabel("ID_PROOF"), "ID Proof");

  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  let requestedMethod = "";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestedUrl = String(input);
    requestedMethod = init?.method || "GET";
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          employeeId: "65b1c9e8d4a3e2f1a8b9c101",
          email: "priya@company.com",
          onboardingStatus: "invited",
          invitationStatus: "pending",
          expiresAt: "2026-12-11T00:00:00.000Z",
          emailSent: true,
          message: "Invitation sent.",
        },
      }),
      { status: 201, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const res = await resendEmployeeInvite("65b1c9e8d4a3e2f1a8b9c101");
    assert.equal(requestedMethod, "POST");
    assert.ok(
      requestedUrl.endsWith(
        "/api/v1/employees/65b1c9e8d4a3e2f1a8b9c101/invite/resend",
      ),
    );
    assert.equal(res.emailSent, true);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const modalSrc = readSrc(
    "src/features/hr/employees/components/OnboardingReviewModal.tsx",
  );
  assert.ok(modalSrc.includes("PERMISSIONS.ONBOARDING_APPROVE"));
  assert.ok(modalSrc.includes("PERMISSIONS.EMPLOYEES_ASSIGN"));
  assert.ok(modalSrc.includes("refetchOnWindowFocus: true"));
  assert.ok(modalSrc.includes("staleTime: 0"));
  assert.ok(modalSrc.includes("mapped.shouldRefresh"));
  assert.ok(modalSrc.includes("disabled={isApprovalDisabled}"));
});
