-- "unique nulls not distinct" over the TMDB identity also matched hand-added
-- contents, whose TMDB columns are all null, so each user could have only one.
-- custom_key is each hand-added row's own id (null for TMDB rows), which makes
-- hand-added rows distinct while TMDB rows keep one per title or season.

alter table public.contents
  add column custom_key uuid
    generated always as (case when source = 'custom' then id end) stored,
  drop constraint contents_owner_tmdb_unique,
  add constraint contents_owner_tmdb_unique
    unique nulls not distinct (owner_id, tmdb_type, tmdb_id, tmdb_season, custom_key);
