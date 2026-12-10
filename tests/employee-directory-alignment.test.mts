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

const { formatEmployeeJoinedDate, shouldShowDirectoryOnboardingReview } =
  await import("../src/features/hr/employees/directoryHelpers.ts");

test("1. formatEmployeeJoinedDate preserves formatting semantics across short/long dates and missing values", () => {
  assert.equal(formatEmployeeJoinedDate("2025-05-01T00:00:00.000Z"), "May 1, 2025");
  assert.equal(formatEmployeeJoinedDate("2026-09-28T00:00:00.000Z"), "Sep 28, 2026");
  assert.equal(formatEmployeeJoinedDate("2026-12-30T00:00:00.000Z"), "Dec 30, 2026");
  assert.equal(formatEmployeeJoinedDate(null), "Not set");
  assert.equal(formatEmployeeJoinedDate(undefined), "Not set");
  assert.equal(formatEmployeeJoinedDate("invalid-date"), "Not set");
});

test("2. Joined column prevents overlap via explicit width, nowrap, controlled truncation, and tooltip", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");

  const joinedSectionStart = dirSrc.indexOf('accessorKey: "dateOfJoining"');
  const actionsSectionStart = dirSrc.indexOf('id: "actions"');
  assert.ok(joinedSectionStart !== -1 && actionsSectionStart > joinedSectionStart);

  const joinedSection = dirSrc.slice(joinedSectionStart, actionsSectionStart);
  assert.ok(joinedSection.includes('header: "Joined"'));
  assert.ok(joinedSection.includes('headerClassName: "w-[136px] min-w-[136px] whitespace-nowrap"'));
  assert.ok(joinedSection.includes('cellClassName: "w-[136px] min-w-[136px] overflow-hidden"'));
  assert.ok(joinedSection.includes("whitespace-nowrap"));
  assert.ok(joinedSection.includes("title={joinedText}"));
  assert.ok(joinedSection.includes('<span className="font-medium truncate">{joinedText}</span>'));
});

test("3. View sits inside Actions column with consistent height/alignment alongside Review, Invite, Edit, and Delete", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const actionsStart = dirSrc.indexOf('id: "actions"');
  const actionsEnd = dirSrc.indexOf("if (!canView)", actionsStart);
  assert.ok(actionsStart !== -1 && actionsEnd > actionsStart);

  const actionsSection = dirSrc.slice(actionsStart, actionsEnd);

  // Column sizing reserves enough width for all 5 actions simultaneously without overlapping Joined
  assert.ok(actionsSection.includes('headerClassName: "w-[260px] min-w-[260px] text-right whitespace-nowrap"'));
  assert.ok(actionsSection.includes('cellClassName: "w-[260px] min-w-[260px] text-right whitespace-nowrap"'));
  assert.ok(actionsSection.includes('className="flex w-full items-center justify-end gap-1 flex-nowrap"'));

  // All 5 action buttons live inside Actions and preserve permission gates & handlers
  assert.ok(actionsSection.includes("onClick={() => openDetails(emp)}"));
  assert.ok(actionsSection.includes("<span>View</span>"));
  assert.ok(actionsSection.includes("{canReviewOnboarding && ("));
  assert.ok(actionsSection.includes("onClick={() => setReviewingEmp(emp)}"));
  assert.ok(actionsSection.includes("{canSendInvite && ("));
  assert.ok(actionsSection.includes("onClick={() => handleInviteEmployee(emp)}"));
  assert.ok(actionsSection.includes("{canEdit && ("));
  assert.ok(actionsSection.includes("onClick={() => openEditModal(emp)}"));
  assert.ok(actionsSection.includes("{canDelete && ("));
  assert.ok(actionsSection.includes("onClick={() => handleDeleteEmployee(emp)}"));

  // Consistent h-7 height across all 5 buttons and shrink-0 on buttons + icons
  const h7Count = (actionsSection.match(/className="h-7 /g) || []).length;
  const shrinkZeroCount = (actionsSection.match(/shrink-0"/g) || []).length;
  assert.equal(h7Count, 5);
  assert.equal(shrinkZeroCount, 10);
});

test("4. Directory table sizing avoids column squeezing and uses DataTable horizontal scroll on narrow viewports", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const dataTableSrc = readSrc("src/components/tables/DataTable.tsx");

  assert.ok(dataTableSrc.includes('<div className="overflow-x-auto">'));
  assert.ok(dirSrc.includes('tableClassName="min-w-[1220px] w-full table-fixed"'));

  // Sum of fixed widths (155 + 130 + 128 + 136 + 260 = 809) + minimum flexible widths (210 + 200 = 410) = 1219 <= 1220
  assert.ok(dirSrc.includes('headerClassName: "min-w-[210px]"'));
  assert.ok(dirSrc.includes('headerClassName: "w-[155px] min-w-[155px]"'));
  assert.ok(dirSrc.includes('headerClassName: "min-w-[200px]"'));
  assert.ok(dirSrc.includes('headerClassName: "w-[130px] min-w-[130px] whitespace-nowrap"'));
  assert.ok(dirSrc.includes('headerClassName: "w-[128px] min-w-[128px] whitespace-nowrap"'));

  // Confirm all-actions row condition still permits View + Review + Invite + Edit + Delete together
  const pendingInvitePendingApproval = {
    id: "emp-1",
    userId: null,
    employeeCode: "EMP-100",
    firstName: "Aarav",
    lastName: "Sharma",
    workEmail: "aarav@company.com",
    employmentStatus: "pending_approval",
    onboardingStatus: "pending_invite",
  } as Parameters<typeof shouldShowDirectoryOnboardingReview>[0];
  assert.equal(shouldShowDirectoryOnboardingReview(pendingInvitePendingApproval), true);
});
