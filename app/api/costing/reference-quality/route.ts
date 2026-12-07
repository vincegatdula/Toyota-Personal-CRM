import { NextResponse } from "next/server";
import { requireCrmAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

type VehiclePatch = {
  model_group?: 1 | 2 | null;
  srp?: number | null;
  dealer_price?: number | null;
  pdi_gas_pms?: number | null;
  door_handle?: number | null;
  commission?: number | null;
};
type BankRatePatch = {
  aor_percent?: number | null;
  total_di_si_percent?: number | null;
  is_available?: boolean;
  missing_fields?: string[];
};
type VersionRow = { id: string; name: string; status: string };
type VehicleRow = { model_group: number | null; srp: number | null; dealer_price: number | null };
type BankRateRow = { aor_percent: number | null; total_di_si_percent: number | null; is_available: boolean | null };

export async function GET() {
  try {
    await requireCrmAdminContext();
    const admin = createAdminClient();
    const versionRes = await admin.from("costing_reference_versions").select("id,name,status").in("status",["published","draft"]).order("published_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const version = versionRes.data as VersionRow | null;
    if (!version) return NextResponse.json({ version: null, vehicles: [], bankRates: [] });
    const [vehicles, bankRates] = await Promise.all([
      admin.from("costing_unit_details").select("id,lot_code,model_name,variant,model_group,srp,dealer_price,pdi_gas_pms,door_handle,commission").eq("version_id", version.id).order("model_name").limit(1000),
      admin.from("costing_bank_rates").select("id,bank_name,term_months,aor_percent,total_di_si_percent,is_available,missing_fields").eq("version_id", version.id).order("bank_name").order("term_months").limit(1000),
    ]);
    const vRows = ((vehicles.data ?? []) as VehicleRow[]).filter((v) => v.model_group == null || v.srp == null || v.dealer_price == null);
    const bRows = ((bankRates.data ?? []) as BankRateRow[]).filter((b) => !b.is_available || b.aor_percent == null || b.total_di_si_percent == null);
    return NextResponse.json({ version, vehicles: vRows, bankRates: bRows });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireCrmAdminContext();
    const admin = createAdminClient();
    const body = await req.json() as Record<string, unknown>;
    const id = String(body.id || "");
    const table = String(body.table || "");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    if (table === "vehicle") {
      const patch: VehiclePatch = {};
      if (body.model_group === 1 || body.model_group === 2) patch.model_group = body.model_group;
      if (body.model_group === null) patch.model_group = null;
      if (body.srp !== undefined) patch.srp = body.srp === "" || body.srp == null ? null : Number(body.srp);
      if (body.dealer_price !== undefined) patch.dealer_price = body.dealer_price === "" || body.dealer_price == null ? null : Number(body.dealer_price);
      if (body.pdi_gas_pms !== undefined) patch.pdi_gas_pms = body.pdi_gas_pms === "" || body.pdi_gas_pms == null ? null : Number(body.pdi_gas_pms);
      if (body.door_handle !== undefined) patch.door_handle = body.door_handle === "" || body.door_handle == null ? null : Number(body.door_handle);
      if (body.commission !== undefined) patch.commission = body.commission === "" || body.commission == null ? null : Number(body.commission);
      const { error } = await admin.from("costing_unit_details").update(patch as never).eq("id", id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    if (table === "bank_rate") {
      const patch: BankRatePatch = {};
      if (body.aor_percent !== undefined) patch.aor_percent = body.aor_percent === "" || body.aor_percent == null ? null : Number(body.aor_percent);
      if (body.total_di_si_percent !== undefined) patch.total_di_si_percent = body.total_di_si_percent === "" || body.total_di_si_percent == null ? null : Number(body.total_di_si_percent);
      const existingRes = await admin.from("costing_bank_rates").select("aor_percent,total_di_si_percent").eq("id", id).maybeSingle();
      const existing = existingRes.data as { aor_percent: number | null; total_di_si_percent: number | null } | null;
      const finalAor = body.aor_percent !== undefined ? patch.aor_percent : existing?.aor_percent;
      const finalDisi = body.total_di_si_percent !== undefined ? patch.total_di_si_percent : existing?.total_di_si_percent;
      const miss: string[] = [];
      if (finalAor == null) miss.push("aor");
      if (finalDisi == null) miss.push("total_di_si");
      patch.is_available = miss.length === 0;
      patch.missing_fields = miss;
      const { error } = await admin.from("costing_bank_rates").update(patch as never).eq("id", id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown table" }, { status: 400 });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
