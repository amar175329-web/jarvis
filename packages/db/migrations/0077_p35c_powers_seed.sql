-- P35c S22 Powers Seed (FILE ONLY — PROPOSAL; DO NOT APPLY TO DB UNTIL AMIT APPROVES).
-- Registers the 9 S11 D3-B1 Customize & API Management powers from CR-D3-B1-S22 at L0/max2
-- and normalizes existing skill.add and mcp.connect-server rows to L0/max2 (needs_confirm=true).
-- Note: All 11 powers (9 new + 2 normalized) remain BLOCKED at L0 until Amit explicitly
-- raises them to L2 in Safety Center.

begin;

do $$
declare
  v_owner uuid := (select id from auth.users order by created_at limit 1);
begin
  if v_owner is null then
    raise exception 'no owner user yet';
  end if;

  -- 9 new S11 powers (all L0 default/current, max_level=2, needs_confirm=true)
  insert into public.powers (
    owner_id, id, name, owner_squad, description,
    autonomy_default, autonomy_current, max_level, needs_confirm, reversible, tags
  )
  select v_owner, t.* from (values
    ('skill.update', 'Skill: update metadata', 'S11', 'Update skill descriptor metadata', 0, 0, 2, true, true, array['personal']),
    ('skill.remove', 'Skill: remove metadata', 'S11', 'Remove owner skill descriptor', 0, 0, 2, true, true, array['personal']),
    ('plugin.remove', 'Plugin: remove metadata', 'S11', 'Remove plugin metadata entry', 0, 0, 2, true, true, array['personal']),
    ('connector.add', 'Connector: add metadata', 'S11', 'Save MCP/REST endpoint metadata', 0, 0, 2, true, true, array['personal']),
    ('connector.update', 'Connector: update metadata', 'S11', 'Update endpoint/transport metadata', 0, 0, 2, true, true, array['personal']),
    ('connector.permissions', 'Connector: update permissions', 'S11', 'Change connector permission metadata', 0, 0, 2, true, true, array['personal']),
    ('connector.remove', 'Connector: remove metadata', 'S11', 'Remove connector metadata', 0, 0, 2, true, true, array['personal']),
    ('connector.external-action', 'Connector: external action', 'S11', 'Future provider action that contacts an external service', 0, 0, 2, true, false, array['personal','message','secret']),
    ('api-key.revoke', 'API Key: revoke reference', 'S11', 'Revoke a stored credential reference', 0, 0, 2, true, false, array['secret','personal'])
  ) as t(id, name, owner_squad, description, autonomy_default, autonomy_current, max_level, needs_confirm, reversible, tags)
  on conflict (owner_id, id) do nothing;

  -- Normalize existing skill.add and mcp.connect-server rows to L0 (retain max_level=2, needs_confirm=true).
  update public.powers
     set autonomy_default = 0,
         autonomy_current = 0,
         max_level = 2,
         needs_confirm = true
   where owner_id = v_owner
     and id in ('skill.add', 'mcp.connect-server');
end $$;

commit;
