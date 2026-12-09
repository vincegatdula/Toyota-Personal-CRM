import type { CmfRule, CostingInputs, CostingResult, CostingRuleConfig, PcNetDiRule } from "./types";

function n(v: number | undefined | null) {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export function roundPeso(v: number) {
  return Math.round((n(v) + Number.EPSILON) * 100) / 100;
}

export function roundUpWhole(v: number) {
  return Math.ceil(n(v) - 1e-9);
}

export function floorToHundred(v: number) {
  return Math.floor((n(v) + 1e-9) / 100) * 100;
}

export function getDynamicIncomeBaseline(modelGroup: 1 | 2, siPercent: number) {
  if (siPercent < 0.01) return null;
  if (modelGroup === 1) {
    if (siPercent >= 0.03) return 51000;
    if (siPercent >= 0.02) return 46000;
    return 40000;
  }
  if (siPercent >= 0.03) return 81000;
  if (siPercent >= 0.02) return 71000;
  return 60000;
}

// Vince worksheet helper: =FLOOR(O22+R47-(R11*V20),100)
// O22 is current dealer obligated discount; R47 includes its effect (discount reduces unit income).
// Therefore unrounded suggested discount at zero baseline = (unitIncomeAtZeroDealerDiscount - srp*target).
export function suggestDealerObligatedDiscountRaw(args: {
  srp: number;
  unitIncomeAtZeroDealerDiscount: number;
  targetUnitIncomePercent: number;
}) {
  return n(args.unitIncomeAtZeroDealerDiscount) - n(args.srp) * n(args.targetUnitIncomePercent);
}

function displayedPercent(value: number) {
  return Number((n(value) * 100).toFixed(2));
}
function roundPeso2(v: number) {
  // Match typical worksheet currency rounding (2 decimals) used by displayed unit-income values.
  return Math.round((n(v) + Number.EPSILON) * 100) / 100;
}

export function selectDealerObligatedDiscount(args: {
  srp: number;
  unitIncomeAtZeroDealerDiscount: number;
  targetUnitIncomePercent: number;
}) {
  const srp = n(args.srp);
  const target = n(args.targetUnitIncomePercent);
  const raw = suggestDealerObligatedDiscountRaw(args);
  // Round candidates to nearest 100-peso increments (both directions) and pick the one that
  // actually yields the intended displayed unit-income % (2 decimals), per verified workbook case.
  const lower = floorToHundred(raw);
  const upper = lower + 100;
  const candidates = Array.from(new Set([lower, upper, Math.round(raw / 100) * 100]))
    .map((v) => Math.max(0, v))
    .sort((a, b) => a - b);

  const scored = candidates.map((discount) => {
    const unitIncome = n(args.unitIncomeAtZeroDealerDiscount) - discount;
    const unitIncomeRounded = roundPeso2(unitIncome);
    const pct = srp > 0 ? unitIncomeRounded / srp : 0;
    const displayed = displayedPercent(pct);
    const targetDisplayed = Number((target * 100).toFixed(2));
    const hitsTarget = Math.abs(displayed - targetDisplayed) < 0.001;
    const absDiff = Math.abs(pct - target);
    const distanceFromRaw = Math.abs(discount - raw);
    return { discount, unitIncome, pct, displayed, hitsTarget, absDiff, distanceFromRaw };
  });

  const exact = scored.filter((s) => s.hitsTarget);
  const pool = exact.length ? exact : scored;
  pool.sort((a, b) => {
    if (a.hitsTarget !== b.hitsTarget) return a.hitsTarget ? -1 : 1;
    if (a.absDiff !== b.absDiff) return a.absDiff - b.absDiff;
    if (a.distanceFromRaw !== b.distanceFromRaw) return a.distanceFromRaw - b.distanceFromRaw;
    return a.discount - b.discount;
  });
  return pool[0]?.discount ?? Math.max(0, lower);
}

// Backward-compatible export name used by tests/UI.
export function suggestDealerObligatedDiscount(args: {
  srp: number;
  unitIncomeAtZeroDealerDiscount: number;
  targetUnitIncomePercent: number;
}) {
  return selectDealerObligatedDiscount(args);
}

// Worksheet helper (V54): =IF(O52<1%,"",FLOOR(MIN(P54+R60-baseline,P54+R57-(P52*2)-0.01),100))
// P54 = additional discount, R60 = total income before direct/indirect/admin expenses (R47+R57), R57 net DI.
export function suggestMaxAdditionalDiscount(args: {
  srp: number;
  siPercent: number;
  modelGroup: 1 | 2;
  additionalDiscount: number;
  totalIncomeBeforeExpenses: number;
  netDi: number;
  grossSi: number;
}) {
  const baseline = getDynamicIncomeBaseline(args.modelGroup, args.siPercent);
  if (baseline === null) return null;
  const byBaseline = n(args.additionalDiscount) + n(args.totalIncomeBeforeExpenses) - baseline;
  const byNetDi = n(args.additionalDiscount) + n(args.netDi) - (n(args.grossSi) * 2) - 0.01;
  return floorToHundred(Math.min(byBaseline, byNetDi));
}

export const DEFAULT_TFS_CMF_RULE: CmfRule = {
  bankName: "TFSPH",
  mode: "formula",
  amountFinancedFactor: 0.0075, // 0.75 * 0.01
  fixedCharge: 5500,
  // PC: (AF*0.75*0.01)+5000 total (no commission/SI). Use negative surcharge relative to regular fixed charge.
  pcSurcharge: -500,
  label: "TFS Regular: AF×0.75%+5,500 | PC: AF×0.75%+5,000",
};

export const DEFAULT_COSTING_RULE_CONFIG: CostingRuleConfig = {
  defaultBankName: "TFSPH",
  defaultTermMonths: 60,
  defaultCostingType: "regular",
  defaultTargetUnitIncomePercent: 0.0126,
  defaultDealerDiscountMode: "automatic",
  cmfRules: [DEFAULT_TFS_CMF_RULE],
  pcNetDiRule: null, // admin must confirm basis (SRP or Amount Financed)
};

function normalizeBankName(name: string | undefined | null) {
  return nStr(name).toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function nStr(v: unknown) { return String(v ?? "").trim(); }

export function resolveCmfRule(bankName: string | undefined, config?: Partial<CostingRuleConfig> | null): CmfRule | null {
  const rules = (config?.cmfRules && config.cmfRules.length ? config.cmfRules : DEFAULT_COSTING_RULE_CONFIG.cmfRules) as CmfRule[];
  const b = normalizeBankName(bankName);
  if (!b) return null;
  const found = rules.find((r) => {
    const rb = normalizeBankName(r.bankName);
    return rb && (b === rb || b.includes(rb) || rb.includes(b));
  });
  return found ?? null;
}

export function computeAutoCmf(args: { amountFinanced: number; bankName?: string; costingType?: "regular" | "pc"; config?: Partial<CostingRuleConfig> | null }) {
  const rule = resolveCmfRule(args.bankName, args.config);
  if (!rule || rule.mode !== "formula") return { amount: null as number | null, rule, label: null as string | null };
  const af = n(args.amountFinanced);
  const base = af * n(rule.amountFinancedFactor) + n(rule.fixedCharge);
  const surcharge = args.costingType === "pc" ? n(rule.pcSurcharge) : 0;
  const amount = roundPeso(base + surcharge);
  const label = args.costingType === "pc" && n(rule.pcSurcharge) > 0
    ? `${rule.bankName || "Bank"} formula + PC surcharge`
    : `${rule.bankName || "Bank"} formula`;
  return { amount, rule, label };
}

export function normalizePcNetDiRule(rule: PcNetDiRule | null | undefined): PcNetDiRule | null {
  if (!rule) return null;
  const basis = rule.basis === "amount_financed" ? "amount_financed" : rule.basis === "srp" ? "srp" : null;
  const percent = Number(rule.percent);
  if (!basis || !Number.isFinite(percent) || percent <= 0) return null;
  return { enabled: rule.enabled !== false, percent, basis };
}

export function computePcNetDiMinimum(args: { srp: number; amountFinanced: number; rule: PcNetDiRule | null | undefined }) {
  const rule = normalizePcNetDiRule(args.rule);
  if (!rule || !rule.enabled) return { amount: null as number | null, rule: null as PcNetDiRule | null };
  const base = rule.basis === "amount_financed" ? n(args.amountFinanced) : n(args.srp);
  return { amount: roundPeso(base * rule.percent), rule };
}

export function computeCosting(raw: CostingInputs): CostingResult {
  const warnings: string[] = [];
  const costingType = raw.costingType === "pc" ? "pc" : "regular";
  const srp = n(raw.srp);
  const dealerPrice = n(raw.dealerPrice);
  if (srp <= 0) warnings.push("SRP is missing or zero. Select a complete vehicle reference or enter SRP manually.");
  if (dealerPrice <= 0) warnings.push("Dealer price is missing or zero. Select a complete vehicle reference or enter dealer price manually.");
  if (n(raw.termMonths) <= 0) warnings.push("Term is missing. Select an available bank term.");
  if (raw.aorMissing) warnings.push("AOR is missing for the selected bank term. Complete bank rates before costing.");
  if (raw.totalDiSiMissing) warnings.push("Total DI+SI rate is missing for the selected bank term. Complete bank rates before costing.");
  if (!raw.modelGroup) warnings.push("Model group is missing/ambiguous. Confirm model group before using group-based validations.");
  const grossMargin = srp - dealerPrice;

  const tmpRebate = n(raw.tmpRebate);
  const toyotaInsureSubsidy = n(raw.toyotaInsureSubsidy);
  const totalGrossMargin = grossMargin + tmpRebate + toyotaInsureSubsidy;

  const additionalRebate = n(raw.additionalRebate);
  const cif = n(raw.cmyCashPromo);

  // Compute discount suggestion before applying automatic mode.
  // Insurance accounting: when free to client, TMP subsidy is in upper subsidy section (toyotaInsureSubsidy)
  // and dealer insurance expense is in bank-details deductions (dealerInsuranceExpense).
  // When client pays insurance, it is a PAID item (upper PAID column) and included in cash-out, not free/dealer expense.
  const insuranceFree = n(raw.insurance);
  const insurancePaid = n(raw.insurancePaid);
  const freebiesTotal =
    n(raw.lto) + insuranceFree + n(raw.tint) + n(raw.fullWindshield) +
    n(raw.seatCover) + n(raw.ewd) + n(raw.doaFee) + n(raw.extendedWarranty);
  const paidAccessories = n(raw.paidAccessories) + insurancePaid;
  const totalFreebiesExpense = freebiesTotal + n(raw.costOfMoney); // R37 uses L37-O37; L37 includes freebies/cost of money
  const netFreebiesExpense = totalFreebiesExpense - paidAccessories;
  const pdiGasPms = n(raw.pdiGasPms);
  // Worksheet L41: (R11/1.12)*0.006
  const businessTax = (srp / 1.12) * 0.006;
  const commission = costingType === "pc" ? 0 : n(raw.commission);
  // Worksheet VAT: output (R11/1.12)*0.12 minus input (I44). When not provided, use dealer price VAT as practical default.
  const outputVat = (srp / 1.12) * 0.12;
  const inputVat = raw.inputVatOverride != null ? n(raw.inputVatOverride) : (dealerPrice / 1.12) * 0.12;
  const netVat = outputVat - inputVat;
  const otherExpenses = pdiGasPms + businessTax + commission + netVat;

  const discountsWithoutDealerObligated = tmpRebate + additionalRebate + cif;
  const netMarginAtZeroDealerDiscount = totalGrossMargin - discountsWithoutDealerObligated;
  const unitIncomeAtZeroDealerDiscount = netMarginAtZeroDealerDiscount - netFreebiesExpense - otherExpenses;

  const suggestedDealerObligatedDiscount = Math.max(
    0,
    suggestDealerObligatedDiscount({
      srp,
      unitIncomeAtZeroDealerDiscount,
      targetUnitIncomePercent: n(raw.targetUnitIncomePercent),
    }),
  );

  const dealerObligatedDiscount =
    raw.mode === "manual"
      ? Math.max(0, n(raw.dealerObligatedDiscount))
      : suggestedDealerObligatedDiscount;

  const totalDiscounts = discountsWithoutDealerObligated + dealerObligatedDiscount;
  const netMargin = totalGrossMargin - totalDiscounts;
  const unitIncome = netMargin - netFreebiesExpense - otherExpenses;
  const unitIncomeRoundedForDisplay = roundPeso(unitIncome);
  const unitIncomePercent = srp > 0 ? unitIncomeRoundedForDisplay / srp : 0;
  const displayedUnitIncomePercent = Number((unitIncomePercent * 100).toFixed(2));
  const targetDisplayedPercent = Number((n(raw.targetUnitIncomePercent) * 100).toFixed(2));

  const grossDownPayment = srp * n(raw.downPaymentPercent);
  const amountFinanced = srp - grossDownPayment;
  const aor = n(raw.aorPercent);
  const termMonths = Math.max(0, Math.floor(n(raw.termMonths)));
  const monthlyAmortization = termMonths > 0 ? roundUpWhole(((amountFinanced * aor) + amountFinanced) / termMonths) : 0;

  const siPercent = costingType === "pc" ? 0 : n(raw.siPercent);
  const totalDiSiPercent = n(raw.totalDiSiPercent);
  const diRate = totalDiSiPercent - siPercent;
  const grossSi = amountFinanced * siPercent;
  const grossDi = amountFinanced * diRate;
  const dealerInsuranceExpense = n(raw.dealerInsuranceExpense);
  const autoCmf = computeAutoCmf({ amountFinanced, bankName: raw.bankName, costingType, config: raw.ruleConfig });
  const cmfManual = raw.cmfManualOverride == null ? null : n(raw.cmfManualOverride);
  const cmfMode = raw.cmfMode === "manual" && cmfManual != null ? "manual" : "auto";
  const cmf = cmfMode === "manual" ? roundPeso(cmfManual as number) : (autoCmf.amount != null ? autoCmf.amount : roundPeso(n(raw.netCmf)));
  const additionalDiscount = n(raw.additionalDiscount);
  const netDi = grossDi - additionalDiscount - dealerInsuranceExpense - cmf;

  const downPaymentNetOfDiscounts = grossDownPayment - totalDiscounts - additionalDiscount;
  const totalCashOut = downPaymentNetOfDiscounts + paidAccessories;
  const estimatedMpSalesIncentive = costingType === "pc" ? 0 : roundPeso(grossSi * 0.611);

  const requiredIncomeAmount = srp * n(raw.targetUnitIncomePercent);
  const hitsDisplayedTarget = Math.abs(displayedUnitIncomePercent - targetDisplayedPercent) < 0.001;
  const canHitDisplayedTargetWithHundreds = srp > 0 ? (() => {
    const rawSuggest = suggestDealerObligatedDiscountRaw({ srp, unitIncomeAtZeroDealerDiscount, targetUnitIncomePercent: n(raw.targetUnitIncomePercent) });
    const lower = floorToHundred(rawSuggest);
    const candidates = Array.from(new Set([lower, lower + 100, Math.round(rawSuggest / 100) * 100])).map(v => Math.max(0, v));
    return candidates.some((discount) => {
      const ui = roundPeso(unitIncomeAtZeroDealerDiscount - discount);
      const pct = srp > 0 ? ui / srp : 0;
      return Math.abs(Number((pct * 100).toFixed(2)) - targetDisplayedPercent) < 0.001;
    });
  })() : false;
  const passesIncomeTarget =
    hitsDisplayedTarget ||
    unitIncome >= requiredIncomeAmount - 0.01 ||
    (raw.mode === "automatic" && !canHitDisplayedTargetWithHundreds && unitIncomePercent >= n(raw.targetUnitIncomePercent) - 0.00005);
  if (!passesIncomeTarget) {
    warnings.push(`Unit income is below selected target (${(n(raw.targetUnitIncomePercent) * 100).toFixed(2)}% of SRP).`);
  }
  if (suggestedDealerObligatedDiscount <= 0 && unitIncomeAtZeroDealerDiscount < requiredIncomeAmount - 0.01) {
    warnings.push("Selected target cannot be achieved even without a dealer obligated discount.");
  }
  if (srp > 0 && raw.mode === "automatic" && !hitsDisplayedTarget) {
    warnings.push(`Automatic DOD cannot land exactly on ${targetDisplayedPercent.toFixed(2)}% with ₱100 increments; closest displayed result is ${displayedUnitIncomePercent.toFixed(2)}%.`);
  }
  if (dealerObligatedDiscount < 0) warnings.push("Dealer obligated discount cannot be negative.");

  const totalIncomeBeforeExpenses = unitIncome + netDi; // R60 = R47 + R57
  const pcRule = normalizePcNetDiRule(raw.ruleConfig?.pcNetDiRule);
  const pcMin = computePcNetDiMinimum({ srp, amountFinanced, rule: pcRule });
  let maxAdditionalDiscount: number | null = null;
  let passesNetDiVsGrossSi = true;
  let pcNetDiPass: boolean | null = null;

  if (costingType === "pc") {
    if (!pcMin.rule) {
      warnings.push("Package Commission Net DI minimum rule is not configured. Admin confirmation is required (1% of SRP or 1% of Amount Financed). This PC costing is not financially validated for discount limits.");
      maxAdditionalDiscount = null;
      pcNetDiPass = null;
      passesNetDiVsGrossSi = true; // regular SI-based 2x rule does not apply
    } else {
      const minNetDi = pcMin.amount ?? 0;
      // netDi after extra discount >= minNetDi => maxAdditionalDiscount delta
      maxAdditionalDiscount = floorToHundred(n(additionalDiscount) + n(netDi) - minNetDi);
      pcNetDiPass = netDi + 0.01 >= minNetDi;
      passesNetDiVsGrossSi = true;
      if (!pcNetDiPass) warnings.push(`PC Net DI is below configured minimum (${minNetDi.toLocaleString("en-PH", {minimumFractionDigits:2, maximumFractionDigits:2})} = ${(pcMin.rule.percent*100).toFixed(2)}% of ${pcMin.rule.basis === "amount_financed" ? "Amount Financed" : "SRP"}).`);
      if (maxAdditionalDiscount != null && additionalDiscount > maxAdditionalDiscount) warnings.push(`Additional discount exceeds PC maximum (${maxAdditionalDiscount.toLocaleString("en-PH")}).`);
    }
  } else {
    passesNetDiVsGrossSi = netDi + 0.01 >= grossSi * 2;
    if (!passesNetDiVsGrossSi) warnings.push("Net DI is below 2x gross SI (worksheet check).");
    maxAdditionalDiscount = suggestMaxAdditionalDiscount({
      srp, siPercent, modelGroup: raw.modelGroup, additionalDiscount, totalIncomeBeforeExpenses, netDi, grossSi,
    });
    if (maxAdditionalDiscount != null && additionalDiscount > maxAdditionalDiscount) {
      warnings.push(`Additional discount exceeds suggested maximum (${maxAdditionalDiscount.toLocaleString("en-PH")}).`);
    }
  }

  if (totalCashOut < 0) warnings.push("Total customer cash-out is negative.");
  if (raw.mode === "manual" && dealerObligatedDiscount > suggestedDealerObligatedDiscount) {
    warnings.push("Manual dealer obligated discount exceeds the suggested amount for the selected target.");
  }
  if (cmfMode === "manual") warnings.push("CMF is manually overridden. Verify the CMF amount before saving/finalizing.");
  if (cmfMode === "auto" && autoCmf.amount == null && nStr(raw.bankName)) warnings.push("No verified CMF formula is configured for the selected bank. Enter CMF manually.");

  // Manager approval note in sheet references 1% of NET of VAT SALES (separate from SRP target selector).
  const netOfVatSales = srp / 1.12;
  const managerApprovalIncomeThreshold = netOfVatSales * 0.01;
  const needsManagerApproval = unitIncome < managerApprovalIncomeThreshold;

  return {
    grossMargin: roundPeso(grossMargin),
    totalGrossMargin: roundPeso(totalGrossMargin),
    totalDiscounts: roundPeso(totalDiscounts),
    netMargin: roundPeso(netMargin),
    grossDownPayment: roundPeso(grossDownPayment),
    amountFinanced: roundPeso(amountFinanced),
    grossSi: roundPeso(grossSi),
    grossDi: roundPeso(grossDi),
    dealerInsuranceExpense: roundPeso(dealerInsuranceExpense),
    netDi: roundPeso(netDi),
    monthlyAmortization,
    unitIncome: roundPeso(unitIncome),
    unitIncomePercent,
    requiredIncomeAmount: roundPeso(requiredIncomeAmount),
    suggestedDealerObligatedDiscount,
    downPaymentNetOfDiscounts: roundPeso(downPaymentNetOfDiscounts),
    totalCashOut: roundPeso(totalCashOut),
    estimatedMpSalesIncentive: roundPeso(estimatedMpSalesIncentive),
    warnings,
    passesIncomeTarget,
    passesNetDiVsGrossSi,
    usedDealerObligatedDiscount: roundPeso(dealerObligatedDiscount),
    businessTax: roundPeso(businessTax),
    netVat: roundPeso(netVat),
    otherExpenses: roundPeso(otherExpenses),
    totalIncomeBeforeExpenses: roundPeso(totalIncomeBeforeExpenses),
    maxAdditionalDiscount,
    dynamicIncomeBaseline: getDynamicIncomeBaseline(raw.modelGroup, costingType === "pc" ? 0 : siPercent),
    managerApprovalIncomeThreshold: roundPeso(managerApprovalIncomeThreshold),
    needsManagerApproval,
    costingType,
    cmf,
    cmfAutoAmount: autoCmf.amount,
    cmfSource: cmfMode === "manual" ? "manual" : (autoCmf.amount != null ? "auto" : "none"),
    cmfRuleLabel: cmfMode === "manual" ? "Manual override" : autoCmf.label,
    pcRuleConfigured: !!pcMin.rule,
    pcNetDiMinimum: pcMin.amount,
    pcNetDiPass,
  };
}
