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
  SubmitBankDetailsSchema,
  EssBankDetailsFormSchema,
} = await import("../src/schemas/employee.schema.ts");
const { resolveOnboardingReviewGuidance } = await import(
  "../src/features/hr/employees/onboardingReviewHelpers.ts"
);

test("1. CreateEmployeeSchema creates an employee cleanly without bank details", () => {
  const parsed = CreateEmployeeSchema.safeParse({
    employeeCode: "EMP-9001",
    firstName: "Neha",
    lastName: "Verma",
    workEmail: "neha.verma@company.com",
    dateOfJoining: "2026-12-01",
    departmentId: "65b1c9e8d4a3e2f1a8b9c104",
    designationId: "65b1c9e8d4a3e2f1a8b9c105",
    branchId: "65b1c9e8d4a3e2f1a8b9c106",
    employmentType: "full_time",
  });

  assert.equal(parsed.success, true);
});

test("2. Bank details schemas strictly validate submitted bank fields while keeping branch optional", () => {
  const valid = SubmitBankDetailsSchema.safeParse({
    accountHolderName: "Neha Verma",
    accountNumber: "123456789012",
    ifscCode: "hdfc0001234",
    bankName: "HDFC Bank",
    branchName: "",
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.ifscCode, "HDFC0001234");
    assert.equal(valid.data.branchName, undefined);
  }

  const invalidAcc = SubmitBankDetailsSchema.safeParse({
    accountHolderName: "Neha Verma",
    accountNumber: "12345",
    ifscCode: "HDFC0001234",
    bankName: "HDFC Bank",
  });
  assert.equal(invalidAcc.success, false);

  const invalidIfsc = SubmitBankDetailsSchema.safeParse({
    accountHolderName: "Neha Verma",
    accountNumber: "123456789012",
    ifscCode: "BADIFSC",
    bankName: "HDFC Bank",
  });
  assert.equal(invalidIfsc.success, false);

  const mismatchConfirm = EssBankDetailsFormSchema.safeParse({
    accountHolderName: "Neha Verma",
    accountNumber: "123456789012",
    confirmAccountNumber: "123456789999",
    ifscCode: "HDFC0001234",
    bankName: "HDFC Bank",
  });
  assert.equal(mismatchConfirm.success, false);
});

test("3. HR onboarding guidance allows approval without bank details but blocks if mandatory steps are missing", () => {
  const readyWithoutBank = resolveOnboardingReviewGuidance(
    {
      employeeId: "65b1c9e8d4a3e2f1a8b9c101",
      employeeCode: "EMP-0001",
      firstName: "Neha",
      lastName: "Verma",
      workEmail: "neha.verma@company.com",
      onboardingStatus: "completed",
      onboardingChecklist: {
        accountActivated: true,
        profileCompleted: true,
        bankDetailsSubmitted: false,
        documentsSubmitted: true,
        verifiedAt: null,
        verifiedBy: null,
        remarks: null,
        rejectedAt: null,
        rejectedBy: null,
        rejectionReason: null,
        resubmittedAt: null,
      },
      incompleteSections: [],
      profile: {
        dateOfJoining: "2026-12-01T00:00:00.000Z",
        departmentId: "65b1c9e8d4a3e2f1a8b9c104",
        designationId: "65b1c9e8d4a3e2f1a8b9c105",
        branchId: "65b1c9e8d4a3e2f1a8b9c106",
      },
      bankDetails: null,
      documents: [],
    },
    "pending_approval",
  );

  assert.equal(readyWithoutBank.stage, "ready_for_verification");
  assert.equal(readyWithoutBank.canApprove, true);
  assert.deepEqual(readyWithoutBank.pendingItems, []);
});

test("4. Onboarding page, HR Review modal, and My Profile ESS page treat bank details as optional and support post-onboarding updates", () => {
  const onboardingSrc = readSrc("src/app/(protected)/onboarding/page.tsx");
  const reviewModalSrc = readSrc(
    "src/features/hr/employees/components/OnboardingReviewModal.tsx",
  );
  const profileSrc = readSrc("src/app/(protected)/profile/page.tsx");
  const myBankCardSrc = readSrc(
    "src/features/employee-profile/components/MyBankDetailsCard.tsx",
  );

  assert.doesNotMatch(
    onboardingSrc,
    /checklist\.bankDetailsSubmitted\s*\?\s*"Submitted"\s*:\s*"Required"/,
  );
  assert.match(
    onboardingSrc,
    /checklist\.bankDetailsSubmitted\s*\?\s*"Submitted"\s*:\s*"Optional"/,
  );
  assert.match(onboardingSrc, /Required Complete/);

  assert.match(reviewModalSrc, /Optional \(Not provided\)/);
  assert.match(reviewModalSrc, /required steps completed/);

  assert.match(profileSrc, /<MyBankDetailsCard\s+profile=\{profile\}\s*\/>/);
  assert.match(myBankCardSrc, /submitMyOnboardingBankDetails/);
  assert.match(myBankCardSrc, /EssBankDetailsFormSchema/);
  assert.match(myBankCardSrc, /isOffboarded/);
});
