import { notFound, redirect } from "next/navigation";

import { ContentDetail } from "@/lib/contents/content-detail";
import { contentImageSrc } from "@/lib/contents/image";
import { getContent, signImageUrls } from "@/lib/contents/queries";
import { tmdbPath } from "@/lib/contents/tmdb-content";
import { getPartner } from "@/lib/couple/queries";
import { addRecords } from "@/lib/records/actions";
import { getEpisodeOptions } from "@/lib/records/episode-options";
import { listRecordsForContent } from "@/lib/records/queries";
import { withTogether } from "@/lib/records/together";
import { WishToggles } from "@/lib/wishes/wish-toggles";

export default async function ContentPage({
  params,
  searchParams,
}: PageProps<"/contents/[id]">) {
  const { id } = await params;
  const { season, part, together } = await searchParams;
  const content = await getContent(id);
  if (!content) notFound();

  // TMDB titles have one page, keyed by their TMDB identity.
  if (content.source === "tmdb" && content.tmdb_type && content.tmdb_id) {
    // Keep the season or 기수 the link points at.
    const query = new URLSearchParams();
    if (typeof season === "string") query.set("season", season);
    if (typeof part === "string") query.set("part", part);
    const queryText = query.size > 0 ? `?${query}` : "";
    const href = tmdbPath(content.tmdb_type, content.tmdb_id, content.tmdb_season) + queryText;
    redirect(together ? withTogether(href) : href);
  }

  const [records, imageUrls, options, partner] = await Promise.all([
    listRecordsForContent(id),
    signImageUrls([content.image_path]),
    getEpisodeOptions(content, Number(season) || undefined),
    getPartner(),
  ]);

  return (
    <ContentDetail
      content={content}
      imageSrc={contentImageSrc(content, imageUrls)}
      options={options}
      records={records}
      wishToggles={
        <WishToggles content={content} hasRecords={records.length > 0} hasPartner={!!partner} />
      }
      recordAction={addRecords.bind(null, content.id)}
      seasonHref={(s) => `/contents/${content.id}?season=${s}`}
      partnerName={partner?.nickname}
      together={!!together}
    />
  );
}
