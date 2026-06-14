-- Lofty Studios Creative Operations Suite v1.0 tables and RLS. Requires 20260613110000 enum migration first.

create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role public.app_role not null default 'staff',
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  invited_by uuid references auth.users(id) on delete set null,
  accepted_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique(email, status)
);

create table if not exists public.role_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid default auth.uid(),
  target_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  old_role public.app_role,
  new_role public.app_role,
  notes text,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'financial_account_type') then
    create type public.financial_account_type as enum ('cash','telebirr','bank','card','loan','other');
  end if;
end $$;
create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  account_type public.financial_account_type not null,
  institution text,
  masked_identifier text,
  opening_balance numeric(14,2) not null default 0,
  current_balance numeric(14,2) not null default 0,
  currency text not null default 'ETB',
  import_method text not null default 'manual' check (import_method in ('manual','csv','sms_parser')),
  sync_status text not null default 'not_connected' check (sync_status in ('not_connected','ready','imported','error','disabled')),
  last_import_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.financial_accounts(id) on delete set null,
  source text not null,
  file_name text,
  imported_count integer not null default 0,
  duplicate_count integer not null default 0,
  failed_count integer not null default 0,
  status text not null default 'draft' check (status in ('draft','parsed','imported','failed')),
  error_message text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  contact_name text,
  contact_email text,
  source text,
  stage text not null default 'new_lead' check (stage in ('new_lead','contacted','proposal_sent','negotiation','won','lost')),
  value numeric(14,2) not null default 0,
  probability integer not null default 20 check (probability between 0 and 100),
  expected_close_date date,
  next_action text,
  owner_user_id uuid references auth.users(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.deal_activities (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  activity_type text not null default 'note',
  title text not null,
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client_name text,
  deal_id uuid references public.deals(id) on delete set null,
  status text not null default 'upcoming' check (status in ('upcoming','active','on_hold','completed','cancelled')),
  planning_station text not null default 'idea' check (planning_station in ('idea','strategy','pre_production','production','post_production','review','delivered','paid')),
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  start_date date,
  end_date date,
  estimated_revenue numeric(14,2) not null default 0,
  estimated_expense numeric(14,2) not null default 0,
  strategy_brief jsonb not null default '{}'::jsonb,
  owner_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  status text not null default 'todo' check (status in ('todo','doing','blocked','done')),
  priority text not null default 'medium',
  due_date date,
  assignee_user_id uuid references auth.users(id) on delete set null,
  checklist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  due_date date,
  status text not null default 'planned' check (status in ('planned','reached','missed')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.ai_plans (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  prompt text not null,
  plan jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','review','approved','rejected','applied')),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table if not exists public.scheduled_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  item_type text not null default 'task' check (item_type in ('task','bill','insurance','follow_up','milestone','ai_plan')),
  start_at timestamptz not null,
  end_at timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled','done','missed','cancelled')),
  project_id uuid references public.projects(id) on delete set null,
  deal_id uuid references public.deals(id) on delete set null,
  ai_plan_id uuid references public.ai_plans(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

alter table public.team_invitations enable row level security;
alter table public.role_audit_log enable row level security;
alter table public.financial_accounts enable row level security;
alter table public.import_batches enable row level security;
alter table public.deals enable row level security;
alter table public.deal_activities enable row level security;
alter table public.projects enable row level security;
alter table public.project_tasks enable row level security;
alter table public.project_milestones enable row level security;
alter table public.ai_plans enable row level security;
alter table public.scheduled_items enable row level security;

drop policy if exists "owners manage invitations" on public.team_invitations;
create policy "owners manage invitations" on public.team_invitations for all to authenticated
  using (public.has_role(auth.uid(), 'owner')) with check (public.has_role(auth.uid(), 'owner'));

drop policy if exists "owners read role audit" on public.role_audit_log;
create policy "owners read role audit" on public.role_audit_log for select to authenticated
  using (public.has_role(auth.uid(), 'owner'));
drop policy if exists "owners insert role audit" on public.role_audit_log;
create policy "owners insert role audit" on public.role_audit_log for insert to authenticated
  with check (public.has_role(auth.uid(), 'owner'));

-- Finance tables: owner/admin/finance/accountant write, viewer read.
drop policy if exists "finance accounts read" on public.financial_accounts;
create policy "finance accounts read" on public.financial_accounts for select to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'accountant') or public.has_role(auth.uid(),'viewer'));
drop policy if exists "finance accounts write" on public.financial_accounts;
create policy "finance accounts write" on public.financial_accounts for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'accountant'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'accountant'));

drop policy if exists "import batches read" on public.import_batches;
create policy "import batches read" on public.import_batches for select to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'accountant') or public.has_role(auth.uid(),'viewer'));
drop policy if exists "import batches write" on public.import_batches;
create policy "import batches write" on public.import_batches for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'accountant'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'accountant'));

-- Sales pipeline: owner/admin/sales write; viewers read.
drop policy if exists "deals read" on public.deals;
create policy "deals read" on public.deals for select to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'manager') or public.has_role(auth.uid(),'viewer'));
drop policy if exists "deals write" on public.deals;
create policy "deals write" on public.deals for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'manager'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'manager'));

drop policy if exists "deal activities read" on public.deal_activities;
create policy "deal activities read" on public.deal_activities for select to authenticated using (true);
drop policy if exists "deal activities write" on public.deal_activities;
create policy "deal activities write" on public.deal_activities for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'manager'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'manager'));

-- Projects and AI planning: owner/admin/project managers write, staff can read assigned/project data later.
drop policy if exists "projects read" on public.projects;
create policy "projects read" on public.projects for select to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager') or public.has_role(auth.uid(),'staff') or public.has_role(auth.uid(),'viewer'));
drop policy if exists "projects write" on public.projects;
create policy "projects write" on public.projects for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'));

drop policy if exists "project task read" on public.project_tasks;
create policy "project task read" on public.project_tasks for select to authenticated using (true);
drop policy if exists "project task write" on public.project_tasks;
create policy "project task write" on public.project_tasks for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'));

drop policy if exists "project milestones read" on public.project_milestones;
create policy "project milestones read" on public.project_milestones for select to authenticated using (true);
drop policy if exists "project milestones write" on public.project_milestones;
create policy "project milestones write" on public.project_milestones for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'));

drop policy if exists "ai plans read" on public.ai_plans;
create policy "ai plans read" on public.ai_plans for select to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager') or public.has_role(auth.uid(),'viewer'));
drop policy if exists "ai plans write" on public.ai_plans;
create policy "ai plans write" on public.ai_plans for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'));

drop policy if exists "scheduled items read" on public.scheduled_items;
create policy "scheduled items read" on public.scheduled_items for select to authenticated using (true);
drop policy if exists "scheduled items write" on public.scheduled_items;
create policy "scheduled items write" on public.scheduled_items for all to authenticated
  using (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'))
  with check (public.has_role(auth.uid(),'owner') or public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'finance_manager') or public.has_role(auth.uid(),'sales_manager') or public.has_role(auth.uid(),'project_manager') or public.has_role(auth.uid(),'manager'));

grant select, insert, update, delete on public.team_invitations, public.role_audit_log, public.financial_accounts, public.import_batches, public.deals, public.deal_activities, public.projects, public.project_tasks, public.project_milestones, public.ai_plans, public.scheduled_items to authenticated;
grant all on public.team_invitations, public.role_audit_log, public.financial_accounts, public.import_batches, public.deals, public.deal_activities, public.projects, public.project_tasks, public.project_milestones, public.ai_plans, public.scheduled_items to service_role;
