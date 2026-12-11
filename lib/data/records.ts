import { getAuthContext } from "@/lib/auth";
import { CLOSED_PIPELINE_STATUSES, FINANCING_STATUS_FALLBACK } from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import type {
  FinancingApplication,
  Lead,
  LostSale,
  Reservation,
  VehicleRelease,
} from "@/types/database";

const TERMINAL_FINANCING_STATUSES = new Set(["Released", "Declined", "Customer withdrew"]);
const ACTIVE_FINANCING_STATUSES = FINANCING_STATUS_FALLBACK.filter(
  (status) => !TERMINAL_FINANCING_STATUSES.has(status),
);

export interface PagedFilters {
  q?: string;
  status?: string;
  bank?: string;
  reason?: string;
  recovery?: string;
  transaction?: string;
  from?: string;
  to?: string;
  overdue?: string;
  owner?: string;
  page?: number;
  pageSize?: number;
}

export interface PagedRows<T> {
  rows: T[];
  count: number;
  page: number;
  pageSize: number;
}

type LeadName = { prospect_name: string; lead_code: string };

export interface WithLead {
  prospect_name: string;
  lead_code: string;
}

function paging(filters: PagedFilters) {
  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize || 25));
  return { page, pageSize, from: (page - 1) * pageSize, to: page * pageSize - 1 };
}

function clean(value: string) {
  return value.replace(/[(),]/g, " ").trim();
}

async function leadMatchingIds(
  supabase: Awaited<ReturnType<typeof getAuthContext>>["supabase"],
  ownerId: string | null,
  q: string,
): Promise<string[]> {
  const term = `%${clean(q)}%`;
  let query = supabase
    .from("leads")
    .select("id")
    .or(
      `prospect_name.ilike.${term},lead_code.ilike.${term},contact_number.ilike.${term}`,
    );
  if (ownerId) query = query.eq("owner_id", ownerId);
  const { data } = await query.limit(200);
  return (data ?? []).map((row) => row.id);
}

type LeadMeta = LeadName & { pipeline_status: string | null; lost_at: string | null; is_archived: boolean };

async function nameMap(
  supabase: Awaited<ReturnType<typeof getAuthContext>>["supabase"],
  ownerId: string | null,
  leadIds: string[],
): Promise<Map<string, LeadMeta>> {
  const ids = [...new Set(leadIds.filter(Boolean))];
  if (!ids.length) return new Map();
  let query = supabase
    .from("leads")
    .select("id, prospect_name, lead_code, pipeline_status, lost_at, is_archived")
    .in("id", ids);
  if (ownerId) query = query.eq("owner_id", ownerId);
  const { data } = await query;
  return new Map(
    (data ?? []).map((row: { id: string; prospect_name: string; lead_code: string; pipeline_status: string | null; lost_at: string | null; is_archived: boolean }) => [
      row.id,
      { prospect_name: row.prospect_name, lead_code: row.lead_code, pipeline_status: row.pipeline_status ?? null, lost_at: row.lost_at ?? null, is_archived: !!row.is_archived },
    ]),
  );
}

export type FinancingRow = FinancingApplication & WithLead;

