import { describe, expect, it } from "vitest";
import { zahlungszielNeuerVorlage } from "./zahlungsziel-vorlage.ts";

describe("zahlungszielNeuerVorlage", () => {
  it("nimmt das Ziel des Kunden, sonst das der Firma, und ohne Kontakt nichts", () => {
    expect(zahlungszielNeuerVorlage({ paymentTermDays: 30 }, 14)).toBe(30);
    expect(zahlungszielNeuerVorlage({ paymentTermDays: null }, 14)).toBe(14);
    expect(zahlungszielNeuerVorlage({ paymentTermDays: 0 }, 14)).toBe(0);
    expect(zahlungszielNeuerVorlage(undefined, 14)).toBeNull();
  });
});
