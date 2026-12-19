-- Release B: owners choose which encounters friends may see.
-- A friendship alone never changes the visibility of an existing encounter.

alter table public.encounters
  add constraint friends_encounter_has_no_coordinates
  check (visibility <> 'friends' or (latitude is null and longitude is null));

alter table public.encounters add column shared_at timestamptz;

create function private.stamp_friend_share()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.visibility = 'friends' then
    if tg_op = 'INSERT' then
      new.shared_at := now();
    elsif old.visibility is distinct from 'friends' then
      new.shared_at := now();
    end if;
  else
    new.shared_at := null;
  end if;
  return new;
end;
$$;

create trigger stamp_friend_share before insert or update on public.encounters
  for each row execute function private.stamp_friend_share();

create index encounters_friends_recent_idx on public.encounters
  (shared_at desc, id desc)
  where visibility = 'friends';

create policy "encounters_select_friends" on public.encounters
  for select to authenticated
  using (
    visibility = 'friends'
    and owner_id <> (select auth.uid())
    and exists (
      select 1 from public.friendships f
      where f.user_a = least(owner_id, (select auth.uid()))
        and f.user_b = greatest(owner_id, (select auth.uid()))
        and f.state = 'accepted'
    )
  );

create policy "media_select_friends" on public.media
  for select to authenticated
  using (
    owner_id <> (select auth.uid())
    and exists (
      select 1 from public.encounters e
      where e.id = encounter_id
        and e.owner_id = media.owner_id
        and e.visibility = 'friends'
        and exists (
          select 1 from public.friendships f
          where f.user_a = least(e.owner_id, (select auth.uid()))
            and f.user_b = greatest(e.owner_id, (select auth.uid()))
            and f.state = 'accepted'
        )
    )
  );

-- Storage can mint short-lived signed URLs only for an object attached to a
-- shared encounter that the requester is still allowed to read.
create policy "encounter_images_select_friends" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'encounter-images'
    and exists (
      select 1 from public.media m
      join public.encounters e
        on e.id = m.encounter_id and e.owner_id = m.owner_id
      join public.friendships f
        on f.user_a = least(m.owner_id, (select auth.uid()))
       and f.user_b = greatest(m.owner_id, (select auth.uid()))
      where m.object_path = storage.objects.name
        and m.owner_id <> (select auth.uid())
        and e.visibility = 'friends'
        and f.state = 'accepted'
    )
  );
