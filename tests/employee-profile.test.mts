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
const {
  ESS_VISIBLE_DOCUMENT_CATEGORIES,
  formatDocumentCategoryLabel,
  formatDocumentFileSize,
  formatDocumentFileType,
  getMyDocumentDownloadUrl,
  getMyEmployeeProfile,
  listMyDocuments,
  mapDocumentDownloadError,
  mapMyDocumentsError,
  formatDocumentDisplayName,
  formatEmploymentStatusLabel,
  formatEmploymentTypeLabel,
  formatGenderLabel,
  formatOnboardingStatusLabel,
  formatProfileDate,
  getDocumentCategoryBadgeVariant,
  getEmployeeInitials,
  getEmploymentStatusVariant,
  hasEmergencyContact,
  mapMyEmployeeProfileError,
  MY_DOCUMENTS_DEFAULT_LIMIT,
  normalizeListMyDocumentsParams,
  resolveRelatedEntityName,
} =
  await import("../src/features/employee-profile/services/employeeProfileService.ts");
const { getMyEmployeeProfileQueryKey, MY_PROFILE_STALE_TIME_MS } =
  await import("../src/features/employee-profile/hooks/useMyEmployeeProfile.ts");
const {
  executeDocumentDownload,
  getMyEmployeeDocumentsQueryKey,
  MY_DOCUMENTS_STALE_TIME_MS,
} =
  await import("../src/features/employee-profile/hooks/useMyEmployeeDocuments.ts");
const { SignedDocumentUrlSchema } =
  await import("../src/schemas/employee.schema.ts");
