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

const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");
const {
  PayrollSettingsFormSchema,
  buildUpdatePayrollSettingsPayload,
  CalculationRulesFormSchema,
  buildUpdateCalculationRulesPayload,
  CalculatePayrollPreviewSchema,
  CalculateEmployeePayrollSchema,
  CalculatePayrollConfigPreviewSchema,
  normalizePeriodPayslipsQueryParams,
  normalizeAttendanceSummaryQueryParams,
  normalizePayrollReportsQueryParams,
  normalizePayrollHistoryQueryParams,
} = await import("../src/schemas/payrollPeriod.schema.ts");

const {
  getPayrollSettings,
  updatePayrollSettings,
  getPayrollCalculationRules,
  updatePayrollCalculationRules,
  calculatePayrollConfigPreview,
  getPeriodAttendanceSummary,
  previewEmployeePayroll,
  calculateEmployeePayroll,
  listPeriodPayslips,
  listAllPeriodPayslips,
  getHrEmployeePayslip,
  generateEmployeePayslip,
  downloadHrPayslipPdf,
  getMonthlySummaryReport,
  exportMonthlySummaryCsv,
  getDepartmentWiseReport,
  getBranchWiseReport,
  getEmployeeWiseReport,
  exportEmployeeWiseCsv,
  getComponentReport,
  listPayrollHistory,
  getPayrollHistoryDetail,
} = await import("../src/features/hr/payroll/payrollPeriodService.ts");

const SAMPLE_PERIOD_ID = "66aa00000000000000000011";
const SAMPLE_EMPLOYEE_ID = "66aa00000000000000000022";
const SAMPLE_BRANCH_ID = "66aa00000000000000000033";
const SAMPLE_DEPT_ID = "66aa00000000000000000044";

test("RBAC permission constants include settings and reports permissions", () => {
  assert.equal(PERMISSIONS.PAYROLL_SETTINGS_VIEW, "payroll.settings.view");
  assert.equal(PERMISSIONS.PAYROLL_SETTINGS_EDIT, "payroll.settings.edit");
  assert.equal(PERMISSIONS.PAYROLL_REPORTS_VIEW, "payroll.reports.view");
  assert.equal(PERMISSIONS.PAYROLL_REPORTS_EXPORT, "payroll.reports.export");
  assert.equal(
    PERMISSIONS.PAYROLL_CALCULATIONS_VIEW,
    "payroll.calculations.view",
  );
  assert.equal(
    PERMISSIONS.PAYROLL_CALCULATIONS_CREATE,
    "payroll.calculations.create",
  );
  assert.equal(PERMISSIONS.PAYROLL_HISTORY_VIEW, "payroll.history.view");
  assert.equal(PERMISSIONS.PAYSLIPS_VIEW, "payslips.view");
  assert.equal(PERMISSIONS.PAYSLIPS_CREATE, "payslips.create");
  assert.equal(PERMISSIONS.PAYSLIPS_EXPORT, "payslips.export");
  assert.equal(
    PERMISSIONS.SALARY_COMPONENTS_DELETE,
    "salary.components.delete",
  );
});

