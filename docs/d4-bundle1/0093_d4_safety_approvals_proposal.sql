-- PROPOSAL ONLY — D4 Bundle 1. Do NOT apply until LEAD/S00/S12/S22 accept the CRs.
-- Proposed next migration number is 0093; this file is intentionally outside packages/db/migrations/.
-- Base: P31 + LEAD merged-9. No existing migration, contract, registry or API route is edited here.
-- All functions are SECURITY INVOKER. No service-role access or RLS bypass is introduced.

begin;

create table if not exists public.automation_approvals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  -- Opaque S12 automation identifier until S12's canonical automation table/contract is accepted.
  automation_id uuid not null,
  definition_hash text not null check (definition_hash ~ '^[0-9a-f]{64}$'),
  state text not null default 'approved'
    check (state in ('approved', 'revoked', 'consumed', 'expired')),
  one_time boolean not null default true check (one_time is true),
  approved_at timestamptz not null default now(),
  expires_at timestamptz,
  consumed_at timestamptz,
  revoked_at timestamptz,
  decision_id uuid references public.decisions(id) on delete set null,
  revoke_decision_id uuid references public.decisions(id) on delete set null,
  consume_decision_id uuid references public.decisions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or expires_at > approved_at),
  check ((state <> 'consumed') or (consumed_at is not null and revoked_at is null)),
  check ((state <> 'revoked') or (revoked_at is not null and consumed_at is null)),
  check ((state <> 'expired') or expires_at is not null),
  check ((state not in ('approved','expired')) or (consumed_at is null and revoked_at is null))
);

create index if not exists automation_approvals_owner_keyset_0093_idx
  on public.automation_approvals(owner_id, created_at desc, id desc);
create index if not exists automation_approvals_owner_hash_0093_idx
  on public.automation_approvals(owner_id, automation_id, definition_hash, state);

alter table public.automation_approvals enable row level security;
alter table public.automation_approvals force row level security;
drop policy if exists automation_approvals_owner_all_0093 on public.automation_approvals;
create policy automation_approvals_owner_all_0093
  on public.automation_approvals
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

revoke all on public.automation_approvals from public, anon;
grant select, insert, update on public.automation_approvals to authenticated;

-- Guard every approval insert/state transition, so even S12's future producer cannot
-- create or change an approval without an owner intent, live kill-OFF state and a safe audit.
create or replace function public.s22_guard_automation_approval_write()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_kill boolean;
begin
  if v_owner is null then raise exception 'owner session required'; end if;
  if new.owner_id <> v_owner then raise exception 'approval owner mismatch'; end if;

  select kill into v_kill from public.system_state
   where owner_id = v_owner and id = 1 for share;
  if not found or v_kill is distinct from false then raise exception 'kill switch on or unreadable'; end if;

  if tg_op = 'INSERT' then
    if new.state <> 'approved' or new.one_time is not true
       or new.consumed_at is not null or new.revoked_at is not null
       or new.revoke_decision_id is not null or new.consume_decision_id is not null then
      raise exception 'new approval must be one-time and pending owner approval';
    end if;
    perform 1 from public.decisions
     where id = new.decision_id and owner_id = v_owner
       and power_id = 'approvals.create' and request = 'approvals.create'
       and level = 2 and result = 'intent_recorded'
     for update;
    if not found then raise exception 'matching approvals.create intent required'; end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.owner_id is distinct from old.owner_id
     or new.automation_id is distinct from old.automation_id
     or new.definition_hash is distinct from old.definition_hash
     or new.one_time is distinct from old.one_time
     or new.approved_at is distinct from old.approved_at
     or new.expires_at is distinct from old.expires_at
     or new.decision_id is distinct from old.decision_id
     or new.created_at is distinct from old.created_at then
    raise exception 'approval identity and definition hash are immutable';
  end if;
  if old.state <> 'approved' or new.state not in ('revoked','consumed') then
    raise exception 'only an active approval can transition once';
  end if;
  if new.state = 'revoked' then
    if new.revoked_at is null or new.consumed_at is not null
       or new.revoke_decision_id is null or new.consume_decision_id is not null then
      raise exception 'invalid revoke state';
    end if;
    perform 1 from public.decisions
     where id = new.revoke_decision_id and owner_id = v_owner
       and power_id = 'approvals.revoke' and request = 'approvals.revoke'
       and level = 2 and result = 'intent_recorded'
     for update;
    if not found then raise exception 'matching approvals.revoke intent required'; end if;
  else
    if new.consumed_at is null or new.revoked_at is not null
       or new.consume_decision_id is null or new.revoke_decision_id is not null then
      raise exception 'invalid consume state';
    end if;
    perform 1 from public.decisions
     where id = new.consume_decision_id and owner_id = v_owner
       and request = 'approvals.consume' and level = 2 and result = 'intent_recorded'
     for update;
    if not found then raise exception 'matching approvals.consume intent required'; end if;
  end if;
  return new;
