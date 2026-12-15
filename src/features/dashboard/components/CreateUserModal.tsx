"use client";

import React, { useMemo, useState } from "react";
import {
  UserPlus,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error/apiError";
import { createSystemUser } from "../dashboardService";
import {
  getRoleScopeHint,
  isBusinessHeadRoleKey,
  isSuperAdminRoleKey,
  orderRolesForAssignment,
} from "../roleOptions";
import type { RoleItem, UserItem } from "../types";

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  roles?: RoleItem[];
  users?: UserItem[];
  onSuccess?: () => void;
}

export function CreateUserModal({
  isOpen,
  onClose,
  roles = [],
  users = [],
  onSuccess,
}: CreateUserModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const orderedRoles = useMemo(
    () => orderRolesForAssignment(roles.filter((r) => r.isActive !== false)),
    [roles],
  );

  const bhRole = useMemo(
    () => orderedRoles.find((r) => isBusinessHeadRoleKey(r)),
    [orderedRoles],
  );

  const existingActiveBh = useMemo(() => {
    if (!bhRole) return undefined;
    return users.find(
      (u) => u.status === "active" && u.roleIds?.includes(bhRole.id),
    );
  }, [bhRole, users]);

  if (!isOpen) return null;

  const validatePassword = (pwd: string) => {
    return {
      length: pwd.length >= 8,
      upper: /[A-Z]/.test(pwd),
      lower: /[a-z]/.test(pwd),
      number: /[0-9]/.test(pwd),
      special: /[!@#$%^&*(),.?":{}|<>]/.test(pwd),
    };
  };

  const pwdChecks = validatePassword(password);
  const isPasswordValid = Object.values(pwdChecks).every(Boolean);

  const handleToggleRole = (role: RoleItem) => {
    if (isSuperAdminRoleKey(role)) return;
    setSelectedRoleIds((prev) =>
      prev.includes(role.id)
        ? prev.filter((id) => id !== role.id)
        : [...prev, role.id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg("Please enter a valid corporate email address.");
      return;
    }

    if (!isPasswordValid) {
      setErrorMsg("Password must satisfy all security complexity requirements.");
      return;
    }

    if (
      bhRole &&
      selectedRoleIds.includes(bhRole.id) &&
      existingActiveBh
    ) {
      setErrorMsg(
        `Single Active Business Head conflict: ${existingActiveBh.email} already holds the active Business Head role.`,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await createSystemUser({
        email: email.trim().toLowerCase(),
        password,
        ...(selectedRoleIds.length > 0 ? { roleIds: selectedRoleIds } : {}),
      });

      toast.success("User Created Successfully", {
        description: `Account for ${email} has been provisioned.`,
      });

      setEmail("");
      setPassword("");
      setSelectedRoleIds([]);
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, "Failed to create user"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative z-50 w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-2xl animate-in fade-in-50 zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-3 pb-4 border-b border-border/60">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Register New Organization User
            </h3>
            <p className="text-xs text-muted-foreground">
              Create an authenticated login account and assign RBAC roles.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="user-email" className="text-xs font-semibold block text-foreground">
              Email Address <span className="text-destructive">*</span>
            </label>
            <Input
              id="user-email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="text-xs h-9"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="user-password" className="text-xs font-semibold block text-foreground">
              Initial Password <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <Input
                id="user-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter strong password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="text-xs h-9 pr-9"
                required
                disabled={isSubmitting}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground text-xs"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {/* Password Policy Checklist */}
            <div className="p-2.5 rounded-md bg-muted/40 border border-border/50 text-[11px] space-y-1 mt-2">
              <span className="font-semibold text-muted-foreground block text-[10px] uppercase tracking-wider">
                Password Policy:
              </span>
              <div className="grid grid-cols-2 gap-1 text-[11px]">
                <div className={`flex items-center gap-1 ${pwdChecks.length ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-muted-foreground"}`}>
                  <CheckCircle2 className="h-3 w-3" /> Min 8 characters
                </div>
                <div className={`flex items-center gap-1 ${pwdChecks.upper ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-muted-foreground"}`}>
                  <CheckCircle2 className="h-3 w-3" /> 1 Uppercase (A-Z)
                </div>
                <div className={`flex items-center gap-1 ${pwdChecks.lower ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-muted-foreground"}`}>
                  <CheckCircle2 className="h-3 w-3" /> 1 Lowercase (a-z)
                </div>
                <div className={`flex items-center gap-1 ${pwdChecks.number ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-muted-foreground"}`}>
                  <CheckCircle2 className="h-3 w-3" /> 1 Number (0-9)
                </div>
                <div className={`flex items-center gap-1 col-span-2 ${pwdChecks.special ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-muted-foreground"}`}>
                  <CheckCircle2 className="h-3 w-3" /> 1 Special symbol (!@#$%...)
                </div>
              </div>
            </div>
          </div>

          {orderedRoles.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                Assign Roles (Optional)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-1 border border-border/50 rounded-lg bg-muted/15">
                {orderedRoles.map((r) => {
                  const isLockedSuperAdmin = isSuperAdminRoleKey(r);
                  const isChecked = selectedRoleIds.includes(r.id);
                  const scopeHint = getRoleScopeHint(r.key);
                  return (
                    <div
                      key={r.id}
                      onClick={() => handleToggleRole(r)}
                      className={`p-2 rounded-md border flex items-start gap-2 text-xs transition-colors ${
                        isLockedSuperAdmin
                          ? "border-border/50 bg-muted/40 opacity-75 cursor-not-allowed"
                          : isChecked
                            ? "border-primary bg-primary/5 cursor-pointer"
                            : "border-border bg-card hover:border-border/80 cursor-pointer"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isLockedSuperAdmin || isSubmitting}
                        onChange={() => {}}
                        className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="font-semibold text-foreground truncate">
                            {r.name}
                          </span>
                          {isLockedSuperAdmin && (
                            <Badge variant="outline" className="text-[9px] py-0 px-1 gap-0.5">
                              <Lock className="h-2.5 w-2.5" /> Exclusive
                            </Badge>
                          )}
                        </div>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {r.key}
                          {scopeHint ? ` • ${scopeHint}` : ""}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/60">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting || !isPasswordValid || !email.trim()}
              className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Creating User...
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                  Provision User
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
