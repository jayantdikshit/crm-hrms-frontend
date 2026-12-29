"use client";

import * as React from "react";
import { Building2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createRecruitmentClient,
  updateRecruitmentClient,
} from "../recruitmentService";
import type {
  CrmCompanyLinkOption,
  RecruitmentClient,
  RecruitmentClientStatus,
} from "../types";

interface ClientFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingClient: RecruitmentClient | null;
  crmCompanies: CrmCompanyLinkOption[];
  onSaved: (client: RecruitmentClient) => void;
}

export function ClientFormModal({
  open,
  onOpenChange,
  editingClient,
  crmCompanies,
  onSaved,
}: ClientFormModalProps) {
  const [name, setName] = React.useState("");
  const [industry, setIndustry] = React.useState("");
  const [website, setWebsite] = React.useState("");
  const [companyId, setCompanyId] = React.useState("");
  const [spocName, setSpocName] = React.useState("");
  const [spocEmail, setSpocEmail] = React.useState("");
  const [spocPhone, setSpocPhone] = React.useState("");
  const [alternatePhone, setAlternatePhone] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [city, setCity] = React.useState("");
  const [stateVal, setStateVal] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [internalNotes, setInternalNotes] = React.useState("");
  const [status, setStatus] = React.useState<RecruitmentClientStatus>("DRAFT");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editingClient) {
      setName(editingClient.name ?? "");
      setIndustry(editingClient.industry ?? "");
      setWebsite(editingClient.website ?? "");
      setCompanyId(editingClient.companyId ?? "");
      setSpocName(editingClient.spocName ?? "");
      setSpocEmail(editingClient.spocEmail ?? "");
      setSpocPhone(editingClient.spocPhone ?? "");
      setAlternatePhone(editingClient.alternatePhone ?? "");
      setAddress(editingClient.address ?? "");
      setCity(editingClient.city ?? "");
      setStateVal(editingClient.state ?? "");
      setCountry(editingClient.country ?? "");
      setDescription(editingClient.description ?? "");
      setInternalNotes(editingClient.internalNotes ?? editingClient.notes ?? "");
      setStatus(editingClient.status);
    } else {
      setName("");
      setIndustry("");
      setWebsite("");
      setCompanyId("");
      setSpocName("");
      setSpocEmail("");
      setSpocPhone("");
      setAlternatePhone("");
      setAddress("");
      setCity("");
      setStateVal("");
      setCountry("");
      setDescription("");
      setInternalNotes("");
      setStatus("DRAFT");
    }
  }, [open, editingClient]);

  const handleSave = async (targetStatus?: RecruitmentClientStatus) => {
    setSubmitting(true);
    try {
      const resolvedStatus = targetStatus ?? status;
      const payload = {
        name: name.trim() || null,
        industry: industry.trim() || null,
        website: website.trim() || null,
        companyId: companyId || null,
        spocName: spocName.trim() || null,
        spocEmail: spocEmail.trim() || null,
        spocPhone: spocPhone.trim() || null,
        alternatePhone: alternatePhone.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        state: stateVal.trim() || null,
        country: country.trim() || null,
        description: description.trim() || null,
        internalNotes: internalNotes.trim() || null,
        status: resolvedStatus,
      };
      const saved = editingClient
        ? await updateRecruitmentClient(editingClient._id, payload)
        : await createRecruitmentClient(payload);
      toast.success(
        editingClient
          ? "Client details updated."
          : `Client ${saved.clientCode} saved (${saved.status}).`,
      );
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save client");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title={editingClient ? "Edit Recruitment Client" : "Add Recruitment Client"}
      description="All business fields are optional. Incomplete clients can be saved as Draft and completed later."
      className="max-w-3xl"
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Input
            label="Company Name"
            optional
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., ABC Technologies"
          />
          <Input
            label="Industry"
            optional
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            placeholder="e.g., IT Services, SaaS, FinTech"
          />
          <Input
            label="Company Website"
            optional
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://example.com"
          />
          <Input
            label="Contact Person"
            optional
            value={spocName}
            onChange={(e) => setSpocName(e.target.value)}
            placeholder="Primary HR/Hiring SPOC"
          />
          <Input
            label="Contact Email"
            optional
            type="email"
            value={spocEmail}
            onChange={(e) => setSpocEmail(e.target.value)}
            placeholder="spoc@company.com"
          />
          <Input
            label="Contact Number"
            optional
            value={spocPhone}
            onChange={(e) => setSpocPhone(e.target.value)}
            placeholder="+91 98..."
          />
          <Input
            label="Alternate Contact Number"
            optional
            value={alternatePhone}
            onChange={(e) => setAlternatePhone(e.target.value)}
          />
          <Select
            label="Client Status"
            optional
            value={status}
            options={[
              { value: "DRAFT", label: "Draft (Incomplete)" },
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
            ]}
            onChange={(e) => setStatus(e.target.value as RecruitmentClientStatus)}
          />
          <Select
            label="Link to Existing CRM Company"
            optional
            value={companyId}
            options={[
              { value: "", label: "None / Independent Client" },
              ...crmCompanies.map((c) => ({ value: c.id, label: c.name })),
            ]}
            onChange={(e) => setCompanyId(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-border/60">
          <div className="sm:col-span-2">
            <Input
              label="Company Address"
              optional
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <Input
            label="City"
            optional
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
          <Input
            label="State"
            optional
            value={stateVal}
            onChange={(e) => setStateVal(e.target.value)}
          />
          <Input
            label="Country"
            optional
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60">
          <Textarea
            label="Company Description"
            optional
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Business domain, company size, hiring context..."
          />
          <Textarea
            label="Internal Notes"
            optional
            rows={2}
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            placeholder="Internal commercial/recruitment notes (never shown to candidates)"
          />
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-border">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => void handleSave("DRAFT")}
          >
            Save as Draft
          </Button>
          <Button
            type="button"
            disabled={submitting}
            className="gap-1.5"
            onClick={() => void handleSave(status === "DRAFT" ? "ACTIVE" : status)}
          >
            <Building2 className="h-3.5 w-3.5" />
            {submitting
              ? "Saving..."
              : editingClient
                ? "Save Changes"
                : "Save & Activate Client"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
