import type postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { weitereAngabenFeld } from "../../../components/ContactWeitereAngaben.tsx";
import { userClientError } from "../../errors.ts";
import { leeren, setupTestDb, testDatabaseUrl } from "../../test-db.ts";

/** Fehler des Servers zu Feldern in „Weitere Angaben“ (#1253): Das Formular klappt den Bereich dann auf */
describe.skipIf(!testDatabaseUrl)("Weitere Angaben am Kontakt: Fehler des Servers nennen das Feld", () => {
  let sql: postgres.Sql;
  let contacts: typeof import("./contacts.ts");
  const gueltig = {
    kundennummer: "",
    name: "Muster",
    strasse: "",
    plz: "",
    ort: "",
    land: "DE",
    email: "",
    ustId: "",
    iban: "",
    leitwegId: "",
    defaultFormat: null,
    isCustomer: true,
  };

  beforeAll(async () => {
    sql = await setupTestDb();
    contacts = await import("./contacts.ts");
  }, 30_000);

  afterAll(async () => {
    await sql?.end();
  });

  /** Der Fehler, den der Browser bekommt, wenn der Server die Eingabe ablehnt */
  function serverFehler(aenderung: Record<string, unknown>): Error {
    const ergebnis = contacts.contactSchema.safeParse({ ...gueltig, ...aenderung });
    expect(ergebnis.success).toBe(false);
    return userClientError(ergebnis.error)!;
  }

  it("Skonto: Frist und Satz außerhalb der Grenzen", () => {
    for (const skonto of [[{ days: 121, percent: 200 }], [{ days: 0, percent: 200 }], [{ days: 10, percent: 10_000 }], [{ days: 10, percent: 0 }]]) {
      expect(weitereAngabenFeld(serverFehler({ skonto })), JSON.stringify(skonto)).toBe("skonto");
    }
  });

  it("Leitweg-ID über 46 Zeichen", () => {
    const fehler = serverFehler({ leitwegId: "9".repeat(47) });
    expect(fehler.message).toBe("Leitweg-ID: höchstens 46 Zeichen");
    expect(weitereAngabenFeld(fehler)).toBe("leitwegId");
  });

  it("Unsere Lieferantennummer über 40 Zeichen", () => {
    const fehler = serverFehler({ unsereLieferantennummer: "7".repeat(41) });
    expect(fehler.message).toBe("Unsere Lieferantennummer: höchstens 40 Zeichen");
    expect(weitereAngabenFeld(fehler)).toBe("unsereLieferantennummer");
  });

  it("Stundensatz über 100.000 €, den der Browser durchlässt, und negativer Stundensatz", () => {
    const zuHoch = serverFehler({ hourlyRateCents: 100_000_01 });
    expect(zuHoch.message).toBe("Stundensatz: höchstens 100.000 €");
    expect(weitereAngabenFeld(zuHoch)).toBe("hourlyRateCents");
    expect(weitereAngabenFeld(serverFehler({ hourlyRateCents: -1 }))).toBe("hourlyRateCents");
  });

  it("Zahlungsziel: 121 abgelehnt, eigenes Skonto über dem Ziel abgelehnt, geerbtes erlaubt", () => {
    expect(weitereAngabenFeld(serverFehler({ paymentTermDays: 121 }))).toBe("paymentTermDays");
    expect(weitereAngabenFeld(serverFehler({ paymentTermDays: 1.5 }))).toBe("paymentTermDays");
    const zuLang = serverFehler({ paymentTermDays: 20, skonto: [{ days: 30, percent: 200 }] });
    expect(zuLang.message).toBe("Die Skontofrist von 30 Tagen ist länger als das Zahlungsziel von 20 Tagen.");
    expect(weitereAngabenFeld(zuLang)).toBe("skonto");
    expect(contacts.contactSchema.safeParse({ ...gueltig, paymentTermDays: 7, skonto: null }).success).toBe(true);
    expect(contacts.contactSchema.safeParse({ ...gueltig, paymentTermDays: 0 }).success).toBe(true);
    expect(contacts.contactSchema.safeParse({ ...gueltig, paymentTermDays: 120 }).success).toBe(true);
  });

  it("speichert ein Zahlungsziel, leert es auf null und lässt ein Speichern ohne das Feld stehen", async () => {
    await leeren(sql)`truncate contact_versions, contacts, company cascade`;
    await sql`insert into company (id, name, payment_term_days, skonto) values (1, 'Testfirma', 14, ${JSON.stringify([{ days: 14, percent: 200 }])}::jsonb)`;
    const angelegt = await contacts.createContact("test-user", { ...gueltig, name: "Mit Ziel", paymentTermDays: 30 });
    expect(angelegt.paymentTermDays).toBe(30);
    const geleert = await contacts.updateContact("test-user", angelegt.id, { ...gueltig, name: "Mit Ziel", paymentTermDays: null });
    expect(geleert.paymentTermDays).toBeNull();
    const bleibt = await contacts.createContact("test-user", { ...gueltig, name: "Bleibt", paymentTermDays: 30 });
    const { paymentTermDays: _weg, ...ohneZiel } = { ...gueltig, name: "Bleibt", paymentTermDays: 30 as number | null };
    await contacts.updateContact("test-user", bleibt.id, ohneZiel);
    expect(await sql`select payment_term_days from contacts where id = ${bleibt.id}`).toEqual([{ payment_term_days: 30 }]);
    // Geerbtes Skonto der Firma ist länger als das eigene Ziel: kein Speicherfehler, die Rechnung filtert
    const nurSkonto = await contacts.createContact("test-user", {
      ...gueltig,
      name: "Nur Skonto",
      paymentTermDays: null,
      skonto: [{ days: 20, percent: 200 }],
    });
    expect(nurSkonto).toMatchObject({ paymentTermDays: null, skonto: [{ days: 20, percent: 200 }] });
    const geerbt = await contacts.createContact("test-user", { ...gueltig, name: "Geerbt", paymentTermDays: 7, skonto: null });
    expect(geerbt).toMatchObject({ paymentTermDays: 7, skonto: null });
  });

  it("der Check der Spalte lässt 0, 120 und null zu und lehnt 121 ab", async () => {
    await leeren(sql)`truncate contact_versions, contacts cascade`;
    await sql`insert into contacts (name, payment_term_days) values ('Null', null), ('Rand', 0), ('Max', 120)`;
    await expect(sql`insert into contacts (name, payment_term_days) values ('Zu lang', 121)`).rejects.toThrow(/contacts_payment_term_days_bereich/);
  });

  it("Debitor und Kreditor außerhalb des Bereichs", () => {
    expect(weitereAngabenFeld(serverFehler({ debitorNr: 5 }))).toBe("debitorNr");
    expect(weitereAngabenFeld(serverFehler({ kreditorNr: 5 }))).toBe("kreditorNr");
  });

  it("eine vergebene Nummer nennt das Feld, auch wenn der andere Kontakt wie ein Stichwort heißt", async () => {
    await leeren(sql)`truncate contact_versions, contacts, company cascade`;
    await sql`insert into company (id, name) values (1, 'Testfirma')`;
    await contacts.createContact("test-user", { ...gueltig, name: "Debitor Müller GmbH", kreditorNr: 70087 });
    const doppelt = await contacts
      .createContact("test-user", { ...gueltig, name: "Zweiter" })
      .then(() => contacts.createContact("test-user", { ...gueltig, name: "Dritter", kreditorNr: 70087 }))
      .catch((error: unknown) => error);
    expect((doppelt as Error).message).toContain("Kreditor 70087 hat schon „Debitor Müller GmbH“");
    expect(weitereAngabenFeld(userClientError(doppelt)!)).toBe("kreditorNr");
    // Eine Nummer außerhalb des Bereichs, die erst der Server prüft (clean), nennt ebenfalls das Feld
    const ausserhalb = await contacts.createContact("test-user", { ...gueltig, name: "Vierter", debitorNr: 5 }).catch((error: unknown) => error);
    expect(weitereAngabenFeld(userClientError(ausserhalb)!)).toBe("debitorNr");
  });
});

