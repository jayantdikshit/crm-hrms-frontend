"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  CheckSquare,
  Edit2,
  FileSpreadsheet,
  FileUp,
  History,
  Layers,
  Mail,
  Package,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  StickyNote,
  Target,
  Trash2,
  TrendingUp,
  User,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";
import { useWorkspace } from "@/hooks/useWorkspace";
import { canApproveDealRecord } from "@/lib/permissions/permissions";
import { isCrmWorkspaceActive } from "@/lib/workspace/workspaceState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import {
  addDealNote,
  assignDealOwner,
  deleteDeal,
  deleteDealActivity,
  deleteDealDocument,
  deleteDealNote,
  getDealActivities,
  getDealAssignableOwners,
  getDealAuditHistory,
  getDealById,
  getDealDocumentDownloadUrl,
  getDealRelatedSummary,
  logDealActivity,
  updateDealStage,
  uploadDealDocument,
} from "@/features/crm/deals/dealsService";
import {
  DEAL_STAGES_META,
  type Deal,
  type DealRelatedSummary,
  type DealStage,
} from "@/features/crm/deals/types";
import { DealFormModal } from "@/features/crm/deals/DealFormModal";
import {
  ApproveDealModal,
  CloseDealModal,
  ReopenDealModal,
} from "@/features/crm/deals/DealActionModals";
import {
  AddNoteModal,
  AssignOwnerModal,
  LogActivityModal,
  UploadDocumentModal,
} from "@/features/crm/components/CrmActionModals";
import {
  ActivitiesTimelinePanel,
  AuditHistoryPanel,
  DocumentsPanel,
  NotesPanel,
} from "@/features/crm/components/EntityTimelinePanels";
import { CrmStatusBadge } from "@/features/crm/components/CrmStatusBadges";
import {
  formatCurrencyAmount,
  formatEnumLabel,
} from "@/features/crm/utils/formatters";
import { getCompanies } from "@/features/crm/companies/companiesService";
import { getContacts } from "@/features/crm/contacts/contactsService";
import { getActiveCatalogProducts } from "@/features/crm/products/productsService";
import { createTask, updateTaskStatus } from "@/features/crm/tasks/tasksService";
import { updateQuotationStatus } from "@/features/crm/quotations/quotationsService";
import type {
  AssignableOwner,
  AuditHistoryEntry,
  Company,
  CrmActivity,
} from "@/features/crm/companies/types";
import type { Contact } from "@/features/crm/contacts/types";
import type { Product } from "@/features/crm/products/types";
import type { TaskPriority } from "@/features/crm/tasks/types";

type DealTabKey =
  | "overview"
  | "company"
  | "contacts"
  | "products"
  | "pipeline"
  | "activities"
  | "tasks"
  | "notes"
  | "quotations"
  | "documents"
  | "ownership"
  | "forecast"
  | "audit";

const TABS: Array<{ key: DealTabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "overview", label: "Overview", icon: Layers },
  { key: "company", label: "Company", icon: Building2 },
  { key: "contacts", label: "Contacts", icon: User },
  { key: "products", label: "Products & Services", icon: Package },
  { key: "pipeline", label: "Pipeline History", icon: History },
  { key: "activities", label: "Activities", icon: Activity },
  { key: "tasks", label: "Tasks", icon: CheckSquare },
  { key: "notes", label: "Notes", icon: StickyNote },
  { key: "quotations", label: "Quotations", icon: FileSpreadsheet },
  { key: "documents", label: "Documents", icon: FileUp },
  { key: "ownership", label: "Team / Ownership", icon: Users },
  { key: "forecast", label: "Forecast", icon: TrendingUp },
  { key: "audit", label: "Audit History", icon: ShieldCheck },
];

