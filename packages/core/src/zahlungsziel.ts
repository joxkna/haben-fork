import { z } from "zod";
import { formatPercent, sortSkonto, type SkontoStufe } from "./skonto.ts";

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

/**
 * Hinweis, kein Fehler: eigenes Skonto, aber kein eigenes Zahlungsziel, und eine Stufe ist länger als das Ziel aus
 * den Firmendaten. Speichern bleibt erlaubt. Auf der Rechnung entfällt die Stufe, solange das Ziel der Rechnung kürzer ist.
 */
export function skontoHinweisOhneZiel(
  companyPaymentTermDays: number,
  contact: { paymentTermDays: number | null; skonto: readonly SkontoStufe[] | null },
): string | null {
  if (contact.paymentTermDays != null || contact.skonto == null) return null;
  const zuLang = sortSkonto(contact.skonto).filter((s) => s.days > companyPaymentTermDays);
  const erste = zuLang[0];
  if (!erste) return null;
  const liste = zuLang.map((s) => `${formatPercent(s.percent)} in ${s.days} ${s.days === 1 ? "Tag" : "Tagen"}`).join(" und ");
  const ab = zuLang.reduce((max, s) => Math.max(max, s.days), erste.days);
  const eine = zuLang.length === 1;
  return `${eine ? "Die Stufe" : "Die Stufen"} ${liste} ${eine ? "gilt" : "gelten"} nur bei einem Zahlungsziel ab ${ab} ${ab === 1 ? "Tag" : "Tagen"}. Trage dafür ein Zahlungsziel ein.`;
}