const {
  evaluateHrmsEligibility,
  evaluateMyProfileVisibility,
  isOperationalHrmsRoute,
} = await import("../src/hooks/useHrmsEligibility.ts");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. getMyEmployeeProfile calls GET /api/v1/employees/me with include credentials and handles populated & nullable responses", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; credentials?: string }> =
    [];

  const mockProfile = {
    id: "65b1c9e8d4a3e2f1a8b9c101",
    employeeCode: "EMP-042",
    firstName: "Aarav",
    lastName: "Mehta",
    workEmail: "aarav.mehta@company.com",
    phoneNumber: null,
    dateOfBirth: null,
    gender: null,
    address: null,
    dateOfJoining: "2025-04-01T00:00:00.000Z",
    department: { id: "d1", name: "Engineering" },
    departmentName: "Engineering",
    designation: { id: "g1", name: "Senior Engineer" },
    designationName: "Senior Engineer",
    branch: null,
    branchName: null,
    reportingManager: null,
    reportingManagerName: null,
    employmentType: "full_time",
    employmentStatus: "active",
    onboardingStatus: "completed",
    emergencyContact: null,
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method || "GET",
      credentials: init?.credentials,
    });
    return jsonResponse({ success: true, data: mockProfile }, 200);
  }) as typeof fetch;

  try {
    const controller = new AbortController();
    const res = await getMyEmployeeProfile({ signal: controller.signal });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].credentials, "include");
    assert.ok(calls[0].url.endsWith("/api/v1/employees/me"));
    assert.equal(res?.employeeCode, "EMP-042");
    assert.equal(res?.department?.name, "Engineering");
    assert.equal(res?.phoneNumber, null);
    assert.equal(res?.reportingManager, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. getMyEmployeeProfile handles 404 unlinked user cleanly and surfaces 401/403/500/network errors", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async () =>
    jsonResponse(
      {
        success: false,
        error: { code: "RESOURCE_NOT_FOUND", message: "No linked employee" },
      },
      404,
    )) as typeof fetch;

  try {
    const unlinked = await getMyEmployeeProfile();
    assert.equal(unlinked, null);

    globalThis.fetch = (async () =>
      jsonResponse({ message: "Forbidden" }, 403)) as typeof fetch;
    await assert.rejects(
      () => getMyEmployeeProfile(),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    await assert.rejects(
      () => getMyEmployeeProfile(),
      (err: unknown) => err instanceof ApiError && err.status === 0,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. mapMyEmployeeProfileError produces safe non-technical error messages across status codes", () => {
  const network = mapMyEmployeeProfileError(
    new ApiError({ status: 0, message: "Failed to fetch" }),
  );
  assert.equal(network.kind, "network");
  assert.equal(network.canRetry, true);

  const unauthorized = mapMyEmployeeProfileError(
    new ApiError({ status: 401, message: "JWT expired at line 42" }),
  );
  assert.equal(unauthorized.kind, "unauthorized");
  assert.equal(unauthorized.canRetry, false);
  assert.equal(unauthorized.message.includes("JWT"), false);

  const forbidden = mapMyEmployeeProfileError(
    new ApiError({ status: 403, message: "Forbidden resource" }),
  );
  assert.equal(forbidden.kind, "forbidden");
  assert.equal(forbidden.canRetry, false);

  const notFound = mapMyEmployeeProfileError(
    new ApiError({ status: 404, message: "Employee not found" }),
  );
  assert.equal(notFound.kind, "not_found");
  assert.equal(notFound.canRetry, false);

  const server = mapMyEmployeeProfileError(
    new ApiError({
      status: 500,
      message: "MongoNetworkError: topology closed",
    }),
  );
  assert.equal(server.kind, "server");
  assert.equal(server.canRetry, true);
  assert.equal(server.message.includes("Mongo"), false);
});

test("4. Formatting helpers render human-readable statuses, dates, fallbacks, initials, and emergency contacts", () => {
  assert.equal(formatEmploymentStatusLabel("active"), "Active");
  assert.equal(formatEmploymentStatusLabel("probation"), "Probation");
  assert.equal(formatEmploymentStatusLabel("notice_period"), "Notice Period");
  assert.equal(
    formatEmploymentStatusLabel("pending_approval"),
    "Pending Approval",
  );
  assert.equal(formatEmploymentStatusLabel("resigned"), "Resigned");
  assert.equal(formatEmploymentStatusLabel("terminated"), "Terminated");

  assert.equal(getEmploymentStatusVariant("active"), "success");
  assert.equal(getEmploymentStatusVariant("pending_approval"), "warning");
  assert.equal(getEmploymentStatusVariant("terminated"), "destructive");

  assert.equal(formatEmploymentTypeLabel("full_time"), "Full-Time");
  assert.equal(formatEmploymentTypeLabel("part_time"), "Part-Time");
  assert.equal(formatEmploymentTypeLabel("contract"), "Contract");
  assert.equal(formatEmploymentTypeLabel("intern"), "Intern");

  assert.equal(formatOnboardingStatusLabel("completed"), "Completed");
  assert.equal(formatGenderLabel("female"), "Female");
  assert.equal(formatGenderLabel(null), "Not provided");

  assert.equal(formatProfileDate("2025-04-01T00:00:00.000Z"), "Apr 1, 2025");
  assert.equal(formatProfileDate(null), "Not provided");
  assert.equal(formatProfileDate("not-a-date"), "Not provided");

  assert.equal(getEmployeeInitials("Priya", "Sharma"), "PS");
  assert.equal(getEmployeeInitials("", ""), "EM");

  assert.equal(
    resolveRelatedEntityName({ id: "d1", name: "Product" }, null),
    "Product",
  );
  assert.equal(
    resolveRelatedEntityName(null, "Sales", "Not assigned"),
    "Sales",
  );
  assert.equal(
    resolveRelatedEntityName(null, null, "Not assigned"),
    "Not assigned",
  );

  assert.equal(
    hasEmergencyContact({
      id: "1",
      employeeCode: "E1",
      firstName: "A",
      lastName: "B",
      workEmail: "a@b.com",
      dateOfJoining: "2025-01-01",
      department: null,
      departmentName: null,
      designation: null,
      designationName: null,
      branch: null,
      branchName: null,
      reportingManager: null,
      reportingManagerName: null,
      employmentType: "full_time",
      employmentStatus: "active",
      emergencyContact: null,
    }),
    false,
  );
  assert.equal(
    hasEmergencyContact({
      id: "1",
      employeeCode: "E1",
      firstName: "A",
      lastName: "B",
      workEmail: "a@b.com",
      dateOfJoining: "2025-01-01",
      department: null,
      departmentName: null,
      designation: null,
      designationName: null,
      branch: null,
      branchName: null,
      reportingManager: null,
      reportingManagerName: null,
      employmentType: "full_time",
      employmentStatus: "active",
      emergencyContact: {
        name: "Riya",
        relationship: "Spouse",
        phoneNumber: "+91 9876543210",
      },
    }),
    true,
  );
});

test("5. Query keys isolate cached profiles per userId, reuse eligibility cache, and enforce scope/security", () => {
  const keyUserA = getMyEmployeeProfileQueryKey("user-a");
  const keyUserB = getMyEmployeeProfileQueryKey("user-b");
  assert.notDeepEqual(keyUserA, keyUserB);
  assert.equal(keyUserA[0], "my-employee-profile");
  assert.ok(MY_PROFILE_STALE_TIME_MS >= 60 * 1000);

  // Approved employee unlocks HRMS while pending_approval restricts only operational HRMS routes
  const approved = evaluateHrmsEligibility(
    { employmentStatus: "active", onboardingStatus: "completed" },
    true,
  );
  assert.equal(approved.isEligible, true);
  assert.equal(approved.isRestricted, false);

  const pending = evaluateHrmsEligibility(
    { employmentStatus: "pending_approval", onboardingStatus: "in_progress" },
    true,
  );
  assert.equal(pending.restrictionReason, "PENDING_APPROVAL");

  assert.equal(
    fs.existsSync(path.join(root, "src/app/(protected)/profile/page.tsx")),
    true,
  );

  const pageSrc = readSrc("src/app/(protected)/profile/page.tsx");
  const hookSrc = readSrc(
    "src/features/employee-profile/hooks/useMyEmployeeProfile.ts",
  );
  const eligibilitySrc = readSrc("src/hooks/useHrmsEligibility.ts");
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const providersSrc = readSrc("src/components/providers/AppProviders.tsx");
  const headerSrc = readSrc("src/components/layout/AppHeader.tsx");

  // Reuses shared profile hook without duplicating directory/HR queries
  assert.ok(eligibilitySrc.includes("useMyEmployeeProfile"));
  assert.equal(pageSrc.includes("listEmployees"), false);
  assert.equal(pageSrc.includes("localStorage"), false);
  assert.equal(hookSrc.includes("localStorage"), false);
  assert.equal(pageSrc.includes("bank-details"), false);
  assert.equal(pageSrc.includes("salary-assignment"), false);

  // Persistent ESS navigation stays visible after approval while My Onboarding hides
  assert.ok(sidebarSrc.includes('href="/profile"'));
  assert.ok(sidebarSrc.includes("showMyProfile"));
  assert.ok(sidebarSrc.includes("showMyOnboarding"));

  // Logout & cross-tab session change clear React Query cache at root provider level
  assert.ok(providersSrc.includes("attachAuthCacheLifecycle"));
  assert.ok(providersSrc.includes("queryClient.clear()"));
  assert.ok(headerSrc.includes("queryClient.clear()"));
});

test("6. listMyDocuments calls GET /api/v1/employees/me/documents with pagination/category, handles empty list, and strips non-ESS categories", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; credentials?: string }> =
    [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method || "GET",
      credentials: init?.credentials,
    });
    return jsonResponse({
      success: true,
      data: [
        {
          id: "65b1c9e8d4a3e2f1a8b9c201",
          employeeId: "65b1c9e8d4a3e2f1a8b9c101",
          category: "CONTRACT",
          originalFileName: "employment_contract.pdf",
          mimeType: "application/pdf",
          fileSize: 1048576,
          uploadedBy: "65b1c9e8d4a3e2f1a8b9c001",
          createdAt: "2026-01-15T10:00:00.000Z",
        },
        {
          id: "65b1c9e8d4a3e2f1a8b9c202",
          employeeId: "65b1c9e8d4a3e2f1a8b9c101",
          category: "OTHER",
          originalFileName: "internal_hr_note.pdf",
          mimeType: "application/pdf",
          fileSize: 1024,
          uploadedBy: "65b1c9e8d4a3e2f1a8b9c001",
          createdAt: "2026-01-15T10:00:00.000Z",
        },
        {
          id: "65b1c9e8d4a3e2f1a8b9c203",
          employeeId: "65b1c9e8d4a3e2f1a8b9c101",
          category: "SALARY_SLIP",
          originalFileName: "payslip_jan.pdf",
          mimeType: "application/pdf",
          fileSize: 2048,
          uploadedBy: "65b1c9e8d4a3e2f1a8b9c001",
          createdAt: "2026-01-15T10:00:00.000Z",
        },
      ],
      meta: {
        page: 2,
        limit: 10,
        total: 12,
        totalPages: 2,
        hasNextPage: false,
        hasPreviousPage: true,
      },
    });
  }) as typeof fetch;

  try {
    const controller = new AbortController();
    const res = await listMyDocuments(
      { page: 2, limit: 150, category: "CONTRACT" },
      { signal: controller.signal },
    );

    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].credentials, "include");
    assert.ok(calls[0].url.includes("/api/v1/employees/me/documents"));
    assert.ok(calls[0].url.includes("page=2"));
    assert.ok(calls[0].url.includes("limit=100")); // clamped to backend max 100
    assert.ok(calls[0].url.includes("category=CONTRACT"));
    assert.equal(calls[0].url.includes("employeeId="), false);

    // Non-ESS categories (OTHER, SALARY_SLIP) are never exposed even if mocked
    assert.equal(res.data.length, 1);
    assert.equal(res.data[0].id, "65b1c9e8d4a3e2f1a8b9c201");
    assert.equal(res.meta.total, 12);
    assert.equal(res.meta.hasPreviousPage, true);
    assert.equal(res.meta.hasNextPage, false);

    // Empty list response
    globalThis.fetch = (async () =>
      jsonResponse({
        success: true,
        data: [],
        meta: {
          page: 1,
          limit: MY_DOCUMENTS_DEFAULT_LIMIT,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      })) as typeof fetch;

    const empty = await listMyDocuments();
    assert.equal(empty.data.length, 0);
    assert.equal(empty.meta.total, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Normalization ignores invalid/non-ESS categories
  assert.deepEqual(
    normalizeListMyDocumentsParams({
      page: 0,
      limit: 500,
      category: "OTHER" as never,
    }),
    { page: 1, limit: 100 },
  );
  assert.equal(
    ESS_VISIBLE_DOCUMENT_CATEGORIES.includes("OTHER" as never),
    false,
  );
  assert.equal(
    ESS_VISIBLE_DOCUMENT_CATEGORIES.includes("SALARY_SLIP" as never),
    false,
  );
  assert.equal(ESS_VISIBLE_DOCUMENT_CATEGORIES.includes("OFFER_LETTER"), true);
  assert.equal(ESS_VISIBLE_DOCUMENT_CATEGORIES.includes("TAX_DOCUMENT"), true);
});

