"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, GitBranch, Search, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AssignableOwner } from "../companies/types";
import type { Employee } from "@/features/hr/employees/types";

export interface SalesHierarchyTreeProps {
  owners: AssignableOwner[];
  employees?: Employee[];
  selectedUserId?: string;
  scopeMode?: "SELF" | "SUBTREE";
  onSelectUser: (userId: string, mode: "SELF" | "SUBTREE") => void;
  canTransfer?: boolean;
  onTransferUser?: (owner: AssignableOwner) => void;
  onReassignReportsUser?: (owner: AssignableOwner) => void;
  title?: string;
}

interface TreeNode {
  userId: string;
  employeeId?: string;
  owner?: AssignableOwner;
  name: string;
  email: string;
  roleLabel: string;
  children: TreeNode[];
}

export function SalesHierarchyTree({
  owners,
  employees = [],
  selectedUserId = "",
  scopeMode = "SUBTREE",
  onSelectUser,
  canTransfer = false,
  onTransferUser,
  onReassignReportsUser,
  title = "Authorized Sales Reporting Tree",
}: SalesHierarchyTreeProps) {
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const { roots, totalNodes } = useMemo(() => {
    const ownerByUid = new Map<string, AssignableOwner>();
    for (const o of owners) {
      const uid = o.userId || o.id;
      if (uid) ownerByUid.set(uid, o);
    }

    const empById = new Map<string, Employee>();
    const empByUid = new Map<string, Employee>();
    for (const emp of employees) {
      empById.set(emp.id, emp);
      if (emp.userId) empByUid.set(emp.userId, emp);
    }

    const nodeByUid = new Map<string, TreeNode>();
    for (const [uid, o] of ownerByUid.entries()) {
      const emp = empByUid.get(uid);
      const roleList = Array.isArray(o.roles)
        ? o.roles.map((r) => (typeof r === "string" ? r : r.name || r.key)).filter(Boolean)
        : [];
      nodeByUid.set(uid, {
        userId: uid,
        employeeId: o.employeeId || emp?.id,
        owner: o,
        name:
          o.name ||
          (emp ? `${emp.firstName} ${emp.lastName}`.trim() : o.email),
        email: o.email,
        roleLabel: roleList[0] || "Sales Member",
        children: [],
      });
    }

    const rootList: TreeNode[] = [];
    for (const node of nodeByUid.values()) {
      const owner = ownerByUid.get(node.userId);
      const emp = empByUid.get(node.userId);
      const mgrEmpId = owner?.reportingManagerEmployeeId ?? emp?.reportingManagerId;
      const mgrEmp = mgrEmpId ? empById.get(mgrEmpId) : undefined;
      const mgrUid = owner?.reportingManagerUserId ?? mgrEmp?.userId ?? null;
      if (mgrUid && mgrUid !== node.userId && nodeByUid.has(mgrUid)) {
        nodeByUid.get(mgrUid)!.children.push(node);
      } else {
        rootList.push(node);
      }
    }

    const sortNodes = (list: TreeNode[]) => {
      list.sort((a, b) => a.name.localeCompare(b.name));
      for (const n of list) sortNodes(n.children);
    };
    sortNodes(rootList);

    return { roots: rootList, totalNodes: nodeByUid.size };
  }, [owners, employees]);

  const queryLower = search.trim().toLowerCase();

  const matchesOrHasMatchingDescendant = (node: TreeNode): boolean => {
    if (!queryLower) return true;
    const selfHit =
      node.name.toLowerCase().includes(queryLower) ||
      node.email.toLowerCase().includes(queryLower) ||
      node.roleLabel.toLowerCase().includes(queryLower);
    if (selfHit) return true;
    return node.children.some(matchesOrHasMatchingDescendant);
  };

  const renderNode = (node: TreeNode, depth = 0): React.ReactNode => {
    if (!matchesOrHasMatchingDescendant(node)) return null;
    const hasChildren = node.children.length > 0;
    const isCollapsed = collapsed[node.userId] ?? false;
    const isSelected = selectedUserId === node.userId;

    return (
      <div key={node.userId} className="space-y-1">
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${isSelected
            ? "border-primary bg-primary/10"
            : "border-border/70 bg-card hover:bg-muted/30"
            }`}
          style={{ marginLeft: `${Math.min(depth * 14, 70)}px` }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => ({
                    ...prev,
                    [node.userId]: !isCollapsed,
                  }))
                }
                className="p-0.5 rounded hover:bg-muted text-muted-foreground"
                aria-label={isCollapsed ? "Expand team" : "Collapse team"}
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <User className="h-3.5 w-3.5 text-muted-foreground ml-1 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-foreground truncate">
                  {node.name}
                </span>
                <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                  {node.roleLabel}
                </Badge>
                {hasChildren && (
                  <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                    {node.children.length} direct
                  </Badge>
                )}
              </div>
              <div className="text-[10px] text-muted-foreground truncate">
                {node.email}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasChildren && (
              <Button
                type="button"
                size="sm"
                variant={isSelected && scopeMode === "SUBTREE" ? "default" : "outline"}
                className="h-6 px-2 text-[11px]"
                onClick={() => onSelectUser(node.userId, "SUBTREE")}
              >
                Subtree
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={isSelected && scopeMode === "SELF" ? "default" : "ghost"}
              className="h-6 px-2 text-[11px]"
              onClick={() => onSelectUser(node.userId, "SELF")}
            >
              Personal
            </Button>
            {canTransfer && node.employeeId && node.owner && onTransferUser && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px]"
                onClick={() => onTransferUser(node.owner!)}
              >
                Transfer
              </Button>
            )}
            {canTransfer &&
              hasChildren &&
              node.employeeId &&
              node.owner &&
              onReassignReportsUser && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => onReassignReportsUser(node.owner!)}
                >
                  Reassign
                </Button>
              )}
          </div>
        </div>

        {hasChildren &&
          !isCollapsed &&
          node.children.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  if (totalNodes === 0) return null;

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-2.5 border-b border-border/50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-primary" />
            {title}
            <Badge variant="secondary" className="text-[11px]">
              {totalNodes} users
            </Badge>
          </CardTitle>
          <div className="relative w-full sm:w-56">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter sales team..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-3 max-h-72 overflow-y-auto space-y-1.5">
        {roots.map((root) => renderNode(root, 0))}
      </CardContent>
    </Card>
  );
}
