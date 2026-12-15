import { create } from "zustand";
import {
  isValidWorkspaceId,
  type HrmsWorkspace,
  type PendingWorkspaceNavigation,
  type WorkspaceId,
} from "@/lib/workspace/workspaceState";

export type { HrmsWorkspace, PendingWorkspaceNavigation, WorkspaceId };

const WORKSPACE_STORAGE_KEY = "hrms_active_workspace";

interface StoredWorkspace {
  userId: string;
  workspace: WorkspaceId;
}

export function readStoredWorkspace(userId?: string | null): WorkspaceId | null {
  if (typeof window === "undefined" || !userId) {
    return null;
  }

  try {
    const raw = window.sessionStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<StoredWorkspace> | null;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.userId === "string" &&
      parsed.userId === userId &&
      isValidWorkspaceId(parsed.workspace)
    ) {
      return parsed.workspace;
    }
  } catch {
    // Ignore storage access or malformed JSON errors.
  }

  return null;
}

export function writeStoredWorkspace(
  workspace: WorkspaceId | null,
  userId?: string | null,
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    if (!workspace || !userId || !isValidWorkspaceId(workspace)) {
      window.sessionStorage.removeItem(WORKSPACE_STORAGE_KEY);
      return;
    }

    const payload: StoredWorkspace = { userId, workspace };
    window.sessionStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or restricted context errors.
  }
}

interface UIState {
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  activeWorkspace: WorkspaceId | null;
  workspaceUserId: string | null;
  pendingWorkspaceNavigation: PendingWorkspaceNavigation | null;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setWorkspace: (workspace: WorkspaceId, userId?: string | null) => void;
  beginWorkspaceNavigation: (
    nav: Omit<PendingWorkspaceNavigation, "startedAt"> & { startedAt?: number },
  ) => void;
  clearWorkspaceNavigation: () => void;
  resetWorkspace: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  activeWorkspace: null,
  workspaceUserId: null,
  pendingWorkspaceNavigation: null,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  setWorkspace: (workspace, userId = null) => {
    if (!isValidWorkspaceId(workspace)) {
      return;
    }
    writeStoredWorkspace(workspace, userId);
    set((state) => ({
      activeWorkspace: workspace,
      workspaceUserId: userId,
      pendingWorkspaceNavigation:
        state.pendingWorkspaceNavigation &&
        state.pendingWorkspaceNavigation.targetWorkspace === workspace
          ? state.pendingWorkspaceNavigation
          : null,
    }));
  },
  beginWorkspaceNavigation: (nav) => {
    if (!isValidWorkspaceId(nav.targetWorkspace)) {
      return;
    }
    set({
      pendingWorkspaceNavigation: {
        targetWorkspace: nav.targetWorkspace,
        sourcePathname: nav.sourcePathname,
        targetPathname: nav.targetPathname,
        startedAt: nav.startedAt ?? Date.now(),
      },
    });
  },
  clearWorkspaceNavigation: () =>
    set((state) =>
      state.pendingWorkspaceNavigation === null
        ? state
        : { pendingWorkspaceNavigation: null },
    ),
  resetWorkspace: () => {
    writeStoredWorkspace(null, null);
    set({
      activeWorkspace: null,
      workspaceUserId: null,
      pendingWorkspaceNavigation: null,
    });
  },
}));
