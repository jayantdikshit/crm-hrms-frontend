import { z } from "zod";
import { normalizeSearchTerm } from "@/hooks/useDebouncedValue";
import { toIsoCalendarDate } from "@/features/hr/salary/salaryAssignmentValidation";
import type {
  SalaryComponentItem,
  SalaryStructureDetail,
} from "@/features/hr/salary/types";

export const SALARY_COMPONENT_TYPES = [
  "EARNING",
  "EMPLOYEE_DEDUCTION",
  "EMPLOYER_CONTRIBUTION",
] as const;

export const SALARY_COMPONENT_SORT_FIELDS = [
  "name",
  "code",
  "type",
  "calculationType",
  "isActive",
  "createdAt",
] as const;

export const SALARY_STRUCTURE_BASES = ["CTC", "GROSS"] as const;
export const SALARY_STRUCTURE_FREQUENCIES = ["MONTHLY", "ANNUAL"] as const;
export const STRUCTURE_COMPONENT_CALCULATION_TYPES = [
  "FIXED",
  "PERCENTAGE",
  "BALANCE",
] as const;
export const STRUCTURE_COMPONENT_PERCENTAGE_BASES = [
  "BASIC",
  "GROSS_SALARY",
] as const;

export const SALARY_STRUCTURE_SORT_FIELDS = [
  "name",
  "code",
  "salaryBasis",
  "salaryFrequency",
  "salaryAmount",
  "isActive",
  "createdAt",
] as const;

export const EMPLOYEE_SALARY_SORT_FIELDS = [
  "effectiveFrom",
  "createdAt",
] as const;

export const SALARY_COMPONENT_NAME_MIN = 2;
export const SALARY_COMPONENT_NAME_MAX = 100;
export const SALARY_COMPONENT_CODE_MIN = 2;
export const SALARY_COMPONENT_CODE_MAX = 50;
export const SALARY_DESCRIPTION_MAX = 500;
export const SALARY_CODE_REGEX = /^[A-Z0-9_-]+$/;
export const MONGO_OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const optionalTrimmedDescription = z
  .string()
  .trim()
  .max(
    SALARY_DESCRIPTION_MAX,
    `Description cannot exceed ${SALARY_DESCRIPTION_MAX} characters`,
  )
  .optional()
  .default("");

export const SalaryComponentFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(
        SALARY_COMPONENT_NAME_MIN,
        `Component name must be at least ${SALARY_COMPONENT_NAME_MIN} characters`,
      )
      .max(
        SALARY_COMPONENT_NAME_MAX,
        `Component name cannot exceed ${SALARY_COMPONENT_NAME_MAX} characters`,
      ),
    code: z
      .string()
      .trim()
      .min(
        SALARY_COMPONENT_CODE_MIN,
        `Component code must be at least ${SALARY_COMPONENT_CODE_MIN} characters`,
      )
      .max(
        SALARY_COMPONENT_CODE_MAX,
        `Component code cannot exceed ${SALARY_COMPONENT_CODE_MAX} characters`,
      )
      .transform((v) => v.toUpperCase())
      .refine(
        (v) => SALARY_CODE_REGEX.test(v),
        "Code must contain only uppercase letters, numbers, underscores, and hyphens",
      ),
    type: z.enum(SALARY_COMPONENT_TYPES),
    isTaxable: z.boolean().default(false),
    isStatutory: z.boolean().default(false),
    description: optionalTrimmedDescription,
  })
  .superRefine((val, ctx) => {
    if (val.code === "GRATUITY") {
      if (val.type !== "EMPLOYER_CONTRIBUTION") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["type"],
          message:
            "GRATUITY component must have type 'EMPLOYER_CONTRIBUTION'.",
        });
      }
      if (!val.isStatutory) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["isStatutory"],
          message: "GRATUITY component must be marked as statutory.",
        });
      }
    }
  });

export type SalaryComponentFormValues = z.infer<typeof SalaryComponentFormSchema>;

