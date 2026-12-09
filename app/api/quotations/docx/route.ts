/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { renderDocxTemplate } from "@/lib/quotations/docx-template";
import { computeCashQuotationTotals, computeFinancingQuotationTotals, parseInsuranceInput } from "@/lib/quotations/insurance";
import fs from "node:fs";
import path from "node:path";

function peso(n: number | null | undefined) {
  const v = Number(n ?? 0);
  return v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export async function POST(req: Request) {
  try {
    await requireUser();
    const body = await req.json();
    const type = body.type === "financing" ? "financing" : "cash";
    const templatePath = path.join(process.cwd(), "lib/quotations/templates", type === "financing" ? "financing-template.docx" : "cash-template.docx");
    const template = fs.readFileSync(templatePath);

    const date = body.quotation_date ? new Date(body.quotation_date).toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" }) : new Date().toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" });
    const modelYear = body.model_year || new Date().getFullYear().toString();
    const make = String(body.make || "TOYOTA").replace(/\s+/g, " ").trim();
    const variantRaw = String(body.variant || body.vehicle_name || "").replace(/\s+/g, " ").trim();
    const variant = variantRaw.replace(new RegExp(`^${make}\\s+`, "i"), "").replace(/\bTOYOTA\b/ig, " ").replace(/\s+/g, " ").trim();
    const cashTotals = computeCashQuotationTotals({
      unitPrice: Number(body.unit_price ?? 0),
      discountAmount: Number(body.discount_amount ?? 0),
      ltoAmount: Number(body.lto_amount ?? 0),
      insuranceText: body.insurance_text,
    });
    const finTotals = computeFinancingQuotationTotals({
      grossCashOut: Number(body.total_dp ?? 0),
      insuranceText: body.insurance_text,
    });
    const insuranceParsed = parseInsuranceInput(body.insurance_text);
    const insuranceDisplay = insuranceParsed.kind === "amount"
      ? (type === "cash"
        ? `PHP ${peso(Number(insuranceParsed.amount || 0))}`
        : `- PHP ${peso(Number(insuranceParsed.amount || 0))}`)
      : String(body.insurance_text || (type === "cash" ? "c/o MAA" : (body.lto_text || "F R E E")));
    const cashTotal = type === "cash" ? cashTotals.netCashOut : Number(body.total_price ?? 0);
    const financingTotalDp = finTotals.netCashOut;
    const values: Record<string, string> = {
      DATE: date,
      CUSTOMER_NAME: String(body.customer_name || "").trim(),
      MODEL_YEAR: modelYear,
      MAKE: make,
      VARIANT: variant,
      UNIT_PRICE: peso(body.unit_price),
      LTO_YEARS: String(body.lto_years || 3),
      LTO_AMOUNT: peso(body.lto_amount),
      INSURANCE_TEXT: insuranceDisplay,
      DISCOUNT_TEXT: body.discount_amount ? `(${peso(body.discount_amount)})` : "(0.00)",
      TOTAL_PRICE: peso(cashTotal),
      TOTAL_CASH_OUT: peso(cashTotal),
      COLOR_OPTIONS: body.color_options || "Subject to availability",
      WARRANTY_YEARS: String(body.warranty_years || 5),
      MP_NAME: body.mp_name || "",
      MP_TITLE: body.mp_title || "Marketing Professional",
      MP_PHONE: body.mp_phone || "",
      MP_EMAIL: body.mp_email || "",
      // financing
      DP_PERCENT: String(body.dp_percent ?? ""),
      DP_AMOUNT: peso(body.dp_amount),
      LTO_TEXT: body.lto_text || "F R E E",
      INSURANCE_DISPLAY: insuranceDisplay,
      TOTAL_DP: peso(type === "financing" ? financingTotalDp : body.total_dp),
      TERM_YEARS: String(body.term_years || Math.round(Number(body.term_months || 60)/12)),
      TERM_MONTHS: String(body.term_months || ""),
      MONTHLY_AMORT: peso(body.monthly_amortization),
      FREEBIE_1: body.freebie_1 || "Free PMS inclusive of Labor from 1,000kms up to 20,000kms",
      FREEBIE_2: body.freebie_2 || "Tint",
      FREEBIE_3A: "Genuine", FREEBIE_3B: "Floor", FREEBIE_3C: "Matts", FREEBIE_3D: "Seat Cover",
      FREEBIE_4A: "Factory", FREEBIE_4B: "Rustproofing",
      FREEBIE_5A: "Spare", FREEBIE_5B: "tire",
      FREEBIE_6A: "Set", FREEBIE_6B: "of", FREEBIE_6C: "Tools", FREEBIE_6D: "with", FREEBIE_6E: "Jack",
      FREEBIE_7A: "Toyota Leather", FREEBIE_7B: "Pouch",
      FREEBIE_8: "Umbrella",
    };

    const out = await renderDocxTemplate(template, values);
    const bytes = new Uint8Array(out);
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${type}-quotation-${(body.customer_name || 'customer').replace(/[^a-z0-9]+/gi,'-').toLowerCase()}.docx"`,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to generate quotation" }, { status: 500 });
  }
}
