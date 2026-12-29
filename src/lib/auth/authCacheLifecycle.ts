import type { QueryClient } from "@tanstack/react-query";
import {
  hashPermissionsDeterministically,
  resolveCrmCacheScopeKey,
} from "@/lib/workspace/workspaceState";

export interface AuthLifecycleSnapshot {
  isAuthenticated: boolean;
  user: {
    id: string;
    status: string;
    roles: ReadonlyArray<{ id: string; key: string; name: string }>;
    isSuperAdmin?: boolean;
    isAdmin?: boolean;
  } | null;
  permissions: readonly string[];
  access: {
    hasCrmAccess: boolean;
    hasHrmsAccess: boolean;
    defaultRoute: string | null;
  };
}

export type AuthCacheTransition =
  | "UNCHANGED"
  | "INITIAL_AUTH"
  | "CLEAR_LOGOUT"
  | "CLEAR_USER_OR_SCOPE_CHANGE";

/**
 * Produces a deterministic, compact signature of the effective authenticated identity,
 * roles, module access flags, CRM scope, and permission digest.
 * Returns `null` when unauthenticated.
 */
export function buildAuthContextSignature(
  state: AuthLifecycleSnapshot,
): string | null {
  if (!state.isAuthenticated || !state.user?.id) {
    return null;
  }

  const roleKeys = state.user.roles
    .map((r) => (r.key ?? "").trim().toLowerCase())
    .filter(Boolean)
    .sort();
  const roleIds = state.user.roles.map((r) => r.id).sort();
  const isSuperAdmin =
    Boolean(state.user.isSuperAdmin) ||
    roleKeys.includes("super-admin") ||
    state.permissions.includes("*");
  const isAdmin = Boolean(state.user.isAdmin) || roleKeys.includes("admin");

  const crmScope = resolveCrmCacheScopeKey({
    isAuthenticated: true,
    isSuperAdmin,
    isAdmin,
    roleKeys,
    permissions: state.permissions,
  });

  const permDigest = hashPermissionsDeterministically(state.permissions);

  return [
    state.user.id,
    state.user.status,
    roleIds.join(","),
    roleKeys.join(","),
    state.access.hasHrmsAccess ? "hrms1" : "hrms0",
    state.access.hasCrmAccess ? "crm1" : "crm0",
    state.access.defaultRoute ?? "",
    crmScope,
    permDigest,
  ].join("|");
}

export function evaluateAuthTransition(
  prevSig: string | null,
  nextSig: string | null,
  lastAuthenticatedSig: string | null = null,
  hasStaleCache = false,
): AuthCacheTransition {
  if (prevSig === nextSig) {
    return "UNCHANGED";
  }
  if (prevSig !== null && nextSig === null) {
    return "CLEAR_LOGOUT";
  }
  if (prevSig === null && nextSig !== null) {
    // Only preserve cache on null -> User A when this QueryClient has no prior
    // authenticated context (including before any observed logout) and no stale cache.
    if (lastAuthenticatedSig === null && !hasStaleCache) {
      return "INITIAL_AUTH";
    }
    return "CLEAR_USER_OR_SCOPE_CHANGE";
  }
  return "CLEAR_USER_OR_SCOPE_CHANGE";
}

export interface AuthSubscribableStore<TState extends AuthLifecycleSnapshot> {
  getState: () => TState;
  subscribe: (
    listener: (state: TState, prevState: TState) => void,
  ) => () => void;
}

interface QueryClientLifecycleRecord {
  lastObservedSig: string | null;
  lastAuthenticatedSig: string | null;
  activeUnsubscribe: (() => void) | null;
  activeSubscriberCount: number;
}

const lifecycleRegistry = new WeakMap<QueryClient, QueryClientLifecycleRecord>();

export function getActiveAuthLifecycleSubscriberCount(
  queryClient: QueryClient,
): number {
  return lifecycleRegistry.get(queryClient)?.activeSubscriberCount ?? 0;
}

export function getLastAuthenticatedAuthSignature(
  queryClient: QueryClient,
): string | null {
  return lifecycleRegistry.get(queryClient)?.lastAuthenticatedSig ?? null;
}

