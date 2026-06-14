// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { fmtMoney, fmtNumber } from "@/lib/format";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/DataTable";
import { Download } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Performance Reports — Lofty Studios" }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const [start, setStart] = useState(monthStart);
  const [end, setEnd] = useState(today);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Reports</h2>
          <p className="text-sm text-muted-foreground">
            Campaign financials, cashflow, retainers, expenses and team cost insights for any
            period.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div>
            <Label className="text-xs">From</Label>
            <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">To</Label>
            <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
      </div>

      <Tabs defaultValue="pnl">
        <TabsList>
          <TabsTrigger value="pnl">Profit &amp; Loss</TabsTrigger>
          <TabsTrigger value="wastage">Wastage</TabsTrigger>
          <TabsTrigger value="payroll">Team cost forecast</TabsTrigger>
        </TabsList>

        <TabsContent value="pnl" className="mt-4">
          <PnLReport start={start} end={end} />
        </TabsContent>
        <TabsContent value="wastage" className="mt-4">
          <WastageReport start={start} end={end} />
        </TabsContent>
        <TabsContent value="payroll" className="mt-4">
          <PayrollForecast />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PnLReport({ start, end }: { start: string; end: string }) {
  const { data } = useQuery({
    queryKey: ["reports", "pnl", start, end],
    queryFn: async () => {
      const [sales, txns, payroll] = await Promise.all([
        supabase.from("daily_sales").select("*").gte("sales_date", start).lte("sales_date", end),
        supabase
          .from("transactions")
          .select("amount,type,tax_amount,categories(name,kind)")
          .gte("occurred_on", start)
          .lte("occurred_on", end),
        supabase
          .from("payroll_runs")
          .select("total_gross,total_taxes,total_net")
          .gte("period_end", start)
          .lte("period_end", end),
      ]);
      const grossSales = (sales.data ?? []).reduce((a, s) => a + Number(s.net_sales || 0), 0);
      const taxCollected = (sales.data ?? []).reduce((a, s) => a + Number(s.tax_collected || 0), 0);
      const otherIncome = (txns.data ?? [])
        .filter((t) => t.type === "income")
        .reduce((a, t) => a + Number(t.amount), 0);
      const totalRevenue = grossSales + otherIncome;
      const byCat = new Map<string, number>();
      for (const t of txns.data ?? []) {
        if (t.type !== "expense") continue;
        const k = (t.categories as { name?: string } | null)?.name ?? "Uncategorized";
        byCat.set(k, (byCat.get(k) ?? 0) + Number(t.amount));
      }
      const totalExpenses = Array.from(byCat.values()).reduce((a, v) => a + v, 0);
      const payrollTotal = (payroll.data ?? []).reduce((a, p) => a + Number(p.total_gross || 0), 0);
      return {
        totalRevenue,
        otherIncome,
        grossSales,
        totalExpenses,
        netProfit: totalRevenue - totalExpenses,
        expenseByCategory: Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]),
        payrollTotal,
        taxCollected,
      };
    },
  });

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ["Profit & Loss", `${start} to ${end}`],
      [],
      ["Revenue"],
      ["Sales (net)", data.grossSales.toFixed(2)],
      ["Other income", data.otherIncome.toFixed(2)],
      ["Total revenue", data.totalRevenue.toFixed(2)],
      [],
      ["Expenses by category"],
      ...data.expenseByCategory.map(([k, v]) => [k, v.toFixed(2)]),
      ["Total expenses", data.totalExpenses.toFixed(2)],
      [],
      ["Net profit", data.netProfit.toFixed(2)],
      ["Tax collected (sales)", data.taxCollected.toFixed(2)],
      ["Payroll (gross, runs in period)", data.payrollTotal.toFixed(2)],
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pnl_${start}_${end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) return <div className="text-muted-foreground">Loading…</div>;
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Profit &amp; Loss</h3>
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download className="h-4 w-4 mr-1.5" /> Export CSV
        </Button>
      </div>
      <div className="space-y-1 text-sm">
        <div className="font-medium pt-2 pb-1 text-muted-foreground uppercase text-xs tracking-wide">
          Revenue
        </div>
        <Row label="Sales (net)" value={data.grossSales} />
        <Row label="Other income" value={data.otherIncome} />
        <Row label="Total revenue" value={data.totalRevenue} bold border />
        <div className="font-medium pt-4 pb-1 text-muted-foreground uppercase text-xs tracking-wide">
          Expenses
        </div>
        {data.expenseByCategory.map(([k, v]) => (
          <Row key={k} label={k} value={v} negative />
        ))}
        <Row label="Total expenses" value={data.totalExpenses} bold negative border />
        <Row
          label="Net profit"
          value={data.netProfit}
          bold
          border
          className={`mt-4 text-base ${data.netProfit >= 0 ? "text-success" : "text-destructive"}`}
        />
        <div className="pt-6 text-xs text-muted-foreground space-y-1">
          <div>
            Sales tax collected in period:{" "}
            <span className="tabular-nums">{fmtMoney(data.taxCollected)}</span>
          </div>
          <div>
            Payroll gross in period:{" "}
            <span className="tabular-nums">{fmtMoney(data.payrollTotal)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function WastageReport({ start, end }: { start: string; end: string }) {
  const { data } = useQuery({
    queryKey: ["reports", "wastage", start, end],
    queryFn: async () => {
      const { data: moves } = await supabase
        .from("inventory_movements")
        .select(
          "quantity, unit_cost, movement_type, occurred_on, notes, inventory_items(name, unit, cost_per_unit)",
        )
        .in("movement_type", ["waste", "usage"])
        .gte("occurred_on", start)
        .lte("occurred_on", end);
      const rows = moves ?? [];
      type Agg = {
        name: string;
        unit: string;
        wasteQty: number;
        wasteCost: number;
        usageQty: number;
        usageCost: number;
      };
      const map = new Map<string, Agg>();
      let totalWasteCost = 0,
        totalUsageCost = 0;
      for (const r of rows) {
        const item = r.inventory_items as {
          name?: string;
          unit?: string;
          cost_per_unit?: number;
        } | null;
        const key = item?.name ?? "—";
        const cost = Number(r.unit_cost ?? item?.cost_per_unit ?? 0) * Number(r.quantity);
        const a = map.get(key) ?? {
          name: key,
          unit: item?.unit ?? "",
          wasteQty: 0,
          wasteCost: 0,
          usageQty: 0,
          usageCost: 0,
        };
        if (r.movement_type === "waste") {
          a.wasteQty += Number(r.quantity);
          a.wasteCost += cost;
          totalWasteCost += cost;
        } else {
          a.usageQty += Number(r.quantity);
          a.usageCost += cost;
          totalUsageCost += cost;
        }
        map.set(key, a);
      }
      const items = Array.from(map.values())
        .filter((a) => a.wasteQty > 0)
        .sort((a, b) => b.wasteCost - a.wasteCost);
      return { items, totalWasteCost, totalUsageCost };
    },
  });

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ["Wastage Report", `${start} to ${end}`],
      [],
      ["Item", "Unit", "Waste qty", "Waste ETB", "Usage qty", "Usage ETB", "Waste % of usage"],
      ...data.items.map((i) => [
        i.name,
        i.unit,
        i.wasteQty.toFixed(2),
        i.wasteCost.toFixed(2),
        i.usageQty.toFixed(2),
        i.usageCost.toFixed(2),
        i.usageCost > 0 ? ((i.wasteCost / i.usageCost) * 100).toFixed(1) + "%" : "—",
      ]),
      [],
      ["Total waste", data.totalWasteCost.toFixed(2)],
      ["Total usage", data.totalUsageCost.toFixed(2)],
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wastage_${start}_${end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) return <div className="text-muted-foreground">Loading…</div>;
  const wastePct = data.totalUsageCost > 0 ? (data.totalWasteCost / data.totalUsageCost) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground uppercase">Total waste</div>
          <div className="text-2xl font-semibold tabular-nums text-destructive">
            {fmtMoney(data.totalWasteCost)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground uppercase">Total usage</div>
          <div className="text-2xl font-semibold tabular-nums">{fmtMoney(data.totalUsageCost)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground uppercase">Waste % of usage</div>
          <div
            className={`text-2xl font-semibold tabular-nums ${wastePct > 5 ? "text-destructive" : ""}`}
          >
            {wastePct.toFixed(1)}%
          </div>
        </Card>
      </div>
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download className="h-4 w-4 mr-1.5" /> Export CSV
        </Button>
      </div>
      <DataTable
        rows={data.items}
        empty="No waste logged in this period."
        cols={[
          { header: "Item", cell: (r) => <span className="font-medium">{r.name}</span> },
          {
            header: "Waste qty",
            className: "text-right tabular-nums",
            cell: (r) => `${fmtNumber(r.wasteQty, 2)} ${r.unit}`,
          },
          {
            header: "Waste ETB",
            className: "text-right tabular-nums text-destructive font-medium",
            cell: (r) => fmtMoney(r.wasteCost),
          },
          {
            header: "Usage qty",
            className: "text-right tabular-nums",
            cell: (r) => `${fmtNumber(r.usageQty, 2)} ${r.unit}`,
          },
          {
            header: "Usage ETB",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.usageCost),
          },
          {
            header: "% of usage",
            className: "text-right tabular-nums",
            cell: (r) =>
              r.usageCost > 0 ? `${((r.wasteCost / r.usageCost) * 100).toFixed(1)}%` : "—",
          },
        ]}
      />
    </div>
  );
}

type Emp = {
  id: string;
  full_name: string;
  job_title: string | null;
  status: string;
  employment_type: "hourly" | "salary";
  hourly_rate: number;
  annual_salary: number;
  monthly_salary: number;
  avg_weekly_hours: number;
  tax_rate: number;
  pay_schedule: string;
};
type Component = {
  id: string;
  employee_id: string;
  kind: string;
  label: string;
  amount: number;
  frequency: string;
  active: boolean;
};

function monthlyCostFor(e: Emp, comps: Component[]) {
  let base = 0;
  if (e.employment_type === "salary") {
    base = Number(e.monthly_salary) > 0 ? Number(e.monthly_salary) : Number(e.annual_salary) / 12;
  } else {
    base = Number(e.hourly_rate) * Number(e.avg_weekly_hours) * 4.333;
  }
  let adds = 0,
    deducts = 0;
  for (const c of comps.filter((c) => c.employee_id === e.id && c.active)) {
    const monthly =
      c.frequency === "monthly"
        ? Number(c.amount)
        : c.frequency === "weekly"
          ? Number(c.amount) * 4.333
          : c.frequency === "annual"
            ? Number(c.amount) / 12
            : Number(c.amount) *
              (e.pay_schedule === "weekly"
                ? 4.333
                : e.pay_schedule === "biweekly"
                  ? 2.167
                  : e.pay_schedule === "semimonthly"
                    ? 2
                    : 1);
    if (c.kind === "deduction") deducts += monthly;
    else if (
      c.kind === "bonus" ||
      c.kind === "allowance" ||
      c.kind === "reimbursement" ||
      c.kind === "benefit"
    )
      adds += monthly;
  }
  const gross = base + adds;
  const tax = gross * (Number(e.tax_rate) / 100);
  const net = gross - tax - deducts;
  return { base, adds, deducts, gross, tax, net };
}

function PayrollForecast() {
  const { data } = useQuery({
    queryKey: ["reports", "payroll-forecast"],
    queryFn: async () => {
      const [emps, comps] = await Promise.all([
        supabase.from("employees").select("*").eq("status", "active").order("full_name"),
        supabase.from("pay_components").select("*"),
      ]);
      return {
        emps: (emps.data ?? []) as unknown as Emp[],
        comps: (comps.data ?? []) as unknown as Component[],
      };
    },
  });

  if (!data) return <div className="text-muted-foreground">Loading…</div>;

  const rows = data.emps.map((e) => ({ e, ...monthlyCostFor(e, data.comps) }));
  const totals = rows.reduce(
    (a, r) => ({
      gross: a.gross + r.gross,
      tax: a.tax + r.tax,
      deducts: a.deducts + r.deducts,
      net: a.net + r.net,
    }),
    { gross: 0, tax: 0, deducts: 0, net: 0 },
  );

  const exportCsv = () => {
    const out = [
      ["Monthly Payroll Forecast"],
      [],
      ["Employee", "Title", "Type", "Base", "Additions", "Deductions", "Gross", "Tax", "Net"],
      ...rows.map((r) => [
        r.e.full_name,
        r.e.job_title ?? "",
        r.e.employment_type,
        r.base.toFixed(2),
        r.adds.toFixed(2),
        r.deducts.toFixed(2),
        r.gross.toFixed(2),
        r.tax.toFixed(2),
        r.net.toFixed(2),
      ]),
      [],
      [
        "TOTALS",
        "",
        "",
        "",
        "",
        "",
        totals.gross.toFixed(2),
        totals.tax.toFixed(2),
        totals.net.toFixed(2),
      ],
    ];
    const csv = out
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payroll_forecast.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground uppercase">Monthly gross</div>
          <div className="text-2xl font-semibold tabular-nums">{fmtMoney(totals.gross)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground uppercase">Monthly tax</div>
          <div className="text-2xl font-semibold tabular-nums">{fmtMoney(totals.tax)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground uppercase">Monthly deductions</div>
          <div className="text-2xl font-semibold tabular-nums">{fmtMoney(totals.deducts)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground uppercase">Monthly net</div>
          <div className="text-2xl font-semibold tabular-nums text-success">
            {fmtMoney(totals.net)}
          </div>
        </Card>
      </div>
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download className="h-4 w-4 mr-1.5" /> Export CSV
        </Button>
      </div>
      <DataTable
        rows={rows}
        empty="No active employees yet."
        cols={[
          { header: "Employee", cell: (r) => <span className="font-medium">{r.e.full_name}</span> },
          { header: "Title", cell: (r) => r.e.job_title ?? "—" },
          {
            header: "Type",
            cell: (r) => <span className="capitalize">{r.e.employment_type}</span>,
          },
          { header: "Base", className: "text-right tabular-nums", cell: (r) => fmtMoney(r.base) },
          {
            header: "Additions",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.adds),
          },
          {
            header: "Deductions",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.deducts),
          },
          {
            header: "Gross",
            className: "text-right tabular-nums font-medium",
            cell: (r) => fmtMoney(r.gross),
          },
          { header: "Tax", className: "text-right tabular-nums", cell: (r) => fmtMoney(r.tax) },
          {
            header: "Net",
            className: "text-right tabular-nums font-medium text-success",
            cell: (r) => fmtMoney(r.net),
          },
        ]}
      />
      <p className="text-xs text-muted-foreground">
        Hourly cost = rate × avg weekly hours × 4.333. Salaried = monthly salary (or annual ÷ 12).
        Components are normalized to monthly based on their frequency and the employee's pay
        schedule.
      </p>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  negative,
  border,
  className,
}: {
  label: string;
  value: number;
  bold?: boolean;
  negative?: boolean;
  border?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex justify-between py-1.5 ${border ? "border-t mt-1 pt-2" : ""} ${className ?? ""}`}
    >
      <span className={bold ? "font-semibold" : ""}>{label}</span>
      <span className={`tabular-nums ${bold ? "font-semibold" : ""}`}>
        {negative ? "−" : ""}
        {fmtMoney(Math.abs(value))}
      </span>
    </div>
  );
}
