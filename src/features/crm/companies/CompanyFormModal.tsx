"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Building2, Plus, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "sonner";
import {
  COMPANY_INDUSTRIES,
  COMPANY_STATUSES,
  COMPANY_TIERS,
  COMPANY_TYPES,
  EMPLOYEE_COUNT_RANGES,
  type AssignableOwner,
  type Company,
  type CreateCompanyInput,
  type DuplicateCheckCompanyResult,
  type LabeledEntry,
  type UpdateCompanyInput,
} from "./types";
import { checkCompanyDuplicate, createCompany, updateCompany } from "./companiesService";
import { formatEnumLabel } from "../components/CrmStatusBadges";

interface CompanyFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: Company | null;
  companies?: Company[];
  owners?: AssignableOwner[];
  canAssign?: boolean;
  onSaved: (company: Company) => Promise<void> | void;
}

export function CompanyFormModal({
  isOpen,
  onClose,
  initialData,
  companies = [],
  owners = [],
  canAssign = false,
  onSaved,
}: CompanyFormModalProps) {
  const isEdit = Boolean(initialData);

  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [taxId, setTaxId] = useState("");
  const [industry, setIndustry] = useState<string>("TECHNOLOGY");
  const [type, setType] = useState<string>("PROSPECT");
  const [tier, setTier] = useState<string>("STANDARD");
  const [status, setStatus] = useState<string>("ACTIVE");
  const [domain, setDomain] = useState("");
  const [website, setWebsite] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [annualRevenue, setAnnualRevenue] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [employeeCount, setEmployeeCount] = useState("");
  const [employeeCountRange, setEmployeeCountRange] = useState("");
  const [parentCompanyId, setParentCompanyId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("");
  const [billingStreet, setBillingStreet] = useState("");
  const [billingCity, setBillingCity] = useState("");
  const [billingState, setBillingState] = useState("");
  const [billingPostalCode, setBillingPostalCode] = useState("");
  const [billingCountry, setBillingCountry] = useState("");
  const [shippingStreet, setShippingStreet] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingState, setShippingState] = useState("");
  const [shippingPostalCode, setShippingPostalCode] = useState("");
  const [shippingCountry, setShippingCountry] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [twitter, setTwitter] = useState("");
  const [facebook, setFacebook] = useState("");
  const [github, setGithub] = useState("");
  const [additionalPhones, setAdditionalPhones] = useState<LabeledEntry[]>([]);
  const [additionalEmails, setAdditionalEmails] = useState<LabeledEntry[]>([]);

  const [dupResult, setDupResult] = useState<DuplicateCheckCompanyResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDupResult(null);
    if (initialData) {
      setName(initialData.name || "");
      setLegalName(initialData.legalName || "");
      setRegistrationNumber(initialData.registrationNumber || "");
      setTaxId(initialData.taxId || "");
      setIndustry(initialData.industry || "TECHNOLOGY");
      setType(initialData.type || "PROSPECT");
      setTier(initialData.tier || "STANDARD");
      setStatus(initialData.status || "ACTIVE");
      setDomain(initialData.domain || "");
      setWebsite(initialData.website || "");
      setEmail(initialData.email || "");
      setPhone(initialData.phone || "");
      setAnnualRevenue(
        initialData.annualRevenue !== undefined && initialData.annualRevenue !== null
          ? String(initialData.annualRevenue)
          : "",
      );
      setCurrency(initialData.currency || "USD");
      setEmployeeCount(
        initialData.employeeCount !== undefined && initialData.employeeCount !== null
          ? String(initialData.employeeCount)
          : "",
      );
      setEmployeeCountRange(initialData.employeeCountRange || initialData.size || "");
      setParentCompanyId(initialData.parentCompanyId || "");
      setOwnerId(initialData.ownerId || "");
      setTagsText((initialData.tags || []).join(", "));
      setStreet(initialData.address?.street || "");
      setCity(initialData.address?.city || "");
      setStateVal(initialData.address?.state || "");
      setPostalCode(initialData.address?.postalCode || "");
      setCountry(initialData.address?.country || "");
      setBillingStreet(initialData.billingAddress?.street || "");
      setBillingCity(initialData.billingAddress?.city || "");
      setBillingState(initialData.billingAddress?.state || "");
      setBillingPostalCode(initialData.billingAddress?.postalCode || "");
      setBillingCountry(initialData.billingAddress?.country || "");
      setShippingStreet(initialData.shippingAddress?.street || "");
      setShippingCity(initialData.shippingAddress?.city || "");
      setShippingState(initialData.shippingAddress?.state || "");
      setShippingPostalCode(initialData.shippingAddress?.postalCode || "");
      setShippingCountry(initialData.shippingAddress?.country || "");
      setLinkedin(initialData.socialLinks?.linkedin || "");
      setTwitter(initialData.socialLinks?.twitter || "");
      setFacebook(initialData.socialLinks?.facebook || "");
      setGithub(initialData.socialLinks?.github || "");
      setAdditionalPhones(initialData.additionalPhones || []);
      setAdditionalEmails(initialData.additionalEmails || []);
    } else {
      setName("");
      setLegalName("");
      setRegistrationNumber("");
      setTaxId("");
      setIndustry("TECHNOLOGY");
      setType("PROSPECT");
      setTier("STANDARD");
      setStatus("ACTIVE");
      setDomain("");
      setWebsite("");
      setEmail("");
      setPhone("");
      setAnnualRevenue("");
      setCurrency("USD");
      setEmployeeCount("");
      setEmployeeCountRange("");
      setParentCompanyId("");
      setOwnerId("");
      setTagsText("");
      setStreet("");
      setCity("");
      setStateVal("");
      setPostalCode("");
      setCountry("");
      setBillingStreet("");
      setBillingCity("");
      setBillingState("");
      setBillingPostalCode("");
      setBillingCountry("");
      setShippingStreet("");
      setShippingCity("");
      setShippingState("");
      setShippingPostalCode("");
      setShippingCountry("");
      setLinkedin("");
      setTwitter("");
      setFacebook("");
      setGithub("");
      setAdditionalPhones([]);
      setAdditionalEmails([]);
    }
  }, [isOpen, initialData]);

  const runDuplicateCheck = async () => {
    const cleanReg = registrationNumber.trim() || undefined;
    const cleanTax = taxId.trim() || undefined;
    const cleanDomain = domain.trim() || undefined;
    const cleanEmail = email.trim() || undefined;
    if (!cleanReg && !cleanTax && !cleanDomain && !cleanEmail) {
      setDupResult(null);
      return;
    }
    try {
      const res = await checkCompanyDuplicate({
        registrationNumber: cleanReg,
        taxId: cleanTax,
        domain: cleanDomain,
        email: cleanEmail,
      });
      if (isEdit && res.duplicateId && res.duplicateId === initialData?.id) {
        setDupResult(null);
        return;
      }
      setDupResult(res.exists ? res : null);
    } catch {
      // Ignore silent duplicate pre-check failure; backend validates on submit
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Company name is required.");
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

      const billingAddress =
        billingStreet || billingCity || billingState || billingPostalCode || billingCountry
          ? {
              street: billingStreet.trim() || undefined,
              city: billingCity.trim() || undefined,
              state: billingState.trim() || undefined,
              postalCode: billingPostalCode.trim() || undefined,
              country: billingCountry.trim() || undefined,
            }
          : undefined;

      const shippingAddress =
        shippingStreet || shippingCity || shippingState || shippingPostalCode || shippingCountry
          ? {
              street: shippingStreet.trim() || undefined,
              city: shippingCity.trim() || undefined,
              state: shippingState.trim() || undefined,
              postalCode: shippingPostalCode.trim() || undefined,
              country: shippingCountry.trim() || undefined,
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

      const payload: CreateCompanyInput = {
        name: name.trim(),
        ...(legalName.trim() ? { legalName: legalName.trim() } : {}),
        ...(registrationNumber.trim()
          ? { registrationNumber: registrationNumber.trim() }
          : {}),
        ...(taxId.trim() ? { taxId: taxId.trim() } : {}),
        industry,
        type,
        tier,
        status,
        ...(domain.trim() ? { domain: domain.trim() } : {}),
        ...(website.trim() ? { website: website.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(annualRevenue !== "" ? { annualRevenue: Number(annualRevenue) } : {}),
        currency: currency.trim() || "USD",
        ...(employeeCount !== "" ? { employeeCount: Number(employeeCount) } : {}),
        ...(employeeCountRange ? { employeeCountRange } : {}),
        ...(parentCompanyId ? { parentCompanyId } : {}),
        ...(canAssign && ownerId && !isEdit ? { ownerId } : {}),
        ...(tags.length > 0 || isEdit ? { tags } : {}),
        ...(address ? { address } : {}),
        ...(billingAddress ? { billingAddress } : {}),
        ...(shippingAddress ? { shippingAddress } : {}),
        ...(socialLinks ? { socialLinks } : {}),
        ...(cleanPhones.length > 0 || isEdit ? { additionalPhones: cleanPhones } : {}),
        ...(cleanEmails.length > 0 || isEdit ? { additionalEmails: cleanEmails } : {}),
      };

      const saved = isEdit && initialData
        ? await updateCompany(initialData.id, payload as UpdateCompanyInput)
        : await createCompany(payload);

      toast.success(isEdit ? "Company updated successfully." : "Company created successfully.");
      await onSaved(saved);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save company.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Company — ${initialData?.name}` : "Create Enterprise Company"}
      description="Maintain full account classification, financials, multi-address records, and duplicate safety."
      className="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {dupResult?.exists && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2.5 text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              {dupResult.outsideScope ? (
                <p className="font-medium text-amber-900 dark:text-amber-200">
                  A company with a matching domain, email, or registration number already exists outside your visible scope.
                </p>
              ) : (
                <p className="font-medium text-amber-900 dark:text-amber-200">
                  Possible duplicate company detected.{" "}
                  {dupResult.duplicateId && (
                    <Link
                      href={`/crm/companies/${dupResult.duplicateId}`}
                      className="underline font-semibold"
                    >
                      Open existing Company 360
                    </Link>
                  )}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Section 1: Identity & Classification */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" /> Account Identity & Classification
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Company Name"
              required
              placeholder="e.g., Acme Innovations Ltd"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Legal Entity Name"
              placeholder="e.g., Acme Innovations Private Limited"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Select label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)}>
              {COMPANY_INDUSTRIES.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>
            <Select label="Type" value={type} onChange={(e) => setType(e.target.value)}>
              {COMPANY_TYPES.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>
            <Select label="Tier" value={tier} onChange={(e) => setTier(e.target.value)}>
              {COMPANY_TIERS.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {COMPANY_STATUSES.map((v) => (
                <option key={v} value={v}>
                  {formatEnumLabel(v)}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Registration Number"
              placeholder="e.g., CIN-U72200DL2026"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              onBlur={runDuplicateCheck}
            />
            <Input
              label="Tax ID / VAT / GST"
              placeholder="e.g., TX-998877"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              onBlur={runDuplicateCheck}
            />
          </div>
        </section>

        {/* Section 2: Domain & Contact Channels */}
        <section className="space-y-3 border-t border-border pt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Contact & Web Presence
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Primary Domain"
              placeholder="e.g., acme.com"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              onBlur={runDuplicateCheck}
            />
            <Input
              label="Website URL"
              placeholder="https://www.acme.com"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
            <Input
              label="Primary Email"
              type="email"
              placeholder="contact@acme.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={runDuplicateCheck}
            />
            <Input
              label="Primary Phone"
              placeholder="+1-800-555-0199"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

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
                  <Plus className="w-3 h-3 mr-1" /> Add Phone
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
                    placeholder="Number"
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
                  <Plus className="w-3 h-3 mr-1" /> Add Email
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
        </section>

        {/* Section 3: Sizing, Financials, Hierarchy & Ownership */}
        <section className="space-y-3 border-t border-border pt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Financials, Size & Hierarchy
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label="Annual Revenue"
              type="number"
              min={0}
              placeholder="5000000"
              value={annualRevenue}
              onChange={(e) => setAnnualRevenue(e.target.value)}
            />
            <Input
              label="Currency"
              placeholder="USD"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            />
            <Input
              label="Exact Headcount"
              type="number"
              min={0}
              placeholder="150"
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value)}
            />
            <Select
              label="Size Range"
              value={employeeCountRange}
              onChange={(e) => setEmployeeCountRange(e.target.value)}
            >
              <option value="">Unspecified</option>
              {EMPLOYEE_COUNT_RANGES.map((r) => (
                <option key={r} value={r}>
                  {r} employees
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Parent Company"
              value={parentCompanyId}
              onChange={(e) => setParentCompanyId(e.target.value)}
            >
              <option value="">None (Standalone / HQ)</option>
              {companies
                .filter((c) => c.id !== initialData?.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>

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
              placeholder="saas, strategic, q4"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
            />
          </div>
        </section>

        {/* Section 4: HQ, Billing & Shipping Addresses */}
        <section className="space-y-3 border-t border-border pt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Primary HQ Address
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Input placeholder="Street" value={street} onChange={(e) => setStreet(e.target.value)} />
            <Input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input placeholder="State / Region" value={stateVal} onChange={(e) => setStateVal(e.target.value)} />
            <Input placeholder="Postal Code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
            <Input placeholder="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
          </div>

          <details className="rounded-lg border border-border p-3 bg-muted/20">
            <summary className="text-xs font-semibold text-foreground cursor-pointer">
              Billing, Shipping Addresses & Social Links (Optional)
            </summary>
            <div className="mt-3 space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Billing Address</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input placeholder="Street" value={billingStreet} onChange={(e) => setBillingStreet(e.target.value)} />
                  <Input placeholder="City" value={billingCity} onChange={(e) => setBillingCity(e.target.value)} />
                  <Input placeholder="State" value={billingState} onChange={(e) => setBillingState(e.target.value)} />
                  <Input placeholder="Postal Code" value={billingPostalCode} onChange={(e) => setBillingPostalCode(e.target.value)} />
                  <Input placeholder="Country" value={billingCountry} onChange={(e) => setBillingCountry(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Shipping Address</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input placeholder="Street" value={shippingStreet} onChange={(e) => setShippingStreet(e.target.value)} />
                  <Input placeholder="City" value={shippingCity} onChange={(e) => setShippingCity(e.target.value)} />
                  <Input placeholder="State" value={shippingState} onChange={(e) => setShippingState(e.target.value)} />
                  <Input placeholder="Postal Code" value={shippingPostalCode} onChange={(e) => setShippingPostalCode(e.target.value)} />
                  <Input placeholder="Country" value={shippingCountry} onChange={(e) => setShippingCountry(e.target.value)} />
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
        </section>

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
                : "Create Company"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
