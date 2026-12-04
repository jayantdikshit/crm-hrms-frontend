import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/utils/cn";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
  label?: string;
  description?: string;
  required?: boolean;
  optional?: boolean;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, label, description, required, optional, id, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id || generatedId;
    const errorId = `${textareaId}-error`;
    const descId = `${textareaId}-desc`;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={textareaId}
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
        <textarea
          id={textareaId}
          ref={ref}
          aria-invalid={Boolean(error)}
          aria-describedby={
            [error ? errorId : null, description ? descId : null]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className={cn(
            "flex min-h-[88px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors",
            "placeholder:text-muted-foreground",
            "hover:border-muted-foreground/50",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring",
            "disabled:cursor-not-allowed disabled:bg-muted/40 disabled:opacity-60",
            error &&
              "border-destructive hover:border-destructive focus-visible:border-destructive focus-visible:ring-destructive/25",
            className
          )}
          {...props}
        />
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
Textarea.displayName = "Textarea";

export { Textarea };
