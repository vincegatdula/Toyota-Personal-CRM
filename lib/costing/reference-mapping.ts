export function resolveToyotaInsureReferenceFields(ins: { isNoSubsidy?: boolean; subsidy?: number | null; insurance_cost?: number | null } | null | undefined) {
  const isNoSubsidy = !!ins?.isNoSubsidy;
  const subsidy = !isNoSubsidy && ins?.subsidy != null ? Number(ins.subsidy) : 0;
  return {
    toyotaInsureSubsidy: subsidy,
    // Workbook: Insurance c/o TMP expense line corresponds to Toyota Insure subsidy amount.
    insuranceFree: subsidy,
    dealerInsuranceExpense: ins?.insurance_cost != null ? Number(ins.insurance_cost) : 0,
  };
}
