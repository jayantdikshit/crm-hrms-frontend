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
  CreateEmployeeSchema,
  EmployeeFormEditSchema,
  UpdateEmployeeSchema,
  UpdateEmploymentStatusSchema,
  EmployeeDocumentCategorySchema,
  EMPLOYEE_DOCUMENT_CATEGORIES,
} = await import("../src/schemas/employee.schema.ts");

const { getRoutePermissionRule } = await import(
  "../src/lib/permissions/routePermissions.ts"
);

const {
  listEmployees,
  getEmployeeById,
  getMyEmployeeProfile,
  buildCreateEmployeePayload,
  buildUpdateEmployeePayload,
  createEmployee,
  updateEmployee,
  updateEmployeeStatus,
  uploadEmployeeDocument,
} = await import("../src/features/hr/employees/employeesService.ts");

const { getEmployeesCount, getEmployeesList } =
  await import("../src/features/dashboard/dashboardService.ts");

const { getDataTablePaginationState } =
  await import("../src/components/tables/pagination.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { mapEmployeeSubmissionError } =
  await import("../src/features/hr/employees/employeeErrorMapper.ts");
const {
  buildEmployeeFormDefaultValues,
  parseEmployeeFormSubmitValues,
  buildEditEmployeeSubmissionPayload,
  buildCreateEmployeeSubmissionPayload,
  getFirstUnmappedFormError,
} = await import("../src/features/hr/employees/employeeFormHelpers.ts");
const { zodResolver } = await import("@hookform/resolvers/zod");

const VALID_ID_1 = "65b1c9e8d4a3e2f1a8b9c0d1";
const VALID_ID_2 = "65b1c9e8d4a3e2f1a8b9c0d2";
const VALID_ID_3 = "65b1c9e8d4a3e2f1a8b9c0d3";
const VALID_ID_4 = "65b1c9e8d4a3e2f1a8b9c0d4";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. CreateEmployeeSchema & UpdateEmployeeSchema strictly enforce backend DTO fields", () => {
  const validCreate = CreateEmployeeSchema.safeParse({
    employeeCode: "  emp-001 ",
    firstName: "  John ",
    lastName: " Doe ",
    workEmail: "  JOHN.DOE@Company.com ",
    dateOfJoining: "2026-01-15",
    departmentId: VALID_ID_1,
    designationId: VALID_ID_2,
    branchId: VALID_ID_3,
    employmentType: "full_time",
  });
  assert.equal(validCreate.success, true);
  if (validCreate.success) {
    assert.equal(validCreate.data.employeeCode, "EMP-001");
    assert.equal(validCreate.data.firstName, "John");
    assert.equal(validCreate.data.workEmail, "john.doe@company.com");
  }

  // Rejects non-whitelisted fields forbidden by backend ValidationPipe
  for (const extra of [
    { employmentStatus: "active" },
    { phoneNumber: "+919876543210" },
    { dateOfBirth: "1995-05-15" },
    { emergencyContact: { name: "Jane", phoneNumber: "9876543210" } },
    { bankDetails: { bankName: "HDFC", accountNumber: "123456789" } },
    { skills: ["TypeScript"] },
    { certifications: ["AWS"] },
  ]) {
    const rejected = CreateEmployeeSchema.safeParse({
      employeeCode: "EMP-001",
      firstName: "John",
      lastName: "Doe",
      workEmail: "john@company.com",
      dateOfJoining: "2026-01-15",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: "full_time",
      ...extra,
    });
    assert.equal(rejected.success, false);
  }

  // Valid partial update passes without requiring all create fields
  const validPatch = UpdateEmployeeSchema.safeParse({
    firstName: "Jane",
    teamId: VALID_ID_4,
  });
  assert.equal(validPatch.success, true);

  // Unknown update field rejected
  const invalidPatch = UpdateEmployeeSchema.safeParse({
    firstName: "Jane",
    employmentStatus: "active",
  });
  assert.equal(invalidPatch.success, false);
});

