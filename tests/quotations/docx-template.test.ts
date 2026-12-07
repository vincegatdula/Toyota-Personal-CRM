import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import JSZip from "jszip";
import { renderDocxTemplate } from "../../lib/quotations/docx-template";

test("renderDocxTemplate replaces placeholders in cash template", async () => {
  const template = fs.readFileSync("lib/quotations/templates/cash-template.docx");
  const out = await renderDocxTemplate(template, {
    DATE: "January 01, 2026",
    CUSTOMER_NAME: "JUAN DELA CRUZ",
    MODEL_YEAR: "2027",
    MAKE: "TOYOTA",
    VARIANT: "SAMPLE VARIANT",
    UNIT_PRICE: "1,000,000.00",
    LTO_YEARS: "3",
    LTO_AMOUNT: "10,000.00",
    INSURANCE_TEXT: "FREE",
    DISCOUNT_TEXT: "(5,000.00)",
    TOTAL_PRICE: "1,005,000.00",
    MP_NAME: "TEST MP",
    MP_TITLE: "Marketing Professional",
    MP_PHONE: "09170000000",
    MP_EMAIL: "test@example.com",
  });
  const zip = await JSZip.loadAsync(out);
  const xml = await zip.file("word/document.xml")!.async("string");
  assert.match(xml, /JUAN DELA CRUZ/);
  assert.match(xml, /SAMPLE VARIANT/);
  assert.match(xml, /1,000,000.00/);
  assert.doesNotMatch(xml, /ORIGINAL_SAMPLE_CUSTOMER_NAME|ORIGINAL_SAMPLE_EMAIL|ORIGINAL_SAMPLE_PHONE/i);
});
