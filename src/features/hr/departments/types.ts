import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
  UpdateDepartmentStatusInput,
} from "@/schemas/department.schema";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
  UpdateDepartmentStatusInput,
  PaginatedResponse,
  PaginationMeta,
};

/**
 * Canonical Department API response (matches backend DepartmentMapper.toResponse).
 */
export interface Department {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListDepartmentsQueryParams {
  search?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}
