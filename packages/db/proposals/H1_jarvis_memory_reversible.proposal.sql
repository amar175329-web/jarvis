-- H1 JARVIS Harness + Memory proposal only. NOT APPLIED.
-- Preconditions: public.memories, public.chat_threads and S09 migrations 0030/0032/0033 exist.
-- Auth: anon key + authenticated owner JWT only. No service_role and no secrets in this file.

begin;

alter table public.memories
  add column if not exists origin text not null default 'ui',
  add column if not exists thread_id uuid references public.chat_threads(id) on delete set null;

alter table public.memories drop constraint if exists memories_origin_h1_chk;
alter table public.memories add constraint memories_origin_h1_chk
  check (origin in ('chat','voice','ui','import','job','web','screen','message','tool','file')) not valid;

alter table public.memories drop constraint if exists memories_status_chk;
alter table public.memories add constraint memories_status_chk
  check (status in ('active','superseded','forgotten')) not valid;

alter table public.memories drop constraint if exists memories_ref_chk;
alter table public.memories add constraint memories_ref_chk
  check ((ref_type is null) = (ref_id is null)
    and (ref_type is null or ref_type in ('note','file','project','thread'))) not valid;

create index if not exists memories_thread_episode_h1_idx
  on public.memories (owner_id, thread_id, created_at desc)
  where kind = 'episode' and origin = 'chat' and status = 'active';

-- Metadata only: these rows never contain titles, bodies, tags, queries, purposes or T2 text.
create table if not exists public.memory_lifecycle_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  memory_id uuid not null references public.memories(id) on delete cascade,
  action text not null check (action in ('forget','pin','private','supersede')),
  before_status text not null check (before_status in ('active','superseded','forgotten')),
  before_pinned boolean not null,
  before_tier text not null check (before_tier in ('normal','sensitive')),
  before_private boolean not null,
  before_superseded_by uuid,
  before_valid_to timestamptz,
  created_at timestamptz not null default now(),
  undo_until timestamptz not null default (now() + interval '30 days'),
  undone_at timestamptz
);

alter table public.memory_lifecycle_events enable row level security;
alter table public.memory_lifecycle_events force row level security;
drop policy if exists memory_lifecycle_owner_all on public.memory_lifecycle_events;
create policy memory_lifecycle_owner_all on public.memory_lifecycle_events
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke all on public.memory_lifecycle_events from public, anon, authenticated;

create or replace function public.memory_lifecycle_capture_h1()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_action text;
begin
  if auth.uid() is null or auth.uid() <> old.owner_id then
    raise exception 'owner mismatch' using errcode = '42501';
  end if;
  if current_setting('jarvis.memory_lifecycle_undo', true) = 'on' then return new; end if;
  v_action := case
    when old.status is distinct from new.status and new.status = 'forgotten' then 'forget'
    when old.status is distinct from new.status and new.status = 'superseded' then 'supersede'
    when old.pinned is distinct from new.pinned then 'pin'
    when old.tier is distinct from new.tier or old.private is distinct from new.private then 'private'
    else null end;
  if v_action is not null then
    insert into public.memory_lifecycle_events (
      owner_id, memory_id, action, before_status, before_pinned, before_tier,
      before_private, before_superseded_by, before_valid_to, created_at, undo_until
    ) values (
      old.owner_id, old.id, v_action, old.status, old.pinned, old.tier,
      old.private, old.superseded_by, old.valid_to, clock_timestamp(), clock_timestamp() + interval '30 days'
    );
  end if;
  return new;
end $$;

drop trigger if exists memories_h1_lifecycle_capture on public.memories;
create trigger memories_h1_lifecycle_capture
  after update on public.memories
  for each row execute function public.memory_lifecycle_capture_h1();
revoke all on function public.memory_lifecycle_capture_h1() from public, anon, authenticated;

