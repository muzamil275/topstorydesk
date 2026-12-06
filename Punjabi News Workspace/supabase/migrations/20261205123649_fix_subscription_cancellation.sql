-- Allow a subscriber to cancel their own currently active Premium plan.
-- The function performs an atomic owner-scoped transition and does not allow
-- the caller to choose another user or subscription identifier.
create or replace function public.cancel_own_subscription()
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

revoke all on function public.cancel_own_subscription() from public;
revoke all on function public.cancel_own_subscription() from anon;
grant execute on function public.cancel_own_subscription() to authenticated;
