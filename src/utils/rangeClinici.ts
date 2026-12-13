/**
 * Semafori descrittivi sulle misure della visita cardiologica.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 *  COSA FA E COSA NON FA
 *
 *  Segnala che un valore cade fuori dai limiti di riferimento e dice **quale**
 *  limite ha superato. Non stratifica il rischio del paziente, non suggerisce
 *  terapie e non stabilisce dosaggi: sono decisioni che dipendono dal quadro
 *  complessivo e restano del medico. Un valore isolato fuori range su un
 *  paziente compensato e uno su un paziente diabetico e iperteso hanno lo
 *  stesso colore qui, e significati clinici diversi in ambulatorio.
 *
 *  Per questo ogni soglia porta con se' la sua etichetta ("BAV di I grado",
 *  "FE lievemente ridotta"): il colore serve a far trovare il valore
 *  nell'elenco, il testo a dire perche' e' stato marcato.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/**
 * Livello del semaforo. `nella-norma` non viene mostrato: colorare di verde
 * ogni casella corretta trasformerebbe il modulo in un albero di Natale e
 * toglierebbe risalto proprio ai valori che vanno guardati.
 */
export type LivelloSegnale = "nella-norma" | "attenzione" | "alterato";

export interface Segnale {
  livello: LivelloSegnale;
  /** Perche' e' segnalato, con la soglia di riferimento. */
  nota: string;
  /**
   * Nome breve della fascia ("borderline", "sfavorevole"), per le tabelle
   * compatte dove una frase intera per riga sarebbe un muro di testo. La
   * `nota` per esteso resta disponibile nel tooltip.
   */
  etichetta?: string;
}

/** Sesso del paziente, dove la soglia ne dipende. */
export type Sesso = "M" | "F" | undefined;

const norma: Segnale = { livello: "nella-norma", nota: "" };

/**
 * Variante "nella norma" con un testo: serve dove il valore viene mostrato
 * comunque (il riquadro del BMI, per esempio) e la fascia va nominata anche
 * quando e' quella giusta. Nell'elenco dei valori segnalati resta esclusa.
 */
function nellaNorma(nota: string, etichetta?: string): Segnale {
  return { livello: "nella-norma", nota, etichetta };
}

function attenzione(nota: string, etichetta?: string): Segnale {
  return { livello: "attenzione", nota, etichetta };
}

function alterato(nota: string, etichetta?: string): Segnale {
  return { livello: "alterato", nota, etichetta };
}

/** Chiavi delle misure con una soglia di riferimento definita. */
export type ChiaveMisura =
  | "ecg.pr"
  | "ecg.qrs"
  | "ecg.qtc"
  | "eco.fe"
  | "eco.siv"
  | "eco.pp"
  | "eco.massaIndicizzata"
  | "eco.rwt"
  | "eco.atrioSinistro"
  | "eco.aortaAscendente"
  | "eco.tapse"
  | "eco.paps"
  | "lab.ldl"
  | "lab.ctHdl"
  | "lab.tgHdl"
  | "lab.apoB"
  | "lab.lpa"
  | "lab.trigliceridi"
  | "lab.glicemia"
  | "lab.hba1c"
  | "lab.egfr"
  | "lab.albuminuria"
  | "lab.sodio"
  | "lab.potassio"
  | "lab.calcemia"
  | "lab.emoglobina"
  | "lab.ferritina"
  | "lab.piastrine"
  | "lab.ast"
  | "lab.alt"
  | "lab.gammaGt"
  | "lab.uricemia"
  | "lab.tsh"
  | "lab.hsPcr"
  | "lab.homa"
  | "vitali.frequenzaCardiaca"
  | "vitali.bmi";

/**
 * Pressione arteriosa misurata in ambulatorio.
 *
 * Non passa da `valutaMisura` perche' e' l'unica misura fatta di due numeri, e
 * conta il peggiore dei due: 150/85 e' ipertensione di grado 1 per la sola
 * sistolica, e va segnalata come tale.
 *
 * Fasce ESC/ESH: ottimale sotto 120/80, normale fino a 129/84, normale-alta
 * 130-139 o 85-89, ipertensione dal 140 o dal 90 in su. Le soglie sono quelle
 * standard della misurazione in studio, **da far confermare al referente
 * clinico** come tutte le altre: vedi la nota in testa a questo file.
 */
