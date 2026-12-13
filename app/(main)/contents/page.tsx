import Link from "next/link";
import { BookmarkIcon, FilmIcon, LibraryIcon, StarIcon } from "lucide-react";

import { FilterChips, hrefWith } from "@/components/filter-chips";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeleteContentButton } from "@/lib/contents/delete-content-button";
import { contentImageSrc } from "@/lib/contents/image";
import { countByKind, KindFilter, parseKind } from "@/lib/contents/kind-filter";
import { CONTENT_KIND_LABELS } from "@/lib/contents/kinds";
import {
  listMyContents,
  signImageUrls,
  type ContentWithRecords,
} from "@/lib/contents/queries";
import { groupByLastWatchedYear } from "@/lib/contents/sort";
import { Thumbnail } from "@/lib/contents/thumbnail";
import { contentProgressLabels } from "@/lib/records/content-progress";
import { getContentParts } from "@/lib/records/episode-options";
import { latestRecordHref } from "@/lib/records/record-href";
import { listMyWishes } from "@/lib/wishes/queries";
import { WishList } from "@/lib/wishes/wish-list";

export default async function ContentsPage({ searchParams }: PageProps<"/contents">) {
  const params = await searchParams;
  const kind = parseKind(params.kind);
  const byYear = params.by === "year";
  const byParam = byYear ? "year" : null;
  // A picked year ("2026") or "none" for contents without a viewing date.
  const yearParam = typeof params.year === "string" ? params.year : null;
  const pickedYear = byYear && yearParam && /^(\d{4}|none)$/.test(yearParam) ? yearParam : null;
  const [all, wishes] = await Promise.all([listMyContents(), listMyWishes()]);
  const contents = kind ? all.filter((c) => c.kind === kind) : all;
  const imageUrls = await signImageUrls(
    [...contents, ...wishes].map((c) => c.image_path),
  );
  // A row opens on the 기수 or season watched last.
  const hrefById = new Map(
    await Promise.all(
      contents.map(
        async (c) =>
          [c.id, latestRecordHref(c, c.watch_records, await getContentParts(c))] as const,
      ),
    ),
  );
  const yearGroups = byYear ? groupByLastWatchedYear(contents) : [];
  const shownGroups = pickedYear
    ? yearGroups.filter((g) => (g.year ?? "none") === pickedYear)
    : yearGroups;
  const progressById = new Map(
    await Promise.all(
      contents.map(
        async (c) => [c.id, await contentProgressLabels(c, c.watch_records)] as const,
      ),
    ),
  );

  const rows = (list: ContentWithRecords[]) => (
    <ul className="flex flex-col gap-2">
      {list.map((content) => (
        <ContentRow
          key={content.id}
          content={content}
          imageSrc={contentImageSrc(content, imageUrls)}
          progresses={progressById.get(content.id) ?? []}
          href={hrefById.get(content.id) ?? `/contents/${content.id}`}
        />
      ))}
    </ul>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">내 콘텐츠</h1>
        <Link href="/contents/new" className={buttonVariants()}>
          직접 추가
        </Link>
      </div>

      <Tabs defaultValue="contents">
        <TabsList>
          <TabsTrigger value="contents">
            <LibraryIcon aria-hidden data-icon="inline-start" />
            콘텐츠
          </TabsTrigger>
          <TabsTrigger value="wishes">
            <BookmarkIcon aria-hidden data-icon="inline-start" />
            찜 {wishes.length}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="contents" className="flex flex-col gap-8 pt-4">
          {all.length > 0 && (
            <KindFilter
              current={kind}
              counts={countByKind(all)}
              hrefFor={(k) => hrefWith("/contents", { kind: k, by: byParam })}
            />
          )}
          {all.length > 0 && (
            <FilterChips
              label="묶어 보기"
              chips={[
                {
                  key: "all",
                  label: "전체",
                  href: hrefWith("/contents", { kind }),
                  active: !byYear,
                },
                {
                  key: "year",
                  label: "연도별",
                  href: hrefWith("/contents", { kind, by: "year" }),
                  active: byYear,
                },
              ]}
            />
          )}

          {all.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FilmIcon />
                </EmptyMedia>
                <EmptyTitle>아직 내 콘텐츠가 없어요</EmptyTitle>
                <EmptyDescription>
                  작품을 검색해 기록하거나, 없는 작품은 직접 추가해 보세요.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Link href="/search" className={buttonVariants()}>
                  작품 검색
                </Link>
              </EmptyContent>
            </Empty>
          ) : contents.length === 0 ? (
            <p className="text-sm text-muted-foreground">이 종류의 콘텐츠가 없어요.</p>
          ) : byYear ? (
            <>
              <FilterChips
                label="연도"
                chips={[
                  {
                    key: "all",
                    label: `전체 ${contents.length}`,
                    href: hrefWith("/contents", { kind, by: "year" }),
                    active: pickedYear === null,
                  },
                  ...yearGroups.map((group) => ({
                    key: group.year ?? "none",
                    label: `${group.year ? `${group.year}년` : "시청일 없음"} ${group.items.length}`,
                    href: hrefWith("/contents", {
                      kind,
                      by: "year",
                      year: group.year ?? "none",
                    }),
                    active: pickedYear === (group.year ?? "none"),
                  })),
                ]}
              />
              {shownGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground">이 해에 본 콘텐츠가 없어요.</p>
              ) : (
                shownGroups.map((group) => (
                  <section key={group.year ?? "none"} className="flex flex-col gap-2">
                    {!pickedYear && (
                      <h2 className="text-sm font-medium text-muted-foreground">
                        {group.year ? `${group.year}년` : "시청일 없음"} · {group.items.length}작품
                      </h2>
                    )}
                    {rows(group.items)}
                  </section>
                ))
              )}
            </>
          ) : (
            rows(contents)
          )}
        </TabsContent>

        <TabsContent value="wishes" className="pt-4">
          <WishList
            contents={wishes}
            imageUrls={imageUrls}
            hrefFor={(c) => `/contents/${c.id}`}
            emptyHint="작품 화면에서 '찜'을 누르면 여기에 모여요."
          />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ContentRow({
  content,
  imageSrc,
  progresses,
  href,
}: {
  content: ContentWithRecords;
  imageSrc?: string;
  progresses: string[];
  href: string;
}) {
  return (
    <li className="flex items-center gap-2 rounded-lg border has-[>button]:pr-3">
      <Link
        href={href}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted"
      >
        <Thumbnail src={imageSrc} alt={content.title} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate font-medium">{content.title}</span>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary">{CONTENT_KIND_LABELS[content.kind]}</Badge>
            {progresses.map((label) => (
              <span key={label}>{label}</span>
            ))}
            {content.rating !== null && (
              <span className="flex items-center gap-1">
                <StarIcon className="size-3.5 fill-rating text-rating" />
                {content.rating}
              </span>
            )}
          </div>
          {content.review && (
            <p className="truncate text-sm text-muted-foreground">“{content.review}”</p>
          )}
        </div>
      </Link>
      {content.source === "custom" && (
        <DeleteContentButton contentId={content.id} title={content.title} />
      )}
    </li>
  );
}
