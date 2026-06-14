CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  has_any boolean;
begin
  insert into public.profiles(id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.email);
  select exists(select 1 from public.user_roles) into has_any;
  if not has_any then
    -- First account becomes the owner.
    insert into public.user_roles(user_id, role) values (new.id, 'owner');
  end if;
  -- Subsequent sign-ups receive NO role. An owner must explicitly grant access.
  -- This prevents public self-registration from gaining read access to financial data.
  return new;
end;
$function$;