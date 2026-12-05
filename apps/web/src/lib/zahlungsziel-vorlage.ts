import { zahlungsVorgabe } from "@haben/core";

/** Ziel einer neuen Vorlage: das des Kunden, sonst das der Firma. null, wenn kein Kontakt gewählt ist. */
export function zahlungszielNeuerVorlage(contact: { paymentTermDays: number | null } | undefined, companyPaymentTermDays: number): number | null {
  if (!contact) return null;
  return zahlungsVorgabe({ paymentTermDays: companyPaymentTermDays, skonto: [] }, { paymentTermDays: contact.paymentTermDays, skonto: null }).paymentTermDays;
}
