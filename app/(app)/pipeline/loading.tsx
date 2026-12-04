import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-container" aria-busy="true" aria-live="polite">
      <div className="mb-4 space-y-2"><Skeleton className="h-3 w-16" /><Skeleton className="h-7 w-40" /></div>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[420px] w-[264px] shrink-0 rounded-xl" />)}
      </div>
    </div>
  );
}
