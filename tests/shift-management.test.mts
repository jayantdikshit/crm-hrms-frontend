import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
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
      return nextResolve(specifier, context);
    },
  });
}

const {
  AssignShiftSchema,
  CreateShiftSchema,
  ShiftFormSchema,
  UpdateShiftSchema,
  buildCreateShiftPayload,
  buildUpdateShiftPayload,
} = await import("../src/schemas/shift.schema.ts");

const { mapShiftSubmissionError } =
  await import("../src/features/hr/attendance/shiftErrorMapper.ts");

const {
  assignEmployeeShift,
  createShift,
  deleteShift,
  getShiftById,
  invalidateShiftQueries,
  listShifts,
  shiftKeys,
  updateShift,
} = await import("../src/features/hr/attendance/attendanceService.ts");

const {
  filterShifts,
  getActiveAssignableShifts,
  resolveEmployeeShiftAssignment,
} = await import("../src/features/hr/attendance/shiftUtils.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");

const SHIFT_ID = "65b1c9e8d4a3e2f1a8b9c111";
const REPLACEMENT_SHIFT_ID = "65b1c9e8d4a3e2f1a8b9c222";
const EMP_ID = "65b1c9e8d4a3e2f1a8b9c333";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Shift Zod schemas validate day/overnight shifts, durations, and reject non-DTO properties", () => {
  // Valid day shift
  const day = CreateShiftSchema.parse({
    name: "General Shift",
    code: " gen ",
    startTime: "09:00",
    endTime: "18:00",
    isOvernight: false,
    gracePeriodMinutes: 15,
    breakDurationMinutes: 60,
    minWorkMinutesForFullDay: 480,
    minWorkMinutesForHalfDay: 240,
    overtimeThresholdMinutes: 480,
    isDefault: true,
    isActive: true,
  });
  assert.equal(day.code, "GEN");

  // Valid overnight shift (22:00 -> 06:00 = 480m, 0m break => 480m net)
  const night = CreateShiftSchema.parse({
    name: "Night Shift",
    code: "night",
    startTime: "22:00",
    endTime: "06:00",
    isOvernight: true,
    breakDurationMinutes: 0,
    minWorkMinutesForFullDay: 480,
    minWorkMinutesForHalfDay: 240,
    overtimeThresholdMinutes: 480,
  });
  assert.equal(night.code, "NIGHT");
  assert.equal(night.isOvernight, true);

  // Invalid time range (non-overnight start >= end)
  assert.equal(
    CreateShiftSchema.safeParse({
      name: "Bad Range",
      code: "BAD",
      startTime: "18:00",
      endTime: "09:00",
      isOvernight: false,
    }).success,
    false,
  );

  // Invalid overnight (start <= end)
  assert.equal(
    CreateShiftSchema.safeParse({
      name: "Bad Night",
      code: "BADN",
      startTime: "09:00",
      endTime: "18:00",
      isOvernight: true,
    }).success,
    false,
  );

  // Break >= shift duration
  assert.equal(
    CreateShiftSchema.safeParse({
      name: "Short Shift",
      code: "SHORT",
      startTime: "09:00",
      endTime: "10:00",
      breakDurationMinutes: 60,
    }).success,
    false,
  );

  // Default shift cannot be inactive
  assert.equal(
    CreateShiftSchema.safeParse({
      name: "Default Shift",
      code: "DEF",
      startTime: "09:00",
      endTime: "18:00",
      isDefault: true,
      isActive: false,
    }).success,
    false,
  );

  // UpdateShiftSchema strictly rejects database/UI metadata and enforces cross-field invariants
  assert.equal(
    UpdateShiftSchema.safeParse({
      id: SHIFT_ID,
      name: "Updated",
      createdAt: "2026-01-01T00:00:00.000Z",
    }).success,
    false,
  );
  assert.equal(
    UpdateShiftSchema.safeParse({
      isDefault: true,
      isActive: false,
    }).success,
    false,
  );
  assert.equal(
    UpdateShiftSchema.safeParse({
      startTime: "06:00",
      endTime: "14:00",
      isOvernight: false,
      breakDurationMinutes: 30,
      minWorkMinutesForFullDay: 480,
    }).success,
    false,
  );
  assert.equal(
    UpdateShiftSchema.safeParse({
      minWorkMinutesForFullDay: 450,
      minWorkMinutesForHalfDay: 450,
    }).success,
    false,
  );
  assert.equal(
    UpdateShiftSchema.safeParse({
      startTime: "06:00",
      endTime: "14:00",
      isOvernight: false,
      breakDurationMinutes: 30,
      minWorkMinutesForFullDay: 450,
      minWorkMinutesForHalfDay: 225,
      overtimeThresholdMinutes: 450,
    }).success,
    true,
  );

  // buildUpdateShiftPayload emits only changed DTO fields (no id/createdAt/updatedAt)
  const initial = {
    name: "General Shift",
    code: "GEN",
    startTime: "09:00",
    endTime: "18:00",
    isOvernight: false,
    gracePeriodMinutes: 15,
    breakDurationMinutes: 60,
    minWorkMinutesForFullDay: 480,
    minWorkMinutesForHalfDay: 240,
    overtimeThresholdMinutes: 480,
    isDefault: true,
    isActive: true,
  };
  const parsedForm = ShiftFormSchema.parse({
    ...initial,
    name: "General Day Shift",
    isDefault: false,
    replacementDefaultShiftId: REPLACEMENT_SHIFT_ID,
  });
  const patch = buildUpdateShiftPayload(parsedForm, initial);
  assert.deepEqual(patch, {
    name: "General Day Shift",
    isDefault: false,
    replacementDefaultShiftId: REPLACEMENT_SHIFT_ID,
  });
  assert.equal("id" in patch, false);
  assert.equal("createdAt" in patch, false);
  assert.equal("updatedAt" in patch, false);

  // buildCreateShiftPayload returns exact CreateShiftDto payload
  const createPayload = buildCreateShiftPayload(
    ShiftFormSchema.parse({
      ...initial,
      isDefault: false,
      replacementDefaultShiftId: "",
    }),
  );
  assert.equal("replacementDefaultShiftId" in createPayload, false);

  // AssignShiftSchema accepts MongoId or null
  assert.equal(
    AssignShiftSchema.safeParse({ employeeId: EMP_ID, shiftId: SHIFT_ID })
      .success,
    true,
  );
  assert.equal(
    AssignShiftSchema.safeParse({ employeeId: EMP_ID, shiftId: null }).success,
    true,
  );
});

