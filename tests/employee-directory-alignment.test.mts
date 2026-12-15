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

test("2. Joined column prevents wrapping and provides formatted date tooltip", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");

  const joinedSectionStart = dirSrc.indexOf('accessorKey: "dateOfJoining"');
  const actionsSectionStart = dirSrc.indexOf('id: "actions"');
  assert.ok(joinedSectionStart !== -1 && actionsSectionStart > joinedSectionStart);

  const joinedSection = dirSrc.slice(joinedSectionStart, actionsSectionStart);
  assert.ok(joinedSection.includes('header: "Joined"'));
  assert.ok(joinedSection.includes('headerClassName: "whitespace-nowrap"'));
  assert.ok(joinedSection.includes('cellClassName: "whitespace-nowrap"'));
  assert.ok(joinedSection.includes("whitespace-nowrap tabular-nums"));
  assert.ok(joinedSection.includes("title={joinedText}"));
  assert.ok(joinedSection.includes('<span className="font-medium">{joinedText}</span>'));
});

test("3. View sits inside Actions column with consistent h-7 height alongside Review, Invite, Transfer, Edit, and Delete", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const actionsStart = dirSrc.indexOf('id: "actions"');
  const actionsEnd = dirSrc.indexOf("if (!canView)", actionsStart);
  assert.ok(actionsStart !== -1 && actionsEnd > actionsStart);

  const actionsSection = dirSrc.slice(actionsStart, actionsEnd);

  // Actions header & cell align right without wrapping
  assert.ok(actionsSection.includes('headerClassName: "text-right whitespace-nowrap"'));
  assert.ok(actionsSection.includes('cellClassName: "text-right whitespace-nowrap"'));
  assert.ok(actionsSection.includes('className="inline-flex items-center justify-end gap-1 flex-nowrap"'));

  // All 6 action buttons live inside Actions and preserve permission gates & handlers
  assert.ok(actionsSection.includes("onClick={() => openDetails(emp)}"));
  assert.ok(actionsSection.includes('title="View complete employee profile"'));
  assert.ok(actionsSection.includes("{canReviewOnboarding && ("));
  assert.ok(actionsSection.includes("onClick={() => setReviewingEmp(emp)}"));
  assert.ok(actionsSection.includes("{canSendInvite && ("));
  assert.ok(actionsSection.includes("onClick={() => handleInviteEmployee(emp)}"));
  assert.ok(actionsSection.includes("{canTransfer &&"));
  assert.ok(actionsSection.includes("onClick={() => setTransferEmp(emp)}"));
  assert.ok(actionsSection.includes("{canEdit && ("));
  assert.ok(actionsSection.includes("onClick={() => openEditModal(emp)}"));
  assert.ok(actionsSection.includes("{canDelete && ("));
  assert.ok(actionsSection.includes("onClick={() => handleDeleteEmployee(emp)}"));

  // Consistent h-7 height across all 6 action buttons
  const h7Count = (actionsSection.match(/className="h-7 /g) || []).length;
  assert.equal(h7Count, 6);
});

test("4. Directory table sizing avoids column squeezing and uses DataTable horizontal scroll on narrow viewports", () => {
  const dirSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");
  const dataTableSrc = readSrc("src/components/tables/DataTable.tsx");

  assert.ok(dataTableSrc.includes('<div className="overflow-x-auto">'));
  assert.ok(dirSrc.includes('tableClassName="w-full"'));

  // Constrained flexible cell widths prevent text overflow across Employee, Dept & Branch, and Contact
  assert.ok(dirSrc.includes('cellClassName: "max-w-[210px]"'));
  assert.ok(dirSrc.includes('cellClassName: "max-w-[160px]"'));
  assert.ok(dirSrc.includes('cellClassName: "max-w-[195px]"'));
  assert.ok(dirSrc.includes('headerClassName: "whitespace-nowrap"'));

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
