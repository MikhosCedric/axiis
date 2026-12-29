import { Bone } from "@/components/page-skeleton";

/** Shown while a note opens: its Back line, title and first lines, where the note draws them. */
export default function Loading() {
  return (
    <div role="status" className="mx-auto w-full max-w-[1120px] px-4 pt-0.5 pb-16 rail:px-9 rail:pt-8">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="animate-breathe">
        <div className="flex h-8 items-center max-rail:h-11">
          <Bone className="h-3 w-12" />
        </div>
        <Bone className="mt-6 h-8 w-72 max-w-full" />
        <Bone className="mt-3 h-2.5 w-28" />
        <div className="mt-20 grid max-w-[68ch] gap-3.5">
          {[92, 84, 88, 56].map((width) => (
            <Bone key={width} className="h-2.5" style={{ width: `${width}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
