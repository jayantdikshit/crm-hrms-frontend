"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import {
  Plus,
  Search,
  Filter,
  RefreshCw,
  Mail,
  Phone,
  Building,
  Download,
  Trash2,
  UserCheck,
  Pencil,
  Calendar,
  MapPin,
  UserPlus,
  ArrowRightLeft,
  Activity as ActivityIcon,
  Eye,
  Upload,
  RotateCcw,
  Users,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useCrmSearchParamsSync } from "@/features/crm/hooks/useCrmUrlSync";
import { AsyncCrmLookupSelect } from "@/features/crm/components/AsyncCrmLookupSelect";
import { LogEnterpriseActivityModal } from "@/features/crm/activities/components/LogEnterpriseActivityModal";
import { AssignOwnerModal } from "@/features/crm/components/CrmActionModals";
import { getUnifiedEntityTimeline } from "@/features/crm/activities/activitiesService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/tables/DataTable";
import { ConfirmActionModal } from "@/components/ui/confirm-modal";
import {
  LEAD_SOURCE_OPTIONS,
  getLeadDisplayName,
  isSafeHttpUrl,
  getLeads,
  getAssignableOwners,
  createLead,
  updateLead,
  updateLeadStatus,
  assignLeadOwner,
  transferLeadOwner,
  bulkAssignLeads,
  importLeads,
  restoreLead,
  deleteLead,
  exportLeadsDataset,
  convertLead,
} from "@/features/crm/leads/leadsService";
import { getCompaniesPaginated } from "@/features/crm/companies/companiesService";
import type {
  Lead,
  CreateLeadInput,
  LeadStatus,
  LeadPriority,
  LeadSource,
  LeadIndustry,
} from "@/features/crm/leads/types";

const statusColors: Record<
  string,
  "default" | "secondary" | "success" | "warning" | "destructive" | "info" | "purple"
> = {
  new: "info",
  contacted: "purple",
  qualified: "success",
  proposal: "warning",
  negotiation: "default",
  won: "success",
  lost: "destructive",
  disqualified: "secondary",
};

const priorityColors: Record<
  string,
  "default" | "secondary" | "success" | "warning" | "destructive" | "info"
> = {
  low: "secondary",
  medium: "info",
  high: "warning",
  urgent: "destructive",
};

const INDUSTRY_OPTIONS: Array<{ value: LeadIndustry; label: string }> = [
  { value: "TECHNOLOGY", label: "IT / Technology" },
  { value: "FINANCE", label: "Finance / Banking" },
  { value: "HEALTHCARE", label: "Healthcare" },
  { value: "MANUFACTURING", label: "Manufacturing" },
  { value: "RETAIL", label: "Retail / E-Commerce" },
  { value: "EDUCATION", label: "Education" },
  { value: "REAL_ESTATE", label: "Real Estate" },
  { value: "CONSULTING", label: "Consulting" },
  { value: "TELECOM", label: "Telecom" },
  { value: "LOGISTICS", label: "Logistics" },
  { value: "MEDIA", label: "Media" },
  { value: "ENERGY", label: "Energy" },
  { value: "HOSPITALITY", label: "Hospitality" },
  { value: "OTHER", label: "Other" },
];

function createEmptyLeadForm(): CreateLeadInput {
  return {
    firstName: "",
    lastName: "",
    companyName: "",
    jobTitle: "",
    industry: "",
    email: "",
    phone: "",
    alternatePhone: "",
    source: "website",
    websiteUrl: "",
    linkedinUrl: "",
    status: "new",
    priority: "medium",
    estimatedValue: "",
    score: 0,
    tags: [],
    address: {
      street: "",
      city: "",
      state: "",
      country: "India",
      postalCode: "",
    },
    ownerId: "",
    nextFollowUpDate: "",
    description: "",
  };
}

function leadToFormInput(lead: Lead): CreateLeadInput {
  return {
    firstName: lead.firstName || "",
    lastName: lead.lastName || "",
    companyName: lead.companyName || "",
    jobTitle: lead.jobTitle || "",
    industry: (lead.industry as LeadIndustry) || "",
    email: lead.email || "",
    phone: lead.phone || "",
    alternatePhone: lead.alternatePhone || "",
    source: (lead.source as LeadSource) || "website",
    websiteUrl: lead.websiteUrl || "",
    linkedinUrl: lead.linkedinUrl || "",
    status: (lead.status as LeadStatus) || "new",
    priority: (lead.priority as LeadPriority) || "medium",
    estimatedValue:
      lead.estimatedValue !== undefined && lead.estimatedValue !== null
        ? lead.estimatedValue
        : "",
    score: lead.score ?? 0,
    tags: lead.tags || [],
    address: {
      street: lead.address?.street || "",
      city: lead.address?.city || "",
      state: lead.address?.state || "",
      country: lead.address?.country || "India",
      postalCode: lead.address?.postalCode || "",
    },
    ownerId: lead.ownerId || "",
    nextFollowUpDate: lead.nextFollowUpDate
      ? String(lead.nextFollowUpDate).slice(0, 10)
      : "",
    description: lead.description || "",
  };
}

function parseCsvImportLine(line: string): string[] {
  const cells: string[] = [];
  let curr = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && inQuotes && line[i + 1] === '"') {
      curr += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cells.push(curr.trim());
      curr = "";
    } else {
      curr += ch;
    }
  }
  cells.push(curr.trim());
  return cells;
}