export function valutaPressioneArteriosa(
  sistolica: number | undefined,
  diastolica: number | undefined,
): Segnale {
  const sis = sistolica != null && Number.isFinite(sistolica) ? sistolica : null;
  const dia = diastolica != null && Number.isFinite(diastolica) ? diastolica : null;
  if (sis == null && dia == null) return norma;

  if ((sis != null && sis >= 180) || (dia != null && dia >= 110)) {
    return alterato("≥ 180 o ≥ 110 mmHg: ipertensione di grado 3", "grado 3");
  }
  if ((sis != null && sis >= 160) || (dia != null && dia >= 100)) {
    return alterato("160-179 o 100-109 mmHg: ipertensione di grado 2", "grado 2");
  }
  if ((sis != null && sis >= 140) || (dia != null && dia >= 90)) {
    return alterato("140-159 o 90-99 mmHg: ipertensione di grado 1", "grado 1");
  }
  if ((sis != null && sis >= 130) || (dia != null && dia >= 85)) {
    return attenzione("130-139 o 85-89 mmHg: pressione normale-alta", "normale-alta");
  }
  return norma;
}

/**
 * Legge una pressione scritta come "140/90" e la valuta.
 *
 * Il campo e' testo libero normalizzato al salvataggio: qui si accetta quello
 * che c'e' in archivio, comprese le forme vecchie con altri separatori.
 */
export function valutaPressioneScritta(testo: string | undefined): Segnale {
  const m = /^\s*(\d{2,3})\s*[/\\\-\s]\s*(\d{2,3})\s*$/.exec(testo ?? "");
  if (!m) return norma;
  return valutaPressioneArteriosa(Number(m[1]), Number(m[2]));
}

/**
 * Fasce di lettura dell'HOMA-IR, dalla piu' bassa alla piu' alta.
 *
 * Le ha indicate il cardiologo e non sono universali: il valore di taglio
 * dipende dal metodo di dosaggio dell'insulina, dalla popolazione e dal
 * laboratorio, e in letteratura oscilla fra 2 e 2,9. Per questo l'indice si
 * presenta con la fascia scritta accanto e non come un si'/no.
 *
 * Sono una tabella e non solo un `switch` perche' il medico le vuole vedere
 * tutte insieme, dal pulsante "i" del pannello glucidico (call dell'11
 * settembre 2026): la stessa tabella da' la fascia al valore e la mostra,
 * cosi' le due cose non possono andare per conto loro.
 */
export const FASCE_HOMA_IR: readonly {
  /** Limite inferiore della fascia, incluso. */
  da: number;
  intervallo: string;
  etichetta: string;
  lettura: string;
  livello: LivelloSegnale;
}[] = [
  {
    da: 0,
    intervallo: "< 1,0",
    etichetta: "ottimale",
    lettura: "sensibilità insulinica molto buona",
    livello: "nella-norma",
  },
  {
    da: 1,
    intervallo: "1,0-1,9",
    etichetta: "nella norma",
    lettura: "generalmente nella norma",
    livello: "nella-norma",
  },
  {
    da: 2,
    intervallo: "2,0-2,4",
    etichetta: "borderline",
    lettura: "fascia borderline, possibile iniziale riduzione della sensibilità insulinica",
    livello: "attenzione",
  },
  {
    da: 2.5,
    intervallo: "2,5-2,9",
    etichetta: "IR probabile",
    lettura: "insulino-resistenza probabile",
    livello: "attenzione",
  },
  {
    da: 3,
    intervallo: "3,0-4,9",
    etichetta: "IR verosimile",
    lettura: "insulino-resistenza verosimile e clinicamente più rilevante",
    livello: "alterato",
  },
  {
    da: 5,
    intervallo: "≥ 5,0",
    etichetta: "marcatamente elevato",
    lettura: "valore marcatamente elevato, richiede un inquadramento clinico complessivo",
    livello: "alterato",
  },
];

/**
 * Massa del ventricolo sinistro indicizzata per superficie corporea (g/m²),
 * fasce ASE per le misure lineari: fino a `normale` nella norma, poi aumento
 * lieve, moderato (da `moderata`) e severo (da `severa`).
 *
 * Sono le fasce che il cardiologo ha guardato sul calcolatore MDApp il 7
 * ottobre 2026; **da far confermare al referente clinico** come le altre.
 */
export const SOGLIE_MASSA_VS = {
  F: { normale: 95, moderata: 109, severa: 122 },
  M: { normale: 115, moderata: 132, severa: 149 },
} as const;

