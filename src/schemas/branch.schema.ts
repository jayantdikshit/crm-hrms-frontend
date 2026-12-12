import { z } from "zod";

export const BRANCH_NAME_MAX_LENGTH = 100;
export const BRANCH_ADDRESS_MAX_LENGTH = 500;
export const BRANCH_TIMEZONE_MAX_LENGTH = 50;

export const OFFICE_VERIFICATION_MODES = ["IP_ONLY", "GPS_ONLY"] as const;
export type OfficeVerificationModeValue =
  (typeof OFFICE_VERIFICATION_MODES)[number];

export const DEFAULT_BRANCH_RADIUS_METERS = 60;
export const MIN_BRANCH_RADIUS_METERS = 10;
export const MAX_BRANCH_RADIUS_METERS = 5000;
export const MAX_BRANCH_ALLOWED_IPS = 100;

export function isValidIanaTimezone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

function isValidIpv4(ip: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!match) return false;
  return match.slice(1).every((part) => {
    if (part.length > 1 && part.startsWith("0")) return false;
    const num = Number(part);
    return Number.isInteger(num) && num >= 0 && num <= 255;
  });
}

function isValidIpv6(ip: string): boolean {
  if (!ip.includes(":")) return false;
  try {
    const parsed = new URL(`http://[${ip}]`);
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValidIpOrCidr(entry: string): boolean {
  if (typeof entry !== "string") return false;
  const cleanEntry = entry.replace(/^::ffff:/, "").trim();
  if (!cleanEntry) return false;

  if (cleanEntry.includes("/")) {
    const parts = cleanEntry.split("/");
    if (parts.length !== 2) return false;
    const subnet = parts[0].trim();
    const prefixStr = parts[1].trim();
    if (!/^\d+$/.test(prefixStr)) return false;
    const prefix = Number(prefixStr);

    if (isValidIpv4(subnet)) {
      return prefix >= 0 && prefix <= 32;
    }
    if (isValidIpv6(subnet)) {
      return prefix >= 0 && prefix <= 128;
    }
    return false;
  }

  return isValidIpv4(cleanEntry) || isValidIpv6(cleanEntry);
}

export function isBranchVerificationConfigValid(branch: {
  verificationMode?: OfficeVerificationModeValue;
  allowedIps?: string[];
  latitude?: number | null;
  longitude?: number | null;
  radiusMeters?: number | null;
}): boolean {
  const mode = branch.verificationMode ?? "IP_ONLY";
  if (mode === "IP_ONLY") {
    return (branch.allowedIps ?? []).some((ip) => isValidIpOrCidr(ip));
  }
  const radius = branch.radiusMeters ?? DEFAULT_BRANCH_RADIUS_METERS;
  return (
    typeof branch.latitude === "number" &&
    Number.isFinite(branch.latitude) &&
    branch.latitude >= -90 &&
    branch.latitude <= 90 &&
    typeof branch.longitude === "number" &&
    Number.isFinite(branch.longitude) &&
    branch.longitude >= -180 &&
    branch.longitude <= 180 &&
    typeof radius === "number" &&
    Number.isFinite(radius) &&
    radius >= MIN_BRANCH_RADIUS_METERS &&
    radius <= MAX_BRANCH_RADIUS_METERS
  );
}

const BaseBranchObjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Branch name is required")
      .max(
        BRANCH_NAME_MAX_LENGTH,
        `Branch name cannot exceed ${BRANCH_NAME_MAX_LENGTH} characters`,
      ),
    address: z
      .string()
      .trim()
      .max(
        BRANCH_ADDRESS_MAX_LENGTH,
        `Address cannot exceed ${BRANCH_ADDRESS_MAX_LENGTH} characters`,
      )
      .optional(),
    timezone: z
      .string()
      .trim()
      .max(
        BRANCH_TIMEZONE_MAX_LENGTH,
        `Timezone cannot exceed ${BRANCH_TIMEZONE_MAX_LENGTH} characters`,
      )
      .refine(
        (val) => !val || isValidIanaTimezone(val),
        "Please enter a valid IANA timezone (e.g. Asia/Kolkata)",
      )
      .optional(),
    latitude: z
      .number({ invalid_type_error: "Latitude must be a valid number" })
      .finite("Latitude must be a finite number")
      .min(-90, "Latitude must be between -90 and 90")
      .max(90, "Latitude must be between -90 and 90")
      .nullable()
      .optional(),
    longitude: z
      .number({ invalid_type_error: "Longitude must be a valid number" })
      .finite("Longitude must be a finite number")
      .min(-180, "Longitude must be between -180 and 180")
      .max(180, "Longitude must be between -180 and 180")
      .nullable()
      .optional(),
    radiusMeters: z
      .number({ invalid_type_error: "Radius must be a valid number" })
      .finite("Radius must be a finite number")
      .min(
        MIN_BRANCH_RADIUS_METERS,
        `Geofence radius must be at least ${MIN_BRANCH_RADIUS_METERS} metres`,
      )
      .max(
        MAX_BRANCH_RADIUS_METERS,
        `Geofence radius cannot exceed ${MAX_BRANCH_RADIUS_METERS} metres`,
      )
      .optional(),
    allowedIps: z
      .array(
        z
          .string()
          .trim()
          .refine(
            isValidIpOrCidr,
            "Enter a valid IPv4, IPv6, or CIDR address (e.g. 203.0.113.10 or 203.0.113.0/24)",
          ),
      )
      .max(
        MAX_BRANCH_ALLOWED_IPS,
        `Cannot exceed ${MAX_BRANCH_ALLOWED_IPS} allowed IP entries`,
      )
      .optional(),
    verificationMode: z.enum(OFFICE_VERIFICATION_MODES).optional(),
  })
  .strict();

