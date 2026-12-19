-- Each ordered pair identifies one direct thread. No client-supplied sender or time.
create table public.messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  unique (sender_id, request_id),
  check (sender_id <> recipient_id)
);
create index messages_thread_idx on public.messages
  (least(sender_id,recipient_id), greatest(sender_id,recipient_id), id desc);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, insert (recipient_id,request_id,body) on public.messages to authenticated;

create policy read_thread on public.messages for select to authenticated using (
  (select auth.uid()) in (sender_id,recipient_id) and exists (
    select from public.friendships f where f.state='accepted'
      and f.user_a=least(sender_id,recipient_id) and f.user_b=greatest(sender_id,recipient_id)
  )
);
create policy send_to_friend on public.messages for insert to authenticated with check (
  sender_id=(select auth.uid()) and exists (
    select from public.friendships f where f.state='accepted'
      and f.user_a=least(sender_id,recipient_id) and f.user_b=greatest(sender_id,recipient_id)
  )
);

create function public.thread_messages(p_friend uuid, p_before bigint default null)
returns setof public.messages language sql stable security invoker set search_path='' as $$
  select m.* from public.messages m
  where least(m.sender_id,m.recipient_id)=least(auth.uid(),p_friend)
    and greatest(m.sender_id,m.recipient_id)=greatest(auth.uid(),p_friend)
    and (p_before is null or m.id < p_before)
  order by m.id desc limit 30
$$;
create function public.inbox_previews()
returns setof public.messages language sql stable security invoker set search_path='' as $$
  select latest.* from public.friendships f cross join lateral (
    select m.* from public.messages m
    where least(m.sender_id,m.recipient_id)=f.user_a
      and greatest(m.sender_id,m.recipient_id)=f.user_b
    order by m.id desc limit 1
  ) latest where f.state='accepted' and auth.uid() in (f.user_a,f.user_b)
  order by latest.id desc
$$;
revoke all on function public.thread_messages(uuid,bigint), public.inbox_previews() from public,anon;
grant execute on function public.thread_messages(uuid,bigint), public.inbox_previews() to authenticated;
