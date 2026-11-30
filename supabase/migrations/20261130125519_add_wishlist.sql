-- Wishlist (찜): titles to watch later. Personal wishes are visible to their
-- owner only; couple wishes are one shared list of the two partners. The first
-- watch record removes a wish.

-- 1) Personal wishes.
create table public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  content_id uuid not null references public.contents on delete cascade,
  created_at timestamptz not null default now(),

  constraint wishes_one_per_content unique (user_id, content_id)
);
create index wishes_content_idx on public.wishes (content_id);

alter table public.wishes enable row level security;
revoke all on public.wishes from anon, authenticated;
grant select, insert, delete on public.wishes to authenticated;

create policy "Users read their wishes"
  on public.wishes for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users wish for their unrecorded contents"
  on public.wishes for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.contents c
      where c.id = content_id and c.owner_id = (select auth.uid())
    )
    and not exists (
      select 1 from public.watch_records w
      where w.content_id = wishes.content_id and w.user_id = (select auth.uid())
    )
  );

create policy "Users remove their wishes"
  on public.wishes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- A TMDB row saved only for a wish must not reveal the wish: friends see the
-- same contents the app lists (hand-added, recorded or rated). The record check
-- goes through a definer helper: querying watch_records directly here would
-- recurse, since the watch_records insert policy reads contents.
create function private.has_viewable_records(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.watch_records w
    where w.content_id = target and private.can_view(w.user_id)
  );
$$;

revoke execute on function private.has_viewable_records(uuid) from public, anon;
grant execute on function private.has_viewable_records(uuid) to authenticated;

drop policy "Friends read public contents" on public.contents;
create policy "Friends read public contents"
  on public.contents for select
  to authenticated
  using (
    private.can_view(owner_id)
    and (
      source = 'custom'
      or rating is not null
      or review is not null
      or private.has_viewable_records(id)
    )
  );

-- 2) Couple wishes. Each side sees them under its own content row.
create table public.couple_wishes (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  requester_content_id uuid not null references public.contents on delete cascade,
  addressee_content_id uuid not null references public.contents on delete cascade,
  created_at timestamptz not null default now(),

  constraint couple_wishes_one_per_content unique (couple_id, requester_content_id)
);
create index couple_wishes_requester_content_idx on public.couple_wishes (requester_content_id);
create index couple_wishes_addressee_content_idx on public.couple_wishes (addressee_content_id);

alter table public.couple_wishes enable row level security;
revoke all on public.couple_wishes from anon, authenticated;
grant select, delete on public.couple_wishes to authenticated;

create policy "Partners read their couple wishes"
  on public.couple_wishes for select
  to authenticated
  using (couple_id = (select private.my_couple_id()));

create policy "Partners remove their couple wishes"
  on public.couple_wishes for delete
  to authenticated
  using (couple_id = (select private.my_couple_id()));

-- 3) The first record removes the wish.
create function private.remove_wish_on_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.wishes w
  where w.user_id = new.user_id and w.content_id = new.content_id;
  return new;
end;
$$;

create trigger watch_records_remove_wish
  after insert on public.watch_records
  for each row execute function private.remove_wish_on_record();

create function private.remove_couple_wish_on_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.couple_wishes w
  where w.couple_id = new.couple_id and w.requester_content_id = new.requester_content_id;
  return new;
end;
$$;

create trigger couple_records_remove_wish
  after insert on public.couple_records
  for each row execute function private.remove_couple_wish_on_record();

