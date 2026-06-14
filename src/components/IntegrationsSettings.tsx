// @ts-nocheck
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  CalendarCheck2,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  PlugZap,
  Power,
  RefreshCcw,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toastDbError } from "@/lib/db-errors";
import {
  disconnectIntegration,
  exchangeGoogleCalendarCode,
  getGoogleCalendarAuthUrl,
  getIntegrationStatus,
  saveOpenAIConnection,
  setGoogleCalendarSyncEnabled,
  syncPendingScheduleToGoogle,
} from "@/lib/api/integrations.functions";

function statusBadge(connected: boolean, label?: string) {
  return connected ? (
    <Badge className="bg-success/10 text-success hover:bg-success/10 border-success/20">
      <CheckCircle2 className="h-3 w-3 mr-1" />
      {label || "Connected"}
    </Badge>
  ) : (
    <Badge variant="outline">
      <Unplug className="h-3 w-3 mr-1" />
      Not connected
    </Badge>
  );
}

export function IntegrationsSettings() {
  const qc = useQueryClient();
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4.1");

  const { data: status, isLoading } = useQuery({
    queryKey: ["integrations", "status"],
    queryFn: async () => getIntegrationStatus(),
  });

  useEffect(() => {
    if (status?.openai?.model) setModel(status.openai.model);
  }, [status?.openai?.model]);

  const exchangeGoogle = useMutation({
    mutationFn: async (code: string) =>
      exchangeGoogleCalendarCode({ data: { code, origin: window.location.origin } }),
    onSuccess: (result) => {
      toast.success(
        result.email ? `Google Calendar connected: ${result.email}` : "Google Calendar connected",
      );
      qc.invalidateQueries({ queryKey: ["integrations", "status"] });
      const url = new URL(window.location.href);
      url.searchParams.delete("code");
      url.searchParams.delete("scope");
      url.searchParams.delete("authuser");
      url.searchParams.delete("prompt");
      url.searchParams.delete("state");
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    },
    onError: (error: Error) => toastDbError(error),
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (code && state === "lofty-google-calendar" && !exchangeGoogle.isPending) {
      exchangeGoogle.mutate(code);
    }
    // run once after Google redirect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveOpenAI = useMutation({
    mutationFn: () => saveOpenAIConnection({ data: { apiKey, model } }),
    onSuccess: () => {
      setApiKey("");
      toast.success("ChatGPT/OpenAI connected");
      qc.invalidateQueries({ queryKey: ["integrations", "status"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const startGoogleConnect = useMutation({
    mutationFn: () => getGoogleCalendarAuthUrl({ data: { origin: window.location.origin } }),
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
    onError: (error: Error) => toastDbError(error),
  });

  const toggleGoogle = useMutation({
    mutationFn: (enabled: boolean) => setGoogleCalendarSyncEnabled({ data: { enabled } }),
    onSuccess: () => {
      toast.success("Google Calendar sync preference saved");
      qc.invalidateQueries({ queryKey: ["integrations", "status"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const disconnect = useMutation({
    mutationFn: (provider: "openai" | "google_calendar") =>
      disconnectIntegration({ data: { provider } }),
    onSuccess: () => {
      toast.success("Integration disconnected");
      qc.invalidateQueries({ queryKey: ["integrations", "status"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  const syncPending = useMutation({
    mutationFn: () => syncPendingScheduleToGoogle(),
    onSuccess: (result) => {
      toast.success(
        `Google Calendar sync complete: ${result.synced} synced, ${result.failed} failed`,
      );
      qc.invalidateQueries({ queryKey: ["integrations", "status"] });
      qc.invalidateQueries({ queryKey: ["schedule"] });
    },
    onError: (error: Error) => toastDbError(error),
  });

  return (
    <Card className="p-6 space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <PlugZap className="h-5 w-5 text-primary" />
            <h3 className="text-base font-semibold">Integrations</h3>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Connect ChatGPT/OpenAI and Google Calendar. Secrets stay server-side and are never
            stored in browser local storage.
          </p>
        </div>
        {isLoading ? (
          <Badge variant="outline">
            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
            Checking
          </Badge>
        ) : (
          <Badge variant="secondary">v1.0 connected support</Badge>
        )}
      </div>

      {exchangeGoogle.isPending && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Finishing Google Calendar connection…
        </div>
      )}

      <Tabs defaultValue="chatgpt" className="space-y-4">
        <TabsList className="grid grid-cols-2 w-full md:w-[420px]">
          <TabsTrigger value="chatgpt">
            <Bot className="h-4 w-4 mr-2" />
            ChatGPT
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarCheck2 className="h-4 w-4 mr-2" />
            Google Calendar
          </TabsTrigger>
        </TabsList>

        <TabsContent value="chatgpt" className="space-y-4">
          <div className="rounded-2xl border p-4 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h4 className="font-semibold">ChatGPT / OpenAI planner</h4>
                <p className="text-sm text-muted-foreground">
                  Used by Strategy Assistant to generate campaign strategy briefs, tasks,
                  milestones, budgets and risk maps.
                </p>
              </div>
              {statusBadge(
                Boolean(status?.openai.connected),
                status?.openai.source === "environment" ? "Connected by env" : "Connected",
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_180px]">
              <div className="space-y-1.5">
                <Label>OpenAI API key</Label>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={
                    status?.openai.connected ? "Connected — enter a new key to replace" : "sk-..."
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Model</Label>
                <Input
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  placeholder="gpt-4.1"
                />
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button
                onClick={() => saveOpenAI.mutate()}
                disabled={saveOpenAI.isPending || apiKey.length < 20}
              >
                <KeyRound className="h-4 w-4 mr-2" />
                {saveOpenAI.isPending ? "Saving…" : "Save ChatGPT connection"}
              </Button>
              {status?.openai.connected && (
                <Button
                  variant="outline"
                  onClick={() => disconnect.mutate("openai")}
                  disabled={disconnect.isPending}
                >
                  <Power className="h-4 w-4 mr-2" />
                  Disconnect
                </Button>
              )}
            </div>
            <div className="rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground flex gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              For production, the best setup is OPENAI_API_KEY in the server environment. The in-app
              key option is included for owner-managed deployments and is only used through server
              functions.
            </div>
          </div>
        </TabsContent>

        <TabsContent value="calendar" className="space-y-4">
          <div className="rounded-2xl border p-4 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h4 className="font-semibold">Google Calendar sync</h4>
                <p className="text-sm text-muted-foreground">
                  When a ChatGPT plan is approved, Lofty Studios creates campaign schedule items and
                  pushes them to your Google Calendar.
                </p>
              </div>
              {statusBadge(Boolean(status?.googleCalendar.connected))}
            </div>
            {status?.googleCalendar.connected ? (
              <div className="grid gap-3">
                <div className="rounded-xl bg-muted/40 p-3 text-sm">
                  <div className="text-muted-foreground text-xs uppercase tracking-wide">
                    Connected account
                  </div>
                  <div className="font-medium mt-1">
                    {status.googleCalendar.connectedEmail || "Google account connected"}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Last synced:{" "}
                    {status.googleCalendar.lastSyncedAt
                      ? new Date(status.googleCalendar.lastSyncedAt).toLocaleString()
                      : "Not synced yet"}
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl border p-3">
                  <div>
                    <div className="text-sm font-medium">Auto-sync confirmed plans</div>
                    <div className="text-xs text-muted-foreground">
                      Approved AI plans will create Google Calendar events automatically.
                    </div>
                  </div>
                  <Switch
                    checked={Boolean(status.googleCalendar.syncEnabled)}
                    onCheckedChange={(enabled) => toggleGoogle.mutate(enabled)}
                  />
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Button onClick={() => syncPending.mutate()} disabled={syncPending.isPending}>
                    <RefreshCcw className="h-4 w-4 mr-2" />
                    {syncPending.isPending ? "Syncing…" : "Sync pending schedule"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => startGoogleConnect.mutate()}
                    disabled={startGoogleConnect.isPending}
                  >
                    <Link2 className="h-4 w-4 mr-2" />
                    Reconnect
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => disconnect.mutate("google_calendar")}
                    disabled={disconnect.isPending}
                  >
                    <Power className="h-4 w-4 mr-2" />
                    Disconnect
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <Button
                  onClick={() => startGoogleConnect.mutate()}
                  disabled={startGoogleConnect.isPending}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  {startGoogleConnect.isPending ? "Opening Google…" : "Connect Google Calendar"}
                </Button>
                <div className="rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
                  Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI in your
                  deployment. The redirect URI should point to your deployed /settings page.
                </div>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}
