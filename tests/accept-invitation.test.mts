import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");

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

const { ApiError } = await import("../src/lib/error/apiError.ts");
const { mapAcceptInviteError } = await import("../src/lib/auth/acceptInvite.ts");

test("1. mapAcceptInviteError distinguishes invalid/unrecognized tokens from expired, revoked, and accepted tokens", () => {
  const invalidTokenErr = new ApiError({
    status: 400,
    error: "VALIDATION_ERROR",
    message: "Invalid or expired invitation token",
  });
  assert.equal(mapAcceptInviteError(invalidTokenErr).title, "Invalid Invitation Link");

  const expiredTokenErr = new ApiError({
    status: 400,
    error: "VALIDATION_ERROR",
    message: "Invitation token has expired",
  });
  assert.equal(mapAcceptInviteError(expiredTokenErr).title, "Invitation Expired");

  const revokedTokenErr = new ApiError({
    status: 400,
    error: "VALIDATION_ERROR",
    message: "Invitation token has been revoked",
  });
  assert.equal(mapAcceptInviteError(revokedTokenErr).title, "Invitation Revoked");

  const acceptedTokenErr = new ApiError({
    status: 400,
    error: "VALIDATION_ERROR",
    message: "Invitation token has already been accepted",
  });
  assert.equal(mapAcceptInviteError(acceptedTokenErr).title, "Invitation Already Used");
});

test("2. mapAcceptInviteError gives 404 missing/deleted employee a clear safe error without internal IDs", () => {
  const notFoundErr = new ApiError({
    status: 404,
    error: "RESOURCE_NOT_FOUND",
    message: "Employee record not found or has been deleted",
  });
  const mapped = mapAcceptInviteError(notFoundErr);
  assert.equal(mapped.title, "Employee Profile Unavailable");
  assert.match(mapped.description, /contact HR/i);
  assert.doesNotMatch(mapped.description, /[0-9a-f]{24}/i);
});

test("3. mapAcceptInviteError keeps 403 inactive existing user distinct from 401 password mismatch", () => {
  const inactiveUserErr = new ApiError({
    status: 403,
    error: "FORBIDDEN",
    message: "Existing user account is inactive or deleted",
  });
  assert.equal(mapAcceptInviteError(inactiveUserErr).title, "Access Not Permitted");

  const wrongPasswordErr = new ApiError({
    status: 401,
    error: "INVALID_CREDENTIALS",
    message: "Invalid password for existing user account",
  });
  assert.equal(mapAcceptInviteError(wrongPasswordErr).title, "Password Verification Failed");
});

test("4. mapAcceptInviteError separates missing default role 500 from generic 500 and strips stack/ObjectId leaks", () => {
  const roleMissingErr = new ApiError({
    status: 500,
    error: "RESOURCE_NOT_FOUND",
    message:
      "Default Employee role is not configured. An administrator must configure an active default Employee role in Role Management before invitations can be accepted.",
  });
  assert.equal(mapAcceptInviteError(roleMissingErr).title, "System Configuration Pending");

  const generic500Err = new ApiError({
    status: 500,
    error: "INTERNAL_SERVER_ERROR",
    message: "Unexpected error at D:\\dev\\crm-hrms-api\\src\\modules\\auth\\auth.service.ts:511 (507f1f77bcf86cd799439011)",
  });
  const mapped500 = mapAcceptInviteError(generic500Err);
  assert.equal(mapped500.title, "Temporary Server Issue");
  assert.doesNotMatch(mapped500.description, /auth\.service\.ts|507f1f77bcf86cd799439011/);

  const leakedFallbackErr = new Error(
    "TypeError: Cannot read 507f1f77bcf86cd799439011\n    at acceptInvite (src/modules/auth/auth.service.ts:511:5)",
  );
  const mappedFallback = mapAcceptInviteError(leakedFallbackErr);
  assert.equal(mappedFallback.title, "Invitation Acceptance Failed");
  assert.equal(mappedFallback.description, "Unable to accept invitation. Please try again.");
});

test("5. AcceptInvitationPage renders inline alert only (no duplicate toast.error) and guards duplicate submits", () => {
  const pageSource = fs.readFileSync(
    path.join(root, "src/app/(auth)/accept-invitation/page.tsx"),
    "utf8",
  );

  assert.doesNotMatch(
    pageSource,
    /toast\.error\s*\(/,
    "AcceptInvitationPage should not show duplicate toast.error alongside inline role=alert banner",
  );
  assert.match(pageSource, /role="alert"/);
  assert.match(pageSource, /submitLockRef\.current/);
  assert.match(pageSource, /disabled=\{isSubmitting\}/);
});