-- 4) The partner's copy of one of the caller's contents, created if missing.
--    Shared by couple records and couple wishes. Internal: callers check that
--    the content is the caller's and that partner is the caller's partner.
create function private.partner_content_id(mine public.contents, partner uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  origin uuid;
  theirs uuid;
begin
  select coalesce(
    (select o.origin_id from private.content_origins o where o.content_id = mine.id),
    mine.id
  ) into origin;

  if mine.source = 'tmdb' then
    select c.id into theirs from public.contents c
    where c.owner_id = partner
      and c.tmdb_type = mine.tmdb_type
      and c.tmdb_id = mine.tmdb_id
      and c.tmdb_season is not distinct from mine.tmdb_season;
  else
    select c.id into theirs from public.contents c
    left join private.content_origins o on o.content_id = c.id
    where c.owner_id = partner and c.source = 'custom'
      and coalesce(o.origin_id, c.id) = origin
    limit 1;
  end if;

  if theirs is null then
    insert into public.contents (
      owner_id, title, kind, episode_count, image_path, source,
      tmdb_type, tmdb_id, poster_path, season_count, tmdb_season
    )
    values (
      partner, mine.title, mine.kind, mine.episode_count, mine.image_path, mine.source,
      mine.tmdb_type, mine.tmdb_id, mine.poster_path, mine.season_count, mine.tmdb_season
    )
    returning id into theirs;
    if mine.source = 'custom' then
      insert into private.content_origins (content_id, origin_id) values (theirs, origin);
      -- Only images in the caller's own folder can be passed on.
      if split_part(mine.image_path, '/', 1) = (select auth.uid())::text then
        insert into private.shared_images (user_id, image_path)
        values (partner, mine.image_path)
        on conflict do nothing;
      end if;
    end if;
  end if;

  return theirs;
end;
$$;

create or replace function private.add_couple_records(p_content_id uuid, p_records jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  couple public.couples;
  partner uuid;
  mine public.contents;
  theirs uuid;
  req_content uuid;
  add_content uuid;
  item record;
  member record;
  shared_id uuid;
  personal_id uuid;
begin
  -- The row lock serializes concurrent shared writes of one couple.
  select * into couple from public.couples c
  where c.status = 'accepted' and me in (c.requester_id, c.addressee_id)
  for update;
  if not found then
    raise exception 'no partner';
  end if;
  partner := case when couple.requester_id = me then couple.addressee_id else couple.requester_id end;

  select * into mine from public.contents c where c.id = p_content_id and c.owner_id = me;
  if not found then
    raise exception 'content not found';
  end if;

  theirs := private.partner_content_id(mine, partner);

  req_content := case when couple.requester_id = me then mine.id else theirs end;
  add_content := case when couple.requester_id = me then theirs else mine.id end;

  perform set_config('app.couple_sync', 'on', true);

  for item in
    select * from jsonb_to_recordset(p_records)
      as x(season integer, episode integer, watched_on date, watched_precision text)
  loop
    select cr.id into shared_id from public.couple_records cr
    where cr.couple_id = couple.id
      and cr.requester_content_id = req_content
      and cr.season is not distinct from item.season
      and cr.episode is not distinct from item.episode;

    if shared_id is not null then
      -- Already in the couple list: this is a couple edit of its date.
      perform private.set_couple_record_date(shared_id, item.watched_on, item.watched_precision);
      continue;
    end if;

    insert into public.couple_records (
      couple_id, requester_content_id, addressee_content_id,
      season, episode, watched_on, watched_precision
    )
    values (
      couple.id, req_content, add_content,
      item.season, item.episode, item.watched_on, item.watched_precision
    )
    returning id into shared_id;

    for member in
      select * from (values (me, mine.id), (partner, theirs)) as m(user_id, content_id)
    loop
      select w.id into personal_id from public.watch_records w
      where w.content_id = member.content_id
        and w.season is not distinct from item.season
        and w.episode is not distinct from item.episode;

      if personal_id is not null then
        -- Their own earlier record keeps its date.
        insert into private.couple_record_links values (shared_id, member.user_id, personal_id, false);
      else
        insert into public.watch_records (
          user_id, content_id, season, episode, watched_on, watched_precision
        )
        values (
          member.user_id, member.content_id,
          item.season, item.episode, item.watched_on, item.watched_precision
        )
        returning id into personal_id;
        insert into private.couple_record_links values (shared_id, member.user_id, personal_id, true);
      end if;
    end loop;
  end loop;

  perform set_config('app.couple_sync', '', true);
end;
$$;

create function private.add_couple_wish(p_content_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  couple public.couples;
  partner uuid;
  mine public.contents;
  theirs uuid;
  req_content uuid;
begin
  select * into couple from public.couples c
  where c.status = 'accepted' and me in (c.requester_id, c.addressee_id)
  for update;
  if not found then
    raise exception 'no partner';
  end if;
  partner := case when couple.requester_id = me then couple.addressee_id else couple.requester_id end;

  select * into mine from public.contents c where c.id = p_content_id and c.owner_id = me;
  if not found then
    raise exception 'content not found';
  end if;

  theirs := private.partner_content_id(mine, partner);
  req_content := case when couple.requester_id = me then mine.id else theirs end;

  if exists (
    select 1 from public.couple_records r
    where r.couple_id = couple.id and r.requester_content_id = req_content
  ) then
    raise exception 'already watched together';
  end if;

  insert into public.couple_wishes (couple_id, requester_content_id, addressee_content_id)
  values (
    couple.id, req_content,
    case when couple.requester_id = me then theirs else mine.id end
  )
  on conflict (couple_id, requester_content_id) do nothing;
end;
$$;

create function public.add_couple_wish(p_content_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.add_couple_wish(p_content_id); $$;

revoke execute on function
  private.remove_wish_on_record(),
  private.remove_couple_wish_on_record(),
  private.partner_content_id(public.contents, uuid),
  private.add_couple_wish(uuid),
  public.add_couple_wish(uuid)
from public, anon, authenticated;

grant execute on function private.add_couple_wish(uuid), public.add_couple_wish(uuid)
to authenticated;
