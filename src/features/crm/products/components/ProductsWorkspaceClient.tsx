"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import { type ColumnDef } from "@tanstack/react-table";
import {
  BarChart3,
  Calculator,
  Copy,
  Download,
  Edit2,
  Eye,
  FolderTree,
  Grid,
  Layers,
  List as ListIcon,
  Lock,
  Package,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/tables/DataTable";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import {
  bulkUpdateProductStatus,
  deleteProduct,
  duplicateProduct,
  exportProductsCsv,
  getActiveCatalogProducts,
  getProductCategories,
  getProductCategoryTree,
  getProductsPaginated,
  getProductSummary,
  toggleProductStatus,
} from "@/features/crm/products/productsService";
import dynamic from "next/dynamic";
import { formatCurrencyAmount, formatEnumLabel } from "@/features/crm/utils/formatters";

const ProductsAnalyticsDashboard = dynamic(() =>
  import("@/features/crm/dashboard/ProductsAnalyticsDashboard").then(
    (m) => m.ProductsAnalyticsDashboard,
  ),
);
import { ProductFormModal } from "./ProductFormModal";
import { PricingRevisionModal } from "./PricingRevisionModal";
import { BundleEditorModal } from "./BundleEditorModal";
import { ProductDetailModal } from "./ProductDetailModal";
import { CategoryManagerPanel } from "./CategoryManagerPanel";
import { CpqCalculatorPanel } from "./CpqCalculatorPanel";
import { DiscountApprovalsPanel } from "./DiscountApprovalsPanel";
import type { BillingCycle, Product, ProductType } from "../types";

type WorkspaceTab =
  | "catalog"
  | "categories"
  | "calculator"
  | "approvals"
  | "analytics";

