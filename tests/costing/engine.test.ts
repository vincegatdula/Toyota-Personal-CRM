import test from "node:test";
import assert from "node:assert/strict";
import { computeCosting, floorToHundred, getDynamicIncomeBaseline, roundUpWhole, suggestDealerObligatedDiscount, suggestMaxAdditionalDiscount } from "../../lib/costing/engine";
import type { CostingInputs } from "../../lib/costing/types";

// Synthetic fixture (no confidential workbook/customer values).
const fixture: CostingInputs = {
  vehicleName: "SYNTHETIC GROUP1",
  modelGroup: 1,
  srp: 1000000,
  dealerPrice: 920000,
  downPaymentPercent: 0.2,
  termMonths: 60,
  aorPercent: 0.6,
  totalDiSiPercent: 0.17,
  siPercent: 0.03,
  commission: 1000,
  dealerObligatedDiscount: 12000,
  additionalRebate: 0,
  additionalDiscount: 20000,
  cmyCashPromo: 0,
  tmpRebate: 25000,
  toyotaInsureSubsidy: 10000,
  lto: 9000,
  insurance: 0,
  insurancePaid: 0,
  tint: 1000,
  fullWindshield: 600,
  seatCover: 1200,
  ewd: 0,
  doorHandleFreebies: 0,
  pdiGasPms: 2500,
  businessTax: 0, // engine computes
  costOfMoney: 0,
  doaFee: 9500,
  extendedWarranty: 6000,
  netCmf: 9800,
  dealerInsuranceExpense: 11000,
  paidAccessories: 0,
  mode: "manual",
  targetUnitIncomePercent: 0.0126,
};

test("synthetic manual costing computes expected totals", () => {
  const r = computeCosting(fixture);
  assert.equal(r.grossDownPayment, 200000);
  assert.equal(r.amountFinanced, 800000);
  assert.equal(r.grossSi, 24000);
  assert.equal(r.monthlyAmortization, 21334);
  assert.equal(r.totalCashOut, 143000);
  assert.equal(r.netDi, 71200);
  assert.equal(r.estimatedMpSalesIncentive, 14664);
  assert.ok(Math.abs(r.unitIncome - 33271.43) < 0.5);
  assert.equal(r.suggestedDealerObligatedDiscount, 32600);
  assert.equal(r.maxAdditionalDiscount, 43100);
  assert.equal(r.passesIncomeTarget, true);
  assert.equal(r.passesNetDiVsGrossSi, true);
});

test("automatic mode computes suggested dealer obligated discount from target", () => {
  const r = computeCosting({ ...fixture, mode: "automatic", dealerObligatedDiscount: 0, targetUnitIncomePercent: 0.0126 });
  assert.equal(r.suggestedDealerObligatedDiscount, 32600);
  assert.equal(r.usedDealerObligatedDiscount, 32600);
  assert.ok(r.passesIncomeTarget);
});

test("manual mode preserves entered discount and warns when above suggestion", () => {
  const r = computeCosting({ ...fixture, mode: "manual", dealerObligatedDiscount: 50000 });
  assert.equal(r.usedDealerObligatedDiscount, 50000);
  assert.ok(r.warnings.some((w) => w.includes("exceeds the suggested")));
});

test("dynamic income baselines follow worksheet groups", () => {
  assert.equal(getDynamicIncomeBaseline(1, 0.03), 51000);
  assert.equal(getDynamicIncomeBaseline(1, 0.02), 46000);
  assert.equal(getDynamicIncomeBaseline(1, 0.015), 40000);
  assert.equal(getDynamicIncomeBaseline(2, 0.03), 81000);
  assert.equal(getDynamicIncomeBaseline(2, 0.02), 71000);
  assert.equal(getDynamicIncomeBaseline(2, 0.015), 60000);
  assert.equal(getDynamicIncomeBaseline(1, 0.009), null);
});

test("rounding helpers match expected behavior", () => {
  assert.equal(roundUpWhole(15331.01), 15332);
  assert.equal(floorToHundred(9599), 9500);
  assert.equal(suggestDealerObligatedDiscount({ srp: 1000000, unitIncomeAtZeroDealerDiscount: 45271.43, targetUnitIncomePercent: 0.0126 }), 32600);
});

test("max additional discount helper respects baseline and net DI guard", () => {
  const max = suggestMaxAdditionalDiscount({
    srp: 1000000,
    siPercent: 0.03,
    modelGroup: 1,
    additionalDiscount: 20000,
    totalIncomeBeforeExpenses: 104471.43,
    netDi: 71200,
    grossSi: 24000,
  });
  assert.equal(max, 43100);
});

test("negative/zero cashout and missing rates are surfaced as warnings/values", () => {
  const r = computeCosting({ ...fixture, additionalDiscount: 500000, dealerObligatedDiscount: 0, mode: "manual", aorMissing: true, totalDiSiMissing: true, termMonths: 0, srp: 0, dealerPrice: 0 });
  assert.ok(r.totalCashOut < 0);
  assert.ok(r.warnings.some((w) => w.toLowerCase().includes("cash-out")));
  assert.ok(r.warnings.some((w) => w.toLowerCase().includes("missing")));
});
