export type RefVehicle = {
  id: string;
  lot_code?: string | null;
  model_name?: string | null;
  variant?: string | null;
  srp?: number | null;
  dealer_price?: number | null;
  model_group?: number | null;
  lto?: number | null;
  metadata?: Record<string, unknown> | null;
};

export function normVehicleText(v: unknown) {
  return String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STRIP_TOKENS = new Set(["toyota", "fmc", "imp", "my", "bmc", "mlm", "mc"]);

export function normalizeVehicleName(v: unknown) {
  const tokens = normVehicleText(v).split(" ").filter(Boolean);
  const stripped = tokens.filter((t) => !STRIP_TOKENS.has(t));
  return (stripped.length ? stripped : tokens).join(" ");
}

export function vehicleLabel(v: RefVehicle) {
  const base = String(v.variant || v.model_name || "").trim();
  const lot = String(v.lot_code || "").trim();
  return lot ? `${base} (${lot})` : base;
}

export function vehicleIsAvailable(v: RefVehicle) {
  const meta = (v.metadata || {}) as Record<string, unknown>;
  if (meta.is_available_for_costing === false) return false;
  return v.srp != null && v.dealer_price != null;
}

export function scoreVehicleMatch(query: string, v: RefVehicle) {
  const qRaw = normVehicleText(query);
  const q = normalizeVehicleName(query);
  if (!q) return 0;
  const name = String(v.variant || v.model_name || "");
  const lot = String(v.lot_code || "");
  const n = normalizeVehicleName(name);
  const lotNorm = normVehicleText(lot);
  if (!n && !lotNorm) return -1;
  if (qRaw && lotNorm && qRaw === lotNorm) return 1000;
  if (q && n === q) return 900;
  if (q && n.startsWith(q)) return 800;
  if (q && q.startsWith(n) && n.length >= 8) return 750;
  if (q && n.includes(q)) return 700;
  if (q && q.includes(n) && n.length >= 8) return 650;
  // token overlap
  const qTokens = q.split(" ").filter(Boolean);
  const nTokens = new Set(n.split(" ").filter(Boolean));
  if (qTokens.length === 0) return 0;
  let hit = 0;
  for (const t of qTokens) if (nTokens.has(t)) hit++;
  if (hit === 0) return 0;
  return 200 + (hit / qTokens.length) * 100 + Math.min(n.length, 60) * 0.1;
}

export function matchVehicles(query: string, vehicles: RefVehicle[], limit = 30) {
  const q = normalizeVehicleName(query);
  if (!q) return vehicles.slice(0, limit).map((vehicle) => ({ vehicle, score: 0 }));
  return vehicles
    .map((vehicle) => ({ vehicle, score: scoreVehicleMatch(query, vehicle) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || String(a.vehicle.variant || a.vehicle.model_name || "").localeCompare(String(b.vehicle.variant || b.vehicle.model_name || "")))
    .slice(0, limit);
}

export function resolveVehicleSelection(query: string, vehicles: RefVehicle[]) {
  const matches = matchVehicles(query, vehicles, 20);
  const q = normalizeVehicleName(query);
  if (!q) return { kind: "none" as const, matches: [] as RefVehicle[] };
  if (matches.length === 0) return { kind: "none" as const, matches: [] as RefVehicle[] };
  const top = matches[0];
  const exactMatches = matches.filter((m) => normalizeVehicleName(m.vehicle.variant || m.vehicle.model_name) === q);

  if (exactMatches.length === 1) {
    return { kind: "exact" as const, vehicle: exactMatches[0].vehicle, matches: matches.map((m) => m.vehicle) };
  }
  if (exactMatches.length > 1) {
    return { kind: "ambiguous" as const, matches: matches.map((m) => m.vehicle) };
  }
  if (matches.length === 1 && top.score >= 650) {
    return { kind: "exact" as const, vehicle: top.vehicle, matches: [top.vehicle] };
  }
  // Conservative: do not auto-pick family/partial names when multiple variants match.
  return { kind: "ambiguous" as const, matches: matches.map((m) => m.vehicle) };
}
