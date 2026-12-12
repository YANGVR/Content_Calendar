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
