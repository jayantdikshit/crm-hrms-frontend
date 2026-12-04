import type {
  CreateBranchInput,
  UpdateBranchInput,
  UpdateBranchStatusInput,
} from "@/schemas/branch.schema";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export type {
  CreateBranchInput,
  UpdateBranchInput,
  UpdateBranchStatusInput,
  PaginatedResponse,
  PaginationMeta,
};

/**
 * Canonical Branch API response (matches backend BranchMapper.toResponse,
 * with optional `timezone` when returned by the backend).
 */
export interface Branch {
  id: string;
  name: string;
  address?: string;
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
