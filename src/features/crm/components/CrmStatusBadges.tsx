"use client";

import React from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { formatCurrencyAmount, formatEnumLabel } from "../utils/formatters";

export { formatCurrencyAmount, formatEnumLabel };

const STATUS_VARIANTS: Record<string, BadgeProps["variant"]> = {
  ACTIVE: "success",
  PROSPECT: "info",
  INACTIVE: "secondary",
  CHURNED: "destructive",
  BOUNCED: "warning",
  UNRESPONSIVE: "destructive",
  WON: "success",
  QUALIFIED: "info",
  LOST: "destructive",
  DISQUALIFIED: "destructive",
  OPEN: "info",
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "destructive",
};

const TIER_VARIANTS: Record<string, BadgeProps["variant"]> = {
  PLATINUM: "purple",
  ENTERPRISE: "purple",
  TIER_1: "purple",
  GOLD: "warning",
  MID_MARKET: "info",
  TIER_2: "info",
  SILVER: "secondary",
  SMB: "secondary",
  STANDARD: "outline",
  TIER_3: "outline",
};

const ROLE_VARIANTS: Record<string, BadgeProps["variant"]> = {
  DECISION_MAKER: "purple",
  CHAMPION: "success",
  INFLUENCER: "info",
  EVALUATOR: "warning",
  GATEKEEPER: "secondary",
  END_USER: "outline",
  OTHER: "outline",
};

const ACTIVITY_VARIANTS: Record<string, BadgeProps["variant"]> = {
  CALL: "info",
  EMAIL: "purple",
  MEETING: "success",
  SMS: "warning",
  NOTE: "secondary",
  TASK: "default",
};

export function CrmStatusBadge({ status }: { status?: string | null }) {
  const key = (status || "").toUpperCase();
  return (
    <Badge variant={STATUS_VARIANTS[key] ?? "outline"}>
      {formatEnumLabel(status)}
    </Badge>
  );
}

export function CompanyTierBadge({ tier }: { tier?: string | null }) {
  const key = (tier || "").toUpperCase();
  return (
    <Badge variant={TIER_VARIANTS[key] ?? "outline"}>
      {formatEnumLabel(tier)}
    </Badge>
  );
}

export function DecisionRoleBadge({ role }: { role?: string | null }) {
  const key = (role || "").toUpperCase();
  return (
    <Badge variant={ROLE_VARIANTS[key] ?? "outline"}>
      {formatEnumLabel(role)}
    </Badge>
  );
}

export function ActivityTypeBadge({ type }: { type?: string | null }) {
  const key = (type || "").toUpperCase();
  return (
    <Badge variant={ACTIVITY_VARIANTS[key] ?? "outline"}>
      {formatEnumLabel(type)}
    </Badge>
  );
}
