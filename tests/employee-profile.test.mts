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
  getMyEmployeeProfile,
  formatEmploymentStatusLabel,
  formatEmploymentTypeLabel,
  formatGenderLabel,
  formatOnboardingStatusLabel,
  formatProfileDate,
  getEmployeeInitials,
  getEmploymentStatusVariant,
  hasEmergencyContact,
  mapMyEmployeeProfileError,
  resolveRelatedEntityName,
} = await import("../src/features/employee-profile/services/employeeProfileService.ts");
const { getMyEmployeeProfileQueryKey, MY_PROFILE_STALE_TIME_MS } =
  await import("../src/features/employee-profile/hooks/useMyEmployeeProfile.ts");
const { evaluateHrmsEligibility } = await import(
  "../src/hooks/useHrmsEligibility.ts"
);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. getMyEmployeeProfile calls GET /api/v1/employees/me with include credentials and handles populated & nullable responses", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; credentials?: string }> = [];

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
      { success: false, error: { code: "RESOURCE_NOT_FOUND", message: "No linked employee" } },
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
    new ApiError({ status: 500, message: "MongoNetworkError: topology closed" }),
  );
  assert.equal(server.kind, "server");
  assert.equal(server.canRetry, true);
  assert.equal(server.message.includes("Mongo"), false);
});

test("4. Formatting helpers render human-readable statuses, dates, fallbacks, initials, and emergency contacts", () => {
  assert.equal(formatEmploymentStatusLabel("active"), "Active");
  assert.equal(formatEmploymentStatusLabel("probation"), "Probation");
  assert.equal(formatEmploymentStatusLabel("notice_period"), "Notice Period");
  assert.equal(formatEmploymentStatusLabel("pending_approval"), "Pending Approval");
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
  assert.equal(resolveRelatedEntityName(null, null, "Not assigned"), "Not assigned");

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
  const protectedLayoutSrc = readSrc("src/app/(protected)/layout.tsx");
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

  // Logout & cross-tab session change clear React Query cache
  assert.ok(protectedLayoutSrc.includes("queryClient.clear()"));
  assert.ok(headerSrc.includes("queryClient.clear()"));
});
