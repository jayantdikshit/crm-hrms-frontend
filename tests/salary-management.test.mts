import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { QueryClient } from "@tanstack/react-query";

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
  AssignSalaryFormSchema,
  SalaryComponentFormSchema,
  SalaryStructureComponentPayloadSchema,
  SalaryStructureFormSchema,
  buildCalculateSalaryPreviewPayload,
  buildCreateSalaryComponentPayload,
  buildCreateSalaryStructurePayload,
  buildUpdateSalaryComponentPayload,
  buildUpdateSalaryStructurePayload,
  getSalaryComponentFormDefaults,
  getSalaryStructureFormDefaults,
  normalizeEmployeeSalaryHistoryQueryParams,
  normalizeSalaryComponentQueryParams,
  normalizeSalaryStructureQueryParams,
  validateStructureComponentMasterRules,
} = await import("../src/schemas/salary.schema.ts");

const {
  assignEmployeeSalary,
  calculateSalaryPreview,
  createSalaryComponent,
  createSalaryStructure,
  deleteSalaryComponent,
  getCurrentEmployeeSalary,
  getEmployeeSalaryHistory,
  getSalaryComponentById,
  getSalaryStructureById,
  invalidateSalaryComponentQueries,
  invalidateSalaryStructureQueries,
  listSalaryComponents,
  listSalaryStructures,
  salaryComponentKeys,
  salaryStructureKeys,
  toggleSalaryComponentStatus,
  toggleSalaryStructureStatus,
  updateSalaryComponent,
  updateSalaryStructure,
} = await import("../src/features/hr/salary/salaryService.ts");

const {
  employeeKeys,
  invalidateEmployeeSalaryQueries,
} = await import("../src/features/hr/employees/employeesService.ts");

const { mapAssignSalaryError } = await import(
  "../src/features/hr/salary/salaryAssignmentValidation.ts"
);
const { ApiError } = await import("../src/lib/error/apiError.ts");

const SAMPLE_COMP_1 = "65f1a2b3c4d5e6f7a8b9c011";
const SAMPLE_COMP_2 = "65f1a2b3c4d5e6f7a8b9c012";
const SAMPLE_COMP_3 = "65f1a2b3c4d5e6f7a8b9c013";
const SAMPLE_STRUCT_ID = "65f1a2b3c4d5e6f7a8b9c050";
const SAMPLE_EMP_ID = "65f1a2b3c4d5e6f7a8b9c099";

test("1. SalaryComponentFormSchema enforces backend code, type, length, and GRATUITY rules", () => {
  const validPayload = buildCreateSalaryComponentPayload({
    name: "  Basic Salary ",
    code: " basic ",
    type: "EARNING",
    isTaxable: true,
    isStatutory: false,
    description: "  Core basic pay ",
  });
  assert.deepEqual(validPayload, {
    name: "Basic Salary",
    code: "BASIC",
    type: "EARNING",
    isTaxable: true,
    isStatutory: false,
    description: "Core basic pay",
  });

  // Invalid GRATUITY type / statutory flag rejected cleanly
  const badGratuity = SalaryComponentFormSchema.safeParse({
    name: "Gratuity",
    code: "gratuity",
    type: "EARNING",
    isTaxable: false,
    isStatutory: false,
    description: "",
  });
  assert.equal(badGratuity.success, false);

  const goodGratuity = SalaryComponentFormSchema.safeParse({
    name: "Gratuity",
    code: "gratuity",
    type: "EMPLOYER_CONTRIBUTION",
    isTaxable: false,
    isStatutory: true,
    description: "",
  });
  assert.equal(goodGratuity.success, true);
});

