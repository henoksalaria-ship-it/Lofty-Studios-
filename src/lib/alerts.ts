// @ts-nocheck
import { supabase } from "@/integrations/supabase/client";
import { fmtMoney } from "@/lib/format";

export type AlertSeverity = "info" | "warning" | "critical";
export type AlertItem = {
  id: string;
  severity: AlertSeverity;
  category: "bill" | "tax" | "inventory";
  title: string;
  detail: string;
  href?: string;
};

export type AlertSettings = {
  bill_due_days: number;
  tax_filing_month: number;
  tax_lead_days: number;
  low_stock_multiplier: number;
  weeks_of_cover_min: number;
};

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  bill_due_days: 7,
  tax_filing_month: 4,
  tax_lead_days: 30,
  low_stock_multiplier: 1,
  weeks_of_cover_min: 1,
};

export async function loadAlertSettings(): Promise<AlertSettings> {
  const { data } = await supabase.from("app_settings").select("key,value").like("key", "alerts.%");
  const settings = { ...DEFAULT_ALERT_SETTINGS };
  for (const row of data ?? []) {
    const key = row.key.replace("alerts.", "") as keyof AlertSettings;
    const value = row.value as unknown;
    if (typeof value === "number" && key in settings) settings[key] = value as never;
  }
  return settings;
}

function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export async function computeAlerts(settings: AlertSettings): Promise<AlertItem[]> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + settings.bill_due_days);

  const [bills, items, movements] = await Promise.all([
    supabase
      .from("ap_bills")
      .select("id,bill_number,due_date,amount,amount_paid,status,vendors(name)")
      .in("status", ["open", "partial", "overdue"]),
    supabase
      .from("inventory_items")
      .select("id,name,current_stock,reorder_point,unit,item_class,weekly_par")
      .eq("item_class", "perishable"),
    supabase
      .from("inventory_movements")
      .select("item_id,quantity,movement_type,occurred_on")
      .in("movement_type", ["usage", "waste"])
      .gte("occurred_on", new Date(today.getTime() - 28 * 86400000).toISOString().slice(0, 10)),
  ]);

  const alerts: AlertItem[] = [];

  for (const bill of bills.data ?? []) {
    const due = new Date(bill.due_date);
    const balance = Number(bill.amount) - Number(bill.amount_paid);
    if (balance <= 0) continue;
    const vendorName = (bill.vendors as { name?: string } | null)?.name ?? "Vendor";
    if (due < today) {
      alerts.push({
        id: `bill-${bill.id}`,
        severity: "critical",
        category: "bill",
        title: `Overdue: ${vendorName}`,
        detail: `${bill.bill_number ?? "Bill"} — ${fmtMoney(balance)}, due ${bill.due_date}`,
        href: "/bills",
      });
    } else if (due <= horizon) {
      alerts.push({
        id: `bill-${bill.id}`,
        severity: "warning",
        category: "bill",
        title: `Due soon: ${vendorName}`,
        detail: `${bill.bill_number ?? "Bill"} — ${fmtMoney(balance)} in ${daysBetween(today, due)}d`,
        href: "/bills",
      });
    }
  }

  const filing = new Date(today.getFullYear(), settings.tax_filing_month - 1, 1);
  if (filing < today) filing.setFullYear(filing.getFullYear() + 1);
  const daysToTax = daysBetween(today, filing);
  if (daysToTax <= settings.tax_lead_days) {
    alerts.push({
      id: "tax-yearly",
      severity: daysToTax <= 7 ? "critical" : "warning",
      category: "tax",
      title: "Yearly tax filing approaching",
      detail: `${daysToTax} day${daysToTax === 1 ? "" : "s"} until ${filing.toDateString()}`,
      href: "/settings",
    });
  }

  const sevenAgo = new Date(today.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const usage = new Map<string, number>();
  for (const movement of movements.data ?? []) {
    if (movement.occurred_on >= sevenAgo)
      usage.set(movement.item_id, (usage.get(movement.item_id) ?? 0) + Number(movement.quantity));
  }
  for (const item of items.data ?? []) {
    const stock = Number(item.current_stock);
    const reorder = Number(item.reorder_point ?? 0) * settings.low_stock_multiplier;
    const weeklyUsage = usage.get(item.id) ?? 0;
    const weeksOfCover = weeklyUsage > 0 ? stock / weeklyUsage : Infinity;
    if (stock <= reorder && reorder > 0) {
      alerts.push({
        id: `inv-low-${item.id}`,
        severity: "warning",
        category: "inventory",
        title: `Low stock: ${item.name}`,
        detail: `${stock} ${item.unit} on hand (reorder at ${reorder})`,
        href: "/inventory",
      });
    } else if (weeksOfCover < settings.weeks_of_cover_min && weeklyUsage > 0) {
      alerts.push({
        id: `inv-cover-${item.id}`,
        severity: "critical",
        category: "inventory",
        title: `Running out: ${item.name}`,
        detail: `${stock} ${item.unit} — ~${weeksOfCover.toFixed(1)} week(s) of cover`,
        href: "/inventory",
      });
    }
  }

  alerts.sort((a, b) => {
    const order = { critical: 0, warning: 1, info: 2 } as const;
    return order[a.severity] - order[b.severity];
  });
  return alerts;
}
