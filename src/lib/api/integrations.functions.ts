// @ts-nocheck
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const ADDIS_TZ = "Africa/Addis_Ababa";
const GOOGLE_CALENDAR_SCOPE = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/userinfo.email",
  "openid",
  "email",
  "profile",
].join(" ");

type IntegrationStatus = {
  openai: { connected: boolean; model: string; source: "environment" | "stored" | "none" };
  googleCalendar: {
    connected: boolean;
    connectedEmail: string | null;
    syncEnabled: boolean;
    expiresAt: string | null;
    lastSyncedAt: string | null;
  };
};

type PlanTask = {
  title: string;
  due_date: string;
  priority: "low" | "medium" | "high" | "urgent";
  notes?: string;
};
type PlanMilestone = { title: string; due_date: string; notes?: string };
type PlanScheduleItem = {
  title: string;
  start_at: string;
  end_at?: string;
  item_type?: "task" | "milestone" | "ai_plan" | "follow_up";
};
export type AiGeneratedPlan = {
  title: string;
  summary: string;
  objective: string;
  strategy_brief: string;
  target_audience?: string;
  key_message?: string;
  deliverables: string[];
  tasks: PlanTask[];
  milestones: PlanMilestone[];
  schedule: PlanScheduleItem[];
  budget_assumptions: { label: string; amount: number; type: "revenue" | "expense" }[];
  risks: string[];
  success_metrics: string[];
};

function getEnv(name: string) {
  return typeof process !== "undefined" ? process.env[name] : undefined;
}

function getGoogleClientId() {
  return getEnv("GOOGLE_CLIENT_ID") || getEnv("VITE_GOOGLE_CLIENT_ID") || "";
}

function getGoogleClientSecret() {
  return getEnv("GOOGLE_CLIENT_SECRET") || "";
}

function getGoogleRedirectUri(origin?: string) {
  const configured = getEnv("GOOGLE_REDIRECT_URI");
  if (configured) return configured;
  if (!origin) throw new Error("Missing GOOGLE_REDIRECT_URI or origin for Google OAuth.");
  return `${origin.replace(/\/$/, "")}/settings`;
}

function jsonHeaders(extra?: HeadersInit) {
  return { "Content-Type": "application/json", ...(extra ?? {}) };
}

async function requireUser() {
  const authorization = getRequestHeader("authorization") ?? getRequestHeader("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new Error("Not authenticated. Sign in again before managing integrations.");
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) throw new Error("Invalid session. Sign in again.");
  return data.user;
}

async function getRoles(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) throw error;
  return (data ?? []).map((row: any) => row.role as string);
}

async function requireIntegrationAdmin() {
  const user = await requireUser();
  const roles = await getRoles(user.id);
  if (!roles.some((role) => ["owner", "admin"].includes(role))) {
    throw new Error("Only Owner or Admin can manage integrations.");
  }
  return user;
}

async function requirePlannerUser() {
  const user = await requireUser();
  const roles = await getRoles(user.id);
  if (roles.length === 0) throw new Error("Your account is waiting for owner role approval.");
  return user;
}

async function readConnection(provider: "openai" | "google_calendar") {
  const { data, error } = await supabaseAdmin
    .from("integration_connections")
    .select("*")
    .eq("provider", provider)
    .maybeSingle();
  if (error) throw error;
  return data as any | null;
}

