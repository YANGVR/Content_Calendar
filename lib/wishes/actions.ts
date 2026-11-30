"use server";

import { revalidatePath } from "next/cache";

import type { RatingTarget } from "@/lib/contents/actions";
import { ensureTmdbContent, findMyTmdbContent } from "@/lib/contents/tmdb-content";
import { createClient } from "@/lib/supabase/server";

export type WishScope = "personal" | "couple";
export type WishFormState = { error?: string };

// Adds or removes a wish. A TMDB title is saved as the user's content at the
// moment it is first wished.
export async function setWish(
  target: RatingTarget,
  scope: WishScope,
  wished: boolean,
): Promise<WishFormState> {
  let contentId: string | undefined;
  if ("contentId" in target) {
    contentId = target.contentId;
  } else {
    const { type, id, season } = target.tmdb;
    const saved = wished
      ? await ensureTmdbContent(type, id, season)
      : await findMyTmdbContent(type, id, season);
    contentId = saved?.id;
  }
  if (!contentId) {
    return { error: "이 작품은 아직 찜할 수 없어요. TMDB에 회차 정보가 없을 수 있어요." };
  }

  const supabase = await createClient();
  let failed;
  if (scope === "personal") {
    const { error } = wished
      ? await supabase.from("wishes").insert({ content_id: contentId })
      : await supabase.from("wishes").delete().eq("content_id", contentId);
    // Already wished is the state asked for.
    failed = error?.code === "23505" ? null : error;
  } else {
    const { error } = wished
      ? await supabase.rpc("add_couple_wish", { p_content_id: contentId })
      : await supabase
          .from("couple_wishes")
          .delete()
          .or(`requester_content_id.eq.${contentId},addressee_content_id.eq.${contentId}`);
    failed = error;
  }
  if (failed) return { error: `찜을 바꾸지 못했습니다. (${failed.message})` };

  revalidatePath("/", "layout");
  return {};
}
