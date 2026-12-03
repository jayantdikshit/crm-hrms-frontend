import type {
  CreateDesignationInput,
  UpdateDesignationInput,
  UpdateDesignationStatusInput,
} from "@/schemas/designation.schema";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export type {
  CreateDesignationInput,
  UpdateDesignationInput,
  UpdateDesignationStatusInput,
  PaginatedResponse,
  PaginationMeta,
};

/**
 * Canonical Designation API response (matches backend DesignationMapper.toResponse).
 */
export interface Designation {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListDesignationsQueryParams {
  search?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}
