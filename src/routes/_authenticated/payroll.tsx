// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/DataTable";
import { fmtMoney, fmtDate } from "@/lib/format";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/payroll")({
  head: () => ({ meta: [{ title: "Team Costs — Lofty Studios" }] }),
  component: PayrollPage,
});

function PayrollPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: runs = [] } = useQuery({
    queryKey: ["payroll_runs"],
    queryFn: async () =>
      (await supabase.from("payroll_runs").select("*").order("period_end", { ascending: false }))
        .data ?? [],
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("payroll_runs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["payroll_runs"] });
    },
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Payroll</h2>
          <p className="text-sm text-muted-foreground">
            Pay-period runs. Auto-generates per-employee items from hourly rate × hours.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-1.5" /> New run
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New team cost run</DialogTitle>
            </DialogHeader>
            <RunForm
              onDone={() => {
                setOpen(false);
                qc.invalidateQueries({ queryKey: ["payroll_runs"] });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>
      <DataTable
        rows={runs}
        empty="No team cost runs yet."
        cols={[
          {
            header: "Period",
            cell: (r) => `${fmtDate(r.period_start)} – ${fmtDate(r.period_end)}`,
          },
          { header: "Pay date", cell: (r) => fmtDate(r.pay_date) },
          {
            header: "Status",
            cell: (r) => (
              <span className="text-xs px-2 py-0.5 rounded-full bg-secondary capitalize">
                {r.status}
              </span>
            ),
          },
          {
            header: "Gross",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.total_gross),
          },
          {
            header: "Svc Chg",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.service_charge_pool),
          },
          {
            header: "Taxes",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.total_taxes),
          },
          {
            header: "Net",
            className: "text-right tabular-nums font-medium",
            cell: (r) => fmtMoney(r.total_net),
          },
          {
            header: "",
            className: "w-12",
            cell: (r) => (
              <Button variant="ghost" size="icon" onClick={() => del.mutate(r.id)}>
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}

function RunForm({ onDone }: { onDone: () => void }) {
  const today = new Date();
  const start = new Date(today.getTime() - 14 * 86400000);
  const [f, setF] = useState({
    period_start: start.toISOString().slice(0, 10),
    period_end: today.toISOString().slice(0, 10),
    pay_date: new Date(today.getTime() + 3 * 86400000).toISOString().slice(0, 10),
    tax_rate: "15",
    service_charge_pool: "0",
  });
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data: settingsRows } = await supabase
        .from("app_settings")
        .select("key,value")
        .in("key", ["payroll.service_charge_distribution", "payroll.service_charge_taxable"]);
      const settingsMap = new Map((settingsRows ?? []).map((r) => [r.key, r.value]));
      const distribution =
        (settingsMap.get("payroll.service_charge_distribution") as
          | "equal"
          | "by_hours"
          | "by_role_weight") ?? "by_hours";
      const scTaxable = Boolean(settingsMap.get("payroll.service_charge_taxable") ?? true);

      const { data: emps } = await supabase.from("employees").select("*").eq("status", "active");
      const { data: shifts } = await supabase
        .from("shifts")
        .select("*")
        .gte("shift_date", f.period_start)
        .lte("shift_date", f.period_end);
      const taxRate = Number(f.tax_rate) / 100;
      const pool = Number(f.service_charge_pool) || 0;
      const empList = emps ?? [];

      const hoursByEmp = new Map<string, number>();
      for (const emp of empList) {
        const hrs = (shifts ?? [])
          .filter((s) => s.employee_id === emp.id)
          .reduce((a, s) => a + Number(s.hours), 0);
        hoursByEmp.set(emp.id, hrs);
      }

      // distribute service charge pool
      const scShare = new Map<string, number>();
      if (pool > 0 && empList.length > 0) {
        if (distribution === "equal") {
          const per = pool / empList.length;
          empList.forEach((e) => scShare.set(e.id, per));
        } else if (distribution === "by_hours") {
          const totalHrs = Array.from(hoursByEmp.values()).reduce((a, b) => a + b, 0);
          if (totalHrs > 0) {
            empList.forEach((e) =>
              scShare.set(e.id, ((hoursByEmp.get(e.id) ?? 0) / totalHrs) * pool),
            );
          } else {
            const per = pool / empList.length;
            empList.forEach((e) => scShare.set(e.id, per));
          }
        } else {
          const weights = empList.map((e) => ({
            id: e.id,
            w: e.employment_type === "hourly" ? 1.0 : 0.5,
          }));
          const total = weights.reduce((a, x) => a + x.w, 0);
          weights.forEach((x) => scShare.set(x.id, total > 0 ? (x.w / total) * pool : 0));
        }
      }

      const items = empList
        .map((emp) => {
          const hrs = hoursByEmp.get(emp.id) ?? 0;
          const gross =
            emp.employment_type === "hourly"
              ? hrs * Number(emp.hourly_rate ?? 0)
              : Number(emp.annual_salary ?? 0) / 26; // bi-weekly
          const svc = scShare.get(emp.id) ?? 0;
          const taxableBase = scTaxable ? gross + svc : gross;
          const taxes = taxableBase * taxRate;
          const net = gross + svc - taxes;
          return {
            employee_id: emp.id,
            hours: hrs,
            gross_pay: gross,
            service_charge: svc,
            taxes,
            deductions: 0,
            net_pay: net,
          };
        })
        .filter((i) => i.gross_pay > 0);

      const totals = items.reduce(
        (a, i) => ({
          g: a.g + i.gross_pay,
          t: a.t + i.taxes,
          n: a.n + i.net_pay,
          s: a.s + i.service_charge,
        }),
        { g: 0, t: 0, n: 0, s: 0 },
      );

      const { data: run, error } = await supabase
        .from("payroll_runs")
        .insert({
          period_start: f.period_start,
          period_end: f.period_end,
          pay_date: f.pay_date,
          total_gross: totals.g,
          total_taxes: totals.t,
          total_net: totals.n,
          service_charge_pool: totals.s,
        })
        .select()
        .single();
      if (error) throw error;
      if (items.length) {
        const { error: e2 } = await supabase
          .from("payroll_items")
          .insert(items.map((i) => ({ ...i, payroll_run_id: run.id })));
        if (e2) throw e2;
      }
      toast.success(`Run created — ${items.length} employees, ${fmtMoney(totals.n)} net`);
      onDone();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Period start</Label>
          <Input
            type="date"
            required
            value={f.period_start}
            onChange={(e) => setF({ ...f, period_start: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Period end</Label>
          <Input
            type="date"
            required
            value={f.period_end}
            onChange={(e) => setF({ ...f, period_end: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Pay date</Label>
          <Input
            type="date"
            required
            value={f.pay_date}
            onChange={(e) => setF({ ...f, pay_date: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Tax rate (%)</Label>
          <Input
            type="number"
            step="0.1"
            value={f.tax_rate}
            onChange={(e) => setF({ ...f, tax_rate: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 col-span-2">
          <Label>Service charge pool ($)</Label>
          <Input
            type="number"
            step="0.01"
            value={f.service_charge_pool}
            onChange={(e) => setF({ ...f, service_charge_pool: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Distributed per the rule in Settings → Payroll.
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Calculates gross from active employees' shifts (hourly) or annual salary ÷ 26 (salary),
        applies tax rate, creates per-employee items.
      </p>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Running…" : "Generate team costs"}
      </Button>
    </form>
  );
}
