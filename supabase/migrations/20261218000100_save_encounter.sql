-- Atomically publish one private encounter after its image has been uploaded.
-- Running as the caller keeps the grants and RLS policies from the first migration.
create function public.save_private_encounter(
  p_encounter_id uuid,
  p_media_id uuid,
  p_animal_label text,
  p_animal_kind text,
  p_observed_at timestamptz,
  p_object_path text,
  p_media_source text,
  p_byte_size integer
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_encounter public.encounters%rowtype;
  v_media public.media%rowtype;
begin
  if v_owner is null then
    raise exception 'Sign in before saving an encounter' using errcode = '42501';
  end if;

  insert into public.encounters
    (id, owner_id, animal_label, animal_kind, observed_at, visibility)
  values
    (p_encounter_id, v_owner, btrim(p_animal_label), p_animal_kind, p_observed_at, 'private')
  on conflict (id) do nothing;

  select * into v_encounter
  from public.encounters
  where id = p_encounter_id;

  if v_encounter.id is null
    or v_encounter.owner_id <> v_owner
    or v_encounter.animal_label <> btrim(p_animal_label)
    or v_encounter.animal_kind <> p_animal_kind
    or v_encounter.observed_at <> p_observed_at
    or v_encounter.visibility <> 'private' then
    raise exception 'Encounter ID was already used for different data' using errcode = '23505';
  end if;

  insert into public.media
    (id, encounter_id, owner_id, object_path, media_source, content_type, byte_size)
  values
    (p_media_id, p_encounter_id, v_owner, p_object_path, p_media_source, 'image/jpeg', p_byte_size)
  on conflict (encounter_id) do nothing;

  select * into v_media
  from public.media
  where encounter_id = p_encounter_id;

  if v_media.id is null
    or v_media.owner_id <> v_owner
    or v_media.id <> p_media_id
    or v_media.object_path <> p_object_path
    or v_media.media_source <> p_media_source
    or v_media.byte_size <> p_byte_size then
    raise exception 'Encounter photo does not match this save request' using errcode = '23505';
  end if;

  return p_encounter_id;
end;
$$;

revoke all on function public.save_private_encounter(
  uuid, uuid, text, text, timestamptz, text, text, integer
) from public, anon;
grant execute on function public.save_private_encounter(
  uuid, uuid, text, text, timestamptz, text, text, integer
) to authenticated;
