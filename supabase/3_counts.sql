-- Totals per day, so we can see whether Untie works without following anyone. No list, person or device is stored here.
alter table public.lists add column created_at timestamptz not null default now();
alter table public.wishes add column created_at timestamptz not null default now();
create table public.daily_counts (
  day date not null default (now() at time zone 'America/Toronto')::date,
  event text not null check (event in ('open_friend', 'open_stranger', 'hold', 'ribbon_friend', 'ribbon_stranger', 'untie', 'thanks')),
  n int not null default 0,
  primary key (day, event)
);
alter table public.daily_counts enable row level security;
revoke all on public.daily_counts from anon, authenticated;
create function public.count_event(p_event text) returns void language sql security definer set search_path = '' as $$
  insert into public.daily_counts as c (event, n) values (p_event, 1) on conflict (day, event) do update set n = c.n + 1
$$;
create function public.count_open(p_slug text, p_key text default null) returns void language plpgsql security definer set search_path = '' as $$
declare l public.lists; lvl text;
begin
  select * into l from public.lists where slug = lower(p_slug); if not found then return; end if;
  lvl := public.access_level(l, p_key); if lvl is not null then perform public.count_event('open_' || lvl); end if;
end $$;
create function public.count_gift() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform public.count_event('hold');
  elsif old.state = 'held' and new.state = 'bought' then perform public.count_event(case when new.stranger then 'ribbon_stranger' else 'ribbon_friend' end);
  elsif old.state = 'bought' and new.state = 'untied' then perform public.count_event('untie');
  elsif old.thanked_at is null and new.thanked_at is not null then perform public.count_event('thanks'); end if;
  return new;
end $$;
create trigger count_gift after insert or update on public.gifts for each row execute function public.count_gift();
revoke execute on function public.count_event, public.count_open, public.count_gift from public, anon, authenticated;
grant execute on function public.count_open to anon, authenticated;