export const CreateSalaryComponentSchema = z
  .object({
    name: z.string().trim().min(SALARY_COMPONENT_NAME_MIN).max(SALARY_COMPONENT_NAME_MAX),
    code: z
      .string()
      .trim()
      .min(SALARY_COMPONENT_CODE_MIN)
      .max(SALARY_COMPONENT_CODE_MAX)
      .transform((v) => v.toUpperCase())
      .refine((v) => SALARY_CODE_REGEX.test(v)),
    type: z.enum(SALARY_COMPONENT_TYPES),
    isTaxable: z.boolean().optional(),
    isStatutory: z.boolean().optional(),
    description: z.string().trim().max(SALARY_DESCRIPTION_MAX).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const UpdateSalaryComponentSchema = CreateSalaryComponentSchema.omit({
  isActive: true,
})
  .partial()
  .strict();

export const UpdateSalaryStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export function normalizeSalaryComponentTypeForForm(
  type?: string | null,
): SalaryComponentFormValues["type"] {
  if (type === "DEDUCTION" || type === "EMPLOYEE_DEDUCTION") {
    return "EMPLOYEE_DEDUCTION";
  }
  if (type === "EMPLOYER_CONTRIBUTION") {
    return "EMPLOYER_CONTRIBUTION";
  }
  return "EARNING";
}

export function getSalaryComponentFormDefaults(
  item?: Pick<
    SalaryComponentItem,
    "name" | "code" | "type" | "isTaxable" | "isStatutory" | "description"
  > | null,
): SalaryComponentFormValues {
  if (!item) {
    return {
      name: "",
      code: "",
      type: "EARNING",
      isTaxable: false,
      isStatutory: false,
      description: "",
    };
  }
  const normalizedCode = (item.code ?? "").toUpperCase();
  return {
    name: item.name ?? "",
    code: normalizedCode,
    type: normalizeSalaryComponentTypeForForm(item.type),
    isTaxable: Boolean(item.isTaxable),
    isStatutory:
      normalizedCode === "GRATUITY" ? true : Boolean(item.isStatutory),
    description: item.description ?? "",
  };
}

export function buildCreateSalaryComponentPayload(
  values: SalaryComponentFormValues,
) {
  const parsed = SalaryComponentFormSchema.parse(values);
  return CreateSalaryComponentSchema.parse({
    name: parsed.name,
    code: parsed.code,
    type: parsed.type,
    isTaxable: parsed.isTaxable,
    isStatutory: parsed.isStatutory,
    ...(parsed.description ? { description: parsed.description } : {}),
  });
}

export function buildUpdateSalaryComponentPayload(
  values: SalaryComponentFormValues,
) {
  const parsed = SalaryComponentFormSchema.parse(values);
  return UpdateSalaryComponentSchema.parse({
    name: parsed.name,
    code: parsed.code,
    type: parsed.type,
    isTaxable: parsed.isTaxable,
    isStatutory: parsed.isStatutory,
    description: parsed.description,
  });
}

// ── Salary Structure Schemas ────────────────────────────────────────────────

const optionalFinitePositiveNumber = z.preprocess((v) => {
  if (v === "" || v === null || v === undefined) return undefined;
  const num = Number(v);
  return Number.isNaN(num) ? NaN : num;
}, z.number().finite().optional());

export const SalaryStructureComponentLineSchema = z
  .object({
    componentId: z
      .string()
      .trim()
      .regex(MONGO_OBJECT_ID_REGEX, "Select a valid salary component"),
    calculationType: z.enum(STRUCTURE_COMPONENT_CALCULATION_TYPES),
    amount: optionalFinitePositiveNumber,
    percentage: optionalFinitePositiveNumber,
    percentageOf: z
      .union([z.enum(STRUCTURE_COMPONENT_PERCENTAGE_BASES), z.literal("")])
      .optional(),
  })
  .superRefine((line, ctx) => {
    if (line.calculationType === "FIXED") {
      if (
        line.amount === undefined ||
        !Number.isFinite(line.amount) ||
        line.amount < 0.01
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["amount"],
          message: "Fixed amount must be greater than 0 (min 0.01)",
        });
      }
    } else if (line.calculationType === "PERCENTAGE") {
      if (
        line.percentage === undefined ||
        !Number.isFinite(line.percentage) ||
        line.percentage < 0.01 ||
        line.percentage > 100
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["percentage"],
          message: "Percentage must be between 0.01 and 100",
        });
      }
      if (!line.percentageOf) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["percentageOf"],
          message: "Select percentage basis (BASIC or GROSS_SALARY)",
        });
      }
    }
  });

