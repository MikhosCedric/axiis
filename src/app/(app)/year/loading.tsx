import { Bone, SkeletonFrame } from "@/components/page-skeleton";

/**
 * Shown while a year loads: twelve small months laid out as the Year draws them, each a name, weekday heads and six
 * weeks of 36px day rows (44px under a coarse pointer), so the months land where they were drawn.
 */
export default function Loading() {
  return (
    <SkeletonFrame title="w-24" width="max-w-[1600px]" calendar="wide">
      <div className="@container/year mt-8">
        <div className="grid grid-cols-1 gap-x-10 gap-y-9 @min-[26rem]/year:grid-cols-2 @min-[46rem]/year:grid-cols-3 @min-[64rem]/year:grid-cols-4">
          {Array.from({ length: 12 }, (_, m) => (
            <div key={m}>
              <div className="flex h-[23px] items-center">
                <Bone className="h-3.5 w-20" />
              </div>
              <div className="mt-2 grid grid-cols-7 pb-1">
                {Array.from({ length: 7 }, (_, d) => (
                  <Bone key={d} className="mx-auto h-[11px] w-4" />
                ))}
              </div>
              <div className="grid grid-cols-7">
                {Array.from({ length: 42 }, (_, d) => (
                  <div key={d} className="flex h-9 justify-center px-px pointer-coarse:h-11">
                    <Bone className="h-7.5 w-full max-w-11 rounded-md pointer-coarse:h-9.5" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkeletonFrame>
  );
}