async function upsertConnection(
  provider: "openai" | "google_calendar",
  row: Record<string, unknown>,
) {
  const { data, error } = await supabaseAdmin
    .from("integration_connections")
    .upsert({ provider, ...row, updated_at: new Date().toISOString() }, { onConflict: "provider" })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

function localPlan(input: {
  goal: string;
  projectName: string;
  clientName?: string;
  startDate?: string;
  durationDays?: number;
  budget?: number;
  planType?: string;
  constraints?: string;
  deliverables?: string;
}) {
  const start = input.startDate ? new Date(`${input.startDate}T09:00:00`) : new Date();
  const days = Math.max(3, Number(input.durationDays || 7));
  const isoDate = (offset: number) => {
    const d = new Date(start);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const isoDateTime = (offset: number, hour = 9) => {
    const d = new Date(start);
    d.setDate(d.getDate() + offset);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  return {
    title: input.projectName,
    summary: `Structured ${input.planType || "project"} plan for ${input.clientName || "the client"}.`,
    objective: input.goal,
    strategy_brief: `${input.projectName} should move from a clear objective into strategy, pre-production, production, review, delivery and reporting with owner-approved milestones.`,
    target_audience: "Primary customer segment for the campaign or business project.",
    key_message: "One clear value promise, repeated across deliverables.",
    deliverables: (input.deliverables || "Strategy brief, task board, milestones, final report")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    tasks: [
      { title: "Lock strategy brief", due_date: isoDate(1), priority: "high" },
      { title: "Prepare planning board and owners", due_date: isoDate(1), priority: "high" },
      { title: "Confirm budget and resources", due_date: isoDate(2), priority: "medium" },
      {
        title: "Execute production / delivery work",
        due_date: isoDate(Math.ceil(days / 2)),
        priority: "high",
      },
      { title: "Review, publish and report", due_date: isoDate(days), priority: "medium" },
    ] as PlanTask[],
    milestones: [
      { title: "Strategy approved", due_date: isoDate(1) },
      { title: "Production ready", due_date: isoDate(2) },
      { title: "Delivery complete", due_date: isoDate(days) },
    ],
    schedule: [
      { title: "Strategy approval", start_at: isoDateTime(1, 10), item_type: "milestone" as const },
      {
        title: "Execution checkpoint",
        start_at: isoDateTime(Math.ceil(days / 2), 14),
        item_type: "milestone" as const,
      },
      { title: "Final review", start_at: isoDateTime(days, 11), item_type: "milestone" as const },
    ],
    budget_assumptions: [
      { label: "Expected revenue", amount: Number(input.budget || 0), type: "revenue" as const },
      {
        label: "Estimated project expenses",
        amount: Math.round(Number(input.budget || 0) * 0.18),
        type: "expense" as const,
      },
    ],
    risks: [
      "Late approvals",
      "Budget creep",
      "Unclear owner on tasks",
      input.constraints || "Timeline pressure",
    ],
    success_metrics: ["On-time delivery", "Budget adherence", "Client approval", "Revenue impact"],
  } satisfies AiGeneratedPlan;
}

function extractResponseText(payload: any): string {
  if (typeof payload?.output_text === "string") return payload.output_text;
  const parts: string[] = [];
  for (const item of payload?.output ?? []) {
    for (const content of item?.content ?? []) {
      if (typeof content?.text === "string") parts.push(content.text);
    }
  }
  return parts.join("\n");
}

function stripJsonFence(text: string) {
  return text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
}

async function getOpenAIKey() {
  const envKey = getEnv("OPENAI_API_KEY");
  if (envKey) return { apiKey: envKey, source: "environment" as const };
  const row = await readConnection("openai");
  const key = row?.token_secret?.api_key;
  if (row?.status === "connected" && typeof key === "string" && key.startsWith("sk-")) {
    return { apiKey: key, source: "stored" as const };
  }
  return { apiKey: "", source: "none" as const };
}

async function callOpenAIPlanner(input: z.infer<typeof planInputSchema>) {
  const { apiKey } = await getOpenAIKey();
  if (!apiKey)
    throw new Error(
      "OpenAI is not connected. Add OPENAI_API_KEY in the server environment or save an API key in Settings → Integrations.",
    );
  const model = input.model || getEnv("OPENAI_MODEL") || "gpt-4.1";
  const schemaInstructions = `Return ONLY valid JSON matching this TypeScript shape: {"title":string,"summary":string,"objective":string,"strategy_brief":string,"target_audience":string,"key_message":string,"deliverables":string[],"tasks":[{"title":string,"due_date":"YYYY-MM-DD","priority":"low|medium|high|urgent","notes":string}],"milestones":[{"title":string,"due_date":"YYYY-MM-DD","notes":string}],"schedule":[{"title":string,"start_at":"ISO datetime","end_at":"ISO datetime","item_type":"task|milestone|ai_plan|follow_up"}],"budget_assumptions":[{"label":string,"amount":number,"type":"revenue|expense"}],"risks":string[],"success_metrics":string[]}. Use Africa/Addis_Ababa context. Create schedule items that can be pushed to Google Calendar.`;
  const prompt = [
    `You are ChatGPT collaborating inside Lofty Studios Creative Operations Suite. Build an actionable business/campaign plan.`,
    schemaInstructions,
    `Plan type: ${input.planType}`,
    `Project name: ${input.projectName}`,
    `Client: ${input.clientName || "Not specified"}`,
    `Goal: ${input.goal}`,
    `Start date: ${input.startDate || "today"}`,
    `Duration days: ${input.durationDays || 7}`,
    `Budget/revenue target: ${input.budget || 0} ETB`,
    `Deliverables: ${input.deliverables || "Not specified"}`,
    `Constraints: ${input.constraints || "None"}`,
  ].join("\n");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: jsonHeaders({ Authorization: `Bearer ${apiKey}` }),
    body: JSON.stringify({ model, input: prompt }),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`OpenAI request failed (${response.status}). ${details.slice(0, 240)}`);
  }
  const payload = await response.json();
  const text = stripJsonFence(extractResponseText(payload));
  try {
    return JSON.parse(text) as AiGeneratedPlan;
  } catch {
    throw new Error(
      "OpenAI returned a response that was not valid plan JSON. Try again with a clearer project goal.",
    );
  }
}

async function refreshGoogleAccessToken(connection: any) {
  const refreshToken = connection?.token_secret?.refresh_token;
  if (!refreshToken)
    throw new Error(
      "Google Calendar refresh token is missing. Reconnect Google Calendar in Settings → Integrations.",
    );
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret)
    throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) throw new Error(`Unable to refresh Google token (${response.status}).`);
  const token = await response.json();
  const expiresAt = new Date(Date.now() + Number(token.expires_in || 3600) * 1000).toISOString();
  const mergedSecret = {
    ...connection.token_secret,
    access_token: token.access_token,
    expires_in: token.expires_in,
    token_type: token.token_type,
  };
  await upsertConnection("google_calendar", {
    token_secret: mergedSecret,
    expires_at: expiresAt,
    status: "connected",
  });
  return { accessToken: token.access_token as string, expiresAt };
}