test("7. getMyDocumentDownloadUrl validates ID & signed URL contract, maps errors, and supports retry", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  await assert.rejects(
    () => getMyDocumentDownloadUrl("   "),
    (err: unknown) => err instanceof ApiError && err.status === 400,
  );

  // Reject unsafe non-http signed URLs
  assert.equal(
    SignedDocumentUrlSchema.safeParse({ url: "javascript:alert(1)" }).success,
    false,
  );
  assert.equal(
    SignedDocumentUrlSchema.safeParse({
      url: "https://s3.example.com/signed.pdf",
    }).success,
    true,
  );

  let attempt = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    attempt += 1;
    if (attempt === 1) {
      return jsonResponse({ message: "Forbidden: document restricted" }, 403);
    }
    if (attempt === 2) {
      return jsonResponse({ message: "Document not found" }, 404);
    }
    return jsonResponse({
      success: true,
      data: { url: `https://s3.example.com/doc?sig=${attempt}` },
    });
  }) as typeof fetch;

  try {
    // Attempt 1: 403 error
    await assert.rejects(
      () => getMyDocumentDownloadUrl("65b1c9e8d4a3e2f1a8b9c201"),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );
    // Attempt 2: 404 (e.g. another employee's doc or deleted/excluded doc)
    await assert.rejects(
      () => getMyDocumentDownloadUrl("65b1c9e8d4a3e2f1a8b9c299"),
      (err: unknown) => err instanceof ApiError && err.status === 404,
    );
    // Attempt 3: Retry mints fresh signed URL cleanly
    const freshUrl = await getMyDocumentDownloadUrl("65b1c9e8d4a3e2f1a8b9c201");
    assert.equal(freshUrl, "https://s3.example.com/doc?sig=3");
    assert.ok(
      calls[0].endsWith(
        "/api/v1/employees/me/documents/65b1c9e8d4a3e2f1a8b9c201/download",
      ),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  const listNetworkErr = mapMyDocumentsError(
    new ApiError({ status: 0, message: "Failed to fetch" }),
  );
  assert.equal(listNetworkErr.canRetry, true);

  const downloadNotFound = mapDocumentDownloadError(
    new ApiError({ status: 404, message: "Document not found" }),
  );
  assert.equal(downloadNotFound.kind, "not_found");
  assert.equal(downloadNotFound.canRetry, false);

  const downloadForbidden = mapDocumentDownloadError(
    new ApiError({ status: 403, message: "Forbidden" }),
  );
  assert.equal(downloadForbidden.kind, "forbidden");
  assert.ok(downloadForbidden.message.includes("Download"));
});

