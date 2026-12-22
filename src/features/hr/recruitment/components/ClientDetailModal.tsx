"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Briefcase,
  Building2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import {
  deleteRecruitmentJob,
  getRecruitmentClientDetail,
} from "../recruitmentService";
import type { RecruitmentClient, RecruitmentJob } from "../types";

interface ClientDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string | null;
  canCreateJob: boolean;
  canEditClient: boolean;
  canDeleteJob?: boolean;
  onEditClient: (client: RecruitmentClient) => void;
  onAddJobForClient: (clientId: string) => void;
  onEditJob: (job: RecruitmentJob) => void;
  onDeleted?: () => void;
}

export function ClientDetailModal({
  open,
  onOpenChange,
  clientId,
  canCreateJob,
  canEditClient,
  canDeleteJob = false,
  onEditClient,
  onAddJobForClient,
  onEditJob,
  onDeleted,
}: ClientDetailModalProps) {
  const [confirmDeleteJobId, setConfirmDeleteJobId] = React.useState<string | null>(
    null,
  );
  const [deletingJob, setDeletingJob] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setConfirmDeleteJobId(null);
      setDeletingJob(false);
    }
  }, [open, clientId]);

  const detailQuery = useQuery({
    queryKey: ["recruitment", "client-detail", clientId],
    queryFn: () => getRecruitmentClientDetail(clientId!),
    enabled: Boolean(open && clientId),
  });

  const handleConfirmDeleteJob = async (job: RecruitmentJob) => {
    const jobId = job.id || job._id;
    setDeletingJob(true);
    try {
      await deleteRecruitmentJob(jobId);
      toast.success(`Job profile "${job.title || job.jobCode}" deleted.`);
      setConfirmDeleteJobId(null);
      await detailQuery.refetch();
      onDeleted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete job profile");
    } finally {
      setDeletingJob(false);
    }
  };

  const data = detailQuery.data;
  const client = data?.client;

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title={
        client
          ? `${client.name || "Untitled Draft Client"} (${client.clientCode})`
          : "Client 360 Details"
      }
      description="Client profile, independent job requirements, candidate pipeline, and verified hiring progress."
      className="max-w-4xl"
    >
      {detailQuery.isLoading ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          Loading client details...
        </div>
      ) : detailQuery.isError ? (
        <div className="py-6 text-center space-y-2 text-xs text-rose-600">
          <p>
            {detailQuery.error instanceof Error
              ? detailQuery.error.message
              : "Failed to load client details."}
          </p>
          <Button size="sm" variant="outline" onClick={() => void detailQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : !data || !client ? null : (
        <div className="space-y-4 text-xs">
          {/* Top Action & Meta Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{client.status}</Badge>
                {client.industry && (
                  <Badge variant="secondary">{client.industry}</Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-3 text-muted-foreground">
                {client.spocName && <span>SPOC: {client.spocName}</span>}
                {client.spocEmail && (
                  <span className="flex items-center gap-1">
                    <Mail className="h-3 w-3" />
                    {client.spocEmail}
                  </span>
                )}
                {client.spocPhone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3 w-3" />
                    {client.spocPhone}
                  </span>
                )}
                {(client.city || client.state || client.country) && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {[client.city, client.state, client.country]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                )}
                {client.website && (
                  <span className="flex items-center gap-1">
                    <Globe className="h-3 w-3" />
                    {client.website}
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              {canEditClient && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onOpenChange(false);
                    onEditClient(client);
                  }}
                >
                  <Building2 className="h-3.5 w-3.5 mr-1" />
                  Edit Client
                </Button>
              )}
              {canCreateJob && (
                <Button
                  size="sm"
                  onClick={() => {
                    onOpenChange(false);
                    onAddJobForClient(client._id || client.id!);
                  }}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Job Profile
                </Button>
              )}
            </div>
          </div>

          {/* Hiring Progress Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <Card className="p-2.5">
              <div className="text-[11px] text-muted-foreground">Job Profiles</div>
              <div className="text-lg font-bold">{data.metrics.totalProfiles}</div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[11px] text-muted-foreground">Total Openings</div>
              <div className="text-lg font-bold">{data.metrics.totalOpenings}</div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[11px] text-muted-foreground">Submitted</div>
              <div className="text-lg font-bold">{data.metrics.candidatesSubmitted}</div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[11px] text-muted-foreground">
                Interviewed / Selected
              </div>
              <div className="text-lg font-bold">
                {data.metrics.interviewed} / {data.metrics.selected}
              </div>
            </Card>
            <Card className="p-2.5">
              <div className="text-[11px] text-muted-foreground">
                Filled / Remaining
              </div>
              <div className="text-lg font-bold">
                {data.metrics.positionsFilled} / {data.metrics.remainingOpenings}
              </div>
            </Card>
          </div>

          {(client.description || client.internalNotes || client.address) && (
            <div className="rounded-lg border border-border p-3 space-y-1 text-muted-foreground">
              {client.address && (
                <div>
                  <strong className="text-foreground">Address: </strong>
                  {client.address}
                </div>
              )}
              {client.description && (
                <div>
                  <strong className="text-foreground">Description: </strong>
                  {client.description}
                </div>
              )}
              {client.internalNotes && (
                <div>
                  <strong className="text-foreground">Internal Notes: </strong>
                  {client.internalNotes}
                </div>
              )}
            </div>
          )}

          {/* Client Job Requirements */}
          <div className="space-y-2">
            <h3 className="font-semibold flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-primary" />
              Job Requirements ({data.jobs.length})
            </h3>
            {data.jobs.length === 0 ? (
              <p className="text-muted-foreground">
                No job requirements created for this client yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {data.jobs.map((job) => {
                  const jId = job.id || job._id;
                  const isConfirming = confirmDeleteJobId === jId;
                  return (
                    <div
                      key={jId}
                      className="rounded-md border border-border p-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-medium">
                            {job.title || "Untitled Draft Profile"}{" "}
                            <span className="text-muted-foreground">({job.jobCode})</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Openings: {job.openingsCount ?? "—"} • Submitted:{" "}
                            {job.candidatesSubmitted ?? 0} • Filled:{" "}
                            {job.candidatesJoined ?? 0} • Location: {job.location || "—"}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline">{job.status}</Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              onOpenChange(false);
                              onEditJob(job);
                            }}
                          >
                            Edit / JD
                          </Button>
                          {canDeleteJob && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive gap-1"
                              onClick={() =>
                                setConfirmDeleteJobId(isConfirming ? null : jId)
                              }
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </Button>
                          )}
                        </div>
                      </div>
                      {isConfirming && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px]">
                          <span className="text-destructive font-medium">
                            Delete &ldquo;{job.title || job.jobCode}&rdquo;? (Blocked if applications or tasks are linked)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[11px]"
                              disabled={deletingJob}
                              onClick={() => setConfirmDeleteJobId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              className="h-6 px-2 text-[11px]"
                              disabled={deletingJob}
                              onClick={() => void handleConfirmDeleteJob(job)}
                            >
                              {deletingJob ? "Deleting..." : "Confirm Delete"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Client Recent Candidate Applications */}
          <div className="space-y-2">
            <h3 className="font-semibold">
              Recent Candidate Applications ({data.recentApplications.length})
            </h3>
            {data.recentApplications.length === 0 ? (
              <p className="text-muted-foreground">
                No candidate applications submitted for this client yet.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {data.recentApplications.map((app) => (
                  <div
                    key={app.id}
                    className="flex items-center justify-between rounded border border-border/60 p-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{app.applicationCode}</span>
                      <Badge variant="secondary">{app.stage}</Badge>
                      <span className="text-muted-foreground">
                        {app.source.replace(/_/g, " ")}
                      </span>
                    </div>
                    <Button asChild size="sm" variant="ghost" className="h-6 px-2">
                      <Link href={`/hr/recruitment/applications/${app.id}`}>
                        Open 360
                        <ExternalLink className="h-3 w-3 ml-1" />
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
