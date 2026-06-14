// @ts-nocheck
import { toastDbError } from "@/lib/db-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMemo, useState } from "react";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { DataTable } from "@/components/DataTable";
import { fmtMoney, fmtDate } from "@/lib/format";
import { Plus, Trash2, CheckCircle2, Gauge, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/bills")({
  head: () => ({ meta: [{ title: "Bills & Retainers — Lofty Studios" }] }),
  component: BillsPage,
});

const STATUS_COLOR: Record<string, string> = {
  open: "bg-secondary text-secondary-foreground",
  partial: "bg-warning/20 text-foreground",
  paid: "bg-success/20 text-foreground",
  overdue: "bg-destructive/20 text-destructive",
  void: "bg-muted text-muted-foreground",
};

const BILL_TYPES = [
  { value: "vendor", label: "Vendor" },
  { value: "utility_electric", label: "Electric" },
  { value: "utility_water", label: "Water" },
  { value: "utility_gas", label: "Gas" },
  { value: "utility_internet", label: "Internet" },
  { value: "utility_waste", label: "Waste" },
  { value: "rent", label: "Rent" },
  { value: "insurance", label: "Insurance" },
  { value: "other", label: "Other" },
] as const;
type BillType = (typeof BILL_TYPES)[number]["value"];

function BillsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const { data: rows = [] } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ap_bills")
        .select("*, vendors(name)")
        .order("due_date", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: vendors = [] } = useQuery({
    queryKey: ["vendors-min"],
    queryFn: async () =>
      (await supabase.from("vendors").select("id,name").order("name")).data ?? [],
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ap_bills").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
  const markPaid = useMutation({
    mutationFn: async (row: { id: string; amount: number }) => {
      const { error } = await supabase
        .from("ap_bills")
        .update({ amount_paid: row.amount, status: "paid" })
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Marked paid");
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
  });

  const today = new Date().toISOString().slice(0, 10);
  const filtered = useMemo(
    () => rows.filter((r) => typeFilter === "all" || r.bill_type === typeFilter),
    [rows, typeFilter],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Bills (Accounts Payable)</h2>
          <p className="text-sm text-muted-foreground">
            Vendor bills, utilities, rent, insurance — all in one place.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-1.5" /> New bill
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New bill</DialogTitle>
            </DialogHeader>
            <BillForm
              vendors={vendors}
              onDone={() => {
                setOpen(false);
                qc.invalidateQueries({ queryKey: ["bills"] });
                qc.invalidateQueries({ queryKey: ["dashboard"] });
                qc.invalidateQueries({ queryKey: ["alerts"] });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="bills">
        <TabsList>
          <TabsTrigger value="bills">Bills</TabsTrigger>
          <TabsTrigger value="utilities">Utilities</TabsTrigger>
          <TabsTrigger value="insurance">Insurance</TabsTrigger>
        </TabsList>

        <TabsContent value="bills" className="mt-4 space-y-3">
          <div className="flex items-end gap-2">
            <div>
              <Label className="text-xs">Type</Label>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {BILL_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DataTable
            rows={filtered}
            empty="No bills tracked yet."
            cols={[
              {
                header: "Vendor",
                cell: (r) => (
                  <span className="font-medium">
                    {(r.vendors as { name?: string } | null)?.name ?? "—"}
                  </span>
                ),
              },
              {
                header: "Type",
                cell: (r) => (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-secondary capitalize">
                    {BILL_TYPES.find((b) => b.value === r.bill_type)?.label ?? r.bill_type}
                  </span>
                ),
              },
              { header: "Bill #", cell: (r) => r.bill_number || "—" },
              { header: "Bill date", cell: (r) => fmtDate(r.bill_date) },
              {
                header: "Due",
                cell: (r) => {
                  const overdue = r.status !== "paid" && r.due_date < today;
                  return (
                    <span className={overdue ? "text-destructive font-medium" : ""}>
                      {fmtDate(r.due_date)}
                      {overdue && <AlertTriangle className="inline h-3 w-3 ml-1" />}
                    </span>
                  );
                },
              },
              {
                header: "Amount",
                className: "text-right tabular-nums",
                cell: (r) => fmtMoney(r.amount),
              },
              {
                header: "Paid",
                className: "text-right tabular-nums",
                cell: (r) => fmtMoney(r.amount_paid),
              },
              {
                header: "Balance",
                className: "text-right tabular-nums font-medium",
                cell: (r) => fmtMoney(Number(r.amount) - Number(r.amount_paid)),
              },
              {
                header: "Status",
                cell: (r) => (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full capitalize ${STATUS_COLOR[r.status]}`}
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
                    {r.status !== "paid" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => markPaid.mutate({ id: r.id, amount: Number(r.amount) })}
                        title="Mark paid"
                      >
                        <CheckCircle2 className="h-4 w-4 text-success" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => del.mutate(r.id)}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="utilities" className="mt-4">
          <UtilitiesView vendors={vendors} />
        </TabsContent>
        <TabsContent value="insurance" className="mt-4">
          <InsuranceView />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function BillForm({
  vendors,
  onDone,
}: {
  vendors: { id: string; name: string }[];
  onDone: () => void;
}) {
  const [f, setF] = useState({
    vendor_id: "",
    bill_number: "",
    bill_type: "vendor" as BillType,
    bill_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    amount: "",
    notes: "",
    is_recurring: false,
    recurrence: "monthly" as "monthly" | "quarterly" | "yearly",
    recurrence_day: "1",
  });
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("ap_bills").insert({
      vendor_id: f.vendor_id || null,
      bill_number: f.bill_number || null,
      bill_type: f.bill_type,
      bill_date: f.bill_date,
      due_date: f.due_date,
      amount: Number(f.amount),
      notes: f.notes || null,
      is_recurring: f.is_recurring,
      recurrence: f.is_recurring ? f.recurrence : "none",
      recurrence_day: f.is_recurring ? Number(f.recurrence_day) : null,
    });
    setSaving(false);
    if (error) return toastDbError(error);
    toast.success("Bill added");
    onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select
            value={f.bill_type}
            onValueChange={(v) => setF({ ...f, bill_type: v as BillType })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BILL_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Vendor</Label>
          <Select value={f.vendor_id} onValueChange={(v) => setF({ ...f, vendor_id: v })}>
            <SelectTrigger>
              <SelectValue placeholder="Optional" />
            </SelectTrigger>
            <SelectContent>
              {vendors.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="space-y-1.5">
          <Label>Bill #</Label>
          <Input
            value={f.bill_number}
            onChange={(e) => setF({ ...f, bill_number: e.target.value })}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Amount</Label>
          <Input
            type="number"
            step="0.01"
            required
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Bill date</Label>
          <Input
            type="date"
            required
            value={f.bill_date}
            onChange={(e) => setF({ ...f, bill_date: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Due date</Label>
          <Input
            type="date"
            required
            value={f.due_date}
            onChange={(e) => setF({ ...f, due_date: e.target.value })}
          />
        </div>
      </div>
      <div className="flex items-center justify-between p-3 rounded-md border bg-muted/30">
        <div>
          <div className="text-sm font-medium">Recurring</div>
          <div className="text-xs text-muted-foreground">
            Flag this bill so future automation can clone it.
          </div>
        </div>
        <Switch checked={f.is_recurring} onCheckedChange={(v) => setF({ ...f, is_recurring: v })} />
      </div>
      {f.is_recurring && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Period</Label>
            <Select
              value={f.recurrence}
              onValueChange={(v) => setF({ ...f, recurrence: v as typeof f.recurrence })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="quarterly">Quarterly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Day of month</Label>
            <Input
              type="number"
              min={1}
              max={31}
              value={f.recurrence_day}
              onChange={(e) => setF({ ...f, recurrence_day: e.target.value })}
            />
          </div>
        </div>
      )}
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Save bill"}
      </Button>
    </form>
  );
}

type Meter = {
  id: string;
  name: string;
  bill_type: BillType;
  provider: string | null;
  meter_number: string | null;
  unit: string;
  rate_per_unit: number;
  fixed_fee: number;
  tax_rate: number;
  vendor_id: string | null;
  active: boolean;
};
type Reading = { id: string; meter_id: string; reading_date: string; reading_value: number };

function UtilitiesView({ vendors }: { vendors: { id: string; name: string }[] }) {
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);

  const { data: meters = [] } = useQuery({
    queryKey: ["utility_meters"],
    queryFn: async () =>
      (await supabase.from("utility_meters").select("*").order("name")).data ?? [],
  });
  const { data: readings = [] } = useQuery({
    queryKey: ["utility_readings"],
    queryFn: async () =>
      (
        await supabase
          .from("utility_readings")
          .select("*")
          .order("reading_date", { ascending: false })
          .limit(500)
      ).data ?? [],
  });

  const lastTwo = (meterId: string) =>
    readings.filter((r) => r.meter_id === meterId).slice(0, 2) as Reading[];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Log meter readings — bill totals compute live and can be pushed to AP as a draft bill.
        </p>
        <Dialog open={openNew} onOpenChange={setOpenNew}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 mr-1.5" /> New meter
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New utility meter</DialogTitle>
            </DialogHeader>
            <MeterForm
              vendors={vendors}
              onDone={() => {
                setOpenNew(false);
                qc.invalidateQueries({ queryKey: ["utility_meters"] });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>
      {meters.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No utility meters yet. Add electric, water, gas or other meters to track real-time bills.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {meters.map((m) => (
            <MeterCard key={m.id} meter={m as Meter} lastReadings={lastTwo(m.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function MeterCard({ meter, lastReadings }: { meter: Meter; lastReadings: Reading[] }) {
  const qc = useQueryClient();
  const last = lastReadings[0];
  const prev = lastReadings[1];
  const [current, setCurrent] = useState("");
  const baseline = last ? Number(last.reading_value) : 0;
  const currentNum = Number(current || (last ? last.reading_value : 0));
  const previousNum = prev ? Number(prev.reading_value) : baseline;
  const liveDelta = Math.max(0, currentNum - baseline);
  const liveAmount = liveDelta * Number(meter.rate_per_unit) + Number(meter.fixed_fee);
  const liveTotal = liveAmount * (1 + Number(meter.tax_rate) / 100);

  // also show period view: last reading vs prior
  const periodDelta =
    last && prev ? Math.max(0, Number(last.reading_value) - Number(prev.reading_value)) : 0;
  const periodAmount = periodDelta * Number(meter.rate_per_unit) + Number(meter.fixed_fee);
  const periodTotal = periodAmount * (1 + Number(meter.tax_rate) / 100);

  const addReading = useMutation({
    mutationFn: async () => {
      const v = Number(current);
      if (!current || Number.isNaN(v)) throw new Error("Enter a reading");
      const { error } = await supabase.from("utility_readings").insert({
        meter_id: meter.id,
        reading_value: v,
        reading_date: new Date().toISOString().slice(0, 10),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Reading saved");
      setCurrent("");
      qc.invalidateQueries({ queryKey: ["utility_readings"] });
    },
    onError: (e: Error) => toastDbError(e),
  });

  const generateBill = useMutation({
    mutationFn: async () => {
      if (liveTotal <= 0) throw new Error("Nothing to bill");
      const today = new Date();
      const due = new Date(today);
      due.setDate(due.getDate() + 21);
      const { error } = await supabase.from("ap_bills").insert({
        vendor_id: meter.vendor_id,
        bill_number: `${meter.name} ${today.toISOString().slice(0, 10)}`,
        bill_type: meter.bill_type,
        bill_date: today.toISOString().slice(0, 10),
        due_date: due.toISOString().slice(0, 10),
        amount: Number(liveTotal.toFixed(2)),
        notes: `Auto-generated from meter ${meter.meter_number ?? meter.name}. Usage: ${liveDelta.toFixed(2)} ${meter.unit}.`,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Bill drafted");
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (e: Error) => toastDbError(e),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("utility_meters").delete().eq("id", meter.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Meter deleted");
      qc.invalidateQueries({ queryKey: ["utility_meters"] });
    },
  });

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-muted-foreground" />
            <h4 className="font-semibold">{meter.name}</h4>
          </div>
          <div className="text-xs text-muted-foreground">
            {meter.provider ?? "—"} · {meter.meter_number ?? "no #"} ·{" "}
            {fmtMoney(meter.rate_per_unit)}/{meter.unit} + {fmtMoney(meter.fixed_fee)} fixed ·{" "}
            {meter.tax_rate}% tax
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => remove.mutate()}>
          <Trash2 className="h-4 w-4 text-muted-foreground" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="p-3 rounded-md bg-muted/40">
          <div className="text-xs text-muted-foreground">Last reading</div>
          <div className="font-medium tabular-nums">
            {last ? `${last.reading_value} ${meter.unit}` : "—"}
          </div>
          <div className="text-xs text-muted-foreground">
            {last ? fmtDate(last.reading_date) : ""}
          </div>
        </div>
        <div className="p-3 rounded-md bg-muted/40">
          <div className="text-xs text-muted-foreground">Previous period bill</div>
          <div className="font-medium tabular-nums">{fmtMoney(periodTotal)}</div>
          <div className="text-xs text-muted-foreground">
            {periodDelta.toFixed(2)} {meter.unit} used
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">New reading ({meter.unit})</Label>
        <div className="flex gap-2">
          <Input
            type="number"
            step="0.01"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder={last ? `> ${last.reading_value}` : "First reading"}
          />
          <Button
            variant="secondary"
            onClick={() => addReading.mutate()}
            disabled={addReading.isPending}
          >
            Save
          </Button>
        </div>
      </div>

      <div className="p-3 rounded-md border border-primary/30 bg-primary/5 space-y-1">
        <div className="text-xs text-muted-foreground">Live total (against last saved reading)</div>
        <div className="text-2xl font-semibold tabular-nums">{fmtMoney(liveTotal)}</div>
        <div className="text-xs text-muted-foreground tabular-nums">
          {liveDelta.toFixed(2)} {meter.unit} × {fmtMoney(meter.rate_per_unit)} +{" "}
          {fmtMoney(meter.fixed_fee)} fixed (+{meter.tax_rate}% tax)
        </div>
      </div>

      <Button
        className="w-full"
        disabled={liveTotal <= 0 || generateBill.isPending}
        onClick={() => generateBill.mutate()}
      >
        {generateBill.isPending ? "Generating…" : "Generate AP bill"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Live total uses the input above; saving the reading shifts it to "last reading".
      </p>
      {previousNum > currentNum && current && (
        <p className="text-xs text-destructive">Reading is less than last — check the meter.</p>
      )}
    </Card>
  );
}

function MeterForm({
  vendors,
  onDone,
}: {
  vendors: { id: string; name: string }[];
  onDone: () => void;
}) {
  const [f, setF] = useState({
    name: "",
    bill_type: "utility_electric" as BillType,
    provider: "",
    meter_number: "",
    unit: "kWh",
    rate_per_unit: "0.15",
    fixed_fee: "0",
    tax_rate: "0",
    vendor_id: "",
  });
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("utility_meters").insert({
      name: f.name,
      bill_type: f.bill_type,
      provider: f.provider || null,
      meter_number: f.meter_number || null,
      unit: f.unit,
      rate_per_unit: Number(f.rate_per_unit),
      fixed_fee: Number(f.fixed_fee),
      tax_rate: Number(f.tax_rate),
      vendor_id: f.vendor_id || null,
    });
    setSaving(false);
    if (error) return toastDbError(error);
    toast.success("Meter added");
    onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Name</Label>
          <Input
            required
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            placeholder="Main electric"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select
            value={f.bill_type}
            onValueChange={(v) => {
              const unit =
                v === "utility_water"
                  ? "gal"
                  : v === "utility_gas"
                    ? "therm"
                    : v === "utility_electric"
                      ? "kWh"
                      : "unit";
              setF({ ...f, bill_type: v as BillType, unit });
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BILL_TYPES.filter((t) => t.value.startsWith("utility_")).map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Provider</Label>
          <Input value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Meter #</Label>
          <Input
            value={f.meter_number}
            onChange={(e) => setF({ ...f, meter_number: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Unit</Label>
          <Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Rate / unit</Label>
          <Input
            type="number"
            step="0.0001"
            value={f.rate_per_unit}
            onChange={(e) => setF({ ...f, rate_per_unit: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Fixed fee</Label>
          <Input
            type="number"
            step="0.01"
            value={f.fixed_fee}
            onChange={(e) => setF({ ...f, fixed_fee: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Tax %</Label>
          <Input
            type="number"
            step="0.01"
            value={f.tax_rate}
            onChange={(e) => setF({ ...f, tax_rate: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 col-span-2">
          <Label>Vendor (optional)</Label>
          <Select value={f.vendor_id} onValueChange={(v) => setF({ ...f, vendor_id: v })}>
            <SelectTrigger>
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              {vendors.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Add meter"}
      </Button>
    </form>
  );
}

function InsuranceView() {
  const policies = [
    {
      type: "Equipment",
      provider: "Nyala Insurance",
      policy: "EQ-NE-2048",
      renewal: "2026-06-18",
      premium: 18500,
      status: "Upcoming",
    },
    {
      type: "Vehicle",
      provider: "Awash Insurance",
      policy: "VH-7781",
      renewal: "2026-07-05",
      premium: 32000,
      status: "Active",
    },
    {
      type: "Business",
      provider: "Lion Insurance",
      policy: "BS-1012",
      renewal: "2026-08-01",
      premium: 47000,
      status: "Active",
    },
  ];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Track policy numbers, renewal dates, premiums, receipts and payment history.
        </p>
        <Button size="sm">
          <Plus className="h-4 w-4 mr-1.5" /> New policy
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {policies.map((p) => (
          <Card key={p.policy} className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{p.type}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${p.status === "Upcoming" ? "bg-warning/20" : "bg-success/20"}`}
              >
                {p.status}
              </span>
            </div>
            <div>
              <div className="text-lg font-semibold">{p.provider}</div>
              <div className="text-sm text-muted-foreground">Policy {p.policy}</div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-muted/40 p-3">
                <div className="text-xs text-muted-foreground">Renewal</div>
                <div className="font-medium">{fmtDate(p.renewal)}</div>
              </div>
              <div className="rounded-lg bg-muted/40 p-3">
                <div className="text-xs text-muted-foreground">Premium</div>
                <div className="font-medium">{fmtMoney(p.premium)}</div>
              </div>
            </div>
            <Button variant="outline" className="w-full">
              Mark paid / create expense
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