test("2. SalaryStructureFormSchema & payload builders enforce line rules, uniqueness, single BALANCE, and strip unused fields", () => {
  // Duplicate componentId rejected
  const dupRes = SalaryStructureFormSchema.safeParse({
    name: "Eng CTC",
    code: "ENG_CTC",
    description: "",
    salaryBasis: "CTC",
    salaryFrequency: "MONTHLY",
    salaryAmount: 60000,
    components: [
      { componentId: SAMPLE_COMP_1, calculationType: "FIXED", amount: 30000 },
      { componentId: SAMPLE_COMP_1, calculationType: "BALANCE" },
    ],
  });
  assert.equal(dupRes.success, false);

  // Two BALANCE lines rejected
  const twoBalanceRes = SalaryStructureFormSchema.safeParse({
    name: "Eng CTC",
    code: "ENG_CTC",
    description: "",
    salaryBasis: "CTC",
    salaryFrequency: "MONTHLY",
    salaryAmount: 60000,
    components: [
      { componentId: SAMPLE_COMP_1, calculationType: "BALANCE" },
      { componentId: SAMPLE_COMP_2, calculationType: "BALANCE" },
    ],
  });
  assert.equal(twoBalanceRes.success, false);

  // Valid structure payload strips irrelevant line properties and keeps only backend DTO fields
  const createPayload = buildCreateSalaryStructurePayload({
    name: " Standard CTC ",
    code: "std_ctc",
    description: "",
    salaryBasis: "CTC",
    salaryFrequency: "MONTHLY",
    salaryAmount: 50000,
    components: [
      {
        componentId: SAMPLE_COMP_1,
        calculationType: "FIXED",
        amount: 25000,
        percentage: 99,
        percentageOf: "BASIC",
      },
      {
        componentId: SAMPLE_COMP_2,
        calculationType: "PERCENTAGE",
        percentage: 50,
        percentageOf: "BASIC",
        amount: 999,
      },
      {
        componentId: SAMPLE_COMP_3,
        calculationType: "BALANCE",
        amount: 100,
        percentage: 10,
        percentageOf: "GROSS_SALARY",
      },
    ],
  });

  assert.deepEqual(createPayload, {
    name: "Standard CTC",
    code: "STD_CTC",
    salaryBasis: "CTC",
    salaryFrequency: "MONTHLY",
    salaryAmount: 50000,
    components: [
      { componentId: SAMPLE_COMP_1, calculationType: "FIXED", amount: 25000 },
      {
        componentId: SAMPLE_COMP_2,
        calculationType: "PERCENTAGE",
        percentage: 50,
        percentageOf: "BASIC",
      },
      { componentId: SAMPLE_COMP_3, calculationType: "BALANCE" },
    ],
  });

  const updatePayload = buildUpdateSalaryStructurePayload({
    name: "Updated CTC",
    code: "UPD_CTC",
    description: "",
    salaryBasis: "GROSS",
    salaryFrequency: "ANNUAL",
    salaryAmount: 600000,
    components: [
      { componentId: SAMPLE_COMP_1, calculationType: "FIXED", amount: 300000 },
    ],
  });
  assert.equal(updatePayload.description, "");

  const previewPayload = buildCalculateSalaryPreviewPayload(
    {
      salaryBasis: "CTC",
      salaryFrequency: "MONTHLY",
      salaryAmount: 50000,
      components: [
        { componentId: SAMPLE_COMP_1, calculationType: "FIXED", amount: 25000 },
      ],
    },
    { includeDiagnostics: false },
  );
  assert.equal(previewPayload.includeDiagnostics, false);
});

