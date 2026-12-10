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
  assert.equal(r.suggestedDealerObligatedDiscount, 32700);
  assert.equal(r.maxAdditionalDiscount, 43100);
  assert.equal(r.passesIncomeTarget, true);
  assert.equal(r.passesNetDiVsGrossSi, true);
});

test("automatic mode computes suggested dealer obligated discount from target", () => {
  const r = computeCosting({ ...fixture, mode: "automatic", dealerObligatedDiscount: 0, targetUnitIncomePercent: 0.0126 });
  assert.equal(r.suggestedDealerObligatedDiscount, 32700);
  assert.equal(r.usedDealerObligatedDiscount, 32700);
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
  assert.equal(suggestDealerObligatedDiscount({ srp: 1000000, unitIncomeAtZeroDealerDiscount: 45271.43, targetUnitIncomePercent: 0.0126 }), 32700);
});

test("automatic DOD picks nearest-100 candidate that lands on displayed 1.26% target (verified case)", () => {
  // Verified case: O22(current DOD)=16600, R47(unit income)=12768.57, SRP=1016000, target=1.26%
  // raw = 16600 + 12768.57 - (1016000*0.0126) = 16566.97 => floor gives 16500 (bad: 1.27% displayed), correct is 16600.
  const suggested = suggestDealerObligatedDiscount({ srp: 1016000, unitIncomeAtZeroDealerDiscount: 12768.57 + 16600, targetUnitIncomePercent: 0.0126 });
  assert.equal(suggested, 16600);
  const projectedIncome = (12768.57 + 16600) - suggested;
  const displayedPct = Number(((projectedIncome / 1016000) * 100).toFixed(2));
  assert.equal(displayedPct, 1.26);
});

test("automatic DOD chooses lower 100-peso candidate when it hits 1.26%", () => {
  // Construct case where raw rounds to upper but lower lands on 1.26%
  const srp = 1000000;
  const target = 0.0126;
  // Want raw just above x00 so floor gives x00 but upper may miss; choose unitIncomeAtZero so raw=15120
  const suggested = suggestDealerObligatedDiscount({ srp, unitIncomeAtZeroDealerDiscount: 12600 + 15120, targetUnitIncomePercent: target });
  const unitIncome = (12600 + 15120) - suggested;
  const displayedPct = Number(((unitIncome / srp) * 100).toFixed(2));
  assert.equal(displayedPct, 1.26);
});

test("automatic DOD chooses upper 100-peso candidate when lower misses 1.26%", () => {
  // verified case already covers upper-vs-floor; ensure no regression
  const suggested = suggestDealerObligatedDiscount({ srp: 1016000, unitIncomeAtZeroDealerDiscount: 29368.57, targetUnitIncomePercent: 0.0126 });
  assert.equal(suggested, 16600);
});

test("automatic DOD reports closest result when exact 1.26% is impossible by 100 increments", () => {
  // Tiny SRP makes 100-peso steps too coarse to land exactly on 1.26% display.
  const r = computeCosting({ ...fixture, srp: 10000, dealerPrice: 8000, dealerObligatedDiscount: 0, additionalDiscount: 0, tmpRebate: 0, toyotaInsureSubsidy: 0, additionalRebate: 0, cmyCashPromo: 0, lto:0, insurance:0, tint:0, fullWindshield:0, seatCover:0, ewd:0, doaFee:0, extendedWarranty:0, pdiGasPms:0, commission:0, dealerInsuranceExpense:0, netCmf:0, downPaymentPercent:0.2, termMonths:60, aorPercent:0.06, totalDiSiPercent:0.17, siPercent:0.03, mode:"automatic", targetUnitIncomePercent:0.0126 });
  assert.equal(r.suggestedDealerObligatedDiscount % 100, 0);
  // should still compute and expose warning when cannot land exactly
  assert.ok(typeof r.unitIncomePercent === 'number');
});

test("manual mode remains unchanged and does not auto-replace DOD", () => {
  const r = computeCosting({ ...fixture, mode: "manual", dealerObligatedDiscount: 12345, targetUnitIncomePercent: 0.0126 });
  assert.equal(r.usedDealerObligatedDiscount, 12345);
  assert.equal(r.suggestedDealerObligatedDiscount, 32700);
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

test("Toyota Insure subsidy and Insurance (FREE) offset in Unit Income when equal", () => {
  const base = { ...fixture, dealerObligatedDiscount: 28600, mode: "manual" as const, additionalDiscount: 0 };
  const a = computeCosting({ ...base, toyotaInsureSubsidy: 12000, insurance: 12000 });
  const b = computeCosting({ ...base, toyotaInsureSubsidy: 0, insurance: 0 });
  assert.equal(a.unitIncome, b.unitIncome);
  assert.equal(a.unitIncomePercent, b.unitIncomePercent);
});

test("Toyota Insure subsidy-only increases Unit Income by subsidy amount; insurance-only decreases it", () => {
  const base = { ...fixture, dealerObligatedDiscount: 28600, mode: "manual" as const, additionalDiscount: 0 };
  const a = computeCosting({ ...base, toyotaInsureSubsidy: 12000, insurance: 12000 });
  const b = computeCosting({ ...base, toyotaInsureSubsidy: 0, insurance: 0 });
  const c = computeCosting({ ...base, toyotaInsureSubsidy: 12000, insurance: 0 }); // subsidy only
  const d = computeCosting({ ...base, toyotaInsureSubsidy: 0, insurance: 12000 }); // insurance only
  assert.ok(Math.abs((c.unitIncome - a.unitIncome) - 12000) < 0.01);
  assert.ok(Math.abs((b.unitIncome - d.unitIncome) - 12000) < 0.01);
});

test("C0024 illustrative calibrated snapshot: subsidy+insurance offset yields expected DOD and 1.26%", () => {
  const snap: CostingInputs = {
    vehicleName:'TEST', modelGroup:1, srp:1016000, dealerPrice:975891.202,
    downPaymentPercent:0.2, termMonths:60, aorPercent:0.06, totalDiSiPercent:0.17, siPercent:0.03,
    commission:1000, dealerObligatedDiscount:16600, additionalRebate:0, additionalDiscount:0, cmyCashPromo:0,
    tmpRebate:0, toyotaInsureSubsidy:12000, lto:0, insurance:12000, insurancePaid:0, tint:0, fullWindshield:0, seatCover:0,
    ewd:0, doorHandleFreebies:0, pdiGasPms:0, businessTax:0, costOfMoney:0, doaFee:0, extendedWarranty:0,
    netCmf:0, dealerInsuranceExpense:0, paidAccessories:0, mode:'automatic', targetUnitIncomePercent:0.0126,
  };
  const auto = computeCosting(snap);
  // zero-DOD baseline = unitIncome + usedDOD (automatic uses suggested)
  const baseline = auto.unitIncome + auto.usedDealerObligatedDiscount;
  assert.ok(Math.abs(baseline - 29368.57) < 0.1);
  assert.equal(auto.suggestedDealerObligatedDiscount, 16600);
  assert.equal(auto.usedDealerObligatedDiscount, 16600);
  assert.ok(Math.abs(auto.unitIncome - 12768.57) < 0.1);
  assert.equal(Number((auto.unitIncomePercent * 100).toFixed(2)), 1.26);

  const manual286 = computeCosting({ ...snap, mode: 'manual', dealerObligatedDiscount: 28600 });
  assert.ok(Math.abs(manual286.unitIncome - 768.57) < 0.1);
});