export async function listFinancing(
  filters: PagedFilters,
): Promise<PagedRows<FinancingRow>> {
  const context = await getAuthContext();
  const { supabase, user } = context;
  const { page, pageSize, from, to } = paging(filters);
  if (!user) return { rows: [], count: 0, page, pageSize };

  let query = supabase
    .from("financing_applications")
    .select("*", { count: "exact" });
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  else if (filters.owner) query = query.eq("owner_id", filters.owner);

  if (filters.q) {
    const term = `%${clean(filters.q)}%`;
    const ids = await leadMatchingIds(
      supabase,
      context.isAdmin ? null : user.id,
      filters.q,
    );
    const clause = `financing_code.ilike.${term},bank.ilike.${term},preferred_model.ilike.${term}`;
    query = ids.length ? query.or(`${clause},lead_id.in.(${ids.join(",")})`) : query.or(clause);
  }
  const showAll = filters.status === "all";
  const showLost = filters.status === "lost";
  const showPending = filters.status === "pending";
  const hasSpecificStatus = Boolean(filters.status) && !showAll && !showLost && !showPending;

  if (showPending) {
    query = query.in("application_status", [
      "For assessment",
      "Application submitted",
      "Pending documents",
      "Pending unit",
    ]);
  } else if (hasSpecificStatus) {
    // Specific status selected (including Approved/Released/Declined/Customer withdrew etc.)
    query = query.eq("application_status", filters.status!);
  }
  if (filters.bank) query = query.eq("bank", filters.bank);
  if (filters.from) query = query.gte("date_submitted", filters.from);
  if (filters.to) query = query.lte("date_submitted", filters.to);

  const { data: lostLeadRows } = await (
    context.isAdmin
      ? supabase.from("leads").select("id").in("pipeline_status", [...CLOSED_PIPELINE_STATUSES])
      : supabase.from("leads").select("id").eq("owner_id", user.id).in("pipeline_status", [...CLOSED_PIPELINE_STATUSES])
  );
  const lostLeadIds = (lostLeadRows ?? []).map((r: { id: string }) => r.id).filter(Boolean);
  if (showLost) {
    if (lostLeadIds.length) query = query.in("lead_id", lostLeadIds);
    else return { rows: [], count: 0, page, pageSize };
  } else if (!filters.status || filters.status === "active") {
    // Default/active view: active applications (includes Approved), not terminal, and prospect not closed/lost.
    // Explicit date range may still be applied above.
    query = query.in("application_status", ACTIVE_FINANCING_STATUSES);
    if (lostLeadIds.length) {
      query = query.not("lead_id", "in", `(${lostLeadIds.join(",")})`);
    }
  }
  // "all" shows all applications including closed/terminal; specific terminal statuses remain queryable.

  const { data, count, error } = await query
    .order("date_submitted", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load financing: ${error.message}`);

  const names = await nameMap(
    supabase,
    context.isAdmin ? null : user.id,
    (data ?? []).map((row) => row.lead_id),
  );
  const rows = (data ?? []).map((row) => {
    const meta = names.get(row.lead_id);
    return {
      ...row,
      ...(meta ?? { prospect_name: "Unknown prospect", lead_code: "—" }),
      lead_pipeline_status: meta?.pipeline_status ?? null,
      lead_is_lost: (meta?.pipeline_status ?? null) === "Lost",
    };
  });
  return { rows, count: count ?? 0, page, pageSize };
}

export async function getFinancing(id: string) {
  const context = await getAuthContext();
  const { supabase, user } = context;
  if (!user) return null;
  let query = supabase
    .from("financing_applications")
    .select("*");
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  query = query.eq("id", id);
  const { data } = await query.maybeSingle();
  return data ?? null;
}

export async function getFinancingBorrowers(financingApplicationId: string) {
  const context = await getAuthContext();
  const { supabase, user } = context;
  if (!user) return [] as Array<Record<string, unknown>>;
  const db = supabase as unknown as { from: (t: string) => { select: (cols: string) => { eq: (c: string, v: string) => { eq: (c: string, v: string) => Promise<{ data: unknown[] | null; error: { message?: string } | null }> } & Promise<{ data: unknown[] | null; error: { message?: string } | null }> } } };
  const base = db.from("financing_borrowers").select("*").eq("financing_application_id", financingApplicationId);
  const res = context.isAdmin ? await base : await base.eq("owner_id", user.id);
  const { data, error } = res;
  if (error) {
    // Table may not exist before migration approval/application.
    const msg = String(error.message || "").toLowerCase();
    if (msg.includes("financing_borrowers") && (msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("relation"))) return [];
    throw new Error(`Could not load financing borrower details: ${error.message ?? "unknown error"}`);
  }
  return (data ?? []) as Array<Record<string, unknown>>;
}

export async function getFinancingPrintData(id: string) {
  const context = await getAuthContext();
  const { supabase, user } = context;
  if (!user) return null;
  let appQuery = supabase.from("financing_applications").select("*").eq("id", id);
  if (!context.isAdmin) appQuery = appQuery.eq("owner_id", user.id);
  const { data: app, error } = await appQuery.maybeSingle();
  if (error) throw new Error(error.message);
  if (!app) return null;

  let leadQuery = supabase.from("leads").select("id,lead_code,prospect_name,preferred_model,contact_number,email,location,lead_source").eq("id", app.lead_id);
  if (!context.isAdmin) leadQuery = leadQuery.eq("owner_id", user.id);
  const { data: lead } = await leadQuery.maybeSingle();

  const borrowers = await getFinancingBorrowers(id);
  return { app, lead: lead ?? null, borrowers };
}

export type ReservationRow = Reservation & WithLead;

export async function listReservations(
  filters: PagedFilters,
): Promise<PagedRows<ReservationRow>> {
  const context = await getAuthContext();
  const { supabase, user } = context;
  const { page, pageSize, from, to } = paging(filters);
  if (!user) return { rows: [], count: 0, page, pageSize };

  let query = supabase
    .from("reservations")
    .select("*", { count: "exact" });
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  else if (filters.owner) query = query.eq("owner_id", filters.owner);

  if (filters.q) {
    const term = `%${clean(filters.q)}%`;
    const ids = await leadMatchingIds(
      supabase,
      context.isAdmin ? null : user.id,
      filters.q,
    );
    const clause = `reservation_code.ilike.${term},reserved_model.ilike.${term},sales_channel.ilike.${term}`;
    query = ids.length ? query.or(`${clause},lead_id.in.(${ids.join(",")})`) : query.or(clause);
  }
  if (filters.status) query = query.eq("current_status", filters.status);
  if (filters.overdue === "1") {
    query = query
      .lt("expected_release_date", todayISO())
      .not("current_status", "in", "(Released,Cancelled)");
  }
  if (filters.from) query = query.gte("reservation_date", filters.from);
  if (filters.to) query = query.lte("reservation_date", filters.to);

  const { data, count, error } = await query
    .order("expected_release_date", { ascending: true, nullsFirst: false })
    .order("reservation_date", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load reservations: ${error.message}`);

  const names = await nameMap(
    supabase,
    context.isAdmin ? null : user.id,
    (data ?? []).map((row) => row.lead_id),
  );
  const rows = (data ?? []).map((row) => ({
    ...row,
    ...(names.get(row.lead_id) ?? { prospect_name: "Unknown prospect", lead_code: "—" }),
  }));
  return { rows, count: count ?? 0, page, pageSize };
}

