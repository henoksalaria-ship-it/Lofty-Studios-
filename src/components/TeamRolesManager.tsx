// @ts-nocheck
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toastDbError } from "@/lib/db-errors";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ShieldCheck, UserPlus, LockKeyhole, Activity, Crown, Ban } from "lucide-react";
import { toast } from "sonner";

type AppRole =
  | "owner"
  | "admin"
  | "finance_manager"
  | "sales_manager"
  | "project_manager"
  | "staff"
  | "viewer"
  | "manager"
  | "accountant";

const roleOptions: { value: AppRole; label: string; description: string }[] = [
  {
    value: "owner",
    label: "Studio Owner",
    description: "Full rights, role control, settings, data deletion.",
  },
  {
    value: "admin",
    label: "Studio Admin",
    description: "Can run operations but cannot remove or replace the Studio Owner.",
  },
  {
    value: "finance_manager",
    label: "Finance Manager",
    description: "Finance Ledger, accounts, bills, utilities, insurance, reports.",
  },
  {
    value: "sales_manager",
    label: "Brand Partnerships Manager",
    description: "CRM, brand pipeline, clients, deal forecast and follow-ups.",
  },
  {
    value: "project_manager",
    label: "Campaign Manager",
    description: "Campaign studio, tasks, milestones, strategy mapping, project budgets.",
  },
  {
    value: "staff",
    label: "Team Member",
    description: "Assigned tasks, limited entries and campaign visibility.",
  },
  { value: "viewer", label: "Client Viewer", description: "Read-only dashboards and reports." },
];

const permissions = [
  [
    "Studio Overview",
    "Full",
    "Full",
    "Finance view",
    "Sales view",
    "Project view",
    "Limited",
    "View",
  ],
  ["Finance Ledger", "Full", "Full", "Full", "Revenue view", "Project-linked", "Limited", "View"],
  ["Accounts", "Full", "Full", "Full", "No", "No", "No", "View"],
  ["Bills/Retainers", "Full", "Full", "Full", "No", "Project-linked", "No", "View"],
  ["Brand Pipeline", "Full", "Full", "View", "Full", "Linked", "Limited", "View"],
  ["Campaigns", "Full", "Full", "Budget view", "Sales-linked", "Full", "Assigned", "View"],
  [
    "Strategy Assistant",
    "Approve all",
    "Approve ops",
    "Finance plans",
    "Sales plans",
    "Project plans",
    "Suggest only",
    "View",
  ],
  ["Studio Settings/Roles", "Full", "Limited", "No", "No", "No", "No", "No"],
];

function roleLabel(role?: string | null) {
  if (!role) return "No access";
  return roleOptions.find((r) => r.value === role)?.label ?? String(role).replaceAll("_", " ");
}