test("2. attendanceService shift endpoints normalize payloads, enforce routes, and propagate errors", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method || "GET").toUpperCase();
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url.includes("/api/v1/attendance/shifts/missing")) {
      return jsonResponse(
        {
          success: false,
          error: { code: "RESOURCE_NOT_FOUND", message: "Shift not found" },
        },
        404,
      );
    }

    if (
      method === "GET" &&
      url.endsWith(`/api/v1/attendance/shifts/${SHIFT_ID}`)
    ) {
      return jsonResponse({
        success: true,
        data: {
          _id: SHIFT_ID,
          name: "General Shift",
          code: "GEN",
          startTime: "09:00",
          endTime: "18:00",
          isOvernight: false,
          gracePeriodMinutes: 15,
          breakDurationMinutes: 60,
          minWorkMinutesForFullDay: 480,
          minWorkMinutesForHalfDay: 240,
          overtimeThresholdMinutes: 480,
          isDefault: true,
          isActive: true,
        },
      });
    }

    if (method === "GET" && url.includes("/api/v1/attendance/shifts")) {
      return jsonResponse({
        success: true,
        data: [
          {
            _id: SHIFT_ID,
            name: "General Shift",
            code: "GEN",
            startTime: "09:00",
            endTime: "18:00",
            isDefault: true,
            isActive: true,
          },
        ],
      });
    }

    if (method === "POST" && url.endsWith("/api/v1/attendance/shifts/assign")) {
      return jsonResponse({
        success: true,
        message: "Shift successfully assigned to employee",
      });
    }

    if (method === "POST" && url.endsWith("/api/v1/attendance/shifts")) {
      if (body?.includes('"code":"DUP"')) {
        return jsonResponse(
          {
            success: false,
            error: {
              code: "RESOURCE_ALREADY_EXISTS",
              message: "Shift with code 'DUP' already exists",
            },
          },
          409,
        );
      }
      return jsonResponse({
        success: true,
        data: { id: SHIFT_ID, name: "Morning", code: "MORN" },
      });
    }

    if (
      method === "PATCH" &&
      url.endsWith(`/api/v1/attendance/shifts/${SHIFT_ID}`)
    ) {
      return jsonResponse({
        success: true,
        data: {
          id: SHIFT_ID,
          name: "Updated Shift",
          code: "GEN",
          isActive: false,
        },
      });
    }

    if (
      method === "DELETE" &&
      url.endsWith(`/api/v1/attendance/shifts/${SHIFT_ID}`)
    ) {
      return jsonResponse({
        success: true,
        message: "Shift successfully deleted",
      });
    }

    return jsonResponse({ success: true, data: {} });
  }) as typeof fetch;

  try {
    // List all + active filter
    const all = await listShifts();
    assert.equal(all.length, 1);
    assert.equal(all[0].id, SHIFT_ID);

    await listShifts({ isActive: true });
    assert.ok(calls.some((c) => c.url.includes("isActive=true")));

    // Get by ID + 404 propagation
    const detail = await getShiftById(SHIFT_ID);
    assert.equal(detail.id, SHIFT_ID);
    assert.equal(detail.isDefault, true);
    await assert.rejects(
      () => getShiftById("missing"),
      (err: unknown) => err instanceof ApiError && err.status === 404,
    );

    // Create + 409 error mapping
    await createShift({
      name: "Morning",
      code: "morn",
      startTime: "07:00",
      endTime: "16:00",
    });
    const postCall = calls.find(
      (c) => c.method === "POST" && c.url.endsWith("/attendance/shifts"),
    );
    assert.ok(postCall?.body?.includes('"code":"MORN"'));

    await assert.rejects(
      () =>
        createShift({
          name: "Duplicate",
          code: "DUP",
          startTime: "09:00",
          endTime: "18:00",
        }),
      (err: unknown) => {
        const mapped = mapShiftSubmissionError(err);
        assert.ok(mapped.fieldErrors.code?.includes("already exists"));
        return err instanceof ApiError && err.status === 409;
      },
    );

    // Update sends explicit partial DTO without metadata
    const updated = await updateShift(SHIFT_ID, { isActive: false });
    assert.equal(updated.isActive, false);
    const patchCall = calls.find((c) => c.method === "PATCH");
    assert.equal(patchCall?.body, JSON.stringify({ isActive: false }));

    // Delete
    await deleteShift(SHIFT_ID);
    assert.ok(
      calls.some(
        (c) =>
          c.method === "DELETE" &&
          c.url.endsWith(`/attendance/shifts/${SHIFT_ID}`),
      ),
    );

    // Assign and unassign
    await assignEmployeeShift(EMP_ID, SHIFT_ID);
    await assignEmployeeShift(EMP_ID, null);
    assert.ok(
      calls.some(
        (c) =>
          c.method === "POST" &&
          c.url.endsWith("/attendance/shifts/assign") &&
          c.body === JSON.stringify({ employeeId: EMP_ID, shiftId: null }),
      ),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. Shift TanStack Query keys, targeted invalidation, RBAC alignment, and UI invariants", async () => {
  assert.deepEqual(shiftKeys.list(), ["attendance-shifts", "list", "all"]);
  assert.deepEqual(shiftKeys.list({ isActive: true }), [
    "attendance-shifts",
    "list",
    "true",
  ]);
  assert.deepEqual(shiftKeys.detail(SHIFT_ID), [
    "attendance-shifts",
    "detail",
    SHIFT_ID,
  ]);

  const qc = new QueryClient();
  const invalidatedKeys: string[] = [];
  const origInvalidate = qc.invalidateQueries.bind(qc);
  qc.invalidateQueries = ((filters?: { queryKey?: unknown }) => {
    invalidatedKeys.push(JSON.stringify(filters?.queryKey));
    return origInvalidate(
      filters as Parameters<QueryClient["invalidateQueries"]>[0],
    );
  }) as typeof qc.invalidateQueries;

  await invalidateShiftQueries(qc);
  assert.ok(invalidatedKeys.includes(JSON.stringify(shiftKeys.all)));
  assert.ok(invalidatedKeys.includes(JSON.stringify(["shifts-for-emp"])));

  // Frontend RBAC & UI invariants
  const attendancePageSrc = readSrc(
    "src/app/(protected)/hr/attendance/page.tsx",
  );
  assert.ok(attendancePageSrc.includes("<ShiftsTabSection"));
  assert.ok(attendancePageSrc.includes("canViewAttendance"));
  assert.equal(attendancePageSrc.includes("setShiftForm({ ...s })"), false);

  const shiftsTabSrc = readSrc(
    "src/features/hr/attendance/components/ShiftsTabSection.tsx",
  );
  assert.ok(shiftsTabSrc.includes("ROSTER_PAGE_SIZE"));
  assert.ok(shiftsTabSrc.includes("keepPreviousData"));
  assert.ok(shiftsTabSrc.includes("invalidateEmployeeQueries(queryClient)"));
  assert.ok(shiftsTabSrc.includes("invalidateShiftQueries(queryClient)"));
  assert.ok(shiftsTabSrc.includes("Deactivate Shift"));
  assert.ok(shiftsTabSrc.includes("Delete Shift"));
  assert.ok(shiftsTabSrc.includes("ShiftDetailModal"));
  assert.ok(shiftsTabSrc.includes("ShiftFormModal"));

  const shiftFormSrc = readSrc(
    "src/features/hr/attendance/components/ShiftFormModal.tsx",
  );
  assert.ok(shiftFormSrc.includes("buildUpdateShiftPayload"));
  assert.ok(shiftFormSrc.includes("replacementDefaultShiftId"));
  assert.ok(shiftFormSrc.includes("zodResolver(ShiftFormSchema)"));

  const shiftDetailSrc = readSrc(
    "src/features/hr/attendance/components/ShiftDetailModal.tsx",
  );
  assert.ok(shiftDetailSrc.includes("getShiftById("));
  assert.ok(shiftDetailSrc.includes("shiftKeys.detail("));

  const employeesPageSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  assert.ok(
    employeesPageSrc.includes('setSelectedShiftId(emp ? emp.shiftId || "" : "")'),
  );
  assert.ok(
    employeesPageSrc.includes('setSelectedShiftId(activeDetailEmp.shiftId || "")'),
  );
  assert.ok(employeesPageSrc.includes("invalidateShiftQueries(queryClient)"));

  // Shift filtering, search, dept/designation display & no-fake-default invariants
  assert.ok(shiftsTabSrc.includes("filterShifts("));
  assert.ok(shiftsTabSrc.includes("Search shift by name or code..."));
  assert.ok(shiftsTabSrc.includes("Default Shift"));
  assert.ok(shiftsTabSrc.includes("handleClearSelection"));
  assert.ok(shiftsTabSrc.includes("getAllDepartments("));
  assert.ok(shiftsTabSrc.includes("getAllDesignations("));
  assert.ok(shiftsTabSrc.includes("No shift / No default configured"));
  assert.ok(shiftsTabSrc.includes("isUnchangedAssignment"));

  // Batch 4 regression assertions for Employee 360° shift management & attendance.edit gating
  assert.equal(
    employeesPageSrc.includes("listShifts(undefined, { signal })"),
    true,
    "Employee 360° must fetch all shifts (including inactive) to resolve legacy assignments accurately",
  );
  assert.equal(
    employeesPageSrc.includes("resolveEmployeeShiftAssignment"),
    true,
    "Employee 360° must classify active, inactive, missing, and default shift assignments",
  );
  assert.equal(
    employeesPageSrc.includes("— Inactive"),
    true,
    "Employee 360° must render inactive shift indicator",
  );
  assert.equal(
    employeesPageSrc.includes("refetchShifts()"),
    true,
    "Employee 360° must provide retry action when loading shifts fails",
  );

  assert.equal(
    attendancePageSrc.includes("scopedCanViewAttendance || scopedCanEdit"),
    true,
    "HR Attendance Shifts tab must be accessible to attendance.edit without attendance.view",
  );
  assert.equal(
    attendancePageSrc.includes(
      "canLookupEmployees={canLookupAttendanceEmployees}",
    ),
    true,
    "HR Attendance must forward canLookupEmployees to ShiftsTabSection",
  );
  assert.equal(
    shiftsTabSrc.includes("canEdit && !canViewEmployees && canLookupEmployees") &&
      shiftsTabSrc.includes('purpose="attendance"'),
    true,
    "ShiftsTabSection must support AsyncEmployeeSelect attendance lookup shift assignment when employees.view is absent",
  );

  // Batch 3 frontend UI & regularization shift-aware defaults checks
  assert.equal(
    shiftFormSrc.includes("Max ${scheduledNetMinutes}m (scheduled net duration)") &&
      shiftFormSrc.includes("Must be < Full Day Min Work"),
    true,
    "ShiftFormModal must show scheduled net duration and half-day threshold guidance hints",
  );
  const essAttendanceSrc = readSrc("src/app/(protected)/attendance/page.tsx");
  assert.equal(
    essAttendanceSrc.includes("resolveRegularizationShiftHint") &&
      essAttendanceSrc.includes("shiftSnapshot?.startTime") &&
      essAttendanceSrc.includes("shiftSnapshot?.endTime"),
    true,
    "ESS regularization modal must derive shift-aware default check-in/check-out times",
  );
});

