import { describe, expect, it } from "vitest";
import { applicaBozze, numeroDaBozza, testoMisura } from "../bozzeMisure";

describe("tasti accettati in un campo di misura", () => {
  /** Come si scrive davvero: un tasto alla volta, quelli rifiutati si perdono. */
  const digita = (tasti: string, opzioni?: Parameters<typeof testoMisura>[1]) =>
    [...tasti].reduce((testo, tasto) => testoMisura(testo + tasto, opzioni) ?? testo, "");
  const valore = (tasti: string, opzioni?: Parameters<typeof testoMisura>[1]) =>
    numeroDaBozza(digita(tasti, opzioni));

  it("in un campo di interi la virgola non attacca le cifre fra loro", () => {
    // 69,6 di LDL diventava 696, 12,5 di ferritina 125.
    expect(valore("69,6", { interi: true })).toBe(69.6);
    expect(valore("69.6", { interi: true })).toBe(69.6);
    expect(valore("12,5", { interi: true })).toBe(12.5);
    // 1,8 mmol/L di LDL diventava 18 mg/dL, e l'avviso sull'unita' non usciva.
    expect(valore("1,8", { interi: true })).toBe(1.8);
  });

  it("in un campo di interi il punto delle migliaia si toglie", () => {
    expect(valore("245.000", { interi: true })).toBe(245000);
    expect(valore("1.250.000", { interi: true })).toBe(1250000);
    expect(testoMisura("1.250,5", { interi: true })).toBe("1250,5");
    // Dove i decimali sono normali il punto resta un decimale: creatinina 1.250.
    expect(valore("1.250")).toBe(1.25);
  });

  it("il meno passa solo davanti, e solo dove serve", () => {
    expect(valore("-30", { interi: true, negativi: true })).toBe(-30);
    expect(digita("30-", { interi: true, negativi: true })).toBe("30");
    expect(digita("-30", { interi: true })).toBe("30");
  });

  it("le misure dell'eco tengono una cifra decimale", () => {
    expect(digita("45,25", { unaCifra: true })).toBe("45,2");
  });

  it("lettere e secondo separatore si ignorano", () => {
    expect(digita("6a9", { interi: true })).toBe("69");
    expect(digita("1,2,3")).toBe("1,23");
  });
});

describe("numero digitato in un campo di misura", () => {
  it("legge la virgola decimale", () => {
    expect(numeroDaBozza("0,9")).toBe(0.9);
    expect(numeroDaBozza(" 5 ")).toBe(5);
    expect(numeroDaBozza("1,")).toBe(1);
  });

  it("un campo vuoto o illeggibile non vale zero", () => {
    expect(numeroDaBozza("")).toBeUndefined();
    expect(numeroDaBozza(",")).toBeUndefined();
    expect(numeroDaBozza("abc")).toBeUndefined();
  });
});

describe("bozze riportate nella visita al salvataggio", () => {
  const PERCORSI: Record<string, string> = {
    "eco.mitmed": "ecocardiogramma.gradienteMitralicoMedio",
    "eco.ava": "ecocardiogramma.areaValvolareAortica",
  };
  const percorso = (chiave: string) => PERCORSI[chiave];

  it("salva l'ultimo valore digitato senza uscire dal campo", () => {
    // Il caso trovato alla prova: 5 scritto nel gradiente mitralico e subito
    // "Salva Visita", con l'AVA gia' confermata. Il 5 andava perso.
    const visita = { ecocardiogramma: { areaValvolareAortica: 0.9 } };
    const fuori = applicaBozze(visita, { "eco.mitmed": "5" }, percorso);
    expect(fuori.ecocardiogramma).toEqual({
      areaValvolareAortica: 0.9,
      gradienteMitralicoMedio: 5,
    });
  });

  it("un campo svuotato si salva vuoto", () => {
    const visita = { ecocardiogramma: { areaValvolareAortica: 0.9 } };
    const fuori = applicaBozze(visita, { "eco.ava": "" }, percorso);
    expect(fuori.ecocardiogramma.areaValvolareAortica).toBeUndefined();
  });

  it("ignora le bozze chiuse e le chiavi senza percorso", () => {
    const visita = { ecocardiogramma: { areaValvolareAortica: 0.9 } };
    const fuori = applicaBozze(visita, { "eco.ava": null, "x.y": "3" }, percorso);
    expect(fuori).toEqual(visita);
  });

  it("non modifica la visita di partenza", () => {
    const visita = { ecocardiogramma: { areaValvolareAortica: 0.9 } };
    applicaBozze(visita, { "eco.mitmed": "5" }, percorso);
    expect(visita.ecocardiogramma).toEqual({ areaValvolareAortica: 0.9 });
  });
});
