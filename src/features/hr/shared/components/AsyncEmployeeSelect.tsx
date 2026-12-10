"use client";

import * as React from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { useAuth } from "@/hooks/useAuth";
import { resolveEmployeeLookupScope } from "@/lib/workspace/workspaceState";
import {
  ORG_SEARCH_DEBOUNCE_MS,
  normalizeSearchTerm,
  useDebouncedValue,
} from "@/hooks/useDebouncedValue";
import {
  EMPLOYEES_LOOKUP_DEFAULT_LIMIT,
  employeeKeys,
  getEmployeeById,
  lookupEmployees,
} from "@/features/hr/employees/employeesService";
import type {
  EmployeeLookupItem,
  EmployeeLookupPurpose,
  EmploymentStatus,
  LookupEmployeesQueryParams,
} from "@/features/hr/employees/types";
import { ORG_LOOKUP_STALE_TIME_MS } from "@/features/hr/shared/orgQueryParams";

import {
  dedupeEmployeeLookupPages,
  formatEmployeeLookupLabel,
  type SelectableEmployeeSummary,
} from "./asyncEmployeeSelectUtils";

export {
  dedupeEmployeeLookupPages,
  formatEmployeeLookupLabel,
  type SelectableEmployeeSummary,
};

export interface AsyncEmployeeSelectProps {
  value: string;
  onChange: (
    employeeId: string,
    employee?: EmployeeLookupItem | null,
  ) => void;
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
  enabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowClear?: boolean;
  autoSelectFirst?: boolean;
  employmentStatuses?: EmploymentStatus[];
  excludeEmployeeId?: string;
  departmentId?: string;
  unlinkedOnly?: boolean;
  purpose?: EmployeeLookupPurpose;
  canResolveById?: boolean;
  pageSize?: number;
  fallbackEmployee?: SelectableEmployeeSummary | null;
  dropdownPlacement?: "bottom" | "top";
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  searchAriaLabel?: string;
  id?: string;
}

