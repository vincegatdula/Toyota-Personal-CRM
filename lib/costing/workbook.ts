import JSZip from "jszip";

export type WorkbookIssue = { level: "error" | "warning"; sheet: string; row?: number; field?: string; vehicle?: string; message: string; code?: string; };

export interface ParsedUnit {
  rowNumber: number;
  lotCode: string | null;
  modelName: string;
  variant: string;
  srp: number | null;
  dealerPrice: number | null;
  lto: number | null;
  tint: number | null;
  tintStandard: number | null;
  fwsLumina: number | null;
  seatCover: number | null;
  doaf: number | null;
  extendedWarranty: number | null;
  pdiGasPms: number | null;
  commission: number | null;
  doorHandle: number | null;
  modelGroup: 1 | 2 | null;
  modelGroupSource: "auto" | "missing" | "manual";
  isComplete: boolean;
  isAvailableForCosting: boolean;
  missingFields: string[];
}

export interface ParsedInsurance { rowNumber: number; lotCode: string | null; modelName: string; insuranceCost: number | null; subsidy: number | null; isNoSubsidy: boolean; }
export interface ParsedCif { rowNumber: number; lotCode: string | null; modelName: string; amount: number | null; isNoIncentive: boolean; raw: string | null; }
export interface ParsedRebate { rowNumber: number; lotCode: string | null; modelName: string; dealerAccount: number | null; tmpRebate: number | null; total: number | null; }
export interface ParsedBankRate { rowNumber: number; bankName: string; termMonths: number; aorPercent: number | null; totalDiSiPercent: number | null; isAvailable: boolean; missingFields: string[]; }

export interface WorkbookParseResult {
  units: ParsedUnit[];
  insurance: ParsedInsurance[];
  cifs: ParsedCif[];
  rebates: ParsedRebate[];
  bankRates: ParsedBankRate[];
  issues: WorkbookIssue[];
  summary: { totalUnits:number; validUnits:number; incompleteUnits:number; validBankRates:number; unavailableBankRates:number; autoGroupedUnits:number; missingGroupUnits:number; consolidatedDuplicates:number; conflictingReferences:number; structuralErrors:number; };
}

