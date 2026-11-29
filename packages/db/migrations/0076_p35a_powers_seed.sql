-- P35a S22 Powers Seed (FILE ONLY — PROPOSAL; DO NOT APPLY TO DB UNTIL AMIT APPROVES).
-- Registers the 5 D4 Safety Center + Approvals powers from CR-D4-B1-S22 using the v2 3-class taxonomy:
--   A) own-data reads (2): L4/max4, needs_confirm=false, reversible=true, tags empty
--   C) personal/policy mutations (3): L2/max2, needs_confirm=true, tags=['personal']
-- Does NOT include system.power-off.

begin;

do $$
declare
  v_owner uuid := (select id from auth.users order by created_at limit 1);
begin
  if v_owner is null then
    raise exception 'no owner user yet';
  end if;

  -- A) own-data reads: L4 silent
  insert into public.powers (
    owner_id, id, name, owner_squad, description,
    autonomy_default, autonomy_current, max_level, needs_confirm, reversible, tags
  )
  select v_owner, t.* from (values
    ('safety-center.read', 'Safety Center: read status, powers, and safe audit', 'S22', 'Read owner kill status, power registry projections, and sanitized audit timeline', 4, 4, 4, false, true, '{}'::text[]),
    ('approvals.read', 'Approvals: read one-time automation approvals', 'S22', 'Read owner one-time automation approval rows and exact definition hashes', 4, 4, 4, false, true, '{}'::text[])
  ) as t(id, name, owner_squad, description, autonomy_default, autonomy_current, max_level, needs_confirm, reversible, tags)
  on conflict (owner_id, id) do nothing;

  -- C) policy / approval mutations: L2 ask every time
  insert into public.powers (
    owner_id, id, name, owner_squad, description,
    autonomy_default, autonomy_current, max_level, needs_confirm, reversible, tags
  )
  select v_owner, t.* from (values
    ('approvals.create', 'Approvals: create one-time automation approval', 'S22', 'Create a one-time hash-bound automation approval after explicit confirmation', 2, 2, 2, true, true, array['personal']),
    ('safety-center.power-level.update', 'Safety Center: update power autonomy level', 'S22', 'Change autonomy_current of an owner power within class and DB caps after confirmation', 2, 2, 2, true, false, array['personal']),
    ('approvals.revoke', 'Approvals: revoke one-time automation approval', 'S22', 'Revoke an active hash-bound one-time automation approval after confirmation', 2, 2, 2, true, false, array['personal'])
  ) as t(id, name, owner_squad, description, autonomy_default, autonomy_current, max_level, needs_confirm, reversible, tags)
  on conflict (owner_id, id) do nothing;
end $$;

commit;
