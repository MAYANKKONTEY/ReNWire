-- =============================================================================
-- ReNWire — initial schema
--
-- Principles
--   * Every user-owned row carries user_id and is guarded by RLS.
--   * Child rows reference (habit_id, user_id) with a COMPOSITE foreign key, so a
--     user can never attach a log/plan to someone else's habit even by guessing ids.
--   * Free text the user writes (why-note, plan text, notes, custom labels) is
--     stored as *_enc: ciphertext produced on-device. The server never sees it.
--   * Partners never get table access. They read through SECURITY DEFINER RPCs
--     that return only recovery score / SOS pings (+ habit name if allowed).
--   * anon gets nothing. authenticated gets explicit, minimal grants.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.is_valid_timezone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

-- Reject timestamps more than 10 minutes in the future (clock skew allowance)
-- and older than 2 years (garbage / replay of ancient data).
create or replace function public.validate_occurred_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.occurred_at > now() + interval '10 minutes' then
    raise exception 'occurred_at cannot be in the future' using errcode = '22007';
  end if;
  if new.occurred_at < now() - interval '2 years' then
    raise exception 'occurred_at is too far in the past' using errcode = '22007';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                      uuid primary key references auth.users (id) on delete cascade,
  display_name            text check (display_name is null or char_length(display_name) between 1 and 40),
  timezone                text not null default 'UTC',
  why_note_enc            text check (why_note_enc is null or char_length(why_note_enc) <= 8000),
  discreet_mode           boolean not null default false,
  currency                text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  -- Ciphertext of a constant string under the user's data key. Lets a new device
  -- verify a recovery key, and tells clients a key already exists for this account.
  key_check_enc           text check (key_check_enc is null or char_length(key_check_enc) <= 200),
  medical_ack_at          timestamptz,
  onboarding_completed_at timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint profiles_timezone_valid check (public.is_valid_timezone(timezone))
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile row for every new auth user (incl. anonymous users).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- user_habits
-- ---------------------------------------------------------------------------
create table public.user_habits (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_key           text not null check (habit_key in (
                        'porn','masturbation','social_media','smoking_vaping','alcohol','drugs',
                        'sugar','fast_food','gaming','doomscrolling','procrastination','custom')),
  custom_label_enc    text check (custom_label_enc is null or char_length(custom_label_enc) <= 1000),
  substances          text[] not null default '{}'
                        check (substances <@ array['benzodiazepines','opioids','barbiturates','ghb',
                                                   'stimulants','cannabis','other']::text[]),
  frequency_per_day   numeric(6,2) not null check (frequency_per_day >= 0 and frequency_per_day <= 200),
  daily_use           boolean not null default false,
  years               numeric(4,1) not null check (years >= 0 and years <= 80),
  harm                smallint not null check (harm between 1 and 5),
  readiness           smallint not null check (readiness between 1 and 5),
  mode                text not null default 'awareness'
                        check (mode in ('primary','awareness','maintenance','paused')),
  quit_mode           text not null default 'cold_turkey'
                        check (quit_mode in ('cold_turkey','taper_with_doctor')),
  priority_score      numeric(6,4) check (priority_score is null or (priority_score >= 0 and priority_score <= 1)),
  priority_rank       smallint check (priority_rank is null or priority_rank >= 1),
  priority_overridden boolean not null default false,
  tracking_started_at timestamptz not null default now(),
  primary_started_at  timestamptz,
  cost_per_unit       numeric(10,2) check (cost_per_unit is null or cost_per_unit >= 0),
  minutes_per_unit    numeric(6,1) check (minutes_per_unit is null or minutes_per_unit >= 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- target for composite FKs from child tables
  constraint user_habits_id_user_unique unique (id, user_id),
  constraint user_habits_custom_label check ((habit_key = 'custom') = (custom_label_enc is not null)),
  constraint user_habits_substances_only_drugs check (habit_key = 'drugs' or substances = '{}'),
  constraint user_habits_primary_started check (mode <> 'primary' or primary_started_at is not null),
  -- Mirrors src/domain/safety.ts: daily alcohol / sedatives / opioids can never be
  -- set to cold turkey, whatever the client sends.
  constraint user_habits_medical_taper check (
    quit_mode = 'taper_with_doctor'
    or not (
      (daily_use or frequency_per_day >= 1)
      and (habit_key = 'alcohol'
           or substances && array['benzodiazepines','opioids','barbiturates','ghb']::text[])
    )
  )
);

-- At most one primary habit per user.
create unique index user_habits_one_primary on public.user_habits (user_id) where mode = 'primary';
-- One row per catalog habit per user (custom habits may repeat).
create unique index user_habits_unique_key on public.user_habits (user_id, habit_key) where habit_key <> 'custom';
create index user_habits_user on public.user_habits (user_id);

create trigger user_habits_updated_at before update on public.user_habits
  for each row execute function public.set_updated_at();

-- Max 12 habits per user (catalog size) + a handful of custom ones.
create or replace function public.enforce_habit_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.user_habits where user_id = new.user_id) >= 20 then
    raise exception 'habit limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger user_habits_limit before insert on public.user_habits
  for each row execute function public.enforce_habit_limit();

