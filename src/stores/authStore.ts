import { create } from "zustand";
import { loginRequest } from "@/lib/auth/login";
import { acceptInviteRequest } from "@/lib/auth/acceptInvite";
import { logoutRequest } from "@/lib/auth/logout";
import { meRequest } from "@/lib/auth/me";
import { refreshRequest } from "@/lib/auth/refresh";
import { ApiError } from "@/lib/error/apiError";
import type {
  AcceptInvitePayload,
  LoginInput,
  MeApiResponse,
  MeRole,
  UserAccess,
} from "@/schemas/auth.schema";

export type RoleInfo = MeRole;

export interface AuthUser {
  id: string;
  email: string;
  status: string;
  roleIds: string[];
  roles: RoleInfo[];
  isSuperAdmin: boolean;
  isAdmin: boolean;
  roleTitle: string;
}

const DEFAULT_ACCESS: UserAccess = {
  hasCrmAccess: false,
  hasHrmsAccess: false,
  defaultRoute: null,
};

const AUTH_SYNC_CHANNEL = "crm_hrms_auth_sync";

function broadcastAuthChange(type: "LOGIN" | "LOGOUT"): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined")
    return;
  try {
    const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
    ch.postMessage({ type, ts: Date.now() });
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

export function resolveSessionState(me: MeApiResponse) {
  const resolvedRoles: RoleInfo[] = Array.isArray(me.roles) ? me.roles : [];
  const resolvedPermissions: string[] = Array.isArray(me.permissions)
    ? me.permissions
    : [];
  const resolvedAccess: UserAccess = me.access
    ? {
        hasCrmAccess: Boolean(me.access.hasCrmAccess),
        hasHrmsAccess: Boolean(me.access.hasHrmsAccess),
        defaultRoute: me.access.defaultRoute ?? null,
      }
    : { ...DEFAULT_ACCESS };

  const isSuperAdmin =
    resolvedRoles.some(
      (r) => (r.key ?? "").trim().toLowerCase() === "super-admin",
    ) || resolvedPermissions.includes("*");

  const isAdmin = resolvedRoles.some(
    (r) => (r.key ?? "").trim().toLowerCase() === "admin",
  );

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
      roleIds: resolvedRoles.map((r) => r.id),
      roles: resolvedRoles,
      isSuperAdmin,
      isAdmin,
      roleTitle,
    },
    permissions: resolvedPermissions,
    access: resolvedAccess,
    isAuthenticated: true,
    isLoading: false,
    error: null,
  };
}

function hasSessionAuthChanged(
  prevState: Pick<AuthState, "user" | "permissions" | "access">,
  nextState: { user: AuthUser; permissions: string[]; access: UserAccess },
): boolean {
  const prevUser = prevState.user;
  if (!prevUser) return true;
  if (
    prevUser.id !== nextState.user.id ||
    prevUser.status !== nextState.user.status
  ) {
    return true;
  }
  if (
    prevUser.roles.length !== nextState.user.roles.length ||
    prevUser.roles.some(
      (r, idx) =>
        r.id !== nextState.user.roles[idx]?.id ||
        r.key !== nextState.user.roles[idx]?.key ||
        r.name !== nextState.user.roles[idx]?.name,
    )
  ) {
    return true;
  }
  if (
    prevState.permissions.length !== nextState.permissions.length ||
    prevState.permissions.some((p, idx) => p !== nextState.permissions[idx])
  ) {
    return true;
  }
  if (
    prevState.access.hasCrmAccess !== nextState.access.hasCrmAccess ||
    prevState.access.hasHrmsAccess !== nextState.access.hasHrmsAccess ||
    prevState.access.defaultRoute !== nextState.access.defaultRoute
  ) {
    return true;
  }
  return false;
}

interface AuthState {
  user: AuthUser | null;
  permissions: string[];
  access: UserAccess;
  isAuthenticated: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;

  // Actions
  login: (credentials: LoginInput) => Promise<void>;
  acceptInvite: (payload: AcceptInvitePayload) => Promise<void>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
  syncSessionFromCookie: () => Promise<boolean>;
  refresh: () => Promise<boolean>;
  clearError: () => void;
  reset: () => void;
}

const initialState: Pick<
  AuthState,
  | "user"
  | "permissions"
  | "access"
  | "isAuthenticated"
  | "isLoading"
  | "isRefreshing"
  | "error"
> = {
  user: null,
  permissions: [],
  access: { ...DEFAULT_ACCESS },
  isAuthenticated: false,
  isLoading: false,
  isRefreshing: false,
  error: null,
};

let authEpoch = 0;
let sessionReqSeq = 0;
let latestAppliedSeq = 0;
let inFlightLoadPromise: Promise<void> | null = null;
let inFlightSyncPromise: Promise<boolean> | null = null;

