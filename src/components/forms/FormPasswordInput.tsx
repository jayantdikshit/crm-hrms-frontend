"use client";

import * as React from "react";
import { useFormContext, Controller } from "react-hook-form";
import { cn } from "@/utils/cn";
import { Eye, EyeOff } from "lucide-react";

interface FormPasswordInputProps {
  name: string;
  label?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}

/**
 * FormPasswordInput – RHF-integrated password field with show/hide toggle.
 */
export function FormPasswordInput({
  name,
  label,
  placeholder = "Enter password",
  required,
  disabled,
}: FormPasswordInputProps) {
  const [showPassword, setShowPassword] = React.useState(false);
  const {
    control,
    formState: { errors },
  } = useFormContext();

  const error = errors[name];
  const errorMessage = error?.message ? String(error.message) : undefined;
  const inputId = `password-${name}`;
  const errorId = `${inputId}-error`;

  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <div className="flex flex-col gap-1.5">
          {label && (
            <label
              htmlFor={inputId}
              className="text-sm font-medium text-foreground leading-none"
            >
              {label}
              {required && (
                <span className="text-destructive ml-1" aria-hidden="true">
                  *
                </span>
              )}
            </label>
          )}
          <div className="relative">
            <input
              {...field}
              id={inputId}
              type={showPassword ? "text" : "password"}
              placeholder={placeholder}
              disabled={disabled}
              value={field.value ?? ""}
              aria-invalid={!!error}
              aria-describedby={errorMessage ? errorId : undefined}
              className={cn(
                "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 pr-10 text-sm shadow-sm transition-colors",
                "placeholder:text-muted-foreground",
                "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                "disabled:cursor-not-allowed disabled:opacity-50",
                errorMessage && "border-destructive focus-visible:ring-destructive"
              )}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              aria-label={showPassword ? "Hide password" : "Show password"}
              tabIndex={-1}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {errorMessage && (
            <p
              id={errorId}
              className="text-xs text-destructive flex items-center gap-1"
              role="alert"
            >
              <span aria-hidden="true">⚠</span> {errorMessage}
            </p>
          )}
        </div>
      )}
    />
  );
}