function validateBranchCrossFields(
  data: {
    latitude?: number | null;
    longitude?: number | null;
    allowedIps?: string[];
    verificationMode?: OfficeVerificationModeValue;
  },
  ctx: z.RefinementCtx,
) {
  const hasLat = data.latitude !== undefined && data.latitude !== null;
  const hasLng = data.longitude !== undefined && data.longitude !== null;
  if (hasLat !== hasLng) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Both latitude and longitude are required when setting coordinates",
      path: [hasLat ? "longitude" : "latitude"],
    });
  }

  if (data.verificationMode === "IP_ONLY") {
    const validIps = (data.allowedIps ?? []).filter((ip) =>
      isValidIpOrCidr(ip),
    );
    if (validIps.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Add at least one allowed public IP or CIDR range for IP_ONLY verification",
        path: ["allowedIps"],
      });
    }
  } else if (data.verificationMode === "GPS_ONLY") {
    if (!hasLat) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Latitude is required for GPS_ONLY verification",
        path: ["latitude"],
      });
    }
    if (!hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Longitude is required for GPS_ONLY verification",
        path: ["longitude"],
      });
    }
  }
}

export const CreateBranchSchema = BaseBranchObjectSchema.superRefine(
  (data, ctx) => {
    validateBranchCrossFields(data, ctx);
  },
);

export type CreateBranchInput = z.infer<typeof CreateBranchSchema>;

export const UpdateBranchSchema = BaseBranchObjectSchema.partial()
  .strict()
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== undefined && data.latitude !== null;
    const hasLng = data.longitude !== undefined && data.longitude !== null;
    const clearedLat = data.latitude === null;
    const clearedLng = data.longitude === null;
    if (hasLat !== hasLng || clearedLat !== clearedLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Both latitude and longitude must be provided or cleared together",
        path: [hasLat || clearedLat ? "longitude" : "latitude"],
      });
    }

    if (data.verificationMode === "IP_ONLY" && data.allowedIps !== undefined) {
      const validIps = data.allowedIps.filter((ip) => isValidIpOrCidr(ip));
      if (validIps.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "At least one allowed public IP or CIDR range is required for IP_ONLY verification",
          path: ["allowedIps"],
        });
      }
    }

    if (
      data.verificationMode === "GPS_ONLY" &&
      (data.latitude === null || data.longitude === null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Coordinates cannot be cleared when verification mode is GPS_ONLY",
        path: ["latitude"],
      });
    }
  });

export type UpdateBranchInput = z.infer<typeof UpdateBranchSchema>;

/**
 * Strips unchanged empty verificationMode / allowedIps when editing a legacy branch
 * whose verification policy is already incomplete, allowing metadata updates without
 * forcing IP reconfiguration until the verification policy itself is modified.
 */
export function buildBranchValidationInput(
  values: CreateBranchInput,
  editingBranch: {
    verificationMode?: OfficeVerificationModeValue;
    allowedIps?: string[];
  } | null,
): Record<string, unknown> {
  if (!editingBranch) {
    return values;
  }

  const prevMode = editingBranch.verificationMode ?? "IP_ONLY";
  const nextMode = values.verificationMode ?? "IP_ONLY";
  const prevIps = editingBranch.allowedIps ?? [];
  const nextIps = values.allowedIps ?? [];

  if (
    prevMode === "IP_ONLY" &&
    prevIps.length === 0 &&
    nextMode === "IP_ONLY" &&
    nextIps.length === 0
  ) {
    return {
      ...values,
      verificationMode: undefined,
      allowedIps: undefined,
    };
  }

  return values;
}

export const UpdateBranchStatusSchema = z
  .object({
    isActive: z.boolean({
      required_error: "Status is required",
      invalid_type_error: "Status must be active or inactive",
    }),
  })
  .strict();

export type UpdateBranchStatusInput = z.infer<typeof UpdateBranchStatusSchema>;
