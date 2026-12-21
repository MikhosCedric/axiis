import { PageSkeleton } from "@/components/page-skeleton";

/** Settings is a narrow column at the page's start until it has room for its index, then centred. */
export default function Loading() {
  return <PageSkeleton width="max-w-[640px] max-[1179px]:mx-0 min-[1180px]:max-w-[968px]" />;
}
