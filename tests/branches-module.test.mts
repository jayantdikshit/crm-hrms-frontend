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
  CreateBranchSchema,
  UpdateBranchSchema,
  UpdateBranchStatusSchema,
  BRANCH_NAME_MAX_LENGTH,
  BRANCH_ADDRESS_MAX_LENGTH,
  BRANCH_TIMEZONE_MAX_LENGTH,
  DEFAULT_BRANCH_RADIUS_METERS,
  MIN_BRANCH_RADIUS_METERS,
  MAX_BRANCH_RADIUS_METERS,
  buildBranchValidationInput,
  isValidIpOrCidr,
  isBranchVerificationConfigValid,
} = await import("../src/schemas/branch.schema.ts");

const {
  listBranches,
  getAllBranches,
  getBranchById,
  createBranch,
  updateBranch,
  updateBranchStatus,
  deleteBranch,
  buildCreateBranchPayload,
  buildUpdateBranchPayload,
  branchKeys,
  invalidateBranchQueries,
} = await import("../src/features/hr/branches/branchesService.ts");

const { getBranchesList } =
  await import("../src/features/dashboard/dashboardService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { mapBranchSubmissionError } =
  await import("../src/features/hr/branches/branchErrorMapper.ts");

const BRANCH_ID_1 = "65b1c9e8d4a3e2f1a8b9c2d1";
const BRANCH_ID_2 = "65b1c9e8d4a3e2f1a8b9c2d2";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Branch Zod schemas validate DTO rules, lengths, trimming, and reject unsupported fields", () => {
  const validCreate = CreateBranchSchema.safeParse({
    name: "  Headquarters  ",
    address: "  123 Main St  ",
    timezone: "  Asia/Kolkata  ",
  });
  assert.equal(validCreate.success, true);
  if (validCreate.success) {
    assert.equal(validCreate.data.name, "Headquarters");
    assert.equal(validCreate.data.address, "123 Main St");
    assert.equal(validCreate.data.timezone, "Asia/Kolkata");
  }

  // Required and whitespace checks
  assert.equal(CreateBranchSchema.safeParse({}).success, false);
  const blankName = CreateBranchSchema.safeParse({ name: "   " });
  assert.equal(blankName.success, false);
  if (!blankName.success) {
    assert.equal(blankName.error.issues[0]?.message, "Branch name is required");
  }

  // Max lengths
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "n".repeat(BRANCH_NAME_MAX_LENGTH + 1),
    }).success,
    false,
  );
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "HQ",
      address: "a".repeat(BRANCH_ADDRESS_MAX_LENGTH + 1),
    }).success,
    false,
  );
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "HQ",
      timezone: "t".repeat(BRANCH_TIMEZONE_MAX_LENGTH + 1),
    }).success,
    false,
  );
  const invalidTz = CreateBranchSchema.safeParse({
    name: "HQ",
    timezone: "Mars/Olympus",
  });
  assert.equal(invalidTz.success, false);
  if (!invalidTz.success) {
    assert.equal(
      invalidTz.error.issues[0]?.message,
      "Please enter a valid IANA timezone (e.g. Asia/Kolkata)",
    );
  }
  assert.equal(
    CreateBranchSchema.safeParse({ name: "HQ", timezone: "" }).success,
    true,
  );

  // Unknown/unsupported properties rejected
  for (const extra of [
    { code: "HQ" },
    { city: "Mumbai" },
    { region: "APAC" },
    { isActive: true },
  ]) {
    assert.equal(
      CreateBranchSchema.safeParse({ name: "HQ", ...extra }).success,
      false,
    );
  }

  // Partial updates and status validation
  assert.equal(UpdateBranchSchema.safeParse({ address: "" }).success, true);
  assert.equal(
    UpdateBranchSchema.safeParse({ name: "West Hub" }).success,
    true,
  );
  assert.equal(
    UpdateBranchStatusSchema.safeParse({ isActive: "true" }).success,
    false,
  );
  assert.equal(
    UpdateBranchStatusSchema.safeParse({ isActive: true }).success,
    true,
  );

  assert.deepEqual(
    buildCreateBranchPayload({ name: " HQ ", address: "   ", timezone: "" }),
    { name: "HQ" },
  );
  assert.deepEqual(buildUpdateBranchPayload({ address: "" }), { address: "" });
});

