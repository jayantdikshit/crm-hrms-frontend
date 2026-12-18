import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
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
      if ((specifier.startsWith("./") || specifier.startsWith("../")) && !path.extname(specifier) && context.parentURL) {
        const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
        for (const ext of [".ts", ".tsx"]) {
          const candidate = path.resolve(parentDir, `${specifier}${ext}`);
          if (fs.existsSync(candidate)) {
            return nextResolve(pathToFileURL(candidate).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.endsWith(".tsx")) {
        const filePath = new URL(url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
        const source = fs.readFileSync(filePath, "utf8");
        const transpiled = ts.transpileModule(source, {
          fileName: filePath,
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
          },
        });
        return {
          format: "module",
          shortCircuit: true,
          source: transpiled.outputText,
        };
      }
      return nextLoad(url, context);
    },
  });
}

const {
  LeaveTypeFormSchema,
  CreateLeaveTypeSchema,
  UpdateLeaveTypeSchema,
  buildCreateLeaveTypePayload,
  buildUpdateLeaveTypePayload,
  normalizeLeaveTypeQueryParams,
} = await import("../src/schemas/leave-type.schema.ts");

const {
  HolidayFormSchema,
  UpdateHolidaySchema,
  ListHolidaysQuerySchema,
  alignHolidayFiltersForSavedItem,
  buildCreateHolidayPayload,
  buildUpdateHolidayPayload,
  normalizeHolidayQueryParams,
} = await import("../src/schemas/holiday.schema.ts");

const {
  WeeklyOffFormSchema,
  UpdateWeeklyOffSchema,
  ListWeeklyOffQuerySchema,
  buildCreateWeeklyOffPayload,
  buildUpdateWeeklyOffPayload,
  formatWeeklyOffDaysSummary,
} = await import("../src/schemas/weekly-off.schema.ts");

const { isValidIsoCalendarDate } = await import("../src/schemas/date.utils.ts");

const {
  mapLeaveTypeSubmissionError,
  mapHolidaySubmissionError,
} = await import("../src/features/hr/leaves/leaveConfigErrorMapper.ts");

const { mapWeeklyOffSubmissionError } =
  await import("../src/features/hr/schedules/weeklyOffErrorMapper.ts");

const {
  leaveTypeKeys,
  holidayKeys,
  invalidateLeaveTypeQueries,
  invalidateHolidayQueries,
  listLeaveTypes,
  getLeaveTypeById,
  createLeaveType,
  updateLeaveType,
  toggleLeaveTypeStatus,
  deleteLeaveType,
  listHolidays,
  getHolidayById,
  createHoliday,
  updateHoliday,
  deleteHoliday,
} = await import("../src/features/hr/leaves/leavesService.ts");

const {
  weeklyOffKeys,
  invalidateWeeklyOffQueries,
  listWeeklyOffConfigs,
  getWeeklyOffConfigById,
  getEffectiveWeeklyOff,
  createWeeklyOffConfig,
  updateWeeklyOffConfig,
  toggleWeeklyOffStatus,
  deleteWeeklyOffConfig,
} = await import("../src/features/hr/schedules/schedulesService.ts");

const { ApiError } = await import("../src/lib/error/apiError.ts");