end;
$$;

drop trigger if exists s22_guard_automation_approval_write on public.automation_approvals;
create trigger s22_guard_automation_approval_write
before insert or update on public.automation_approvals
for each row execute function public.s22_guard_automation_approval_write();

create or replace function public.s22_audit_automation_approval_write()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_action text;
  v_decision_id uuid;
  v_status text;
  v_actor text := 'owner';
begin
  if tg_op = 'INSERT' then
    v_action := 'approvals.create';
    v_decision_id := new.decision_id;
    v_status := 'approved';
  elsif new.state is distinct from old.state then
    if new.state = 'revoked' then
      v_action := 'approvals.revoke';
      v_decision_id := new.revoke_decision_id;
      v_status := 'revoked';
    else
      v_action := 'approvals.consume';
      v_decision_id := new.consume_decision_id;
      v_status := 'consumed';
      v_actor := 'worker';
    end if;
  else
    return new;
  end if;

  update public.decisions
     set result = 'executed', why = case v_action
       when 'approvals.create' then 'Owner approved a one-time automation definition hash.'
       when 'approvals.revoke' then 'Owner revoked an exact-hash one-time automation approval.'
       else 'One-time automation approval consumed for its exact definition hash.'
     end
   where id = v_decision_id and owner_id = new.owner_id;

  insert into public.activity_log(owner_id, actor, action, target, detail, decision_id, ok)
  values (
    new.owner_id, v_actor, v_action, 'item',
    jsonb_build_object('automation_id', new.automation_id, 'definition_hash', new.definition_hash, 'status', v_status),
    v_decision_id, true
  );
  return new;
end;
$$;

drop trigger if exists s22_audit_automation_approval_write on public.automation_approvals;
create trigger s22_audit_automation_approval_write
after insert or update on public.automation_approvals
for each row execute function public.s22_audit_automation_approval_write();

-- Level update is owner-invoker and rechecks the live kill-switch row inside the same
-- transaction as the power update and activity_log insertion. It can update autonomy_current only.
create or replace function public.s22_set_power_level_with_audit(
  p_power_id text,
  p_level smallint,
  p_decision_id uuid
) returns setof public.powers
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_kill boolean;
  v_power public.powers;
  v_old_level smallint;
  v_class_c boolean;
  v_class_a boolean;
  v_effective_cap smallint;
begin
  if v_owner is null then raise exception 'owner session required'; end if;
  if p_power_id is null or p_level is null or p_level not between 0 and 4 then raise exception 'invalid power level'; end if;

  select kill into v_kill
    from public.system_state
   where owner_id = v_owner and id = 1
   for share;
  if not found or v_kill is distinct from false then raise exception 'kill switch on or unreadable'; end if;

  select * into v_power
    from public.powers
   where owner_id = v_owner and id = p_power_id
   for update;
  if not found then raise exception 'power not found'; end if;

  v_class_c := not v_power.reversible
    or coalesce(v_power.tags, '{}'::text[]) && array['personal','money','health','secret','message']::text[]
    or p_power_id ~ '(^|[.-])(delete|export|send|call|install|pair|share|payment|checkout|backup|reveal|forget|sign)([.-]|$)';
  v_class_a := not v_class_c
    and p_power_id ~ '(^|[.-])(read|view|list|lookup|display|compare|diagnose|status|history|inspect)([.-]|$)';
  v_effective_cap := least(v_power.max_level,
    case when v_class_c then 2 when v_class_a then 4 else 3 end);
  if (not v_power.reversible or coalesce(v_power.tags, '{}'::text[]) && array['personal','money','health','secret','message']::text[])
      and p_level > 2 then
    raise exception 'personal or irreversible power is capped at L2';
  end if;
  if p_level > v_effective_cap then raise exception 'requested level exceeds effective cap'; end if;

  perform 1 from public.decisions
   where id = p_decision_id and owner_id = v_owner
     and power_id = 'safety-center.power-level.update'
     and request = 'safety-center.power-level.update'
     and result = 'intent_recorded'
   for update;
  if not found then raise exception 'matching safety intent audit required'; end if;

  v_old_level := v_power.autonomy_current;
  update public.powers
     set autonomy_current = p_level
   where owner_id = v_owner and id = p_power_id
   returning * into v_power;

  update public.decisions
     set result = 'executed', why = 'Owner-approved safety power level changed.'
   where id = p_decision_id and owner_id = v_owner;

  insert into public.activity_log(owner_id, actor, action, target, detail, decision_id, ok)
  values (
    v_owner, 'owner', 'safety-center.power-level.set', 'power',
    jsonb_build_object('power_id', p_power_id, 'from_level', v_old_level, 'to_level', p_level, 'status', 'updated'),
    p_decision_id, true
  );
  return next v_power;
