import Link from "next/link";
import { BookmarkIcon, CalendarDaysIcon, HeartIcon, LibraryIcon, ListIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { hrefWith } from "@/components/filter-chips";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { contentImageSrc } from "@/lib/contents/image";
import { countByKind, KindFilter, parseKind } from "@/lib/contents/kind-filter";
import { CONTENT_KIND_LABELS, type ContentKind } from "@/lib/contents/kinds";
import { signImageUrls, type Content } from "@/lib/contents/queries";
import { Thumbnail } from "@/lib/contents/thumbnail";
import { acceptPartner, removeCouple, requestPartner } from "@/lib/couple/actions";
import { getCoupleState, listCoupleRecords, type CoupleRequest } from "@/lib/couple/queries";
import { contentProgressLabels } from "@/lib/records/content-progress";
import { todayInKorea } from "@/lib/records/dates";
import { getContentParts } from "@/lib/records/episode-options";
import { groupByPeriod } from "@/lib/records/period";
import type { WatchRecord } from "@/lib/records/queries";
import { RecordItem } from "@/lib/records/record-item";
import { latestRecordHref } from "@/lib/records/record-href";
import { RecordsCalendar } from "@/lib/records/records-calendar";
import { withTogether } from "@/lib/records/together";
import { partEpisodeLabel } from "@/lib/tmdb/season-parts";
import { listCoupleWishes } from "@/lib/wishes/queries";
import { WishList } from "@/lib/wishes/wish-list";

const FAILURES: Record<string, string> = {
  request: "연인 요청을 보내지 못했어요. 이미 연인이 있거나 요청이 오가는 중일 수 있어요.",
  accept: "요청을 수락하지 못했어요. 둘 중 한 명에게 이미 연인이 있을 수 있어요.",
};

// The couple page: connecting with a partner, then the records watched together.
export default async function CouplePage({ searchParams }: PageProps<"/couple">) {
  const params = await searchParams;
  const { failed } = params;
  const state = await getCoupleState();
  const failure = typeof failed === "string" ? FAILURES[failed] : undefined;

  return (
    <>
      {failure && !state.couple && (
        <Alert variant="destructive">
          <AlertDescription>{failure}</AlertDescription>
        </Alert>
      )}
      {state.couple ? (
        <CoupleSpace couple={state.couple} kind={parseKind(params.kind)} />
      ) : (
        <Connect
          incoming={state.incoming}
          outgoing={state.outgoing}
          candidates={state.candidates}
        />
      )}
    </>
  );
}

function Connect({
  incoming,
  outgoing,
  candidates,
}: Pick<Awaited<ReturnType<typeof getCoupleState>>, "incoming" | "outgoing" | "candidates">) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">연인</h1>
        <p className="text-sm text-muted-foreground">
          친구에게 연인 요청을 보내고 수락되면, 함께 본 것을 한 번에 기록할 수 있어요.
          수락하면 서로의 기록에 함께 본 회차를 추가할 수 있게 돼요.
        </p>
      </div>

      {incoming.length > 0 && (
        <Section title={`받은 연인 요청 ${incoming.length}`}>
          {incoming.map((r) => (
            <PersonRow key={r.id} nickname={r.other.nickname} username={r.other.username}>
              <form action={acceptPartner.bind(null, r.id)}>
                <Button type="submit" size="sm">수락</Button>
              </form>
              <form action={removeCouple.bind(null, r.id)}>
                <Button type="submit" size="sm" variant="outline">거절</Button>
              </form>
            </PersonRow>
          ))}
        </Section>
      )}

      {outgoing.length > 0 && (
        <Section title="보낸 연인 요청">
          {outgoing.map((r) => (
            <PersonRow
              key={r.id}
              nickname={r.other.nickname}
              username={r.other.username}
              note="수락을 기다리는 중"
            >
              <form action={removeCouple.bind(null, r.id)}>
                <Button type="submit" size="sm" variant="outline">취소</Button>
              </form>
            </PersonRow>
          ))}
        </Section>
      )}

      {candidates.length > 0 ? (
        <Section title="친구">
          {candidates.map((p) => (
            <PersonRow key={p.id} nickname={p.nickname} username={p.username}>
              <form action={requestPartner.bind(null, p.id)}>
                <Button type="submit" size="sm" variant="outline">연인 요청</Button>
              </form>
            </PersonRow>
          ))}
        </Section>
      ) : (
        incoming.length + outgoing.length === 0 && (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HeartIcon />
              </EmptyMedia>
              <EmptyTitle>먼저 친구를 맺어 주세요</EmptyTitle>
              <EmptyDescription>
                <Link href="/friends">친구</Link>가 된 사람에게 연인 요청을 보낼 수 있어요.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      )}
    </>
  );
}

