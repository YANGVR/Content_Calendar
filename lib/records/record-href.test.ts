import { describe, expect, it } from "vitest";

import { latestRecordHref } from "./record-href";

const parts = [
  { number: 1, start: 1, end: 25 },
  { number: 2, start: 26, end: 50 },
];
const anime = { id: "a", season_count: 1 };
const drama = { id: "d", season_count: 5 };
const rec = (season: number | null, episode: number | null, watched_on: string | null) => ({
  season,
  episode,
  watched_on,
});

describe("latestRecordHref", () => {
  it("가장 최근에 본 회차의 기수로 간다", () => {
    const records = [rec(1, 3, "2026-01-01"), rec(1, 48, "2026-12-12")];
    expect(latestRecordHref(anime, records, parts)).toBe("/contents/a?part=2");
  });

  it("예전 기수를 나중에 다시 봤으면 그 기수로 간다", () => {
    const records = [rec(1, 48, "2026-01-01"), rec(1, 3, "2026-12-12")];
    expect(latestRecordHref(anime, records, parts)).toBe("/contents/a?part=1");
  });

  it("시즌이 여럿인 작품은 최근에 본 시즌으로 간다", () => {
    const records = [rec(1, 7, "2026-02-02"), rec(3, 1, "2026-03-03")];
    expect(latestRecordHref(drama, records, null)).toBe("/contents/d?season=3");
  });

  it("같은 날이거나 날짜가 없으면 더 뒤의 회차를 고른다", () => {
    expect(latestRecordHref(drama, [rec(2, 1, null), rec(1, 7, null)], null)).toBe(
      "/contents/d?season=2",
    );
    expect(
      latestRecordHref(anime, [rec(1, 30, "2026-05-05"), rec(1, 2, "2026-05-05")], parts),
    ).toBe("/contents/a?part=2");
  });

  it("기록이 없거나 영화면 작품 화면으로 간다", () => {
    expect(latestRecordHref(anime, [], parts)).toBe("/contents/a");
    expect(
      latestRecordHref({ id: "m", season_count: null }, [rec(null, null, "2026-01-01")], null),
    ).toBe("/contents/m");
  });
});
