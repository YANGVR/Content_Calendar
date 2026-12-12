"use client";

import { CheckIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import type { PartSection } from "@/lib/tmdb/season-parts";

// Episode checkboxes with a select-all toggle. Submits the checked episodes
// as repeated "episodes" fields.
export function EpisodePicker({
  episodes,
  watched,
  offset,
  sections,
}: {
  episodes: number[];
  // Episodes that already have a record (shown darker).
  watched: Set<number>;
  // Subtracted from TMDB episode numbers for display (a part's first episode - 1).
  offset: number;
  // Sub-parts of the 기수 ("Part 1", "Part 2"); the episodes are grouped under
  // them, each numbered from 1 and with its own select-all.
  sections: PartSection[] | null;
}) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const allSelected = selected.size === episodes.length;

  const toggle = (episode: number, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(episode);
      else next.delete(episode);
      return next;
    });

  const toggleMany = (list: number[], checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const episode of list) {
        if (checked) next.add(episode);
        else next.delete(episode);
      }
      return next;
    });

  // `base` is subtracted from TMDB numbers: the 기수 offset, or a section's start - 1.
  const grid = (list: number[], base: number) => (
      <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
        {list.map((episode) => (
          <Field key={episode} orientation="horizontal" className="w-auto">
            <Checkbox
              id={`episode-${episode}`}
              name="episodes"
              value={String(episode)}
              checked={selected.has(episode)}
              onCheckedChange={(checked) => toggle(episode, checked === true)}
            />
            <FieldLabel
              htmlFor={`episode-${episode}`}
              className={
                watched.has(episode)
                  ? "gap-1 font-semibold whitespace-nowrap"
                  : "font-normal whitespace-nowrap text-muted-foreground"
              }
            >
              {episode - base}화
              {watched.has(episode) && (
                <>
                  <CheckIcon aria-hidden className="size-3.5 text-emerald-600" />
                  <span className="sr-only">(이미 기록함)</span>
                </>
              )}
            </FieldLabel>
          </Field>
        ))}
      </div>
  );

  return (
    <FieldSet>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldLegend variant="label" className="mb-0">
          본 회차
        </FieldLegend>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSelected(allSelected ? new Set() : new Set(episodes))}
        >
          {allSelected ? "전체 해제" : "전체 선택"}
        </Button>
      </div>
      {watched.size > 0 && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <CheckIcon aria-hidden className="size-3.5 text-emerald-600" />
          표시된 회차는 이미 기록했어요.
        </p>
      )}
      {sections ? (
        sections.map((section) => {
          const list = episodes.filter((e) => e >= section.start && e <= section.end);
          const sectionAll = list.length > 0 && list.every((e) => selected.has(e));
          return (
            <div key={section.label} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  {section.label}
                  <span className="ml-2 font-normal text-muted-foreground">
                    1～{section.end - section.start + 1}화
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleMany(list, !sectionAll)}
                >
                  {sectionAll ? `${section.label} 해제` : `${section.label} 선택`}
                </Button>
              </div>
              {grid(list, section.start - 1)}
            </div>
          );
        })
      ) : (
        grid(episodes, offset)
      )}
    </FieldSet>
  );
}
