-- A delivery code instead of an address.
-- Untie never asks where someone lives, so no link, tag or mistake can ever show it.
-- A code is either a member number at a pickup counter (PUDO) or a post office box (Canada Post FlexDelivery).
-- The table itself refuses anything else, so an ordinary address cannot be saved.

create function public.is_code(c jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    jsonb_typeof(c) = 'object' and c ?& array['kind', 'name', 'code', 'street', 'city', 'province', 'postal'] and (select count(*) from jsonb_object_keys(c)) = 7
    and case c->>'kind'
      when 'counter' then c->>'code' ~ '^PUDO [0-9]{4,10}$' and char_length(c->>'street') between 3 and 80
      when 'post' then c->>'code' ~ '^PO BOX [0-9]{1,6}( [A-Z0-9 ]{1,14})?$' and char_length(c->>'street') <= 80
      else false end
    and char_length(trim(c->>'name')) between 2 and 60 and char_length(trim(c->>'city')) between 2 and 60 and c->>'province' ~ '^[A-Z]{2}$'
    and c->>'postal' ~ '^([A-Z][0-9][A-Z] [0-9][A-Z][0-9]|[0-9]{5}(-[0-9]{4})?)$', false)
$$;
create function public.are_codes(j jsonb) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j) <> 'array' then false
    else jsonb_array_length(j) <= 2 and not exists (select 1 from jsonb_array_elements(j) x where not public.is_code(x))
      and (select count(distinct x->>'kind') = count(*) from jsonb_array_elements(j) x) end
$$;

alter table public.lists drop constraint tag_needs_pickup;
alter table public.lists drop column home_address, drop column pickup_address;
alter table public.lists add column codes jsonb not null default '[]' constraint only_codes check (public.are_codes(codes));
alter table public.lists add constraint tag_needs_code check (not open_to_anyone or jsonb_array_length(codes) > 0);

create or replace function public.open_list(p_slug text, p_key text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.lists; lvl text;
begin
  select * into l from public.lists where slug = lower(p_slug);
  if not found then return null; end if;
  lvl := public.access_level(l, p_key);
  if lvl is null then return null; end if;
  return jsonb_build_object(
    'name', l.first_name, 'occasion', l.occasion, 'as', lvl, 'can_deliver', jsonb_array_length(l.codes) > 0,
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

-- the code is given only to someone who is holding a wish, never with the list
create or replace function public.hold_wish(p_slug text, p_key text, p_wish uuid, p_secret uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lists; w public.wishes; g public.gifts; lvl text;
begin
  select * into l from public.lists where slug = lower(p_slug);
  if not found then return jsonb_build_object('error', 'closed'); end if;
  lvl := public.access_level(l, p_key);
  if lvl is null then return jsonb_build_object('error', 'closed'); end if;
  if jsonb_array_length(l.codes) = 0 then return jsonb_build_object('error', 'no_code'); end if;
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
  return jsonb_build_object('gift', g.id, 'url', w.url, 'codes', l.codes, 'held_until', g.held_until);
end $$;

revoke execute on function public.is_code, public.are_codes from public, anon, authenticated;
grant execute on function public.is_code, public.are_codes to authenticated;   -- the checks run as the owner when she saves
