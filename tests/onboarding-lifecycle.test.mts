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

const {
  AcceptInviteFormSchema,
  AcceptInvitePayloadSchema,
  PASSWORD_POLICY_RULES,
} = await import("../src/schemas/auth.schema.ts");

const {
  ApproveOnboardingSchema,
  CompleteEmployeeProfileSchema,
  EssBankDetailsFormSchema,
  RejectOnboardingSchema,
  UploadOnboardingDocumentSchema,
} = await import("../src/schemas/employee.schema.ts");

const { useAuthStore } = await import("../src/stores/authStore.ts");
const { acceptInviteRequest } = await import("../src/lib/auth/acceptInvite.ts");

const {
  getMyOnboardingDetails,
  completeMyOnboardingProfile,
  submitMyOnboardingBankDetails,
  uploadMyOnboardingDocument,
  getMyOnboardingDocumentDownloadUrl,
  getEmployeeOnboardingDetails,
  approveEmployeeOnboarding,
  rejectEmployeeOnboarding,
} = await import("../src/features/hr/employees/employeesService.ts");

const {
  createAndLinkEmployee,
  createRole,
  updateRoleDetails,
} = await import("../src/features/dashboard/dashboardService.ts");

const EMP_ID = "65b1c9e8d4a3e2f1a8b9c101";
const DOC_ID = "65b1c9e8d4a3e2f1a8b9c102";
const USER_ID = "65b1c9e8d4a3e2f1a8b9c103";
const DEPT_ID = "65b1c9e8d4a3e2f1a8b9c104";
const DESIG_ID = "65b1c9e8d4a3e2f1a8b9c105";
const BRANCH_ID = "65b1c9e8d4a3e2f1a8b9c106";
const ROLE_ID = "65b1c9e8d4a3e2f1a8b9c107";
const PERM_ID = "65b1c9e8d4a3e2f1a8b9c108";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. AcceptInviteFormSchema & AcceptInvitePayloadSchema match backend password & invite contracts", () => {
  assert.equal(PASSWORD_POLICY_RULES.length, 5);

  const weak = AcceptInviteFormSchema.safeParse({
    password: "weak",
    confirmPassword: "weak",
  });
  assert.equal(weak.success, false);

  const mismatch = AcceptInviteFormSchema.safeParse({
    password: "StrongP@ssw0rd!",
    confirmPassword: "DifferentP@ssw0rd!",
  });
  assert.equal(mismatch.success, false);

  const valid = AcceptInviteFormSchema.safeParse({
    password: "StrongP@ssw0rd!",
    confirmPassword: "StrongP@ssw0rd!",
  });
  assert.equal(valid.success, true);

  assert.equal(
    AcceptInvitePayloadSchema.safeParse({
      token: "  abc123tokenvalue  ",
      password: "StrongP@ssw0rd!",
    }).success,
    true,
  );
  assert.equal(
    AcceptInvitePayloadSchema.safeParse({
      token: "   ",
      password: "StrongP@ssw0rd!",
    }).success,
    false,
  );
});

test("2. Onboarding Zod schemas enforce profile, bank confirmation, document categories, and approval/rejection rules", () => {
  // Future DOB rejected
  assert.equal(
    CompleteEmployeeProfileSchema.safeParse({
      dateOfBirth: "2099-01-01",
      gender: "female",
      phoneNumber: "+91 9876543210",
      address: "123 Main St",
    }).success,
    false,
  );

  // Valid profile
  const prof = CompleteEmployeeProfileSchema.safeParse({
    dateOfBirth: "1995-05-15",
    gender: "female",
    phoneNumber: "+91 9876543210",
    address: "123 Main Street, Bangalore",
    emergencyContact: {
      name: "John Doe",
      relationship: "Spouse",
      phoneNumber: "+91 9876543211",
    },
    skills: ["TypeScript"],
    certifications: ["AWS"],
  });
  assert.equal(prof.success, true);

  // Bank mismatch & IFSC uppercasing
  assert.equal(
    EssBankDetailsFormSchema.safeParse({
      accountHolderName: "Jane Doe",
      bankName: "HDFC Bank",
      accountNumber: "123456789012",
      confirmAccountNumber: "123456789999",
      ifscCode: "hdfc0001234",
    }).success,
    false,
  );
  const bankOk = EssBankDetailsFormSchema.safeParse({
    accountHolderName: "Jane Doe",
    bankName: "HDFC Bank",
    accountNumber: "123456789012",
    confirmAccountNumber: "123456789012",
    ifscCode: "hdfc0001234",
  });
  assert.equal(bankOk.success, true);
  if (bankOk.success) {
    assert.equal(bankOk.data.ifscCode, "HDFC0001234");
  }

  // Document category allowlist (OFFER_LETTER is admin-only, not ESS onboarding)
  assert.equal(
    UploadOnboardingDocumentSchema.safeParse({ category: "ID_PROOF" }).success,
    true,
  );
  assert.equal(
    UploadOnboardingDocumentSchema.safeParse({ category: "OFFER_LETTER" })
      .success,
    false,
  );

  // Approval allows strictly active | probation
  assert.equal(
    ApproveOnboardingSchema.safeParse({ employmentStatus: "probation" })
      .success,
    true,
  );
  assert.equal(
    ApproveOnboardingSchema.safeParse({ employmentStatus: "active" }).success,
    true,
  );
  assert.equal(
    ApproveOnboardingSchema.safeParse({
      employmentStatus: "pending_approval",
    }).success,
    false,
  );

  // Rejection requires non-empty reason
  assert.equal(RejectOnboardingSchema.safeParse({ reason: "  " }).success, false);
  assert.equal(
    RejectOnboardingSchema.safeParse({ reason: "ID scan blurry" }).success,
    true,
  );
});