test("3. Query normalizers match backend List DTOs and strip unsupported parameters", () => {
  assert.deepEqual(
    normalizeSalaryComponentQueryParams({
      search: "  basic  ",
      type: "EARNING",
      isActive: true,
      sortBy: "name",
      sortOrder: "asc",
      page: 2,
      limit: 50,
    }),
    {
      page: 2,
      limit: 50,
      search: "basic",
      type: "EARNING",
      isActive: true,
      sortBy: "name",
      sortOrder: "asc",
    },
  );

  // ListSalaryStructuresQueryDto does not allow salaryFrequency -> verify not emitted
  const structQuery = normalizeSalaryStructureQueryParams({
    search: " ctc ",
    salaryBasis: "CTC",
    isActive: false,
    sortBy: "salaryAmount",
    sortOrder: "desc",
    page: 1,
    limit: 20,
  });
  assert.deepEqual(structQuery, {
    page: 1,
    limit: 20,
    search: "ctc",
    salaryBasis: "CTC",
    isActive: false,
    sortBy: "salaryAmount",
    sortOrder: "desc",
  });
  assert.equal("salaryFrequency" in structQuery, false);

  assert.deepEqual(
    normalizeEmployeeSalaryHistoryQueryParams({
      page: 1,
      limit: 10,
      sortBy: "effectiveFrom",
      sortOrder: "desc",
    }),
    {
      page: 1,
      limit: 10,
      sortBy: "effectiveFrom",
      sortOrder: "desc",
    },
  );
});

