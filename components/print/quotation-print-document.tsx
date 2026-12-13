import { computeCashQuotationTotals, computeFinancingQuotationTotals } from "@/lib/quotations/insurance";

function peso(n: number | null | undefined) {
  const v = Number(n ?? 0);
  return v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(v: string | undefined) {
  let d: Date;
  if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    d = new Date(v + "T00:00:00");
  } else {
    // No stored date: use current Asia/Manila calendar date.
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const y = parts.find(p => p.type === 'year')?.value || '2026';
    const m = parts.find(p => p.type === 'month')?.value || '01';
    const day = parts.find(p => p.type === 'day')?.value || '01';
    d = new Date(`${y}-${m}-${day}T00:00:00`);
  }
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return safe.toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" });
}
function clean(v: unknown) {
  return String(v ?? "").replace(/\s+/g, " ").trim();
}

export type QuotationPrintPayload = {
  type: "cash" | "financing";
  quotation_date?: string;
  customer_name?: string;
  customer_title?: string;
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

function ToyotaEmblem() {
  return (
    <img
      src="/brand/toyota-logo.svg"
      alt="Toyota emblem"
      className="toyota-emblem"
    />
  );
}

export function QuotationPrintDocument({ p }: { p: QuotationPrintPayload }) {
  const type = p.type === "cash" ? "cash" : "financing";
  const date = fmtDate(p.quotation_date);
  const make = clean(p.make || "TOYOTA") || "TOYOTA";
  const variant = clean(String(p.variant || "").replace(/\bTOYOTA\b/ig, " "));
  const modelLine = clean(`${p.model_year || ""} ${make} ${variant}`);
  const introLine = clean(`${p.model_year ? p.model_year + " " : ""}${make} ${variant}`);
  const discount = Number(p.discount_amount || 0);
  const unitPrice = Number(p.unit_price || 0);
  const dpPercent = Number(p.dp_percent ?? 0);
  const dpAmount = Number(p.dp_amount || 0);
  const termMonths = Number(p.term_months || 0);
  const termYears = Number(p.term_years || (termMonths ? Math.round(termMonths / 12) : 0) || 0);
  const monthly = Number(p.monthly_amortization || 0);
  const ltoYears = Number(p.lto_years || 3);
  const ltoAmount = Number(p.lto_amount || 0);
  const ltoText = clean(p.lto_text) || "F R E E";

  const cash = computeCashQuotationTotals({ unitPrice, discountAmount: discount, ltoAmount, insuranceText: p.insurance_text });
  const cashInsuranceText = clean(p.insurance_text);
  const fin = computeFinancingQuotationTotals({ grossCashOut: Number(p.total_dp || 0), insuranceText: p.insurance_text });
  const finInsuranceText = clean(p.insurance_text);

  const customerName = clean(p.customer_name) || "Customer";
  const customerTitle = clean(p.customer_title);
  const greeting = type === "financing"
    ? "Dear Sir / Ma’am"
    : (customerTitle ? `Dear ${customerTitle} ${customerName}` : `Dear ${customerName}`);

  const isHev = /\bHEV\b|HYBRID/i.test(modelLine);
  const warrantyYears = Number(p.warranty_years || 5);
  const freeItems = type === "financing"
    ? [clean(p.freebie_1) || "Free PMS inclusive of Labor from 1,000kms up to 20,000kms", "Tint", "Genuine Floor Matts", "Seat Cover", "Factory Rustproofing", "Spare tire", "Set of Tools with Jack", "Toyota Leather Pouch", "Umbrella"]
    : [clean(p.freebie_1) || "Free PMS inclusive of Labor from 1,000kms up to 20,000kms", "Tint", "Genuine Floor Mats", "Factory Rustproofing", "Spare tire", "Set of Tools with Jack", "Toyota Leather Pouch", "Umbrella"];

  const mpName = clean(p.mp_name);
  const mpTitle = clean(p.mp_title) || "Marketing Professional";
  const mpPhone = clean(p.mp_phone);
  const mpEmail = clean(p.mp_email);

  return (
    <div className={`page ${type}`}>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; background: #fff; font-family: Arial, Helvetica, sans-serif; color: #080808; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .page { position: relative; width: 210mm; height: 297mm; margin: 0 auto; padding: 0; background: #fff; overflow: hidden; }
        .page-inner { position:absolute; left:0; top:0; width:8.5in; height:11in; transform-origin: top left; transform: scale(0.9724409449); }
        .brand { position: absolute; left: .89in; top: .29in; height: .43in; display: flex; align-items: center; gap: .10in; }
        .brand .toyota-emblem { width: .57in; height: .39in; display: block; object-fit: contain;}
        .brand-name { border-left: 2px solid #111; padding-left: .10in; font-weight: 700; font-size: 14px; line-height: 1.02; color:#111; }
        .rule { position: absolute; left: .89in; right: .87in; top: .735in; height: 3px; background: #111; }
        .company { position: absolute; left: .89in; top: .80in; color: #858585; font-size: 12px; line-height: 1.17; }
        .company strong { font-size: 14px; color:#6f6f6f; }
        .date { position: absolute; right: 1.02in; top: 1.66in; font-size: 12px; }
        .greeting { position: absolute; left: .89in; top: 1.98in; font-size: 12px; font-weight: 700; white-space: pre-line; }
        .intro { position: absolute; left: .89in; right: .45in; top: 2.57in; font-size: 12px; line-height: 1.18; text-indent: .28in; }
        .quote-table { position: absolute; left: .97in; right: .45in; top: 3.12in; width: calc(100% - 1.42in); border-collapse: collapse; table-layout: fixed; font-size: 12px; line-height: 1.08; font-weight: 700; }
        .quote-table td { border: 1.5px solid #080808; height: .267in; padding: 3px 7px; vertical-align: middle; }
        .quote-table td:first-child { width: 43.2%; }
        .quote-table .label { background: linear-gradient(transparent 0 12%, #ffff00 12% 88%, transparent 88%); }
        .quote-table .value { padding-left: 8px; font-weight: 700; }
        .quote-table .value.plain { text-align:left; }
        .quote-table .value.align-cell { padding-left: 8px; text-align:left; }
        .amt-block { display:inline-grid; grid-template-columns: 0.48in 1.12in; align-items:baseline; width:1.6in; }
        .amt-cur { display:block; text-align:left; white-space:nowrap; }
        .amt-val { display:block; text-align:right; white-space:nowrap; font-variant-numeric: tabular-nums; }
        .quote-table .center { text-align: center; letter-spacing: 0; }
        .free-title { position: absolute; left: .89in; top: 5.98in; font-size: 12px; font-weight: 700; }
        .free-list { position: absolute; left: 1.02in; right: .60in; top: 6.28in; display: grid; grid-template-columns: 1fr 1fr; column-gap: .42in; font-size: 12px; line-height: 1.34; }
        .free-list ul { margin: 0; padding-left: .40in; }
        .free-list li { padding-left: .02in; }
        .warranty { position: absolute; left: .89in; right: .45in; top: 7.45in; font-size: 12px; line-height: 1.25; white-space: pre-line; }
        .note { position: absolute; left: .89in; right: .45in; top: 7.86in; font-size: 12px; line-height: 1.25; }
        .thanks { position: absolute; left: .89in; right: .45in; top: 8.48in; font-size: 12px; }
        .closing { position: absolute; left: .89in; top: 8.98in; font-size: 12px; line-height: 1.42; }
        .closing .name { font-weight: 700; }
        .closing .role { font-style: italic; }
        .closing .dealer { font-weight: 700; }
        .cash .date { top: 1.64in; }
        .cash .greeting { top: 1.96in; }
        .cash .intro { top: 2.30in; }
        .cash .quote-table { top: 2.79in; }
        .cash .free-title { top: 4.83in; }
        .cash .free-list { top: 5.14in; }
        .cash .warranty { top: 6.55in; }
        .cash .note { top: 7.18in; }
        .cash .thanks { top: 7.76in; }
        .cash .closing { top: 8.25in; }
        @media screen { body { background:#e9e9e9 !important; padding: 12px; } .page { box-shadow: 0 1px 6px rgba(0,0,0,.2); margin: 0 auto; } }
        @media print { html, body { background: #fff !important; margin:0; padding:0; width:210mm; height:297mm; } .page { margin: 0; box-shadow: none; width:210mm; height:297mm; } }
      `}</style>

      <div className="page-inner">
      <div className="brand">
        <ToyotaEmblem />
        <div className="brand-name">Toyota<br />Silang, Cavite</div>
      </div>
      <div className="rule" />
      <div className="company">
        <strong>Toyota Silang, Cavite Inc.</strong><br />
        Km. 45 Emilio Aguinaldo Highway,<br />
        Brgy. Luksuhin, Silang, Cavite<br />
        Trunkline:<br />
        (046) 412 1688
      </div>
      <div className="date">{date}</div>
      <div className="greeting">{type === "financing" ? <>{customerName.toUpperCase()}<br /><br />{greeting}</> : greeting}</div>
      <div className="intro">We appreciate your interest in our vehicle line up. It would be a pleasure to present to you our vehicle quotation for <b>{introLine}</b> as follows:</div>

      <table className="quote-table">
        <tbody>
          <tr><td><span className="label">MODEL:</span></td><td className="value plain">{modelLine}</td></tr>
          <tr><td><span className="label">UNIT PRICE:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur">PHP</span><span className="amt-val">{peso(unitPrice)}</span></span></td></tr>
          {type === "financing" ? (
            <>
              <tr><td><span className="label">{dpPercent || 0}% DOWN PAYMENT:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{peso(dpAmount)}</span></span></td></tr>
              <tr><td><span className="label">{ltoYears} YRS LTO REGISTRATION:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{ltoText}</span></span></td></tr>
              <tr><td><span className="label">1YR COMPREHENSIVE INSURANCE w/ TPL:</span></td><td className="value align-cell">{fin.insurance.kind === "amount"
                ? <span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{`(PHP ${peso(fin.insuranceAmount)})`}</span></span>
                : <span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{finInsuranceText}</span></span>}</td></tr>
              <tr><td><span className="label">BANK FEES:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{ltoText}</span></span></td></tr>
              <tr><td><span className="label">DISCOUNT:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{discount ? `(${peso(discount)})` : "(0.00)"}</span></span></td></tr>
              <tr><td><span className="label">TOTAL DOWN PAYMENT:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur">PHP</span><span className="amt-val">{peso(fin.netCashOut)}</span></span></td></tr>
              <tr><td><span className="label">{termYears || ""}YRS AMORTIZATION</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur">PHP</span><span className="amt-val">{peso(monthly)}</span></span></td></tr>
              <tr><td><span className="label">COLOR OPTIONS:</span></td><td className="value plain">{clean(p.color_options)}</td></tr>
            </>
          ) : (
            <>
              <tr><td><span className="label">{ltoYears} YRS LTO REG:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{ltoAmount > 0 ? peso(ltoAmount) : ""}</span></span></td></tr>
              <tr><td><span className="label">COMPREHENSIVE INSURANCE:</span></td><td className="value align-cell">{cash.insurance.kind === "amount"
                ? <span className="amt-block"><span className="amt-cur">PHP</span><span className="amt-val">{peso(cash.insuranceAmount)}</span></span>
                : <span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{cashInsuranceText}</span></span>}</td></tr>
              <tr><td><span className="label">DISCOUNT:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur"></span><span className="amt-val">{discount ? `(${peso(discount)})` : "(0.00)"}</span></span></td></tr>
              <tr><td><span className="label">TOTAL:</span></td><td className="value align-cell"><span className="amt-block"><span className="amt-cur">PHP</span><span className="amt-val">{peso(cash.netCashOut)}</span></span></td></tr>
              <tr><td><span className="label">COLOR OPTIONS:</span></td><td className="value plain">{clean(p.color_options)}</td></tr>
            </>
          )}
        </tbody>
      </table>

      <div className="free-title">FREE ITEMS:</div>
      <div className="free-list">
        <ul>{freeItems.slice(0, Math.ceil(freeItems.length / 2)).map((item, i) => <li key={`l-${i}`}>{item}</li>)}</ul>
        <ul>{freeItems.slice(Math.ceil(freeItems.length / 2)).map((item, i) => <li key={`r-${i}`}>{item}</li>)}</ul>
      </div>

      <div className="warranty">
        <b>WARRANTY:</b>{type === "cash" && isHev ? `\n- Vehicle: ${warrantyYears} years or 140,000 kilometers, whichever comes first.\n- HEV Battery: 8 years or 200,000 kilometers whichever comes first.` : ` ${warrantyYears} years or 140,000 kilometers, whichever comes first.`}
      </div>
      <div className="note"><b>NOTE:</b> <i>Stated prices are subject to change without prior notice. Delivery is subject to availability of unit upon confirmation of sale.</i></div>
      <div className="thanks">Thank you and we look forward to welcoming you as a valued client.</div>
      <div className="closing">
        Best regards,<br /><br />
        <span className="name">{mpName}</span><br />
        <span className="role">{mpTitle}</span><br />
        <span className="dealer">Toyota Silang, Cavite Inc.</span>
        {mpPhone ? <><br />Mobile: {mpPhone}</> : null}
        {mpEmail ? <><br />Email: {mpEmail}</> : null}
      </div>
      </div>
    </div>
  );
}
