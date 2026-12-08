import type { Branch } from "@/features/hr/branches/types";

export interface BranchSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * Deduplicates branch records by id and sorts them deterministically by name.
 */
export function normalizeUniqueBranches(branches: Branch[]): Branch[] {
  const byId = new Map<string, Branch>();
  for (const branch of branches) {
    if (!branch?.id) continue;
    if (!byId.has(branch.id)) {
      byId.set(branch.id, branch);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

/**
 * Builds deduplicated Scope dropdown options for Weekly Off create mode.
 * Only active branches are selectable (backend forbids assigning rules to inactive branches).
 */
export function buildCreateBranchScopeOptions(params: {
  branches: Branch[];
  searchQuery?: string;
  selectedBranchId?: string;
  isLoading?: boolean;
}): BranchSelectOption[] {
  const {
    branches,
    searchQuery = "",
    selectedBranchId = "",
    isLoading = false,
  } = params;

  const uniqueBranches = normalizeUniqueBranches(branches);
  const activeBranches = uniqueBranches.filter((b) => b.isActive);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingBranches = normalizedQuery
    ? activeBranches.filter(
        (b) =>
          b.name.toLowerCase().includes(normalizedQuery) ||
          b.id === selectedBranchId,
      )
    : activeBranches;

  const options: BranchSelectOption[] = [
    { value: "", label: "Company-Wide Default (All Branches)" },
  ];

  if (isLoading && uniqueBranches.length === 0) {
    options.push({
      value: "__loading__",
      label: "Loading branches...",
      disabled: true,
    });
    return options;
  }

  for (const branch of matchingBranches) {
    options.push({
      value: branch.id,
      label: branch.name,
    });
  }

  return options;
}

/**
 * Resolves a human-readable branch label for table cells and edit-mode scope summaries,
 * preserving inactive branch indicators when available.
 */
export function resolveWeeklyOffScopeLabel(params: {
  branchId?: string | null;
  branchMap: Record<string, Branch>;
  isLoadingBranches?: boolean;
  defaultLabel?: string;
}): string {
  const {
    branchId,
    branchMap,
    isLoadingBranches = false,
    defaultLabel = "Company-Wide Default",
  } = params;

  if (!branchId) return defaultLabel;

  const branch = branchMap[branchId];
  if (branch) {
    return branch.isActive ? branch.name : `${branch.name} (Inactive)`;
  }

  if (isLoadingBranches) {
    return "Loading branch...";
  }

  return `Branch ${branchId.slice(-6)}`;
}