const LEAVE_TYPE_ID = "65b1c9e8d4a3e2f1a8b9c101";
const HOLIDAY_ID = "65b1c9e8d4a3e2f1a8b9c102";
const WEEKLY_OFF_ID = "65b1c9e8d4a3e2f1a8b9c103";
const BRANCH_ID = "65b1c9e8d4a3e2f1a8b9c201";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("1. Leave Type Zod schemas validate rules, normalize carry-forward, and strip non-DTO query keys", () => {
  const createPayload = buildCreateLeaveTypePayload({
    name: "  Casual Leave ",
    code: " cl ",
    description: "  Standard casual leave  ",
    isPaid: true,
    annualAllocation: 12,
    allowHalfDay: true,
    allowNegativeBalance: false,
    allowDuringNoticePeriod: false,
    applicableEmploymentStatuses: ["active", "probation", "active"],
    deductWeekends: false,
    deductHolidays: false,
    maxConsecutiveDays: 5,
    requiresAttachment: false,
    isCarryForwardEnabled: false,
    maxCarryForwardDays: 10, // must be forced to 0 when disabled
    isActive: true,
  });

  assert.equal(createPayload.name, "Casual Leave");
  assert.equal(createPayload.code, "CL");
  assert.equal(createPayload.maxCarryForwardDays, 0);
  assert.deepEqual(createPayload.applicableEmploymentStatuses, [
    "active",
    "probation",
  ]);
  assert.equal(createPayload.maxConsecutiveDays, 5);

  // Carry forward exceeding annual allocation must fail
  assert.throws(() =>
    LeaveTypeFormSchema.parse({
      name: "Earned Leave",
      code: "EL",
      isPaid: true,
      annualAllocation: 10,
      allowHalfDay: true,
      allowNegativeBalance: false,
      allowDuringNoticePeriod: false,
      applicableEmploymentStatuses: ["active"],
      deductWeekends: false,
      deductHolidays: false,
      requiresAttachment: false,
      isCarryForwardEnabled: true,
      maxCarryForwardDays: 15,
      isActive: true,
    }),
  );

  // Empty employment statuses must fail
  assert.throws(() =>
    CreateLeaveTypeSchema.parse({
      name: "Invalid",
      code: "INV",
      isPaid: true,
      annualAllocation: 5,
      allowHalfDay: false,
      allowNegativeBalance: false,
      allowDuringNoticePeriod: false,
      applicableEmploymentStatuses: [],
      deductWeekends: false,
      deductHolidays: false,
      requiresAttachment: false,
      isCarryForwardEnabled: false,
      maxCarryForwardDays: 0,
      isActive: true,
    }),
  );

  // Clearing an existing maxConsecutiveDays value on edit emits explicit null
  const updatePayload = buildUpdateLeaveTypePayload(
    {
      name: "Casual Leave",
      code: "CL",
      description: "",
      isPaid: true,
      annualAllocation: 12,
      allowHalfDay: true,
      allowNegativeBalance: false,
      allowDuringNoticePeriod: false,
      applicableEmploymentStatuses: ["active"],
      deductWeekends: false,
      deductHolidays: false,
      maxConsecutiveDays: undefined,
      requiresAttachment: false,
      isCarryForwardEnabled: true,
      maxCarryForwardDays: 4,
      isActive: true,
    },
    true,
  );
  assert.equal(updatePayload.maxConsecutiveDays, null);
  assert.deepEqual(UpdateLeaveTypeSchema.parse({ isActive: false }), {
    isActive: false,
  });
  assert.deepEqual(UpdateHolidaySchema.parse({ name: "Republic Day" }), {
    name: "Republic Day",
  });

  // Unsupported query params (e.g. search) are omitted cleanly
  const normalizedQuery = normalizeLeaveTypeQueryParams({
    page: 2,
    limit: 25,
    isActive: true,
    isPaid: false,
    // @ts-expect-error testing runtime stripping of unsupported key
    search: "casual",
  });
  assert.deepEqual(normalizedQuery, {
    page: 2,
    limit: 25,
    isActive: true,
    isPaid: false,
  });
});

