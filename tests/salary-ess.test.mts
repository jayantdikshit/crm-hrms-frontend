import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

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
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        !path.extname(specifier) &&
        context.parentURL
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const candidates = [
          path.resolve(parentDir, `${specifier}.ts`),
          path.resolve(parentDir, `${specifier}.tsx`),
          path.resolve(parentDir, specifier, "index.ts"),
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

const { getMySalaryAssignment, mySalaryKeys } = await import(
  "../src/features/hr/salary/salaryService.ts"
);
const { ApiError } = await import("../src/lib/error/apiError.ts");

test("1. getMySalaryAssignment queries GET /employees/me/salary-assignment with optional asOfDate and handles unassigned null", async () => {
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];

  const sampleSalary = {
    id: "65f1a2b3c4d5e6f7a8b9c100",
    employeeId: "65f1a2b3c4d5e6f7a8b9c001",
    salaryStructureId: "65f1a2b3c4d5e6f7a8b9c050",
    effectiveFrom: "2026-04-01",
    effectiveTo: null,
    salaryBasis: "CTC",
    salaryFrequency: "MONTHLY",
    salaryAmount: 80000,
    salaryStructureVersion: 2,
    status: "ACTIVE",
    salarySnapshot: {
      salaryBasis: "CTC",
      salaryFrequency: "MONTHLY",
      inputSalaryAmount: 80000,
      grossSalaryMonthly: 74000,
      grossSalaryAnnual: 888000,
      totalEmployerContributionsMonthly: 6000,
      totalEmployerContributionsAnnual: 72000,
      totalCtcMonthly: 80000,
      totalCtcAnnual: 960000,
      totalEmployeeDeductionsMonthly: 3800,
      totalEmployeeDeductionsAnnual: 45600,
      estimatedNetSalaryMonthly: 70200,
      estimatedNetSalaryAnnual: 842400,
      earnings: [],
      employeeDeductions: [],
      employerContributions: [],
    },
  };

  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      urls.push(url);

      if (url.includes("asOfDate=2025-01-01")) {
        return new Response(JSON.stringify({ success: true, data: null }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({ success: true, data: sampleSalary }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const ac = new AbortController();
    const current = await getMySalaryAssignment(undefined, {
      signal: ac.signal,
    });
    assert.equal(current?.salaryAmount, 80000);
    assert.ok(urls[0].endsWith("/employees/me/salary-assignment"));

    const historical = await getMySalaryAssignment("2025-01-01");
    assert.equal(historical, null);
    assert.ok(
      urls[1].includes("/employees/me/salary-assignment?asOfDate=2025-01-01"),
    );

    // 404/403 error propagation
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          message: "No linked employee profile found for user",
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    await assert.rejects(
      () => getMySalaryAssignment(),
      (err: unknown) => err instanceof ApiError && err.status === 404,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. My Salary isolates user keys, avoids payroll recalculation, and hides internal HR/sensitive fields", () => {
  const keyA = mySalaryKeys.current("user-a", "2026-07-01");
  const keyB = mySalaryKeys.current("user-b", "2026-07-01");
  assert.notDeepEqual(keyA, keyB);

  const sectionSrc = readSrc(
    "src/features/hr/salary/components/MySalarySection.tsx",
  );
  assert.ok(sectionSrc.includes("getMySalaryAssignment"));
  assert.equal(sectionSrc.includes("getCurrentEmployeeSalary"), false);
  assert.equal(sectionSrc.includes("assignEmployeeSalary"), false);
  assert.equal(sectionSrc.includes("calculateSalaryPreview"), false);
  assert.equal(sectionSrc.includes("bankDetails"), false);
  assert.equal(sectionSrc.includes("createdBy"), false);
  assert.equal(sectionSrc.includes("updatedBy"), false);
  assert.ok(sectionSrc.includes("Annual CTC"));
  assert.equal(sectionSrc.includes("Annual CTC (Monthly / Annual)"), false);
  assert.ok(sectionSrc.includes("Monthly CTC:"));

  const pageSrc = readSrc("src/app/(protected)/salary/page.tsx");
  assert.ok(pageSrc.includes('restrictionReason === "PENDING_APPROVAL"'));
  assert.ok(pageSrc.includes('restrictionReason === "OFFBOARDED"'));

  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  assert.ok(sidebarSrc.includes('href="/salary"'));
});
