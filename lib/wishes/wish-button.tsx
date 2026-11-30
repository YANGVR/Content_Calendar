"use client";

import { BookmarkIcon, HeartIcon } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { WishFormState, WishScope } from "./actions";

const BUTTONS = {
  personal: { label: "찜", Icon: BookmarkIcon, on: "fill-current" },
  couple: { label: "연인 찜", Icon: HeartIcon, on: "fill-red-500 text-red-500" },
};

// One wish toggle; the icon is filled while the content is in that list.
export function WishButton({
  scope,
  wished,
  action,
}: {
  scope: WishScope;
  wished: boolean;
  // Server action bound to the opposite of the current state.
  action: () => Promise<WishFormState>;
}) {
  const [state, formAction, pending] = useActionState<WishFormState>(() => action(), {});
  const { label, Icon, on } = BUTTONS[scope];

  return (
    <form action={formAction} className="flex flex-col gap-1">
      <Button type="submit" size="sm" variant="outline" aria-pressed={wished} disabled={pending}>
        <Icon data-icon="inline-start" className={cn(wished && on)} />
        {label}
      </Button>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