test("4. Shift filtering, active assignable dedupe, and current employee shift resolution", () => {
  const baseShift = {
    startTime: "09:00",
    endTime: "18:00",
    isOvernight: false,
    gracePeriodMinutes: 15,
    breakDurationMinutes: 60,
    minWorkMinutesForFullDay: 480,
    minWorkMinutesForHalfDay: 240,
    overtimeThresholdMinutes: 480,
  };

  const genDefault = {
    ...baseShift,
    id: "s1",
    name: "General Shift",
    code: "GEN",
    isDefault: true,
    isActive: true,
  };
  const nightActive = {
    ...baseShift,
    id: "s2",
    name: "Night Ops",
    code: "NOPS",
    startTime: "22:00",
    endTime: "06:00",
    isOvernight: true,
    isDefault: false,
    isActive: true,
  };
  const legacyInactive = {
    ...baseShift,
    id: "s3",
    name: "Legacy Morning",
    code: "OLDM",
    isDefault: false,
    isActive: false,
  };

  const shifts = [nightActive, legacyInactive, genDefault, nightActive];

  // Phase 1 filters
  assert.equal(filterShifts(shifts, "all", "").length, 4);
  assert.equal(
    filterShifts(shifts, "active", "").every((s) => s.isActive),
    true,
  );
  assert.deepEqual(
    filterShifts(shifts, "inactive", "").map((s) => s.id),
    ["s3"],
  );
  assert.deepEqual(
    filterShifts(shifts, "default", "").map((s) => s.id),
    ["s1"],
  );
  assert.deepEqual(
    filterShifts(shifts, "all", "nops").map((s) => s.id),
    ["s2", "s2"],
  );
  assert.deepEqual(
    filterShifts(shifts, "inactive", "morning").map((s) => s.id),
    ["s3"],
  );
  assert.equal(filterShifts(shifts, "active", "legacy").length, 0);

  // Phase 3 active shift dropdown dedupe + sorting (default first, active only)
  const assignable = getActiveAssignableShifts(shifts);
  assert.deepEqual(
    assignable.map((s) => s.id),
    ["s1", "s2"],
  );

  // Phase 4 current assignment classification (never fakes default shift)
  const byId = new Map([
    ["s1", genDefault],
    ["s2", nightActive],
    ["s3", legacyInactive],
  ]);
  assert.equal(
    resolveEmployeeShiftAssignment("s2", byId, genDefault).kind,
    "assigned",
  );
  assert.equal(
    resolveEmployeeShiftAssignment("s3", byId, genDefault).kind,
    "assigned_inactive",
  );
  assert.equal(
    resolveEmployeeShiftAssignment("missing", byId, genDefault).kind,
    "assigned_missing",
  );
  assert.equal(
    resolveEmployeeShiftAssignment(null, byId, genDefault).kind,
    "org_default",
  );
  assert.equal(
    resolveEmployeeShiftAssignment(null, byId, null).kind,
    "no_default",
  );
});