-- Chat-only insert wrapper. Reuse the existing memory_create RPC so its established
-- table constraints and insertion path remain the single source of truth, then attach
-- H1 provenance/thread metadata in the same transaction.
create or replace function public.memory_chat_create(
  p_owner uuid, p_row jsonb, p_supersedes uuid default null,
  p_origin text default 'chat', p_thread_id uuid default null
) returns jsonb
language plpgsql security invoker set search_path = public, extensions as $$
declare v_created jsonb; v_id uuid; r public.memories; v_ref_type text; v_ref_id uuid;
begin
  if auth.uid() is null or auth.uid() <> p_owner then raise exception 'owner mismatch' using errcode = '42501'; end if;
  if p_origin <> 'chat' then raise exception 'chat origin required' using errcode = '22023'; end if;
  if p_thread_id is not null and not exists (
    select 1 from public.chat_threads t where t.id = p_thread_id and t.owner_id = p_owner
  ) then raise exception 'thread not found' using errcode = 'PT404'; end if;
  if p_row->>'kind' = 'episode' and p_thread_id is not null
     and coalesce(p_row->'tags', '[]'::jsonb) ? 'thread_summary' then
    v_ref_type := 'thread'; v_ref_id := p_thread_id;
  else
    v_ref_type := p_row->>'ref_type'; v_ref_id := nullif(p_row->>'ref_id','')::uuid;
  end if;
  v_created := public.memory_create(p_owner, p_row, p_supersedes);
  v_id := (v_created->>'id')::uuid;
  update public.memories set origin='chat', thread_id=p_thread_id,
    ref_type=v_ref_type, ref_id=v_ref_id
    where id=v_id and owner_id=p_owner;
  if not found then raise exception 'created memory not found' using errcode = 'PT404'; end if;
  select * into r from public.memories where id=v_id and owner_id=p_owner;
  return public.memory_json(r);
end $$;

