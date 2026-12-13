/**
 * Simulazione della terapia ipolipemizzante, sul modello dell'app LDL-C Goal
 * (chiesta dal cardiologo referente il 9 dicembre 2026) ma con i numeri delle
 * linee guida: la riduzione media dell'LDL di ogni terapia e' quella della
 * Figura 2 dell'aggiornamento 2025 delle ESC/EAS sulle dislipidemie
 * (Eur Heart J 2025, doi 10.1093/eurheartj/ehaf190, pag. 10).
 *
 * Le percentuali valgono sull'LDL senza terapia. Per chi e' gia' in terapia le
 * ESC/EAS 2019 (nota d agli obiettivi) chiedono di stimarlo "based on the
 * average LDL-C-lowering efficacy" della terapia in corso: LDL di oggi /
 * (1 - riduzione). Come `rischioCv.ts` e' una consultazione: dice quanto
 * abbassa in media ogni terapia, non quale prescrivere. La risposta individuale
 * varia molto: l'LDL va ricontrollato 4-6 settimane dopo l'inizio o
 * l'intensificazione della terapia (aggiornamento 2025).
 */

import { TARGET_LDL, confrontaConTarget, type CategoriaRischioCv } from "./rischioCv";

export interface TerapiaLdl {
  id: string;
  label: string;
  /** Riduzione media dell'LDL, in percentuale sul valore senza terapia. */
  riduzione: number;
}

/** Nell'ordine della figura. */
export const TERAPIE_LDL: TerapiaLdl[] = [
  { id: "statina-moderata", label: "Statina a moderata intensità", riduzione: 30 },
  { id: "statina-alta", label: "Statina ad alta intensità", riduzione: 50 },
  { id: "eze", label: "Ezetimibe", riduzione: 20 },
  { id: "ba", label: "Acido bempedoico", riduzione: 23 },
  { id: "eze-ba", label: "Ezetimibe + acido bempedoico", riduzione: 38 },
  { id: "statina-eze", label: "Statina ad alta intensità + ezetimibe", riduzione: 60 },
  { id: "statina-ba", label: "Statina ad alta intensità + acido bempedoico", riduzione: 58 },
  {
    id: "statina-eze-ba",
    label: "Statina ad alta intensità + ezetimibe + acido bempedoico",
    riduzione: 68,
  },
  { id: "pcsk9", label: "Anticorpo anti-PCSK9", riduzione: 60 },
  { id: "pcsk9-eze", label: "Anti-PCSK9 + ezetimibe", riduzione: 70 },
  { id: "pcsk9-eze-ba", label: "Anti-PCSK9 + ezetimibe + acido bempedoico", riduzione: 75 },
  { id: "statina-pcsk9", label: "Statina ad alta intensità + anti-PCSK9", riduzione: 75 },
  {
    id: "statina-eze-pcsk9",
    label: "Statina ad alta intensità + ezetimibe + anti-PCSK9",
    riduzione: 80,
  },
  {
    id: "statina-eze-ba-pcsk9",
    label: "Statina ad alta intensità + ezetimibe + acido bempedoico + anti-PCSK9",
    riduzione: 86,
  },
];

/**
 * Dal rischio alto in su l'obiettivo e' doppio: sotto la soglia *e* almeno il
 * 50% in meno del valore senza terapia (Figura 1 dell'aggiornamento 2025).
 */
export const RIDUZIONE_MINIMA: Partial<Record<CategoriaRischioCv, number>> = {
  alto: 50,
  "molto-alto": 50,
  "molto-alto-ricorrente": 50,
};

export interface RigaSimulazioneLdl {
  terapia: TerapiaLdl;
  /** LDL atteso in media con quella terapia, in mg/dL interi. */
  ldlAtteso: number;
  aObiettivo: boolean;
}

export interface SimulazioneLdl {
  /** LDL senza terapia (mg/dL): quello di oggi, o stimato dalla terapia in corso. */
  ldlSenzaTerapia: number;
  /** La piu' piccola riduzione, in punti percentuali interi, che porta a obiettivo. */
  riduzioneNecessaria: number;
  righe: RigaSimulazioneLdl[];
}

export function simulaTerapieLdl(
  ldl: number,
  categoria: CategoriaRischioCv,
  terapiaInCorso?: TerapiaLdl,
): SimulazioneLdl {
  const ldlSenzaTerapia = terapiaInCorso ? ldl / (1 - terapiaInCorso.riduzione / 100) : ldl;
  const minima = RIDUZIONE_MINIMA[categoria] ?? 0;
  const ldlCon = (riduzione: number) => Math.round(ldlSenzaTerapia * (1 - riduzione / 100));
  // Stesso confronto del riquadro "Obiettivo LDL", per non dare due verdetti.
  const sottoSoglia = (ldlAtteso: number) =>
    confrontaConTarget(ldlAtteso, categoria, TARGET_LDL)?.aTarget ?? false;
  // Cercata con lo stesso calcolo delle righe, cosi' la frase e la tabella
  // non possono dirsi cose diverse a cavallo della soglia.
  let riduzioneNecessaria = minima;
  while (riduzioneNecessaria < 100 && !sottoSoglia(ldlCon(riduzioneNecessaria))) riduzioneNecessaria++;
  return {
    ldlSenzaTerapia,
    riduzioneNecessaria,
    righe: TERAPIE_LDL.map((terapia) => {
      const ldlAtteso = ldlCon(terapia.riduzione);
      return {
        terapia,
        ldlAtteso,
        aObiettivo: sottoSoglia(ldlAtteso) && terapia.riduzione >= minima,
      };
    }),
  };
}
