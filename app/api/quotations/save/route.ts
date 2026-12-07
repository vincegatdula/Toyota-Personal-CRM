/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthContext();
    if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
    const db = supabase as any;
    const body = await req.json();
    const id = body.id || null;
    const row = {
      owner_id: user.id,
      lead_id: body.lead_id || null,
      costing_id: body.costing_id || null,
      type: body.type === "cash" ? "cash" : "financing",
      status: body.status || "draft",
      quotation_date: body.quotation_date || new Date().toISOString().slice(0,10),
      customer_name: body.customer_name || null,
      payload: body.payload || body,
      updated_at: new Date().toISOString(),
    };
    if (id) {
      const { data, error } = await db.from("quotations").update(row as any).eq("id", id).select("id,quotation_code").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "Not found or access denied." }, { status: 404 });
      return NextResponse.json({ ok: true, id: (data as any).id, code: (data as any).quotation_code });
    }
    const { data, error } = await db.from("quotations").insert(row as any).select("id,quotation_code").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, id: (data as any).id, code: (data as any).quotation_code });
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
    let q = db.from("quotations").select("id,quotation_code,type,status,quotation_date,customer_name,lead_id,costing_id,payload,updated_at").order("updated_at",{ascending:false}).limit(50);
    if (id) q = q.eq("id", id);
    if (leadId) q = q.eq("lead_id", leadId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return NextResponse.json({ rows: data ?? [] });
  } catch (e:any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