test("2. branchesService enforces exact routes, methods, search/pagination, active lookup, and error propagation", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body: string | null }> =
    [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : null;
    requests.push({ url, method, body });

    if (url.includes("/branches/error-409")) {
      return jsonResponse(
        {
          success: false,
          error: {
            code: "RESOURCE_ALREADY_EXISTS",
            message: "Branch with this name already exists",
          },
        },
        409,
      );
    }

    if (url.includes("/branches/error-403")) {
      return jsonResponse(
        { success: false, error: { code: "FORBIDDEN", message: "Forbidden" } },
        403,
      );
    }

    if (url.includes(`/branches/${BRANCH_ID_1}/status`)) {
      return jsonResponse({
        success: true,
        data: {
          id: BRANCH_ID_1,
          name: "Headquarters",
          address: "123 Main St",
          isActive: false,
        },
      });
    }

    if (url.includes(`/branches/${BRANCH_ID_1}`) && method === "PATCH") {
      return jsonResponse({
        success: true,
        data: {
          id: BRANCH_ID_1,
          name: "Bengaluru Hub",
          address: "Outer Ring Road",
          isActive: true,
        },
      });
    }

    if (url.includes(`/branches/${BRANCH_ID_1}`) && method === "GET") {
      return jsonResponse({
        success: true,
        data: {
          _id: BRANCH_ID_1,
          name: "Headquarters",
          address: "123 Main St",
          isActive: true,
        },
      });
    }

    if (url.includes(`/branches/${BRANCH_ID_1}`) && method === "DELETE") {
      return jsonResponse({
        success: true,
        message: "Branch successfully deleted",
      });
    }

    if (method === "POST" && url.endsWith("/api/v1/branches")) {
      return jsonResponse(
        {
          success: true,
          data: {
            id: BRANCH_ID_2,
            name: "Austin Office",
            address: "500 Congress Ave",
            isActive: true,
          },
        },
        201,
      );
    }

    if (url.includes("limit=100") && url.includes("page=2")) {
      return jsonResponse({
        success: true,
        data: [{ id: BRANCH_ID_2, name: "Austin Office", isActive: true }],
        meta: { page: 2, limit: 100, total: 101, totalPages: 2 },
      });
    }

    if (url.includes("limit=100")) {
      return jsonResponse({
        success: true,
        data: [{ id: BRANCH_ID_1, name: "Headquarters", isActive: true }],
        meta: { page: 1, limit: 100, total: 101, totalPages: 2 },
      });
    }

    return jsonResponse({
      success: true,
      data: [
        {
          id: BRANCH_ID_1,
          name: "Headquarters",
          address: "123 Main St",
          isActive: true,
        },
      ],
      meta: {
        page: 2,
        limit: 10,
        total: 14,
        totalPages: 2,
        hasNextPage: false,
        hasPreviousPage: true,
      },
    });
  }) as typeof fetch;

  try {
    // 1. Server-side search, status filter, and pagination
    const listRes = await listBranches({
      search: "  Head ",
      isActive: true,
      page: 2,
      limit: 10,
    });
    const listReq = requests.at(-1)!;
    assert.equal(listReq.method, "GET");
    assert.ok(listReq.url.includes("/api/v1/branches?"));
    assert.ok(listReq.url.includes("search=Head"));
    assert.ok(listReq.url.includes("isActive=true"));
    assert.ok(listReq.url.includes("page=2"));
    assert.ok(listReq.url.includes("limit=10"));
    assert.equal(listRes.meta.total, 14);

    // 2. Active multi-page branch lookup
    const activeBranches = await getAllBranches(true);
    assert.deepEqual(
      activeBranches.map((b) => b.id),
      [BRANCH_ID_1, BRANCH_ID_2],
    );

    // 3. Get details
    const detail = await getBranchById(BRANCH_ID_1);
    assert.equal(detail.id, BRANCH_ID_1);
    assert.equal(detail.name, "Headquarters");

    // 4. Create branch
    const created = await createBranch({
      name: " Austin Office ",
      address: " 500 Congress Ave ",
      timezone: " America/Chicago ",
    });
    const createReq = requests.at(-1)!;
    assert.equal(createReq.method, "POST");
    assert.ok(createReq.url.endsWith("/api/v1/branches"));
    assert.deepEqual(JSON.parse(createReq.body!), {
      name: "Austin Office",
      address: "500 Congress Ave",
      timezone: "America/Chicago",
    });
    assert.equal(created.id, BRANCH_ID_2);

    // 5. Partial update
    const updated = await updateBranch(BRANCH_ID_1, {
      name: "Bengaluru Hub",
    });
    const patchReq = requests.at(-1)!;
    assert.equal(patchReq.method, "PATCH");
    assert.ok(patchReq.url.endsWith(`/api/v1/branches/${BRANCH_ID_1}`));
    assert.deepEqual(JSON.parse(patchReq.body!), { name: "Bengaluru Hub" });
    assert.equal(updated.name, "Bengaluru Hub");

    // 6. Status update
    const deactivated = await updateBranchStatus(BRANCH_ID_1, false);
    const statusReq = requests.at(-1)!;
    assert.equal(statusReq.method, "PATCH");
    assert.ok(statusReq.url.endsWith(`/api/v1/branches/${BRANCH_ID_1}/status`));
    assert.deepEqual(JSON.parse(statusReq.body!), { isActive: false });
    assert.equal(deactivated.isActive, false);

    // 7. Soft delete
    await deleteBranch(BRANCH_ID_1);
    const deleteReq = requests.at(-1)!;
    assert.equal(deleteReq.method, "DELETE");
    assert.ok(deleteReq.url.endsWith(`/api/v1/branches/${BRANCH_ID_1}`));

    // 8. Errors propagate cleanly
    await assert.rejects(
      () => getBranchById("error-409"),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );
    await assert.rejects(
      () => getBranchById("error-403"),
      (err: unknown) => err instanceof ApiError && err.status === 403,
    );

    // 9. dashboardService lookup delegates cleanly
    const compatBranches = await getBranchesList(true);
    assert.equal(compatBranches.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. mapBranchSubmissionError maps 409 duplicate & field errors inline and invalidates branch keys", async () => {
  const conflictErr = new ApiError({
    status: 409,
    message: "Branch with this name already exists",
  });
  const mappedConflict = mapBranchSubmissionError(conflictErr);
  assert.deepEqual(mappedConflict.fieldErrors, {
    name: "A branch with this name already exists.",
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
            path: "address",
            message: "address must be shorter than or equal to 500 characters",
          },
          { path: "code", message: "property code should not exist" },
        ],
      },
    },
  });
  const mappedVal = mapBranchSubmissionError(valErr);
  assert.deepEqual(mappedVal.fieldErrors, {
    name: "Branch name is required.",
    address: "Address cannot exceed 500 characters.",
  });
  assert.equal(mappedVal.toastError, null);

  const err500 = new ApiError({
    status: 500,
    message: "Internal server error",
  });
  assert.equal(
    mapBranchSubmissionError(err500).toastError?.title,
    "Server error",
  );

  const invalidated: unknown[] = [];
  await invalidateBranchQueries({
    invalidateQueries: async (opts: { queryKey?: unknown }) => {
      invalidated.push(opts.queryKey);
    },
  } as never);
  assert.deepEqual(invalidated, [
    branchKeys.all,
    ["branches-active"],
    ["branches-list"],
    ["holidays-branches"],
  ]);
});