test("2. UpdateEmploymentStatusSchema enforces backend statuses & resignation/termination dates", () => {
  // Valid backend statuses pass
  for (const employmentStatus of [
    "pending_approval",
    "active",
    "probation",
    "notice_period",
  ] as const) {
    assert.equal(
      UpdateEmploymentStatusSchema.safeParse({ employmentStatus }).success,
      true,
    );
  }

  // Unsupported statuses rejected
  for (const badStatus of ["ON_LEAVE", "ACTIVE", "inactive", "suspended"]) {
    assert.equal(
      UpdateEmploymentStatusSchema.safeParse({ employmentStatus: badStatus })
        .success,
      false,
    );
  }

  // Resigned requires lastWorkingDate
  assert.equal(
    UpdateEmploymentStatusSchema.safeParse({ employmentStatus: "resigned" })
      .success,
    false,
  );
  assert.equal(
    UpdateEmploymentStatusSchema.safeParse({
      employmentStatus: "resigned",
      lastWorkingDate: "2026-12-31",
      reason: "Personal",
    }).success,
    true,
  );

  // Terminated requires terminationDate
  assert.equal(
    UpdateEmploymentStatusSchema.safeParse({ employmentStatus: "terminated" })
      .success,
    false,
  );
  assert.equal(
    UpdateEmploymentStatusSchema.safeParse({
      employmentStatus: "terminated",
      terminationDate: "2026-12-31",
    }).success,
    true,
  );

  // lastWorkingDate cannot be after terminationDate
  assert.equal(
    UpdateEmploymentStatusSchema.safeParse({
      employmentStatus: "terminated",
      lastWorkingDate: "2026-12-31",
      terminationDate: "2026-12-15",
    }).success,
    false,
  );
});

test("3. Document categories match backend contracts and legacy LinkEmployeeUserSchema is removed", () => {
  assert.equal(
    readSrc("src/schemas/employee.schema.ts").includes(
      "LinkEmployeeUserSchema",
    ),
    false,
  );

  const expectedCategories = [
    "ID_PROOF",
    "RESUME",
    "ADDRESS_PROOF",
    "EDUCATION_CERTIFICATE",
    "EXPERIENCE_LETTER",
    "OFFER_LETTER",
    "CERTIFICATE",
    "CONTRACT",
    "SALARY_SLIP",
    "TAX_DOCUMENT",
    "OTHER",
  ];
  assert.deepEqual([...EMPLOYEE_DOCUMENT_CATEGORIES], expectedCategories);
  for (const cat of expectedCategories) {
    assert.equal(EmployeeDocumentCategorySchema.safeParse(cat).success, true);
  }
  assert.equal(
    EmployeeDocumentCategorySchema.safeParse("UNKNOWN_DOC").success,
    false,
  );
});

