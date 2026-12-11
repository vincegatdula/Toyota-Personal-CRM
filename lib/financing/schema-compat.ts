export function isMissingFinancingExpansionSchemaError(message: string | undefined | null) {
  const m = String(message ?? "").toLowerCase();
  if (!m) return false;
  const mentionsNew =
    m.includes("financing_borrowers") ||
    m.includes("application_date") ||
    m.includes("amount_financed") ||
    m.includes("monthly_amortization") ||
    m.includes("downpayment_type") ||
    m.includes("source_of_sale") ||
    m.includes("buyer_type");
  const missing =
    m.includes("does not exist") ||
    m.includes("schema cache") ||
    m.includes("could not find") ||
    m.includes("relation") ||
    m.includes("column");
  return mentionsNew && missing;
}
