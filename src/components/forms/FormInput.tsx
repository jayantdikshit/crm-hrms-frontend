"use client";

import * as React from "react";
import { useFormContext, Controller } from "react-hook-form";
import { Input, type InputProps } from "@/components/ui/input";

interface FormInputProps extends Omit<InputProps, "error"> {
  name: string;
}

/**
 * FormInput – React Hook Form integrated input.
 * Must be used inside a <Form> component (react-hook-form's FormProvider).
 */
export function FormInput({ name, id, ...props }: FormInputProps) {
  const {
    control,
    formState: { errors },
  } = useFormContext();

  const error = errors[name];
  const errorMessage = error?.message
    ? String(error.message)
    : undefined;

  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <Input
          id={id || `field-${name}`}
          {...props}
          {...field}
          value={field.value ?? ""}
          error={errorMessage}
        />
      )}
    />
  );
}
