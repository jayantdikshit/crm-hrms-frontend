"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  keepPreviousData,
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
import { Select } from "@/components/ui/select";
import { AsyncEmployeeSelect } from "@/features/hr/shared/components/AsyncEmployeeSelect";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  employeeKeys,
  getEmployeeById,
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
  scope?: "org" | "team";
  canViewTeam: boolean;
  canViewDetail: boolean;
  canReview: boolean;
  canViewEmployees: boolean;
  canLookupEmployees?: boolean;
}

interface ResolvedEmployeeDisplay {
  name: string;
  code: string | null;
  label: string;
}

export function CompOffTabSection({
  scope,
  canViewTeam,
  canViewDetail,
  canReview,
  canViewEmployees,
  canLookupEmployees = canViewEmployees,
}: CompOffTabSectionProps) {
  const { user, hasAnyPermission } = useAuth();
  const { employeeProfile } = useHrmsEligibility();
  const compOffScope: "org" | "team" =
    scope ??
    (hasAnyPermission(PERMISSIONS.COMP_OFF_VIEW, PERMISSIONS.LEAVES_VIEW)
      ? "org"
      : "team");
  const myEmployeeId = employeeProfile?.id ?? null;

  // ── HR Queue Filter & Pagination State ─────────────────────────────────────
  const [teamPage, setTeamPage] = React.useState(1);
  const [teamLimit, setTeamLimit] = React.useState(10);
  const [teamStatusFilter, setTeamStatusFilter] = React.useState<
    CompOffStatus | ""
  >("");
  const [teamEmployeeIdFilter, setTeamEmployeeIdFilter] = React.useState("");

  // ── Modals ─────────────────────────────────────────────────────────────────
  const [detailClaim, setDetailClaim] = React.useState<CompOffItem | null>(
    null,
  );
  const [reviewIntent, setReviewIntent] =
    React.useState<CompOffReviewIntent | null>(null);

  // ── Queries ────────────────────────────────────────────────────────────────
  const teamQueryParams = React.useMemo(
    () => ({
      scope: compOffScope,
      page: teamPage,
      limit: teamLimit,
      ...(teamStatusFilter ? { status: teamStatusFilter } : {}),
      ...(teamEmployeeIdFilter ? { employeeId: teamEmployeeIdFilter } : {}),
    }),
    [
      compOffScope,
      teamPage,
      teamLimit,
      teamStatusFilter,
      teamEmployeeIdFilter,
    ],
  );

  const {
    data: teamRes,
    isLoading: isTeamLoading,
    isFetching: isTeamFetching,
    isError: isTeamError,
    error: teamError,
    refetch: refetchTeam,
  } = useQuery({
    queryKey: compOffKeys.teamList(
      teamQueryParams,
      user?.id ?? null,
      compOffScope,
    ),
    queryFn: ({ signal }) => listCompOff(teamQueryParams, { signal }),
    enabled: canViewTeam,
    placeholderData: keepPreviousData,
    staleTime: compOffScope === "team" ? 30_000 : ORG_LIST_STALE_TIME_MS,
    refetchOnWindowFocus: compOffScope === "team",
  });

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
    teamClaims.forEach((claim) => {
      if (claim.employee) {
        map[claim.employeeId] = {
          name: `${claim.employee.firstName} ${claim.employee.lastName}`.trim(),
          code: claim.employee.employeeCode,
          label: `${claim.employee.firstName} ${claim.employee.lastName} (${claim.employee.employeeCode})`,
        };
      }
    });
    return map;
  }, [employeeProfile, teamClaims]);

  // Resolve only an actively selected filter employee ID if absent from hydrated slices
  const shouldResolveSelectedFilter = Boolean(
    canViewTeam &&
      canViewEmployees &&
      teamEmployeeIdFilter &&
      !baseEmployeeInfoMap[teamEmployeeIdFilter],
  );

  const { data: selectedFilterEmp } = useQuery({
    queryKey: employeeKeys.detail(teamEmployeeIdFilter || "__none__"),
    queryFn: ({ signal }) =>
      getEmployeeById(teamEmployeeIdFilter, { signal }),
    enabled: shouldResolveSelectedFilter,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const employeeInfoMap = React.useMemo(() => {
    const map: Record<string, ResolvedEmployeeDisplay> = {
      ...baseEmployeeInfoMap,
    };
    if (selectedFilterEmp) {
      map[selectedFilterEmp.id] = {
        name: `${selectedFilterEmp.firstName} ${selectedFilterEmp.lastName}`.trim(),
        code: selectedFilterEmp.employeeCode,
        label: `${selectedFilterEmp.firstName} ${selectedFilterEmp.lastName} (${selectedFilterEmp.employeeCode})`,
      };
    }
    return map;
  }, [baseEmployeeInfoMap, selectedFilterEmp]);

  const employeeLabelMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(employeeInfoMap).forEach(([id, info]) => {
      map[id] = info.label;
    });
    return map;
  }, [employeeInfoMap]);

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
        header: "Credits",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const remaining =
            item.remainingDays ??
            (item.status === "EXPIRED" || item.status === "REDEEMED"
              ? 0
              : Math.max(
                  0,
                  item.earnedDays -
                    (item.redeemedDays ?? 0) -
                    (item.expiredDays ?? 0),
                ));
          const redeemed = item.redeemedDays ?? 0;
          const expired = item.expiredDays ?? 0;
          return (
            <div className="whitespace-nowrap space-y-0.5">
              <span className="font-semibold text-foreground">
                {item.earnedDays}d
              </span>
              {(redeemed > 0 || expired > 0 || remaining !== item.earnedDays) && (
                <div className="text-[10px] text-muted-foreground">
                  {remaining}d left · {redeemed}d used
                  {expired > 0 ? ` · ${expired}d exp` : ""}
                </div>
              )}
            </div>
          );
        },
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
    teamEmployeeIdFilter !== "";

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

          <div className="rounded-lg border border-border bg-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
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

            {canLookupEmployees && (
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Employee
                </label>
                <AsyncEmployeeSelect
                  ariaLabel="Filter Comp-Off queue by employee"
                  allowClear
                  purpose="leaves"
                  canResolveById={canViewEmployees}
                  value={teamEmployeeIdFilter}
                  onChange={(id) => {
                    setTeamEmployeeIdFilter(id);
                    setTeamPage(1);
                  }}
                  placeholder="All Employees"
                  searchPlaceholder="Search employee..."
                  enabled={canViewTeam && canLookupEmployees}
                />
              </div>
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
              getRowId={(row) => row.id}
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