export async function getReservation(id: string) {
  const context = await getAuthContext();
  const { supabase, user } = context;
  if (!user) return null;
  let query = supabase
    .from("reservations")
    .select("*");
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  query = query.eq("id", id);
  const { data } = await query.maybeSingle();
  return data ?? null;
}

export async function getReservationPicker(): Promise<
  Pick<Reservation, "id" | "reservation_code" | "lead_id" | "reserved_model" | "current_status">[]
> {
  const context = await getAuthContext();
  const { supabase, user } = context;
  if (!user) return [];
  let query = supabase
    .from("reservations")
    .select("id, reservation_code, lead_id, reserved_model, current_status")
    .order("reservation_date", { ascending: false });
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  const { data } = await query;
  return data ?? [];
}

export type ReleaseRow = VehicleRelease & WithLead;

export async function listReleases(
  filters: PagedFilters,
): Promise<PagedRows<ReleaseRow>> {
  const context = await getAuthContext();
  const { supabase, user } = context;
  const { page, pageSize, from, to } = paging(filters);
  if (!user) return { rows: [], count: 0, page, pageSize };

  let query = supabase
    .from("vehicle_releases")
    .select("*", { count: "exact" });
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  else if (filters.owner) query = query.eq("owner_id", filters.owner);

  if (filters.q) {
    const term = `%${clean(filters.q)}%`;
    const ids = await leadMatchingIds(
      supabase,
      context.isAdmin ? null : user.id,
      filters.q,
    );
    const clause = `release_code.ilike.${term},model_released.ilike.${term},bank.ilike.${term}`;
    query = ids.length ? query.or(`${clause},lead_id.in.(${ids.join(",")})`) : query.or(clause);
  }
  if (filters.transaction) query = query.eq("transaction", filters.transaction);
  if (filters.bank) query = query.eq("bank", filters.bank);
  if (filters.from) query = query.gte("release_date", filters.from);
  if (filters.to) query = query.lte("release_date", filters.to);

  const { data, count, error } = await query
    .order("release_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load releases: ${error.message}`);

  const names = await nameMap(
    supabase,
    context.isAdmin ? null : user.id,
    (data ?? []).map((row) => row.lead_id),
  );
  const rows = (data ?? []).map((row) => ({
    ...row,
    ...(names.get(row.lead_id) ?? { prospect_name: "Unknown prospect", lead_code: "—" }),
  }));
  return { rows, count: count ?? 0, page, pageSize };
}

export async function getRelease(id: string) {
  const context = await getAuthContext();
  const { supabase, user } = context;
  if (!user) return null;
  let query = supabase
    .from("vehicle_releases")
    .select("*");
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  query = query.eq("id", id);
  const { data } = await query.maybeSingle();
  return data ?? null;
}

export type LostRow = LostSale & WithLead;

export async function listLostSales(
  filters: PagedFilters,
): Promise<PagedRows<LostRow>> {
  const context = await getAuthContext();
  const { supabase, user } = context;
  const { page, pageSize, from, to } = paging(filters);
  if (!user) return { rows: [], count: 0, page, pageSize };

  let query = supabase
    .from("lost_sales")
    .select("*", { count: "exact" });
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  else if (filters.owner) query = query.eq("owner_id", filters.owner);

  if (filters.q) {
    const term = `%${clean(filters.q)}%`;
    const ids = await leadMatchingIds(
      supabase,
      context.isAdmin ? null : user.id,
      filters.q,
    );
    const clause = `lost_code.ilike.${term},primary_loss_reason.ilike.${term},competitor_alternative.ilike.${term}`;
    query = ids.length ? query.or(`${clause},lead_id.in.(${ids.join(",")})`) : query.or(clause);
  }
  if (filters.reason) query = query.eq("primary_loss_reason", filters.reason);
  if (filters.recovery) {
    query = query.eq(
      "recovery_status",
      filters.recovery as "open" | "recovered" | "closed",
    );
  }
  if (filters.from) query = query.gte("date_marked_lost", filters.from);
  if (filters.to) query = query.lte("date_marked_lost", filters.to);

  const { data, count, error } = await query
    .order("date_marked_lost", { ascending: false })
    .range(from, to);
  if (error) throw new Error(`Could not load lost sales: ${error.message}`);

  const names = await nameMap(
    supabase,
    context.isAdmin ? null : user.id,
    (data ?? []).map((row) => row.lead_id),
  );
  const rows = (data ?? []).map((row) => ({
    ...row,
    ...(names.get(row.lead_id) ?? { prospect_name: "Unknown prospect", lead_code: "—" }),
  }));
  return { rows, count: count ?? 0, page, pageSize };
}

export async function getLostSale(id: string) {
  const context = await getAuthContext();
  const { supabase, user } = context;
  if (!user) return null;
  let query = supabase
    .from("lost_sales")
    .select("*");
  if (!context.isAdmin) query = query.eq("owner_id", user.id);
  query = query.eq("id", id);
  const { data } = await query.maybeSingle();
  return data ?? null;
}

export type LeadPicker = Pick<
  Lead,
  "id" | "lead_code" | "prospect_name" | "preferred_model" | "lead_source"
>;

export type FinancingBankRateOption = {
  id: string;
  bank_name: string;
  term_months: number;
  aor_percent: number | null;
  is_available: boolean;
};

export async function getPublishedFinancingBankRates(): Promise<FinancingBankRateOption[]> {
  const { supabase } = await getAuthContext();
  type AnyQ = { eq: (...a: unknown[]) => AnyQ; order: (...a: unknown[]) => AnyQ; limit: (...a: unknown[]) => AnyQ; maybeSingle: () => Promise<{ data: { id?: string } | null; error: unknown }>; } & Promise<{ data: unknown[] | null; error: unknown }>;
  const db = supabase as unknown as { from: (table: string) => { select: (cols: string) => AnyQ } };
  const versionRes = await db
    .from("costing_reference_versions")
    .select("id")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const versionId = (versionRes.data as { id?: string } | null)?.id;
  if (!versionId) return [];
  const ratesRes = await db
    .from("costing_bank_rates")
    .select("id,bank_name,term_months,aor_percent,is_available")
    .eq("version_id", versionId)
    .order("bank_name")
    .order("term_months");
  if (ratesRes.error) return [];
  return (((ratesRes.data ?? []) as Array<Record<string, unknown>>)).map((r) => ({
    id: String(r.id ?? ""),
    bank_name: String(r.bank_name ?? ""),
    term_months: Number(r.term_months),
    aor_percent: r.aor_percent == null ? null : Number(r.aor_percent),
    is_available: r.is_available !== false,
  }));
}
