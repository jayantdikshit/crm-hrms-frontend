import type { ShiftItem } from "./types";

export type ShiftFilterMode = "all" | "active" | "inactive" | "default";

export type EmployeeShiftResolutionKind =
  | "assigned"
  | "assigned_inactive"
  | "assigned_missing"
  | "org_default"
  | "no_default";

export interface EmployeeShiftResolution {
  kind: EmployeeShiftResolutionKind;
  shift: ShiftItem | null;
  fallbackDefault: ShiftItem | null;
}

/**
 * Filters shift policies by status/default mode and case-insensitive name/code search.
 */
export function filterShifts(
  shifts: ReadonlyArray<ShiftItem>,
  mode: ShiftFilterMode,
  searchQuery: string,
): ShiftItem[] {
  const q = searchQuery.trim().toLowerCase();

  return shifts.filter((s) => {
    if (mode === "active" && !s.isActive) return false;
    if (mode === "inactive" && s.isActive) return false;
    if (mode === "default" && !s.isDefault) return false;

    if (q) {
      const nameMatch = s.name.toLowerCase().includes(q);
      const codeMatch = s.code.toLowerCase().includes(q);
      if (!nameMatch && !codeMatch) return false;
    }

    return true;
  });
}

/**
 * Deduplicates and returns only active shifts eligible for employee assignment.
 */
export function getActiveAssignableShifts(
  shifts: ReadonlyArray<ShiftItem>,
): ShiftItem[] {
  const seen = new Set<string>();
  const active: ShiftItem[] = [];

  for (const s of shifts) {
    if (!s.isActive || !s.id || seen.has(s.id)) continue;
    seen.add(s.id);
    active.push(s);
  }

  return active.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Resolves how an employee's current shift assignment should be displayed
 * without inventing a fake default shift when none is configured.
 */
export function resolveEmployeeShiftAssignment(
  empShiftId: string | null | undefined,
  shiftById: ReadonlyMap<string, ShiftItem>,
  defaultShift: ShiftItem | null,
): EmployeeShiftResolution {
  if (empShiftId) {
    const matched = shiftById.get(empShiftId) ?? null;
    if (!matched) {
      return {
        kind: "assigned_missing",
        shift: null,
        fallbackDefault: defaultShift,
      };
    }
    if (!matched.isActive) {
      return {
        kind: "assigned_inactive",
        shift: matched,
        fallbackDefault: defaultShift,
      };
    }
    return {
      kind: "assigned",
      shift: matched,
      fallbackDefault: defaultShift,
    };
  }

  if (defaultShift) {
    return {
      kind: "org_default",
      shift: defaultShift,
      fallbackDefault: defaultShift,
    };
  }

  return {
    kind: "no_default",
    shift: null,
    fallbackDefault: null,
  };
}