const salaryAmountSchema = z.coerce
  .number({ invalid_type_error: "Salary amount must be a valid number" })
  .finite("Salary amount must be a finite number")
  .min(1, "Salary amount must be at least 1")
  .refine(
    (val) => Math.round(val * 100) === val * 100,
    "Salary amount supports at most 2 decimal places",
  );

export const SalaryStructureFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(
        SALARY_COMPONENT_NAME_MIN,
        `Structure name must be at least ${SALARY_COMPONENT_NAME_MIN} characters`,
      )
      .max(
        SALARY_COMPONENT_NAME_MAX,
        `Structure name cannot exceed ${SALARY_COMPONENT_NAME_MAX} characters`,
      ),
    code: z
      .string()
      .trim()
      .min(
        SALARY_COMPONENT_CODE_MIN,
        `Structure code must be at least ${SALARY_COMPONENT_CODE_MIN} characters`,
      )
      .max(
        SALARY_COMPONENT_CODE_MAX,
        `Structure code cannot exceed ${SALARY_COMPONENT_CODE_MAX} characters`,
      )
      .transform((v) => v.toUpperCase())
      .refine(
        (v) => SALARY_CODE_REGEX.test(v),
        "Code must contain only uppercase letters, numbers, underscores, and hyphens",
      ),
    description: optionalTrimmedDescription,
    salaryBasis: z.enum(SALARY_STRUCTURE_BASES),
    salaryFrequency: z.enum(SALARY_STRUCTURE_FREQUENCIES),
    salaryAmount: salaryAmountSchema,
    components: z
      .array(SalaryStructureComponentLineSchema)
      .min(1, "Add at least one salary component line item"),
  })
  .superRefine((val, ctx) => {
    const seen = new Map<string, number>();
    let balanceCount = 0;

    val.components.forEach((line, idx) => {
      if (line.componentId) {
        const firstIdx = seen.get(line.componentId);
        if (firstIdx !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["components", idx, "componentId"],
            message: "Duplicate component in structure",
          });
        } else {
          seen.set(line.componentId, idx);
        }
      }
      if (line.calculationType === "BALANCE") {
        balanceCount += 1;
        if (balanceCount > 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["components", idx, "calculationType"],
            message: "Only one BALANCE component is allowed per structure",
          });
        }
      }
    });
  });

export type SalaryStructureFormValues = z.infer<typeof SalaryStructureFormSchema>;
export type SalaryStructureLineFormValues = z.infer<
  typeof SalaryStructureComponentLineSchema
>;

export const SalaryStructureComponentPayloadSchema = z
  .object({
    componentId: z.string().regex(MONGO_OBJECT_ID_REGEX),
    calculationType: z.enum(STRUCTURE_COMPONENT_CALCULATION_TYPES),
    amount: z.number().min(0.01).optional(),
    percentage: z.number().min(0.01).max(100).optional(),
    percentageOf: z.enum(STRUCTURE_COMPONENT_PERCENTAGE_BASES).optional(),
  })
  .strict()
  .superRefine((line, ctx) => {
    if (line.calculationType === "FIXED") {
      if (line.amount === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["amount"],
          message: "FIXED component requires amount (> 0)",
        });
      }
      if (line.percentage !== undefined || line.percentageOf !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["percentage"],
          message: "FIXED component must not include percentage or percentageOf",
        });
      }
    } else if (line.calculationType === "PERCENTAGE") {
      if (line.percentage === undefined || line.percentageOf === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["percentageOf"],
          message:
            "PERCENTAGE component requires percentage (0.01-100) and percentageOf (BASIC or GROSS_SALARY)",
        });
      }
      if (line.amount !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["amount"],
          message: "PERCENTAGE component must not include amount",
        });
      }
    } else if (line.calculationType === "BALANCE") {
      if (
        line.amount !== undefined ||
        line.percentage !== undefined ||
        line.percentageOf !== undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["calculationType"],
          message:
            "BALANCE component must not include amount, percentage, or percentageOf",
        });
      }
    }
  });