test("Payroll Settings schema validates FIXED_WORKING_DAYS rule and builds backend payload", () => {
  const invalidMissingFixed = PayrollSettingsFormSchema.safeParse({
    currency: "INR",
    payrollFrequency: "MONTHLY",
    cutoffDay: 25,
    paymentDay: 1,
    financialYearStartMonth: 4,
    workingDaysPolicy: "FIXED_WORKING_DAYS",
    fixedWorkingDaysPerMonth: null,
    isPayrollProcessingEnabled: true,
  });
  assert.equal(invalidMissingFixed.success, false);

  const invalidExtraneousFixed = PayrollSettingsFormSchema.safeParse({
    currency: "INR",
    payrollFrequency: "MONTHLY",
    cutoffDay: 25,
    paymentDay: 1,
    financialYearStartMonth: 4,
    workingDaysPolicy: "CALENDAR_DAYS",
    fixedWorkingDaysPerMonth: 26,
    isPayrollProcessingEnabled: true,
  });
  assert.equal(invalidExtraneousFixed.success, false);

  const calendarPayload = buildUpdatePayrollSettingsPayload({
    currency: "INR",
    payrollFrequency: "MONTHLY",
    cutoffDay: 25,
    paymentDay: 1,
    financialYearStartMonth: 4,
    workingDaysPolicy: "CALENDAR_DAYS",
    fixedWorkingDaysPerMonth: null,
    isPayrollProcessingEnabled: true,
  });
  assert.equal(calendarPayload.fixedWorkingDaysPerMonth, null);

  const fixedPayload = buildUpdatePayrollSettingsPayload({
    currency: "USD",
    payrollFrequency: "MONTHLY",
    cutoffDay: 20,
    paymentDay: 5,
    financialYearStartMonth: 1,
    workingDaysPolicy: "FIXED_WORKING_DAYS",
    fixedWorkingDaysPerMonth: 22,
    isPayrollProcessingEnabled: false,
  });
  assert.equal(fixedPayload.fixedWorkingDaysPerMonth, 22);
  assert.equal(fixedPayload.isPayrollProcessingEnabled, false);

  const unsupportedFrequency = PayrollSettingsFormSchema.safeParse({
    currency: "INR",
    payrollFrequency: "BIWEEKLY",
    cutoffDay: 25,
    paymentDay: 1,
    financialYearStartMonth: 4,
    workingDaysPolicy: "CALENDAR_DAYS",
    fixedWorkingDaysPerMonth: null,
    isPayrollProcessingEnabled: true,
  });
  assert.equal(unsupportedFrequency.success, false);
});

test("Calculation Rules schema normalizes execution order and blocks duplicate codes", () => {
  const duplicateOrder = CalculationRulesFormSchema.safeParse({
    roundingMode: "HALF_UP",
    roundingPrecision: 2,
    prorationPolicy: "CALENDAR_DAYS",
    prorateFixedComponents: true,
    prorateDeductions: true,
    prorateEmployerContributions: false,
    negativeNetPayPolicy: "REJECT",
    pfEnabled: true,
    esiEnabled: false,
    ptEnabled: true,
    tdsEnabled: true,
    componentExecutionOrderText: "BASIC, HRA, basic",
  });
  assert.equal(duplicateOrder.success, false);

  const invalidCode = CalculationRulesFormSchema.safeParse({
    roundingMode: "HALF_UP",
    roundingPrecision: 2,
    prorationPolicy: "CALENDAR_DAYS",
    prorateFixedComponents: true,
    prorateDeductions: true,
    prorateEmployerContributions: false,
    negativeNetPayPolicy: "REJECT",
    pfEnabled: false,
    esiEnabled: false,
    ptEnabled: false,
    tdsEnabled: false,
    componentExecutionOrderText: "BASIC, BAD CODE!",
  });
  assert.equal(invalidCode.success, false);

  const payload = buildUpdateCalculationRulesPayload({
    roundingMode: "HALF_EVEN",
    roundingPrecision: 0,
    prorationPolicy: "WORKING_DAYS",
    prorateFixedComponents: true,
    prorateDeductions: false,
    prorateEmployerContributions: true,
    negativeNetPayPolicy: "CLAMP_TO_ZERO",
    pfEnabled: true,
    esiEnabled: true,
    ptEnabled: false,
    tdsEnabled: true,
    componentExecutionOrderText: "basic, hra, special_allowance",
  });

  assert.deepEqual(payload.componentExecutionOrder, [
    "BASIC",
    "HRA",
    "SPECIAL_ALLOWANCE",
  ]);
  assert.deepEqual(payload.statutoryConfig, {
    pfEnabled: true,
    esiEnabled: true,
    ptEnabled: false,
    tdsEnabled: true,
  });
});