/** Spessore parietale relativo oltre il quale la geometria e' concentrica. */
export const RWT_CONCENTRICO = 0.42;

/**
 * Geometria del ventricolo sinistro dalla massa indicizzata e dallo spessore
 * parietale relativo (classificazione ASE/EACVI):
 *
 * - massa nella norma, RWT ≤ 0,42: geometria normale
 * - massa nella norma, RWT > 0,42: rimodellamento concentrico
 * - massa aumentata,  RWT > 0,42: ipertrofia concentrica
 * - massa aumentata,  RWT ≤ 0,42: ipertrofia eccentrica
 *
 * Senza il sesso del paziente non si sa se la massa e' aumentata, e la
 * funzione non restituisce nulla.
 */
export function geometriaVentricoloSinistro(
  massaIndicizzata: number | undefined,
  rwt: number | undefined,
  sesso: Sesso,
): string | null {
  if (massaIndicizzata == null || rwt == null) return null;
  if (!Number.isFinite(massaIndicizzata) || !Number.isFinite(rwt)) return null;
  if (sesso !== "M" && sesso !== "F") return null;
  // Sugli stessi arrotondamenti di `valutaMisura`, se no la geometria e il
  // colore del riquadro potrebbero dire cose diverse a cavallo della soglia.
  const aumentata = Number(massaIndicizzata.toFixed(0)) > SOGLIE_MASSA_VS[sesso].normale;
  const concentrico = Number(rwt.toFixed(2)) > RWT_CONCENTRICO;
  if (aumentata) return concentrico ? "Ipertrofia concentrica" : "Ipertrofia eccentrica";
  return concentrico ? "Rimodellamento concentrico" : "Geometria normale";
}

/**
 * Valuta una misura rispetto ai limiti di riferimento correnti.
 *
 * Restituisce sempre un `Segnale`: quando il valore manca o e' nella norma il
 * livello e' `nella-norma` e chi disegna non mostra nulla.
 */
