import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  Car,
  CheckCircle2,
  Edit,
  FileText,
  Landmark,
  Mail,
  Phone,
  Plus,
  TrendingDown,
  Calculator,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FinancingBadge,
  PipelineBadge,
  RecoveryBadge,
  ReservationBadge,
} from "@/components/ui/status-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActivityForm } from "@/components/prospects/activity-form";
import { getLeadDetail } from "@/lib/data/leads";
import { getOptions } from "@/lib/data/options";
import { getProfileMap, listAssignableProfiles, profileLabel } from "@/lib/data/profiles";
import { getAuthContext } from "@/lib/auth";
import { ReassignLeadCard } from "@/components/prospects/reassign-lead-card";
import {
  completeFollowUp,
  setLeadArchived,
  updateNextAction,
} from "@/app/actions/leads";
import {
  formatApprovedDp,
  formatDate,
  formatDateTime,
} from "@/lib/format";
import { isOverdue, nowLocalInput } from "@/lib/dates";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const detail = await getLeadDetail(id);
  return {
    title: detail ? detail.lead.prospect_name : "Prospect",
  };
}

function Detail({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-0.5 text-[12px]">{value || "—"}</dd>
    </div>
  );
}

export default async function ProspectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const context = await getAuthContext();
  const [detail, options, owners, profileMap] = await Promise.all([
    getLeadDetail(id),
    getOptions(),
    context.isAdmin ? listAssignableProfiles() : Promise.resolve([]),
    context.isAdmin ? getProfileMap() : Promise.resolve(new Map()),
  ]);
  if (!detail) notFound();
  const { lead, activities, financing, reservations, releases, lostSales } = detail;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = context.supabase as unknown as { from: (t: string) => any };
  const [{ data: costings }, { data: quotations }] = await Promise.all([
    db.from("costings").select("id,costing_code,vehicle_name,costing_date,bank_name,term_months,status,updated_at").eq("lead_id", lead.id).order("updated_at", { ascending: false }).limit(20),
    db.from("quotations").select("id,quotation_code,type,quotation_date,customer_name,status,updated_at").eq("lead_id", lead.id).order("updated_at", { ascending: false }).limit(20),
  ]);
  const openFollowUp =
    lead.next_action_due_date && !lead.next_action_completed_at;

  return (
    <div className="page-container">
      <PageHeader
        eyebrow={lead.lead_code}
        title={lead.prospect_name}
        description={[lead.lead_source, lead.preferred_model, lead.location, context.isAdmin ? `Owner: ${profileLabel(profileMap.get(lead.owner_id), lead.owner_id)}` : null]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link href={`/prospects/${lead.id}/edit`}>
                <Edit /> Edit
              </Link>
            </Button>
            <form action={setLeadArchived}>
              <input type="hidden" name="id" value={lead.id} />
              <input
                type="hidden"
                name="archived"
                value={lead.is_archived ? "0" : "1"}
              />
              <SubmitButton type="submit" size="sm" variant="outline" pendingText={lead.is_archived ? "Restoring…" : "Archiving…"}>
                {lead.is_archived ? <ArchiveRestore /> : <Archive />}
                {lead.is_archived ? "Restore" : "Archive"}
              </SubmitButton>
            </form>
          </>
        }
      />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-4">
        <main className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <Card className="order-1">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Prospect details</CardTitle>
              <div className="flex items-center gap-1.5">
                {lead.is_archived && <Badge tone="neutral">Archived</Badge>}
                <PipelineBadge status={lead.pipeline_status} />
              </div>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
                <Detail label="C-number" value={<span className="font-mono text-[11px]">{lead.lead_code}</span>} />
                <Detail label="Date created" value={formatDate(lead.date_created)} />
                <Detail label="Lead source" value={lead.lead_source} />
                <Detail label="Contact" value={lead.contact_number} />
                <Detail label="Email" value={lead.email} />
                <Detail label="Location" value={lead.location} />
                <Detail label="Preferred model" value={lead.preferred_model} />
                <Detail label="Transaction" value={lead.transaction} />
                <Detail label="Purchase timeline" value={formatDate(lead.purchase_timeline)} />
                <Detail label="Remarks" value={lead.remarks} />
              </dl>
            </CardContent>
          </Card>

          {context.isAdmin ? (
            <div className="order-1">
              <ReassignLeadCard
                leadId={lead.id}
                currentOwnerId={lead.owner_id}
                owners={owners.map((o) => ({ id: o.id, full_name: o.full_name, email: o.email, role: o.role ?? null }))}
              />
            </div>
          ) : null}

          <Card className="order-5">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><Calculator className="h-4 w-4" /> Costings</CardTitle>
              <Button asChild size="sm" variant="outline"><Link href={`/costing?leadId=${lead.id}`}><Plus className="h-3.5 w-3.5" /> New</Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {((costings as Array<Record<string, unknown>> | null) ?? []).length === 0 ? <p className="text-[12px] text-muted-foreground">No costings linked yet.</p> : ((costings as Array<Record<string, unknown>> | null) ?? []).map((c) => {
                const cid = String(c.id ?? "");
                const ccode = String(c.costing_code ?? cid.slice(0, 8));
                const cdate = typeof c.costing_date === "string" ? c.costing_date : null;
                const cveh = String(c.vehicle_name ?? "—");
                const cbank = String(c.bank_name ?? "—");
                const cterm = c.term_months == null ? "" : String(c.term_months);
                return (
                <Link key={cid} href={`/costing?leadId=${lead.id}&costingId=${cid}`} className="block rounded-lg border border-border px-3 py-2 hover:bg-secondary/30">
                  <div className="flex items-center justify-between gap-2"><span className="font-mono text-[11px]">{ccode}</span><span className="text-[11px] text-muted-foreground">{formatDate(cdate)}</span></div>
                  <div className="text-[12px]">{cveh}</div>
                  <div className="text-[11px] text-muted-foreground">{cbank} {cterm ? `${cterm} mo` : ""}</div>
                </Link>
                );
              })}
            </CardContent>
          </Card>

          <Card className="order-6">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4" /> Quotations</CardTitle>
              <Button asChild size="sm" variant="outline"><Link href={`/quotations?leadId=${lead.id}`}><Plus className="h-3.5 w-3.5" /> New</Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {((quotations as Array<Record<string, unknown>> | null) ?? []).length === 0 ? <p className="text-[12px] text-muted-foreground">No quotations linked yet.</p> : ((quotations as Array<Record<string, unknown>> | null) ?? []).map((q) => {
                const qid = String(q.id ?? "");
                const qcode = String(q.quotation_code ?? qid.slice(0, 8));
                const qtype = String(q.type ?? "");
                const qdate = typeof q.quotation_date === "string" ? q.quotation_date : null;
                const qname = String(q.customer_name ?? lead.prospect_name);
                return (
                <Link key={qid} href={`/quotations?leadId=${lead.id}&quotationId=${qid}`} className="block rounded-lg border border-border px-3 py-2 hover:bg-secondary/30">
                  <div className="flex items-center justify-between gap-2"><span className="font-mono text-[11px]">{qcode}</span><Badge tone={qtype === 'cash' ? 'blue' : 'green'}>{qtype}</Badge></div>
                  <div className="text-[12px]">{qname}</div>
                  <div className="text-[11px] text-muted-foreground">{formatDate(qdate)}</div>
                </Link>
                );
              })}
            </CardContent>
          </Card>

          <Card className="order-7">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Financing applications</CardTitle>
              <Button asChild size="sm" variant="outline">
                <Link href={`/financing/new?leadId=${lead.id}`}>
                  <Plus className="h-3.5 w-3.5" /> Add
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {financing.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">None.</p>
              ) : (
                financing.map((application) => { const app = application as unknown as Record<string, unknown>; return (
                  <Link
                    key={String(app.id ?? "")}
                    href={`/financing/${String(app.id ?? "")}/edit`}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 hover:bg-secondary/30"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px]">
                          {String(app.application_code ?? "—")}
                        </span>
                        <span className="text-[12px]">
                          {String(app.bank_name ?? "") || "Bank TBD"}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {String(app.vehicle_variant ?? "") || "Vehicle TBD"}
                      </div>
                    </div>
                    <FinancingBadge status={String(app.status ?? "")} />
                  </Link>
                );
                })
              )}
            </CardContent>
          </Card>

          <Card className="order-8">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Reservations &amp; units</CardTitle>
              <Button asChild size="sm" variant="outline">
                <Link href={`/reservations/new?leadId=${lead.id}`}>
                  <Plus className="h-3.5 w-3.5" /> Add
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {reservations.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">None.</p>
              ) : (
                reservations.map((reservation) => {
                  const r = reservation as unknown as Record<string, unknown>;
                  const vin = typeof r.vin === "string" && r.vin ? `VIN ${r.vin}` : "VIN —";
                  const plate = typeof r.plate_number === "string" && r.plate_number ? `Plate ${r.plate_number}` : "Plate —";
                  return (
                  <Link
                    key={reservation.id}
                    href={`/reservations/${reservation.id}/edit`}
                    className="block rounded-lg border border-border px-3 py-2 hover:bg-secondary/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px]">
                        {reservation.reservation_code}
                      </span>
                      <ReservationBadge status={reservation.current_status} />
                    </div>
                    <div className="mt-1 text-[12px]">
                      {reservation.reserved_model || "Model TBD"}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {[vin, plate, formatDate(reservation.reservation_date)].filter(Boolean).join(" · ")}
                    </div>
                  </Link>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="order-9">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Vehicle releases</CardTitle>
              <Button asChild size="sm" variant="outline">
                <Link href={`/releases/new?leadId=${lead.id}`}>
                  <Plus className="h-3.5 w-3.5" /> Add
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {releases.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">None.</p>
              ) : (
                releases.map((release) => (
                  <Link
                    key={release.id}
                    href={`/releases/${release.id}/edit`}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 hover:bg-secondary/30"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px]">
                          {release.release_code}
                        </span>
                        <span className="text-[12px] font-medium">
                          {release.model_released || "Release"}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatDate(release.release_date)}
                      </div>
                    </div>
                    <Badge tone="green">Released</Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="order-10">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Lost sales</CardTitle>
              <Button asChild size="sm" variant="outline">
                <Link href={`/lost-sales/new?leadId=${lead.id}`}>
                  <Plus className="h-3.5 w-3.5" /> Add
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {lostSales.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">None.</p>
              ) : (
                lostSales.map((lost) => (
                  <Link
                    key={lost.id}
                    href={`/lost-sales/${lost.id}`}
                    className="block rounded-lg border border-border px-3 py-2 hover:bg-secondary/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px]">
                        {lost.lost_code}
                      </span>
                      <RecoveryBadge status={lost.recovery_status} />
                    </div>
                    <div className="mt-1 text-[12px]">
                      {lost.primary_loss_reason || "No reason recorded"}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {formatDate(lost.date_marked_lost)}
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="order-11">
            <CardHeader>
              <CardTitle>Activity log</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ActivityForm
                leadId={lead.id}
                options={options}
                now={nowLocalInput()}
              />
              {activities.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No activity yet"
                  description="Log a call, message, or visit to keep the record complete."
                />
              ) : (
                <ol className="space-y-3">
                  {activities.map((activity) => (
                    <li
                      key={activity.id}
                      className="relative border-l border-border pl-4"
                    >
                      <span className="absolute top-1 -left-[5px] h-2.5 w-2.5 rounded-full bg-brand" />
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-medium">
                          {activity.activity_type || "Activity"}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(activity.activity_at)}
                        </span>
                      </div>
                      {activity.notes && (
                        <p className="mt-0.5 text-[12px] text-muted-foreground">
                          {activity.notes}
                        </p>
                      )}
                      {activity.outcome && (
                        <p className="mt-1 text-[11px]">
                          <span className="text-muted-foreground">Outcome:</span> {activity.outcome}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </main>

        <aside className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <Card className="order-2">
            <CardHeader>
              <CardTitle>Quick actions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button asChild variant="outline" size="sm" className="w-full justify-start">
                <Link href={`/costing?leadId=${lead.id}`}>
                  <Calculator /> New costing
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full justify-start">
                <Link href={`/quotations?leadId=${lead.id}`}>
                  <FileText /> New quotation
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full justify-start">
                <Link href={`/financing/new?leadId=${lead.id}`}>
                  <Landmark /> Financing application
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full justify-start">
                <Link href={`/reservations/new?leadId=${lead.id}`}>
                  <CalendarClock /> Reservation
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full justify-start">
                <Link href={`/releases/new?leadId=${lead.id}`}>
                  <Car /> Vehicle release
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full justify-start">
                <Link href={`/lost-sales/new?leadId=${lead.id}`}>
                  <TrendingDown /> Mark lost
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="order-3">
            <CardHeader>
              <CardTitle>Contact</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-[12px] break-words">
              {lead.contact_number && (
                <a
                  className="flex items-center gap-2 break-all hover:underline"
                  href={`tel:${lead.contact_number}`}
                >
                  <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span>{lead.contact_number}</span>
                </a>
              )}
              {lead.email && (
                <a
                  className="flex items-center gap-2 break-all hover:underline"
                  href={`mailto:${lead.email}`}
                >
                  <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span>{lead.email}</span>
                </a>
              )}

              {!lead.contact_number && !lead.email && !lead.location && (
                <p className="text-muted-foreground">No contact details.</p>
              )}
            </CardContent>
          </Card>

          <Card className="order-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4" /> Next action
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {openFollowUp ? (
                <div
                  className={`rounded-lg border px-3 py-2 text-[12px] ${
                    isOverdue(lead.next_action_due_date)
                      ? "border-danger/30 bg-danger/5 text-danger"
                      : "border-border bg-secondary/40"
                  }`}
                >
                  <div className="font-medium">{lead.next_action || "Follow up"}</div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    Due {formatDate(lead.next_action_due_date)}
                    {isOverdue(lead.next_action_due_date) ? " · overdue" : ""}
                  </div>
                  <form action={completeFollowUp} className="mt-2">
                    <input type="hidden" name="id" value={lead.id} />
                    <SubmitButton size="sm" variant="outline" type="submit" pendingText="Completing…">
                      <CheckCircle2 /> Mark done
                    </SubmitButton>
                  </form>
                </div>
              ) : (
                <p className="text-[12px] text-muted-foreground">
                  No open follow-up.
                </p>
              )}
              <form action={updateNextAction} className="space-y-2">
                <input type="hidden" name="id" value={lead.id} />
                <div className="space-y-1">
                  <Label htmlFor="next_action">Next action</Label>
                  <Input
                    id="next_action"
                    name="next_action"
                    defaultValue={lead.next_action ?? ""}
                    placeholder="Call to confirm visit"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="next_action_due_date">Due date</Label>
                  <Input
                    id="next_action_due_date"
                    name="next_action_due_date"
                    type="date"
                    defaultValue={lead.next_action_due_date ?? ""}
                  />
                </div>
                <SubmitButton size="sm" type="submit" className="w-full" pendingText="Saving…">
                  Save next action
                </SubmitButton>
              </form>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
