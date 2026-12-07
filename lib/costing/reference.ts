/* eslint-disable @typescript-eslint/no-explicit-any */
import { getAuthContext, requireCrmAdminContext } from "@/lib/auth";
import type { SupabaseClient } from "@supabase/supabase-js";

export type RefKind = "vehicle" | "insurance" | "cif" | "rebate" | "bank_rate";

export interface PublishedRefs {
  versionId: string | null;
  vehicles: any[];
  insurance: any[];
  cifs: any[];
  rebates: any[];
  bankRates: any[];
}

export async function getPublishedVersionId(supabase: SupabaseClient): Promise<string | null> {
  const { data } = await supabase
    .from("costing_reference_versions")
    .select("id")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as any)?.id ?? null;
}

export async function getPublishedRefs(): Promise<PublishedRefs> {
  const { supabase } = await getAuthContext();
  const versionId = await getPublishedVersionId(supabase as any);
  if (!versionId) return { versionId: null, vehicles: [], insurance: [], cifs: [], rebates: [], bankRates: [] };
  const [vehicles, insurance, cifs, rebates, bankRates] = await Promise.all([
    supabase.from("costing_vehicle_refs").select("*").eq("version_id", versionId).order("model_group").order("variant_name"),
    supabase.from("costing_insurance_refs").select("*").eq("version_id", versionId),
    supabase.from("costing_cif_refs").select("*").eq("version_id", versionId),
    supabase.from("costing_rebate_refs").select("*").eq("version_id", versionId),
    supabase.from("costing_bank_rate_refs").select("*").eq("version_id", versionId).order("bank_name").order("term_months"),
  ]);
  return {
    versionId,
    vehicles: (vehicles.data as any[]) ?? [],
    insurance: (insurance.data as any[]) ?? [],
    cifs: (cifs.data as any[]) ?? [],
    rebates: (rebates.data as any[]) ?? [],
    bankRates: (bankRates.data as any[]) ?? [],
  };
}

export async function getAdminRefsForVersion(versionId: string) {
  await requireCrmAdminContext();
  const { supabase } = await getAuthContext();
  const [v, i, c, r, b] = await Promise.all([
    supabase.from("costing_vehicle_refs").select("*").eq("version_id", versionId).order("variant_name").limit(1000),
    supabase.from("costing_insurance_refs").select("*").eq("version_id", versionId).limit(1000),
    supabase.from("costing_cif_refs").select("*").eq("version_id", versionId).limit(1000),
    supabase.from("costing_rebate_refs").select("*").eq("version_id", versionId).limit(1000),
    supabase.from("costing_bank_rate_refs").select("*").eq("version_id", versionId).order("bank_name").order("term_months").limit(1000),
  ]);
  return { vehicles: v.data ?? [], insurance: i.data ?? [], cifs: c.data ?? [], rebates: r.data ?? [], bankRates: b.data ?? [] };
}