test("4. Branches UI and Employee branch lookup satisfy permissions, confirmation, and inactive preservation rules", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/branches/page.tsx");
  const confirmSrc = readSrc(
    "src/features/hr/branches/components/BranchConfirmModal.tsx",
  );
  const empModalSrc = readSrc(
    "src/features/hr/employees/components/EmployeeFormModal.tsx",
  );

  assert.ok(pageSrc.includes('hasPermission("branches.view")'));
  assert.ok(pageSrc.includes('hasPermission("branches.create")'));
  assert.ok(pageSrc.includes('hasPermission("branches.edit")'));
  assert.ok(pageSrc.includes('hasPermission("branches.delete")'));

  assert.ok(pageSrc.includes("totalCount={totalCount}"));
  assert.ok(pageSrc.includes("onPageChange="));
  assert.ok(pageSrc.includes("onPageSizeChange="));
  assert.ok(pageSrc.includes("Unable to load branches"));
  assert.ok(pageSrc.includes("Retry"));

  assert.equal(pageSrc.includes("confirm("), false);
  assert.ok(confirmSrc.includes("Deactivate Branch"));
  assert.ok(confirmSrc.includes("Delete Branch"));

  // EmployeeFormModal keeps active branches for create & preserves assigned inactive branch during edit
  assert.ok(
    empModalSrc.includes(
      "b.isActive !== false || b.id === editingEmployee?.branchId",
    ),
  );
  assert.ok(empModalSrc.includes('b.isActive === false ? " (Inactive)" : ""'));
});

