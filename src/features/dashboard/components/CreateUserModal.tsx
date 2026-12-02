"use client";

import React, { useState } from "react";
import { UserPlus, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { createSystemUser } from "../dashboardService";

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CreateUserModal({
  isOpen,
  onClose,
  onSuccess,
}: CreateUserModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

    setIsSubmitting(true);
    try {
      await createSystemUser({
        email: email.trim().toLowerCase(),
        password,
      });

      toast.success("User Created Successfully", {
        description: `Account for ${email} has been provisioned.`,
      });

      setEmail("");
      setPassword("");
      onSuccess?.();
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Failed to create user";
      setErrorMsg(Array.isArray(msg) ? msg.join(", ") : msg);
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
      <div className="relative z-50 w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl animate-in fade-in-50 zoom-in-95 duration-200">
        <div className="flex items-center gap-3 pb-4 border-b border-border/60">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Register New Organization User
            </h3>
            <p className="text-xs text-muted-foreground">
              Create an authenticated login account with tenant isolation.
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
