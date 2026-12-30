-- "Your Swirl vase was bought." If she turns it on, her phone leaves a push address here.
-- On a path where she asked for a surprise, the message says only that a gift was bought.
create extension if not exists pg_net with schema extensions;

create table public.devices (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,80}\]$'),
  owner uuid not null references auth.users(id) on delete cascade,
  seen timestamptz not null default now(),
  day date, sent int not null default 0        -- at most ten messages a day, so nobody can use a list to pester her
);
create index on public.devices (owner);
alter table public.devices enable row level security;   -- no policies: reached only through the functions below
revoke all on public.devices from anon, authenticated;
alter table public.gifts add column told_at timestamptz;

create function public.remember_device(p_token text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'signed out'; end if;
  insert into public.devices as d (token, owner) values (p_token, me) on conflict (token) do update set owner = me, seen = now();
  delete from public.devices where owner = me and token not in (select token from public.devices where owner = me order by seen desc, (token = p_token) desc limit 5);
end $$;
create function public.forget_device(p_token text) returns void language sql security definer set search_path = '' as $$
  delete from public.devices where token = p_token and owner = (select auth.uid())
$$;

-- the server function asks here whom to tell. Each gift is told once, whoever asks and however often.
create function public.news_for(p_gift uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g public.gifts; l public.lists; w public.wishes; today date := (now() at time zone 'America/Toronto')::date; t jsonb;
begin
  update public.gifts set told_at = now() where id = p_gift and state = 'bought' and told_at is null returning * into g;
  if not found then return null; end if;
  select * into l from public.lists where id = g.list_id; if not public.rule(l, public.path_of(g), 'news') then return null; end if;
  select * into w from public.wishes where id = g.wish_id;
  with due as (
    update public.devices d set day = today, sent = case when d.day = today then d.sent + 1 else 1 end
    where d.owner = l.owner and (d.day is distinct from today or d.sent < 10) returning d.token)
  select jsonb_agg(token) into t from due;
  return jsonb_build_object('to', coalesce(t, '[]'::jsonb), 'way', g.way)
    || case when public.rule(l, public.path_of(g), 'surprise') then '{}'::jsonb else jsonb_build_object('title', w.title, 'from', case when g.note_hidden then null else g.from_name end) end;
end $$;
create function public.drop_devices(p_tokens text[]) returns void language sql security definer set search_path = '' as $$
  delete from public.devices where token = any (p_tokens)
$$;

create function public.tell_her() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.devices d join public.lists l on l.owner = d.owner where l.id = new.list_id and public.rule(l, public.path_of(new), 'news')) then
    perform net.http_post(url := 'https://oeqbpjbhuziwpptjomlx.supabase.co/functions/v1/gift-news', body := jsonb_build_object('gift', new.id));
  end if;
  return new;
exception when others then return new;    -- a message that can't be sent never gets in the way of a gift
end $$;
create trigger tell_her after update on public.gifts for each row when (old.state = 'held' and new.state = 'bought') execute function public.tell_her();

revoke execute on function public.remember_device, public.forget_device, public.news_for, public.drop_devices, public.tell_her from public, anon, authenticated;
grant execute on function public.remember_device, public.forget_device to authenticated;
grant execute on function public.news_for, public.drop_devices to service_role;
