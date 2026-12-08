"use client";

import * as React from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  RefreshCw,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OrgSearchInput } from "@/features/hr/shared/components/OrgSearchInput";
import {
  getEmployeeFullName,
  getEmployeeInitials,
} from "@/features/hr/employees/directoryHelpers";
import type { Employee } from "@/features/hr/employees/types";
import { cn } from "@/utils/cn";

export interface DocumentEmployeeDirectoryProps {
  employees: Employee[];
  totalEmployeesCount: number;
  headerLabel: string;
  empPage: number;
  totalEmpPages: number;
  onPageChange: (page: number) => void;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  selectedEmployeeId: string;
  selectedEmployee: Employee | null;
  onSelectEmployee: (employee: Employee) => void;
  mobilePickerOpen: boolean;
  onMobilePickerOpenChange: (open: boolean) => void;
}

function EmployeeDirectoryListBody({
  employees,
  empPage,
  totalEmpPages,
  onPageChange,
  searchValue,
  onClearSearch,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  selectedEmployeeId,
  onSelectEmployee,
}: Pick<
  DocumentEmployeeDirectoryProps,
  | "employees"
  | "empPage"
  | "totalEmpPages"
  | "onPageChange"
  | "searchValue"
  | "onClearSearch"
  | "isLoading"
  | "isError"
  | "errorMessage"
  | "onRetry"
  | "selectedEmployeeId"
  | "onSelectEmployee"
>) {
  if (isLoading && employees.length === 0) {
    return (
      <div className="p-3 space-y-2" aria-busy="true">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-md border border-border/60 px-3 py-2.5 space-y-1.5 animate-pulse"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-3.5 w-28 rounded bg-muted" />
              <div className="h-3 w-14 rounded bg-muted" />
            </div>
            <div className="h-3 w-40 rounded bg-muted/70" />
          </div>
        ))}
      </div>
    );
  }

  if (isError && employees.length === 0) {
    return (
      <div className="px-4 py-8 text-center space-y-2.5">
        <AlertCircle
          className="h-5 w-5 text-destructive mx-auto"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">
            Unable to load employee directory
          </p>
          <p className="text-[11px] text-muted-foreground">
            {errorMessage || "Check your connection and try again."}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRetry}
          className="h-7 text-xs gap-1"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
        </Button>
      </div>
    );
  }

  if (employees.length === 0) {
    const hasSearch = searchValue.trim().length > 0;
    return (
      <div className="px-4 py-8 text-center space-y-2.5">
        <Users
          className="h-5 w-5 text-muted-foreground mx-auto"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">
            {hasSearch
              ? "No employees match your search"
              : "No employees found"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {hasSearch
              ? "Try a different name, employee code, or email address."
              : "Add employees in the directory to manage their documents."}
          </p>
        </div>
        {hasSearch && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClearSearch}
            className="h-7 text-xs"
          >
            Clear search
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      <div
        role="listbox"
        aria-label="Employee directory"
        className="divide-y divide-border/50"
      >
        {employees.map((emp) => {
          const isSelected = emp.id === selectedEmployeeId;
          const fullName = getEmployeeFullName(emp.firstName, emp.lastName);

          return (
            <button
              key={emp.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => onSelectEmployee(emp)}
              className={cn(
                "w-full text-left px-4 py-3 transition-all flex flex-col gap-1 border-l-2",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset",
                isSelected
                  ? "border-l-primary bg-primary/8 shadow-sm"
                  : "border-l-transparent hover:bg-muted/50 hover:border-l-muted-foreground/20",
              )}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span
                  className={cn(
                    "text-sm truncate",
                    isSelected
                      ? "font-bold text-foreground"
                      : "font-semibold text-foreground",
                  )}
                  title={fullName}
                >
                  {fullName}
                </span>
                <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                  {emp.employeeCode}
                </span>
              </div>
              <span className="text-xs text-muted-foreground truncate" title={emp.workEmail}>
                {emp.workEmail}
              </span>
            </button>
          );
        })}
      </div>

      {totalEmpPages > 1 && (
        <div className="px-4 py-2.5 border-t border-border/60 bg-muted/20 flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-medium">
            Page {empPage} of {totalEmpPages}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={empPage <= 1}
              onClick={() => onPageChange(Math.max(1, empPage - 1))}
              className="h-7 px-2.5 text-xs gap-1"
              aria-label="Previous employee page"
            >
              <ChevronLeft className="h-3 w-3" aria-hidden="true" />
              Prev
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={empPage >= totalEmpPages}
              onClick={() =>
                onPageChange(Math.min(totalEmpPages, empPage + 1))
              }
              className="h-7 px-2.5 text-xs gap-1"
              aria-label="Next employee page"
            >
              Next
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export function DocumentEmployeeDirectory(
  props: DocumentEmployeeDirectoryProps,
) {
  const {
    headerLabel,
    searchValue,
    onSearchChange,
    onClearSearch,
    isFetching,
    selectedEmployee,
    mobilePickerOpen,
    onMobilePickerOpenChange,
  } = props;

  return (
    <>
      {/* Desktop & Tablet Compact Directory Panel */}
      <Card className="hidden md:block border-border bg-card shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 space-y-2.5 bg-muted/10">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{headerLabel}</span>
            </h2>
          </div>
          <OrgSearchInput
            value={searchValue}
            onChange={onSearchChange}
            onClear={onClearSearch}
            placeholder="Search name, code, or email..."
            ariaLabel="Search employees by name, code, or email"
            isUpdating={isFetching}
            className="sm:w-full sm:min-w-0 sm:max-w-none"
            inputClassName="h-9 text-xs"
          />
        </div>
        <EmployeeDirectoryListBody {...props} />
      </Card>

      {/* Mobile Searchable Employee Selector */}
      <Card className="md:hidden border-border bg-card shadow-sm overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-3 bg-muted/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center shrink-0">
              {selectedEmployee
                ? getEmployeeInitials(
                    selectedEmployee.firstName,
                    selectedEmployee.lastName,
                  )
                : "?"}
            </div>
            <div className="min-w-0">
              {selectedEmployee ? (
                <>
                  <p className="text-xs font-semibold text-foreground truncate">
                    {getEmployeeFullName(
                      selectedEmployee.firstName,
                      selectedEmployee.lastName,
                    )}{" "}
                    <span className="font-mono font-normal text-muted-foreground">
                      · {selectedEmployee.employeeCode}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {selectedEmployee.workEmail}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold text-foreground">
                    Select an employee
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {headerLabel} available
                  </p>
                </>
              )}
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onMobilePickerOpenChange(!mobilePickerOpen)}
            aria-expanded={mobilePickerOpen}
            className="h-9 px-3 text-xs gap-1 shrink-0"
          >
            {mobilePickerOpen ? (
              <>
                Hide <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                {selectedEmployee ? "Switch" : "Browse"}{" "}
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </Button>
        </div>

        {mobilePickerOpen && (
          <div className="border-t border-border/60">
            <div className="p-3 bg-muted/20 border-b border-border/50">
              <OrgSearchInput
                value={searchValue}
                onChange={onSearchChange}
                onClear={onClearSearch}
                placeholder="Search name, code, or email..."
                ariaLabel="Search employees by name, code, or email"
                isUpdating={isFetching}
                inputClassName="h-9 text-xs"
              />
            </div>
            <EmployeeDirectoryListBody {...props} />
          </div>
        )}
      </Card>
    </>
  );
}
