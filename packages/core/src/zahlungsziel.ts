import { z } from "zod";
import { sortSkonto, type SkontoStufe } from "./skonto.ts";

/** Ganzes Zahlungsziel in Tagen ab dem Rechnungsdatum; 0 heißt fällig am Rechnungsdatum */
export const ZAHLUNGSZIEL_MAX_TAGE = 120;

/** 0 bis 120 ganze Tage: dieselbe Grenze in Firmendaten, Entwurf, Dauerrechnung und Kontakt */
export const paymentTermDaysSchema = z.number().int().min(0).max(ZAHLUNGSZIEL_MAX_TAGE);

/**
 * Zahlungsziel und Skonto einer neuen Rechnung. Das Ziel kommt vom Kunden, sonst aus den Firmendaten. Das Skonto ebenso,
 * nur mit Fristen bis zu diesem Ziel; danach gibt es keins. Ohne Kontakt gelten die Firmendaten.
 */
export function zahlungsVorgabe<S extends SkontoStufe>(
  company: { paymentTermDays: number; skonto: readonly S[] },
  contact: { paymentTermDays: number | null; skonto: readonly S[] | null } | null | undefined,
): { paymentTermDays: number; skonto: S[] } {
  const paymentTermDays = contact?.paymentTermDays ?? company.paymentTermDays;
  return {
    paymentTermDays,
    skonto: sortSkonto(contact?.skonto ?? company.skonto).filter((s) => s.days <= paymentTermDays),
  };
}
