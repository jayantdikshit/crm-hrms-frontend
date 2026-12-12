"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertCircle,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { useHrmsEligibility } from "@/hooks/useHrmsEligibility";
import { ORG_LIST_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";
import {
  claimCompOff,
  compOffKeys,
  getMyApplicableLeaveTypes,
  getMyCompOff,
  getMyLeaveBalances,
  invalidateCompOffQueries,
  leaveKeys,
  leaveTypeKeys,
  listLeaveTypes,
} from "@/features/hr/leaves/leavesService";
import { mapCompOffClaimError } from "@/features/hr/leaves/compOffErrorMapper";
import type {
  CompOffItem,
  CompOffStatus,
  EssLeaveTypeItem,
  LeaveTypeItem,
} from "@/features/hr/leaves/types";
import { getLocalTodayIsoDate } from "@/schemas/date.utils";
import {
  buildClaimCompOffPayload,
  ClaimCompOffFormSchema,
  COMP_OFF_REASON_MAX_LENGTH,
  COMP_OFF_STATUS_LABELS,
  COMP_OFF_STATUSES,
  type ClaimCompOffFormValues,
  type CompOffStatusValue,
} from "@/schemas/comp-off.schema";
import {
  COMP_OFF_STATUS_BADGE_VARIANTS,
  CompOffDetailModal,
} from "./CompOffDetailModal";

export interface EmployeeCompOffSectionProps {
  canClaim: boolean;
  canViewOwn: boolean;
  canViewDetail?: boolean;
  canViewLeaveBalances?: boolean;
  canViewLeaveTypes?: boolean;
  canApplyLeave?: boolean;
  preloadedLeaveTypes?: Array<EssLeaveTypeItem | LeaveTypeItem>;
  canViewRedeemedLeave?: boolean;
}

export function EmployeeCompOffSection({
  canClaim,
  canViewOwn,
  canViewDetail = false,
  canViewLeaveBalances = false,
  canViewLeaveTypes = false,
  canApplyLeave = false,
  preloadedLeaveTypes,
  canViewRedeemedLeave = false,
}: EmployeeCompOffSectionProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const claimSubmitLockRef = React.useRef(false);
  const { employeeProfile } = useHrmsEligibility();
  const currentYear = React.useMemo(() => new Date().getFullYear(), []);

  const [myPage, setMyPage] = React.useState(1);
  const [myLimit, setMyLimit] = React.useState(10);
  const [myStatusFilter, setMyStatusFilter] = React.useState<
    CompOffStatus | ""
  >("");
  const [detailClaim, setDetailClaim] = React.useState<CompOffItem | null>(
    null,
  );

  const myQueryParams = React.useMemo(
    () => ({
      page: myPage,
      limit: myLimit,
      ...(myStatusFilter ? { status: myStatusFilter } : {}),
    }),
    [myPage, myLimit, myStatusFilter],
  );

  const {
    data: myRes,
    isLoading: isMyLoading,
    isFetching: isMyFetching,
    isError: isMyError,
    error: myError,
    refetch: refetchMy,
  } = useQuery({
    queryKey: compOffKeys.myList(myQueryParams, user?.id),
    queryFn: ({ signal }) => getMyCompOff(myQueryParams, { signal }),
    enabled: canViewOwn,
    placeholderData: keepPreviousData,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const hasPreloadedLeaveTypes = Boolean(preloadedLeaveTypes);

  const { data: leaveTypesRes } = useQuery({
    queryKey: leaveTypeKeys.list({ page: 1, limit: 100 }),
    queryFn: ({ signal }) =>
      listLeaveTypes({ page: 1, limit: 100 }, { signal }),
    enabled: !hasPreloadedLeaveTypes && canViewLeaveBalances && canViewLeaveTypes,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const { data: myApplicableTypesRes } = useQuery({
    queryKey: leaveTypeKeys.myApplicable(user?.id),
    queryFn: ({ signal }) => getMyApplicableLeaveTypes({ signal }),
    enabled:
      !hasPreloadedLeaveTypes &&
      canViewLeaveBalances &&
      !canViewLeaveTypes &&
      canApplyLeave,
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const { data: myBalances } = useQuery({
    queryKey: leaveKeys.myBalances(user?.id),
    queryFn: ({ signal }) => getMyLeaveBalances(undefined, { signal }),
    enabled:
      canViewLeaveBalances &&
      (hasPreloadedLeaveTypes || canViewLeaveTypes || canApplyLeave),
    staleTime: ORG_LIST_STALE_TIME_MS,
  });

  const compOffBalanceSummary = React.useMemo(() => {
    const leaveTypes =
      preloadedLeaveTypes ??
      leaveTypesRes?.data ??
      myApplicableTypesRes ??
      [];
    const compOffType = leaveTypes.find(
      (lt) => lt.code?.toUpperCase() === "COMP_OFF",
    );
    if (!compOffType) return null;
    const balanceRow = (myBalances ?? []).find(
      (bal) => bal.leaveTypeId === compOffType.id,
    );
    return {
      leaveTypeName: compOffType.name,
      availableBalance: balanceRow?.availableBalance ?? 0,
      creditedDays: balanceRow?.creditedDays ?? 0,
      usedDays: balanceRow?.usedDays ?? 0,
      pendingDays: balanceRow?.pendingDays ?? 0,
    };
  }, [preloadedLeaveTypes, leaveTypesRes, myApplicableTypesRes, myBalances]);

  const {
    register: registerClaim,
    handleSubmit: handleClaimFormSubmit,
    reset: resetClaimForm,
    setError: setClaimError,
    formState: { errors: claimErrors },
  } = useForm<ClaimCompOffFormValues>({
    resolver: zodResolver(ClaimCompOffFormSchema),
    defaultValues: {
      attendanceDate: getLocalTodayIsoDate(),
      reason: "",
    },
  });

  const claimMutation = useMutation({
    mutationFn: async (values: ClaimCompOffFormValues) => {
      const payload = buildClaimCompOffPayload(values);
      return claimCompOff(payload);
    },
    onSuccess: async () => {
      await invalidateCompOffQueries(queryClient, { scope: "all" });
      toast.success("Comp-off claim submitted for review");
      resetClaimForm({
        attendanceDate: getLocalTodayIsoDate(),
        reason: "",
      });
    },
    onError: (err: unknown) => {
      const mapped = mapCompOffClaimError(err);
      (
        Object.entries(mapped.fieldErrors) as Array<
          [keyof ClaimCompOffFormValues, string | undefined]
        >
      ).forEach(([field, message]) => {
        if (message) {
          setClaimError(field, { type: "server", message });
        }
      });
      if (mapped.toastError) {
        toast.error(mapped.toastError.title, {
          description: mapped.toastError.description,
        });
      }
    },
    onSettled: () => {
      claimSubmitLockRef.current = false;
    },
  });

  const onClaimSubmit = handleClaimFormSubmit((values) => {
    if (claimSubmitLockRef.current || claimMutation.isPending) return;
    claimSubmitLockRef.current = true;
    claimMutation.mutate(values);
  });

  const todayIso = getLocalTodayIsoDate();
  const myClaims = React.useMemo(() => myRes?.data || [], [myRes?.data]);
  const myMeta = React.useMemo(
    () =>
      myRes?.meta || {
        total: myClaims.length,
        page: myPage,
        limit: myLimit,
        totalPages: myClaims.length > 0 ? 1 : 0,
      },
    [myClaims.length, myLimit, myPage, myRes?.meta],
  );

  React.useEffect(() => {
    if (myMeta.totalPages > 0 && myPage > myMeta.totalPages) {
      setMyPage(myMeta.totalPages);
    }
  }, [myMeta.totalPages, myPage]);

  const ownEmployeeLabelMap = React.useMemo(() => {
    if (!employeeProfile?.id) return {};
    return {
      [employeeProfile.id]: `${employeeProfile.firstName} ${employeeProfile.lastName} (${employeeProfile.employeeCode})`,
    };
  }, [employeeProfile]);

  const myColumns = React.useMemo<ColumnDef<CompOffItem>[]>(
    () => [
      {
        id: "attendanceDate",
        header: "Worked Date",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="space-y-0.5 whitespace-nowrap">
            <div className="font-mono font-semibold text-foreground">
              {row.original.attendanceDate}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {row.original.overtimeMinutes}m qualifying
            </div>
          </div>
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
          <p className="max-w-[240px] text-xs text-foreground line-clamp-2">
            {row.original.reason}
          </p>
        ),
      },
      {
        id: "expiryDate",
        header: "Expiry",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const isPastExpiry =
            item.status === "APPROVED" &&
            Boolean(item.expiryDate) &&
            item.expiryDate < todayIso;
          return (
            <div className="space-y-0.5 whitespace-nowrap">
              <span className="font-mono text-xs text-muted-foreground">
                {item.expiryDate}
              </span>
              {isPastExpiry && (
                <div className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                  Past expiry window
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "reviewRemarks",
        header: "Review & Redemption",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5 max-w-[220px] text-xs">
              <p className="text-muted-foreground line-clamp-2">
                {item.reviewRemarks || (item.reviewedAt ? "Reviewed" : "—")}
              </p>
              {item.redeemedAt && (
                <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                  Redeemed{" "}
                  {new Date(item.redeemedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              )}
            </div>
          );
        },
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
        header: () => <div className="text-right">Details</div>,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 gap-1 text-xs"
              onClick={() => setDetailClaim(row.original)}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Details
            </Button>
          </div>
        ),
      },
    ],
    [todayIso],
  );

  if (!canClaim && !canViewOwn) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-1.5 text-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            My Compensatory Off (ESS)
          </h2>
          <p className="text-xs text-muted-foreground">
            Claim Comp-Off for worked weekends, holidays, or eligible overtime
            and track approval, expiry, and redemption status.
          </p>
        </div>
        {compOffBalanceSummary && (
          <div className="rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-xs flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-foreground">
              {compOffBalanceSummary.leaveTypeName} Balance ({currentYear}):{" "}
              <span className="text-primary">
                {compOffBalanceSummary.availableBalance} day(s)
              </span>
            </span>
            <span className="text-muted-foreground">
              Credited: {compOffBalanceSummary.creditedDays} &bull; Used:{" "}
              {compOffBalanceSummary.usedDays}
              {compOffBalanceSummary.pendingDays > 0
                ? ` • Pending: ${compOffBalanceSummary.pendingDays}`
                : ""}
            </span>
          </div>
        )}
      </div>

      <div
        className={`grid grid-cols-1 gap-4 ${
          canClaim && canViewOwn ? "xl:grid-cols-12 items-start" : ""
        }`}
      >
        {canClaim && (
          <Card
            className={`p-4 border-border ${
              canViewOwn ? "xl:col-span-4" : "max-w-xl"
            }`}
          >
            <h3 className="text-sm font-bold mb-3">Claim Compensatory Off</h3>
            <form onSubmit={onClaimSubmit} className="space-y-3" noValidate>
              <Input
                label="Worked Attendance Date"
                type="date"
                required
                error={claimErrors.attendanceDate?.message}
                disabled={claimMutation.isPending}
                {...registerClaim("attendanceDate")}
              />
              <Textarea
                label="Justification"
                required
                placeholder="Describe weekend, holiday, or overtime work performed (5–500 characters)..."
                description={`Minimum 5 characters, up to ${COMP_OFF_REASON_MAX_LENGTH} characters`}
                error={claimErrors.reason?.message}
                disabled={claimMutation.isPending}
                rows={3}
                {...registerClaim("reason")}
              />
              <Button
                type="submit"
                size="sm"
                disabled={claimMutation.isPending}
                className="gap-1.5 w-full sm:w-auto"
              >
                {claimMutation.isPending && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                {claimMutation.isPending
                  ? "Submitting..."
                  : "Submit Comp-Off Claim"}
              </Button>
            </form>
          </Card>
        )}

        {canViewOwn && (
          <Card
            className={`border-border overflow-hidden ${
              canClaim ? "xl:col-span-8" : ""
            }`}
          >
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold">
                  My Comp-Off Claims ({myMeta.total})
                </CardTitle>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Personal Comp-Off requests, validity expiry dates, and review
                  history.
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-44">
                  <Select
                    label="Filter Status"
                    value={myStatusFilter}
                    onChange={(e) => {
                      setMyStatusFilter(e.target.value as CompOffStatus | "");
                      setMyPage(1);
                    }}
                    options={[
                      { value: "", label: "All Statuses" },
                      ...COMP_OFF_STATUSES.map((st) => ({
                        value: st,
                        label: COMP_OFF_STATUS_LABELS[st],
                      })),
                    ]}
                  />
                </div>
                {myStatusFilter !== "" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setMyStatusFilter("");
                      setMyPage(1);
                    }}
                    className="h-9 gap-1"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => refetchMy()}
                  disabled={isMyFetching}
                  className="h-9 gap-1.5"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isMyFetching ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {isMyError ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-3 text-xs text-destructive">
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      className="h-4 w-4 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>
                      {getErrorMessage(
                        myError,
                        "Unable to load your comp-off claims.",
                      )}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => refetchMy()}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <DataTable
                  columns={myColumns}
                  data={myClaims}
                  getRowId={(row) => row.id}
                  isLoading={isMyLoading}
                  isUpdating={isMyFetching && !isMyLoading}
                  totalCount={myMeta.total}
                  pageIndex={Math.max(0, myPage - 1)}
                  pageSize={myLimit}
                  onPageChange={(nextIndex) => setMyPage(nextIndex + 1)}
                  onPageSizeChange={(nextSize) => {
                    setMyLimit(nextSize);
                    setMyPage(1);
                  }}
                  emptyMessage={
                    myStatusFilter
                      ? "No Comp-Off claims match the selected status."
                      : "You have not submitted any Comp-Off claims yet."
                  }
                  skeletonRows={3}
                />
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <CompOffDetailModal
        isOpen={Boolean(detailClaim)}
        claim={detailClaim}
        canFetchDetail={canViewDetail}
        canViewEmployees={false}
        canViewRedeemedLeave={canViewRedeemedLeave}
        employeeLabelMap={ownEmployeeLabelMap}
        onClose={() => setDetailClaim(null)}
      />
    </div>
  );
}
