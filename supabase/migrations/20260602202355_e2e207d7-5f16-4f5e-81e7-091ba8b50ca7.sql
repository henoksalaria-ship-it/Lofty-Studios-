
-- Roles enum + table
create type public.app_role as enum ('owner','manager','accountant','staff');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique(user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.user_roles where user_id = _user_id and role = _role);
$$;

-- Chart of accounts
create type public.account_type as enum ('asset','liability','equity','revenue','expense');
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  type public.account_type not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Categories
create type public.category_kind as enum ('income','expense');
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind public.category_kind not null,
  color text default '#3b82f6',
  created_at timestamptz not null default now()
);

-- Vendors
create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  email text,
  phone text,
  payment_terms text default 'net30',
  notes text,
  created_at timestamptz not null default now()
);

-- Transactions
create type public.txn_type as enum ('income','expense','transfer');
create type public.payment_method as enum ('cash','card','ach','check','wire','other');
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  occurred_on date not null default current_date,
  type public.txn_type not null,
  amount numeric(12,2) not null,
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  vendor_id uuid references public.vendors(id) on delete set null,
  payment_method public.payment_method not null default 'card',
  reference text,
  description text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index on public.transactions (occurred_on desc);
create index on public.transactions (type);

-- Employees
create type public.employment_type as enum ('hourly','salary');
create type public.employee_status as enum ('active','inactive','terminated');
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  job_title text,
  email text,
  phone text,
  employment_type public.employment_type not null default 'hourly',
  hourly_rate numeric(10,2) default 0,
  annual_salary numeric(12,2) default 0,
  hire_date date,
  status public.employee_status not null default 'active',
  notes text,
  created_at timestamptz not null default now()
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  shift_date date not null default current_date,
  clock_in timestamptz,
  clock_out timestamptz,
  hours numeric(6,2) not null default 0,
  hourly_rate_snapshot numeric(10,2),
  notes text,
  created_at timestamptz not null default now()
);
create index on public.shifts (shift_date desc);

-- Payroll
create type public.payroll_status as enum ('draft','approved','paid');
create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  pay_date date,
  status public.payroll_status not null default 'draft',
  total_gross numeric(12,2) not null default 0,
  total_taxes numeric(12,2) not null default 0,
  total_net numeric(12,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  payroll_run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  hours numeric(8,2) default 0,
  gross_pay numeric(12,2) not null default 0,
  taxes numeric(12,2) not null default 0,
  deductions numeric(12,2) not null default 0,
  net_pay numeric(12,2) not null default 0
);

-- Inventory
create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text,
  unit text not null default 'each',
  cost_per_unit numeric(10,4) not null default 0,
  current_stock numeric(12,3) not null default 0,
  reorder_point numeric(12,3) default 0,
  category text,
  created_at timestamptz not null default now()
);

create type public.inv_movement_type as enum ('purchase','usage','waste','adjustment','transfer');
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  movement_type public.inv_movement_type not null,
  quantity numeric(12,3) not null,
  unit_cost numeric(10,4),
  occurred_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

