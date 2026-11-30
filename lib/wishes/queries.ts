import { CONTENT_COLUMNS, type Content } from "@/lib/contents/queries";
import { createClient } from "@/lib/supabase/server";
import { currentUserId } from "@/lib/supabase/user";

// Which wish lists a saved content is in, and whether it was already watched
// together (which rules out a couple wish).
export async function getWishState(contentId: string) {
  const supabase = await createClient();
  const mine = `requester_content_id.eq.${contentId},addressee_content_id.eq.${contentId}`;
  const [personal, couple, together] = await Promise.all([
    supabase
      .from("wishes")
      .select("id", { count: "exact", head: true })
      .eq("content_id", contentId),
    supabase.from("couple_wishes").select("id", { count: "exact", head: true }).or(mine),
    supabase.from("couple_records").select("id", { count: "exact", head: true }).or(mine),
  ]);
  const error = personal.error ?? couple.error ?? together.error;
  if (error) throw error;
  return {
    personal: !!personal.count,
    couple: !!couple.count,
    watchedTogether: !!together.count,
  };
}

// The user's wished contents, most recently added first.
export async function listMyWishes(): Promise<Content[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("wishes")
    .select(`content:contents!inner(${CONTENT_COLUMNS})`)
    .order("created_at", { ascending: false })
    .returns<{ content: Content }[]>();
  if (error) throw error;
  return data.map((row) => row.content);
}

// The couple's wished contents as the signed-in user's own rows, most recently
// added first.
export async function listCoupleWishes(): Promise<Content[]> {
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("couple_wishes")
    .select("requester_content_id, addressee_content_id")
    .order("created_at", { ascending: false })
    .returns<{ requester_content_id: string; addressee_content_id: string }[]>();
  if (error) throw error;
  if (rows.length === 0) return [];

  const ids = rows.flatMap((r) => [r.requester_content_id, r.addressee_content_id]);
  const { data: contents, error: contentError } = await supabase
    .from("contents")
    .select(CONTENT_COLUMNS)
    .eq("owner_id", await currentUserId())
    .in("id", ids)
    .returns<Content[]>();
  if (contentError) throw contentError;
  const mine = new Map(contents.map((c) => [c.id, c]));

  return rows.flatMap((r) => {
    const content = mine.get(r.requester_content_id) ?? mine.get(r.addressee_content_id);
    return content ? [content] : [];
  });
}
