import type {
  ApproveOnboardingInput,
  CompleteEmployeeProfileInput,
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UpdateEmploymentStatusInput,
  RejectOnboardingInput,
  SubmitBankDetailsInput,
} from "@/schemas/employee.schema";

export type {
  ApproveOnboardingInput,
  CompleteEmployeeProfileInput,
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UpdateEmploymentStatusInput,
  RejectOnboardingInput,
  SubmitBankDetailsInput,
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

export type EssVisibleDocumentCategory =
  | "ID_PROOF"
  | "RESUME"
  | "ADDRESS_PROOF"
  | "EDUCATION_CERTIFICATE"
  | "EXPERIENCE_LETTER"
  | "OFFER_LETTER"
  | "CONTRACT"
  | "CERTIFICATE"
  | "TAX_DOCUMENT";

export interface ListMyDocumentsQueryParams {
  page?: number;
  limit?: number;
  category?: EssVisibleDocumentCategory;
}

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
  shiftId?: string | null;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  isRemoteAllowed?: boolean;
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

export type EmployeeSortField =
  | "firstName"
  | "employeeCode"
  | "dateOfJoining"
  | "createdAt";

export type SortOrder = "asc" | "desc";

export type EmployeeLookupPurpose =
  | "directory"
  | "linking"
  | "attendance"
  | "leaves"
  | "payroll"
  | "sales_hierarchy";

export interface EmployeeSummary {
  id: string;
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
}

export interface UserLinkedEmployeeSummary extends EmployeeSummary {
  userId: string;
  departmentId?: string;
  designationId?: string;
  employmentStatus: EmploymentStatus;
}

export interface LookupEmployeesQueryParams {
  search?: string;
  employmentStatuses?: EmploymentStatus[];
  excludeEmployeeId?: string;
  departmentId?: string;
  unlinkedOnly?: boolean;
  purpose?: EmployeeLookupPurpose;
  page?: number;
  limit?: number;
}

export interface EmployeeLookupItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail?: string;
  employmentStatus: EmploymentStatus;
  shiftId?: string | null;
}

export interface ListEmployeesQueryParams {
  search?: string;
  departmentId?: string;
  teamId?: string;
  branchId?: string;
  designationId?: string;
  reportingManagerId?: string;
  employmentType?: EmploymentType;
  employmentStatus?: EmploymentStatus;
  onboardingStatus?: OnboardingStatus;
  joiningDateFrom?: string;
  joiningDateTo?: string;
  sortBy?: EmployeeSortField;
  sortOrder?: SortOrder;
  page?: number;
  limit?: number;
}

export interface InviteEmployeeResponse {
  employeeId: string;
  email: string;
  onboardingStatus: OnboardingStatus;
  invitationStatus: string;
  expiresAt: string;
  emailSent: boolean;
  message: string;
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
  isRemoteAllowed?: boolean;
  hasDirectReports?: boolean;
  onboardingStatus?: OnboardingStatus | null;
  emergencyContact?: EmergencyContact | null;
}

export type OnboardingDocumentCategory =
  | "ID_PROOF"
  | "RESUME"
  | "ADDRESS_PROOF"
  | "EDUCATION_CERTIFICATE"
  | "EXPERIENCE_LETTER";

export interface OnboardingProfileDetails {
  dateOfBirth?: string;
  gender?: Gender;
  phoneNumber?: string;
  address?: string;
  dateOfJoining: string;
  departmentId: string;
  designationId: string;
  branchId: string;
  emergencyContact?: EmergencyContact | null;
  skills?: string[];
  certifications?: string[];
}

export interface OnboardingDocumentMetadata {
  id: string;
  category: OnboardingDocumentCategory;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

/**
 * Matches backend OnboardingDetailsResponseDto verbatim.
 */
export interface OnboardingDetailsResponse {
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  onboardingStatus: OnboardingStatus;
  onboardingChecklist: {
    accountActivated: boolean;
    profileCompleted: boolean;
    bankDetailsSubmitted: boolean;
    documentsSubmitted: boolean;
    verifiedAt?: string | null;
    verifiedBy?: string | null;
    remarks?: string | null;
    rejectedAt?: string | null;
    rejectedBy?: string | null;
    rejectionReason?: string | null;
    resubmittedAt?: string | null;
  };
  incompleteSections: string[];
  profile: OnboardingProfileDetails;
  bankDetails: BankDetails | null;
  documents: OnboardingDocumentMetadata[];
}
