import type {
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UpdateEmploymentStatusInput,
  LinkEmployeeUserInput,
} from "@/schemas/employee.schema";

export type {
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UpdateEmploymentStatusInput,
  LinkEmployeeUserInput,
};

export type EmploymentType = "full_time" | "part_time" | "contract" | "intern";

export type EmploymentStatus =
  | "pending_approval"
  | "active"
  | "probation"
  | "notice_period"
  | "terminated"
  | "resigned";

export type OnboardingStatus =
  | "pending_invite"
  | "invited"
  | "in_progress"
  | "completed";

export type Gender = "male" | "female" | "other";

export type EmployeeDocumentCategory =
  | "ID_PROOF"
  | "RESUME"
  | "ADDRESS_PROOF"
  | "EDUCATION_CERTIFICATE"
  | "EXPERIENCE_LETTER"
  | "OFFER_LETTER"
  | "CERTIFICATE"
  | "CONTRACT"
  | "SALARY_SLIP"
  | "TAX_DOCUMENT"
  | "OTHER";

export interface EmergencyContact {
  name?: string;
  relationship?: string;
  phoneNumber?: string;
}

export interface BankDetails {
  accountHolderName?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  branchName?: string;
}

export interface OnboardingChecklist {
  accountActivated?: boolean;
  profileCompleted?: boolean;
  bankDetailsSubmitted?: boolean;
  documentsSubmitted?: boolean;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  remarks?: string | null;
  rejectedAt?: string | null;
  rejectedBy?: string | null;
  rejectionReason?: string | null;
  resubmittedAt?: string | null;
}

/**
 * Canonical Employee API response (matches backend EmployeeMapper.toResponse).
 */
export interface Employee {
  id: string;
  userId: string | null;
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  phoneNumber?: string;
  dateOfBirth?: string;
  dateOfJoining: string;
  departmentId: string;
  designationId: string;
  branchId: string;
  teamId: string | null;
  reportingManagerId: string | null;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  emergencyContact?: EmergencyContact | null;
  skills: string[];
  certifications: string[];
  onboardingStatus?: OnboardingStatus;
  onboardingChecklist?: OnboardingChecklist | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EmployeePaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

export interface EmployeePaginatedResponse<T> {
  data: T[];
  meta: EmployeePaginationMeta;
}

export interface ListEmployeesQueryParams {
  search?: string;
  departmentId?: string;
  teamId?: string;
  branchId?: string;
  employmentStatus?: EmploymentStatus;
  onboardingStatus?: OnboardingStatus;
  page?: number;
  limit?: number;
}

export interface EmployeeStatusHistoryItem {
  _id?: string;
  id?: string;
  employeeId: string;
  previousStatus: EmploymentStatus;
  newStatus: EmploymentStatus;
  reason?: string | null;
  changedBy: string;
  changedAt: string;
}

export interface EmployeeDocumentItem {
  id: string;
  employeeId: string;
  category: EmployeeDocumentCategory;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
}

export interface OwnEmployeeRelatedEntity {
  id: string;
  name: string;
}

/**
 * Self-service Employee profile response (matches backend OwnEmployeeProfileResponseDto).
 */
export interface OwnEmployeeProfile {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  phoneNumber?: string | null;
  dateOfBirth?: string | null;
  gender?: Gender | null;
  address?: string | null;
  dateOfJoining: string;
  department: OwnEmployeeRelatedEntity | null;
  departmentName: string | null;
  designation: OwnEmployeeRelatedEntity | null;
  designationName: string | null;
  branch: OwnEmployeeRelatedEntity | null;
  branchName: string | null;
  reportingManager: OwnEmployeeRelatedEntity | null;
  reportingManagerName: string | null;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  onboardingStatus?: OnboardingStatus | null;
  emergencyContact?: EmergencyContact | null;
}
