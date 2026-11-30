"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { RecordFormState } from "@/lib/records/actions";
import { DATE_ERROR, readWatched } from "@/lib/records/watched-input";
import { createClient } from "@/lib/supabase/server";

// A couple change can add or remove personal records too.
function revalidateCoupleViews() {
  revalidatePath("/", "layout");
}

export async function requestPartner(friendId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("couples").insert({ addressee_id: friendId });
  revalidateCoupleViews();
  // Rejected when either side already has a partner or a request is pending.
  if (error) redirect("/couple?failed=request");
}

export async function acceptPartner(coupleId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("couples")
    .update({ status: "accepted" })
    .eq("id", coupleId);
  revalidateCoupleViews();
  if (error) redirect("/couple?failed=accept");
}

// Rejects or cancels a request, or ends the couple: all delete the row.
export async function removeCouple(coupleId: string) {
  const supabase = await createClient();
  await supabase.from("couples").delete().eq("id", coupleId);
  revalidateCoupleViews();
}

export async function updateCoupleRecord(
  recordId: string,
  _prev: RecordFormState,
  formData: FormData,
): Promise<RecordFormState> {
  const watched = readWatched(formData);
  if (watched === undefined) return { error: DATE_ERROR };

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_couple_record", {
    p_id: recordId,
    p_watched_on: watched.watched_on,
    p_precision: watched.watched_precision,
  });
  if (error) return { error: `기록을 고치지 못했습니다. (${error.message})` };

  revalidateCoupleViews();
  redirect("/couple");
}

export async function deleteCoupleRecord(
  recordId: string,
): Promise<RecordFormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_couple_record", { p_id: recordId });
  if (error) return { error: `삭제하지 못했습니다. (${error.message})` };

  revalidateCoupleViews();
  redirect("/couple");
}
