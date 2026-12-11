"use client";

import * as React from "react";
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
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { crmKeys } from "@/features/crm/crmQueryKeys";
import { LogEnterpriseActivityModal } from "@/features/crm/activities/components/LogEnterpriseActivityModal";
import { getUnifiedEntityTimeline } from "@/features/crm/activities/activitiesService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/tables/DataTable";
import {
  getLeads,
  getAssignableOwners,
  createLead,
  updateLead,
  updateLeadStatus,
  assignLeadOwner,
  deleteLead,
  exportLeadsDataset,
  convertLead,
} from "@/features/crm/leads/leadsService";
import { getCompanies } from "@/features/crm/companies/companiesService";
import type { Company } from "@/features/crm/companies/types";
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

export default function LeadsPage() {
  const queryClient = useQueryClient();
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
  const canCreate = hasPermission("leads.create");
  const canEdit = hasPermission("leads.edit");
  const canAssign = hasPermission("leads.assign");
  const canDelete = hasPermission("leads.delete");
  const canExport = hasPermission("leads.export");

  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("ALL");

  const [isFormModalOpen, setIsFormModalOpen] = React.useState(false);
  const [editingLead, setEditingLead] = React.useState<Lead | null>(null);
  const [formData, setFormData] = React.useState<CreateLeadInput>(() => createEmptyLeadForm());
  const [tagsText, setTagsText] = React.useState("");

  const [assignTargetLead, setAssignTargetLead] = React.useState<Lead | null>(null);
  const [selectedAssigneeId, setSelectedAssigneeId] = React.useState("");
  const [convertTargetLead, setConvertTargetLead] = React.useState<Lead | null>(null);
  const [convCompanyMode, setConvCompanyMode] = React.useState<"CREATE" | "LINK" | "NONE">("CREATE");
  const [convCompanyId, setConvCompanyId] = React.useState("");
  const [convCompanyName, setConvCompanyName] = React.useState("");
  const [convCreateContact, setConvCreateContact] = React.useState(true);
  const [convCreateDeal, setConvCreateDeal] = React.useState(false);
  const [convDealTitle, setConvDealTitle] = React.useState("");
  const [convDealAmount, setConvDealAmount] = React.useState("");
  const [timelineLead, setTimelineLead] = React.useState<Lead | null>(null);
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
  const [convSubmitting, setConvSubmitting] = React.useState(false);

  const canConvert = hasPermission("leads.edit");
  const canViewCompaniesForConvert = hasPermission("companies.view");

  const { data: convertCompanies = [] } = useQuery<Company[]>({
    queryKey: crmKeys.leadsConvertCompanies(user?.id, crmScopeKey),
    queryFn: () => getCompanies({ limit: 100 }).catch(() => []),
    enabled: canQueryLeads && Boolean(convertTargetLead) && canViewCompaniesForConvert,
  });

  const openConvertModal = (lead: Lead) => {
    setConvertTargetLead(lead);
    setConvCompanyMode("CREATE");
    setConvCompanyId("");
    setConvCompanyName(lead.companyName || `${lead.firstName} ${lead.lastName} Company`);
    setConvCreateContact(true);
    setConvCreateDeal(false);
    setConvDealTitle(`${lead.companyName || lead.firstName} Opportunity`);
    setConvDealAmount(
      lead.estimatedValue !== undefined && lead.estimatedValue !== null
        ? String(lead.estimatedValue)
        : "0"
    );
    setConvDealStage("QUALIFIED");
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
        createDeal: convCreateDeal,
        ...(convCreateDeal
          ? {
              dealTitle: convDealTitle.trim() || undefined,
              dealAmount: Number(convDealAmount) || 0,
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to convert lead");
    } finally {
      setConvSubmitting(false);
    }
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: crmKeys.leads(user?.id, crmScopeKey, statusFilter, priorityFilter),
    queryFn: () =>
      getLeads({
        limit: 100,
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(priorityFilter !== "ALL" ? { priority: priorityFilter } : {}),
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

  const handleExport = async () => {
    try {
      const rows = await exportLeadsDataset({
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(priorityFilter !== "ALL" ? { priority: priorityFilter } : {}),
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

  const leadsList = React.useMemo(() => {
    const list = data?.data || [];
    if (!searchTerm) return list;
    const term = searchTerm.toLowerCase();
    return list.filter(
      (l) =>
        l.firstName?.toLowerCase().includes(term) ||
        l.lastName?.toLowerCase().includes(term) ||
        l.email?.toLowerCase().includes(term) ||
        l.companyName?.toLowerCase().includes(term) ||
        l.address?.city?.toLowerCase().includes(term)
    );
  }, [data, searchTerm]);

  const columns = React.useMemo<ColumnDef<Lead>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Lead Name",
        cell: ({ row }) => {
          const l = row.original;
          return (
            <div>
              <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                <span>
                  {l.firstName} {l.lastName}
                </span>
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
          return (
            <div className="text-xs space-y-0.5">
              <div className="flex items-center gap-1.5 text-foreground">
                <Mail className="h-3 w-3 text-muted-foreground shrink-0" />
                <a href={`mailto:${l.email}`} className="hover:underline">
                  {l.email}
                </a>
              </div>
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
          return (
            <div className="flex items-center gap-1">
              {canEdit && (
                <select
                  value={statusVal}
                  onChange={(e) =>
                    statusMutation.mutate({ id, status: e.target.value as LeadStatus })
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
                  onClick={() => {
                    if (confirm(`Delete lead ${l.firstName} ${l.lastName}?`)) {
                      deleteMutation.mutate(id);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [statusMutation, deleteMutation, canEdit, canAssign, canDelete, canConvert, canViewActivities, ownerMap]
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
        title={editingLead ? `Edit Lead: ${editingLead.firstName} ${editingLead.lastName}` : "Create New Lead"}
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
                required
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                placeholder="e.g. Rahul"
              />
              <Input
                label="Last Name"
                required
                value={formData.lastName}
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
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="rahul@company.com"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Phone Number"
                required
                value={formData.phone}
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
                required
                value={formData.source}
                onChange={(e) =>
                  setFormData({ ...formData, source: e.target.value as LeadSource })
                }
              >
                <option value="website">Website</option>
                <option value="referral">Referral</option>
                <option value="linkedin">LinkedIn</option>
                <option value="cold_call">Cold Call</option>
                <option value="advertisement">Advertisement</option>
                <option value="email_campaign">Email Campaign</option>
                <option value="event">Event</option>
                <option value="other">Other</option>
              </Select>

              <Select
                label="Lead Status"
                required
                value={formData.status}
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
            ? `Assign Lead: ${assignTargetLead.firstName} ${assignTargetLead.lastName}`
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

      {/* Optional Lead Conversion Modal */}
      <Modal
        isOpen={Boolean(convertTargetLead)}
        onClose={() => setConvertTargetLead(null)}
        title={
          convertTargetLead
            ? `Convert Lead: ${convertTargetLead.firstName} ${convertTargetLead.lastName}`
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
            <Select
              label="Existing Company"
              required
              value={convCompanyId}
              onChange={(e) => setConvCompanyId(e.target.value)}
            >
              <option value="">Select company...</option>
              {convertCompanies.map((c) => (
                <option key={c.id || c._id} value={c.id || c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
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
                onChange={(e) => setConvCreateDeal(e.target.checked)}
              />
              Optionally Create a New Deal / Opportunity now
            </label>

            {convCreateDeal && (
              <div className="space-y-3 pl-4 border-l-2 border-primary/40">
                <Input
                  label="Deal Title"
                  required
                  value={convDealTitle}
                  onChange={(e) => setConvDealTitle(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Deal Amount"
                    type="number"
                    min={0}
                    value={convDealAmount}
                    onChange={(e) => setConvDealAmount(e.target.value)}
                  />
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
            ? `Activity Timeline — ${timelineLead.firstName} ${timelineLead.lastName}`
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
    </div>
  );
}