end;
$$;

-- Revoke is hash-bound, one-time-only, owner-only and atomic with its audit row.
create or replace function public.s22_revoke_automation_approval(
  p_approval_id uuid,
  p_definition_hash text,
  p_decision_id uuid
) returns setof public.automation_approvals
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_kill boolean;
  v_approval public.automation_approvals;
begin
  if v_owner is null then raise exception 'owner session required'; end if;
  if p_definition_hash is null or p_definition_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid definition hash'; end if;

  select kill into v_kill from public.system_state
   where owner_id = v_owner and id = 1 for share;
  if not found or v_kill is distinct from false then raise exception 'kill switch on or unreadable'; end if;

  select * into v_approval from public.automation_approvals
   where owner_id = v_owner and id = p_approval_id for update;
  if not found or v_approval.one_time is not true or v_approval.state <> 'approved'
     or v_approval.definition_hash <> p_definition_hash
     or (v_approval.expires_at is not null and v_approval.expires_at <= now()) then
    raise exception 'approval missing, changed, expired, used or not revocable';
  end if;

  perform 1 from public.decisions
   where id = p_decision_id and owner_id = v_owner
     and power_id = 'approvals.revoke'
     and request = 'approvals.revoke'
     and level = 2
     and result = 'intent_recorded'
   for update;
  if not found then raise exception 'matching approval revoke intent required'; end if;

  update public.automation_approvals
     set state = 'revoked', revoked_at = now(), revoke_decision_id = p_decision_id, updated_at = now()
   where owner_id = v_owner and id = p_approval_id
   returning * into v_approval;

  return next v_approval;
end;
$$;

-- S12 calls this only after its own automation execution power gate, with the canonical
-- current definition hash and a metadata-only decision intent. It consumes atomically once.
create or replace function public.s22_consume_automation_approval(
  p_approval_id uuid,
  p_automation_id uuid,
  p_definition_hash text,
  p_decision_id uuid
) returns setof public.automation_approvals
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_kill boolean;
  v_approval public.automation_approvals;
begin
  if v_owner is null then raise exception 'owner session required'; end if;
  if p_definition_hash is null or p_definition_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid definition hash'; end if;

  select kill into v_kill from public.system_state
   where owner_id = v_owner and id = 1 for share;
  if not found or v_kill is distinct from false then raise exception 'kill switch on or unreadable'; end if;

  select * into v_approval from public.automation_approvals
   where owner_id = v_owner and id = p_approval_id
     and automation_id = p_automation_id and definition_hash = p_definition_hash
   for update;
  if not found or v_approval.one_time is not true or v_approval.state <> 'approved'
     or (v_approval.expires_at is not null and v_approval.expires_at <= now()) then
    raise exception 'no matching active one-time approval';
  end if;

  perform 1 from public.decisions
   where id = p_decision_id and owner_id = v_owner
     and request = 'approvals.consume' and level = 2 and result = 'intent_recorded'
   for update;
  if not found then raise exception 'matching approval consume intent required'; end if;

  update public.automation_approvals
     set state = 'consumed', consumed_at = now(), consume_decision_id = p_decision_id, updated_at = now()
   where owner_id = v_owner and id = p_approval_id
   returning * into v_approval;

  return next v_approval;
end;
$$;

revoke all on function public.s22_guard_automation_approval_write() from public, anon;
revoke all on function public.s22_audit_automation_approval_write() from public, anon;
revoke all on function public.s22_set_power_level_with_audit(text, smallint, uuid) from public, anon;
revoke all on function public.s22_revoke_automation_approval(uuid, text, uuid) from public, anon;
revoke all on function public.s22_consume_automation_approval(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.s22_guard_automation_approval_write() to authenticated;
grant execute on function public.s22_audit_automation_approval_write() to authenticated;
grant execute on function public.s22_set_power_level_with_audit(text, smallint, uuid) to authenticated;
grant execute on function public.s22_revoke_automation_approval(uuid, text, uuid) to authenticated;
grant execute on function public.s22_consume_automation_approval(uuid, uuid, text, uuid) to authenticated;

-- The pre-existing tables retain their existing RLS ENABLE + FORCE policies.
-- This proposal intentionally adds no policy to powers, decisions, activity_log or system_state.

commit;
