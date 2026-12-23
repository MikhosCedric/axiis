import { GridBone, SkeletonFrame } from "@/components/page-skeleton";

/** Shown while a week loads: the heading and the seven columns of the time grid. */
export default function Loading() {
  return (
    <SkeletonFrame title="w-64" width="max-w-[1600px]" calendar="wide">
      <div className="max-rail:hidden">
        <GridBone days={7} />
      </div>
      <div className="rail:hidden">
        <GridBone days={3} />
      </div>
    </SkeletonFrame>
  );
}
