-- Run only in an empty local PostgreSQL database. Emulate the Supabase
-- identity and object catalog, then exercise the actual Binju migrations.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid stable language sql as
  $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
create table storage.buckets(id text, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(bucket_id text, name text);
create function storage.foldername(text) returns text[] language sql as
  $$ select string_to_array($1, '/') $$;
alter table storage.objects enable row level security;
grant usage on schema auth, storage to authenticated;
grant select, insert on storage.objects to authenticated;

\ir ../migrations/20261218000000_private_journal.sql
\ir ../migrations/20261218000100_save_encounter.sql
\ir ../migrations/20261218000200_friendships.sql
\ir ../migrations/20261218000300_friend_moments.sql
\ir ../migrations/20261219000000_fixed_usernames.sql

\ir ../migrations/20261219000100_direct_messages.sql

-- Test all three read policies independently, including the same object
-- catalog lookup used to authorize a new signed URL.
create function public.expect_photo(expected int, scenario text)
returns void language plpgsql security invoker as $$
begin
  if (select count(*) from public.encounters) <> expected
    or (select count(*) from public.media) <> expected
    or (select count(*) from storage.objects where bucket_id='encounter-images') <> expected then
    raise exception 'Unexpected access for %', scenario;
  end if;
  raise notice 'PASS %', scenario;
end $$;

\set a '10000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '30000000-0000-4000-8000-000000000003'
\set enc '40000000-0000-4000-8000-000000000004'
\set media '50000000-0000-4000-8000-000000000005'
\set path :a '/' :enc '/' :media '.jpg'
insert into auth.users values
  (:'a','{"public_username":"alder"}'),
  (:'b','{"public_username":"birch"}'),
  (:'c','{"public_username":"cedar"}');
set local role authenticated;
set local request.jwt.claim.sub = :'a';
insert into storage.objects values ('encounter-images', :'path');
select public.save_private_encounter(:'enc', :'media', 'Robin', 'wild', now(), :'path', 'camera', 1200);
select public.expect_photo(1, 'A sees own private photo');
select public.friend_action(:'b','send');
update public.encounters set visibility='friends' where id=:'enc';
set local request.jwt.claim.sub = :'b';
select public.expect_photo(0, 'pending request grants no access');
select public.friend_action(:'a','accept');
select public.expect_photo(1, 'B can read the shared photo');
insert into public.messages(recipient_id,request_id,body) values (:'a', :'enc','hello');
do $$ begin
  begin
    insert into public.messages(recipient_id,request_id,body)
      select recipient_id,request_id,body from public.messages;
    raise exception 'duplicate accepted';
  exception when unique_violation then null; end;
end $$;
set local request.jwt.claim.sub = :'a';
do $$ begin
  if (select count(*) from public.inbox_previews()) <> 1 then raise exception 'missing preview'; end if;
end $$;
insert into public.messages(recipient_id,request_id,body)
  select :'b',gen_random_uuid(),i::text from generate_series(1,31) i;
set local request.jwt.claim.sub = :'b';
do $$ declare peer uuid := (select other_id from public.my_friendships()); begin
  if (select count(*) from public.thread_messages(peer)) <> 30 or
   (select count(*) from public.thread_messages(peer,(select min(id) from public.thread_messages(peer)))) <> 2
  then raise exception 'bad pages'; end if;
  raise notice 'PASS two-way chat, retry uniqueness, preview and pagination';
end $$;
do $$ begin
  if not exists(select 1 from public.my_friendships() f join public.encounters e
    on f.other_id=e.owner_id where f.state='accepted' and e.visibility='friends' and e.shared_at is not null)
  then raise exception 'Missing feed row or share timestamp'; end if;
  update public.encounters set animal_label='Changed by B';
  if found then raise exception 'B could edit the photo'; end if;
end $$;
set local request.jwt.claim.sub = :'c';
select public.expect_photo(0, 'C cannot read the shared photo');
do $$ begin
  if exists(select from public.messages) then raise exception 'C sees messages'; end if;
  begin
    insert into public.messages(recipient_id,request_id,body) values ('10000000-0000-4000-8000-000000000001',gen_random_uuid(),'no');
    raise exception 'C sent a message';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS C cannot read or send';
end $$;
set local request.jwt.claim.sub = :'a';
update public.encounters set visibility='private' where id=:'enc';
select public.expect_photo(1, 'A still sees the private photo after unsharing');
set local request.jwt.claim.sub = :'b';
select public.expect_photo(0, 'B loses access after unsharing');
set local request.jwt.claim.sub = :'a';
update public.encounters set visibility='friends' where id=:'enc';
set local request.jwt.claim.sub = :'b';
select public.expect_photo(1, 'B can read after sharing again');
select public.friend_action(:'a','block');
select public.expect_photo(0, 'block revokes access');
do $$ begin
  if exists(select from public.messages) then raise exception 'blocked chat visible'; end if;
  raise notice 'PASS block hides conversation';
end $$;
rollback;
