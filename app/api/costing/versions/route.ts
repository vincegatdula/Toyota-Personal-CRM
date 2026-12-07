/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { requireCrmAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    await requireCrmAdminContext();
    const admin = createAdminClient() as any;
    const { data, error } = await admin.from("costing_reference_versions").select("id,name,status,source_file_name,effective_date,published_at,created_at,notes").order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return NextResponse.json({ versions: data ?? [] });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireCrmAdminContext();
    const admin = createAdminClient() as any;
    const body = await req.json();
    const id = String(body.id || "");
    const action = String(body.action || "");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    if (action === "publish") {
      await admin.from("costing_reference_versions").update({ status: "archived" }).eq("status", "published").neq("id", id);
      const { error } = await admin.from("costing_reference_versions").update({ status: "published", published_at: new Date().toISOString() }).eq("id", id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    if (action === "archive") {
      const { error } = await admin.from("costing_reference_versions").update({ status: "archived" }).eq("id", id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