export function valutaMisura(
  chiave: ChiaveMisura,
  valore: number | undefined,
  sesso: Sesso = undefined,
): Segnale {
  if (valore == null || !Number.isFinite(valore)) return norma;
  const n = Number(valore);

  switch (chiave) {
    // ── Elettrocardiogramma ─────────────────────────────────────────────────
    case "ecg.pr":
      if (n > 200) return attenzione("PR > 200 ms: BAV di I grado");
      if (n < 120) return attenzione("PR < 120 ms: conduzione accelerata");
      return norma;

    case "ecg.qrs":
      if (n >= 120) return attenzione("QRS ≥ 120 ms: ritardo di conduzione intraventricolare");
      return norma;

    case "ecg.qtc": {
      // Soglie ESC/AHA per il QT corretto: il limite femminile e' piu' alto.
      const limite = sesso === "F" ? 460 : 450;
      if (n >= 500) return alterato("QTc ≥ 500 ms: prolungamento marcato");
      if (n > limite) return attenzione(`QTc > ${limite} ms: prolungato`);
      if (n < 340) return attenzione("QTc < 340 ms: QT corto");
      return norma;
    }

    // ── Ecocardiogramma ─────────────────────────────────────────────────────
    case "eco.fe":
      // Il 40 sta nella fascia ridotta, non in quella di mezzo: e' il confine
      // che ESC 2021 usa per definire HFrEF, e su cui si decide il fenotipo
      // dello scompenso (vedi `scompenso.ts`).
      if (n <= 40) return alterato("FE ≤ 40%: funzione sistolica ridotta");
      if (n < 50) return attenzione("FE 41-49%: funzione sistolica lievemente ridotta");
      if (n > 70) return attenzione("FE > 70%: ipercinesia");
      return norma;

    case "eco.siv":
    case "eco.pp": {
      // Limiti superiori di normalita' degli spessori parietali (ASE/EACVI).
      const limite = sesso === "F" ? 9 : 10;
      if (n > limite + 6) return alterato(`> ${limite + 6} mm: ipertrofia severa`);
      if (n > limite) return attenzione(`> ${limite} mm: spessore aumentato`);
      return norma;
    }

    case "eco.massaIndicizzata": {
      // Senza il sesso non c'e' una soglia da applicare: il numero si mostra
      // lo stesso, ma senza giudizio.
      if (sesso !== "M" && sesso !== "F") return norma;
      const f = SOGLIE_MASSA_VS[sesso];
      // Le fasce ASE sono in g/m² interi, come il valore mostrato: si
      // confronta l'arrotondato, se no un 95,4 si legge "95" e cade nel lieve.
      const g = Number(n.toFixed(0));
      if (g >= f.severa) {
        return alterato(`≥ ${f.severa} g/m²: aumento severo della massa`, "ipertrofia severa");
      }
      if (g >= f.moderata) {
        return alterato(
          `${f.moderata}-${f.severa - 1} g/m²: aumento moderato della massa`,
          "ipertrofia moderata",
        );
      }
      if (g > f.normale) {
        return attenzione(
          `${f.normale + 1}-${f.moderata - 1} g/m²: aumento lieve della massa`,
          "ipertrofia lieve",
        );
      }
      return nellaNorma(`≤ ${f.normale} g/m²: massa nella norma`, "nella norma");
    }

    case "eco.rwt":
      // Confronto sul valore a due decimali, quello mostrato.
      if (Number(n.toFixed(2)) > RWT_CONCENTRICO) {
        return attenzione("> 0,42: geometria concentrica", "concentrico");
      }
      return norma;

    case "eco.atrioSinistro":
      if (n > 45) return alterato("> 45 mm: dilatazione atriale marcata");
      if (n > 40) return attenzione("> 40 mm: atrio sinistro dilatato");
      return norma;

    case "eco.aortaAscendente":
      if (n >= 45) return alterato("≥ 45 mm: dilatazione da sorvegliare");
      if (n > 40) return attenzione("> 40 mm: aorta ascendente dilatata");
      return norma;

    case "eco.tapse":
      if (n < 17) return attenzione("TAPSE < 17 mm: funzione del ventricolo destro ridotta");
      return norma;

    case "eco.paps":
      if (n > 50) return alterato("> 50 mmHg: PAPs elevata");
      if (n > 35) return attenzione("> 35 mmHg: PAPs ai limiti superiori");
      return norma;

    // ── Laboratorio ─────────────────────────────────────────────────────────
    case "lab.ldl":
      // Soglia generica: l'obiettivo terapeutico dipende dalla categoria di
      // rischio e non viene deciso qui.
      if (n >= 190) {
        return alterato("LDL ≥ 190 mg/dL: ipercolesterolemia marcata", "marcata");
      }
      if (n >= 115) {
        return attenzione(
          "LDL ≥ 115 mg/dL: sopra il riferimento generale",
          "sopra riferimento",
        );
      }
      return norma;

    case "lab.ctHdl":
      // Fasce indicate dal cardiologo: < 4 ottimale, 4-5 borderline, > 5 a
      // rischio. Il rapporto descrive il profilo lipidico, non stratifica il
      // rischio del paziente.
      if (n > 5) return alterato("> 5: profilo lipidico sfavorevole", "sfavorevole");
      if (n >= 4) return attenzione("4-5: profilo lipidico borderline", "borderline");
      return norma;

    case "lab.tgHdl":
      // Valgono per valori in mg/dL: in mmol/L le fasce sono altre.
      if (n > 3.5) {
        return alterato(
          "> 3,5: suggestivo di insulino-resistenza e LDL piccole e dense",
          "a rischio",
        );
      }
      if (n >= 2) return attenzione("2-3,5: fascia intermedia", "intermedio");
      return norma;

    case "lab.apoB":
      // Senza la classe di rischio dichiarata dal medico l'ApoB non ha una
      // soglia propria: il confronto con l'obiettivo si fa in `rischioCv.ts`.
      // Qui resta solo il limite oltre il quale il dato e' comunque elevato.
      if (n >= 130) return attenzione("≥ 130 mg/dL: ApoB elevata");
      return norma;

    case "lab.lpa":
      if (n > 180) {
        return alterato(
          "> 180 mg/dL: rischio molto elevato, paragonabile all'ipercolesterolemia familiare eterozigote",
        );
      }
      if (n >= 50) return attenzione("≥ 50 mg/dL: sopra il riferimento comune");
      return norma;

    case "lab.hsPcr":
      // Fasce AHA/CDC, quelle con cui la hs-PCR viene refertata: sotto 1
      // rischio basso, 1-3 intermedio, oltre 3 alto. Sopra 10 il valore non si
      // legge piu' come rischio cardiovascolare: e' una flogosi in atto, e va
      // ridosato a distanza prima di trarne conclusioni.
      if (n > 10) {
        return alterato(
          "> 10 mg/L: verosimile flogosi acuta, non interpretabile come rischio cardiovascolare — ripetere a distanza",
          "flogosi",
        );
      }
      if (n >= 3) return alterato("≥ 3 mg/L: fascia di rischio alto", "alto");
      if (n >= 1) return attenzione("1-3 mg/L: fascia di rischio intermedio", "intermedio");
      return nellaNorma("< 1 mg/L: fascia di rischio basso", "basso");

    case "lab.homa": {
      // Fasce e motivazione in `FASCE_HOMA_IR`.
      const fascia =
        [...FASCE_HOMA_IR].reverse().find((f) => n >= f.da) ?? FASCE_HOMA_IR[0];
      return {
        livello: fascia.livello,
        nota: `${fascia.intervallo}: ${fascia.lettura}`,
        etichetta: fascia.etichetta,
      };
    }

    case "lab.trigliceridi":
      if (n >= 500) return alterato("≥ 500 mg/dL: ipertrigliceridemia severa");
      if (n >= 150) return attenzione("≥ 150 mg/dL: ipertrigliceridemia");
      return norma;

    case "lab.glicemia":
      if (n >= 126) return alterato("≥ 126 mg/dL a digiuno: soglia diagnostica di diabete");
      if (n >= 100) return attenzione("100-125 mg/dL: alterata glicemia a digiuno");
      if (n < 70) return attenzione("< 70 mg/dL: sotto il limite inferiore di norma");
      return norma;

    case "lab.hba1c":
      if (n >= 6.5) return alterato("≥ 6,5%: soglia diagnostica di diabete");
      if (n >= 5.7) return attenzione("5,7-6,4%: disglicemia");
      return norma;

    case "lab.egfr":
      if (n < 30) {
        return alterato("eGFR < 30: insufficienza renale severa (G4-G5)", "severa");
      }
      if (n < 60) return attenzione("eGFR < 60: funzione renale ridotta (G3)", "ridotta");
      return norma;

    case "lab.albuminuria":
      if (n >= 300) return alterato("≥ 300 mg/g: albuminuria marcata (A3)");
      if (n >= 30) return attenzione("≥ 30 mg/g: albuminuria moderata (A2)");
      return norma;

    // Sodio e potassio: intervalli di riferimento comuni ai laboratori (135-145
    // e 3,5-5,0 mmol/L). Le fasce di gravita' sono quelle delle linee guida
    // europee sull'iponatriemia (2014) e dell'ERC sull'iperkaliemia (2021);
    // **da far confermare al referente clinico** come le altre.
    case "lab.sodio":
      if (n < 125) return alterato("< 125 mmol/L: iponatriemia severa", "iponatriemia severa");
      if (n < 135) return attenzione("< 135 mmol/L: iponatriemia", "iponatriemia");
      if (n >= 160) return alterato("≥ 160 mmol/L: ipernatriemia severa", "ipernatriemia severa");
      if (n > 145) return attenzione("> 145 mmol/L: ipernatriemia", "ipernatriemia");
      return norma;

    case "lab.potassio":
      // Il potassio alto e' quello che fa ridurre o sospendere
      // antialdosteronici e inibitori del sistema renina-angiotensina; il
      // basso, sotto diuretico, quello che allunga il QT.
      if (n >= 6.5) return alterato("≥ 6,5 mmol/L: iperkaliemia severa", "iperkaliemia severa");
      if (n > 5.5) return alterato("> 5,5 mmol/L: iperkaliemia", "iperkaliemia");
      if (n > 5) return attenzione("5,1-5,5 mmol/L: sopra il riferimento", "ai limiti alti");
      if (n < 3) return alterato("< 3,0 mmol/L: ipokaliemia marcata", "ipokaliemia marcata");
      if (n < 3.5) return attenzione("3,0-3,4 mmol/L: ipokaliemia", "ipokaliemia");
      return norma;

    // Calcemia, piastrine e gamma-GT (9 dicembre 2026), ciascuna con la sua
    // fonte; **da far confermare al referente clinico** come le altre.
    case "lab.calcemia":
      // Calcio totale, letto con l'albumina. Norma 8,8-10,4 mg/dL (MSD Manual,
      // = 2,2-2,6 mmol/L); gravita' dalla Society for Endocrinology (2016):
      // da 3,0 mmol/L si tratta presto, oltre 3,5 d'urgenza, e sotto 1,9
      // l'ipocalcemia e' severa. In mg/dL con la conversione abituale (x 4),
      // la stessa con cui MSD scrive 8,8-10,4.
      if (n > 14) return alterato("> 14 mg/dL (3,5 mmol/L): ipercalcemia severa", "ipercalcemia severa");
      if (n >= 12) {
        return alterato("12-14 mg/dL (3,0-3,5 mmol/L): ipercalcemia moderata", "ipercalcemia moderata");
      }
      if (n > 10.4) {
        return attenzione("> 10,4 mg/dL: ipercalcemia (da leggere con l'albumina)", "ipercalcemia");
      }
      if (n < 7.6) {
        return alterato("< 7,6 mg/dL (1,9 mmol/L): ipocalcemia severa", "ipocalcemia severa");
      }
      if (n < 8.8) {
        return attenzione("< 8,8 mg/dL: ipocalcemia (da leggere con l'albumina)", "ipocalcemia");
      }
      return norma;

    case "lab.piastrine":
      // Fasce ARC-HBR (Circulation 2019): lieve 100-149, moderata 50-99,
      // severa < 50; sotto 100 e' un criterio maggiore di alto rischio
      // emorragico, quello che pesa sulla doppia antiaggregazione.
      if (n < 50) {
        return alterato("< 50 ×10³/µL: piastrinopenia severa (alto rischio emorragico)", "piastrinopenia severa");
      }
      if (n < 100) {
        return alterato(
          "50-99 ×10³/µL: piastrinopenia moderata (alto rischio emorragico)",
          "piastrinopenia moderata",
        );
      }
      if (n < 150) return attenzione("100-149 ×10³/µL: piastrinopenia lieve", "piastrinopenia lieve");
      if (n > 450) return attenzione("> 450 ×10³/µL: piastrinosi", "piastrinosi");
      return norma;

    case "lab.emoglobina": {
      const limite = sesso === "F" ? 12 : 13;
      if (n < limite - 2) return alterato(`< ${limite - 2} g/dL: anemia di grado rilevante`);
      if (n < limite) return attenzione(`< ${limite} g/dL: anemia`);
      return norma;
    }

    case "lab.ferritina": {
      // Sotto 15 le riserve di ferro sono esaurite (soglia OMS), sotto 30 sono
      // gia' basse. Sopra, la soglia dell'iperferritinemia e' diversa per
      // sesso. Indicative come le transaminasi: fa fede il riferimento del
      // laboratorio, e nello scompenso l'ESC usa criteri suoi (con la
      // saturazione della transferrina), che qui non ci sono.
      const limite = sesso === "F" ? 200 : 300;
      if (n < 15) return alterato("< 15 ng/mL: riserve di ferro esaurite", "carenza marziale");
      if (n < 30) return attenzione("< 30 ng/mL: riserve di ferro ridotte", "riserve ridotte");
      if (n > 1000) {
        return alterato(
          "> 1000 ng/mL: marcatamente elevata (proteina di fase acuta: leggerla con la hs-PCR)",
          "molto elevata",
        );
      }
      if (n > limite) {
        return attenzione(
          `> ${limite} ng/mL: elevata (proteina di fase acuta: leggerla con la hs-PCR)`,
          "elevata",
        );
      }
      return norma;
    }

    case "lab.ast":
    case "lab.alt":
      // Range indicativo: ogni laboratorio pubblica il proprio, ed e' quello
      // che fa fede sul referto cartaceo.
      if (n > 120) return alterato("> 120 U/L: aumento marcato delle transaminasi");
      if (n > 40) return attenzione("> 40 U/L: sopra il riferimento indicativo");
      return norma;

    case "lab.gammaGt": {
      // Limiti superiori dello studio multicentrico IFCC (Ceriotti 2010): 40
      // U/L nella donna, 68 nell'uomo; lo stesso studio avverte che non c'e'
      // un riferimento valido ovunque, e fa fede quello del laboratorio. Senza
      // sesso vale 68: si segnala solo cio' che e' alto in entrambi i sessi.
      const limite = sesso === "F" ? 40 : 68;
      if (n > limite) return attenzione(`> ${limite} U/L: sopra il riferimento indicativo`);
      return norma;
    }

    case "lab.uricemia": {
      const limite = sesso === "F" ? 6.0 : 7.2;
      const minimo = sesso === "F" ? 2.6 : 3.5;
      if (n > limite) return attenzione(`> ${limite} mg/dL: iperuricemia`);
      if (n < minimo) return attenzione(`< ${minimo} mg/dL: sotto il riferimento`);
      return norma;
    }

    case "lab.tsh":
      if (n > 10) return alterato("> 10 mU/L: marcatamente elevato");
      if (n > 4) return attenzione("> 4 mU/L: sopra il riferimento indicativo");
      if (n < 0.4) return attenzione("< 0,4 mU/L: sotto il riferimento indicativo");
      return norma;

    // ── Parametri vitali ────────────────────────────────────────────────────
    case "vitali.bmi":
      // Fasce OMS per l'adulto. Il BMI non distingue massa magra e massa
      // grassa: in un soggetto molto muscoloso o in presenza di edemi la
      // fascia va letta con l'occhio clinico, non presa alla lettera.
      if (n >= 40) return alterato("BMI ≥ 40: obesità di III grado", "obesità III");
      if (n >= 35) return alterato("BMI 35-39,9: obesità di II grado", "obesità II");
      if (n >= 30) return alterato("BMI 30-34,9: obesità di I grado", "obesità I");
      if (n >= 25) return attenzione("BMI 25-29,9: sovrappeso", "sovrappeso");
      if (n >= 18.5) return nellaNorma("BMI 18,5-24,9: normopeso", "normopeso");
      if (n >= 16) return attenzione("BMI 16-18,4: sottopeso", "sottopeso");
      return alterato("BMI < 16: sottopeso grave", "sottopeso grave");

    case "vitali.frequenzaCardiaca":
      if (n > 100) return attenzione("> 100 bpm: tachicardia");
      if (n < 50) return attenzione("< 50 bpm: bradicardia");
      return norma;

    default:
      return norma;
  }
}

