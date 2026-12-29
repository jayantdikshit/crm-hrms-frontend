import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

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
  clampQueuePage,
  evaluateManagerDashboardCapabilities,
  resolvePendingKpiCardState,
} = await import("../src/features/dashboard/managerDashboardUtils.ts");
const { HrExpenseApprovalSchema } = await import("../src/schemas/expense.schema.ts");
const { formatIsoDateToDDMMYYYY } = await import("../src/schemas/date.utils.ts");
const { PERMISSIONS } = await import("../src/lib/permissions/permissions.ts");

function makePermHelpers(perms: readonly string[], isAuthenticated = true) {
  const permSet = new Set(perms);
  const hasPermission = (p: string) =>
    isAuthenticated && (permSet.has("*") || permSet.has(p));
  const hasAnyPermission = (...ps: string[]) => ps.some(hasPermission);
  return { hasPermission, hasAnyPermission };
}

test("1. Manager KPI state synchronization, queue clamping, and capability gating behave accurately", () => {
  const overviewCountFirst = resolvePendingKpiCardState({
    canQueryQueue: true,
    backendCount: 4,
    queueTotal: undefined,
    isLoadingOverview: false,
    hasOverviewData: true,
    isLoadingQueue: true,
    hasQueueData: false,
    isQueueError: false,
  });
  assert.deepEqual(overviewCountFirst, { status: "ready", value: 4 });

  // After approval/rejection refreshes queue total, queueTotal wins immediately
  const syncedQueueCount = resolvePendingKpiCardState({
    canQueryQueue: true,
    backendCount: 4,
    queueTotal: 3,
    isLoadingOverview: false,
    hasOverviewData: true,
    isLoadingQueue: false,
    hasQueueData: true,
    isQueueError: false,
  });
  assert.deepEqual(syncedQueueCount, { status: "ready", value: 3 });

  // Unauthorized manager cannot see KPI or fetch queue
  const unauthorized = evaluateManagerDashboardCapabilities({
    isAuthenticated: true,
    isHrmsRestricted: false,
    isCheckingHrmsEligibility: false,
    hasLinkedEmployeeProfile: true,
    ...makePermHelpers([PERMISSIONS.LEAVE_REQUESTS_VIEW_PENDING_APPROVALS]),
  });
  assert.equal(unauthorized.canViewPendingTeamExpenses, false);
  assert.equal(unauthorized.canApproveTeamExpenses, false);
  assert.equal(unauthorized.canFetchScopedTeamExpenses, false);

  // Page clamp navigates back after last claim on page 2 is approved/rejected
  assert.equal(clampQueuePage(2, 1), 1);
  assert.equal(clampQueuePage(3, 0), 1);
  assert.equal(formatIsoDateToDDMMYYYY("2026-12-29"), "29/12/2026");
});

test("2. Rejection schema enforces mandatory trimmed 5..500 char reason and allows optional remarks on approve", () => {
  assert.equal(
    HrExpenseApprovalSchema.safeParse({ decision: "APPROVE", remarks: "  OK  " })
      .success,
    true,
  );
  assert.equal(
    HrExpenseApprovalSchema.safeParse({ decision: "REJECT", reason: "   no  " })
      .success,
    false,
  );
  const validReject = HrExpenseApprovalSchema.safeParse({
    decision: "REJECT",
    reason: "  Missing original hotel folio invoice  ",
  });
  assert.equal(validReject.success, true);
  if (validReject.success) {
    assert.equal(validReject.data.reason, "Missing original hotel folio invoice");
  }
});

