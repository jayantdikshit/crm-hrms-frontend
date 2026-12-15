"use client";

import * as React from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { cn } from "@/utils/cn";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";

export interface AsyncCrmLookupPage<T> {
  items: T[];
  hasMore: boolean;
}

export interface AsyncCrmLookupSelectProps<T> {
  queryKeyPrefix: string;
  value: string;
  onChange: (id: string, item?: T | null) => void;
  fetchPage: (params: {
    page: number;
    limit: number;
    search: string;
  }) => Promise<AsyncCrmLookupPage<T>>;
  getOptionValue: (item: T) => string;
  getOptionLabel: (item: T) => string;
  getOptionSubLabel?: (item: T) => string | undefined;
  selectedLabel?: string;
  label?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowClear?: boolean;
  required?: boolean;
  disabled?: boolean;
  enabled?: boolean;
  pageSize?: number;
  className?: string;
  ariaLabel?: string;
}

export function AsyncCrmLookupSelect<T>({
  queryKeyPrefix,
  value,
  onChange,
  fetchPage,
  getOptionValue,
  getOptionLabel,
  getOptionSubLabel,
  selectedLabel,
  label,
  placeholder = "Select an option...",
  searchPlaceholder = "Type to search...",
  emptyText = "No matching records found.",
  allowClear = true,
  required = false,
  disabled = false,
  enabled = true,
  pageSize = 25,
  className,
  ariaLabel,
}: AsyncCrmLookupSelectProps<T>) {
  const [open, setOpen] = React.useState(false);
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch] = useDebouncedValue(
    searchInput,
    ORG_SEARCH_DEBOUNCE_MS,
    { normalize: normalizeSearchTerm },
  );
  const [cachedLabel, setCachedLabel] = React.useState<string>("");
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isError,
  } = useInfiniteQuery({
    queryKey: ["crm-lookup", queryKeyPrefix, debouncedSearch, pageSize],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      fetchPage({
        page: Number(pageParam) || 1,
        limit: pageSize,
        search: debouncedSearch,
      }),
    getNextPageParam: (lastPage, allPages) =>
      lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: enabled && open,
    staleTime: 30_000,
  });

  const options = React.useMemo(() => {
    const map = new Map<string, T>();
    for (const page of data?.pages ?? []) {
      for (const item of page.items) {
        const key = getOptionValue(item);
        if (key && !map.has(key)) {
          map.set(key, item);
        }
      }
    }
    return Array.from(map.values());
  }, [data?.pages, getOptionValue]);

  const matchedInLoaded = React.useMemo(
    () => options.find((item) => getOptionValue(item) === value),
    [options, getOptionValue, value],
  );

  React.useEffect(() => {
    if (!value) {
      setCachedLabel("");
      return;
    }
    if (matchedInLoaded) {
      setCachedLabel(getOptionLabel(matchedInLoaded));
    }
  }, [value, matchedInLoaded, getOptionLabel]);

  const displayLabel = value
    ? (matchedInLoaded ? getOptionLabel(matchedInLoaded) : selectedLabel || cachedLabel || value)
    : placeholder;

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      {label && (
        <label className="block text-xs font-medium text-foreground mb-1">
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          aria-label={ariaLabel || label || placeholder}
          aria-expanded={open}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          className={cn(
            "flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-1.5 text-xs text-left focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50",
            !value ? "text-muted-foreground" : "text-foreground",
          )}
        >
          <span className="truncate pr-6">{displayLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        </button>
        {allowClear && value && !disabled && (
          <button
            type="button"
            aria-label="Clear selection"
            onClick={(e) => {
              e.stopPropagation();
              setCachedLabel("");
              onChange("", null);
            }}
            className="absolute right-7 p-0.5 rounded hover:bg-muted text-muted-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[220px] rounded-md border border-border bg-popover text-popover-foreground shadow-lg">
          <div className="p-1.5 border-b border-border flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-56 overflow-y-auto p-1">
            {allowClear && (
              <button
                type="button"
                onClick={() => {
                  setCachedLabel("");
                  onChange("", null);
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between rounded px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted text-left"
              >
                <span>{placeholder}</span>
              </button>
            )}
            {isLoading ? (
              <div className="py-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
              </div>
            ) : isError ? (
              <div className="py-3 px-2 text-xs text-destructive text-center">
                Failed to load options.
              </div>
            ) : options.length === 0 ? (
              <div className="py-4 px-2 text-xs text-muted-foreground text-center">
                {emptyText}
              </div>
            ) : (
              options.map((item) => {
                const optVal = getOptionValue(item);
                const optLabel = getOptionLabel(item);
                const subLabel = getOptionSubLabel?.(item);
                const isSelected = optVal === value;
                return (
                  <button
                    key={optVal}
                    type="button"
                    onClick={() => {
                      setCachedLabel(optLabel);
                      onChange(optVal, item);
                      setOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs text-left hover:bg-muted",
                      isSelected && "bg-primary/10 font-semibold text-primary",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{optLabel}</div>
                      {subLabel && (
                        <div className="text-[10px] text-muted-foreground truncate">
                          {subLabel}
                        </div>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
            {hasNextPage && (
              <button
                type="button"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
                className="w-full mt-1 py-1.5 text-[11px] font-medium text-primary hover:bg-primary/5 rounded border border-border/60"
              >
                {isFetchingNextPage ? "Loading more..." : "Load more..."}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
