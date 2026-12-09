import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseCostingWorkbook } from "../../lib/costing/workbook";
import { computeCosting, getDynamicIncomeBaseline, roundUpWhole } from "../../lib/costing/engine";
import type { CostingInputs } from "../../lib/costing/types";

// Verifies engine against additional workbook-derived cases. Reads local confidential workbook only when present.
test("workbook-derived cases: Group 1/2, multiple banks/DP/terms, both targets", async () => {
  const path = "references/Shared_Costing.xlsx";
  if (!fs.existsSync(path)) return; // local-only confidential workbook
  const parsed = await parseCostingWorkbook(fs.readFileSync(path));
  assert.ok(parsed.units.length > 0);
  assert.ok(parsed.bankRates.length > 0);

  const units = parsed.units.filter((u) => (u.srp ?? 0) > 100000 && (u.dealerPrice ?? 0) > 100000);
  const g1 = units.find((u) => /WIGO/i.test(u.variant || u.modelName || "")) ?? units[0];
  const g2 = units.find((u) => /INNOVA|FORTUNER|HIACE|HILUX|ZENOX|ZENIX|VIOS|AVANZA|VELOZ|RAIZE|YARIS|CAMRY|RAV4/i.test(u.variant || u.modelName || "") && (u.srp ?? 0) !== (g1.srp ?? 0)) ?? units[Math.min(10, units.length - 1)];
  assert.ok(g1 && g2);

  const rates = parsed.bankRates.filter((r) => r.isAvailable && r.aorPercent != null && r.totalDiSiPercent != null);
  // pick distinct banks/terms
  const tfsp60 = rates.find((r) => /TFSP/i.test(r.bankName) && r.termMonths === 60) ?? rates.find((r) => r.termMonths === 60) ?? rates[0];
  const bpi36 = rates.find((r) => /BPI/i.test(r.bankName) && r.termMonths === 36) ?? rates.find((r) => r.termMonths === 36) ?? rates[1] ?? rates[0];
  const other48 = rates.find((r) => r.termMonths === 48 && r.bankName !== tfsp60.bankName) ?? rates.find((r) => r.termMonths === 48) ?? rates[2] ?? rates[0];
  const picks = [tfsp60, bpi36, other48].filter(Boolean);
  assert.ok(picks.length >= 2);

  function mk(unit: typeof g1, rate: typeof tfsp60, dp: number, target: 0.01 | 0.0126, modelGroup: 1 | 2): CostingInputs {
    return {
      vehicleName: unit.variant || unit.modelName,
      modelGroup,
      srp: unit.srp ?? 0,
      dealerPrice: unit.dealerPrice ?? 0,
      downPaymentPercent: dp,
      termMonths: rate.termMonths,
      aorPercent: rate.aorPercent ?? 0,
      totalDiSiPercent: rate.totalDiSiPercent ?? 0,
      siPercent: 0.03,
      commission: 1000,
      dealerObligatedDiscount: 0,
      additionalRebate: 0,
      additionalDiscount: 0,
      cmyCashPromo: 0,
      tmpRebate: 0,
      toyotaInsureSubsidy: 0,
      lto: unit.lto ?? 0,
      insurance: 0,
  insurancePaid: 0,
      tint: unit.tint ?? 0,
      fullWindshield: 0,
      seatCover: unit.seatCover ?? 0,
      ewd: 0,
      doorHandleFreebies: 0,
      pdiGasPms: unit.pdiGasPms ?? 0,
      businessTax: 0,
      costOfMoney: 0,
      doaFee: 9500,
      extendedWarranty: unit.extendedWarranty ?? 0,
      netCmf: 9800,
      dealerInsuranceExpense: 10000,
      paidAccessories: 0,
      mode: "automatic",
      targetUnitIncomePercent: target,
    };
  }

  const cases: CostingInputs[] = [
    mk(g1, tfsp60, 0.20, 0.0126, 1),
    mk(g1, bpi36, 0.30, 0.01, 1),
    mk(g1, other48, 0.50, 0.0126, 1),
    mk(g2, tfsp60, 0.20, 0.0126, 2),
    mk(g2, bpi36, 0.15, 0.01, 2),
    mk(g2, other48, 0.50, 0.0126, 2),
  ];

  for (const input of cases) {
    const r = computeCosting(input);
    const grossDp = input.srp * input.downPaymentPercent;
    const expectedAf = Math.round((input.srp - grossDp) * 100) / 100;
    const grossSi = Math.round(expectedAf * input.siPercent * 100) / 100;
    const monthly = roundUpWhole((expectedAf * (input.aorPercent + 1)) / input.termMonths);
    assert.equal(r.grossDownPayment, Math.round(grossDp * 100) / 100);
    assert.equal(r.amountFinanced, expectedAf);
    assert.equal(r.grossSi, grossSi);
    assert.equal(r.monthlyAmortization, monthly);
    // automatic mode should meet target unless impossible
    assert.equal(r.usedDealerObligatedDiscount, r.suggestedDealerObligatedDiscount);
    assert.equal(r.suggestedDealerObligatedDiscount % 100, 0);
    // dynamic baseline should be selected by group/SI
    const baseline = getDynamicIncomeBaseline(input.modelGroup, input.siPercent);
    assert.ok(baseline === 51000 || baseline === 81000);
    // no missing-rate warnings since we used available rates
    assert.ok(!r.warnings.some((w) => w.toLowerCase().includes("missing/unavailable")));
    // net DI sanity
    assert.equal(r.netDi, Math.round((r.grossDi - input.netCmf - input.dealerInsuranceExpense) * 100) / 100);
    // total cashout formula (DP - discounts - additional discount + paid accessories)
    const expectedCashout = Math.round((r.grossDownPayment - (r.usedDealerObligatedDiscount + input.additionalDiscount + input.cmyCashPromo + input.additionalRebate) + input.paidAccessories) * 100) / 100;
    assert.equal(r.totalCashOut, expectedCashout);
    // target percent respected when engine marks pass (displayed percent basis; 100-peso DOD increments may land slightly above/below exact target)
    if (r.passesIncomeTarget) assert.ok(Math.abs(r.unitIncomePercent - input.targetUnitIncomePercent) < 0.01 || r.unitIncomePercent >= input.targetUnitIncomePercent - 1e-9);
    // if not feasible at zero discount, warning should be present
    if (!r.passesIncomeTarget) assert.ok(r.warnings.length >= 1);
  }
});
