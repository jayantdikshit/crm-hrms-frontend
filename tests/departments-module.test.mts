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
  CreateDepartmentSchema,
  UpdateDepartmentSchema,
  UpdateDepartmentStatusSchema,
  DEPARTMENT_NAME_MAX_LENGTH,
  DEPARTMENT_DESCRIPTION_MAX_LENGTH,
} = await import("../src/schemas/department.schema.ts");

const {
  listDepartments,
  getAllDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  updateDepartmentStatus,
  deleteDepartment,
  buildCreateDepartmentPayload,
  buildUpdateDepartmentPayload,
  departmentKeys,
  invalidateDepartmentQueries,
} = await import("../src/features/hr/departments/departmentsService.ts");

const { getDepartmentsList } =
  await import("../src/features/dashboard/dashboardService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { mapDepartmentSubmissionError } =
  await import("../src/features/hr/departments/departmentErrorMapper.ts");

const DEPT_ID_1 = "65b1c9e8d4a3e2f1a8b9c0d1";
const DEPT_ID_2 = "65b1c9e8d4a3e2f1a8b9c0d2";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Department Zod schemas validate DTO rules, lengths, whitespace, partial updates, and reject unknown properties", () => {
  // Valid create with trimming
  const validCreate = CreateDepartmentSchema.safeParse({
    name: "  Engineering  ",
    description: "  Core software engineering  ",
  });
  assert.equal(validCreate.success, true);
  if (validCreate.success) {
    assert.equal(validCreate.data.name, "Engineering");
    assert.equal(validCreate.data.description, "Core software engineering");
  }

  // Missing or whitespace-only name fails
  assert.equal(CreateDepartmentSchema.safeParse({}).success, false);
  const blankName = CreateDepartmentSchema.safeParse({ name: "    " });
  assert.equal(blankName.success, false);
  if (!blankName.success) {
    assert.equal(
      blankName.error.issues[0]?.message,
      "Department name is required",
    );
  }

  // Max-length enforcement
  assert.equal(
    CreateDepartmentSchema.safeParse({
      name: "a".repeat(DEPARTMENT_NAME_MAX_LENGTH + 1),
    }).success,
    false,
  );
  assert.equal(
    CreateDepartmentSchema.safeParse({
      name: "Engineering",
      description: "d".repeat(DEPARTMENT_DESCRIPTION_MAX_LENGTH + 1),
    }).success,
    false,
  );

  // Unknown properties rejected (including phantom code field)
  for (const extra of [
    { code: "ENG" },
    { isActive: true },
    { employeeCount: 10 },
  ]) {
    assert.equal(
      CreateDepartmentSchema.safeParse({ name: "Engineering", ...extra })
        .success,
      false,
    );
  }

  // Valid partial updates (including description clearing & partial name-only)
  assert.equal(
    UpdateDepartmentSchema.safeParse({ name: "Platform Engineering" }).success,
    true,
  );
  assert.equal(
    UpdateDepartmentSchema.safeParse({ description: "" }).success,
    true,
  );
  assert.equal(UpdateDepartmentSchema.safeParse({}).success, true);

  // Invalid types rejected
  assert.equal(CreateDepartmentSchema.safeParse({ name: 123 }).success, false);
  assert.equal(
    UpdateDepartmentStatusSchema.safeParse({ isActive: "true" }).success,
    false,
  );
  assert.equal(
    UpdateDepartmentStatusSchema.safeParse({ isActive: true }).success,
    true,
  );

  // Strict payload builders strip empty description on create, preserve "" on update
  assert.deepEqual(
    buildCreateDepartmentPayload({ name: " Finance ", description: "   " }),
    { name: "Finance" },
  );
  assert.deepEqual(buildUpdateDepartmentPayload({ description: "" }), {
    description: "",
  });
});