export function TeamRolesManager() {
  const qc = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AppRole>("staff");

  const { data: currentRoles = [] } = useQuery({
    queryKey: ["team", "my-roles"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return [] as AppRole[];
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id);
      return ((data ?? []).map((r) => r.role) as AppRole[]) ?? [];
    },
  });

  const canManageRoles = currentRoles.includes("owner");

  const { data: team = [], isLoading } = useQuery({
    queryKey: ["team", "members"],
    enabled: canManageRoles,
    queryFn: async () => {
      const [{ data: profiles }, { data: roles }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, created_at")
          .order("created_at", { ascending: true }),
        supabase.from("user_roles").select("id,user_id,role,created_at"),
      ]);
      const roleMap = new Map<string, AppRole[]>();
      for (const r of roles ?? []) {
        const arr = roleMap.get(r.user_id) ?? [];
        arr.push(r.role as AppRole);
        roleMap.set(r.user_id, arr);
      }
      return (profiles ?? []).map((p) => ({ ...p, roles: roleMap.get(p.id) ?? [] }));
    },
  });

  const ownerCount = useMemo(() => team.filter((m) => m.roles.includes("owner")).length, [team]);

  const assignRole = useMutation({
    mutationFn: async ({
      userId,
      role,
      existingRoles,
    }: {
      userId: string;
      role: AppRole;
      existingRoles: AppRole[];
    }) => {
      if (existingRoles.includes("owner") && role !== "owner" && ownerCount <= 1) {
        throw new Error("This is the last Owner. Add another Owner before changing this role.");
      }
      const { error: deleteError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId);
      if (deleteError) throw deleteError;
      const { error: insertError } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role } as never);
      if (insertError) throw insertError;
      await (supabase as any)
        .from("role_audit_log")
        .insert({ target_user_id: userId, action: "role_changed", new_role: role })
        .then(() => null);
    },
    onSuccess: () => {
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const removeAccess = useMutation({
    mutationFn: async ({ userId, existingRoles }: { userId: string; existingRoles: AppRole[] }) => {
      if (existingRoles.includes("owner") && ownerCount <= 1)
        throw new Error("You cannot remove the last Owner.");
      const { error } = await supabase.from("user_roles").delete().eq("user_id", userId);
      if (error) throw error;
      await (supabase as any)
        .from("role_audit_log")
        .insert({ target_user_id: userId, action: "access_removed" })
        .then(() => null);
    },
    onSuccess: () => {
      toast.success("Access removed");
      qc.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const createInvite = useMutation({
    mutationFn: async () => {
      if (!inviteEmail.includes("@")) throw new Error("Enter a valid email address.");
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await (supabase as any).from("team_invitations").insert({
        email: inviteEmail.toLowerCase().trim(),
        role: inviteRole,
        invited_by: userData.user?.id ?? null,
        status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Invitation queued");
      setInviteEmail("");
      setInviteRole("staff");
    },
    onError: (error: Error) => toastDbError(error),
  });

  if (!canManageRoles) {
    return (
      <Card className="p-6 border-dashed">
        <div className="flex items-start gap-3">
          <LockKeyhole className="h-5 w-5 text-muted-foreground mt-0.5" />
          <div>
            <h3 className="font-semibold">Team & Roles</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Only the Owner can invite users, assign roles and remove access. Your current role is{" "}
              {currentRoles.map(roleLabel).join(", ") || "pending"}.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-success" />
              <h3 className="text-base font-semibold">Team & Roles</h3>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Studio Owner controls every user. Lofty Studios keeps sensitive client, finance and
              campaign data locked until a role is explicitly assigned.
            </p>
          </div>
          <Badge className="bg-success/10 text-success border-success/20 hover:bg-success/10">
            Owner-only
          </Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_220px_auto] items-end">
          <div className="space-y-1.5">
            <Label>Invite by email</Label>
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="finance@loftystudios.co"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as AppRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roleOptions
                  .filter((r) => r.value !== "owner")
                  .map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => createInvite.mutate()} disabled={createInvite.isPending}>
            <UserPlus className="h-4 w-4 mr-2" />
            Invite
          </Button>
        </div>

        <Separator />

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium">Current users</h4>
            <span className="text-xs text-muted-foreground">
              {isLoading ? "Loading…" : `${team.length} profiles`}
            </span>
          </div>
          <div className="rounded-xl border overflow-hidden">
            <div className="grid grid-cols-[1.5fr_1fr_220px_120px] gap-3 bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground">
              <span>User</span>
              <span>Current role</span>
              <span>Change role</span>
              <span className="text-right">Access</span>
            </div>
            {team.map((member) => {
              const current = member.roles[0] ?? "";
              return (
                <div
                  key={member.id}
                  className="grid grid-cols-[1.5fr_1fr_220px_120px] gap-3 px-4 py-3 border-t items-center text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{member.full_name || "Unnamed user"}</div>
                    <div className="text-xs text-muted-foreground truncate">{member.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={current === "owner" ? "default" : current ? "secondary" : "outline"}
                    >
                      {current === "owner" && <Crown className="h-3 w-3 mr-1" />}
                      {roleLabel(current)}
                    </Badge>
                  </div>
                  <Select
                    value={current || "staff"}
                    onValueChange={(role) =>
                      assignRole.mutate({
                        userId: member.id,
                        role: role as AppRole,
                        existingRoles: member.roles,
                      })
                    }
                    disabled={assignRole.isPending}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roleOptions.map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() =>
                        removeAccess.mutate({ userId: member.id, existingRoles: member.roles })
                      }
                      disabled={removeAccess.isPending || (current === "owner" && ownerCount <= 1)}
                    >
                      <Ban className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-muted-foreground" />
          <h3 className="text-base font-semibold">Permission matrix</h3>
        </div>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {["Module", "Owner", "Admin", "Finance", "Sales", "Project", "Staff", "Viewer"].map(
                  (h) => (
                    <th key={h} className="text-left px-3 py-2 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {permissions.map((row) => (
                <tr key={row[0]} className="border-t">
                  {row.map((cell, i) => (
                    <td key={i} className="px-3 py-2 whitespace-nowrap">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