export const CreateSalaryStructureSchema = z
  .object({
    name: z.string().trim().min(SALARY_COMPONENT_NAME_MIN).max(SALARY_COMPONENT_NAME_MAX),
    code: z
      .string()
      .trim()
      .min(SALARY_COMPONENT_CODE_MIN)
      .max(SALARY_COMPONENT_CODE_MAX)
      .transform((v) => v.toUpperCase())
      .refine((v) => SALARY_CODE_REGEX.test(v)),
    description: z.string().trim().max(SALARY_DESCRIPTION_MAX).optional(),
    salaryBasis: z.enum(SALARY_STRUCTURE_BASES),
    salaryFrequency: z.enum(SALARY_STRUCTURE_FREQUENCIES),
    salaryAmount: z.number().min(1),
    components: z.array(SalaryStructureComponentPayloadSchema).min(1),
    isActive: z.boolean().optional(),
  })
  .strict();

export const UpdateSalaryStructureSchema = CreateSalaryStructureSchema.omit({
  isActive: true,
})
  .partial()
  .strict();

export const CalculateSalaryStructureSchema = z
  .object({
    salaryBasis: z.enum(SALARY_STRUCTURE_BASES),
    salaryFrequency: z.enum(SALARY_STRUCTURE_FREQUENCIES),
    salaryAmount: z.number().min(1),
    components: z.array(SalaryStructureComponentPayloadSchema).min(1),
    includeDiagnostics: z.boolean().optional(),
  })
  .strict();

export function toStructureComponentPayload(
  line: SalaryStructureLineFormValues,
) {
  if (line.calculationType === "FIXED") {
    return SalaryStructureComponentPayloadSchema.parse({
      componentId: line.componentId,
      calculationType: "FIXED",
      amount: Number(line.amount),
    });
  }
  if (line.calculationType === "PERCENTAGE") {
    return SalaryStructureComponentPayloadSchema.parse({
      componentId: line.componentId,
      calculationType: "PERCENTAGE",
      percentage: Number(line.percentage),
      percentageOf: line.percentageOf,
    });
  }
  return SalaryStructureComponentPayloadSchema.parse({
    componentId: line.componentId,
    calculationType: "BALANCE",
  });
}

export function getSalaryStructureFormDefaults(
  detail?: Pick<
    SalaryStructureDetail,
    | "name"
    | "code"
    | "description"
    | "salaryBasis"
    | "salaryFrequency"
    | "salaryAmount"
    | "components"
  > | null,
): SalaryStructureFormValues {
  if (!detail) {
    return {
      name: "",
      code: "",
      description: "",
      salaryBasis: "CTC",
      salaryFrequency: "MONTHLY",
      salaryAmount: 50000,
      components: [],
    };
  }
  return {
    name: detail.name,
    code: detail.code,
    description: detail.description ?? "",
    salaryBasis: detail.salaryBasis,
    salaryFrequency: detail.salaryFrequency,
    salaryAmount: detail.salaryAmount,
    components: detail.components.map((c) => {
      const isBasic = c.code?.trim().toUpperCase() === "BASIC";
      if (c.calculationType === "FIXED") {
        return {
          componentId: c.componentId,
          calculationType: "FIXED",
          amount: c.amount ?? 0,
        };
      }
      if (c.calculationType === "PERCENTAGE") {
        return {
          componentId: c.componentId,
          calculationType: "PERCENTAGE",
          percentage: c.percentage ?? 0,
          percentageOf: c.percentageOf ?? (isBasic ? "GROSS_SALARY" : "BASIC"),
        };
      }
      return {
        componentId: c.componentId,
        calculationType: "BALANCE",
      };
    }),
  };
}

export interface StructureBusinessRuleIssue {
  rowIndex?: number;
  field?: "calculationType" | "percentageOf";
  message: string;
}

