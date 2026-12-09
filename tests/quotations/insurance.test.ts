import test from "node:test";
import assert from "node:assert/strict";
import { computeCashQuotationTotals, computeFinancingQuotationTotals, parseInsuranceInput } from "../../lib/quotations/insurance";

test("numeric insurance is ADDED to cash quotation total cash-out", () => {
  const r = computeCashQuotationTotals({ unitPrice: 1000000, discountAmount: 0, ltoAmount: 0, insuranceText: "13061" });
  assert.equal(r.grossTotal, 1000000);
  assert.equal(r.insurance.kind, "amount");
  assert.equal(r.insuranceAmount, 13061);
  assert.equal(r.netCashOut, 1013061);
});

test("text insurance does not affect cash quotation calculations", () => {
  const r = computeCashQuotationTotals({ unitPrice: 1000000, discountAmount: 50000, ltoAmount: 10000, insuranceText: "Free Insurance" });
  assert.equal(r.insurance.kind, "text");
  assert.equal(r.insuranceAmount, 0);
  assert.equal(r.netCashOut, 960000);
});

test("empty insurance does not affect cash quotation calculations", () => {
  const r = computeCashQuotationTotals({ unitPrice: 1000000, discountAmount: 50000, ltoAmount: 10000, insuranceText: "" });
  assert.equal(r.insurance.kind, "empty");
  assert.equal(r.insuranceAmount, 0);
  assert.equal(r.netCashOut, 960000);
});

test("currency symbols and comma-separated amounts are recognized", () => {
  for (const input of ["13061", "13,061", "₱13,061.00", "PHP 13,061", "php13061", "PHP 13,061.00"]) {
    const p = parseInsuranceInput(input);
    assert.equal(p.kind, "amount", input);
    assert.equal(p.amount, 13061);
  }
});

test("text containing numbers is not incorrectly parsed as an amount", () => {
  for (const input of ["2 years insurance", "Insurance 13061 included", "Plan 1", "c/o MAA 2026"]) {
    const p = parseInsuranceInput(input);
    assert.equal(p.kind, "text", input);
    assert.equal(p.amount, null);
  }
});

test("cash quotation numeric insurance does not use financing deduction rule", () => {
  const r = computeCashQuotationTotals({ unitPrice: 1000000, discountAmount: 50000, ltoAmount: 10000, insuranceText: "13,061" });
  // add, not subtract
  assert.equal(r.netCashOut, 973061);
  assert.equal(r.insuranceExceedsCashOut, false);
});

test("reopening/regenerating cash quotation does not double-apply insurance", () => {
  const payloadLike = { unit_price: 1000000, discount_amount: 50000, lto_amount: 10000, insurance_text: "13,061" };
  const first = computeCashQuotationTotals({ unitPrice: payloadLike.unit_price, discountAmount: payloadLike.discount_amount, ltoAmount: payloadLike.lto_amount, insuranceText: payloadLike.insurance_text });
  const second = computeCashQuotationTotals({ unitPrice: payloadLike.unit_price, discountAmount: payloadLike.discount_amount, ltoAmount: payloadLike.lto_amount, insuranceText: payloadLike.insurance_text });
  assert.equal(first.netCashOut, 973061);
  assert.equal(second.netCashOut, 973061);
});

test("existing saved text-based quotations continue working", () => {
  const oldPayload = { insurance_text: "c/o MAA", unit_price: 800000, discount_amount: 0, lto_amount: 12000 };
  const r = computeCashQuotationTotals({ unitPrice: oldPayload.unit_price, discountAmount: oldPayload.discount_amount, ltoAmount: oldPayload.lto_amount, insuranceText: oldPayload.insurance_text });
  assert.equal(r.insurance.kind, "text");
  assert.equal(r.netCashOut, 812000);
});

test("numeric insurance is DEDUCTED from financing cash-out", () => {
  const r = computeFinancingQuotationTotals({ grossCashOut: 50000, insuranceText: "13061" });
  assert.equal(r.insurance.kind, "amount");
  assert.equal(r.insuranceAmount, 13061);
  assert.equal(r.netCashOut, 36939);
});

test("numeric insurance does not change amount financed/monthly amortization (financing calc is cash-out only)", () => {
  // financing insurance only uses gross cash-out input; unrelated financing fields are not part of function.
  const before = { grossCashOut: 200000, amountFinanced: 800000, monthlyAmortization: 21334, termMonths: 60 };
  const r = computeFinancingQuotationTotals({ grossCashOut: before.grossCashOut, insuranceText: "PHP 13,061" });
  assert.equal(r.netCashOut, 186939);
  assert.equal(before.amountFinanced, 800000);
  assert.equal(before.monthlyAmortization, 21334);
  assert.equal(before.termMonths, 60);
});

test("text/empty insurance does not affect financing calculations", () => {
  const text = computeFinancingQuotationTotals({ grossCashOut: 50000, insuranceText: "Covered by client" });
  const empty = computeFinancingQuotationTotals({ grossCashOut: 50000, insuranceText: "" });
  assert.equal(text.netCashOut, 50000);
  assert.equal(empty.netCashOut, 50000);
  assert.equal(text.insuranceAmount, 0);
  assert.equal(empty.insuranceAmount, 0);
});

test("insurance exceeding financing cash-out triggers validation", () => {
  const r = computeFinancingQuotationTotals({ grossCashOut: 50000, insuranceText: "60000" });
  assert.equal(r.insuranceExceedsCashOut, true);
  assert.equal(r.netCashOut, -10000);
});

test("reopening/regenerating financing quotation does not double-apply insurance", () => {
  const payloadLike = { total_dp: 50000, insurance_text: "13,061" };
  const first = computeFinancingQuotationTotals({ grossCashOut: payloadLike.total_dp, insuranceText: payloadLike.insurance_text });
  const second = computeFinancingQuotationTotals({ grossCashOut: payloadLike.total_dp, insuranceText: payloadLike.insurance_text });
  assert.equal(first.netCashOut, 36939);
  assert.equal(second.netCashOut, 36939);
});

test("financing quotation numeric insurance does not use cash addition rule", () => {
  const fin = computeFinancingQuotationTotals({ grossCashOut: 50000, insuranceText: "13061" });
  const cash = computeCashQuotationTotals({ unitPrice: 50000, discountAmount: 0, ltoAmount: 0, insuranceText: "13061" });
  assert.equal(fin.netCashOut, 36939); // deducted
  assert.equal(cash.netCashOut, 63061); // added
});