-- ---------------------------------------------------------------------------
-- habit_links: "habit A tends to trigger habit B" (keystone links)
-- ---------------------------------------------------------------------------
create table public.habit_links (
  user_id         uuid not null default auth.uid(),
  source_habit_id uuid not null,
  target_habit_id uuid not null,
  created_at      timestamptz not null default now(),
  primary key (source_habit_id, target_habit_id),
  constraint habit_links_no_self check (source_habit_id <> target_habit_id),
  constraint habit_links_source_fk foreign key (source_habit_id, user_id)
    references public.user_habits (id, user_id) on delete cascade,
  constraint habit_links_target_fk foreign key (target_habit_id, user_id)
    references public.user_habits (id, user_id) on delete cascade
);
create index habit_links_user on public.habit_links (user_id);
create index habit_links_target on public.habit_links (target_habit_id);

-- ---------------------------------------------------------------------------
-- urge_logs
-- ---------------------------------------------------------------------------
create table public.urge_logs (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid(),
  habit_id             uuid not null,
  occurred_at          timestamptz not null default now(),
  location             text check (location in ('home','bedroom','bathroom','work','school','commute',
                                                'social','outdoors','other')),
  mood                 text check (mood in ('stressed','anxious','bored','lonely','sad','angry',
                                            'tired','restless','happy','neutral')),
  activity             text check (activity in ('phone','working','studying','in_bed','eating',
                                                'drinking','socializing','alone_idle','watching',
                                                'gaming','commuting','other')),
  intensity            smallint not null check (intensity between 1 and 10),
  acted_on             boolean not null,
  source               text not null default 'manual' check (source in ('manual','sos')),
  sos_duration_seconds integer check (sos_duration_seconds is null or sos_duration_seconds between 0 and 7200),
  intensity_series     smallint[] check (intensity_series is null or cardinality(intensity_series) <= 12),
  note_enc             text check (note_enc is null or char_length(note_enc) <= 8000),
  client_id            uuid unique, -- idempotency key for offline outbox replays
  created_at           timestamptz not null default now(),
  constraint urge_logs_habit_fk foreign key (habit_id, user_id)
    references public.user_habits (id, user_id) on delete cascade
);
create index urge_logs_user_time on public.urge_logs (user_id, occurred_at desc);
create index urge_logs_habit_time on public.urge_logs (habit_id, occurred_at desc);

create trigger urge_logs_validate_time before insert or update on public.urge_logs
  for each row execute function public.validate_occurred_at();