test("3. ManagerWorkspaceShell, ExpenseDetailModal, and ManagerExpenseDecisionModal wire Stage-1 Manager flow without HR leaks", () => {
  const shellSrc = readSrc(
    "src/features/dashboard/components/ManagerWorkspaceShell.tsx",
  );
  const detailSrc = readSrc(
    "src/features/hr/expenses/components/ExpenseDetailModal.tsx",
  );
  const modalSrc = readSrc(
    "src/features/hr/expenses/components/ManagerExpenseDecisionModal.tsx",
  );

  // KPI + Queue + Pagination + Self-approval guard
  assert.ok(shellSrc.includes("Pending Expense Approvals"));
  assert.ok(shellSrc.includes('data-testid="manager-kpi-pending-expenses"'));
  assert.ok(shellSrc.includes('data-testid="manager-pending-expenses-section"'));
  assert.ok(shellSrc.includes("listManagerPendingExpenses"));
  assert.ok(shellSrc.includes("expenseKeys.managerPendingList"));
  assert.ok(shellSrc.includes("const [expenseLimit, setExpenseLimit] = React.useState(20)"));
  assert.ok(shellSrc.includes("clampQueuePage(\n      expensePage,\n      expensePendingRes?.meta?.totalPages"));
  assert.ok(shellSrc.includes("caps.canViewPendingTeamExpenses"));
  assert.ok(shellSrc.includes("caps.canFetchScopedTeamExpenses"));
  assert.ok(shellSrc.includes("caps.canApproveTeamExpenses"));
  assert.ok(shellSrc.includes("!caps.canViewPendingTeamExpenses"));
  assert.ok(shellSrc.includes("refetchExpensePending"));
  assert.ok(shellSrc.includes("formatIsoDateToDDMMYYYY(row.original.expenseDate)"));
  assert.ok(shellSrc.includes("Own Claim"));
  assert.ok(shellSrc.includes('mode="manager"'));
  assert.ok(shellSrc.includes("ManagerExpenseDecisionModal"));

  // Existing queues preserved intact
  assert.ok(shellSrc.includes("Pending Leave Approvals"));
  assert.ok(shellSrc.includes("Pending WFH / On Duty Approvals"));
  assert.ok(shellSrc.includes("Pending Regularizations"));
  assert.ok(shellSrc.includes("Pending Comp-Off Reviews"));

  // Zero accidental HR expense API usage in Manager shell or Manager modal
  assert.equal(shellSrc.includes("listHrExpenses"), false);
  assert.equal(shellSrc.includes("listHrPendingExpenses"), false);
  assert.equal(shellSrc.includes("processHrExpenseApproval"), false);
  assert.equal(modalSrc.includes("processHrExpenseApproval"), false);

  // ExpenseDetailModal supports manager read mode cleanly & formats header/detail dates consistently
  assert.ok(detailSrc.includes('mode?: "my" | "hr" | "manager"'));
  assert.ok(detailSrc.includes("expenseKeys.managerDetail(expenseId, user?.id)"));
  assert.ok(detailSrc.includes('mode === "manager" || mode === "hr"'));
  assert.ok(detailSrc.includes("fetchExpenseReceiptDownloadUrl(record.id)"));
  assert.ok(
    detailSrc.includes(
      "Expense Date ${formatIsoDateToDDMMYYYY(record.expenseDate)}",
    ),
  );
  assert.equal(detailSrc.includes("Expense Date ${record.expenseDate}"), false);
  assert.equal(
    formatIsoDateToDDMMYYYY("2026-12-29T00:00:00.000Z"),
    "29/12/2026",
  );

  // Pending Expense table uses compact padding and responsive width constraints
  assert.ok(shellSrc.includes('headerCellClassName="px-2.5 py-2.5 text-[11px]"'));
  assert.ok(shellSrc.includes('bodyCellClassName="px-2.5 py-2.5"'));
  assert.ok(shellSrc.includes('tableClassName="w-full min-w-[760px] lg:min-w-0"'));

  // ExpenseDetailModal approval timeline shows accurate HR stage label per status
  assert.ok(detailSrc.includes("Pending manager review"));
  assert.ok(
    detailSrc.includes(
      'record.status === "PENDING_MANAGER_APPROVAL" ? (\n                <span className="text-muted-foreground">\n                  Received — Awaiting manager approval',
    ),
  );
  assert.ok(detailSrc.includes("Pending HR review"));
  assert.ok(detailSrc.includes("Not reached (rejected at manager stage)"));
  assert.ok(detailSrc.includes("Rejected at HR stage"));
  assert.ok(detailSrc.includes("Rejected at manager stage"));

  // ManagerExpenseDecisionModal enforces lock, 409 refresh, and manager invalidation
  assert.ok(modalSrc.includes("processManagerExpenseApproval"));
  assert.ok(modalSrc.includes("invalidateManagerExpenseQueries"));
  assert.ok(modalSrc.includes("submitLockRef"));
  assert.ok(modalSrc.includes("error.status === 409"));
});