test("2. Holiday Zod schemas enforce leap-year calendar dates, branch ObjectId / null scope, and date ranges", () => {
  assert.equal(isValidIsoCalendarDate("2024-02-29"), true);
  assert.equal(isValidIsoCalendarDate("2025-02-29"), false);
  assert.equal(isValidIsoCalendarDate("2025-04-31"), false);

  assert.throws(() =>
    HolidayFormSchema.parse({
      name: "Leap Bug",
      date: "2025-02-29",
      type: "PUBLIC",
      branchId: "",
      isActive: true,
    }),
  );

  const orgHoliday = buildCreateHolidayPayload({
    name: "Republic Day",
    date: "2026-01-26",
    type: "PUBLIC",
    branchId: "",
    description: "  National Holiday ",
    isActive: true,
  });
  assert.equal(orgHoliday.branchId, null);
  assert.equal(orgHoliday.description, "National Holiday");

  const branchUpdate = buildUpdateHolidayPayload({
    name: "Regional Day",
    date: "2026-05-01",
    type: "REGIONAL",
    branchId: BRANCH_ID,
    description: "",
    isActive: false,
  });
  assert.equal(branchUpdate.branchId, BRANCH_ID);
  assert.equal(branchUpdate.isActive, false);

  assert.throws(() =>
    ListHolidaysQuerySchema.parse({
      startDate: "2026-06-10",
      endDate: "2026-06-01",
    }),
  );

  assert.deepEqual(
    normalizeHolidayQueryParams({
      year: 2026,
      branchId: BRANCH_ID,
      isActive: true,
      page: 1,
      limit: 10,
    }),
    {
      year: 2026,
      branchId: BRANCH_ID,
      isActive: true,
      page: 1,
      limit: 10,
    },
  );

  assert.deepEqual(
    normalizeHolidayQueryParams({ branchId: "company" }),
    { branchId: "company" },
  );
  assert.deepEqual(
    normalizeHolidayQueryParams({ branchId: "null" }),
    { branchId: "null" },
  );
});

test("3. Weekly Off Zod schemas validate days/occurrences, date ranges, and strip branchId from update payloads", () => {
  const createPayload = buildCreateWeeklyOffPayload({
    name: "Alternate Saturdays",
    description: "2nd & 4th Saturday + all Sundays",
    branchId: BRANCH_ID,
    days: [
      { dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] },
      { dayOfWeek: 6, occurrences: [4, 2, 2] },
    ],
    effectiveFrom: "2026-01-01",
    effectiveTo: "",
    isActive: true,
  });
  assert.equal(createPayload.branchId, BRANCH_ID);
  assert.deepEqual(createPayload.days[1].occurrences, [2, 4]);
  assert.equal("effectiveTo" in createPayload, false);

  // Critical backend DTO rule: PATCH UpdateWeeklyOffConfigDto forbids branchId
  const updatePayload = buildUpdateWeeklyOffPayload({
    name: "Alternate Saturdays Updated",
    description: "",
    branchId: BRANCH_ID,
    days: [{ dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] }],
    effectiveFrom: "2026-02-01",
    effectiveTo: "2026-12-31",
    isActive: true,
  });
  assert.equal("branchId" in updatePayload, false);
  assert.equal(updatePayload.effectiveTo, "2026-12-31");

  // Passing branchId directly into UpdateWeeklyOffSchema must reject
  assert.throws(() =>
    UpdateWeeklyOffSchema.parse({
      name: "Invalid Update",
      branchId: BRANCH_ID,
    }),
  );

  // Duplicate dayOfWeek must reject
  assert.throws(() =>
    WeeklyOffFormSchema.parse({
      name: "Dup Day",
      branchId: "",
      days: [
        { dayOfWeek: 6, occurrences: [2] },
        { dayOfWeek: 6, occurrences: [4] },
      ],
      effectiveFrom: "2026-01-01",
      effectiveTo: "",
      isActive: true,
    }),
  );

  // effectiveTo < effectiveFrom must reject
  assert.throws(() =>
    WeeklyOffFormSchema.parse({
      name: "Bad Dates",
      branchId: "",
      days: [{ dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] }],
      effectiveFrom: "2026-05-10",
      effectiveTo: "2026-05-01",
      isActive: true,
    }),
  );

  assert.equal(
    ListWeeklyOffQuerySchema.parse({ branchId: "company", isActive: true })
      .branchId,
    "company",
  );

  assert.equal(
    formatWeeklyOffDaysSummary([
      { dayOfWeek: 6, occurrences: [2, 4] },
      { dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] },
    ]),
    "Sun (All) · Sat (2nd, 4th)",
  );
});

