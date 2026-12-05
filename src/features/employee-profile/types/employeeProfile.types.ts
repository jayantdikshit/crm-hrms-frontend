import type {
  EmergencyContact,
  EmployeeDocumentItem,
  EmployeePaginatedResponse,
  EmployeePaginationMeta,
  EmploymentStatus,
  EmploymentType,
  EssVisibleDocumentCategory,
  Gender,
  ListMyDocumentsQueryParams,
  OnboardingStatus,
  OwnEmployeeProfile,
  OwnEmployeeRelatedEntity,
} from "@/features/hr/employees/types";

export type {
  EmergencyContact,
  EmployeeDocumentItem,
  EmployeePaginatedResponse,
  EmployeePaginationMeta,
  EmploymentStatus,
  EmploymentType,
  EssVisibleDocumentCategory,
  Gender,
  ListMyDocumentsQueryParams,
  OnboardingStatus,
  OwnEmployeeProfile,
  OwnEmployeeRelatedEntity,
};

export type ProfileErrorKind =
  | "network"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "server"
  | "unknown";

export interface MappedProfileError {
  kind: ProfileErrorKind;
  title: string;
  message: string;
  canRetry: boolean;
}