export function ProductsWorkspaceClient() {
  const urlSearchParams = useSearchParams();
  const queryClient = useQueryClient();
  const {
    user,
    isSuperAdmin,
    productPricingScopeKey,
    products: productPerms,
    reports: reportPerms,
    canAccessProductsAnalytics,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canQueryProducts =
    Boolean(user?.id) && crmWorkspaceActive && (productPerms.canView || isSuperAdmin);

  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>(
    () => (urlSearchParams.get("tab") as WorkspaceTab) || "catalog",
  );
  const [viewMode, setViewMode] = React.useState<"TABLE" | "GRID">("TABLE");

  // Filters & sorting
  const [search, setSearch] = React.useState(
    () => urlSearchParams.get("search") ?? "",
  );
  const [typeFilter, setTypeFilter] = React.useState<ProductType | "">(
    () => (urlSearchParams.get("type") as ProductType) ?? "",
  );
  const [categoryFilter, setCategoryFilter] = React.useState(
    () => urlSearchParams.get("categoryId") ?? "",
  );
  const [statusFilter, setStatusFilter] = React.useState<"" | "true" | "false">(
    () => (urlSearchParams.get("status") as "" | "true" | "false") ?? "",
  );
  const [billingFilter, setBillingFilter] = React.useState<BillingCycle | "">(
    () => (urlSearchParams.get("billingCycle") as BillingCycle) ?? "",
  );
  const [minPrice, setMinPrice] = React.useState("");
  const [maxPrice, setMaxPrice] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"createdAt" | "name" | "unitPrice" | "sku">(
    () => (urlSearchParams.get("sortBy") as "createdAt" | "name" | "unitPrice" | "sku") || "createdAt",
  );
  const [page, setPage] = React.useState(
    () => Math.max(1, Number(urlSearchParams.get("page")) || 1),
  );
  const handleFilterPageReset = React.useCallback(() => setPage(1), []);
  const [debouncedSearch] = useDebouncedValue(search, ORG_SEARCH_DEBOUNCE_MS, {
    normalize: normalizeSearchTerm,
    onSettledChange: handleFilterPageReset,
  });
  const [debouncedMinPrice] = useDebouncedValue(minPrice, ORG_SEARCH_DEBOUNCE_MS, {
    onSettledChange: handleFilterPageReset,
  });
  const [debouncedMaxPrice] = useDebouncedValue(maxPrice, ORG_SEARCH_DEBOUNCE_MS, {
    onSettledChange: handleFilterPageReset,
  });

  useCrmSearchParamsSync({
    tab: activeTab !== "catalog" ? activeTab : undefined,
    search: debouncedSearch || undefined,
    type: typeFilter || undefined,
    categoryId: categoryFilter || undefined,
    status: statusFilter || undefined,
    billingCycle: billingFilter || undefined,
    sortBy: sortBy !== "createdAt" ? sortBy : undefined,
    page: page > 1 ? page : undefined,
  });

  // Selection for bulk status
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  // Modals / drawers
  const [formOpen, setFormOpen] = React.useState(false);
  const [formDefaultType, setFormDefaultType] = React.useState<ProductType>("PRODUCT");
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(null);
  const [pricingProduct, setPricingProduct] = React.useState<Product | null>(null);
  const [bundleProduct, setBundleProduct] = React.useState<Product | null>(null);
  const [detailProduct, setDetailProduct] = React.useState<Product | null>(null);
  const [confirmDeleteProduct, setConfirmDeleteProduct] =
    React.useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = React.useState(false);
  const [quickCatSignal, setQuickCatSignal] = React.useState(0);

  const queryParams = React.useMemo(
    () => ({
      page,
      limit: 20,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(typeFilter ? { type: typeFilter } : {}),
      ...(categoryFilter ? { categoryId: categoryFilter } : {}),
      ...(statusFilter !== "" ? { isActive: statusFilter === "true" } : {}),
      ...(billingFilter ? { billingCycle: billingFilter } : {}),
      ...(debouncedMinPrice !== "" ? { minPrice: Number(debouncedMinPrice) } : {}),
      ...(debouncedMaxPrice !== "" ? { maxPrice: Number(debouncedMaxPrice) } : {}),
      sortBy,
      sortOrder: sortBy === "name" || sortBy === "sku" ? ("asc" as const) : ("desc" as const),
    }),
    [page, debouncedSearch, typeFilter, categoryFilter, statusFilter, billingFilter, debouncedMinPrice, debouncedMaxPrice, sortBy]
  );

  const {
    data: paginated,
    isLoading,
    isFetching,
    isError,
    error,
    refetch: refetchProducts,
  } = useQuery({
    queryKey: crmKeys.productsPaginated(
      user?.id,
      productPricingScopeKey,
      queryParams,
    ),
    queryFn: () => getProductsPaginated(queryParams),
    enabled: canQueryProducts,
  });

  const { data: activeCatalog = [], refetch: refetchActiveCatalog } = useQuery({
    queryKey: crmKeys.productsActiveCatalog(user?.id, productPricingScopeKey),
    queryFn: () => getActiveCatalogProducts({ limit: 100 }),
    enabled: canQueryProducts,
  });

  const { data: summary, refetch: refetchSummary } = useQuery({
    queryKey: crmKeys.productsSummary(user?.id, productPricingScopeKey),
    queryFn: getProductSummary,
    enabled: canQueryProducts,
  });

  const { data: categoriesRes, refetch: refetchCategories } = useQuery({
    queryKey: crmKeys.productCategoriesFlat(user?.id),
    queryFn: () => getProductCategories({ limit: 100 }),
    enabled: canQueryProducts,
  });

  const { data: categoryTree = [], refetch: refetchTree } = useQuery({
    queryKey: crmKeys.productCategoriesTree(user?.id),
    queryFn: getProductCategoryTree,
    enabled: canQueryProducts && activeTab === "categories",
  });

  const categories = categoriesRes?.data ?? [];
  const products = paginated?.data ?? [];
  const meta = paginated?.meta;

  React.useEffect(() => {
    if (
      !isLoading &&
      !isError &&
      meta &&
      meta.totalPages >= 1 &&
      page > meta.totalPages
    ) {
      setPage(meta.totalPages);
    }
  }, [isLoading, isError, meta, page]);

  const canRevisePricing =
    isSuperAdmin || productPerms.canEdit || productPerms.canManagePricing;
  const canEditMeta = isSuperAdmin || productPerms.canEdit;
  const canCreateItem = isSuperAdmin || productPerms.canCreate;
  const canDeleteItem = isSuperAdmin || productPerms.canDelete;
  const canExportCatalog =
    isSuperAdmin || productPerms.canExport || reportPerms.canExport;

  const refreshAll = React.useCallback(async () => {
    await Promise.all([
      refetchProducts(),
      refetchActiveCatalog(),
      refetchSummary(),
      refetchCategories(),
      refetchTree(),
      queryClient.invalidateQueries({ queryKey: ["discount-approvals"] }),
    ]);
  }, [
    refetchProducts,
    refetchActiveCatalog,
    refetchSummary,
    refetchCategories,
    refetchTree,
    queryClient,
  ]);

  const handleToggleStatus = React.useCallback(async (p: Product) => {
    try {
      await toggleProductStatus(p.id, !p.isActive);
      toast.success(`${p.name} marked ${!p.isActive ? "Active" : "Inactive"}`);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status toggle failed");
    }
  }, [refreshAll]);

  const handleDuplicate = React.useCallback(async (p: Product) => {
    try {
      const dup = await duplicateProduct(p.id);
      toast.success(`Duplicated as ${dup.sku} (Inactive Draft)`);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Duplicate failed");
    }
  }, [refreshAll]);

  const handleDelete = React.useCallback((p: Product) => {
    setConfirmDeleteProduct(p);
  }, []);

  const executeDeleteProduct = React.useCallback(async () => {
    if (!confirmDeleteProduct || deletingProduct) return;
    setDeletingProduct(true);
    try {
      await deleteProduct(confirmDeleteProduct.id);
      toast.success("Product soft-deleted");
      setConfirmDeleteProduct(null);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete rejected");
    } finally {
      setDeletingProduct(false);
    }
  }, [confirmDeleteProduct, deletingProduct, refreshAll]);

  const handleBulkStatus = async (targetActive: boolean) => {
    if (selectedIds.length === 0) return;
    try {
      const res = await bulkUpdateProductStatus(
        selectedIds.slice(0, 50),
        targetActive
      );
      toast.success(`Updated ${res.modifiedCount} product(s)`);
      setSelectedIds([]);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const columns = React.useMemo<ColumnDef<Product>[]>(
    () => [
      ...(canEditMeta
        ? [
            {
              id: "select",
              header: "",
              cell: ({ row }: { row: { original: Product } }) => (
                <input
                  type="checkbox"
                  checked={selectedIds.includes(row.original.id)}
                  onChange={() => toggleSelect(row.original.id)}
                  aria-label={`Select ${row.original.name}`}
                />
              ),
            } as ColumnDef<Product>,
          ]
        : []),
      {
        accessorKey: "name",
        header: "Catalog Item",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <button
              type="button"
              onClick={() => setDetailProduct(p)}
              className="flex items-center gap-2 text-left group"
            >
              <div className="h-8 w-8 rounded bg-primary/10 text-primary flex items-center justify-center shrink-0">
                {p.type === "BUNDLE" ? (
                  <Layers className="h-4 w-4" />
                ) : (
                  <Package className="h-4 w-4" />
                )}
              </div>
              <div>
                <div className="font-semibold text-foreground group-hover:text-primary">
                  {p.name}
                </div>
                <div className="text-[11px] text-muted-foreground font-mono">
                  {p.sku} • {p.category?.name || "Uncategorized"}
                </div>
              </div>
            </button>
          );
        },
      },
      {
        accessorKey: "type",
        header: "Type / Billing",
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            <Badge variant="outline" className="text-[10px]">
              {row.original.type}
            </Badge>
            <div className="text-[11px] text-muted-foreground">
              {formatEnumLabel(row.original.pricingType)} •{" "}
              {formatEnumLabel(row.original.billingCycle)}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "unitPrice",
        header: "Pricing & Guardrails",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="text-xs">
              <div className="font-bold">
                {formatCurrencyAmount(p.unitPrice, p.currency)}{" "}
                <span className="text-[10px] font-normal text-muted-foreground">
                  / {p.unit}
                </span>
              </div>
              <div className="text-[10px] text-muted-foreground">
                Disc Rep ≤ {p.repMaxDiscountPercent}% • Mgr ≤ {p.managerMaxDiscountPercent}%
              </div>
              {productPerms.canViewFloorPrice && p.floorPrice !== undefined && (
                <div className="text-[10px] text-amber-600">
                  Floor: {formatCurrencyAmount(p.floorPrice, p.currency)}
                </div>
              )}
              {productPerms.canViewMargin && p.grossMarginPercent !== undefined && (
                <div className="text-[10px] text-emerald-600">
                  Margin: {p.grossMarginPercent}%
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "taxRate",
        header: "GST / Tax",
        cell: ({ row }) => (
          <div className="text-xs">
            <span>{row.original.taxRate}%</span>
            <div className="text-[10px] text-muted-foreground">
              {row.original.hsnSacCode || "—"}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? "success" : "secondary"}>
            {row.original.isActive ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                title="View Details, Usage & History"
                onClick={() => setDetailProduct(p)}
              >
                <Eye className="h-3.5 w-3.5" />
              </Button>
              {canEditMeta && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Edit Metadata"
                  onClick={() => {
                    setEditingProduct(p);
                    setFormDefaultType(p.type);
                    setFormOpen(true);
                  }}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </Button>
              )}
              {canRevisePricing && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Revise Pricing & Slabs"
                  onClick={() => setPricingProduct(p)}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                </Button>
              )}
              {canEditMeta && p.type === "BUNDLE" && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Configure Bundle Items"
                  onClick={() => setBundleProduct(p)}
                >
                  <Layers className="h-3.5 w-3.5" />
                </Button>
              )}
              {canCreateItem && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Duplicate Item"
                  onClick={() => void handleDuplicate(p)}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              )}
              {canEditMeta && (
                <Button
                  size="sm"
                  variant="ghost"
                  title={p.isActive ? "Deactivate" : "Activate"}
                  onClick={() => void handleToggleStatus(p)}
                >
                  <Power className="h-3.5 w-3.5" />
                </Button>
              )}
              {canDeleteItem && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-rose-600"
                  title="Delete Item"
                  onClick={() => void handleDelete(p)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [
      canEditMeta,
      canRevisePricing,
      canCreateItem,
      canDeleteItem,
      selectedIds,
      productPerms.canViewFloorPrice,
      productPerms.canViewMargin,
      handleDelete,
      handleDuplicate,
      handleToggleStatus,
    ]
  );

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Products &amp; CPQ workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || (!productPerms.canView && !isSuperAdmin)) {
    return (
      <Card className="p-6">
        <CardTitle className="text-base">Access Restricted</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          You require the canonical <code>products.view</code> permission to view the CRM Products &amp; CPQ Catalog.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Products, Services &amp; Enterprise CPQ Catalog
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage catalog SKUs, hierarchical categories, bundles, tiered volume pricing, GST guardrails, and discount approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {canExportCatalog && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void exportProductsCsv(queryParams).catch((err) =>
                  toast.error(err instanceof Error ? err.message : "Export failed")
                )
              }
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          )}
          {canCreateItem && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingProduct(null);
                  setFormDefaultType("SERVICE");
                  setFormOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" /> Add Service
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setEditingProduct(null);
                  setFormDefaultType("PRODUCT");
                  setFormOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" /> Add Product
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Catalog Summary KPIs (Strict Margin Masking) */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="p-3.5 rounded-lg border border-border bg-card">
            <span className="text-muted-foreground">Total Catalog</span>
            <p className="text-xl font-extrabold mt-0.5">{summary.totalProducts}</p>
            <span className="text-[10px] text-muted-foreground">
              {summary.activeCount} Active • {summary.inactiveCount} Inactive
            </span>
          </div>
          <div className="p-3.5 rounded-lg border border-border bg-card">
            <span className="text-muted-foreground">Products</span>
            <p className="text-xl font-extrabold mt-0.5">{summary.byType.product}</p>
          </div>
          <div className="p-3.5 rounded-lg border border-border bg-card">
            <span className="text-muted-foreground">Services</span>
            <p className="text-xl font-extrabold mt-0.5">{summary.byType.service}</p>
          </div>
          <div className="p-3.5 rounded-lg border border-border bg-card">
            <span className="text-muted-foreground">Combo Bundles</span>
            <p className="text-xl font-extrabold mt-0.5">{summary.byType.bundle}</p>
          </div>
          <div className="p-3.5 rounded-lg border border-border bg-card">
            <span className="text-muted-foreground flex items-center gap-1">
              Avg Gross Margin{" "}
              {!(productPerms.canViewMargin || isSuperAdmin) && (
                <Lock className="h-3 w-3" />
              )}
            </span>
            <p className="text-xl font-extrabold mt-0.5 text-emerald-600">
              {summary.averageGrossMarginPercent !== undefined &&
              (productPerms.canViewMargin || isSuperAdmin)
                ? `${summary.averageGrossMarginPercent}%`
                : "Restricted"}
            </p>
          </div>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <Button
          size="sm"
          variant={activeTab === "catalog" ? "default" : "outline"}
          onClick={() => setActiveTab("catalog")}
          className="gap-1.5"
        >
          <Package className="h-3.5 w-3.5" /> Catalog &amp; Services
        </Button>
        <Button
          size="sm"
          variant={activeTab === "categories" ? "default" : "outline"}
          onClick={() => setActiveTab("categories")}
          className="gap-1.5"
        >
          <FolderTree className="h-3.5 w-3.5" /> Categories Tree
        </Button>
        <Button
          size="sm"
          variant={activeTab === "calculator" ? "default" : "outline"}
          onClick={() => setActiveTab("calculator")}
          className="gap-1.5"
        >
          <Calculator className="h-3.5 w-3.5" /> CPQ Price Calculator
        </Button>
        <Button
          size="sm"
          variant={activeTab === "approvals" ? "default" : "outline"}
          onClick={() => setActiveTab("approvals")}
          className="gap-1.5"
        >
          <ShieldCheck className="h-3.5 w-3.5" /> Discount Approvals
        </Button>
        {canAccessProductsAnalytics && (
          <Button
            size="sm"
            variant={activeTab === "analytics" ? "default" : "outline"}
            onClick={() => setActiveTab("analytics")}
            className="gap-1.5"
          >
            <BarChart3 className="h-3.5 w-3.5" /> Role Product Analytics
          </Button>
        )}
      </div>

      {/* TAB 1: Catalog & Services */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 bg-card p-3 rounded-lg border border-border">
            <div className="lg:col-span-2 relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="search"
                placeholder="Search name, SKU, HSN, description..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs"
              />
            </div>

            <Select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as ProductType | "");
                setPage(1);
              }}
            >
              <option value="">All Types</option>
              <option value="PRODUCT">Products</option>
              <option value="SERVICE">Services</option>
              <option value="BUNDLE">Bundles</option>
            </Select>

            <Select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              value={billingFilter}
              onChange={(e) => {
                setBillingFilter(e.target.value as BillingCycle | "");
                setPage(1);
              }}
            >
              <option value="">All Billing</option>
              <option value="ONE_OFF">One-Off</option>
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="ANNUALLY">Annually</option>
            </Select>

            <div className="flex gap-1.5">
              <Select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "" | "true" | "false");
                  setPage(1);
                }}
              >
                <option value="">All Status</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setViewMode((v) => (v === "TABLE" ? "GRID" : "TABLE"))
                }
                title="Toggle Table / Grid View"
              >
                {viewMode === "TABLE" ? (
                  <Grid className="h-4 w-4" />
                ) : (
                  <ListIcon className="h-4 w-4" />
                )}
              </Button>
            </div>

            <div className="flex gap-2 lg:col-span-3">
              <Input
                type="number"
                min={0}
                placeholder="Min Price"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
              />
              <Input
                type="number"
                min={0}
                placeholder="Max Price"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
              />
              <Select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(
                    e.target.value as "createdAt" | "name" | "unitPrice" | "sku"
                  );
                  setPage(1);
                }}
              >
                <option value="createdAt">Newest First</option>
                <option value="name">Name (A-Z)</option>
                <option value="sku">SKU (A-Z)</option>
                <option value="unitPrice">Price (High-Low)</option>
              </Select>
            </div>
          </div>

          {canEditMeta && selectedIds.length > 0 && (
            <div className="flex items-center justify-between p-2.5 rounded-lg border border-primary/30 bg-primary/5 text-xs">
              <span>
                <strong>{selectedIds.length}</strong> product(s) selected
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleBulkStatus(true)}
                >
                  Bulk Activate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleBulkStatus(false)}
                >
                  Bulk Deactivate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </Button>
              </div>
            </div>
          )}

          {isError && (
            <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
              <span className="text-destructive font-medium">
                {error instanceof Error ? error.message : "Failed to load catalog products."}
              </span>
              <Button size="sm" variant="outline" onClick={() => void refreshAll()}>
                Retry
              </Button>
            </Card>
          )}

          {viewMode === "TABLE" ? (
            <DataTable
              columns={columns}
              data={products}
              isLoading={isLoading}
              emptyMessage={
                isError
                  ? "Unable to display catalog products until the request succeeds."
                  : "No products matching your filters."
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((p) => (
                <Card key={p.id} className="border-border">
                  <CardHeader className="pb-2">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <CardTitle
                          className="text-sm font-bold cursor-pointer hover:text-primary"
                          onClick={() => setDetailProduct(p)}
                        >
                          {p.name}
                        </CardTitle>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {p.sku} • {p.category?.name || "Uncategorized"}
                        </p>
                      </div>
                      <Badge variant={p.isActive ? "success" : "secondary"}>
                        {p.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="flex justify-between items-baseline">
                      <span className="text-lg font-extrabold">
                        {formatCurrencyAmount(p.unitPrice, p.currency)}
                      </span>
                      <span className="text-muted-foreground">
                        {p.type} • {formatEnumLabel(p.billingCycle)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => setDetailProduct(p)}
                      >
                        Details
                      </Button>
                      {canRevisePricing && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => setPricingProduct(p)}
                        >
                          Revise Price
                        </Button>
                      )}
                      {canEditMeta && p.type === "BUNDLE" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => setBundleProduct(p)}
                        >
                          Bundle
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs pt-2">
              <span className="text-muted-foreground">
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!meta.hasPreviousPage}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!meta.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Categories Tree */}
      {activeTab === "categories" && (
        <CategoryManagerPanel
          categories={categories}
          tree={categoryTree}
          canCreate={canCreateItem}
          canEdit={canEditMeta}
          canDelete={canDeleteItem}
          onRefresh={refreshAll}
          externalCreateSignal={quickCatSignal}
        />
      )}

      {/* TAB 3: CPQ Price Calculator */}
      {activeTab === "calculator" && (
        <CpqCalculatorPanel
          activeCatalog={activeCatalog}
          onApprovalRequested={refreshAll}
        />
      )}

      {/* TAB 4: Discount Approvals */}
      {activeTab === "approvals" && (
        <DiscountApprovalsPanel
          currentUserId={user?.id}
          isSuperAdmin={isSuperAdmin}
          canApproveDiscount={isSuperAdmin || productPerms.canApproveDiscount}
          canViewFloorPrice={isSuperAdmin || productPerms.canViewFloorPrice}
          activeCatalog={activeCatalog}
          enabled={canQueryProducts}
        />
      )}

      {/* TAB 5: Role-Based Product Analytics Dashboard */}
      {activeTab === "analytics" && canAccessProductsAnalytics && (
        <ProductsAnalyticsDashboard />
      )}

      {/* Modals */}
      <ProductFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        initialData={editingProduct}
        defaultType={formDefaultType}
        categories={categories}
        catalogProducts={activeCatalog}
        canViewCost={isSuperAdmin || productPerms.canViewCost}
        canViewFloorPrice={isSuperAdmin || productPerms.canViewFloorPrice}
        canManagePricing={isSuperAdmin || productPerms.canManagePricing}
        onSaved={refreshAll}
        onQuickCreateCategory={() => {
          setFormOpen(false);
          setActiveTab("categories");
          setQuickCatSignal((s) => s + 1);
        }}
      />

      <PricingRevisionModal
        isOpen={Boolean(pricingProduct)}
        onClose={() => setPricingProduct(null)}
        product={pricingProduct}
        canViewCost={isSuperAdmin || productPerms.canViewCost}
        canViewFloorPrice={isSuperAdmin || productPerms.canViewFloorPrice}
        canManagePricing={isSuperAdmin || productPerms.canManagePricing}
        onUpdated={refreshAll}
      />

      <BundleEditorModal
        isOpen={Boolean(bundleProduct)}
        onClose={() => setBundleProduct(null)}
        bundleProduct={bundleProduct}
        catalogProducts={activeCatalog}
        onUpdated={refreshAll}
      />

      <ProductDetailModal
        isOpen={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        product={detailProduct}
        canViewCost={isSuperAdmin || productPerms.canViewCost}
        canViewFloorPrice={isSuperAdmin || productPerms.canViewFloorPrice}
        canViewMargin={isSuperAdmin || productPerms.canViewMargin}
        canRevisePrice={canRevisePricing}
        canEditBundle={canEditMeta}
        onOpenPriceRevision={(p) => {
          setDetailProduct(null);
          setPricingProduct(p);
        }}
        onOpenBundleEditor={(p) => {
          setDetailProduct(null);
          setBundleProduct(p);
        }}
      />

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteProduct)}
        onClose={() => setConfirmDeleteProduct(null)}
        onConfirm={executeDeleteProduct}
        isPending={deletingProduct}
        title="Delete Catalog Item"
        description={
          confirmDeleteProduct
            ? `Soft-delete "${confirmDeleteProduct.name}" (${confirmDeleteProduct.sku})?`
            : ""
        }
        confirmLabel="Delete Product"
      />
    </div>
  );
}