async function getGoogleAccessToken() {
  const connection = await readConnection("google_calendar");
  if (!connection || connection.status !== "connected") return null;
  const expiresAt = connection.expires_at ? new Date(connection.expires_at).getTime() : 0;
  const currentToken = connection.token_secret?.access_token as string | undefined;
  if (currentToken && expiresAt > Date.now() + 60_000)
    return { accessToken: currentToken, connection };
  const refreshed = await refreshGoogleAccessToken(connection);
  return {
    accessToken: refreshed.accessToken,
    connection: { ...connection, expires_at: refreshed.expiresAt },
  };
}

async function createGoogleCalendarEvent(
  accessToken: string,
  item: { title: string; start_at: string; end_at?: string | null; description?: string | null },
) {
  const start = new Date(item.start_at);
  const end = item.end_at ? new Date(item.end_at) : new Date(start.getTime() + 60 * 60 * 1000);
  const response = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: jsonHeaders({ Authorization: `Bearer ${accessToken}` }),
    body: JSON.stringify({
      summary: item.title,
      description:
        item.description || "Created from Lofty Studios Creative Operations Suite confirmed plan.",
      start: { dateTime: start.toISOString(), timeZone: ADDIS_TZ },
      end: { dateTime: end.toISOString(), timeZone: ADDIS_TZ },
    }),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Google Calendar event creation failed (${response.status}). ${details.slice(0, 240)}`,
    );
  }
  return await response.json();
}

const planInputSchema = z.object({
  goal: z.string().min(10),
  projectName: z.string().min(2),
  clientName: z.string().optional().default(""),
  planType: z.string().optional().default("Project launch plan"),
  startDate: z.string().optional().default(""),
  durationDays: z.number().min(1).max(120).optional().default(7),
  budget: z.number().min(0).optional().default(0),
  constraints: z.string().optional().default(""),
  deliverables: z.string().optional().default(""),
  model: z.string().optional().default(""),
  allowTemplateFallback: z.boolean().optional().default(true),
});

export const getIntegrationStatus = createServerFn({ method: "GET" }).handler(async () => {
  await requireUser();
  const [openaiRow, googleRow] = await Promise.all([
    readConnection("openai"),
    readConnection("google_calendar"),
  ]);
  const openaiEnv = !!getEnv("OPENAI_API_KEY");
  return {
    openai: {
      connected: openaiEnv || openaiRow?.status === "connected",
      model: String(openaiRow?.metadata?.model || getEnv("OPENAI_MODEL") || "gpt-4.1"),
      source: openaiEnv ? "environment" : openaiRow?.status === "connected" ? "stored" : "none",
    },
    googleCalendar: {
      connected: googleRow?.status === "connected",
      connectedEmail: googleRow?.connected_email ?? null,
      syncEnabled: Boolean(googleRow?.sync_enabled),
      expiresAt: googleRow?.expires_at ?? null,
      lastSyncedAt: googleRow?.last_synced_at ?? null,
    },
  } satisfies IntegrationStatus;
});

export const saveOpenAIConnection = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({ apiKey: z.string().min(20), model: z.string().min(1).default("gpt-4.1") }),
  )
  .handler(async ({ data }) => {
    const user = await requireIntegrationAdmin();
    await upsertConnection("openai", {
      status: "connected",
      token_secret: { api_key: data.apiKey },
      metadata: { model: data.model },
      connected_email: null,
      created_by: user.id,
    });
    return { ok: true };
  });

export const disconnectIntegration = createServerFn({ method: "POST" })
  .inputValidator(z.object({ provider: z.enum(["openai", "google_calendar"]) }))
  .handler(async ({ data }) => {
    await requireIntegrationAdmin();
    const { error } = await supabaseAdmin
      .from("integration_connections")
      .delete()
      .eq("provider", data.provider);
    if (error) throw error;
    return { ok: true };
  });

export const getGoogleCalendarAuthUrl = createServerFn({ method: "POST" })
  .inputValidator(z.object({ origin: z.string().url() }))
  .handler(async ({ data }) => {
    await requireIntegrationAdmin();
    const clientId = getGoogleClientId();
    const clientSecret = getGoogleClientSecret();
    if (!clientId || !clientSecret)
      throw new Error(
        "Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET in the server environment.",
      );
    const redirectUri = getGoogleRedirectUri(data.origin);
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", GOOGLE_CALENDAR_SCOPE);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("state", "lofty-google-calendar");
    return { url: url.toString(), redirectUri };
  });

export const exchangeGoogleCalendarCode = createServerFn({ method: "POST" })
  .inputValidator(z.object({ code: z.string().min(4), origin: z.string().url() }))
  .handler(async ({ data }) => {
    const user = await requireIntegrationAdmin();
    const clientId = getGoogleClientId();
    const clientSecret = getGoogleClientSecret();
    if (!clientId || !clientSecret)
      throw new Error(
        "Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET in the server environment.",
      );
    const redirectUri = getGoogleRedirectUri(data.origin);
    const existing = await readConnection("google_calendar");
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: data.code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
    if (!tokenResponse.ok) {
      const details = await tokenResponse.text().catch(() => "");
      throw new Error(
        `Google OAuth exchange failed (${tokenResponse.status}). ${details.slice(0, 240)}`,
      );
    }
    const token = await tokenResponse.json();
    const accessToken = token.access_token as string;
    const userInfoResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const userInfo = userInfoResponse.ok ? await userInfoResponse.json() : {};
    const expiresAt = new Date(Date.now() + Number(token.expires_in || 3600) * 1000).toISOString();
    await upsertConnection("google_calendar", {
      status: "connected",
      token_secret: {
        ...token,
        refresh_token: token.refresh_token || existing?.token_secret?.refresh_token,
      },
      connected_email: userInfo.email ?? null,
      scopes: String(token.scope || GOOGLE_CALENDAR_SCOPE).split(" "),
      expires_at: expiresAt,
      sync_enabled: true,
      metadata: {
        redirect_uri: redirectUri,
        picture: userInfo.picture ?? null,
        name: userInfo.name ?? null,
      },
      created_by: user.id,
    });
    return { ok: true, email: userInfo.email ?? null };
  });

export const setGoogleCalendarSyncEnabled = createServerFn({ method: "POST" })
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ data }) => {
    await requireIntegrationAdmin();
    const existing = await readConnection("google_calendar");
    if (!existing) throw new Error("Google Calendar is not connected yet.");
    await upsertConnection("google_calendar", { sync_enabled: data.enabled });
    return { ok: true };
  });

export const generateChatGPTPlan = createServerFn({ method: "POST" })
  .inputValidator(planInputSchema)
  .handler(async ({ data }) => {
    await requirePlannerUser();
    try {
      const plan = await callOpenAIPlanner(data);
      return { plan, source: "openai" as const };
    } catch (error) {
      if (!data.allowTemplateFallback) throw error;
      return {
        plan: localPlan(data),
        source: "template_fallback" as const,
        warning: error instanceof Error ? error.message : "OpenAI failed; template fallback used.",
      };
    }
  });

export const approveChatGPTPlan = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      projectName: z.string().min(2),
      clientName: z.string().optional().default(""),
      goal: z.string().min(5),
      plan: z.any(),
      syncToGoogle: z.boolean().optional().default(true),
    }),
  )
  .handler(async ({ data }) => {
    const user = await requirePlannerUser();
    const plan = data.plan as AiGeneratedPlan;
    const estimatedRevenue = Number(
      (plan.budget_assumptions ?? []).find((row) => row.type === "revenue")?.amount ?? 0,
    );
    const estimatedExpense = Number(
      (plan.budget_assumptions ?? []).find((row) => row.type === "expense")?.amount ?? 0,
    );
    const today = new Date().toISOString().slice(0, 10);
    const firstTaskDate = plan.tasks?.[0]?.due_date || today;
    const lastMilestoneDate =
      plan.milestones?.at?.(-1)?.due_date || plan.tasks?.at?.(-1)?.due_date || today;

    const { data: savedPlan, error: planError } = await supabaseAdmin
      .from("ai_plans")
      .insert({
        title: data.projectName,
        prompt: data.goal,
        plan,
        status: "approved",
        approved_at: new Date().toISOString(),
        approved_by: user.id,
        provider: "openai",
        model: getEnv("OPENAI_MODEL") || "gpt-4.1",
        created_by: user.id,
      })
      .select("id")
      .single();
    if (planError) throw planError;

    const { data: project, error: projectError } = await supabaseAdmin
      .from("projects")
      .insert({
        name: data.projectName,
        client_name: data.clientName || null,
        status: "upcoming",
        planning_station: "strategy",
        priority: "medium",
        start_date: firstTaskDate,
        end_date: lastMilestoneDate,
        estimated_revenue: estimatedRevenue,
        estimated_expense: estimatedExpense,
        strategy_brief: {
          objective: plan.objective || data.goal,
          brief: plan.strategy_brief || plan.summary,
          target_audience: plan.target_audience,
          key_message: plan.key_message,
          deliverables: plan.deliverables,
          risks: plan.risks,
          success_metrics: plan.success_metrics,
          generated_by: "chatgpt",
        },
        created_by: user.id,
      })
      .select("id")
      .single();
    if (projectError) throw projectError;

    const projectId = project.id;
    const planId = savedPlan.id;
    const taskRows = (plan.tasks ?? []).map((task) => ({
      project_id: projectId,
      title: task.title,
      status: "todo",
      priority: task.priority || "medium",
      due_date: task.due_date,
      checklist: [],
      created_by: user.id,
    }));
    const milestoneRows = (plan.milestones ?? []).map((milestone) => ({
      project_id: projectId,
      title: milestone.title,
      due_date: milestone.due_date,
      status: "planned",
      created_by: user.id,
    }));
    const scheduleRows = (
      plan.schedule?.length
        ? plan.schedule
        : (plan.milestones ?? []).map((milestone) => ({
            title: milestone.title,
            start_at: `${milestone.due_date}T09:00:00.000Z`,
            item_type: "milestone",
          }))
    ).map((item) => ({
      title: item.title,
      item_type: item.item_type || "milestone",
      start_at: item.start_at,
      end_at: item.end_at || null,
      project_id: projectId,
      ai_plan_id: planId,
      status: "scheduled",
      google_sync_status: "pending",
      created_by: user.id,
    }));
    const [tasks, milestones, scheduleInsert] = await Promise.all([
      taskRows.length
        ? supabaseAdmin.from("project_tasks").insert(taskRows)
        : Promise.resolve({ error: null }),
      milestoneRows.length
        ? supabaseAdmin.from("project_milestones").insert(milestoneRows)
        : Promise.resolve({ error: null }),
      scheduleRows.length
        ? supabaseAdmin
            .from("scheduled_items")
            .insert(scheduleRows)
            .select("id,title,start_at,end_at")
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (tasks.error) throw tasks.error;
    if (milestones.error) throw milestones.error;
    if (scheduleInsert.error) throw scheduleInsert.error;

    let googleSynced = 0;
    let googleErrors = 0;
    if (data.syncToGoogle) {
      const google = await getGoogleAccessToken();
      const connection = await readConnection("google_calendar");
      if (google && connection?.sync_enabled) {
        for (const item of (scheduleInsert.data ?? []) as any[]) {
          try {
            const event = await createGoogleCalendarEvent(google.accessToken, {
              title: item.title,
              start_at: item.start_at,
              end_at: item.end_at,
              description: `Lofty Studios confirmed plan: ${data.projectName}`,
            });
            await supabaseAdmin
              .from("scheduled_items")
              .update({
                google_event_id: event.id,
                google_calendar_id: "primary",
                google_sync_status: "synced",
                google_synced_at: new Date().toISOString(),
                google_last_error: null,
              })
              .eq("id", item.id);
            googleSynced += 1;
          } catch (error) {
            googleErrors += 1;
            await supabaseAdmin
              .from("scheduled_items")
              .update({
                google_sync_status: "failed",
                google_last_error: error instanceof Error ? error.message : "Google sync failed",
              })
              .eq("id", item.id);
          }
        }
        await upsertConnection("google_calendar", { last_synced_at: new Date().toISOString() });
      }
    }

    await supabaseAdmin
      .from("ai_plans")
      .update({ status: "applied", applied_at: new Date().toISOString() })
      .eq("id", planId);
    return {
      ok: true,
      projectId,
      planId,
      tasksCreated: taskRows.length,
      milestonesCreated: milestoneRows.length,
      scheduledCreated: scheduleRows.length,
      googleSynced,
      googleErrors,
    };
  });

export const syncPendingScheduleToGoogle = createServerFn({ method: "POST" }).handler(async () => {
  await requireIntegrationAdmin();
  const google = await getGoogleAccessToken();
  if (!google) throw new Error("Google Calendar is not connected.");
  const { data: rows, error } = await supabaseAdmin
    .from("scheduled_items")
    .select("id,title,start_at,end_at")
    .is("google_event_id", null)
    .neq("status", "cancelled")
    .order("start_at", { ascending: true })
    .limit(50);
  if (error) throw error;
  let synced = 0;
  let failed = 0;
  for (const item of rows ?? []) {
    try {
      const event = await createGoogleCalendarEvent(google.accessToken, item as any);
      await supabaseAdmin
        .from("scheduled_items")
        .update({
          google_event_id: event.id,
          google_calendar_id: "primary",
          google_sync_status: "synced",
          google_synced_at: new Date().toISOString(),
          google_last_error: null,
        })
        .eq("id", (item as any).id);
      synced += 1;
    } catch (error) {
      failed += 1;
      await supabaseAdmin
        .from("scheduled_items")
        .update({
          google_sync_status: "failed",
          google_last_error: error instanceof Error ? error.message : "Google sync failed",
        })
        .eq("id", (item as any).id);
    }
  }
  await upsertConnection("google_calendar", { last_synced_at: new Date().toISOString() });
  return { synced, failed };
});
