// @ts-nocheck
import { toastDbError } from "@/lib/db-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { TeamRolesManager } from "@/components/TeamRolesManager";
import { IntegrationsSettings } from "@/components/IntegrationsSettings";
import { ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Studio Settings — Lofty Studios Production" }] }),
  component: SettingsPage,
});

type TaxSettings = { rate: number; auto_calc: boolean; label: string };
type AlertCfg = {
  bill_due_days: number;
  tax_filing_month: number;
  tax_lead_days: number;
  low_stock_multiplier: number;
  weeks_of_cover_min: number;
};
type PayrollCfg = {
  service_charge_distribution: "equal" | "by_hours" | "by_role_weight";
  service_charge_taxable: boolean;
};

function SettingsPage() {
  const qc = useQueryClient();
  const { data: all } = useQuery({
    queryKey: ["settings", "all"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("key,value");
      const map = new Map((data ?? []).map((row) => [row.key, row.value]));
      return {
        tax: (map.get("tax") as TaxSettings | undefined) ?? {
          rate: 0,
          auto_calc: false,
          label: "VAT",
        },
        alerts: {
          bill_due_days: Number(map.get("alerts.bill_due_days") ?? 7),
          tax_filing_month: Number(map.get("alerts.tax_filing_month") ?? 4),
          tax_lead_days: Number(map.get("alerts.tax_lead_days") ?? 30),
          low_stock_multiplier: Number(map.get("alerts.low_stock_multiplier") ?? 1),
          weeks_of_cover_min: Number(map.get("alerts.weeks_of_cover_min") ?? 1),
        } as AlertCfg,
        payroll: {
          service_charge_distribution:
            (map.get(
              "payroll.service_charge_distribution",
            ) as PayrollCfg["service_charge_distribution"]) ?? "by_hours",
          service_charge_taxable: Boolean(map.get("payroll.service_charge_taxable") ?? true),
        } as PayrollCfg,
      };
    },
  });

  const [tax, setTax] = useState<TaxSettings>({ rate: 0, auto_calc: false, label: "VAT" });
  const [alerts, setAlerts] = useState<AlertCfg>({
    bill_due_days: 7,
    tax_filing_month: 4,
    tax_lead_days: 30,
    low_stock_multiplier: 1,
    weeks_of_cover_min: 1,
  });
  const [payroll, setPayroll] = useState<PayrollCfg>({
    service_charge_distribution: "by_hours",
    service_charge_taxable: true,
  });
  useEffect(() => {
    if (all) {
      setTax(all.tax);
      setAlerts(all.alerts);
      setPayroll(all.payroll);
    }
  }, [all]);

  const upsert = async (rows: { key: string; value: unknown }[]) => {
    const { error } = await supabase.from("app_settings").upsert(
      rows.map((row) => ({
        key: row.key,
        value: row.value as never,
        updated_at: new Date().toISOString(),
      })),
    );
    if (error) throw error;
  };

  const saveTax = useMutation({
    mutationFn: () =>
      upsert([
        {
          key: "tax",
          value: {
            rate: Number(tax.rate) || 0,
            auto_calc: !!tax.auto_calc,
            label: tax.label || "VAT",
          },
        },
      ]),
    onSuccess: () => {
      toast.success("Tax saved");
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (error: Error) => toastDbError(error),
  });
  const saveAlerts = useMutation({
    mutationFn: () =>
      upsert([
        { key: "alerts.bill_due_days", value: Number(alerts.bill_due_days) },
        { key: "alerts.tax_filing_month", value: Number(alerts.tax_filing_month) },
        { key: "alerts.tax_lead_days", value: Number(alerts.tax_lead_days) },
        { key: "alerts.low_stock_multiplier", value: Number(alerts.low_stock_multiplier) },
        { key: "alerts.weeks_of_cover_min", value: Number(alerts.weeks_of_cover_min) },
      ]),
    onSuccess: () => {
      toast.success("Alerts saved");
      qc.invalidateQueries({ queryKey: ["settings"] });
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (error: Error) => toastDbError(error),
  });
  const savePayroll = useMutation({
    mutationFn: () =>
      upsert([
        { key: "payroll.service_charge_distribution", value: payroll.service_charge_distribution },
        { key: "payroll.service_charge_taxable", value: !!payroll.service_charge_taxable },
      ]),
    onSuccess: () => {
      toast.success("Payroll saved");
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Studio Settings</h2>
        <p className="text-sm text-muted-foreground">
          Configure Lofty Studios access roles, connected apps, studio defaults and alert
          thresholds. Owner-only.
        </p>
      </div>

      <Card className="p-5 border-primary/20 bg-primary/5">
        <div className="flex gap-3">
          <ShieldCheck className="h-5 w-5 text-primary mt-0.5" />
          <div>
            <h3 className="font-semibold">Production integrations are enabled</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Lofty Studios keeps email/password app access only, while owner-controlled
              ChatGPT/OpenAI planning and Google Calendar event sync live in Studio Settings →
              Integrations.
            </p>
          </div>
        </div>
      </Card>

      <IntegrationsSettings />

      <TeamRolesManager />

      <Card className="p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold">Tax</h3>
          <p className="text-xs text-muted-foreground">
            Used to auto-calculate tax on new transactions and the tax-payable dashboard KPI.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Tax label</Label>
            <Input
              value={tax.label}
              onChange={(event) => setTax({ ...tax, label: event.target.value })}
              placeholder="VAT / Sales Tax"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Rate (%)</Label>
            <Input
              type="number"
              step="0.01"
              value={tax.rate}
              onChange={(event) => setTax({ ...tax, rate: Number(event.target.value) })}
            />
          </div>
        </div>
        <div className="flex items-center justify-between p-3 rounded-md border bg-muted/30">
          <div>
            <div className="text-sm font-medium">Auto-calculate tax on transactions</div>
            <div className="text-xs text-muted-foreground">
              When enabled, the New Transaction form will split each amount into subtotal + tax
              automatically.
            </div>
          </div>
          <Switch
            checked={tax.auto_calc}
            onCheckedChange={(value) => setTax({ ...tax, auto_calc: value })}
          />
        </div>
        <Button onClick={() => saveTax.mutate()} disabled={saveTax.isPending}>
          {saveTax.isPending ? "Saving…" : "Save tax"}
        </Button>
      </Card>

      <Card className="p-6">
        <h3 className="text-base font-semibold mb-2">Tax / VAT payable tracking</h3>
        <p className="text-sm text-muted-foreground">
          The dashboard tax payable KPI = tax collected on sales/income minus transactions in any
          category named <span className="font-mono mx-1">Tax Remittance</span>. Create that expense
          category and log each government payment there to reduce the balance.
        </p>
      </Card>

      <Card className="p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold">Alerts</h3>
          <p className="text-xs text-muted-foreground">
            Thresholds that drive the bell icon and dashboard attention cards.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Bill due-soon window (days)</Label>
            <Input
              type="number"
              min={0}
              value={alerts.bill_due_days}
              onChange={(event) =>
                setAlerts({ ...alerts, bill_due_days: Number(event.target.value) })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Tax filing month (1–12)</Label>
            <Input
              type="number"
              min={1}
              max={12}
              value={alerts.tax_filing_month}
              onChange={(event) =>
                setAlerts({ ...alerts, tax_filing_month: Number(event.target.value) })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Tax filing lead time (days)</Label>
            <Input
              type="number"
              min={0}
              value={alerts.tax_lead_days}
              onChange={(event) =>
                setAlerts({ ...alerts, tax_lead_days: Number(event.target.value) })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Low-stock multiplier</Label>
            <Input
              type="number"
              step="0.1"
              min={0}
              value={alerts.low_stock_multiplier}
              onChange={(event) =>
                setAlerts({ ...alerts, low_stock_multiplier: Number(event.target.value) })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Minimum weeks of cover</Label>
            <Input
              type="number"
              step="0.1"
              min={0}
              value={alerts.weeks_of_cover_min}
              onChange={(event) =>
                setAlerts({ ...alerts, weeks_of_cover_min: Number(event.target.value) })
              }
            />
          </div>
        </div>
        <Button onClick={() => saveAlerts.mutate()} disabled={saveAlerts.isPending}>
          {saveAlerts.isPending ? "Saving…" : "Save alerts"}
        </Button>
      </Card>

      <Card className="p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold">Team Costs — Service Charge</h3>
          <p className="text-xs text-muted-foreground">
            How service-charge or bonus pools are split across active team members.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Distribution rule</Label>
            <Select
              value={payroll.service_charge_distribution}
              onValueChange={(value) =>
                setPayroll({
                  ...payroll,
                  service_charge_distribution: value as PayrollCfg["service_charge_distribution"],
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="equal">Equal split</SelectItem>
                <SelectItem value="by_hours">By hours worked</SelectItem>
                <SelectItem value="by_role_weight">
                  By role weight (hourly = 1.0, salaried = 0.5)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex items-center justify-between p-3 rounded-md border bg-muted/30">
          <div>
            <div className="text-sm font-medium">Service charge is taxable</div>
            <div className="text-xs text-muted-foreground">
              Include service charge in the gross taxed at the employee's tax rate.
            </div>
          </div>
          <Switch
            checked={payroll.service_charge_taxable}
            onCheckedChange={(value) => setPayroll({ ...payroll, service_charge_taxable: value })}
          />
        </div>
        <Button onClick={() => savePayroll.mutate()} disabled={savePayroll.isPending}>
          {savePayroll.isPending ? "Saving…" : "Save team cost settings"}
        </Button>
      </Card>
    </div>
  );
}