test("8. executeDocumentDownload prevents duplicate in-flight calls per document, permits parallel other docs, and resets after failure", async () => {
  const inFlight = new Set<string>();
  const fetched: string[] = [];
  const opened: string[] = [];

  let releaseDoc1!: () => void;
  const doc1Gate = new Promise<void>((resolve) => {
    releaseDoc1 = resolve;
  });

  const mockFetch = async (id: string) => {
    fetched.push(id);
    if (id === "doc-1") {
      await doc1Gate;
      return "https://s3.example.com/doc-1?token=fresh1";
    }
    if (id === "doc-err") {
      throw new ApiError({ status: 500, message: "Transient S3 error" });
    }
    return `https://s3.example.com/${id}?token=fresh2`;
  };

  const p1 = executeDocumentDownload("doc-1", inFlight, mockFetch, (url) =>
    opened.push(url),
  );
  // Duplicate click while doc-1 is in flight is skipped
  const dup = await executeDocumentDownload(
    "doc-1",
    inFlight,
    mockFetch,
    (url) => opened.push(url),
  );
  assert.equal(dup.started, false);

  // Different document doc-2 is allowed independently
  const p2 = await executeDocumentDownload(
    "doc-2",
    inFlight,
    mockFetch,
    (url) => opened.push(url),
  );
  assert.equal(p2.started, true);
  assert.equal(p2.error, undefined);

  releaseDoc1();
  const res1 = await p1;
  assert.equal(res1.started, true);
  assert.deepEqual(fetched, ["doc-1", "doc-2"]);
  assert.deepEqual(opened, [
    "https://s3.example.com/doc-2?token=fresh2",
    "https://s3.example.com/doc-1?token=fresh1",
  ]);
  assert.equal(inFlight.size, 0);

  // Failed download clears in-flight lock so subsequent retry runs
  const errAttempt = await executeDocumentDownload(
    "doc-err",
    inFlight,
    mockFetch,
    (url) => opened.push(url),
  );
  assert.equal(errAttempt.started, true);
  assert.ok(errAttempt.error instanceof ApiError);
  assert.equal(inFlight.has("doc-err"), false);
});