/**
 * Centralized, synchronous TanStack Query + workspace reset controller keyed to
 * effective authenticated context transitions:
 * - Lives at the root QueryClient level so public-route auth changes (`User A -> null -> User B`)
 *   and cross-tab logouts/logins are always observed.
 * - Tracks `lastAuthenticatedSig` independently of current nullable auth state so
 *   an observed logout followed by a new login cannot be misclassified as initial auth.
 * - Guarantees at most one active store subscription per QueryClient.
 */
export function attachAuthCacheLifecycle<TState extends AuthLifecycleSnapshot>(params: {
  store: AuthSubscribableStore<TState>;
  queryClient: QueryClient;
  clearCache?: (
    transition: Exclude<AuthCacheTransition, "UNCHANGED" | "INITIAL_AUTH">,
  ) => void;
  onClear?: (transition: Exclude<AuthCacheTransition, "UNCHANGED" | "INITIAL_AUTH">) => void;
  initialSignature?: string | null;
}): () => void {
  const { store, queryClient, clearCache, onClear } = params;

  let record = lifecycleRegistry.get(queryClient);
  if (record?.activeUnsubscribe) {
    record.activeUnsubscribe();
    record.activeUnsubscribe = null;
    record.activeSubscriberCount = 0;
  }

  const currentSig = buildAuthContextSignature(store.getState());
  const seededInitialSig =
    params.initialSignature !== undefined ? params.initialSignature : currentSig;

  if (!record) {
    record = {
      lastObservedSig: seededInitialSig,
      lastAuthenticatedSig: seededInitialSig,
      activeUnsubscribe: null,
      activeSubscriberCount: 0,
    };
    lifecycleRegistry.set(queryClient, record);
  } else if (params.initialSignature !== undefined) {
    record.lastObservedSig = params.initialSignature;
    if (params.initialSignature !== null) {
      record.lastAuthenticatedSig = params.initialSignature;
    }
  }

  const processSnapshot = (nextState: TState) => {
    const nextSig = buildAuthContextSignature(nextState);
    const hasStaleCache = queryClient.getQueryCache().getAll().length > 0;
    const transition = evaluateAuthTransition(
      record.lastObservedSig,
      nextSig,
      record.lastAuthenticatedSig,
      hasStaleCache,
    );
    record.lastObservedSig = nextSig;
    if (nextSig !== null) {
      record.lastAuthenticatedSig = nextSig;
    }

    if (
      transition === "CLEAR_LOGOUT" ||
      transition === "CLEAR_USER_OR_SCOPE_CHANGE"
    ) {
      if (clearCache) {
        clearCache(transition);
      } else {
        queryClient.clear();
      }
      onClear?.(transition);
    }
  };

  // Re-evaluate immediately in case auth state already transitioned before attach.
  processSnapshot(store.getState());

  const storeUnsub = store.subscribe((state) => {
    processSnapshot(state);
  });

  let isActive = true;
  const cleanup = () => {
    if (!isActive) return;
    isActive = false;
    storeUnsub();
    if (record.activeUnsubscribe === cleanup) {
      record.activeUnsubscribe = null;
      record.activeSubscriberCount = 0;
    }
  };

  record.activeUnsubscribe = cleanup;
  record.activeSubscriberCount = 1;

  return cleanup;
}

/**
 * Attaches root-level cross-tab session sync (focus, visibilitychange, and
 * `crm_hrms_auth_sync` BroadcastChannel) so tabs on public routes (`/login`,
 * `/accept-invitation`) still observe cross-tab logouts and logins immediately.
 */
export function attachRootCrossTabAuthSync(params: {
  syncSessionFromCookie: () => Promise<boolean>;
}): () => void {
  const { syncSessionFromCookie } = params;

  const handleSync = () => {
    void syncSessionFromCookie();
  };

  const handleVisibility = () => {
    if (document.visibilityState === "visible") {
      handleSync();
    }
  };

  window.addEventListener("focus", handleSync);
  document.addEventListener("visibilitychange", handleVisibility);

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      bc = new BroadcastChannel("crm_hrms_auth_sync");
      bc.onmessage = () => {
        handleSync();
      };
    } catch {
      bc = null;
    }
  }

  return () => {
    window.removeEventListener("focus", handleSync);
    document.removeEventListener("visibilitychange", handleVisibility);
    bc?.close();
  };
}
