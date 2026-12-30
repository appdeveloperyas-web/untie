-- The numbers behind the case study. Paste one block at a time into the Supabase SQL editor.

-- 1. The funnel, week by week
select date_trunc('week', day)::date as week,
  sum(n) filter (where event like 'open_%') as list_opens, sum(n) filter (where event = 'hold') as started_buying, sum(n) filter (where event like 'ribbon_%') as ribbons,
  round(100.0 * sum(n) filter (where event like 'ribbon_%') / nullif(sum(n) filter (where event = 'hold'), 0), 1) as start_to_ribbon_pct,
  round(100.0 * sum(n) filter (where event like 'ribbon_%') / nullif(sum(n) filter (where event like 'open_%'), 0), 1) as open_to_ribbon_pct
from public.daily_counts group by 1 order by 1;

-- 2. Friends or strangers: does the tag work?
select event, sum(n) from public.daily_counts where event ~ 'friend|stranger' group by 1 order by 1;

-- 3. New lists per week, and how many reach three wishes within seven days
select date_trunc('week', l.created_at)::date as week, count(*) as new_lists,
  count(*) filter (where (select count(*) from public.wishes w where w.list_id = l.id and w.created_at < l.created_at + interval '7 days') >= 3) as with_three_wishes
from public.lists l group by 1 order by 1;

-- 4. How long from buying to untying
select percentile_cont(0.5) within group (order by untied_at - bought_at) as median_wait, count(*) from public.gifts where state = 'untied';

-- 5. How often the shop page gave us a photo and a price
select count(*) as wishes, round(100.0 * avg((photo_url is not null)::int), 1) as with_photo_pct, round(100.0 * avg((price is not null)::int), 1) as with_price_pct from public.wishes where not removed;

-- 6. Reported notes: look at these every day, and answer within 24 hours
select id, list_id, note, from_name, reported_at from public.gifts where reported_at is not null order by reported_at desc;

-- 7. How gifts travel: to her home, to a pickup code, by hand, or as a gift card
select event, sum(n) from public.daily_counts where event like 'way_%' group by 1 order by 2 desc;

-- 8. What people choose for friends and for everyone else
select count(*) as lists, count(*) filter (where exists (select 1 from public.devices d where d.owner = l.owner)) as with_messages_on,
  count(*) filter (where home is not null and (rules->'friend'->>'home')::boolean) as home_shown_to_friends, count(*) filter (where open_to_anyone and home is not null and (rules->'stranger'->>'home')::boolean) as home_shown_to_everyone,
  count(*) filter (where (rules->'friend'->>'surprise')::boolean or (rules->'stranger'->>'surprise')::boolean) as wants_a_surprise from public.lists l;
