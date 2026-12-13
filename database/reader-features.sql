create table if not exists public.news_post_tags (
  post_id bigint not null references public.news_posts(id) on delete cascade,
  tag text not null check (tag = btrim(tag) and char_length(tag) between 1 and 40 and tag !~ '[[:cntrl:]]'),
  tag_key text generated always as (lower(tag)) stored,
  primary key (post_id, tag_key)
);

create index if not exists news_post_tags_tag_key_idx on public.news_post_tags (tag_key, post_id);

create index if not exists news_posts_reader_search_idx
on public.news_posts using gin (
  to_tsvector('simple', coalesce(title_en, '') || ' ' || coalesce(title_ur, '') || ' '
    || coalesce(excerpt_en, '') || ' ' || coalesce(excerpt_ur, '') || ' ' || coalesce(category, ''))
)
where is_published = true;

alter table public.news_post_tags enable row level security;
grant select on public.news_post_tags to anon, authenticated;

drop policy if exists "Published story tags are public" on public.news_post_tags;
create policy "Published story tags are public"
on public.news_post_tags for select to anon, authenticated
using (exists (
  select 1 from public.news_posts p
  where p.id = post_id and p.is_published = true
));

create table if not exists public.reader_story_views (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.news_posts(id) on delete cascade,
  viewer_hash text not null check (viewer_hash ~ '^[0-9a-f]{64}$'),
  viewed_at timestamptz not null default now(),
  viewed_on date not null default ((now() at time zone 'UTC')::date),
  unique (post_id, viewer_hash, viewed_on)
);

create index if not exists reader_story_views_viewed_at_post_idx
on public.reader_story_views (viewed_at desc, post_id);

alter table public.reader_story_views enable row level security;
revoke all on public.reader_story_views from public, anon, authenticated;

