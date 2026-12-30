-- Two paths, friends and everyone else. The owner sets each one separately:
--   home      show my home address to someone who is buying
--   card      they may send the shop's own gift card
--   news      ring my iPhone when they buy
--   surprise  hide what it is until I pull the ribbon. Off to begin with: she sees what was bought, and by whom.
create function public.is_rules(r jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare p text; k text;
begin
  if jsonb_typeof(r) is distinct from 'object' or (select count(*) from jsonb_object_keys(r)) <> 2 then return false; end if;
  foreach p in array array['friend', 'stranger'] loop
    if jsonb_typeof(r->p) is distinct from 'object' or (select count(*) from jsonb_object_keys(r->p)) <> 4 then return false; end if;
    foreach k in array array['home', 'card', 'news', 'surprise'] loop if jsonb_typeof(r->p->k) is distinct from 'boolean' then return false; end if; end loop;
  end loop;
  return true;
end $$;
alter table public.lists add column rules jsonb not null default '{"friend":{"home":true,"card":true,"news":true,"surprise":false},"stranger":{"home":false,"card":true,"news":true,"surprise":false}}' constraint good_rules check (public.is_rules(rules));
alter table public.gifts drop constraint strangers_never_home;   -- she may choose to show it to them too

create function public.rule(l public.lists, p_level text, p_rule text) returns boolean language sql immutable set search_path = '' as $$
  select (l.rules->p_level->>p_rule)::boolean
$$;
create function public.path_of(g public.gifts) returns text language sql immutable set search_path = '' as $$ select case when g.stranger then 'stranger' else 'friend' end $$;

create or replace function public.ways(l public.lists, p_level text) returns jsonb language sql immutable set search_path = '' as $$
  select to_jsonb(array_remove(array[
    case when l.home is not null and public.rule(l, p_level, 'home') then 'home' when jsonb_array_length(l.codes) > 0 then 'code' end,
    case when p_level = 'friend' then 'self' end, case when public.rule(l, p_level, 'card') then 'card' end], null))
$$;

create or replace function public.open_list(p_slug text, p_key text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.lists; lvl text;
begin
  select * into l from public.lists where slug = lower(p_slug);
  if not found then return null; end if;
  lvl := public.access_level(l, p_key);
  if lvl is null then return null; end if;
  return jsonb_build_object(
    'name', l.first_name, 'occasion', l.occasion, 'as', lvl, 'ways', public.ways(l, lvl), 'surprise', public.rule(l, lvl, 'surprise'),
    'wishes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'title', w.title, 'price', w.price, 'currency', w.currency, 'shop', w.shop, 'url', w.url, 'photo', w.photo_url,
        'size', w.size, 'colour', w.colour, 'note', w.note,
        'state', case when g.state in ('bought', 'untied') then 'taken' when g.state = 'held' and g.held_until > now() then 'busy' else 'open' end,
        'ribbon', case when g.state in ('bought', 'untied') then g.ribbon end
      ) order by w.position, w.updated_at desc)
      from public.wishes w left join public.gifts g on g.wish_id = w.id
      where w.list_id = l.id and not w.removed and coalesce(g.state, '') <> 'untied'), '[]'::jsonb));
end $$;

