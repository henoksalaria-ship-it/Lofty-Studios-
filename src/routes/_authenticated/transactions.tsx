// @ts-nocheck
import { toastDbError } from "@/lib/db-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Plus, Trash2, ArrowDownCircle, ArrowUpCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/transactions")({
  head: () => ({ meta: [{ title: "Finance Ledger — Lofty Studios" }] }),
  component: TransactionsPage,
});

type Txn = {
  id: string;
  occurred_on: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  tax_amount: number;
  description: string | null;
  reference: string | null;
  payment_method: string;
  categories: { name: string } | null;
  vendors: { name: string } | null;
  accounts: { name: string } | null;
};

function TransactionsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");

  const { data: txns = [] } = useQuery({
    queryKey: ["transactions", filter, methodFilter],
    queryFn: async () => {
      let q = supabase
        .from("transactions")
        .select("*, categories(name), vendors(name), accounts(name)")
        .order("occurred_on", { ascending: false })
        .limit(500);
      if (filter !== "all") q = q.eq("type", filter as "income" | "expense" | "transfer");
      if (methodFilter !== "all")
        q = q.eq(
          "payment_method",
          methodFilter as "cash" | "card" | "ach" | "check" | "wire" | "other",
        );
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Txn[];
    },
  });

  const { data: refs } = useQuery({
    queryKey: ["txn-refs"],
    queryFn: async () => {
      const [cats, vs, acs] = await Promise.all([
        supabase.from("categories").select("id,name,kind").order("name"),
        supabase.from("vendors").select("id,name").order("name"),
        supabase.from("accounts").select("id,code,name").order("code"),
      ]);
      return { categories: cats.data ?? [], vendors: vs.data ?? [], accounts: acs.data ?? [] };
    },
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("transactions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Transaction deleted");
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e: Error) => toastDbError(e),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Transactions</h2>
          <p className="text-sm text-muted-foreground">
            Every money movement in & out of the business.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={methodFilter} onValueChange={setMethodFilter}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All methods</SelectItem>
              {["cash", "card", "ach", "check", "wire", "other"].map((m) => (
                <SelectItem key={m} value={m} className="capitalize">
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
              <SelectItem value="transfer">Transfer</SelectItem>
            </SelectContent>
          </Select>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1.5" /> New transaction
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New transaction</DialogTitle>
              </DialogHeader>
              <TxnForm
                refs={refs}
                onDone={() => {
                  setOpen(false);
                  qc.invalidateQueries({ queryKey: ["transactions"] });
                  qc.invalidateQueries({ queryKey: ["dashboard"] });
                }}
              />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <DataTable
        rows={txns}
        empty="No transactions yet. Add your first one."
        cols={[
          { header: "Date", cell: (r) => fmtDate(r.occurred_on) },
          {
            header: "Type",
            cell: (r) => (
              <span className="inline-flex items-center gap-1.5">
                {r.type === "income" ? (
                  <ArrowDownCircle className="h-3.5 w-3.5 text-success" />
                ) : r.type === "expense" ? (
                  <ArrowUpCircle className="h-3.5 w-3.5 text-destructive" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                <span className="capitalize">{r.type}</span>
              </span>
            ),
          },
          { header: "Description", cell: (r) => r.description || r.reference || "—" },
          { header: "Category", cell: (r) => r.categories?.name ?? "—" },
          { header: "Vendor", cell: (r) => r.vendors?.name ?? "—" },
          {
            header: "Method",
            cell: (r) => (
              <span className="capitalize text-muted-foreground">{r.payment_method}</span>
            ),
          },
          {
            header: "Amount",
            className: "text-right tabular-nums",
            cell: (r) => (
              <span
                className={
                  r.type === "income"
                    ? "text-success font-medium"
                    : r.type === "expense"
                      ? "text-destructive font-medium"
                      : ""
                }
              >
                {r.type === "expense" ? "−" : r.type === "income" ? "+" : ""}
                {fmtMoney(r.amount)}
              </span>
            ),
          },
          {
            header: "",
            className: "text-right w-12",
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

function TxnForm({
  refs,
  onDone,
}: {
  refs:
    | {
        categories: { id: string; name: string; kind: string }[];
        vendors: { id: string; name: string }[];
        accounts: { id: string; code: string; name: string }[];
      }
    | undefined;
  onDone: () => void;
}) {
  const [type, setType] = useState<"income" | "expense" | "transfer">("expense");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("card");
  const [categoryId, setCategoryId] = useState<string>("");
  const [vendorId, setVendorId] = useState<string>("");
  const [accountId, setAccountId] = useState<string>("");
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [taxOverride, setTaxOverride] = useState<string>("");

  const { data: taxSettings } = useQuery({
    queryKey: ["settings", "tax"],
    queryFn: async () => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "tax")
        .maybeSingle();
      return (
        (data?.value as { rate: number; auto_calc: boolean; label: string } | undefined) ?? {
          rate: 0,
          auto_calc: false,
          label: "Sales Tax",
        }
      );
    },
  });

  const autoCalc = !!taxSettings?.auto_calc && type !== "transfer";
  const rate = Number(taxSettings?.rate ?? 0);
  const amtNum = Number(amount) || 0;
  // Treat entered amount as TOTAL (tax-inclusive). Subtotal = total / (1+rate).
  const computedTax = autoCalc && rate > 0 ? +(amtNum - amtNum / (1 + rate / 100)).toFixed(2) : 0;
  const taxAmt = taxOverride !== "" ? Number(taxOverride) : computedTax;
  const subtotal = amtNum - taxAmt;

  const cats = (refs?.categories ?? []).filter((c) => type === "transfer" || c.kind === type);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("transactions").insert({
      type,
      amount: amtNum,
      tax_amount: taxAmt,
      tax_rate: autoCalc ? rate : null,
      occurred_on: date,
      payment_method: method as "cash" | "card" | "ach" | "check" | "wire" | "other",
      category_id: categoryId || null,
      vendor_id: vendorId || null,
      account_id: accountId || null,
      description: description || null,
      reference: reference || null,
      created_by: u.user?.id ?? null,
    });
    setSaving(false);
    if (error) return toastDbError(error);
    toast.success("Transaction recorded");
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
              <SelectItem value="transfer">Transfer</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Date</Label>
          <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Amount {autoCalc ? "(tax-inclusive)" : ""}</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Payment method</Label>
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["cash", "card", "ach", "check", "wire", "other"].map((m) => (
                <SelectItem key={m} value={m} className="capitalize">
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {autoCalc && (
          <div className="space-y-1.5 col-span-2 rounded-md border bg-muted/30 p-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="tabular-nums">{fmtMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm items-center gap-2">
              <span className="text-muted-foreground">
                {taxSettings?.label ?? "Tax"} ({rate}%)
              </span>
              <Input
                className="w-28 h-8 text-right"
                type="number"
                step="0.01"
                value={taxOverride === "" ? computedTax : taxOverride}
                onChange={(e) => setTaxOverride(e.target.value)}
              />
            </div>
            <div className="flex justify-between text-sm font-semibold border-t pt-2">
              <span>Total</span>
              <span className="tabular-nums">{fmtMoney(amtNum)}</span>
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <Label>Category</Label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {cats.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Account</Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {(refs?.accounts ?? []).map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {type === "expense" && (
          <div className="space-y-1.5 col-span-2">
            <Label>Vendor</Label>
            <Select value={vendorId} onValueChange={setVendorId}>
              <SelectTrigger>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {(refs?.vendors ?? []).map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1.5 col-span-2">
          <Label>Reference</Label>
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Invoice #, check #…"
          />
        </div>
        <div className="space-y-1.5 col-span-2">
          <Label>Description</Label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </div>
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Save transaction"}
      </Button>
    </form>
  );
}
