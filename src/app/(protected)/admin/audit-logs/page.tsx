"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Download,
  Eye,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { DataTable } from "@/components/tables/DataTable";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  AUDIT_TARGET_MODEL_OPTIONS,
  exportAuditLogsCsv,
  listAuditLogs,
  type AuditLogEntry,
} from "@/features/admin/auditLogsService";

function AuditLogsPageContent() {
  const { isSuperAdmin } = useAuth();
  const perms = usePermissions();
  const searchParams = useSearchParams();

  const canView = isSuperAdmin || perms.auditLogs.canView;
  const canExport = isSuperAdmin || perms.auditLogs.canExport;

  const [targetModel, setTargetModel] = React.useState(
    searchParams.get("targetModel") || "ALL",
  );
  const [action, setAction] = React.useState(searchParams.get("action") || "");
  const [actorId, setActorId] = React.useState(
    searchParams.get("actorId") || "",
  );
  const [targetId, setTargetId] = React.useState(
    searchParams.get("targetId") || "",
  );
  const [page, setPage] = React.useState(
    Math.max(1, Number(searchParams.get("page")) || 1),
  );
  const [limit, setLimit] = React.useState(
    Math.min(100, Math.max(10, Number(searchParams.get("limit")) || 30)),
  );
  const [isExporting, setIsExporting] = React.useState(false);
  const [selectedEntry, setSelectedEntry] =
    React.useState<AuditLogEntry | null>(null);

  const [debouncedAction] = useDebouncedValue(action.trim(), 350);
  const [debouncedActorId] = useDebouncedValue(actorId.trim(), 350);
  const [debouncedTargetId] = useDebouncedValue(targetId.trim(), 350);

  const prevFiltersKey = React.useRef(
    `${targetModel}|${debouncedAction}|${debouncedActorId}|${debouncedTargetId}`,
  );
  React.useEffect(() => {
    const nextKey = `${targetModel}|${debouncedAction}|${debouncedActorId}|${debouncedTargetId}`;
    if (prevFiltersKey.current !== nextKey) {
      prevFiltersKey.current = nextKey;
      setPage(1);
    }
  }, [targetModel, debouncedAction, debouncedActorId, debouncedTargetId]);

  useCrmSearchParamsSync({
    targetModel: targetModel === "ALL" ? undefined : targetModel,
    action: debouncedAction || undefined,
    actorId: debouncedActorId || undefined,
    targetId: debouncedTargetId || undefined,
    page: page > 1 ? page : undefined,
    limit: limit !== 30 ? limit : undefined,
  });

  const logsQuery = useQuery({
    queryKey: [
      "admin-audit-logs",
      targetModel,
      debouncedAction,
      debouncedActorId,
      debouncedTargetId,
      page,
      limit,
    ],
    enabled: canView,
    queryFn: ({ signal }) =>
      listAuditLogs(
        {
          targetModel,
          action: debouncedAction || undefined,
          actorId: debouncedActorId || undefined,
          targetId: debouncedTargetId || undefined,
          page,
          limit,
        },
        { signal },
      ),
  });

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      await exportAuditLogsCsv({
        targetModel,
        action: debouncedAction || undefined,
        actorId: debouncedActorId || undefined,
        targetId: debouncedTargetId || undefined,
      });
      toast.success("Audit log CSV export downloaded.");
    } catch (err) {
      toast.error("Failed to export audit logs", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const resetFilters = () => {
    setTargetModel("ALL");
    setAction("");
    setActorId("");
    setTargetId("");
    setPage(1);
  };

  const columns = React.useMemo<ColumnDef<AuditLogEntry>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs font-mono whitespace-nowrap">
            {row.original.createdAt
              ? new Date(row.original.createdAt).toLocaleString()
              : "—"}
          </span>
        ),
      },
      {
        accessorKey: "action",
        header: "Action",
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono text-[11px]">
            {row.original.action}
          </Badge>
        ),
      },
      {
        accessorKey: "targetModel",
        header: "Target Entity",
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            <div className="font-medium">
              {row.original.targetModel || "System"}
            </div>
            <div className="font-mono text-[11px] text-muted-foreground">
              {row.original.targetId || "—"}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "actorId",
        header: "Actor / IP",
        cell: ({ row }) => {
          const actorLabel =
            row.original.actorName ||
            row.original.actorEmail ||
            row.original.actorId ||
            "System / Anonymous";
          return (
            <div className="space-y-0.5 text-xs">
              <div className="font-medium text-foreground">{actorLabel}</div>
              {(row.original.actorEmail && row.original.actorName) ||
              row.original.actorId ? (
                <div className="font-mono text-[11px] text-muted-foreground">
                  {row.original.actorEmail && row.original.actorName
                    ? row.original.actorEmail
                    : row.original.actorId}
                </div>
              ) : null}
              <div className="font-mono text-[11px] text-muted-foreground">
                {row.original.ipAddress || "—"}
              </div>
            </div>
          );
        },
      },
      {
        id: "details",
        header: "Summary",
        cell: ({ row }) => {
          const preview = JSON.stringify(row.original.details || {});
          return (
            <span className="text-xs text-muted-foreground font-mono block max-w-[260px] truncate">
              {preview === "{}" ? "—" : preview}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Inspect",
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={() => setSelectedEntry(row.original)}
            title="Inspect full audit metadata"
          >
            <Eye className="h-3.5 w-3.5 mr-1" /> View
          </Button>
        ),
      },
    ],
    [],
  );

  if (!canView) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-2">
          <ShieldAlert className="h-8 w-8 mx-auto text-amber-500" />
          <h2 className="text-base font-semibold">Access Restricted</h2>
          <p className="text-sm text-muted-foreground">
            You require the <code>audit_logs.view</code> permission to inspect
            system audit trails.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-bold tracking-tight">
              Enterprise Audit Logs
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Immutable security, RBAC governance, hierarchy transfers, and CRM
            transaction history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => logsQuery.refetch()}
            disabled={logsQuery.isFetching}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${logsQuery.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {canExport && (
            <Button
              size="sm"
              onClick={handleExportCsv}
              disabled={isExporting}
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 mr-1.5" />
              )}
              Export CSV
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Target Model
              </label>
              <select
                aria-label="Target Model"
                value={targetModel}
                onChange={(e) => setTargetModel(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="ALL">All Models</option>
                {AUDIT_TARGET_MODEL_OPTIONS.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Exact Action
              </label>
              <Input
                placeholder="e.g. QUOTATION_APPROVAL_APPROVED"
                value={action}
                onChange={(e) => setAction(e.target.value)}
                className="h-9 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Actor User ID
              </label>
              <Input
                placeholder="MongoDB ObjectId"
                value={actorId}
                onChange={(e) => setActorId(e.target.value)}
                className="h-9 text-sm font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Target Record ID
              </label>
              <Input
                placeholder="MongoDB ObjectId"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="h-9 text-sm font-mono"
              />
            </div>

            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full h-9"
                onClick={resetFilters}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                Reset Filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={logsQuery.data?.data ?? []}
        isLoading={logsQuery.isLoading}
        isUpdating={logsQuery.isFetching}
        totalCount={logsQuery.data?.meta.total ?? 0}
        pageIndex={page - 1}
        pageSize={limit}
        onPageChange={(nextIdx) => setPage(nextIdx + 1)}
        onPageSizeChange={(nextLimit) => {
          setLimit(nextLimit);
          setPage(1);
        }}
        emptyMessage="No audit log entries match the active filters."
      />

      <Modal
        isOpen={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry ? `Audit Log — ${selectedEntry.action}` : "Audit Details"}
        description={
          selectedEntry?.createdAt
            ? `Recorded ${new Date(selectedEntry.createdAt).toLocaleString()}`
            : undefined
        }
      >
        {selectedEntry && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-md border bg-muted/20">
              <div>
                <span className="text-muted-foreground block">Target Model</span>
                <span className="font-medium">
                  {selectedEntry.targetModel || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Target ID</span>
                <span className="font-mono break-all">
                  {selectedEntry.targetId || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Actor</span>
                <span className="font-medium block">
                  {selectedEntry.actorName ||
                    selectedEntry.actorEmail ||
                    "System"}
                </span>
                {selectedEntry.actorId && (
                  <span className="font-mono text-[11px] text-muted-foreground break-all">
                    {selectedEntry.actorId}
                  </span>
                )}
              </div>
              <div>
                <span className="text-muted-foreground block">IP Address</span>
                <span className="font-mono">
                  {selectedEntry.ipAddress || "—"}
                </span>
              </div>
              {(selectedEntry.email || selectedEntry.actorEmail) && (
                <div>
                  <span className="text-muted-foreground block">Email</span>
                  <span className="font-mono break-all">
                    {selectedEntry.email || selectedEntry.actorEmail}
                  </span>
                </div>
              )}
              {selectedEntry.reason && (
                <div>
                  <span className="text-muted-foreground block">Reason</span>
                  <span className="font-mono">{selectedEntry.reason}</span>
                </div>
              )}
              {selectedEntry.userAgent && (
                <div className="col-span-2">
                  <span className="text-muted-foreground block">
                    User Agent
                  </span>
                  <span className="font-mono break-all">
                    {selectedEntry.userAgent}
                  </span>
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold mb-1">Payload / Metadata</h4>
              <pre className="p-3 rounded-md border bg-muted/40 overflow-x-auto max-h-72 text-[11px] font-mono">
                {JSON.stringify(selectedEntry.details || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AdminAuditLogsPage() {
  return (
    <React.Suspense fallback={null}>
      <AuditLogsPageContent />
    </React.Suspense>
  );
}