test("Query param normalizers sanitize ObjectIds, componentType, pagination, and search", () => {
  assert.deepEqual(
    normalizePeriodPayslipsQueryParams({
      page: -3,
      limit: 500,
      search: "  EMP-102 ",
    }),
    {
      page: 1,
      limit: 100,
      search: "EMP-102",
    },
  );

  assert.deepEqual(
    normalizeAttendanceSummaryQueryParams({
      branchId: "not-an-id",
      departmentId: SAMPLE_DEPT_ID,
      employeeId: SAMPLE_EMPLOYEE_ID,
      anomaliesOnly: true,
    }),
    {
      departmentId: SAMPLE_DEPT_ID,
      employeeId: SAMPLE_EMPLOYEE_ID,
      anomaliesOnly: true,
    },
  );

  assert.deepEqual(
    normalizePayrollReportsQueryParams({
      year: 2026,
      month: 13,
      branchId: SAMPLE_BRANCH_ID,
      departmentId: "bad-dept",
      componentType: "EARNING",
      search: "basic",
      page: 2,
      limit: 25,
    }),
    {
      page: 2,
      limit: 25,
      year: 2026,
      branchId: SAMPLE_BRANCH_ID,
      search: "basic",
      componentType: "EARNING",
    },
  );

  assert.deepEqual(
    normalizePayrollHistoryQueryParams({
      year: 2026,
      month: 7,
      status: "FINALIZED",
      search: "July",
    }),
    {
      page: 1,
      limit: 20,
      year: 2026,
      month: 7,
      status: "FINALIZED",
      search: "July",
    },
  );
});

test("Employee preview and calculation schemas enforce ObjectIds and strict shape", () => {
  const validPreview = CalculatePayrollPreviewSchema.safeParse({
    payrollPeriodId: SAMPLE_PERIOD_ID,
    employeeId: SAMPLE_EMPLOYEE_ID,
  });
  assert.equal(validPreview.success, true);

  const invalidPreview = CalculatePayrollPreviewSchema.safeParse({
    payrollPeriodId: "invalid",
    employeeId: SAMPLE_EMPLOYEE_ID,
  });
  assert.equal(invalidPreview.success, false);

  const validCalc = CalculateEmployeePayrollSchema.safeParse({
    payrollPeriodId: SAMPLE_PERIOD_ID,
    employeeId: SAMPLE_EMPLOYEE_ID,
    recalculate: true,
  });
  assert.equal(validCalc.success, true);
});

