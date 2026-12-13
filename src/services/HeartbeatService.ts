import axios from "axios";
import { Doctor } from "../types/Storage";
import { conteggiArchivioReale } from "./StorageServiceFallback";
import { DoctorService } from "./OfflineServices";
import { usoDaInviare } from "./UsoService";
import { salvaLicenza, type LicenzaServer } from "./AbbonamentoService";

interface HeartbeatResult {
  blocked: boolean | null;
  reason: string | null;
}

const getAppVersion = async (): Promise<string> => {
  const electronApi = (window as unknown as {
    electronAPI?: {
      getAppVersion?: () => Promise<string>;
    };
  }).electronAPI;

  if (electronApi?.getAppVersion) {
    try {
      return await electronApi.getAppVersion();
    } catch {
      // fallback below
    }
  }

  return import.meta.env.VITE_APP_VERSION || "unknown";
};

/**
 * Telemetria di licenza verso la dashboard.
 * `app: "corioli-cardiologia"` → BE `tipo: "cardiologia"`.
 */
export const sendHeartbeat = async (
  doctor: Doctor,
  app: "corioli-cardiologia",
  { soloUso = false } = {},
): Promise<HeartbeatResult> => {
  try {
    // Dall'archivio vero anche a guida aperta: i pazienti inventati della
    // prova non vanno contati.
    const [archivio, version] = await Promise.all([
      conteggiArchivioReale(),
      getAppVersion(),
    ]);

    const isOnline = navigator.onLine;
    const activeUsers = isOnline ? 1 : 0;
    const offlineUsers = isOnline ? 0 : 1;

    const result = await axios.post(`${import.meta.env.VITE_API_URL}/heartbeat`, {
      id: doctor.id,
      nome: doctor.nome,
      cognome: doctor.cognome,
      email: doctor.email,
      numero_telefono: doctor.telefono,
      specializzazione: doctor.specializzazione,
      tipo: "cardiologia",
      app,
      version,
      activeUsers,
      offlineUsers,
      patients: archivio.pazienti,
      visits: archivio.visite,
      prescriptions: archivio.ricette,
      usage: usoDaInviare(doctor.id),
      // `npm run dev` parla con lo stesso server: non è un medico vero.
      test: import.meta.env.DEV,
    });

    // Licenza dell'abbonamento: i backend precedenti non la mandano, e allora
    // resta quella salvata l'ultima volta.
    const license = result.data?.license as LicenzaServer | null | undefined;
    if (!soloUso && license && typeof license.required === "boolean") {
      await salvaLicenza(license);
    }

    return {
      blocked: Boolean(result.data?.blocked),
      reason: typeof result.data?.reason === "string" ? result.data.reason : null,
    };
  } catch (e) {
    console.error("sendHeartbeat:", e);
    return { blocked: null, reason: null };
  }
};

const OGNI_MS = 5 * 60 * 1000;

/**
 * La navbar manda l'heartbeat solo cambiando pagina, e nella visita non c'è: chi
 * scriveva un referto per un quarto d'ora risultava offline. Qui la licenza non
 * si aggiorna, per non cambiare schermata a chi sta scrivendo.
 */
export function avviaHeartbeatPeriodico(): void {
  window.setInterval(() => {
    void DoctorService.getDoctor().then((doctor) => {
      if (doctor?.id?.trim()) return sendHeartbeat(doctor, "corioli-cardiologia", { soloUso: true });
    });
  }, OGNI_MS);
}
