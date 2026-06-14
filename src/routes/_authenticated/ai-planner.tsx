// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { toastDbError } from "@/lib/db-errors";
import {
  approveChatGPTPlan,
  generateChatGPTPlan,
  getIntegrationStatus,
  type AiGeneratedPlan,
} from "@/lib/api/integrations.functions";
import {
  Bot,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Lightbulb,
  Loader2,
  Map,
  Sparkles,
  Wand2,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/ai-planner")({
  head: () => ({ meta: [{ title: "Strategy Assistant — Lofty Studios v1.0" }] }),
  component: AiPlannerPage,
});

const planTypes = [
  "Campaign plan",
  "Sales follow-up plan",
  "Monthly campaign finance review",
  "Project launch plan",
  "Cost reduction plan",
  "Content production plan",
  "Real estate promo plan",
  "Client proposal plan",
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function safeArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}

function AiPlannerPage() {
  const qc = useQueryClient();
  const [projectName, setProjectName] = useState("Apartment Hunting Promo");
  const [clientName, setClientName] = useState("Reality Real Estate");
  const [planType, setPlanType] = useState("Project launch plan");
  const [goal, setGoal] = useState(
    "Plan a 7-day real estate promo campaign with expenses, production tasks, client review checkpoints and sales follow-ups.",
  );
  const [startDate, setStartDate] = useState(today());
  const [durationDays, setDurationDays] = useState(7);
  const [budget, setBudget] = useState(80000);
  const [deliverables, setDeliverables] = useState(
    "Voice-over script, shot list, production schedule, edit review, publishing plan, report",
  );
  const [constraints, setConstraints] = useState(
    "Keep the story cinematic, make the brand mention natural, keep the plan realistic for Addis Ababa production.",
  );
  const [model, setModel] = useState("gpt-4.1");
  const [syncToGoogle, setSyncToGoogle] = useState(true);
  const [allowFallback, setAllowFallback] = useState(true);
  const [generatedPlan, setGeneratedPlan] = useState<AiGeneratedPlan | null>(null);
  const [source, setSource] = useState<"openai" | "template_fallback" | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [approvalResult, setApprovalResult] = useState<any>(null);

  const { data: integrations } = useQuery({
    queryKey: ["integrations", "status"],
    queryFn: async () => getIntegrationStatus(),
  });

  const generate = useMutation({
    mutationFn: async () =>
      generateChatGPTPlan({
        data: {
          goal,
          projectName,
          clientName,
          planType,
          startDate,
          durationDays,
          budget,
          deliverables,
          constraints,
          model,
          allowTemplateFallback: allowFallback,
        },
      }),
    onSuccess: (result) => {
      setGeneratedPlan(result.plan);
      setSource(result.source);
      setWarning(result.warning ?? null);
      setApprovalResult(null);
      toast.success(
        result.source === "openai" ? "ChatGPT plan generated" : "Template fallback plan generated",
      );
    },
    onError: (error: Error) => toastDbError(error),
  });

  const approve = useMutation({
    mutationFn: async () => {
      if (!generatedPlan) throw new Error("Generate a plan first.");
      return approveChatGPTPlan({
        data: { projectName, clientName, goal, plan: generatedPlan, syncToGoogle },
      });
    },
    onSuccess: (result) => {
      setApprovalResult(result);
      toast.success(
        result.googleSynced
          ? `Plan approved and ${result.googleSynced} Google Calendar events synced`
          : "Plan approved and saved inside Lofty Studios",
      );
      qc.invalidateQueries({ queryKey: ["v2", "projects"] });
      qc.invalidateQueries({ queryKey: ["schedule"] });
      qc.invalidateQueries({ queryKey: ["integrations", "status"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const integrationLine = useMemo(() => {
    const openai = integrations?.openai.connected
      ? `ChatGPT connected (${integrations.openai.source})`
      : "ChatGPT not connected";
    const google = integrations?.googleCalendar.connected
      ? `Google Calendar connected${integrations.googleCalendar.syncEnabled ? " + auto-sync on" : ""}`
      : "Google Calendar not connected";
    return `${openai} · ${google}`;
  }, [integrations]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Strategy Assistant</h2>
          <p className="text-sm text-muted-foreground">
            Collaborate with ChatGPT to build campaign strategy, tasks, milestones, budgets and
            calendar-ready production schedules.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Badge
            className={
              integrations?.openai.connected
                ? "bg-success/10 text-success hover:bg-success/10 border-success/20"
                : ""
            }
            variant={integrations?.openai.connected ? "default" : "outline"}
          >
            <Bot className="h-3 w-3 mr-1" />
            {integrations?.openai.connected ? "ChatGPT connected" : "ChatGPT offline"}
          </Badge>
          <Badge
            className={
              integrations?.googleCalendar.connected
                ? "bg-success/10 text-success hover:bg-success/10 border-success/20"
                : ""
            }
            variant={integrations?.googleCalendar.connected ? "default" : "outline"}
          >
            <CalendarPlus className="h-3 w-3 mr-1" />
            {integrations?.googleCalendar.connected ? "Calendar connected" : "Calendar offline"}
          </Badge>
        </div>
      </div>

      <Card className="p-5 border-primary/20 bg-primary/5">
        <div className="flex gap-3">
          <Sparkles className="h-5 w-5 text-primary mt-0.5" />
          <div>
            <h3 className="font-semibold">Confirmed plans become operations</h3>
            <p className="text-sm text-muted-foreground mt-1">
              After approval, Lofty Studios creates the campaign, tasks, milestones and scheduled
              items. If Google Calendar is connected and auto-sync is on, the confirmed schedule is
              pushed to Google Calendar.
            </p>
            <p className="text-xs text-muted-foreground mt-2">{integrationLine}</p>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="p-6 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            <h3 className="font-semibold">ChatGPT campaign support form</h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Campaign / project name</Label>
              <Input value={projectName} onChange={(event) => setProjectName(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Client</Label>
              <Input
                value={clientName}
                onChange={(event) => setClientName(event.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Plan type</Label>
              <Select value={planType} onValueChange={setPlanType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {planTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>OpenAI model</Label>
              <Input
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="gpt-4.1"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Goal / strategy request</Label>
            <Textarea rows={6} value={goal} onChange={(event) => setGoal(event.target.value)} />
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Start date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Duration days</Label>
              <Input
                type="number"
                min={1}
                max={120}
                value={durationDays}
                onChange={(event) => setDurationDays(Number(event.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Budget / retainer target ETB</Label>
              <Input
                type="number"
                min={0}
                value={budget}
                onChange={(event) => setBudget(Number(event.target.value))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Deliverables</Label>
            <Textarea
              rows={3}
              value={deliverables}
              onChange={(event) => setDeliverables(event.target.value)}
              placeholder="Comma-separated deliverables"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Constraints / context</Label>
            <Textarea
              rows={4}
              value={constraints}
              onChange={(event) => setConstraints(event.target.value)}
              placeholder="Brand tone, production limits, budget limits, audience, deadline…"
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <div className="text-sm font-medium">Sync confirmed plan to Google Calendar</div>
                <div className="text-xs text-muted-foreground">
                  Requires connected Google Calendar.
                </div>
              </div>
              <Switch checked={syncToGoogle} onCheckedChange={setSyncToGoogle} />
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <div className="text-sm font-medium">Allow template fallback</div>
                <div className="text-xs text-muted-foreground">
                  Keeps planning usable if OpenAI is not connected.
                </div>
              </div>
              <Switch checked={allowFallback} onCheckedChange={setAllowFallback} />
            </div>
          </div>
          <Button
            className="w-full"
            onClick={() => generate.mutate()}
            disabled={generate.isPending || !goal || !projectName}
          >
            <Wand2 className="h-4 w-4 mr-2" />
            {generate.isPending ? "ChatGPT is planning…" : "Generate plan with ChatGPT"}
          </Button>
          {warning && (
            <div className="rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-sm text-amber-900">
              <Lightbulb className="h-4 w-4 inline mr-1" />
              {warning}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-semibold">Plan preview</h3>
              <p className="text-sm text-muted-foreground">
                Review everything before Lofty Studios creates records or syncs the calendar.
              </p>
            </div>
            <Badge variant={approvalResult ? "default" : generatedPlan ? "secondary" : "outline"}>
              {approvalResult
                ? "Approved"
                : generatedPlan
                  ? source === "openai"
                    ? "ChatGPT draft"
                    : "Fallback draft"
                  : "Waiting"}
            </Badge>
          </div>

          {!generatedPlan ? (
            <div className="h-[520px] flex flex-col items-center justify-center text-center text-sm text-muted-foreground border rounded-2xl bg-muted/20">
              <Bot className="h-10 w-10 mb-3" />
              Fill the support form and generate a ChatGPT plan.
            </div>
          ) : (
            <Tabs defaultValue="strategy" className="space-y-4">
              <TabsList className="grid grid-cols-4 w-full">
                <TabsTrigger value="strategy">Strategy</TabsTrigger>
                <TabsTrigger value="tasks">Tasks</TabsTrigger>
                <TabsTrigger value="schedule">Schedule</TabsTrigger>
                <TabsTrigger value="budget">Budget</TabsTrigger>
              </TabsList>
              <TabsContent value="strategy" className="space-y-4">
                <div className="rounded-xl border p-4">
                  <div className="text-sm font-medium mb-1">Summary</div>
                  <p className="text-sm text-muted-foreground">{generatedPlan.summary}</p>
                </div>
                <div className="rounded-xl border p-4">
                  <div className="text-sm font-medium mb-1">Strategy brief</div>
                  <p className="text-sm text-muted-foreground">{generatedPlan.strategy_brief}</p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl bg-muted/40 p-3">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Audience
                    </div>
                    <div className="text-sm mt-1">
                      {generatedPlan.target_audience || "Not specified"}
                    </div>
                  </div>
                  <div className="rounded-xl bg-muted/40 p-3">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Key message
                    </div>
                    <div className="text-sm mt-1">
                      {generatedPlan.key_message || "Not specified"}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-sm font-medium mb-2">Deliverables</div>
                  <div className="flex flex-wrap gap-2">
                    {safeArray(generatedPlan.deliverables).map((item) => (
                      <Badge key={item} variant="secondary">
                        {item}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-sm font-medium mb-2">Risks</div>
                  <div className="flex flex-wrap gap-2">
                    {safeArray(generatedPlan.risks).map((item) => (
                      <Badge key={item} variant="outline">
                        {item}
                      </Badge>
                    ))}
                  </div>
                </div>
              </TabsContent>
              <TabsContent value="tasks" className="space-y-2">
                {safeArray(generatedPlan.tasks).map((task) => (
                  <div
                    key={task.title}
                    className="rounded-xl border p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-medium">{task.title}</div>
                      <div className="text-xs text-muted-foreground">
                        Due {task.due_date} · {task.notes || "No notes"}
                      </div>
                    </div>
                    <Badge variant="outline">{task.priority}</Badge>
                  </div>
                ))}
              </TabsContent>
              <TabsContent value="schedule" className="space-y-2">
                {safeArray(generatedPlan.schedule).map((item) => (
                  <div
                    key={`${item.title}-${item.start_at}`}
                    className="rounded-xl border p-3 flex items-center gap-3"
                  >
                    <CalendarPlus className="h-4 w-4 text-primary" />
                    <div>
                      <div className="text-sm font-medium">{item.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(item.start_at).toLocaleString()}{" "}
                        {item.end_at ? `→ ${new Date(item.end_at).toLocaleString()}` : ""}
                      </div>
                    </div>
                  </div>
                ))}
              </TabsContent>
              <TabsContent value="budget" className="space-y-3">
                <div className="grid gap-3 md:grid-cols-2">
                  {safeArray(generatedPlan.budget_assumptions).map((row) => (
                    <div key={row.label} className="rounded-xl border p-3">
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">
                        {row.type}
                      </div>
                      <div className="mt-1 text-sm font-medium">{row.label}</div>
                      <div className="mt-1 text-xl font-semibold">
                        Br {Number(row.amount || 0).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="text-sm font-medium mb-2">Success metrics</div>
                  <div className="grid gap-2 md:grid-cols-2">
                    {safeArray(generatedPlan.success_metrics).map((metric) => (
                      <div key={metric} className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
                        <Map className="h-3.5 w-3.5 inline mr-2 text-primary" />
                        {metric}
                      </div>
                    ))}
                  </div>
                </div>
              </TabsContent>

              <div className="pt-2 space-y-3">
                <Button
                  className="w-full"
                  disabled={approve.isPending || Boolean(approvalResult)}
                  onClick={() => approve.mutate()}
                >
                  <CalendarPlus className="h-4 w-4 mr-2" />
                  {approve.isPending
                    ? "Approving and syncing…"
                    : "Approve plan and create production schedule"}
                </Button>
                {approvalResult && (
                  <div className="rounded-xl border border-success/30 bg-success/5 p-3 text-sm flex gap-2">
                    <CheckCircle2 className="h-4 w-4 text-success mt-0.5" /> Created{" "}
                    {approvalResult.tasksCreated} tasks, {approvalResult.milestonesCreated}{" "}
                    milestones, {approvalResult.scheduledCreated} schedule items. Google Calendar
                    synced: {approvalResult.googleSynced}; failed: {approvalResult.googleErrors}.
                  </div>
                )}
              </div>
            </Tabs>
          )}
        </Card>
      </div>
    </div>
  );
}
