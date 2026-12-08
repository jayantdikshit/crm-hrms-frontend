import type { EmployeeLookupItem } from "@/features/hr/employees/types";

export type SelectableEmployeeSummary = Pick<
  EmployeeLookupItem,
  "id" | "firstName" | "lastName" | "employeeCode"
> &
  Partial<
    Pick<EmployeeLookupItem, "employeeId" | "workEmail" | "employmentStatus">
  >;

export function formatEmployeeLookupLabel(
  employee: Pick<
    EmployeeLookupItem,
    "firstName" | "lastName" | "employeeCode"
  >,
): string {
  const fullName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim();
  if (fullName && employee.employeeCode) {
    return `${fullName} (${employee.employeeCode})`;
  }
  return fullName || employee.employeeCode || "Unnamed Employee";
}

export function dedupeEmployeeLookupPages(
  pages: ReadonlyArray<ReadonlyArray<EmployeeLookupItem>>,
): EmployeeLookupItem[] {
  const seen = new Set<string>();
  const items: EmployeeLookupItem[] = [];
  for (const page of pages) {
    for (const emp of page) {
      const id = emp.id || emp.employeeId;
      if (id && !seen.has(id)) {
        seen.add(id);
        items.push({
          ...emp,
          id,
          employeeId: emp.employeeId || id,
        });
      }
    }
  }
  return items;
}