test("2. departmentsService enforces exact backend endpoints, methods, query params, multi-page lookup, and error propagation", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body: string | null }> =
    [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : null;
    requests.push({ url, method, body });

    if (url.includes("/departments/error-409")) {
      return jsonResponse(
        {
          success: false,
          error: {
            code: "RESOURCE_ALREADY_EXISTS",
            message: "Department with this name already exists",
          },
        },
        409,
      );
    }

    if (url.includes("/departments/error-403")) {
      return jsonResponse(
        { success: false, error: { code: "FORBIDDEN", message: "Forbidden" } },
        403,
      );
    }

    if (url.includes(`/departments/${DEPT_ID_1}/status`)) {
      return jsonResponse({
        success: true,
        data: {
          id: DEPT_ID_1,
          name: "Engineering",
          description: "Core R&D",
          isActive: false,
          createdAt: "2026-01-10T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      });
    }

    if (url.includes(`/departments/${DEPT_ID_1}`) && method === "PATCH") {
      return jsonResponse({
        success: true,
        data: {
          id: DEPT_ID_1,
          name: "Platform Engineering",
          description: "Core R&D",
          isActive: true,
        },
      });
    }

    if (url.includes(`/departments/${DEPT_ID_1}`) && method === "GET") {
      return jsonResponse({
        success: true,
        data: {
          _id: DEPT_ID_1,
          name: "Engineering",
          description: "Core R&D",
          isActive: true,
          createdAt: "2026-01-10T00:00:00.000Z",
        },
      });
    }

    if (url.includes(`/departments/${DEPT_ID_1}`) && method === "DELETE") {
      return jsonResponse({
        success: true,
        message: "Department successfully deleted",
      });
    }

    if (method === "POST" && url.endsWith("/api/v1/departments")) {
      return jsonResponse(
        {
          success: true,
          data: {
            id: DEPT_ID_2,
            name: "People Operations",
            description: "HR & Talent",
            isActive: true,
          },
        },
        201,
      );
    }

    if (url.includes("limit=100") && url.includes("page=2")) {
      return jsonResponse({
        success: true,
        data: [{ id: DEPT_ID_2, name: "Sales", isActive: true }],
        meta: { page: 2, limit: 100, total: 101, totalPages: 2 },
      });
    }

    if (url.includes("limit=100")) {
      return jsonResponse({
        success: true,
        data: [{ id: DEPT_ID_1, name: "Engineering", isActive: true }],
        meta: { page: 1, limit: 100, total: 101, totalPages: 2 },
      });
    }

    return jsonResponse({
      success: true,
      data: [
        {
          id: DEPT_ID_1,
          name: "Engineering",
          description: "Core R&D",
          isActive: true,
        },
      ],
      meta: {
        page: 2,
        limit: 10,
        total: 15,
        totalPages: 2,
        hasNextPage: false,
        hasPreviousPage: true,
      },
    });
  }) as typeof fetch;

  try {
    // 1. Server-side search, filter, pagination serialization
    const listRes = await listDepartments({
      search: "  Eng ",
      isActive: true,
      page: 2,
      limit: 10,
    });
    const listReq = requests.at(-1)!;
    assert.equal(listReq.method, "GET");
    assert.ok(listReq.url.includes("/api/v1/departments?"));
    assert.ok(listReq.url.includes("search=Eng"));
    assert.ok(listReq.url.includes("isActive=true"));
    assert.ok(listReq.url.includes("page=2"));
    assert.ok(listReq.url.includes("limit=10"));
    assert.equal(listRes.data.length, 1);
    assert.equal(listRes.meta.total, 15);
    assert.equal(listRes.meta.totalPages, 2);

    // 2. getAllDepartments collects remaining pages cleanly (> 100 records)
    const allDepts = await getAllDepartments(true);
    assert.equal(allDepts.length, 2);
    assert.deepEqual(
      allDepts.map((d) => d.id),
      [DEPT_ID_1, DEPT_ID_2],
    );

    // 3. Details lookup
    const detail = await getDepartmentById(DEPT_ID_1);
    assert.equal(detail.id, DEPT_ID_1);
    assert.equal(detail.name, "Engineering");

    // 4. Create department sends strict CreateDepartmentDto without code
    const created = await createDepartment({
      name: "  People Operations ",
      description: " HR & Talent ",
    });
    const createReq = requests.at(-1)!;
    assert.equal(createReq.method, "POST");
    assert.ok(createReq.url.endsWith("/api/v1/departments"));
    assert.deepEqual(JSON.parse(createReq.body!), {
      name: "People Operations",
      description: "HR & Talent",
    });
    assert.equal(created.id, DEPT_ID_2);

    // 5. Partial update sends only provided fields
    const updated = await updateDepartment(DEPT_ID_1, {
      name: "Platform Engineering",
    });
    const patchReq = requests.at(-1)!;
    assert.equal(patchReq.method, "PATCH");
    assert.ok(patchReq.url.endsWith(`/api/v1/departments/${DEPT_ID_1}`));
    assert.deepEqual(JSON.parse(patchReq.body!), {
      name: "Platform Engineering",
    });
    assert.equal(updated.name, "Platform Engineering");

    // 6. Status toggle hits PATCH /departments/:id/status
    const deactivated = await updateDepartmentStatus(DEPT_ID_1, false);
    const statusReq = requests.at(-1)!;
    assert.equal(statusReq.method, "PATCH");
    assert.ok(
      statusReq.url.endsWith(`/api/v1/departments/${DEPT_ID_1}/status`),
    );
    assert.deepEqual(JSON.parse(statusReq.body!), { isActive: false });
    assert.equal(deactivated.isActive, false);

    // 7. Delete hits DELETE /departments/:id
    await deleteDepartment(DEPT_ID_1);
    const deleteReq = requests.at(-1)!;
    assert.equal(deleteReq.method, "DELETE");
    assert.ok(deleteReq.url.endsWith(`/api/v1/departments/${DEPT_ID_1}`));

    // 8. Errors propagate cleanly (never swallowed by canonical service)
    await assert.rejects(
      () => getDepartmentById("error-409"),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );
    await assert.rejects(
      () => getDepartmentById("error-403"),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    // 9. dashboardService wrapper delegates and gracefully degrades when requested
    const compatDepts = await getDepartmentsList(false);
    assert.equal(compatDepts.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. mapDepartmentSubmissionError maps 409 duplicates and field errors inline and protects toasts", async () => {
  // 409 Duplicate -> mapped inline to name field, no duplicate toast
  const conflictErr = new ApiError({
    status: 409,
    message: "Department with this name already exists",
  });
  const mappedConflict = mapDepartmentSubmissionError(conflictErr);
  assert.deepEqual(mappedConflict.fieldErrors, {
    name: "A department with this name already exists.",
  });
  assert.equal(mappedConflict.toastError, null);

  // Validation array -> mapped inline to name & description
  const valErr = new ApiError({
    status: 400,
    message: "Request validation failed",
    details: {
      error: {
        code: "VALIDATION_ERROR",
        details: [
          { field: "name", message: "name should not be empty" },
          {
            path: "description",
            message:
              "description must be shorter than or equal to 500 characters",
          },
          { path: "code", message: "property code should not exist" },
        ],
      },
    },
  });
  const mappedVal = mapDepartmentSubmissionError(valErr);
  assert.deepEqual(mappedVal.fieldErrors, {
    name: "Department name is required.",
    description: "Description cannot exceed 500 characters.",
  });
  assert.equal(mappedVal.toastError, null);

  // Network / 403 / 500 -> single user-friendly toast
  const err500 = new ApiError({
    status: 500,
    message: "Internal server error",
  });
  const mapped500 = mapDepartmentSubmissionError(err500);
  assert.deepEqual(mapped500.fieldErrors, {});
  assert.equal(mapped500.toastError?.title, "Server error");

  const err403 = new ApiError({ status: 403, message: "Forbidden" });
  const mapped403 = mapDepartmentSubmissionError(err403);
  assert.equal(mapped403.toastError?.title, "Permission required");

  // Query invalidation scopes strictly to department keys + dependent lookups
  const invalidated: unknown[] = [];
  await invalidateDepartmentQueries({
    invalidateQueries: async (opts: { queryKey?: unknown }) => {
      invalidated.push(opts.queryKey);
    },
  } as never);
  assert.deepEqual(invalidated, [
    departmentKeys.all,
    ["departments-active"],
    ["teams-departments"],
    ["attendance-departments"],
  ]);
});

test("4. Departments UI & services satisfy contract, permissions, confirmation, and no-code invariants", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/departments/page.tsx");
  const modalSrc = readSrc(
    "src/features/hr/departments/components/DepartmentFormModal.tsx",
  );
  const confirmSrc = readSrc(
    "src/features/hr/departments/components/DepartmentConfirmModal.tsx",
  );

  // Permission enforcement using canonical backend keys
  assert.ok(pageSrc.includes('hasPermission("departments.view")'));
  assert.ok(pageSrc.includes('hasPermission("departments.create")'));
  assert.ok(pageSrc.includes('hasPermission("departments.edit")'));
  assert.ok(pageSrc.includes('hasPermission("departments.delete")'));

  // Server-side search, status filtering, pagination, and error retry
  assert.ok(pageSrc.includes("totalCount={totalCount}"));
  assert.ok(pageSrc.includes("onPageChange="));
  assert.ok(pageSrc.includes("onPageSizeChange="));
  assert.ok(pageSrc.includes("Unable to load departments"));
  assert.ok(pageSrc.includes("Retry"));

  // Confirmation modal used for activate/deactivate & delete (no window.confirm)
  assert.equal(pageSrc.includes("confirm("), false);
  assert.ok(confirmSrc.includes("Deactivate Department"));
  assert.ok(confirmSrc.includes("Delete Department"));

  // No phantom `code` field anywhere in Departments UI or FormModal
  assert.equal(pageSrc.includes("Department Code"), false);
  assert.equal(modalSrc.includes("Department Code"), false);
});

test("5. OrganizationStructurePanel preserves empty description on edit and invalidates master query caches", () => {
  const panelSrc = readSrc(
    "src/features/dashboard/components/OrganizationStructurePanel.tsx",
  );
  assert.ok(panelSrc.includes("description: formDescription.trim()"));
  assert.equal(
    panelSrc.includes(
      "await updateDepartment(editItem.id, {\n            name: formName.trim(),\n            description: formDescription.trim() || undefined",
    ),
    false,
  );
  assert.ok(panelSrc.includes("invalidateDepartmentQueries(queryClient)"));
  assert.ok(panelSrc.includes("invalidateDesignationQueries(queryClient)"));
  assert.ok(panelSrc.includes("invalidateBranchQueries(queryClient)"));
});
