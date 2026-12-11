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
  CreateDesignationSchema,
  UpdateDesignationSchema,
  UpdateDesignationStatusSchema,
  DESIGNATION_NAME_MAX_LENGTH,
  DESIGNATION_DESCRIPTION_MAX_LENGTH,
} = await import("../src/schemas/designation.schema.ts");

const {
  listDesignations,
  getAllDesignations,
  getDesignationById,
  createDesignation,
  updateDesignation,
  updateDesignationStatus,
  deleteDesignation,
  buildCreateDesignationPayload,
  buildUpdateDesignationPayload,
  designationKeys,
  invalidateDesignationQueries,
} = await import("../src/features/hr/designations/designationsService.ts");

const { getDesignationsList } =
  await import("../src/features/dashboard/dashboardService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { mapDesignationSubmissionError } =
  await import("../src/features/hr/designations/designationErrorMapper.ts");

const DESIG_ID_1 = "65b1c9e8d4a3e2f1a8b9c1d1";
const DESIG_ID_2 = "65b1c9e8d4a3e2f1a8b9c1d2";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Designation Zod schemas enforce backend DTO rules and reject unknown properties", () => {
  const validCreate = CreateDesignationSchema.safeParse({
    name: "  Senior Software Engineer  ",
    description: "  Builds core backend and frontend systems  ",
  });
  assert.equal(validCreate.success, true);
  if (validCreate.success) {
    assert.equal(validCreate.data.name, "Senior Software Engineer");
    assert.equal(
      validCreate.data.description,
      "Builds core backend and frontend systems",
    );
  }

  // Required and whitespace-only checks
  assert.equal(CreateDesignationSchema.safeParse({}).success, false);
  const blankName = CreateDesignationSchema.safeParse({ name: "   " });
  assert.equal(blankName.success, false);
  if (!blankName.success) {
    assert.equal(
      blankName.error.issues[0]?.message,
      "Designation name is required",
    );
  }

  // Max length violations
  assert.equal(
    CreateDesignationSchema.safeParse({
      name: "x".repeat(DESIGNATION_NAME_MAX_LENGTH + 1),
    }).success,
    false,
  );
  assert.equal(
    CreateDesignationSchema.safeParse({
      name: "Engineer",
      description: "y".repeat(DESIGNATION_DESCRIPTION_MAX_LENGTH + 1),
    }).success,
    false,
  );

  // Unknown fields (including phantom title/code/departmentId) rejected
  for (const extra of [
    { departmentId: DESIG_ID_1 },
    { title: "Engineer" },
    { code: "ENG" },
    { isActive: true },
  ]) {
    assert.equal(
      CreateDesignationSchema.safeParse({ name: "Engineer", ...extra }).success,
      false,
    );
  }

  // Partial update & clear description semantics
  assert.equal(
    UpdateDesignationSchema.safeParse({ name: "Principal Engineer" }).success,
    true,
  );
  assert.equal(
    UpdateDesignationSchema.safeParse({ description: "" }).success,
    true,
  );
  assert.equal(UpdateDesignationSchema.safeParse({}).success, true);

  // Status schema
  assert.equal(
    UpdateDesignationStatusSchema.safeParse({ isActive: "true" }).success,
    false,
  );
  assert.equal(
    UpdateDesignationStatusSchema.safeParse({ isActive: false }).success,
    true,
  );

  assert.deepEqual(
    buildCreateDesignationPayload({ name: " QA Lead ", description: "   " }),
    { name: "QA Lead" },
  );
  assert.deepEqual(buildUpdateDesignationPayload({ description: "" }), {
    description: "",
  });
});

