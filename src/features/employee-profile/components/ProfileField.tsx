import * as React from "react";
import { cn } from "@/utils/cn";

export interface ProfileFieldProps {
  label: string;
  value?: React.ReactNode;
  fallback?: string;
  className?: string;
  valueClassName?: string;
}

export function ProfileField({
  label,
  value,
  fallback = "Not provided",
  className,
  valueClassName,
}: ProfileFieldProps) {
  const isEmpty =
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim().length === 0);

  return (
    <div className={cn("space-y-1 min-w-0", className)}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-sm break-words",
          isEmpty
            ? "text-muted-foreground italic font-normal"
            : "text-foreground font-medium",
          valueClassName,
        )}
      >
        {isEmpty ? fallback : value}
      </dd>
    </div>
  );
}