create or replace function public.search_news(p_query text, p_tag text default null, p_limit integer default 20)
returns table (
  id bigint, category text, title_en text, title_ur text, excerpt_en text, excerpt_ur text,
  image_url text, source_name text, source_url text, published_on date, daily_rank integer,
  updated_at timestamptz, tags text[]
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select p.id, p.category, p.title_en, p.title_ur, p.excerpt_en, p.excerpt_ur,
    p.image_url, p.source_name, p.source_url, p.published_on, p.daily_rank,
    p.updated_at, coalesce(t.tags, array[]::text[])
  from public.news_posts p
  left join lateral (
    select array_agg(tag.tag order by tag.tag_key) as tags
    from public.news_post_tags tag
    where tag.post_id = p.id
  ) t on true
  where p.is_published = true
    and (nullif(btrim(coalesce(p_query, '')), '') is not null
      or nullif(btrim(coalesce(p_tag, '')), '') is not null)
    and (nullif(btrim(coalesce(p_query, '')), '') is null
      or to_tsvector('simple', coalesce(p.title_en, '') || ' ' || coalesce(p.title_ur, '') || ' '
        || coalesce(p.excerpt_en, '') || ' ' || coalesce(p.excerpt_ur, '') || ' '
        || coalesce(p.category, '')) @@ plainto_tsquery('simple', btrim(p_query))
      or position(lower(btrim(p_query)) in lower(array_to_string(t.tags, ' '))) > 0)
    and (nullif(btrim(coalesce(p_tag, '')), '') is null
      or exists (
        select 1 from public.news_post_tags match_tag
        where match_tag.post_id = p.id and match_tag.tag_key = lower(btrim(p_tag))
      ))
  order by case
      when nullif(btrim(coalesce(p_query, '')), '') is not null
        and position(lower(btrim(p_query)) in lower(concat_ws(' ', p.title_en, p.title_ur))) > 0
      then 0 else 1
    end,
    p.published_on desc, p.daily_rank asc, p.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$function$;

create or replace function public.related_news(p_story_id bigint, p_limit integer default 4)
returns table (
  id bigint, category text, title_en text, title_ur text, excerpt_en text, excerpt_ur text,
  image_url text, source_name text, source_url text, published_on date, daily_rank integer,
  updated_at timestamptz, tags text[], relevance_score bigint
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  with source_story as (
    select p.* from public.news_posts p
    where p.id = p_story_id and p.is_published = true
  ),
  source_tags as (
    select tag_key from public.news_post_tags where post_id = p_story_id
  ),
  source_words as (
    select distinct word
    from source_story s,
      regexp_split_to_table(lower(concat_ws(' ', s.title_en, s.title_ur, s.excerpt_en, s.excerpt_ur)), '[^[:alnum:]؀-ۿ]+') words(word)
    where char_length(word) >= 3
      and word not in ('the','and','for','with','from','that','this','was','are','has','have','will','into','پاکستان','کے','کی','کا','میں','اور','ہے')
  ),
  candidate_words as (
    select p.id, distinct_word.word
    from public.news_posts p,
      regexp_split_to_table(lower(concat_ws(' ', p.title_en, p.title_ur, p.excerpt_en, p.excerpt_ur)), '[^[:alnum:]؀-ۿ]+') distinct_word(word)
    where p.is_published = true and p.id <> p_story_id and char_length(distinct_word.word) >= 3
    group by p.id, distinct_word.word
  ),
  ranked as (
    select p.*,
      (case when p.category = source.category then 3 else 0 end)
      + (select count(*) * 5 from public.news_post_tags candidate_tag
          join source_tags using (tag_key) where candidate_tag.post_id = p.id)
      + (select count(*) from source_words sw join candidate_words cw on cw.word = sw.word where cw.id = p.id)
        as relevance_score
    from public.news_posts p cross join source_story source
    where p.is_published = true and p.id <> p_story_id
  )
  select r.id, r.category, r.title_en, r.title_ur, r.excerpt_en, r.excerpt_ur,
    r.image_url, r.source_name, r.source_url, r.published_on, r.daily_rank,
    r.updated_at, coalesce(t.tags, array[]::text[]), r.relevance_score
  from ranked r
  left join lateral (
    select array_agg(tag.tag order by tag.tag_key) as tags
    from public.news_post_tags tag
    where tag.post_id = r.id
  ) t on true
  where r.relevance_score > 0
  order by r.relevance_score desc, r.published_on desc, r.daily_rank asc
  limit greatest(1, least(coalesce(p_limit, 4), 4));
$function$;

create or replace function public.record_reader_story_view(p_story_id bigint, p_viewer_hash text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if p_viewer_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid viewer identifier';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_story_id::text), hashtext(p_viewer_hash));
  if not exists (
    select 1 from public.news_posts p where p.id = p_story_id and p.is_published = true
  ) then
    return false;
  end if;
  if exists (
    select 1 from public.reader_story_views v
    where v.post_id = p_story_id and v.viewer_hash = p_viewer_hash
      and v.viewed_at > now() - interval '30 minutes'
  ) then
    return false;
  end if;
  insert into public.reader_story_views (post_id, viewer_hash)
  values (p_story_id, p_viewer_hash)
  on conflict (post_id, viewer_hash, viewed_on) do nothing;
  return found;
end;
$function$;

create or replace function public.most_read_news(p_period text default '24h', p_limit integer default 5)
returns table (
  id bigint, category text, title_en text, title_ur text, excerpt_en text, excerpt_ur text,
  image_url text, source_name text, source_url text, published_on date, daily_rank integer,
  updated_at timestamptz, tags text[], view_count bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_since timestamptz;
begin
  if p_period is null or p_period not in ('24h', '7d', 'all') then
    raise exception 'Use period=24h, 7d, or all';
  end if;
  v_since := case p_period
    when '24h' then now() - interval '24 hours'
    when '7d' then now() - interval '7 days'
    else '-infinity'::timestamptz
  end;
  return query
    select p.id, p.category, p.title_en, p.title_ur, p.excerpt_en, p.excerpt_ur,
      p.image_url, p.source_name, p.source_url, p.published_on, p.daily_rank,
      p.updated_at, coalesce(t.tags, array[]::text[]), count(v.id)
    from public.news_posts p
    join public.reader_story_views v on v.post_id = p.id and v.viewed_at >= v_since
    left join lateral (
      select array_agg(tag.tag order by tag.tag_key) as tags
      from public.news_post_tags tag
      where tag.post_id = p.id
    ) t on true
    where p.is_published = true
    group by p.id, t.tags
    order by count(v.id) desc, p.published_on desc, p.daily_rank asc
    limit greatest(1, least(coalesce(p_limit, 5), 10));
end;
$function$;

create or replace function public.replace_news_post_tags(p_post_id bigint, p_tags text[])
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if p_tags is null then
    raise exception 'Tags must be an array';
  end if;
  if cardinality(p_tags) > 10 or exists (
    select 1 from unnest(p_tags) supplied(tag)
    where supplied.tag is null
      or char_length(btrim(supplied.tag)) not between 1 and 40
      or btrim(supplied.tag) ~ '[[:cntrl:]]'
  ) then
    raise exception 'Use up to 10 valid tags, each no longer than 40 characters';
  end if;
  if not exists (select 1 from public.news_posts where id = p_post_id and is_published = true) then
    raise exception 'Published story not found';
  end if;
  delete from public.news_post_tags where post_id = p_post_id;
  insert into public.news_post_tags (post_id, tag)
  select p_post_id, min(btrim(supplied.tag))
  from unnest(p_tags) supplied(tag)
  group by lower(btrim(supplied.tag));
end;
$function$;

revoke all on function public.search_news(text, text, integer) from public;
revoke all on function public.related_news(bigint, integer) from public;
revoke all on function public.record_reader_story_view(bigint, text) from public, anon, authenticated;
revoke all on function public.most_read_news(text, integer) from public;
revoke all on function public.replace_news_post_tags(bigint, text[]) from public, anon, authenticated;

grant execute on function public.search_news(text, text, integer) to anon, authenticated;
grant execute on function public.related_news(bigint, integer) to anon, authenticated;
grant execute on function public.most_read_news(text, integer) to anon, authenticated;
grant execute on function public.record_reader_story_view(bigint, text) to service_role;
grant execute on function public.replace_news_post_tags(bigint, text[]) to service_role;
