-- New accounts choose a permanent public username at sign-up. Existing
-- accounts without one may claim it once. Display names remain editable.

revoke insert (public_username), update (public_username)
  on public.profiles from authenticated;

create function private.create_profile_on_signup()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_username text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'public_username', '')));
  v_name text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
begin
  insert into public.profiles (id, public_username, display_name)
  values (
    new.id,
    case when v_username ~ '^[a-z][a-z0-9_]{2,23}$' then v_username else null end,
    case when char_length(v_name) between 1 and 50 then v_name else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.create_profile_on_signup() from public, anon, authenticated;

create trigger binju_create_profile_on_signup
  after insert on auth.users
  for each row execute function private.create_profile_on_signup();

create function private.keep_public_username_fixed()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.public_username is not null
    and new.public_username is distinct from old.public_username then
    raise exception 'Public username cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.keep_public_username_fixed() from public, anon, authenticated;

create trigger binju_keep_public_username_fixed
  before update of public_username on public.profiles
  for each row execute function private.keep_public_username_fixed();

create function private.claim_public_username(p_username text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_saved text;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if v_username !~ '^[a-z][a-z0-9_]{2,23}$' then
    raise exception 'Invalid public username' using errcode = '22023';
  end if;

  insert into public.profiles (id, public_username)
  values (v_user, v_username)
  on conflict (id) do update
    set public_username = excluded.public_username
    where public.profiles.public_username is null
  returning public_username into v_saved;

  if v_saved is null then
    raise exception 'Public username is already set' using errcode = '42501';
  end if;
  return v_saved;
end;
$$;

revoke all on function private.claim_public_username(text) from public, anon;
grant execute on function private.claim_public_username(text) to authenticated;

create function public.claim_public_username(p_username text)
returns text
language sql volatile security invoker set search_path = ''
as $$ select private.claim_public_username(p_username) $$;

revoke all on function public.claim_public_username(text) from public, anon;
grant execute on function public.claim_public_username(text) to authenticated;
