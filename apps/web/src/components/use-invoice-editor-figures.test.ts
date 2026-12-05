import { describe, expect, it } from "vitest";
import { vorgabeBeimKunden } from "./use-invoice-editor-figures.ts";

const firma = {
  paymentTermDays: 14,
  skonto: [
    { days: 10, percent: 200 },
    { days: 30, percent: 100 },
  ],
};

describe("vorgabeBeimKunden", () => {
  it("setzt bei einer Rechnung das Ziel des Kunden und filtert das Skonto daran", () => {
    expect(vorgabeBeimKunden("rechnung", firma, { paymentTermDays: 30, skonto: [{ days: 10, percent: 200 }] })).toEqual({
      paymentTermDays: 30,
      skonto: [{ days: 10, percent: 200 }],
    });
    // Firmenziel 14 ist keine Obergrenze: die Stufe 20 Tage bleibt am Kundenziel 30
    expect(vorgabeBeimKunden("rechnung", firma, { paymentTermDays: 30, skonto: [{ days: 20, percent: 200 }] })).toEqual({
      paymentTermDays: 30,
      skonto: [{ days: 20, percent: 200 }],
    });
    // Wechsel auf einen Kunden ohne eigenes Ziel: zurück auf die Firma, Skonto daran
    expect(vorgabeBeimKunden("rechnung", firma, { paymentTermDays: null, skonto: null })).toEqual({
      paymentTermDays: 14,
      skonto: [{ days: 10, percent: 200 }],
    });
    expect(vorgabeBeimKunden("rechnung", firma, { paymentTermDays: 0, skonto: null })!.skonto).toEqual([]);
  });

  it("lässt ein Angebot unberührt", () => {
    expect(vorgabeBeimKunden("angebot", firma, { paymentTermDays: 30, skonto: null })).toBeNull();
  });
});
