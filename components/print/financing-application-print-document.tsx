/* eslint-disable @typescript-eslint/no-explicit-any */

function clean(v: unknown) {
  return String(v ?? "").trim();
}
function displayValue(v: unknown) {
  if (v === null || v === undefined) return "n/a";
  const s = String(v).trim();
  return s ? s : "n/a";
}
function moneyValue(n: unknown) {
  if (n === null || n === undefined || (typeof n === "string" && n.trim() === "")) return "n/a";
  const v = Number(n);
  if (!Number.isFinite(v)) return "n/a";
  return `₱${v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function fmtDateValue(v: unknown) {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return "n/a";
  const s = clean(v);
  if (!s) return "n/a";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00+08:00` : s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Manila" });
}
function fmtShortDateValue(v: unknown) {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return "n/a";
  const s = clean(v);
  if (!s) return "n/a";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00+08:00` : s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone: "Asia/Manila" });
}
function dpDisplayValue(type: unknown, value: unknown) {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) return "n/a";
  const t = clean(type);
  const v = Number(value);
  if (!Number.isFinite(v)) return "n/a";
  if (t === "percentage") return `${v.toLocaleString("en-PH", { maximumFractionDigits: 2 })}%`;
  if (t === "amount") return moneyValue(v);
  return displayValue(value);
}
function termMonthlyValue(term: unknown, monthly: unknown) {
  const termText = displayValue(term);
  const monthlyText = moneyValue(monthly);
  if (termText === "n/a" && monthlyText === "n/a") return "n/a";
  return `${termText} / ${monthlyText}`;
}
function has(v: unknown) { return clean(v) !== ""; }

function Box({ checked }: { checked: boolean }) {
  return <span className="boxmark" aria-hidden="true">{checked ? "✓" : ""}</span>;
}

function BorrowerCol({ b }: { b: any }) {
  const v = (k: string) => displayValue(b?.[k]);
  return (
    <div className="borrower-col">
      <div className="name-head">
        <div className="cell gray center">LAST NAME</div><div className="cell gray center">FIRST NAME</div><div className="cell gray center">MIDDLENAME</div>
      </div>
      <div className="name-entry">
        <div className="cell value center-val">{v("last_name")}</div>
        <div className="cell value center-val">{v("first_name")}</div>
        <div className="cell value center-val">{v("middle_name")}</div>
      </div>
      {[
        ["CONTACT NUMBER", "contact_number"],
        ["BIRTH DATE", "birth_date", true],
        ["BIRTH PLACE", "birth_place"],
        ["CITIZENSHIP", "citizenship"],
        ["CIVIL STATUS", "civil_status"],
        ["EMAIL ADDRESS", "email_address"],
        ["MOTHER'S MAIDEN NAME", "mothers_maiden_name"],
      ].map(([label, key, isDate]) => (
        <div className="field-row" key={String(key)}>
          <div className="cell gray label">{label}</div>
          <div className="cell value">{isDate ? fmtShortDateValue(b?.[String(key)]) : v(String(key))}</div>
        </div>
      ))}
    </div>
  );
}

export function FinancingApplicationPrintDocument({ app, lead, borrowers }: { app: any; lead: any; borrowers: any[] }) {
  const principal = borrowers.find((b) => b.borrower_role === "principal") ?? null;
  const co = borrowers.find((b) => b.borrower_role === "co_borrower") ?? null;
  const appDate = fmtDateValue(app.application_date || app.date_submitted);
  const termMonthly = termMonthlyValue(app.term_months, app.monthly_amortization);
  const dp = dpDisplayValue(app.downpayment_type, app.downpayment_value);
  const existingLoans: string[] = Array.isArray(app.existing_loans) ? app.existing_loans : [];

  const warnings: string[] = [];
  if (!has(app.bank)) warnings.push("Bank/financing channel missing");
  if (!has(app.term_months)) warnings.push("Term missing");
  if (app.monthly_amortization == null) warnings.push("Monthly amortization not calculated/stored");
  if (!has(principal?.last_name) && !has(principal?.first_name)) warnings.push("Principal borrower name incomplete");
  if (!has(principal?.contact_number)) warnings.push("Principal contact number missing");

  function renderHousing(b: any) {
    const hs = clean(b?.housing_status).toLowerCase();
    return (
      <div className="housing-col">
        <div className="checkline">
          <div className="cell gray"><Box checked={hs === "owned"} /></div><div className="cell gray">OWNED</div>
          <div className="cell gray"><Box checked={hs === "rented"} /></div><div className="cell gray">RENTED</div>
          <div className="cell gray"><Box checked={hs === "mortgage"} /></div><div className="cell gray">MORTGAGE</div>
        </div>
        <div className="housing-labels">
          <div className="cell gray center">TEL. NO.</div><div className="cell gray center">NO. OF DEPENDENTS</div><div className="cell gray center">YEARS STAYED</div>
        </div>
        <div className="housing-values"><div className="cell value center-val">{displayValue(b?.telephone_number)}</div><div className="cell value center-val">{displayValue(b?.number_of_dependents)}</div><div className="cell value center-val">{displayValue(b?.years_stayed)}</div></div>
      </div>
    );
  }

  function renderEmp(b: any) {
    return (
      <div className="employment-col">
        <div className="employment-row"><div className="cell gray label">BUSINESS TEL. NO.</div><div className="cell value">{displayValue(b?.business_telephone_number)}</div></div>
        <div className="employment-row"><div className="cell gray label">YEAR(S) W/ THE<br />COMPANY</div><div className="cell value">{displayValue(b?.years_with_company)}</div></div>
        <div className="employment-row"><div className="cell gray label">POSITION</div><div className="cell value">{displayValue(b?.position_title)}</div></div>
        <div className="employment-row"><div className="cell gray label">TIN NO.</div><div className="cell value">{displayValue(b?.tin_number)}</div></div>
        <div className="employment-row"><div className="cell gray label">SSS/GSIS NO.</div><div className="cell value">{displayValue(b?.sss_gsis_number)}</div></div>
        <div className="employment-row"><div className="cell gray label">MONTHLY<br />SALARY/INCOME</div><div className="cell value">{moneyValue(b?.monthly_salary_income)}</div></div>
        <div className="employment-row"><div className="cell gray label">MAIN BANK &amp; BRANCH</div><div className="cell value">{displayValue(b?.main_bank_and_branch)}</div></div>
        <div className="employment-row"><div className="cell gray label">YEAR OPENED</div><div className="cell value">{displayValue(b?.bank_year_opened)}</div></div>
        <div className="employment-row"><div className="cell gray label">ACCOUNT NO.</div><div className="cell value">{displayValue(b?.bank_account_number)}</div></div>
        <div className="employment-row"><div className="cell gray label">OTHER SOURCE OF<br />INCOME</div><div className="cell value">{displayValue(b?.other_source_of_income)}</div></div>
      </div>
    );
  }

  const bt = clean(app.buyer_type);
  const pob = clean(app.purpose_of_buying);

  return (
    <div className="print-shell">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; background: #fff; color: #050505; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .print-shell { background: #fff; min-height: 100vh; }
        .toolbar { padding: 10px 14px; border-bottom: 1px solid #ddd; display:flex; gap:10px; align-items:center; font-size:12px; background:#f7f7f7; }
        .warn { color:#92400e; }
        :root {
          --b-outer: 3px solid #000;
          --b-section: 2px solid #000;
          --b-inner: 1px solid #000;
          --page-w: 210mm;
          --page-h: 297mm;
          --page-margin: 0.25in;
        }
        .sheet { width: var(--page-w); min-height: var(--page-h); margin: 12px auto; background: #fff; overflow: visible; padding: var(--page-margin); }
        .form-frame { width: 100%; min-height: calc(var(--page-h) - (var(--page-margin) * 2)); border: var(--b-outer); background:#fff; overflow:visible; display:flex; flex-direction:column; font-size: 7.2pt; line-height: 1.08; }
        .cell { min-width: 0; }
        .gray { background: #c9c9c9; }
        .center { display: flex; align-items: center; justify-content: center; text-align: center; }
        .label { font-size: 7pt; text-align: center; padding: 1px 3px; }
        .value { padding: 1px 4px; font-size: 8pt; font-weight: 700; background:#fff; text-align:center; display:flex; align-items:center; justify-content:center; overflow:hidden; word-break:break-word; }
        .center-val { display:flex; align-items:center; justify-content:center; text-align:center; }
        .blackbar { background: #000; color: #fff; font-weight: 700; text-align: center; display: flex; align-items: center; justify-content: center; letter-spacing: .15px; font-size: 8.5pt; min-height: 18px; border-bottom: var(--b-section); padding: 1px 4px; }
        .top-grid { display: grid; grid-template-columns: 41.2% 58.8%; grid-template-rows: minmax(0.88in, auto) auto; flex: 0 0 auto; border-bottom: var(--b-section); align-items:stretch; }
        .brand { grid-column:1; grid-row:1; border-right: var(--b-section); border-bottom: var(--b-section); display: flex; align-items: center; padding: 4px 8px; gap: 8px; min-width:0; min-height:0.88in; }
        .brand-mark { width: 78px; height: 52px; flex: 0 0 78px; display:block; object-fit: contain; }
        .brand-divider { width: 2px; align-self: stretch; background: #111; flex:0 0 2px; }
        .brand-name { font-size: 15pt; line-height: .98; font-weight: 700; letter-spacing: -.6px; text-align:left; }
        .top-right { grid-column:2; grid-row:1 / span 2; display: grid; grid-template-rows: auto auto minmax(40px, 1fr); min-width:0; border-left: 0; }
        .top-field { display: grid; grid-template-rows: 12px auto; border-bottom: var(--b-inner); min-width:0; }
        .top-field:last-child { border-bottom: 0; grid-template-rows: 12px 1fr; min-height:0; }
        .top-field .top-label { background: #c9c9c9; font-weight: 700; font-size: 6.8pt; padding: 0 4px; border-bottom: var(--b-inner); text-align:center; display:flex; align-items:center; justify-content:center; min-height:12px; }
        .top-value { padding: 2px 4px; font-size: 7pt; font-weight: 700; display:flex; align-items:center; justify-content:center; text-align:center; overflow:visible; word-break:break-word; white-space:normal; min-height:10px; line-height:1.15; }
        .top-field.remarks .top-value { min-height: 34px; height:100%; align-items:center; }
        .meta-left { grid-column:1; grid-row:2; display: grid; grid-template-rows: repeat(3, minmax(14px, auto)); border-right: var(--b-section); min-width:0; }
        .meta-row { display: grid; grid-template-columns: 40% 60%; border-bottom: var(--b-inner); min-height:14px; }
        .meta-row:last-child { border-bottom: 0; }
        .meta-row .label { justify-content: flex-start; text-align: left; padding-left: 4px; display:flex; align-items:center; border-right: var(--b-inner); font-size:6.8pt; font-weight:700; }
        .meta-row .value { padding: 1px 4px; font-size: 7.6pt; display:flex; align-items:center; justify-content:flex-start; text-align:left; font-weight:700; overflow:visible; white-space:normal; word-break:break-word; }
        .application-title { height: 20px; flex: 0 0 20px; font-size:8.8pt; }
        .vehicle-info { height: 46px; flex: 0 0 46px; display: grid; grid-template-rows: 23px 23px; border-bottom: var(--b-section); }
        .vehicle-row { display: grid; grid-template-columns: 16.5% 41.5% 16.5% 25.5%; border-bottom: var(--b-inner); }
        .vehicle-row:last-child { border-bottom:0; }
        .vehicle-row-bottom { grid-template-columns: 16.5% 25% 16.5% 12% 17% 13%; }
        .vehicle-row .cell { display:flex; align-items:center; justify-content:center; text-align:center; border-right: var(--b-inner); overflow:hidden; }
        .vehicle-row .cell:last-child { border-right:0; }
        .borrower-heading { height: 19px; flex: 0 0 19px; display:grid; grid-template-columns: 50% 50%; border-bottom: var(--b-section); }
        .borrower-heading .blackbar { border-bottom:0; min-height:19px; font-size:8.2pt; }
        .borrower-heading > div:first-child { border-right: var(--b-section); }
        .borrower { display:grid; grid-template-columns: 50% 50%; border-bottom: var(--b-section); }
        .borrower-col { display:flex; flex-direction:column; min-width:0; }
        .borrower-col:first-child { border-right: var(--b-section); }
        .name-head { height: 21px; display:grid; grid-template-columns: repeat(3,1fr); flex:0 0 21px; border-bottom: var(--b-inner); }
        .name-head .cell { font-size:6.6pt; border-right: var(--b-inner); }
        .name-head .cell:last-child { border-right:0; }
        .name-entry { height: 21px; display:grid; grid-template-columns: repeat(3,1fr); flex:0 0 21px; border-bottom: var(--b-inner); }
        .name-entry .cell { background:#fff; border-right: var(--b-inner); }
        .name-entry .cell:last-child { border-right:0; }
        .field-row { display:grid; grid-template-columns: 33.4% 66.6%; height: 22px; flex:0 0 22px; border-bottom: var(--b-inner); }
        .field-row:last-child { border-bottom:0; }
        .field-row .cell { display:flex; align-items:center; overflow:hidden; }
        .field-row .label { width:100%; height:100%; display:flex; align-items:center; justify-content:center; border-right: var(--b-inner); padding:1px 3px; font-size:6.8pt; }
        .field-row .value { flex:1; height:100%; background:#fff; display:flex; align-items:center; justify-content:center; text-align:center; padding:1px 4px; }
        .relation { height: 22px; flex:0 0 22px; display:grid; grid-template-columns:33% 50% 17%; border-bottom: var(--b-section); }
        .relation .cell { display:flex; align-items:center; justify-content:center; font-weight:700; font-size:6.8pt; border-right: var(--b-inner); overflow:hidden; }
        .relation .cell:last-child { border-right:0; }
        .relation .blank { background:#fff; justify-content:center; text-align:center; padding:1px 4px; font-size:7.2pt; }
        .address-head { height: 20px; flex:0 0 20px; display:grid; grid-template-columns:50% 50%; border-bottom: var(--b-section); }
        .address-head .blackbar { border-bottom:0; min-height:20px; font-size:7.2pt; }
        .address-head > div:first-child { border-right: var(--b-section); }
        .address-block { height: 22px; flex:0 0 22px; display:grid; grid-template-columns:50% 50%; border-bottom: var(--b-inner); }
        .address-block > div:first-child { border-right: var(--b-section); }
        .address-block .cell { background:#fff; padding:2px 4px; font-size:7pt; font-weight:700; display:flex; align-items:center; justify-content:center; text-align:center; overflow:hidden; word-break:break-word; }
        .housing { height: 66px; flex:0 0 66px; display:grid; grid-template-columns:50% 50%; border-bottom: var(--b-section); }
        .housing-col { display:grid; grid-template-rows: 20px 20px 26px; }
        .housing-col:first-child { border-right: var(--b-section); }
        .checkline { display:grid; grid-template-columns: 12% 18% 12% 18% 12% 28%; border-bottom: var(--b-inner); }
        .checkline .cell { display:flex; align-items:center; justify-content:center; gap:4px; font-size:6.4pt; font-weight:700; border-right: var(--b-inner); }
        .checkline .cell:last-child { border-right:0; }
        .boxmark { width:10px; height:10px; border:1px solid #444; background:#fff; display:inline-flex; align-items:center; justify-content:center; font-size:8px; line-height:1; font-weight:700; flex:0 0 10px; }
        .housing-labels { display:grid; grid-template-columns:repeat(3,1fr); border-bottom: var(--b-inner); }
        .housing-labels .cell { font-size:6.2pt; border-right: var(--b-inner); }
        .housing-labels .cell:last-child { border-right:0; }
        .housing-values { display:grid; grid-template-columns:repeat(3,1fr); }
        .housing-values .cell { background:#fff; border-right: var(--b-inner); }
        .housing-values .cell:last-child { border-right:0; }
        .employer-head { height: 20px; flex:0 0 20px; display:grid; grid-template-columns:50% 50%; border-bottom: var(--b-section); }
        .employer-head .blackbar { border-bottom:0; min-height:20px; font-size:7.2pt; }
        .employer-head > div:first-child { border-right: var(--b-section); }
        .employer-address-head { height: 20px; flex:0 0 20px; display:grid; grid-template-columns:50% 50%; border-bottom: var(--b-inner); }
        .employer-address-head > div:first-child { border-right: var(--b-section); }
        .employer-address-head .blackbar { background:#c9c9c9; color:#000; font-size:6.6pt; border-bottom:0; min-height:20px; }
        .employer-address { height: 24px; flex:0 0 24px; display:grid; grid-template-columns:50% 50%; border-bottom: var(--b-section); }
        .employer-address > div:first-child { border-right: var(--b-section); }
        .employer-address .cell { background:#fff; padding:2px 4px; font-size:7pt; font-weight:700; display:flex; align-items:center; justify-content:center; text-align:center; overflow:hidden; word-break:break-word; }
        .employment { display:grid; grid-template-columns:50% 50%; flex:1 1 auto; min-height:0; border-bottom: var(--b-section); }
        .employment-col { display:grid; grid-template-rows:repeat(10, minmax(0,1fr)); min-height:0; }
        .employment-col:first-child { border-right: var(--b-section); }
        .employment-row { display:grid; grid-template-columns:33.4% 66.6%; min-height:0; border-bottom: var(--b-inner); }
        .employment-row:last-child { border-bottom:0; }
        .employment-row .label { display:flex; align-items:center; justify-content:center; border-right: var(--b-inner); padding:1px 3px; font-size:6.6pt; line-height:1.05; }
        .employment-row .value { background:#fff; display:flex; align-items:center; justify-content:center; text-align:center; padding:1px 4px; overflow:hidden; word-break:break-word; font-size:7.2pt; }
        .additional-title { height:20px; flex:0 0 20px; font-size:8.2pt; }
        .additional-space { height:8px; flex:0 0 8px; border-bottom: var(--b-section); background:#fff; }
        .additional-grid { height:66px; flex:0 0 66px; display:grid; grid-template-rows:repeat(3,1fr); border-bottom: var(--b-section); }
        .additional-row { display:grid; grid-template-columns:16.5% 8.5% 16.5% 8.5% 17% 8.5% 24.5%; border-bottom: var(--b-inner); }
        .additional-row:last-child { border-bottom:0; }
        .additional-row .cell { display:flex; align-items:center; justify-content:center; text-align:center; font-size:6.4pt; font-weight:700; border-right: var(--b-inner); overflow:hidden; padding:1px 2px; }
        .additional-row .cell:last-child { border-right:0; }
        .additional-row .cell.check { background:#fff; }
        .legal { min-height:32px; flex:0 0 auto; border-bottom: var(--b-inner); font-size:6.2pt; line-height:1.15; padding:2px 4px; text-align:center; display:flex; align-items:center; justify-content:center; }
        .source { height:14px; flex:0 0 14px; text-align:center; padding:1px 6px 0; font-size:6pt; display:flex; align-items:center; justify-content:center; }
        @media print {
          html, body { width:210mm; min-height:297mm; background:#fff; margin:0; padding:0; }
          .sheet { margin:0; box-shadow:none; width:210mm; min-height:297mm; height:auto; overflow:visible; }
          .form-frame { min-height: calc(297mm - (var(--page-margin) * 2)); height:auto; overflow:visible; }
          .toolbar { display:none !important; }
        }
        @media screen { body { background:#e9e9e9; } .sheet { box-shadow:0 1px 6px rgba(0,0,0,.2); } }
      `}</style>
      {warnings.length > 0 ? <div className="toolbar"><span className="warn">Preview warning: {warnings.join(" · ")}.</span><span>Use browser Print / Save as PDF.</span></div> : <div className="toolbar"><span>Preview ready.</span><span>Use browser Print / Save as PDF.</span></div>}

      <main className="sheet" aria-label="Toyota Silang credit application form">
        <div className="form-frame">
        <section className="top-grid">
          <div className="brand">
            <img src="/brand/toyota-logo.svg" alt="Toyota" className="brand-mark" />
            <div className="brand-divider"></div>
            <div className="brand-name">Toyota<br />Silang, Cavite</div>
          </div>
          <div className="top-right">
            <div className="top-field"><div className="top-label">BEST TIME TO CALL</div><div className="top-value">{displayValue(app.best_time_to_call)}</div></div>
            <div className="top-field"><div className="top-label">ATTACHMENTS</div><div className="top-value">{displayValue(app.attachments_note)}</div></div>
            <div className="top-field remarks"><div className="top-label">REMARKS / DOMAIN EMAIL</div><div className="top-value">{displayValue(app.domain_email || app.remarks)}</div></div>
          </div>
          <div className="meta-left">
            <div className="meta-row"><div className="label gray">DATE</div><div className="value">{appDate}</div></div>
            <div className="meta-row"><div className="label gray">GRM</div><div className="value">{displayValue(app.grm)}</div></div>
            <div className="meta-row"><div className="label gray">MP</div><div className="value">{displayValue(app.mp_name)}</div></div>
          </div>
        </section>

        <div className="blackbar application-title">CREDIT APPLICATION FOR INDIVIDUAL &amp; SINGLE PROPRIETORSHIP</div>

        <section className="vehicle-info">
          <div className="vehicle-row">
            <div className="cell gray label">MODEL/VARIANT</div>
            <div className="cell value">{displayValue(app.preferred_model || lead?.preferred_model)}</div>
            <div className="cell gray label">TERM/MONTHLY</div>
            <div className="cell value">{termMonthly}</div>
          </div>
          <div className="vehicle-row vehicle-row-bottom">
            <div className="cell gray label">UNIT PRICE</div>
            <div className="cell value">{moneyValue(app.unit_price)}</div>
            <div className="cell gray label">DOWNPAYMENT</div>
            <div className="cell value">{dp}</div>
            <div className="cell gray label">AMOUNT FINANCED</div>
            <div className="cell value">{moneyValue(app.amount_financed)}</div>
          </div>
        </section>

        <section className="borrower-heading">
          <div className="blackbar">PRINCIPAL BORROWER</div>
          <div className="blackbar">CO-BORROWER</div>
        </section>
        <section className="borrower">
          <BorrowerCol b={principal} />
          <BorrowerCol b={co} />
        </section>

        <section className="relation">
          <div className="cell gray">RELATIONSHIP TO PRINCIPAL BORROWER</div>
          <div className="cell blank">{displayValue(co?.relationship_to_principal)}</div>
          <div className="cell gray"></div>
        </section>

        <section className="address-head">
          <div className="blackbar">PRINCIPAL BORROWER&apos;S COMPLETE HOME ADDRESS</div>
          <div className="blackbar">CO-BORROWER&apos;S COMPLETE HOME ADDRESS</div>
        </section>
        <section className="address-block">
          <div className="cell value">{displayValue(principal?.complete_home_address)}</div>
          <div className="cell value">{displayValue(co?.complete_home_address)}</div>
        </section>
        <section className="housing">
          {renderHousing(principal)}
          {renderHousing(co)}
        </section>

        <section className="employer-head">
          <div className="blackbar">PRINCIPAL BORROWER&apos;S EMPLOYER/BUSINESS NAME</div>
          <div className="blackbar">CO-BORROWER&apos;S EMPLOYER/BUSINESS NAME</div>
        </section>
        <section className="address-block">
          <div className="cell">{displayValue(principal?.employer_business_name)}</div>
          <div className="cell">{displayValue(co?.employer_business_name)}</div>
        </section>
        <section className="employer-address-head">
          <div className="blackbar">EMPLOYER/BUSINESS COMPLETE ADDRESS</div>
          <div className="blackbar">EMPLOYER/BUSINESS COMPLETE ADDRESS</div>
        </section>
        <section className="employer-address">
          <div className="cell">{displayValue(principal?.employer_business_address)}</div>
          <div className="cell">{displayValue(co?.employer_business_address)}</div>
        </section>

        <section className="employment">
          {renderEmp(principal)}
          {renderEmp(co)}
        </section>

        <div className="blackbar additional-title">ADDITIONAL INFORMATION</div>
        <div className="additional-space"></div>
        <section className="additional-grid">
          <div className="additional-row">
            <div className="cell gray">BUYER TYPE</div><div className="cell check"><Box checked={bt === "First-time"} /></div>
            <div className="cell gray">FIRST-TIME</div><div className="cell check"><Box checked={bt === "Additional"} /></div>
            <div className="cell gray">ADDITIONAL</div><div className="cell check"><Box checked={bt === "Replacement"} /></div>
            <div className="cell gray">REPLACEMENT</div>
          </div>
          <div className="additional-row">
            <div className="cell gray">PURPOSE OF BUYING</div><div className="cell check"><Box checked={pob === "Business / Work"} /></div>
            <div className="cell gray">BUSINESS/WORK</div><div className="cell check"></div>
            <div className="cell gray">-</div><div className="cell check"><Box checked={pob === "Family / Personal"} /></div>
            <div className="cell gray">FAMILY/PERSONAL</div>
          </div>
          <div className="additional-row">
            <div className="cell gray">EXISTING LOANS</div><div className="cell check"><Box checked={existingLoans.includes("Car Loan")} /></div>
            <div className="cell gray">CAR LOAN</div><div className="cell check"><Box checked={existingLoans.includes("Housing Loan")} /></div>
            <div className="cell gray">HOUSING LOAN</div><div className="cell check"><Box checked={existingLoans.includes("Personal / Credit Card")} /></div>
            <div className="cell gray">PERSONAL/CREDITCARD</div>
          </div>
        </section>
        <footer className="legal">
          I/We understand that any misrepresentation may adversely affect approval of this application and status of my loan if already granted. I/We certify that all the information entered into this loan application are true, correct and complete. I/We authorize you to verify and investigate said information from whatever sources you may consider appropriate. I/We authorize the sources that you approach to provide information relative to this application. I agree that this application and the information derived will remain your property whether the loan is granted or not.
        </footer>
        <div className="source">Source of Sale: {displayValue(app.lead_source || app.source_of_sale || lead?.lead_source)}</div>
        </div>
      </main>
    </div>
  );
}