test("9. Document formatters, user/filter-scoped query keys, UI privacy boundaries, and cache invalidation invariants pass", () => {
  assert.equal(formatDocumentCategoryLabel("OFFER_LETTER"), "Offer Letter");
  assert.equal(formatDocumentCategoryLabel("TAX_DOCUMENT"), "Tax Document");
  assert.equal(formatDocumentCategoryLabel("CONTRACT"), "Employment Contract");
  assert.equal(formatDocumentFileSize(512), "512 B");
  assert.equal(formatDocumentFileSize(4096), "4.0 KB");
  assert.equal(formatDocumentFileSize(1048576), "1.0 MB");
  assert.equal(formatDocumentFileSize(null), "Unknown size");
  assert.equal(formatDocumentFileType("application/pdf", "a.pdf"), "PDF");
  assert.equal(formatDocumentFileType("image/jpeg", "id.jpg"), "JPEG");
  assert.equal(formatDocumentFileType("image/png", "photo.png"), "PNG");

  const keyUserA = getMyEmployeeDocumentsQueryKey("user-a", { page: 1 });
  const keyUserB = getMyEmployeeDocumentsQueryKey("user-b", { page: 1 });
  const keyUserAPage2 = getMyEmployeeDocumentsQueryKey("user-a", { page: 2 });
  assert.notDeepEqual(keyUserA, keyUserB);
  assert.notDeepEqual(keyUserA, keyUserAPage2);
  assert.ok(MY_DOCUMENTS_STALE_TIME_MS >= 60 * 1000);

  const profilePageSrc = readSrc("src/app/(protected)/profile/page.tsx");
  const docsSectionSrc = readSrc(
    "src/features/employee-profile/components/MyDocumentsSection.tsx",
  );
  const docsHookSrc = readSrc(
    "src/features/employee-profile/hooks/useMyEmployeeDocuments.ts",
  );
  const employeesServiceSrc = readSrc(
    "src/features/hr/employees/employeesService.ts",
  );

  // Profile mounts MyDocumentsSection only once profile exists
  assert.ok(profilePageSrc.includes("<MyDocumentsSection"));
  assert.ok(profilePageSrc.includes("Boolean(profile)"));

  // Privacy & architecture guards: no HR endpoints, no storage keys, no localStorage/Zustand signed URL caching
  assert.equal(docsSectionSrc.includes("listEmployeeDocuments"), false);
  assert.equal(
    docsSectionSrc.includes("getEmployeeDocumentDownloadUrl"),
    false,
  );
  assert.equal(docsSectionSrc.includes("storageKey"), false);
  assert.equal(docsSectionSrc.includes("uploadedBy"), false);
  assert.equal(docsSectionSrc.includes("localStorage"), false);
  assert.equal(docsHookSrc.includes("localStorage"), false);
  assert.equal(docsHookSrc.includes("useAuthStore"), false);

  // Per-document loading lock instead of whole-page lock
  assert.ok(docsSectionSrc.includes("downloadingDocId === doc.id"));

  // Onboarding uploads/approvals invalidate my-employee-documents as well
  assert.ok(
    employeesServiceSrc.includes('queryKey: ["my-employee-documents"]'),
  );
});

