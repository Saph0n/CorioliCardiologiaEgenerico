import { describe, expect, it } from "vitest";
import { TERAPIE_LDL, simulaTerapieLdl } from "../simulazioneLdl";

const terapia = (id: string) => TERAPIE_LDL.find((t) => t.id === id)!;
const riga = (sim: ReturnType<typeof simulaTerapieLdl>, id: string) =>
  sim.righe.find((r) => r.terapia.id === id)!;

describe("terapie della Figura 2 (ESC/EAS 2025)", () => {
  it("ha le quattordici barre con le loro riduzioni medie", () => {
    expect(TERAPIE_LDL.map((t) => t.riduzione)).toEqual([
      30, 50, 20, 23, 38, 60, 58, 68, 60, 70, 75, 75, 80, 86,
    ]);
    expect(new Set(TERAPIE_LDL.map((t) => t.id)).size).toBe(TERAPIE_LDL.length);
  });
});

describe("simulaTerapieLdl", () => {
  it("senza terapia in corso parte dall'LDL di oggi", () => {
    const sim = simulaTerapieLdl(140, "molto-alto");
    expect(sim.ldlSenzaTerapia).toBe(140);
    expect(riga(sim, "statina-alta").ldlAtteso).toBe(70);
    // 56 mg/dL: uno sopra l'obiettivo di 55.
    expect(riga(sim, "statina-eze").aObiettivo).toBe(false);
    expect(riga(sim, "statina-eze-ba").ldlAtteso).toBe(45);
    expect(riga(sim, "statina-eze-ba").aObiettivo).toBe(true);
    // Col 61% l'LDL atteso e' 54,6, che si legge 55: non e' sotto 55.
    expect(sim.riduzioneNecessaria).toBe(62);
  });

  it("sulla soglia non e' a obiettivo, e la riduzione necessaria lo sa", () => {
    const sim = simulaTerapieLdl(140, "alto");
    // 140 - 50% = 70, che non e' sotto 70.
    expect(riga(sim, "statina-alta").ldlAtteso).toBe(70);
    expect(riga(sim, "statina-alta").aObiettivo).toBe(false);
    expect(sim.riduzioneNecessaria).toBe(51);
  });

  it("stima l'LDL senza terapia da quella in corso", () => {
    const sim = simulaTerapieLdl(70, "molto-alto", terapia("statina-alta"));
    expect(sim.ldlSenzaTerapia).toBe(140);
    // La terapia in corso riporta l'LDL di oggi.
    expect(riga(sim, "statina-alta").ldlAtteso).toBe(70);
  });

  it("dal rischio alto chiede anche il 50% di riduzione", () => {
    const sim = simulaTerapieLdl(100, "alto");
    // 62 mg/dL sta sotto la soglia di 70, ma con il 38%: manca il 50%.
    expect(riga(sim, "eze-ba").ldlAtteso).toBe(62);
    expect(riga(sim, "eze-ba").aObiettivo).toBe(false);
    expect(riga(sim, "statina-moderata").aObiettivo).toBe(false);
    expect(riga(sim, "statina-alta").aObiettivo).toBe(true);
    expect(sim.riduzioneNecessaria).toBe(50);
  });

  it("sotto il rischio alto basta la soglia", () => {
    const sim = simulaTerapieLdl(120, "moderato");
    expect(riga(sim, "eze").ldlAtteso).toBe(96);
    expect(riga(sim, "eze").aObiettivo).toBe(true);
    expect(simulaTerapieLdl(90, "moderato").riduzioneNecessaria).toBe(0);
  });
});
