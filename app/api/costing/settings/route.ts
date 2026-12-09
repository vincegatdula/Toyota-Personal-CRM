/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { getAuthContext, requireCrmAdminContext } from "@/lib/auth";
import { COSTING_RULES_SETTINGS_KEY, normalizeCostingRuleConfig } from "@/lib/costing/rules";
import { DEFAULT_COSTING_RULE_CONFIG } from "@/lib/costing/engine";

export async function GET() {
  try {
    const { supabase } = await getAuthContext();
    const { data, error } = await (supabase as any).from("app_settings").select("id,key,value,updated_at").eq("key", COSTING_RULES_SETTINGS_KEY).maybeSingle();
    if (error) throw new Error(error.message);
    return NextResponse.json({ config: data?.value ? normalizeCostingRuleConfig(data.value) : DEFAULT_COSTING_RULE_CONFIG, updated_at: data?.updated_at ?? null, source: data ? "db" : "default" });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { supabase, user } = await requireCrmAdminContext();
    const body = await req.json();
    const config = normalizeCostingRuleConfig(body?.config ?? body);
    const { error } = await (supabase as any).from("app_settings").upsert({
      owner_id: user.id,
      key: COSTING_RULES_SETTINGS_KEY,
      value: config,
      updated_at: new Date().toISOString(),
    }, { onConflict: "owner_id,key" });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, config });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Save failed" }, { status: 500 });
  }
}