test("10. evaluateMyProfileVisibility separates My Profile access across all employee states, loading, missing profile, and API failure", () => {
  const makeProfile = (
    employmentStatus:
      | "active"
      | "probation"
      | "notice_period"
      | "pending_approval"
      | "resigned"
      | "terminated",
    onboardingStatus: "in_progress" | "completed" = "completed",
  ) => ({
    id: "emp-1",
    employeeCode: "EMP-001",
    firstName: "Aarav",
    lastName: "Mehta",
    workEmail: "aarav@company.com",
    dateOfJoining: "2025-01-10T00:00:00.000Z",
    department: null,
    departmentName: null,
    designation: null,
    designationName: null,
    branch: null,
    branchName: null,
    reportingManager: null,
    reportingManagerName: null,
    employmentType: "full_time" as const,
    employmentStatus,
    onboardingStatus,
    emergencyContact: null,
  });

  // 1. Active employee with linked profile sees My Profile
  const activeRes = evaluateMyProfileVisibility({
    isAuthenticated: true,
    profile: makeProfile("active"),
  });
  assert.equal(activeRes.canViewMyProfile, true);
  assert.equal(activeRes.isCheckingProfile, false);

  // 2. Pending approval employee with linked profile sees My Profile while operational HRMS remains restricted
  const pendingProfile = makeProfile("pending_approval", "in_progress");
  const pendingVis = evaluateMyProfileVisibility({
    isAuthenticated: true,
    profile: pendingProfile,
  });
  const pendingHrms = evaluateHrmsEligibility(pendingProfile, true);
  assert.equal(pendingVis.canViewMyProfile, true);
  assert.equal(pendingHrms.isRestricted, true);
  assert.equal(pendingHrms.restrictionReason, "PENDING_APPROVAL");

  // 3. Resigned & Terminated employees with CRM access (hasHrmsAccess=false) & linked profile see My Profile
  // 4. Terminated employee with CRM access & linked profile sees My Profile when backend permits /employees/me
  for (const status of ["resigned", "terminated"] as const) {
    const separatedProfile = makeProfile(status);
    const profileVis = evaluateMyProfileVisibility({
      isAuthenticated: true,
      profile: separatedProfile,
    });
    assert.equal(profileVis.canViewMyProfile, true);

    // Even if hasHrmsAccess=false (stripped on offboarding) OR true (mixed role), operational HRMS stays disabled/restricted
    const strippedHrms = evaluateHrmsEligibility(separatedProfile, false);
    assert.equal(strippedHrms.isEligible, false);
    assert.equal(strippedHrms.isRestricted, false);

    const mixedHrms = evaluateHrmsEligibility(separatedProfile, true);
    assert.equal(mixedHrms.isEligible, false);
    assert.equal(mixedHrms.isRestricted, true);
    assert.equal(mixedHrms.restrictionReason, "OFFBOARDED");
  }

  // 5. CRM-only user or unlinked Admin/HR without linked employee profile (404 -> null) does not see My Profile
  const unlinked = evaluateMyProfileVisibility({
    isAuthenticated: true,
    profile: null,
  });
  assert.equal(unlinked.canViewMyProfile, false);
  assert.equal(unlinked.isCheckingProfile, false);

  // 8. Loading states (auth loading or profile query loading) never flash/expose My Profile link
  const authLoading = evaluateMyProfileVisibility({
    isAuthenticated: true,
    isAuthLoading: true,
    profile: undefined,
  });
  assert.equal(authLoading.canViewMyProfile, false);
  assert.equal(authLoading.isCheckingProfile, true);

  const profileLoading = evaluateMyProfileVisibility({
    isAuthenticated: true,
    isAuthLoading: false,
    isLoading: true,
    profile: undefined,
  });
  assert.equal(profileLoading.canViewMyProfile, false);
  assert.equal(profileLoading.isCheckingProfile, true);

  // 9. Profile API failure (e.g. 403/500/network) does not pretend profile is available
  const apiErrorNoData = evaluateMyProfileVisibility({
    isAuthenticated: true,
    isError: true,
    profile: undefined,
  });
  assert.equal(apiErrorNoData.canViewMyProfile, false);

  const apiErrorWithStaleProfile = evaluateMyProfileVisibility({
    isAuthenticated: true,
    isError: true,
    profile: makeProfile("resigned"),
  });
  assert.equal(apiErrorWithStaleProfile.canViewMyProfile, false);

  // Unauthenticated never sees My Profile
  assert.equal(
    evaluateMyProfileVisibility({
      isAuthenticated: false,
      profile: makeProfile("active"),
    }).canViewMyProfile,
    false,
  );
});

