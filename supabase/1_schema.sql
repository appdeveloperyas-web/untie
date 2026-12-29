-- Untie: database. Paste this whole file into Supabase > SQL Editor > Run.
-- Two rules shape everything here:
--   1. The owner must never learn which wish was bought before she unties it.
--   2. A home address is only ever given to someone who holds the friends' link and is buying.

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{4,40}$'),
  friend_key text not null default replace(gen_random_uuid()::text, '-', ''),
  first_name text not null check (char_length(first_name) between 1 and 40),
  occasion text check (char_length(occasion) <= 60),
  open_to_anyone boolean not null default false,
  home_address text check (char_length(home_address) <= 300),
  pickup_address text check (char_length(pickup_address) <= 300),
  updated_at timestamptz not null default now(),
  constraint tag_needs_pickup check (not open_to_anyone or char_length(trim(coalesce(pickup_address, ''))) > 5)
);

create table public.wishes (
  id uuid primary key,
  list_id uuid not null references public.lists(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  price numeric(10,2) check (price >= 0),
  currency text not null default 'CAD' check (currency ~ '^[A-Z]{3}$'),
  shop text check (char_length(shop) <= 80),
  url text check (url is null or (url ~ '^https?://' and char_length(url) <= 2000)),
  photo_url text check (photo_url is null or (photo_url ~ '^https://' and char_length(photo_url) <= 2000)),
  size text check (char_length(size) <= 60),
  colour text check (char_length(colour) <= 60),
  note text check (char_length(note) <= 200),
  position int not null default 0,
  removed boolean not null default false,
  updated_at timestamptz not null default now()
);
create index on public.wishes (list_id);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists(id) on delete cascade,
  wish_id uuid not null references public.wishes(id) on delete cascade,
  secret uuid not null,                       -- known only to the buyer's browser
  stranger boolean not null,
  state text not null default 'held' check (state in ('held', 'bought', 'untied')),
  held_until timestamptz not null default now() + interval '30 minutes',
  ribbon text not null default 'red' check (ribbon in ('red', 'blue', 'pink', 'green', 'gold', 'black')),
  note text check (char_length(note) <= 140),
  from_name text check (char_length(from_name) <= 40),
  note_hidden boolean not null default false,
  reported_at timestamptz,
  arrives_on date,
  bought_at timestamptz,
  untied_at timestamptz,
  thanked_at timestamptz
);
create unique index one_gift_per_wish on public.gifts (wish_id);
create index on public.gifts (list_id);

alter table public.lists enable row level security;
alter table public.wishes enable row level security;
alter table public.gifts enable row level security;     -- no policies: gifts are reached only through the functions below

create policy "own list" on public.lists for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own wishes" on public.wishes for all to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.owner = (select auth.uid())))
  with check (exists (select 1 from public.lists l where l.id = list_id and l.owner = (select auth.uid())));

revoke all on public.lists, public.wishes, public.gifts from anon, authenticated;
grant select, insert, update, delete on public.lists, public.wishes to authenticated;

/* ---------- for buyers, no account needed ---------- */

-- 'friend' with the right key, 'stranger' when the tag is open to anyone, otherwise null
create function public.access_level(l public.lists, p_key text) returns text language sql immutable set search_path = '' as $$
  select case when p_key is not null and p_key = l.friend_key then 'friend' when l.open_to_anyone then 'stranger' end
$$;

create function public.open_list(p_slug text, p_key text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.lists; lvl text;
begin
  select * into l from public.lists where slug = lower(p_slug);
  if not found then return null; end if;
  lvl := public.access_level(l, p_key);
  if lvl is null then return null; end if;
  return jsonb_build_object(
    'name', l.first_name, 'occasion', l.occasion, 'as', lvl,
    'can_deliver', case lvl when 'friend' then coalesce(l.home_address, l.pickup_address) is not null else l.pickup_address is not null end,
    'wishes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'title', w.title, 'price', w.price, 'currency', w.currency, 'shop', w.shop, 'photo', w.photo_url,
        'size', w.size, 'colour', w.colour, 'note', w.note,
        'state', case when g.state in ('bought', 'untied') then 'taken' when g.state = 'held' and g.held_until > now() then 'busy' else 'open' end,
        'ribbon', case when g.state in ('bought', 'untied') then g.ribbon end
      ) order by w.position, w.updated_at desc)
      from public.wishes w left join public.gifts g on g.wish_id = w.id
      where w.list_id = l.id and not w.removed and coalesce(g.state, '') <> 'untied'), '[]'::jsonb));
end $$;

