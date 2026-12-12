import type { CostingInputs, CostingResult } from "@/lib/costing/types";

function money(n: number | null | undefined) {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v)) return "₱0.00";
  return `₱${v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function moneyOrDash(n: number | null | undefined) {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v) || Math.abs(v) < 0.0001) return "-";
  return money(v);
}
function pct(n: number | null | undefined, digits = 2) {
  const v = Number(n ?? 0) * 100;
  if (!Number.isFinite(v)) return "0.00%";
  return `${v.toLocaleString("en-PH", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
}
function pctPlain(n: number | null | undefined, digits = 1) {
  const v = Number(n ?? 0) * 100;
  if (!Number.isFinite(v)) return "0%";
  return `${v.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: digits })}%`;
}
function fmtDate(v: string) {
  if (!v) return new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
  const d = new Date(v + "T00:00:00");
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
}
function fitText(v: string | null | undefined, max: number) {
  const s = String(v ?? "").trim();
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)).trimEnd() + "…";
}

export function CostingPrintDocument(props: {
  costingCode: string;
  customerName: string;
  mpName: string;
  groupName: string;
  costingDate: string;
  notes: string;
  bankName: string;
  termMonths: number;
  input: CostingInputs;
  result: CostingResult;
}) {
  const { input: i, result: r } = props;
  const date = fmtDate(props.costingDate);
  const group = (props.groupName || "").trim() || "TOYOTA SILANG, CAVITE";
  const customer = fitText(props.customerName, 70);
  const mpName = fitText(props.mpName, 50);
  const unit = fitText(i.vehicleName, 70);
  const bank = fitText(props.bankName || i.bankName || "", 28);
  const notes = String(props.notes || "").trim();
  const title = "REGULAR FINANCING (MANAGER'S COPY)";

  const diRate = Number(i.totalDiSiPercent || 0) - Number(i.siPercent || 0);
  const insuranceFree = Number(i.insurance || 0);
  const insurancePaid = Number(i.insurancePaid || 0);
  const freebiesTotal = i.lto + insuranceFree + i.tint + i.fullWindshield + i.seatCover + i.ewd + i.doaFee + i.extendedWarranty + i.costOfMoney;
  const paidTotal = insurancePaid + i.paidAccessories;
  const freebiesOverall = r.netMargin - r.unitIncome - r.otherExpenses;
  const outputVat = (i.srp / 1.12) * 0.12;
  const inputVat = outputVat - r.netVat;
  const discountsRight = r.totalDiscounts;
  const totalIncomeBefore = r.totalIncomeBeforeExpenses;
  const bankDeductions = i.additionalDiscount + r.dealerInsuranceExpense + r.cmf;

  return (
    <div className="page">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; background: #fff; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .page { width: 210mm; min-height: 297mm; margin: 0 auto; background: white; overflow: hidden; padding: 0.25in; }
        svg { display: block; width: 100%; height: auto; }
        text { font-family: Arial, Helvetica, sans-serif; fill: #000; font-size: 13px; }
        .bold { font-weight: 700; }
        .italic { font-style: italic; font-weight: 700; }
        .small { font-size: 12px; }
        .line { stroke: #000; stroke-width: 1; fill: none; }
        .dotted { stroke: #888; stroke-width: 0.8; stroke-dasharray: 1.5 2.5; }
        .right { text-anchor: end; }
        .center { text-anchor: middle; }
        @media print {
          html, body { width: 210mm; min-height: 297mm; margin: 0; }
          .page { margin: 0; page-break-after: avoid; width: 210mm; min-height: 297mm; box-shadow:none; }
        }
        @media screen { body { background:#e9e9e9; padding:12px; } .page { box-shadow:0 1px 6px rgba(0,0,0,.2); } }
      `}</style>
      <div style={{width:'100%', maxWidth:'100%'}}>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1114 1304" preserveAspectRatio="xMidYMin meet" style={{width:'100%',height:'auto',display:'block'}}>
        <rect x="0.5" y="0.5" width="1113" height="1303" className="line" strokeWidth="1.5" />

        <line x1="0" y1="59" x2="1114" y2="59" className="line" />
        <line x1="855" y1="0" x2="855" y2="59" className="line" />
        <line x1="935" y1="0" x2="935" y2="59" className="line" />
        <line x1="855" y1="25" x2="1114" y2="25" className="line" />

        <text x="18" y="35" className="bold">{title}</text>
        <text x="895" y="17" className="center small">DATE</text>
        <text x="1025" y="17" className="center small">{date}</text>
        <text x="895" y="47" className="center small">GROUP</text>
        <text x="1025" y="47" className="center small">{group}</text>

        <rect x="16" y="76" width="1082" height="57" className="line" />
        <line x1="204" y1="76" x2="204" y2="133" className="line" />
        <line x1="16" y1="95" x2="1098" y2="95" className="line" />
        <line x1="16" y1="114" x2="1098" y2="114" className="line" />
        <text x="19" y="90">CUSTOMER NAME</text>
        <text x="19" y="109">MARKETING PROFESSIONAL</text>
        <text x="19" y="127">UNIT</text>
        <text x="650" y="90" className="bold center">{customer}</text>
        <text x="650" y="109" className="bold center">{mpName}</text>
        <text x="650" y="127" className="bold center">{unit}</text>
        <path d="M1086 105 L1093 105 L1089.5 109 Z" fill="#777" />

        <text x="1095" y="156" className="right">SRP</text>
        <text x="18" y="183">SUGGESTED RETAIL PRICE (SRP)</text>
        <text x="290" y="183">:</text>
        <line x1="298" y1="186" x2="936" y2="186" className="dotted" />
        <text x="1095" y="183" className="right">{money(i.srp)}</text>

        <text x="18" y="202">DEALER PRICE</text>
        <text x="290" y="202">:</text>
        <line x1="298" y1="205" x2="936" y2="205" className="dotted" />
        <text x="1095" y="202" className="right">{money(i.dealerPrice)}</text>

        <text x="18" y="220" className="bold">GROSS MARGIN</text>
        <text x="290" y="220">:</text>
        <line x1="298" y1="223" x2="936" y2="223" className="dotted" />
        <text x="1095" y="220" className="right bold">{money(r.grossMargin)}</text>

        <text x="18" y="257">ADD SUBSIDY</text>
        <text x="350" y="257">TMP</text>
        <text x="538" y="257">REBATE</text>
        <text x="704" y="257">:</text>
        <text x="936" y="257" className="right">{moneyOrDash(i.tmpRebate)}</text>
        <text x="1095" y="257" className="right">{moneyOrDash(i.tmpRebate)}</text>

        <text x="350" y="276">SPECIAL</text>
        <text x="538" y="276">TOYOTA INSURE</text>
        <text x="704" y="276">:</text>
        <text x="936" y="276" className="right">{moneyOrDash(i.toyotaInsureSubsidy)}</text>

        <text x="18" y="296" className="bold">TOTAL GROSS MARGIN</text>
        <text x="290" y="296">:</text>
        <line x1="298" y1="299" x2="936" y2="299" className="dotted" />
        <text x="1095" y="296" className="right bold">{money(r.totalGrossMargin)}</text>

        <text x="18" y="331">LESS: DISCOUNT</text>
        <text x="350" y="331">TMP</text>
        <text x="538" y="331">REBATE</text>
        <text x="704" y="331">:</text>
        <text x="936" y="331" className="right">{moneyOrDash(i.tmpRebate)}</text>

        <text x="350" y="350">ADDITIONAL REBATE</text>
        <text x="538" y="350">REBATE</text>
        <text x="704" y="350">:</text>
        <text x="936" y="350" className="right">{moneyOrDash(i.additionalRebate)}</text>

        <text x="350" y="381">DEALER OBLIGATED</text>
        <text x="704" y="381">:</text>
        <text x="936" y="381" className="right">{moneyOrDash(r.usedDealerObligatedDiscount)}</text>

        <text x="350" y="400">CIF CASH PROMO</text>
        <text x="704" y="400">:</text>
        <text x="936" y="400" className="right">{moneyOrDash(i.cmyCashPromo)}</text>
        <text x="1095" y="400" className="right">{money(discountsRight)}</text>

        <text x="18" y="436" className="bold">NET MARGIN</text>
        <text x="290" y="436">:</text>
        <line x1="298" y1="439" x2="936" y2="439" className="dotted" />
        <text x="1095" y="436" className="right bold">{money(r.netMargin)}</text>

        <text x="18" y="472">LESS FREE ITEMS</text>
        <text x="538" y="472">FREE</text>
        <text x="712" y="472">PAID</text>

        <text x="350" y="492">LTO</text>
        <text x="695" y="492" className="right">{moneyOrDash(i.lto)}</text>

        <text x="350" y="511">Insurance c/o TMP</text>
        <text x="695" y="511" className="right">{moneyOrDash(insuranceFree)}</text>
        <text x="936" y="511" className="right">{moneyOrDash(insurancePaid)}</text>

        <text x="350" y="530">Tint</text>
        <text x="695" y="530" className="right">{moneyOrDash(i.tint)}</text>
        <text x="936" y="530" className="right">-</text>

        <text x="350" y="549">FWS</text>
        <text x="695" y="549" className="right">{moneyOrDash(i.fullWindshield)}</text>
        <text x="936" y="549" className="right">-</text>

        <text x="350" y="568">Seat Cover</text>
        <text x="695" y="568" className="right">{moneyOrDash(i.seatCover)}</text>
        <text x="936" y="568" className="right">-</text>

        <text x="350" y="587">EWD</text>
        <text x="695" y="587" className="right">{moneyOrDash(i.ewd)}</text>
        <text x="936" y="587" className="right">-</text>

        <text x="350" y="606">DOAF</text>
        <text x="695" y="606" className="right">{moneyOrDash(i.doaFee)}</text>
        <text x="936" y="606" className="right">-</text>

        <text x="350" y="625">Extended Warranty</text>
        <text x="695" y="625" className="right">{moneyOrDash(i.extendedWarranty)}</text>
        <text x="936" y="625" className="right">-</text>

        <text x="18" y="644">COST OF MONEY</text>
        <text x="695" y="644" className="right">{moneyOrDash(i.costOfMoney)}</text>

        <line x1="534" y1="653" x2="936" y2="653" className="line" />
        <text x="18" y="662" className="bold">TOTAL</text>
        <line x1="298" y1="656" x2="936" y2="656" className="dotted" />
        <text x="695" y="662" className="right bold">{money(freebiesTotal)}</text>
        <text x="936" y="662" className="right bold">{money(paidTotal)}</text>
        <text x="1095" y="662" className="right">{money(freebiesOverall)}</text>

        <text x="18" y="697">Less Others:</text>
        <text x="18" y="716">PDI/GAS/PMS</text>
        <line x1="298" y1="719" x2="510" y2="719" className="dotted" />
        <text x="695" y="716" className="right">{moneyOrDash(i.pdiGasPms)}</text>
        <text x="936" y="716" className="right">-</text>

        <text x="18" y="735">BUSINESS TAX</text>
        <line x1="298" y1="738" x2="510" y2="738" className="dotted" />
        <text x="695" y="735" className="right">{moneyOrDash(r.businessTax)}</text>
        <text x="936" y="735" className="right">-</text>

        <text x="18" y="754">COMMISSION</text>
        <line x1="298" y1="757" x2="510" y2="757" className="dotted" />
        <text x="695" y="754" className="right">{moneyOrDash(i.commission)}</text>
        <text x="936" y="754" className="right">-</text>

        <text x="18" y="773">OUTPUT VAT (VAT ON SALES)</text>
        <text x="510" y="773" className="right">{money(outputVat)}</text>

        <text x="18" y="792">INPUT VAT (VAT ON PURCHASE)</text>
        <text x="510" y="792" className="right">{money(inputVat)}</text>
        <text x="695" y="792" className="right">{money(r.netVat)}</text>
        <text x="936" y="792" className="right">-</text>

        <text x="18" y="811" className="bold">TOTAL</text>
        <line x1="534" y1="805" x2="936" y2="805" className="line" />
        <line x1="298" y1="814" x2="936" y2="814" className="dotted" />
        <text x="695" y="825" className="bold right">{money(r.otherExpenses)}</text>
        <text x="936" y="825" className="right">₱0.00</text>
        <text x="1095" y="825" className="bold right">{money(r.otherExpenses)}</text>

        <text x="18" y="857" className="bold italic">UNIT INCOME (If below 1% of NET OF VAT SALES, GM&apos;s approval is required)</text>
        <text x="966" y="857" className="bold right">{pct(r.unitIncomePercent)}</text>
        <text x="1095" y="857" className="bold right">{money(r.unitIncome)}</text>

        <line x1="0" y1="868" x2="1114" y2="868" className="line" />
        <text x="18" y="900">BANK DETAILS</text>

        <text x="45" y="939">1.1 Name of Bank</text>
        <text x="505" y="939" className="right">{bank}</text>
        <text x="45" y="958">1.2 Down Payment Required</text>
        <text x="320" y="958">{pctPlain(i.downPaymentPercent, 1)}</text>
        <text x="505" y="958" className="right">{money(r.grossDownPayment)}</text>
        <text x="45" y="977">1.3 Amount Financed</text>
        <text x="505" y="977" className="right">{money(r.amountFinanced)}</text>
        <text x="45" y="996">1.4 Terms</text>
        <text x="505" y="996" className="right">{String(i.termMonths || 0)}</text>
        <text x="45" y="1015">1.5 Add on Rate</text>
        <text x="505" y="1015" className="right">{pct(i.aorPercent)}</text>
        <text x="45" y="1034">1.6 Total DI &amp; SI</text>
        <text x="505" y="1034" className="right">{pctPlain(i.totalDiSiPercent, 1)}</text>
        <text x="45" y="1053">1.7 Monthly Amortization</text>
        <text x="505" y="1053" className="right">{money(r.monthlyAmortization)}</text>

        <text x="537" y="939">SI</text>
        <text x="772" y="939" className="right">{pctPlain(i.siPercent, 1)}</text>
        <text x="936" y="939" className="right">{money(r.grossSi)}</text>
        <text x="537" y="958">Dealer Income</text>
        <text x="772" y="958" className="right">{pctPlain(diRate, 1)}</text>
        <text x="936" y="958" className="right">{money(r.grossDi)}</text>
        <text x="1095" y="958" className="right">{money(r.grossDi)}</text>
        <text x="537" y="977">Additional Discount</text>
        <text x="936" y="977" className="right">{money(i.additionalDiscount)}</text>
        <text x="537" y="996">Insurance</text>
        <text x="936" y="996" className="right">{money(r.dealerInsuranceExpense)}</text>
        <text x="537" y="1015">CMF</text>
        <text x="936" y="1015" className="right">{money(r.cmf)}</text>
        <text x="1095" y="1015" className="right">{money(bankDeductions)}</text>
        <text x="537" y="1034" className="bold">NET DI</text>
        <text x="1095" y="1034" className="right bold">{money(r.netDi)}</text>

        <text x="18" y="1089" className="bold">TOTAL INCOME BEFORE DIRECT, INDIRECT &amp; ADMIN EXPENSES</text>
        <text x="1095" y="1089" className="right bold">{money(totalIncomeBefore)}</text>

        <text x="430" y="1125">Downpayment Net of Discounts</text>
        <text x="936" y="1125" className="right">{money(r.downPaymentNetOfDiscounts)}</text>
        <text x="430" y="1144">Add: Paid Accessories</text>
        <text x="936" y="1144" className="right">{money(paidTotal)}</text>
        <text x="430" y="1180" className="bold">Total Cash-out</text>
        <text x="936" y="1180" className="right bold">{money(r.totalCashOut)}</text>

        <line x1="0" y1="1196" x2="1114" y2="1196" className="line" />
        <line x1="297" y1="1196" x2="297" y2="1304" className="line" />
        <line x1="774" y1="1196" x2="774" y2="1304" className="line" />
        <line x1="935" y1="1196" x2="935" y2="1304" className="line" />
        <line x1="0" y1="1216" x2="1114" y2="1216" className="line" />
        <line x1="0" y1="1284" x2="297" y2="1284" className="line" />
        <line x1="774" y1="1284" x2="1114" y2="1284" className="line" />

        <text x="148" y="1210" className="center bold">RECOMMENDED BY</text>
        <text x="535" y="1210" className="center bold">NOTES</text>
        <text x="1015" y="1210" className="center bold">APPROVED BY</text>

        {notes ? <text x="310" y="1240" className="small">{fitText(notes, 62)}</text> : null}

        <text x="148" y="1300" className="center bold">Group Sales Manager (GSM)</text>
        <text x="855" y="1300" className="center bold">VSM</text>
        <text x="1025" y="1300" className="center bold">GM</text>
      </svg>
      </div>
    </div>
  );
}
