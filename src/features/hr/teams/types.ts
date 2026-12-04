import type {
  CreateTeamInput,
  UpdateTeamInput,
  UpdateTeamStatusInput,
} from "@/schemas/team.schema";
import type { PaginatedResponse, PaginationMeta } from "../leaves/types";

export type {
  CreateTeamInput,
  UpdateTeamInput,
  UpdateTeamStatusInput,
  PaginatedResponse,
  PaginationMeta,
};

/**
 * Canonical Team API response (matches backend TeamMapper.toResponse).
 */
export interface Team {
  id: string;
  name: string;
  description?: string;
  departmentId: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListTeamsQueryParams {
  search?: string;
  departmentId?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}
