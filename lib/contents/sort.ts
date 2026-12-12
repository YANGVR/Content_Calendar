type Watched = { watch_records: { watched_on: string | null }[] };

// A content's latest viewing date ("YYYY-MM-DD"), or null when no record has one.
export function lastWatchedOn(content: Watched) {
  let latest: string | null = null;
  for (const record of content.watch_records) {
    if (record.watched_on && (latest === null || record.watched_on > latest)) {
      latest = record.watched_on;
    }
  }
  return latest;
}

// Most recently watched first: by each content's latest viewing date. Contents
// with no dated record come after, keeping their given (newest added first)
// order, as does any tie.
export function sortByLastWatched<T extends Watched>(contents: T[]) {
  const key = (content: T) => lastWatchedOn(content) ?? "";
  // Array.prototype.sort is stable, so ties keep the incoming order.
  return [...contents].sort((a, b) => key(b).localeCompare(key(a)));
}

// Groups contents by the year they were last watched, newest year first; the
// contents with no viewing date form a last group (year null). Order inside a
// group is kept.
export function groupByLastWatchedYear<T extends Watched>(contents: T[]) {
  const groups = new Map<string | null, T[]>();
  for (const content of sortByLastWatched(contents)) {
    const year = lastWatchedOn(content)?.slice(0, 4) ?? null;
    groups.set(year, [...(groups.get(year) ?? []), content]);
  }
  return [...groups.entries()].map(([year, items]) => ({ year, items }));
}
