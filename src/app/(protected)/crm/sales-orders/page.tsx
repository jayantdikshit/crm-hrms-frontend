"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { type ColumnDef } from "@tanstack/react-table";
import {
  Download,
  Eye,
  Lock,
  Pencil,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/tables/DataTable";
import { usePermissions } from "@/hooks/usePermissions";
import {
  exportSalesOrdersCsv,
  getSalesOrderById,
  listSalesOrders,
  type SalesOrderRecord,
  type SalesOrderStatus,
  updateSalesOrderStatus,
} from "@/features/crm/quotations/salesOrdersService";
import { formatCurrencyAmount, formatEnumLabel } from "@/features/crm/utils/formatters";
import { getErrorMessage } from "@/lib/error/apiError";

const STATUS_BADGE_MAP: Record<
  SalesOrderStatus,
  "info" | "warning" | "purple" | "success" | "destructive"
> = {
  CONFIRMED: "info",
  PENDING_FULFILLMENT: "warning",
  PARTIALLY_DELIVERED: "purple",
  COMPLETED: "success",
  CANCELLED: "destructive",
};

const ORDER_STATUS_TRANSITIONS: Record<SalesOrderStatus, SalesOrderStatus[]> = {
  CONFIRMED: [
    "PENDING_FULFILLMENT",
    "PARTIALLY_DELIVERED",
    "COMPLETED",
    "CANCELLED",
  ],
  PENDING_FULFILLMENT: ["PARTIALLY_DELIVERED", "COMPLETED", "CANCELLED"],
  PARTIALLY_DELIVERED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

function SalesOrdersPageContent() {
  const urlSearchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { isSuperAdmin, salesOrders: orderPerms } = usePermissions();

  const [page, setPage] = React.useState(
    () => Math.max(1, Number(urlSearchParams.get("page")) || 1),
  );
  const [limit, setLimit] = React.useState(
    () => Math.max(1, Number(urlSearchParams.get("limit")) || 20),
  );
  const [searchInput, setSearchInput] = React.useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [debouncedSearch] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    {
      normalize: normalizeSearchTerm,
      onSettledChange: () => setPage(1),
    },
  );
  const [statusFilter, setStatusFilter] = React.useState<SalesOrderStatus | "">(
    () => (urlSearchParams.get("status") as SalesOrderStatus) ?? "",
  );

  useCrmSearchParamsSync({
    search: debouncedSearch || undefined,
    status: statusFilter || undefined,
    page: page > 1 ? page : undefined,
    limit: limit !== 20 ? limit : undefined,
  });
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(
    null,
  );
  const [statusModalOrder, setStatusModalOrder] =
    React.useState<SalesOrderRecord | null>(null);
  const [nextStatus, setNextStatus] =
    React.useState<SalesOrderStatus>("PENDING_FULFILLMENT");
  const [orderNotes, setOrderNotes] = React.useState("");
  const [exporting, setExporting] = React.useState(false);

  const canView = orderPerms.canView || isSuperAdmin;
  const canEdit = orderPerms.canEdit || isSuperAdmin;
  const canExport = orderPerms.canExport || isSuperAdmin;

  const {
    data: ordersRes,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["sales-orders", { page, limit, statusFilter, debouncedSearch }],
    queryFn: () =>
      listSalesOrders({
        page,
        limit,
        status: statusFilter,
        search: debouncedSearch,
      }),
    enabled: canView,
  });

  const { data: detailOrder, isLoading: loadingDetail } = useQuery({
    queryKey: ["sales-orders", "detail", selectedOrderId],
    queryFn: () => getSalesOrderById(selectedOrderId!),
    enabled: Boolean(selectedOrderId && canView),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      notes,
    }: {
      id: string;
      status: SalesOrderStatus;
      notes?: string;
    }) =>
      updateSalesOrderStatus(id, {
        status,
        ...(notes !== undefined ? { orderNotes: notes } : {}),
      }),
    onSuccess: (updated) => {
      toast.success(`Sales Order ${updated.orderNumber} updated to ${formatEnumLabel(updated.status)}`);
      setStatusModalOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to update Sales Order status"));
    },
  });

  const handleOpenStatusModal = React.useCallback((order: SalesOrderRecord) => {
    const allowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
    if (allowed.length === 0) return;
    setStatusModalOrder(order);
    setNextStatus(allowed[0]);
    setOrderNotes(order.orderNotes || "");
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportSalesOrdersCsv({
        status: statusFilter,
        search: debouncedSearch,
      });
      toast.success("Sales Orders CSV downloaded");
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to export Sales Orders"));
    } finally {
      setExporting(false);
    }
  };

  const orders = ordersRes?.data ?? [];
  const totalCount =
    ordersRes?.meta?.totalItems ?? ordersRes?.meta?.total ?? orders.length;

  const columns = React.useMemo<ColumnDef<SalesOrderRecord>[]>(
    () => [
      {
        accessorKey: "orderNumber",
        header: "Order #",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground font-mono text-xs">
              {row.original.orderNumber}
            </div>
            {row.original.quoteNumber && (
              <div className="text-[11px] text-muted-foreground">
                Quote: {row.original.quoteNumber}
              </div>
            )}
          </div>
        ),
      },
      {
        id: "customer",
        header: "Customer & Deal",
        cell: ({ row }) => {
          const c = row.original.contact;
          const contactName = c
            ? `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.email
            : "—";
          return (
            <div className="text-xs">
              <div className="font-medium text-foreground">
                {row.original.company?.name || contactName}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {row.original.deal?.title || contactName}
              </div>
            </div>
          );
        },
      },
      {
        id: "owner",
        header: "Owner",
        cell: ({ row }) => {
          const o = row.original.owner;
          const name = o
            ? `${o.firstName || ""} ${o.lastName || ""}`.trim() || o.email
            : "—";
          return <span className="text-xs text-muted-foreground">{name}</span>;
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={STATUS_BADGE_MAP[row.original.status] || "info"}>
            {formatEnumLabel(row.original.status)}
          </Badge>
        ),
      },
      {
        accessorKey: "grandTotal",
        header: "Total",
        cell: ({ row }) =>
          row.original.grandTotal === undefined ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> Restricted
            </span>
          ) : (
            <span className="text-xs font-semibold tabular-nums">
              {formatCurrencyAmount(
                row.original.grandTotal,
                row.original.currency || "INR",
              )}
            </span>
          ),
      },
      {
        accessorKey: "createdAt",
        header: "Confirmed On",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {row.original.createdAt
              ? new Date(row.original.createdAt).toLocaleDateString()
              : "—"}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        meta: { headerClassName: "text-right", cellClassName: "text-right" },
        cell: ({ row }) => {
          const ord = row.original;
          const canAdvance =
            canEdit && (ORDER_STATUS_TRANSITIONS[ord.status]?.length ?? 0) > 0;
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs gap-1"
                onClick={() => setSelectedOrderId(ord.id)}
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Button>
              {canAdvance && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs gap-1"
                  onClick={() => handleOpenStatusModal(ord)}
                >
                  <Pencil className="h-3 w-3" />
                  Status
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canEdit, handleOpenStatusModal],
  );

  if (!canView) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-destructive/30">
          <CardContent className="p-6 text-center space-y-2">
            <ShieldAlert className="h-8 w-8 text-destructive mx-auto" />
            <h2 className="font-semibold text-base">Access Denied</h2>
            <p className="text-xs text-muted-foreground">
              You need the <code>sales_orders.view</code> permission to view Sales Orders.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const allowedTransitions = statusModalOrder
    ? ORDER_STATUS_TRANSITIONS[statusModalOrder.status] ?? []
    : [];

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Receipt className="h-6 w-6 text-primary" />
            Sales Orders &amp; Fulfillment
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track confirmed orders converted from approved quotations strictly within your authorized DataScope.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {canExport && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExport()}
              disabled={exporting}
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              {exporting ? "Exporting..." : "Export CSV"}
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search order # or quote #..."
            className="pl-9"
          />
        </div>
        <div className="w-52">
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as SalesOrderStatus | "");
              setPage(1);
            }}
            aria-label="Filter Sales Order Status"
          >
            <option value="">All Order Statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PENDING_FULFILLMENT">Pending Fulfillment</option>
            <option value="PARTIALLY_DELIVERED">Partially Delivered</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={orders}
        isLoading={isLoading}
        isUpdating={isFetching}
        totalCount={totalCount}
        pageIndex={page - 1}
        pageSize={limit}
        onPageChange={(next) => setPage(next + 1)}
        onPageSizeChange={(nextLimit) => {
          setLimit(nextLimit);
          setPage(1);
        }}
        emptyMessage="No sales orders found within your authorized scope."
      />

      {/* Order Detail Modal */}
      <Modal
        isOpen={Boolean(selectedOrderId)}
        onClose={() => setSelectedOrderId(null)}
        title={
          detailOrder
            ? `Sales Order ${detailOrder.orderNumber}`
            : "Sales Order Details"
        }
        description={
          detailOrder?.quoteNumber
            ? `Converted from Quotation ${detailOrder.quoteNumber}`
            : undefined
        }
        className="max-w-3xl"
      >
        {loadingDetail || !detailOrder ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Loading sales order details...
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg border border-border bg-muted/20">
              <div>
                <span className="text-muted-foreground block">Status</span>
                <Badge
                  variant={STATUS_BADGE_MAP[detailOrder.status] || "info"}
                  className="mt-0.5"
                >
                  {formatEnumLabel(detailOrder.status)}
                </Badge>
              </div>
              <div>
                <span className="text-muted-foreground block">Company</span>
                <strong>{detailOrder.company?.name || "—"}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Contact</span>
                <strong>
                  {detailOrder.contact
                    ? `${detailOrder.contact.firstName || ""} ${detailOrder.contact.lastName || ""}`.trim() ||
                    detailOrder.contact.email
                    : "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Deal</span>
                <strong>{detailOrder.deal?.title || "—"}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Owner</span>
                <strong>
                  {detailOrder.owner
                    ? `${detailOrder.owner.firstName || ""} ${detailOrder.owner.lastName || ""}`.trim() ||
                      detailOrder.owner.email ||
                      "—"
                    : "—"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">
                  Expected Delivery
                </span>
                <strong>
                  {detailOrder.expectedDeliveryDate
                    ? new Date(detailOrder.expectedDeliveryDate).toLocaleDateString()
                    : "—"}
                </strong>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 text-[11px] uppercase text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-2 px-3">Product / SKU</th>
                    <th className="py-2 px-2">Qty</th>
                    <th className="py-2 px-2">Unit Price</th>
                    {detailOrder.items.some((i) => i.costPrice !== undefined) && (
                      <th className="py-2 px-2">Cost</th>
                    )}
                    <th className="py-2 px-2">Disc %</th>
                    <th className="py-2 px-2">Tax %</th>
                    <th className="py-2 px-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detailOrder.items.map((item, idx) => (
                    <tr key={item.id || `${item.productId}-${idx}`}>
                      <td className="py-2 px-3">
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {item.sku}
                        </div>
                      </td>
                      <td className="py-2 px-2">{item.quantity}</td>
                      <td className="py-2 px-2">
                        {item.unitPrice !== undefined
                          ? formatCurrencyAmount(item.unitPrice, detailOrder.currency)
                          : "Restricted"}
                      </td>
                      {detailOrder.items.some((i) => i.costPrice !== undefined) && (
                        <td className="py-2 px-2">
                          {item.costPrice !== undefined
                            ? formatCurrencyAmount(item.costPrice, detailOrder.currency)
                            : "—"}
                        </td>
                      )}
                      <td className="py-2 px-2">{item.discountPercent}%</td>
                      <td className="py-2 px-2">{item.taxRate}%</td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {item.lineGrandTotal !== undefined
                          ? formatCurrencyAmount(
                            item.lineGrandTotal,
                            detailOrder.currency,
                          )
                          : "Restricted"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg border border-border">
              <div>
                <span className="text-muted-foreground block">Subtotal</span>
                <strong>
                  {detailOrder.subtotalAmount !== undefined
                    ? formatCurrencyAmount(
                      detailOrder.subtotalAmount,
                      detailOrder.currency,
                    )
                    : "Restricted"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Discount</span>
                <strong>
                  {detailOrder.totalDiscountAmount !== undefined
                    ? formatCurrencyAmount(
                      detailOrder.totalDiscountAmount,
                      detailOrder.currency,
                    )
                    : "Restricted"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Total Tax</span>
                <strong>
                  {detailOrder.totalTaxAmount !== undefined
                    ? formatCurrencyAmount(
                      detailOrder.totalTaxAmount,
                      detailOrder.currency,
                    )
                    : "Restricted"}
                </strong>
                {detailOrder.totalTaxAmount !== undefined && (
                  <span className="text-[11px] text-muted-foreground block mt-0.5">
                    {(detailOrder.igstAmount ?? 0) > 0
                      ? `IGST: ${formatCurrencyAmount(detailOrder.igstAmount, detailOrder.currency)}`
                      : `CGST: ${formatCurrencyAmount(detailOrder.cgstAmount ?? 0, detailOrder.currency)} • SGST: ${formatCurrencyAmount(detailOrder.sgstAmount ?? 0, detailOrder.currency)}`}
                  </span>
                )}
              </div>
              <div>
                <span className="text-muted-foreground block">Grand Total</span>
                <strong className="text-sm text-primary">
                  {detailOrder.grandTotal !== undefined
                    ? formatCurrencyAmount(
                      detailOrder.grandTotal,
                      detailOrder.currency,
                    )
                    : "Restricted"}
                </strong>
              </div>
            </div>

            {Boolean(detailOrder.billingAddress || detailOrder.shippingAddress) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {detailOrder.billingAddress !== null &&
                  detailOrder.billingAddress !== undefined && (
                    <div className="p-3 rounded-lg border border-border bg-muted/10">
                      <span className="text-muted-foreground block mb-1">
                        Billing Address
                      </span>
                      <p className="whitespace-pre-wrap">
                        {typeof detailOrder.billingAddress === "string"
                          ? detailOrder.billingAddress
                          : JSON.stringify(detailOrder.billingAddress, null, 2)}
                      </p>
                    </div>
                  )}
                {detailOrder.shippingAddress !== null &&
                  detailOrder.shippingAddress !== undefined && (
                    <div className="p-3 rounded-lg border border-border bg-muted/10">
                      <span className="text-muted-foreground block mb-1">
                        Shipping Address
                      </span>
                      <p className="whitespace-pre-wrap">
                        {typeof detailOrder.shippingAddress === "string"
                          ? detailOrder.shippingAddress
                          : JSON.stringify(detailOrder.shippingAddress, null, 2)}
                      </p>
                    </div>
                  )}
              </div>
            )}

            {(detailOrder.orderNotes || detailOrder.notes) && (
              <div className="p-3 rounded-lg border border-border bg-muted/10 space-y-2">
                {detailOrder.orderNotes && (
                  <div>
                    <span className="text-muted-foreground block mb-1">
                      Order Fulfillment Notes
                    </span>
                    <p>{detailOrder.orderNotes}</p>
                  </div>
                )}
                {detailOrder.notes && (
                  <div>
                    <span className="text-muted-foreground block mb-1">
                      Commercial Notes
                    </span>
                    <p>{detailOrder.notes}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Update Status Modal */}
      <Modal
        isOpen={Boolean(statusModalOrder)}
        onClose={() => setStatusModalOrder(null)}
        title={
          statusModalOrder
            ? `Update Order Status — ${statusModalOrder.orderNumber}`
            : "Update Order Status"
        }
        description="Advance fulfillment state along permitted Sales Order transitions."
      >
        {statusModalOrder && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateStatusMutation.mutate({
                id: statusModalOrder.id,
                status: nextStatus,
                notes: orderNotes,
              });
            }}
            className="space-y-4"
          >
            <Select
              label="Next Fulfillment Status"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as SalesOrderStatus)}
            >
              {allowedTransitions.map((st) => (
                <option key={st} value={st}>
                  {formatEnumLabel(st)}
                </option>
              ))}
            </Select>

            <Textarea
              label="Fulfillment / Dispatch Notes"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              rows={3}
              placeholder="Shipment reference, carrier note, or cancellation reason..."
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStatusModalOrder(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={updateStatusMutation.isPending}
              >
                {updateStatusMutation.isPending ? "Updating..." : "Save Status"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export default function SalesOrdersPage() {
  return (
    <React.Suspense fallback={null}>
      <SalesOrdersPageContent />
    </React.Suspense>
  );
}
