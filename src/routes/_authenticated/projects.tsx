// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { fmtMoney, fmtDate } from "@/lib/format";
import { Plus, Map, ClipboardList, WalletCards, CalendarDays } from "lucide-react";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({ meta: [{ title: "Campaign Studio — Lofty Studios v1.0" }] }),
  component: ProjectsPage,
});

const stations = [
  { id: "idea", label: "Idea" },
  { id: "strategy", label: "Strategy" },
  { id: "pre_production", label: "Pre-production" },
  { id: "production", label: "Production" },
  { id: "post_production", label: "Post" },
  { id: "review", label: "Review" },
  { id: "delivered", label: "Delivered" },
  { id: "paid", label: "Paid" },
];

const demoProjects = [
  {
    id: "p1",
    name: "Apartment Hunting Promo",
    client_name: "Temer Properties",
    status: "active",
    planning_station: "production",
    priority: "urgent",
    start_date: "2026-06-13",
    end_date: "2026-06-18",
    estimated_revenue: 120000,
    estimated_expense: 18000,
    strategy_brief: {
      objective: "Drive real estate visibility through a story-first apartment hunt video.",
      metrics: "Views, saves, inquiries",
    },
  },
  {
    id: "p2",
    name: "World Cup 30 Days 30 Stories",
    client_name: "Hey Mobile",
    status: "active",
    planning_station: "strategy",
    priority: "high",
    start_date: "2026-06-14",
    end_date: "2026-07-14",
    estimated_revenue: 1000000,
    estimated_expense: 220000,
    strategy_brief: {
      objective: "Daily football stories with natural brand placement.",
      metrics: "Views, engagement, store traffic",
    },
  },
  {
    id: "p3",
    name: "Reality Real Estate Pitch Video",
    client_name: "Reality Real Estate",
    status: "upcoming",
    planning_station: "idea",
    priority: "medium",
    start_date: "2026-06-20",
    end_date: "2026-06-25",
    estimated_revenue: 80000,
    estimated_expense: 12000,
    strategy_brief: {
      objective: "Premium personality-led visibility campaign.",
      metrics: "Proposal acceptance",
    },
  },
  {
    id: "p4",
    name: "Yango Lock In Campaign",
    client_name: "Yango",
    status: "completed",
    planning_station: "paid",
    priority: "medium",
    start_date: "2026-06-01",
    end_date: "2026-06-10",
    estimated_revenue: 70000,
    estimated_expense: 9000,
    strategy_brief: { objective: "Movement across the city.", metrics: "300K guaranteed views" },
  },
];

function stationProgress(station: string) {
  const i = stations.findIndex((s) => s.id === station);
  return Math.max(8, Math.round(((i + 1) / stations.length) * 100));
}

function ProjectsPage() {
  const { data: projects = demoProjects } = useQuery({
    queryKey: ["v2", "projects"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false });
      if (error || !data?.length) return demoProjects;
      return data;
    },
  });

  const active = projects.filter((p: any) => p.status === "active").length;
  const upcoming = projects.filter((p: any) => p.status === "upcoming").length;
  const profit = projects.reduce(
    (sum: number, p: any) =>
      sum + Number(p.estimated_revenue || 0) - Number(p.estimated_expense || 0),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Campaign Studio</h2>
          <p className="text-sm text-muted-foreground">
            Track upcoming and ongoing campaigns with planning station mapping, strategy briefs and
            campaign profitability.
          </p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          New campaign
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Active projects
          </div>
          <div className="mt-2 text-2xl font-semibold">{active}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Upcoming</div>
          <div className="mt-2 text-2xl font-semibold">{upcoming}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Expected profit
          </div>
          <div className="mt-2 text-2xl font-semibold">{fmtMoney(profit)}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Planning stations
          </div>
          <div className="mt-2 text-2xl font-semibold">{stations.length}</div>
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Map className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Planning Station Map</h3>
        </div>
        <div className="grid gap-2 md:grid-cols-8">
          {stations.map((s) => {
            const count = projects.filter((p: any) => p.planning_station === s.id).length;
            return (
              <div key={s.id} className="rounded-xl border bg-muted/20 p-3 text-center">
                <div className="text-xs text-muted-foreground">{s.label}</div>
                <div className="mt-1 text-lg font-semibold">{count}</div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {projects.map((project: any) => (
          <Card key={project.id} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">{project.name}</h3>
                <p className="text-sm text-muted-foreground">{project.client_name}</p>
              </div>
              <div className="flex gap-2">
                <Badge variant="secondary">{String(project.status).replaceAll("_", " ")}</Badge>
                <Badge variant="outline">{project.priority}</Badge>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                <span>{String(project.planning_station).replaceAll("_", " ")}</span>
                <span>{stationProgress(project.planning_station)}%</span>
              </div>
              <Progress value={stationProgress(project.planning_station)} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-muted/30 p-3">
                <WalletCards className="h-4 w-4 text-muted-foreground mb-2" />
                <div className="text-muted-foreground">Revenue</div>
                <div className="font-semibold">{fmtMoney(project.estimated_revenue)}</div>
              </div>
              <div className="rounded-xl bg-muted/30 p-3">
                <ClipboardList className="h-4 w-4 text-muted-foreground mb-2" />
                <div className="text-muted-foreground">Spend</div>
                <div className="font-semibold">{fmtMoney(project.estimated_expense)}</div>
              </div>
            </div>
            <div className="rounded-xl border p-3 text-sm">
              <div className="font-medium mb-1">Strategy brief</div>
              <p className="text-muted-foreground">
                {project.strategy_brief?.objective ??
                  "Add objective, audience, key message, deliverables and risks."}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              {fmtDate(project.start_date)} → {fmtDate(project.end_date)}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