test("4. Error mappers handle 400 validation issues, 409 conflicts, and 403 permission errors cleanly", () => {
  const ltDupCode = mapLeaveTypeSubmissionError(
    new ApiError({ status: 409, message: "Leave type with code CL already exists" }),
  );
  assert.equal(
    ltDupCode.fieldErrors.code,
    "A leave type with this code already exists.",
  );
  assert.equal(ltDupCode.toastError, null);

  const ltForbidden = mapLeaveTypeSubmissionError(
    new ApiError({ status: 403, message: "Insufficient permissions" }),
  );
  assert.equal(ltForbidden.toastError?.title, "Permission denied");

  const holidayConflict = mapHolidaySubmissionError(
    new ApiError({ status: 409, message: "Holiday already exists for date" }),
  );
  assert.ok(holidayConflict.fieldErrors.date);

  const weeklyOverlap = mapWeeklyOffSubmissionError(
    new ApiError({ status: 409, message: "Overlapping effective date window exists for branch" }),
  );
  assert.ok(weeklyOverlap.fieldErrors.effectiveFrom);
  assert.equal(weeklyOverlap.toastError?.title, "Schedule date overlap");
});

test("5. Service API functions forward signals, enforce strict DTOs, and invalidate caches precisely", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url.includes("/leaves/types/") && method === "DELETE") {
      return jsonResponse({ success: true });
    }
    if (url.includes("/leaves/types")) {
      if (method === "GET" && !url.endsWith(LEAVE_TYPE_ID)) {
        return jsonResponse({
          success: true,
          data: [],
          meta: { total: 0, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
        });
      }
      return jsonResponse({
        success: true,
        data: { id: LEAVE_TYPE_ID, name: "Casual Leave", code: "CL" },
      });
    }
    if (url.includes("/leaves/holidays/") && method === "DELETE") {
      return jsonResponse({ success: true });
    }
    if (url.includes("/leaves/holidays")) {
      if (method === "GET" && !url.endsWith(HOLIDAY_ID)) {
        return jsonResponse({
          success: true,
          data: [],
          meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
        });
      }
      return jsonResponse({
        success: true,
        data: { id: HOLIDAY_ID, name: "Republic Day", date: "2026-01-26" },
      });
    }
    if (url.includes("/work-schedules/weekly-offs/effective")) {
      return jsonResponse({
        success: true,
        data: {
          isWeeklyOff: true,
          date: "2026-01-11",
          source: "COMPANY_DEFAULT",
          configuration: null,
        },
      });
    }
    if (url.includes("/work-schedules/weekly-offs/") && method === "DELETE") {
      return jsonResponse({ success: true });
    }
    return jsonResponse({
      success: true,
      data: { id: WEEKLY_OFF_ID, name: "Standard Off" },
      meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
    });
  }) as typeof fetch;

  try {
    const ac = new AbortController();
    await listLeaveTypes({ page: 1, limit: 10, isActive: true }, { signal: ac.signal });
    await getLeaveTypeById(LEAVE_TYPE_ID, { signal: ac.signal });
    await createLeaveType({ name: "Casual Leave", code: "cl" });
    await updateLeaveType(LEAVE_TYPE_ID, { name: "Casual Leave Updated" });
    await toggleLeaveTypeStatus(LEAVE_TYPE_ID, false);
    await deleteLeaveType(LEAVE_TYPE_ID);

    await listHolidays({ year: 2026, page: 1, limit: 10 }, { signal: ac.signal });
    await getHolidayById(HOLIDAY_ID, { signal: ac.signal });
    await createHoliday({ name: "Republic Day", date: "2026-01-26", type: "PUBLIC", branchId: null });
    await updateHoliday(HOLIDAY_ID, { isActive: false });
    await deleteHoliday(HOLIDAY_ID);

    await listWeeklyOffConfigs({ branchId: "company", page: 1, limit: 10 }, { signal: ac.signal });
    await getWeeklyOffConfigById(WEEKLY_OFF_ID, { signal: ac.signal });
    const eff = await getEffectiveWeeklyOff({ date: "2026-01-11" }, { signal: ac.signal });
    assert.equal(eff.source, "COMPANY_DEFAULT");
    await createWeeklyOffConfig({
      name: "Sundays",
      branchId: null,
      days: [{ dayOfWeek: 0, occurrences: [1, 2, 3, 4, 5] }],
      effectiveFrom: "2026-01-01",
    });
    await updateWeeklyOffConfig(WEEKLY_OFF_ID, { name: "Sundays Updated" });
    await toggleWeeklyOffStatus(WEEKLY_OFF_ID, false);
    await deleteWeeklyOffConfig(WEEKLY_OFF_ID);

    assert.equal(calls.length, 18);
    assert.ok(calls[0].url.includes("/leaves/types?"));
    assert.equal(calls[2].method, "POST");
    assert.equal(JSON.parse(calls[2].body!).code, "CL");
    assert.equal(calls[4].method, "PATCH");
    assert.ok(calls[4].url.endsWith(`/leaves/types/${LEAVE_TYPE_ID}/status`));
    assert.equal(calls[15].method, "PATCH");
    assert.equal("branchId" in JSON.parse(calls[15].body!), false);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Verify targeted cache invalidation preserves other leave-types detail keys while invalidating lists + root lookup
  const queryClient = new QueryClient();
  queryClient.setQueryData(leaveTypeKeys.all, { data: [], meta: {} });
  queryClient.setQueryData(leaveTypeKeys.list({ page: 1, limit: 10 }), { data: [], meta: {} });
  queryClient.setQueryData(leaveTypeKeys.detail(LEAVE_TYPE_ID), { id: LEAVE_TYPE_ID });
  queryClient.setQueryData(holidayKeys.list({ year: 2026 }), { data: [], meta: {} });
  queryClient.setQueryData(weeklyOffKeys.list({ page: 1 }), { data: [], meta: {} });
  queryClient.setQueryData(weeklyOffKeys.effective({ date: "2026-01-11" }), { isWeeklyOff: true });

  await invalidateLeaveTypeQueries(queryClient, LEAVE_TYPE_ID);
  await invalidateHolidayQueries(queryClient, HOLIDAY_ID);
  await invalidateWeeklyOffQueries(queryClient, WEEKLY_OFF_ID);

  assert.equal(queryClient.getQueryState(leaveTypeKeys.all)?.isInvalidated, true);
  assert.equal(
    queryClient.getQueryState(leaveTypeKeys.list({ page: 1, limit: 10 }))?.isInvalidated,
    true,
  );
  assert.equal(
    queryClient.getQueryState(leaveTypeKeys.detail(LEAVE_TYPE_ID))?.isInvalidated,
    true,
  );
  assert.equal(
    queryClient.getQueryState(holidayKeys.list({ year: 2026 }))?.isInvalidated,
    true,
  );
  assert.equal(
    queryClient.getQueryState(weeklyOffKeys.list({ page: 1 }))?.isInvalidated,
    true,
  );
  assert.equal(
    queryClient.getQueryState(weeklyOffKeys.effective({ date: "2026-01-11" }))?.isInvalidated,
    true,
  );
});

