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

const {
  essPayrollKeys,
  getMyPayrollHistory,
  getMyPayrollPeriodDetails,
} = await import("../src/features/hr/payroll/essPayrollService.ts");
const { ApiError } = await import("../src/lib/error/apiError.ts");

const EMP_ID = "65f1a2b3c4d5e6f7a8b9c001";
const OTHER_EMP_ID = "65f1a2b3c4d5e6f7a8b9c999";
const PERIOD_ID = "65f1a2b3c4d5e6f7a8b9c201";

test("1. getMyPayrollHistory & getMyPayrollPeriodDetails handle finalized periods, empty history, and 403 cross-employee denial", async () => {
  const originalFetch = globalThis.fetch;

  const sampleRow = {
    periodId: PERIOD_ID,
    periodCode: "PR-2026-04",
    periodName: "April 2026 Payroll",
    startDate: "2026-04-01",
    endDate: "2026-04-30",
    paymentDate: "2026-05-01",
    month: 4,
    year: 2026,
    grossEarnings: "50000.00",
    totalDeductions: "2500.00",
    employerContributions: "1800.00",
    employerCost: "51800.00",
    netSalary: "47500.00",
    currency: "INR",
    payrollRecordId: "65f1a2b3c4d5e6f7a8b9c401",
    payrollCalculationVersion: 1,
    payslipAvailable: true,
  };

  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes(`/${OTHER_EMP_ID}`)) {
        return new Response(
          JSON.stringify({
            success: false,
            message:
              "You are not authorized to access this employee payroll history.",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith(`/payroll/history/employees/${EMP_ID}/${PERIOD_ID}`)) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              ...sampleRow,
              finalizedAt: "2026-05-01T09:00:00.000Z",
              employeeId: EMP_ID,
              lopSummary: {
                calendarDays: 30,
                payableDays: 30,
                presentDays: 22,
                halfDays: 0,
                paidLeaveDays: 2,
                unpaidLeaveDays: 0,
                unpaidLeaveLopDays: 0,
                attendanceAbsenceDays: 0,
                attendanceAbsenceLopDays: 0,
                halfDayDeductions: 0,
                totalLopDays: 0,
              },
              calculationSnapshot: {
                payrollPeriodId: PERIOD_ID,
                periodCode: "PR-2026-04",
                periodName: "April 2026 Payroll",
                startDate: "2026-04-01",
                endDate: "2026-04-30",
                month: 4,
                year: 2026,
                salaryStructureCode: "STD-1",
                salaryStructureName: "Standard",
                salaryBasis: "CTC",
                currency: "INR",
                calendarDays: 30,
                payableDays: 30,
                prorationApplied: false,
                prorationFactor: 1,
                earnings: [],
                deductions: [],
                employerContributions: [],
                grossEarnings: "50000.00",
                totalDeductions: "2500.00",
                employerContributionsTotal: "1800.00",
                netSalary: "47500.00",
                netPayClamped: false,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("year=2020")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [],
            meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          data: [sampleRow],
          meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const ac = new AbortController();
    const list = await getMyPayrollHistory(
      EMP_ID,
      { page: 1, limit: 20, year: 2026, month: 4 },
      { signal: ac.signal },
    );
    assert.equal(list.data.length, 1);
    assert.equal(list.meta.total, 1);
    assert.equal(list.data[0].payslipAvailable, true);

    const empty = await getMyPayrollHistory(EMP_ID, { year: 2020 });
    assert.equal(empty.data.length, 0);
    assert.equal(empty.meta.total, 0);

    const details = await getMyPayrollPeriodDetails(EMP_ID, PERIOD_ID, {
      signal: ac.signal,
    });
    assert.equal(details.lopSummary.payableDays, 30);
    assert.equal(details.netSalary, "47500.00");

    await assert.rejects(
      () => getMyPayrollHistory(OTHER_EMP_ID),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );
    await assert.rejects(
      () => getMyPayrollPeriodDetails(OTHER_EMP_ID, PERIOD_ID),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. Payroll history keys isolate by user, share payslip list without duplicate fetches, and exclude HR org/diagnostic data", () => {
  const keyA = essPayrollKeys.historyList("user-a", EMP_ID, { page: 1 });
  const keyB = essPayrollKeys.historyList("user-b", EMP_ID, { page: 1 });
  assert.notDeepEqual(keyA, keyB);

  const detailSrc = readSrc(
    "src/features/hr/payroll/components/PayrollHistoryDetailModal.tsx",
  );
  assert.ok(detailSrc.includes("getMyPayrollPeriodDetails"));
  assert.ok(detailSrc.includes("downloadMyPayslipPdf"));
  assert.equal(detailSrc.includes("inputFingerprint"), false);
  assert.equal(detailSrc.includes("attendanceLeaveWarnings"), false);
  assert.equal(detailSrc.includes("payrollSettingsId"), false);

  const pageSrc = readSrc("src/app/(protected)/payslips/page.tsx");
  assert.ok(pageSrc.includes("<PayrollHistoryDetailModal"));
  assert.ok(pageSrc.includes("<PayslipDetailModal"));
  assert.equal(pageSrc.includes("/payroll/history?"), false);
});
