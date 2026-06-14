-- Lofty Studios v1.0 integrations: OpenAI/ChatGPT planning + Google Calendar sync.

create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  provider text not null unique check (provider in ('openai','google_calendar')),
  status text not null default 'disconnected' check (status in ('connected','disconnected','error')),
  connected_email text,
  scopes text[] not null default '{}',
  token_secret jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  sync_enabled boolean not null default false,
  expires_at timestamptz,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

alter table public.integration_connections enable row level security;

drop policy if exists "integrations read owner admin" on public.integration_connections;
create policy "integrations read owner admin" on public.integration_connections
  for select to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin'));

drop policy if exists "integrations write owner admin" on public.integration_connections;
create policy "integrations write owner admin" on public.integration_connections
  for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin'));

grant select, insert, update, delete on public.integration_connections to authenticated;
grant all on public.integration_connections to service_role;

alter table public.ai_plans
  add column if not exists provider text default 'template',
  add column if not exists model text,
  add column if not exists approved_by uuid references auth.users(id) on delete set null,
  add column if not exists applied_at timestamptz;

alter table public.scheduled_items
  add column if not exists google_event_id text,
  add column if not exists google_calendar_id text,
  add column if not exists google_sync_status text not null default 'not_synced' check (google_sync_status in ('not_synced','pending','synced','failed')),
  add column if not exists google_synced_at timestamptz,
  add column if not exists google_last_error text;

create index if not exists scheduled_items_google_sync_idx on public.scheduled_items (google_sync_status, start_at);
create index if not exists scheduled_items_google_event_idx on public.scheduled_items (google_event_id);
