// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fmtMoney, fmtDate } from "@/lib/format";
import { Plus, Target, TrendingUp, CalendarClock, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/pipeline")({
  head: () => ({ meta: [{ title: "Brand Pipeline — Lofty Studios v1.0" }] }),
  component: PipelinePage,
});

const stages = [
  { id: "new_lead", label: "New Lead", probability: 10 },
  { id: "contacted", label: "Contacted", probability: 25 },
  { id: "proposal_sent", label: "Proposal Sent", probability: 50 },
  { id: "negotiation", label: "Negotiation", probability: 75 },
  { id: "won", label: "Won", probability: 100 },
  { id: "lost", label: "Lost", probability: 0 },
];

const demoDeals = [
  {
    id: "1",
    client_name: "Reality Real Estate",
    stage: "proposal_sent",
    value: 80000,
    probability: 50,
    expected_close_date: "2026-06-20",
    next_action: "Send revised proposal",
    source: "Creator outreach",
  },
  {
    id: "2",
    client_name: "Hey Mobile",
    stage: "negotiation",
    value: 1000000,
    probability: 75,
    expected_close_date: "2026-06-28",
    next_action: "Finalize contract payment terms",
    source: "Retainer",
  },
  {
    id: "3",
    client_name: "Temer Properties",
    stage: "contacted",
    value: 120000,
    probability: 25,
    expected_close_date: "2026-07-02",
    next_action: "Share apartment promo concept",
    source: "Real estate content",
  },
  {
    id: "4",
    client_name: "Bella Sports",
    stage: "new_lead",
    value: 150000,
    probability: 10,
    expected_close_date: "2026-07-10",
    next_action: "Pitch World Cup series",
    source: "Inbound",
  },
  {
    id: "5",
    client_name: "Yango",
    stage: "won",
    value: 70000,
    probability: 100,
    expected_close_date: "2026-06-14",
    next_action: "Create project board",
    source: "Campaign",
  },
];

function PipelinePage() {
  const { data: deals = demoDeals } = useQuery({
    queryKey: ["v2", "deals"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("deals")
        .select("*")
        .order("created_at", { ascending: false });
      if (error || !data?.length) return demoDeals;
      return data;
    },
  });

  const total = deals.reduce((sum: number, deal: any) => sum + Number(deal.value || 0), 0);
  const weighted = deals.reduce(
    (sum: number, deal: any) =>
      sum + Number(deal.value || 0) * (Number(deal.probability || 0) / 100),
    0,
  );
  const won = deals
    .filter((d: any) => d.stage === "won")
    .reduce((sum: number, deal: any) => sum + Number(deal.value || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Brand Pipeline</h2>
          <p className="text-sm text-muted-foreground">
            Move brand leads from first contact to paid campaign and forecast revenue before it
            lands.
          </p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Add brand deal
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              Open value
            </span>
            <Target className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-2xl font-semibold">{fmtMoney(total - won)}</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              Weighted forecast
            </span>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-2xl font-semibold">{fmtMoney(weighted)}</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              Won campaign revenue
            </span>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-success">{fmtMoney(won)}</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              Follow-ups
            </span>
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-2xl font-semibold">{deals.length}</div>
        </Card>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="grid grid-cols-6 gap-4 min-w-[1120px]">
          {stages.map((stage) => {
            const items = deals.filter((d: any) => d.stage === stage.id);
            return (
              <div key={stage.id} className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2">
                  <span className="text-sm font-medium">{stage.label}</span>
                  <Badge variant="outline">{items.length}</Badge>
                </div>
                {items.map((deal: any) => (
                  <Card key={deal.id} className="p-4 space-y-3">
                    <div>
                      <h3 className="font-semibold leading-tight">{deal.client_name}</h3>
                      <p className="text-xs text-muted-foreground">{deal.source || "Direct"}</p>
                    </div>
                    <div className="text-xl font-semibold">{fmtMoney(deal.value)}</div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Probability</span>
                      <Badge variant="secondary">{deal.probability ?? stage.probability}%</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Close: {fmtDate(deal.expected_close_date)}
                    </div>
                    <div className="rounded-lg bg-muted/40 p-2 text-xs">
                      Next: {deal.next_action || "Add follow-up"}
                    </div>
                    {stage.id === "won" && (
                      <Button variant="outline" size="sm" className="w-full">
                        Convert to campaign
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