function norm(v: unknown) { return String(v ?? "").replace(/\s+/g, " ").trim(); }
function normKey(v: unknown) { return norm(v).toLowerCase(); }
function isDashOrNa(v: unknown) {
  const s = normKey(v);
  return s === "-" || s === "—" || s === "n/a" || s === "na";
}
function isErrorToken(v: unknown) {
  const s = norm(v).toUpperCase();
  return /^#(REF!|N\/A|VALUE!|DIV\/0!|NAME\?|NULL!|NUM!)$/.test(s);
}
function toNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const raw = String(v).trim();
  if (!raw) return null;
  if (isDashOrNa(raw)) return null;
  if (isErrorToken(raw)) return null;
  const cleaned = raw.replace(/₱/g, "").replace(/,/g, "").replace(/\s+/g, "").replace(/^\((.*)\)$/,"-$1");
  if (!cleaned || /^-+$/.test(cleaned)) return null;
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
function hasExplicitZero(v: unknown) {
  if (typeof v === "number") return v === 0;
  const s = norm(v).replace(/,/g, "").replace(/₱/g, "").trim();
  return s === "0" || s === "0.0" || s === "0.00";
}
function isNoIncentiveText(v: unknown) {
  const s = normKey(v);
  return s.includes("no incentive") || s === "no" || s === "none" || s === "n/a" || s === "na";
}
function normalizeVariantKey(v: unknown) {
  return norm(v).toUpperCase().replace(/[^A-Z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}
function isLikelyVariantName(v: unknown) {
  const s = norm(v);
  if (!s) return false;
  if (/^[A-Z0-9]{1,8}-[A-Z0-9]{2,6}$/i.test(s)) return false;
  if (/^-?\d+(\.\d+)?$/.test(s.replace(/,/g, ""))) return false;
  if (s.length < 4) return false;
  if (!/[A-Za-z]/.test(s)) return false;
  const k = normKey(s);
  if (["srp","wsp","lto","seat cover","extended warranty","commission","variant","model","lot id","no incentive","total","unit details"].includes(k)) return false;
  return true;
}
function isLotCode(v: unknown) {
  return /^[A-Z0-9]{1,8}-[A-Z0-9]{2,6}$/i.test(norm(v));
}
export function classifyModelGroup(modelName: string, variant: string): 1 | 2 | null {
  const name = normalizeVariantKey(`${modelName} ${variant}`);
  if (/\bINNOVA\b/.test(name)) {
    if (/\bINNOVA\s+(?:[A-Z0-9]+\s+)*(G|V)\b/.test(name)) return 2;
    if (/\bINNOVA\s+(?:[A-Z0-9]+\s+)*(J|XE|E)\b/.test(name)) return 1;
    // common forms like INNOVA 2.8 G / V DSL
    if (/\bINNOVA\b.*\b(G|V)\b/.test(name) && !/\b(J|XE|E)\b/.test(name)) return 2;
    if (/\bINNOVA\b.*\b(J|XE|E)\b/.test(name)) return 1;
    return null;
  }
  if (/\bGR\s+COROLLA\b/.test(name)) return 1;
  if (/\bCOROLLA\s+CROSS\b/.test(name)) return 2;
  if (/\bCOROLLA\s+ALTIS\b/.test(name)) return 1;
  if (/\bLAND\s+CRUISER\b/.test(name) || /\bLC\s*300\b/.test(name) || /\bLC300\b/.test(name) || /\bLC\s+FJ\b/.test(name) || /\bLC\s+PRADO\b/.test(name)) return 2;
  const g1 = ["WIGO","VIOS","RAIZE","ATIV","AVANZA","VELOZ","YARIS CROSS","TAMARAW","LITEACE","GR YARIS","GR86","GR 86","GR SUPRA","CAMRY","RUSH GR","RUSH"];
  for (const token of g1) { if (name.includes(normalizeVariantKey(token))) return 1; }
  const g2 = ["ZENIX","FORTUNER","HILUX","HIACE","RAV4","ALPHARD","BZ4X","BZ 4X"];
  for (const token of g2) { if (name.includes(normalizeVariantKey(token))) return 2; }
  return null;
}

async function readSheetRows(zip: JSZip, path: string, shared: string[]) {
  const file = zip.file(path);
  if (!file) return [] as Record<string, string>[];
  const xml = await file.async("string");
  // parse rows/cells with regex (small enough, avoids DOM parser deps)
  const rowMatches = [...xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];
  const rows: Record<string, string>[] = [];
  for (const m of rowMatches) {
    const rowNum = Number(m[1]);
    const body = m[2];
    const cells: Record<string, string> = { __row: String(rowNum) };
    // Match both self-closing <c .../> and paired <c ...>...</c>
    const cellMatches = [...body.matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)];
    for (const cm of cellMatches) {
      const attrs = cm[1] || "";
      const inner = cm[2] || "";
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1];
      if (!ref) continue;
      const t = /t="([a-z]+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value = "";
      if (v !== undefined) {
        if (t === "s") {
          const idx = Number(v);
          value = shared[idx] ?? "";
        } else if (t === "str" || t === "inlineStr") {
          value = v;
        } else {
          // Some sheets store text cells as numeric shared-string refs without explicit t="s".
          // Only treat as shared-string when t is missing AND the resolved string is clearly text-like
          // and the numeric form would be an implausible "real" worksheet value for this context.
          const raw = String(v);
          const idx = Number(raw);
          const looksNumeric = /^-?\d+(\.\d+)?$/.test(raw);
          const hasDecimal = raw.includes(".");
          const maybeShared = looksNumeric && !hasDecimal && Number.isInteger(idx) && idx >= 0 && idx < shared.length;
          const sharedVal = maybeShared ? shared[idx] : null;
          // Prefer shared text only when it contains letters and the raw integer is within a small-ish index range
          // that commonly collides in these sheets (labels/ids), but avoid hijacking genuine numeric values.
          // Heuristic: if shared string contains letters, use it; callers that need numbers parse numeric strings themselves.
          // BUT avoid converting obvious quantities/prices/terms by requiring raw to look like an index (no decimal) and
          // accepting that some small integers may collide; we handle term column specially by trying both.
          if (sharedVal != null && /[A-Za-z]/.test(sharedVal)) value = sharedVal;
          else value = raw;
        }
      } else {
        const is = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/.exec(inner)?.[1];
        value = is ?? "";
      }
      cells[ref] = value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    }
    rows[rowNum] = cells;
  }
  return rows;
}

async function loadShared(zip: JSZip) {
  const f = zip.file("xl/sharedStrings.xml");
  if (!f) return [] as string[];
  const xml = await f.async("string");
  const sis = [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)];
  return sis.map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""));
}

