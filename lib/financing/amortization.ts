import { roundUpWhole } from "@/lib/costing/engine";

export type DownpaymentType = "percentage" | "amount";

export interface FinancingBankRateRef {
  bank_name?: string | null;
  term_months?: number | null;
  aor_percent?: number | null;
  is_available?: boolean | null;
  id?: string | null;
}

export interface FinancingAmortizationInput {
  unitPrice: number | null | undefined;
  downpaymentType: DownpaymentType | "" | null | undefined;
  downpaymentValue: number | null | undefined;
  amountFinancedOverride?: number | null | undefined;
  termMonths: number | null | undefined;
  bankName: string | null | undefined;
  bankRates: FinancingBankRateRef[];
}

export interface FinancingAmortizationResult {
  downpaymentAmount: number | null;
  amountFinanced: number | null;
  monthlyAmortization: number | null;
  method: "aor_addon" | null;
  aorPercent: number | null;
  matchedBankName: string | null;
  matchedTermMonths: number | null;
  matchedRateId: string | null;
  warning: string | null;
}

function n(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const num = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(num) ? num : null;
}

function normBank(name: string | null | undefined) {
  return String(name ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function calculateDownpaymentAmount(
  unitPrice: number | null | undefined,
  downpaymentType: DownpaymentType | "" | null | undefined,
  downpaymentValue: number | null | undefined,
): number | null {
  const price = n(unitPrice);
  const value = n(downpaymentValue);
  if (price == null || value == null) return null;
  if (price < 0 || value < 0) return null;
  if (downpaymentType === "percentage") {
    if (value > 100) return null;
    return Math.round((price * (value / 100) + Number.EPSILON) * 100) / 100;
  }
  if (downpaymentType === "amount") {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }
  return null;
}

export function calculateAmountFinanced(
  unitPrice: number | null | undefined,
  downpaymentAmount: number | null | undefined,
): number | null {
  const price = n(unitPrice);
  const dp = n(downpaymentAmount);
  if (price == null || dp == null) return null;
  if (price < 0 || dp < 0) return null;
  return Math.round((price - dp + Number.EPSILON) * 100) / 100;
}

export function calculateMonthlyAmortization(input: FinancingAmortizationInput): FinancingAmortizationResult {
  const downpaymentAmount = calculateDownpaymentAmount(input.unitPrice, input.downpaymentType, input.downpaymentValue);
  const computedAf = calculateAmountFinanced(input.unitPrice, downpaymentAmount);
  const amountFinanced = n(input.amountFinancedOverride) ?? computedAf;
  const termMonthsRaw = n(input.termMonths);
  const termMonths = termMonthsRaw == null ? null : Math.floor(termMonthsRaw);
  const bankName = String(input.bankName ?? "").trim();

  const base: FinancingAmortizationResult = {
    downpaymentAmount,
    amountFinanced,
    monthlyAmortization: null,
    method: null,
    aorPercent: null,
    matchedBankName: null,
    matchedTermMonths: termMonths,
    matchedRateId: null,
    warning: null,
  };

  if (!bankName || termMonths == null || amountFinanced == null) return base;
  if (termMonths <= 0 || termMonthsRaw !== termMonths) {
    return { ...base, warning: "Loan term must be a valid whole number of months." };
  }
  if (amountFinanced < 0) return { ...base, warning: "Amount financed cannot be negative." };

  const want = normBank(bankName);
  const match = input.bankRates.find((r) => {
    const rb = normBank(r.bank_name);
    const sameBank = rb === want || (want.length > 0 && (rb.includes(want) || want.includes(rb)));
    return sameBank && Number(r.term_months) === termMonths && r.is_available !== false && r.aor_percent != null;
  });

  if (!match || match.aor_percent == null) {
    return { ...base, warning: "No configured financing rate for this bank and loan term." };
  }

  const aorPercent = Number(match.aor_percent);
  // Reuse costing engine's verified AOR add-on formula: ((AF * AOR) + AF) / term, rounded up to whole peso.
  const monthlyAmortization = roundUpWhole(((amountFinanced * aorPercent) + amountFinanced) / termMonths);
  return {
    ...base,
    monthlyAmortization,
    method: "aor_addon",
    aorPercent,
    matchedBankName: String(match.bank_name ?? bankName),
    matchedTermMonths: termMonths,
    matchedRateId: match.id ? String(match.id) : null,
    warning: null,
  };
}
