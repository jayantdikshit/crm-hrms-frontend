export type EmploymentStatus =
  | "active"
  | "probation"
  | "notice_period"
  | "terminated"
  | "resigned"
  | "ACTIVE"
  | "ON_LEAVE"
  | "PROBATION"
  | "TERMINATED"
  | "RESIGNED";

export type EmploymentType =
  | "full_time"
  | "part_time"
  | "contract"
  | "intern"
  | "FULL_TIME"
  | "PART_TIME"
  | "CONTRACT"
  | "INTERN";

export type EmployeeDocumentCategory =
  | "ID_PROOF"
  | "RESUME"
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
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  branchName?: string;
}

export interface Employee {
  id: string;
  _id?: string;
  userId?: string | null;
  employeeCode: string;
  employeeId?: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  phoneNumber?: string;
  dateOfBirth?: string;
  dateOfJoining: string;
  departmentId: string;
  departmentName?: string;
  designationId: string;
  designationTitle?: string;
  branchId: string;
  branchName?: string;
  teamId?: string | null;
  reportingManagerId?: string | null;
  shiftId?: string | null;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  status?: EmploymentStatus;
  emergencyContact?: EmergencyContact | null;
  skills?: string[];
  certifications?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateEmployeeInput {
  firstName: string;
  lastName: string;
  workEmail: string;
  phoneNumber?: string;
  dateOfBirth?: string;
  dateOfJoining: string;
  departmentId: string;
  designationId: string;
  branchId: string;
  teamId?: string;
  reportingManagerId?: string;
  employmentType: "full_time" | "part_time" | "contract" | "intern";
  employmentStatus: "active" | "probation" | "notice_period" | "terminated" | "resigned";
  emergencyContact?: EmergencyContact;
  bankDetails?: BankDetails;
  skills?: string[];
  certifications?: string[];
}

export interface EmployeeStatusHistoryItem {
  _id?: string;
  id?: string;
  employeeId: string;
  previousStatus: string;
  newStatus: string;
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
