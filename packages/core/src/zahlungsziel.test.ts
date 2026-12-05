import { describe, expect, it } from "vitest";
import { paymentTermDaysSchema, zahlungsVorgabe, ZAHLUNGSZIEL_MAX_TAGE } from "./zahlungsziel.ts";

const firma = {
  paymentTermDays: 14,
  skonto: [
    { days: 10, percent: 200 },
    { days: 30, percent: 100 },
  ],
};

describe("zahlungsVorgabe", () => {
  it("nimmt das Ziel des Kunden, sonst das aus den Firmendaten", () => {
    expect(zahlungsVorgabe(firma, { paymentTermDays: 30, skonto: null })).toMatchObject({ paymentTermDays: 30 });
    expect(zahlungsVorgabe(firma, { paymentTermDays: null, skonto: null }).paymentTermDays).toBe(14);
    expect(zahlungsVorgabe(firma, null).paymentTermDays).toBe(14);
    expect(zahlungsVorgabe(firma, undefined).paymentTermDays).toBe(14);
  });

  it("filtert das Skonto am entstandenen Ziel: eigenes oder das der Firma", () => {
    // Eigenes Skonto, Stufe über dem Kundenziel entfällt
    expect(zahlungsVorgabe(firma, { paymentTermDays: 20, skonto: [{ days: 10, percent: 200 }] }).skonto).toEqual([{ days: 10, percent: 200 }]);
    expect(
      zahlungsVorgabe(firma, {
        paymentTermDays: 20,
        skonto: [
          { days: 10, percent: 300 },
          { days: 30, percent: 100 },
        ],
      }).skonto,
    ).toEqual([{ days: 10, percent: 300 }]);
    // Kein eigenes Skonto: die Firma, gefiltert am Kundenziel
    expect(zahlungsVorgabe(firma, { paymentTermDays: 30, skonto: null }).skonto).toEqual([
      { days: 10, percent: 200 },
      { days: 30, percent: 100 },
    ]);
    expect(zahlungsVorgabe(firma, { paymentTermDays: 14, skonto: null }).skonto).toEqual([{ days: 10, percent: 200 }]);
    // Ziel 0: fällig am Rechnungsdatum, kein Skonto
    expect(zahlungsVorgabe(firma, { paymentTermDays: 0, skonto: [{ days: 10, percent: 200 }] }).skonto).toEqual([]);
  });

  it("behält drei Stufen, wenn das Kundenziel sie fasst", () => {
    const stufen = [
      { days: 14, percent: 300 },
      { days: 30, percent: 200 },
      { days: 45, percent: 100 },
    ];
    expect(zahlungsVorgabe({ paymentTermDays: 14, skonto: [] }, { paymentTermDays: 60, skonto: stufen }).skonto).toEqual(stufen);
  });
});

describe("paymentTermDaysSchema", () => {
  it("lässt 0, 1 und 120 zu und lehnt −1, 121 und 1,5 ab", () => {
    expect(ZAHLUNGSZIEL_MAX_TAGE).toBe(120);
    for (const tage of [0, 1, 120]) expect(paymentTermDaysSchema.safeParse(tage).success, String(tage)).toBe(true);
    for (const tage of [-1, 121, 1.5]) expect(paymentTermDaysSchema.safeParse(tage).success, String(tage)).toBe(false);
  });
});