async function sheetPathMap(zip: JSZip) {
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const rels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const relMap = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)) relMap.set(m[1], m[2]);
  const out = new Map<string, string>();
  for (const m of wb.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    const target = relMap.get(m[2]);
    if (target) out.set(m[1], target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^xl\//,'')}`.replace(/^xl\/xl\//,'xl/'));
  }
  return out;
}

function rowObj(rows: Record<string,string>[], r: number) { return rows[r] ?? {}; }

function detectHeaderRow(rows: Record<string,string>[], wanted: string[], max=20) {
  for (let r=1;r<=max;r++) {
    const row = rows[r]; if (!row) continue;
    const vals = Object.values(row).map(normKey);
    const hits = wanted.filter(w => vals.some(v => v.includes(w))).length;
    if (hits >= Math.min(2, wanted.length)) return r;
  }
  return -1;
}


function colByHeaderExact(rows: Record<string,string>[], headerRow: number, needles: string[]) {
  const row = rows[headerRow] || {};
  for (const [c,v] of Object.entries(row)) {
    if (c === '__row') continue;
    const k = normKey(v);
    for (const needle of needles) {
      const n = normKey(needle);
      if (k === n || k.includes(n)) return c;
    }
  }
  return null;
}
function getRaw(row: Record<string,string>, col: string | null): unknown {
  if (!col) return undefined;
  return row[col];
}
function hasMeaningfulValue(v: unknown) {
  if (v === null || v === undefined) return false;
  const s = String(v).trim();
  return s !== "";
}
function cellText(v: unknown) { return norm(v); }
function parseNumericCell(v: unknown): { value: number | null; explicitZero: boolean; error: boolean; dashOrNa: boolean; blank: boolean } {
  if (v === null || v === undefined || String(v).trim() === "") return { value: null, explicitZero: false, error: false, dashOrNa: false, blank: true };
  if (isErrorToken(v)) return { value: null, explicitZero: false, error: true, dashOrNa: false, blank: false };
  if (isDashOrNa(v)) return { value: null, explicitZero: false, error: false, dashOrNa: true, blank: false };
  if (hasExplicitZero(v)) return { value: 0, explicitZero: true, error: false, dashOrNa: false, blank: false };
  const n = toNum(v);
  if (n == null) return { value: null, explicitZero: false, error: false, dashOrNa: false, blank: false };
  return { value: n, explicitZero: n === 0, error: false, dashOrNa: false, blank: false };
}
function pickUnitPrice(v: unknown): number | null {
  const p = parseNumericCell(v);
  return p.value;
}
function isRowEmpty(row: Record<string,string>) {
  return Object.entries(row).every(([k,v]) => k === '__row' || String(v ?? '').trim() === '');
}
function validateUnitHeaders(rows: Record<string,string>[], hr: number) {
  const row = rows[hr] || {};
  const vals = Object.values(row).map(normKey);
  const has = (needle: string) => vals.some(v => v.includes(needle));
  return has('variant') && has('srp') && has('wsp');
}
function validateBankHeaders(rows: Record<string,string>[]) {
  const r3 = rows[3] || {}; const r4 = rows[4] || {};
  const hasTerm = Object.values(r4).some(v => normKey(v) === 'term');
  const hasAor = Object.values(r4).some(v => normKey(v) === 'aor');
  const hasBank = Object.values(r3).some(v => ['tfsp','tfsp h','bpi','pnb','secbank','eastwest','bdo','psbank','cbs','rcbc'].includes(normKey(v)));
  return hasTerm && hasAor && hasBank;
}