-- ---------------------------------------------------------------------------
-- slips (a day with a slip is not a clean day; nothing ever "resets to zero")
-- ---------------------------------------------------------------------------
create table public.slips (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid(),
  habit_id         uuid not null,
  occurred_at      timestamptz not null default now(),
  local_day        date not null,       -- set by trigger from the profile timezone
  urge_log_id      uuid references public.urge_logs (id) on delete set null,
  location         text check (location in ('home','bedroom','bathroom','work','school','commute',
                                            'social','outdoors','other')),
  mood             text check (mood in ('stressed','anxious','bored','lonely','sad','angry',
                                        'tired','restless','happy','neutral')),
  activity         text check (activity in ('phone','working','studying','in_bed','eating',
                                            'drinking','socializing','alone_idle','watching',
                                            'gaming','commuting','other')),
  note_enc         text check (note_enc is null or char_length(note_enc) <= 8000),
  plan_updated     boolean not null default false,
  client_id        uuid unique,
  created_at       timestamptz not null default now(),
  constraint slips_habit_fk foreign key (habit_id, user_id)
    references public.user_habits (id, user_id) on delete cascade
);
create index slips_habit_day on public.slips (habit_id, local_day);
create index slips_user_time on public.slips (user_id, occurred_at desc);

create or replace function public.slips_set_local_day()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tz text;
begin
  select p.timezone into tz from public.profiles p where p.id = new.user_id;
  new.local_day := (new.occurred_at at time zone coalesce(tz, 'UTC'))::date;
  return new;
end;
$$;

create trigger slips_validate_time before insert or update on public.slips
  for each row execute function public.validate_occurred_at();
create trigger slips_local_day before insert or update of occurred_at on public.slips
  for each row execute function public.slips_set_local_day();