export function AsyncEmployeeSelect({
  value,
  onChange,
  label,
  description,
  error,
  required = false,
  optional = false,
  disabled = false,
  enabled = true,
  placeholder = "Select Employee...",
  searchPlaceholder = "Search by name, code, or email...",
  emptyText = "No matching employees found.",
  allowClear = true,
  autoSelectFirst = false,
  employmentStatuses,
  excludeEmployeeId,
  departmentId,
  unlinkedOnly,
  purpose,
  canResolveById = true,
  pageSize = EMPLOYEES_LOOKUP_DEFAULT_LIMIT,
  fallbackEmployee = null,
  dropdownPlacement = "bottom",
  className,
  triggerClassName,
  ariaLabel,
  searchAriaLabel = "Search employees",
  id,
}: AsyncEmployeeSelectProps) {
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const lookupScope = resolveEmployeeLookupScope({
    purpose: purpose ?? "directory",
    hasPermission,
    hasAnyPermission,
  });

  const generatedId = React.useId();
  const controlId = id || generatedId;
  const listboxId = `${controlId}-listbox`;

  const containerRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [cachedSelected, setCachedSelected] =
    React.useState<EmployeeLookupItem | null>(null);

  const [debouncedSearch, setImmediateSearch] = useDebouncedValue(
    searchText,
    ORG_SEARCH_DEBOUNCE_MS,
    { normalize: normalizeSearchTerm },
  );

  const baseLookupParams = React.useMemo<
    Omit<LookupEmployeesQueryParams, "page">
  >(
    () => ({
      limit: pageSize,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(employmentStatuses && employmentStatuses.length > 0
        ? { employmentStatuses }
        : {}),
      ...(excludeEmployeeId ? { excludeEmployeeId } : {}),
      ...(departmentId ? { departmentId } : {}),
      ...(unlinkedOnly !== undefined ? { unlinkedOnly } : {}),
      ...(purpose ? { purpose } : {}),
    }),
    [
      pageSize,
      debouncedSearch,
      employmentStatuses,
      excludeEmployeeId,
      departmentId,
      unlinkedOnly,
      purpose,
    ],
  );

  const shouldQueryLookup =
    enabled && !disabled && (isOpen || (autoSelectFirst && !value));

  const {
    data: lookupPages,
    isLoading,
    isFetching,
    isFetchingNextPage,
    isError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: [
      ...employeeKeys.lookup(
        { ...baseLookupParams, page: 1 },
        user?.id ?? null,
        lookupScope,
      ),
      "infinite",
    ] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      lookupEmployees(
        {
          ...baseLookupParams,
          page: pageParam,
        },
        { signal },
      ),
    getNextPageParam: (lastPage) => {
      const currentPage = lastPage.meta.page ?? 1;
      const totalPages = lastPage.meta.totalPages ?? 0;
      const hasMore =
        typeof lastPage.meta.hasNextPage === "boolean"
          ? lastPage.meta.hasNextPage
          : currentPage < totalPages;
      return hasMore ? currentPage + 1 : undefined;
    },
    enabled: shouldQueryLookup,
    staleTime: lookupScope === "team" ? 30_000 : ORG_LOOKUP_STALE_TIME_MS,
    refetchOnWindowFocus: lookupScope === "team",
  });

  const options = React.useMemo(
    () => dedupeEmployeeLookupPages((lookupPages?.pages ?? []).map((p) => p.data)),
    [lookupPages?.pages],
  );

  const totalMatching = lookupPages?.pages?.[0]?.meta?.total ?? options.length;

  React.useEffect(() => {
    if (!value) {
      setCachedSelected(null);
      return;
    }
    const matched = options.find((item) => item.id === value);
    if (matched) {
      setCachedSelected(matched);
    }
  }, [value, options]);

  React.useEffect(() => {
    if (autoSelectFirst && enabled && !value && options[0]) {
      onChange(options[0].id, options[0]);
    }
  }, [autoSelectFirst, enabled, value, options, onChange]);

  const matchedInList = React.useMemo(
    () => (value ? options.find((item) => item.id === value) ?? null : null),
    [value, options],
  );

  const hasLocalSelectedMatch = Boolean(
    matchedInList ||
      (cachedSelected && cachedSelected.id === value) ||
      (fallbackEmployee && fallbackEmployee.id === value),
  );

  const { data: resolvedById } = useQuery({
    queryKey: employeeKeys.detail(value || "__none__"),
    queryFn: ({ signal }) => getEmployeeById(value, { signal }),
    enabled: canResolveById && Boolean(value) && enabled && !hasLocalSelectedMatch,
    staleTime: ORG_LOOKUP_STALE_TIME_MS,
    retry: false,
  });

  const selectedSummary: SelectableEmployeeSummary | null = React.useMemo(() => {
    if (!value) return null;
    if (matchedInList) return matchedInList;
    if (cachedSelected && cachedSelected.id === value) return cachedSelected;
    if (fallbackEmployee && fallbackEmployee.id === value) {
      return fallbackEmployee;
    }
    if (resolvedById && resolvedById.id === value) {
      return resolvedById;
    }
    return null;
  }, [value, matchedInList, cachedSelected, fallbackEmployee, resolvedById]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  React.useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 0);
      return () => clearTimeout(timer);
    } else {
      setSearchText("");
      setImmediateSearch("");
    }
  }, [isOpen, setImmediateSearch]);

  const handleSelectOption = (emp: EmployeeLookupItem | null) => {
    if (emp) {
      setCachedSelected(emp);
      onChange(emp.id, emp);
    } else {
      setCachedSelected(null);
      onChange("", null);
    }
    setIsOpen(false);
  };

  const displayLabel = selectedSummary
    ? formatEmployeeLookupLabel(selectedSummary)
    : value
      ? `Employee (${value.slice(-6)})`
      : placeholder;

  return (
    <div ref={containerRef} className={cn("relative flex w-full flex-col gap-1.5", className)}>
      {label && (
        <label
          htmlFor={controlId}
          className="text-sm font-medium text-foreground leading-snug"
        >
          {label}
          {required && (
            <span className="text-destructive ml-1" aria-hidden="true">
              *
            </span>
          )}
          {!required && optional && (
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
              (Optional)
            </span>
          )}
        </label>
      )}
      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}

      {/* Hidden native input keeps native <form required> constraint validation working */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      )}

      <div className="relative">
        <button
          id={controlId}
          type="button"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          aria-label={ariaLabel || label || placeholder}
          aria-invalid={Boolean(error)}
          disabled={disabled}
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1 text-left text-xs shadow-sm transition-colors",
            "hover:border-muted-foreground/50",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring",
            "disabled:cursor-not-allowed disabled:bg-muted/40 disabled:opacity-60",
            error &&
              "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
            !value && "text-muted-foreground",
            triggerClassName,
          )}
        >
          <span className="truncate">{displayLabel}</span>
          <span className="flex items-center gap-1 shrink-0">
            {allowClear && value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear selected employee"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectOption(null);
                }}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            )}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 text-muted-foreground transition-transform",
                isOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </span>
        </button>

        {isOpen && (
          <div
            className={cn(
              "absolute left-0 right-0 z-50 min-w-[260px] rounded-md border border-border bg-popover text-popover-foreground shadow-lg",
              dropdownPlacement === "top"
                ? "bottom-full mb-1"
                : "top-full mt-1",
            )}
          >
            <div className="border-b border-border p-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchAriaLabel}
                  className="flex h-8 w-full rounded-md border border-input bg-background pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
                {isFetching && (
                  <Loader2
                    className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>

            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel || label || "Employee options"}
              className="max-h-60 overflow-y-auto p-1"
            >
              {allowClear && (
                <button
                  type="button"
                  role="option"
                  aria-selected={value === ""}
                  onClick={() => handleSelectOption(null)}
                  className={cn(
                    "flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs transition-colors",
                    value === ""
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <span>{placeholder}</span>
                  {value === "" && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              )}

              {isLoading ? (
                <div className="flex items-center justify-center gap-2 py-5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Loading employees...</span>
                </div>
              ) : isError ? (
                <div className="flex flex-col items-center gap-2 py-4 px-2 text-center text-xs text-destructive">
                  <div className="flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Unable to load employees.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="rounded border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                  >
                    Retry
                  </button>
                </div>
              ) : options.length === 0 ? (
                <div className="py-5 px-2 text-center text-xs text-muted-foreground">
                  <p>{emptyText}</p>
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchText("");
                        setImmediateSearch("");
                      }}
                      className="mt-1.5 text-[11px] font-medium text-primary hover:underline"
                    >
                      Clear search
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {options.map((emp) => {
                    const isSelected = emp.id === value;
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectOption(emp)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors",
                          isSelected
                            ? "bg-primary/10 text-primary"
                            : "text-foreground hover:bg-accent hover:text-accent-foreground",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">
                            {emp.firstName} {emp.lastName}{" "}
                            <span className="font-mono text-[11px] text-muted-foreground">
                              ({emp.employeeCode})
                            </span>
                          </div>
                          {emp.workEmail && (
                            <div className="truncate text-[10px] text-muted-foreground">
                              {emp.workEmail}
                            </div>
                          )}
                        </div>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                        )}
                      </button>
                    );
                  })}

                  {hasNextPage && (
                    <div className="border-t border-border mt-1 pt-1 px-1 pb-0.5">
                      <button
                        type="button"
                        disabled={isFetchingNextPage}
                        onClick={() => void fetchNextPage()}
                        className="flex w-full items-center justify-center gap-1.5 rounded py-1.5 text-[11px] font-medium text-primary hover:bg-accent disabled:opacity-50"
                      >
                        {isFetchingNextPage ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Loading more...</span>
                          </>
                        ) : (
                          <span>
                            Load more (Showing {options.length} of{" "}
                            {totalMatching.toLocaleString()})
                          </span>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="text-xs font-medium text-destructive">{error}</p>
      )}
    </div>
  );
}
