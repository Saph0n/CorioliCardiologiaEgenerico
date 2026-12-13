/**
 * Quanto si usa Corioli, giorno per giorno: secondi di attività e quanti
 * pazienti, visite e ricette sono stati creati. Solo numeri, mandati con
 * l'heartbeat (vedi `HeartbeatService`): mai nomi né contenuti.
 *
 * Sta in localStorage e non nell'archivio: riguarda questo computer, quindi non
 * deve finire nei backup né passare su un altro.
 */
const CHIAVE = "corioli_uso";
/** Oltre questa pausa senza toccare niente, il tempo non conta. */
const PAUSA_MS = 2 * 60 * 1000;
const SCRITTURA_MS = 5000;
/** Giorni tenuti: coprono chi lavora senza connessione. Il server ne accetta 60. */
const GIORNI_TENUTI = 60;

export type Creazione = "pazienti" | "visite" | "ricette";

interface GiornoUso extends Record<Creazione, number> {
  attivoMs: number;
}

interface Registro {
  medico?: string;
  /** Ultima volta che qualcuno ha toccato Corioli. */
  ultimo?: number;
  giorni: Record<string, GiornoUso>;
}

export interface UsoDaInviare {
  idleSeconds: number | null;
  days: {
    day: string;
    activeSeconds: number;
    newPatients: number;
    newVisits: number;
    newPrescriptions: number;
  }[];
}

const giornoLocale = (ms: number) => new Intl.DateTimeFormat("sv-SE").format(ms);

function leggi(): Registro {
  try {
    const registro = JSON.parse(localStorage.getItem(CHIAVE) ?? "") as Registro;
    if (registro && typeof registro.giorni === "object" && registro.giorni) return registro;
  } catch {
    // mai scritto o illeggibile: si riparte da vuoto
  }
  return { giorni: {} };
}

/** Le statistiche non devono mai disturbare il lavoro: un errore qui si ignora. */
function scrivi(registro: Registro): void {
  try {
    const giorni = Object.entries(registro.giorni).sort(([a], [b]) => a.localeCompare(b)).slice(-GIORNI_TENUTI);
    localStorage.setItem(CHIAVE, JSON.stringify({ ...registro, giorni: Object.fromEntries(giorni) }));
  } catch {
    // spazio finito o localStorage non disponibile
  }
}

function giornoDi(registro: Registro, adesso: number): GiornoUso {
  return (registro.giorni[giornoLocale(adesso)] ??= { attivoMs: 0, pazienti: 0, visite: 0, ricette: 0 });
}

let ultimaScrittura = 0;

/** Un tasto, un clic, un movimento: conta il tempo dall'azione precedente, se è vicina. */
export function registraAttivita(adesso = Date.now()): void {
  if (Math.abs(adesso - ultimaScrittura) < SCRITTURA_MS) return;
  ultimaScrittura = adesso;
  const registro = leggi();
  const pausa = adesso - (registro.ultimo ?? adesso);
  if (pausa > 0 && pausa <= PAUSA_MS) giornoDi(registro, adesso).attivoMs += pausa;
  registro.ultimo = adesso;
  scrivi(registro);
}

let sospesi = 0;

export function contaCreazione(cosa: Creazione, adesso = Date.now()): void {
  if (sospesi > 0) return;
  const registro = leggi();
  giornoDi(registro, adesso)[cosa] += 1;
  scrivi(registro);
}

/** Per le importazioni: portano dentro pazienti e visite vecchi, non lavoro di oggi. */
export async function senzaContare<T>(lavoro: () => Promise<T>): Promise<T> {
  sospesi += 1;
  try {
    return await lavoro();
  } finally {
    sospesi -= 1;
  }
}

/** Oggi c'è sempre, anche a zero: così il server sa che questa versione misura l'uso. */
export function usoDaInviare(medico: string, adesso = Date.now()): UsoDaInviare {
  const registro = leggi();
  // Profilo cambiato (per esempio da un backup): i giorni passati sono già stati
  // mandati con l'id di prima e verrebbero contati due volte.
  if (registro.medico && registro.medico !== medico) registro.giorni = {};
  registro.medico = medico;
  giornoDi(registro, adesso);
  scrivi(registro);
  return {
    idleSeconds: registro.ultimo == null ? null : Math.max(0, Math.round((adesso - registro.ultimo) / 1000)),
    days: Object.entries(registro.giorni).map(([day, g]) => ({
      day,
      activeSeconds: Math.round(g.attivoMs / 1000),
      newPatients: g.pazienti,
      newVisits: g.visite,
      newPrescriptions: g.ricette,
    })),
  };
}

/** Da chiamare una volta sola all'avvio. */
export function ascoltaAttivita(): void {
  for (const evento of ["pointerdown", "pointermove", "keydown", "wheel"]) {
    window.addEventListener(evento, () => registraAttivita(), { capture: true, passive: true });
  }
}