test("4. employeesService & dashboardService send strict DTO payloads and preserve routes/envelopes", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body: string | null }> =
    [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : null;
    requests.push({ url, method, body });

    if (url.includes("/employees/me")) {
      return jsonResponse({ error: { message: "Not found" } }, 404);
    }
    if (url.includes(`/employees/${VALID_ID_1}/status`)) {
      return jsonResponse({
        success: true,
        data: { id: VALID_ID_1, employmentStatus: "resigned" },
      });
    }
    if (url.includes(`/employees/${VALID_ID_1}/documents`)) {
      return jsonResponse({
        success: true,
        data: {
          id: VALID_ID_2,
          employeeId: VALID_ID_1,
          category: "ADDRESS_PROOF",
          originalFileName: "addr.pdf",
          mimeType: "application/pdf",
          fileSize: 128,
          uploadedBy: VALID_ID_4,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      });
    }
    if (url.includes(`/employees/${VALID_ID_1}`)) {
      return jsonResponse({
        success: true,
        data: { id: VALID_ID_1, firstName: "Jane", employeeCode: "EMP-0001" },
      });
    }
    if (url.includes("/employees?")) {
      return jsonResponse({
        success: true,
        data: [{ id: VALID_ID_1, employeeCode: "EMP-0001" }],
        meta: { total: 1420, page: 1, limit: 1, totalPages: 1420 },
      });
    }
    return jsonResponse({
      success: true,
      data: { id: VALID_ID_1, employeeCode: "EMP-0001" },
    });
  }) as typeof fetch;

  try {
    // createEmployee sends only CreateEmployeeDto keys
    await createEmployee({
      employeeCode: "  emp-0001  ",
      firstName: "John",
      lastName: "Doe",
      workEmail: "JOHN@Company.com",
      dateOfJoining: "2026-01-15",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: "full_time",
    });
    const createReq = requests.at(-1)!;
    assert.equal(createReq.method, "POST");
    assert.ok(createReq.url.endsWith("/api/v1/employees"));
    const createJson = JSON.parse(createReq.body!);
    assert.deepEqual(Object.keys(createJson).sort(), [
      "branchId",
      "dateOfJoining",
      "departmentId",
      "designationId",
      "employeeCode",
      "employmentType",
      "firstName",
      "lastName",
      "workEmail",
    ]);
    assert.equal(createJson.employeeCode, "EMP-0001");
    assert.equal(createJson.workEmail, "john@company.com");

    // updateEmployee preserves partial update semantics
    await updateEmployee(VALID_ID_1, { firstName: "Jane" });
    const patchReq = requests.at(-1)!;
    assert.equal(patchReq.method, "PATCH");
    assert.ok(patchReq.url.endsWith(`/api/v1/employees/${VALID_ID_1}`));
    assert.deepEqual(JSON.parse(patchReq.body!), { firstName: "Jane" });

    // updateEmployeeStatus sends resignation date cleanly
    await updateEmployeeStatus(VALID_ID_1, {
      employmentStatus: "resigned",
      lastWorkingDate: "2026-12-31",
      reason: "Career move",
    });
    const statusReq = requests.at(-1)!;
    assert.equal(statusReq.method, "PATCH");
    assert.ok(statusReq.url.endsWith(`/api/v1/employees/${VALID_ID_1}/status`));
    const statusJson = JSON.parse(statusReq.body!);
    assert.equal(statusJson.employmentStatus, "resigned");
    assert.ok(statusJson.lastWorkingDate.startsWith("2026-12-31"));

    // Legacy linkEmployeeUser, linkEmployeeToUser, and createAndLinkEmployee are removed
    assert.equal(
      readSrc("src/features/hr/employees/employeesService.ts").includes(
        "/link-user",
      ),
      false,
    );
    assert.equal(
      readSrc("src/features/dashboard/dashboardService.ts").includes(
        "linkEmployeeToUser",
      ),
      false,
    );
    assert.equal(
      readSrc("src/features/dashboard/dashboardService.ts").includes(
        "createAndLinkEmployee",
      ),
      false,
    );

    // listEmployees / getEmployeesCount preserve response meta.total
    const listRes = await listEmployees({ page: 1, limit: 1 });
    assert.equal(listRes.meta.total, 1420);
    assert.equal(await getEmployeesCount(), 1420);
    assert.equal((await getEmployeesList()).length, 1);

    // getEmployeeById & getMyEmployeeProfile 404 -> null
    const empById = await getEmployeeById(VALID_ID_1);
    assert.equal(empById.id, VALID_ID_1);
    assert.equal(await getMyEmployeeProfile(), null);

    // uploadEmployeeDocument supports newly aligned ADDRESS_PROOF
    const fakeFile = new File(["pdf"], "address.pdf", {
      type: "application/pdf",
    });
    const uploaded = await uploadEmployeeDocument(
      VALID_ID_1,
      fakeFile,
      "ADDRESS_PROOF",
    );
    assert.equal(uploaded.category, "ADDRESS_PROOF");

    // Static checks: no fake unlink-user endpoint, canonical nullable shiftId on Employee
    const empSvcSrc = readSrc("src/features/hr/employees/employeesService.ts");
    const dashSvcSrc = readSrc("src/features/dashboard/dashboardService.ts");
    const empTypesSrc = readSrc("src/features/hr/employees/types.ts");
    assert.equal(empSvcSrc.includes("unlink-user"), false);
    assert.equal(dashSvcSrc.includes("unlink-user"), false);
    assert.ok(empTypesSrc.includes("shiftId?: string | null"));
    assert.equal(empTypesSrc.includes("ON_LEAVE"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("5. DataTable pagination handles zero, unknown, and positive totals accurately", () => {
  // Known zero total with manual pagination
  const zeroManual = getDataTablePaginationState({
    totalCount: 0,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 0,
  });
  assert.equal(zeroManual.pageCount, 0);
  assert.equal(zeroManual.showPagination, true);
  assert.equal(zeroManual.totalLabel, "0 total records");
  assert.equal(zeroManual.pageLabel, "No pages");
  assert.equal(zeroManual.canPrevPage, false);
  assert.equal(zeroManual.canNextPage, false);

  // Positive total across page boundaries
  const firstPage = getDataTablePaginationState({
    totalCount: 45,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
  });
  assert.equal(firstPage.pageCount, 3);
  assert.equal(firstPage.pageLabel, "Page 1 of 3");
  assert.equal(firstPage.canPrevPage, false);
  assert.equal(firstPage.canNextPage, true);

  const middlePage = getDataTablePaginationState({
    totalCount: 45,
    pageIndex: 1,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 20,
  });
  assert.equal(middlePage.pageLabel, "Page 2 of 3");
  assert.equal(middlePage.canPrevPage, true);
  assert.equal(middlePage.canNextPage, true);

  const lastPage = getDataTablePaginationState({
    totalCount: 45,
    pageIndex: 2,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 5,
  });
  assert.equal(lastPage.pageLabel, "Page 3 of 3");
  assert.equal(lastPage.canPrevPage, true);
  assert.equal(lastPage.canNextPage, false);

  // Unknown total distinguished from zero
  const unknownManual = getDataTablePaginationState({
    totalCount: undefined,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: true,
    dataLength: 5,
  });
  assert.equal(unknownManual.pageCount, undefined);
  assert.equal(unknownManual.showPagination, true);
  assert.equal(unknownManual.totalLabel, "5 records");
  assert.equal(unknownManual.pageLabel, "Page 1 of ?");
  assert.equal(unknownManual.canPrevPage, false);
  assert.equal(unknownManual.canNextPage, false);

  // Client-side CRM table without totalCount or onPageChange hides server footer
  const clientOnly = getDataTablePaginationState({
    totalCount: undefined,
    pageIndex: 0,
    pageSize: 20,
    hasManualPagination: false,
    dataLength: 10,
  });
  assert.equal(clientOnly.pageCount, undefined);
  assert.equal(clientOnly.showPagination, false);

  const dataTableSrc = readSrc("src/components/tables/DataTable.tsx");
  assert.ok(dataTableSrc.includes("getDataTablePaginationState"));
  assert.equal(dataTableSrc.includes("totalCount ? "), false);
});

test("6. CreateEmployeeSchema provides HR-friendly required & email validation messages", () => {
  const emptySubmit = CreateEmployeeSchema.safeParse({
    firstName: "",
    lastName: "",
    workEmail: "",
    dateOfJoining: "",
    departmentId: "",
    designationId: "",
    branchId: "",
    employmentType: "full_time",
  });
  assert.equal(emptySubmit.success, false);
  if (!emptySubmit.success) {
    const byField = Object.fromEntries(
      emptySubmit.error.issues.map((i) => [String(i.path[0]), i.message]),
    );
    assert.equal(byField.employeeCode, "Employee code is required");
    assert.equal(byField.firstName, "First name is required");
    assert.equal(byField.lastName, "Last name is required");
    assert.equal(byField.workEmail, "Work email is required");
    assert.equal(byField.dateOfJoining, "Date of joining is required");
    assert.equal(byField.departmentId, "Please select a department");
    assert.equal(byField.designationId, "Please select a designation");
    assert.equal(byField.branchId, "Please select a branch");
  }

  const badEmail = CreateEmployeeSchema.safeParse({
    employeeCode: "EMP-001",
    firstName: "Priya",
    lastName: "Sharma",
    workEmail: "not-an-email",
    dateOfJoining: "2026-03-01",
    departmentId: VALID_ID_1,
    designationId: VALID_ID_2,
    branchId: VALID_ID_3,
    employmentType: "full_time",
  });
  assert.equal(badEmail.success, false);
  if (!badEmail.success) {
    assert.equal(badEmail.error.issues[0]?.path[0], "workEmail");
    assert.equal(
      badEmail.error.issues[0]?.message,
      "Please enter a valid work email",
    );
  }
});

test("7. mapEmployeeSubmissionError maps API field/domain errors inline and reserves toasts for system/network failures", () => {
  // Backend { path, message } array (multiple field errors + unknown field safely ignored)
  const pathValidationErr = new ApiError({
    status: 400,
    message: "Request validation failed",
    details: {
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [
          { path: "firstName", message: "First name is required." },
          { path: ["workEmail"], message: "Please enter a valid work email." },
          {
            path: "unknownExtraField",
            message: "property unknownExtraField should not exist",
          },
        ],
      },
    },
  });
  const mappedPaths = mapEmployeeSubmissionError(pathValidationErr);
  assert.deepEqual(mappedPaths.fieldErrors, {
    firstName: "First name is required.",
    workEmail: "Please enter a valid work email.",
  });
  assert.equal(mappedPaths.toastError, null);

  // NestJS ValidationPipe { field, message } formatting
  const nestValidationErr = new ApiError({
    status: 400,
    message: "Request validation failed",
    details: {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        details: [
          { field: "lastName", message: "lastName should not be empty" },
          {
            field: "departmentId",
            message: "departmentId must be a mongodb id",
          },
        ],
      },
    },
  });
  const mappedNest = mapEmployeeSubmissionError(nestValidationErr);
  assert.deepEqual(mappedNest.fieldErrors, {
    lastName: "Last name is required.",
    departmentId: "Please select a valid department.",
  });
  assert.equal(mappedNest.toastError, null);

  // Domain 409 Conflict maps to workEmail inline without duplicate toast
  const duplicateEmailErr = new ApiError({
    status: 409,
    message: "Work email already exists",
  });
  const mappedConflict = mapEmployeeSubmissionError(duplicateEmailErr);
  assert.deepEqual(mappedConflict.fieldErrors, {
    workEmail: "An employee with this work email already exists.",
  });
  assert.equal(mappedConflict.toastError, null);

  // Network & 500 errors map to single user-friendly toast without exposing technical internals
  const networkErr = new ApiError({ status: 0, message: "Failed to fetch" });
  const mappedNetwork = mapEmployeeSubmissionError(networkErr);
  assert.deepEqual(mappedNetwork.fieldErrors, {});
  assert.ok(mappedNetwork.toastError);
  assert.equal(mappedNetwork.toastError.title, "Connection error");

  const serverErr = new ApiError({
    status: 500,
    message: "Internal server error",
  });
  const mappedServer = mapEmployeeSubmissionError(serverErr);
  assert.deepEqual(mappedServer.fieldErrors, {});
  assert.ok(mappedServer.toastError);
  assert.equal(mappedServer.toastError.title, "Server error");

  // Unknown field only never exposes raw whitelist noise or JSON
  const unknownOnlyErr = new ApiError({
    status: 400,
    message: "Request validation failed",
    details: {
      error: {
        details: [
          {
            path: "ghostField",
            message: "property ghostField should not exist",
          },
        ],
      },
    },
  });
  const mappedUnknownOnly = mapEmployeeSubmissionError(unknownOnlyErr);
  assert.deepEqual(mappedUnknownOnly.fieldErrors, {});
  assert.ok(mappedUnknownOnly.toastError);
  assert.equal(
    mappedUnknownOnly.toastError.description.includes("should not exist"),
    false,
  );
});

test("8. EmploymentTypeSchema & EmployeeFormModal enforce explicit selection in create mode and preserve saved values in edit mode", () => {
  // Empty string or missing value produces user-friendly required message (never raw Zod enum error)
  for (const emptyVal of ["", "   ", undefined]) {
    const emptyRes = CreateEmployeeSchema.safeParse({
      employeeCode: "EMP-001",
      firstName: "John",
      lastName: "Doe",
      workEmail: "john@company.com",
      dateOfJoining: "2026-01-15",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: emptyVal,
    });
    assert.equal(emptyRes.success, false);
    if (!emptyRes.success) {
      const empIssue = emptyRes.error.issues.find(
        (issue: { path: PropertyKey[] }) => issue.path[0] === "employmentType",
      );
      assert.equal(empIssue?.message, "Please select an employment type.");
    }
  }

  // Unsupported value rejects cleanly without raw enum error exposure
  const invalidRes = CreateEmployeeSchema.safeParse({
    employeeCode: "EMP-001",
    firstName: "John",
    lastName: "Doe",
    workEmail: "john@company.com",
    dateOfJoining: "2026-01-15",
    departmentId: VALID_ID_1,
    designationId: VALID_ID_2,
    branchId: VALID_ID_3,
    employmentType: "freelance_temp",
  });
  assert.equal(invalidRes.success, false);
  if (!invalidRes.success) {
    const empIssue = invalidRes.error.issues.find(
      (issue: { path: PropertyKey[] }) => issue.path[0] === "employmentType",
    );
    assert.equal(empIssue?.message, "Please select a valid employment type.");
  }

  // All supported employment types pass
  for (const validType of ["full_time", "part_time", "contract", "intern"]) {
    const validRes = CreateEmployeeSchema.safeParse({
      employeeCode: "EMP-001",
      firstName: "John",
      lastName: "Doe",
      workEmail: "john@company.com",
      dateOfJoining: "2026-01-15",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: validType,
    });
    assert.equal(validRes.success, true);
  }

  // Partial update preserves optionality and rejects blanking employmentType
  assert.equal(
    UpdateEmployeeSchema.safeParse({ firstName: "Updated" }).success,
    true,
  );
  assert.equal(
    UpdateEmployeeSchema.safeParse({ employmentType: "" }).success,
    false,
  );
  assert.equal(
    UpdateEmployeeSchema.safeParse({ employmentType: "contract" }).success,
    true,
  );

  // EmployeeFormModal starts empty in create mode, has placeholder option, and preserves edit mode value
  const modalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  const helpersSrc = readSrc(
    "src/features/hr/employees/employeeFormHelpers.ts",
  );
  assert.ok(modalSrc.includes("buildEmployeeFormDefaultValues"));
  assert.ok(helpersSrc.includes('employmentType: ""'));
  assert.ok(helpersSrc.includes("employmentType: employee.employmentType"));
  assert.ok(
    modalSrc.includes('<option value="">Select employment type...</option>'),
  );
  assert.ok(modalSrc.includes("error={errors.employmentType?.message}"));
});

test("9. Employee Code mandatory entry, flexible normalization/validation, immutability, error mapping, and UI integration", () => {
  // Missing, null, empty, or whitespace-only employeeCode is rejected
  for (const blankVal of [undefined, null, "", "   "]) {
    const parsed = CreateEmployeeSchema.safeParse({
      ...(blankVal !== undefined ? { employeeCode: blankVal } : {}),
      firstName: "Aarav",
      lastName: "Mehta",
      workEmail: "aarav.mehta@company.com",
      dateOfJoining: "2026-03-01",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: "full_time",
    });
    assert.equal(parsed.success, false);
    if (!parsed.success) {
      assert.ok(parsed.error.issues.some((i) => i.path[0] === "employeeCode"));
    }
  }

  // Valid custom codes covering WEB/2026/06 and all company-approved formats trim/uppercase cleanly
  const customCases: Array<[string, string]> = [
    ["  web/2026/06  ", "WEB/2026/06"],
    ["WEB/2026/056", "WEB/2026/056"],
    ["sms-001", "SMS-001"],
    ["emp001", "EMP001"],
    ["noida_hr_001", "NOIDA_HR_001"],
    ["staff.001", "STAFF.001"],
  ];
  for (const [rawCode, expectedCode] of customCases) {
    const customParsed = CreateEmployeeSchema.safeParse({
      employeeCode: rawCode,
      firstName: "Aarav",
      lastName: "Mehta",
      workEmail: "aarav.mehta@company.com",
      dateOfJoining: "2026-03-01",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: "full_time",
    });
    assert.equal(customParsed.success, true);
    if (customParsed.success) {
      assert.equal(customParsed.data.employeeCode, expectedCode);
      const payload = buildCreateEmployeePayload(customParsed.data);
      assert.equal(payload.employeeCode, expectedCode);
    }
  }

  // Invalid codes fail validation without silent mutation
  for (const badCode of [
    "EMP 001",
    "EMP\t001",
    "/WEB/01",
    "WEB/01/",
    "EMP@01",
    "-EMP01",
    "X".repeat(31),
  ]) {
    const badParsed = CreateEmployeeSchema.safeParse({
      employeeCode: badCode,
      firstName: "Aarav",
      lastName: "Mehta",
      workEmail: "aarav.mehta@company.com",
      dateOfJoining: "2026-03-01",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: "full_time",
    });
    assert.equal(badParsed.success, false);
    if (!badParsed.success) {
      assert.ok(
        badParsed.error.issues.some((i) => i.path[0] === "employeeCode"),
      );
    }
  }

  // Edit form schema omits employeeCode cleanly so existing records can be edited without re-validating code
  assert.equal(
    EmployeeFormEditSchema.safeParse({
      firstName: "Aarav",
      lastName: "Mehta",
      workEmail: "aarav.mehta@company.com",
      dateOfJoining: "2026-03-01",
      departmentId: VALID_ID_1,
      designationId: VALID_ID_2,
      branchId: VALID_ID_3,
      employmentType: "full_time",
    }).success,
    true,
  );

  // UpdateEmployeeSchema and buildUpdateEmployeePayload reject employeeCode
  const updateWithCode = UpdateEmployeeSchema.safeParse({
    firstName: "Updated",
    employeeCode: "NEW-999",
  });
  assert.equal(updateWithCode.success, false);
  assert.deepEqual(buildUpdateEmployeePayload({ firstName: "Updated" }), {
    firstName: "Updated",
  });

  // Error mapper handles 400 validation issue & 409 duplicate conflict inline on employeeCode
  const dupCodeErr = new ApiError({
    status: 409,
    message: "Employee code already exists",
  });
  const mappedDup = mapEmployeeSubmissionError(dupCodeErr);
  assert.deepEqual(mappedDup.fieldErrors, {
    employeeCode: "An employee with this employee code already exists.",
  });
  assert.equal(mappedDup.toastError, null);

  const invalidCodeApiErr = new ApiError({
    status: 400,
    message: "Request validation failed",
    details: {
      error: {
        code: "VALIDATION_ERROR",
        details: [
          {
            field: "employeeCode",
            message:
              "Employee code may only contain letters, numbers, and hyphens",
          },
        ],
      },
    },
  });
  const mappedApiInvalid = mapEmployeeSubmissionError(invalidCodeApiErr);
  assert.deepEqual(mappedApiInvalid.fieldErrors, {
    employeeCode:
      "Employee code may only contain letters, numbers, and hyphens",
  });
  assert.equal(mappedApiInvalid.toastError, null);

  // Form, navigation & directory UI checks
  const modalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );
  assert.ok(modalSrc.includes('label="Employee Code"'));
  assert.ok(modalSrc.includes('placeholder="Enter employee code"'));
  assert.ok(
    modalSrc.includes(
      'description="Enter the unique employee code assigned by your organization."',
    ),
  );
  assert.equal(modalSrc.includes("getEmployeeCodeSettingsTeams"), false);
  assert.ok(modalSrc.includes("readOnly"));
  assert.ok(modalSrc.includes("value={editingEmployee.employeeCode}"));
  assert.ok(modalSrc.includes("buildEmployeeFormDefaultValues"));
  assert.ok(modalSrc.includes("parseEmployeeFormSubmitValues"));
  assert.ok(modalSrc.includes("buildEditEmployeeSubmissionPayload"));
  assert.ok(modalSrc.includes('unregister("employeeCode")'));
  assert.ok(modalSrc.includes("handleSubmit(onValidSubmit, onInvalidSubmit)"));
  assert.ok(modalSrc.includes('role="alert"'));
  assert.ok(modalSrc.includes("Unavailable Manager"));
  assert.ok(
    readSrc("src/features/hr/employees/employeeFormHelpers.ts").includes(
      "delete updatableValues.employeeCode",
    ),
  );

  const sidebarSrc = readSrc("src/components/layout/AppSidebar.tsx");
  assert.equal(sidebarSrc.includes("/hr/settings/employee-code"), false);
  assert.equal(getRoutePermissionRule("/hr/settings/employee-code"), null);

  const directorySrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(directorySrc.includes("e.employeeCode"));
  assert.ok(directorySrc.includes("activeDetailEmp.employeeCode"));
});

