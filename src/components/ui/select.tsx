import * as React from "react";
import { AlertCircle, ChevronDown } from "lucide-react";
import { cn } from "@/utils/cn";

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options?: SelectOption[];
  error?: string;
  label?: string;
  description?: string;
  required?: boolean;
  optional?: boolean;
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      options = [],
      error,
      label,
      description,
      required,
      optional,
      id,
      children,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;
    const errorId = `${selectId}-error`;
    const descId = `${selectId}-desc`;

    return (
      <div className="flex w-full flex-col gap-1.5">
        {label && (
          <label
            htmlFor={selectId}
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
          <p id={descId} className="text-xs text-muted-foreground">
            {description}
          </p>
        )}
        <div className="relative">
          <select
            id={selectId}
            ref={ref}
            aria-invalid={Boolean(error)}
            aria-describedby={
              [error ? errorId : null, description ? descId : null]
                .filter(Boolean)
                .join(" ") || undefined
            }
            className={cn(
              "flex h-9 w-full appearance-none rounded-md border border-input bg-background pl-3 pr-9 py-1 text-sm shadow-sm transition-colors",
              "hover:border-muted-foreground/50",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring",
              "disabled:cursor-not-allowed disabled:bg-muted/40 disabled:opacity-60",
              error &&
                "border-destructive hover:border-destructive focus-visible:border-destructive focus-visible:ring-destructive/25",
              className
            )}
            {...props}
          >
            {children
              ? children
              : options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
        {error && (
          <p
            id={errorId}
            className="text-xs font-medium text-destructive flex items-start gap-1.5 leading-snug"
            role="alert"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  }
);
Select.displayName = "Select";

export { Select };
