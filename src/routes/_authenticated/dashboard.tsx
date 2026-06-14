// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMemo, useState } from "react";
import { fmtMoney, fmtNumber } from "@/lib/format";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Users,
  AlertCircle,
  Receipt,
  Landmark,
  Scale,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Studio Overview — Lofty Studios" }] }),
  component: Dashboard,
});

const iso = (d: Date) => d.toISOString().slice(0, 10);

type Period =
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "quarter"
  | "year"
  | "custom_day"
  | "custom_range";

function rangeFor(
  period: Period,
  customFrom: string,
  customTo: string,
  offset = 0,
): { from: string; to: string; label: string } {
  const now = new Date();
  if (period === "custom_day") return { from: customFrom, to: customFrom, label: customFrom };
  if (period === "custom_range")
    return { from: customFrom, to: customTo, label: `${customFrom} → ${customTo}` };
  if (period === "today" || period === "yesterday") {
    const d = new Date(now);
    d.setDate(d.getDate() + offset + (period === "yesterday" ? -1 : 0));
    return {
      from: iso(d),
      to: iso(d),
      label: offset === 0 ? (period === "today" ? "Today" : "Yesterday") : iso(d),
    };
  }
  if (period === "week") {
    const end = new Date(now);
    end.setDate(end.getDate() + offset * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    return { from: iso(start), to: iso(end), label: `Week: ${iso(start)} → ${iso(end)}` };
  }
  if (period === "month") {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return {
      from: iso(d),
      to: iso(end),
      label: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    };
  }
  if (period === "quarter") {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3 + offset * 3;
    const start = new Date(now.getFullYear(), qStartMonth, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 3, 0);
    return {
      from: iso(start),
      to: iso(end),
      label: `Q${Math.floor(start.getMonth() / 3) + 1} ${start.getFullYear()}`,
    };
  }
  const start = new Date(now.getFullYear() + offset, 0, 1);
  const end = new Date(now.getFullYear() + offset, 11, 31);
  return { from: iso(start), to: iso(end), label: `${start.getFullYear()}` };
}

function Dashboard() {
  const [period, setPeriod] = useState<Period>("week");
  const [periodOffset, setPeriodOffset] = useState(0);
  const [customFrom, setCustomFrom] = useState(iso(new Date()));
  const [customTo, setCustomTo] = useState(iso(new Date()));
  const range = useMemo(
    () => rangeFor(period, customFrom, customTo, periodOffset),
    [period, customFrom, customTo, periodOffset],
  );
  const singleDay = range.from === range.to;

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", range.from, range.to, period, periodOffset],
    queryFn: async () => {
      const [sales, txns, bills, employees, lowStock] = await Promise.all([
        supabase
          .from("daily_sales")
          .select("*")
          .gte("sales_date", range.from)
          .lte("sales_date", range.to)
          .order("sales_date"),
        supabase
          .from("transactions")
          .select("*, categories(name,kind)")
          .gte("occurred_on", range.from)
          .lte("occurred_on", range.to),
        supabase.from("ap_bills").select("*").in("status", ["open", "partial", "overdue"]),
        supabase.from("employees").select("id,status").eq("status", "active"),
        supabase.from("inventory_items").select("name,current_stock,reorder_point,unit"),
      ]);

      const salesRows = sales.data ?? [];
      const txnRows = txns.data ?? [];
      const billRows = bills.data ?? [];

      const salesRevenue = salesRows.reduce((a, s) => a + Number(s.net_sales || 0), 0);
      const incomeTxn = txnRows
        .filter((t) => t.type === "income")
        .reduce((a, t) => a + Number(t.amount), 0);
      const expenses = txnRows
        .filter((t) => t.type === "expense")
        .reduce((a, t) => a + Number(t.amount), 0);
      const revenue = salesRevenue + incomeTxn;
      const closingBalance = revenue - expenses;

      const taxFromSales = salesRows.reduce((a, s) => a + Number(s.tax_collected || 0), 0);
      const taxFromIncome = txnRows
        .filter((t) => t.type === "income")
        .reduce((a, t) => a + Number(t.tax_amount || 0), 0);
      const taxCollected = taxFromSales + taxFromIncome;
      const taxRemitted = txnRows
        .filter(
          (t) =>
            t.type === "expense" &&
            (t.categories as { name?: string } | null)?.name?.toLowerCase() === "tax remittance",
        )
        .reduce((a, t) => a + Number(t.amount), 0);
      const taxPayable = taxCollected - taxRemitted;

      const apOpen = billRows.reduce((a, b) => a + (Number(b.amount) - Number(b.amount_paid)), 0);

      const byCat = new Map<string, number>();
      for (const t of txnRows) {
        if (t.type !== "expense") continue;
        const k = (t.categories as { name?: string } | null)?.name ?? "Uncategorized";
        byCat.set(k, (byCat.get(k) ?? 0) + Number(t.amount));
      }
      const expenseByCategory = Array.from(byCat.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8);

      const trend = salesRows.map((s) => ({ date: s.sales_date, sales: Number(s.net_sales || 0) }));
      const low = (lowStock.data ?? []).filter(
        (i) => Number(i.current_stock) <= Number(i.reorder_point ?? 0),
      );

      return {
        revenue,
        expenses,
        closingBalance,
        taxCollected,
        taxPayable,
        apOpen,
        employees: employees.data?.length ?? 0,
        trend,
        expenseByCategory,
        lowStock: low,
      };
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Studio Overview</h2>
          <p className="text-sm text-muted-foreground">
            Lofty Studios v1.0 command dashboard · Showing:{" "}
            <span className="font-medium text-foreground">{range.label}</span>
          </p>
        </div>
        <div className="flex items-end gap-2 flex-wrap">
          <div className="space-y-1">
            <Label className="text-xs">Period</Label>
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="week">Week</SelectItem>
                <SelectItem value="month">Month</SelectItem>
                <SelectItem value="quarter">Quarter</SelectItem>
                <SelectItem value="year">Year</SelectItem>
                <SelectItem value="custom_day">Specific date</SelectItem>
                <SelectItem value="custom_range">Custom range</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {period === "custom_day" && (
            <div className="space-y-1">
              <Label className="text-xs">Date</Label>
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </div>
          )}
          {period === "custom_range" && (
            <>
              <div className="space-y-1">
                <Label className="text-xs">From</Label>
                <Input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">To</Label>
                <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
              </div>
            </>
          )}
          {period !== "custom_day" && period !== "custom_range" && (
            <div className="flex items-center gap-1 pb-0.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setPeriodOffset((v) => v - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setPeriodOffset(0)}>
                Current
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setPeriodOffset((v) => v + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {isLoading || !data ? (
        <div className="text-muted-foreground">Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
            {[
              { label: "Campaign Revenue", value: fmtMoney(data.revenue), icon: TrendingUp },
              { label: "Production Spend", value: fmtMoney(data.expenses), icon: TrendingDown },
              {
                label: singleDay ? "Closing Balance" : "Net (period)",
                value: fmtMoney(data.closingBalance),
                icon: Wallet,
                tone: data.closingBalance >= 0 ? "success" : "destructive",
              },
              { label: "Tax Collected", value: fmtMoney(data.taxCollected), icon: Landmark },
              {
                label: "Tax Payable",
                value: fmtMoney(data.taxPayable),
                icon: Scale,
                tone: data.taxPayable > 0 ? "warning" : "default",
              },
              { label: "Unpaid Retainers", value: fmtMoney(data.apOpen), icon: Receipt },
              { label: "Active Team", value: fmtNumber(data.employees), icon: Users },
            ].map((k) => (
              <Card key={k.label} className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    {k.label}
                  </span>
                  <k.icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div
                  className={`text-xl font-semibold tabular-nums ${k.tone === "success" ? "text-success" : k.tone === "destructive" ? "text-destructive" : k.tone === "warning" ? "text-warning" : ""}`}
                >
                  {k.value}
                </div>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="p-5 lg:col-span-2">
              <h3 className="text-sm font-medium mb-4">Revenue trend — {range.label}</h3>
              <div className="h-72">
                {data.trend.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                    No campaign revenue recorded in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.trend}>
                      <defs>
                        <linearGradient id="salesG" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="oklch(0.70 0.12 82)" stopOpacity={0.4} />
                          <stop offset="100%" stopColor="oklch(0.70 0.12 82)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.88 0.018 92)" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11 }}
                        tickFormatter={(d) => new Date(d).getDate().toString()}
                      />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v) => `Br ${Math.round(v / 1000)}k`}
                      />
                      <Tooltip formatter={(v: number) => fmtMoney(v)} />
                      <Area
                        type="monotone"
                        dataKey="sales"
                        stroke="oklch(0.70 0.12 82)"
                        fill="url(#salesG)"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-medium mb-4">Top production expense categories</h3>
              <div className="h-72">
                {data.expenseByCategory.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                    No expenses in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.expenseByCategory} layout="vertical" margin={{ left: 80 }}>
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v) => `Br ${Math.round(v / 1000)}k`}
                      />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={120} />
                      <Tooltip formatter={(v: number) => fmtMoney(v)} />
                      <Bar dataKey="value" fill="oklch(0.70 0.12 82)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
          </div>

          {data.lowStock.length > 0 && (
            <Card className="p-5">
              <div className="flex items-center gap-2 mb-3">
                <AlertCircle className="h-4 w-4 text-warning" />
                <h3 className="text-sm font-medium">Studio asset alerts</h3>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {data.lowStock.map((i) => (
                  <div key={i.name} className="border rounded-md p-3">
                    <div className="text-sm font-medium">{i.name}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {fmtNumber(i.current_stock, 2)} {i.unit} (reorder at{" "}
                      {fmtNumber(i.reorder_point ?? 0, 2)})
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
