-- RLS + RPC behaviour tests. Run with psql against a database that has the
-- migration applied (see README → "Testing the schema"). Any failed assertion
-- raises and, with ON_ERROR_STOP=1, aborts with a non-zero exit code.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create or replace function tests.assert(cond boolean, msg text) returns void
language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
end $$;

-- Runs SQL as the *current* role and asserts it raises.
create or replace function tests.expect_error(sql text, msg text) returns void
language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    return;
  end;
  raise exception 'EXPECTED ERROR BUT SUCCEEDED: %', msg;
end $$;

create or replace function tests.login(uid uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;

grant execute on all functions in schema tests to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fixtures (as superuser)
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test');

select tests.assert((select count(*) from public.profiles) = 3, 'profiles auto-created by trigger');
update public.profiles set display_name = 'Alex', timezone = 'Asia/Kolkata'
  where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set display_name = 'Bo' where id = '00000000-0000-0000-0000-00000000000b';

select tests.expect_error($$update public.profiles set timezone = 'Mars/Olympus' where id = '00000000-0000-0000-0000-00000000000a'$$,
  'invalid timezone rejected');

-- B owns one habit so we can attempt cross-tenant references.
insert into public.user_habits (id, user_id, habit_key, frequency_per_day, years, harm, readiness)
values ('bbbbbbbb-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'gaming', 3, 2, 3, 3);

-- ---------------------------------------------------------------------------
-- A: own data
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000a');

insert into public.user_habits (id, habit_key, frequency_per_day, years, harm, readiness, tracking_started_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'smoking_vaping', 12, 6, 5, 4, now() - interval '9 days'),
       ('aaaaaaaa-0000-0000-0000-000000000002', 'social_media', 20, 8, 3, 3, now() - interval '9 days');

select tests.assert((select count(*) from public.user_habits) = 2, 'A sees only own habits');

select tests.expect_error($$insert into public.user_habits (user_id, habit_key, frequency_per_day, years, harm, readiness)
  values ('00000000-0000-0000-0000-00000000000b', 'sugar', 1, 1, 1, 1)$$, 'A cannot insert a habit for B');

select tests.expect_error($$insert into public.user_habits (habit_key, frequency_per_day, years, harm, readiness)
  values ('smoking_vaping', 1, 1, 1, 1)$$, 'duplicate catalog habit rejected');

select tests.expect_error($$insert into public.user_habits (habit_key, frequency_per_day, years, harm, readiness)
  values ('custom', 1, 1, 1, 1)$$, 'custom habit requires a label');

select tests.expect_error($$insert into public.user_habits (habit_key, frequency_per_day, years, harm, readiness, substances)
  values ('sugar', 1, 1, 1, 1, '{opioids}')$$, 'substances only allowed on drugs');

-- Medical safety is enforced server-side, not just in the UI.
select tests.expect_error($$insert into public.user_habits (habit_key, frequency_per_day, years, harm, readiness)
  values ('alcohol', 3, 4, 4, 3)$$, 'daily alcohol cannot be cold turkey');
select tests.expect_error($$insert into public.user_habits (habit_key, frequency_per_day, daily_use, years, harm, readiness, substances)
  values ('drugs', 0.5, true, 2, 5, 3, '{cannabis,benzodiazepines}')$$, 'daily benzos cannot be cold turkey');
insert into public.user_habits (habit_key, frequency_per_day, years, harm, readiness, quit_mode)
  values ('alcohol', 3, 4, 4, 3, 'taper_with_doctor');
insert into public.user_habits (habit_key, frequency_per_day, years, harm, readiness, substances)
  values ('drugs', 0.2, 1, 3, 3, '{cannabis}');
delete from public.user_habits where habit_key in ('alcohol', 'drugs');

-- Own profile is editable as the authenticated role (CHECK uses is_valid_timezone()).
update public.profiles set currency = 'INR' where id = '00000000-0000-0000-0000-00000000000a';
select tests.assert((select currency from public.profiles) = 'INR', 'A updates own profile');
select tests.expect_error($$update public.profiles set currency = 'rupees'$$, 'currency must be ISO code');

-- Composite FK: A cannot attach a log to B's habit, even with user_id = A.
select tests.expect_error($$insert into public.urge_logs (habit_id, intensity, acted_on)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 5, false)$$, 'cross-tenant habit reference blocked');

select tests.expect_error($$insert into public.habit_links (source_habit_id, target_habit_id)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001')$$, 'cross-tenant link blocked');

insert into public.habit_links (source_habit_id, target_habit_id)
values ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001');

select tests.expect_error($$insert into public.urge_logs (habit_id, intensity, acted_on, occurred_at)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 5, false, now() + interval '1 day')$$, 'future urge rejected');

select tests.expect_error($$insert into public.urge_logs (habit_id, intensity, acted_on)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 11, false)$$, 'intensity out of range rejected');

