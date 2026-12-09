/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CostingRuleConfig } from "./types";
import { DEFAULT_COSTING_RULE_CONFIG } from "./engine";

export const COSTING_RULES_SETTINGS_KEY = "costing_rules_v1";

export function normalizeCostingRuleConfig(raw: any): CostingRuleConfig {
  const d = DEFAULT_COSTING_RULE_CONFIG;
  const src = raw && typeof raw === "object" ? raw : {};
  const cmfRules = Array.isArray(src.cmfRules) ? src.cmfRules
    .map((r: any) => ({
      bankName: String(r?.bankName || "").trim(),
      mode: r?.mode === "manual" ? "manual" : "formula",
      amountFinancedFactor: Number.isFinite(Number(r?.amountFinancedFactor)) ? Number(r.amountFinancedFactor) : undefined,
      fixedCharge: Number.isFinite(Number(r?.fixedCharge)) ? Number(r.fixedCharge) : undefined,
      pcSurcharge: Number.isFinite(Number(r?.pcSurcharge)) ? Number(r.pcSurcharge) : undefined,
      label: typeof r?.label === "string" ? r.label : undefined,
    }))
    .filter((r: any) => r.bankName) : d.cmfRules;
  const pc = src.pcNetDiRule && typeof src.pcNetDiRule === "object" ? {
    enabled: src.pcNetDiRule.enabled !== false,
    percent: Number(src.pcNetDiRule.percent),
    basis: src.pcNetDiRule.basis === "amount_financed" ? "amount_financed" : src.pcNetDiRule.basis === "srp" ? "srp" : "",
  } : null;
  const pcNetDiRule = pc && pc.enabled && (pc.basis === "srp" || pc.basis === "amount_financed") && Number.isFinite(pc.percent) && pc.percent > 0
    ? { enabled: true, percent: pc.percent, basis: pc.basis as "srp" | "amount_financed" }
    : null;
  return {
    defaultBankName: String(src.defaultBankName || d.defaultBankName).trim() || d.defaultBankName,
    defaultTermMonths: Number.isFinite(Number(src.defaultTermMonths)) && Number(src.defaultTermMonths) > 0 ? Number(src.defaultTermMonths) : d.defaultTermMonths,
    defaultCostingType: src.defaultCostingType === "pc" ? "pc" : "regular",
    defaultTargetUnitIncomePercent: Number(src.defaultTargetUnitIncomePercent) === 0.01 ? 0.01 : 0.0126,
    defaultDealerDiscountMode: src.defaultDealerDiscountMode === "manual" ? "manual" : "automatic",
    cmfRules: cmfRules.length ? cmfRules : d.cmfRules,
    pcNetDiRule,
  };
}
