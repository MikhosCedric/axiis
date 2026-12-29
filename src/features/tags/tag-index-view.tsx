import { EmptyState } from "@/components/empty-state";
import { TagsIcon } from "@/components/shell/icons";
import Link from "next/link";
import { AreaMark } from "@/components/area-mark";
import { PageHeader } from "@/components/shell/page-header";
import { GuideButton, NO_TOPICS } from "@/features/palette/guide";
import type { TagSummary } from "@/domain/tag";
import { partHref } from "@/features/account/settings-part";
import { openCount, tagHref } from "./model";
import { TagsSection, type TagActions } from "./tags-section";

/** Every tag by name with how many open items carry it. Each opens its own page. */
export function TagIndexView({
  tags,
  hrefFor,
  actions,
}: {
  tags: TagSummary[];
  hrefFor?: (name: string) => string;
  /** When given, each tag can be renamed, recoloured and deleted right here. */
  actions?: TagActions;
}) {
  return (
    <div className="mx-auto max-w-[880px] px-4 pt-0.5 pb-14 rail:px-9 rail:pt-8">
      <PageHeader heading={<h1 className="headline">Tags</h1>} controls={<GuideButton topics={NO_TOPICS} />}>
        {tags.length > 0 && <p className="page-summary">{tags.length === 1 ? "One tag" : `${tags.length} tags`}</p>}
      </PageHeader>
      {tags.length === 0 && <EmptyState icon={<TagsIcon />}>No tags yet. Add one from any item&apos;s details.</EmptyState>}
      {actions && tags.length > 0 && (
        <div className="mt-6 max-rail:hidden">
          <TagsSection bare tags={tags} actions={actions} hrefFor={hrefFor} />
        </div>
      )}
      {/* On a phone a tag is a row to open; renaming, colouring and merging are in Settings. */}
      {tags.length > 0 && (
        <ul className={`surface mt-6 overflow-hidden px-3 py-1.5 max-rail:mt-0 [&_li:last-child]:border-b-0 ${actions ? "rail:hidden" : ""}`}>
          {tags.map((t) => (
            <li key={t.id} className="border-b border-rule-soft">
              <Link
                href={(hrefFor ?? tagHref)(t.name)}
                className="flex items-baseline justify-between gap-4 rounded-md px-2 py-2.5 hover:bg-hover pointer-coarse:min-h-11 pointer-coarse:items-center active:bg-press"
              >
                <span className="min-w-0 font-medium break-words text-ink">
                  <AreaMark color={t.color} className="mr-2 align-[0.05em]" />
                  <span aria-hidden="true" className="text-ink-3">
                    #
                  </span>
                  {t.name}
                </span>
                <span className="flex-none text-[13px] text-ink-3 tabular">{openCount(t.open)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {actions && tags.length > 0 && (
        <p className="mt-4 text-[13px] rail:hidden">
          <Link href={partHref("tags")} className="inline-flex min-h-11 items-center font-medium text-ink-2 underline decoration-rule underline-offset-3 hover:text-ink">
            Rename, colour or merge tags
          </Link>
        </p>
      )}
    </div>
  );
}
