import { Bone, SkeletonFrame } from "@/components/page-skeleton";

/** Shown while a year loads: twelve small months of day cells, laid out as the Year draws them. */
export default function Loading() {
  return (
    <SkeletonFrame title="w-24">
      <div className="@container/year mt-8">
        <div className="grid grid-cols-1 gap-x-10 gap-y-9 @min-[26rem]/year:grid-cols-2 @min-[46rem]/year:grid-cols-3 @min-[64rem]/year:grid-cols-4">
          {Array.from({ length: 12 }, (_, m) => (
            <div key={m}>
              <Bone className="h-3.5 w-20" />
              <div className="mt-4 grid grid-cols-7 gap-1">
                {Array.from({ length: 35 }, (_, d) => (
                  <Bone key={d} className="h-7 rounded-md" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkeletonFrame>
  );
}