test("6. Frontend source guards enforce accuracy & non-regression across Phase 1 modules", () => {
  const leaveTypesUi = readSrc("src/features/hr/leaves/components/LeaveTypesTabSection.tsx");
  const leavesPage = readSrc("src/app/(protected)/hr/leaves/page.tsx");
  const holidaysPage = readSrc("src/app/(protected)/hr/holidays/page.tsx");
  const weeklyOffModal = readSrc("src/features/hr/schedules/components/WeeklyOffFormModal.tsx");

  // Represent 0 maxCarryForwardDays when enabled as Unlimited
  assert.equal(leaveTypesUi.includes("Unlimited"), true);

  // ESS / non-Phase-1 tabs remain intact in leaves/page.tsx
  assert.ok(leavesPage.includes("LeaveRequests") || leavesPage.includes("Requests & Approvals"));
  assert.ok(leavesPage.includes("LeaveBalances") || leavesPage.includes("Leave Balances"));
  assert.ok(leavesPage.includes("Comp-Off"));
  assert.ok(leavesPage.includes("<LeaveTypesTabSection"));

  // Holidays & Weekly Off use DataTable, org-wide scope filter & schema builders
  assert.ok(holidaysPage.includes("DataTable"));
  assert.ok(holidaysPage.includes("HolidayConfirmModal"));
  assert.ok(holidaysPage.includes('"company"'));
  assert.ok(holidaysPage.includes("alignHolidayFiltersForSavedItem"));
  assert.ok(weeklyOffModal.includes("buildUpdateWeeklyOffPayload"));
  assert.ok(weeklyOffModal.includes("Branch Scope (Read-Only)"));
});