test("11. AppSidebar visibility decoupling preserves HR/Admin nav and never grants operational HRMS modules to separated employees", () => {
  const eligibilitySrc = readSrc("src/hooks/useHrmsEligibility.ts");
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  const profileHookSrc = readSrc(
    "src/features/employee-profile/hooks/useMyEmployeeProfile.ts",
  );

  // useHrmsEligibility keeps requireHrmsAccess: true globally for operational HRMS gating
  assert.ok(eligibilitySrc.includes("requireHrmsAccess: true"));
  // useMyProfileEligibility uses the shared useMyEmployeeProfile hook without creating a new API call/endpoint
  assert.ok(eligibilitySrc.includes("useMyProfileEligibility"));
  assert.ok(eligibilitySrc.includes("requireHrmsAccess: false"));
  assert.ok(profileHookSrc.includes("getMyEmployeeProfileQueryKey"));

  // AppSidebar derives showMyProfile from canViewMyProfile without bypassing via `|| isEmployee`
  assert.ok(sidebarSrc.includes("useMyProfileEligibility()"));
  assert.ok(sidebarSrc.includes("const showMyProfile = canViewMyProfile;"));
  assert.equal(
    sidebarSrc.includes("Boolean(employeeProfile) || isEmployee"),
    false,
  );

  // Simulate full AppSidebar decision for separated CRM employee, unlinked HR admin, active employee, and loading state
  const simulate = (opts: {
    isSuperAdmin?: boolean;
    hasHrmsAccess: boolean;
    hasCrmAccess: boolean;
    perms: string[];
    isAuthLoading?: boolean;
    isLoadingProfile?: boolean;
    isProfileError?: boolean;
    profile:
      | {
          employmentStatus:
            | "active"
            | "pending_approval"
            | "resigned"
            | "terminated";
          onboardingStatus?: "in_progress" | "completed";
        }
      | null
      | undefined;
  }) => {
    const profileVis = evaluateMyProfileVisibility({
      isAuthenticated: true,
      isAuthLoading: opts.isAuthLoading,
      isLoading: opts.isLoadingProfile,
      isError: opts.isProfileError,
      profile: opts.profile as never,
    });
    const hrmsElig = evaluateHrmsEligibility(
      opts.hasHrmsAccess ? opts.profile : null,
      opts.hasHrmsAccess,
    );
    const hideOperationalHrms =
      Boolean(opts.hasHrmsAccess && opts.isLoadingProfile) ||
      hrmsElig.isRestricted ||
      (!opts.isSuperAdmin && !opts.hasHrmsAccess);

    const hrDefs = [
      { href: "/hr/employees", perm: ["employees.view"] },
      {
        href: "/hr/attendance",
        perm: ["attendance.view", "attendance.create"],
      },
      {
        href: "/hr/leaves",
        perm: ["leave_requests.view_own", "leave_requests.view"],
      },
      { href: "/hr/holidays", perm: ["holidays.view"] },
      {
        href: "/hr/payroll",
        perm: [
          "salary.components.view",
          "employee.salaries.view",
          "payroll.view",
        ],
      },
    ];
    const crmDefs = [{ href: "/crm/leads", perm: ["leads.view"] }];

    const filterPerms = (perm: string[]) =>
      opts.isSuperAdmin || perm.some((p) => opts.perms.includes(p));

    const visibleCrm = crmDefs
      .filter((i) => filterPerms(i.perm))
      .map((i) => i.href);
    const visibleHr = hrDefs
      .filter((i) => filterPerms(i.perm))
      .filter((i) => !(hideOperationalHrms && isOperationalHrmsRoute(i.href)))
      .map((i) => i.href);

    return {
      showMyProfile: profileVis.canViewMyProfile,
      visibleCrm,
      visibleHr,
    };
  };

  // Resigned & Terminated with CRM retained and stripped HRMS role: My Profile visible, CRM visible, ZERO operational HRMS routes
  for (const status of ["resigned", "terminated"] as const) {
    const res = simulate({
      hasHrmsAccess: false,
      hasCrmAccess: true,
      perms: ["leads.view"],
      profile: { employmentStatus: status, onboardingStatus: "completed" },
    });
    assert.equal(res.showMyProfile, true);
    assert.deepEqual(res.visibleCrm, ["/crm/leads"]);
    assert.deepEqual(res.visibleHr, []);
  }

  // Resigned with mixed role permissions still in JWT: My Profile visible, ALL operational HRMS still hidden
  const mixedResigned = simulate({
    hasHrmsAccess: true,
    hasCrmAccess: true,
    perms: [
      "leads.view",
      "attendance.create",
      "leave_requests.view_own",
      "holidays.view",
      "payroll.view",
    ],
    profile: { employmentStatus: "resigned", onboardingStatus: "completed" },
  });
  assert.equal(mixedResigned.showMyProfile, true);
  assert.deepEqual(mixedResigned.visibleCrm, ["/crm/leads"]);
  assert.deepEqual(mixedResigned.visibleHr, []);

  // HR Admin without employee profile: HR nav intact, no My Profile clutter
  const hrAdmin = simulate({
    hasHrmsAccess: true,
    hasCrmAccess: false,
    perms: ["employees.view", "attendance.view", "payroll.view"],
    profile: null,
  });
  assert.equal(hrAdmin.showMyProfile, false);
  assert.deepEqual(hrAdmin.visibleHr, [
    "/hr/employees",
    "/hr/attendance",
    "/hr/payroll",
  ]);
});