test("5. Branch verification mode, IP/CIDR validation, coordinates, and 60m geofence defaults", async () => {
  assert.equal(DEFAULT_BRANCH_RADIUS_METERS, 60);
  assert.equal(MIN_BRANCH_RADIUS_METERS, 10);
  assert.equal(MAX_BRANCH_RADIUS_METERS, 5000);

  // IPv4, IPv6, CIDR validation
  assert.equal(isValidIpOrCidr("203.0.113.10"), true);
  assert.equal(isValidIpOrCidr("198.51.100.0/24"), true);
  assert.equal(isValidIpOrCidr("2001:db8::/32"), true);
  assert.equal(isValidIpOrCidr("203.0.113.10/33"), false);
  assert.equal(isValidIpOrCidr("2001:db8::/129"), false);
  assert.equal(isValidIpOrCidr("999.0.0.1"), false);
  assert.equal(isValidIpOrCidr("not-an-ip"), false);

  // IP_ONLY requires at least one allowed IP when verificationMode is specified
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "HQ",
      verificationMode: "IP_ONLY",
      allowedIps: [],
    }).success,
    false,
  );
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "HQ",
      verificationMode: "IP_ONLY",
      allowedIps: ["203.0.113.10", "198.51.100.0/24"],
    }).success,
    true,
  );

  // GPS_ONLY requires paired valid latitude & longitude and radius in [10, 5000]
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "Site A",
      verificationMode: "GPS_ONLY",
      latitude: 19.076,
    }).success,
    false,
  );
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "Site A",
      verificationMode: "GPS_ONLY",
      latitude: 95,
      longitude: 72.8777,
    }).success,
    false,
  );
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "Site A",
      verificationMode: "GPS_ONLY",
      latitude: 19.076,
      longitude: 72.8777,
      radiusMeters: 9,
    }).success,
    false,
  );
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "Site A",
      verificationMode: "GPS_ONLY",
      latitude: 19.076,
      longitude: 72.8777,
      radiusMeters: 5001,
    }).success,
    false,
  );
  assert.equal(
    CreateBranchSchema.safeParse({
      name: "Site A",
      verificationMode: "GPS_ONLY",
      latitude: 19.076,
      longitude: 72.8777,
      radiusMeters: 60,
    }).success,
    true,
  );

  // Config completeness helper
  assert.equal(
    isBranchVerificationConfigValid({
      verificationMode: "IP_ONLY",
      allowedIps: [],
    }),
    false,
  );
  assert.equal(
    isBranchVerificationConfigValid({
      verificationMode: "GPS_ONLY",
      latitude: 19.076,
      longitude: 72.8777,
      radiusMeters: 60,
    }),
    true,
  );

  // Payload builders forward geo/IP fields
  assert.deepEqual(
    buildCreateBranchPayload({
      name: "Geo Hub",
      verificationMode: "GPS_ONLY",
      latitude: 19.076,
      longitude: 72.8777,
      radiusMeters: 60,
    }),
    {
      name: "Geo Hub",
      verificationMode: "GPS_ONLY",
      latitude: 19.076,
      longitude: 72.8777,
      radiusMeters: 60,
    },
  );
  assert.deepEqual(
    buildUpdateBranchPayload({
      verificationMode: "IP_ONLY",
      allowedIps: ["203.0.113.5"],
    }),
    {
      verificationMode: "IP_ONLY",
      allowedIps: ["203.0.113.5"],
    },
  );

  // Normalizer defaults unset radius to 60m and preserves explicit radius
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes(BRANCH_ID_1)) {
      return jsonResponse({
        success: true,
        data: {
          id: BRANCH_ID_1,
          name: "Legacy IP Branch",
          enforceIpCheck: true,
          allowedIps: ["203.0.113.1"],
        },
      });
    }
    return jsonResponse({
      success: true,
      data: {
        id: BRANCH_ID_2,
        name: "Custom GPS Branch",
        verificationMode: "GPS_ONLY",
        latitude: 12.9716,
        longitude: 77.5946,
        radiusMeters: 150,
      },
    });
  }) as typeof fetch;

  try {
    const defaultBranch = await getBranchById(BRANCH_ID_1);
    assert.equal(defaultBranch.verificationMode, "IP_ONLY");
    assert.equal(defaultBranch.radiusMeters, 60);
    assert.equal(defaultBranch.isVerificationConfigValid, true);

    const customBranch = await getBranchById(BRANCH_ID_2);
    assert.equal(customBranch.verificationMode, "GPS_ONLY");
    assert.equal(customBranch.radiusMeters, 150);
    assert.equal(customBranch.isVerificationConfigValid, true);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // UI integration checks (no heavy map SDKs)
  const formSrc = readSrc(
    "src/features/hr/branches/components/BranchFormModal.tsx",
  );
  const detailSrc = readSrc(
    "src/features/hr/branches/components/BranchDetailModal.tsx",
  );
  const pageSrc = readSrc("src/app/(protected)/hr/branches/page.tsx");

  assert.ok(formSrc.includes("DEFAULT_BRANCH_RADIUS_METERS"));
  assert.ok(formSrc.includes("IP_ONLY"));
  assert.ok(formSrc.includes("GPS_ONLY"));
  assert.ok(detailSrc.includes("isVerificationConfigValid"));
  assert.ok(pageSrc.includes("isVerificationConfigValid"));
  assert.equal(formSrc.includes("leaflet"), false);
  assert.equal(formSrc.includes("mapbox"), false);
});

