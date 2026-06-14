// @ts-nocheck
import { toastDbError } from "@/lib/db-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/DataTable";
import { fmtMoney, fmtDate } from "@/lib/format";
import { Plus, Trash2, Coins } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/employees")({
  head: () => ({ meta: [{ title: "Team — Lofty Studios" }] }),
  component: EmployeesPage,
});

function EmployeesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [compsFor, setCompsFor] = useState<{ id: string; name: string } | null>(null);
  const { data: rows = [] } = useQuery({
    queryKey: ["employees"],
    queryFn: async () =>
      (await supabase.from("employees").select("*").order("full_name")).data ?? [],
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("employees").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: (e: Error) => toastDbError(e),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Employees</h2>
          <p className="text-sm text-muted-foreground">
            Roster, pay rates, schedules, and personal pay components.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-1.5" /> Add employee
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>New employee</DialogTitle>
            </DialogHeader>
            <EmpForm
              onDone={() => {
                setOpen(false);
                qc.invalidateQueries({ queryKey: ["employees"] });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>
      <DataTable
        rows={rows}
        empty="No employees yet."
        cols={[
          { header: "Name", cell: (r) => <span className="font-medium">{r.full_name}</span> },
          { header: "Title", cell: (r) => r.job_title || "—" },
          { header: "Type", cell: (r) => <span className="capitalize">{r.employment_type}</span> },
          {
            header: "Rate",
            className: "tabular-nums",
            cell: (r) =>
              r.employment_type === "hourly"
                ? `${fmtMoney(r.hourly_rate)}/hr × ${r.avg_weekly_hours ?? 40}h/wk`
                : `${fmtMoney(r.monthly_salary || Number(r.annual_salary) / 12)}/mo`,
          },
          {
            header: "Schedule",
            cell: (r) => <span className="capitalize">{r.pay_schedule ?? "biweekly"}</span>,
          },
          {
            header: "Tax %",
            className: "text-right tabular-nums",
            cell: (r) => `${Number(r.tax_rate ?? 0).toFixed(1)}%`,
          },
          { header: "Hired", cell: (r) => fmtDate(r.hire_date) },
          {
            header: "Status",
            cell: (r) => (
              <span
                className={`text-xs px-2 py-0.5 rounded-full capitalize ${r.status === "active" ? "bg-success/20" : "bg-muted text-muted-foreground"}`}
              >
                {r.status}
              </span>
            ),
          },
          {
            header: "",
            className: "w-24 text-right",
            cell: (r) => (
              <div className="flex justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  title="Pay components"
                  onClick={() => setCompsFor({ id: r.id, name: r.full_name })}
                >
                  <Coins className="h-4 w-4 text-muted-foreground" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => del.mutate(r.id)}>
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            ),
          },
        ]}
      />
      <Dialog open={!!compsFor} onOpenChange={(o) => !o && setCompsFor(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Pay components — {compsFor?.name}</DialogTitle>
          </DialogHeader>
          {compsFor && <PayComponents employeeId={compsFor.id} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmpForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({
    full_name: "",
    job_title: "",
    email: "",
    phone: "",
    employment_type: "hourly" as "hourly" | "salary",
    hourly_rate: "15",
    annual_salary: "0",
    monthly_salary: "0",
    avg_weekly_hours: "40",
    tax_rate: "15",
    pay_schedule: "biweekly" as "weekly" | "biweekly" | "semimonthly" | "monthly",
    hire_date: new Date().toISOString().slice(0, 10),
  });
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("employees").insert({
      full_name: f.full_name,
      job_title: f.job_title || null,
      email: f.email || null,
      phone: f.phone || null,
      employment_type: f.employment_type,
      hourly_rate: Number(f.hourly_rate),
      annual_salary: Number(f.annual_salary),
      monthly_salary: Number(f.monthly_salary),
      avg_weekly_hours: Number(f.avg_weekly_hours),
      tax_rate: Number(f.tax_rate),
      pay_schedule: f.pay_schedule,
      hire_date: f.hire_date,
    });
    setSaving(false);
    if (error) return toastDbError(error);
    toast.success("Employee added");
    onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5">
        <Label>Full name</Label>
        <Input
          required
          value={f.full_name}
          onChange={(e) => setF({ ...f, full_name: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Job title</Label>
          <Input
            value={f.job_title}
            onChange={(e) => setF({ ...f, job_title: e.target.value })}
            placeholder="Cook, Cashier…"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select
            value={f.employment_type}
            onValueChange={(v) => setF({ ...f, employment_type: v as "hourly" | "salary" })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hourly">Hourly</SelectItem>
              <SelectItem value="salary">Salary</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input
            type="email"
            value={f.email}
            onChange={(e) => setF({ ...f, email: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Phone</Label>
          <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </div>
        {f.employment_type === "hourly" ? (
          <>
            <div className="space-y-1.5">
              <Label>Hourly rate</Label>
              <Input
                type="number"
                step="0.01"
                value={f.hourly_rate}
                onChange={(e) => setF({ ...f, hourly_rate: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Avg weekly hours</Label>
              <Input
                type="number"
                step="0.5"
                value={f.avg_weekly_hours}
                onChange={(e) => setF({ ...f, avg_weekly_hours: e.target.value })}
              />
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label>Monthly salary</Label>
              <Input
                type="number"
                step="0.01"
                value={f.monthly_salary}
                onChange={(e) => setF({ ...f, monthly_salary: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Annual salary</Label>
              <Input
                type="number"
                step="0.01"
                value={f.annual_salary}
                onChange={(e) => setF({ ...f, annual_salary: e.target.value })}
              />
            </div>
          </>
        )}
        <div className="space-y-1.5">
          <Label>Pay schedule</Label>
          <Select
            value={f.pay_schedule}
            onValueChange={(v) => setF({ ...f, pay_schedule: v as typeof f.pay_schedule })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="biweekly">Bi-weekly</SelectItem>
              <SelectItem value="semimonthly">Semi-monthly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Personal tax rate (%)</Label>
          <Input
            type="number"
            step="0.1"
            value={f.tax_rate}
            onChange={(e) => setF({ ...f, tax_rate: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 col-span-2">
          <Label>Hire date</Label>
          <Input
            type="date"
            value={f.hire_date}
            onChange={(e) => setF({ ...f, hire_date: e.target.value })}
          />
        </div>
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Save employee"}
      </Button>
    </form>
  );
}

function PayComponents({ employeeId }: { employeeId: string }) {
  const qc = useQueryClient();
  const { data: comps = [] } = useQuery({
    queryKey: ["pay_components", employeeId],
    queryFn: async () =>
      (
        await supabase
          .from("pay_components")
          .select("*")
          .eq("employee_id", employeeId)
          .order("kind")
      ).data ?? [],
  });
  const [f, setF] = useState({ kind: "bonus", label: "", amount: "0", frequency: "monthly" });
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("pay_components").insert({
      employee_id: employeeId,
      kind: f.kind as "bonus" | "allowance" | "deduction" | "benefit" | "reimbursement",
      label: f.label,
      amount: Number(f.amount),
      frequency: f.frequency as "per_run" | "weekly" | "monthly" | "annual",
    });
    if (error) return toastDbError(error);
    setF({ kind: "bonus", label: "", amount: "0", frequency: "monthly" });
    qc.invalidateQueries({ queryKey: ["pay_components", employeeId] });
  };
  const del = async (id: string) => {
    const { error } = await supabase.from("pay_components").delete().eq("id", id);
    if (error) return toastDbError(error);
    qc.invalidateQueries({ queryKey: ["pay_components", employeeId] });
  };
  return (
    <div className="space-y-4">
      <DataTable
        rows={comps}
        empty="No pay components yet — add bonuses, allowances, or deductions below."
        cols={[
          { header: "Kind", cell: (r) => <span className="capitalize">{r.kind}</span> },
          { header: "Label", cell: (r) => r.label },
          {
            header: "Amount",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.amount),
          },
          {
            header: "Frequency",
            cell: (r) => (
              <span className="capitalize">{String(r.frequency).replace("_", " ")}</span>
            ),
          },
          {
            header: "",
            className: "w-12",
            cell: (r) => (
              <Button variant="ghost" size="icon" onClick={() => del(r.id)}>
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </Button>
            ),
          },
        ]}
      />
      <form onSubmit={add} className="grid grid-cols-5 gap-2 items-end border-t pt-4">
        <div className="space-y-1">
          <Label className="text-xs">Kind</Label>
          <Select value={f.kind} onValueChange={(v) => setF({ ...f, kind: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["bonus", "allowance", "deduction", "benefit", "reimbursement"].map((k) => (
                <SelectItem key={k} value={k} className="capitalize">
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 col-span-2">
          <Label className="text-xs">Label</Label>
          <Input
            required
            value={f.label}
            onChange={(e) => setF({ ...f, label: e.target.value })}
            placeholder="Meal allowance"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Amount</Label>
          <Input
            type="number"
            step="0.01"
            required
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Frequency</Label>
          <Select value={f.frequency} onValueChange={(v) => setF({ ...f, frequency: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="per_run">Per pay run</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="annual">Annual</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" className="col-span-5">
          <Plus className="h-4 w-4 mr-1.5" /> Add component
        </Button>
      </form>
    </div>
  );
}
