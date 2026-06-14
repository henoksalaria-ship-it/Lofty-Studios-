// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import {
  CalendarDays,
  Bell,
  ReceiptText,
  ShieldCheck,
  BriefcaseBusiness,
  Bot,
  Plus,
  RefreshCcw,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  getIntegrationStatus,
  syncPendingScheduleToGoogle,
} from "@/lib/api/integrations.functions";
import { toast } from "sonner";
import { toastDbError } from "@/lib/db-errors";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Production Calendar — Lofty Studios v1.0" }] }),
  component: CalendarPage,
});

const demoItems = [
  {
    id: "demo-1",
    start_at: "2026-06-14T09:00:00.000Z",
    item_type: "ai_plan",
    title: "World Cup series strategy lock",
    owner: "Strategy Assistant",
    google_sync_status: "synced",
  },
  {
    id: "demo-2",
    start_at: "2026-06-15T09:00:00.000Z",
    item_type: "bill",
    title: "Internet utility due",
    owner: "Finance",
    google_sync_status: "not_synced",
  },
  {
    id: "demo-3",
    start_at: "2026-06-16T09:00:00.000Z",
    item_type: "milestone",
    title: "Apartment promo shoot day",
    owner: "Campaign Studio",
    google_sync_status: "pending",
  },
  {
    id: "demo-4",
    start_at: "2026-06-18T09:00:00.000Z",
    item_type: "insurance",
    title: "Equipment insurance renewal",
    owner: "Bills",
    google_sync_status: "not_synced",
  },
  {
    id: "demo-5",
    start_at: "2026-06-20T09:00:00.000Z",
    item_type: "follow_up",
    title: "Reality Real Estate proposal call",
    owner: "Pipeline",
    google_sync_status: "failed",
  },
];

function iconFor(type: string) {
  if (type === "bill") return ReceiptText;
  if (type === "insurance") return ShieldCheck;
  if (type === "follow_up") return Bell;
  if (type === "ai_plan") return Bot;
  return BriefcaseBusiness;
}

function syncBadge(status: string) {
  if (status === "synced")
    return (
      <Badge className="bg-success/10 text-success hover:bg-success/10 border-success/20">
        <CheckCircle2 className="h-3 w-3 mr-1" />
        Google synced
      </Badge>
    );
  if (status === "failed")
    return (
      <Badge variant="destructive">
        <AlertTriangle className="h-3 w-3 mr-1" />
        Sync failed
      </Badge>
    );
  if (status === "pending") return <Badge variant="secondary">Pending Google sync</Badge>;
  return <Badge variant="outline">Local only</Badge>;
}

function CalendarPage() {
  const qc = useQueryClient();
  const { data: integrations } = useQuery({
    queryKey: ["integrations", "status"],
    queryFn: async () => getIntegrationStatus(),
  });
  const { data: items = demoItems } = useQuery({
    queryKey: ["schedule"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("scheduled_items")
        .select("*")
        .order("start_at", { ascending: true })
        .limit(100);
      if (error || !data?.length) return demoItems;
      return data;
    },
  });

  const syncPending = useMutation({
    mutationFn: () => syncPendingScheduleToGoogle(),
    onSuccess: (result) => {
      toast.success(
        `Google Calendar sync complete: ${result.synced} synced, ${result.failed} failed`,
      );
      qc.invalidateQueries({ queryKey: ["schedule"] });
      qc.invalidateQueries({ queryKey: ["integrations", "status"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const upcoming = items.filter(
    (item: any) => new Date(item.start_at).getTime() >= Date.now() - 24 * 60 * 60 * 1000,
  );
  const bills = items.filter((item: any) => ["bill", "insurance"].includes(item.item_type)).length;
  const milestones = items.filter((item: any) => item.item_type === "milestone").length;
  const googleSynced = items.filter((item: any) => item.google_sync_status === "synced").length;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Production Calendar</h2>
          <p className="text-sm text-muted-foreground">
            Shoot days, posting dates, retainers, client follow-ups, campaign milestones and
            approved strategy plans in one view.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Badge variant={integrations?.googleCalendar.connected ? "secondary" : "outline"}>
            {integrations?.googleCalendar.connected
              ? "Google Calendar connected"
              : "Google Calendar not connected"}
          </Badge>
          <Button
            variant="outline"
            onClick={() => syncPending.mutate()}
            disabled={syncPending.isPending || !integrations?.googleCalendar.connected}
          >
            <RefreshCcw className="h-4 w-4 mr-2" />
            {syncPending.isPending ? "Syncing…" : "Sync pending to Google"}
          </Button>
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Add scheduled item
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Upcoming</div>
          <div className="mt-2 text-2xl font-semibold">{upcoming.length}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Bills & insurance
          </div>
          <div className="mt-2 text-2xl font-semibold">{bills}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Campaign milestones
          </div>
          <div className="mt-2 text-2xl font-semibold">{milestones}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Google synced</div>
          <div className="mt-2 text-2xl font-semibold">{googleSynced}</div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <CalendarDays className="h-5 w-5 text-primary" />
            <h3 className="font-semibold">Production calendar</h3>
          </div>
          <div className="grid grid-cols-7 gap-2 text-sm">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="text-xs font-medium text-muted-foreground text-center py-2">
                {d}
              </div>
            ))}
            {Array.from({ length: 35 }, (_, i) => i + 1).map((day) => {
              const has = items.some((item: any) => new Date(item.start_at).getDate() === day);
              return (
                <div
                  key={day}
                  className={`min-h-24 rounded-xl border p-2 ${has ? "bg-primary/5 border-primary/20" : "bg-card"}`}
                >
                  <div className="text-xs text-muted-foreground">{day}</div>
                  {has && <div className="mt-2 h-2 w-2 rounded-full bg-primary" />}
                </div>
              );
            })}
          </div>
        </Card>
        <Card className="p-5 space-y-3">
          <h3 className="font-semibold">Upcoming queue</h3>
          {items.map((item: any) => {
            const Icon = iconFor(item.item_type);
            return (
              <div key={item.id} className="rounded-xl border p-3 flex gap-3">
                <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center">
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline">{new Date(item.start_at).toLocaleDateString()}</Badge>
                    <Badge variant="secondary">{String(item.item_type).replaceAll("_", " ")}</Badge>
                    {syncBadge(item.google_sync_status || "not_synced")}
                  </div>
                  <div className="mt-2 text-sm font-medium">{item.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(item.start_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                  {item.google_last_error && (
                    <div className="mt-2 text-xs text-destructive">{item.google_last_error}</div>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
}