async function CoupleSpace({
  couple,
  kind,
}: {
  couple: CoupleRequest;
  kind: ContentKind | null;
}) {
  const [records, wishes] = await Promise.all([listCoupleRecords(), listCoupleWishes()]);
  const imageUrls = await signImageUrls(
    [...records.map((r) => r.content), ...wishes].map((c) => c.image_path),
  );

  const byContent = new Map<string, { content: Content; records: WatchRecord[] }>();
  for (const record of records) {
    const entry = byContent.get(record.content_id) ?? { content: record.content, records: [] };
    entry.records.push(record);
    byContent.set(record.content_id, entry);
  }
  const contents = await Promise.all(
    [...byContent.values()].map(async (entry) => ({
      ...entry,
      progresses: await contentProgressLabels(entry.content, entry.records),
      parts: await getContentParts(entry.content),
    })),
  );
  const partsById = new Map(contents.map((c) => [c.content.id, c.parts]));
  // A row opens on the 기수 or season watched together last.
  const hrefById = new Map(
    contents.map((c) => [c.content.id, latestRecordHref(c.content, c.records, c.parts)]),
  );
  const episodeTexts: Record<string, string> = {};
  for (const r of records) {
    const parts = partsById.get(r.content_id);
    if (parts && r.episode !== null) episodeTexts[r.id] = partEpisodeLabel(parts, r.episode);
  }
  const item = (record: WatchRecord, dateLabel?: string) => (
    <RecordItem
      key={record.id}
      record={record}
      imageUrl={contentImageSrc(record.content, imageUrls)}
      episodeText={episodeTexts[record.id]}
      dateLabel={dateLabel}
      href={`/couple/records/${record.id}`}
    />
  );
  const dayGroups = groupByPeriod(
    records,
    (r) => (r.watched_precision === "day" ? r.watched_on : null),
    "day",
  );
  // Year-only and undated records, so every one can still be opened.
  const others = records.filter((r) => r.watched_precision === "year" || r.watched_on === null);

  const noRecords = (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <HeartIcon />
        </EmptyMedia>
        <EmptyTitle>아직 함께 본 기록이 없어요</EmptyTitle>
        <EmptyDescription>
          작품을 기록할 때 &quot;함께 봤어요&quot;를 고르면 여기에 모여요.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
  const empty = records.length === 0;
  // The kind filter belongs to the contents tab only.
  const shownContents = kind ? contents.filter((c) => c.content.kind === kind) : contents;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {couple.other.nickname}님과 함께
        </h1>
        <Link href={withTogether("/search")} className={buttonVariants({ size: "sm" })}>
          함께 본 기록 추가
        </Link>
      </div>

      <Tabs defaultValue="calendar">
        <TabsList>
          <TabsTrigger value="calendar">
            <CalendarDaysIcon aria-hidden data-icon="inline-start" />
            달력
          </TabsTrigger>
          <TabsTrigger value="list">
            <ListIcon aria-hidden data-icon="inline-start" />
            목록
          </TabsTrigger>
          <TabsTrigger value="contents">
            <LibraryIcon aria-hidden data-icon="inline-start" />
            콘텐츠 {contents.length}
          </TabsTrigger>
          <TabsTrigger value="wishes">
            <BookmarkIcon aria-hidden data-icon="inline-start" />
            찜 {wishes.length}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="calendar" className="pt-4">
          {empty ? (
            noRecords
          ) : (
            <RecordsCalendar
              records={records.filter((r) => r.watched_precision === "day")}
              imageUrls={Object.fromEntries(imageUrls)}
              episodeTexts={episodeTexts}
              today={todayInKorea()}
              hrefBase="/couple/records"
            />
          )}
        </TabsContent>

        <TabsContent value="list" className="flex flex-col gap-6 pt-4">
          {empty && noRecords}
          {dayGroups.map((group) => (
            <section key={group.key} className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">{group.label}</h2>
              <ul className="flex flex-col gap-1">{group.items.map((r) => item(r))}</ul>
            </section>
          ))}
          {others.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">기타</h2>
              <ul className="flex flex-col gap-1">
                {others.map((r) =>
                  item(r, r.watched_on ? `${r.watched_on.slice(0, 4)}년` : undefined),
                )}
              </ul>
            </section>
          )}
        </TabsContent>

        <TabsContent value="contents" className="flex flex-col gap-4 pt-4">
          {empty ? (
            noRecords
          ) : (
            <KindFilter
              current={kind}
              counts={countByKind(contents.map((c) => c.content))}
              hrefFor={(k) => hrefWith("/couple", { kind: k })}
            />
          )}
          <ul className="flex flex-col gap-1">
            {shownContents.map(({ content, progresses }) => (
              <li key={content.id}>
                <Link
                  href={withTogether(hrefById.get(content.id) ?? `/contents/${content.id}`)}
                  className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted"
                >
                  <Thumbnail src={contentImageSrc(content, imageUrls)} alt={content.title} />
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate font-medium">{content.title}</span>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <Badge variant="secondary">{CONTENT_KIND_LABELS[content.kind]}</Badge>
                      {progresses.map((label) => (
                        <span key={label}>{label}</span>
                      ))}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="wishes" className="pt-4">
          <WishList
            contents={wishes}
            imageUrls={imageUrls}
            hrefFor={(c) => withTogether(`/contents/${c.id}`)}
            emptyHint="작품 화면에서 '연인 찜'을 누르면 두 사람의 목록에 담겨요."
          />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <ul className="flex flex-col divide-y">{children}</ul>
    </section>
  );
}

function PersonRow({
  nickname,
  username,
  note,
  children,
}: {
  nickname: string;
  username: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{nickname}</span>
        <span className="text-sm text-muted-foreground">
          @{username}
          {note && ` · ${note}`}
        </span>
      </div>
      <div className="flex shrink-0 gap-2">{children}</div>
    </li>
  );
}
