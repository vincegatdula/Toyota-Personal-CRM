import { Button } from "@/components/ui/button";
import { FilterApplyButton } from "@/components/shared/filter-apply-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { normalizedDateRangeForInput, resolveDateRange, type DateRangePreset } from "@/lib/date-range";
import { cn } from "@/lib/utils";

const PRESETS: { label: string; value: DateRangePreset }[] = [
  { label: "Today", value: "today" },
  { label: "This Week", value: "this_week" },
  { label: "This Month", value: "this_month" },
  { label: "Last Month", value: "last_month" },
  { label: "This Year", value: "this_year" },
  { label: "All Time", value: "all_time" },
];

export function DateRangeFilter({
  from,
  to,
  preset,
  className,
  showPresets = true,
}: {
  from?: string;
  to?: string;
  preset?: string;
  className?: string;
  showPresets?: boolean;
}) {
  const resolved = resolveDateRange({
    from,
    to,
    preset: preset as DateRangePreset | undefined,
  });
  const normalized = normalizedDateRangeForInput(resolved);
  return (
    <div className={cn("flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-end", className)}>
      {showPresets ? (
        <label className="flex w-full flex-col gap-1 text-[11px] font-medium text-muted-foreground sm:w-auto">
          <span>Range</span>
          <Select name="range" defaultValue={normalized.preset || ""} className="h-10 w-full sm:w-auto sm:min-w-36">
            <option value="">Custom / All</option>
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </Select>
        </label>
      ) : null}
      <label className="flex w-full flex-col gap-1 text-[11px] font-medium text-muted-foreground sm:w-auto">
        <span>From</span>
        <Input
          type="date"
          name="from"
          defaultValue={normalized.from}
          className="h-10 w-full sm:w-[160px]"
          aria-label="From date"
        />
      </label>
      <label className="flex w-full flex-col gap-1 text-[11px] font-medium text-muted-foreground sm:w-auto">
        <span>To</span>
        <Input
          type="date"
          name="to"
          defaultValue={normalized.to}
          className="h-10 w-full sm:w-[160px]"
          aria-label="To date"
        />
      </label>
    </div>
  );
}

export function DateRangeActions({ resetHref }: { resetHref: string }) {
  return (
    <div className="flex w-full items-center gap-2 sm:w-auto sm:self-end">
      <FilterApplyButton />
      <Button asChild type="button" variant="ghost" className="h-10">
        <a href={resetHref}>Reset</a>
      </Button>
    </div>
  );
}