export function validateStructureComponentMasterRules(
  lines: SalaryStructureLineFormValues[],
  masterById: Map<string, Pick<SalaryComponentItem, "code" | "name" | "type">>,
): StructureBusinessRuleIssue[] {
  const issues: StructureBusinessRuleIssue[] = [];
  let hasBasicComponent = false;
  let requiresBasic = false;

  lines.forEach((line, idx) => {
    const master = masterById.get(line.componentId);
    const code = master?.code?.trim().toUpperCase();
    const isBasic = code === "BASIC";
    if (isBasic) {
      hasBasicComponent = true;
    }
    if (line.calculationType === "BALANCE") {
      if (master && master.type !== "EARNING") {
        issues.push({
          rowIndex: idx,
          field: "calculationType",
          message: `BALANCE calculationType is only supported for EARNING components (found on '${master.name}').`,
        });
      } else if (isBasic) {
        issues.push({
          rowIndex: idx,
          field: "calculationType",
          message:
            "BASIC component must be configured with FIXED amount or PERCENTAGE of GROSS_SALARY.",
        });
      }
    }
    if (line.calculationType === "PERCENTAGE" && line.percentageOf === "BASIC") {
      if (isBasic) {
        issues.push({
          rowIndex: idx,
          field: "percentageOf",
          message: "BASIC component cannot be calculated as a percentage of BASIC.",
        });
      } else {
        requiresBasic = true;
      }
    }
  });

  if (requiresBasic && !hasBasicComponent) {
    issues.push({
      message:
        "Components configured with percentage of 'BASIC' require a component with code 'BASIC' in the structure.",
    });
  }

  return issues;
}

export function buildCreateSalaryStructurePayload(
  values: SalaryStructureFormValues,
) {
  const parsed = SalaryStructureFormSchema.parse(values);
  return CreateSalaryStructureSchema.parse({
    name: parsed.name,
    code: parsed.code,
    ...(parsed.description ? { description: parsed.description } : {}),
    salaryBasis: parsed.salaryBasis,
    salaryFrequency: parsed.salaryFrequency,
    salaryAmount: parsed.salaryAmount,
    components: parsed.components.map(toStructureComponentPayload),
  });
}

export function buildUpdateSalaryStructurePayload(
  values: SalaryStructureFormValues,
) {
  const parsed = SalaryStructureFormSchema.parse(values);
  return UpdateSalaryStructureSchema.parse({
    name: parsed.name,
    code: parsed.code,
    description: parsed.description,
    salaryBasis: parsed.salaryBasis,
    salaryFrequency: parsed.salaryFrequency,
    salaryAmount: parsed.salaryAmount,
    components: parsed.components.map(toStructureComponentPayload),
  });
}

export function buildCalculateSalaryPreviewPayload(
  values: Pick<
    SalaryStructureFormValues,
    "salaryBasis" | "salaryFrequency" | "salaryAmount" | "components"
  >,
  options?: { includeDiagnostics?: boolean },
) {
  const subset = z
    .object({
      salaryBasis: z.enum(SALARY_STRUCTURE_BASES),
      salaryFrequency: z.enum(SALARY_STRUCTURE_FREQUENCIES),
      salaryAmount: salaryAmountSchema,
      components: z.array(SalaryStructureComponentLineSchema).min(1),
    })
    .superRefine((val, ctx) => {
      const seen = new Set<string>();
      let balanceCount = 0;
      val.components.forEach((line, idx) => {
        if (seen.has(line.componentId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["components", idx, "componentId"],
            message: "Duplicate component in structure",
          });
        }
        seen.add(line.componentId);
        if (line.calculationType === "BALANCE") {
          balanceCount += 1;
          if (balanceCount > 1) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["components", idx, "calculationType"],
              message: "Only one BALANCE component is allowed per structure",
            });
          }
        }
      });
    })
    .parse(values);

  return CalculateSalaryStructureSchema.parse({
    salaryBasis: subset.salaryBasis,
    salaryFrequency: subset.salaryFrequency,
    salaryAmount: subset.salaryAmount,
    components: subset.components.map(toStructureComponentPayload),
    ...(options?.includeDiagnostics !== undefined
      ? { includeDiagnostics: options.includeDiagnostics }
      : {}),
  });
}

// ── Employee Salary Assignment Schema ───────────────────────────────────────

