import test from "node:test";
import assert from "node:assert/strict";
import { matchVehicles, normalizeVehicleName, resolveVehicleSelection } from "../../lib/costing/vehicle-match";

const vehicles = [
  { id: "a15g", lot_code: "A1-001", model_name: "AVANZA", variant: "IMP AVANZA 1.5 G CVT", srp: 1100000, dealer_price: 1000000, model_group: 1 },
  { id: "a13e", lot_code: "A1-002", model_name: "AVANZA", variant: "IMP AVANZA 1.3 E CVT", srp: 900000, dealer_price: 820000, model_group: 1 },
  { id: "wigo", lot_code: "W1-001", model_name: "WIGO", variant: "FMC WIGO 1.0 G CVT", srp: 735000, dealer_price: 676000, model_group: 1 },
];

test("normalizeVehicleName strips manufacturer/workbook prefixes", () => {
  assert.equal(normalizeVehicleName("TOYOTA AVANZA 1.5 G CVT"), "avanza 1 5 g cvt");
  assert.equal(normalizeVehicleName("IMP AVANZA 1.5 G CVT"), "avanza 1 5 g cvt");
});

test("resolveVehicleSelection auto-matches prospect name with TOYOTA prefix to published IMP variant", () => {
  const res = resolveVehicleSelection("TOYOTA AVANZA 1.5 G CVT", vehicles);
  assert.equal(res.kind, "exact");
  assert.equal(res.vehicle?.id, "a15g");
});

test("resolveVehicleSelection returns ambiguous when model family matches multiple variants", () => {
  const res = resolveVehicleSelection("TOYOTA AVANZA", vehicles);
  assert.equal(res.kind, "ambiguous");
  assert.ok(res.matches.length >= 2);
});

test("matchVehicles does not return unrelated models", () => {
  const res = matchVehicles("AVANZA 1.5 G CVT", vehicles);
  assert.equal(res[0]?.vehicle.id, "a15g");
  assert.ok(!res.some((r) => r.vehicle.id === "wigo" && r.score > 500));
});
