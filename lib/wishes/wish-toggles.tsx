import type { RatingTarget } from "@/lib/contents/actions";
import type { ContentView } from "@/lib/contents/queries";

import { setWish } from "./actions";
import { getWishState } from "./queries";
import { WishButton } from "./wish-button";

// The wish buttons of a content page. A list is offered while the content has
// no record of that kind (or is still in the list).
export async function WishToggles({
  content,
  hasRecords,
  hasPartner,
}: {
  content: ContentView;
  hasRecords: boolean;
  hasPartner: boolean;
}) {
  const state = content.id
    ? await getWishState(content.id)
    : { personal: false, couple: false, watchedTogether: false };
  const target: RatingTarget = content.id
    ? { contentId: content.id }
    : {
        tmdb: {
          type: content.tmdb_type as "movie" | "tv",
          id: content.tmdb_id as number,
          season: content.tmdb_season,
        },
      };
  const showPersonal = state.personal || !hasRecords;
  const showCouple = hasPartner && (state.couple || !state.watchedTogether);
  if (!showPersonal && !showCouple) return null;

  return (
    <div className="flex flex-wrap items-start gap-2">
      {showPersonal && (
        <WishButton
          scope="personal"
          wished={state.personal}
          action={setWish.bind(null, target, "personal", !state.personal)}
        />
      )}
      {showCouple && (
        <WishButton
          scope="couple"
          wished={state.couple}
          action={setWish.bind(null, target, "couple", !state.couple)}
        />
      )}
    </div>
  );
}