-- Metadata-only reversible Forget/Pin/Private/Undo RPC.
create or replace function public.memory_lifecycle_action_h1(
  p_owner uuid, p_memory_id uuid, p_action text, p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare m public.memories; e public.memory_lifecycle_events; v_event uuid;
begin
  if auth.uid() is null or auth.uid() <> p_owner then raise exception 'owner mismatch' using errcode = '42501'; end if;
  if p_action = 'undo' then
    v_event := nullif(p_payload->>'event_id','')::uuid;
    select * into e from public.memory_lifecycle_events
      where id=v_event and owner_id=p_owner and undone_at is null and undo_until > now() for update;
    if not found then raise exception 'undo unavailable' using errcode = 'PT404'; end if;
    select * into m from public.memories where id=e.memory_id and owner_id=p_owner for update;
    if not found then raise exception 'memory not found' using errcode = 'PT404'; end if;
    perform set_config('jarvis.memory_lifecycle_undo','on',true);
    update public.memories set status=e.before_status, pinned=e.before_pinned,
      tier=e.before_tier, private=e.before_private, superseded_by=e.before_superseded_by,
      valid_to=e.before_valid_to,
      embedding=case when e.before_tier='sensitive' then null else embedding end,
      embedding_model=case when e.before_tier='sensitive' then null else embedding_model end,
      embedded_at=case when e.before_tier='sensitive' then null else embedded_at end
      where id=e.memory_id and owner_id=p_owner;
    if e.action='supersede' and m.superseded_by is not null then
      update public.memories set status='superseded', superseded_by=null, valid_to=now()
        where id=m.superseded_by and owner_id=p_owner and status='active';
    end if;
    update public.memory_lifecycle_events set undone_at=now() where id=e.id and owner_id=p_owner;
    return jsonb_build_object('ok',true,'memory_id',e.memory_id,'restored',true);
  end if;

  select * into m from public.memories where id=p_memory_id and owner_id=p_owner and status='active' for update;
  if not found then raise exception 'memory not found' using errcode = 'PT404'; end if;
  if p_action='forget' then
    update public.memories set status='forgotten', pinned=false where id=p_memory_id and owner_id=p_owner;
  elsif p_action='pin' then
    if m.private or m.tier='sensitive' then raise exception 'private rows cannot be pinned' using errcode = '42501'; end if;
    if m.pinned is not distinct from coalesce((p_payload->>'pinned')::boolean,false) then
      return jsonb_build_object('ok',true,'eventId',null,'memoryId',p_memory_id,'action','pin','undoUntil',null);
    end if;
    update public.memories set pinned=coalesce((p_payload->>'pinned')::boolean,false) where id=p_memory_id and owner_id=p_owner;
  elsif p_action='private' then
    if m.private or m.tier='sensitive' then
      return jsonb_build_object('ok',true,'eventId',null,'memoryId',p_memory_id,'action','private','undoUntil',null);
    end if;
    update public.memories set private=true, tier='sensitive', pinned=false,
      embedding=null, embedding_model=null, embedded_at=null
      where id=p_memory_id and owner_id=p_owner;
  else
    raise exception 'unsupported lifecycle action' using errcode = '22023';
  end if;
  select id into v_event from public.memory_lifecycle_events
    where owner_id=p_owner and memory_id=p_memory_id and action=p_action
      and undone_at is null order by created_at desc limit 1;
  return jsonb_build_object('ok',true,'eventId',v_event,'memoryId',p_memory_id,'action',p_action,
    'undoUntil',(select undo_until from public.memory_lifecycle_events where id=v_event));
end $$;



-- T2 feed metadata contains no memory text. This lets the Memory page render a locked
-- row without fetching title/body/why until Amit types a matching purpose.
create or replace function public.memory_chat_feed_meta_h1(p_owner uuid, p_limit integer default 50)
returns table(id uuid, kind text, source text, confidence real, tier text, private boolean,
  pinned boolean, created_at timestamptz, thread_id uuid)
language sql stable security invoker set search_path = public as $$
  select m.id, m.kind, m.source, m.confidence, m.tier, m.private, m.pinned, m.created_at, m.thread_id
  from public.memories m
  where auth.uid() is not null and auth.uid() = p_owner and m.owner_id = p_owner
    and m.origin = 'chat' and m.tags @> array['origin-chat']::text[]
    and m.status = 'active' and (m.expires_at is null or m.expires_at > now())
    and m.tier = 'sensitive'
  order by m.created_at desc, m.id asc
  limit least(greatest(coalesce(p_limit, 50), 1), 50)
$$;

-- The only text-bearing T2 feed RPC. Callers must pass one of the typed purposes
-- accepted by memory_search; family/other categories require the explicit 'ask' purpose.
create or replace function public.memory_chat_feed_unlock_h1(
  p_owner uuid, p_purpose text, p_limit integer default 50
) returns setof jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  if auth.uid() is null or auth.uid() <> p_owner then raise exception 'owner mismatch' using errcode = '42501'; end if;
  if p_purpose not in ('plan_workout','day_status','medicine_reminder','budget','ask') then
    raise exception 'typed purpose required' using errcode = '22023';
  end if;
  return query
    select public.memory_json(m)
    from public.memories m
    where m.owner_id = p_owner and m.origin = 'chat'
      and m.tags @> array['origin-chat']::text[] and m.status = 'active'
      and (m.expires_at is null or m.expires_at > now()) and m.tier = 'sensitive'
      and (
        p_purpose = 'ask'
        or (p_purpose = 'plan_workout' and m.tags && array['workout','fitness','weight']::text[])
        or (p_purpose = 'day_status' and m.tags && array['health','workout','fitness','weight','medicine','medication','emotion']::text[])
        or (p_purpose = 'medicine_reminder' and m.tags && array['medicine','medication']::text[])
        or (p_purpose = 'budget' and m.tags && array['money','finance']::text[])
      )
    order by m.created_at desc, m.id asc
    limit least(greatest(coalesce(p_limit, 50), 1), 50);
end $$;

revoke all on function public.memory_chat_create(uuid,jsonb,uuid,text,uuid) from public, anon;
revoke all on function public.memory_lifecycle_action_h1(uuid,uuid,text,jsonb) from public, anon;
revoke all on function public.memory_chat_feed_meta_h1(uuid,integer) from public, anon;
revoke all on function public.memory_chat_feed_unlock_h1(uuid,text,integer) from public, anon;
do $$ begin
  if exists (select 1 from pg_roles where rolname='authenticated') then
    grant select on public.memory_lifecycle_events to authenticated;
    grant update (undone_at) on public.memory_lifecycle_events to authenticated;
    grant execute on function public.memory_chat_create(uuid,jsonb,uuid,text,uuid) to authenticated;
    grant execute on function public.memory_lifecycle_action_h1(uuid,uuid,text,jsonb) to authenticated;
    grant execute on function public.memory_chat_feed_meta_h1(uuid,integer) to authenticated;
    grant execute on function public.memory_chat_feed_unlock_h1(uuid,text,integer) to authenticated;
  end if;
end $$;

commit;

-- Apply: NOT RUN. Requires Amit's separate approval on the shared jarvis-test/Production DB.
-- Do not apply as a bundle without reviewing the policy/grant diff against the current project.
