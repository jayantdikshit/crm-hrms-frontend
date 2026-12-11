import type {
  CreateBranchInput,
  OfficeVerificationModeValue,
  UpdateBranchInput,
  UpdateBranchStatusInput,
} from "@/schemas/branch.schema";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export type {
  CreateBranchInput,
  OfficeVerificationModeValue,
  UpdateBranchInput,
  UpdateBranchStatusInput,
  PaginatedResponse,
  PaginationMeta,
};

/**
 * Canonical Branch API response (matches backend BranchMapper.toResponse).
 */
export interface Branch {
  id: string;
  name: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  radiusMeters?: number;
  allowedIps?: string[];
  verificationMode?: OfficeVerificationModeValue;
  isVerificationConfigValid?: boolean;
  timezone?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListBranchesQueryParams {
  search?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}