insert into public.urge_logs (habit_id, intensity, acted_on, mood, location, activity, client_id)
values ('aaaaaaaa-0000-0000-0000-000000000001', 7, false, 'stressed', 'work', 'working',
        '11111111-1111-1111-1111-111111111111');

select tests.expect_error($$insert into public.urge_logs (habit_id, intensity, acted_on, client_id)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 7, false, '11111111-1111-1111-1111-111111111111')$$,
  'outbox replay is idempotent via client_id');

-- Primary selection is atomic and unique.
select public.set_primary_habit('aaaaaaaa-0000-0000-0000-000000000001');
select tests.assert((select mode from public.user_habits where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'primary',
  'primary set');
select public.set_primary_habit('aaaaaaaa-0000-0000-0000-000000000002', true);
select tests.assert((select count(*) from public.user_habits where mode = 'primary') = 1, 'exactly one primary');
select tests.assert((select mode from public.user_habits where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'maintenance',
  'old primary demoted to maintenance');
select public.set_primary_habit('aaaaaaaa-0000-0000-0000-000000000001');
select tests.expect_error($$select public.set_primary_habit('bbbbbbbb-0000-0000-0000-000000000001')$$,
  'cannot promote someone else''s habit');

-- Slips: local_day derived from profile timezone (Asia/Kolkata, UTC+05:30).
insert into public.slips (habit_id, occurred_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', date_trunc('day', now()) - interval '1 day' + interval '20 hours');
select tests.assert(
  (select local_day from public.slips limit 1)
    = ((date_trunc('day', now()) - interval '1 day' + interval '20 hours') at time zone 'Asia/Kolkata')::date,
  'slip local_day uses profile timezone');

-- Two slips on the same local day count once.
insert into public.slips (habit_id, occurred_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', now() - interval '3 days'),
       ('aaaaaaaa-0000-0000-0000-000000000001', now() - interval '3 days' + interval '1 minute');

-- Clients cannot call the keyed security-definer helper directly.
select tests.expect_error($$select public.recovery_score('bbbbbbbb-0000-0000-0000-000000000001')$$,
  'recovery_score not executable by clients');

-- ---------------------------------------------------------------------------
-- Partner flow
-- ---------------------------------------------------------------------------
create temp table invite as select * from public.create_partner_invite();
grant select on invite to authenticated;
select tests.assert((select char_length(token) from invite) = 64, 'token is 64 hex chars');
select tests.expect_error(format('select public.accept_partner_invite(%L)', (select token from invite)),
  'cannot accept own invite');
select tests.assert(
  (select invite_token_hash is not null and invite_token_hash <> convert_to((select token from invite), 'UTF8')
   from public.partnerships limit 1),
  'only a hash of the token is stored');

-- B: accept.
select tests.login('00000000-0000-0000-0000-00000000000b');
select tests.assert((select inviter_name from public.preview_partner_invite((select token from invite))) = 'Alex',
  'preview shows inviter name');
select tests.assert(public.accept_partner_invite((select token from invite)) is not null, 'B accepts');

-- B sees score but not habit details, and none of A's tables.
select tests.assert((select count(*) from public.get_supported_people()) = 1, 'B supports one person');
select tests.assert((select habit_key from public.get_supported_people()) is null, 'habit hidden by default');
select tests.assert((select recovery_score from public.get_supported_people()) = round(8.0/10, 4),
  'recovery score = 8 clean of 10 tracked days');
select tests.assert((select count(*) from public.user_habits) = 1, 'B sees only own habit');
select tests.assert((select count(*) from public.urge_logs) = 0, 'B cannot read A''s urges');
select tests.assert((select count(*) from public.slips) = 0, 'B cannot read A''s slips');
select tests.assert((select count(*) from public.profiles) = 1, 'B reads only own profile');

-- B cannot flip A's sharing flags (owner-only policy).
update public.partnerships set share_habit_details = true;
reset role;
select tests.assert((select bool_and(not share_habit_details) from public.partnerships), 'partner cannot change flags');

-- C: replayed token is dead.
select tests.login('00000000-0000-0000-0000-00000000000c');
select tests.expect_error(format('select public.accept_partner_invite(%L)', (select token from invite)),
  'token is single-use');
select tests.assert((select count(*) from public.partnerships) = 0, 'C sees no partnerships');

-- A: share details + SOS.
select tests.login('00000000-0000-0000-0000-00000000000a');
update public.partnerships set share_habit_details = true;
select tests.assert(public.send_sos_ping() = 1, 'A pings one partner');
select tests.assert((select count(*) from public.list_my_partners()) = 1, 'A lists partner');
select tests.assert((select partner_name from public.list_my_partners()) = 'Bo', 'partner name visible to owner');

select tests.login('00000000-0000-0000-0000-00000000000b');
select tests.assert((select habit_key from public.get_supported_people()) = 'smoking_vaping', 'habit visible once shared');
select tests.assert((select open_sos_count from public.get_supported_people()) = 1, 'B sees open SOS');
select public.ack_sos_ping((select partnership_id from public.get_supported_people()));
select tests.assert((select open_sos_count from public.get_supported_people()) = 0, 'B acknowledged SOS');

select tests.login('00000000-0000-0000-0000-00000000000c');
select tests.assert((select count(*) from public.sos_pings) = 0, 'C cannot see pings');
select tests.assert((select count(*) from public.get_supported_people()) = 0, 'C supports nobody');

-- Rate limit: 3 pings / 15 min. Separate transactions => distinct timestamps.
select tests.login('00000000-0000-0000-0000-00000000000a');
select public.send_sos_ping();
select public.send_sos_ping();
select tests.expect_error('select public.send_sos_ping()', 'SOS rate limited after 3');

-- Revocation removes partner visibility.
select public.revoke_partnership((select partnership_id from public.list_my_partners()));
select tests.login('00000000-0000-0000-0000-00000000000b');
select tests.assert((select count(*) from public.get_supported_people()) = 0, 'revoked partner sees nothing');
select tests.assert((select count(*) from public.sos_pings) = 0, 'revoked partner loses ping history');

-- ---------------------------------------------------------------------------
-- anon gets nothing
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select tests.expect_error('select * from public.user_habits', 'anon cannot read habits');
select tests.expect_error('select * from public.profiles', 'anon cannot read profiles');
select tests.expect_error('select public.create_partner_invite()', 'anon cannot create invites');
select tests.expect_error($$select public.preview_partner_invite('x')$$, 'anon cannot probe invites');

-- ---------------------------------------------------------------------------
-- Account deletion cascades everything
-- ---------------------------------------------------------------------------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select tests.assert((select count(*) from public.user_habits where user_id = '00000000-0000-0000-0000-00000000000a') = 0,
  'habits cascade on account delete');
select tests.assert((select count(*) from public.urge_logs) = 0, 'urges cascade');
select tests.assert((select count(*) from public.slips) = 0, 'slips cascade');
select tests.assert((select count(*) from public.partnerships) = 0, 'partnerships cascade');

select 'ALL SCHEMA TESTS PASSED' as result;
