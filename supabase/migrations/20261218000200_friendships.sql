-- Release B groundwork. A public handle is discoverable; email and private
-- profile rows are not. Friendship never changes encounter or photo access.

alter table public.profiles
  add column public_username text unique
  check (
    public_username is null
    or public_username ~ '^[a-z][a-z0-9_]{2,23}$'
  );

grant insert (public_username), update (public_username)
  on public.profiles to authenticated;

create table public.friendships (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  initiator uuid not null references auth.users (id) on delete cascade,
  state text not null check (state in ('pending', 'accepted', 'declined', 'blocked')),
  blocked_by uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (initiator in (user_a, user_b)),
  check (
    (state = 'blocked' and blocked_by in (user_a, user_b))
    or (state <> 'blocked' and blocked_by is null)
  )
);

create index friendships_user_b_updated_idx
  on public.friendships (user_b, updated_at desc);

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;
create policy "friendships_select_member" on public.friendships
  for select to authenticated
  using (
    (user_a = (select auth.uid()) or user_b = (select auth.uid()))
    and (state <> 'blocked' or blocked_by = (select auth.uid()))
  );

-- Definer functions live outside the exposed public API schema. Small invoker
-- wrappers below are the only RPC endpoints the mobile app can call.
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.find_friend(p_username text)
returns table (id uuid, public_username text, display_name text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_name text := regexp_replace(lower(btrim(p_username)), '^@', '');
begin
  if v_me is null then
    raise exception 'Sign in to find friends' using errcode = '42501';
  end if;
  if v_name !~ '^[a-z][a-z0-9_]{2,23}$' then
    return;
  end if;
  return query
    select p.id, p.public_username, p.display_name
    from public.profiles p
    where p.public_username = v_name
      and p.id <> v_me
      and not exists (
        select 1 from public.friendships f
        where f.user_a = least(v_me, p.id)
          and f.user_b = greatest(v_me, p.id)
          and f.state = 'blocked'
      );
end;
$$;

create function private.my_friendships()
returns table (
  other_id uuid,
  public_username text,
  display_name text,
  state text,
  requested_by_me boolean,
  blocked_by_me boolean,
  updated_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Sign in to see friends' using errcode = '42501';
  end if;
  return query
    select p.id, p.public_username, p.display_name, f.state,
      f.initiator = v_me, coalesce(f.blocked_by = v_me, false), f.updated_at
    from public.friendships f
    join public.profiles p
      on p.id = case when f.user_a = v_me then f.user_b else f.user_a end
    where (f.user_a = v_me or f.user_b = v_me)
      and (f.state <> 'blocked' or f.blocked_by = v_me)
      and (f.state <> 'declined' or f.initiator = v_me)
    order by f.updated_at desc;
end;
$$;

create function private.friend_action(p_target uuid, p_action text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_a uuid;
  v_b uuid;
  v_row public.friendships%rowtype;
begin
  if v_me is null then
    raise exception 'Sign in to manage friends' using errcode = '42501';
  end if;
  if p_target is null or p_target = v_me then
    raise exception 'Choose another account' using errcode = '22023';
  end if;
  if p_action is null
    or p_action not in ('send', 'accept', 'decline', 'cancel', 'block', 'unblock') then
    raise exception 'Unknown friend action' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_target) then
    raise exception 'Account unavailable' using errcode = '22023';
  end if;

  v_a := least(v_me, p_target);
  v_b := greatest(v_me, p_target);
  if p_action = 'send' then
    if not exists (
      select 1 from public.profiles
      where id = v_me and public_username is not null
    ) then
      raise exception 'Choose your public username first' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.profiles
      where id = p_target and public_username is not null
    ) then
      raise exception 'Account unavailable' using errcode = '22023';
    end if;
    insert into public.friendships (user_a, user_b, initiator, state)
    values (v_a, v_b, v_me, 'pending')
    on conflict (user_a, user_b) do nothing;
  end if;

  select * into v_row from public.friendships
  where user_a = v_a and user_b = v_b for update;

  if p_action = 'send' then
    if v_row.state = 'pending' and v_row.initiator = v_me then
      return 'pending';
    elsif v_row.state = 'declined' and v_row.initiator <> v_me then
      update public.friendships
      set state = 'pending', initiator = v_me, updated_at = now()
      where user_a = v_a and user_b = v_b;
      return 'pending';
    end if;
    raise exception 'Request already exists or account unavailable' using errcode = '22023';
  elsif p_action in ('accept', 'decline') then
    if v_row.state is distinct from 'pending' or v_row.initiator <> p_target then
      raise exception 'No incoming request to answer' using errcode = '22023';
    end if;
    update public.friendships
    set state = case when p_action = 'accept' then 'accepted' else 'declined' end,
      updated_at = now()
    where user_a = v_a and user_b = v_b;
    return case when p_action = 'accept' then 'accepted' else 'declined' end;
  elsif p_action = 'cancel' then
    if v_row.state is distinct from 'pending' or v_row.initiator <> v_me then
      raise exception 'No outgoing request to cancel' using errcode = '22023';
    end if;
    delete from public.friendships where user_a = v_a and user_b = v_b;
    return 'removed';
  elsif p_action = 'block' then
    if v_row.state is null then
      insert into public.friendships
        (user_a, user_b, initiator, state, blocked_by)
      values (v_a, v_b, v_me, 'blocked', v_me);
    elsif v_row.state = 'blocked' and v_row.blocked_by <> v_me then
      raise exception 'Account unavailable' using errcode = '22023';
    else
      update public.friendships
      set state = 'blocked', blocked_by = v_me, updated_at = now()
      where user_a = v_a and user_b = v_b;
    end if;
    return 'blocked';
  else
    if v_row.state is distinct from 'blocked' or v_row.blocked_by <> v_me then
      raise exception 'No blocked account to unblock' using errcode = '22023';
    end if;
    delete from public.friendships where user_a = v_a and user_b = v_b;
    return 'removed';
  end if;
end;
$$;

revoke all on function private.find_friend(text) from public, anon;
revoke all on function private.my_friendships() from public, anon;
revoke all on function private.friend_action(uuid, text) from public, anon;
grant execute on function private.find_friend(text) to authenticated;
grant execute on function private.my_friendships() to authenticated;
grant execute on function private.friend_action(uuid, text) to authenticated;

create function public.find_friend(p_username text)
returns table (id uuid, public_username text, display_name text)
language sql stable security invoker set search_path = ''
as $$ select * from private.find_friend(p_username) $$;

create function public.my_friendships()
returns table (
  other_id uuid,
  public_username text,
  display_name text,
  state text,
  requested_by_me boolean,
  blocked_by_me boolean,
  updated_at timestamptz
)
language sql stable security invoker set search_path = ''
as $$ select * from private.my_friendships() $$;

create function public.friend_action(p_target uuid, p_action text)
returns text
language sql volatile security invoker set search_path = ''
as $$ select private.friend_action(p_target, p_action) $$;

revoke all on function public.find_friend(text) from public, anon;
revoke all on function public.my_friendships() from public, anon;
revoke all on function public.friend_action(uuid, text) from public, anon;
grant execute on function public.find_friend(text) to authenticated;
grant execute on function public.my_friendships() to authenticated;
grant execute on function public.friend_action(uuid, text) to authenticated;
