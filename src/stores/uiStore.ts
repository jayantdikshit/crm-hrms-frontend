import { create } from "zustand";
import type { HrmsWorkspace } from "@/lib/workspace/workspaceState";

export type { HrmsWorkspace };

const WORKSPACE_STORAGE_KEY = "hrms_active_workspace";

interface StoredWorkspace {
  userId: string;
  workspace: HrmsWorkspace;
}

export function readStoredWorkspace(userId?: string | null): HrmsWorkspace | null {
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
      parsed.userId === userId &&
      (parsed.workspace === "hr" || parsed.workspace === "ess")
    ) {
      return parsed.workspace;
    }
  } catch {
    // Ignore storage access or malformed JSON errors.
  }

  return null;
}

export function writeStoredWorkspace(
  workspace: HrmsWorkspace | null,
  userId?: string | null,
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    if (!workspace || !userId) {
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
  activeWorkspace: HrmsWorkspace | null;
  workspaceUserId: string | null;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setWorkspace: (workspace: HrmsWorkspace, userId?: string | null) => void;
  resetWorkspace: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  activeWorkspace: null,
  workspaceUserId: null,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  setWorkspace: (workspace, userId = null) => {
    writeStoredWorkspace(workspace, userId);
    set({ activeWorkspace: workspace, workspaceUserId: userId });
  },
  resetWorkspace: () => {
    writeStoredWorkspace(null, null);
    set({ activeWorkspace: null, workspaceUserId: null });
  },
}));