test("6. Branch edit regression: incomplete IP_ONLY branch metadata edit, cleared radius preservation, and pending ipDraft guard", () => {
  // Editing name/address on an already-incomplete IP_ONLY branch passes UpdateBranchSchema when mode/IPs are untouched
  const legacyIncompleteInput = buildBranchValidationInput(
    {
      name: "Renamed Legacy Branch",
      address: "100 Main Road",
      timezone: "Asia/Kolkata",
      latitude: null,
      longitude: null,
      radiusMeters: 60,
      allowedIps: [],
      verificationMode: "IP_ONLY",
    },
    { verificationMode: "IP_ONLY", allowedIps: [] },
  );
  assert.equal(
    UpdateBranchSchema.safeParse(legacyIncompleteInput).success,
    true,
  );

  // Removing all IPs from a previously configured IP_ONLY branch still fails validation
  const clearedIpsInput = buildBranchValidationInput(
    {
      name: "HQ",
      address: "",
      timezone: "",
      latitude: null,
      longitude: null,
      radiusMeters: 60,
      allowedIps: [],
      verificationMode: "IP_ONLY",
    },
    { verificationMode: "IP_ONLY", allowedIps: ["203.0.113.10"] },
  );
  assert.equal(UpdateBranchSchema.safeParse(clearedIpsInput).success, false);

  const formSrc = readSrc(
    "src/features/hr/branches/components/BranchFormModal.tsx",
  );
  assert.ok(formSrc.includes("UpdateBranchSchema"));
  assert.ok(formSrc.includes("buildBranchValidationInput"));
  assert.ok(
    formSrc.includes(
      "editingBranch.radiusMeters ?? DEFAULT_BRANCH_RADIUS_METERS",
    ),
  );
  assert.ok(
    formSrc.includes(
      "Click Add to include this IP address, or clear the field before saving.",
    ),
  );
});