test("12. Profile cards eliminate duplicated org placement fields, wrap address lines cleanly, soften HR notice, and humanize document names with category badges", () => {
  const employmentCardSrc = readSrc(
    "src/features/employee-profile/components/EmploymentInformationCard.tsx",
  );
  const orgCardSrc = readSrc(
    "src/features/employee-profile/components/OrganizationInformationCard.tsx",
  );
  const personalCardSrc = readSrc(
    "src/features/employee-profile/components/PersonalInformationCard.tsx",
  );
  const docsSectionSrc = readSrc(
    "src/features/employee-profile/components/MyDocumentsSection.tsx",
  );

  // 1. Employment Information omits Department, Designation, Branch, Reporting Manager
  assert.ok(employmentCardSrc.includes('label="Employee Code"'));
  assert.ok(employmentCardSrc.includes('label="Work Email"'));
  assert.ok(employmentCardSrc.includes('label="Date of Joining"'));
  assert.ok(employmentCardSrc.includes('label="Employment Type"'));
  assert.ok(employmentCardSrc.includes('label="Employment Status"'));
  assert.equal(employmentCardSrc.includes('label="Department"'), false);
  assert.equal(employmentCardSrc.includes('label="Designation"'), false);
  assert.equal(employmentCardSrc.includes('label="Branch"'), false);
  assert.equal(employmentCardSrc.includes('label="Reporting Manager"'), false);

  // Organization Placement retains those four placement fields exclusively
  assert.ok(orgCardSrc.includes('label="Department"'));
  assert.ok(orgCardSrc.includes('label="Designation"'));
  assert.ok(orgCardSrc.includes('label="Branch / Work Location"'));
  assert.ok(orgCardSrc.includes('label="Reporting Manager"'));

  // 2. Personal Information wraps residential address & keeps HR contact note subtle
  assert.ok(personalCardSrc.includes('label="Residential Address"'));
  assert.ok(
    personalCardSrc.includes("whitespace-pre-line break-words leading-relaxed"),
  );
  assert.equal(personalCardSrc.includes("bg-muted/50"), false);
  assert.ok(personalCardSrc.includes("border-t border-border/50 pt-3"));

  // 3. My Documents displays human-readable names, semantic category badges, and keeps originalFileName for downloads
  assert.equal(
    formatDocumentDisplayName(
      "1732100000123-employment_contract_2026.pdf",
      "CONTRACT",
    ),
    "Employment Contract 2026",
  );
  assert.equal(
    formatDocumentDisplayName("aadhaar_id_front.jpg", "ID_PROOF"),
    "Aadhaar ID Front",
  );
  assert.equal(
    formatDocumentDisplayName(
      "550e8400-e29b-41d4-a716-446655440000_pan_card.pdf",
      "TAX_DOCUMENT",
    ),
    "PAN Card",
  );
  assert.equal(formatDocumentDisplayName("scan.pdf", "ID_PROOF"), "ID Proof");
  assert.equal(formatDocumentCategoryLabel("tax_document"), "Tax Document");
  assert.equal(getDocumentCategoryBadgeVariant("CONTRACT"), "info");
  assert.equal(getDocumentCategoryBadgeVariant("ID_PROOF"), "purple");
  assert.equal(getDocumentCategoryBadgeVariant("TAX_DOCUMENT"), "warning");
  assert.equal(getDocumentCategoryBadgeVariant("CERTIFICATE"), "success");

  assert.ok(docsSectionSrc.includes("formatDocumentDisplayName("));
  assert.ok(docsSectionSrc.includes("getDocumentCategoryBadgeVariant("));
  assert.ok(
    docsSectionSrc.includes(
      "Download ${displayName} (${doc.originalFileName})",
    ),
  );
  assert.ok(
    docsSectionSrc.includes("title={`Download ${doc.originalFileName}`}"),
  );
});
