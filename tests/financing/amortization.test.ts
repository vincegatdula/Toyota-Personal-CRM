import test from "node:test";
import assert from "node:assert/strict";
import { calculateAmountFinanced, calculateDownpaymentAmount, calculateMonthlyAmortization } from "../../lib/financing/amortization";

test("downpayment percentage computes amount", () => {
  assert.equal(calculateDownpaymentAmount(908000, "percentage", 20), 181600);
});

test("amount financed uses unit price less downpayment", () => {
  assert.equal(calculateAmountFinanced(908000, 181600), 726400);
});

test("monthly amortization uses bank AOR add-on formula and rounds up whole peso", () => {
  const result = calculateMonthlyAmortization({
    unitPrice: 908000,
    downpaymentType: "percentage",
    downpaymentValue: 20,
    termMonths: 60,
    bankName: "TFSPH",
    bankRates: [{ bank_name: "TFSPH", term_months: 60, aor_percent: 0.6045, is_available: true, id: "r1" }],
  });
  assert.equal(result.amountFinanced, 726400);
  // ((726400 * 0.6045) + 726400) / 60 = 19425.146.. => round up whole peso = 19426
  assert.equal(result.monthlyAmortization, 19426);
  assert.equal(result.method, "aor_addon");
  assert.equal(result.matchedRateId, "r1");
  assert.equal(result.warning, null);
});

test("missing bank/term rate returns warning and no fabricated amortization", () => {
  const result = calculateMonthlyAmortization({
    unitPrice: 908000,
    downpaymentType: "percentage",
    downpaymentValue: 20,
    termMonths: 48,
    bankName: "BPI",
    bankRates: [{ bank_name: "TFSPH", term_months: 60, aor_percent: 0.6045, is_available: true }],
  });
  assert.equal(result.monthlyAmortization, null);
  assert.match(result.warning ?? "", /No configured financing rate/);
});

test("changing bank uses selected bank's configured rate", () => {
  const common = {
    unitPrice: 1000000,
    downpaymentType: "percentage" as const,
    downpaymentValue: 20,
    termMonths: 36,
    bankRates: [
      { bank_name: "Bank A", term_months: 36, aor_percent: 0.20, is_available: true },
      { bank_name: "Bank B", term_months: 36, aor_percent: 0.30, is_available: true },
    ],
  };
  const a = calculateMonthlyAmortization({ ...common, bankName: "Bank A" });
  const b = calculateMonthlyAmortization({ ...common, bankName: "Bank B" });
  assert.equal(a.monthlyAmortization, 26667);
  assert.equal(b.monthlyAmortization, 28889);
});
