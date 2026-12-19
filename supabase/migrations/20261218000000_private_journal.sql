-- Release A: every client-visible record and object is private to its owner.
-- Visibility is recorded for later releases, but does not grant sharing yet.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(trim(display_name)) between 1 and 50),
  created_at timestamptz not null default now()
);

create table public.encounters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  animal_label text not null check (char_length(trim(animal_label)) between 1 and 60),
  animal_kind text not null check (animal_kind in ('pet', 'zoo', 'wild')),
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),
  visibility text not null default 'private' check (visibility in ('private', 'friends', 'public')),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  constraint encounter_coordinates_together check ((latitude is null) = (longitude is null)),
  constraint encounters_id_owner_unique unique (id, owner_id)
);

create index encounters_owner_observed_idx
  on public.encounters (owner_id, observed_at desc, id desc);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  encounter_id uuid not null,
  owner_id uuid not null,
  object_path text not null unique,
  media_source text not null check (media_source in ('camera', 'imported')),
  evidence_status text not null default 'unverified' check (evidence_status = 'unverified'),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size > 0 and byte_size <= 10485760),
  created_at timestamptz not null default now(),
  constraint media_one_photo_per_encounter unique (encounter_id),
  constraint media_encounter_owner_fk foreign key (encounter_id, owner_id)
    references public.encounters (id, owner_id) on delete cascade,
  constraint media_path_matches_owner check (split_part(object_path, '/', 1) = owner_id::text),
  constraint media_path_matches_encounter check (split_part(object_path, '/', 2) = encounter_id::text)
);

create index media_owner_encounter_idx on public.media (owner_id, encounter_id);

alter table public.profiles enable row level security;
alter table public.encounters enable row level security;
alter table public.media enable row level security;

revoke all on public.profiles, public.encounters, public.media from anon, authenticated;
grant select on public.profiles, public.encounters, public.media to authenticated;
grant insert (id, display_name), update (display_name) on public.profiles to authenticated;
grant insert (id, owner_id, animal_label, animal_kind, observed_at, visibility, latitude, longitude)
  on public.encounters to authenticated;
grant update (animal_label, animal_kind, observed_at, visibility, latitude, longitude)
  on public.encounters to authenticated;
grant insert (id, encounter_id, owner_id, object_path, media_source, content_type, byte_size)
  on public.media to authenticated;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "encounters_select_own" on public.encounters
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "encounters_insert_own" on public.encounters
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "encounters_update_own" on public.encounters
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "media_select_own" on public.media
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "media_insert_own" on public.media
  for insert to authenticated with check (owner_id = (select auth.uid()));

-- Paths are <user UUID>/<encounter UUID>/<media UUID>.<extension>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'encounter-images',
  'encounter-images',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
);

create policy "encounter_images_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'encounter-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "encounter_images_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'encounter-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "encounter_images_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'encounter-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
