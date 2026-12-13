import { beforeEach, describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  },
});
Object.defineProperty(globalThis, "window", { configurable: true, value: {} });

const { contaCreazione, registraAttivita, senzaContare, usoDaInviare } = await import("../UsoService");
const { PatientService } = await import("../OfflineServices");
const { apriArchivioDiProva, chiudiArchivioDiProva } = await import("../StorageServiceFallback");

const ORE_10 = new Date(2026, 11, 13, 10, 0).getTime();
const MIN = 60_000;
const oggi = (adesso = ORE_10) => usoDaInviare("medico-1", adesso).days.at(-1)!;

beforeEach(() => {
  store.clear();
  registraAttivita(0); // azzera il freno delle scritture
  store.clear();
});

describe("tempo di attività", () => {
  it("conta il lavoro continuo e non le pause lunghe con l'app aperta", () => {
    for (const m of [0, 1, 2, 3]) registraAttivita(ORE_10 + m * MIN);
    registraAttivita(ORE_10 + 60 * MIN);
    registraAttivita(ORE_10 + 61 * MIN);
    expect(oggi(ORE_10 + 61 * MIN).activeSeconds).toBe(4 * 60);
  });

  it("app aperta e mai toccata: zero secondi e nessun ultimo uso", () => {
    expect(usoDaInviare("medico-1", ORE_10)).toEqual({
      idleSeconds: null,
      days: [{ day: "2026-12-13", activeSeconds: 0, newPatients: 0, newVisits: 0, newPrescriptions: 0 }],
    });
  });

  it("un orologio spostato indietro non toglie né aggiunge tempo", () => {
    registraAttivita(ORE_10);
    registraAttivita(ORE_10 - 30 * MIN);
    expect(oggi().activeSeconds).toBe(0);
  });

  it("tiene 60 giorni e dice da quanto è ferma", () => {
    for (let g = 0; g < 70; g++) contaCreazione("visite", ORE_10 - g * 24 * 60 * MIN);
    registraAttivita(ORE_10);
    const uso = usoDaInviare("medico-1", ORE_10 + 5 * MIN);
    expect(uso.days).toHaveLength(60);
    expect(uso.idleSeconds).toBe(300);
  });

  it("cambiando profilo non rimanda i giorni già inviati", () => {
    contaCreazione("visite", ORE_10 - 24 * 60 * MIN);
    usoDaInviare("medico-1", ORE_10);
    expect(usoDaInviare("medico-2", ORE_10).days).toHaveLength(1);
  });
});

describe("pazienti creati", () => {
  const paziente = { nome: "Ada", cognome: "Prova", dataNascita: "1980-01-01", luogoNascita: "" } as never;
  const nuovi = () => usoDaInviare("medico-1").days.at(-1)!.newPatients;

  it("conta quelli veri, non le importazioni né la guida", async () => {
    await PatientService.addPatient(paziente);
    expect(nuovi()).toBe(1);
    await senzaContare(() => PatientService.addPatient(paziente));
    expect(nuovi()).toBe(1);
    apriArchivioDiProva({ patients: [], visits: [] });
    await PatientService.addPatient(paziente);
    chiudiArchivioDiProva();
    expect(nuovi()).toBe(1);
  });

  it("escono solo numeri e date", async () => {
    await PatientService.addPatient(paziente);
    expect(JSON.stringify(usoDaInviare("medico-1"))).not.toMatch(/Ada|Prova|1980/);
  });
});