export const AssignSalaryFormSchema = z.object({
  salaryStructureId: z
    .string()
    .trim()
    .regex(MONGO_OBJECT_ID_REGEX, "Select an active salary structure"),
  effectiveFrom: z
    .string()
    .trim()
    .min(1, "Effective From date is required.")
    .refine(
      (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Boolean(toIsoCalendarDate(v)),
      "Please enter a valid Effective From date (YYYY-MM-DD).",
    ),
});

export type AssignSalaryFormValues = z.infer<typeof AssignSalaryFormSchema>;

export const AssignSalaryPayloadSchema = z
  .object({
    salaryStructureId: z.string().regex(MONGO_OBJECT_ID_REGEX),
    effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

// ── Query Normalization Helpers ─────────────────────────────────────────────

const VALID_COMP_TYPES = new Set<string>(SALARY_COMPONENT_TYPES);
const VALID_COMP_SORT = new Set<string>(SALARY_COMPONENT_SORT_FIELDS);
const VALID_STRUCT_BASES = new Set<string>(SALARY_STRUCTURE_BASES);
const VALID_STRUCT_SORT = new Set<string>(SALARY_STRUCTURE_SORT_FIELDS);
const VALID_HISTORY_SORT = new Set<string>(EMPLOYEE_SALARY_SORT_FIELDS);

function sanitizePage(page?: number): number {
  return page !== undefined && Number.isFinite(page) && page >= 1
    ? Math.trunc(page)
    : 1;
}

function sanitizeLimit(limit?: number, fallback = 20): number {
  const raw =
    limit !== undefined && Number.isFinite(limit) && limit >= 1
      ? Math.trunc(limit)
      : fallback;
  return Math.min(raw, 100);
}

export function normalizeSalaryComponentQueryParams(params?: {
  search?: string;
  type?: string;
  isActive?: boolean;
  isStatutory?: boolean;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}) {
  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const type =
    params?.type && VALID_COMP_TYPES.has(params.type)
      ? (params.type as (typeof SALARY_COMPONENT_TYPES)[number])
      : undefined;
  const sortBy =
    params?.sortBy && VALID_COMP_SORT.has(params.sortBy)
      ? (params.sortBy as (typeof SALARY_COMPONENT_SORT_FIELDS)[number])
      : undefined;
  const sortOrder =
    params?.sortOrder === "asc" || params?.sortOrder === "desc"
      ? params.sortOrder
      : undefined;

  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 20),
    ...(search ? { search } : {}),
    ...(type ? { type } : {}),
    ...(typeof params?.isActive === "boolean"
      ? { isActive: params.isActive }
      : {}),
    ...(typeof params?.isStatutory === "boolean"
      ? { isStatutory: params.isStatutory }
      : {}),
    ...(sortBy ? { sortBy } : {}),
    ...(sortOrder ? { sortOrder } : {}),
  };
}

export function normalizeSalaryStructureQueryParams(params?: {
  search?: string;
  salaryBasis?: string;
  isActive?: boolean;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}) {
  const search = params?.search ? normalizeSearchTerm(params.search) : "";
  const salaryBasis =
    params?.salaryBasis && VALID_STRUCT_BASES.has(params.salaryBasis)
      ? (params.salaryBasis as (typeof SALARY_STRUCTURE_BASES)[number])
      : undefined;
  const sortBy =
    params?.sortBy && VALID_STRUCT_SORT.has(params.sortBy)
      ? (params.sortBy as (typeof SALARY_STRUCTURE_SORT_FIELDS)[number])
      : undefined;
  const sortOrder =
    params?.sortOrder === "asc" || params?.sortOrder === "desc"
      ? params.sortOrder
      : undefined;

  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 20),
    ...(search ? { search } : {}),
    ...(salaryBasis ? { salaryBasis } : {}),
    ...(typeof params?.isActive === "boolean"
      ? { isActive: params.isActive }
      : {}),
    ...(sortBy ? { sortBy } : {}),
    ...(sortOrder ? { sortOrder } : {}),
  };
}

export function normalizeEmployeeSalaryHistoryQueryParams(params?: {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}) {
  const sortBy =
    params?.sortBy && VALID_HISTORY_SORT.has(params.sortBy)
      ? (params.sortBy as (typeof EMPLOYEE_SALARY_SORT_FIELDS)[number])
      : undefined;
  const sortOrder =
    params?.sortOrder === "asc" || params?.sortOrder === "desc"
      ? params.sortOrder
      : undefined;

  return {
    page: sanitizePage(params?.page),
    limit: sanitizeLimit(params?.limit, 10),
    ...(sortBy ? { sortBy } : {}),
    ...(sortOrder ? { sortOrder } : {}),
  };
}
