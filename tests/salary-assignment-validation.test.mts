import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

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
  formatSalaryJoiningDateDisplay,
  getInitialAssignEffectiveFrom,
  mapAssignSalaryError,
  toIsoCalendarDate,
  validateSalaryAssignmentEffectiveFrom,
} = await import(
  "../src/features/hr/salary/salaryAssignmentValidation.ts"
);
const { ApiError } = await import("../src/lib/error/apiError.ts");

test("1. Date helpers normalize ISO dates, format DD MMM YYYY, and validate effectiveFrom against dateOfJoining", () => {
  assert.equal(toIsoCalendarDate("2026-12-04T00:00:00.000Z"), "2026-12-04");
  assert.equal(toIsoCalendarDate("2026-02-30"), null);
  assert.equal(
    formatSalaryJoiningDateDisplay("2026-12-04T00:00:00.000Z"),
    "04 Dec 2026",
  );

  // Earlier than joining date -> clear joining date error
  assert.equal(
    validateSalaryAssignmentEffectiveFrom(
      "2026-12-01",
      "2026-12-04T00:00:00.000Z",
    ),
    "Effective date cannot be earlier than the employee's joining date (04 Dec 2026).",
  );

  // Equal to or after joining date -> clears immediately (null)
  assert.equal(
    validateSalaryAssignmentEffectiveFrom(
      "2026-12-04",
      "2026-12-04T00:00:00.000Z",
    ),
    null,
  );
  assert.equal(
    validateSalaryAssignmentEffectiveFrom(
      "2026-12-10",
      "2026-12-04T00:00:00.000Z",
    ),
    null,
  );

  // Initial default clamps up if employee joining date is in the future
  assert.equal(
    getInitialAssignEffectiveFrom("2026-12-10T00:00:00.000Z", "2026-12-06"),
    "2026-12-10",
  );
  assert.equal(
    getInitialAssignEffectiveFrom("2026-12-04T00:00:00.000Z", "2026-12-06"),
    "2026-12-06",
  );
});

test("2. mapAssignSalaryError maps backend validation/conflict errors inline (no toast) and reserves toasts for server/network errors", () => {
  // Backend 400 joining date rejection -> maps inline to effectiveFrom with friendly formatted date, no toast
  const joiningErr = new ApiError({
    status: 400,
    message:
      "Salary assignment effectiveFrom (2026-12-01) cannot precede the employee date of joining (2026-12-04).",
  });
  assert.deepEqual(mapAssignSalaryError(joiningErr, "2026-12-04"), {
    fieldErrors: {
      effectiveFrom:
        "Effective date cannot be earlier than the employee's joining date (04 Dec 2026).",
    },
    formError: null,
    shouldToast: false,
  });

  // Backend 409 conflicting interval -> maps inline to effectiveFrom, no toast
  const conflictErr = new ApiError({
    status: 409,
    message:
      "Conflicting salary assignment already exists for period [2026-12-04 to ongoing].",
  });
  const mappedConflict = mapAssignSalaryError(conflictErr, "2026-12-04");
  assert.equal(mappedConflict.shouldToast, false);
  assert.ok(mappedConflict.fieldErrors.effectiveFrom?.includes("Conflicting"));

  // Backend structured details array -> maps directly to allowed field, no toast
  const structuredErr = new ApiError({
    status: 400,
    message: "Request validation failed",
    details: [{ field: "effectiveFrom", message: "Invalid effective date" }],
  });
  assert.deepEqual(mapAssignSalaryError(structuredErr, "2026-12-04"), {
    fieldErrors: { effectiveFrom: "Invalid effective date" },
    formError: null,
    shouldToast: false,
  });

  // Structure error -> maps to salaryStructureId, no toast
  const structErr = new ApiError({
    status: 400,
    message: "Cannot assign inactive salary structure 'Old CTC' (OLD).",
  });
  assert.equal(mapAssignSalaryError(structErr).shouldToast, false);
  assert.ok(
    mapAssignSalaryError(structErr).fieldErrors.salaryStructureId?.includes(
      "inactive salary structure",
    ),
  );

  // Unexpected 500 server error & network TypeError -> preserve toast notification
  assert.equal(
    mapAssignSalaryError(
      new ApiError({ status: 500, message: "Internal Server Error" }),
    ).shouldToast,
    true,
  );
  assert.equal(
    mapAssignSalaryError(new TypeError("Failed to fetch")).shouldToast,
    true,
  );
});

test("3. Employee Details modal Salary tab wires min date, disabled submit, inline error clearing, and no duplicate toast", () => {
  const pageSrc = readSrc("src/app/(protected)/hr/employees/page.tsx");

  assert.ok(pageSrc.includes("min={assignJoiningDateMin ?? undefined}"));
  assert.ok(pageSrc.includes("error={assignEffectiveFromError ?? undefined}"));
  assert.ok(pageSrc.includes("noValidate"));
  assert.ok(
    pageSrc.includes(
      "!assignStructId ||\n                            isAssignDateInvalid ||\n                            assigningSalary",
    ) || pageSrc.includes("isAssignDateInvalid"),
  );
  assert.ok(pageSrc.includes("setAssignServerFieldErrors"));
  assert.ok(pageSrc.includes("if (mapped.shouldToast)"));

  const inputSrc = readSrc("src/components/ui/input.tsx");
  assert.ok(inputSrc.includes("border-destructive"));
  assert.ok(inputSrc.includes('role="alert"'));
});
