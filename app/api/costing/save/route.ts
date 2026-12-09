/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { computeAuthoritativeCosting, getCostingRuleConfigForSave } from "@/lib/costing/server";

export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthContext();
    if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
    const db = supabase as any;
    const body = await req.json();
    const id = body.id || null;
    const ruleConfig = await getCostingRuleConfigForSave(supabase as any);
    const { normalized: input, result } = computeAuthoritativeCosting(body.input ?? {}, ruleConfig);

    // PC draft allowed, but never mark as financially finalized when unverified.
    const status = (input.costingType === "pc" && !result.pcRuleConfigured) ? "draft" : "saved";

    const row = {
      owner_id: user.id,
      lead_id: body.lead_id || null,
      reference_version_id: body.reference_version_id || null,
      status,
      mode: input.mode === "manual" ? "manual" : "automatic",
      target_unit_income_percent: Number(input.targetUnitIncomePercent ?? 0.0126),
      customer_name: body.customer_name || null,
      mp_name: body.mp_name || null,
      group_name: body.group_name || null,
      costing_date: body.costing_date || new Date().toISOString().slice(0, 10),
      vehicle_name: input.vehicleName || null,
      bank_name: input.bankName || null,
      term_months: input.termMonths ?? null,
      inputs: { ...input, ruleConfigSnapshot: ruleConfig, costingType: input.costingType, cmf: result.cmf, cmfAutoAmount: result.cmfAutoAmount, cmfSource: result.cmfSource, cmfRuleLabel: result.cmfRuleLabel },
      result,
      notes: body.notes || null,
    };
    if (id) {
      const { data, error } = await db.from("costings").update({ ...row, updated_at: new Date().toISOString() } as any).eq("id", id).select("id,costing_code").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "Not found or access denied." }, { status: 404 });
      return NextResponse.json({ ok: true, id: (data as any).id, code: (data as any).costing_code, status, result });
    }
    const { data, error } = await db.from("costings").insert(row as any).select("id,costing_code").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, id: (data as any).id, code: (data as any).costing_code, status, result });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Save failed" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { supabase } = await getAuthContext();
    const db = supabase as any;
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const leadId = searchParams.get("leadId");
    let q = db.from("costings").select("id,costing_code,vehicle_name,customer_name,costing_date,bank_name,term_months,status,updated_at,lead_id,inputs,result,notes,reference_version_id,owner_id").order("updated_at", { ascending: false }).limit(50);
    if (id) q = q.eq("id", id);
    if (leadId) q = q.eq("lead_id", leadId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return NextResponse.json({ rows: data ?? [] });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
