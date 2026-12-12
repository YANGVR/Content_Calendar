import { describe, expect, it } from "vitest";

import { groupByLastWatchedYear, lastWatchedOn, sortByLastWatched } from "./sort";

const content = (id: string, ...dates: (string | null)[]) => ({
  id,
  watch_records: dates.map((watched_on) => ({ watched_on })),
});

describe("sortByLastWatched", () => {
  it("가장 최근에 본 작품이 위로 온다", () => {
    const sorted = sortByLastWatched([
      content("old", "2026-01-01"),
      content("new", "2026-12-01"),
      content("mid", "2026-06-01"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["new", "mid", "old"]);
  });

  it("한 작품의 여러 기록 중 가장 늦은 시청일을 기준으로 한다", () => {
    const sorted = sortByLastWatched([
      content("a", "2026-12-05", "2026-01-01"),
      content("b", "2026-12-01", "2026-12-02"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("시청일이 없거나 기록이 없는 작품은 아래로 가고 원래 순서를 지킨다", () => {
    const sorted = sortByLastWatched([
      content("none-1"),
      content("undated", null),
      content("watched", "2020-01-01"),
      content("none-2"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["watched", "none-1", "undated", "none-2"]);
  });

  it("시청일이 같으면 원래 순서를 지킨다", () => {
    const sorted = sortByLastWatched([content("x", "2026-03-03"), content("y", "2026-03-03")]);
    expect(sorted.map((c) => c.id)).toEqual(["x", "y"]);
  });

  it("받은 배열을 바꾸지 않는다", () => {
    const input = [content("a", "2026-01-01"), content("b", "2026-02-01")];
    sortByLastWatched(input);
    expect(input.map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("lastWatchedOn", () => {
  it("가장 늦은 시청일을 돌려주고, 날짜가 없으면 null이다", () => {
    expect(lastWatchedOn(content("a", "2026-01-01", null, "2026-05-05"))).toBe("2026-05-05");
    expect(lastWatchedOn(content("b", null))).toBeNull();
    expect(lastWatchedOn(content("c"))).toBeNull();
  });
});

describe("groupByLastWatchedYear", () => {
  it("가장 최근에 본 해로 묶고 최신 해부터, 날짜 없는 작품은 맨 뒤에 둔다", () => {
    const groups = groupByLastWatchedYear([
      content("none"),
      content("y2025", "2025-03-03"),
      content("y2026-a", "2026-01-01"),
      content("multi", "2024-01-01", "2026-06-06"),
      content("undated", null),
    ]);
    expect(groups.map((g) => [g.year, g.items.map((c) => c.id)])).toEqual([
      ["2026", ["multi", "y2026-a"]],
      ["2025", ["y2025"]],
      [null, ["none", "undated"]],
    ]);
  });

  it("작품이 없으면 묶음도 없다", () => {
    expect(groupByLastWatchedYear([])).toEqual([]);
  });
});
