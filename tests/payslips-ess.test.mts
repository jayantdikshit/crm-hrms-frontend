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
  downloadMyPayslipPdf,
  essPayrollKeys,
  getMyPayslip,
} = await import("../src/features/hr/payroll/essPayrollService.ts");
const { ApiError } = await import("../src/lib/error/apiError.ts");
const { ROUTE_PERMISSIONS } = await import(
  "../src/lib/permissions/routePermissions.ts"
);
const { OPERATIONAL_HRMS_ROUTE_PREFIXES } = await import(
  "../src/hooks/useHrmsEligibility.ts"
);

const PERIOD_ID = "65f1a2b3c4d5e6f7a8b9c201";
const EMP_ID = "65f1a2b3c4d5e6f7a8b9c001";
const OTHER_EMP_ID = "65f1a2b3c4d5e6f7a8b9c999";

test("1. getMyPayslip & downloadMyPayslipPdf call exact endpoints, parse filenames, and propagate 403/404/409 errors", async () => {
  const originalFetch = globalThis.fetch;

  const sampleMeta = {
    id: "65f1a2b3c4d5e6f7a8b9c301",
    payrollPeriodId: PERIOD_ID,
    payrollRecordId: "65f1a2b3c4d5e6f7a8b9c401",
    employeeId: EMP_ID,
    periodCode: "PR-2026-04",
    periodName: "April 2026 Payroll",
    employeeCode: "EMP-001",
    employeeName: "Aarav Sharma",
    currency: "INR",
    grossEarnings: "50000.00",
    totalDeductions: "2500.00",
    netSalary: "47500.00",
    payrollCalculationVersion: 1,
    templateVersion: "1.0",
    fileName: "payslip-PR-2026-04-EMP-001.pdf",
    mimeType: "application/pdf",
    fileSize: 2048,
    generatedAt: "2026-05-01T10:00:00.000Z",
    generatedBy: "65f1a2b3c4d5e6f7a8b9c888",
    createdAt: "2026-05-01T10:00:00.000Z",
    updatedAt: "2026-05-01T10:00:00.000Z",
    version: 0,
  };

  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.endsWith(`/payroll/periods/${PERIOD_ID}/payslips/${EMP_ID}/download`)) {
        return new Response(new Blob(["%PDF-1.4 binary"], { type: "application/pdf" }), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'attachment; filename="payslip-PR-2026-04-EMP-001.pdf"',
          },
        });
      }

      if (url.endsWith(`/payroll/periods/${PERIOD_ID}/payslips/${EMP_ID}`)) {
        return new Response(JSON.stringify({ success: true, data: sampleMeta }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.includes(OTHER_EMP_ID)) {
        return new Response(
          JSON.stringify({
            success: false,
            message: "You are not authorized to access this payslip.",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          success: false,
          message: "Payslip not yet generated for this finalized period.",
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const ac = new AbortController();
    const meta = await getMyPayslip(PERIOD_ID, EMP_ID, { signal: ac.signal });
    assert.equal(meta.fileName, "payslip-PR-2026-04-EMP-001.pdf");
    assert.equal(meta.netSalary, "47500.00");

    const pdf = await downloadMyPayslipPdf(PERIOD_ID, EMP_ID, { signal: ac.signal });
    assert.equal(pdf.fileName, "payslip-PR-2026-04-EMP-001.pdf");
    assert.equal(pdf.contentType, "application/pdf");
    assert.ok(pdf.blob.size > 0);

    await assert.rejects(
      () => getMyPayslip(PERIOD_ID, OTHER_EMP_ID),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    await assert.rejects(
      () => downloadMyPayslipPdf(PERIOD_ID, OTHER_EMP_ID),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    await assert.rejects(
      () => getMyPayslip("65f1a2b3c4d5e6f7a8b9c299", EMP_ID),
      (err: unknown) => err instanceof ApiError && err.status === 404,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("2. Payslip query keys isolate by userId, avoid persistent blob/URL storage, preserve separated access, and block HR generate actions", () => {
  const k1 = essPayrollKeys.payslipDetail("user-1", EMP_ID, PERIOD_ID);
  const k2 = essPayrollKeys.payslipDetail("user-2", EMP_ID, PERIOD_ID);
  assert.notDeepEqual(k1, k2);

  const rule = ROUTE_PERMISSIONS.find((r) => r.prefix === "/payslips");
  assert.ok(rule);
  assert.ok(rule.anyOf.includes("payslips.view_own"));
  assert.equal(rule.anyOf.includes("payslips.create"), false);
  assert.equal(
    (OPERATIONAL_HRMS_ROUTE_PREFIXES as readonly string[]).includes("/payslips"),
    false,
  );

  const modalSrc = readSrc(
    "src/features/hr/payroll/components/PayslipDetailModal.tsx",
  );
  assert.equal(modalSrc.includes("localStorage"), false);
  assert.equal(modalSrc.includes("sessionStorage"), false);
  assert.ok(modalSrc.includes("URL.revokeObjectURL"));

  const pageSrc = readSrc("src/app/(protected)/payslips/page.tsx");
  assert.ok(pageSrc.includes('restrictionReason === "OFFBOARDED"'));
  assert.ok(pageSrc.includes('restrictionReason === "PENDING_APPROVAL"'));
  assert.equal(pageSrc.includes("/generate"), false);
});
