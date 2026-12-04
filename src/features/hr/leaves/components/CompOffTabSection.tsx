"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  keepPreviousData,
  useQueries,
  useQuery,
} from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Info,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/error/apiError";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  employeeKeys,
  getEmployeeById,
  listEmployees,
} from "@/features/hr/employees/employeesService";
import {
  compOffKeys,
  listCompOff,
} from "@/features/hr/leaves/leavesService";
import type { CompOffItem, CompOffStatus } from "@/features/hr/leaves/types";
import {
  COMP_OFF_STATUS_LABELS,
  COMP_OFF_STATUSES,
  type CompOffStatusValue,
} from "@/schemas/comp-off.schema";
import {
  COMP_OFF_STATUS_BADGE_VARIANTS,
  CompOffDetailModal,
} from "./CompOffDetailModal";
import {
  CompOffReviewModal,
  type CompOffReviewIntent,
} from "./CompOffReviewModal";

export interface CompOffTabSectionProps {
  canViewTeam: boolean;
  canViewDetail: boolean;
  canReview: boolean;
  canViewEmployees: boolean;
}

interface ResolvedEmployeeDisplay {
  name: string;
  code: string | null;
  label: string;
}

export function CompOffTabSection({
  canViewTeam,
  canViewDetail,
  canReview,
  canViewEmployees,
}: CompOffTabSectionProps) {
  const { employeeProfile } = useHrmsEligibility();
  const myEmployeeId = employeeProfile?.id ?? null;

  // ── HR Queue Filter & Pagination State ─────────────────────────────────────
  const [teamPage, setTeamPage] = React.useState(1);
  const [teamLimit, setTeamLimit] = React.useState(10);
  const [teamStatusFilter, setTeamStatusFilter] = React.useState<
    CompOffStatus | ""
  >("");
  const [teamEmployeeIdFilter, setTeamEmployeeIdFilter] = React.useState("");
  const [empSearchTerm, setEmpSearchTerm] = React.useState("");
  const [debouncedEmpSearch] = useDebouncedValue(empSearchTerm, 300);

  // ── Modals ─────────────────────────────────────────────────────────────────
  const [detailClaim, setDetailClaim] = React.useState<CompOffItem | null>(
    null,
  );
  const [reviewIntent, setReviewIntent] =
    React.useState<CompOffReviewIntent | null>(null);

  // ── Queries ────────────────────────────────────────────────────────────────
  const teamQueryParams = React.useMemo(
    () => ({
      page: teamPage,
      limit: teamLimit,
      ...(teamStatusFilter ? { status: teamStatusFilter } : {}),
      ...(teamEmployeeIdFilter ? { employeeId: teamEmployeeIdFilter } : {}),
    }),
    [teamPage, teamLimit, teamStatusFilter, teamEmployeeIdFilter],
  );

  const {
    data: teamRes,
    isLoading: isTeamLoading,
    isFetching: isTeamFetching,
    isError: isTeamError,
    error: teamError,
    refetch: refetchTeam,
  } = useQuery({
    queryKey: compOffKeys.teamList(teamQueryParams),
    queryFn: ({ signal }) => listCompOff(teamQueryParams, { signal }),
    enabled: canViewTeam,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  // Searchable employee directory lookup for HR Queue filter
  const { data: employeeFilterRes } = useQuery({
    queryKey: employeeKeys.lookup(debouncedEmpSearch),
    queryFn: ({ signal }) =>
      listEmployees(
        {
          page: 1,
          limit: 50,
          ...(debouncedEmpSearch ? { search: debouncedEmpSearch } : {}),
        },
        { signal },
      ),
    enabled: canViewTeam && canViewEmployees,
    staleTime: 2 * 60 * 1000,
  });

  const filterEmployees = React.useMemo(
    () => employeeFilterRes?.data || [],
    [employeeFilterRes?.data],
  );

  const teamClaims = React.useMemo(() => teamRes?.data || [], [teamRes?.data]);

  const baseEmployeeInfoMap = React.useMemo(() => {
    const map: Record<string, ResolvedEmployeeDisplay> = {};
    if (employeeProfile) {
      map[employeeProfile.id] = {
        name: `${employeeProfile.firstName} ${employeeProfile.lastName}`.trim(),
        code: employeeProfile.employeeCode,
        label: `${employeeProfile.firstName} ${employeeProfile.lastName} (${employeeProfile.employeeCode})`,
      };
    }
    filterEmployees.forEach((emp) => {
      map[emp.id] = {
        name: `${emp.firstName} ${emp.lastName}`.trim(),
        code: emp.employeeCode,
        label: `${emp.firstName} ${emp.lastName} (${emp.employeeCode})`,
      };
    });
    return map;
  }, [employeeProfile, filterEmployees]);

  // Resolve any row or selected filter employee IDs missing from current lookup slice
  const missingEmployeeIds = React.useMemo(() => {
    if (!canViewTeam || !canViewEmployees) return [];
    const seen = new Set<string>();
    const missing: string[] = [];

    if (
      teamEmployeeIdFilter &&
      !baseEmployeeInfoMap[teamEmployeeIdFilter] &&
      !seen.has(teamEmployeeIdFilter)
    ) {
      seen.add(teamEmployeeIdFilter);
      missing.push(teamEmployeeIdFilter);
    }

    for (const claim of teamClaims) {
      if (
        claim.employeeId &&
        !baseEmployeeInfoMap[claim.employeeId] &&
        !seen.has(claim.employeeId)
      ) {
        seen.add(claim.employeeId);
        missing.push(claim.employeeId);
      }
    }
    return missing;
  }, [
    canViewTeam,
    canViewEmployees,
    teamEmployeeIdFilter,
    teamClaims,
    baseEmployeeInfoMap,
  ]);

  const resolvedMissingEmployees = useQueries({
    queries: missingEmployeeIds.map((empId) => ({
      queryKey: employeeKeys.detail(empId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getEmployeeById(empId, { signal }),
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  });

  const employeeInfoMap = React.useMemo(() => {
    const map: Record<string, ResolvedEmployeeDisplay> = {
      ...baseEmployeeInfoMap,
    };
    resolvedMissingEmployees.forEach((result) => {
      if (result.data) {
        const emp = result.data;
        map[emp.id] = {
          name: `${emp.firstName} ${emp.lastName}`.trim(),
          code: emp.employeeCode,
          label: `${emp.firstName} ${emp.lastName} (${emp.employeeCode})`,
        };
      }
    });
    return map;
  }, [baseEmployeeInfoMap, resolvedMissingEmployees]);

  const employeeLabelMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(employeeInfoMap).forEach(([id, info]) => {
      map[id] = info.label;
    });
    return map;
  }, [employeeInfoMap]);

  const employeeFilterOptions = React.useMemo(() => {
    const options = filterEmployees.map((emp) => ({
      value: emp.id,
      label: `${emp.firstName} ${emp.lastName} (${emp.employeeCode})`,
    }));

    if (
      teamEmployeeIdFilter &&
      !options.some((opt) => opt.value === teamEmployeeIdFilter)
    ) {
      const preservedLabel = employeeLabelMap[teamEmployeeIdFilter];
      if (preservedLabel) {
        options.unshift({
          value: teamEmployeeIdFilter,
          label: preservedLabel,
        });
      }
    }

    return [{ value: "", label: "All Employees" }, ...options];
  }, [employeeLabelMap, filterEmployees, teamEmployeeIdFilter]);

  const formatEmployeeDisplay = React.useCallback(
    (empId: string) => {
      if (employeeLabelMap[empId]) return employeeLabelMap[empId];
      return `Employee #${empId.slice(-6)}`;
    },
    [employeeLabelMap],
  );

  // ── HR Queue Columns ───────────────────────────────────────────────────────
  const teamColumns = React.useMemo<ColumnDef<CompOffItem>[]>(
    () => [
      {
        id: "employeeId",
        header: "Employee",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const info = employeeInfoMap[item.employeeId];
          return (
            <div className="min-w-[160px] space-y-0.5">
              <div className="font-semibold text-foreground">
                {info ? info.name : `Employee #${item.employeeId.slice(-6)}`}
              </div>
              {info?.code && (
                <div className="text-[11px] font-mono text-muted-foreground">
                  {info.code}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "attendanceDate",
        header: "Attendance Date",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono font-medium text-foreground whitespace-nowrap">
            {row.original.attendanceDate}
          </span>
        ),
      },
      {
        id: "overtimeMinutes",
        header: "Overtime",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {row.original.overtimeMinutes} min
          </span>
        ),
      },
      {
        id: "earnedDays",
        header: "Earned Days",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-semibold text-foreground whitespace-nowrap">
            {row.original.earnedDays}d
          </span>
        ),
      },
      {
        id: "reason",
        header: "Justification",
        enableSorting: false,
        cell: ({ row }) => (
          <p className="max-w-[230px] text-xs text-foreground line-clamp-2">
            {row.original.reason}
          </p>
        ),
      },
      {
        id: "expiryDate",
        header: "Expiry Date",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
            {row.original.expiryDate}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        enableSorting: false,
        cell: ({ row }) => {
          const status = row.original.status as CompOffStatusValue;
          return (
            <Badge
              variant={COMP_OFF_STATUS_BADGE_VARIANTS[status] ?? "secondary"}
              className="text-[10px]"
            >
              {COMP_OFF_STATUS_LABELS[status] ?? row.original.status}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const isPending = item.status === "PENDING";
          const isOwnClaim = Boolean(
            myEmployeeId && item.employeeId === myEmployeeId,
          );

          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 gap-1 text-xs"
                title="View claim details"
                onClick={() => setDetailClaim(item)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Details
              </Button>
              {canReview && isPending && !isOwnClaim && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-emerald-600 gap-1"
                    onClick={() =>
                      setReviewIntent({
                        claim: item,
                        initialDecision: "APPROVED",
                      })
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Approve ({item.earnedDays}d)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-rose-600 gap-1"
                    onClick={() =>
                      setReviewIntent({
                        claim: item,
                        initialDecision: "REJECTED",
                      })
                    }
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Reject
                  </Button>
                </>
              )}
              {canReview && isPending && isOwnClaim && (
                <Badge variant="outline" className="text-[10px]">
                  Self-claim
                </Badge>
              )}
            </div>
          );
        },
      },
    ],
    [canReview, employeeInfoMap, myEmployeeId],
  );

  const teamMeta = React.useMemo(
    () =>
      teamRes?.meta || {
        total: teamClaims.length,
        page: teamPage,
        limit: teamLimit,
        totalPages: teamClaims.length > 0 ? 1 : 0,
      },
    [teamClaims.length, teamLimit, teamPage, teamRes?.meta],
  );

  React.useEffect(() => {
    if (teamMeta.totalPages > 0 && teamPage > teamMeta.totalPages) {
      setTeamPage(teamMeta.totalPages);
    }
  }, [teamMeta.totalPages, teamPage]);

  const hasTeamFilters =
    teamStatusFilter !== "" ||
    teamEmployeeIdFilter !== "" ||
    empSearchTerm !== "";

  return (
    <div className="space-y-6">
      {canViewTeam ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                HR &amp; Manager Comp-Off Claims Queue ({teamMeta.total})
              </h2>
              <p className="text-xs text-muted-foreground">
                Review employee compensatory off claims. Approvals credit the{" "}
                <code>COMP_OFF</code> leave balance ledger automatically.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetchTeam()}
              disabled={isTeamFetching}
              className="gap-1.5 self-start sm:self-auto"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isTeamFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh Queue
            </Button>
          </div>

          <div className="rounded-lg border border-border bg-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <Select
              label="Status"
              value={teamStatusFilter}
              onChange={(e) => {
                setTeamStatusFilter(e.target.value as CompOffStatus | "");
                setTeamPage(1);
              }}
              options={[
                { value: "", label: "All Statuses" },
                ...COMP_OFF_STATUSES.map((st) => ({
                  value: st,
                  label: COMP_OFF_STATUS_LABELS[st],
                })),
              ]}
            />

            {canViewEmployees && (
              <Input
                label="Search Employee Directory"
                placeholder="Search name, code, or email..."
                value={empSearchTerm}
                onChange={(e) => setEmpSearchTerm(e.target.value)}
              />
            )}

            {canViewEmployees && (
              <Select
                label="Employee"
                value={teamEmployeeIdFilter}
                onChange={(e) => {
                  setTeamEmployeeIdFilter(e.target.value);
                  setTeamPage(1);
                }}
                options={employeeFilterOptions}
              />
            )}

            <div className="flex items-center gap-2">
              {hasTeamFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setTeamStatusFilter("");
                    setTeamEmployeeIdFilter("");
                    setEmpSearchTerm("");
                    setTeamPage(1);
                  }}
                  className="gap-1.5 h-9"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />{" "}
                  Reset
                </Button>
              )}
            </div>
          </div>

          {isTeamError ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="h-5 w-5 text-destructive shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Failed to load Comp-Off queue
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {getErrorMessage(
                      teamError,
                      "Unable to fetch employee comp-off claims from the server.",
                    )}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => refetchTeam()}
                className="gap-1.5 shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
              </Button>
            </div>
          ) : (
            <DataTable
              columns={teamColumns}
              data={teamClaims}
              isLoading={isTeamLoading}
              isUpdating={isTeamFetching && !isTeamLoading}
              totalCount={teamMeta.total}
              pageIndex={Math.max(0, teamPage - 1)}
              pageSize={teamLimit}
              onPageChange={(nextIndex) => setTeamPage(nextIndex + 1)}
              onPageSizeChange={(nextSize) => {
                setTeamLimit(nextSize);
                setTeamPage(1);
              }}
              emptyMessage={
                hasTeamFilters
                  ? "No Comp-Off claims match the selected filters."
                  : "No Comp-Off claims submitted yet."
              }
              skeletonRows={5}
            />
          )}
        </div>
      ) : canReview ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            You have review permission (<code>comp_off.review</code>), but{" "}
            <code>comp_off.view_team</code> is required to load the organization
            Comp-Off claims list.
          </span>
        </div>
      ) : null}

      <CompOffDetailModal
        isOpen={Boolean(detailClaim)}
        claim={detailClaim}
        canFetchDetail={canViewDetail}
        canViewEmployees={canViewEmployees}
        employeeLabelMap={employeeLabelMap}
        onClose={() => setDetailClaim(null)}
      />

      <CompOffReviewModal
        intent={reviewIntent}
        employeeLabel={
          reviewIntent
            ? formatEmployeeDisplay(reviewIntent.claim.employeeId)
            : ""
        }
        myEmployeeId={myEmployeeId}
        onClose={() => setReviewIntent(null)}
      />
    </div>
  );
}
