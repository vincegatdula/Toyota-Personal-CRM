/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { requireCrmAdminContext } from "@/lib/auth";
import { parseCostingWorkbook } from "@/lib/costing/workbook";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  try {
    const { user } = await requireCrmAdminContext();
    const form = await req.formData();
    const file = form.get("workbook");
    const name = String(form.get("name") || "Costing reference import").trim();
    const effectiveDate = String(form.get("effective_date") || "").trim() || null;
    const publish = String(form.get("publish") || "") === "true";
    const confirmIncomplete = String(form.get("confirm_incomplete") || "") === "true";
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Select an .xlsx workbook." }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const parsed = await parseCostingWorkbook(buf);

    const structuralErrors = parsed.issues.filter((i) => i.level === "error");
    if (structuralErrors.length) {
      return NextResponse.json({
        error: structuralErrors[0].message,
        issues: parsed.issues,
        summary: parsed.summary,
        requiresConfirmation: false,
      }, { status: 400 });
    }

    const incompleteUnits = parsed.units.filter((u) => !u.isAvailableForCosting);
    const unavailableBanks = parsed.bankRates.filter((b) => !b.isAvailable);
    const hasExclusions = incompleteUnits.length > 0 || unavailableBanks.length > 0;
    if (publish && hasExclusions && !confirmIncomplete) {
      return NextResponse.json({
        error: `Cannot publish yet: ${incompleteUnits.length} vehicle(s) are incomplete/unavailable and ${unavailableBanks.length} bank-term rate(s) are unavailable. Review them, then confirm publishing with excluded records disabled.`,
        issues: parsed.issues,
        summary: parsed.summary,
        requiresConfirmation: true,
        incompleteUnits: incompleteUnits.map((u) => ({ rowNumber: u.rowNumber, variant: u.variant, lotCode: u.lotCode, missingFields: u.missingFields })),
        unavailableBanks: unavailableBanks.map((b) => ({ rowNumber: b.rowNumber, bankName: b.bankName, termMonths: b.termMonths, missingFields: b.missingFields })),
      }, { status: 409 });
    }

    const admin = createAdminClient() as any;
    const { data: version, error: vErr } = await admin.from("costing_reference_versions").insert({
      name,
      status: publish ? "published" : "draft",
      source_file_name: file.name,
      effective_date: effectiveDate,
      created_by: user.id,
      published_at: publish ? new Date().toISOString() : null,
      notes: `Imported from ${file.name}${hasExclusions ? ` | excluded incomplete vehicles: ${incompleteUnits.length}, unavailable bank terms: ${unavailableBanks.length}` : ""}`,
    }).select("id,status").single();
    if (vErr || !version) throw new Error(vErr?.message || "Could not create version.");
    const versionId = (version as any).id;

    if (publish) {
      // archive existing published versions (keep history)
      await admin.from("costing_reference_versions").update({ status: "archived" }).eq("status", "published").neq("id", versionId);
    }

    const chunk = async (table: string, rows: any[]) => {
      for (let i = 0; i < rows.length; i += 500) {
        const part = rows.slice(i, i + 500);
        if (part.length === 0) continue;
        const { error } = await admin.from(table).insert(part as any);
        if (error) throw new Error(`${table}: ${error.message}`);
      }
    };

    await chunk("costing_unit_details", parsed.units.map((u) => ({
      version_id: versionId,
      lot_code: u.lotCode,
      model_name: u.modelName,
      variant: u.variant,
      model_group: u.modelGroup,
      srp: u.srp,
      dealer_price: u.dealerPrice,
      lto: u.lto,
      pdi_gas_pms: u.pdiGasPms,
      door_handle: u.doorHandle,
      tint: u.tint,
      seat_cover: u.seatCover,
      extended_warranty: u.extendedWarranty,
      commission: u.commission,
      metadata: {
        row_number: u.rowNumber,
        is_complete: u.isComplete,
        is_available_for_costing: u.isAvailableForCosting,
        missing_fields: u.missingFields,
        model_group_source: u.modelGroupSource,
        doaf: u.doaf,
        tint_standard: u.tintStandard,
        fws_lumina: u.fwsLumina,
      },
    })));
    await chunk("costing_toyota_insure", parsed.insurance.map((r) => ({ version_id: versionId, lot_code: r.lotCode, model_name: r.modelName, insurance_cost: r.insuranceCost, subsidy: r.isNoSubsidy ? null : r.subsidy, metadata: { row_number: r.rowNumber, no_subsidy: r.isNoSubsidy } })));
    await chunk("costing_cif", parsed.cifs.map((r) => ({ version_id: versionId, lot_code: r.lotCode, model_name: r.modelName, amount: r.amount, is_no_incentive: r.isNoIncentive, metadata: { row_number: r.rowNumber, raw: r.raw } })));
    await chunk("costing_regular_rebates", parsed.rebates.map((r) => ({ version_id: versionId, lot_code: r.lotCode, model_name: r.modelName, rebate_amount: r.total ?? r.tmpRebate ?? r.dealerAccount, metadata: { row_number: r.rowNumber, dealer_account: r.dealerAccount, tmp_rebate: r.tmpRebate, total: r.total } })));
    await chunk("costing_bank_rates", parsed.bankRates.map((r) => ({ version_id: versionId, bank_name: r.bankName, term_months: r.termMonths, aor_percent: r.aorPercent, total_di_si_percent: r.totalDiSiPercent, is_available: r.isAvailable, missing_fields: r.missingFields, metadata: { row_number: r.rowNumber } })));

    return NextResponse.json({
      ok: true,
      versionId,
      status: (version as any).status,
      counts: { units: parsed.units.length, insurance: parsed.insurance.length, cifs: parsed.cifs.length, rebates: parsed.rebates.length, bankRates: parsed.bankRates.length },
      issues: parsed.issues,
      summary: parsed.summary,
      excluded: { incompleteUnits: incompleteUnits.length, unavailableBanks: unavailableBanks.length },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Import failed" }, { status: 500 });
  }
}
