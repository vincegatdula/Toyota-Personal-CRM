import Link from "next/link";
import type { Metadata } from "next";
import { Landmark, Plus, SearchX } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar, FilterField, SearchField } from "@/components/shared/filter-bar";
import { Pagination } from "@/components/shared/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { Button } from "@/components/ui/button";
import { FilterApplyButton } from "@/components/shared/filter-apply-button";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { FinancingBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAuthContext } from "@/lib/auth";
import { listFinancing } from "@/lib/data/records";
import { getOptions, optionLabels } from "@/lib/data/options";
import { getProfileMap, listAssignableProfiles, profileLabel } from "@/lib/data/profiles";
import { parseDateRangeParams, resolveDateRange } from "@/lib/date-range";
import { FINANCING_STATUS_FALLBACK, OPTION_CATEGORIES } from "@/lib/constants";
import { formatApprovedDp, formatDate, pluralize } from "@/lib/format";

export const metadata: Metadata = { title: "Financing" };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function FinancingPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const context = await getAuthContext();
  const isAdmin = context.isAdmin;
  const rawDateRange = parseDateRangeParams(params);
  const hasExplicitDateRange = Boolean(rawDateRange.from || rawDateRange.to || rawDateRange.preset);
  const dateRange = hasExplicitDateRange
    ? resolveDateRange(rawDateRange)
    : resolveDateRange({ preset: "all_time" });
  const filters = {
    q: one(params.q),
    status: one(params.status),
    bank: one(params.bank),
    from: dateRange.from,
    to: dateRange.to,
    owner: isAdmin ? one(params.owner) : undefined,
    page: Number(one(params.page)) || 1,
  };
  const [result, options, owners, profileMap] = await Promise.all([
    listFinancing(filters),
    getOptions(),
    isAdmin ? listAssignableProfiles() : Promise.resolve([]),
    isAdmin ? getProfileMap() : Promise.resolve(new Map()),
  ]);
  const statuses = optionLabels(options, OPTION_CATEGORIES.financingStatus);
  const banks = optionLabels(options, OPTION_CATEGORIES.financingBank);
  const hasFilters = Boolean(filters.q || filters.status || filters.bank || filters.owner || hasExplicitDateRange);

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="CRM"
        title="Financing"
        description={`${result.count} ${pluralize(result.count, "application")} tracked from submission to approval and release.${isAdmin ? " Admins can view all users and filter by owner." : ""}`}
        actions={<Button asChild size="sm"><Link href="/financing/new"><Plus /> New application</Link></Button>}
      />

      <FilterBar>
        <SearchField defaultValue={filters.q} placeholder="Search application, bank, model, or prospect…" />
        <DateRangeFilter from={dateRange.from} to={dateRange.to} preset={dateRange.preset} />
        {isAdmin ? (
          <FilterField label="Owner"><Select name="owner" defaultValue={filters.owner ?? ""} className="h-10 w-full sm:min-w-40">
            <option value="">All owners</option>
            {owners.map((owner) => (<option key={owner.id} value={owner.id}>{profileLabel(owner, owner.id)}</option>))}
          </Select></FilterField>
        ) : null}
        <FilterField label="Status"><Select name="status" defaultValue={filters.status ?? ""} className="h-10 w-full sm:min-w-36">
          <option value="">Active (default)</option>
          <option value="all">All applications (incl. closed)</option>
          <option value="pending">Pending / in progress</option>
          <option value="lost">Closed prospect (historical)</option>
          {(statuses.length ? statuses : FINANCING_STATUS_FALLBACK).map((status) => (<option key={status} value={status}>{status}</option>))}
        </Select></FilterField>
        <FilterField label="Bank"><Select name="bank" defaultValue={filters.bank ?? ""} className="h-10 w-full sm:min-w-36">
          <option value="">All banks</option>
          {banks.map((bank) => (<option key={bank} value={bank}>{bank}</option>))}
        </Select></FilterField>
        <div className="flex w-full items-center gap-2 sm:w-auto sm:self-end">
          <FilterApplyButton />
          {hasFilters ? <Button asChild variant="ghost" className="h-10"><Link href="/financing"><SearchX /> Reset</Link></Button> : null}
        </div>
      </FilterBar>

      {result.rows.length ? (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Prospect (C-No.)</TableHead>
                <TableHead>Application</TableHead>
                {isAdmin ? <TableHead>Owner</TableHead> : null}
                <TableHead>Bank / model</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Approval</TableHead>
                <TableHead>Released</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Link href={`/prospects/${row.lead_id}`} className="block hover:underline">
                      <span className="block text-[12px] font-medium">{row.lead_code}</span>
                      <span className="block text-[10px] text-muted-foreground">{row.prospect_name}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/financing/${row.id}/edit`} className="block hover:underline">
                      <span className="block text-[12px] font-medium text-muted-foreground">{row.financing_code}</span>
                      <span className="block text-[10px] text-muted-foreground">Submitted {formatDate(row.date_submitted)}</span>
                    </Link>
                  </TableCell>
                  {isAdmin ? <TableCell><Badge tone="neutral">{profileLabel(profileMap.get(row.owner_id), row.owner_id)}</Badge></TableCell> : null}
                  <TableCell>
                    <span className="block">{row.bank || "—"}</span>
                    <span className="block max-w-[220px] truncate text-[10px] text-muted-foreground">{row.preferred_model || "No model"}</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <FinancingBadge status={row.application_status} />
                      {((row as { lead_is_lost?: boolean }).lead_is_lost) ? <Badge tone="red">Lost prospect</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="block">{formatDate(row.date_approval)}</span>
                    <span className="block text-[10px] text-muted-foreground">DP {formatApprovedDp(row.approved_dp)}</span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(row.date_released)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination basePath="/financing" params={params} page={result.page} pageSize={result.pageSize} total={result.count} />
        </>
      ) : (
        <EmptyState
          icon={hasFilters ? SearchX : Landmark}
          title={hasFilters ? "No applications match those filters" : "No financing applications yet"}
          description={hasFilters ? "Try a different status, bank, date range, or search term." : "Track bank submissions, approvals, and TFS releases from the same place as the prospect."}
          action={<Button asChild size="sm"><Link href="/financing/new"><Plus /> New application</Link></Button>}
        />
      )}
    </div>
  );
}
