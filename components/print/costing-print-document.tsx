import type { CostingInputs, CostingResult } from "@/lib/costing/types";

function peso(n: number | null | undefined) {
  const v = Number(n ?? 0);
  return v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function pct(n: number | null | undefined) {
  const v = Number(n ?? 0) * 100;
  return `${v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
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
  const date = props.costingDate ? new Date(props.costingDate + "T00:00:00").toLocaleDateString("en-PH") : "";
  const title = r.costingType === "pc" ? "PACKAGE COMMISSION (Manager\'s Copy)" : "REGULAR FINANCING (Manager\'s Copy)";
  const freebies = [
    { label: "LTO", free: i.lto, paid: 0 },
    { label: "Tint", free: i.tint, paid: 0 },
    { label: "Full Windshield", free: i.fullWindshield, paid: 0 },
    { label: "Seat Cover", free: i.seatCover, paid: 0 },
    { label: "EWD", free: i.ewd, paid: 0 },
    { label: "DOAF", free: i.doaFee, paid: 0 },
    { label: "Extended Warranty", free: i.extendedWarranty, paid: 0 },
  ];
  const freebiesTotal = i.lto + i.insurance + i.tint + i.fullWindshield + i.seatCover + i.ewd + i.doaFee + i.extendedWarranty;
  return (
    <div className="costing-sheet">
      <style>{`
        @page { size: A4 portrait; margin: 10mm 10mm 10mm 10mm; }
        html,body{background:#fff !important;color:#000 !important;margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
        .costing-sheet{width:190mm;min-height:277mm;margin:0 auto;padding:0;background:#fff;color:#000;font-size:9.5px;line-height:1.2;box-sizing:border-box;}
        .title{font-weight:700;font-size:13px;margin-bottom:6px;}
        .meta{display:grid;grid-template-columns:1.2fr 1fr;gap:2px 10px;margin-bottom:6px;}
        .meta .row{display:flex;gap:6px;}.meta .lbl{width:92px;font-weight:700;}.meta .val{flex:1;border-bottom:1px solid #555;min-height:14px;}
        .grid2{display:grid;grid-template-columns:1.15fr 0.85fr;gap:8px;}
        table{width:100%;border-collapse:collapse;table-layout:fixed;}
        td,th{border:1px solid #444;padding:2px 3px;vertical-align:middle;}
        th{background:#f3f3f3;font-weight:700;text-align:center;}
        .no-border td{border:none;padding:1px 2px;}
        .r{text-align:right;}.c{text-align:center;}.b{font-weight:700;}
        .section{background:#efefef;font-weight:700;}
        .muted{color:#222;}
        .small{font-size:8.5px;}
        .notes{min-height:34px;border:1px solid #444;padding:3px;margin-top:4px;}
        .signs{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:14px;}
        .sign .line{border-top:1px solid #333;margin-top:28px;padding-top:2px;text-align:center;}
        .foot{margin-top:6px;font-size:8px;color:#333;}
        @media screen{body{background:#e5e7eb !important;padding:12px;}.costing-sheet{box-shadow:0 1px 6px rgba(0,0,0,.2);padding:6mm;}}
        @media print{body{background:#fff !important;padding:0;}.costing-sheet{box-shadow:none;padding:0;width:auto;min-height:0;}}
      `}</style>

      <div className="title">{title}</div>
      <div className="meta">
        <div className="row"><div className="lbl">Date:</div><div className="val">{date}</div></div>
        <div className="row"><div className="lbl">Group:</div><div className="val">{props.groupName || "TOYOTA SILANG, CAVITE"}</div></div>
        <div className="row"><div className="lbl">Customer Name:</div><div className="val">{props.customerName}</div></div>
        <div className="row"><div className="lbl">Marketing Professional:</div><div className="val">{props.mpName}</div></div>
        <div className="row" style={{gridColumn:'1 / span 2'}}><div className="lbl">Unit:</div><div className="val">{i.vehicleName}</div></div>
      </div>

      <div className="grid2">
        <div>
          <table>
            <colgroup><col style={{width:'58%'}} /><col style={{width:'42%'}} /></colgroup>
            <tbody>
              <tr><td className="b">Suggested Retail Price (A)</td><td className="r">{peso(i.srp)}</td></tr>
              <tr><td>Dealer Price</td><td className="r">{peso(i.dealerPrice)}</td></tr>
              <tr><td className="b">Gross Margin (G)</td><td className="r b">{peso(r.grossMargin)}</td></tr>
              <tr><td>TOYOTA INSURE SUBSIDY (c/o TMP)</td><td className="r">{peso(i.toyotaInsureSubsidy)}</td></tr>
              <tr><td>3S REBATE (TMP)</td><td className="r">{peso(i.tmpRebate)}</td></tr>
              <tr><td>DEALER INCENTIVE</td><td className="r">{peso(i.additionalRebate)}</td></tr>
              <tr><td>CUSTOMER INCENTIVE FUND (MKTG SUPPORT)</td><td className="r">{peso(i.cmyCashPromo)}</td></tr>
              <tr className="section"><td className="b">TOTAL GROSS MARGIN</td><td className="r b">{peso(r.totalGrossMargin)}</td></tr>
              <tr><td colSpan={2} className="b">Less: Discounts</td></tr>
              <tr><td style={{paddingLeft:12}}>TMP 3S REBATE</td><td className="r">{peso(i.tmpRebate)}</td></tr>
              <tr><td style={{paddingLeft:12}}>Dealer Obligated Discount</td><td className="r">{peso(r.usedDealerObligatedDiscount)}</td></tr>
              <tr><td style={{paddingLeft:12}}>Additional Discount (Rebates)</td><td className="r">{peso(i.additionalRebate)}</td></tr>
              <tr><td style={{paddingLeft:12}}>CIF</td><td className="r">{peso(i.cmyCashPromo)}</td></tr>
              <tr className="section"><td className="b">Total Discounts</td><td className="r b">{peso(r.totalDiscounts)}</td></tr>
              <tr className="section"><td className="b">NET MARGIN</td><td className="r b">{peso(r.netMargin)}</td></tr>
            </tbody>
          </table>

          <table style={{marginTop:6}}>
            <colgroup><col style={{width:'58%'}} /><col style={{width:'42%'}} /></colgroup>
            <tbody>
              <tr><td className="b">Unit Income</td><td className="r b">{peso(r.unitIncome)}</td></tr>
              <tr><td>% vs SRP</td><td className="r">{pct(r.unitIncomePercent)}</td></tr>
              <tr><td className="small">Unit Income (1% of Net of VAT Sales) - Manager approval reference</td><td className="r small">{peso(r.managerApprovalIncomeThreshold)}</td></tr>
              <tr><td className="small">Selected Target ({pct(i.targetUnitIncomePercent)} of SRP)</td><td className="r small">{peso(r.requiredIncomeAmount)}</td></tr>
              <tr><td className="small">Manager approval required (1% net-of-VAT)</td><td className="r small">{r.needsManagerApproval ? "YES / REVIEW" : "NO"}</td></tr>
            </tbody>
          </table>
        </div>

        <div>
          <table>
            <colgroup><col style={{width:'46%'}} /><col style={{width:'27%'}} /><col style={{width:'27%'}} /></colgroup>
            <thead><tr><th>Less: Freebies (ZF)</th><th>FREE</th><th>PAID</th></tr></thead>
            <tbody>
              {freebies.map((f) => (
                <tr key={f.label}><td>{f.label}</td><td className="r">{peso(f.free)}</td><td className="r">{peso(f.paid)}</td></tr>
              ))}
              <tr><td>Insurance c/o Dealer (free to client)</td><td className="r">{peso(i.insurance)}</td><td className="r">{peso(i.insurancePaid || 0)}</td></tr>
              <tr className="section"><td className="b">Total</td><td className="r b">{peso(freebiesTotal)}</td><td className="r b">{peso(i.paidAccessories)}</td></tr>
              <tr><td>Cost of Money</td><td className="r" colSpan={2}>{peso(i.costOfMoney)}</td></tr>
              <tr><td>Total Freebies Expenses</td><td className="r b" colSpan={2}>{peso(freebiesTotal + i.costOfMoney)}</td></tr>
              <tr><td>PDI/GAS/PMS/OTHERS</td><td className="r" colSpan={2}>{peso(i.pdiGasPms)}</td></tr>
              <tr><td>Business Tax</td><td className="r" colSpan={2}>{peso(r.businessTax)}</td></tr>
              <tr><td>Commission (net of VAT)</td><td className="r" colSpan={2}>{peso(i.commission)}</td></tr>
              <tr><td>Output VAT</td><td className="r" colSpan={2}>{peso((i.srp/1.12)*0.12)}</td></tr>
              <tr><td>Input VAT</td><td className="r" colSpan={2}>{peso(((i.srp/1.12)*0.12) - r.netVat)}</td></tr>
              <tr><td>Net VAT</td><td className="r" colSpan={2}>{peso(r.netVat)}</td></tr>
              <tr className="section"><td className="b">Other Expenses</td><td className="r b" colSpan={2}>{peso(r.otherExpenses)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <table style={{marginTop:6}}>
        <colgroup><col style={{width:'24%'}} /><col style={{width:'13%'}} /><col style={{width:'24%'}} /><col style={{width:'13%'}} /><col style={{width:'13%'}} /><col style={{width:'13%'}} /></colgroup>
        <tbody>
          <tr className="section"><td className="b">FINANCING</td><td className="b c">Value</td><td className="b">Dealer Incentive / SI / DI</td><td className="b c">Value</td><td className="b">Downpayment Details</td><td className="b c">Value</td></tr>
          <tr><td>Bank</td><td className="r">{props.bankName || ""}</td><td>Sales Incentive Rate</td><td className="r">{pct(i.siPercent)}</td><td>Downpayment</td><td className="r">{peso(r.grossDownPayment)}</td></tr>
          <tr><td>% Downpayment</td><td className="r">{pct(i.downPaymentPercent)}</td><td>Gross Sales Incentive (SI)</td><td className="r">{peso(r.grossSi)}</td><td>Add: Chattel Mortgage Fee</td><td className="r">{peso(i.netCmf)}</td></tr>
          <tr><td>Gross Down Payment</td><td className="r">{peso(r.grossDownPayment)}</td><td>DI Rate</td><td className="r">{pct(i.totalDiSiPercent - i.siPercent)}</td><td>Less: Discounts</td><td className="r">{peso(r.totalDiscounts + i.additionalDiscount)}</td></tr>
          <tr><td>Amount Financed</td><td className="r">{peso(r.amountFinanced)}</td><td>Gross Dealer Incentive (DI)</td><td className="r">{peso(r.grossDi)}</td><td className="b">Down Payment Net of Discounts</td><td className="r b">{peso(r.downPaymentNetOfDiscounts)}</td></tr>
          <tr><td>Term (months)</td><td className="r">{i.termMonths}</td><td>Less: Add&apos;l Discount</td><td className="r">{peso(i.additionalDiscount)}</td><td>Add: Paid Accessories</td><td className="r">{peso(i.paidAccessories)}</td></tr>
          <tr><td>Add On Rate (AOR)</td><td className="r">{pct(i.aorPercent)}</td><td>Less: Insurance Expense</td><td className="r">{peso(r.dealerInsuranceExpense)}</td><td className="b">TOTAL CUSTOMER CASH-OUT</td><td className="r b">{peso(r.totalCashOut)}</td></tr>
          <tr><td>Total DI+SI Rate</td><td className="r">{pct(i.totalDiSiPercent)}</td><td>Less: CMF</td><td className="r">{peso(r.cmf)}</td><td></td><td></td></tr>
          <tr><td className="b">Monthly Amortization</td><td className="r b">{peso(r.monthlyAmortization)}</td><td className="b">Net Dealer Income (DI)</td><td className="r b">{peso(r.netDi)}</td><td></td><td></td></tr>
          <tr><td>Estimated MP Incentive (61.1% of SI)</td><td className="r">{peso(r.estimatedMpSalesIncentive)}</td><td className="b">Total Income before Direct/Indirect/Admin</td><td className="r b">{peso(r.totalIncomeBeforeExpenses)}</td><td></td><td></td></tr>
        </tbody>
      </table>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginTop:6}}>
        <div>
          <div className="b small">Notes</div>
          <div className="notes">{props.notes || ""}</div>
        </div>
        <div>
          <div className="b small">Validation / Control</div>
          <div className="notes small">
            <div>Suggested dealer obligated discount: {peso(r.suggestedDealerObligatedDiscount)} ({i.mode})</div>
            <div>Max additional discount: {r.maxAdditionalDiscount == null ? "N/A - confirmation/rule required" : peso(r.maxAdditionalDiscount)}</div>
            <div>CMF: {peso(r.cmf)} ({r.cmfSource}{r.cmfRuleLabel ? ` - ${r.cmfRuleLabel}` : ""})</div>
            <div>Costing type: {r.costingType.toUpperCase()} {r.costingType === "pc" && !r.pcRuleConfigured ? "(PC Net DI rule unconfirmed)" : ""}</div>
          </div>
        </div>
      </div>

      <div className="signs">
        <div className="sign"><div className="line">Recommended by: {props.mpName || "Marketing Professional"}</div></div>
        <div className="sign"><div className="line">Approved by: ____________________________</div></div>
      </div>
      <div className="foot">Confidential internal costing. Do not share with customer. Document reflects the selected costing inputs and computed results.</div>
    </div>
  );
}
