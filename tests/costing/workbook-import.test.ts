import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseCostingWorkbook } from "../../lib/costing/workbook";

test("parseCostingWorkbook parses key sheets and flags missing rates", async () => {
  const path = "references/Shared_Costing.xlsx";
  if (!fs.existsSync(path)) {
    // Local confidential workbook not present in this environment.
    return;
  }
  const buf = fs.readFileSync(path);
  const parsed = await parseCostingWorkbook(buf);
  assert.ok(parsed.units.length > 50);
  assert.ok(parsed.bankRates.length >= 5);
  assert.ok(parsed.insurance.length > 10);
  assert.ok(parsed.cifs.length > 10);
  assert.ok(parsed.rebates.length > 10);
  // Basic structural sanity (no confidential values asserted)
  const anyUnit = parsed.units.find((u) => (u.srp ?? 0) > 0 && (u.dealerPrice ?? 0) > 0);
  assert.ok(anyUnit, "expected at least one unit with SRP and dealer price");
  // bank rates should include unavailable entries when missing
  const hasUnavailable = parsed.bankRates.some((r) => !r.isAvailable);
  assert.ok(hasUnavailable || parsed.bankRates.every((r) => r.aorPercent != null));
});
