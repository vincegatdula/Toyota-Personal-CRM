import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { parseCostingWorkbook, classifyModelGroup } from "../../lib/costing/workbook";

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function makeWorkbook() {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet5.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`);
  zip.folder("_rels")!.file(".rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  const xl = zip.folder("xl")!;
  xl.folder("_rels")!.file("workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet5.xml"/><Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
  xl.file("workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Unit Details" sheetId="1" r:id="rId1"/><sheet name="TOYOTA INSURE SALES REBATE" sheetId="2" r:id="rId2"/><sheet name="CUSTOMER INCENTIVE FUND (CIF)" sheetId="3" r:id="rId3"/><sheet name="2026 REGULAR SALES REBATE (CUST" sheetId="4" r:id="rId4"/><sheet name="Bank Rates" sheetId="5" r:id="rId5"/></sheets></workbook>`);

  const strings = [
    "MODEL","VARIANT","LOT ID","SRP","WSP","LTO","(LA35/25/05)","LUMINA","SEAT COVER","DOAF","EXTENDED WARRANTY","PDI/GAS/PMS","COMMISSION",
    "WIGO","FMC WIGO 1.0 G CVT","WC-001","FMC WIGO 1.0 E CVT","WC-002", // 13-17
    "AVANZA","IMP AVANZA 1.5 G CVT","A1-001", // 18-20
    "FMC HILUX 2.8 CONQUEST DSL 4X4 M/T","AG-001","FMC HILUX 2.8 V DSL 4X4 M/T", //21-23
    "INSURANCE","MODEL","VARIANT","LOT CODE","DLR","TMP","TOTAL PREMIUM",
    "CIF","NO INCENTIVE",
    "UNIT DETAILS","LOT ID","DLR'S ACCOUNT","TMP REBATE","TOTAL",
    "TERM","AOR","DI","TFSPH","PNB",
  ];
  xl.file("sharedStrings.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map(s=>`<si><t>${esc(s)}</t></si>`).join("")}</sst>`);
  const s = (v: string) => strings.indexOf(v);

  // Unit Details: header row 4, data rows 5-11
  // Row 5 model+variant, row 6 merged model (no B) + variant, row 7 numeric accessory-like only (should be skipped), row 8 missing dealer price, row 9 GR COROLLA, row 10 Corolla Cross, row 11 shared lot different variant (Hilux V)
  const unitRows = `
  <row r="4"><c r="B4" t="s"><v>${s("MODEL")}</v></c><c r="E4" t="s"><v>${s("VARIANT")}</v></c><c r="J4" t="s"><v>${s("LOT ID")}</v></c><c r="L4" t="s"><v>${s("SRP")}</v></c><c r="N4" t="s"><v>${s("WSP")}</v></c><c r="P4" t="s"><v>${s("LTO")}</v></c><c r="R4" t="s"><v>${s("(LA35/25/05)")}</v></c><c r="W4" t="s"><v>${s("LUMINA")}</v></c><c r="AA4" t="s"><v>${s("SEAT COVER")}</v></c><c r="AC4" t="s"><v>${s("DOAF")}</v></c><c r="AE4" t="s"><v>${s("EXTENDED WARRANTY")}</v></c><c r="AG4" t="s"><v>${s("PDI/GAS/PMS")}</v></c><c r="AI4" t="s"><v>${s("COMMISSION")}</v></c></row>
  <row r="5"><c r="B5" t="s"><v>${s("WIGO")}</v></c><c r="E5" t="s"><v>${s("FMC WIGO 1.0 G CVT")}</v></c><c r="J5" t="s"><v>${s("WC-001")}</v></c><c r="L5"><v>735000</v></c><c r="N5"><v>676000</v></c><c r="P5"><v>8400</v></c><c r="R5"><v>960</v></c><c r="W5"><v>600</v></c><c r="AA5"><v>1200</v></c><c r="AC5"><v>9500</v></c><c r="AE5"><v>6000</v></c><c r="AG5"><v>2230</v></c><c r="AI5"><v>1000</v></c></row>
  <row r="6"><c r="E6" t="s"><v>${s("FMC WIGO 1.0 E CVT")}</v></c><c r="J6" t="s"><v>${s("WC-002")}</v></c><c r="L6"><v>700000</v></c><c r="N6"><v>650000</v></c><c r="P6"><v>8200</v></c><c r="R6"><v>960</v></c><c r="AA6"><v>1200</v></c><c r="AC6"><v>9500</v></c><c r="AE6"><v>6000</v></c><c r="AG6"><v>2230</v></c><c r="AI6"><v>1000</v></c></row>
  <row r="7"><c r="R7"><v>1200</v></c><c r="AA7"><v>500</v></c></row>
  <row r="8"><c r="B8" t="s"><v>${s("AVANZA")}</v></c><c r="E8" t="s"><v>${s("IMP AVANZA 1.5 G CVT")}</v></c><c r="J8" t="s"><v>${s("A1-001")}</v></c><c r="L8"><v>1100000</v></c><c r="P8"><v>10000</v></c></row>
  <row r="9"><c r="B9" t="inlineStr"><is><t>GR</t></is></c><c r="E9" t="inlineStr"><is><t>GR COROLLA 1.6 TURBO MT</t></is></c><c r="J9" t="inlineStr"><is><t>GR-001</t></is></c><c r="L9"><v>3000000</v></c><c r="N9"><v>2800000</v></c></row>
  <row r="10"><c r="B10" t="inlineStr"><is><t>COROLLA</t></is></c><c r="E10" t="inlineStr"><is><t>COROLLA CROSS 1.8 V HEV CVT</t></is></c><c r="J10" t="inlineStr"><is><t>CC-001</t></is></c><c r="L10"><v>1800000</v></c><c r="N10"><v>1700000</v></c></row>
  <row r="11"><c r="B11" t="inlineStr"><is><t>INNOVA</t></is></c><c r="E11" t="inlineStr"><is><t>INNOVA 2.8 G DSL AT</t></is></c><c r="J11" t="inlineStr"><is><t>IN-001</t></is></c><c r="L11"><v>1900000</v></c><c r="N11"><v>1800000</v></c></row>
  <row r="12"><c r="E12" t="inlineStr"><is><t>INNOVA 2.8 XE DSL AT</t></is></c><c r="J12" t="inlineStr"><is><t>IN-002</t></is></c><c r="L12"><v>1700000</v></c><c r="N12"><v>1600000</v></c></row>
  <row r="13"><c r="B13" t="inlineStr"><is><t>HILUX</t></is></c><c r="E13" t="s"><v>${s("FMC HILUX 2.8 CONQUEST DSL 4X4 M/T")}</v></c><c r="J13" t="s"><v>${s("AG-001")}</v></c><c r="L13"><v>2200000</v></c><c r="N13"><v>2100000</v></c></row>
  <row r="14"><c r="E14" t="s"><v>${s("FMC HILUX 2.8 V DSL 4X4 M/T")}</v></c><c r="J14" t="s"><v>${s("AG-001")}</v></c><c r="L14"><v>2000000</v></c><c r="N14"><v>1900000</v></c></row>`;
  xl.folder("worksheets")!.file("sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${unitRows}</sheetData></worksheet>`);

  const insRows = `
  <row r="5"><c r="C5" t="s"><v>${s("MODEL")}</v></c><c r="F5" t="s"><v>${s("VARIANT")}</v></c><c r="K5" t="s"><v>${s("LOT CODE")}</v></c><c r="M5" t="inlineStr"><is><t>INSURANCE</t></is></c><c r="O5" t="s"><v>${s("TMP")}</v></c></row>
  <row r="6"><c r="C6" t="s"><v>${s("WIGO")}</v></c><c r="F6" t="s"><v>${s("FMC WIGO 1.0 G CVT")}</v></c><c r="K6" t="s"><v>${s("WC-001")}</v></c><c r="M6"><v>10000</v></c><c r="O6"><v>5000</v></c></row>`;
  xl.folder("worksheets")!.file("sheet2.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${insRows}</sheetData></worksheet>`);

  const cifRows = `
  <row r="5"><c r="C5" t="s"><v>${s("MODEL")}</v></c><c r="F5" t="s"><v>${s("VARIANT")}</v></c><c r="K5" t="s"><v>${s("LOT CODE")}</v></c><c r="M5" t="s"><v>${s("CIF")}</v></c></row>
  <row r="6"><c r="C6" t="s"><v>${s("WIGO")}</v></c><c r="F6" t="s"><v>${s("FMC WIGO 1.0 G CVT")}</v></c><c r="K6" t="s"><v>${s("WC-001")}</v></c><c r="M6"><v>15000</v></c></row>
  <row r="7"><c r="C7" t="s"><v>${s("WIGO")}</v></c><c r="F7" t="s"><v>${s("FMC WIGO 1.0 E CVT")}</v></c><c r="K7" t="s"><v>${s("WC-002")}</v></c><c r="M7" t="s"><v>${s("NO INCENTIVE")}</v></c></row>`;
  xl.folder("worksheets")!.file("sheet3.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${cifRows}</sheetData></worksheet>`);

  const rebateRows = `
  <row r="4"><c r="C4" t="s"><v>${s("UNIT DETAILS")}</v></c><c r="D4" t="s"><v>${s("LOT ID")}</v></c><c r="E4" t="s"><v>${s("DLR'S ACCOUNT")}</v></c><c r="F4" t="s"><v>${s("TMP REBATE")}</v></c><c r="G4" t="s"><v>${s("TOTAL")}</v></c></row>
  <row r="5"><c r="C5" t="s"><v>${s("FMC HILUX 2.8 CONQUEST DSL 4X4 M/T")}</v></c><c r="D5" t="s"><v>${s("AG-001")}</v></c><c r="E5"><v>10000</v></c><c r="F5"><v>20000</v></c><c r="G5"><v>30000</v></c></row>
  <row r="6"><c r="C6" t="s"><v>${s("FMC HILUX 2.8 V DSL 4X4 M/T")}</v></c><c r="D6" t="s"><v>${s("AG-001")}</v></c><c r="E6"><v>5000</v></c><c r="F6"><v>7000</v></c><c r="G6"><v>12000</v></c></row>`;
  xl.folder("worksheets")!.file("sheet4.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rebateRows}</sheetData></worksheet>`);

  const bankRows = `
  <row r="3"><c r="D3" t="s"><v>${s("TFSPH")}</v></c><c r="F3" t="s"><v>${s("PNB")}</v></c></row>
  <row r="4"><c r="C4" t="s"><v>${s("TERM")}</v></c><c r="D4" t="s"><v>${s("AOR")}</v></c><c r="E4" t="s"><v>${s("DI")}</v></c><c r="F4" t="s"><v>${s("AOR")}</v></c><c r="G4" t="s"><v>${s("DI")}</v></c></row>
  <row r="5"><c r="C5"><v>12.0</v></c><c r="D5"><v>0.12</v></c><c r="F5"><v>0.15</v></c><c r="G5"><v>0.06</v></c></row>
  <row r="6"><c r="C6"><v>24.0</v></c><c r="D6"><v>0.30</v></c><c r="E6"><v>0.18</v></c><c r="F6"><v>0.31</v></c><c r="G6"><v>0.18</v></c></row>`;
  xl.folder("worksheets")!.file("sheet5.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${bankRows}</sheetData></worksheet>`);

  return await zip.generateAsync({ type: "nodebuffer" });
}

test("synthetic workbook parser: maps Unit Details columns, skips numeric accessory rows, carries model family", async () => {
  const buf = await makeWorkbook();
  const res = await parseCostingWorkbook(buf);
  assert.equal(res.units.some(u => u.variant === "1200" || u.variant === "1200.0"), false);
  const wigo1 = res.units.find(u => u.variant === "FMC WIGO 1.0 G CVT");
  const wigo2 = res.units.find(u => u.variant === "FMC WIGO 1.0 E CVT");
  assert.ok(wigo1);
  assert.ok(wigo2);
  assert.equal(wigo1?.modelName, "WIGO");
  assert.equal(wigo2?.modelName, "WIGO"); // carried forward
  assert.equal(wigo1?.srp, 735000);
  assert.equal(wigo1?.dealerPrice, 676000);
  assert.equal(wigo1?.lto, 8400);
  assert.equal(wigo1?.tint, 960);
  assert.equal(wigo1?.seatCover, 1200);
  assert.equal(wigo1?.doaf, 9500);
  assert.equal(wigo1?.extendedWarranty, 6000);
  assert.equal(wigo1?.pdiGasPms, 2230);
  assert.equal(wigo1?.commission, 1000);
  assert.equal(wigo1?.modelGroup, 1);
});

test("synthetic workbook parser: incomplete vehicles are warnings (not structural errors) and unavailable for costing", async () => {
  const buf = await makeWorkbook();
  const res = await parseCostingWorkbook(buf);
  const avanza = res.units.find(u => u.variant.includes("AVANZA"));
  assert.ok(avanza);
  assert.equal(avanza?.isAvailableForCosting, false);
  assert.equal(avanza?.dealerPrice, null);
  assert.ok(res.issues.some(i => i.level === "warning" && i.code === "missing_dealer_price" && i.vehicle?.includes("AVANZA")));
  assert.equal(res.issues.some(i => i.level === "error" && i.code === "missing_dealer_price"), false);
});

test("synthetic workbook parser: auto model group handles Innova/GR Corolla/Corolla Cross", async () => {
  const buf = await makeWorkbook();
  const res = await parseCostingWorkbook(buf);
  assert.equal(res.units.find(u => u.variant.includes("INNOVA 2.8 G"))?.modelGroup, 2);
  assert.equal(res.units.find(u => u.variant.includes("INNOVA 2.8 XE"))?.modelGroup, 1);
  assert.equal(res.units.find(u => u.variant.includes("GR COROLLA"))?.modelGroup, 1);
  assert.equal(res.units.find(u => u.variant.includes("COROLLA CROSS"))?.modelGroup, 2);
});

test("synthetic workbook parser: shared lot IDs with different variants are not collapsed", async () => {
  const buf = await makeWorkbook();
  const res = await parseCostingWorkbook(buf);
  const hilux = res.units.filter(u => u.lotCode === "AG-001");
  assert.equal(hilux.length, 2);
  const rebates = res.rebates.filter(r => r.lotCode === "AG-001");
  assert.equal(rebates.length, 2);
  assert.ok(rebates.some(r => r.total === 30000 && r.modelName.includes("CONQUEST")));
  assert.ok(rebates.some(r => r.total === 12000 && r.modelName.includes("V DSL")));
});

test("synthetic workbook parser: bank terms missing DI/SI are unavailable but explicit 0 is not treated as missing", async () => {
  const buf = await makeWorkbook();
  const res = await parseCostingWorkbook(buf);
  const tfsp12 = res.bankRates.find(b => b.bankName === "TFSPH" && b.termMonths === 12);
  const tfsp24 = res.bankRates.find(b => b.bankName === "TFSPH" && b.termMonths === 24);
  const pnb12 = res.bankRates.find(b => b.bankName === "PNB" && b.termMonths === 12);
  assert.ok(tfsp12);
  assert.equal(tfsp12?.isAvailable, false);
  assert.deepEqual(tfsp12?.missingFields, ["total_di_si"]);
  assert.ok(tfsp24);
  assert.equal(tfsp24?.isAvailable, true);
  assert.equal(tfsp24?.totalDiSiPercent, 0.18);
  assert.ok(pnb12);
  assert.equal(pnb12?.isAvailable, true); // explicit 0.06 present
});

test("classifyModelGroup handles key requested cases", () => {
  assert.equal(classifyModelGroup("LC FJ", "LC FJ 2.7 VX AT"), 2);
  assert.equal(classifyModelGroup("LC PRADO", "LC PRADO 2.4 TURBO AT"), 2);
  assert.equal(classifyModelGroup("COROLLA", "COROLLA ALTIS 1.8 V HV"), 1);
});
