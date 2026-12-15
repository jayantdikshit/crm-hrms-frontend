"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Plus, Trash2, UserPlus } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "sonner";
import type { AssignableOwner, Company, LabeledEntry } from "../companies/types";
import {
  CONTACT_STATUSES,
  DECISION_ROLES,
  type Contact,
  type CreateContactInput,
  type DuplicateCheckContactResult,
  type UpdateContactInput,
} from "./types";
import { checkContactDuplicate, createContact, updateContact } from "./contactsService";
import { getCompaniesPaginated } from "../companies/companiesService";
import { AsyncCrmLookupSelect } from "../components/AsyncCrmLookupSelect";
import { formatEnumLabel } from "../components/CrmStatusBadges";

interface ContactFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: Contact | null;
  defaultCompanyId?: string;
  companies?: Company[];
  owners?: AssignableOwner[];
  canAssign?: boolean;
  onSaved: (contact: Contact) => Promise<void> | void;
}

export function ContactFormModal({
  isOpen,
  onClose,
  initialData,
  defaultCompanyId = "",
  companies = [],
  owners = [],
  canAssign = false,
  onSaved,
}: ContactFormModalProps) {
  const isEdit = Boolean(initialData);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [mobilePhone, setMobilePhone] = useState("");
  const [workPhone, setWorkPhone] = useState("");
  const [alternateEmail, setAlternateEmail] = useState("");
  const [companyId, setCompanyId] = useState(defaultCompanyId);
  const [jobTitle, setJobTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [decisionRole, setDecisionRole] = useState<string>("INFLUENCER");
  const [isPrimaryContact, setIsPrimaryContact] = useState(false);
  const [status, setStatus] = useState<string>("ACTIVE");
  const [ownerId, setOwnerId] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [twitter, setTwitter] = useState("");
  const [facebook, setFacebook] = useState("");
  const [github, setGithub] = useState("");
  const [additionalPhones, setAdditionalPhones] = useState<LabeledEntry[]>([]);
  const [additionalEmails, setAdditionalEmails] = useState<LabeledEntry[]>([]);

  const [dupResult, setDupResult] = useState<DuplicateCheckContactResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDupResult(null);
    if (initialData) {
      setFirstName(initialData.firstName || "");
      setLastName(initialData.lastName || "");
      setEmail(initialData.email || "");
      setPhone(initialData.phone || "");
      setMobilePhone(initialData.mobilePhone || "");
      setWorkPhone(initialData.workPhone || "");
      setAlternateEmail(initialData.alternateEmail || "");
      setCompanyId(initialData.companyId || "");
      setJobTitle(initialData.jobTitle || "");
      setDepartment(initialData.department || "");
      setDecisionRole(initialData.decisionRole || "INFLUENCER");
      setIsPrimaryContact(Boolean(initialData.isPrimaryContact));
      setStatus(initialData.status || "ACTIVE");
      setOwnerId(initialData.ownerId || "");
      setTagsText((initialData.tags || []).join(", "));
      setStreet(initialData.address?.street || "");
      setCity(initialData.address?.city || "");
      setStateVal(initialData.address?.state || "");
      setPostalCode(initialData.address?.postalCode || "");
      setCountry(initialData.address?.country || "");
      setLinkedin(initialData.socialLinks?.linkedin || "");
      setTwitter(initialData.socialLinks?.twitter || "");
      setFacebook(initialData.socialLinks?.facebook || "");
      setGithub(initialData.socialLinks?.github || "");
      setAdditionalPhones(initialData.additionalPhones || []);
      setAdditionalEmails(initialData.additionalEmails || []);
    } else {
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      setMobilePhone("");
      setWorkPhone("");
      setAlternateEmail("");
      setCompanyId(defaultCompanyId);
      setJobTitle("");
      setDepartment("");
      setDecisionRole("INFLUENCER");
      setIsPrimaryContact(false);
      setStatus("ACTIVE");
      setOwnerId("");
      setTagsText("");
      setStreet("");
      setCity("");
      setStateVal("");
      setPostalCode("");
      setCountry("");
      setLinkedin("");
      setTwitter("");
      setFacebook("");
      setGithub("");
      setAdditionalPhones([]);
      setAdditionalEmails([]);
    }
  }, [isOpen, initialData, defaultCompanyId]);

  const runDuplicateCheck = async () => {
    const cleanEmail = email.trim() || undefined;
    const cleanPhone = phone.trim() || undefined;
    if (!cleanEmail && !cleanPhone) {
      setDupResult(null);
      return;
    }
    try {
      const res = await checkContactDuplicate({
        email: cleanEmail,
        phone: cleanPhone,
      });
      if (isEdit && res.duplicateId && res.duplicateId === initialData?.id) {
        setDupResult(null);
        return;
      }
      setDupResult(res.exists ? res : null);
    } catch {
      // Backend enforces duplicate checks on save as well
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !phone.trim()) {
      toast.error("First name, last name, email, and primary phone are required.");
      return;
    }
    setSubmitting(true);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const address =
        street || city || stateVal || postalCode || country
          ? {
              street: street.trim() || undefined,
              city: city.trim() || undefined,
              state: stateVal.trim() || undefined,
              postalCode: postalCode.trim() || undefined,
              country: country.trim() || undefined,
            }
          : undefined;

      const socialLinks =
        linkedin || twitter || facebook || github
          ? {
              linkedin: linkedin.trim() || undefined,
              twitter: twitter.trim() || undefined,
              facebook: facebook.trim() || undefined,
              github: github.trim() || undefined,
            }
          : undefined;

      const cleanPhones = additionalPhones.filter((p) => p.label.trim() && p.value.trim());
      const cleanEmails = additionalEmails.filter((em) => em.label.trim() && em.value.trim());

      const payload: CreateContactInput = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        ...(mobilePhone.trim() ? { mobilePhone: mobilePhone.trim() } : {}),
        ...(workPhone.trim() ? { workPhone: workPhone.trim() } : {}),
        ...(alternateEmail.trim() ? { alternateEmail: alternateEmail.trim() } : {}),
        ...(companyId ? { companyId } : {}),
        ...(jobTitle.trim() ? { jobTitle: jobTitle.trim() } : {}),
        ...(department.trim() ? { department: department.trim() } : {}),
        decisionRole,
        isPrimaryContact: Boolean(companyId && isPrimaryContact),
        status,
        ...(canAssign && ownerId && !isEdit ? { ownerId } : {}),
        ...(tags.length > 0 || isEdit ? { tags } : {}),
        ...(address ? { address } : {}),
        ...(socialLinks ? { socialLinks } : {}),
        ...(cleanPhones.length > 0 || isEdit ? { additionalPhones: cleanPhones } : {}),
        ...(cleanEmails.length > 0 || isEdit ? { additionalEmails: cleanEmails } : {}),
      };

      let saved: Contact;
      if (isEdit && initialData) {
        const updatePayload: UpdateContactInput = {
          ...payload,
          companyId: companyId || null,
        };
        saved = await updateContact(initialData.id, updatePayload);
      } else {
        saved = await createContact(payload);
      }

      toast.success(isEdit ? "Contact updated successfully." : "Contact created successfully.");
      await onSaved(saved);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save contact.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEdit
          ? `Edit Contact — ${initialData?.firstName} ${initialData?.lastName}`
          : "Create Enterprise Contact"
      }
      description="Capture executive profile, buying committee role, company linkage, and contact channels."
      className="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {dupResult?.exists && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2.5 text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              {dupResult.outsideScope ? (
                <p className="font-medium text-amber-900 dark:text-amber-200">
                  A contact with this email or phone already exists outside your visible scope.
                </p>
              ) : (
                <p className="font-medium text-amber-900 dark:text-amber-200">
                  Duplicate contact found with matching email or phone.{" "}
                  {dupResult.duplicateId && (
                    <Link
                      href={`/crm/contacts/${dupResult.duplicateId}`}
                      className="underline font-semibold"
                    >
                      Open existing Contact 360
                    </Link>
                  )}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Section 1: Core Identity */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5" /> Personal & Primary Contact Details
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              required
              placeholder="e.g., Robert"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <Input
              label="Last Name"
              required
              placeholder="e.g., Chen"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
            <Input
              label="Primary Email"
              required
              type="email"
              placeholder="robert.chen@acme.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={runDuplicateCheck}
            />
            <Input
              label="Primary Phone"
              required
              placeholder="+1-512-555-0144"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={runDuplicateCheck}
            />
            <Input
              label="Mobile Phone"
              placeholder="+1-512-555-0199"
              value={mobilePhone}
              onChange={(e) => setMobilePhone(e.target.value)}
            />
            <Input
              label="Work Phone"
              placeholder="+1-512-555-0100"
              value={workPhone}
              onChange={(e) => setWorkPhone(e.target.value)}
            />
            <Input
              label="Alternate Email"
              type="email"
              placeholder="personal@gmail.com"
              value={alternateEmail}
              onChange={(e) => setAlternateEmail(e.target.value)}
            />
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {CONTACT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </Select>
          </div>
        </section>

        {/* Section 2: Company Linkage & Buying Role */}
        <section className="space-y-3 border-t border-border pt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Company Affiliation & Buying Role
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AsyncCrmLookupSelect
              queryKeyPrefix="contact-form-companies"
              label="Linked Company"
              placeholder="Independent (Unlinked Contact)"
              searchPlaceholder="Search company name or domain..."
              value={companyId}
              selectedLabel={
                initialData?.company?.name ||
                companies.find((c) => c.id === companyId)?.name
              }
              fetchPage={async ({ page: p, limit: l, search: s }) => {
                const res = await getCompaniesPaginated({
                  page: p,
                  limit: l,
                  ...(s ? { search: s } : {}),
                });
                return {
                  items: res.data,
                  hasMore: Boolean(res.meta?.hasNextPage),
                };
              }}
              getOptionValue={(c) => c.id}
              getOptionLabel={(c) => (c.domain ? `${c.name} (${c.domain})` : c.name)}
              onChange={(next) => {
                setCompanyId(next);
                if (!next) setIsPrimaryContact(false);
              }}
            />
            <Select
              label="Decision Role"
              value={decisionRole}
              onChange={(e) => setDecisionRole(e.target.value)}
            >
              {DECISION_ROLES.map((r) => (
                <option key={r} value={r}>
                  {formatEnumLabel(r)}
                </option>
              ))}
            </Select>
            <Input
              label="Job Title"
              placeholder="e.g., VP of Engineering"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
            />
            <Input
              label="Department"
              placeholder="e.g., Engineering"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </div>

          {companyId && (
            <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/30 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrimaryContact}
                onChange={(e) => setIsPrimaryContact(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
              />
              <div>
                <span className="text-sm font-medium text-foreground block">
                  Designate as Primary Contact for this Company
                </span>
                <span className="text-xs text-muted-foreground">
                  If the selected company already has another primary contact, saving transfers primary status cleanly inside an atomic transaction.
                </span>
              </div>
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {canAssign && !isEdit && (
              <Select
                label="Assign Owner"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                <option value="">Self (Default)</option>
                {owners.map((o) => {
                  const idVal = o.userId || o.id || "";
                  return (
                    <option key={idVal} value={idVal}>
                      {o.name || o.email}
                    </option>
                  );
                })}
              </Select>
            )}
            <Input
              label="Tags (comma-separated)"
              placeholder="vip, executive, security"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
            />
          </div>
        </section>

        {/* Section 3: Extra Channels, Address & Social */}
        <details className="rounded-lg border border-border p-3 bg-muted/20">
          <summary className="text-xs font-semibold text-foreground cursor-pointer">
            Additional Phones/Emails, Address & Social Profiles (Optional)
          </summary>
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Additional Phones
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() =>
                      setAdditionalPhones([...additionalPhones, { label: "", value: "" }])
                    }
                  >
                    <Plus className="w-3 h-3 mr-1" /> Add
                  </Button>
                </div>
                {additionalPhones.map((item, idx) => (
                  <div key={idx} className="flex gap-1.5 items-center">
                    <Input
                      placeholder="Label"
                      value={item.label}
                      onChange={(e) => {
                        const next = [...additionalPhones];
                        next[idx] = { ...item, label: e.target.value };
                        setAdditionalPhones(next);
                      }}
                    />
                    <Input
                      placeholder="Phone"
                      value={item.value}
                      onChange={(e) => {
                        const next = [...additionalPhones];
                        next[idx] = { ...item, value: e.target.value };
                        setAdditionalPhones(next);
                      }}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="shrink-0 h-8 w-8 text-destructive"
                      onClick={() =>
                        setAdditionalPhones(additionalPhones.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Additional Emails
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() =>
                      setAdditionalEmails([...additionalEmails, { label: "", value: "" }])
                    }
                  >
                    <Plus className="w-3 h-3 mr-1" /> Add
                  </Button>
                </div>
                {additionalEmails.map((item, idx) => (
                  <div key={idx} className="flex gap-1.5 items-center">
                    <Input
                      placeholder="Label"
                      value={item.label}
                      onChange={(e) => {
                        const next = [...additionalEmails];
                        next[idx] = { ...item, label: e.target.value };
                        setAdditionalEmails(next);
                      }}
                    />
                    <Input
                      type="email"
                      placeholder="Email"
                      value={item.value}
                      onChange={(e) => {
                        const next = [...additionalEmails];
                        next[idx] = { ...item, value: e.target.value };
                        setAdditionalEmails(next);
                      }}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="shrink-0 h-8 w-8 text-destructive"
                      onClick={() =>
                        setAdditionalEmails(additionalEmails.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Mailing Address</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input placeholder="Street" value={street} onChange={(e) => setStreet(e.target.value)} />
                <Input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
                <Input placeholder="State" value={stateVal} onChange={(e) => setStateVal(e.target.value)} />
                <Input placeholder="Postal Code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
                <Input placeholder="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Social Links</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input placeholder="LinkedIn URL" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} />
                <Input placeholder="Twitter / X URL" value={twitter} onChange={(e) => setTwitter(e.target.value)} />
                <Input placeholder="Facebook URL" value={facebook} onChange={(e) => setFacebook(e.target.value)} />
                <Input placeholder="GitHub URL" value={github} onChange={(e) => setGithub(e.target.value)} />
              </div>
            </div>
          </div>
        </details>

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? isEdit
                ? "Updating..."
                : "Creating..."
              : isEdit
                ? "Save Changes"
                : "Create Contact"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