export default function DealDetail360Page() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const dealId = params?.id || "";

  const {
    user,
    isAdmin,
    isSuperAdmin,
    deals: dealPerms,
    companies: coPerms,
    contacts: ctPerms,
    products: productPerms,
    tasks: taskPerms,
    quotations: quotePerms,
    canViewAuditHistory,
  } = usePermissions();
  const { effectiveWorkspace, canAccessCrmWorkspace, isResolvingWorkspace } =
    useWorkspace();
  const crmWorkspaceActive = isCrmWorkspaceActive({
    isSuperAdmin,
    canAccessCrmWorkspace,
    effectiveWorkspace,
  });

  const [activeTab, setActiveTab] = useState<DealTabKey>("overview");
  const [deal, setDeal] = useState<Deal | null>(null);
  const [related, setRelated] = useState<DealRelatedSummary | null>(null);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditHistoryEntry[]>([]);
  const [owners, setOwners] = useState<AssignableOwner[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [productsCatalog, setProductsCatalog] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requestSeqRef = React.useRef(0);

  // Action Modals State
  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [closeModal, setCloseModal] = useState<"CLOSED_WON" | "CLOSED_LOST" | null>(null);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Quick Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("MEDIUM");
  const [taskDueDate, setTaskDueDate] = useState(
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [taskAssigneeId, setTaskAssigneeId] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);

  const loadAll = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    if (!dealId || !user?.id || !crmWorkspaceActive || !dealPerms.canView) {
      setDeal(null);
      setRelated(null);
      setActivities([]);
      setAuditLogs([]);
      setOwners([]);
      setCompanies([]);
      setContacts([]);
      setProductsCatalog([]);
      setErrorMsg(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [dealRes, relatedRes, activitiesRes, auditRes, ownersRes, compsRes, contsRes, prodsRes] =
        await Promise.allSettled([
          getDealById(dealId),
          getDealRelatedSummary(dealId),
          getDealActivities(dealId),
          canViewAuditHistory ? getDealAuditHistory(dealId) : Promise.resolve([]),
          getDealAssignableOwners(),
          coPerms.canView ? getCompanies({ limit: 100 }) : Promise.resolve([]),
          ctPerms.canView ? getContacts({ limit: 100 }) : Promise.resolve([]),
          productPerms.canView || isSuperAdmin
            ? getActiveCatalogProducts({ limit: 100 }).catch(() => [])
            : Promise.resolve([]),
        ]);
      if (requestSeqRef.current !== reqId) return;

      if (dealRes.status === "rejected") {
        throw dealRes.reason;
      }
      setDeal(dealRes.value);
      setRelated(relatedRes.status === "fulfilled" ? relatedRes.value : null);
      setActivities(activitiesRes.status === "fulfilled" ? activitiesRes.value : []);
      setAuditLogs(auditRes.status === "fulfilled" ? auditRes.value : []);
      setOwners(ownersRes.status === "fulfilled" ? ownersRes.value : []);
      setCompanies(compsRes.status === "fulfilled" ? compsRes.value : []);
      setContacts(contsRes.status === "fulfilled" ? contsRes.value : []);
      setProductsCatalog(prodsRes.status === "fulfilled" ? prodsRes.value : []);
      setTaskAssigneeId(dealRes.value.ownerId || user?.id || "");
    } catch (err) {
      if (requestSeqRef.current !== reqId) return;
      setErrorMsg(err instanceof Error ? err.message : "Failed to load Deal 360 workspace");
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [
    dealId,
    crmWorkspaceActive,
    dealPerms.canView,
    canViewAuditHistory,
    coPerms.canView,
    ctPerms.canView,
    productPerms.canView,
    isSuperAdmin,
    user?.id,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStageClick = async (targetStage: DealStage) => {
    if (!deal || deal.stage === targetStage || !dealPerms.canEdit) return;
    if (targetStage === "CLOSED_WON" || targetStage === "CLOSED_LOST") {
      setCloseModal(targetStage);
      return;
    }
    if (deal.status === "WON" || deal.status === "LOST") {
      setReopenOpen(true);
      return;
    }
    try {
      await updateDealStage(deal.id, targetStage);
      toast.success(`Stage moved to ${formatEnumLabel(targetStage)}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change stage");
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!deal) return;
    try {
      await deleteDealNote(deal.id, noteId);
      toast.success("Note removed");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove note");
    }
  };

  const handleDeleteActivity = async (activityId: string) => {
    if (!deal) return;
    try {
      await deleteDealActivity(deal.id, activityId);
      toast.success("Activity deleted");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete activity");
    }
  };

  const handleDownloadDoc = async (docId: string) => {
    if (!deal) return;
    try {
      const url = await getDealDocumentDownloadUrl(deal.id, docId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate download link");
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!deal) return;
    try {
      await deleteDealDocument(deal.id, docId);
      toast.success("Document removed");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove document");
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deal || !taskTitle.trim()) return;
    setCreatingTask(true);
    try {
      await createTask({
        title: taskTitle.trim(),
        priority: taskPriority,
        dueDate: new Date(taskDueDate).toISOString(),
        assignedTo: taskAssigneeId || deal.ownerId || user?.id || "",
        relatedToType: "Deal",
        relatedToId: deal.id,
      });
      toast.success("Follow-up task created");
      setTaskModalOpen(false);
      setTaskTitle("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setCreatingTask(false);
    }
  };

  const handleAcceptQuotation = async (quoteId: string) => {
    try {
      await updateQuotationStatus(quoteId, "ACCEPTED");
      toast.success("Quotation accepted — linked deal closed as Closed Won!");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to accept quotation");
    }
  };

  const handleDeleteDeal = async () => {
    if (!deal) return;
    setDeleting(true);
    try {
      await deleteDeal(deal.id);
      toast.success("Deal soft-deleted");
      router.push("/crm/deals");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete deal");
    } finally {
      setDeleting(false);
    }
  };

  if (!crmWorkspaceActive && (isResolvingWorkspace || canAccessCrmWorkspace)) {
    return (
      <Card className="p-6 text-xs text-muted-foreground">
        Preparing CRM Deal workspace…
      </Card>
    );
  }

  if (!crmWorkspaceActive || !dealPerms.canView) {
    return (
      <Card className="p-6">
        <h2 className="text-base font-bold">Access Denied</h2>
        <p className="text-xs text-muted-foreground mt-1">
          You lack permission (`deals.view`) to view Deal records.
        </p>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Card className="p-6 animate-pulse">
          <div className="h-6 w-64 bg-muted rounded mb-2" />
          <div className="h-4 w-96 bg-muted rounded" />
        </Card>
      </div>
    );
  }

  if (errorMsg || !deal) {
    return (
      <Card className="p-6 space-y-3">
        <h2 className="text-base font-bold text-rose-600">Unable to Open Deal</h2>
        <p className="text-xs text-muted-foreground">
          {errorMsg || "Deal not found or outside your authorized scope."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/crm/deals">
            <Button size="sm" variant="outline">
              <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Back to Deals
            </Button>
          </Link>
          <Button size="sm" onClick={() => void loadAll()}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const currentOwnerDisplay =
    owners.find((o) => (o.userId || o.id) === deal.ownerId)?.name ||
    deal.owner?.email ||
    deal.ownerId ||
    "Unassigned";

  return (
    <div className="space-y-5 pb-12">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/crm/deals"
            className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Deals Pipeline
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{deal.title}</h1>
            <CrmStatusBadge status={deal.status} />
            <Badge variant="outline">{formatEnumLabel(deal.stage)}</Badge>
            <Badge
              variant={
                deal.approvalStatus === "APPROVED"
                  ? "success"
                  : deal.approvalStatus === "PENDING_APPROVAL"
                  ? "warning"
                  : deal.approvalStatus === "REJECTED"
                  ? "destructive"
                  : "secondary"
              }
            >
              {formatEnumLabel(deal.approvalStatus)}
            </Badge>
            {deal.strategicAccount && <Badge variant="purple">Strategic Account</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">
            Amount:{" "}
            <strong className="text-foreground">
              {formatCurrencyAmount(deal.amount, deal.currency)}
            </strong>{" "}
            • Probability: <strong>{deal.probability}%</strong> • Weighted:{" "}
            <strong className="text-primary">
              {formatCurrencyAmount(deal.weightedAmount, deal.currency)}
            </strong>{" "}
            • Owner: <strong className="text-foreground">{currentOwnerDisplay}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dealPerms.canEdit && deal.status === "OPEN" && (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                <Edit2 className="h-3.5 w-3.5 mr-1" /> Edit
              </Button>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => setCloseModal("CLOSED_WON")}
              >
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Won
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setCloseModal("CLOSED_LOST")}
              >
                <XCircle className="h-3.5 w-3.5 mr-1" /> Mark Lost
              </Button>
            </>
          )}
          {dealPerms.canEdit && (deal.status === "WON" || deal.status === "LOST") && (
            <Button size="sm" variant="outline" onClick={() => setReopenOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reopen Deal
            </Button>
          )}
          {dealPerms.canAssign && (
            <Button size="sm" variant="outline" onClick={() => setAssignOpen(true)}>
              <UserPlus className="h-3.5 w-3.5 mr-1" /> Assign
            </Button>
          )}
          {canApproveDealRecord({
            canApprove: dealPerms.canApprove,
            isSuperAdmin,
            userId: user?.id,
            dealOwnerId: deal.ownerId,
            dealAmount: deal.amount,
            approvalStatus: deal.approvalStatus,
            roleKeys: (user?.roles ?? [])
              .map((role) => role?.key?.toLowerCase?.() ?? "")
              .filter(Boolean),
          }) && (
            <Button size="sm" variant="outline" onClick={() => setApproveOpen(true)}>
              <ShieldCheck className="h-3.5 w-3.5 mr-1" /> Approve / Review
            </Button>
          )}
          {dealPerms.canDelete && (
            <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Stage Stepper Bar */}
      <Card className="p-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {DEAL_STAGES_META.map((s) => {
            const isCurrent = deal.stage === s.key;
            return (
              <button
                key={s.key}
                type="button"
                disabled={!dealPerms.canEdit}
                onClick={() => void handleStageClick(s.key)}
                className={`text-left px-2.5 py-2 rounded-lg border text-xs transition-all ${
                  isCurrent
                    ? "border-primary bg-primary text-primary-foreground font-bold shadow-xs"
                    : "border-border hover:border-primary/40 bg-card text-foreground"
                }`}
              >
                <div className="truncate">{s.label}</div>
                <div className={`text-[10px] ${isCurrent ? "opacity-90" : "text-muted-foreground"}`}>
                  {s.defaultProbability}%
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Deterministic Risk Banner */}
      {deal.status === "OPEN" && deal.riskReasons.length > 0 && (
        <Card className="p-3.5 border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-800 dark:text-amber-300">
                {deal.riskLevel} Pipeline Risk Detected:
              </span>{" "}
              <span className="text-muted-foreground">
                Age {deal.dealAgeDays}d • Current Stage {deal.daysInCurrentStage}d
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {deal.riskReasons.map((r) => (
              <Badge key={r} variant="warning" className="text-[10px]">
                {r}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {/* 13-Tab Navigation Bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {TABS.map((t) => {
          if (t.key === "audit" && !canViewAuditHistory) return null;
          const Icon = t.icon;
          const isActive = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-bold">Deal Commercial Summary</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-muted-foreground">Pipeline &amp; Stage</div>
                <div className="font-semibold mt-0.5">
                  {deal.pipeline} • {formatEnumLabel(deal.stage)}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Forecast Category</div>
                <div className="font-semibold mt-0.5">
                  {formatEnumLabel(deal.forecastCategory)}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Expected Close Date</div>
                <div className="font-semibold mt-0.5">
                  {deal.expectedCloseDate
                    ? String(deal.expectedCloseDate).slice(0, 10)
                    : "Not set"}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Actual Close Date</div>
                <div className="font-semibold mt-0.5">
                  {deal.actualCloseDate
                    ? String(deal.actualCloseDate).slice(0, 10)
                    : "Open"}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Priority &amp; Source</div>
                <div className="font-semibold mt-0.5">
                  {formatEnumLabel(deal.priority)} • {formatEnumLabel(deal.source || "OTHER")}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Next Step</div>
                <div className="font-semibold mt-0.5">
                  {deal.nextStep || "No concrete next step defined"}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-muted-foreground">Description</div>
                <p className="mt-1 whitespace-pre-wrap text-foreground">
                  {deal.description || "No description provided."}
                </p>
              </div>
              {deal.lostReason && (
                <div className="sm:col-span-2 p-3 rounded-lg border border-rose-300 bg-rose-50/40 dark:bg-rose-950/20">
                  <div className="font-bold text-rose-700 dark:text-rose-300">
                    Loss Reason ({formatEnumLabel(deal.lossReasonCategory)})
                  </div>
                  <p className="mt-1">{deal.lostReason}</p>
                  {(deal.competitor || deal.lostCompetitor) && (
                    <div className="mt-1 text-muted-foreground">
                      Competitor: {deal.competitor || deal.lostCompetitor}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-bold">Quick Snapshot</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Products Attached</span>
                <span className="font-bold">{deal.products.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Quotations Linked</span>
                <span className="font-bold">{related?.quotations.length ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Open Tasks</span>
                <span className="font-bold">{related?.tasks.length ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Activities Logged</span>
                <span className="font-bold">{activities.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Documents</span>
                <span className="font-bold">{deal.documentsCount}</span>
              </div>
              {deal.leadId && (
                <div className="pt-2 border-t border-border/50">
                  <span className="text-muted-foreground">Origin Lead: </span>
                  <span className="font-semibold">
                    {related?.lead
                      ? [related.lead.firstName, related.lead.lastName]
                          .filter(Boolean)
                          .join(" ") ||
                        related.lead.email ||
                        related.lead.phone ||
                        "Untitled Lead"
                      : deal.leadId}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: COMPANY */}
      {activeTab === "company" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-bold">Linked Company Account</CardTitle>
          </CardHeader>
          <CardContent className="pt-4 text-xs">
            {related?.company ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <Link
                    href={`/crm/companies/${related.company.id}`}
                    className="text-base font-bold text-primary hover:underline"
                  >
                    {related.company.name}
                  </Link>
                  <p className="text-muted-foreground">
                    Industry: {formatEnumLabel(related.company.industry)} • Domain:{" "}
                    {related.company.domain || "—"}
                  </p>
                  <p className="text-muted-foreground">
                    {related.company.email || "No email"} • {related.company.phone || "No phone"}
                  </p>
                </div>
                <Link href={`/crm/companies/${related.company.id}`}>
                  <Button size="sm" variant="outline">
                    Open Company 360
                  </Button>
                </Link>
              </div>
            ) : (
              <p className="text-muted-foreground">
                No company is linked to this deal. Use Edit Deal to link an account.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 3: CONTACTS */}
      {activeTab === "contacts" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-bold">Primary Deal Contact</CardTitle>
          </CardHeader>
          <CardContent className="pt-4 text-xs">
            {related?.contact ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <Link
                    href={`/crm/contacts/${related.contact.id}`}
                    className="text-base font-bold text-primary hover:underline"
                  >
                    {related.contact.firstName} {related.contact.lastName}
                  </Link>
                  <p className="text-muted-foreground">
                    {related.contact.jobTitle || "Contact"} • Decision Role:{" "}
                    {formatEnumLabel(related.contact.decisionRole || "INFLUENCER")}
                  </p>
                  <div className="flex flex-wrap gap-4 text-muted-foreground">
                    {related.contact.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" /> {related.contact.email}
                      </span>
                    )}
                    {related.contact.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" /> {related.contact.phone}
                      </span>
                    )}
                  </div>
                </div>
                <Link href={`/crm/contacts/${related.contact.id}`}>
                  <Button size="sm" variant="outline">
                    Open Contact 360
                  </Button>
                </Link>
              </div>
            ) : (
              <p className="text-muted-foreground">
                No contact is linked yet. Use Edit Deal to attach a contact.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: PRODUCTS & SERVICES */}
      {activeTab === "products" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold">
              Deal Line Items ({deal.products.length})
            </CardTitle>
            {dealPerms.canEdit && deal.status === "OPEN" && (
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                <Edit2 className="h-3.5 w-3.5 mr-1" /> Modify Products
              </Button>
            )}
          </CardHeader>
          <CardContent className="pt-4">
            {deal.products.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No catalog products or service line items attached to this deal.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-border text-muted-foreground uppercase text-[11px]">
                    <tr>
                      <th className="py-2 px-3">Product / Service</th>
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">Qty</th>
                      <th className="py-2 px-3">Unit Price</th>
                      <th className="py-2 px-3">Discount</th>
                      <th className="py-2 px-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {deal.products.map((item, idx) => (
                      <tr key={item.id || idx}>
                        <td className="py-2 px-3 font-semibold">{item.name}</td>
                        <td className="py-2 px-3 text-muted-foreground">{item.sku || "—"}</td>
                        <td className="py-2 px-3">{item.quantity}</td>
                        <td className="py-2 px-3">
                          {formatCurrencyAmount(item.unitPrice, deal.currency)}
                        </td>
                        <td className="py-2 px-3">{item.discount ?? 0}%</td>
                        <td className="py-2 px-3 text-right font-bold">
                          {formatCurrencyAmount(item.total, deal.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 5: PIPELINE & CLOSURE HISTORY */}
      {activeTab === "pipeline" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-bold">
                Stage Progression Timeline ({deal.stageHistory.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5 text-xs">
              {deal.stageHistory.length === 0 ? (
                <p className="text-muted-foreground">No stage history entries logged yet.</p>
              ) : (
                deal.stageHistory.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-lg border border-border/70 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {h.previousStage ? `${formatEnumLabel(h.previousStage)} -> ` : ""}
                        {formatEnumLabel(h.newStage)} ({h.newProbability}%)
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(h.changedAt).toLocaleString()}
                      </span>
                    </div>
                    {h.reason && <p className="text-muted-foreground">{h.reason}</p>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-bold">
                Closure &amp; Reopen History ({deal.closureHistory.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5 text-xs">
              {deal.closureHistory.length === 0 ? (
                <p className="text-muted-foreground">Deal has not been closed yet.</p>
              ) : (
                deal.closureHistory.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg border border-border/70 space-y-1">
                    <div className="flex items-center justify-between">
                      <CrmStatusBadge status={c.closedStatus} />
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(c.closedAt).toLocaleString()}
                      </span>
                    </div>
                    {c.lostReason && <p className="text-rose-600">Reason: {c.lostReason}</p>}
                    {c.reopenReason && (
                      <p className="text-blue-600">
                        Reopened: {c.reopenReason} ({c.reopenedAt ? new Date(c.reopenedAt).toLocaleDateString() : ""})
                      </p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 6: ACTIVITIES */}
      {activeTab === "activities" && (
        <ActivitiesTimelinePanel
          activities={activities}
          canEdit={dealPerms.canEdit}
          canDeleteActivity={isAdmin || isSuperAdmin || dealPerms.canEdit}
          currentUserId={user?.id}
          isAdminUser={isAdmin || isSuperAdmin}
          onLogActivity={() => setActivityOpen(true)}
          onDeleteActivity={(actId) => void handleDeleteActivity(actId)}
        />
      )}

      {/* TAB 7: TASKS */}
      {activeTab === "tasks" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold">
              Linked Deal Tasks ({related?.tasks.length ?? 0})
            </CardTitle>
            {taskPerms.canCreate && (
              <Button size="sm" onClick={() => setTaskModalOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" /> New Follow-up Task
              </Button>
            )}
          </CardHeader>
          <CardContent className="pt-4 space-y-2.5 text-xs">
            {!related?.tasks.length ? (
              <p className="text-muted-foreground">No tasks linked to this deal.</p>
            ) : (
              related.tasks.map((task) => (
                <div
                  key={task.id}
                  className="p-3 rounded-lg border border-border flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold">{task.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      Priority: {task.priority} • Due: {String(task.dueDate).slice(0, 10)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <CrmStatusBadge status={task.status} />
                    {taskPerms.canEdit && task.status !== "COMPLETED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await updateTaskStatus(task.id, "COMPLETED");
                            toast.success("Task marked complete");
                            await loadAll();
                          } catch (err) {
                            toast.error(
                              err instanceof Error
                                ? err.message
                                : "Failed to complete task.",
                            );
                          }
                        }}
                      >
                        Complete
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 8: NOTES */}
      {activeTab === "notes" && (
        <NotesPanel
          notes={(deal.notes || []).map((n) => ({
            ...n,
            createdAt: n.createdAt || deal.updatedAt,
          }))}
          canEdit={dealPerms.canEdit}
          canDelete={dealPerms.canDelete}
          onAddNote={() => setNoteOpen(true)}
          onDeleteNote={(noteId) => void handleDeleteNote(noteId)}
        />
      )}

      {/* TAB 9: QUOTATIONS */}
      {activeTab === "quotations" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold">
              Deal Quotations &amp; Proposals ({related?.quotations.length ?? 0})
            </CardTitle>
            {quotePerms.canView && (
              <Link href="/crm/quotations">
                <Button size="sm" variant="outline">
                  Open Quotations Module
                </Button>
              </Link>
            )}
          </CardHeader>
          <CardContent className="pt-4 space-y-2.5 text-xs">
            {!related?.quotations.length ? (
              <p className="text-muted-foreground">
                No quotations linked to this deal yet. Accepting a linked quotation automatically closes this deal as Closed Won.
              </p>
            ) : (
              related.quotations.map((q) => (
                <div
                  key={q.id}
                  className="p-3 rounded-lg border border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">
                      {q.quoteNumber} — {q.title}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Total:{" "}
                      {related.financialDataHidden
                        ? "Restricted"
                        : formatCurrencyAmount(q.grandTotal, q.currency)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <CrmStatusBadge status={q.status} />
                    {quotePerms.canEdit &&
                      (q.status === "SENT" || q.status === "VIEWED") && (
                        <Button
                          size="sm"
                          onClick={() => void handleAcceptQuotation(q.id)}
                        >
                          Accept &amp; Win Deal
                        </Button>
                      )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 10: DOCUMENTS */}
      {activeTab === "documents" && (
        <DocumentsPanel
          documents={(deal.documents || []).map((d) => ({
            ...d,
            fileType: d.fileType ?? null,
            fileSize: d.fileSize ?? 0,
          }))}
          canEdit={dealPerms.canEdit}
          canDelete={dealPerms.canDelete}
          onUpload={() => setDocOpen(true)}
          onDownload={(docId) => void handleDownloadDoc(docId)}
          onDelete={(docId) => void handleDeleteDoc(docId)}
        />
      )}

      {/* TAB 11: TEAM / OWNERSHIP */}
      {activeTab === "ownership" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold">Ownership &amp; Commercial Governance</CardTitle>
            {dealPerms.canAssign && (
              <Button size="sm" variant="outline" onClick={() => setAssignOpen(true)}>
                <UserPlus className="h-3.5 w-3.5 mr-1" /> Reassign Owner
              </Button>
            )}
          </CardHeader>
          <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-muted-foreground">Assigned Owner</div>
              <div className="font-semibold mt-0.5">{currentOwnerDisplay}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Approval Status</div>
              <div className="font-semibold mt-0.5">{formatEnumLabel(deal.approvalStatus)}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Approved / Reviewed By</div>
              <div className="font-semibold mt-0.5">{deal.approvedBy || "—"}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Approval Note</div>
              <div className="font-semibold mt-0.5">{deal.approvalNote || "—"}</div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 12: FORECAST */}
      {activeTab === "forecast" && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Deal Forecast &amp; Health Intelligence
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3 rounded-lg border border-border">
              <div className="text-muted-foreground">Forecast Category</div>
              <div className="text-lg font-bold mt-1">{formatEnumLabel(deal.forecastCategory)}</div>
            </div>
            <div className="p-3 rounded-lg border border-border">
              <div className="text-muted-foreground">Weighted Expected Revenue</div>
              <div className="text-lg font-bold text-primary mt-1">
                {formatCurrencyAmount(deal.weightedAmount, deal.currency)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {deal.probability}% of {formatCurrencyAmount(deal.amount, deal.currency)}
              </div>
            </div>
            <div className="p-3 rounded-lg border border-border">
              <div className="text-muted-foreground">Deal Velocity / Age</div>
              <div className="text-lg font-bold mt-1">{deal.dealAgeDays} Days</div>
              <div className="text-[11px] text-muted-foreground">
                In current stage: {deal.daysInCurrentStage}d
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 13: AUDIT HISTORY */}
      {activeTab === "audit" && canViewAuditHistory && (
        <AuditHistoryPanel entries={auditLogs} />
      )}

      {/* Shared Modals */}
      <DealFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        initialData={deal}
        companies={companies}
        contacts={contacts}
        owners={owners}
        productsCatalog={productsCatalog}
        canAssign={dealPerms.canAssign}
        onSaved={loadAll}
      />

      <AssignOwnerModal
        isOpen={assignOpen}
        onClose={() => setAssignOpen(false)}
        entityLabel={deal.title}
        currentOwnerId={deal.ownerId}
        owners={owners}
        onSubmit={async (newOwnerId, reason) => {
          await assignDealOwner(deal.id, newOwnerId, reason);
          await loadAll();
        }}
      />

      <CloseDealModal
        isOpen={Boolean(closeModal)}
        onClose={() => setCloseModal(null)}
        deal={deal}
        defaultOutcome={closeModal ?? "CLOSED_WON"}
        onCompleted={loadAll}
      />

      <ReopenDealModal
        isOpen={reopenOpen}
        onClose={() => setReopenOpen(false)}
        deal={deal}
        onCompleted={loadAll}
      />

      <ApproveDealModal
        isOpen={approveOpen}
        onClose={() => setApproveOpen(false)}
        deal={deal}
        onCompleted={loadAll}
      />

      <AddNoteModal
        isOpen={noteOpen}
        onClose={() => setNoteOpen(false)}
        entityLabel={deal.title}
        activeNotesCount={deal.notesCount ?? deal.notes?.length ?? 0}
        onSubmit={async (content) => {
          await addDealNote(deal.id, content);
          await loadAll();
        }}
      />

      <LogActivityModal
        isOpen={activityOpen}
        onClose={() => setActivityOpen(false)}
        entityLabel={deal.title}
        onSubmit={async (payload) => {
          await logDealActivity(deal.id, payload);
          await loadAll();
        }}
      />

      <UploadDocumentModal
        isOpen={docOpen}
        onClose={() => setDocOpen(false)}
        entityLabel={deal.title}
        activeDocsCount={deal.documentsCount ?? 0}
        onSubmit={async (file, fileName) => {
          await uploadDealDocument(deal.id, file, fileName);
          await loadAll();
        }}
      />

      <Modal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Create Deal Follow-up Task"
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          <Input
            label="Task Title"
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="e.g. Send revised legal redlines"
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Priority"
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
            <Input
              label="Due Date"
              type="date"
              required
              value={taskDueDate}
              onChange={(e) => setTaskDueDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTaskModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={creatingTask}>
              {creatingTask ? "Creating..." : "Create Task"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Deal"
        description="This soft-deletes the deal while preserving audit logs."
      >
        <div className="space-y-4 text-xs">
          <p>
            Confirm soft-deletion of <strong>{deal.title}</strong>?
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleting}
              onClick={() => void handleDeleteDeal()}
            >
              {deleting ? "Deleting..." : "Delete Deal"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
