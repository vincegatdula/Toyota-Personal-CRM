export type CostingMode = "automatic" | "manual";
export type UnitIncomeTargetPercent = 0.01 | 0.0126;
export type CostingType = "regular" | "pc";

export interface CmfRule {
  bankName: string;
  mode: "formula" | "manual";
  // formula: cmf = amountFinanced * amountFinancedFactor + fixedCharge (+ pcSurcharge when PC)
  amountFinancedFactor?: number;
  fixedCharge?: number;
  pcSurcharge?: number;
  label?: string;
}

export interface PcNetDiRule {
  enabled: boolean;
  percent: number; // decimal, e.g. 0.01
  basis: "srp" | "amount_financed";
}

export interface CostingRuleConfig {
  defaultBankName: string;
  defaultTermMonths: number;
  defaultCostingType: CostingType;
  defaultTargetUnitIncomePercent: UnitIncomeTargetPercent;
  defaultDealerDiscountMode: CostingMode;
  cmfRules: CmfRule[];
  pcNetDiRule: PcNetDiRule | null;
}

export interface CostingInputs {
  vehicleName: string;
  modelGroup: 1 | 2;
  srp: number;
  dealerPrice: number;
  downPaymentPercent: number;
  termMonths: number;
  aorPercent: number;
  totalDiSiPercent: number;
  siPercent: number;
  commission: number;
  dealerObligatedDiscount: number;
  additionalRebate: number;
  additionalDiscount: number;
  cmyCashPromo: number;
  tmpRebate: number;
  toyotaInsureSubsidy: number;
  lto: number;
  insurance: number;
  insurancePaid: number;
  tint: number;
  fullWindshield: number;
  seatCover: number;
  ewd: number;
  doorHandleFreebies: number;
  pdiGasPms: number;
  businessTax: number;
  costOfMoney: number;
  doaFee: number;
  extendedWarranty: number;
  netCmf: number;
  dealerInsuranceExpense: number;
  paidAccessories: number;
  mode: CostingMode;
  targetUnitIncomePercent: UnitIncomeTargetPercent;
  costingType?: CostingType;
  bankName?: string;
  cmfMode?: "auto" | "manual";
  cmfManualOverride?: number | null;
  ruleConfig?: Partial<CostingRuleConfig> | null;
  inputVatOverride?: number | null;
  aorMissing?: boolean;
  totalDiSiMissing?: boolean;
}

export interface CostingResult {
  grossMargin: number;
  totalGrossMargin: number;
  totalDiscounts: number;
  netMargin: number;
  grossDownPayment: number;
  amountFinanced: number;
  grossSi: number;
  grossDi: number;
  dealerInsuranceExpense: number;
  netDi: number;
  monthlyAmortization: number;
  unitIncome: number;
  unitIncomePercent: number;
  requiredIncomeAmount: number;
  suggestedDealerObligatedDiscount: number;
  usedDealerObligatedDiscount: number;
  downPaymentNetOfDiscounts: number;
  totalCashOut: number;
  estimatedMpSalesIncentive: number;
  warnings: string[];
  passesIncomeTarget: boolean;
  passesNetDiVsGrossSi: boolean;
  businessTax: number;
  netVat: number;
  otherExpenses: number;
  totalIncomeBeforeExpenses: number;
  maxAdditionalDiscount: number | null;
  dynamicIncomeBaseline: number | null;
  managerApprovalIncomeThreshold: number;
  needsManagerApproval: boolean;
  costingType: CostingType;
  cmf: number;
  cmfAutoAmount: number | null;
  cmfSource: "auto" | "manual" | "none";
  cmfRuleLabel: string | null;
  pcRuleConfigured: boolean;
  pcNetDiMinimum: number | null;
  pcNetDiPass: boolean | null;
}
