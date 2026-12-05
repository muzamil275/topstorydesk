-- Keep the privilege-elevated implementation in the non-exposed private schema.
-- The public RPC remains SECURITY INVOKER and is only a thin authenticated wrapper.
create or replace function private.cancel_own_subscription()
returns table(status text, access_ends_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  return query
  update public.subscriptions as s
     set status = 'cancelled',
         updated_at = now()
   where s.user_id = v_user_id
     and s.plan = 'premium'
     and s.status in ('active', 'provisional')
     and s.access_ends_at > now()
  returning s.status, s.access_ends_at;
end;
$function$;

revoke all on function private.cancel_own_subscription() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.cancel_own_subscription() to authenticated;

create or replace function public.cancel_own_subscription()
returns table(status text, access_ends_at timestamptz)
language sql
security invoker
set search_path = pg_catalog, public, private
as $function$
  select * from private.cancel_own_subscription();
$function$;

revoke all on function public.cancel_own_subscription() from public, anon;
grant execute on function public.cancel_own_subscription() to authenticated;
