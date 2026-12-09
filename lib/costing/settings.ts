/* eslint-disable @typescript-eslint/no-explicit-any */
import { getAuthContext } from "@/lib/auth";
import { DEFAULT_COSTING_RULE_CONFIG } from "./engine";
import { COSTING_RULES_SETTINGS_KEY, normalizeCostingRuleConfig } from "./rules";
import type { CostingRuleConfig } from "./types";

export async function getPublishedCostingRuleConfig(): Promise<CostingRuleConfig> {
  try {
    const { supabase } = await getAuthContext();
    const { data } = await (supabase as any)
      .from("app_settings")
      .select("value")
      .eq("key", COSTING_RULES_SETTINGS_KEY)
      .maybeSingle();
    if (!data?.value) return DEFAULT_COSTING_RULE_CONFIG;
    return normalizeCostingRuleConfig(data.value);
  } catch {
    return DEFAULT_COSTING_RULE_CONFIG;
  }
}