test("2. designationsService enforces exact routes, methods, pagination, active lookup, and error propagation", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body: string | null }> =
    [];

  globalThis.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : null;
    requests.push({ url, method, body });

    if (url.includes("/designations/error-409")) {
      return jsonResponse(
        {
          success: false,
          error: {
            code: "RESOURCE_ALREADY_EXISTS",
            message: "Designation with this name already exists",
          },
        },
        409,
      );
    }

    if (url.includes("/designations/error-403")) {
      return jsonResponse(
        { success: false, error: { code: "FORBIDDEN", message: "Forbidden" } },
        403,
      );
    }

    if (url.includes(`/designations/${DESIG_ID_1}/status`)) {
      return jsonResponse({
        success: true,
        data: {
          id: DESIG_ID_1,
          name: "Senior Software Engineer",
          description: "Core R&D",
          isActive: false,
        },
      });
    }

    if (url.includes(`/designations/${DESIG_ID_1}`) && method === "PATCH") {
      return jsonResponse({
        success: true,
        data: {
          id: DESIG_ID_1,
          name: "Staff Software Engineer",
          description: "Core R&D",
          isActive: true,
        },
      });
    }

    if (url.includes(`/designations/${DESIG_ID_1}`) && method === "GET") {
      return jsonResponse({
        success: true,
        data: {
          _id: DESIG_ID_1,
          name: "Senior Software Engineer",
          description: "Core R&D",
          isActive: true,
        },
      });
    }

    if (url.includes(`/designations/${DESIG_ID_1}`) && method === "DELETE") {
      return jsonResponse({
        success: true,
        message: "Designation successfully deleted",
      });
    }

    if (method === "POST" && url.endsWith("/api/v1/designations")) {
      return jsonResponse(
        {
          success: true,
          data: {
            id: DESIG_ID_2,
            name: "HR Business Partner",
            description: "People Ops",
            isActive: true,
          },
        },
        201,
      );
    }

    if (url.includes("limit=100") && url.includes("page=2")) {
      return jsonResponse({
        success: true,
        data: [{ id: DESIG_ID_2, name: "Tech Lead", isActive: true }],
        meta: { page: 2, limit: 100, total: 101, totalPages: 2 },
      });
    }

    if (url.includes("limit=100")) {
      return jsonResponse({
        success: true,
        data: [
          { id: DESIG_ID_1, name: "Senior Software Engineer", isActive: true },
        ],
        meta: { page: 1, limit: 100, total: 101, totalPages: 2 },
      });
    }

    return jsonResponse({
      success: true,
      data: [
        {
          id: DESIG_ID_1,
          name: "Senior Software Engineer",
          description: "Core R&D",
          isActive: true,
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
    // 1. Server-side search, status filter & pagination
    const listRes = await listDesignations({
      search: "  Senior ",
      isActive: true,
      page: 2,
      limit: 10,
    });
    const listReq = requests.at(-1)!;
    assert.equal(listReq.method, "GET");
    assert.ok(listReq.url.includes("/api/v1/designations?"));
    assert.ok(listReq.url.includes("search=Senior"));
    assert.ok(listReq.url.includes("isActive=true"));
    assert.ok(listReq.url.includes("page=2"));
    assert.ok(listReq.url.includes("limit=10"));
    assert.equal(listRes.meta.total, 12);

    // 2. Multi-page active lookup
    const activeDesigs = await getAllDesignations(true);
    assert.deepEqual(
      activeDesigs.map((d) => d.id),
      [DESIG_ID_1, DESIG_ID_2],
    );

    // 3. Get details
    const detail = await getDesignationById(DESIG_ID_1);
    assert.equal(detail.id, DESIG_ID_1);
    assert.equal(detail.name, "Senior Software Engineer");

    // 4. Create
    const created = await createDesignation({
      name: " HR Business Partner ",
      description: " People Ops ",
    });
    const createReq = requests.at(-1)!;
    assert.equal(createReq.method, "POST");
    assert.ok(createReq.url.endsWith("/api/v1/designations"));
    assert.deepEqual(JSON.parse(createReq.body!), {
      name: "HR Business Partner",
      description: "People Ops",
    });
    assert.equal(created.id, DESIG_ID_2);

    // 5. Partial update
    const updated = await updateDesignation(DESIG_ID_1, {
      name: "Staff Software Engineer",
    });
    const patchReq = requests.at(-1)!;
    assert.equal(patchReq.method, "PATCH");
    assert.ok(patchReq.url.endsWith(`/api/v1/designations/${DESIG_ID_1}`));
    assert.deepEqual(JSON.parse(patchReq.body!), {
      name: "Staff Software Engineer",
    });
    assert.equal(updated.name, "Staff Software Engineer");

    // 6. Status toggle
    const deactivated = await updateDesignationStatus(DESIG_ID_1, false);
    const statusReq = requests.at(-1)!;
    assert.equal(statusReq.method, "PATCH");
    assert.ok(
      statusReq.url.endsWith(`/api/v1/designations/${DESIG_ID_1}/status`),
    );
    assert.deepEqual(JSON.parse(statusReq.body!), { isActive: false });
    assert.equal(deactivated.isActive, false);

    // 7. Delete
    await deleteDesignation(DESIG_ID_1);
    const deleteReq = requests.at(-1)!;
    assert.equal(deleteReq.method, "DELETE");
    assert.ok(deleteReq.url.endsWith(`/api/v1/designations/${DESIG_ID_1}`));

    // 8. Errors propagate
    await assert.rejects(
      () => getDesignationById("error-409"),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );
    await assert.rejects(
      () => getDesignationById("error-403"),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    // 9. dashboardService wrapper delegates
    const compatList = await getDesignationsList(true);
    assert.equal(compatList.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. mapDesignationSubmissionError & query invalidation follow strict inline/toast and cache rules", async () => {
  const conflictErr = new ApiError({
    status: 409,
    message: "Designation with this name already exists",
  });
  const mappedConflict = mapDesignationSubmissionError(conflictErr);
  assert.deepEqual(mappedConflict.fieldErrors, {
    name: "A designation with this name already exists.",
  });
  assert.equal(mappedConflict.toastError, null);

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
            message: "description must be shorter than or equal to 500 characters",
          },
          { path: "departmentId", message: "property departmentId should not exist" },
        ],
      },
    },
  });
  const mappedVal = mapDesignationSubmissionError(valErr);
  assert.deepEqual(mappedVal.fieldErrors, {
    name: "Designation name is required.",
    description: "Description cannot exceed 500 characters.",
  });
  assert.equal(mappedVal.toastError, null);

  const err500 = new ApiError({ status: 500, message: "Internal server error" });
  assert.equal(mapDesignationSubmissionError(err500).toastError?.title, "Server error");

  const invalidated: unknown[] = [];
  await invalidateDesignationQueries({
    invalidateQueries: async (opts: { queryKey?: unknown }) => {
      invalidated.push(opts.queryKey);
    },
  } as never);
  assert.deepEqual(invalidated, [
    designationKeys.all,
    ["designations-active"],
  ]);
});