-- ---------------------------------------------------------------------------
-- if_then_plans
-- ---------------------------------------------------------------------------
create table public.if_then_plans (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid(),
  habit_id          uuid not null,
  trigger_kind      text not null check (trigger_kind in ('time','location','mood','activity','custom')),
  trigger_text_enc  text not null check (char_length(trigger_text_enc) <= 4000),
  action_text_enc   text not null check (char_length(action_text_enc) <= 4000),
  replacement_key   text check (replacement_key is null or char_length(replacement_key) <= 64),
  risk_window_start time,
  risk_days         smallint[] not null default '{}'
                      check (risk_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  notify            boolean not null default false,
  active            boolean not null default true,
  times_used        integer not null default 0 check (times_used >= 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint if_then_plans_habit_fk foreign key (habit_id, user_id)
    references public.user_habits (id, user_id) on delete cascade,
  constraint if_then_plans_notify_needs_window
    check (not notify or (risk_window_start is not null and cardinality(risk_days) > 0))
);
create index if_then_plans_user on public.if_then_plans (user_id);

create trigger if_then_plans_updated_at before update on public.if_then_plans
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- friction_items (per-habit setup checklist)
-- ---------------------------------------------------------------------------
create table public.friction_items (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid(),
  habit_id         uuid not null,
  item_key         text not null check (char_length(item_key) between 1 and 64),
  custom_label_enc text check (custom_label_enc is null or char_length(custom_label_enc) <= 1000),
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  constraint friction_items_habit_fk foreign key (habit_id, user_id)
    references public.user_habits (id, user_id) on delete cascade,
  constraint friction_items_unique unique (habit_id, item_key),
  constraint friction_items_custom check ((item_key like 'custom:%') = (custom_label_enc is not null))
);
create index friction_items_user on public.friction_items (user_id);

-- ---------------------------------------------------------------------------
-- partnerships (accountability partner)
-- ---------------------------------------------------------------------------
create table public.partnerships (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade, -- the person quitting
  partner_id          uuid references auth.users (id) on delete cascade,          -- the supporter
  invite_token_hash   bytea unique,
  invite_expires_at   timestamptz,
  status              text not null default 'pending' check (status in ('pending','active','revoked')),
  share_habit_details boolean not null default false,
  allow_sos           boolean not null default true,
  created_at          timestamptz not null default now(),
  accepted_at         timestamptz,
  revoked_at          timestamptz,
  constraint partnerships_not_self check (partner_id is null or partner_id <> user_id),
  constraint partnerships_pending_has_token check (status <> 'pending' or invite_token_hash is not null),
  constraint partnerships_active_has_partner check (status <> 'active' or partner_id is not null)
);
create index partnerships_user on public.partnerships (user_id);
create index partnerships_partner on public.partnerships (partner_id);
create unique index partnerships_one_active_pair
  on public.partnerships (user_id, partner_id) where status = 'active';

-- ---------------------------------------------------------------------------
-- sos_pings
-- ---------------------------------------------------------------------------
create table public.sos_pings (
  id              uuid primary key default gen_random_uuid(),
  partnership_id  uuid not null references public.partnerships (id) on delete cascade,
  sender_id       uuid not null references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  acknowledged_at timestamptz
);
create index sos_pings_partnership_time on public.sos_pings (partnership_id, created_at desc);

-- ---------------------------------------------------------------------------
-- push_tokens (for partner SOS pushes; read only by the service role)
-- ---------------------------------------------------------------------------
create table public.push_tokens (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token      text not null check (char_length(token) between 10 and 256),
  platform   text not null check (platform in ('ios','android','web')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

-- =============================================================================
-- Row-level security
-- =============================================================================
alter table public.profiles       enable row level security;
alter table public.user_habits    enable row level security;
alter table public.habit_links    enable row level security;
alter table public.urge_logs      enable row level security;
alter table public.slips          enable row level security;
alter table public.if_then_plans  enable row level security;
alter table public.friction_items enable row level security;
alter table public.partnerships   enable row level security;
alter table public.sos_pings      enable row level security;
alter table public.push_tokens    enable row level security;

-- Lock down defaults, then grant exactly what the client needs.
revoke all on all tables in schema public from anon, authenticated;

-- Owner-only tables: full CRUD on own rows.
do $$
declare
  t text;
begin
  foreach t in array array['user_habits','habit_links','urge_logs','slips','if_then_plans',
                           'friction_items','push_tokens']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy %I on public.%I for all to authenticated
                      using (user_id = (select auth.uid()))
                      with check (user_id = (select auth.uid()))$p$, t || '_owner', t);
  end loop;
end;
$$;

-- profiles: read/update own row. Insert happens via trigger (upsert allowed as fallback).
grant select, insert, update on public.profiles to authenticated;
create policy profiles_owner_select on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_owner_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_owner_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- partnerships: both sides can read their rows; only the owner may toggle sharing
-- flags. Creation, acceptance and revocation go through RPCs below.
grant select on public.partnerships to authenticated;
grant update (share_habit_details, allow_sos) on public.partnerships to authenticated;
create policy partnerships_read on public.partnerships for select to authenticated
  using (user_id = (select auth.uid()) or partner_id = (select auth.uid()));
create policy partnerships_owner_update on public.partnerships for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- sos_pings: sender and the receiving partner can read; writes via RPC.
grant select on public.sos_pings to authenticated;
create policy sos_pings_read on public.sos_pings for select to authenticated
  using (
    sender_id = (select auth.uid())
    or exists (
      select 1 from public.partnerships p
      where p.id = sos_pings.partnership_id
        and p.partner_id = (select auth.uid())
        and p.status = 'active'
    )
  );


-- =============================================================================
-- Domain functions (pure SQL mirror of src/domain/progress.ts)
-- =============================================================================

-- Recovery score = clean days / days in window (last 30 local days, clipped to
-- when tracking started). Slips mark a day unclean; nothing resets to zero.
create or replace function public.recovery_score(p_habit_id uuid, p_as_of timestamptz default now())
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  with h as (
    select uh.id, uh.tracking_started_at, coalesce(pr.timezone, 'UTC') as tz
    from public.user_habits uh
    join public.profiles pr on pr.id = uh.user_id
    where uh.id = p_habit_id
  ),
  bounds as (
    select
      h.id,
      (p_as_of at time zone h.tz)::date as today,
      greatest((p_as_of at time zone h.tz)::date - 29,
               (h.tracking_started_at at time zone h.tz)::date) as start_day
    from h
  )
  select case
           when b.today < b.start_day then 1.0
           else round(
             ((b.today - b.start_day + 1) - (
                select count(distinct s.local_day)
                from public.slips s
                where s.habit_id = b.id and s.local_day between b.start_day and b.today
             ))::numeric / (b.today - b.start_day + 1), 4)
         end
  from bounds b;
$$;
-- Not granted to clients directly: it is security definer and keyed by habit id.

-- ---------------------------------------------------------------------------
-- Partner RPCs
-- ---------------------------------------------------------------------------

-- Create an invite. Returns the raw token ONCE; only its SHA-256 is stored.
create or replace function public.create_partner_invite()
returns table (partnership_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_token text;
  v_id    uuid;
  v_exp   timestamptz := now() + interval '72 hours';
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- Abuse limits: 3 open invites, 5 active partners.
  if (select count(*) from public.partnerships
      where user_id = v_uid and status = 'pending' and invite_expires_at > now()) >= 3 then
    raise exception 'too many open invites' using errcode = '54000';
  end if;
  if (select count(*) from public.partnerships where user_id = v_uid and status = 'active') >= 5 then
    raise exception 'partner limit reached' using errcode = '54000';
  end if;

  -- 2 x UUIDv4 = 244 bits of CSPRNG entropy (gen_random_uuid uses the OS CSPRNG).
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  insert into public.partnerships (user_id, invite_token_hash, invite_expires_at, status)
  values (v_uid, sha256(convert_to(v_token, 'UTF8')), v_exp, 'pending')
  returning id into v_id;

  return query select v_id, v_token, v_exp;
end;
$$;

-- Lets the invitee see who invited them before accepting.
create or replace function public.preview_partner_invite(p_token text)
returns table (inviter_name text, expires_at timestamptz, is_valid boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(pr.display_name, 'Someone'),
         p.invite_expires_at,
         (p.status = 'pending' and p.invite_expires_at > now())
  from public.partnerships p
  join public.profiles pr on pr.id = p.user_id
  where p_token is not null
    and char_length(p_token) = 64
    and p.invite_token_hash = sha256(convert_to(p_token, 'UTF8'));
$$;

create or replace function public.accept_partner_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.partnerships%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_token is null or char_length(p_token) <> 64 then
    raise exception 'invalid invite' using errcode = '22023';
  end if;

  select * into v_row
  from public.partnerships
  where invite_token_hash = sha256(convert_to(p_token, 'UTF8'))
  for update;

  if not found or v_row.status <> 'pending' or v_row.invite_expires_at <= now() then
    raise exception 'invalid or expired invite' using errcode = '22023';
  end if;
  if v_row.user_id = v_uid then
    raise exception 'you cannot be your own partner' using errcode = '22023';
  end if;
  if exists (select 1 from public.partnerships
             where user_id = v_row.user_id and partner_id = v_uid and status = 'active') then
    raise exception 'already partners' using errcode = '23505';
  end if;

  update public.partnerships
     set partner_id = v_uid,
         status = 'active',
         accepted_at = now(),
         invite_token_hash = null,   -- single use
         invite_expires_at = null
   where id = v_row.id;

  return v_row.id;
end;
$$;

-- Either side can end a partnership (or the owner can cancel a pending invite).
create or replace function public.revoke_partnership(p_partnership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  update public.partnerships
     set status = 'revoked',
         revoked_at = now(),
         invite_token_hash = null,
         invite_expires_at = null
   where id = p_partnership_id
     and status <> 'revoked'
     and (user_id = v_uid or partner_id = v_uid);
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Owner's view of their partnerships (with the partner's display name).
create or replace function public.list_my_partners()
returns table (
  partnership_id uuid, status text, partner_name text, share_habit_details boolean,
  allow_sos boolean, created_at timestamptz, accepted_at timestamptz, invite_expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.status, pr.display_name, p.share_habit_details, p.allow_sos,
         p.created_at, p.accepted_at, p.invite_expires_at
  from public.partnerships p
  left join public.profiles pr on pr.id = p.partner_id
  where p.user_id = auth.uid()
    and (p.status = 'active' or (p.status = 'pending' and p.invite_expires_at > now()))
  order by p.created_at desc;
$$;

-- Supporter's dashboard: ONLY recovery score, primary-habit day count, and
-- unacknowledged SOS pings. Habit name is included only if the owner allows it.
create or replace function public.get_supported_people()
returns table (
  partnership_id uuid, display_name text, recovery_score numeric, days_tracked integer,
  habit_key text, last_sos_at timestamptz, open_sos_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    coalesce(pr.display_name, 'Your partner'),
    case when uh.id is null then null else public.recovery_score(uh.id) end,
    case when uh.id is null then null
         else ((now() at time zone pr.timezone)::date
               - (uh.tracking_started_at at time zone pr.timezone)::date + 1)::integer end,
    case when p.share_habit_details then uh.habit_key else null end,
    (select max(sp.created_at) from public.sos_pings sp where sp.partnership_id = p.id),
    (select count(*)::integer from public.sos_pings sp
      where sp.partnership_id = p.id and sp.acknowledged_at is null
        and sp.created_at > now() - interval '24 hours')
  from public.partnerships p
  join public.profiles pr on pr.id = p.user_id
  left join public.user_habits uh on uh.user_id = p.user_id and uh.mode = 'primary'
  where p.partner_id = auth.uid() and p.status = 'active';
$$;

-- Send an SOS ping to every active partner that accepts them.
-- Rate limit: 3 pings per 15 minutes per sender. Returns number of partners pinged.
create or replace function public.send_sos_ping()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if (select count(distinct created_at) from public.sos_pings  -- one call = one txn timestamp
      where sender_id = v_uid and created_at > now() - interval '15 minutes') >= 3 then
    raise exception 'rate limited' using errcode = '54000';
  end if;

  insert into public.sos_pings (partnership_id, sender_id)
  select p.id, v_uid
  from public.partnerships p
  where p.user_id = v_uid and p.status = 'active' and p.allow_sos;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.ack_sos_ping(p_partnership_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.sos_pings sp
     set acknowledged_at = now()
   where sp.partnership_id = p_partnership_id
     and sp.acknowledged_at is null
     and exists (select 1 from public.partnerships p
                 where p.id = sp.partnership_id and p.partner_id = auth.uid() and p.status = 'active');
$$;

-- Promote a habit to primary atomically (demotes the current primary).
create or replace function public.set_primary_habit(p_habit_id uuid, p_overridden boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not exists (select 1 from public.user_habits where id = p_habit_id and user_id = v_uid) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  update public.user_habits
     set mode = 'maintenance'
   where user_id = v_uid and mode = 'primary' and id <> p_habit_id;

  update public.user_habits
     set mode = 'primary',
         primary_started_at = coalesce(primary_started_at, now()),
         priority_overridden = p_overridden
   where id = p_habit_id and user_id = v_uid;
end;
$$;

-- Supabase's default privileges grant EXECUTE on new functions to anon and
-- authenticated (and Postgres grants it to PUBLIC). Revoke everything, then
-- re-grant only the RPCs the client is meant to call.
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function public.create_partner_invite()            to authenticated;
grant execute on function public.preview_partner_invite(text)       to authenticated;
grant execute on function public.accept_partner_invite(text)        to authenticated;
grant execute on function public.revoke_partnership(uuid)           to authenticated;
grant execute on function public.list_my_partners()                 to authenticated;
grant execute on function public.get_supported_people()             to authenticated;
grant execute on function public.send_sos_ping()                    to authenticated;
grant execute on function public.ack_sos_ping(uuid)                 to authenticated;
grant execute on function public.set_primary_habit(uuid, boolean)   to authenticated;
-- Validation helper used inside a CHECK constraint must be callable by writers.
grant execute on function public.is_valid_timezone(text)            to authenticated;
