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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/DataTable";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/vendors")({
  head: () => ({ meta: [{ title: "Vendors — Lofty Studios" }] }),
  component: VendorsPage,
});

function VendorsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: rows = [] } = useQuery({
    queryKey: ["vendors"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vendors").select("*").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vendors").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["vendors"] });
    },
    onError: (e: Error) => toastDbError(e),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Vendors</h2>
          <p className="text-sm text-muted-foreground">
            Suppliers, payment terms, and contact info.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-1.5" /> Add vendor
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New vendor</DialogTitle>
            </DialogHeader>
            <VendorForm
              onDone={() => {
                setOpen(false);
                qc.invalidateQueries({ queryKey: ["vendors"] });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>
      <DataTable
        rows={rows}
        empty="No vendors yet."
        cols={[
          { header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
          { header: "Contact", cell: (r) => r.contact_name || "—" },
          { header: "Email", cell: (r) => r.email || "—" },
          { header: "Phone", cell: (r) => r.phone || "—" },
          {
            header: "Terms",
            cell: (r) => (
              <span className="uppercase text-xs text-muted-foreground">{r.payment_terms}</span>
            ),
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

function VendorForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({
    name: "",
    contact_name: "",
    email: "",
    phone: "",
    payment_terms: "net30",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("vendors").insert(f);
    setSaving(false);
    if (error) return toastDbError(error);
    toast.success("Vendor added");
    onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5">
        <Label>Name</Label>
        <Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Contact</Label>
          <Input
            value={f.contact_name}
            onChange={(e) => setF({ ...f, contact_name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Terms</Label>
          <Input
            value={f.payment_terms}
            onChange={(e) => setF({ ...f, payment_terms: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input
            type="email"
            value={f.email}
            onChange={(e) => setF({ ...f, email: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Phone</Label>
          <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Notes</Label>
        <Textarea
          rows={2}
          value={f.notes}
          onChange={(e) => setF({ ...f, notes: e.target.value })}
        />
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Save vendor"}
      </Button>
    </form>
  );
}