-- Daily sales (manual roll-up)
create table public.daily_sales (
  id uuid primary key default gen_random_uuid(),
  sales_date date not null unique,
  gross_sales numeric(12,2) not null default 0,
  discounts numeric(12,2) not null default 0,
  refunds numeric(12,2) not null default 0,
  net_sales numeric(12,2) generated always as (gross_sales - discounts - refunds) stored,
  tax_collected numeric(12,2) not null default 0,
  tips numeric(12,2) not null default 0,
  cash_sales numeric(12,2) not null default 0,
  card_sales numeric(12,2) not null default 0,
  transaction_count int not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

-- AP bills
create type public.bill_status as enum ('open','partial','paid','overdue','void');
create table public.ap_bills (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors(id) on delete set null,
  bill_number text,
  bill_date date not null default current_date,
  due_date date not null,
  amount numeric(12,2) not null,
  amount_paid numeric(12,2) not null default 0,
  status public.bill_status not null default 'open',
  notes text,
  created_at timestamptz not null default now()
);

-- New-user trigger: create profile + role
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  has_any boolean;
begin
  insert into public.profiles(id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.email);
  select exists(select 1 from public.user_roles) into has_any;
  if not has_any then
    insert into public.user_roles(user_id, role) values (new.id, 'owner');
  else
    insert into public.user_roles(user_id, role) values (new.id, 'staff');
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- GRANTS
grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.vendors to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.employees to authenticated;
grant select, insert, update, delete on public.shifts to authenticated;
grant select, insert, update, delete on public.payroll_runs to authenticated;
grant select, insert, update, delete on public.payroll_items to authenticated;
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select, insert, update, delete on public.inventory_movements to authenticated;
grant select, insert, update, delete on public.daily_sales to authenticated;
grant select, insert, update, delete on public.ap_bills to authenticated;

grant all on public.profiles, public.user_roles, public.accounts, public.categories,
  public.vendors, public.transactions, public.employees, public.shifts,
  public.payroll_runs, public.payroll_items, public.inventory_items,
  public.inventory_movements, public.daily_sales, public.ap_bills
  to service_role;

-- RLS
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.vendors enable row level security;
alter table public.transactions enable row level security;
alter table public.employees enable row level security;
alter table public.shifts enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_items enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.daily_sales enable row level security;
alter table public.ap_bills enable row level security;

create policy "read all profiles" on public.profiles for select to authenticated using (true);
create policy "update own profile" on public.profiles for update to authenticated using (auth.uid() = id);

create policy "read own roles" on public.user_roles for select to authenticated using (auth.uid() = user_id);

create policy "auth all accounts" on public.accounts for all to authenticated using (true) with check (true);
create policy "auth all categories" on public.categories for all to authenticated using (true) with check (true);
create policy "auth all vendors" on public.vendors for all to authenticated using (true) with check (true);
create policy "auth all transactions" on public.transactions for all to authenticated using (true) with check (true);
create policy "auth all employees" on public.employees for all to authenticated using (true) with check (true);
create policy "auth all shifts" on public.shifts for all to authenticated using (true) with check (true);
create policy "auth all payroll_runs" on public.payroll_runs for all to authenticated using (true) with check (true);
create policy "auth all payroll_items" on public.payroll_items for all to authenticated using (true) with check (true);
create policy "auth all inventory_items" on public.inventory_items for all to authenticated using (true) with check (true);
create policy "auth all inventory_movements" on public.inventory_movements for all to authenticated using (true) with check (true);
create policy "auth all daily_sales" on public.daily_sales for all to authenticated using (true) with check (true);
create policy "auth all ap_bills" on public.ap_bills for all to authenticated using (true) with check (true);

-- Seed categories
insert into public.categories (name, kind) values
  ('Food Sales','income'),('Beverage Sales','income'),('Catering','income'),('Delivery','income'),('Other Income','income'),
  ('Food & Beverage COGS','expense'),('Payroll','expense'),('Payroll Taxes','expense'),('Rent','expense'),
  ('Utilities','expense'),('Marketing','expense'),('Repairs & Maintenance','expense'),('Supplies','expense'),
  ('Insurance','expense'),('Software & Subscriptions','expense'),('Bank & Payment Fees','expense'),
  ('Delivery Platform Fees','expense'),('Taxes','expense'),('Other Expense','expense');

-- Seed chart of accounts
insert into public.accounts (code, name, type) values
  ('1000','Cash on Hand','asset'),('1010','Bank - Operating','asset'),('1020','Bank - Payroll','asset'),
  ('1200','Accounts Receivable','asset'),('1500','Inventory','asset'),
  ('2000','Accounts Payable','liability'),('2100','Sales Tax Payable','liability'),('2200','Payroll Liabilities','liability'),
  ('3000','Owner Equity','equity'),('3100','Retained Earnings','equity'),
  ('4000','Food Revenue','revenue'),('4100','Beverage Revenue','revenue'),('4200','Catering Revenue','revenue'),
  ('5000','Cost of Goods Sold','expense'),('6000','Payroll','expense'),('6010','Payroll Taxes','expense'),
  ('6100','Rent','expense'),('6200','Utilities','expense'),('6300','Marketing','expense'),
  ('6400','Supplies','expense'),('6500','Insurance','expense'),('6600','Software','expense'),
  ('6700','Bank & Payment Fees','expense'),('6900','Other Expense','expense');
