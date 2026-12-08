import type {
  GeoLocationPayload,
  OfficeVerificationMode,
  WorkMode,
} from "./types";

export const MAX_CHECKIN_GPS_ACCURACY_METERS = 100;

export type GpsLocationErrorCode =
  | "UNSUPPORTED"
  | "PERMISSION_DENIED"
  | "POSITION_UNAVAILABLE"
  | "TIMEOUT"
  | "INACCURATE";

export class AttendanceLocationError extends Error {
  readonly code: GpsLocationErrorCode;

  constructor(code: GpsLocationErrorCode, message: string) {
    super(message);
    this.name = "AttendanceLocationError";
    this.code = code;
  }
}

export type GpsPositionProvider = () => Promise<GeoLocationPayload>;

/**
 * One-shot browser geolocation request (only invoked when the user triggers check-in/out).
 */
export function getBrowserCurrentPosition(
  timeoutMs = 10000,
): Promise<GeoLocationPayload> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.reject(
      new AttendanceLocationError(
        "UNSUPPORTED",
        "Location access is not supported in this browser or requires a secure HTTPS connection.",
      ),
    );
  }

  return new Promise<GeoLocationPayload>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (
          typeof latitude !== "number" ||
          !Number.isFinite(latitude) ||
          typeof longitude !== "number" ||
          !Number.isFinite(longitude)
        ) {
          reject(
            new AttendanceLocationError(
              "POSITION_UNAVAILABLE",
              "Device returned invalid GPS coordinates. Please retry.",
            ),
          );
          return;
        }
        resolve({
          latitude,
          longitude,
          ...(typeof accuracy === "number" && Number.isFinite(accuracy)
            ? { accuracyMeters: Math.round(accuracy) }
            : {}),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject(
            new AttendanceLocationError(
              "PERMISSION_DENIED",
              "Location permission was denied. Allow browser location access to verify attendance at this branch.",
            ),
          );
          return;
        }
        if (err.code === 3) {
          reject(
            new AttendanceLocationError(
              "TIMEOUT",
              "Location request timed out. Move near a window or retry.",
            ),
          );
          return;
        }
        reject(
          new AttendanceLocationError(
            "POSITION_UNAVAILABLE",
            "Unable to determine your current location. Check device location services and retry.",
          ),
        );
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      },
    );
  });
}

/**
 * Resolves GPS location payload for check-in.
 * - IP_ONLY or non-OFFICE work modes: never invokes geolocation.
 * - GPS_ONLY + OFFICE: enforces valid location and accuracy <= 100m.
 */
export async function resolveCheckInLocationPayload(
  verificationMode: OfficeVerificationMode | null | undefined,
  workMode: WorkMode,
  getPosition: GpsPositionProvider = getBrowserCurrentPosition,
): Promise<GeoLocationPayload | undefined> {
  if (workMode !== "OFFICE" || verificationMode !== "GPS_ONLY") {
    return undefined;
  }

  const loc = await getPosition();
  if (
    typeof loc.accuracyMeters !== "number" ||
    !Number.isFinite(loc.accuracyMeters) ||
    loc.accuracyMeters < 0
  ) {
    throw new AttendanceLocationError(
      "INACCURATE",
      "GPS accuracy reading is unavailable. Please retry from an open area.",
    );
  }
  if (loc.accuracyMeters > MAX_CHECKIN_GPS_ACCURACY_METERS) {
    throw new AttendanceLocationError(
      "INACCURATE",
      `GPS signal is too weak (${Math.round(loc.accuracyMeters)}m accuracy; max ${MAX_CHECKIN_GPS_ACCURACY_METERS}m). Step near a window and retry.`,
    );
  }
  return loc;
}

/**
 * Resolves GPS location payload for check-out.
 * - IP_ONLY or non-OFFICE work modes: never invokes geolocation.
 * - GPS_ONLY + OFFICE: attempts one-shot geolocation; if unavailable/denied/inaccurate,
 *   still allows check-out so backend marks it unverified for HR review.
 */
export async function resolveCheckOutLocationPayload(
  verificationMode: OfficeVerificationMode | null | undefined,
  workMode: WorkMode,
  getPosition: GpsPositionProvider = getBrowserCurrentPosition,
): Promise<{
  location?: GeoLocationPayload;
  warningMessage: string | null;
}> {
  if (workMode !== "OFFICE" || verificationMode !== "GPS_ONLY") {
    return { warningMessage: null };
  }

  try {
    const loc = await getPosition();
    if (
      typeof loc.accuracyMeters !== "number" ||
      !Number.isFinite(loc.accuracyMeters) ||
      loc.accuracyMeters > MAX_CHECKIN_GPS_ACCURACY_METERS
    ) {
      return {
        location: loc,
        warningMessage:
          "GPS accuracy is too low — checkout will be flagged for HR review.",
      };
    }
    return { location: loc, warningMessage: null };
  } catch (err: unknown) {
    const reason =
      err instanceof Error
        ? err.message
        : "Location unavailable during checkout.";
    return {
      location: undefined,
      warningMessage: `${reason} Checkout will still be saved as unverified for HR review.`,
    };
  }
}