test("Service calls hit exact backend Payroll Configuration, Attendance, Preview, Payslips, and Reports endpoints", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{
    url: string;
    method: string;
    body?: string;
    hasSignal: boolean;
  }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({
      url,
      method,
      body: typeof init?.body === "string" ? init.body : undefined,
      hasSignal: Boolean(init?.signal),
    });

    if (url.includes("/download")) {
      return new Response(
        new Blob(["%PDF-1.4\n"], { type: "application/pdf" }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'attachment; filename="payslip-jul.pdf"',
          },
        },
      );
    }

    if (url.includes("/export")) {
      return new Response(new Blob(["period,netPay\n"], { type: "text/csv" }), {
        status: 200,
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="report.csv"',
        },
      });
    }

    const isArrayData =
      url.includes("/payslips?") ||
      url.includes("/department-wise") ||
      url.includes("/branch-wise") ||
      url.includes("/employee-wise") ||
      url.includes("/components") ||
      url.includes("/history?");

    return new Response(
      JSON.stringify({
        success: true,
        data: isArrayData ? [] : { id: SAMPLE_PERIOD_ID },
        meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const controller = new AbortController();
    await getPayrollSettings();
    await updatePayrollSettings({
      currency: "INR",
      payrollFrequency: "MONTHLY",
      cutoffDay: 25,
      paymentDay: 1,
      financialYearStartMonth: 4,
      workingDaysPolicy: "CALENDAR_DAYS",
      fixedWorkingDaysPerMonth: null,
      isPayrollProcessingEnabled: true,
    });
    await getPayrollCalculationRules();
    await updatePayrollCalculationRules({
      roundingMode: "HALF_UP",
      roundingPrecision: 2,
      prorationPolicy: "CALENDAR_DAYS",
      prorateFixedComponents: true,
      prorateDeductions: true,
      prorateEmployerContributions: false,
      negativeNetPayPolicy: "REJECT",
      statutoryConfig: {
        pfEnabled: true,
        esiEnabled: false,
        ptEnabled: true,
        tdsEnabled: true,
      },
      componentExecutionOrder: ["BASIC", "HRA"],
    });
    await getPeriodAttendanceSummary(SAMPLE_PERIOD_ID, {
      branchId: SAMPLE_BRANCH_ID,
      anomaliesOnly: true,
    });
    await previewEmployeePayroll(
      { payrollPeriodId: SAMPLE_PERIOD_ID, employeeId: SAMPLE_EMPLOYEE_ID },
      { signal: controller.signal },
    );
    await calculateEmployeePayroll({
      payrollPeriodId: SAMPLE_PERIOD_ID,
      employeeId: SAMPLE_EMPLOYEE_ID,
      recalculate: true,
    });
    await listPeriodPayslips(SAMPLE_PERIOD_ID, {
      page: 1,
      limit: 20,
      search: "EMP",
    });
    await generateEmployeePayslip(SAMPLE_PERIOD_ID, SAMPLE_EMPLOYEE_ID);
    const pdf = await downloadHrPayslipPdf(
      SAMPLE_PERIOD_ID,
      SAMPLE_EMPLOYEE_ID,
    );
    assert.equal(pdf.fileName, "payslip-jul.pdf");

    await getMonthlySummaryReport({ year: 2026, month: 7 });
    const monthlyCsv = await exportMonthlySummaryCsv({ year: 2026 });
    assert.equal(monthlyCsv.fileName, "report.csv");
    await getDepartmentWiseReport({ year: 2026 });
    await getBranchWiseReport({ year: 2026 });
    await getEmployeeWiseReport({ year: 2026, page: 1, limit: 20 });
    const empCsv = await exportEmployeeWiseCsv({ year: 2026 });
    assert.equal(empCsv.fileName, "report.csv");
    await getComponentReport({ year: 2026, componentType: "EARNING" });
    await listPayrollHistory({ page: 1, limit: 20, status: "FINALIZED" });

    assert.ok(calls[0].url.endsWith("/api/v1/payroll/configuration/settings"));
    assert.equal(calls[1].method, "PUT");
    assert.ok(
      calls[2].url.endsWith("/api/v1/payroll/configuration/calculation-rules"),
    );
    assert.equal(calls[3].method, "PUT");
    assert.ok(
      calls[4].url.includes(
        `/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/attendance-summary?`,
      ),
    );
    assert.equal(calls[5].method, "POST");
    assert.equal(calls[5].hasSignal, true);
    assert.ok(calls[5].url.endsWith("/api/v1/payroll/calculations/preview"));
    assert.equal(calls[6].method, "POST");
    assert.ok(calls[6].url.endsWith("/api/v1/payroll/calculations/employee"));
    assert.equal(JSON.parse(calls[6].body || "{}").recalculate, true);
    assert.ok(
      calls[7].url.includes(
        `/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/payslips?`,
      ),
    );
    assert.equal(calls[8].method, "POST");
    assert.ok(
      calls[8].url.endsWith(
        `/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/payslips/${SAMPLE_EMPLOYEE_ID}/generate`,
      ),
    );
    assert.ok(
      calls[9].url.endsWith(
        `/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/payslips/${SAMPLE_EMPLOYEE_ID}/download`,
      ),
    );
    assert.ok(
      calls[10].url.includes("/api/v1/payroll/reports/monthly-summary?"),
    );
    assert.ok(
      calls[11].url.includes("/api/v1/payroll/reports/monthly-summary/export?"),
    );
    assert.ok(
      calls[12].url.includes("/api/v1/payroll/reports/department-wise?"),
    );
    assert.ok(calls[13].url.includes("/api/v1/payroll/reports/branch-wise?"));
    assert.ok(calls[14].url.includes("/api/v1/payroll/reports/employee-wise?"));
    assert.ok(
      calls[15].url.includes("/api/v1/payroll/reports/employee-wise/export?"),
    );
    assert.ok(calls[16].url.includes("/api/v1/payroll/reports/components?"));
    assert.ok(calls[17].url.includes("/api/v1/payroll/history?"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("downloadHrPayslipPdf rejects empty blobs rather than saving corrupted files", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(new Blob([], { type: "application/pdf" }), {
      status: 200,
      headers: { "Content-Type": "application/pdf" },
    })) as typeof fetch;

  try {
    await assert.rejects(
      () => downloadHrPayslipPdf(SAMPLE_PERIOD_ID, SAMPLE_EMPLOYEE_ID),
      /empty/i,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("UI components enforce permissions, lifecycle guards, metadata disclaimers, and navigation links", () => {
  const payrollPageSrc = readSrc("src/app/(protected)/hr/payroll/page.tsx");
  const settingsTabSrc = readSrc(
    "src/features/hr/payroll/components/PayrollSettingsTab.tsx",
  );
  const reportsTabSrc = readSrc(
    "src/features/hr/payroll/components/PayrollReportsTab.tsx",
  );
  const payslipsModalSrc = readSrc(
    "src/features/hr/payroll/components/PeriodPayslipsModal.tsx",
  );
  const attendanceModalSrc = readSrc(
    "src/features/hr/payroll/components/AttendanceReadinessModal.tsx",
  );
  const previewModalSrc = readSrc(
    "src/features/hr/payroll/components/EmployeePayrollPreviewModal.tsx",
  );
  const periodDetailSrc = readSrc(
    "src/features/hr/payroll/components/PayrollPeriodDetailModal.tsx",
  );

  // /hr/payroll page exposes reports & settings tabs gated by permissions
  assert.ok(payrollPageSrc.includes("PERMISSIONS.PAYROLL_REPORTS_VIEW"));
  assert.ok(payrollPageSrc.includes("PERMISSIONS.PAYROLL_HISTORY_VIEW"));
  assert.ok(payrollPageSrc.includes("PERMISSIONS.PAYROLL_SETTINGS_VIEW"));
  assert.ok(payrollPageSrc.includes("PayrollReportsTab"));
  assert.ok(payrollPageSrc.includes("PayrollSettingsTab"));

  // Settings tab clearly documents statutory toggles as metadata and uses confirmation modal
  assert.ok(
    settingsTabSrc.includes("statutory applicability configuration metadata"),
  );
  assert.ok(
    settingsTabSrc.includes("rather than an automatic statutory slab engine"),
  );
  assert.ok(settingsTabSrc.includes("canEditSettings"));
  assert.ok(settingsTabSrc.includes("Confirm Payroll Settings Update"));

  // Reports tab gates exports with canExportReports and includes all report views + history
  assert.ok(reportsTabSrc.includes("canViewReports"));
  assert.ok(reportsTabSrc.includes("canExportReports"));
  assert.ok(reportsTabSrc.includes("canViewHistory"));
  assert.ok(
    reportsTabSrc.includes(
      'view === "monthly" ? "Monthly Summary" : "Employee Register"',
    ),
  );

  // Payslips modal enforces FINALIZED period guard, bounded batching, and no bulk ZIP
  assert.ok(payslipsModalSrc.includes('period?.status === "FINALIZED"'));
  assert.ok(
    payslipsModalSrc.includes(
      "Bulk ZIP download is not supported by the backend",
    ),
  );
  assert.ok(payslipsModalSrc.includes("Math.min(3, targets.length)"));

  // Attendance readiness modal links to /hr/attendance and /hr/leaves without mutating attendance
  assert.ok(attendanceModalSrc.includes('href="/hr/attendance"'));
  assert.ok(attendanceModalSrc.includes('href="/hr/leaves"'));
  assert.ok(attendanceModalSrc.includes("anomaliesOnly"));
  assert.equal(attendanceModalSrc.includes('method: "POST"'), false);
  assert.equal(attendanceModalSrc.includes('method: "PATCH"'), false);

  // Employee preview modal cancels prior in-flight previews and guards calculation behind DRAFT/PROCESSING
  assert.ok(previewModalSrc.includes("new AbortController()"));
  assert.ok(
    previewModalSrc.includes(
      'period?.status === "DRAFT" || period?.status === "PROCESSING"',
    ),
  );
  assert.ok(previewModalSrc.includes("recalculate,"));

  // Period detail modal wires all sub-modals, dept/branch review filters, and 408 handling
  assert.ok(periodDetailSrc.includes("AttendanceReadinessModal"));
  assert.ok(periodDetailSrc.includes("EmployeePayrollPreviewModal"));
  assert.ok(periodDetailSrc.includes("PeriodPayslipsModal"));
  assert.ok(periodDetailSrc.includes("recordDepartmentId"));
  assert.ok(periodDetailSrc.includes("recordBranchId"));
  assert.ok(periodDetailSrc.includes("status === 408"));
});

test("Completed backend APIs: config calculate-preview, payslip detail, multi-page payslips, history detail, and 180s timeout", async () => {
  assert.equal(
    CalculatePayrollConfigPreviewSchema.safeParse({
      components: [
        {
          componentId: SAMPLE_DEPT_ID,
          calculationType: "FIXED",
          amount: 25000,
        },
        {
          componentId: SAMPLE_BRANCH_ID,
          calculationType: "PERCENTAGE",
          percentage: 40,
          percentageOf: " basic ",
        },
      ],
      totalDaysInPeriod: 30,
      payableDays: 28,
    }).success,
    true,
  );
  assert.equal(
    CalculatePayrollConfigPreviewSchema.safeParse({
      components: [],
    }).success,
    false,
  );

  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url.includes(`/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/payslips?`)) {
      const pageNum = url.includes("page=2") ? 2 : 1;
      return new Response(
        JSON.stringify({
          success: true,
          data: [
            {
              id: `ps-${pageNum}`,
              payrollPeriodId: SAMPLE_PERIOD_ID,
              payrollRecordId: `rec-${pageNum}`,
              employeeId: pageNum === 1 ? SAMPLE_EMPLOYEE_ID : SAMPLE_DEPT_ID,
              employeeCode: `EMP-00${pageNum}`,
              employeeName: `User ${pageNum}`,
              currency: "INR",
              grossEarnings: "50000.00",
              totalDeductions: "2000.00",
              netSalary: "48000.00",
              payrollCalculationVersion: 1,
              templateVersion: "1.0.0",
              fileName: `payslip-${pageNum}.pdf`,
              mimeType: "application/pdf",
              fileSize: 1024,
              generatedAt: "2026-12-07T00:00:00.000Z",
              generatedBy: SAMPLE_BRANCH_ID,
            },
          ],
          meta: {
            page: pageNum,
            limit: 100,
            total: 2,
            totalPages: 2,
            hasNextPage: pageNum === 1,
            hasPreviousPage: pageNum === 2,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ success: true, data: {} }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    await calculatePayrollConfigPreview({
      components: [
        {
          componentId: SAMPLE_DEPT_ID,
          calculationType: "FIXED",
          amount: 25000,
        },
      ],
      totalDaysInPeriod: 30,
      payableDays: 30,
    });
    await getHrEmployeePayslip(SAMPLE_PERIOD_ID, SAMPLE_EMPLOYEE_ID);
    const allPayslips = await listAllPeriodPayslips(SAMPLE_PERIOD_ID);
    await getPayrollHistoryDetail(SAMPLE_PERIOD_ID);

    assert.equal(calls[0].method, "POST");
    assert.ok(
      calls[0].url.endsWith("/api/v1/payroll/configuration/calculate-preview"),
    );
    assert.equal(calls[1].method, "GET");
    assert.ok(
      calls[1].url.endsWith(
        `/api/v1/payroll/periods/${SAMPLE_PERIOD_ID}/payslips/${SAMPLE_EMPLOYEE_ID}`,
      ),
    );
    assert.equal(allPayslips.length, 2);
    assert.ok(calls[2].url.includes("page=1&limit=100"));
    assert.ok(calls[3].url.includes("page=2&limit=100"));
    assert.ok(
      calls[4].url.endsWith(`/api/v1/payroll/history/${SAMPLE_PERIOD_ID}`),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  const serviceSrc = readSrc("src/features/hr/payroll/payrollPeriodService.ts");
  const settingsTabSrc = readSrc(
    "src/features/hr/payroll/components/PayrollSettingsTab.tsx",
  );
  const reportsTabSrc = readSrc(
    "src/features/hr/payroll/components/PayrollReportsTab.tsx",
  );
  const payslipsModalSrc = readSrc(
    "src/features/hr/payroll/components/PeriodPayslipsModal.tsx",
  );
  const mySalarySrc = readSrc(
    "src/features/hr/salary/components/MySalarySection.tsx",
  );

  assert.ok(serviceSrc.includes("timeoutMs: 180_000"));
  assert.ok(settingsTabSrc.includes("PayrollRulePreviewSimulator"));
  assert.ok(reportsTabSrc.includes("FinalizedPeriodHistoryModal"));
  assert.ok(reportsTabSrc.includes("HrEmployeePayrollHistoryModal"));
  assert.ok(reportsTabSrc.includes("employeeQ.isError"));
  assert.ok(reportsTabSrc.includes("historyQ.isError"));
  assert.ok(payslipsModalSrc.includes("useAllPeriodPayslipsQuery"));
  assert.ok(payslipsModalSrc.includes("useHrEmployeePayslipQuery"));
  assert.ok(payslipsModalSrc.includes("canExportPayslips"));
  assert.ok(mySalarySrc.includes('rawBasis === "BASIC_AND_DA"'));
});

test("HR Leave Calendar & Payroll org filters check departments.view/branches.view permissions and avoid limit:100 truncation", () => {
  const files = [
    "src/app/(protected)/hr/leaves/page.tsx",
    "src/features/hr/payroll/components/PayrollReportsTab.tsx",
    "src/features/hr/payroll/components/PayrollPeriodDetailModal.tsx",
    "src/features/hr/payroll/components/AttendanceReadinessModal.tsx",
  ];
  for (const rel of files) {
    const src = readSrc(rel);
    assert.ok(
      src.includes("PERMISSIONS.BRANCHES_VIEW"),
      `${rel} must gate branches lookup by BRANCHES_VIEW`,
    );
    assert.ok(
      src.includes("PERMISSIONS.DEPARTMENTS_VIEW"),
      `${rel} must gate departments lookup by DEPARTMENTS_VIEW`,
    );
    assert.ok(
      src.includes("getAllBranches(false"),
      `${rel} must use getAllBranches(false)`,
    );
    assert.ok(
      src.includes("getAllDepartments(false"),
      `${rel} must use getAllDepartments(false)`,
    );
    assert.equal(
      src.includes("limit: 100, isActive: true"),
      false,
      `${rel} must not use single-page active-only limit:100 lookup`,
    );
  }
});