test("4. Designations UI satisfies permissions, server pagination, confirmation, and contract invariants", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/designations/page.tsx");
  const confirmSrc = readSrc(
    "src/features/hr/designations/components/DesignationConfirmModal.tsx",
  );
  const modalSrc = readSrc(
    "src/features/hr/designations/components/DesignationFormModal.tsx",
  );

  assert.ok(pageSrc.includes('hasPermission("designations.view")'));
  assert.ok(pageSrc.includes('hasPermission("designations.create")'));
  assert.ok(pageSrc.includes('hasPermission("designations.edit")'));
  assert.ok(pageSrc.includes('hasPermission("designations.delete")'));

  assert.ok(pageSrc.includes("totalCount={totalCount}"));
  assert.ok(pageSrc.includes("onPageChange="));
  assert.ok(pageSrc.includes("onPageSizeChange="));
  assert.ok(pageSrc.includes("Unable to load designations"));
  assert.ok(pageSrc.includes("Retry"));

  assert.equal(pageSrc.includes("confirm("), false);
  assert.ok(confirmSrc.includes("Deactivate Designation"));
  assert.ok(confirmSrc.includes("Delete Designation"));

  // No phantom departmentId, title, or code inputs in Designations UI
  assert.equal(modalSrc.includes("departmentId"), false);
});
