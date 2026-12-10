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
  const date = p.quotation_date
    ? new Date(p.quotation_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" })
    : "";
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
  const cashInsuranceDisplay = cash.insurance.kind === "amount" ? `PHP ${peso(cash.insuranceAmount)}` : (p.insurance_text || "c/o MAA");
  const cashTotal = cash.netCashOut;
  const fin = computeFinancingQuotationTotals({ grossCashOut: Number(p.total_dp || 0), insuranceText: p.insurance_text });
  const finInsuranceDisplay = fin.insurance.kind === "amount" ? `(PHP ${peso(fin.insuranceAmount)})` : (p.insurance_text || p.lto_text || "F R E E");
  const finTotalDp = fin.netCashOut;

  const freeItems = p.type === "financing"
    ? [
        p.freebie_1 || "Free PMS inclusive of Labor from 1,000kms up to 20,000kms",
        "Tint",
        "Genuine Floor Matts",
        "Seat Cover",
        "Factory Rustproofing",
        "Spare tire",
        "Set of Tools with Jack",
        "Toyota Leather Pouch",
        "Umbrella",
      ]
    : [
        p.freebie_1 || "Free PMS inclusive of Labor from 1,000kms up to 20,000kms",
        "Tint",
        "Genuine Floor Matts",
        "Factory Rustproofing",
        "Spare tire",
        "Set of Tools with Jack",
        "Toyota Leather Pouch",
        "Umbrella",
      ];

  return (
    <div className="q-sheet">
      <style>{`
        @page { size: A4 portrait; margin: 18mm 18mm 16mm 18mm; }
        html,body{background:#fff !important;color:#000 !important;margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
        .q-sheet{width:174mm;min-height:258mm;margin:0 auto;background:#fff;color:#000;font-size:11pt;line-height:1.35;box-sizing:border-box;}
        .date{margin:0 0 20px 0;}
        .name{margin:0 0 16px 0;font-weight:700;}
        .salute{margin:0 0 12px 0;}
        .p{margin:0 0 14px 0;text-align:justify;}
        .box{width:100%;border-collapse:collapse;margin:6px 0 12px 0;font-size:11pt;table-layout:fixed;}
        .box td{border:1px solid #000;padding:3px 8px;vertical-align:middle;height:24px;}
        .label{width:44%;font-weight:400;}
        .value{width:56%;text-align:left;padding-left:18px;}
        .total td{font-weight:400;}
        .section{margin:10px 0 2px 0;}
        .colorValue{margin:0 0 8px 0;}
        .freebies{display:grid;grid-template-columns:1.15fr 0.85fr;gap:0 20px;margin:2px 0 10px 28px;padding:0;}
        .freebies li{margin:1px 0;list-style:disc;padding-left:2px;}
        .note{font-size:10.5pt;margin-top:8px;text-align:justify;}
        .closing{margin-top:18px;}
        .sig{margin-top:34px;}
        .sig .nameLine{margin-top:0;}
        @media screen{body{background:#e5e7eb !important;padding:12px;}.q-sheet{box-shadow:0 1px 6px rgba(0,0,0,.2);padding:10mm 12mm;}}
        @media print{body{background:#fff !important;padding:0;}.q-sheet{box-shadow:none;padding:0;width:auto;min-height:0;}}
      `}</style>

      <div className="date">{date}</div>
      {p.type === "financing" ? <div className="name">{(p.customer_name || "").toUpperCase()}</div> : null}
      <div className="salute">{p.type === "financing" ? "Dear Sir / Ma’am" : `Dear ${p.customer_name || "Customer"}`}</div>
      <p className="p">We appreciate your interest in our vehicle line up. It would be a pleasure to present to you our vehicle quotation for {modelLine} as follows:</p>

      <table className="box">
        <tbody>
          <tr><td className="label">MODEL:</td><td className="value">{modelLine}</td></tr>
          <tr><td className="label">UNIT PRICE:</td><td className="value">PHP {peso(p.unit_price)}</td></tr>
          {p.type === "cash" ? (
            <>
              <tr><td className="label">{p.lto_years || 3} YRS LTO REG:</td><td className="value">{Number(p.lto_amount || 0) > 0 ? peso(p.lto_amount) : ""}</td></tr>
              <tr><td className="label">COMPREHENSIVE INSURANCE:</td><td className="value">{cashInsuranceDisplay}</td></tr>
              <tr><td className="label">DISCOUNT:</td><td className="value">{discount ? `(${peso(discount)})` : "(0.00)"}</td></tr>
              <tr className="total"><td className="label">TOTAL:</td><td className="value">PHP      {peso(cashTotal)}</td></tr>
            </>
          ) : (
            <>
              <tr><td className="label">{p.dp_percent ?? ""}% DOWN PAYMENT:</td><td className="value">{peso(p.dp_amount)}</td></tr>
              <tr><td className="label">{p.lto_years || 3} YRS LTO REGISTRATION:</td><td className="value">{p.lto_text || "F R E E"}</td></tr>
              <tr><td className="label">1YR COMPREHENSIVE INSURANCE w/ TPL:</td><td className="value">{finInsuranceDisplay}</td></tr>
              <tr><td className="label">BANK FEES:</td><td className="value">{p.lto_text || "F R E E"}</td></tr>
              <tr><td className="label">DISCOUNT:</td><td className="value">{discount ? `(${peso(discount)})` : "(0.00)"}</td></tr>
              <tr className="total"><td className="label">TOTAL DOWN PAYMENT:</td><td className="value">PHP    {peso(finTotalDp)}</td></tr>
              <tr className="total"><td className="label">{p.term_years || Math.round(Number(p.term_months || 0) / 12) || ""}YRS AMORTIZATION</td><td className="value">PHP     {peso(p.monthly_amortization)}</td></tr>
            </>
          )}
        </tbody>
      </table>

      <div className="section">COLOR OPTIONS:</div>
      <div className="colorValue">{p.color_options || ""}</div>

      <div className="section">FREE ITEMS:</div>
      <ul className="freebies">
        {freeItems.map((item, idx) => <li key={idx}>{item}</li>)}
      </ul>

      <div><span className="section">WARRANTY:</span>  {p.warranty_years || 5} years or 140,000 kilometers, whichever comes first.</div>
      <p className="note"><strong>NOTE:</strong> Stated prices are subject to change without prior notice. Delivery is subject to availability of unit upon confirmation of sale.</p>

      <div className="closing">Thank you and we look forward to welcoming you as a valued client. </div>
      <div className="closing" style={{marginTop:10}}>Best regards,</div>
      <div className="sig">
        <div className="nameLine">{p.mp_name || ""}</div>
        <div>{p.mp_title || "Marketing Professional"}</div>
        <div>Toyota Silang, Cavite Inc.</div>
        {p.mp_phone ? <div>Mobile: {p.mp_phone}</div> : null}
        {p.mp_email ? <div>Email: {p.mp_email}</div> : null}
      </div>
    </div>
  );
}
