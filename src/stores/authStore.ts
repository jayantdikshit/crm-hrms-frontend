import { create } from "zustand";
import { loginRequest } from "@/lib/auth/login";
import { logoutRequest } from "@/lib/auth/logout";
import { meRequest } from "@/lib/auth/me";
import { refreshRequest } from "@/lib/auth/refresh";
import { ApiError } from "@/lib/error/apiError";
import { apiClient } from "@/lib/api/apiClient";
import type { LoginInput } from "@/schemas/auth.schema";
import type { Permission } from "@/lib/permissions/permissions";

export interface RoleInfo {
  id: string;
  key: string;
  name: string;
}

export interface AuthUser {
  id: string;
  email: string;
  status: string;
  roleIds: string[];
  roles?: RoleInfo[];
  isSuperAdmin?: boolean;
  isAdmin?: boolean;
  roleTitle?: string;
}

const AUTH_SYNC_CHANNEL = "crm_hrms_auth_sync";

function broadcastAuthChange(type: "LOGIN" | "LOGOUT"): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
    ch.postMessage({ type, ts: Date.now() });
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

async function resolveSessionState(me: Awaited<ReturnType<typeof meRequest>>) {
  let resolvedRoles: RoleInfo[] = me.roles || [];
  const resolvedPermissions: string[] = me.permissions || [];
  let isSuperAdmin = false;
  let isAdmin = false;

  // Pure RBAC determination (zero hardcoded emails or role IDs)
  if (
    resolvedRoles.some((r) => r.key === "super-admin") ||
    resolvedPermissions.includes("*")
  ) {
    isSuperAdmin = true;
  }

  if (resolvedRoles.some((r) => r.key === "admin")) {
    isAdmin = true;
  }

  // Fallback: If roles weren't in me, try fetching /roles if permitted
  if (resolvedRoles.length === 0 && me.roleIds?.length) {
    try {
      const rolesRes = await apiClient<{ data: any[] }>("/roles");
      if (rolesRes?.data && Array.isArray(rolesRes.data)) {
        resolvedRoles = rolesRes.data
          .filter((r) => me.roleIds?.includes(r.id))
          .map((r) => ({ id: r.id, key: r.key, name: r.name }));

        if (resolvedRoles.some((r) => r.key === "super-admin")) {
          isSuperAdmin = true;
        }
        if (resolvedRoles.some((r) => r.key === "admin")) {
          isAdmin = true;
        }
      }
    } catch {
      // Continue gracefully
    }
  }

  const roleTitle = isSuperAdmin
    ? "Super Admin"
    : isAdmin
    ? "Admin"
    : resolvedRoles[0]?.name || "No Role Assigned";

  return {
    user: {
      id: me.id,
      email: me.email,
      status: me.status,
      roleIds: me.roleIds,
      roles: resolvedRoles,
      isSuperAdmin,
      isAdmin,
      roleTitle,
    },
    permissions: resolvedPermissions as any[],
    isAuthenticated: true,
    isLoading: false,
    error: null,
  };
}

interface AuthState {
  user: AuthUser | null;
  permissions: Permission[];
  isAuthenticated: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;

  // Actions
  login: (credentials: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
  syncSessionFromCookie: () => Promise<boolean>;
  refresh: () => Promise<boolean>;
  clearError: () => void;
  reset: () => void;
}

const initialState = {
  user: null,
  permissions: [] as Permission[],
  isAuthenticated: false,
  isLoading: false,
  isRefreshing: false,
  error: null,
};

export const useAuthStore = create<AuthState>((set, get) => ({
  ...initialState,

  /**
   * Login with email & password.
   * On success: sets access_token + refresh_token HttpOnly cookies (backend).
   * Then fetches /auth/me to populate user & permissions.
   */
  login: async (credentials) => {
    set({ isLoading: true, error: null });
    try {
      await loginRequest(credentials);
      await get().loadUser();
      broadcastAuthChange("LOGIN");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Login failed. Please try again.";
      set({ isLoading: false, error: message, isAuthenticated: false, user: null });
      throw err;
    }
  },

  /**
   * Load current user from /auth/me.
   * Called after login or on app boot to restore session.
   * Automatically refreshes expired 15m token using 7d refresh token if 401 occurs.
   */
  loadUser: async () => {
    set({ isLoading: true });
    try {
      let me;
      try {
        me = await meRequest();
      } catch (err: any) {
        if (err instanceof ApiError && err.status === 401) {
          try {
            await refreshRequest();
            me = await meRequest();
          } catch {
            set({ ...initialState });
            return;
          }
        } else {
          throw err;
        }
      }

      const nextState = await resolveSessionState(me);
      set(nextState);
    } catch {
      set({ ...initialState });
    }
  },

  /**
   * Silently sync Zustand user state with the current browser HttpOnly cookie.
   * Prevents another tab's login/logout from leaving stale RBAC UI on screen.
   * Returns true if the active user changed or signed out.
   */
  syncSessionFromCookie: async () => {
    const prevUserId = get().user?.id ?? null;
    try {
      let me;
      try {
        me = await meRequest();
      } catch (err: any) {
        if (err instanceof ApiError && err.status === 401) {
          await refreshRequest();
          me = await meRequest();
        } else {
          throw err;
        }
      }

      if (prevUserId && me.id === prevUserId) {
        return false;
      }

      const nextState = await resolveSessionState(me);
      set(nextState);
      return prevUserId !== me.id;
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        set({ ...initialState });
        return prevUserId !== null;
      }
      return false;
    }
  },

  /**
   * Silent token refresh. Returns true on success.
   */
  refresh: async () => {
    if (get().isRefreshing) return false;
    set({ isRefreshing: true });
    try {
      await refreshRequest();
      await get().loadUser();
      set({ isRefreshing: false });
      return true;
    } catch {
      set({ ...initialState, isRefreshing: false });
      return false;
    }
  },

  /**
   * Logout: calls backend to revoke session + clear cookies, then resets local state.
   */
  logout: async () => {
    set({ isLoading: true });
    try {
      await logoutRequest();
    } catch {
      // Logout should clear local state regardless
    } finally {
      set({ ...initialState });
      broadcastAuthChange("LOGOUT");
    }
  },

  clearError: () => set({ error: null }),

  reset: () => set({ ...initialState }),
}));