function parseLeadImportText(raw: string): CreateLeadInput[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) {
      throw new Error("JSON import payload must be an array of lead objects.");
    }
    return parsed as CreateLeadInput[];
  }
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error("CSV import requires a header row and at least one lead row.");
  }
  const headers = parseCsvImportLine(lines[0]).map((h) => h.toLowerCase());
  const rows: CreateLeadInput[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvImportLine(lines[i]);
    const pick = (keys: string[]) => {
      for (const k of keys) {
        const idx = headers.indexOf(k.toLowerCase());
        if (idx >= 0 && cols[idx]) return cols[idx];
      }
      return "";
    };
    const firstName = pick(["firstName", "first_name", "firstname"]);
    const lastName = pick(["lastName", "last_name", "lastname"]);
    const email = pick(["email"]);
    const phone = pick(["phone", "mobile"]);
    const websiteUrl = pick(["websiteUrl", "website_url", "website"]);
    const linkedinUrl = pick(["linkedinUrl", "linkedin_url", "linkedin"]);
    rows.push({
      ...(firstName ? { firstName } : {}),
      ...(lastName ? { lastName } : {}),
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      companyName: pick(["companyName", "company_name", "company"]) || undefined,
      source: (pick(["source"]) as LeadSource) || "other",
      priority: (pick(["priority"]) as LeadPriority) || "medium",
      ...(websiteUrl ? { websiteUrl } : {}),
      ...(linkedinUrl ? { linkedinUrl } : {}),
    });
  }
  return rows;
}

function LeadsPageContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { user, isSuperAdmin, hasPermission } = useAuth();
  const { crmScopeKey } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });
  const canViewLeads = isSuperAdmin || hasPermission("leads.view");
  const canQueryLeads = Boolean(user?.id) && crmWorkspaceActive && canViewLeads;
  const canCreate = isSuperAdmin || hasPermission("leads.create");
  const canEdit = isSuperAdmin || hasPermission("leads.edit");
  const canAssign = isSuperAdmin || hasPermission("leads.assign");
  const canTransfer = isSuperAdmin || hasPermission("leads.transfer");
  const canBulkAssign = isSuperAdmin || hasPermission("leads.bulk_assign");
  const canImport = isSuperAdmin || hasPermission("leads.import");
  const canRestore = isSuperAdmin || hasPermission("leads.restore");
  const canDelete = isSuperAdmin || hasPermission("leads.delete");
  const canExport = isSuperAdmin || hasPermission("leads.export");
  const canViewCompaniesForConvert =
    isSuperAdmin || hasPermission("companies.view");

  const [searchTerm, setSearchTerm] = React.useState(
    searchParams.get("search") || "",
  );
  const [debouncedSearch] = useDebouncedValue(searchTerm.trim(), 350);
  const [statusFilter, setStatusFilter] = React.useState<string>(
    searchParams.get("status") || "ALL",
  );
  const [priorityFilter, setPriorityFilter] = React.useState<string>(
    searchParams.get("priority") || "ALL",
  );
  const [sourceFilter, setSourceFilter] = React.useState<string>(
    searchParams.get("source") || "ALL",
  );
  const [deletedOnly, setDeletedOnly] = React.useState<boolean>(
    canRestore && searchParams.get("deletedOnly") === "true",
  );
  const [page, setPage] = React.useState<number>(
    Math.max(1, Number(searchParams.get("page")) || 1),
  );
  const [limit] = React.useState<number>(
    Math.min(100, Math.max(10, Number(searchParams.get("limit")) || 20)),
  );

  const prevFiltersKey = React.useRef(
    `${debouncedSearch}|${statusFilter}|${priorityFilter}|${sourceFilter}|${deletedOnly}`,
  );
  React.useEffect(() => {
    const nextKey = `${debouncedSearch}|${statusFilter}|${priorityFilter}|${sourceFilter}|${deletedOnly}`;
    if (prevFiltersKey.current !== nextKey) {
      prevFiltersKey.current = nextKey;
      setPage(1);
      setSelectedLeadIds([]);
    }
  }, [debouncedSearch, statusFilter, priorityFilter, sourceFilter, deletedOnly]);

  useCrmSearchParamsSync({
    search: debouncedSearch || undefined,
    status: statusFilter !== "ALL" ? statusFilter : undefined,
    priority: priorityFilter !== "ALL" ? priorityFilter : undefined,
    source: sourceFilter !== "ALL" ? sourceFilter : undefined,
    deletedOnly: deletedOnly && canRestore ? "true" : undefined,
    page: page > 1 ? page : undefined,
    limit: limit !== 20 ? limit : undefined,
  });

  const [selectedLeadIds, setSelectedLeadIds] = React.useState<string[]>([]);
  const [bulkAssignModalOpen, setBulkAssignModalOpen] = React.useState(false);
  const [bulkAssigneeId, setBulkAssigneeId] = React.useState("");
  const [importModalOpen, setImportModalOpen] = React.useState(false);
  const [importText, setImportText] = React.useState("");
  const [importResult, setImportResult] = React.useState<{
    total: number;
    successful: number;
    failed: number;
    errors: Array<{ row: number; email?: string; error: string }>;
  } | null>(null);
  const [convCompanyLabel, setConvCompanyLabel] = React.useState("");

  const [isFormModalOpen, setIsFormModalOpen] = React.useState(false);
  const [editingLead, setEditingLead] = React.useState<Lead | null>(null);
  const [formData, setFormData] = React.useState<CreateLeadInput>(() => createEmptyLeadForm());
  const [tagsText, setTagsText] = React.useState("");

  const [assignTargetLead, setAssignTargetLead] = React.useState<Lead | null>(null);
  const [selectedAssigneeId, setSelectedAssigneeId] = React.useState("");
  const [transferTargetLead, setTransferTargetLead] = React.useState<Lead | null>(null);
  const [convertTargetLead, setConvertTargetLead] = React.useState<Lead | null>(null);
  const [convCompanyMode, setConvCompanyMode] = React.useState<"CREATE" | "LINK" | "NONE">("CREATE");
  const [convCompanyId, setConvCompanyId] = React.useState("");
  const [convCompanyName, setConvCompanyName] = React.useState("");
  const [convCreateContact, setConvCreateContact] = React.useState(true);
  const [convCreateDeal, setConvCreateDeal] = React.useState(false);
  const [convDealTitle, setConvDealTitle] = React.useState("");
  const [convDealAmount, setConvDealAmount] = React.useState("");
  const [timelineLead, setTimelineLead] = React.useState<Lead | null>(null);
  const [confirmDeleteLead, setConfirmDeleteLead] = React.useState<Lead | null>(null);
  const [leadLogOpen, setLeadLogOpen] = React.useState(false);

  const canViewActivities = hasPermission("activities.view");
  const canCreateActivities = hasPermission("activities.create");
  const timelineLeadId = timelineLead ? timelineLead.id || timelineLead._id || "" : "";

  const { data: leadTimelineData, refetch: refetchLeadTimeline } = useQuery({
    queryKey: crmKeys.leadTimeline(user?.id, crmScopeKey, timelineLeadId),
    enabled: canQueryLeads && Boolean(timelineLeadId && canViewActivities),
    queryFn: () => getUnifiedEntityTimeline("Lead", timelineLeadId, { limit: 30 }),
  });
  const [convDealStage, setConvDealStage] = React.useState("QUALIFIED");
  const [convDealCurrency, setConvDealCurrency] = React.useState("INR");
  const [convSubmitting, setConvSubmitting] = React.useState(false);

  const canConvert = isSuperAdmin || hasPermission("leads.edit");
  const canCreateDeals = isSuperAdmin || hasPermission("deals.create");

  const openConvertModal = (lead: Lead) => {
    const leadLabel = getLeadDisplayName(lead);
    setConvertTargetLead(lead);
    setConvCompanyMode("CREATE");
    setConvCompanyId("");
    setConvCompanyLabel("");
    setConvCompanyName(lead.companyName || `${leadLabel} Company`);
    setConvCreateContact(true);
    setConvCreateDeal(false);
    setConvDealTitle(`${lead.companyName || leadLabel} Opportunity`);
    setConvDealAmount(
      lead.estimatedValue !== undefined && lead.estimatedValue !== null
        ? String(lead.estimatedValue)
        : "0"
    );
    setConvDealStage("QUALIFIED");
    setConvDealCurrency("INR");
  };

  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTargetLead) return;
    const id = convertTargetLead.id || convertTargetLead._id || "";
    setConvSubmitting(true);
    try {
      const result = await convertLead(id, {
        companyMode: convCompanyMode,
        ...(convCompanyMode === "LINK" && convCompanyId ? { existingCompanyId: convCompanyId } : {}),
        ...(convCompanyMode === "CREATE" && convCompanyName.trim()
          ? { companyName: convCompanyName.trim() }
          : {}),
        createContact: convCreateContact,
        createDeal: convCreateDeal && canCreateDeals,
        ...(convCreateDeal && canCreateDeals
          ? {
            dealTitle: convDealTitle.trim() || undefined,
            dealAmount: Number(convDealAmount) || 0,
            currency: convDealCurrency,
            stage: convDealStage,
          }
          : {}),
      });
      toast.success(
        result.deal
          ? `Converted into Contact, Company & Deal (${result.deal.title})`
          : "Lead converted cleanly"
      );
      setConvertTargetLead(null);
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
      await queryClient.invalidateQueries({ queryKey: ["deals"] });
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      await queryClient.invalidateQueries({ queryKey: ["companies"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to convert lead");
    } finally {
      setConvSubmitting(false);
    }
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: [
      ...crmKeys.leads(user?.id, crmScopeKey, statusFilter, priorityFilter, sourceFilter),
      page,
      limit,
      debouncedSearch,
      deletedOnly,
    ],
    queryFn: () =>
      getLeads({
        page,
        limit,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(priorityFilter !== "ALL" ? { priority: priorityFilter } : {}),
        ...(sourceFilter !== "ALL" ? { source: sourceFilter } : {}),
        ...(deletedOnly && canRestore ? { deletedOnly: true } : {}),
      }),
    enabled: canQueryLeads,
  });

  const { data: assignableOwners = [] } = useQuery({
    queryKey: crmKeys.leadOwners(user?.id, crmScopeKey),
    queryFn: getAssignableOwners,
    enabled: canQueryLeads,
  });

  const ownerMap = React.useMemo(() => {
    const map = new Map<string, { name: string; email: string }>();
    assignableOwners.forEach((o) => map.set(o.id, { name: o.name, email: o.email }));
    return map;
  }, [assignableOwners]);

  const closeFormModal = () => {
    setIsFormModalOpen(false);
    setEditingLead(null);
    setFormData(createEmptyLeadForm());
    setTagsText("");
  };

  const openCreateModal = () => {
    setEditingLead(null);
    setFormData(createEmptyLeadForm());
    setTagsText("");
    setIsFormModalOpen(true);
  };

  const openEditModal = (lead: Lead) => {
    setEditingLead(lead);
    setFormData(leadToFormInput(lead));
    setTagsText((lead.tags || []).join(", "));
    setIsFormModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const websiteUrl = formData.websiteUrl?.trim() || "";
      const linkedinUrl = formData.linkedinUrl?.trim() || "";
      if (websiteUrl && !isSafeHttpUrl(websiteUrl)) {
        throw new Error("Website URL must be a valid http:// or https:// URL.");
      }
      if (linkedinUrl && !isSafeHttpUrl(linkedinUrl)) {
        throw new Error("LinkedIn URL must be a valid http:// or https:// URL.");
      }
      const parsedTags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const payload: CreateLeadInput = {
        ...formData,
        tags: parsedTags,
      };
      if (editingLead) {
        const id = editingLead.id || editingLead._id || "";
        return updateLead(id, payload);
      }
      return createLead(payload);
    },
    onSuccess: () => {
      toast.success(editingLead ? "Lead updated successfully" : "Lead created successfully");
      closeFormModal();
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      toast.error(editingLead ? "Failed to update lead" : "Failed to create lead", {
        description: getErrorMessage(err),
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatus }) =>
      updateLeadStatus(id, status),
    onSuccess: () => {
      toast.success("Lead status updated");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      toast.error("Failed to update status", { description: getErrorMessage(err) });
    },
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, ownerId }: { id: string; ownerId: string }) =>
      assignLeadOwner(id, ownerId),
    onSuccess: () => {
      toast.success("Lead assigned successfully");
      setAssignTargetLead(null);
      setSelectedAssigneeId("");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      toast.error("Failed to assign lead", { description: getErrorMessage(err) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteLead,
    onSuccess: () => {
      toast.success("Lead deleted");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      toast.error("Failed to delete lead", { description: getErrorMessage(err) });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: restoreLead,
    onSuccess: () => {
      toast.success("Lead restored to active pipeline");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      toast.error("Failed to restore lead", { description: getErrorMessage(err) });
    },
  });

  const bulkAssignMutation = useMutation({
    mutationFn: ({ ids, ownerId }: { ids: string[]; ownerId: string }) =>
      bulkAssignLeads(ids, ownerId),
    onSuccess: (res) => {
      toast.success(`Assigned ${res.assignedCount} lead(s) successfully.`);
      setSelectedLeadIds([]);
      setBulkAssignModalOpen(false);
      setBulkAssigneeId("");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      toast.error("Bulk assignment failed", {
        description: getErrorMessage(err),
      });
    },
  });

  const importMutation = useMutation({
    mutationFn: (rows: CreateLeadInput[]) => importLeads(rows),
    onSuccess: (res) => {
      setImportResult(res);
      toast.success(
        `Imported ${res.successful} of ${res.total} lead(s)${res.failed > 0 ? ` (${res.failed} failed)` : ""}.`,
      );
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      toast.error("Lead import failed", { description: getErrorMessage(err) });
    },
  });

  const handleExport = async () => {
    try {
      const rows = await exportLeadsDataset({
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(priorityFilter !== "ALL" ? { priority: priorityFilter } : {}),
        ...(sourceFilter !== "ALL" ? { source: sourceFilter } : {}),
      });
      const blob = new Blob([JSON.stringify(rows, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `leads-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} scoped leads`);
    } catch (err: unknown) {
      toast.error("Export failed", { description: getErrorMessage(err) });
    }
  };

  const leadsList = React.useMemo(() => data?.data || [], [data]);

  const toggleLeadSelection = React.useCallback((id: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const allVisibleIds = React.useMemo(
    () => leadsList.map((l) => l.id || l._id || "").filter(Boolean),
    [leadsList],
  );
  const allVisibleSelected =
    allVisibleIds.length > 0 &&
    allVisibleIds.every((id) => selectedLeadIds.includes(id));

  const toggleSelectAllVisible = React.useCallback(() => {
    if (allVisibleSelected) {
      setSelectedLeadIds([]);
    } else {
      setSelectedLeadIds(allVisibleIds);
    }
  }, [allVisibleSelected, allVisibleIds]);

  const mutateLeadStatus = statusMutation.mutate;
  const mutateRestoreLead = restoreMutation.mutate;
  const isRestoringLead = restoreMutation.isPending;

  const columns = React.useMemo<ColumnDef<Lead>[]>(
    () => [
      ...(canBulkAssign && !deletedOnly
        ? [
          {
            id: "select",
            header: () => (
              <input
                type="checkbox"
                aria-label="Select all visible leads"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                className="h-3.5 w-3.5 rounded border-input"
              />
            ),
            cell: ({ row }: { row: { original: Lead } }) => {
              const rowId = row.original.id || row.original._id || "";
              return (
                <input
                  type="checkbox"
                  aria-label={`Select ${getLeadDisplayName(row.original)}`}
                  checked={Boolean(rowId && selectedLeadIds.includes(rowId))}
                  onChange={() => rowId && toggleLeadSelection(rowId)}
                  className="h-3.5 w-3.5 rounded border-input"
                />
              );
            },
          } as ColumnDef<Lead>,
        ]
        : []),
      {
        accessorKey: "name",
        header: "Lead Name",
        cell: ({ row }) => {
          const l = row.original;
          const leadId = l.id || l._id || "";
          const leadName = getLeadDisplayName(l);
          return (
            <div>
              <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                {leadId && !l.deletedAt ? (
                  <Link
                    href={`/crm/leads/${leadId}`}
                    className="hover:text-primary hover:underline"
                  >
                    {leadName}
                  </Link>
                ) : (
                  <span>{leadName}</span>
                )}
                {l.industry && (
                  <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                    {l.industry.replace(/_/g, " ")}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                <Building className="h-3 w-3 shrink-0" />
                <span>
                  {l.companyName || "No Company"}
                  {l.jobTitle ? ` • ${l.jobTitle}` : ""}
                </span>
              </div>
              {l.address?.city && (
                <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span>
                    {[l.address.city, l.address.state].filter(Boolean).join(", ")}
                  </span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "email",
        header: "Contact Info",
        cell: ({ row }) => {
          const l = row.original;
          const hasWebsite = Boolean(l.websiteUrl && isSafeHttpUrl(l.websiteUrl));
          const hasLinkedin = Boolean(l.linkedinUrl && isSafeHttpUrl(l.linkedinUrl));
          return (
            <div className="text-xs space-y-0.5">
              {l.email && (
                <div className="flex items-center gap-1.5 text-foreground">
                  <Mail className="h-3 w-3 text-muted-foreground shrink-0" />
                  <a href={`mailto:${l.email}`} className="hover:underline">
                    {l.email}
                  </a>
                </div>
              )}
              {l.phone && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Phone className="h-3 w-3 shrink-0" />
                  <span>{l.phone}</span>
                </div>
              )}
              {l.alternatePhone && (
                <div className="text-[11px] text-muted-foreground pl-4">
                  Alt: {l.alternatePhone}
                </div>
              )}
              {(hasWebsite || hasLinkedin) && (
                <div className="flex items-center gap-2 pt-0.5 text-[11px]">
                  {hasWebsite && l.websiteUrl && (
                    <a
                      href={l.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-primary hover:underline"
                    >
                      <ExternalLink className="h-2.5 w-2.5" /> Website
                    </a>
                  )}
                  {hasLinkedin && l.linkedinUrl && (
                    <a
                      href={l.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-primary hover:underline"
                    >
                      <ExternalLink className="h-2.5 w-2.5" /> LinkedIn
                    </a>
                  )}
                </div>
              )}
              {!l.email && !l.phone && !l.alternatePhone && !hasWebsite && !hasLinkedin && (
                <span className="text-muted-foreground">—</span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "source",
        header: "Classification",
        cell: ({ row }) => {
          const l = row.original;
          const prio = String(l.priority || "medium").toLowerCase();
          return (
            <div className="space-y-1">
              <div className="flex items-center gap-1 flex-wrap">
                <Badge variant="outline" className="text-[10px] font-normal uppercase">
                  {String(l.source || "other").replace(/_/g, " ")}
                </Badge>
                <Badge
                  variant={priorityColors[prio] || "info"}
                  className="text-[10px] capitalize"
                >
                  {prio}
                </Badge>
              </div>
              {l.estimatedValue !== undefined && l.estimatedValue !== null && (
                <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  ₹{Number(l.estimatedValue).toLocaleString("en-IN")}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "ownerId",
        header: "Owner & Follow-up",
        cell: ({ row }) => {
          const l = row.original;
          const ownerInfo = l.ownerId ? ownerMap.get(l.ownerId) : null;
          return (
            <div className="space-y-0.5 text-xs">
              <span className="flex items-center gap-1 font-medium text-foreground">
                <UserCheck className="h-3 w-3 text-muted-foreground shrink-0" />
                {ownerInfo
                  ? ownerInfo.name
                  : l.ownerId
                    ? l.ownerId.slice(-6)
                    : "Unassigned"}
              </span>
              {l.nextFollowUpDate && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3 shrink-0" />
                  {new Date(l.nextFollowUpDate).toLocaleDateString()}
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const l = row.original;
          const status = String(l.status || "new").toLowerCase();
          return (
            <Badge variant={statusColors[status] || "default"} className="capitalize">
              {status.replace(/_/g, " ")}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const l = row.original;
          const id = l.id || l._id || "";
          const statusVal = String(l.status || "new").toLowerCase();

          if (deletedOnly) {
            return (
              <div className="flex items-center gap-1">
                {canRestore && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs text-emerald-700"
                    disabled={isRestoringLead}
                    onClick={() => id && mutateRestoreLead(id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" /> Restore
                  </Button>
                )}
              </div>
            );
          }

          return (
            <div className="flex items-center gap-1">
              {id && (
                <Button
                  asChild
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5"
                  title="Open Lead 360 View"
                >
                  <Link href={`/crm/leads/${id}`}>
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
              {canEdit && (
                <select
                  value={statusVal}
                  onChange={(e) =>
                    mutateLeadStatus({ id, status: e.target.value as LeadStatus })
                  }
                  className="h-7 rounded border border-input bg-background px-2 text-xs focus:ring-1 focus:ring-primary"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="qualified">Qualified</option>
                  <option value="proposal">Proposal</option>
                  <option value="negotiation">Negotiation</option>
                  <option value="won">Won</option>
                  <option value="lost">Lost</option>
                  <option value="disqualified">Disqualified</option>
                </select>
              )}
              {canViewActivities && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5 text-blue-600"
                  title="Lead Activity Timeline"
                  onClick={() => setTimelineLead(l)}
                >
                  <ActivityIcon className="h-3.5 w-3.5" />
                </Button>
              )}
              {canEdit && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5"
                  title="Edit lead details"
                  onClick={() => openEditModal(l)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              )}
              {canAssign && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5 text-indigo-600"
                  title="Assign owner"
                  onClick={() => {
                    setAssignTargetLead(l);
                    setSelectedAssigneeId(l.ownerId || "");
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                </Button>
              )}
              {canTransfer && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5 text-violet-600"
                  title="Transfer ownership"
                  onClick={() => setTransferTargetLead(l)}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                </Button>
              )}
              {canConvert &&
                statusVal !== "won" &&
                statusVal !== "lost" &&
                statusVal !== "disqualified" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5 text-emerald-600"
                    title="Convert Lead"
                    onClick={() => openConvertModal(l)}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                  </Button>
                )}
              {canDelete && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5 text-rose-600"
                  title="Soft delete lead"
                  onClick={() => setConfirmDeleteLead(l)}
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
      mutateLeadStatus,
      isRestoringLead,
      mutateRestoreLead,
      canEdit,
      canAssign,
      canTransfer,
      canDelete,
      canConvert,
      canViewActivities,
      canBulkAssign,
      canRestore,
      deletedOnly,
      allVisibleSelected,
      toggleSelectAllVisible,
      selectedLeadIds,
      toggleLeadSelection,
      ownerMap,
    ]
  );

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Leads workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || !canViewLeads) {
    return (
      <Card className="p-6">
        <CardTitle className="text-base">Access Restricted</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          You require active CRM workspace access and <code>leads.view</code> permission to view leads.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Leads Management
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Capture, qualify, and convert prospects through your role-scoped sales funnel.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {canBulkAssign && !deletedOnly && selectedLeadIds.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setBulkAssigneeId("");
                setBulkAssignModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Users className="h-3.5 w-3.5" />
              Bulk Assign ({selectedLeadIds.length})
            </Button>
          )}
          {canImport && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setImportResult(null);
                setImportModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </Button>
          )}
          {canExport && (
            <Button variant="outline" size="sm" onClick={handleExport} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
          )}
          {canCreate && (
            <Button
              size="sm"
              onClick={openCreateModal}
              className="gap-1.5 font-medium shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Add New Lead
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3 bg-card p-3 rounded-lg border border-border">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search leads by name, email, company, or city..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="h-4 w-4 text-muted-foreground shrink-0" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-primary w-full sm:w-36"
          >
            <option value="ALL">All Statuses</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="qualified">Qualified</option>
            <option value="proposal">Proposal</option>
            <option value="negotiation">Negotiation</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="disqualified">Disqualified</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-primary w-full sm:w-32"
          >
            <option value="ALL">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <select
            aria-label="Filter by lead source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-primary w-full sm:w-36"
          >
            <option value="ALL">All Sources</option>
            {LEAD_SOURCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {canRestore && (
            <Button
              type="button"
              variant={deletedOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setDeletedOnly((prev) => !prev)}
              className="gap-1.5 shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {deletedOnly ? "Archived Leads" : "Show Trash"}
            </Button>
          )}
        </div>
      </div>

      {isError && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-3 text-xs">
          <span className="text-destructive font-medium">
            {error instanceof Error ? error.message : "Failed to load leads."}
          </span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </Card>
      )}

      <DataTable
        columns={columns}
        data={leadsList}
        isLoading={isLoading}
        emptyMessage={
          isError
            ? "Unable to display leads until the request succeeds."
            : "No leads found in your authorized scope."
        }
      />

      {/* Structured Enterprise Create / Edit Lead Modal */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={closeFormModal}
        title={
          editingLead
            ? `Edit Lead: ${getLeadDisplayName(editingLead)}`
            : "Create New Lead"
        }
        description="Basic information, contact details, classification, address, assignment & follow-up."
        className="max-w-3xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-5 pr-1"
        >
          {/* 1. Basic Lead Information */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Basic Lead Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="First Name"
                value={formData.firstName || ""}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                placeholder="e.g. Rahul"
              />
              <Input
                label="Last Name"
                value={formData.lastName || ""}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                placeholder="e.g. Sharma"
              />
            </div>

            <Input
              label="Company Name"
              value={formData.companyName || ""}
              onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
              placeholder="Enter company name"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Job Title"
                value={formData.jobTitle || ""}
                onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
                placeholder="e.g. Manager"
              />
              <Select
                label="Industry"
                value={formData.industry || ""}
                onChange={(e) =>
                  setFormData({ ...formData, industry: e.target.value as LeadIndustry | "" })
                }
              >
                <option value="">Select industry</option>
                {INDUSTRY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* 2. Contact Information */}
          <div className="space-y-3 pt-3 border-t border-border/60">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Contact Information
            </h3>
            <Input
              label="Email Address"
              type="email"
              value={formData.email || ""}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="rahul@company.com"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Phone Number"
                value={formData.phone || ""}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+91 98765 43210"
              />
              <Input
                label="Alternate Phone"
                value={formData.alternatePhone || ""}
                onChange={(e) => setFormData({ ...formData, alternatePhone: e.target.value })}
                placeholder="Optional"
              />
            </div>
          </div>

          {/* 3. Lead Source & Classification */}
          <div className="space-y-3 pt-3 border-t border-border/60">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Lead Source &amp; Classification
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Lead Source"
                value={formData.source || "website"}
                onChange={(e) =>
                  setFormData({ ...formData, source: e.target.value as LeadSource })
                }
              >
                {LEAD_SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>

              <Select
                label="Lead Status"
                value={formData.status || "new"}
                onChange={(e) =>
                  setFormData({ ...formData, status: e.target.value as LeadStatus })
                }
              >
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="proposal">Proposal</option>
                <option value="negotiation">Negotiation</option>
                <option value="won">Won</option>
                <option value="lost">Lost</option>
                <option value="disqualified">Disqualified</option>
              </Select>

              <Select
                label="Priority"
                value={formData.priority || "medium"}
                onChange={(e) =>
                  setFormData({ ...formData, priority: e.target.value as LeadPriority })
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>

              <Input
                label="Estimated Value (₹)"
                type="number"
                min={0}
                step="any"
                value={formData.estimatedValue === "" ? "" : String(formData.estimatedValue ?? "")}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    estimatedValue: e.target.value === "" ? "" : Number(e.target.value),
                  })
                }
                placeholder="₹ 50,000"
              />

              <Input
                label="Lead Score (0–100)"
                type="number"
                min={0}
                max={100}
                value={String(formData.score ?? 0)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    score: Math.min(100, Math.max(0, Number(e.target.value || 0))),
                  })
                }
              />

              <Input
                label="Tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="enterprise, hot-lead"
              />

              <Input
                label="Website URL"
                type="url"
                value={formData.websiteUrl || ""}
                onChange={(e) => setFormData({ ...formData, websiteUrl: e.target.value })}
                placeholder="https://example.com"
              />

              <Input
                label="LinkedIn URL"
                type="url"
                value={formData.linkedinUrl || ""}
                onChange={(e) => setFormData({ ...formData, linkedinUrl: e.target.value })}
                placeholder="https://www.linkedin.com/in/..."
              />
            </div>
          </div>

          {/* 4. Address Information */}
          <div className="space-y-3 pt-3 border-t border-border/60">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Address Information
            </h3>
            <Input
              label="Street Address"
              value={formData.address?.street || ""}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  address: { ...formData.address, street: e.target.value },
                })
              }
              placeholder="Enter address"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="City"
                value={formData.address?.city || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, city: e.target.value },
                  })
                }
                placeholder="City"
              />
              <Input
                label="State"
                value={formData.address?.state || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, state: e.target.value },
                  })
                }
                placeholder="State"
              />
              <Input
                label="Country"
                value={formData.address?.country || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, country: e.target.value },
                  })
                }
                placeholder="India"
              />
              <Input
                label="Postal Code"
                value={formData.address?.postalCode || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, postalCode: e.target.value },
                  })
                }
                placeholder="PIN code"
              />
            </div>
          </div>

          {/* 5. Assignment & Follow-up */}
          <div className="space-y-3 pt-3 border-t border-border/60">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Assignment &amp; Follow-up
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {canAssign ? (
                <Select
                  label="Assign To"
                  value={formData.ownerId || ""}
                  onChange={(e) => setFormData({ ...formData, ownerId: e.target.value })}
                >
                  <option value="">Select sales executive (Unassigned)</option>
                  {assignableOwners.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name} ({owner.email})
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  label="Assign To"
                  disabled
                  value="Auto-assigned to you (SELF scope)"
                />
              )}

              <Input
                label="Next Follow-up Date"
                type="date"
                value={formData.nextFollowUpDate || ""}
                onChange={(e) =>
                  setFormData({ ...formData, nextFollowUpDate: e.target.value })
                }
              />
            </div>

            <Textarea
              label="Lead Description / Notes"
              rows={3}
              value={formData.description || ""}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Write details about customer requirements..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border sticky bottom-0 bg-card">
            <Button type="button" variant="outline" size="sm" onClick={closeFormModal}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saveMutation.isPending}>
              {saveMutation.isPending
                ? editingLead
                  ? "Saving..."
                  : "Creating..."
                : editingLead
                  ? "Save Changes"
                  : "Create Lead"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Assign Owner Modal */}
      <Modal
        isOpen={Boolean(assignTargetLead)}
        onClose={() => setAssignTargetLead(null)}
        title={
          assignTargetLead
            ? `Assign Lead: ${getLeadDisplayName(assignTargetLead)}`
            : "Assign Lead"
        }
        description="Assign this lead to an active user inside your authorized team or department scope."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!assignTargetLead || !selectedAssigneeId) return;
            const id = assignTargetLead.id || assignTargetLead._id || "";
            assignMutation.mutate({ id, ownerId: selectedAssigneeId });
          }}
          className="space-y-4"
        >
          <Select
            label="Select Sales Owner"
            required
            value={selectedAssigneeId}
            onChange={(e) => setSelectedAssigneeId(e.target.value)}
          >
            <option value="">Select executive or manager...</option>
            {assignableOwners.map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.name} ({owner.email})
              </option>
            ))}
          </Select>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAssignTargetLead(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!selectedAssigneeId || assignMutation.isPending}
            >
              {assignMutation.isPending ? "Assigning..." : "Assign Lead"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Lead Ownership Modal (Reuses shared detail-page workflow & DTO) */}
      <AssignOwnerModal
        mode="transfer"
        isOpen={Boolean(transferTargetLead)}
        onClose={() => setTransferTargetLead(null)}
        entityLabel={
          transferTargetLead
            ? getLeadDisplayName(transferTargetLead)
            : "Lead"
        }
        currentOwnerId={transferTargetLead?.ownerId}
        owners={assignableOwners}
        onSubmit={async (newOwnerId, reason) => {
          if (!transferTargetLead) return;
          const id = transferTargetLead.id || transferTargetLead._id || "";
          await transferLeadOwner(id, newOwnerId, reason);
          await queryClient.invalidateQueries({ queryKey: ["leads"] });
        }}
      />

      {/* Optional Lead Conversion Modal */}
      <Modal
        isOpen={Boolean(convertTargetLead)}
        onClose={() => setConvertTargetLead(null)}
        title={
          convertTargetLead
            ? `Convert Lead: ${getLeadDisplayName(convertTargetLead)}`
            : "Convert Lead"
        }
        description="Convert prospect into Contact and Company. Creating an Opportunity / Deal is strictly optional."
      >
        <form onSubmit={handleConvertSubmit} className="space-y-4">
          <Select
            label="Company Action"
            value={convCompanyMode}
            onChange={(e) =>
              setConvCompanyMode(e.target.value as "CREATE" | "LINK" | "NONE")
            }
          >
            <option value="CREATE">Create or Reuse Matching Company</option>
            <option value="LINK">Link to Existing Company</option>
            <option value="NONE">Do Not Link Company</option>
          </Select>

          {convCompanyMode === "CREATE" && (
            <Input
              label="Company Name"
              value={convCompanyName}
              onChange={(e) => setConvCompanyName(e.target.value)}
            />
          )}

          {convCompanyMode === "LINK" && (
            <AsyncCrmLookupSelect
              queryKeyPrefix="leads-convert-companies"
              label="Existing Company"
              required
              enabled={Boolean(convertTargetLead) && canViewCompaniesForConvert}
              placeholder="Search existing company..."
              value={convCompanyId}
              selectedLabel={convCompanyLabel}
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getCompaniesPaginated({
                  page: p,
                  limit: l,
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: res.meta.hasNextPage,
                };
              }}
              getOptionValue={(c) => c.id || c._id || ""}
              getOptionLabel={(c) => c.name}
              getOptionSubLabel={(c) => c.domain || undefined}
              onChange={(nextId, item) => {
                setConvCompanyId(nextId);
                setConvCompanyLabel(item?.name || "");
              }}
            />
          )}

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={convCreateContact}
              onChange={(e) => setConvCreateContact(e.target.checked)}
            />
            Create or Reuse Contact from Lead details
          </label>

          <div className="pt-2 border-t border-border/60 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer text-primary">
              <input
                type="checkbox"
                checked={convCreateDeal}
                disabled={!canCreateDeals}
                onChange={(e) => setConvCreateDeal(e.target.checked)}
              />
              Optionally Create a New Deal / Opportunity now
              {!canCreateDeals && (
                <span className="text-[10px] text-muted-foreground font-normal">
                  (requires deals.create)
                </span>
              )}
            </label>

            {convCreateDeal && canCreateDeals && (
              <div className="space-y-3 pl-4 border-l-2 border-primary/40">
                <Input
                  label="Deal Title"
                  required
                  value={convDealTitle}
                  onChange={(e) => setConvDealTitle(e.target.value)}
                />
                <div className="grid grid-cols-3 gap-3">
                  <Input
                    label="Deal Amount"
                    type="number"
                    min={0}
                    value={convDealAmount}
                    onChange={(e) => setConvDealAmount(e.target.value)}
                  />
                  <Select
                    label="Currency"
                    value={convDealCurrency}
                    onChange={(e) => setConvDealCurrency(e.target.value)}
                  >
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="AED">AED</option>
                  </Select>
                  <Select
                    label="Initial Open Stage"
                    value={convDealStage}
                    onChange={(e) => setConvDealStage(e.target.value)}
                  >
                    <option value="NEW">New Opportunity</option>
                    <option value="QUALIFIED">Qualified</option>
                    <option value="DEMO_MEETING">Demo / Meeting</option>
                    <option value="PROPOSAL_SENT">Proposal Sent</option>
                    <option value="NEGOTIATION">In Negotiation</option>
                  </Select>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConvertTargetLead(null)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={convSubmitting}>
              {convSubmitting ? "Converting..." : "Convert Lead"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Lead Activity Timeline Modal */}
      <Modal
        isOpen={Boolean(timelineLead)}
        onClose={() => setTimelineLead(null)}
        title={
          timelineLead
            ? `Activity Timeline — ${getLeadDisplayName(timelineLead)}`
            : "Lead Activity Timeline"
        }
        description="Chronological Calls, Meetings, Emails, Notes, and Follow-ups for this lead."
        className="max-w-xl max-h-[85vh] overflow-y-auto"
      >
        <div className="space-y-3 text-xs">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">
              {(leadTimelineData?.data || []).length} activity record(s)
            </span>
            {canCreateActivities && (
              <Button size="sm" onClick={() => setLeadLogOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Log Activity
              </Button>
            )}
          </div>
          {(leadTimelineData?.data || []).length === 0 ? (
            <p className="text-muted-foreground py-4 text-center">
              No activities logged for this lead yet.
            </p>
          ) : (
            <div className="space-y-2">
              {leadTimelineData!.data.map((act) => (
                <div key={act.id} className="rounded-lg border border-border p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{act.subject}</span>
                    <Badge variant="outline">{act.type}</Badge>
                  </div>
                  {act.description && (
                    <p className="text-muted-foreground whitespace-pre-wrap">{act.description}</p>
                  )}
                  <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                    <span>{new Date(act.activityDate).toLocaleString()}</span>
                    {act.outcome && <Badge variant="info">{act.outcome}</Badge>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <LogEnterpriseActivityModal
        isOpen={leadLogOpen}
        onClose={() => setLeadLogOpen(false)}
        defaultEntityType="Lead"
        defaultEntityId={timelineLeadId}
        onSaved={async () => {
          await refetchLeadTimeline();
          await refetch();
        }}
      />

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteLead)}
        onClose={() => setConfirmDeleteLead(null)}
        onConfirm={async () => {
          if (!confirmDeleteLead) return;
          const targetId = confirmDeleteLead.id || confirmDeleteLead._id || "";
          if (!targetId) return;
          await deleteMutation.mutateAsync(targetId);
          setConfirmDeleteLead(null);
        }}
        isPending={deleteMutation.isPending}
        title="Delete Lead Record"
        description={
          confirmDeleteLead
            ? `Soft-delete lead "${getLeadDisplayName(confirmDeleteLead)}"?`
            : ""
        }
        confirmLabel="Delete Lead"
      />

      {/* Bulk Assign Leads Modal */}
      <Modal
        isOpen={bulkAssignModalOpen}
        onClose={() => setBulkAssignModalOpen(false)}
        title={`Bulk Assign ${selectedLeadIds.length} Lead(s)`}
        description="Reassign selected leads to an active sales representative inside your authorized reporting scope."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!bulkAssigneeId || selectedLeadIds.length === 0) return;
            bulkAssignMutation.mutate({
              ids: selectedLeadIds,
              ownerId: bulkAssigneeId,
            });
          }}
          className="space-y-4"
        >
          <Select
            label="Target Sales Owner"
            required
            value={bulkAssigneeId}
            onChange={(e) => setBulkAssigneeId(e.target.value)}
          >
            <option value="">Select executive or manager...</option>
            {assignableOwners.map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.name} ({owner.email})
              </option>
            ))}
          </Select>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBulkAssignModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!bulkAssigneeId || bulkAssignMutation.isPending}
            >
              {bulkAssignMutation.isPending
                ? "Assigning..."
                : `Assign ${selectedLeadIds.length} Lead(s)`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Import Leads CSV / JSON Modal */}
      <Modal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import Leads (CSV or JSON)"
        description="Upload a CSV file or paste CSV/JSON lead records. Columns: firstName, lastName, email, phone, companyName, source (e.g. website, linkedin, naukri), websiteUrl, linkedinUrl, priority."
        className="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const rows = parseLeadImportText(importText);
              if (rows.length === 0) {
                toast.error("Provide at least one lead record to import.");
                return;
              }
              importMutation.mutate(rows);
            } catch (err) {
              toast.error("Invalid import payload", {
                description:
                  err instanceof Error ? err.message : "Could not parse rows",
              });
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">
              Upload CSV / JSON File (Optional)
            </label>
            <input
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const content = await file.text();
                setImportText(content);
                setImportResult(null);
              }}
              className="text-xs file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-xs"
            />
          </div>

          <Textarea
            label="CSV or JSON Lead Rows"
            rows={7}
            placeholder={
              "firstName,lastName,email,phone,companyName,source,priority\nRahul,Verma,rahul@acme.in,+919876543210,Acme India,website,high"
            }
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            className="font-mono text-xs"
          />

          {importResult && (
            <div className="rounded-md border p-3 text-xs space-y-1.5 bg-muted/20">
              <div className="font-medium">
                Processed {importResult.total} row(s):{" "}
                <span className="text-emerald-600">
                  {importResult.successful} imported
                </span>
                ,{" "}
                <span className="text-rose-600">
                  {importResult.failed} failed
                </span>
                .
              </div>
              {importResult.errors.length > 0 && (
                <ul className="list-disc pl-4 max-h-28 overflow-y-auto text-rose-600 space-y-0.5">
                  {importResult.errors.map((err, i) => (
                    <li key={i}>
                      Row {err.row}
                      {err.email ? ` (${err.email})` : ""}: {err.error}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setImportModalOpen(false)}
            >
              Close
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!importText.trim() || importMutation.isPending}
            >
              {importMutation.isPending ? "Importing..." : "Run Import"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function LeadsPage() {
  return (
    <React.Suspense fallback={null}>
      <LeadsPageContent />
    </React.Suspense>
  );
}
