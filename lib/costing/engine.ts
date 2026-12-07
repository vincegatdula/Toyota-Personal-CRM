import type { CostingInputs, CostingResult } from "./types";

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
// Therefore suggested discount at zero baseline = floor(unitIncomeAtZeroDealerDiscount - srp*target, 100).
export function suggestDealerObligatedDiscount(args: {
  srp: number;
  unitIncomeAtZeroDealerDiscount: number;
  targetUnitIncomePercent: number;
}) {
  const base = n(args.unitIncomeAtZeroDealerDiscount) - n(args.srp) * n(args.targetUnitIncomePercent);
  return floorToHundred(base);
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

export function computeCosting(raw: CostingInputs): CostingResult {
  const warnings: string[] = [];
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
  const freebiesTotal =
    n(raw.lto) + n(raw.insurance) + n(raw.tint) + n(raw.fullWindshield) +
    n(raw.seatCover) + n(raw.ewd) + n(raw.doaFee) + n(raw.extendedWarranty);
  const paidAccessories = n(raw.paidAccessories);
  const totalFreebiesExpense = freebiesTotal + n(raw.costOfMoney); // R37 uses L37-O37; L37 includes freebies/cost of money
  const netFreebiesExpense = totalFreebiesExpense - paidAccessories;
  const pdiGasPms = n(raw.pdiGasPms);
  // Worksheet L41: (R11/1.12)*0.006
  const businessTax = (srp / 1.12) * 0.006;
  const commission = n(raw.commission);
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
  const unitIncomePercent = srp > 0 ? unitIncome / srp : 0;

  const grossDownPayment = srp * n(raw.downPaymentPercent);
  const amountFinanced = srp - grossDownPayment;
  const aor = n(raw.aorPercent);
  const termMonths = Math.max(0, Math.floor(n(raw.termMonths)));
  const monthlyAmortization = termMonths > 0 ? roundUpWhole(((amountFinanced * aor) + amountFinanced) / termMonths) : 0;

  const siPercent = n(raw.siPercent);
  const totalDiSiPercent = n(raw.totalDiSiPercent);
  const diRate = totalDiSiPercent - siPercent;
  const grossSi = amountFinanced * siPercent;
  const grossDi = amountFinanced * diRate;
  const dealerInsuranceExpense = n(raw.dealerInsuranceExpense);
  const cmf = n(raw.netCmf);
  const additionalDiscount = n(raw.additionalDiscount);
  const netDi = grossDi - additionalDiscount - dealerInsuranceExpense - cmf;

  const downPaymentNetOfDiscounts = grossDownPayment - totalDiscounts - additionalDiscount;
  const totalCashOut = downPaymentNetOfDiscounts + paidAccessories;
  const estimatedMpSalesIncentive = grossSi * 0.611;

  const requiredIncomeAmount = srp * n(raw.targetUnitIncomePercent);
  const passesIncomeTarget = unitIncome >= requiredIncomeAmount - 0.01;
  if (!passesIncomeTarget) {
    warnings.push(`Unit income is below selected target (${(n(raw.targetUnitIncomePercent) * 100).toFixed(2)}% of SRP).`);
  }
  if (suggestedDealerObligatedDiscount <= 0 && unitIncomeAtZeroDealerDiscount < requiredIncomeAmount) {
    warnings.push("Selected target cannot be achieved even without a dealer obligated discount.");
  }
  if (dealerObligatedDiscount < 0) warnings.push("Dealer obligated discount cannot be negative.");

  const passesNetDiVsGrossSi = netDi + 0.01 >= grossSi * 2;
  if (!passesNetDiVsGrossSi) warnings.push("Net DI is below 2x gross SI (worksheet check).");

  const totalIncomeBeforeExpenses = unitIncome + netDi; // R60 = R47 + R57
  const maxAdditionalDiscount = suggestMaxAdditionalDiscount({
    srp, siPercent, modelGroup: raw.modelGroup, additionalDiscount, totalIncomeBeforeExpenses, netDi, grossSi,
  });
  if (maxAdditionalDiscount != null && additionalDiscount > maxAdditionalDiscount) {
    warnings.push(`Additional discount exceeds suggested maximum (${maxAdditionalDiscount.toLocaleString("en-PH")}).`);
  }
  if (totalCashOut < 0) warnings.push("Total customer cash-out is negative.");
  if (raw.mode === "manual" && dealerObligatedDiscount > suggestedDealerObligatedDiscount) {
    warnings.push("Manual dealer obligated discount exceeds the suggested amount for the selected target.");
  }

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
    dynamicIncomeBaseline: getDynamicIncomeBaseline(raw.modelGroup, siPercent),
    managerApprovalIncomeThreshold: roundPeso(managerApprovalIncomeThreshold),
    needsManagerApproval,
  };
}
