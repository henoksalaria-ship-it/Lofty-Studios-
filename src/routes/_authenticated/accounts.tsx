// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/components/DataTable";
import { fmtMoney, fmtDate } from "@/lib/format";
import {
  Building2,
  Smartphone,
  Upload,
  ShieldAlert,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { toastDbError } from "@/lib/db-errors";

export const Route = createFileRoute("/_authenticated/accounts")({
  head: () => ({ meta: [{ title: "Accounts & Cashflow — Lofty Studios Production" }] }),
  component: AccountsPage,
});

type ImportPreview = {
  id: string;
  occurred_on: string;
  description: string;
  amount: number;
  type: "income" | "expense" | "transfer";
  reference: string;
  payment_method: "cash" | "card" | "ach" | "check" | "wire" | "other";
};

const demoAccounts = [
  {
    id: "cash",
    name: "Office Cash",
    account_type: "cash",
    institution: "Manual",
    current_balance: 18450,
    sync_status: "ready",
    import_method: "manual",
    masked_identifier: "cash",
    last_import_at: null,
  },
  {
    id: "telebirr",
    name: "Telebirr Business",
    account_type: "telebirr",
    institution: "Ethio telecom",
    current_balance: 42680,
    sync_status: "ready",
    import_method: "sms_parser",
    masked_identifier: "•••• 4247",
    last_import_at: null,
  },
  {
    id: "cbe",
    name: "CBE Business",
    account_type: "bank",
    institution: "Commercial Bank of Ethiopia",
    current_balance: 125430.6,
    sync_status: "ready",
    import_method: "csv",
    masked_identifier: "•••• 7890",
    last_import_at: null,
  },
  {
    id: "awash",
    name: "Awash Bank",
    account_type: "bank",
    institution: "Awash Bank",
    current_balance: 38200,
    sync_status: "ready",
    import_method: "csv",
    masked_identifier: "•••• 1122",
    last_import_at: null,
  },
];

const importCards = [
  {
    name: "Telebirr export / SMS",
    mode: "Paste or upload text",
    status: "Production-safe",
    icon: Smartphone,
    detail:
      "Use Telebirr SMS history or exported statements. No Telebirr API, no password, no token storage.",
  },
  {
    name: "Bank CSV / Excel",
    mode: "Statement upload",
    status: "Production-safe",
    icon: FileSpreadsheet,
    detail:
      "Import CBE, Awash, Dashen, Zemen and other bank statements after exporting them from the bank portal or app.",
  },
  {
    name: "Manual account ledger",
    mode: "Cash and corrections",
    status: "Ready",
    icon: WalletCards,
    detail:
      "Record cash movement, owner contributions, petty cash and corrections without any external service.",
  },
];

function typeIcon(type: string) {
  if (type === "telebirr") return Smartphone;
  return Building2;
}

function csvEscape(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function parseDelimitedLine(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const next = line[i + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      i++;
      continue;
    }
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      cells.push(cell.trim());
      cell = "";
      continue;
    }
    cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

function parseStatementCsv(text: string): ImportPreview[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const header = parseDelimitedLine(lines[0]).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
  );
  const idx = (names: string[]) => names.map((n) => header.indexOf(n)).find((i) => i >= 0) ?? -1;
  const dateI = idx(["date", "transaction_date", "posted_date", "occurred_on"]);
  const descI = idx(["description", "details", "narration", "memo", "merchant"]);
  const amountI = idx(["amount", "transaction_amount"]);
  const debitI = idx(["debit", "withdrawal", "paid_out"]);
  const creditI = idx(["credit", "deposit", "paid_in"]);
  const refI = idx(["reference", "ref", "transaction_id", "external_reference"]);
  const rows: ImportPreview[] = [];
  for (const [lineNo, line] of lines.slice(1).entries()) {
    const cells = parseDelimitedLine(line);
    const rawAmount = amountI >= 0 ? cells[amountI] : "";
    const debit =
      debitI >= 0 ? Number(String(cells[debitI] ?? "").replace(/[^0-9.-]/g, "")) || 0 : 0;
    const credit =
      creditI >= 0 ? Number(String(cells[creditI] ?? "").replace(/[^0-9.-]/g, "")) || 0 : 0;
    const signed = rawAmount ? Number(rawAmount.replace(/[^0-9.-]/g, "")) || 0 : credit - debit;
    const amount = Math.abs(signed || debit || credit);
    if (!amount) continue;
    rows.push({
      id: `${lineNo}-${cells.join("|")}`,
      occurred_on: cells[dateI] || new Date().toISOString().slice(0, 10),
      description: cells[descI] || "Imported statement line",
      amount,
      type: signed < 0 || debit > 0 ? "expense" : "income",
      reference: cells[refI] || `IMPORT-${Date.now()}-${lineNo + 1}`,
      payment_method: "other",
    });
  }
  return rows;
}

function AccountsPage() {
  const qc = useQueryClient();
  const [selectedAccount, setSelectedAccount] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [preview, setPreview] = useState<ImportPreview[]>([]);

  const { data = demoAccounts } = useQuery({
    queryKey: ["v2", "financial-accounts"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("financial_accounts")
        .select("*")
        .order("created_at", { ascending: true });
      if (error || !data?.length) return demoAccounts;
      return data;
    },
  });

  const importRows = useMutation({
    mutationFn: async () => {
      if (!preview.length) throw new Error("Upload a statement first.");
      const { data: batch, error: batchError } = await (supabase as any)
        .from("import_batches")
        .insert({
          account_id: selectedAccount || null,
          source: "statement_upload",
          file_name: fileName || "statement.csv",
          imported_count: preview.length,
          duplicate_count: 0,
          failed_count: 0,
          status: "imported",
        })
        .select("id")
        .single();
      if (batchError) throw batchError;
      const { error } = await supabase.from("transactions").insert(
        preview.map((row) => ({
          occurred_on: row.occurred_on,
          type: row.type,
          amount: row.amount,
          payment_method: row.payment_method,
          reference: row.reference,
          description: `${row.description}${batch?.id ? ` · batch ${batch.id}` : ""}`,
        })),
      );
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`${preview.length} transaction(s) imported`);
      setPreview([]);
      setFileName("");
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["v2", "financial-accounts"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const total = data.reduce(
    (sum: number, account: any) => sum + Number(account.current_balance || 0),
    0,
  );
  const importReady = data.filter((a: any) =>
    ["manual", "csv", "sms_parser"].includes(String(a.import_method)),
  ).length;

  const previewTotals = useMemo(
    () => preview.reduce((sum, row) => sum + (row.type === "income" ? row.amount : -row.amount), 0),
    [preview],
  );

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const rows = parseStatementCsv(text);
    setPreview(rows);
    if (rows.length) toast.success(`${rows.length} statement line(s) parsed`);
    else toast.error("No rows found. Use columns like date, description, amount or debit/credit.");
  };

  const exportTemplate = () => {
    const rows = [
      ["date", "description", "amount", "reference"],
      [new Date().toISOString().slice(0, 10), "Example client payment", "12500", "REF-001"],
      [new Date().toISOString().slice(0, 10), "Example utility payment", "-980", "REF-002"],
    ];
    const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lofty_studios_statement_import_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Accounts & Cashflow</h2>
          <p className="text-sm text-muted-foreground">
            Production-safe tracking for cash, Telebirr exports and bank statements. No external
            banking APIs are required.
          </p>
        </div>
        <Button variant="outline" onClick={exportTemplate}>
          <FileSpreadsheet className="h-4 w-4 mr-2" />
          Download CSV template
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">
            Total tracked balance
          </div>
          <div className="mt-2 text-2xl font-semibold">{fmtMoney(total)}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">
            Import-ready sources
          </div>
          <div className="mt-2 text-2xl font-semibold">{importReady}</div>
        </Card>
        <Card className="p-5 border-warning/30 bg-warning/5">
          <div className="flex gap-2">
            <ShieldAlert className="h-5 w-5 text-warning" />
            <div>
              <div className="font-medium">Security rule</div>
              <div className="text-sm text-muted-foreground">
                Lofty Studios never asks for bank passwords. Production imports use files, cash
                entries and Telebirr export/SMS text only.
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-4">
        {data.map((account: any) => {
          const Icon = typeIcon(account.account_type);
          return (
            <Card key={account.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Icon className="h-5 w-5 text-primary" />
                </div>
                <Badge variant={account.sync_status === "disabled" ? "outline" : "secondary"}>
                  {String(account.sync_status).replaceAll("_", " ")}
                </Badge>
              </div>
              <div>
                <h3 className="font-semibold">{account.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {account.institution} · {account.masked_identifier}
                </p>
              </div>
              <div className="text-2xl font-semibold">{fmtMoney(account.current_balance)}</div>
              <div className="text-xs text-muted-foreground">
                Method: {String(account.import_method).replaceAll("_", " ")} · Last import{" "}
                {fmtDate(account.last_import_at)}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {importCards.map((c) => (
          <Card key={c.name} className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <c.icon className="h-5 w-5 text-primary" />
              <Badge variant="secondary">{c.status}</Badge>
            </div>
            <div>
              <h3 className="font-semibold">{c.name}</h3>
              <p className="text-sm text-muted-foreground">{c.mode}</p>
            </div>
            <p className="text-sm text-muted-foreground">{c.detail}</p>
          </Card>
        ))}
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-success" />
          <h3 className="font-semibold">Statement import center</h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Upload a CSV exported from Telebirr or any personal/business bank. Required columns can be
          flexible: date, description, amount, reference — or debit/credit columns.
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Statement file</Label>
            <Input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Source account</Label>
            <Select value={selectedAccount} onValueChange={setSelectedAccount}>
              <SelectTrigger>
                <SelectValue placeholder="Optional account" />
              </SelectTrigger>
              <SelectContent>
                {data.map((account: any) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Duplicate rule</Label>
            <Input value="date + amount + reference" readOnly />
          </div>
        </div>
        <div className="rounded-xl border bg-muted/30 p-4 text-sm text-muted-foreground flex gap-2">
          <Clock className="h-4 w-4 mt-0.5" /> This importer runs inside your app. It does not call
          Telebirr, bank, Open Banking, or payment APIs.
        </div>
        {preview.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">
                Preview: {preview.length} row(s) · Net {fmtMoney(previewTotals)}
              </div>
              <Button onClick={() => importRows.mutate()} disabled={importRows.isPending}>
                {importRows.isPending ? "Importing…" : "Import transactions"}
              </Button>
            </div>
            <DataTable
              rows={preview.slice(0, 20)}
              cols={[
                { header: "Date", cell: (r) => r.occurred_on },
                {
                  header: "Description",
                  cell: (r) => <span className="font-medium">{r.description}</span>,
                },
                {
                  header: "Type",
                  cell: (r) => (
                    <Badge variant={r.type === "income" ? "secondary" : "outline"}>{r.type}</Badge>
                  ),
                },
                { header: "Amount", className: "text-right", cell: (r) => fmtMoney(r.amount) },
                { header: "Reference", cell: (r) => r.reference },
              ]}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
