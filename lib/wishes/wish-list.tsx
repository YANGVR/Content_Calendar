import Link from "next/link";
import { BookmarkIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { contentImageSrc } from "@/lib/contents/image";
import { CONTENT_KIND_LABELS } from "@/lib/contents/kinds";
import type { Content } from "@/lib/contents/queries";
import { Thumbnail } from "@/lib/contents/thumbnail";

// Wished contents; each row opens the content's page.
export function WishList({
  contents,
  imageUrls,
  hrefFor,
  emptyHint,
}: {
  contents: Content[];
  imageUrls: Map<string, string>;
  hrefFor: (content: Content) => string;
  emptyHint: string;
}) {
  if (contents.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BookmarkIcon />
          </EmptyMedia>
          <EmptyTitle>아직 찜한 작품이 없어요</EmptyTitle>
          <EmptyDescription>{emptyHint}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {contents.map((content) => (
        <li key={content.id} className="rounded-lg border">
          <Link
            href={hrefFor(content)}
            className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted"
          >
            <Thumbnail src={contentImageSrc(content, imageUrls)} alt={content.title} />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-medium">{content.title}</span>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Badge variant="secondary">{CONTENT_KIND_LABELS[content.kind]}</Badge>
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