test("3. acceptInviteRequest & useAuthStore.acceptInvite call POST /auth/accept-invite and hydrate /auth/me", async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.getState().reset();
  const requests: Array<{ url: string; method: string; body: unknown }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    requests.push({ url, method, body });

    if (url.endsWith("/api/v1/auth/accept-invite")) {
      return jsonResponse({
        success: true,
        data: {
          user: { id: USER_ID, email: "newhire@company.com" },
          access: {
            hasCrmAccess: false,
            hasHrmsAccess: true,
            defaultRoute: "/hrms",
          },
          expiresIn: 900,
        },
      });
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({
        id: USER_ID,
        email: "newhire@company.com",
        status: "ACTIVE",
        roles: [{ id: ROLE_ID, key: "employee", name: "Employee" }],
        permissions: ["attendance.view_own"],
        access: {
          hasCrmAccess: false,
          hasHrmsAccess: true,
          defaultRoute: "/hrms",
        },
      });
    }
    return jsonResponse({}, 404);
  }) as typeof fetch;

  try {
    await acceptInviteRequest({
      token: "abcdef1234567890abcdef1234567890",
      password: "StrongP@ssw0rd!",
    });
    assert.equal(requests[0].method, "POST");
    assert.ok(requests[0].url.endsWith("/api/v1/auth/accept-invite"));
    assert.deepEqual(requests[0].body, {
      token: "abcdef1234567890abcdef1234567890",
      password: "StrongP@ssw0rd!",
    });

    await useAuthStore.getState().acceptInvite({
      token: "abcdef1234567890abcdef1234567890",
      password: "StrongP@ssw0rd!",
    });
    assert.equal(useAuthStore.getState().isAuthenticated, true);
    assert.equal(useAuthStore.getState().user?.email, "newhire@company.com");
    assert.equal(useAuthStore.getState().access.hasHrmsAccess, true);
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.getState().reset();
  }
});

