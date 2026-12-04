import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-container" aria-busy="true" aria-live="polite">
      <div className="mb-4 space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-48" /><Skeleton className="h-3 w-72 max-w-full" /></div>
      <Skeleton className="mb-3 h-20 rounded-xl" />
      <Skeleton className="h-[420px] rounded-xl" />
    </div>
  );
}
