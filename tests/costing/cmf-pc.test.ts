import test from "node:test";
import assert from "node:assert/strict";
import { computeAutoCmf, computeCosting, DEFAULT_COSTING_RULE_CONFIG } from "../../lib/costing/engine";
import type { CostingInputs } from "../../lib/costing/types";

const base: CostingInputs = {
  vehicleName: "TEST",
  modelGroup: 1,
  srp: 1000000,
  dealerPrice: 900000,
  downPaymentPercent: 0.2,
  termMonths: 60,
  aorPercent: 0.06485,
  totalDiSiPercent: 0.17,
  siPercent: 0.03,
  commission: 1000,
  dealerObligatedDiscount: 0,
  additionalRebate: 0,
  additionalDiscount: 0,
  cmyCashPromo: 0,
  tmpRebate: 0,
  toyotaInsureSubsidy: 0,
  lto: 0,
  insurance: 0,
  insurancePaid: 0,
  tint: 0,
  fullWindshield: 0,
  seatCover: 0,
  ewd: 0,
  doorHandleFreebies: 0,
  pdiGasPms: 0,
  businessTax: 0,
  costOfMoney: 0,
  doaFee: 0,
  extendedWarranty: 0,
  netCmf: 0,
  dealerInsuranceExpense: 0,
  paidAccessories: 0,
  mode: "automatic",
  targetUnitIncomePercent: 0.0126,
  bankName: "TFSPH",
  costingType: "regular",
};

test("regular TFS CMF formula", () => {
  const r = computeAutoCmf({ amountFinanced: 800000, bankName: "TFSPH", costingType: "regular", config: DEFAULT_COSTING_RULE_CONFIG });
  assert.equal(r.amount, 11500);
});

test("package commission TFS CMF uses PC formula", () => {
  const r = computeAutoCmf({ amountFinanced: 800000, bankName: "TFSPH", costingType: "pc", config: DEFAULT_COSTING_RULE_CONFIG });
  assert.equal(r.amount, 11000);
});

test("computeCosting uses auto TFS CMF for regular", () => {
  const r = computeCosting({ ...base, costingType: "regular", bankName: "TFSPH", cmfMode: "auto" });
  assert.equal(r.cmfAutoAmount, 11500);
  assert.equal(r.cmf, 11500);
  assert.equal(r.cmfSource, "auto");
});

test("computeCosting uses PC CMF surcharge and zeroes SI/commission/incentive", () => {
  const r = computeCosting({ ...base, costingType: "pc", bankName: "TFSPH", cmfMode: "auto", siPercent: 0.03, commission: 9999 });
  assert.equal(r.cmf, 11000);
  assert.equal(r.grossSi, 0);
  assert.equal(r.estimatedMpSalesIncentive, 0);
  assert.equal(r.warnings.some((w) => w.includes("Package Commission Net DI minimum rule is not configured")), true);
});

test("manual CMF override is preserved", () => {
  const r = computeCosting({ ...base, bankName: "TFSPH", cmfMode: "manual", cmfManualOverride: 12345 });
  assert.equal(r.cmf, 12345);
  assert.equal(r.cmfSource, "manual");
  assert.equal(r.cmfAutoAmount, 11500);
});

test("switching to non-TFS bank without verified formula falls back to manual-required warning", () => {
  const r = computeCosting({ ...base, bankName: "BPI", cmfMode: "auto", netCmf: 7777 });
  assert.equal(r.cmfAutoAmount, null);
  assert.equal(r.cmfSource, "none");
  assert.equal(r.cmf, 7777); // preserves existing entered value
  assert.ok(r.warnings.some(w => /No verified CMF formula/i.test(w)));
});

test("PC configured SRP basis computes min Net DI and max additional discount", () => {
  const r = computeCosting({
    ...base,
    costingType: "pc",
    bankName: "TFSPH",
    siPercent: 0,
    commission: 0,
    additionalDiscount: 0,
    dealerInsuranceExpense: 0,
    ruleConfig: { ...DEFAULT_COSTING_RULE_CONFIG, pcNetDiRule: { enabled: true, percent: 0.01, basis: "srp" } },
  });
  assert.equal(r.pcRuleConfigured, true);
  assert.equal(r.pcNetDiMinimum, 10000);
  assert.equal(typeof r.maxAdditionalDiscount, "number");
});

test("PC configured AF basis uses amount financed", () => {
  const r = computeCosting({
    ...base,
    costingType: "pc",
    bankName: "TFSPH",
    ruleConfig: { ...DEFAULT_COSTING_RULE_CONFIG, pcNetDiRule: { enabled: true, percent: 0.01, basis: "amount_financed" } },
  });
  assert.equal(r.pcNetDiMinimum, 8000);
});
