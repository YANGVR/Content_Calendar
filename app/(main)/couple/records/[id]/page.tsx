import Link from "next/link";
import { notFound } from "next/navigation";

import { deleteCoupleRecord, updateCoupleRecord } from "@/lib/couple/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { EditCoupleRecordForm } from "@/lib/couple/edit-couple-record-form";
import { listCoupleRecords } from "@/lib/couple/queries";
import { todayInKorea } from "@/lib/records/dates";
import { getContentParts } from "@/lib/records/episode-options";
import { episodeLabel } from "@/lib/records/episodes";

// One record watched together: change its date or delete it, for both.
export default async function CoupleRecordPage({
  params,
}: PageProps<"/couple/records/[id]">) {
  const { id } = await params;
  const record = (await listCoupleRecords()).find((r) => r.id === id);
  if (!record) notFound();
  const parts = await getContentParts(record.content);
  const today = todayInKorea();

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href="/couple" className="text-sm text-muted-foreground hover:underline">
          ← 연인란
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{record.content.title}</h1>
        <p className="text-sm text-muted-foreground">
          {episodeLabel(record.season, record.episode, record.content.season_count, parts)} · 함께 본
          기록
        </p>
        <p className="text-sm text-muted-foreground">
          여기서 고치거나 지우면 함께 추가한 두 사람의 기록에도 반영돼요. 그 전부터 있던
          개인 기록은 바뀌지 않아요.
        </p>
      </div>

      <EditCoupleRecordForm
        action={updateCoupleRecord.bind(null, record.id)}
        defaultMode={
          record.watched_on === null ? "none" : record.watched_precision === "year" ? "year" : "day"
        }
        defaultDate={
          record.watched_precision === "day" ? (record.watched_on ?? today) : today
        }
        defaultYear={
          record.watched_precision === "year" ? record.watched_on?.slice(0, 4) : undefined
        }
      />

      <div>
        <ConfirmButton
          label="삭제"
          title="함께 본 기록을 삭제할까요?"
          description="연인란에서 사라지고, 함께 추가하면서 생긴 두 사람의 기록도 삭제돼요."
          action={deleteCoupleRecord.bind(null, record.id)}
        />
      </div>
    </>
  );
}