create function public.hold_wish(p_slug text, p_key text, p_wish uuid, p_secret uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lists; w public.wishes; g public.gifts; lvl text; addr text;
begin
  select * into l from public.lists where slug = lower(p_slug);
  if not found then return jsonb_build_object('error', 'closed'); end if;
  lvl := public.access_level(l, p_key);
  if lvl is null then return jsonb_build_object('error', 'closed'); end if;
  select * into w from public.wishes where id = p_wish and list_id = l.id and not removed;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  if w.url is null then return jsonb_build_object('error', 'no_link'); end if;
  addr := case lvl when 'friend' then coalesce(l.home_address, l.pickup_address) else l.pickup_address end;

  delete from public.gifts where wish_id = p_wish and state = 'held' and (held_until < now() or secret = p_secret);
  if (select count(*) from public.gifts where list_id = l.id and secret = p_secret and state = 'held' and held_until > now()) >= 3 then
    return jsonb_build_object('error', 'too_many');
  end if;
  begin
    insert into public.gifts (list_id, wish_id, secret, stranger) values (l.id, p_wish, p_secret, lvl = 'stranger') returning * into g;
  exception when unique_violation then
    return jsonb_build_object('error', 'taken');
  end;
  return jsonb_build_object('gift', g.id, 'url', w.url, 'deliver_to', addr, 'held_until', g.held_until);
end $$;

-- a small word filter; anything it catches is hidden, never shown
create function public.note_is_unkind(t text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(t, '') ~* '\m(fuck\w*|shit\w*|bitch\w*|cunt\w*|whore\w*|slut\w*|nigg\w*|fag\w*|rape\w*|kill you\w*|die\s+bitch|nudes?)\M' or coalesce(t, '') ~* '(https?://|www\.)'
$$;

create function public.tie_ribbon(p_gift uuid, p_secret uuid, p_ribbon text, p_note text default null, p_from text default null, p_arrives date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.gifts;
begin
  update public.gifts set state = 'bought', ribbon = coalesce(p_ribbon, 'red'), note = nullif(trim(left(p_note, 140)), ''),
    from_name = nullif(trim(left(p_from, 40)), ''), arrives_on = p_arrives, bought_at = coalesce(bought_at, now()),
    note_hidden = public.note_is_unkind(p_note) or public.note_is_unkind(p_from)
  where id = p_gift and secret = p_secret and state in ('held', 'bought') returning * into g;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.cancel_gift(p_gift uuid, p_secret uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.gifts where id = p_gift and secret = p_secret and state in ('held', 'bought');
  return jsonb_build_object('ok', found);
end $$;

create function public.gift_status(p_gift uuid, p_secret uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', state, 'thanked', thanked_at is not null, 'arrives_on', arrives_on)
  from public.gifts where id = p_gift and secret = p_secret
$$;

/* ---------- for the owner ---------- */

-- Before untying she gets the ribbon and the day. Not the wish, the buyer or the note.
create function public.my_gifts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('id', g.id, 'state', g.state, 'ribbon', g.ribbon, 'bought_at', date_trunc('day', g.bought_at), 'arrives_on', g.arrives_on, 'thanked', g.thanked_at is not null)
    || case when g.state = 'untied' then jsonb_build_object('wish_id', g.wish_id, 'title', w.title, 'photo', w.photo_url, 'from', case when g.note_hidden then null else g.from_name end,
         'note', case when g.note_hidden then null else g.note end, 'stranger', g.stranger, 'untied_at', g.untied_at) else '{}'::jsonb end
    order by g.bought_at desc), '[]'::jsonb)
  from public.gifts g join public.lists l on l.id = g.list_id join public.wishes w on w.id = g.wish_id
  where l.owner = (select auth.uid()) and g.state in ('bought', 'untied')
$$;

create function public.untie_gift(p_gift uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.gifts g set state = 'untied', untied_at = now() from public.lists l
  where g.id = p_gift and l.id = g.list_id and l.owner = (select auth.uid()) and g.state = 'bought';
  return (select x from jsonb_array_elements(public.my_gifts()) x where x->>'id' = p_gift::text);
end $$;

create function public.thank(p_gift uuid) returns void language sql security definer set search_path = '' as $$
  update public.gifts g set thanked_at = now() from public.lists l
  where g.id = p_gift and l.id = g.list_id and l.owner = (select auth.uid()) and g.state = 'untied'
$$;

create function public.report_note(p_gift uuid) returns void language sql security definer set search_path = '' as $$
  update public.gifts g set note_hidden = true, reported_at = now() from public.lists l
  where g.id = p_gift and l.id = g.list_id and l.owner = (select auth.uid()) and g.state = 'untied'
$$;

-- a fresh link and tag: everyone who had the old one is cut off at once
create function public.new_link(p_slug text) returns void language sql security definer set search_path = '' as $$
  update public.lists set slug = p_slug, friend_key = replace(gen_random_uuid()::text, '-', ''), updated_at = now() where owner = (select auth.uid())
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.open_list, public.hold_wish, public.tie_ribbon, public.cancel_gift, public.gift_status to anon, authenticated;
grant execute on function public.my_gifts, public.untie_gift, public.thank, public.report_note, public.new_link to authenticated;
