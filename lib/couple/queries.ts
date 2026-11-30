import { CONTENT_COLUMNS, type Content } from "@/lib/contents/queries";
import { listFriendships, type FriendProfile } from "@/lib/friends/queries";
import type { WatchRecord } from "@/lib/records/queries";
import { createClient } from "@/lib/supabase/server";
import { currentUserId } from "@/lib/supabase/user";

type CoupleRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
};

export type CoupleRequest = { id: string; other: FriendProfile };

// The user's partner, or the pending couple requests and the friends who can
// still be asked. Couples only exist between friends, so profiles come from
// the friend list.
export async function getCoupleState() {
  const supabase = await createClient();
  const [me, { friends }, { data: rows, error }] = await Promise.all([
    currentUserId(),
    listFriendships(),
    supabase
      .from("couples")
      .select("id, requester_id, addressee_id, status")
      .returns<CoupleRow[]>(),
  ]);
  if (error) throw error;

  const byId = new Map(friends.map((f) => [f.other.id, f.other]));
  const requests = rows.flatMap((row) => {
    const outgoing = row.requester_id === me;
    const other = byId.get(outgoing ? row.addressee_id : row.requester_id);
    return other ? [{ id: row.id, other, outgoing, status: row.status }] : [];
  });
  const asked = new Set(requests.map((r) => r.other.id));

  return {
    couple: requests.find((r) => r.status === "accepted") ?? null,
    incoming: requests.filter((r) => r.status === "pending" && !r.outgoing),
    outgoing: requests.filter((r) => r.status === "pending" && r.outgoing),
    candidates: friends.map((f) => f.other).filter((p) => !asked.has(p.id)),
  };
}

export async function getPartner() {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("couples")
    .select("id", { count: "exact", head: true })
    .eq("status", "accepted");
  if (error) throw error;
  if (!count) return null;
  return (await getCoupleState()).couple?.other ?? null;
}

type CoupleRecordRow = Omit<WatchRecord, "content_id" | "content"> & {
  requester_content_id: string;
  addressee_content_id: string;
};

// Records watched together, newest first, shaped like personal records: the
// content is the signed-in user's own row, and id is the couple record's.
export async function listCoupleRecords(): Promise<WatchRecord[]> {
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("couple_records")
    .select(
      "id, season, episode, watched_on, watched_precision, requester_content_id, addressee_content_id",
    )
    .order("watched_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("season", { ascending: false, nullsFirst: false })
    .order("episode", { ascending: false, nullsFirst: false })
    .returns<CoupleRecordRow[]>();
  if (error) throw error;
  if (rows.length === 0) return [];

  const ids = [...new Set(rows.flatMap((r) => [r.requester_content_id, r.addressee_content_id]))];
  const { data: contents, error: contentError } = await supabase
    .from("contents")
    .select(CONTENT_COLUMNS)
    .eq("owner_id", await currentUserId())
    .in("id", ids)
    .returns<Content[]>();
  if (contentError) throw contentError;
  const mine = new Map(contents.map((c) => [c.id, c]));

  return rows.flatMap(({ requester_content_id, addressee_content_id, ...record }) => {
    const content = mine.get(requester_content_id) ?? mine.get(addressee_content_id);
    return content ? [{ ...record, content_id: content.id, content }] : [];
  });
}
