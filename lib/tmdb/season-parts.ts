// Display-only seasons (기수) for anime that TMDB lists as one long season,
// taken from a community "Seasons" episode group. Records keep TMDB's own
// episode numbers; parts only change how episodes are grouped and labelled.

export type SeasonPart = { number: number; start: number; end: number };

// Seasons for titles whose TMDB "Seasons" episode group is missing or does
// not cover every episode. Keyed by TMDB series id; ranges are TMDB's own
// episode numbers.
export const MANUAL_PARTS: Record<number, SeasonPart[]> = {
  // 전생 귀족, 감정 스킬로 성공하다: 12 episodes per season.
  237150: [
    { number: 1, start: 1, end: 12 },
    { number: 2, start: 13, end: 24 },
    { number: 3, start: 25, end: 36 },
  ],
};

// Sub-parts of a 기수 (e.g. "Part 1" and "Part 2", two cours of one season),
// for the episode picker. Keyed by TMDB series id, then 기수 number; ranges are
// TMDB's own episode numbers and cover the whole 기수.
export type PartSection = { label: string; start: number; end: number };

export const PART_SECTIONS: Record<number, Record<number, PartSection[]>> = {
  // Re:Zero 2기 aired as two cours, 2020-07-08 to 2020-09-30 (13 episodes)
  // and 2021-01-06 to 2021-03-24 (12 episodes).
  65942: {
    2: [
      { label: "Part 1", start: 26, end: 38 },
      { label: "Part 2", start: 39, end: 50 },
    ],
  },
};

// The sections of a 기수 when they exactly cover it; null otherwise.
export function sectionsOf(seriesId: number, part: SeasonPart) {
  const sections = PART_SECTIONS[seriesId]?.[part.number];
  if (!sections || sections.length < 2) return null;
  let next = part.start;
  for (const section of sections) {
    if (section.start !== next) return null;
    next = section.end + 1;
  }
  return next - 1 === part.end ? sections : null;
}

type GroupEpisode = { season_number: number; episode_number: number };
type Group = { order: number; episodes: GroupEpisode[] };

// Builds parts from one episode group when it splits season 1's episodes
// 1..total into consecutive, non-overlapping ranges; null otherwise.
export function partsFromGroup(groups: Group[], total: number): SeasonPart[] | null {
  const ranges = groups
    .map((g) => g.episodes.filter((e) => e.season_number === 1).map((e) => e.episode_number))
    .filter((eps) => eps.length > 0)
    .map((eps) => ({ start: Math.min(...eps), end: Math.max(...eps), count: eps.length }))
    .sort((a, b) => a.start - b.start);
  if (ranges.length < 2) return null;

  let next = 1;
  for (const range of ranges) {
    if (range.start !== next || range.count !== range.end - range.start + 1) return null;
    next = range.end + 1;
  }
  if (next - 1 !== total) return null;

  return ranges.map((r, i) => ({ number: i + 1, start: r.start, end: r.end }));
}

export function partOf(parts: SeasonPart[], episode: number) {
  return parts.find((p) => episode >= p.start && episode <= p.end) ?? null;
}

// "2기 3화" for absolute episode 28 when 2기 covers 26–50.
export function partEpisodeLabel(parts: SeasonPart[], episode: number) {
  const part = partOf(parts, episode);
  return part ? `${part.number}기 ${episode - part.start + 1}화` : `${episode}화`;
}
