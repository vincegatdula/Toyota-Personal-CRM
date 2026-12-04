import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export const TRANSACTION_DEPENDENT_STATUSES = new Set([
  "Application Submitted",
  "Application Approved",
  "Approved",
  "Reserved",
  "Vehicle Released",
  "Lost",
]);

export const STATUS_SUPPORT_MESSAGES: Record<string, string> = {
  "Application Submitted":
    "Add or update a financing application in the Financing module before setting this status.",
  "Application Approved":
    "Record an approved financing application in the Financing module before setting this status.",
  Approved:
    "Record an approved financing application in the Financing module before setting this status.",
  Reserved:
    "Create a reservation in the Reservations & Units module before setting this status.",
  "Vehicle Released":
    "Record a vehicle release in the Vehicle Releases module before setting this status.",
  Lost:
    "Use the Mark as Lost workflow in the Lost Sales module before setting this status.",
};

export function isTransactionDependentStatus(status: string | null | undefined) {
  return Boolean(status && TRANSACTION_DEPENDENT_STATUSES.has(status));
}

export async function hasSupportingRecord(
  supabase: Client,
  ownerId: string | null,
  leadId: string,
  status: string,
): Promise<boolean> {
  if (status === "Application Submitted") {
    let q = supabase
      .from("financing_applications")
      .select("id")
      .eq("lead_id", leadId)
      .limit(1);
    if (ownerId) q = q.eq("owner_id", ownerId);
    const { data } = await q.maybeSingle();
    return Boolean(data);
  }
  if (status === "Application Approved" || status === "Approved") {
    let q = supabase
      .from("financing_applications")
      .select("id")
      .eq("lead_id", leadId)
      .in("application_status", ["Approved", "Released"])
      .limit(1);
    if (ownerId) q = q.eq("owner_id", ownerId);
    const { data } = await q.maybeSingle();
    return Boolean(data);
  }
  if (status === "Reserved") {
    let q = supabase
      .from("reservations")
      .select("id")
      .eq("lead_id", leadId)
      .neq("current_status", "Cancelled")
      .limit(1);
    if (ownerId) q = q.eq("owner_id", ownerId);
    const { data } = await q.maybeSingle();
    return Boolean(data);
  }
  if (status === "Vehicle Released") {
    let q = supabase
      .from("vehicle_releases")
      .select("id")
      .eq("lead_id", leadId)
      .limit(1);
    if (ownerId) q = q.eq("owner_id", ownerId);
    const { data } = await q.maybeSingle();
    return Boolean(data);
  }
  if (status === "Lost") {
    let q = supabase
      .from("lost_sales")
      .select("id")
      .eq("lead_id", leadId)
      .limit(1);
    if (ownerId) q = q.eq("owner_id", ownerId);
    const { data } = await q.maybeSingle();
    return Boolean(data);
  }
  return true;
}

export async function assertStatusHasSupport(
  supabase: Client,
  ownerId: string | null,
  leadId: string,
  status: string,
) {
  if (!isTransactionDependentStatus(status)) return;
  const ok = await hasSupportingRecord(supabase, ownerId, leadId, status);
  if (!ok) {
    throw new Error(
      STATUS_SUPPORT_MESSAGES[status] ||
        "Record the required business activity in its module before setting this status.",
    );
  }
}

const STATUS_RANK: Record<string, number> = {
  "New Prospect": 10,
  Contacted: 20,
  Qualified: 30,
  "Quotation Given": 40,
  "Financing Assessment": 50,
  "Application Submitted": 60,
  "Application Approved": 70,
  Approved: 70,
  Reserved: 80,
  "Pending Unit": 85,
  "Vehicle Released": 90,
  Lost: 100,
};

export function shouldAdvanceStatus(current: string | null | undefined, next: string) {
  if (!current) return true;
  if (current === next) return false;
  if (current === "Vehicle Released") return false;
  if (current === "Lost" && next !== "Lost") return false;
  const currentRank = STATUS_RANK[current] ?? 0;
  const nextRank = STATUS_RANK[next] ?? 0;
  return nextRank > currentRank;
}
