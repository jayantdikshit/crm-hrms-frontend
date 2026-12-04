export interface WeeklyOffDayRule {
  dayOfWeek: number;
  occurrences: number[];
}

export interface WeeklyOffConfigItem {
  id: string;
  name: string;
  description: string | null;
  branchId: string | null;
  days: WeeklyOffDayRule[];
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateWeeklyOffConfigInput {
  name: string;
  description?: string;
  branchId?: string | null;
  days: WeeklyOffDayRule[];
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive?: boolean;
}

export type UpdateWeeklyOffConfigInput = Omit<
  Partial<CreateWeeklyOffConfigInput>,
  "branchId"
>;

export interface ListWeeklyOffQueryParams {
  page?: number;
  limit?: number;
  branchId?: string;
  isActive?: boolean;
}

export interface EffectiveWeeklyOffQueryParams {
  date: string;
  branchId?: string;
}

export interface EffectiveWeeklyOffResult {
  isWeeklyOff: boolean;
  date: string;
  source: "BRANCH_OVERRIDE" | "COMPANY_DEFAULT" | "SYSTEM_DEFAULT";
  configuration: WeeklyOffConfigItem | null;
}
