import Link from "next/link";
import type { Metadata } from "next";
import { CalendarClock, Plus, SearchX } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar, FilterField, SearchField } from "@/components/shared/filter-bar";
import { Pagination } from "@/components/shared/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { Button } from "@/components/ui/button";
import { FilterApplyButton } from "@/components/shared/filter-apply-button";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ReservationBadge } from "@/components/ui/status-badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { getAuthContext } from "@/lib/auth";
import { listReservations } from "@/lib/data/records";
import { getOptions, optionLabels } from "@/lib/data/options";
import { getProfileMap, listAssignableProfiles, profileLabel } from "@/lib/data/profiles";
import { parseDateRangeParams, resolveDateRange } from "@/lib/date-range";
import { OPTION_CATEGORIES, RESERVATION_STATUS_FALLBACK } from "@/lib/constants";
import { formatDate, pluralize } from "@/lib/format";
import { isOverdue } from "@/lib/dates";

export const metadata: Metadata = { title: "Reservations & Units" };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function ReservationsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const context = await getAuthContext();
  const isAdmin = context.isAdmin;
  const rawDateRange = parseDateRangeParams(params);
  const hasExplicitDateRange = Boolean(rawDateRange.from || rawDateRange.to || rawDateRange.preset);
  const dateRange = hasExplicitDateRange
    ? resolveDateRange(rawDateRange)
    : resolveDateRange({ preset: "this_month" });
  const filters = {
    q: one(params.q),
    status: one(params.status),
    overdue: one(params.overdue),
    from: dateRange.from,
    to: dateRange.to,
    owner: isAdmin ? one(params.owner) : undefined,
    page: Number(one(params.page)) || 1,
  };
  const [result, options, owners, profileMap] = await Promise.all([
    listReservations(filters),
    getOptions(),
    isAdmin ? listAssignableProfiles() : Promise.resolve([]),
    isAdmin ? getProfileMap() : Promise.resolve(new Map()),
  ]);
  const statuses = optionLabels(options, OPTION_CATEGORIES.reservationStatus);
  const hasFilters = Boolean(filters.q || filters.status || filters.overdue || filters.owner || hasExplicitDateRange);

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="CRM"
        title="Reservations & Units"
        description={`${result.count} ${pluralize(result.count, "reservation")} tracked through unit availability, documents, and release.${isAdmin ? " Admins can view all users and filter by owner." : ""}`}
        actions={<Button asChild size="sm"><Link href="/reservations/new"><Plus /> New reservation</Link></Button>}
      />

      <FilterBar>
        <SearchField defaultValue={filters.q} placeholder="Search reservation, model, channel, or prospect…" />
        <DateRangeFilter from={dateRange.from} to={dateRange.to} preset={dateRange.preset} />
        {isAdmin ? (
          <FilterField label="Owner"><Select name="owner" defaultValue={filters.owner ?? ""} className="h-10 w-full sm:min-w-40">
            <option value="">All owners</option>
            {owners.map((owner) => (<option key={owner.id} value={owner.id}>{profileLabel(owner, owner.id)}</option>))}
          </Select></FilterField>
        ) : null}
        <FilterField label="Status"><Select name="status" defaultValue={filters.status ?? ""} className="h-10 w-full sm:min-w-36">
          <option value="">All statuses</option>
          {(statuses.length ? statuses : RESERVATION_STATUS_FALLBACK).map((status) => (<option key={status} value={status}>{status}</option>))}
        </Select></FilterField>
        <label className="flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-3 text-[13px] text-foreground sm:self-end">
          <input type="checkbox" name="overdue" value="1" defaultChecked={filters.overdue === "1"} className="h-4 w-4 accent-brand" /> Overdue expected release
        </label>
        <div className="flex w-full items-center gap-2 sm:w-auto sm:self-end">
          <FilterApplyButton />
          {hasFilters ? <Button asChild variant="ghost" className="h-10"><Link href="/reservations"><SearchX /> Reset</Link></Button> : null}
        </div>
      </FilterBar>

      {result.rows.length ? (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Prospect (C-No.)</TableHead>
                <TableHead>Reservation</TableHead>
                {isAdmin ? <TableHead>Owner</TableHead> : null}
                <TableHead>Model / channel</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Expected release</TableHead>
                <TableHead>Next action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Link href={`/prospects/${row.lead_id}`} className="block hover:underline">
                      <span className="block text-[12px] font-medium">{row.lead_code || "—"}</span>
                      <span className="block text-[10px] text-muted-foreground">{row.prospect_name}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/reservations/${row.id}/edit`} className="block hover:underline">
                      <span className="block text-[12px] font-medium">{row.reservation_code}</span>
                      <span className="block text-[10px] text-muted-foreground">Reserved {formatDate(row.reservation_date)}</span>
                    </Link>
                  </TableCell>
                  {isAdmin ? <TableCell><Badge tone="neutral">{profileLabel(profileMap.get(row.owner_id), row.owner_id)}</Badge></TableCell> : null}
                  <TableCell>
                    <span className="block max-w-[220px] truncate">{row.reserved_model || "—"}</span>
                    <span className="block text-[10px] text-muted-foreground">{row.sales_channel || "No channel"}</span>
                  </TableCell>
                  <TableCell><ReservationBadge status={row.current_status} /></TableCell>
                  <TableCell>
                    <span className={isOverdue(row.expected_release_date) && !["Released", "Cancelled"].includes(row.current_status) ? "font-medium text-destructive" : ""}>{formatDate(row.expected_release_date)}</span>
                  </TableCell>
                  <TableCell>
                    <span className="block max-w-[220px] truncate">{row.next_action || "—"}</span>
                    <span className="block max-w-[220px] truncate text-[10px] text-muted-foreground">{row.last_customer_update || "No customer update"}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination basePath="/reservations" params={params} page={result.page} pageSize={result.pageSize} total={result.count} />
        </>
      ) : (
        <EmptyState
          icon={hasFilters ? SearchX : CalendarClock}
          title={hasFilters ? "No reservations match those filters" : "No reservations yet"}
          description={hasFilters ? "Try a different status, date range, or clear the overdue filter." : "Track reserved units, expected release dates, and pending documents."}
          action={<Button asChild size="sm"><Link href="/reservations/new"><Plus /> New reservation</Link></Button>}
        />
      )}
    </div>
  );
}
