import JSZip from "jszip";

function escapeXml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Replace {{PLACEHOLDER}} tokens in word/document.xml even when split across runs.
 * Works for simple text placeholders.
 */
export async function renderDocxTemplate(templateBytes: Buffer | Uint8Array | ArrayBuffer, values: Record<string, string>): Promise<Buffer> {
  const zip = await JSZip.loadAsync(templateBytes);
  const docFile = zip.file("word/document.xml");
  if (!docFile) throw new Error("Invalid DOCX template: missing word/document.xml");
  const xml = await docFile.async("string");

  // Normalize: merge adjacent <w:t> tags inside same run by removing intervening tags? Simpler: replace on a flattened view.
  // Build flattened text of all <w:t ...>...</w:t> segments.
  const segments: { start: number; end: number; text: string; openEnd: number; closeStart: number }[] = [];
  const re = /<w:t([^>]*)>([\s\S]*?)<\/w:t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const full = m[0];
    const inner = m[2];
    const openEnd = m.index + full.indexOf(">") + 1;
    const closeStart = m.index + full.length - "</w:t>".length;
    segments.push({ start: m.index, end: m.index + full.length, text: inner, openEnd, closeStart });
  }

  // Flatten
  let flat = "";
  const map: { segIndex: number; offsetInSeg: number }[] = []; // per char in flat -> segment/offset
  for (let si = 0; si < segments.length; si++) {
    const t = segments[si].text;
    for (let i = 0; i < t.length; i++) {
      map.push({ segIndex: si, offsetInSeg: i });
      flat += t[i];
    }
  }

  // Perform replacements on flat by building output over segments.
  // We'll do replacements by finding tokens in flat and then mutating segment texts via an array of chars per segment.
  const segChars = segments.map((s) => s.text.split(""));
  // Replace longer keys first
  const keys = Object.keys(values).sort((a, b) => b.length - a.length);
  // Find all non-overlapping matches
  type Match = { start: number; end: number; value: string };
  const matches: Match[] = [];
  const taken = new Array(flat.length).fill(false);
  for (const key of keys) {
    const needle = `{{${key}}}`;
    let pos = 0;
    while (true) {
      const idx = flat.indexOf(needle, pos);
      if (idx === -1) break;
      pos = idx + 1;
      let overlap = false;
      for (let i = idx; i < idx + needle.length; i++) if (taken[i]) { overlap = true; break; }
      if (overlap) continue;
      for (let i = idx; i < idx + needle.length; i++) taken[i] = true;
      matches.push({ start: idx, end: idx + needle.length, value: values[key] ?? "" });
    }
  }
  // Apply matches from right to left
  matches.sort((a, b) => b.start - a.start);
  for (const match of matches) {
    const safe = String(match.value ?? "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/\r\n/g, "\n");
    const parts = safe.split("\n");
    const xmlParts: string[] = [];
    for (let pi = 0; pi < parts.length; pi++) {
      if (pi > 0) xmlParts.push("</w:t><w:br/><w:t xml:space=\"preserve\">");
      xmlParts.push(escapeXml(parts[pi]));
    }
    const repl = xmlParts.join("");
    // clear chars in range
    for (let i = match.start; i < match.end; i++) {
      const loc = map[i];
      segChars[loc.segIndex][loc.offsetInSeg] = "";
    }
    // put replacement at start location
    const startLoc = map[match.start];
    segChars[startLoc.segIndex][startLoc.offsetInSeg] = repl + (segChars[startLoc.segIndex][startLoc.offsetInSeg] || "");
  }

  // Rebuild xml
  let out = "";
  let last = 0;
  for (let si = 0; si < segments.length; si++) {
    const seg = segments[si];
    out += xml.slice(last, seg.openEnd);
    out += segChars[si].join("");
    out += xml.slice(seg.closeStart, seg.end);
    last = seg.end;
  }
  out += xml.slice(last);

  zip.file("word/document.xml", out);
  const bytes = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return Buffer.from(bytes);
}
