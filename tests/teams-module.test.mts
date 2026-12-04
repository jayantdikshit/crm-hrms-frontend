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
  CreateTeamSchema,
  UpdateTeamSchema,
  UpdateTeamStatusSchema,
  TEAM_NAME_MAX_LENGTH,
  TEAM_DESCRIPTION_MAX_LENGTH,
} = await import("../src/schemas/team.schema.ts");

const {
  listTeams,
  listTeamsByDepartment,
  getAllTeams,
  getTeamById,
  createTeam,
  updateTeam,
  updateTeamStatus,
  deleteTeam,
  buildCreateTeamPayload,
  buildUpdateTeamPayload,
  teamKeys,
  invalidateTeamQueries,
} = await import("../src/features/hr/teams/teamsService.ts");

const { getTeamsList } =
  await import("../src/features/dashboard/dashboardService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { mapTeamSubmissionError } =
  await import("../src/features/hr/teams/teamErrorMapper.ts");

const DEPT_ID_1 = "65b1c9e8d4a3e2f1a8b9c1a1";
const DEPT_ID_2 = "65b1c9e8d4a3e2f1a8b9c1a2";
const TEAM_ID_1 = "65b1c9e8d4a3e2f1a8b9c2b1";
const TEAM_ID_2 = "65b1c9e8d4a3e2f1a8b9c2b2";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Team Zod schemas enforce backend DTO rules, MongoId departmentId, and reject unknown properties", () => {
  const validCreate = CreateTeamSchema.safeParse({
    name: "  Platform Engineering  ",
    description: "  Owns core APIs and shared infrastructure  ",
    departmentId: `  ${DEPT_ID_1} `,
  });
  assert.equal(validCreate.success, true);
  if (validCreate.success) {
    assert.equal(validCreate.data.name, "Platform Engineering");
    assert.equal(
      validCreate.data.description,
      "Owns core APIs and shared infrastructure",
    );
    assert.equal(validCreate.data.departmentId, DEPT_ID_1);
  }

  // Required and whitespace-only checks
  assert.equal(CreateTeamSchema.safeParse({}).success, false);
  const blankName = CreateTeamSchema.safeParse({
    name: "   ",
    departmentId: DEPT_ID_1,
  });
  assert.equal(blankName.success, false);
  if (!blankName.success) {
    assert.equal(blankName.error.issues[0]?.message, "Team name is required");
  }

  // departmentId required and must be a 24-hex ObjectId
  const missingDept = CreateTeamSchema.safeParse({
    name: "Platform Engineering",
    departmentId: "",
  });
  assert.equal(missingDept.success, false);
  if (!missingDept.success) {
    assert.equal(
      missingDept.error.issues[0]?.message,
      "Please select a parent department",
    );
  }

  const invalidDept = CreateTeamSchema.safeParse({
    name: "Platform Engineering",
    departmentId: "dept-123",
  });
  assert.equal(invalidDept.success, false);
  if (!invalidDept.success) {
    assert.equal(
      invalidDept.error.issues[0]?.message,
      "Please select a valid parent department",
    );
  }

  // Max length violations
  assert.equal(
    CreateTeamSchema.safeParse({
      name: "x".repeat(TEAM_NAME_MAX_LENGTH + 1),
      departmentId: DEPT_ID_1,
    }).success,
    false,
  );
  assert.equal(
    CreateTeamSchema.safeParse({
      name: "Platform",
      departmentId: DEPT_ID_1,
      description: "y".repeat(TEAM_DESCRIPTION_MAX_LENGTH + 1),
    }).success,
    false,
  );

  // Unknown fields (managerId, teamLeadId, code, isActive) rejected
  for (const extra of [
    { managerId: DEPT_ID_1 },
    { teamLeadId: DEPT_ID_1 },
    { code: "PLAT" },
    { isActive: true },
  ]) {
    assert.equal(
      CreateTeamSchema.safeParse({
        name: "Platform",
        departmentId: DEPT_ID_1,
        ...extra,
      }).success,
      false,
    );
  }

  // Partial update & clear description semantics
  assert.equal(
    UpdateTeamSchema.safeParse({ name: "Core Infrastructure" }).success,
    true,
  );
  assert.equal(
    UpdateTeamSchema.safeParse({ departmentId: DEPT_ID_2 }).success,
    true,
  );
  assert.equal(
    UpdateTeamSchema.safeParse({ departmentId: "not-an-id" }).success,
    false,
  );
  assert.equal(UpdateTeamSchema.safeParse({ description: "" }).success, true);
  assert.equal(UpdateTeamSchema.safeParse({}).success, true);

  // Status schema
  assert.equal(
    UpdateTeamStatusSchema.safeParse({ isActive: "true" }).success,
    false,
  );
  assert.equal(
    UpdateTeamStatusSchema.safeParse({ isActive: false }).success,
    true,
  );

  assert.deepEqual(
    buildCreateTeamPayload({
      name: " Enterprise Sales ",
      description: "   ",
      departmentId: DEPT_ID_1,
    }),
    { name: "Enterprise Sales", departmentId: DEPT_ID_1 },
  );
  assert.deepEqual(buildUpdateTeamPayload({ description: "" }), {
    description: "",
  });
});