test("7. HR Holidays filter alignment prevents newly created holidays from being hidden by active filters", () => {
  const alignedCrossYear = alignHolidayFiltersForSavedItem(
    {
      yearInput: "2026",
      branchFilter: "company",
      statusFilter: "active",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    },
    {
      date: "2027-01-26",
      year: 2027,
      branchId: BRANCH_ID,
      isActive: false,
    },
  );
  assert.deepEqual(alignedCrossYear, {
    yearInput: "2027",
    branchFilter: "",
    statusFilter: "all",
    startDate: "2026-01-01",
    endDate: "",
  });

  const alignedBeforeStartDate = alignHolidayFiltersForSavedItem(
    {
      yearInput: "2026",
      branchFilter: "",
      statusFilter: "all",
      startDate: "2026-01-01",
      endDate: "",
    },
    {
      date: "2025-12-25",
      year: 2025,
      branchId: null,
      isActive: true,
    },
  );
  assert.deepEqual(alignedBeforeStartDate, {
    yearInput: "2025",
    branchFilter: "",
    statusFilter: "all",
    startDate: "",
    endDate: "",
  });

  const preservedMatchingFilters = alignHolidayFiltersForSavedItem(
    {
      yearInput: "",
      branchFilter: BRANCH_ID,
      statusFilter: "active",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
    },
    {
      date: "2027-01-26",
      year: 2027,
      branchId: null,
      isActive: true,
    },
  );
  assert.deepEqual(preservedMatchingFilters, {
    yearInput: "",
    branchFilter: BRANCH_ID,
    statusFilter: "active",
    startDate: "2027-01-01",
    endDate: "2027-12-31",
  });
});

test("8. Unlimited carry-forward (maxCarryForwardDays = 0) is supported across schemas and UI components", () => {
  const unlimitedPayload = buildCreateLeaveTypePayload({
    name: "Privilege Leave",
    code: "PL",
    isPaid: true,
    annualAllocation: 18,
    allowHalfDay: true,
    allowNegativeBalance: false,
    allowDuringNoticePeriod: false,
    applicableEmploymentStatuses: ["active", "probation"],
    deductWeekends: false,
    deductHolidays: false,
    maxConsecutiveDays: undefined,
    requiresAttachment: false,
    isCarryForwardEnabled: true,
    maxCarryForwardDays: 0,
    isActive: true,
  });
  assert.equal(unlimitedPayload.isCarryForwardEnabled, true);
  assert.equal(unlimitedPayload.maxCarryForwardDays, 0);

  const carryForwardModalSrc = readSrc(
    "src/features/hr/leaves/components/CarryForwardModal.tsx",
  );
  const leaveTypeFormSrc = readSrc(
    "src/features/hr/leaves/components/LeaveTypeFormModal.tsx",
  );
  const leaveTypesTabSrc = readSrc(
    "src/features/hr/leaves/components/LeaveTypesTabSection.tsx",
  );
  const balanceOpsSrc = readSrc(
    "src/features/hr/leaves/components/BalanceOperationsSection.tsx",
  );

  assert.equal(
    carryForwardModalSrc.includes("lt.maxCarryForwardDays > 0"),
    true,
  );
  assert.equal(
    carryForwardModalSrc.includes(
      "lt.isActive && lt.isCarryForwardEnabled && lt.maxCarryForwardDays > 0",
    ),
    false,
  );
  assert.ok(carryForwardModalSrc.includes("Unlimited"));
  assert.ok(leaveTypesTabSrc.includes('"Unlimited"'));
  assert.equal(leaveTypeFormSrc.includes("not unlimited"), false);
  assert.ok(leaveTypeFormSrc.includes("unlimited carry-forward"));
  assert.ok(balanceOpsSrc.includes('"Unlimited"'));
});