-- the home address leaves the database in one place only: here, for someone who is holding a wish, on a path where she allows it
create or replace function public.hold_wish(p_slug text, p_key text, p_wish uuid, p_secret uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lists; w public.wishes; g public.gifts; lvl text;
begin
  select * into l from public.lists where slug = lower(p_slug);
  if not found then return jsonb_build_object('error', 'closed'); end if;
  lvl := public.access_level(l, p_key);
  if lvl is null then return jsonb_build_object('error', 'closed'); end if;
  select * into w from public.wishes where id = p_wish and list_id = l.id and not removed;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  if w.url is null then return jsonb_build_object('error', 'no_link'); end if;

  delete from public.gifts where wish_id = p_wish and state = 'held' and (held_until < now() or secret = p_secret);
  if (select count(*) from public.gifts where list_id = l.id and secret = p_secret and state = 'held' and held_until > now()) >= 3 then
    return jsonb_build_object('error', 'too_many');
  end if;
  begin
    insert into public.gifts (list_id, wish_id, secret, stranger) values (l.id, p_wish, p_secret, lvl = 'stranger') returning * into g;
  exception when unique_violation then
    return jsonb_build_object('error', 'taken');
  end;
  return jsonb_build_object('gift', g.id, 'url', w.url, 'held_until', g.held_until, 'ways', public.ways(l, lvl))
    || case when public.ways(l, lvl) ? 'home' then jsonb_build_object('home', l.home) else jsonb_build_object('codes', l.codes) end;
end $$;

-- a stranger can't bring it by hand. The other ways are not refused here, because by now the buyer has paid.
create or replace function public.tie_ribbon(p_gift uuid, p_secret uuid, p_ribbon text, p_note text default null, p_from text default null, p_arrives date default null, p_way text default 'code', p_card text default null, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.gifts; c uuid;
begin
  select * into g from public.gifts where id = p_gift and secret = p_secret and state in ('held', 'bought') for update;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  if coalesce(p_way, '') not in ('home', 'code', 'self', 'card') or (g.stranger and p_way = 'self') then return jsonb_build_object('error', 'way'); end if;
  if p_way = 'card' then
    if coalesce(trim(p_card), '') !~ '^[A-Za-z0-9][A-Za-z0-9 -]{5,39}$' or coalesce(trim(p_pin), '') !~ '^[A-Za-z0-9]{0,12}$' then return jsonb_build_object('error', 'card'); end if;
    c := vault.create_secret(jsonb_build_object('code', trim(p_card), 'pin', coalesce(trim(p_pin), ''))::text, 'gift-card-' || gen_random_uuid());
  end if;
  if g.card is not null then delete from vault.secrets where id = g.card; end if;
  update public.gifts set state = 'bought', ribbon = coalesce(p_ribbon, 'red'), note = nullif(trim(left(p_note, 140)), ''),
    from_name = nullif(trim(left(p_from, 40)), ''), arrives_on = case when p_way <> 'card' then p_arrives end, bought_at = coalesce(bought_at, now()),
    note_hidden = public.note_is_unkind(p_note) or public.note_is_unkind(p_from), way = p_way, card = c
  where id = g.id;
  return jsonb_build_object('ok', true);
end $$;

-- she sees what was bought right away, unless she asked for a surprise on that path
create or replace function public.my_gifts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('id', g.id, 'state', g.state, 'ribbon', g.ribbon, 'bought_at', date_trunc('day', g.bought_at), 'arrives_on', g.arrives_on, 'thanked', g.thanked_at is not null, 'way', g.way)
    || case when g.state = 'untied' or not public.rule(l, public.path_of(g), 'surprise') then jsonb_build_object('wish_id', g.wish_id, 'title', w.title, 'photo', w.photo_url, 'shop', w.shop, 'url', w.url,
         'from', case when g.note_hidden then null else g.from_name end, 'note', case when g.note_hidden then null else g.note end, 'stranger', g.stranger, 'untied_at', g.untied_at) else '{}'::jsonb end
    order by g.bought_at desc), '[]'::jsonb)
  from public.gifts g join public.lists l on l.id = g.list_id join public.wishes w on w.id = g.wish_id
  where l.owner = (select auth.uid()) and g.state in ('bought', 'untied')
$$;
create or replace function public.report_note(p_gift uuid) returns void language sql security definer set search_path = '' as $$
  update public.gifts g set note_hidden = true, reported_at = now() from public.lists l
  where g.id = p_gift and l.id = g.list_id and l.owner = (select auth.uid()) and g.state in ('bought', 'untied')
$$;

revoke execute on function public.is_rules, public.rule, public.path_of from public, anon, authenticated;
grant execute on function public.is_rules to authenticated;   -- the check runs as the owner when she saves
