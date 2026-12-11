import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const leadId = searchParams.get("leadId");
    if (!leadId) return NextResponse.json({ error: "leadId is required" }, { status: 400 });

    const context = await getAuthContext();
    const { supabase, user } = context;
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let leadQuery = supabase
      .from("leads")
      .select("id,lead_code,prospect_name,preferred_model,contact_number,email,location,lead_source")
      .eq("id", leadId);
    if (!context.isAdmin) leadQuery = leadQuery.eq("owner_id", user.id);
    const { data: lead, error } = await leadQuery.maybeSingle();
    if (error) throw new Error(error.message);
    if (!lead) return NextResponse.json({ error: "Prospect not found" }, { status: 404 });

    type CostingRow = {
      id: string;
      costing_code: string;
      vehicle_name: string | null;
      costing_date: string | null;
      inputs: Record<string, unknown> | null;
      updated_at: string | null;
      owner_id?: string;
    };

    let costingsQ = supabase
      .from("costings")
      .select("id,costing_code,vehicle_name,costing_date,inputs,updated_at")
      .eq("lead_id", leadId)
      .order("costing_date", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(50);
    if (!context.isAdmin) costingsQ = costingsQ.eq("owner_id", user.id);
    const { data: costings, error: cErr } = await costingsQ;
    if (cErr) throw new Error(cErr.message);

    const rows = ((costings ?? []) as unknown as CostingRow[]).map((row) => {
      // Canonical SRP source: costing.inputs.srp (same field used by costing calculator/save payload).
      const srpRaw = row.inputs?.srp;
      const srp = srpRaw == null ? null : Number(srpRaw);
      return {
        id: String(row.id ?? ""),
        costing_code: String(row.costing_code ?? ""),
        vehicle_name: String(row.vehicle_name ?? (typeof row.inputs?.vehicleName === "string" ? row.inputs.vehicleName : "")),
        costing_date: row.costing_date ?? null,
        updated_at: row.updated_at ?? null,
        srp: Number.isFinite(srp) ? srp : null,
      };
    });

    // Quotations linked to same prospect (and owner-scoped via RLS/select filter). Used for offer prefill only.
    type QuotationRow = {
      id: string; quotation_code: string; type: "cash" | "financing"; quotation_date: string | null; costing_id: string | null;
      customer_name: string | null; payload: Record<string, unknown> | null; updated_at: string | null;
    };
    let qQ = supabase
      .from("quotations")
      .select("id,quotation_code,type,quotation_date,costing_id,customer_name,payload,updated_at")
      .eq("lead_id", leadId)
      .order("quotation_date", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(50);
    if (!context.isAdmin) qQ = qQ.eq("owner_id", user.id);
    const { data: quotations, error: qErr } = await qQ;
    if (qErr) throw new Error(qErr.message);
    const qRows = ((quotations ?? []) as unknown as QuotationRow[]).map((q) => {
      const p = (q.payload ?? {}) as Record<string, unknown>;
      const num = (v: unknown) => { if (v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
      return {
        id: String(q.id ?? ""),
        quotation_code: String(q.quotation_code ?? ""),
        type: (q.type === "cash" ? "cash" : "financing") as "cash" | "financing",
        quotation_date: q.quotation_date ?? null,
        costing_id: q.costing_id ?? null,
        vehicle_name: String(p.variant ?? p.model ?? ""),
        unit_price: num(p.unit_price),
        discount_amount: num(p.discount_amount),
        dp_percent: num(p.dp_percent),
        dp_amount: num(p.dp_amount),
        total_dp: num(p.total_dp),
        term_months: num(p.term_months),
        monthly_amortization: num(p.monthly_amortization),
        updated_at: q.updated_at ?? null,
      };
    });

    return NextResponse.json({ lead, costings: rows, quotations: qRows });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 });
  }
}