test("9. Safe Leave Type deletion error handling & Deactivate Instead action in modal", () => {
  const confirmModalSrc = readSrc(
    "src/features/hr/leaves/components/LeaveTypeConfirmModal.tsx",
  );
  const tabSectionSrc = readSrc(
    "src/features/hr/leaves/components/LeaveTypesTabSection.tsx",
  );

  assert.ok(confirmModalSrc.includes("errorMsg"));
  assert.ok(confirmModalSrc.includes("Deactivate Instead"));
  assert.ok(tabSectionSrc.includes("confirmError"));
  assert.ok(tabSectionSrc.includes("onSwitchToDeactivate"));
});

test("10. Leave Type UX fixes: step back page on deleting sole last-page row & accurate modal description", () => {
  const tabSectionSrc = readSrc(
    "src/features/hr/leaves/components/LeaveTypesTabSection.tsx",
  );
  const leaveTypeFormSrc = readSrc(
    "src/features/hr/leaves/components/LeaveTypeFormModal.tsx",
  );

  // Only delete mutation steps back page when deleting the sole row on page > 1
  assert.match(
    tabSectionSrc,
    /intent\.type === "delete" && leaveTypes\.length <= 1 && page > 1[\s\S]*?setPage\(\(prev\) => Math\.max\(1, prev - 1\)\)/,
  );
  assert.ok(tabSectionSrc.includes("await invalidateLeaveTypeQueries(queryClient, intent.leaveType.id)"));

  // Modal copy describes annual allocations & carry-forward without unsupported periodic accrual wording
  assert.equal(leaveTypeFormSrc.toLowerCase().includes("accrual"), false);
  assert.ok(
    leaveTypeFormSrc.includes(
      "Configure annual leave allocations, carry-forward limits, and eligible employment statuses.",
    ),
  );
});