test("2. teamsService enforces exact routes, methods, department filter, pagination, lookups, and error propagation", async () => {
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

    if (url.includes("/teams/error-409")) {
      return jsonResponse(
        {
          success: false,
          error: {
            code: "RESOURCE_ALREADY_EXISTS",
            message:
              "A team with this name already exists in the selected department",
          },
        },
        409,
      );
    }

    if (url.includes("/teams/error-403")) {
      return jsonResponse(
        { success: false, error: { code: "FORBIDDEN", message: "Forbidden" } },
        403,
      );
    }

    if (url.includes(`/teams/${TEAM_ID_1}/status`)) {
      return jsonResponse({
        success: true,
        data: {
          id: TEAM_ID_1,
          name: "Platform Engineering",
          description: "Core R&D",
          departmentId: DEPT_ID_1,
          isActive: false,
        },
      });
    }

    if (url.includes(`/teams/${TEAM_ID_1}`) && method === "PATCH") {
      return jsonResponse({
        success: true,
        data: {
          id: TEAM_ID_1,
          name: "Core Platform",
          description: "Core R&D",
          departmentId: DEPT_ID_2,
          isActive: true,
        },
      });
    }

    if (url.includes(`/teams/${TEAM_ID_1}`) && method === "GET") {
      return jsonResponse({
        success: true,
        data: {
          _id: TEAM_ID_1,
          name: "Platform Engineering",
          description: "Core R&D",
          departmentId: { _id: DEPT_ID_1 },
          isActive: true,
        },
      });
    }

    if (url.includes(`/teams/${TEAM_ID_1}`) && method === "DELETE") {
      return jsonResponse({
        success: true,
        message: "Team deleted successfully",
      });
    }

    if (method === "POST" && url.endsWith("/api/v1/teams")) {
      return jsonResponse(
        {
          success: true,
          data: {
            id: TEAM_ID_2,
            name: "Inside Sales",
            description: "Inbound pipeline",
            departmentId: DEPT_ID_2,
            isActive: true,
          },
        },
        201,
      );
    }

    if (url.includes(`departmentId=${DEPT_ID_2}`)) {
      return jsonResponse({
        success: true,
        data: [
          {
            id: TEAM_ID_2,
            name: "Inside Sales",
            departmentId: DEPT_ID_2,
            isActive: true,
          },
        ],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      });
    }

    if (url.includes("limit=100") && url.includes("page=2")) {
      return jsonResponse({
        success: true,
        data: [
          {
            id: TEAM_ID_2,
            name: "Inside Sales",
            departmentId: DEPT_ID_2,
            isActive: true,
          },
        ],
        meta: { page: 2, limit: 100, total: 101, totalPages: 2 },
      });
    }

    if (url.includes("limit=100")) {
      return jsonResponse({
        success: true,
        data: [
          {
            id: TEAM_ID_1,
            name: "Platform Engineering",
            departmentId: DEPT_ID_1,
            isActive: true,
          },
        ],
        meta: { page: 1, limit: 100, total: 101, totalPages: 2 },
      });
    }

    return jsonResponse({
      success: true,
      data: [
        {
          id: TEAM_ID_1,
          name: "Platform Engineering",
          description: "Core R&D",
          departmentId: DEPT_ID_1,
          isActive: true,
        },
      ],
      meta: {
        page: 2,
        limit: 10,
        total: 12,
        totalPages: 2,
        hasNextPage: false,
        hasPrevPage: true,
      },
    });
  }) as typeof fetch;

  try {
    // 1. Server-side search, departmentId filter, status filter & pagination
    const listRes = await listTeams({
      search: "  Platform ",
      departmentId: DEPT_ID_1,
      isActive: true,
      page: 2,
      limit: 10,
    });
    const listReq = requests.at(-1)!;
    assert.equal(listReq.method, "GET");
    assert.ok(listReq.url.includes("/api/v1/teams?"));
    assert.ok(listReq.url.includes("search=Platform"));
    assert.ok(listReq.url.includes(`departmentId=${DEPT_ID_1}`));
    assert.ok(listReq.url.includes("isActive=true"));
    assert.ok(listReq.url.includes("page=2"));
    assert.ok(listReq.url.includes("limit=10"));
    assert.equal(listRes.meta.total, 12);

    // 2. Department-scoped active lookup
    const deptTeams = await listTeamsByDepartment(DEPT_ID_2, true);
    assert.equal(deptTeams.length, 1);
    assert.equal(deptTeams[0]?.departmentId, DEPT_ID_2);

    // 3. Multi-page active lookup
    const activeTeams = await getAllTeams(true);
    assert.deepEqual(
      activeTeams.map((t) => t.id),
      [TEAM_ID_1, TEAM_ID_2],
    );

    // 4. Get details (normalizes populated departmentId object if returned)
    const detail = await getTeamById(TEAM_ID_1);
    assert.equal(detail.id, TEAM_ID_1);
    assert.equal(detail.name, "Platform Engineering");
    assert.equal(detail.departmentId, DEPT_ID_1);

    // 5. Create
    const created = await createTeam({
      name: " Inside Sales ",
      description: " Inbound pipeline ",
      departmentId: DEPT_ID_2,
    });
    const createReq = requests.at(-1)!;
    assert.equal(createReq.method, "POST");
    assert.ok(createReq.url.endsWith("/api/v1/teams"));
    assert.deepEqual(JSON.parse(createReq.body!), {
      name: "Inside Sales",
      description: "Inbound pipeline",
      departmentId: DEPT_ID_2,
    });
    assert.equal(created.id, TEAM_ID_2);

    // 6. Partial update (move department / rename)
    const updated = await updateTeam(TEAM_ID_1, {
      name: "Core Platform",
      departmentId: DEPT_ID_2,
    });
    const patchReq = requests.at(-1)!;
    assert.equal(patchReq.method, "PATCH");
    assert.ok(patchReq.url.endsWith(`/api/v1/teams/${TEAM_ID_1}`));
    assert.deepEqual(JSON.parse(patchReq.body!), {
      name: "Core Platform",
      departmentId: DEPT_ID_2,
    });
    assert.equal(updated.name, "Core Platform");
    assert.equal(updated.departmentId, DEPT_ID_2);

    // 7. Status toggle
    const deactivated = await updateTeamStatus(TEAM_ID_1, false);
    const statusReq = requests.at(-1)!;
    assert.equal(statusReq.method, "PATCH");
    assert.ok(statusReq.url.endsWith(`/api/v1/teams/${TEAM_ID_1}/status`));
    assert.deepEqual(JSON.parse(statusReq.body!), { isActive: false });
    assert.equal(deactivated.isActive, false);

    // 8. Delete
    await deleteTeam(TEAM_ID_1);
    const deleteReq = requests.at(-1)!;
    assert.equal(deleteReq.method, "DELETE");
    assert.ok(deleteReq.url.endsWith(`/api/v1/teams/${TEAM_ID_1}`));

    // 9. Errors propagate
    await assert.rejects(
      () => getTeamById("error-409"),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );
    await assert.rejects(
      () => getTeamById("error-403"),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    // 10. dashboardService wrapper delegates cleanly
    const compatList = await getTeamsList(true);
    assert.equal(compatList.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. mapTeamSubmissionError & query invalidation follow strict inline/toast and cache rules", async () => {
  const conflictErr = new ApiError({
    status: 409,
    message: "A team with this name already exists in the selected department",
  });
  const mappedConflict = mapTeamSubmissionError(conflictErr);
  assert.deepEqual(mappedConflict.fieldErrors, {
    name: "A team with this name already exists in the selected department.",
  });
  assert.equal(mappedConflict.toastError, null);

  const inactiveDeptErr = new ApiError({
    status: 400,
    message: "Cannot move team to an inactive department",
  });
  const mappedInactiveDept = mapTeamSubmissionError(inactiveDeptErr);
  assert.deepEqual(mappedInactiveDept.fieldErrors, {
    departmentId: "Selected parent department is inactive.",
  });
  assert.equal(mappedInactiveDept.toastError, null);

  const valErr = new ApiError({
    status: 400,
    message: "Request validation failed",
    details: {
      error: {
        code: "VALIDATION_ERROR",
        details: [
          { field: "name", message: "name should not be empty" },
          { path: "departmentId", message: "departmentId must be a mongodb id" },
          {
            path: "description",
            message:
              "description must be shorter than or equal to 500 characters",
          },
          { path: "managerId", message: "property managerId should not exist" },
        ],
      },
    },
  });
  const mappedVal = mapTeamSubmissionError(valErr);
  assert.deepEqual(mappedVal.fieldErrors, {
    name: "Team name is required.",
    departmentId: "Please select a valid parent department.",
    description: "Description cannot exceed 500 characters.",
  });
  assert.equal(mappedVal.toastError, null);

  const err500 = new ApiError({ status: 500, message: "Internal server error" });
  assert.equal(
    mapTeamSubmissionError(err500).toastError?.title,
    "Server error",
  );

  const invalidated: unknown[] = [];
  await invalidateTeamQueries({
    invalidateQueries: async (opts: { queryKey?: unknown }) => {
      invalidated.push(opts.queryKey);
    },
  } as never);
  assert.deepEqual(invalidated, [teamKeys.all, ["teams-active"]]);
});

test("4. Teams UI satisfies permissions, department filter, pagination, confirmation, and contract invariants", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/teams/page.tsx");
  const confirmSrc = readSrc(
    "src/features/hr/teams/components/TeamConfirmModal.tsx",
  );
  const modalSrc = readSrc(
    "src/features/hr/teams/components/TeamFormModal.tsx",
  );
  const employeeFormSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );

  assert.ok(pageSrc.includes('hasPermission("teams.view")'));
  assert.ok(pageSrc.includes('hasPermission("teams.create")'));
  assert.ok(pageSrc.includes('hasPermission("teams.edit")'));
  assert.ok(pageSrc.includes('hasPermission("teams.delete")'));

  assert.ok(pageSrc.includes("departmentFilter"));
  assert.ok(pageSrc.includes("All Departments"));
  assert.ok(pageSrc.includes("totalCount={totalCount}"));
  assert.ok(pageSrc.includes("onPageChange="));
  assert.ok(pageSrc.includes("onPageSizeChange="));
  assert.ok(pageSrc.includes("Unable to load teams"));
  assert.ok(pageSrc.includes("Retry"));

  assert.equal(pageSrc.includes("confirm("), false);
  assert.ok(confirmSrc.includes("Deactivate Team"));
  assert.ok(confirmSrc.includes("Delete Team"));

  // No unsupported managerId/teamLeadId/code fields in Teams form UI
  assert.equal(modalSrc.includes("managerId"), false);
  assert.equal(modalSrc.includes("teamLeadId"), false);
  assert.equal(modalSrc.includes('register("code")'), false);

  // Preserved inactive team indicator in EmployeeFormModal
  assert.ok(employeeFormSrc.includes('(Inactive)'));
});
