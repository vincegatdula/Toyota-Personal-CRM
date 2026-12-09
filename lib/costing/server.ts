/* eslint-disable @typescript-eslint/no-explicit-any */
import { computeCosting, DEFAULT_COSTING_RULE_CONFIG } from "./engine";
import { normalizeCostingRuleConfig } from "./rules";
import type { CostingInputs, CostingRuleConfig } from "./types";
import { COSTING_RULES_SETTINGS_KEY } from "./rules";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function getCostingRuleConfigForSave(supabase: SupabaseClient): Promise<CostingRuleConfig> {
  const { data } = await (supabase as any).from("app_settings").select("value").eq("key", COSTING_RULES_SETTINGS_KEY).maybeSingle();
  return data?.value ? normalizeCostingRuleConfig(data.value) : DEFAULT_COSTING_RULE_CONFIG;
}

export function normalizeCostingInputForSave(input: any, ruleConfig: CostingRuleConfig): CostingInputs {
  const raw = (input && typeof input === "object") ? input : {};
  const costingType = raw.costingType === "pc" ? "pc" : "regular";
  const mode = raw.mode === "manual" ? "manual" : "automatic";
  const targetUnitIncomePercent = Number(raw.targetUnitIncomePercent) === 0.01 ? 0.01 : 0.0126;
  const cmfMode = raw.cmfMode === "manual" ? "manual" : "auto";
  const cmfManualOverride = raw.cmfManualOverride == null || raw.cmfManualOverride === "" ? null : Number(raw.cmfManualOverride);
  const siPercent = costingType === "pc" ? 0 : Number(raw.siPercent ?? 0);
  const commission = costingType === "pc" ? 0 : Number(raw.commission ?? 0);
  const normalized: CostingInputs = {
    vehicleName: String(raw.vehicleName ?? ""),
    modelGroup: Number(raw.modelGroup) === 2 ? 2 : 1,
    srp: Number(raw.srp ?? 0),
    dealerPrice: Number(raw.dealerPrice ?? 0),
    downPaymentPercent: Number(raw.downPaymentPercent ?? 0),
    termMonths: Number(raw.termMonths ?? 0),
    aorPercent: Number(raw.aorPercent ?? 0),
    totalDiSiPercent: Number(raw.totalDiSiPercent ?? 0),
    siPercent,
    commission,
    dealerObligatedDiscount: Number(raw.dealerObligatedDiscount ?? 0),
    additionalRebate: Number(raw.additionalRebate ?? 0),
    additionalDiscount: Number(raw.additionalDiscount ?? 0),
    cmyCashPromo: Number(raw.cmyCashPromo ?? 0),
    tmpRebate: Number(raw.tmpRebate ?? 0),
    toyotaInsureSubsidy: Number(raw.toyotaInsureSubsidy ?? 0),
    lto: Number(raw.lto ?? 0),
    insurance: Number(raw.insurance ?? 0),
    insurancePaid: Number(raw.insurancePaid ?? 0),
    tint: Number(raw.tint ?? 0),
    fullWindshield: Number(raw.fullWindshield ?? 0),
    seatCover: Number(raw.seatCover ?? 0),
    ewd: Number(raw.ewd ?? 0),
    doorHandleFreebies: Number(raw.doorHandleFreebies ?? 0),
    pdiGasPms: Number(raw.pdiGasPms ?? 0),
    businessTax: Number(raw.businessTax ?? 0),
    costOfMoney: Number(raw.costOfMoney ?? 0),
    doaFee: Number(raw.doaFee ?? 0),
    extendedWarranty: Number(raw.extendedWarranty ?? 0),
    netCmf: Number(raw.netCmf ?? 0),
    dealerInsuranceExpense: Number(raw.dealerInsuranceExpense ?? 0),
    paidAccessories: Number(raw.paidAccessories ?? 0),
    mode,
    targetUnitIncomePercent,
    costingType,
    bankName: String(raw.bankName ?? ""),
    cmfMode,
    cmfManualOverride: cmfMode === "manual" ? cmfManualOverride : null,
    ruleConfig,
    inputVatOverride: raw.inputVatOverride == null ? null : Number(raw.inputVatOverride),
    aorMissing: !!raw.aorMissing,
    totalDiSiMissing: !!raw.totalDiSiMissing,
  };
  // authoritative CMF
  const result = computeCosting(normalized);
  normalized.netCmf = result.cmf;
  return normalized;
}

export function computeAuthoritativeCosting(input: any, ruleConfig: CostingRuleConfig) {
  const normalized = normalizeCostingInputForSave(input, ruleConfig);
  const result = computeCosting(normalized);
  return { normalized, result };
}
