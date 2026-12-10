import test from "node:test";
import assert from "node:assert/strict";
import { resolveToyotaInsureReferenceFields } from "../../lib/costing/reference-mapping";

test("Toyota Insure reference maps subsidy to both subsidy and Insurance (FREE to client)", () => {
  const r = resolveToyotaInsureReferenceFields({ isNoSubsidy: false, subsidy: 12000, insurance_cost: 15500 });
  assert.deepEqual(r, { toyotaInsureSubsidy: 12000, insuranceFree: 12000, dealerInsuranceExpense: 15500 });
});

test("Toyota Insure reference no-subsidy case zeroes subsidy and Insurance (FREE to client) but keeps dealer insurance expense", () => {
  const r = resolveToyotaInsureReferenceFields({ isNoSubsidy: true, subsidy: 12000, insurance_cost: 15500 });
  assert.deepEqual(r, { toyotaInsureSubsidy: 0, insuranceFree: 0, dealerInsuranceExpense: 15500 });
});

test("Toyota Insure reference missing values default to zero", () => {
  const r = resolveToyotaInsureReferenceFields(undefined);
  assert.deepEqual(r, { toyotaInsureSubsidy: 0, insuranceFree: 0, dealerInsuranceExpense: 0 });
});
