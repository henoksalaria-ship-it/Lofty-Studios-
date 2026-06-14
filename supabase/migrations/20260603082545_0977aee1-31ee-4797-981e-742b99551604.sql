
-- Drop overly permissive policies and replace with role-gated ones
-- Sensitive HR/payroll tables: owner-only full access

DROP POLICY IF EXISTS "auth all employees" ON public.employees;
CREATE POLICY "owners manage employees" ON public.employees
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all payroll_runs" ON public.payroll_runs;
CREATE POLICY "owners manage payroll_runs" ON public.payroll_runs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all payroll_items" ON public.payroll_items;
CREATE POLICY "owners manage payroll_items" ON public.payroll_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all shifts" ON public.shifts;
CREATE POLICY "owners manage shifts" ON public.shifts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

-- Financial tables: staff read, owners write
DROP POLICY IF EXISTS "auth all daily_sales" ON public.daily_sales;
CREATE POLICY "auth read daily_sales" ON public.daily_sales
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write daily_sales" ON public.daily_sales
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update daily_sales" ON public.daily_sales
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete daily_sales" ON public.daily_sales
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all transactions" ON public.transactions;
CREATE POLICY "auth read transactions" ON public.transactions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write transactions" ON public.transactions
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update transactions" ON public.transactions
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete transactions" ON public.transactions
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all ap_bills" ON public.ap_bills;
CREATE POLICY "auth read ap_bills" ON public.ap_bills
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write ap_bills" ON public.ap_bills
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update ap_bills" ON public.ap_bills
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete ap_bills" ON public.ap_bills
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all vendors" ON public.vendors;
CREATE POLICY "auth read vendors" ON public.vendors
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write vendors" ON public.vendors
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update vendors" ON public.vendors
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete vendors" ON public.vendors
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all accounts" ON public.accounts;
CREATE POLICY "auth read accounts" ON public.accounts
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write accounts" ON public.accounts
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update accounts" ON public.accounts
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete accounts" ON public.accounts
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all inventory_items" ON public.inventory_items;
CREATE POLICY "auth read inventory_items" ON public.inventory_items
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write inventory_items" ON public.inventory_items
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update inventory_items" ON public.inventory_items
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete inventory_items" ON public.inventory_items
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all inventory_movements" ON public.inventory_movements;
CREATE POLICY "auth read inventory_movements" ON public.inventory_movements
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write inventory_movements" ON public.inventory_movements
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update inventory_movements" ON public.inventory_movements
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete inventory_movements" ON public.inventory_movements
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "auth all categories" ON public.categories;
CREATE POLICY "auth read categories" ON public.categories
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "owners write categories" ON public.categories
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners update categories" ON public.categories
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owners delete categories" ON public.categories
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'owner'));

-- Profiles: only own profile or owners
DROP POLICY IF EXISTS "read all profiles" ON public.profiles;
CREATE POLICY "read own or owner profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.has_role(auth.uid(), 'owner'));

-- Lock down SECURITY DEFINER functions from anon/public
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
