
-- 1. Transactions: add tax tracking columns
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS tax_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_rate numeric;

-- 2. Settings table (key/value singleton-style)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth read app_settings" ON public.app_settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write app_settings" ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'owner'::app_role));
CREATE POLICY "owners update app_settings" ON public.app_settings
  FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'owner'::app_role)) WITH CHECK (has_role(auth.uid(), 'owner'::app_role));
CREATE POLICY "owners delete app_settings" ON public.app_settings
  FOR DELETE TO authenticated USING (has_role(auth.uid(), 'owner'::app_role));

-- Seed default tax settings row (rate=0, auto-calc off)
INSERT INTO public.app_settings (key, value)
VALUES ('tax', '{"rate": 0, "auto_calc": false, "label": "Sales Tax"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 3. Employees: add pay schedule, monthly forecast salary, employee tax rate
DO $$ BEGIN
  CREATE TYPE pay_schedule AS ENUM ('weekly', 'biweekly', 'semimonthly', 'monthly');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS pay_schedule pay_schedule NOT NULL DEFAULT 'biweekly',
  ADD COLUMN IF NOT EXISTS monthly_salary numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_rate numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS avg_weekly_hours numeric NOT NULL DEFAULT 40;

-- 4. Pay components (recurring pay items per employee)
DO $$ BEGIN
  CREATE TYPE pay_component_kind AS ENUM ('bonus', 'allowance', 'deduction', 'benefit', 'reimbursement');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE pay_component_frequency AS ENUM ('per_run', 'weekly', 'monthly', 'annual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.pay_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind pay_component_kind NOT NULL,
  label text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  frequency pay_component_frequency NOT NULL DEFAULT 'per_run',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pay_components TO authenticated;
GRANT ALL ON public.pay_components TO service_role;

ALTER TABLE public.pay_components ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owners manage pay_components" ON public.pay_components
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'owner'::app_role))
  WITH CHECK (has_role(auth.uid(), 'owner'::app_role));

CREATE INDEX IF NOT EXISTS idx_pay_components_employee ON public.pay_components(employee_id);
