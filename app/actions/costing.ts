/* eslint-disable @typescript-eslint/no-explicit-any */
"use server";

import { revalidatePath } from "next/cache";
import { getAuthContext, requireCrmAdminContext } from "@/lib/auth";
import { actionError, n, type ActionState } from "@/lib/actions-helpers";
import { parseCostingWorkbook } from "@/lib/costing/workbook";

export async function saveCostingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { supabase, user } = await getAuthContext();
    if (!user) throw new Error('Not authenticated.');
    const db = supabase as any;
    const id = n(formData.get("id"));
    const payloadRaw = n(formData.get("payload"));
    if (!payloadRaw) throw new Error("Missing costing payload.");
    const payload = JSON.parse(payloadRaw);
    const row = {
      owner_id: user.id,
      lead_id: n(formData.get("lead_id")),
      reference_version_id: n(formData.get("reference_version_id")),
      status: "saved",
      mode: payload?.input?.mode === "manual" ? "manual" : "automatic",
      target_unit_income_percent: Number(payload?.input?.targetUnitIncomePercent ?? 0.0126),
      customer_name: n(formData.get("customer_name")) ?? payload?.input?.customerName ?? null,
      mp_name: n(formData.get("mp_name")),
      group_name: n(formData.get("group_name")),
      costing_date: n(formData.get("costing_date")) ?? new Date().toISOString().slice(0, 10),
      vehicle_name: payload?.input?.vehicleName ?? null,
      bank_name: payload?.input?.bankName ?? null,
      term_months: payload?.input?.termMonths ?? null,
      inputs: payload?.input ?? {},
      result: payload?.result ?? {},
      notes: n(formData.get("notes")),
    };
    let savedId = id;
    if (id) {
      const { data, error } = await db.from("costings").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).select("id").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("Costing not found or access denied.");
      savedId = (data as any).id;
    } else {
      const { data, error } = await db.from("costings").insert(row as any).select("id").single();
      if (error) throw new Error(error.message);
      savedId = (data as any).id;
    }
    revalidatePath("/costing");
    if (row.lead_id) revalidatePath(`/prospects/${row.lead_id}`);
    return { ok: true, message: `Costing saved${savedId ? ` (${savedId.slice(0,8)})` : ""}.`, values: { id: savedId || "" } };
  } catch (e) { return actionError(e); }
}

export async function loadCostingAction(id: string) {
  const { supabase } = await getAuthContext();
  const db = supabase as any;
  const { data, error } = await db.from("costings").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function listCostingsForLead(leadId: string) {
  const { supabase } = await getAuthContext();
  const db = supabase as any;
  const { data } = await db.from("costings").select("id,costing_code,vehicle_name,customer_name,costing_date,bank_name,term_months,status,updated_at").eq("lead_id", leadId).order("updated_at", { ascending: false }).limit(50);
  return data ?? [];
}

export async function listRecentCostings() {
  const { supabase } = await getAuthContext();
  const db = supabase as any;
  const { data } = await db.from("costings").select("id,costing_code,vehicle_name,customer_name,costing_date,bank_name,term_months,status,updated_at,lead_id").order("updated_at", { ascending: false }).limit(30);
  return data ?? [];
}

export async function importCostingWorkbookAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await requireCrmAdminContext();
    const file = formData.get("workbook");
    if (!(file instanceof File) || file.size === 0) throw new Error("Select a workbook file (.xlsx).");
    const buf = Buffer.from(await file.arrayBuffer());
    const parsed = await parseCostingWorkbook(buf);
    return { ok: true, message: `Parsed ${parsed.units.length} units, ${parsed.bankRates.length} bank rates, ${parsed.insurance.length} insurance rows, ${parsed.cifs.length} CIF rows, ${parsed.rebates.length} rebate rows.`, values: { preview: JSON.stringify(parsed).slice(0, 0) } , ...( { previewData: parsed } as any) };
  } catch (e) { return actionError(e); }
}
