"use client";

import * as React from "react";
import { Loader2, Search, X } from "lucide-react";
import { cn } from "@/utils/cn";

export interface OrgSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  placeholder: string;
  ariaLabel: string;
  isUpdating?: boolean;
  className?: string;
  inputClassName?: string;
}

/**
 * Shared accessible search text input for organization list pages.
 * Keeps mobile height/width non-collapsing (`flex-none w-full`) and guarantees
 * a minimum readable width on tablet/desktop (`sm:flex-1 sm:min-w-[260px] sm:max-w-md`).
 */
export function OrgSearchInput({
  value,
  onChange,
  onClear,
  placeholder,
  ariaLabel,
  isUpdating = false,
  className,
  inputClassName,
}: OrgSearchInputProps) {
  return (
    <div
      className={cn(
        "relative flex-none w-full sm:w-auto sm:flex-1 sm:min-w-[260px] sm:max-w-md",
        className,
      )}
    >
      <Search
        className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        type="text"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "relative z-0 flex h-9 w-full min-w-0 rounded-md border border-input bg-background pl-9 pr-12 py-1 text-sm text-foreground shadow-sm transition-colors",
          "placeholder:text-muted-foreground",
          "hover:border-muted-foreground/50",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring",
          inputClassName,
        )}
      />
      {isUpdating && (
        <Loader2
          className={cn(
            "pointer-events-none absolute top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground",
            value ? "right-8" : "right-3",
          )}
          aria-hidden="true"
        />
      )}
      {value && (
        <button
          type="button"
          onClick={onClear}
          className="absolute right-2.5 top-1/2 z-10 -translate-y-1/2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
          aria-label="Clear search"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
