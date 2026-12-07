import Link from "next/link";
import type { Metadata } from "next";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { FilterBar, FilterField } from "@/components/shared/filter-bar";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { FilterApplyButton } from "@/components/shared/filter-apply-button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MonthlyChart } from "@/components/dashboard/charts";
import { getDashboardData } from "@/lib/data/dashboard";
import { currentPeriod, normalizePeriod } from "@/lib/dates";
import { dateRangeFromPeriod, parseDateRangeParams, periodFromDateRange, resolveDateRange } from "@/lib/date-range";
import { MONTH_NAMES } from "@/lib/constants";
import { formatNumber, formatPercent } from "@/lib/format";

export const metadata: Metadata = { title: "Reports" };

type Params = { year?: string; month?: string; from?: string; to?: string; range?: string };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const now = currentPeriod();
  const parsedRange = parseDateRangeParams(params as Record<string, string | string[] | undefined>);
  const hasExplicitDateRange = Boolean(parsedRange.from || parsedRange.to || parsedRange.preset);
  const resolvedRange = hasExplicitDateRange
    ? resolveDateRange(parsedRange)
    : resolveDateRange({ preset: "this_month" });

  let year: number;
  let month: number;
  if (resolvedRange.preset === "all_time" || resolvedRange.from || resolvedRange.to) {
    const anchor = periodFromDateRange(resolvedRange);
    year = anchor.year;
    month = anchor.month;
  } else {
    const p = normalizePeriod(Number(params.year), Number(params.month));
    year = p.year;
    month = p.month;
  }
  const fallback = dateRangeFromPeriod(year, month);
  const effectiveRange = resolvedRange.preset === "all_time"
    ? { allTime: true as const }
    : resolvedRange.from || resolvedRange.to
      ? { ...resolvedRange, from: resolvedRange.from ?? fallback.from, to: resolvedRange.to ?? fallback.to }
      : fallback;
  const data = await getDashboardData(year, month, effectiveRange);

  const qs = new URLSearchParams();
  qs.set("year", String(year));
  qs.set("month", String(month));
  if (resolvedRange.from) qs.set("from", resolvedRange.from);
  if (resolvedRange.to) qs.set("to", resolvedRange.to);
  if (resolvedRange.preset) qs.set("range", resolvedRange.preset);
  const exportHref = (type: string, format: "csv" | "xlsx") => `/api/export?type=${type}&format=${format}&${qs.toString()}`;

  const rangeLabel = resolvedRange.preset === "all_time"
    ? "All time"
    : resolvedRange.from || resolvedRange.to
      ? `${"from" in effectiveRange ? effectiveRange.from : "…"} to ${"to" in effectiveRange ? effectiveRange.to : "…"}`
      : `${MONTH_NAMES[month - 1]} ${year}`;

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="Analytics"
        title={resolvedRange.preset === "all_time" ? "All-time report" : `${MONTH_NAMES[month - 1]} ${year} report`}
        description={`Monthly performance, lead-source mix, loss reasons, and release breakdown. Range: ${rangeLabel}.`}
        actions={
          <div className="flex gap-2">
            <Button asChild variant="outline" className="h-10"><a href={exportHref("report", "xlsx")}><FileSpreadsheet /> Excel</a></Button>
            <Button asChild variant="outline" className="h-10"><a href={exportHref("report", "csv")}><Download /> CSV</a></Button>
          </div>
        }
      />

      <FilterBar>
        <FilterField label="Month">
          <Select name="month" defaultValue={month} className="h-10 w-full sm:min-w-[140px]">
            {MONTH_NAMES.map((label, index) => (<option key={label} value={index + 1}>{label}</option>))}
          </Select>
        </FilterField>
        <FilterField label="Year">
          <Select name="year" defaultValue={year} className="h-10 w-full sm:min-w-[110px]">
            {Array.from({ length: 4 }, (_, index) => now.year - 1 + index).map((value) => (<option key={value} value={value}>{value}</option>))}
          </Select>
        </FilterField>
        <DateRangeFilter from={resolvedRange.from} to={resolvedRange.to} preset={resolvedRange.preset} />
        <div className="flex w-full items-center gap-2 sm:w-auto sm:self-end">
          <FilterApplyButton label="View" />
          <Button asChild type="button" variant="ghost" className="h-10"><Link href="/reports">Reset</Link></Button>
        </div>
        <p className="w-full text-[11px] text-muted-foreground sm:ml-auto sm:w-auto sm:self-end sm:pb-2.5">
          Reporting period: <span className="font-medium text-foreground">{rangeLabel}</span>
        </p>
      </FilterBar>

      <section className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Target" value={formatNumber(data.kpis.salesTarget)} hint="Sales units" tone="brand" />
        <StatCard label="Releases" value={formatNumber(data.kpis.totalReleases)} hint={`${formatNumber(data.kpis.remainingToTarget)} remaining`} tone="positive" />
        <StatCard label="Closing ratio" value={formatPercent(data.kpis.closingRatio)} hint="Releases ÷ prospects" />
        <StatCard label="Financing" value={formatNumber(data.kpis.financingReleases)} hint={`Target ${data.kpis.financingTarget}`} />
        <StatCard label="TFS" value={formatNumber(data.kpis.tfsReleases)} hint={`Target ${data.kpis.tfsTarget}`} />
        <StatCard label="Lost sales" value={formatNumber(data.kpis.lostSales)} hint="Recorded losses" tone={data.kpis.lostSales ? "danger" : "positive"} />
      </section>

      <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>Six-month trend</CardTitle>
            <CardDescription>Prospects created, units released, and closing ratio for the six months ending {MONTH_NAMES[month - 1]} {year}.</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0"><MonthlyChart data={data.charts.monthly} /></CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Release progress</CardTitle></CardHeader>
          <CardContent>
            <Table className="min-w-0">
              <TableHeader><TableRow><TableHead>Metric</TableHead><TableHead className="text-right">Actual</TableHead><TableHead className="text-right">Target</TableHead><TableHead className="text-right">%</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.releaseProgress.map((row) => (
                  <TableRow key={row.metric}>
                    <TableCell className="whitespace-normal">{row.metric}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.actual}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.target}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(row.pct)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader><CardTitle>Lead source performance</CardTitle><CardDescription>Prospects created in selected range by source.</CardDescription></CardHeader>
          <CardContent>
            <Table className="min-w-0">
              <TableHeader><TableRow><TableHead>Lead source</TableHead><TableHead className="text-right">Prospects</TableHead><TableHead className="text-right">Share</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.leadSourceSummary.map((row) => (
                  <TableRow key={row.label}>
                    <TableCell className="whitespace-normal">{row.label}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(data.kpis.prospectsCreated ? row.count / data.kpis.prospectsCreated : 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Lost-sale reasons</CardTitle><CardDescription>Why prospects were lost in selected range.</CardDescription></CardHeader>
          <CardContent>
            <Table className="min-w-0">
              <TableHeader><TableRow><TableHead>Reason</TableHead><TableHead className="text-right">Count</TableHead><TableHead className="text-right">Share</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.lostReasonSummary.map((row) => (
                  <TableRow key={row.label}>
                    <TableCell className="whitespace-normal">{row.label}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(data.kpis.lostSales ? row.count / data.kpis.lostSales : 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-3 min-w-0">
        <CardHeader><CardTitle>Download module data</CardTitle><CardDescription>Exports respect the selected filters/range using each module&apos;s business date column.</CardDescription></CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {[ ["leads", "Prospects"], ["financing", "Financing"], ["reservations", "Reservations"], ["releases", "Releases"], ["lost-sales", "Lost sales"] ].map(([type, label]) => (
            <div key={type} className="rounded-lg border border-border p-3">
              <p className="mb-2 text-[12px] font-medium">{label}</p>
              <div className="flex flex-wrap gap-1.5">
                <Button asChild size="sm" variant="outline"><a href={exportHref(type, "xlsx")}>Excel</a></Button>
                <Button asChild size="sm" variant="ghost"><a href={exportHref(type, "csv")}>CSV</a></Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><Printer className="h-3.5 w-3.5" />Tip: use your browser&apos;s print dialog to save this report as PDF.</div>
        <div className="flex items-center gap-1.5">
          <Badge tone={data.targets.source === "none" ? "amber" : "neutral"}>Target source: {data.targets.source}</Badge>
          <Link href={`/dashboard?${qs.toString()}`} className="text-[11px] text-muted-foreground hover:underline">Open dashboard</Link>
        </div>
      </div>
      <p className="mt-2 text-center text-[10px] text-muted-foreground">Range {rangeLabel} · Generated by Personal Toyota CRM</p>
    </div>
  );
}
