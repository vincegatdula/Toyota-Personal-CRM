
import { computeCashQuotationTotals, computeFinancingQuotationTotals } from "@/lib/quotations/insurance";

function peso(n: number | null | undefined) {
  const v = Number(n ?? 0);
  return v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export type QuotationPrintPayload = {
  type: "cash" | "financing";
  quotation_date?: string;
  customer_name?: string;
  model_year?: string;
  make?: string;
  variant?: string;
  color_options?: string;
  unit_price?: number;
  discount_amount?: number;
  lto_years?: number;
  lto_amount?: number;
  insurance_text?: string;
  total_price?: number;
  dp_percent?: number;
  dp_amount?: number;
  term_months?: number;
  term_years?: number;
  monthly_amortization?: number;
  total_dp?: number;
  lto_text?: string;
  freebie_1?: string;
  warranty_years?: number;
  mp_name?: string;
  mp_title?: string;
  mp_phone?: string;
  mp_email?: string;
};

export function QuotationPrintDocument({ p }: { p: QuotationPrintPayload }) {
  const date = p.quotation_date ? new Date(p.quotation_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" }) : "";
  const make = (p.make || "TOYOTA").trim();
  const variant = String(p.variant || "").replace(/\bTOYOTA\b/ig, " ").replace(/\s+/g, " ").trim();
  const modelLine = `${p.model_year || ""} ${make} ${variant}`.replace(/\s+/g, " ").trim();
  const discount = Number(p.discount_amount || 0);
  const cash = computeCashQuotationTotals({
    unitPrice: Number(p.unit_price || 0),
    discountAmount: discount,
    ltoAmount: Number(p.lto_amount || 0),
    insuranceText: p.insurance_text,
  });
  const cashInsuranceDisplay = cash.insurance.kind === "amount" ? `- PHP ${peso(cash.insuranceDeduction)}` : (p.insurance_text || "c/o MAA");
  const cashInsuranceLabel = cash.insurance.kind === "amount" ? "COMPREHENSIVE INSURANCE (DEDUCTION)" : "COMPREHENSIVE INSURANCE";
  const cashTotal = cash.netCashOut;
  const fin = computeFinancingQuotationTotals({ grossCashOut: Number(p.total_dp || 0), insuranceText: p.insurance_text });
  const finInsuranceDisplay = fin.insurance.kind === "amount" ? `- PHP ${peso(fin.insuranceDeduction)}` : (p.insurance_text || p.lto_text || "F R E E");
  const finInsuranceLabel = fin.insurance.kind === "amount" ? "1YR COMPREHENSIVE INSURANCE w/ TPL (DEDUCTION)" : "1YR COMPREHENSIVE INSURANCE w/ TPL";
  const finTotalDp = fin.netCashOut;
  return (
    <div className="q-sheet">
      <style>{`
        @page { size: A4 portrait; margin: 14mm 16mm 14mm 16mm; }
        html,body{background:#fff !important;color:#000 !important;margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
        .q-sheet{width:178mm;min-height:260mm;margin:0 auto;background:#fff;color:#000;font-size:11px;line-height:1.35;box-sizing:border-box;}
        .header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:16px;}
        .dealer{font-weight:700;font-size:18px;letter-spacing:.2px;}
        .dealer small{display:block;font-weight:400;font-size:9px;margin-top:2px;color:#222;}
        .toyota{font-weight:800;font-size:20px;color:#c00;letter-spacing:.5px;text-align:right;}
        .date{text-align:right;margin:10px 0 18px 0;}
        .salute{margin-bottom:10px;}
        .p{margin:0 0 10px 0;text-align:justify;}
        .box{width:100%;border-collapse:collapse;margin:10px 0 12px 0;}
        .box td{border:1px solid #333;padding:6px 8px;vertical-align:middle;}
        .label{width:45%;font-weight:700;}
        .value{width:55%;text-align:right;}
        .total td{font-weight:700;background:#f5f5f5;}
        .section{font-weight:700;margin:10px 0 4px 0;}
        ul{margin:4px 0 10px 18px;padding:0;}
        li{margin:2px 0;}
        .note{font-size:9.5px;margin-top:10px;}
        .closing{margin-top:18px;}
        .sig{margin-top:28px;}
        .sig .name{font-weight:700;}
        .muted{color:#222;}
        @media screen{body{background:#e5e7eb !important;padding:12px;}.q-sheet{box-shadow:0 1px 6px rgba(0,0,0,.2);padding:10mm;}}
        @media print{body{background:#fff !important;padding:0;}.q-sheet{box-shadow:none;padding:0;width:auto;min-height:0;}}
      `}</style>

      <div className="header">
        <div className="dealer">TOYOTA SILANG, CAVITE, INC.
          <small>Brgy. Lumil, Silang, Cavite | Tel. No. (046) 414-1480 | www.toyotasilang.com.ph</small>
        </div>
        <div className="toyota">TOYOTA</div>
      </div>

      <div className="date">{date}</div>
      <div className="salute">Dear <strong>{p.customer_name || "Customer"}</strong>,</div>
      <p className="p">We appreciate your interest in our vehicle line up. It would be a pleasure to present to you our vehicle quotation for <strong>{modelLine}</strong> as follows:</p>

      <table className="box">
        <tbody>
          <tr><td className="label">MODEL</td><td className="value" style={{textAlign:'left'}}>{modelLine}</td></tr>
          <tr><td className="label">UNIT PRICE</td><td className="value">PHP {peso(p.unit_price)}</td></tr>
          {p.type === "cash" ? (
            <>
              <tr><td className="label">{p.lto_years || 3} YRS LTO REGISTRATION</td><td className="value">PHP {peso(p.lto_amount)}</td></tr>
              <tr><td className="label">DISCOUNT</td><td className="value">{discount ? `(${peso(discount)})` : "(0.00)"}</td></tr>
              <tr><td className="label">{cashInsuranceLabel}</td><td className="value">{cashInsuranceDisplay}</td></tr>
              <tr className="total"><td className="label">TOTAL CASH-OUT</td><td className="value">PHP {peso(cashTotal)}</td></tr>
            </>
          ) : (
            <>
              <tr><td className="label">{p.dp_percent ?? ""}% DOWN PAYMENT</td><td className="value">PHP {peso(p.dp_amount)}</td></tr>
              <tr><td className="label">LTO REGISTRATION</td><td className="value">{p.lto_text || "F R E E"}</td></tr>
              <tr><td className="label">{finInsuranceLabel}</td><td className="value">{finInsuranceDisplay}</td></tr>
              <tr><td className="label">BANK FEES</td><td className="value">{p.lto_text || "F R E E"}</td></tr>
              <tr><td className="label">DISCOUNT</td><td className="value">{discount ? `(${peso(discount)})` : "(0.00)"}</td></tr>
              <tr className="total"><td className="label">TOTAL DOWN PAYMENT</td><td className="value">PHP {peso(finTotalDp)}</td></tr>
              <tr className="total"><td className="label">{p.term_years || Math.round(Number(p.term_months||0)/12) || ""} YRS AMORTIZATION</td><td className="value">PHP {peso(p.monthly_amortization)}</td></tr>
            </>
          )}
        </tbody>
      </table>

      <div className="section">COLOR OPTIONS:</div>
      <div>{p.color_options || "Subject to availability"}</div>

      <div className="section">FREE ITEMS:</div>
      <ul>
        <li>{p.freebie_1 || "Free PMS inclusive of Labor from 1,000kms up to 20,000kms"}</li>
        <li>Tint</li>
        <li>Genuine Floor Matts</li>
        <li>Factory Rustproofing</li>
        <li>Spare tire</li>
        <li>Set of Tools with Jack</li>
        <li>Toyota Leather Pouch</li>
        <li>Umbrella</li>
      </ul>

      <div><span className="section">WARRANTY:</span> {p.warranty_years || 5} years or 140,000 kilometers, whichever comes first.</div>
      <p className="note"><strong>NOTE:</strong> Stated prices are subject to change without prior notice. Delivery is subject to availability of unit upon confirmation of sale.</p>

      <div className="closing">We hope that this quotation merits your requirements and we look forward to be of service to you soon.</div>
      <div className="closing">Best regards,</div>
      <div className="sig">
        <div className="name">{p.mp_name || ""}</div>
        <div>{p.mp_title || "Marketing Professional"}</div>
        <div>Toyota Silang, Cavite Inc.</div>
        {p.mp_phone ? <div>Mobile: {p.mp_phone}</div> : null}
        {p.mp_email ? <div>Email: {p.mp_email}</div> : null}
      </div>
    </div>
  );
}