test("12. Edit Employee defaults, zodResolver, submit payload, switching employees, and error handling", async () => {
  const empA = {
    id: VALID_ID_1,
    userId: null,
    employeeCode: "SMS/2026/08",
    firstName: "Disha",
    lastName: "Tiwari",
    workEmail: "disha@smpl.com",
    dateOfJoining: "2026-04-01T00:00:00.000Z",
    departmentId: VALID_ID_2,
    designationId: VALID_ID_3,
    branchId: VALID_ID_4,
    teamId: VALID_ID_2,
    reportingManagerId: VALID_ID_3,
    employmentType: "full_time" as const,
    employmentStatus: "active" as const,
    onboardingStatus: "completed" as const,
    skills: [],
    certifications: [],
    isRemoteAllowed: false,
  };

  const empB = {
    ...empA,
    id: VALID_ID_2,
    employeeCode: "WEB/2026/12",
    firstName: "Aarav",
    lastName: "Mehta",
    workEmail: "aarav@smpl.com",
    teamId: null,
    reportingManagerId: null,
    isRemoteAllowed: true,
  };

  // 1. Edit defaults omit `employeeCode` so strict EmployeeFormEditSchema passes zodResolver
  const defaultsA = buildEmployeeFormDefaultValues(empA);
  assert.equal("employeeCode" in defaultsA, false);
  assert.equal(defaultsA.dateOfJoining, "2026-04-01");

  const editResolver = zodResolver(EmployeeFormEditSchema);
  const resolvedValid = await editResolver(
    defaultsA as never,
    undefined,
    { fields: {}, shouldUseNativeValidation: false } as never,
  );
  assert.deepEqual(resolvedValid.errors, {});
  assert.equal((resolvedValid.values as { firstName: string }).firstName, "Disha");

  // Switching to another employee builds fresh defaults cleanly
  const defaultsB = buildEmployeeFormDefaultValues(empB);
  assert.equal("employeeCode" in defaultsB, false);
  assert.equal(defaultsB.firstName, "Aarav");
  assert.equal(defaultsB.teamId, undefined);
  assert.equal(defaultsB.reportingManagerId, undefined);
  assert.equal(defaultsB.isRemoteAllowed, true);

  // 2. Submit parsing branches by mode (Edit uses EmployeeFormEditSchema; Create uses CreateEmployeeSchema)
  const parsedEdit = parseEmployeeFormSubmitValues(empA, {
    ...defaultsA,
    lastName: "Tiwari Updated",
    teamId: undefined,
    reportingManagerId: undefined,
    isRemoteAllowed: true,
  });
  assert.equal(parsedEdit.mode, "edit");
  assert.equal("employeeCode" in parsedEdit.values, false);

  const editPayload = buildEditEmployeeSubmissionPayload(empA, parsedEdit.values);
  assert.equal("employeeCode" in editPayload, false);
  assert.equal(editPayload.lastName, "Tiwari Updated");
  assert.equal(editPayload.teamId, null);
  assert.equal(editPayload.reportingManagerId, null);
  assert.equal(editPayload.isRemoteAllowed, true);

  // Create mode still enforces employeeCode and strips empty optional IDs
  assert.throws(() =>
    parseEmployeeFormSubmitValues(null, buildEmployeeFormDefaultValues(null)),
  );
  const parsedCreate = parseEmployeeFormSubmitValues(null, {
    ...buildEmployeeFormDefaultValues(null),
    employeeCode: "sms/2026/99",
    firstName: "Neha",
    lastName: "Kapoor",
    workEmail: "Neha@Company.com",
    dateOfJoining: "2026-05-01",
    departmentId: VALID_ID_2,
    designationId: VALID_ID_3,
    branchId: VALID_ID_4,
    employmentType: "full_time",
  });
  assert.equal(parsedCreate.mode, "create");
  const createPayload = buildCreateEmployeeSubmissionPayload(parsedCreate.values);
  assert.equal(createPayload.employeeCode, "SMS/2026/99");
  assert.equal(createPayload.workEmail, "neha@company.com");

  // 3. Invalid edit fails zodResolver & never produces a valid submit parse
  const resolvedInvalid = await editResolver(
    { ...defaultsA, firstName: " ", workEmail: "bad-email" } as never,
    undefined,
    { fields: {}, shouldUseNativeValidation: false } as never,
  );
  assert.ok("firstName" in resolvedInvalid.errors);
  assert.ok("workEmail" in resolvedInvalid.errors);
  assert.throws(() =>
    parseEmployeeFormSubmitValues(empA, { ...defaultsA, firstName: "" }),
  );

  // 4. Error mapping & unmapped banner extraction
  const dupEmailMapped = mapEmployeeSubmissionError(
    new ApiError({ status: 409, message: "Work email already exists" }),
  );
  assert.deepEqual(dupEmailMapped.fieldErrors, {
    workEmail: "An employee with this work email already exists.",
  });
  assert.equal(dupEmailMapped.toastError, null);
  assert.equal(
    getFirstUnmappedFormError(
      {
        root: { type: "validate", message: "Form validation failed" },
      } as Parameters<typeof getFirstUnmappedFormError>[0],
      true,
    ),
    "Form validation failed",
  );
  assert.equal(
    getFirstUnmappedFormError(
      { employeeCode: { type: "manual", message: "Immutable employee code" } },
      true,
    ),
    "Immutable employee code",
  );

  // 5. Save Changes triggers PATCH /api/v1/employees/:id once without employeeCode
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body: string | null }> =
    [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : null;
    requests.push({ url, method, body });
    return jsonResponse({
      success: true,
      data: {
        ...empA,
        lastName: "Tiwari Updated",
        teamId: null,
        reportingManagerId: null,
        isRemoteAllowed: true,
      },
    });
  }) as typeof fetch;

  try {
    const updatedEmp = await updateEmployee(empA.id, editPayload);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, "PATCH");
    assert.ok(requests[0].url.endsWith(`/api/v1/employees/${empA.id}`));
    const sentJson = JSON.parse(requests[0].body ?? "{}");
    assert.equal("employeeCode" in sentJson, false);
    assert.equal(sentJson.lastName, "Tiwari Updated");
    assert.equal(sentJson.teamId, null);
    assert.equal(sentJson.reportingManagerId, null);
    assert.equal(updatedEmp.employeeCode, "SMS/2026/08");
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 6. Double-submit lock, modal open-on-failure, and read-only employeeCode guards remain wired
  const modalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  ).replace(/\r\n/g, "\n");
  assert.ok(modalSrc.includes("if (submitLockRef.current || saveMutation.isPending)"));
  assert.ok(modalSrc.includes("disabled={isBusy || isLoadingOptions}"));
  assert.ok(modalSrc.includes("await saveMutation.mutateAsync(submission)"));
  assert.ok(modalSrc.includes("onClose();\n    },\n  });"));
});
