/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { getAuthContext, requireCrmAdminContext } from "@/lib/auth";
import { parseCostingWorkbook } from "@/lib/costing/workbook";

export async function GET() {
  try {
    const { supabase } = await getAuthContext();
    const { data: version } = await supabase
      .from("costing_reference_versions")
      .select("id,name,status,source_file_name,effective_date,published_at,created_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const versionId = (version as any)?.id ?? null;
    if (!versionId) return NextResponse.json({ version: null, vehicles: [], bankRates: [], insurance: [], cifs: [], rebates: [] });
    const [vehicles, bankRates, insurance, cifs, rebates] = await Promise.all([
      supabase.from("costing_unit_details").select("*").eq("version_id", versionId).order("model_name").order("variant"),
      supabase.from("costing_bank_rates").select("*").eq("version_id", versionId).order("bank_name").order("term_months"),
      supabase.from("costing_toyota_insure").select("*").eq("version_id", versionId),
      supabase.from("costing_cif").select("*").eq("version_id", versionId),
      supabase.from("costing_regular_rebates").select("*").eq("version_id", versionId),
    ]);
    return NextResponse.json({ version, vehicles: vehicles.data ?? [], bankRates: bankRates.data ?? [], insurance: insurance.data ?? [], cifs: cifs.data ?? [], rebates: rebates.data ?? [] });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  // admin: parse workbook and return preview (no write)
  try {
    await requireCrmAdminContext();
    const form = await req.formData();
    const file = form.get("workbook");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Select an .xlsx workbook." }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const parsed = await parseCostingWorkbook(buf);
    return NextResponse.json({ parsed, fileName: file.name, size: file.size });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Import failed" }, { status: 500 });
  }
}