test("4. salaryService integrates exact backend endpoints, HTTP methods, and payloads", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url.includes("/salary-components") && method === "GET") {
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: { id: SAMPLE_STRUCT_ID },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await listSalaryComponents({ search: "basic", type: "EARNING", page: 1, limit: 10 });
    await createSalaryComponent({ name: "Basic", code: "BASIC", type: "EARNING" });
    await updateSalaryComponent(SAMPLE_COMP_1, { name: "Basic Pay" });
    await toggleSalaryComponentStatus(SAMPLE_COMP_1, false);

    await listSalaryStructures({ search: "eng", salaryBasis: "CTC", page: 1, limit: 10 });
    await getSalaryStructureById(SAMPLE_STRUCT_ID);
    await calculateSalaryPreview({
      salaryBasis: "CTC",
      salaryFrequency: "MONTHLY",
      salaryAmount: 50000,
      components: [{ componentId: SAMPLE_COMP_1, calculationType: "FIXED", amount: 25000 }],
      includeDiagnostics: false,
    });
    await createSalaryStructure({
      name: "Standard CTC",
      code: "STD_CTC",
      salaryBasis: "CTC",
      salaryFrequency: "MONTHLY",
      salaryAmount: 50000,
      components: [{ componentId: SAMPLE_COMP_1, calculationType: "FIXED", amount: 50000 }],
    });
    await updateSalaryStructure(SAMPLE_STRUCT_ID, { name: "Updated CTC" });
    await toggleSalaryStructureStatus(SAMPLE_STRUCT_ID, false);

    await assignEmployeeSalary(SAMPLE_EMP_ID, {
      salaryStructureId: SAMPLE_STRUCT_ID,
      effectiveFrom: "2026-07-01",
    });
    await getCurrentEmployeeSalary(SAMPLE_EMP_ID);
    await getEmployeeSalaryHistory(SAMPLE_EMP_ID, {
      page: 1,
      limit: 10,
      sortBy: "effectiveFrom",
      sortOrder: "desc",
    });

    assert.equal(calls[0].method, "GET");
    assert.ok(calls[0].url.includes("/api/v1/salary-components?"));
    assert.equal(calls[1].method, "POST");
    assert.ok(calls[1].url.endsWith("/api/v1/salary-components"));
    assert.equal(calls[2].method, "PATCH");
    assert.ok(calls[2].url.endsWith(`/api/v1/salary-components/${SAMPLE_COMP_1}`));
    assert.equal(calls[3].method, "PATCH");
    assert.ok(calls[3].url.endsWith(`/api/v1/salary-components/${SAMPLE_COMP_1}/status`));

    assert.equal(calls[4].method, "GET");
    assert.ok(calls[4].url.includes("/api/v1/salary-structures?"));
    assert.equal(calls[5].method, "GET");
    assert.ok(calls[5].url.endsWith(`/api/v1/salary-structures/${SAMPLE_STRUCT_ID}`));
    assert.equal(calls[6].method, "POST");
    assert.ok(calls[6].url.endsWith("/api/v1/salary-structures/calculate"));
    assert.equal(calls[7].method, "POST");
    assert.ok(calls[7].url.endsWith("/api/v1/salary-structures"));
    assert.equal(calls[8].method, "PATCH");
    assert.ok(calls[8].url.endsWith(`/api/v1/salary-structures/${SAMPLE_STRUCT_ID}`));
    assert.equal(calls[9].method, "PATCH");
    assert.ok(calls[9].url.endsWith(`/api/v1/salary-structures/${SAMPLE_STRUCT_ID}/status`));

    assert.equal(calls[10].method, "POST");
    assert.ok(
      calls[10].url.endsWith(`/api/v1/employees/${SAMPLE_EMP_ID}/salary-assignments`),
    );
    assert.equal(calls[11].method, "GET");
    assert.ok(
      calls[11].url.endsWith(`/api/v1/employees/${SAMPLE_EMP_ID}/salary-assignments/current`),
    );
    assert.equal(calls[12].method, "GET");
    assert.ok(
      calls[12].url.includes(`/api/v1/employees/${SAMPLE_EMP_ID}/salary-assignments?`),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("5. Targeted TanStack Query cache invalidation isolates components, structures, and selected employee assignments", async () => {
  const qc = new QueryClient();
  const otherEmp = "65f1a2b3c4d5e6f7a8b9c077";

  qc.setQueryData(salaryComponentKeys.list({ page: 1 }), { data: [], meta: {} });
  qc.setQueryData(salaryStructureKeys.list({ page: 1 }), { data: [], meta: {} });
  qc.setQueryData(employeeKeys.salaryCurrent(SAMPLE_EMP_ID), { id: "a" });
  qc.setQueryData(employeeKeys.salaryHistory(SAMPLE_EMP_ID, { page: 1 }), { data: [] });
  qc.setQueryData(employeeKeys.salaryCurrent(otherEmp), { id: "b" });
  qc.setQueryData(employeeKeys.salaryHistory(otherEmp, { page: 1 }), { data: [] });

  await invalidateEmployeeSalaryQueries(qc, SAMPLE_EMP_ID);

  assert.equal(qc.getQueryState(employeeKeys.salaryCurrent(SAMPLE_EMP_ID))?.isInvalidated, true);
  assert.equal(
    qc.getQueryState(employeeKeys.salaryHistory(SAMPLE_EMP_ID, { page: 1 }))?.isInvalidated,
    true,
  );
  assert.equal(qc.getQueryState(employeeKeys.salaryCurrent(otherEmp))?.isInvalidated, false);
  assert.equal(
    qc.getQueryState(employeeKeys.salaryHistory(otherEmp, { page: 1 }))?.isInvalidated,
    false,
  );
  assert.equal(qc.getQueryState(salaryComponentKeys.list({ page: 1 }))?.isInvalidated, false);
  assert.equal(qc.getQueryState(salaryStructureKeys.list({ page: 1 }))?.isInvalidated, false);

  await invalidateSalaryComponentQueries(qc);
  assert.equal(qc.getQueryState(salaryComponentKeys.list({ page: 1 }))?.isInvalidated, true);

  await invalidateSalaryStructureQueries(qc);
  assert.equal(qc.getQueryState(salaryStructureKeys.list({ page: 1 }))?.isInvalidated, true);
});

test("6. mapAssignSalaryError maps mid-period cycle boundary & active-period conflicts inline without toast", () => {
  const midPeriodErr = new ApiError({
    status: 400,
    message:
      "Salary revision effectiveFrom (2026-07-15) must start on a monthly payroll cycle boundary (day 1 of the month). Mid-period salary revisions are not supported.",
  });
  const mappedMid = mapAssignSalaryError(midPeriodErr, "2026-01-01");
  assert.equal(mappedMid.shouldToast, false);
  assert.ok(mappedMid.fieldErrors.effectiveFrom?.includes("Mid-period"));

  const activePeriodErr = new ApiError({
    status: 409,
    message:
      "Cannot revise salary effective 2026-06-01: payroll period 'PR-2026-06' is currently in 'processing' status. Assign the salary effective from the next open payroll cycle boundary.",
  });
  const mappedActive = mapAssignSalaryError(activePeriodErr, "2026-01-01");
  assert.equal(mappedActive.shouldToast, false);
  assert.ok(mappedActive.fieldErrors.effectiveFrom?.includes("PR-2026-06"));

  assert.equal(
    AssignSalaryFormSchema.safeParse({
      salaryStructureId: SAMPLE_STRUCT_ID,
      effectiveFrom: "2026-07-01",
    }).success,
    true,
  );
});

test("7. Salary management screens follow RHF+Zod, DataTable, AbortController preview, and existing navigation conventions", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/payroll/page.tsx");
  const compTabSrc = readSrc("src/features/hr/salary/components/SalaryComponentsTab.tsx");
  const compModalSrc = readSrc("src/features/hr/salary/components/SalaryComponentFormModal.tsx");
  const structTabSrc = readSrc("src/features/hr/salary/components/SalaryStructuresTab.tsx");
  const structModalSrc = readSrc("src/features/hr/salary/components/SalaryStructureFormModal.tsx");
  const assignTabSrc = readSrc(
    "src/features/hr/salary/components/EmployeeSalaryAssignmentsTab.tsx",
  );
  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");

  assert.ok(pageSrc.includes("EmployeeSalaryAssignmentsTab"));
  assert.ok(pageSrc.includes("SalaryStructuresTab"));
  assert.ok(pageSrc.includes("SalaryComponentsTab"));

  assert.ok(compTabSrc.includes("<DataTable"));
  assert.ok(compTabSrc.includes("<OrgSearchInput"));
  assert.ok(compTabSrc.includes("<SalaryConfirmModal"));
  assert.ok(compModalSrc.includes("zodResolver(SalaryComponentFormSchema)"));

  assert.ok(structTabSrc.includes("<DataTable"));
  assert.ok(structTabSrc.includes("editingStructureId"));
  assert.ok(structModalSrc.includes("zodResolver(SalaryStructureFormSchema)"));
  assert.ok(structModalSrc.includes("useFieldArray"));
  assert.ok(structModalSrc.includes("AbortController"));
  assert.ok(structModalSrc.includes("calculateSalaryPreview"));

  assert.ok(assignTabSrc.includes("<AsyncEmployeeSelect"));
  assert.ok(assignTabSrc.includes('purpose="payroll"'));
  assert.ok(assignTabSrc.includes("zodResolver(AssignSalaryFormSchema)"));
  assert.ok(assignTabSrc.includes("<DataTable"));
  assert.ok(assignTabSrc.includes("invalidateEmployeeSalaryQueries"));

  // Ensure single HR Salary & Payroll sidebar link without duplicates
  assert.equal(sidebarSrc.split('href: "/hr/payroll"').length - 1, 1);
});

test("8. Component form defaults, all 3 component types, exact backend field names, and edit hydration", () => {
  const createDefaults = getSalaryComponentFormDefaults(null);
  assert.deepEqual(createDefaults, {
    name: "",
    code: "",
    type: "EARNING",
    isTaxable: false,
    isStatutory: false,
    description: "",
  });

  for (const type of [
    "EARNING",
    "EMPLOYEE_DEDUCTION",
    "EMPLOYER_CONTRIBUTION",
  ] as const) {
    const payload = buildCreateSalaryComponentPayload({
      name: `Sample ${type}`,
      code: `COMP_${type.slice(0, 6)}`,
      type,
      isTaxable: type === "EARNING",
      isStatutory: type !== "EARNING",
      description: "",
    });
    assert.equal(payload.type, type);
    assert.equal(payload.isTaxable, type === "EARNING");
    assert.equal(payload.isStatutory, type !== "EARNING");
    assert.equal("taxableComponent" in payload, false);
    assert.equal("statutoryCompliance" in payload, false);
    assert.equal("calculationType" in payload, false);
    assert.equal("percentageOf" in payload, false);
    assert.equal("defaultValue" in payload, false);
  }

  const editDefaults = getSalaryComponentFormDefaults({
    name: "Provident Fund (Employee)",
    code: "PF_EE",
    type: "DEDUCTION" as never,
    isTaxable: false,
    isStatutory: true,
    description: null,
  });
  assert.deepEqual(editDefaults, {
    name: "Provident Fund (Employee)",
    code: "PF_EE",
    type: "EMPLOYEE_DEDUCTION",
    isTaxable: false,
    isStatutory: true,
    description: "",
  });

  const updatePayload = buildUpdateSalaryComponentPayload(editDefaults);
  assert.deepEqual(updatePayload, {
    name: "Provident Fund (Employee)",
    code: "PF_EE",
    type: "EMPLOYEE_DEDUCTION",
    isTaxable: false,
    isStatutory: true,
    description: "",
  });
});

test("9. Structure component payload constraints, invalid percentage basis rejection, master rules, and edit hydration", () => {
  // Mutual exclusivity aligned with IsValidStructureComponentConstraint
  assert.equal(
    SalaryStructureComponentPayloadSchema.safeParse({
      componentId: SAMPLE_COMP_1,
      calculationType: "FIXED",
      amount: 10000,
      percentage: 10,
    }).success,
    false,
  );
  assert.equal(
    SalaryStructureComponentPayloadSchema.safeParse({
      componentId: SAMPLE_COMP_1,
      calculationType: "PERCENTAGE",
      percentage: 40,
      percentageOf: "CTC",
    }).success,
    false,
  );
  assert.equal(
    SalaryStructureComponentPayloadSchema.safeParse({
      componentId: SAMPLE_COMP_1,
      calculationType: "BALANCE",
      amount: 100,
    }).success,
    false,
  );

  // Master-aware validation rules
  const masters = new Map([
    [SAMPLE_COMP_1, { code: "BASIC", name: "Basic Salary", type: "EARNING" as const }],
    [
      SAMPLE_COMP_2,
      {
        code: "PF_EE",
        name: "Provident Fund",
        type: "EMPLOYEE_DEDUCTION" as const,
      },
    ],
    [
      SAMPLE_COMP_3,
      { code: "HRA", name: "House Rent Allowance", type: "EARNING" as const },
    ],
  ]);

  const balanceOnDeduction = validateStructureComponentMasterRules(
    [
      { componentId: SAMPLE_COMP_1, calculationType: "FIXED", amount: 25000 },
      { componentId: SAMPLE_COMP_2, calculationType: "BALANCE" },
    ],
    masters,
  );
  assert.ok(balanceOnDeduction.some((i) => i.rowIndex === 1 && i.field === "calculationType"));

  const basicMissing = validateStructureComponentMasterRules(
    [
      {
        componentId: SAMPLE_COMP_3,
        calculationType: "PERCENTAGE",
        percentage: 40,
        percentageOf: "BASIC",
      },
    ],
    masters,
  );
  assert.ok(basicMissing.some((i) => i.message.includes("BASIC")));

  const basicPctOfBasic = validateStructureComponentMasterRules(
    [
      {
        componentId: SAMPLE_COMP_1,
        calculationType: "PERCENTAGE",
        percentage: 50,
        percentageOf: "BASIC",
      },
    ],
    masters,
  );
  assert.ok(basicPctOfBasic.some((i) => i.rowIndex === 0 && i.field === "percentageOf"));

  // Structure edit hydration strips mismatched fields & preserves clean values
  const hydrated = getSalaryStructureFormDefaults({
    name: "Eng CTC",
    code: "ENG_CTC",
    description: "Std package",
    salaryBasis: "CTC",
    salaryFrequency: "MONTHLY",
    salaryAmount: 50000,
    components: [
      {
        componentId: SAMPLE_COMP_1,
        name: "Basic Salary",
        code: "BASIC",
        type: "EARNING",
        calculationType: "PERCENTAGE",
        percentage: 50,
        percentageOf: "GROSS_SALARY",
        monthlyAmount: 23000,
        annualAmount: 276000,
      },
      {
        componentId: SAMPLE_COMP_2,
        name: "Provident Fund",
        code: "PF_EE",
        type: "EMPLOYEE_DEDUCTION",
        calculationType: "FIXED",
        amount: 1800,
        monthlyAmount: 1800,
        annualAmount: 21600,
      },
      {
        componentId: SAMPLE_COMP_3,
        name: "Special Allowance",
        code: "SPECIAL",
        type: "EARNING",
        calculationType: "BALANCE",
        monthlyAmount: 23000,
        annualAmount: 276000,
      },
    ],
  });
  assert.deepEqual(hydrated.components, [
    {
      componentId: SAMPLE_COMP_1,
      calculationType: "PERCENTAGE",
      percentage: 50,
      percentageOf: "GROSS_SALARY",
    },
    {
      componentId: SAMPLE_COMP_2,
      calculationType: "FIXED",
      amount: 1800,
    },
    {
      componentId: SAMPLE_COMP_3,
      calculationType: "BALANCE",
    },
  ]);

  const modalSrc = readSrc(
    "src/features/hr/salary/components/SalaryStructureFormModal.tsx",
  );
  assert.ok(modalSrc.includes("previewResult.grossSalaryMonthly"));
  assert.ok(modalSrc.includes("previewResult.totalCtcMonthly"));
  assert.ok(modalSrc.includes("previewResult.totalEmployeeDeductionsMonthly"));
  assert.ok(modalSrc.includes("previewResult.totalEmployerContributionsMonthly"));
  assert.ok(modalSrc.includes("previewResult.estimatedNetSalaryMonthly"));
});

test("10. Salary component detail, safe delete, and HR employee payroll history integrations", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method || "GET" });
    return new Response(
      JSON.stringify({ success: true, data: { deleted: true, id: SAMPLE_COMP_1 } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    await getSalaryComponentById(SAMPLE_COMP_1);
    const delRes = await deleteSalaryComponent(SAMPLE_COMP_1);
    assert.equal(delRes.deleted, true);
    assert.equal(calls[0].method, "GET");
    assert.ok(calls[0].url.endsWith(`/api/v1/salary-components/${SAMPLE_COMP_1}`));
    assert.equal(calls[1].method, "DELETE");
    assert.ok(calls[1].url.endsWith(`/api/v1/salary-components/${SAMPLE_COMP_1}`));
  } finally {
    globalThis.fetch = originalFetch;
  }

  const compTabSrc = readSrc("src/features/hr/salary/components/SalaryComponentsTab.tsx");
  const assignTabSrc = readSrc(
    "src/features/hr/salary/components/EmployeeSalaryAssignmentsTab.tsx",
  );
  const pageSrc = readSrc("src/app/(protected)/hr/payroll/page.tsx");

  assert.ok(compTabSrc.includes("SalaryComponentDetailModal"));
  assert.ok(compTabSrc.includes("deleteSalaryComponent"));
  assert.ok(compTabSrc.includes("canDelete"));
  assert.ok(assignTabSrc.includes("HrEmployeePayrollHistoryModal"));
  assert.ok(assignTabSrc.includes("canViewPayrollHistory"));
  assert.ok(pageSrc.includes("PERMISSIONS.SALARY_COMPONENTS_DELETE"));
  assert.ok(pageSrc.includes("PERMISSIONS.PAYSLIPS_EXPORT"));
});
