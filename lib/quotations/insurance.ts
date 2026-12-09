export type InsuranceInputResult = {
  raw: string;
  kind: "empty" | "amount" | "text";
  amount: number | null;
  display: string;
};

const PESO = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPesoAmount(n: number) {
  return `PHP ${PESO.format(Number(n || 0))}`;
}

export function parseInsuranceInput(input: string | null | undefined): InsuranceInputResult {
  const raw = String(input ?? "");
  const trimmed = raw.trim();
  if (!trimmed) return { raw, kind: "empty", amount: null, display: "" };

  // Accept only when the ENTIRE value is a currency/number token (optional currency prefix/suffix).
  // Disallow arbitrary text containing numbers (e.g. "2 years insurance").
  const normalized = trimmed
    .replace(/[₱\s]/g, "")
    .replace(/^php/i, "")
    .replace(/php$/i, "")
    .replace(/,/g, "");
  const isMoney = /^[+-]?\d+(?:\.\d+)?$/.test(normalized);
  if (!isMoney) return { raw, kind: "text", amount: null, display: raw };

  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return { raw, kind: "text", amount: null, display: raw };
  return { raw, kind: "amount", amount, display: formatPesoAmount(amount) };
}

export function computeCashQuotationTotals(args: {
  unitPrice: number;
  discountAmount: number;
  ltoAmount: number;
  insuranceText: string | null | undefined;
}) {
  const unitPrice = Number(args.unitPrice || 0);
  const discountAmount = Number(args.discountAmount || 0);
  const ltoAmount = Number(args.ltoAmount || 0);
  const insurance = parseInsuranceInput(args.insuranceText);
  const insuranceAmount = insurance.kind === "amount" ? Number(insurance.amount || 0) : 0;
  // Cash quotation: numeric insurance is ADDED to existing total cash-out.
  const grossTotal = unitPrice - discountAmount + ltoAmount;
  const netCashOut = grossTotal + insuranceAmount;
  return {
    unitPrice,
    discountAmount,
    ltoAmount,
    grossTotal,
    insurance,
    insuranceAmount,
    netCashOut,
    insuranceExceedsCashOut: false,
  };
}

export function computeFinancingQuotationTotals(args: {
  grossCashOut: number;
  insuranceText: string | null | undefined;
}) {
  const grossCashOut = Number(args.grossCashOut || 0);
  const insurance = parseInsuranceInput(args.insuranceText);
  const insuranceAmount = insurance.kind === "amount" ? Number(insurance.amount || 0) : 0;
  // Financing quotation: numeric insurance is DEDUCTED from existing calculated cash-out/downpayment.
  const netCashOut = grossCashOut - insuranceAmount;
  return {
    grossCashOut,
    insurance,
    insuranceAmount,
    netCashOut,
    insuranceExceedsCashOut: insurance.kind === "amount" && insuranceAmount > grossCashOut,
  };
}