/** Pressione arteriosa: la soglia si applica alla coppia, non al singolo valore. */
export function valutaPressione(
  sistolica: number | undefined,
  diastolica: number | undefined,
): Segnale {
  const s = sistolica != null && Number.isFinite(sistolica) ? sistolica : null;
  const d = diastolica != null && Number.isFinite(diastolica) ? diastolica : null;
  if (s == null && d == null) return norma;

  // Classificazione ESC: basta che uno dei due superi la soglia.
  if ((s ?? 0) >= 180 || (d ?? 0) >= 110) {
    return alterato("≥ 180/110 mmHg: ipertensione di grado 3");
  }
  if ((s ?? 0) >= 160 || (d ?? 0) >= 100) {
    return alterato("≥ 160/100 mmHg: ipertensione di grado 2");
  }
  if ((s ?? 0) >= 140 || (d ?? 0) >= 90) {
    return attenzione("≥ 140/90 mmHg: ipertensione di grado 1");
  }
  if ((s ?? 0) >= 130 || (d ?? 0) >= 85) {
    return attenzione("130-139/85-89 mmHg: pressione normale-alta");
  }
  if (s != null && s < 90) return attenzione("< 90 mmHg: ipotensione");
  return norma;
}

/** Scompone "130/85" nei due valori; restituisce `undefined` per i pezzi assenti. */
export function scomponiPressione(pa: string | undefined): {
  sistolica?: number;
  diastolica?: number;
} {
  const m = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec((pa ?? "").trim());
  if (!m) return {};
  const sistolica = parseInt(m[1], 10);
  const diastolica = parseInt(m[2], 10);
  return {
    sistolica: Number.isFinite(sistolica) ? sistolica : undefined,
    diastolica: Number.isFinite(diastolica) ? diastolica : undefined,
  };
}

/**
 * Riepilogo dei valori segnalati in tutta la visita, per il pannello di sintesi.
 * L'ordine e' quello di inserimento: i moduli sono gia' in ordine clinico.
 */
export interface VoceSegnalata {
  etichetta: string;
  valore: string;
  segnale: Segnale;
}

/** Tiene solo le voci effettivamente fuori range, alterate prima. */
export function ordinaSegnalati(voci: VoceSegnalata[]): VoceSegnalata[] {
  const peso: Record<LivelloSegnale, number> = {
    alterato: 0,
    attenzione: 1,
    "nella-norma": 2,
  };
  return voci
    .filter((v) => v.segnale.livello !== "nella-norma")
    .sort((a, b) => peso[a.segnale.livello] - peso[b.segnale.livello]);
}
