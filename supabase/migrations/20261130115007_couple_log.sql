-- Couples: two accepted friends who record what they watched together. A
-- "together" record shows up in the couple's shared list and in both
-- members' personal records. All shared writes go through the functions below;
-- neither member gets direct write access to the other's rows.

-- 1) Couple requests. Pending until the addressee accepts.
create table public.couples (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references auth.users on delete cascade,
  addressee_id uuid not null references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),

  constraint couples_not_self check (requester_id <> addressee_id)
);

create unique index couples_pair_idx on public.couples
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index couples_requester_idx on public.couples (requester_id);
create index couples_addressee_idx on public.couples (addressee_id);

-- One accepted couple per person: the primary key enforces it.
create table private.couple_members (
  user_id uuid primary key references auth.users on delete cascade,
  couple_id uuid not null references public.couples on delete cascade
);
create index couple_members_couple_idx on private.couple_members (couple_id);

-- 2) Records watched together. Each side sees them under its own content row.
create table public.couple_records (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  requester_content_id uuid not null references public.contents on delete cascade,
  addressee_content_id uuid not null references public.contents on delete cascade,
  season integer check (season >= 1),
  episode integer check (episode >= 1),
  watched_on date,
  watched_precision text not null default 'day'
    check (watched_precision in ('day', 'year')),
  created_at timestamptz not null default now(),

  constraint couple_records_year_precision_is_jan_1 check (
    watched_precision = 'day'
    or (watched_on is not null and extract(month from watched_on) = 1 and extract(day from watched_on) = 1)
  ),
  constraint couple_records_one_per_episode
    unique nulls not distinct (couple_id, requester_content_id, season, episode)
);
create index couple_records_requester_content_idx on public.couple_records (requester_content_id);
create index couple_records_addressee_content_idx on public.couple_records (addressee_content_id);

-- The personal records behind a couple record. created_here marks the ones the
-- couple record created: only those follow couple edits and deletes.
create table private.couple_record_links (
  couple_record_id uuid not null references public.couple_records on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  watch_record_id uuid not null references public.watch_records on delete cascade,
  created_here boolean not null,
  primary key (couple_record_id, user_id)
);
create index couple_record_links_record_idx on private.couple_record_links (watch_record_id);
create index couple_record_links_user_idx on private.couple_record_links (user_id);

-- A hand-added content copied to a partner keeps the id of the original, so
-- later records find the same copy. Not client-writable.
create table private.content_origins (
  content_id uuid primary key references public.contents on delete cascade,
  origin_id uuid not null
);
create index content_origins_origin_idx on private.content_origins (origin_id);

-- Thumbnails a user may read because a content was copied to them.
create table private.shared_images (
  user_id uuid not null references auth.users on delete cascade,
  image_path text not null,
  primary key (user_id, image_path)
);

alter table private.couple_members enable row level security;
alter table private.couple_record_links enable row level security;
alter table private.content_origins enable row level security;
alter table private.shared_images enable row level security;
revoke all on private.couple_members, private.couple_record_links,
  private.content_origins, private.shared_images from anon, authenticated;

-- 3) Policy helpers. Each one answers only about the calling user.
create function private.is_friend(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and (
        (f.requester_id = (select auth.uid()) and f.addressee_id = other)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = other)
      )
  );
$$;

-- Whether the caller, or one of the caller's friends, already has a partner.
create function private.has_partner(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (target = (select auth.uid()) or private.is_friend(target))
    and exists (select 1 from private.couple_members m where m.user_id = target);
$$;

create function private.my_couple_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.couple_id from private.couple_members m where m.user_id = (select auth.uid());
$$;

create function private.has_shared_image(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.shared_images s
    where s.user_id = (select auth.uid()) and s.image_path = path
  );
$$;

alter table public.couples enable row level security;
revoke all on public.couples from anon, authenticated;
grant select, insert, delete on public.couples to authenticated;
grant update (status) on public.couples to authenticated;

create policy "Members see their couple requests"
  on public.couples for select
  to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

create policy "Users ask a friend to be their partner"
  on public.couples for insert
  to authenticated
  with check (
    (select auth.uid()) = requester_id
    and status = 'pending'
    and private.is_friend(addressee_id)
    and not private.has_partner((select auth.uid()))
    and not private.has_partner(addressee_id)
  );

create policy "Addressees accept couple requests"
  on public.couples for update
  to authenticated
  using ((select auth.uid()) = addressee_id and status = 'pending')
  with check ((select auth.uid()) = addressee_id and status = 'accepted');

create policy "Members remove couples"
  on public.couples for delete
  to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

alter table public.couple_records enable row level security;
revoke all on public.couple_records from anon, authenticated;
grant select on public.couple_records to authenticated;

create policy "Partners read their couple records"
  on public.couple_records for select
  to authenticated
  using (couple_id = (select private.my_couple_id()));

create policy "Users read images of contents copied to them"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'content-images' and private.has_shared_image(name));