test("4. ESS & HR onboarding services invoke exact backend endpoints and FormData contracts", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{
    url: string;
    method: string;
    headers: Record<string, string>;
    body: unknown;
  }> = [];

  const mockOnboarding = {
    employeeId: EMP_ID,
    employeeCode: "EMP-0001",
    firstName: "Priya",
    lastName: "Sharma",
    workEmail: "priya@company.com",
    onboardingStatus: "in_progress",
    onboardingChecklist: {
      accountActivated: true,
      profileCompleted: true,
      bankDetailsSubmitted: false,
      documentsSubmitted: false,
    },
    incompleteSections: ["bank_details", "documents"],
    profile: {
      dateOfJoining: "2026-01-15T00:00:00.000Z",
      departmentId: DEPT_ID,
      designationId: DESIG_ID,
      branchId: BRANCH_ID,
    },
    bankDetails: null,
    documents: [],
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const hdrs: Record<string, string> = {};
    if (init?.headers instanceof Headers) {
      init.headers.forEach((v, k) => {
        hdrs[k.toLowerCase()] = v;
      });
    }
    calls.push({ url, method, headers: hdrs, body: init?.body });

    if (url.endsWith(`/employees/me/onboarding/documents/${DOC_ID}/download`)) {
      return jsonResponse({
        success: true,
        data: { url: "https://s3.example.com/signed-url" },
      });
    }
    if (
      url.endsWith(`/employees/${EMP_ID}/onboarding/approve`) ||
      url.endsWith(`/employees/${EMP_ID}/onboarding/reject`)
    ) {
      return jsonResponse({
        success: true,
        data: { id: EMP_ID, employmentStatus: "probation" },
      });
    }
    return jsonResponse({ success: true, data: mockOnboarding });
  }) as typeof fetch;

  try {
    await getMyOnboardingDetails();
    assert.ok(calls.at(-1)!.url.endsWith("/api/v1/employees/me/onboarding"));
    assert.equal(calls.at(-1)!.method, "GET");

    await completeMyOnboardingProfile({
      dateOfBirth: "1995-05-15",
      gender: "female",
      phoneNumber: "+91 9876543210",
      address: "Bangalore",
    });
    assert.ok(
      calls.at(-1)!.url.endsWith("/api/v1/employees/me/onboarding/profile"),
    );
    assert.equal(calls.at(-1)!.method, "PATCH");

    await submitMyOnboardingBankDetails({
      accountHolderName: "Priya Sharma",
      accountNumber: "123456789012",
      ifscCode: "HDFC0001234",
      bankName: "HDFC Bank",
    });
    assert.ok(
      calls.at(-1)!.url.endsWith("/api/v1/employees/me/onboarding/bank-details"),
    );
    assert.equal(calls.at(-1)!.method, "PATCH");

    const file = new File(["%PDF-1.4"], "passport.pdf", {
      type: "application/pdf",
    });
    await uploadMyOnboardingDocument(file, "ID_PROOF");
    const uploadCall = calls.at(-1)!;
    assert.ok(
      uploadCall.url.endsWith("/api/v1/employees/me/onboarding/documents"),
    );
    assert.equal(uploadCall.method, "POST");
    assert.equal("content-type" in uploadCall.headers, false);
    assert.ok(uploadCall.body instanceof FormData);

    const downloadUrl = await getMyOnboardingDocumentDownloadUrl(DOC_ID);
    assert.equal(downloadUrl, "https://s3.example.com/signed-url");

    await getEmployeeOnboardingDetails(EMP_ID);
    assert.ok(
      calls.at(-1)!.url.endsWith(`/api/v1/employees/${EMP_ID}/onboarding`),
    );

    await approveEmployeeOnboarding(EMP_ID, {
      employmentStatus: "probation",
      remarks: "Verified",
    });
    assert.ok(
      calls
        .at(-1)!
        .url.endsWith(`/api/v1/employees/${EMP_ID}/onboarding/approve`),
    );
    assert.deepEqual(JSON.parse(String(calls.at(-1)!.body)), {
      employmentStatus: "probation",
      remarks: "Verified",
    });

    await rejectEmployeeOnboarding(EMP_ID, { reason: "Blurry scan" });
    assert.ok(
      calls
        .at(-1)!
        .url.endsWith(`/api/v1/employees/${EMP_ID}/onboarding/reject`),
    );
    assert.deepEqual(JSON.parse(String(calls.at(-1)!.body)), {
      reason: "Blurry scan",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("5. createAndLinkEmployee refuses to link newly created pending_approval employees & roles support isDefault", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: unknown }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });

    if (url.endsWith("/api/v1/employees")) {
      return jsonResponse({
        success: true,
        data: {
          id: EMP_ID,
          employeeCode: "EMP-0010",
          employmentStatus: "pending_approval",
        },
      });
    }
    return jsonResponse({
      success: true,
      data: {
        id: ROLE_ID,
        key: "employee",
        name: "Employee",
        isDefault: true,
        permissionIds: [PERM_ID],
      },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        createAndLinkEmployee({
          firstName: "Bob",
          lastName: "Smith",
          workEmail: "bob@company.com",
          dateOfJoining: "2026-02-01",
          departmentId: DEPT_ID,
          designationId: DESIG_ID,
          branchId: BRANCH_ID,
          employmentType: "full_time",
          userId: USER_ID,
        }),
      /pending_approval/,
    );
    assert.equal(
      calls.some((c) => c.url.includes("/link-user")),
      false,
    );

    await createRole({
      name: "Employee",
      key: "employee",
      permissionIds: [PERM_ID],
      isDefault: true,
    });
    assert.equal(
      (calls.at(-1)!.body as { isDefault?: boolean }).isDefault,
      true,
    );

    await updateRoleDetails(ROLE_ID, { isDefault: true });
    assert.equal(
      (calls.at(-1)!.body as { isDefault?: boolean }).isDefault,
      true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("6. Routes, RBAC permissions, and static contract checks pass", () => {
  assert.equal(
    fs.existsSync(
      path.join(root, "src/app/(auth)/accept-invitation/page.tsx"),
    ),
    true,
  );
  assert.equal(
    fs.existsSync(path.join(root, "src/app/(protected)/onboarding/page.tsx")),
    true,
  );
  assert.equal(
    fs.existsSync(path.join(root, "src/app/(protected)/hr/onboarding/page.tsx")),
    true,
  );

  const empPageSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.equal(empPageSrc.includes("Resend Invite"), false);
  assert.equal(empPageSrc.includes("Resend Onboarding Invite"), false);

  const acceptPageSrc = readSrc("src/app/(auth)/accept-invitation/page.tsx");
  assert.equal(acceptPageSrc.includes("localStorage"), false);

  const reviewModalSrc = readSrc(
    "src/features/hr/employees/components/OnboardingReviewModal.tsx",
  );
  assert.ok(reviewModalSrc.includes("PERMISSIONS.ONBOARDING_APPROVE"));
});
