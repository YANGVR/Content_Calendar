import { isIsoDate, todayInKorea, type WatchedPrecision } from "./dates";

export type Watched = { watched_on: string | null; watched_precision: WatchedPrecision };

// Reads the date field: a full date, just a year, or none ("기타").
export function readWatched(formData: FormData): Watched | undefined {
  const mode = String(formData.get("date_mode") ?? "day");
  if (mode === "none") return { watched_on: null, watched_precision: "day" };
  if (mode === "year") {
    const year = Number(formData.get("watched_year"));
    const thisYear = Number(todayInKorea().slice(0, 4));
    if (!Number.isInteger(year) || year < 1900 || year > thisYear) return undefined;
    return { watched_on: `${year}-01-01`, watched_precision: "year" };
  }
  const date = String(formData.get("watched_on") ?? "");
  return isIsoDate(date) ? { watched_on: date, watched_precision: "day" } : undefined;
}

export const DATE_ERROR = "시청일이나 연도를 입력하거나 '기타'를 선택해 주세요.";