-- 4) Accepting makes both members partners and drops their other requests.
create function private.on_couple_accepted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.couple_members (user_id, couple_id)
  values (new.requester_id, new.id), (new.addressee_id, new.id);

  delete from public.couples c
  where c.id <> new.id
    and c.status = 'pending'
    and (
      c.requester_id in (new.requester_id, new.addressee_id)
      or c.addressee_id in (new.requester_id, new.addressee_id)
    );
  return new;
end;
$$;

create trigger couples_accepted
  after update of status on public.couples
  for each row when (old.status = 'pending' and new.status = 'accepted')
  execute function private.on_couple_accepted();

-- Ending a friendship ends the couple too.
create function private.on_friendship_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.couples c
  where least(c.requester_id, c.addressee_id) = least(old.requester_id, old.addressee_id)
    and greatest(c.requester_id, c.addressee_id) = greatest(old.requester_id, old.addressee_id);
  return old;
end;
$$;

create trigger friendships_end_couple
  after delete on public.friendships
  for each row execute function private.on_friendship_removed();

-- 5) Editing or deleting a personal record outside the couple functions takes
--    that episode out of the couple list; the other member's record stays.
create function private.detach_couple_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.couple_sync', true), '') <> 'on' then
    delete from public.couple_records cr
    where cr.id in (
      select l.couple_record_id from private.couple_record_links l
      where l.watch_record_id = old.id
    );
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger watch_records_detach_on_delete
  before delete on public.watch_records
  for each row execute function private.detach_couple_record();

create trigger watch_records_detach_on_update
  after update on public.watch_records
  for each row
  when (
    (old.content_id, old.season, old.episode, old.watched_on, old.watched_precision)
    is distinct from
    (new.content_id, new.season, new.episode, new.watched_on, new.watched_precision)
  )
  execute function private.detach_couple_record();

-- 6) Shared writes. p_records: [{season, episode, watched_on, watched_precision}].
create function private.add_couple_records(p_content_id uuid, p_records jsonb)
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
  origin uuid;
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
      if split_part(mine.image_path, '/', 1) = me::text then
        insert into private.shared_images (user_id, image_path)
        values (partner, mine.image_path)
        on conflict do nothing;
      end if;
    end if;
  end if;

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

-- Internal: sets a couple record's date and that of the personal records it
-- created. Callers check membership and set app.couple_sync.
create function private.set_couple_record_date(p_id uuid, p_watched_on date, p_precision text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.couple_records
  set watched_on = p_watched_on, watched_precision = p_precision
  where id = p_id;

  update public.watch_records w
  set watched_on = p_watched_on, watched_precision = p_precision
  from private.couple_record_links l
  where l.couple_record_id = p_id and l.watch_record_id = w.id and l.created_here;
$$;

create function private.update_couple_record(p_id uuid, p_watched_on date, p_precision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.couple_records cr
  where cr.id = p_id and cr.couple_id = private.my_couple_id()
  for update;
  if not found then
    raise exception 'couple record not found';
  end if;
  perform set_config('app.couple_sync', 'on', true);
  perform private.set_couple_record_date(p_id, p_watched_on, p_precision);
  perform set_config('app.couple_sync', '', true);
end;
$$;

create function private.delete_couple_record(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.couple_records cr
  where cr.id = p_id and cr.couple_id = private.my_couple_id()
  for update;
  if not found then
    raise exception 'couple record not found';
  end if;
  perform set_config('app.couple_sync', 'on', true);
  delete from public.watch_records w
  using private.couple_record_links l
  where l.couple_record_id = p_id and l.watch_record_id = w.id and l.created_here;
  delete from public.couple_records where id = p_id;
  perform set_config('app.couple_sync', '', true);
end;
$$;

-- Data API entry points; the privileged bodies stay in the private schema.
create function public.add_couple_records(p_content_id uuid, p_records jsonb)
returns void language sql security invoker set search_path = ''
as $$ select private.add_couple_records(p_content_id, p_records); $$;

create function public.update_couple_record(p_id uuid, p_watched_on date, p_precision text)
returns void language sql security invoker set search_path = ''
as $$ select private.update_couple_record(p_id, p_watched_on, p_precision); $$;

create function public.delete_couple_record(p_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.delete_couple_record(p_id); $$;

revoke execute on function
  private.is_friend(uuid),
  private.has_partner(uuid),
  private.my_couple_id(),
  private.has_shared_image(text),
  private.on_couple_accepted(),
  private.on_friendship_removed(),
  private.detach_couple_record(),
  private.set_couple_record_date(uuid, date, text),
  private.add_couple_records(uuid, jsonb),
  private.update_couple_record(uuid, date, text),
  private.delete_couple_record(uuid),
  public.add_couple_records(uuid, jsonb),
  public.update_couple_record(uuid, date, text),
  public.delete_couple_record(uuid)
from public, anon, authenticated;

grant execute on function
  private.is_friend(uuid),
  private.has_partner(uuid),
  private.my_couple_id(),
  private.has_shared_image(text),
  private.add_couple_records(uuid, jsonb),
  private.update_couple_record(uuid, date, text),
  private.delete_couple_record(uuid),
  public.add_couple_records(uuid, jsonb),
  public.update_couple_record(uuid, date, text),
  public.delete_couple_record(uuid)
to authenticated;
