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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DataTable } from "@/components/DataTable";
import { fmtMoney, fmtNumber, fmtDate } from "@/lib/format";
import { Plus, Trash2, MoveVertical, Minus, Flame, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/inventory")({
  head: () => ({ meta: [{ title: "Studio Assets — Lofty Studios" }] }),
  component: InventoryPage,
});

type MovementType = "purchase" | "usage" | "waste" | "adjustment" | "transfer";
type ItemClass = "perishable" | "capital";

function InventoryPage() {
  const qc = useQueryClient();
  const [openItem, setOpenItem] = useState(false);
  const [openMove, setOpenMove] = useState<{
    id: string;
    name: string;
    unit: string;
    presetType?: MovementType;
  } | null>(null);

  const { data: items = [] } = useQuery({
    queryKey: ["inventory"],
    queryFn: async () =>
      (await supabase.from("inventory_items").select("*").order("name")).data ?? [],
  });

  // Weekly usage map (last 7 days) for perishable tab
  const sevenAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const { data: weekMoves = [] } = useQuery({
    queryKey: ["movements-week", sevenAgo],
    queryFn: async () =>
      (
        await supabase
          .from("inventory_movements")
          .select("item_id,quantity,movement_type,occurred_on")
          .gte("occurred_on", sevenAgo)
      ).data ?? [],
  });
  const weeklyUsage = new Map<string, number>();
  for (const m of weekMoves) {
    if (m.movement_type === "usage" || m.movement_type === "waste") {
      weeklyUsage.set(m.item_id, (weeklyUsage.get(m.item_id) ?? 0) + Number(m.quantity));
    }
  }

  const perishables = items.filter((i) => i.item_class === "perishable");
  const capital = items.filter((i) => i.item_class === "capital");

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("inventory_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Inventory</h2>
          <p className="text-sm text-muted-foreground">
            Perishables, capital assets, and every stock movement.
          </p>
        </div>
        <Dialog open={openItem} onOpenChange={setOpenItem}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-1.5" /> Add item
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New studio asset</DialogTitle>
            </DialogHeader>
            <ItemForm
              onDone={() => {
                setOpenItem(false);
                qc.invalidateQueries({ queryKey: ["inventory"] });
                qc.invalidateQueries({ queryKey: ["alerts"] });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="perishables">
        <TabsList>
          <TabsTrigger value="perishables">Perishables ({perishables.length})</TabsTrigger>
          <TabsTrigger value="capital">Capital ({capital.length})</TabsTrigger>
          <TabsTrigger value="movements">Movements</TabsTrigger>
        </TabsList>

        <TabsContent value="perishables" className="mt-4">
          <DataTable
            rows={perishables}
            empty="No perishables yet. Add buns, meat, produce, dairy…"
            cols={[
              { header: "Item", cell: (r) => <span className="font-medium">{r.name}</span> },
              { header: "Category", cell: (r) => r.category || "—" },
              { header: "Unit", cell: (r) => r.unit },
              {
                header: "On hand",
                className: "text-right tabular-nums",
                cell: (r) => {
                  const low = Number(r.current_stock) <= Number(r.reorder_point ?? 0);
                  return (
                    <span className={low ? "text-warning font-medium" : ""}>
                      {fmtNumber(r.current_stock, 2)}
                    </span>
                  );
                },
              },
              {
                header: "Reorder at",
                className: "text-right tabular-nums",
                cell: (r) => fmtNumber(r.reorder_point ?? 0, 2),
              },
              {
                header: "Weekly par",
                className: "text-right tabular-nums",
                cell: (r) => fmtNumber(r.weekly_par ?? 0, 2),
              },
              {
                header: "Last 7d used",
                className: "text-right tabular-nums",
                cell: (r) => fmtNumber(weeklyUsage.get(r.id) ?? 0, 2),
              },
              {
                header: "Weeks cover",
                className: "text-right tabular-nums",
                cell: (r) => {
                  const u = weeklyUsage.get(r.id) ?? 0;
                  if (u <= 0) return "—";
                  return (Number(r.current_stock) / u).toFixed(1);
                },
              },
              {
                header: "Status",
                cell: (r) => {
                  const u = weeklyUsage.get(r.id) ?? 0;
                  const stock = Number(r.current_stock);
                  const reorder = Number(r.reorder_point ?? 0);
                  if (u > 0 && stock / u < 1)
                    return (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/20 text-destructive flex items-center gap-1 w-fit">
                        <AlertTriangle className="h-3 w-3" />
                        Critical
                      </span>
                    );
                  if (stock <= reorder && reorder > 0)
                    return (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-warning/20 text-foreground w-fit">
                        Low
                      </span>
                    );
                  return (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-success/15 text-foreground w-fit">
                      OK
                    </span>
                  );
                },
              },
              {
                header: "Stock value",
                className: "text-right tabular-nums font-medium",
                cell: (r) => fmtMoney(Number(r.current_stock) * Number(r.cost_per_unit)),
              },
              {
                header: "",
                className: "w-40 text-right",
                cell: (r) => (
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Log usage"
                      onClick={() =>
                        setOpenMove({ id: r.id, name: r.name, unit: r.unit, presetType: "usage" })
                      }
                    >
                      <Minus className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Log waste"
                      onClick={() =>
                        setOpenMove({ id: r.id, name: r.name, unit: r.unit, presetType: "waste" })
                      }
                    >
                      <Flame className="h-4 w-4 text-destructive" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Other movement"
                      onClick={() => setOpenMove({ id: r.id, name: r.name, unit: r.unit })}
                    >
                      <MoveVertical className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => del.mutate(r.id)}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="capital" className="mt-4">
          <DataTable
            rows={capital}
            empty="No capital items yet. Add fryers, grills, smallwares, signage…"
            cols={[
              { header: "Asset", cell: (r) => <span className="font-medium">{r.name}</span> },
              { header: "Category", cell: (r) => r.category || "—" },
              {
                header: "Qty",
                className: "text-right tabular-nums",
                cell: (r) => fmtNumber(r.current_stock, 0),
              },
              {
                header: "Cost / unit",
                className: "text-right tabular-nums",
                cell: (r) => fmtMoney(r.cost_per_unit),
              },
              {
                header: "Value",
                className: "text-right tabular-nums font-medium",
                cell: (r) => fmtMoney(Number(r.current_stock) * Number(r.cost_per_unit)),
              },
              {
                header: "",
                className: "w-12 text-right",
                cell: (r) => (
                  <Button variant="ghost" size="icon" onClick={() => del.mutate(r.id)}>
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                ),
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="movements" className="mt-4">
          <MovementsView />
        </TabsContent>
      </Tabs>

      <Dialog open={!!openMove} onOpenChange={(o) => !o && setOpenMove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {openMove?.presetType ? `Log ${openMove.presetType}` : "Movement"} — {openMove?.name}
            </DialogTitle>
          </DialogHeader>
          {openMove && (
            <MovementForm
              item={openMove}
              onDone={() => {
                setOpenMove(null);
                qc.invalidateQueries({ queryKey: ["inventory"] });
                qc.invalidateQueries({ queryKey: ["movements"] });
                qc.invalidateQueries({ queryKey: ["movements-week"] });
                qc.invalidateQueries({ queryKey: ["alerts"] });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MovementsView() {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const [type, setType] = useState<string>("all");
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);

  const { data: rows = [] } = useQuery({
    queryKey: ["movements", type, from, to],
    queryFn: async () => {
      let q = supabase
        .from("inventory_movements")
        .select("*, inventory_items(name, unit)")
        .gte("occurred_on", from)
        .lte("occurred_on", to)
        .order("occurred_on", { ascending: false })
        .limit(500);
      if (type !== "all") q = q.eq("movement_type", type as MovementType);
      const { data } = await q;
      return data ?? [];
    },
  });

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-2 flex-wrap">
        <div>
          <Label className="text-xs">Type</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {["purchase", "usage", "waste", "adjustment", "transfer"].map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">From</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">To</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <DataTable
        rows={rows}
        empty="No movements in this range."
        cols={[
          { header: "Date", cell: (r) => fmtDate(r.occurred_on) },
          {
            header: "Item",
            cell: (r) => (
              <span className="font-medium">
                {(r.inventory_items as { name?: string } | null)?.name ?? "—"}
              </span>
            ),
          },
          {
            header: "Type",
            cell: (r) => (
              <span
                className={`text-xs px-2 py-0.5 rounded-full capitalize ${r.movement_type === "waste" ? "bg-destructive/15 text-destructive" : r.movement_type === "purchase" ? "bg-success/15 text-success" : "bg-secondary"}`}
              >
                {r.movement_type}
              </span>
            ),
          },
          {
            header: "Qty",
            className: "text-right tabular-nums",
            cell: (r) =>
              `${fmtNumber(r.quantity, 2)} ${(r.inventory_items as { unit?: string } | null)?.unit ?? ""}`,
          },
          {
            header: "Unit cost",
            className: "text-right tabular-nums",
            cell: (r) => (r.unit_cost != null ? fmtMoney(r.unit_cost) : "—"),
          },
          {
            header: "Value",
            className: "text-right tabular-nums font-medium",
            cell: (r) =>
              r.unit_cost != null ? fmtMoney(Number(r.unit_cost) * Number(r.quantity)) : "—",
          },
          { header: "Notes", cell: (r) => r.notes || "—" },
        ]}
      />
    </div>
  );
}

function ItemForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({
    name: "",
    sku: "",
    category: "",
    unit: "each",
    cost_per_unit: "0",
    current_stock: "0",
    reorder_point: "0",
    item_class: "perishable" as ItemClass,
    weekly_par: "0",
  });
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("inventory_items").insert({
      name: f.name,
      sku: f.sku || null,
      category: f.category || null,
      unit: f.unit,
      cost_per_unit: Number(f.cost_per_unit),
      current_stock: Number(f.current_stock),
      reorder_point: Number(f.reorder_point),
      item_class: f.item_class,
      weekly_par: Number(f.weekly_par),
      track_weekly: f.item_class === "perishable",
    });
    setSaving(false);
    if (error) return toastDbError(error);
    toast.success("Item added");
    onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Class</Label>
          <Select
            value={f.item_class}
            onValueChange={(v) => setF({ ...f, item_class: v as ItemClass })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="perishable">
                Perishable (runs out — buns, meat, produce)
              </SelectItem>
              <SelectItem value="capital">
                Capital (doesn't run out — equipment, smallwares)
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Name</Label>
          <Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>SKU</Label>
          <Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Category</Label>
          <Input
            value={f.category}
            onChange={(e) => setF({ ...f, category: e.target.value })}
            placeholder="Produce, Meat…"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Unit</Label>
          <Input
            value={f.unit}
            onChange={(e) => setF({ ...f, unit: e.target.value })}
            placeholder="lb, each, case"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Cost / unit</Label>
          <Input
            type="number"
            step="0.0001"
            value={f.cost_per_unit}
            onChange={(e) => setF({ ...f, cost_per_unit: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>On hand</Label>
          <Input
            type="number"
            step="0.01"
            value={f.current_stock}
            onChange={(e) => setF({ ...f, current_stock: e.target.value })}
          />
        </div>
        {f.item_class === "perishable" && (
          <>
            <div className="space-y-1.5">
              <Label>Reorder point</Label>
              <Input
                type="number"
                step="0.01"
                value={f.reorder_point}
                onChange={(e) => setF({ ...f, reorder_point: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Weekly par</Label>
              <Input
                type="number"
                step="0.01"
                value={f.weekly_par}
                onChange={(e) => setF({ ...f, weekly_par: e.target.value })}
              />
            </div>
          </>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Save item"}
      </Button>
    </form>
  );
}

function MovementForm({
  item,
  onDone,
}: {
  item: { id: string; name: string; unit: string; presetType?: MovementType };
  onDone: () => void;
}) {
  const [type, setType] = useState<MovementType>(item.presetType ?? "purchase");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const q = Number(qty);
    const signed =
      type === "purchase" || (type === "adjustment" && q > 0) ? Math.abs(q) : -Math.abs(q);
    const [{ error: e1 }, { data: cur }] = await Promise.all([
      supabase.from("inventory_movements").insert({
        item_id: item.id,
        movement_type: type,
        quantity: Math.abs(q),
        unit_cost: cost ? Number(cost) : null,
        notes: notes || null,
      }),
      supabase.from("inventory_items").select("current_stock").eq("id", item.id).single(),
    ]);
    if (e1) {
      setSaving(false);
      return toast.error(e1.message);
    }
    const newStock = Number(cur?.current_stock ?? 0) + signed;
    const { error: e2 } = await supabase
      .from("inventory_items")
      .update({ current_stock: newStock })
      .eq("id", item.id);
    setSaving(false);
    if (e2) return toast.error(e2.message);
    toast.success("Movement recorded");
    onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select value={type} onValueChange={(v) => setType(v as MovementType)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["purchase", "usage", "waste", "adjustment", "transfer"].map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Qty ({item.unit})</Label>
          <Input
            type="number"
            step="0.01"
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </div>
        {type === "purchase" && (
          <div className="space-y-1.5 col-span-2">
            <Label>Unit cost</Label>
            <Input
              type="number"
              step="0.0001"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </div>
        )}
        <div className="space-y-1.5 col-span-2">
          <Label>Notes</Label>
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={type === "waste" ? "Reason for waste…" : ""}
          />
        </div>
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Record"}
      </Button>
    </form>
  );
}