/** Das Schema allein, ohne Datenbank: Die Grenze der Nummer beim Kunden liegt bei genau 40 Zeichen */
describe("Unsere Lieferantennummer im Schema (#1253)", () => {
  const kontakt = {
    kundennummer: "",
    name: "Muster",
    strasse: "",
    plz: "",
    ort: "",
    land: "DE",
    email: "",
    ustId: "",
    iban: "",
    leitwegId: "",
    defaultFormat: null,
  };

  it("40 Zeichen gehen, 41 nennen das Feld und die Grenze", async () => {
    // contacts.ts liest beim Laden die Umgebung; ohne Testdatenbank genügen Platzhalter, es verbindet sich nichts
    for (const [name, wert] of Object.entries({
      DATABASE_URL: "postgres://haben@127.0.0.1:1/schema",
      BETTER_AUTH_SECRET: "s".repeat(32),
      BETTER_AUTH_URL: "http://localhost:3000",
      HABEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    }))
      if (!process.env[name]) vi.stubEnv(name, wert);
    const { contactSchema } = await import("./contacts.ts");
    expect(contactSchema.safeParse({ ...kontakt, unsereLieferantennummer: "7".repeat(40) }).success).toBe(true);
    const fehler = userClientError(contactSchema.safeParse({ ...kontakt, unsereLieferantennummer: "7".repeat(41) }).error!)!;
    expect(fehler.message).toBe("Unsere Lieferantennummer: höchstens 40 Zeichen");
    expect(weitereAngabenFeld(fehler)).toBe("unsereLieferantennummer");
  });
});
