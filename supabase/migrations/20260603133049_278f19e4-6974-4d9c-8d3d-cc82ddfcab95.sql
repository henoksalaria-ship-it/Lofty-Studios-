
-- Enums
DO $$ BEGIN
  CREATE TYPE bill_type AS ENUM ('vendor','utility_electric','utility_water','utility_gas','utility_internet','utility_waste','rent','insurance','other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE bill_recurrence AS ENUM ('none','monthly','quarterly','yearly');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE item_class AS ENUM ('perishable','capital');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE service_charge_distribution AS ENUM ('equal','by_hours','by_role_weight');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Payroll
ALTER TABLE public.payroll_runs ADD COLUMN IF NOT EXISTS service_charge_pool numeric NOT NULL DEFAULT 0;
ALTER TABLE public.payroll_items ADD COLUMN IF NOT EXISTS service_charge numeric NOT NULL DEFAULT 0;

-- AP Bills
ALTER TABLE public.ap_bills ADD COLUMN IF NOT EXISTS bill_type bill_type NOT NULL DEFAULT 'vendor';
ALTER TABLE public.ap_bills ADD COLUMN IF NOT EXISTS is_recurring boolean NOT NULL DEFAULT false;
ALTER TABLE public.ap_bills ADD COLUMN IF NOT EXISTS recurrence bill_recurrence NOT NULL DEFAULT 'none';
ALTER TABLE public.ap_bills ADD COLUMN IF NOT EXISTS recurrence_day integer;

-- Inventory items
ALTER TABLE public.inventory_items ADD COLUMN IF NOT EXISTS item_class item_class NOT NULL DEFAULT 'perishable';
ALTER TABLE public.inventory_items ADD COLUMN IF NOT EXISTS track_weekly boolean NOT NULL DEFAULT true;
ALTER TABLE public.inventory_items ADD COLUMN IF NOT EXISTS weekly_par numeric NOT NULL DEFAULT 0;

-- Utility meters
CREATE TABLE IF NOT EXISTS public.utility_meters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  bill_type bill_type NOT NULL,
  provider text,
  meter_number text,
  unit text NOT NULL DEFAULT 'kWh',
  rate_per_unit numeric NOT NULL DEFAULT 0,
  fixed_fee numeric NOT NULL DEFAULT 0,
  tax_rate numeric NOT NULL DEFAULT 0,
  vendor_id uuid,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.utility_meters TO authenticated;
GRANT ALL ON public.utility_meters TO service_role;
ALTER TABLE public.utility_meters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read utility_meters" ON public.utility_meters FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write utility_meters" ON public.utility_meters FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'owner'));
CREATE POLICY "owners update utility_meters" ON public.utility_meters FOR UPDATE TO authenticated USING (has_role(auth.uid(),'owner')) WITH CHECK (has_role(auth.uid(),'owner'));
CREATE POLICY "owners delete utility_meters" ON public.utility_meters FOR DELETE TO authenticated USING (has_role(auth.uid(),'owner'));

-- Utility readings
CREATE TABLE IF NOT EXISTS public.utility_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meter_id uuid NOT NULL,
  reading_date date NOT NULL DEFAULT CURRENT_DATE,
  reading_value numeric NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS utility_readings_meter_date_idx ON public.utility_readings(meter_id, reading_date DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.utility_readings TO authenticated;
GRANT ALL ON public.utility_readings TO service_role;
ALTER TABLE public.utility_readings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read utility_readings" ON public.utility_readings FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write utility_readings" ON public.utility_readings FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(),'owner'));
CREATE POLICY "owners update utility_readings" ON public.utility_readings FOR UPDATE TO authenticated USING (has_role(auth.uid(),'owner')) WITH CHECK (has_role(auth.uid(),'owner'));
CREATE POLICY "owners delete utility_readings" ON public.utility_readings FOR DELETE TO authenticated USING (has_role(auth.uid(),'owner'));

-- Seed alert + payroll settings (idempotent)
INSERT INTO public.app_settings(key, value) VALUES
  ('alerts.bill_due_days', '7'::jsonb),
  ('alerts.tax_filing_month', '4'::jsonb),
  ('alerts.tax_lead_days', '30'::jsonb),
  ('alerts.low_stock_multiplier', '1'::jsonb),
  ('alerts.weeks_of_cover_min', '1'::jsonb),
  ('payroll.service_charge_distribution', '"by_hours"'::jsonb),
  ('payroll.service_charge_taxable', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;