export async function parseCostingWorkbook(buffer: ArrayBuffer | Buffer): Promise<WorkbookParseResult> {
  const zip = await JSZip.loadAsync(buffer);
  const shared = await loadShared(zip);
  const map = await sheetPathMap(zip);
  const issues: WorkbookIssue[] = [];
  let consolidatedDuplicates = 0;
  let conflictingReferences = 0;

  const getSheet = async (namePart: string, required = true) => {
    const entry = [...map.entries()].find(([n]) => normKey(n).includes(normKey(namePart)));
    if (!entry) {
      if (required) issues.push({ level:"error", sheet: namePart, message:`Sheet not found: ${namePart}`, code:'sheet_missing' });
      return { name: namePart, rows: [] as Record<string,string>[], found: false };
    }
    const rows = await readSheetRows(zip, entry[1], shared);
    return { name: entry[0], rows, found: true };
  };

  const unitSheet = await getSheet("Unit Details");
  const insureSheet = await getSheet("TOYOTA INSURE SALES REBATE");
  const cifSheet = await getSheet("CUSTOMER INCENTIVE FUND");
  const rebateSheet = await getSheet("2026 REGULAR SALES REBATE");
  const bankSheet = await getSheet("Bank Rates");

  const units: ParsedUnit[] = [];
  if (unitSheet.rows.length) {
    const hr = detectHeaderRow(unitSheet.rows, ["variant", "srp", "wsp"]) > 0 ? detectHeaderRow(unitSheet.rows, ["variant", "srp", "wsp"]) : 4;
    if (!validateUnitHeaders(unitSheet.rows, hr)) {
      issues.push({ level:'error', sheet: unitSheet.name, row: hr, message:`Unexpected Unit Details header structure at row ${hr}. Expected Variant/SRP/WSP columns.`, code:'bad_header' });
    }
    const cModel = colByHeaderExact(unitSheet.rows, hr, ["model"]) || "B";
    const cVariant = colByHeaderExact(unitSheet.rows, hr, ["variant"]) || "E";
    const cLot = colByHeaderExact(unitSheet.rows, hr, ["lot id","lot"]) || "J";
    const cSrp = colByHeaderExact(unitSheet.rows, hr, ["srp"]) || "L";
    const cWsp = colByHeaderExact(unitSheet.rows, hr, ["wsp","dealer price"]) || "N";
    const cLto = colByHeaderExact(unitSheet.rows, hr, ["lto"]) || "P";
    const cTint = colByHeaderExact(unitSheet.rows, hr, ["la35","standard tint"]) || "R";
    const cSeat = colByHeaderExact(unitSheet.rows, hr, ["seat cover"]) || "AA";
    const cDoaf = colByHeaderExact(unitSheet.rows, hr, ["doaf"]) || "AC";
    const cEw = colByHeaderExact(unitSheet.rows, hr, ["extended warranty"]) || "AE";
    const cPdi = colByHeaderExact(unitSheet.rows, hr, ["pdi","gas","pms"]) || "AG";
    const cComm = colByHeaderExact(unitSheet.rows, hr, ["commission"]) || "AI";
    const cFws = colByHeaderExact(unitSheet.rows, hr, ["lumina","full windshield"]) || "W";

    let currentModel = "";
    for (let r = Math.max(hr + 1, 2); r < unitSheet.rows.length; r++) {
      const row = rowObj(unitSheet.rows, r);
      if (!row || isRowEmpty(row)) continue;

      const modelRaw = getRaw(row, cModel);
      const variantRaw = getRaw(row, cVariant);
      const lotRaw = getRaw(row, cLot);
      const modelText = cellText(modelRaw);
      const variantText = cellText(variantRaw);
      const lotText = cellText(lotRaw);
      if (modelText) currentModel = modelText;

      const srpCell = parseNumericCell(getRaw(row, cSrp));
      const wspCell = parseNumericCell(getRaw(row, cWsp));
      const ltoVal = pickUnitPrice(getRaw(row, cLto));
      const tintVal = pickUnitPrice(getRaw(row, cTint));
      const fwsVal = pickUnitPrice(getRaw(row, cFws));
      const seatVal = pickUnitPrice(getRaw(row, cSeat));
      const doafVal = pickUnitPrice(getRaw(row, cDoaf));
      const ewVal = pickUnitPrice(getRaw(row, cEw));
      const pdiVal = pickUnitPrice(getRaw(row, cPdi));
      const commVal = pickUnitPrice(getRaw(row, cComm));

      const hasAnyPrice = [srpCell, wspCell].some(c => c.value != null || c.explicitZero) || [ltoVal,tintVal,fwsVal,seatVal,doafVal,ewVal,pdiVal,commVal].some(v => v != null);
      const variantLooksReal = isLikelyVariantName(variantText);
      const lotLooksReal = isLotCode(lotText);
      // skip rows that are not actual vehicle entries (e.g. accessory-only rows)
      if (!variantLooksReal) {
        // if there is no variant but there are prices, it's suspicious (like 1200 row) -> warning and skip
        if (hasAnyPrice || modelText || lotLooksReal) {
          // only warn when row has some meaningful vehicle-ish content; ignore pure empty/formatting rows
          const hasModelOrLot = !!modelText || lotLooksReal;
          if (hasModelOrLot || srpCell.value != null || wspCell.value != null) {
            issues.push({ level: 'warning', sheet: unitSheet.name, row: r, field: 'variant', vehicle: lotText || modelText || `Row ${r}`, message: `Skipped row ${r}: no valid vehicle variant name found (numeric/accessory/blank variant cell).`, code: 'invalid_variant' });
          }
        }
        continue;
      }

      const variant = variantText;
      const modelName = currentModel || modelText || variant;
      const modelGroup = classifyModelGroup(modelName, variant);
      const missingFields: string[] = [];
      if (srpCell.value == null) missingFields.push('srp');
      if (wspCell.value == null) missingFields.push('dealer_price');
      if (!lotText) missingFields.push('lot_code');
      const isComplete = srpCell.value != null && wspCell.value != null && !!lotText;
      const isAvailableForCosting = srpCell.value != null && wspCell.value != null; // lot can be missing but still usable if unambiguous

      const unit: ParsedUnit = {
        rowNumber: r,
        lotCode: lotText || null,
        modelName,
        variant,
        srp: srpCell.value,
        dealerPrice: wspCell.value,
        lto: ltoVal,
        tint: tintVal,
        tintStandard: tintVal,
        fwsLumina: fwsVal,
        seatCover: seatVal,
        doaf: doafVal,
        extendedWarranty: ewVal,
        pdiGasPms: pdiVal,
        commission: commVal,
        doorHandle: null,
        modelGroup,
        modelGroupSource: modelGroup == null ? "missing" : "auto",
        isComplete,
        isAvailableForCosting,
        missingFields,
      };
      units.push(unit);

      if (srpCell.error) issues.push({ level:'error', sheet: unitSheet.name, row:r, field:'srp', vehicle: variant, message:`SRP has formula/error value for ${variant} (row ${r}).`, code:'bad_number' });
      if (wspCell.error) issues.push({ level:'error', sheet: unitSheet.name, row:r, field:'dealer_price', vehicle: variant, message:`WSP/dealer price has formula/error value for ${variant} (row ${r}).`, code:'bad_number' });
      if (srpCell.value == null) issues.push({ level:'warning', sheet: unitSheet.name, row:r, field:'srp', vehicle: variant, message:`Missing SRP for ${variant}${lotText ? ` (${lotText})` : ''} (row ${r}). Vehicle will be unavailable for finalized costing until corrected.`, code:'missing_srp' });
      if (wspCell.value == null) issues.push({ level:'warning', sheet: unitSheet.name, row:r, field:'dealer_price', vehicle: variant, message:`Missing dealer price/WSP for ${variant}${lotText ? ` (${lotText})` : ''} (row ${r}). Vehicle will be unavailable for finalized costing until corrected.`, code:'missing_dealer_price' });
      if (!lotText) issues.push({ level:'warning', sheet: unitSheet.name, row:r, field:'lot_code', vehicle: variant, message:`Missing lot ID for ${variant} (row ${r}). Matching will rely on normalized variant name.`, code:'missing_lot' });
      if (modelGroup == null) issues.push({ level:'warning', sheet: unitSheet.name, row:r, field:'model_group', vehicle: variant, message:`Model group could not be auto-classified for ${variant} (row ${r}). Set manually before relying on group-based rules.`, code:'missing_model_group' });
    }
  }

  const insurance: ParsedInsurance[] = [];
  if (insureSheet.rows.length) {
    const hr = detectHeaderRow(insureSheet.rows, ["variant","rebate","lot"]) > 0 ? detectHeaderRow(insureSheet.rows, ["variant","rebate","lot"]) : 5;
    const cModel = colByHeaderExact(insureSheet.rows, hr, ["model"]) || "C";
    const cVariant = colByHeaderExact(insureSheet.rows, hr, ["variant"]) || "F";
    const cLot = colByHeaderExact(insureSheet.rows, hr, ["lot code","lot"]) || "K";
    const cCost = colByHeaderExact(insureSheet.rows, hr, ["dealer's ins","insurance"]) || "M";
    const cSub = colByHeaderExact(insureSheet.rows, hr, ["sales rebate","subsidy","tmp"]) || "O";
    let currentModel = "";
    for (let r = hr+1; r < insureSheet.rows.length; r++) {
      const row = rowObj(insureSheet.rows, r); if (!row || isRowEmpty(row)) continue;
      const model = cellText(getRaw(row,cModel)); const variant = cellText(getRaw(row,cVariant)); const lot = cellText(getRaw(row,cLot));
      if (model) currentModel = model;
      if (!variant && !lot) continue;
      const rawSub = getRaw(row,cSub);
      insurance.push({ rowNumber:r, lotCode: lot || null, modelName: variant || currentModel || model, insuranceCost: pickUnitPrice(getRaw(row,cCost)), subsidy: pickUnitPrice(rawSub), isNoSubsidy: isNoIncentiveText(rawSub) || isDashOrNa(rawSub) || (!hasMeaningfulValue(rawSub) && rawSub !== 0) });
    }
  }

  const cifs: ParsedCif[] = [];
  if (cifSheet.rows.length) {
    const hr = detectHeaderRow(cifSheet.rows, ["variant","cif","lot"]) > 0 ? detectHeaderRow(cifSheet.rows, ["variant","cif","lot"]) : 5;
    const cModel = colByHeaderExact(cifSheet.rows, hr, ["model"]) || "C";
    const cVariant = colByHeaderExact(cifSheet.rows, hr, ["variant"]) || "F";
    const cLot = colByHeaderExact(cifSheet.rows, hr, ["lot code","lot"]) || "K";
    const cAmt = colByHeaderExact(cifSheet.rows, hr, ["cif","amount"]) || "M";
    let currentModel = "";
    for (let r = hr+1; r < cifSheet.rows.length; r++) {
      const row = rowObj(cifSheet.rows, r); if (!row || isRowEmpty(row)) continue;
      const model = cellText(getRaw(row,cModel)); const variant = cellText(getRaw(row,cVariant)); const lot = cellText(getRaw(row,cLot));
      if (model) currentModel = model;
      if (!variant && !lot) continue;
      const raw = getRaw(row,cAmt);
      cifs.push({ rowNumber:r, lotCode: lot || null, modelName: variant || currentModel || model, amount: toNum(raw), isNoIncentive: isNoIncentiveText(raw), raw: norm(raw) || null });
    }
  }

  const rebates: ParsedRebate[] = [];
  if (rebateSheet.rows.length) {
    const hr = detectHeaderRow(rebateSheet.rows, ["unit details","lot id","tmp rebate"]) > 0 ? detectHeaderRow(rebateSheet.rows, ["unit details","lot id","tmp rebate"]) : 4;
    const cModel = colByHeaderExact(rebateSheet.rows, hr, ["unit details","variant","model"]) || "C";
    const cLot = colByHeaderExact(rebateSheet.rows, hr, ["lot id","lot"]) || "D";
    const cDealer = colByHeaderExact(rebateSheet.rows, hr, ["dlr","dealer"]) || "E";
    const cTmp = colByHeaderExact(rebateSheet.rows, hr, ["tmp rebate","tmp"]) || "F";
    const cTotal = colByHeaderExact(rebateSheet.rows, hr, ["total"]) || "G";
    for (let r = hr+1; r < rebateSheet.rows.length; r++) {
      const row = rowObj(rebateSheet.rows, r); if (!row || isRowEmpty(row)) continue;
      const model = cellText(getRaw(row,cModel)); const lot = cellText(getRaw(row,cLot));
      if (!model && !lot) continue;
      rebates.push({ rowNumber:r, lotCode: lot || null, modelName: model || lot, dealerAccount: toNum(getRaw(row,cDealer)), tmpRebate: toNum(getRaw(row,cTmp)), total: toNum(getRaw(row,cTotal)) });
    }
  }

  const bankRates: ParsedBankRate[] = [];
  if (bankSheet.rows.length) {
    if (!validateBankHeaders(bankSheet.rows)) {
      issues.push({ level:'error', sheet: bankSheet.name, message:'Unexpected Bank Rates header structure. Expected TERM/AOR/DI columns.', code:'bad_header' });
    }
    // Detect bank columns from header rows (row 3 bank names, row 4 AOR/DI labels). Fallback to known layout.
    const fixedPairs: Array<[string,string,string]> = [];
    const headerRow3 = rowObj(bankSheet.rows, 3);
    const headerRow4 = rowObj(bankSheet.rows, 4);
    const cols = Array.from(new Set([...Object.keys(headerRow3), ...Object.keys(headerRow4)])).filter(c=>c!=='__row').sort((a,b)=>a.length-b.length||a.localeCompare(b));
    for (let i=0;i<cols.length;i++) {
      const c = cols[i];
      const label = normKey(getRaw(headerRow4, c));
      if ((label === 'aor' || label.includes('aor'))) {
        let bankName = cellText(getRaw(headerRow3, c));
        if (!bankName) {
          // scan left for nearest non-empty row3 label
          for (let k=i-1;k>=0;k--) { const b=cellText(getRaw(headerRow3, cols[k])); if (b) { bankName=b; break; } }
        }
        let diCol: string | null = null;
        for (let j=i+1;j<cols.length && j<i+4;j++) {
          const l2 = normKey(getRaw(headerRow4, cols[j]));
          if (l2 === 'di' || l2.includes('di')) { diCol = cols[j]; break; }
        }
        fixedPairs.push([c, diCol || cols[i+1] || c, bankName || `Bank ${c}`]);
      }
    }
    if (fixedPairs.length === 0) {
      fixedPairs.push(["D","E","TFSPH"],["F","G","PNB"],["H","I","BPI"],["J","K","SECBANK"],["L","M","EASTWEST"],["N","O","BDO"],["P","Q","PSBANK"],["R","S","CBS"],["T","U","STERLING BANK"],["V","W","BMI"],["X","Y","BOC"],["Z","AA","RCBC"],["AB","AC","PBB"],["AD","AE","MAYBANK"],["AF","AG","RCBC SAVINGS"],["AH","AI","CHINABANK"],["AJ","AK","UCPB"],["AL","AM","DBP"]);
    }

    // build available columns from row 4 headers so we don't hardcode beyond structure; but keep fixed map as primary since workbook uses merged headers.
    for (let r=2; r<bankSheet.rows.length; r++) {
      const row = rowObj(bankSheet.rows, r); if (!row || isRowEmpty(row)) continue;

      let term = toNum(row["C"] ?? row["B"] ?? row["A"]);
      // if C resolved to a shared-string label (e.g. index collision), try B/A numeric-only fallback
      if (term == null || term < 6 || term > 120 || Math.abs(term-Math.round(term))>0.001) {
        const rawC = row["C"]; const rawB = row["B"]; const rawA = row["A"];
        for (const cand of [rawC, rawB, rawA]) {
          const n = toNum(cand);
          if (n != null && n >= 6 && n <= 120 && Math.abs(n-Math.round(n))<=0.001) { term = n; break; }
        }
      }
      if (term == null || term < 6 || term > 120 || Math.abs(term-Math.round(term))>0.001) continue;
      for (const [ac,dc,bank] of fixedPairs) {
        const rawAor = getRaw(row,ac); const rawDi = getRaw(row,dc);
        if (!hasMeaningfulValue(rawAor) && !hasMeaningfulValue(rawDi)) continue;
        const aor = toNum(rawAor);
        const di = toNum(rawDi);
        const missing: string[] = [];
        // explicit 0 is valid; missing means blank/dash/NA/error/unparseable
        if (aor == null) missing.push("aor");
        if (di == null) missing.push("total_di_si");
        const isAvailable = aor != null && di != null;
        bankRates.push({ rowNumber:r, bankName: bank, termMonths: Math.round(term), aorPercent: aor, totalDiSiPercent: di, isAvailable, missingFields: missing });
      }
    }
  }

  // Consolidation/conflict detection
  function consolidate<T>(items: T[], keyFn: (t:T)=>string, merge: (a:T,b:T)=>{item:T; conflict?:string}, sheet: string) {
    const map = new Map<string,T>();
    for (const it of items) {
      const k = keyFn(it); if (!k) continue;
      const prev = map.get(k);
      if (!prev) { map.set(k,it); continue; }
      const res = merge(prev,it); map.set(k,res.item);
      const itemAny = res.item as unknown as { rowNumber?: number; variant?: string; modelName?: string };
      if (res.conflict) { conflictingReferences++; issues.push({level:"error", sheet, row: itemAny.rowNumber, vehicle: itemAny.variant || itemAny.modelName, message:res.conflict, code:'conflict'}); }
      else { consolidatedDuplicates++; }
    }
    return [...map.values()];
  }
  const unitKey = (u: ParsedUnit) => `${normalizeVariantKey(u.variant)}|${normKey(u.lotCode||'')}`;
  const refKey = (r: {lotCode:string|null; modelName:string; rowNumber:number}) => {
    const lot = normKey(r.lotCode||'');
    const name = normalizeVariantKey(r.modelName);
    return `${name}|${lot}`; // never lot-only
  };

  const unitsC = consolidate(units, unitKey, (a,b)=> {
    const same = a.srp===b.srp && a.dealerPrice===b.dealerPrice && a.lto===b.lto && a.tint===b.tint && a.seatCover===b.seatCover && a.extendedWarranty===b.extendedWarranty && a.pdiGasPms===b.pdiGasPms && a.commission===b.commission && a.modelGroup===b.modelGroup;
    if (same) return { item: a.rowNumber <= b.rowNumber ? a : b };
    return { item: a, conflict:`Conflicting duplicate unit ${a.variant} (${a.lotCode||'no lot'}) rows ${a.rowNumber}/${b.rowNumber}. Kept first; review required.` };
  }, unitSheet.name);

  const insC = consolidate(insurance, refKey, (a,b)=>{
    const same = a.insuranceCost===b.insuranceCost && a.subsidy===b.subsidy && a.isNoSubsidy===b.isNoSubsidy;
    if (same) return { item: a };
    return { item: a, conflict:`Conflicting insurance rows for ${a.modelName} (${a.lotCode||'no lot'}) rows ${a.rowNumber}/${b.rowNumber}.` };
  }, insureSheet.name);
  const cifsC = consolidate(cifs, refKey, (a,b)=>{
    const same = a.amount===b.amount && a.isNoIncentive===b.isNoIncentive;
    if (same) return { item: (a.amount!=null||a.isNoIncentive)?a:b };
    return { item: a, conflict:`Conflicting CIF rows for ${a.modelName} (${a.lotCode||'no lot'}) rows ${a.rowNumber}/${b.rowNumber}.` };
  }, cifSheet.name);
  const rebatesC = consolidate(rebates, refKey, (a,b)=>{
    const same = a.total===b.total && a.dealerAccount===b.dealerAccount && a.tmpRebate===b.tmpRebate;
    if (same) return { item: a.total!=null?a:b };
    return { item: a, conflict:`Conflicting rebate rows for ${a.modelName} (${a.lotCode||'no lot'}) rows ${a.rowNumber}/${b.rowNumber}.` };
  }, rebateSheet.name);
  const bankC = consolidate(bankRates, i => `${normKey(i.bankName)}|${i.termMonths}`, (a,b)=>{
    const same = a.aorPercent===b.aorPercent && a.totalDiSiPercent===b.totalDiSiPercent;
    if (same) return { item: a };
    return { item: a, conflict:`Conflicting bank rate ${a.bankName} ${a.termMonths}m rows ${a.rowNumber}/${b.rowNumber}.` };
  }, bankSheet.name);

  for (const b of bankC) {
    if (!b.isAvailable) issues.push({level:"warning", sheet: bankSheet.name, row:b.rowNumber, vehicle:`${b.bankName} ${b.termMonths}m`, field: b.missingFields.join(',')||'rate', message:`Bank rate unavailable ${b.bankName} ${b.termMonths}m: missing ${b.missingFields.join(', ') || 'required rate'}.`, code:'bank_rate_unavailable'});
  }
  if (unitsC.length===0) issues.push({level:"error",sheet:unitSheet.name,message:"No valid unit rows parsed.", code:'no_units'});
  if (bankC.length===0) issues.push({level:"error",sheet:bankSheet.name,message:"No valid bank rate rows parsed.", code:'no_bank_rates'});

  const structuralErrors = issues.filter(i=>i.level==='error' && (i.code==='sheet_missing'||i.code==='bad_header'||i.code==='no_units'||i.code==='no_bank_rates'||i.code==='bad_number')).length;
  const validUnits = unitsC.filter(u=>u.isAvailableForCosting).length;
  const incompleteUnits = unitsC.filter(u=>!u.isAvailableForCosting).length;
  const missingGroupUnits = unitsC.filter(u=>u.modelGroup==null).length;
  const autoGroupedUnits = unitsC.filter(u=>u.modelGroup!=null).length;
  const validBankRates = bankC.filter(b=>b.isAvailable).length;
  const unavailableBankRates = bankC.filter(b=>!b.isAvailable).length;

  return {
    units: unitsC,
    insurance: insC,
    cifs: cifsC,
    rebates: rebatesC,
    bankRates: bankC,
    issues,
    summary: { totalUnits: unitsC.length, validUnits, incompleteUnits, validBankRates, unavailableBankRates, autoGroupedUnits, missingGroupUnits, consolidatedDuplicates, conflictingReferences, structuralErrors }
  };
}