test("11. Holiday UX fixes: delete pagination clamp and inline confirmation modal error handling", async () => {
  const { HolidayConfirmModal } = await import(
    "../src/features/hr/leaves/components/HolidayConfirmModal.tsx"
  );
  const holidaysPageSrc = readSrc("src/app/(protected)/hr/holidays/page.tsx");
  const confirmModalSrc = readSrc(
    "src/features/hr/leaves/components/HolidayConfirmModal.tsx",
  );

  const sampleHoliday = {
    id: HOLIDAY_ID,
    name: "Foundation Day",
    date: "2026-08-18",
    year: 2026,
    type: "COMPANY" as const,
    branchId: null,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };

  // 1) Runtime rendering of HolidayConfirmModal across closed, clean open, delete failure & status-toggle failure
  const closedHtml = renderToStaticMarkup(
    React.createElement(HolidayConfirmModal, {
      intent: null,
      isPending: false,
      error: "Stale error should not render when closed",
      onClose: () => {},
      onConfirm: () => {},
    }),
  );
  assert.equal(closedHtml, "");

  const cleanDeleteHtml = renderToStaticMarkup(
    React.createElement(HolidayConfirmModal, {
      intent: { type: "delete", holiday: sampleHoliday },
      isPending: false,
      error: null,
      onClose: () => {},
      onConfirm: () => {},
    }),
  );
  assert.ok(cleanDeleteHtml.includes('role="dialog"'));
  assert.equal(cleanDeleteHtml.includes('role="alert"'), false);

  const deleteErrorMsg =
    "Cannot delete holiday within a finalized payroll period PR-2026-08.";
  const deleteFailureHtml = renderToStaticMarkup(
    React.createElement(HolidayConfirmModal, {
      intent: { type: "delete", holiday: sampleHoliday },
      isPending: false,
      error: deleteErrorMsg,
      onClose: () => {},
      onConfirm: () => {},
    }),
  );
  assert.ok(deleteFailureHtml.includes('role="dialog"'));
  assert.ok(deleteFailureHtml.includes('role="alert"'));
  assert.ok(deleteFailureHtml.includes(deleteErrorMsg));

  const statusErrorMsg =
    "Insufficient permissions to update holiday status (403).";
  const statusFailureHtml = renderToStaticMarkup(
    React.createElement(HolidayConfirmModal, {
      intent: { type: "deactivate", holiday: sampleHoliday },
      isPending: false,
      error: statusErrorMsg,
      onClose: () => {},
      onConfirm: () => {},
    }),
  );
  assert.ok(statusFailureHtml.includes('role="dialog"'));
  assert.ok(statusFailureHtml.includes('role="alert"'));
  assert.ok(statusFailureHtml.includes(statusErrorMsg));

  // 2) Source contracts in HolidayConfirmModal.tsx & hr/holidays/page.tsx:
  // Fix 1: Delete steps back when deleting sole row on page > 1 AND clamps page > meta.totalPages on delete only
  assert.match(
    holidaysPageSrc,
    /onMutate:\s*\(intent\)\s*=>\s*\{[\s\S]*?lastMutationTypeRef\.current\s*=\s*intent\.type;[\s\S]*?setConfirmError\(null\);/,
  );
  assert.match(
    holidaysPageSrc,
    /if\s*\(intent\.type\s*===\s*"delete"\)\s*\{[\s\S]*?if\s*\(holidays\.length\s*<=\s*1\s*&&\s*page\s*>\s*1\)\s*\{[\s\S]*?setPage\(\(prev\)\s*=>\s*Math\.max\(1,\s*prev\s*-\s*1\)\);/,
  );
  assert.match(
    holidaysPageSrc,
    /lastMutationTypeRef\.current\s*!==\s*"delete"[\s\S]*?const\s+lastValidPage\s*=\s*Math\.max\(1,\s*meta\.totalPages\);[\s\S]*?if\s*\(page\s*>\s*lastValidPage\)\s*\{\s*setPage\(lastValidPage\);/,
  );

  // Fix 2: Inline error prop + role="alert" + keep modal open on failure + close on success + preserve toast
  assert.ok(confirmModalSrc.includes("error?: string | null;"));
  assert.ok(confirmModalSrc.includes('role="alert"'));
  assert.ok(holidaysPageSrc.includes("error={confirmError}"));
  assert.match(
    holidaysPageSrc,
    /openConfirmModal\s*=\s*React\.useCallback\([\s\S]*?setConfirmError\(null\);[\s\S]*?setConfirmIntent\(intent\);/,
  );
  assert.match(
    holidaysPageSrc,
    /onSuccess:[\s\S]*?setConfirmError\(null\);[\s\S]*?setConfirmIntent\(null\);/,
  );
  assert.match(
    holidaysPageSrc,
    /onError:\s*\(err:\s*unknown\)\s*=>\s*\{[\s\S]*?setConfirmError\(msg\);[\s\S]*?toast\.error\("Action failed"/,
  );
  // Confirm onError never clears confirmIntent so modal remains open on delete/status failures
  const onErrorBlock = holidaysPageSrc.slice(
    holidaysPageSrc.indexOf("onError: (err: unknown)"),
    holidaysPageSrc.indexOf("const handleResetFilters"),
  );
  assert.equal(onErrorBlock.includes("setConfirmIntent(null)"), false);
});