export const useAuthStore = create<AuthState>((set, get) => {
  const applySessionIfFresh = (
    epochAtStart: number,
    seq: number,
    nextState: ReturnType<typeof resolveSessionState>,
  ): boolean => {
    if (epochAtStart !== authEpoch || seq < latestAppliedSeq) {
      return false;
    }
    latestAppliedSeq = seq;
    set(nextState);
    return true;
  };

  const resetIfSameEpoch = (
    epochAtStart: number,
    overrides?: Partial<typeof initialState>,
  ) => {
    if (epochAtStart !== authEpoch) return;
    set({ ...initialState, ...overrides });
  };

  return {
    ...initialState,

    /**
     * Login with email & password.
     * On success: sets access_token + refresh_token HttpOnly cookies (backend),
     * then fetches /auth/me to populate user, roles, permissions, and module access.
     * Session initialization errors are propagated so LoginForm never shows false success.
     */
    login: async (credentials) => {
      const epochAtStart = ++authEpoch;
      inFlightLoadPromise = null;
      inFlightSyncPromise = null;
      set({ isLoading: true, error: null });
      try {
        await loginRequest(credentials);
        const seq = ++sessionReqSeq;
        const me = await meRequest();
        const nextState = resolveSessionState(me);
        applySessionIfFresh(epochAtStart, seq, nextState);
        if (epochAtStart === authEpoch) {
          broadcastAuthChange("LOGIN");
        }
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error && err.name === "ZodError"
              ? "Unable to verify session profile. Please try again."
              : err instanceof Error && err.message
                ? err.message
                : "Login failed. Please try again.";
        resetIfSameEpoch(epochAtStart, { error: message });
        throw err;
      }
    },

    /**
     * Accept employee invitation with token + password.
     * On success: backend sets HttpOnly cookies, then /auth/me hydrates roles,
     * permissions, and module access in the store.
     */
    acceptInvite: async (payload) => {
      const epochAtStart = ++authEpoch;
      inFlightLoadPromise = null;
      inFlightSyncPromise = null;
      set({ isLoading: true, error: null });
      try {
        await acceptInviteRequest(payload);
        const seq = ++sessionReqSeq;
        const me = await meRequest();
        const nextState = resolveSessionState(me);
        applySessionIfFresh(epochAtStart, seq, nextState);
        if (epochAtStart === authEpoch) {
          broadcastAuthChange("LOGIN");
        }
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error && err.name === "ZodError"
              ? "Unable to verify activated session profile. Please try again."
              : err instanceof Error && err.message
                ? err.message
                : "Failed to accept invitation. Please try again.";
        resetIfSameEpoch(epochAtStart, { error: message });
        throw err;
      }
    },

    /**
     * Load current user from /auth/me (single-flight).
     * Called on app boot to restore session. apiClient handles single-flight 401 refresh.
     */
    loadUser: async () => {
      if (inFlightLoadPromise) return inFlightLoadPromise;
      const epochAtStart = authEpoch;
      const seq = ++sessionReqSeq;
      set({ isLoading: true });

      inFlightLoadPromise = (async () => {
        try {
          const me = await meRequest();
          const nextState = resolveSessionState(me);
          applySessionIfFresh(epochAtStart, seq, nextState);
        } catch {
          resetIfSameEpoch(epochAtStart);
        } finally {
          inFlightLoadPromise = null;
        }
      })();

      return inFlightLoadPromise;
    },

    /**
     * Silently sync Zustand user state with the current browser HttpOnly cookie.
     * Single-flight across simultaneous focus/visibilitychange/BroadcastChannel events.
     * Prevents stale responses from overwriting newer state or undoing logout.
     */
    syncSessionFromCookie: async () => {
      if (inFlightSyncPromise) return inFlightSyncPromise;

      const epochAtStart = authEpoch;
      const prevSnapshot = {
        user: get().user,
        permissions: get().permissions,
        access: get().access,
      };
      const prevUserId = prevSnapshot.user?.id ?? null;
      const seq = ++sessionReqSeq;

      inFlightSyncPromise = (async () => {
        try {
          if (inFlightLoadPromise) {
            await inFlightLoadPromise;
            if (epochAtStart !== authEpoch) {
              return false;
            }
            const afterLoad = get();
            const loadChanged = prevSnapshot.user
              ? !afterLoad.user ||
                hasSessionAuthChanged(prevSnapshot, {
                  user: afterLoad.user,
                  permissions: afterLoad.permissions,
                  access: afterLoad.access,
                })
              : Boolean(afterLoad.user);
            if (loadChanged) {
              return true;
            }
          }

          const me = await meRequest();
          if (epochAtStart !== authEpoch || seq < latestAppliedSeq) {
            return false;
          }
          const nextState = resolveSessionState(me);
          const changed = hasSessionAuthChanged(get(), nextState);
          if (!changed) {
            latestAppliedSeq = seq;
            return false;
          }
          return applySessionIfFresh(epochAtStart, seq, nextState);
        } catch (err: unknown) {
          if (epochAtStart !== authEpoch) {
            return false;
          }
          if (err instanceof ApiError && err.status === 401) {
            resetIfSameEpoch(epochAtStart);
            return prevUserId !== null;
          }
          return false;
        } finally {
          inFlightSyncPromise = null;
        }
      })();

      return inFlightSyncPromise;
    },

    /**
     * Silent token refresh (delegates to shared single-flight refreshRequest).
     */
    refresh: async () => {
      if (get().isRefreshing) return false;
      const epochAtStart = authEpoch;
      set({ isRefreshing: true });
      try {
        await refreshRequest();
        if (epochAtStart !== authEpoch) {
          return false;
        }
        await get().loadUser();
        if (epochAtStart !== authEpoch) {
          return false;
        }
        set({ isRefreshing: false });
        return get().isAuthenticated;
      } catch {
        resetIfSameEpoch(epochAtStart, { isRefreshing: false });
        return false;
      }
    },

    /**
     * Logout: invalidates any in-flight session fetches via authEpoch bump,
     * calls backend to revoke session + clear cookies, and resets local state.
     */
    logout: async () => {
      authEpoch++;
      inFlightLoadPromise = null;
      inFlightSyncPromise = null;
      set({ ...initialState, isLoading: true });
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

    reset: () => {
      authEpoch++;
      inFlightLoadPromise = null;
      inFlightSyncPromise = null;
      set({ ...initialState });
    },
  };
});
