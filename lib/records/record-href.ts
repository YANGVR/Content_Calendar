import { partOf, type SeasonPart } from "@/lib/tmdb/season-parts";

// Where a record's row leads: its content page, opened on the 기수 or season
// the record belongs to instead of the content's first one.
export function recordContentHref(
  record: {
    content_id: string;
    season: number | null;
    episode: number | null;
    content: { season_count: number | null };
  },
  parts: SeasonPart[] | null,
) {
  const base = `/contents/${record.content_id}`;
  if (record.episode === null) return base;
  const part = parts ? partOf(parts, record.episode) : null;
  if (part) return `${base}?part=${part.number}`;
  if ((record.content.season_count ?? 1) > 1 && record.season !== null) {
    return `${base}?season=${record.season}`;
  }
  return base;
}

type ListedRecord = {
  season: number | null;
  episode: number | null;
  watched_on: string | null;
};

// Where a content's list row leads: the 기수 or season of what was watched last
// (latest viewing date, then the furthest episode), else the content page.
export function latestRecordHref(
  content: { id: string; season_count: number | null },
  records: ListedRecord[],
  parts: SeasonPart[] | null,
) {
  const rank = (r: ListedRecord) =>
    [r.watched_on ?? "", r.season ?? 0, r.episode ?? 0] as const;
  let latest: ListedRecord | null = null;
  for (const record of records) {
    if (!latest) {
      latest = record;
      continue;
    }
    const [date, season, episode] = rank(record);
    const [latestDate, latestSeason, latestEpisode] = rank(latest);
    const later =
      date !== latestDate
        ? date > latestDate
        : season !== latestSeason
          ? season > latestSeason
          : episode > latestEpisode;
    if (later) latest = record;
  }
  if (!latest) return `/contents/${content.id}`;
  return recordContentHref(
    { content_id: content.id, season: latest.season, episode: latest.episode, content },
    parts,
  );
}
