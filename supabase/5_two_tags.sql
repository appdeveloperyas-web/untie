-- Two tags. The friends' link may show a home address, if the owner adds one. The tag for everyone else never can.
-- A gift reaches her in one of four ways: to her home (friends only), to her pickup code, by hand (friends only), or as the shop's own gift card.
-- Gift card codes are money, so they are encrypted in Supabase Vault and handed out once the ribbon is pulled, to the owner only.

create function public.is_home(h jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(h) = 'object' and h ?& array['name', 'street', 'unit', 'city', 'province', 'postal'] and (select count(*) from jsonb_object_keys(h)) = 6
    and char_length(trim(h->>'name')) between 2 and 60 and char_length(trim(h->>'street')) between 3 and 80 and char_length(h->>'unit') <= 20
    and char_length(trim(h->>'city')) between 2 and 60 and h->>'province' ~ '^[A-Z]{2}$' and h->>'postal' ~ '^([A-Z][0-9][A-Z] [0-9][A-Z][0-9]|[0-9]{5}(-[0-9]{4})?)$', false)
$$;
alter table public.lists add column home jsonb constraint good_home check (home is null or public.is_home(home));
alter table public.lists drop constraint tag_needs_code;   -- without a code, a stranger can still give a gift card

alter table public.gifts add column way text check (way in ('home', 'code', 'self', 'card')), add column card uuid;
alter table public.gifts add constraint strangers_never_home check (not stranger or way is null or way in ('code', 'card'));

create function public.ways(l public.lists, p_level text) returns jsonb language sql immutable set search_path = '' as $$
  select to_jsonb(array_remove(array[
    case when p_level = 'friend' and l.home is not null then 'home' when jsonb_array_length(l.codes) > 0 then 'code' end,
    case when p_level = 'friend' then 'self' end, 'card'], null))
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
    'name', l.first_name, 'occasion', l.occasion, 'as', lvl, 'ways', public.ways(l, lvl),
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

-- the home address leaves the database in one place only: here, for a friend who is holding a wish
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
    || case when lvl = 'friend' and l.home is not null then jsonb_build_object('home', l.home) else jsonb_build_object('codes', l.codes) end;
end $$;

drop function public.tie_ribbon(uuid, uuid, text, text, text, date);
create function public.tie_ribbon(p_gift uuid, p_secret uuid, p_ribbon text, p_note text default null, p_from text default null, p_arrives date default null, p_way text default 'code', p_card text default null, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.gifts; c uuid;
begin
  select * into g from public.gifts where id = p_gift and secret = p_secret and state in ('held', 'bought') for update;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  if coalesce(p_way, '') not in ('home', 'code', 'self', 'card') or (g.stranger and p_way in ('home', 'self')) then return jsonb_build_object('error', 'way'); end if;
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

-- when a gift goes (cancelled, put back, or the account is deleted) its card code goes too
create function public.forget_card() returns trigger language plpgsql security definer set search_path = '' as $$
begin if old.card is not null then delete from vault.secrets where id = old.card; end if; return old; end $$;
create trigger forget_card after delete on public.gifts for each row execute function public.forget_card();

-- before untying she learns how it comes, so the app can say what to expect. Still not what it is, or from whom.
create or replace function public.my_gifts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('id', g.id, 'state', g.state, 'ribbon', g.ribbon, 'bought_at', date_trunc('day', g.bought_at), 'arrives_on', g.arrives_on, 'thanked', g.thanked_at is not null, 'way', g.way)
    || case when g.state = 'untied' then jsonb_build_object('wish_id', g.wish_id, 'title', w.title, 'photo', w.photo_url, 'shop', w.shop, 'url', w.url, 'from', case when g.note_hidden then null else g.from_name end,
         'note', case when g.note_hidden then null else g.note end, 'stranger', g.stranger, 'untied_at', g.untied_at) else '{}'::jsonb end
    order by g.bought_at desc), '[]'::jsonb)
  from public.gifts g join public.lists l on l.id = g.list_id join public.wishes w on w.id = g.wish_id
  where l.owner = (select auth.uid()) and g.state in ('bought', 'untied')
$$;
create function public.gift_card(p_gift uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret::jsonb from public.gifts g join public.lists l on l.id = g.list_id join vault.decrypted_secrets s on s.id = g.card
  where g.id = p_gift and l.owner = (select auth.uid()) and g.state = 'untied'
$$;
-- a card that doesn't work: the wish opens again
create function public.put_back(p_gift uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  delete from public.gifts g using public.lists l where g.id = p_gift and l.id = g.list_id and l.owner = (select auth.uid()) and g.state = 'untied' and g.way = 'card';
  return jsonb_build_object('ok', found);
end $$;
-- a new friends' link: the old one stops showing the home address at once, the other tag keeps working
create function public.new_friend_key() returns void language sql security definer set search_path = '' as $$
  update public.lists set friend_key = replace(gen_random_uuid()::text, '-', ''), updated_at = now() where owner = (select auth.uid())
$$;

alter table public.daily_counts drop constraint daily_counts_event_check;
alter table public.daily_counts add constraint daily_counts_event_check check (event in ('open_friend', 'open_stranger', 'hold', 'ribbon_friend', 'ribbon_stranger', 'untie', 'thanks', 'way_home', 'way_code', 'way_self', 'way_card'));
create or replace function public.count_gift() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform public.count_event('hold');
  elsif old.state = 'held' and new.state = 'bought' then perform public.count_event(case when new.stranger then 'ribbon_stranger' else 'ribbon_friend' end); perform public.count_event('way_' || new.way);
  elsif old.state = 'bought' and new.state = 'untied' then perform public.count_event('untie');
  elsif old.thanked_at is null and new.thanked_at is not null then perform public.count_event('thanks'); end if;
  return new;
end $$;

revoke execute on function public.is_home, public.ways, public.tie_ribbon, public.forget_card, public.gift_card, public.put_back, public.new_friend_key from public, anon, authenticated;
grant execute on function public.is_home, public.gift_card, public.put_back, public.new_friend_key to authenticated;
grant execute on function public.tie_ribbon to anon, authenticated;
