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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/DataTable";
import { fmtMoney, fmtDate, fmtNumber } from "@/lib/format";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/sales")({
  head: () => ({ meta: [{ title: "Campaign Revenue — Lofty Studios" }] }),
  component: SalesPage,
});

function SalesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: rows = [] } = useQuery({
    queryKey: ["daily_sales"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_sales")
        .select("*")
        .order("sales_date", { ascending: false })
        .limit(120);
      if (error) throw error;
      return data ?? [];
    },
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("daily_sales").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Entry deleted");
      qc.invalidateQueries({ queryKey: ["daily_sales"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e: Error) => toastDbError(e),
  });

  const totals = rows.reduce(
    (a, r) => ({
      gross: a.gross + Number(r.gross_sales),
      net: a.net + Number(r.net_sales),
      tips: a.tips + Number(r.tips),
      count: a.count + Number(r.transaction_count),
    }),
    { gross: 0, net: 0, tips: 0, count: 0 },
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Daily Sales</h2>
          <p className="text-sm text-muted-foreground">Manual daily sales roll-up by day.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-1.5" /> Add day
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add daily sales</DialogTitle>
            </DialogHeader>
            <SalesForm
              onDone={() => {
                setOpen(false);
                qc.invalidateQueries({ queryKey: ["daily_sales"] });
                qc.invalidateQueries({ queryKey: ["dashboard"] });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Gross sales", value: fmtMoney(totals.gross) },
          { label: "Net sales", value: fmtMoney(totals.net) },
          { label: "Tips", value: fmtMoney(totals.tips) },
          { label: "Transactions", value: fmtNumber(totals.count) },
        ].map((k) => (
          <Card key={k.label} className="p-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wide">{k.label}</div>
            <div className="text-xl font-semibold tabular-nums mt-1">{k.value}</div>
          </Card>
        ))}
      </div>

      <DataTable
        rows={rows}
        empty="No daily sales recorded yet."
        cols={[
          { header: "Date", cell: (r) => fmtDate(r.sales_date) },
          {
            header: "Gross",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.gross_sales),
          },
          {
            header: "Discounts",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.discounts),
          },
          {
            header: "Refunds",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.refunds),
          },
          {
            header: "Net",
            className: "text-right tabular-nums font-medium",
            cell: (r) => fmtMoney(r.net_sales),
          },
          {
            header: "Tax",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.tax_collected),
          },
          { header: "Tips", className: "text-right tabular-nums", cell: (r) => fmtMoney(r.tips) },
          {
            header: "Cash",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.cash_sales),
          },
          {
            header: "Card",
            className: "text-right tabular-nums",
            cell: (r) => fmtMoney(r.card_sales),
          },
          {
            header: "Txns",
            className: "text-right tabular-nums",
            cell: (r) => fmtNumber(r.transaction_count),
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

function SalesForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({
    sales_date: new Date().toISOString().slice(0, 10),
    gross_sales: "",
    discounts: "0",
    refunds: "0",
    tax_collected: "0",
    tips: "0",
    cash_sales: "0",
    card_sales: "0",
    transaction_count: "0",
  });
  const [saving, setSaving] = useState(false);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("daily_sales").upsert(
      {
        sales_date: f.sales_date,
        gross_sales: Number(f.gross_sales),
        discounts: Number(f.discounts),
        refunds: Number(f.refunds),
        tax_collected: Number(f.tax_collected),
        tips: Number(f.tips),
        cash_sales: Number(f.cash_sales),
        card_sales: Number(f.card_sales),
        transaction_count: Number(f.transaction_count),
      },
      { onConflict: "sales_date" },
    );
    setSaving(false);
    if (error) return toastDbError(error);
    toast.success("Saved");
    onDone();
  };

  const fields: [keyof typeof f, string, string][] = [
    ["sales_date", "Date", "date"],
    ["gross_sales", "Gross sales", "number"],
    ["discounts", "Discounts", "number"],
    ["refunds", "Refunds", "number"],
    ["tax_collected", "Tax collected", "number"],
    ["tips", "Tips", "number"],
    ["cash_sales", "Cash sales", "number"],
    ["card_sales", "Card sales", "number"],
    ["transaction_count", "Transactions", "number"],
  ];

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([k, label, type]) => (
          <div key={k} className="space-y-1.5">
            <Label>{label}</Label>
            <Input
              type={type}
              step="0.01"
              required={k === "sales_date" || k === "gross_sales"}
              value={f[k]}
              onChange={set(k)}
            />
          </div>
        ))}
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Save day"}
      </Button>
    </form>
  );
}
