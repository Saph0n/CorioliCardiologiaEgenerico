import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Card,
  CardBody,
  Button,
  Select,
  SelectItem,
  Switch,
  Divider,
  Input,
  Chip,
  Tabs,
  Tab,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
  Progress,
  Tooltip,
} from "@nextui-org/react";
import {
  User,
  Users,
  Search,
  RefreshCw,
  Database,
  Building2,
  Settings as SettingsIcon,
  FileText,
  Plus,
  Trash2,
  Edit,
  Shield,
  ExternalLink,
  Download,
  Circle,
  CheckCircle2,
  HelpCircle,
  ArrowUpCircle,
  Pill,
  ChevronUp,
  ChevronDown,
  Printer,
  CreditCard,
  Signature,
  Stethoscope,
  Info,
  HardDrive,
  Cloud,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { SezioneImpostazioni } from "../../components/impostazioni/SezioneImpostazioni";
import { PRIVACY_POLICY_URL, PRIVACY_CONTACT_EMAIL } from "../../constants/privacy";
import { ExportService } from "../../services/ExportService";
import SezioneAccount from "../../components/account/SezioneAccount";
import { PageHeader } from "../../components/PageHeader";
import BackupManager from "../../components/BackupManager";
import { TemplateEditorModal } from "../../components/TemplateEditorModal";
import { ConfirmDangerModal } from "../../components/ConfirmDangerModal";
import { FirmaTimbroCard } from "../../components/FirmaTimbroCard";
import { CodiceFiscaleValue } from "../../components/CodiceFiscaleValue";
import {
  DoctorService,
  TemplateService,
  PatientService,
  VisitService,
  DocumentService,
  PreferenceService,
  BackupService,
} from "../../services/OfflineServices";
import { MedicalTemplate, type TitoloMedico } from "../../types/Storage";
import { normalizeRegistro } from "../../utils/gruppiRicerca";
import { SOGLIA_CAC_PREDEFINITA } from "../../utils/tcCoronarica";
import {
  GRUPPI_MODULI,
  MODULI_VISITA_SPENTI,
  leggiModuliVisita,
  leggiProntuarioAttivo,
  moduliDelGruppo,
  type ChiaveModuloOpzionale,
  type ModuliVisitaAttivi,
} from "../../utils/moduliVisita";
import { doveCompareModello } from "../../utils/sezioniModelli";
import { useRegisterUnsavedChanges } from "../../contexts/UnsavedChangesContext";
import AnteprimaIntestazione from "../../components/profilo/AnteprimaIntestazione";
import { getMissingDoctorProfileFields, TITOLI_MEDICO, titoloMedico } from "../../utils/doctorProfile";
import { normalizzaPartitaIva, validatePartitaIva } from "../../utils/formValidation";
import {
  AnamnesiConfig,
  AnamnesiVisitType,
  AnamnesiMode,
  AnamnesiTypeConfig,
  ANAMNESI_VISIT_TYPES,
  ANAMNESI_VISIT_TYPE_LABELS,
  getAnamnesiCampoMeta,
  createDefaultAnamnesiConfig,
  parseAnamnesiConfig,
  sanitizeAnamnesiEtichetta,
  MAX_ANAMNESI_ETICHETTA_LEN,
  MAX_ANAMNESI_SEZIONI,
  genAnamnesiCustomKey,
} from "../../utils/anamnesiStrutturata";
import { AppModal } from "../../components/AppModal";
import { formatPatientDisplayName } from "../../utils/patientDisplay";
import { useAbbonamento } from "../../contexts/useAbbonamento";

/** Campi obbligatori del profilo senza l'email, che sta nella sezione Account. */
const mancantiProfilo = (p: Parameters<typeof getMissingDoctorProfileFields>[0]) =>
  getMissingDoctorProfileFields(p).filter((campo) => campo !== "Email");

type SettingsNoticeScope = "profilo" | "ambulatori" | "dati" | "modelli" | "duplicati";

type SettingsNotice = {
  scope: SettingsNoticeScope;
  type: "success" | "error";
  message: string;
};

// ID della scheda Microsoft Store di "Corioli Cardiologia" (Partner Center).
// Non e' quello di Corioli ginecologia (9P24WMFJW58N): con quello il pulsante
// "Cerca aggiornamenti" porterebbe alla scheda dell'altra app.
const CORIOLI_MS_STORE_ID = "9NM6RX4PNBDK";
const CORIOLI_MS_STORE_WEB = `https://apps.microsoft.com/detail/${CORIOLI_MS_STORE_ID}?hl=it-it&gl=IT`;
const CORIOLI_MS_STORE_APP = `ms-windows-store://pdp/?ProductId=${CORIOLI_MS_STORE_ID}`;

const SU_MAC = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);

async function openCorioliMicrosoftStore() {
  const api = (
    window as unknown as {
      electronAPI?: {
        openExternal?: (url: string) => Promise<{ ok?: boolean }>;
      };
    }
  ).electronAPI;

  if (!api?.openExternal) {
    window.open(CORIOLI_MS_STORE_WEB, "_blank", "noopener,noreferrer");
    return;
  }

  const storeResult = await api.openExternal(CORIOLI_MS_STORE_APP);
  if (!storeResult?.ok) {
    await api.openExternal(CORIOLI_MS_STORE_WEB);
  }
}

function SettingsSectionNotice({
  scope,
  notice,
}: {
  scope: SettingsNoticeScope;
  notice: SettingsNotice | null;
}) {
  if (!notice || notice.scope !== scope) return null;

  return (
    <div
      role="status"
      className={`mb-3 rounded-lg border px-3 py-2 text-sm animate-in fade-in duration-200 ${
        notice.type === "success"
          ? "corioli-feedback-success"
          : "border-danger/30 bg-danger-50 text-danger-800"
      }`}
    >
      {notice.message}
    </div>
  );
}

/** L'indice a sinistra, a gruppi, nell'ordine della pagina. */
const GRUPPI_INDICE_IMPOSTAZIONI: {
  gruppo: string;
  voci: { id: string; label: string; icon: LucideIcon }[];
}[] = [
  {
    gruppo: "Account",
    voci: [
      { id: "impostazioni-account", label: "Account Corioli", icon: UserRound },
    ],
  },
  {
    gruppo: "Studio",
    voci: [
      { id: "impostazioni-profilo", label: "Profilo", icon: User },
      { id: "impostazioni-ambulatori", label: "Ambulatori", icon: Building2 },
      { id: "impostazioni-firma", label: "Firma olografica", icon: Signature },
    ],
  },
  {
    gruppo: "Referti",
    voci: [
      { id: "impostazioni-visita", label: "Visita e referto", icon: Stethoscope },
      { id: "impostazioni-modelli", label: "Modelli dei referti", icon: FileText },
    ],
  },
  {
    gruppo: "Dati",
    voci: [
      { id: "impostazioni-dati", label: "Dati e backup", icon: Database },
      { id: "impostazioni-doppioni", label: "Pazienti doppi", icon: Users },
    ],
  },
  {
    gruppo: "Corioli",
    voci: [{ id: "impostazioni-info", label: "Informazioni", icon: Info }],
  },
];

const VOCI_INDICE_IMPOSTAZIONI = GRUPPI_INDICE_IMPOSTAZIONI.flatMap((g) => g.voci);

const SettingsScreen = () => {
  const navigate = useNavigate();
  const [parametriUrl] = useSearchParams();

  /**
   * `?sezione=impostazioni-firma` porta alla sezione: ci arriva l'editor dei
   * modelli di stampa, quando dice "carica la firma" o "completa il profilo".
   * La pagina si costruisce mentre carica i dati, quindi si riprova per un
   * paio di secondi finche' la sezione non c'e'.
   */
  useEffect(() => {
    const sezione = parametriUrl.get("sezione");
    if (!sezione) return;
    let tentativi = 0;
    const timer = window.setInterval(() => {
      const el = document.getElementById(sezione);
      tentativi++;
      if (el || tentativi > 15) {
        window.clearInterval(timer);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [parametriUrl]);

  // L'abbonamento compare solo quando il server chiede la licenza.
  const mostraAbbonamento = useAbbonamento().stato.tipo !== "libero";

  /**
   * La sezione che si sta leggendo, evidenziata nell'indice: senza, in una
   * pagina lunga non si capiva a che punto si era.
   */
  const [sezioneAttiva, setSezioneAttiva] = useState<string | null>(null);
  useEffect(() => {
    const aggiorna = () => {
      const presenti = VOCI_INDICE_IMPOSTAZIONI.filter((v) => document.getElementById(v.id));
      let attiva: string | null = null;
      for (const v of presenti) {
        const el = document.getElementById(v.id);
        // Attiva e' la sezione che occupa la parte alta dello schermo: con una
        // soglia fissa appena sotto la navbar l'indice restava indietro di una.
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.4) attiva = v.id;
      }
      // In fondo alla pagina l'ultima sezione, corta, non arriva mai in alto.
      const inFondo =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (inFondo && presenti.length > 0) attiva = presenti[presenti.length - 1].id;
      setSezioneAttiva(attiva ?? presenti[0]?.id ?? null);
    };
    aggiorna();
    window.addEventListener("scroll", aggiorna, { passive: true });
    return () => window.removeEventListener("scroll", aggiorna);
  }, []);
  // ... state declarations ...
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [pdfTheme, setPdfTheme] = useState("light");
  const [signatureStampImage, setSignatureStampImage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<SettingsNotice | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback(
    (
      scope: SettingsNoticeScope,
      type: "success" | "error",
      message: string,
      ms = 3000,
    ) => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      setNotice({ scope, type, message });
      if (ms > 0) {
        noticeTimerRef.current = setTimeout(() => {
          setNotice((current) =>
            current?.scope === scope && current.message === message
              ? null
              : current,
          );
        }, ms);
      }
    },
    [],
  );

  const clearNotice = useCallback((scope?: SettingsNoticeScope) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    if (!scope) {
      setNotice(null);
      return;
    }
    setNotice((current) => (current?.scope === scope ? null : current));
  }, []);

  const [doctorInfo, setDoctorInfo] = useState<{
    titolo: TitoloMedico;
    nome: string;
    cognome: string;
    email: string;
    telefono: string;
    specializzazione: string;
    partitaIva: string;
    /** Email stampata sui documenti (es. segreteria); vuota = email dell'account. */
    emailDocumenti: string;
  }>({
    titolo: "Dott.",
    nome: "",
    cognome: "",
    email: "",
    telefono: "",
    specializzazione: "",
    partitaIva: "",
    emailDocumenti: "",
  });
  /** Errore della partita IVA, mostrato uscendo dal campo o al salvataggio. */
  const [errorePartitaIva, setErrorePartitaIva] = useState<string | null>(null);
  // Il profilo si mostra in sola lettura: i campi si aprono solo con "Modifica",
  // così non si cambiano per sbaglio. "Annulla" torna all'ultimo salvato.
  const [profiloSalvato, setProfiloSalvato] = useState<typeof doctorInfo | null>(null);
  const [modificaProfilo, setModificaProfilo] = useState(false);
  // Uscire dalla pagina col profilo modificato e non salvato: l'avviso dice
  // quali campi e riporta qui per salvarli.
  const CAMPI_PROFILO = {
    titolo: "Titolo",
    nome: "Nome",
    cognome: "Cognome",
    specializzazione: "Specializzazione",
    telefono: "Telefono",
    partitaIva: "Partita IVA",
    emailDocumenti: "Email sui documenti",
  } as const;
  const campiNonSalvati = modificaProfilo
    ? (Object.keys(CAMPI_PROFILO) as (keyof typeof CAMPI_PROFILO)[])
        .filter((k) =>
          profiloSalvato
            ? (doctorInfo[k] ?? "").trim() !== (profiloSalvato[k] ?? "").trim()
            : k !== "titolo" && (doctorInfo[k] ?? "").trim() !== "",
        )
        .map((k) => CAMPI_PROFILO[k])
    : [];
  useRegisterUnsavedChanges("impostazioni-profilo", campiNonSalvati.length > 0, {
    dove: "Profilo del medico",
    cosa: campiNonSalvati,
    mostra: () => {
      const sezione = document.getElementById("impostazioni-profilo");
      sezione?.scrollIntoView({ behavior: "smooth", block: "start" });
      // Un attimo di evidenza, per far capire dove guardare.
      sezione?.classList.add("ring-2", "ring-warning-400");
      window.setTimeout(() => sezione?.classList.remove("ring-2", "ring-warning-400"), 2200);
    },
  });
  // Email confermata con il codice: un'email nuova si salva solo dopo la conferma.
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [emailVerificata, setEmailVerificata] = useState<string | null>(null);

  // Template State
  const [templates, setTemplates] = useState<MedicalTemplate[]>([]);
  const [selectedCategory, setSelectedCategory] =
    useState<MedicalTemplate["category"]>("visita");
  const {
    isOpen: isTemplateModalOpen,
    onOpen: onTemplateModalOpen,
    onClose: onTemplateModalClose,
  } = useDisclosure();
  const {
    isOpen: isDeleteTemplateOpen,
    onOpen: onDeleteTemplateOpen,
    onClose: onDeleteTemplateClose,
  } = useDisclosure();
  const [currentTemplate, setCurrentTemplate] = useState<
    Partial<MedicalTemplate>
  >({
    label: "",
    text: "",
    category: "visita",
    section: "prestazione",
  });
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  const [templateToDelete, setTemplateToDelete] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [isDeletingTemplate, setIsDeletingTemplate] = useState(false);

  // Data stats
  const [patientCount, setPatientCount] = useState(0);
  const [visitCount, setVisitCount] = useState(0);
  const [docCount, setDocCount] = useState(0);
  const [lastBackupDate, setLastBackupDate] = useState<string | null>(null);
  const [backupInCorso, setBackupInCorso] = useState(false);

  const [ambulatori, setAmbulatori] = useState<any[]>([]);
  const [savingAmbulatori, setSavingAmbulatori] = useState(false);

  const [newAmbulatorio, setNewAmbulatorio] = useState({
    nome: "",
    indirizzo: "",
    citta: "",
    cap: "",
    telefono: "",
    email: "",
    isPrimario: false,
  });
  const {
    isOpen: isEditAmbulatorioOpen,
    onOpen: onEditAmbulatorioOpen,
    onClose: onEditAmbulatorioClose,
  } = useDisclosure();
  const {
    isOpen: isDeleteAmbulatorioOpen,
    onOpen: onDeleteAmbulatorioOpen,
    onClose: onDeleteAmbulatorioClose,
  } = useDisclosure();
  const {
    isOpen: isDeleteDuplicateOpen,
    onOpen: onDeleteDuplicateOpen,
    onClose: onDeleteDuplicateClose,
  } = useDisclosure();
  const [editAmbulatorio, setEditAmbulatorio] = useState<{
    id: string;
    nome: string;
    indirizzo: string;
    citta: string;
    cap: string;
    telefono: string;
    email: string;
  } | null>(null);
  const [ambulatorioToDelete, setAmbulatorioToDelete] = useState<{
    id: string;
    nome: string;
  } | null>(null);
  const [duplicatePatientToDelete, setDuplicatePatientToDelete] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const [preferences, setPreferences] = useState({
    nuoviPazienti: true,
    visiteCompletate: true,
    promemoriGiornalieri: false,
    modalitaCompatta: false,
    animazioniRidotte: false,
    anamnesiConfig: createDefaultAnamnesiConfig() as AnamnesiConfig,
    gruppiRicercaEnabled: false,
    gruppiRicerca: [] as string[],
    showDoctorPhoneInPdf: true,
    showDoctorEmailInPdf: true,
    // Vale solo se nel profilo c'e' l'immagine della firma: senza, il referto
    // resta senza blocco firma come l'ha voluto il cardiologo.
    firmaSulReferto: true,
    sogliaCacSevera: SOGLIA_CAC_PREDEFINITA as number,
    moduliVisita: { ...MODULI_VISITA_SPENTI } as ModuliVisitaAttivi,
    prontuarioEnabled: false,
  });
  const [duplicateGroups, setDuplicateGroups] = useState<
    Array<{ key: string; patients: any[] }>
  >([]);
  const [loadingDuplicates, setLoadingDuplicates] = useState(false);
  const [processingDuplicateId, setProcessingDuplicateId] = useState<
    string | null
  >(null);
  const [processingDuplicateGroupKey, setProcessingDuplicateGroupKey] =
    useState<string | null>(null);
  const [duplicateSearch, setDuplicateSearch] = useState("");
  const [duplicateCheckProgress, setDuplicateCheckProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [mergeConflictOpen, setMergeConflictOpen] = useState(false);
  const [mergeConflictData, setMergeConflictData] = useState<{
    groupKey: string;
    target: any;
    sources: any[];
    conflictFields: Array<{
      key: string;
      label: string;
      options: string[];
      defaultValue: string;
      generatedByValue?: Record<string, boolean>;
    }>;
    basePayload: Record<string, any>;
  } | null>(null);
  const [mergeSelections, setMergeSelections] = useState<
    Record<string, string>
  >({});

  const [appVersion, setAppVersion] = useState<string>("");
  const [isOnline, setIsOnline] = useState(() => typeof navigator !== "undefined" && navigator.onLine);


  // Carica dati iniziali
  useEffect(() => {
    loadDoctorData();
    loadPreferences();
    loadTemplates();
  }, []);

  useEffect(() => {
    const onBackupCompleted = (event: Event) => {
      const date = (event as CustomEvent<{ lastBackupDate?: string }>).detail
        ?.lastBackupDate;
      if (!date) return;
      setLastBackupDate(date);
      setPreferences((prev) => ({ ...prev, lastBackupDate: date }));
    };
    window.addEventListener('corioli-backup-completed', onBackupCompleted);
    return () =>
      window.removeEventListener('corioli-backup-completed', onBackupCompleted);
  }, []);

  useEffect(() => {
    const loadCounts = async () => {
      try {
        // Solo i conteggi: leggere tutto (documenti compresi) per contarli
        // costava quanto aprire l'intero archivio.
        const [patients, visits, docs] = await Promise.all([
          PatientService.countPatients(),
          VisitService.countVisits(),
          DocumentService.countDocuments(),
        ]);
        setPatientCount(patients);
        setVisitCount(visits);
        setDocCount(docs);
      } catch {
        // ignore
      }
    };
    loadCounts();
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    const api = (window as unknown as {
      electronAPI?: { getAppVersion?: () => Promise<string> };
    }).electronAPI;
    if (api?.getAppVersion) {
      api.getAppVersion().then((v) => setAppVersion(v || ""));
    } else if (typeof import.meta.env.VITE_APP_VERSION === "string") {
      setAppVersion(import.meta.env.VITE_APP_VERSION);
    }
  }, []);

  const loadTemplates = async () => {
    try {
      const allTemplates = await TemplateService.getAllTemplates();
      setTemplates(allTemplates);
    } catch (e) {
      console.error("Errore caricamento template", e);
    }
  };

  const handleEditTemplate = (template: MedicalTemplate) => {
    setCurrentTemplate(template);
    onTemplateModalOpen();
  };

  const handleNewTemplate = () => {
    const sectionByCategory: Record<string, string> = {
      visita: "prestazione",
      terapie: "generale",
      esame_complementare: "nome",
      certificato: "generale",
    };
    setCurrentTemplate({
      label: "",
      text: "",
      category: selectedCategory,
      section: sectionByCategory[selectedCategory] ?? "prestazione",
    });
    onTemplateModalOpen();
  };

  const handleSaveTemplate = async (template: Partial<MedicalTemplate>) => {
    setIsSavingTemplate(true);
    try {
      if (template.id) {
        await TemplateService.updateTemplate(template.id, template);
      } else {
        await TemplateService.addTemplate(
          template as Omit<MedicalTemplate, "id">,
        );
      }
      await loadTemplates();
      onTemplateModalClose();
      showNotice("modelli", "success", "Modello salvato con successo");
    } catch (e) {
      showNotice("modelli", "error", "Errore salvataggio template", 5000);
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const requestDeleteTemplate = (template: MedicalTemplate) => {
    setTemplateToDelete({ id: template.id, label: template.label });
    onDeleteTemplateOpen();
  };

  const confirmDeleteTemplate = async () => {
    if (!templateToDelete) return;
    setIsDeletingTemplate(true);
    try {
      await TemplateService.deleteTemplate(templateToDelete.id);
      await loadTemplates();
      onDeleteTemplateClose();
      setTemplateToDelete(null);
      showNotice("modelli", "success", "Modello eliminato");
    } catch (e) {
      showNotice("modelli", "error", "Errore eliminazione template", 5000);
    } finally {
      setIsDeletingTemplate(false);
    }
  };

  const loadDoctorData = async () => {
    try {
      const doctor = await DoctorService.getDoctor();
      if (doctor) {
        const profilo = {
          titolo: titoloMedico(doctor),
          nome: doctor.nome,
          cognome: doctor.cognome,
          email: doctor.email,
          telefono: doctor.telefono || "",
          specializzazione: doctor.specializzazione || "",
          partitaIva: doctor.partitaIva || "",
          emailDocumenti: doctor.emailDocumenti || "",
        };
        setDoctorInfo(profilo);
        setProfiloSalvato(profilo);
        setDoctorId(doctor.id);
        setEmailVerificata(doctor.emailVerificata ?? null);
        // Profilo incompleto (primo avvio): si apre direttamente da compilare.
        setModificaProfilo(mancantiProfilo(profilo).length > 0);
        setAmbulatori(doctor.ambulatori || []);
        setSignatureStampImage(doctor.signatureStampImage || "");
      } else {
        setModificaProfilo(true);
      }
    } catch (error) {
      console.error("Errore nel caricamento dati dottore:", error);
    }
  };

  const loadPreferences = async () => {
    try {
      const prefs = await PreferenceService.getPreferences();
      if (prefs) {
        setPreferences((prev) => ({
          ...prev,
          ...prefs,
          // Normalizza/migra sempre la struttura anamnesi (vecchio booleano incluso)
          anamnesiConfig: parseAnamnesiConfig(prefs),
          gruppiRicerca: normalizeRegistro(prefs.gruppiRicerca),
          // Moduli opzionali e prontuario: assenti o scritti male valgono
          // spenti, come vuole la beta.
          moduliVisita: leggiModuliVisita(prefs),
          prontuarioEnabled: leggiProntuarioAttivo(prefs),
        }));
        setNotificationsEnabled((prefs.notificationsEnabled as boolean) ?? true);
        setPdfTheme((prefs.pdfTheme as string) ?? "light");
        if (prefs.lastBackupDate) {
          setLastBackupDate(prefs.lastBackupDate as string);
        }
      }
    } catch (error) {
      console.error("Errore nel caricamento preferenze:", error);
    }
  };

  const savePreferences = async () => {
    const prefs = {
      ...preferences,
      notificationsEnabled,
      pdfTheme,
    };
    await PreferenceService.savePreferences(prefs);
  };

  useEffect(() => {
    savePreferences().catch(console.error);
  }, [preferences, notificationsEnabled, pdfTheme]);

  const handleDoctorInfoChange = (field: string, value: string) => {
    setDoctorInfo((prev) => ({ ...prev, [field]: value }));
  };

  const handlePreferenceChange = (
    field: string,
    value: boolean | number | string | string[] | AnamnesiConfig | ModuliVisitaAttivi,
  ) => {
    setPreferences(prev => ({ ...prev, [field]: value }));
  };

  /**
   * Accende o spegne un singolo modulo opzionale della visita.
   *
   * Aggiorna a partire dallo stato precedente e non dalla copia di questo
   * render: gli interruttori sono sette in fila, e due click ravvicinati
   * perderebbero il primo.
   */
  const handleModuloChange = (
    chiave: ChiaveModuloOpzionale,
    attivo: boolean,
  ) => {
    setPreferences((prev) => ({
      ...prev,
      moduliVisita: { ...prev.moduliVisita, [chiave]: attivo },
    }));
  };

  // ── Helpers configurazione struttura anamnesi (per tipo di visita) ──
  const [isAnamnesiConfigModalOpen, setIsAnamnesiConfigModalOpen] =
    useState(false);
  const [isModuliConfigModalOpen, setIsModuliConfigModalOpen] = useState(false);

  /** Quanti moduli di un gruppo sono accesi: la sintesi sulla card. */
  const moduliAttiviDelGruppo = (gruppo: (typeof GRUPPI_MODULI)[number]["gruppo"]) =>
    moduliDelGruppo(gruppo).filter(
      (modulo) => preferences.moduliVisita?.[modulo.chiave],
    ).length;

  const updateAnamnesiTipo = (
    tipo: AnamnesiVisitType,
    patch: Partial<AnamnesiTypeConfig>,
  ) => {
    const cur = preferences.anamnesiConfig;
    handlePreferenceChange("anamnesiConfig", {
      ...cur,
      [tipo]: { ...cur[tipo], ...patch },
    });
  };

  const setAnamnesiMode = (tipo: AnamnesiVisitType, mode: AnamnesiMode) =>
    updateAnamnesiTipo(tipo, { mode });

  /** Aggiunge una nuova sezione personalizzata (max MAX_ANAMNESI_SEZIONI attive). */
  const addCustomAnamnesiSezione = (tipo: AnamnesiVisitType) => {
    const cfg = preferences.anamnesiConfig[tipo];
    if (cfg.campi.length >= MAX_ANAMNESI_SEZIONI) return;
    const key = genAnamnesiCustomKey();
    const etichette = { ...(cfg.etichette ?? {}) };
    etichette[key] = "Nuova sezione";
    updateAnamnesiTipo(tipo, { campi: [...cfg.campi, key], etichette });
  };

  /** Elimina una sezione (predefinita o personalizzata): chiave + etichetta. */
  const removeAnamnesiSezione = (tipo: AnamnesiVisitType, key: string) => {
    const cfg = preferences.anamnesiConfig[tipo];
    const etichette = { ...(cfg.etichette ?? {}) };
    delete etichette[key];
    updateAnamnesiTipo(tipo, {
      campi: cfg.campi.filter((k) => k !== key),
      etichette,
    });
  };

  const moveAnamnesiCampo = (
    tipo: AnamnesiVisitType,
    key: string,
    dir: -1 | 1,
  ) => {
    const campi = [...preferences.anamnesiConfig[tipo].campi];
    const i = campi.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= campi.length) return;
    [campi[i], campi[j]] = [campi[j], campi[i]];
    updateAnamnesiTipo(tipo, { campi });
  };

  /** Imposta (o azzera, se vuota) l'etichetta personalizzata di una sezione. */
  const setAnamnesiEtichetta = (
    tipo: AnamnesiVisitType,
    key: string,
    value: string,
  ) => {
    const next = sanitizeAnamnesiEtichetta(value);
    const etichette = { ...(preferences.anamnesiConfig[tipo].etichette ?? {}) };
    if (next.trim()) etichette[key] = next;
    else delete etichette[key];
    updateAnamnesiTipo(tipo, { etichette });
  };

  const normalizeName = (value: string) =>
    (value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z\s]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

  const normalizeSearchText = (value: string) =>
    (value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  const normalizeFieldValue = (field: string, value: string) => {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (field === "telefono") return raw.replace(/[^\d+]/g, "");
    if (field === "email") return raw.toLowerCase();
    if (field === "codiceFiscale") return raw.toUpperCase();
    if (field === "dataNascita") return raw;
    return raw.toLowerCase();
  };

  const uniqueValues = (values: string[]) => {
    const out: string[] = [];
    for (const v of values) {
      const clean = String(v || "").trim();
      if (!clean) continue;
      if (!out.includes(clean)) out.push(clean);
    }
    return out;
  };

  const isValidCodiceFiscale = (cf: string) => {
    const code = (cf || "").trim().toUpperCase();
    if (!/^[A-Z]{6}[0-9]{2}[A-Z][0-9]{2}[A-Z][0-9]{3}[A-Z]$/.test(code))
      return false;

    const oddMap: Record<string, number> = {
      "0": 1,
      "1": 0,
      "2": 5,
      "3": 7,
      "4": 9,
      "5": 13,
      "6": 15,
      "7": 17,
      "8": 19,
      "9": 21,
      A: 1,
      B: 0,
      C: 5,
      D: 7,
      E: 9,
      F: 13,
      G: 15,
      H: 17,
      I: 19,
      J: 21,
      K: 2,
      L: 4,
      M: 18,
      N: 20,
      O: 11,
      P: 3,
      Q: 6,
      R: 8,
      S: 12,
      T: 14,
      U: 16,
      V: 10,
      W: 22,
      X: 25,
      Y: 24,
      Z: 23,
    };
    const evenMap: Record<string, number> = {
      "0": 0,
      "1": 1,
      "2": 2,
      "3": 3,
      "4": 4,
      "5": 5,
      "6": 6,
      "7": 7,
      "8": 8,
      "9": 9,
      A: 0,
      B: 1,
      C: 2,
      D: 3,
      E: 4,
      F: 5,
      G: 6,
      H: 7,
      I: 8,
      J: 9,
      K: 10,
      L: 11,
      M: 12,
      N: 13,
      O: 14,
      P: 15,
      Q: 16,
      R: 17,
      S: 18,
      T: 19,
      U: 20,
      V: 21,
      W: 22,
      X: 23,
      Y: 24,
      Z: 25,
    };

    let sum = 0;
    for (let i = 0; i < 15; i++) {
      const c = code[i];
      sum += (i + 1) % 2 === 0 ? evenMap[c] : oddMap[c];
    }
    const expected = String.fromCharCode(65 + (sum % 26));
    return expected === code[15];
  };

  const choosePreferredCodiceFiscale = (
    values: string[],
    targetValue: string,
    generatedByValue: Record<string, boolean>,
    targetGenerated: boolean,
  ) => {
    const candidates = uniqueValues(
      values.map((v) => String(v || "").toUpperCase()),
    ).filter(Boolean);
    if (candidates.length === 0) return "";
    const validCandidates = candidates.filter(isValidCodiceFiscale);
    const pool = validCandidates.length > 0 ? validCandidates : candidates;
    const nonGeneratedPool = pool.filter((cf) => !generatedByValue[cf]);
    const targetUpper = String(targetValue || "").toUpperCase();

    if (targetUpper && pool.includes(targetUpper) && !targetGenerated)
      return targetUpper;
    if (nonGeneratedPool.length > 0) return nonGeneratedPool[0];
    if (targetUpper && pool.includes(targetUpper)) return targetUpper;
    return pool[0];
  };

  const levenshteinDistanceAtMost = (
    a: string,
    b: string,
    maxDistance: number,
  ) => {
    if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;
    const dp = Array.from({ length: a.length + 1 }, () =>
      new Array<number>(b.length + 1).fill(0),
    );
    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let rowMin = Number.MAX_SAFE_INTEGER;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost,
        );
        rowMin = Math.min(rowMin, dp[i][j]);
      }
      if (rowMin > maxDistance) return maxDistance + 1;
    }
    return dp[a.length][b.length];
  };

  const areLikelyDuplicatePatients = (a: any, b: any) => {
    const nameA = normalizeName(a.nome || "");
    const nameB = normalizeName(b.nome || "");
    const surnameA = normalizeName(a.cognome || "");
    const surnameB = normalizeName(b.cognome || "");
    if (!nameA && !surnameA) return false;
    if (!nameB && !surnameB) return false;

    const exact = nameA === nameB && surnameA === surnameB;
    if (exact) return true;

    const sameSurnameNearName =
      surnameA === surnameB &&
      nameA.length >= 3 &&
      nameB.length >= 3 &&
      levenshteinDistanceAtMost(nameA, nameB, 1) <= 1;
    if (sameSurnameNearName) return true;

    const sameNameNearSurname =
      nameA === nameB &&
      surnameA.length >= 3 &&
      surnameB.length >= 3 &&
      levenshteinDistanceAtMost(surnameA, surnameB, 1) <= 1;
    if (sameNameNearSurname) return true;

    const swappedTokens =
      `${nameA} ${surnameA}`.trim() === `${surnameB} ${nameB}`.trim();
    return swappedTokens;
  };

  const loadDuplicateGroups = async () => {
    setLoadingDuplicates(true);
    setDuplicateCheckProgress(null);
    try {
      const patients = await PatientService.getAllPatients();
      const n = patients.length;
      setDuplicateCheckProgress({ current: 0, total: Math.max(1, n) });
      const parent = Array.from({ length: n }, (_, i) => i);
      const find = (x: number): number => {
        if (parent[x] !== x) parent[x] = find(parent[x]);
        return parent[x];
      };
      const union = (a: number, b: number) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent[rb] = ra;
      };

      for (let i = 0; i < n; i++) {
        setDuplicateCheckProgress({ current: i + 1, total: Math.max(1, n) });
        if (i > 0 && i % 25 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
        for (let j = i + 1; j < n; j++) {
          if (areLikelyDuplicatePatients(patients[i], patients[j])) {
            union(i, j);
          }
        }
      }

      const groups = new Map<number, any[]>();
      for (let i = 0; i < n; i++) {
        const root = find(i);
        const arr = groups.get(root) || [];
        arr.push(patients[i]);
        groups.set(root, arr);
      }

      const formatted = Array.from(groups.values())
        .filter((g) => g.length > 1)
        .map((g, idx) => ({
          key: `dup-${idx}-${g.map((p) => p.id).join("-")}`,
          patients: g.sort((a, b) =>
            (a.createdAt || "").localeCompare(b.createdAt || ""),
          ),
        }))
        .sort((a, b) => b.patients.length - a.patients.length);

      setDuplicateGroups(formatted);
    } catch (e) {
      console.error("Errore caricamento doppioni:", e);
      showNotice("duplicati", "error", "Errore durante il controllo doppioni.", 5000);
    } finally {
      setLoadingDuplicates(false);
      setDuplicateCheckProgress(null);
    }
  };

  const requestDeleteDuplicatePatient = (
    patientId: string,
    nome?: string,
    cognome?: string,
  ) => {
    const label =
      nome && cognome ? `${nome} ${cognome}` : "questo paziente";
    setDuplicatePatientToDelete({ id: patientId, label });
    onDeleteDuplicateOpen();
  };

  const confirmDeleteDuplicatePatient = async () => {
    if (!duplicatePatientToDelete) return;
    const patientId = duplicatePatientToDelete.id;
    setProcessingDuplicateId(patientId);
    clearNotice("duplicati");
    try {
      await PatientService.deletePatient(patientId);
      showNotice("duplicati", "success", "Paziente duplicato eliminato.");
      const [patients, visits] = await Promise.all([
        PatientService.countPatients(),
        VisitService.countVisits(),
      ]);
      setPatientCount(patients);
      setVisitCount(visits);
      setDuplicateGroups((prev) =>
        prev
          .map((g) => ({
            ...g,
            patients: g.patients.filter((p) => p.id !== patientId),
          }))
          .filter((g) => g.patients.length > 1),
      );
      onDeleteDuplicateClose();
      setDuplicatePatientToDelete(null);
    } catch (e: any) {
      showNotice(
        "duplicati",
        "error",
        "Errore durante eliminazione duplicato: " + (e?.message || "errore"),
        5000,
      );
    } finally {
      setProcessingDuplicateId(null);
    }
  };

  const executeMergeDuplicateGroup = async (
    groupKey: string,
    target: any,
    sources: any[],
    payload: Record<string, any>,
  ) => {
    setProcessingDuplicateGroupKey(groupKey);
    setProcessingDuplicateId(target.id);
    clearNotice("duplicati");
    try {
      for (const source of sources) {
        const visits = await VisitService.getVisitsByPatientId(source.id);
        for (const visit of visits) {
          await VisitService.updateVisit(visit.id, { patientId: target.id });
        }
      }

      if (Object.keys(payload).length > 0) {
        await PatientService.updatePatient(target.id, payload);
      }

      for (const source of sources) {
        await PatientService.deletePatient(source.id);
      }

      setDuplicateGroups((prev) => prev.filter((g) => g.key !== groupKey));
      const [patients, visits] = await Promise.all([
        PatientService.countPatients(),
        VisitService.countVisits(),
      ]);
      setPatientCount(patients);
      setVisitCount(visits);
      showNotice(
        "duplicati",
        "success",
        `Doppioni uniti con successo (mantenuto: ${formatPatientDisplayName(target) ?? "senza nome"}).`,
      );
    } catch (e: any) {
      showNotice(
        "duplicati",
        "error",
        "Errore durante merge duplicati: " + (e?.message || "errore"),
        5000,
      );
    } finally {
      setProcessingDuplicateGroupKey(null);
      setProcessingDuplicateId(null);
    }
  };

  type ConflictField = {
    key: string;
    label: string;
    options: string[];
    defaultValue: string;
    generatedByValue?: Record<string, boolean>;
  };

  const buildMergeData = (groupPatients: any[]) => {
    if (!groupPatients || groupPatients.length < 2) return null;
    const completenessScore = (p: any) =>
      [
        p.nome,
        p.cognome,
        p.dataNascita,
        p.luogoNascita,
        p.email,
        p.telefono,
        p.indirizzo,
        p.codiceFiscale,
      ].filter((v) => !!String(v || "").trim()).length;

    const sorted = [...groupPatients].sort(
      (a, b) => completenessScore(b) - completenessScore(a),
    );
    const target = sorted[0];
    const sources = sorted.slice(1);
    const all = [target, ...sources];

    const fieldDefs = [
      { key: "codiceFiscale", label: "Codice Fiscale" },
      { key: "telefono", label: "Telefono" },
      { key: "email", label: "Email" },
      { key: "dataNascita", label: "Data di nascita" },
      { key: "luogoNascita", label: "Luogo di nascita" },
      { key: "indirizzo", label: "Indirizzo" },
    ];

    const basePayload: Record<string, any> = {};
    const conflictFields: ConflictField[] = [];

    for (const field of fieldDefs) {
      const rawValues = uniqueValues(
        all.map((p) => {
          const raw = String(p[field.key] || "").trim();
          return field.key === "codiceFiscale" ? raw.toUpperCase() : raw;
        }),
      );
      if (rawValues.length === 0) continue;

      const generatedByValue: Record<string, boolean> = {};
      if (field.key === "codiceFiscale") {
        for (const p of all) {
          const raw = String(p.codiceFiscale || "")
            .trim()
            .toUpperCase();
          if (!raw) continue;
          generatedByValue[raw] =
            generatedByValue[raw] || Boolean(p.codiceFiscaleGenerato);
        }
      }

      const normalizedUnique = uniqueValues(
        rawValues.map((v) => normalizeFieldValue(field.key, v)),
      );
      const hasConflict = normalizedUnique.length > 1;

      if (!hasConflict) {
        const mergedValue = rawValues[0];
        if (
          mergedValue &&
          String(target[field.key] || "").trim() !== mergedValue
        ) {
          basePayload[field.key] = mergedValue;
        }
        if (
          field.key === "codiceFiscale" &&
          mergedValue &&
          Boolean(target.codiceFiscaleGenerato) !==
            Boolean(generatedByValue[mergedValue])
        ) {
          basePayload.codiceFiscaleGenerato = Boolean(
            generatedByValue[mergedValue],
          );
        }
        continue;
      }

      const defaultValue =
        field.key === "codiceFiscale"
          ? choosePreferredCodiceFiscale(
              rawValues,
              target.codiceFiscale,
              generatedByValue,
              Boolean(target.codiceFiscaleGenerato),
            )
          : String(target[field.key] || "").trim() || rawValues[0];

      conflictFields.push({
        key: field.key,
        label: field.label,
        options: rawValues,
        defaultValue,
        generatedByValue:
          field.key === "codiceFiscale" ? generatedByValue : undefined,
      });
    }

    return { target, sources, basePayload, conflictFields };
  };

  const mergeDuplicateGroup = async (
    groupKey: string,
    groupPatients: any[],
  ) => {
    const data = buildMergeData(groupPatients);
    if (!data) return;

    if (data.conflictFields.length === 0) {
      await executeMergeDuplicateGroup(
        groupKey,
        data.target,
        data.sources,
        data.basePayload,
      );
      return;
    }

    const initialSelections: Record<string, string> = {};
    for (const f of data.conflictFields) {
      initialSelections[f.key] = f.defaultValue;
    }

    setMergeConflictData({
      groupKey,
      target: data.target,
      sources: data.sources,
      conflictFields: data.conflictFields,
      basePayload: data.basePayload,
    });
    setMergeSelections(initialSelections);
    setMergeConflictOpen(true);
  };

  const mergeDuplicateGroupAuto = async (
    groupKey: string,
    groupPatients: any[],
  ) => {
    const data = buildMergeData(groupPatients);
    if (!data) return;
    const finalPayload: Record<string, any> = { ...data.basePayload };
    for (const f of data.conflictFields) {
      finalPayload[f.key] = f.defaultValue;
      if (f.key === "codiceFiscale") {
        finalPayload.codiceFiscaleGenerato = Boolean(
          f.generatedByValue?.[f.defaultValue],
        );
      }
    }
    await executeMergeDuplicateGroup(
      groupKey,
      data.target,
      data.sources,
      finalPayload,
    );
  };

  const [mergingAll, setMergingAll] = useState(false);

  const mergeAllDuplicateGroups = async () => {
    if (duplicateGroups.length === 0) return;
    if (
      !confirm(
        `Unire tutti i ${duplicateGroups.length} gruppi di doppioni? Per ogni gruppo verrà mantenuto il paziente con più dati e i conflitti risolti con i valori predefiniti.`,
      )
    )
      return;
    clearNotice("duplicati");
    setMergingAll(true);
    const groups = [...duplicateGroups];
    let done = 0;
    try {
      for (const group of groups) {
        await mergeDuplicateGroupAuto(group.key, group.patients);
        done += 1;
      }
      showNotice("duplicati", "success", `Uniti ${done} gruppi di doppioni.`, 5000);
    } catch (e: any) {
      showNotice(
        "duplicati",
        "error",
        `Errore durante unione gruppi: ${e?.message || "errore"}. Uniti ${done} di ${groups.length}.`,
        5000,
      );
    } finally {
      setMergingAll(false);
    }
  };

  const confirmMergeWithSelections = async () => {
    if (!mergeConflictData) return;
    const { groupKey, target, sources, conflictFields, basePayload } =
      mergeConflictData;
    const finalPayload: Record<string, any> = { ...basePayload };

    for (const field of conflictFields) {
      const selected = String(
        mergeSelections[field.key] || field.defaultValue || "",
      ).trim();
      const targetValue = String(target[field.key] || "").trim();
      if (selected && selected !== targetValue) {
        finalPayload[field.key] = selected;
      }
      if (field.key === "codiceFiscale") {
        finalPayload.codiceFiscaleGenerato = Boolean(
          field.generatedByValue?.[selected],
        );
      }
    }

    setMergeConflictOpen(false);
    setMergeConflictData(null);
    setMergeSelections({});
    await executeMergeDuplicateGroup(groupKey, target, sources, finalPayload);
  };

  const filteredDuplicateGroups = useMemo(() => {
    const q = normalizeSearchText(duplicateSearch);
    if (!q) return duplicateGroups;

    return duplicateGroups
      .map((group) => {
        const filteredPatients = group.patients.filter((p) => {
          const fullName = `${p.nome || ""} ${p.cognome || ""}`;
          const haystack = normalizeSearchText(
            `${fullName} ${p.codiceFiscale || ""} ${p.email || ""} ${p.telefono || ""} ${p.dataNascita || ""}`,
          );
          return haystack.includes(q);
        });
        return { ...group, patients: filteredPatients };
      })
      .filter((group) => group.patients.length > 0);
  }, [duplicateGroups, duplicateSearch]);

  /** Salva i dati dottore (con eventuale lista ambulatori passata). Usato per salvataggio immediato dopo azioni ambulatori. */
  const saveDoctorData = async (ambulatoriList?: any[]) => {
    const list = ambulatoriList !== undefined ? ambulatoriList : ambulatori;
    clearNotice("ambulatori");
    try {
      await DoctorService.updateDoctor({
        nome: doctorInfo.nome.trim(),
        cognome: doctorInfo.cognome.trim(),
        email: doctorInfo.email.trim(),
        telefono: doctorInfo.telefono.trim(),
        specializzazione: doctorInfo.specializzazione.trim(),
        ambulatori: list,
      });
      savePreferences();
      window.dispatchEvent(new CustomEvent("appdottori-doctor-updated"));
    } catch (e) {
      console.error("Errore salvataggio:", e);
      showNotice(
        "ambulatori",
        "error",
        "Errore nel salvataggio: " + (e as Error).message,
        5000,
      );
      throw e;
    }
  };

  const addAmbulatorio = async () => {
    if (!newAmbulatorio.nome.trim() || !newAmbulatorio.indirizzo.trim()) {
      showNotice("ambulatori", "error", "Nome e indirizzo ambulatorio sono obbligatori", 5000);
      return;
    }
    clearNotice("ambulatori");

    const ambulatorio = {
      id: Date.now().toString(),
      ...newAmbulatorio,
      isPrimario: ambulatori.length === 0,
    };

    const newList = [...ambulatori, ambulatorio];
    setAmbulatori(newList);
    setNewAmbulatorio({
      nome: "",
      indirizzo: "",
      citta: "",
      cap: "",
      telefono: "",
      email: "",
      isPrimario: false,
    });

    setSavingAmbulatori(true);
    try {
      await saveDoctorData(newList);
      showNotice("ambulatori", "success", "Ambulatorio aggiunto e salvato.");
    } catch {
      setAmbulatori(ambulatori);
    } finally {
      setSavingAmbulatori(false);
    }
  };

  const removeAmbulatorio = async (id: string) => {
    const previousList = ambulatori;
    const removed = previousList.find((amb) => amb.id === id);
    let newList = previousList.filter((amb) => amb.id !== id);
    if (removed?.isPrimario && newList.length > 0) {
      newList = newList.map((amb, index) => ({
        ...amb,
        isPrimario: index === 0,
      }));
    }
    setAmbulatori(newList);
    setSavingAmbulatori(true);
    try {
      await saveDoctorData(newList);
      showNotice("ambulatori", "success", "Ambulatorio rimosso e modifiche salvate.");
    } catch (e) {
      setAmbulatori(previousList);
      throw e;
    } finally {
      setSavingAmbulatori(false);
    }
  };

  const openEditAmbulatorio = (amb: (typeof ambulatori)[number]) => {
    setEditAmbulatorio({
      id: amb.id,
      nome: amb.nome,
      indirizzo: amb.indirizzo,
      citta: amb.citta || "",
      cap: amb.cap || "",
      telefono: amb.telefono || "",
      email: amb.email || "",
    });
    onEditAmbulatorioOpen();
  };

  const saveEditAmbulatorio = async () => {
    if (!editAmbulatorio) return;
    if (!editAmbulatorio.nome.trim() || !editAmbulatorio.indirizzo.trim()) {
      showNotice("ambulatori", "error", "Nome e indirizzo ambulatorio sono obbligatori", 5000);
      return;
    }
    clearNotice("ambulatori");

    const newList = ambulatori.map((amb) =>
      amb.id === editAmbulatorio.id ? { ...amb, ...editAmbulatorio } : amb,
    );
    setAmbulatori(newList);
    setSavingAmbulatori(true);
    try {
      await saveDoctorData(newList);
      showNotice("ambulatori", "success", "Ambulatorio aggiornato.");
      onEditAmbulatorioClose();
      setEditAmbulatorio(null);
    } catch {
      setAmbulatori(ambulatori);
    } finally {
      setSavingAmbulatori(false);
    }
  };

  const requestDeleteAmbulatorio = (amb: { id: string; nome: string }) => {
    setAmbulatorioToDelete(amb);
    onDeleteAmbulatorioOpen();
  };

  const confirmDeleteAmbulatorio = async () => {
    if (!ambulatorioToDelete || savingAmbulatori) return;
    const { id } = ambulatorioToDelete;
    try {
      await removeAmbulatorio(id);
      onDeleteAmbulatorioClose();
      setAmbulatorioToDelete(null);
    } catch {
      // Errore già mostrato nella sezione Ambulatori; tieni il modale aperto.
    }
  };

  const setPrimario = async (id: string) => {
    const newList = ambulatori.map((amb) => ({
      ...amb,
      isPrimario: amb.id === id,
    }));
    setAmbulatori(newList);
    setSavingAmbulatori(true);
    try {
      await saveDoctorData(newList);
      showNotice("ambulatori", "success", "Sede in uso aggiornata.");
    } catch {
      setAmbulatori(ambulatori);
    } finally {
      setSavingAmbulatori(false);
    }
  };

  const saveDoctorInfo = async () => {
    setIsLoading(true);
    clearNotice("profilo");
    const profileToValidate: {
      nome: string;
      cognome: string;
      email: string;
      telefono: string;
      specializzazione: string;
    } = {
      ...doctorInfo,
      nome: doctorInfo.nome.trim(),
      cognome: doctorInfo.cognome.trim(),
      email: doctorInfo.email.trim(),
      telefono: doctorInfo.telefono.trim(),
      specializzazione: doctorInfo.specializzazione.trim(),
    };
    const missingFields = mancantiProfilo(profileToValidate);
    if (missingFields.length > 0) {
      showNotice(
        "profilo",
        "error",
        `Compila tutti i campi obbligatori del profilo: ${missingFields.join(", ")}.`,
        5000,
      );
      setIsLoading(false);
      return;
    }
    const erroreIva = validatePartitaIva(doctorInfo.partitaIva);
    if (erroreIva) {
      setErrorePartitaIva(erroreIva);
      showNotice("profilo", "error", erroreIva, 5000);
      setIsLoading(false);
      return;
    }
    const partitaIva = normalizzaPartitaIva(doctorInfo.partitaIva);
    // Stringa vuota e non undefined: cancellandola si torna all'email dell'account.
    const emailDocumenti = doctorInfo.emailDocumenti.trim().toLowerCase();
    if (emailDocumenti && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDocumenti)) {
      showNotice("profilo", "error", "L'email sui documenti non è valida.", 5000);
      setIsLoading(false);
      return;
    }

    try {
      // L'email non si cambia da qui: sta nella sezione Account, con il codice.
      await DoctorService.updateDoctor({
        titolo: doctorInfo.titolo,
        nome: doctorInfo.nome.trim(),
        cognome: doctorInfo.cognome.trim(),
        telefono: doctorInfo.telefono.trim(),
        specializzazione: doctorInfo.specializzazione.trim(),
        // Stringa vuota e non undefined: se il medico la cancella, deve
        // sparire anche dal profilo salvato e dai referti.
        partitaIva,
        emailDocumenti,
        ambulatori: ambulatori,
        signatureStampImage: signatureStampImage || undefined,
      });
      const salvato = {
        ...doctorInfo,
        nome: doctorInfo.nome.trim(),
        cognome: doctorInfo.cognome.trim(),
        email: doctorInfo.email.trim(),
        telefono: doctorInfo.telefono.trim(),
        specializzazione: doctorInfo.specializzazione.trim(),
        partitaIva,
        emailDocumenti,
      };
      setDoctorInfo(salvato);
      setProfiloSalvato(salvato);
      setModificaProfilo(false);

      savePreferences();
      window.dispatchEvent(new CustomEvent("appdottori-doctor-updated"));
      showNotice("profilo", "success", "Profilo salvato con successo.");
    } catch (error) {
      console.error("Errore nel salvataggio:", error);
      showNotice(
        "profilo",
        "error",
        "Errore nel salvataggio dei dati: " + (error as Error).message,
        5000,
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="corioli-page space-y-8 animate-in fade-in duration-500">
      <PageHeader
        title="Impostazioni"
        subtitle="Profilo, studio, referti e dati. L'archivio dei pazienti resta su questo computer."
        icon={SettingsIcon}
      />

      {/* Indice a sinistra e una colonna sola, come in Corioli Cardiologia:
          con due colonne di card affiancate le altezze non coincidevano mai,
          e per trovare una voce bisognava scorrere tutta la pagina. */}
      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <nav
          aria-label="Sezioni delle impostazioni"
          className="hidden lg:block"
        >
          <div className="sticky top-[calc(8rem_+_var(--barra-finestra))] space-y-5">
            {GRUPPI_INDICE_IMPOSTAZIONI.map((g) => {
              const voci = g.voci;
              return (
                <div key={g.gruppo}>
                  <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-default-400">
                    {g.gruppo}
                  </p>
                  <ul className="space-y-0.5">
                    {voci.map((v) => {
                      const attiva = sezioneAttiva === v.id;
                      const Icona = v.icon;
                      return (
                        <li key={v.id}>
                          <a
                            href={`#${v.id}`}
                            onClick={(e) => {
                              // L'app usa l'hash per le rotte: l'ancora si fa a mano.
                              e.preventDefault();
                              document.getElementById(v.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }}
                            aria-current={attiva ? "location" : undefined}
                            className={`group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                              attiva
                                ? "bg-white font-medium text-foreground shadow-sm ring-1 ring-default-200"
                                : "text-default-600 hover:bg-white/70 hover:text-foreground"
                            }`}
                          >
                            <Icona
                              aria-hidden
                              className={`h-4 w-4 shrink-0 ${
                                attiva ? "text-brand-700" : "text-default-400 group-hover:text-default-600"
                              }`}
                            />
                            {v.label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </nav>
        <div className="min-w-0 space-y-8">

      <SezioneAccount
        clientId={doctorId}
        email={doctorInfo.email}
        emailVerificata={emailVerificata}
        onEmailAggiornata={({ email, emailVerificata: verificata }) => {
          setDoctorInfo((prev) => ({ ...prev, email }));
          setProfiloSalvato((prev) => (prev ? { ...prev, email } : prev));
          setEmailVerificata(verificata);
        }}
      />

          {/* Profilo Dottore */}
          <SezioneImpostazioni
            id="impostazioni-profilo"
            icon={User}
            titolo="Profilo del medico"
            descrizione="Come compari nell'intestazione di referti, ricette e certificati. Nome e recapiti li riceve anche l'assistenza Corioli."
            extra={
              modificaProfilo ? null : (
                <Button
                  className="bg-brand-700 font-medium text-white shadow-sm"
                  startContent={<Edit size={16} />}
                  onPress={() => {
                    clearNotice("profilo");
                    setModificaProfilo(true);
                  }}
                >
                  Modifica profilo
                </Button>
              )
            }
          >
              <SettingsSectionNotice scope="profilo" notice={notice} />
              <AnteprimaIntestazione profilo={doctorInfo} />
              {!modificaProfilo ? (
                <ul className="-mt-1 space-y-1.5 text-xs leading-relaxed text-default-500">
                  {!doctorInfo.emailDocumenti?.trim() && doctorInfo.email ? (
                    <li>
                      L&apos;email è quella del tuo account. Se sui documenti ne vuoi un&apos;altra (per esempio
                      della segreteria), scrivila con Modifica.
                    </li>
                  ) : null}
                  <li>
                    L&apos;indirizzo dello studio è in{" "}
                    <button
                      type="button"
                      className="text-brand-700 underline"
                      onClick={() =>
                        document.getElementById("impostazioni-ambulatori")?.scrollIntoView({ behavior: "smooth", block: "start" })
                      }
                    >
                      Ambulatori
                    </button>
                    ; logo, colori e disposizione nell&apos;editor dei modelli, da{" "}
                    <button
                      type="button"
                      className="text-brand-700 underline"
                      onClick={() =>
                        document.getElementById("impostazioni-visita")?.scrollIntoView({ behavior: "smooth", block: "start" })
                      }
                    >
                      Visita e referto
                    </button>
                    .
                  </li>
                </ul>
              ) : (
              <>
              <div className="space-y-5 py-1">
              <fieldset className="space-y-3">
                <legend className="text-xs font-semibold uppercase tracking-wider text-default-400">Chi sei</legend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)]">
                <Select
                  label="Titolo"
                  selectedKeys={[doctorInfo.titolo]}
                  onSelectionChange={(keys) => {
                    const t = Array.from(keys)[0] as TitoloMedico | undefined;
                    if (t) handleDoctorInfoChange("titolo", t);
                  }}
                  variant="bordered"
                  disallowEmptySelection
                >
                  {TITOLI_MEDICO.map((t) => (
                    <SelectItem key={t}>{t}</SelectItem>
                  ))}
                </Select>
                <Input
                  label="Nome" placeholder=" "
                  value={doctorInfo.nome}
                  isRequired
                  onValueChange={(value) =>
                    handleDoctorInfoChange("nome", value)
                  }
                  variant="bordered"
                />
                <Input
                  label="Cognome" placeholder=" "
                  value={doctorInfo.cognome}
                  isRequired
                  onValueChange={(value) =>
                    handleDoctorInfoChange("cognome", value)
                  }
                  variant="bordered"
                />
                </div>
                <Input
                  label="Specializzazione"
                  value={doctorInfo.specializzazione}
                  isRequired
                  onValueChange={(value) =>
                    handleDoctorInfoChange("specializzazione", value)
                  }
                  variant="bordered"
                  placeholder="Es. Cardiologia"
                />
              </fieldset>
              <fieldset className="space-y-3">
                <legend className="text-xs font-semibold uppercase tracking-wider text-default-400">Recapiti sui documenti</legend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Input
                  label="Telefono"
                  value={doctorInfo.telefono}
                  isRequired
                  onValueChange={(value) =>
                    handleDoctorInfoChange("telefono", value)
                  }
                  variant="bordered"
                  placeholder="3331234567"
                />
                <Input
                  label="Partita IVA"
                  value={doctorInfo.partitaIva}
                  onValueChange={(value) => {
                    handleDoctorInfoChange("partitaIva", value);
                    setErrorePartitaIva(null);
                  }}
                  onBlur={() =>
                    setErrorePartitaIva(validatePartitaIva(doctorInfo.partitaIva))
                  }
                  isInvalid={!!errorePartitaIva}
                  errorMessage={errorePartitaIva ?? undefined}
                  variant="bordered"
                  inputMode="numeric"
                  maxLength={16}
                  placeholder="11 cifre"
                />
                <Input
                  label="Email sui documenti"
                  type="email"
                  value={doctorInfo.emailDocumenti}
                  onValueChange={(value) => handleDoctorInfoChange("emailDocumenti", value)}
                  variant="bordered"
                  placeholder={doctorInfo.email || "segreteria@studio.it"}
                />
                </div>
              </fieldset>
              </div>

              <div className="-mx-6 -mb-5 flex flex-wrap items-center justify-between gap-3 border-t border-default-100 bg-default-50/60 px-6 py-4">
                <p className="text-xs text-default-500">I campi con * sono obbligatori.</p>
                <div className="flex flex-wrap gap-2">
                  {profiloSalvato && mancantiProfilo(profiloSalvato).length === 0 ? (
                    <Button
                      variant="light"
                      isDisabled={isLoading}
                      onPress={() => {
                        setDoctorInfo(profiloSalvato);
                        setErrorePartitaIva(null);
                        clearNotice("profilo");
                        setModificaProfilo(false);
                      }}
                    >
                      Annulla
                    </Button>
                  ) : null}
                  <Button
                    color="primary"
                    className="corioli-cta"
                    onPress={() => void saveDoctorInfo()}
                    isLoading={isLoading}
                  >
                    {isLoading ? "Salvando..." : "Salva profilo"}
                  </Button>
                </div>
              </div>
              </>
              )}
          </SezioneImpostazioni>

          {/* Ambulatori */}
          <SezioneImpostazioni
            id="impostazioni-ambulatori"
            icon={Building2}
            titolo="Ambulatori"
            descrizione="Le sedi dove visiti. Quella in uso compare su referti e documenti."
            corpoClassName="flex flex-col gap-4 px-6 py-5"
          >
              <SettingsSectionNotice scope="ambulatori" notice={notice} />
              {/* Lista ambulatori — scroll solo se > 2 sedi */}
              <div className="rounded-lg border border-default-200 bg-default-50/50 p-3 flex-shrink-0">
                {ambulatori.length > 0 ? (
                  <>
                    <h3 className="font-medium text-gray-900 text-sm mb-2 px-0.5">
                      Ambulatori configurati
                    </h3>
                    <div
                      className={`corioli-scroll space-y-2 pr-1 ${
                        ambulatori.length > 2
                          ? "max-h-[14.5rem] overflow-y-auto overflow-x-hidden"
                          : ""
                      }`}
                      aria-label="Lista ambulatori configurati"
                    >
                      {ambulatori.map((amb) => (
                        <Card
                          key={amb.id}
                          shadow="none"
                          className={`bg-white border flex-shrink-0 transition-colors ${
                            amb.isPrimario
                              ? "border-primary/40 ring-1 ring-primary/20"
                              : "border-default-200 hover:border-primary/40 cursor-pointer"
                          }`}
                        >
                          <CardBody className="p-3 gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              {!amb.isPrimario ? (
                                <button
                                  type="button"
                                  disabled={savingAmbulatori}
                                  onClick={() => void setPrimario(amb.id)}
                                  className="flex min-w-0 flex-1 items-start gap-2 rounded-lg text-left transition-colors hover:bg-default-50 disabled:cursor-default disabled:opacity-60"
                                  aria-label={`Usa ${amb.nome} come sede attiva`}
                                >
                                  <Tooltip content="Clicca per usare questa sede">
                                    <span
                                      className="mt-0.5 inline-flex shrink-0 rounded-full p-0.5 text-default-300"
                                      aria-hidden
                                    >
                                      <Circle className="w-4 h-4" />
                                    </span>
                                  </Tooltip>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex min-h-[26px] min-w-0 items-center gap-2">
                                      <h4 className="truncate text-sm font-semibold text-gray-900">
                                        {amb.nome}
                                      </h4>
                                      <Chip
                                        size="sm"
                                        color="primary"
                                        variant="flat"
                                        className="invisible flex-shrink-0"
                                        aria-hidden
                                      >
                                        In uso
                                      </Chip>
                                    </div>
                                    <p className="mt-1 text-xs leading-snug text-gray-600">
                                      {amb.indirizzo}, {amb.cap} {amb.citta}
                                    </p>
                                    <p className="min-h-[1rem] text-xs leading-snug text-gray-500">
                                      {amb.telefono && `Tel. ${amb.telefono}`}
                                      {amb.telefono && amb.email && " · "}
                                      {amb.email}
                                      {!amb.telefono && !amb.email ? "\u00A0" : ""}
                                    </p>
                                  </div>
                                </button>
                              ) : (
                                <div className="flex min-w-0 flex-1 items-start gap-2">
                                  <Tooltip content="Sede attualmente in uso">
                                    <span
                                      className="mt-0.5 inline-flex shrink-0 rounded-full p-0.5 corioli-text-brand"
                                      aria-hidden
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                    </span>
                                  </Tooltip>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex min-h-[26px] min-w-0 items-center gap-2">
                                      <h4 className="truncate text-sm font-semibold text-gray-900">
                                        {amb.nome}
                                      </h4>
                                      <Chip
                                        size="sm"
                                        color="primary"
                                        variant="flat"
                                        className="flex-shrink-0"
                                      >
                                        In uso
                                      </Chip>
                                    </div>
                                    <p className="mt-1 text-xs leading-snug text-gray-600">
                                      {amb.indirizzo}, {amb.cap} {amb.citta}
                                    </p>
                                    <p className="min-h-[1rem] text-xs leading-snug text-gray-500">
                                      {amb.telefono && `Tel. ${amb.telefono}`}
                                      {amb.telefono && amb.email && " · "}
                                      {amb.email}
                                      {!amb.telefono && !amb.email ? "\u00A0" : ""}
                                    </p>
                                  </div>
                                </div>
                              )}
                              <div className="flex shrink-0 gap-0.5">
                                <Tooltip content="Modifica">
                                  <Button
                                    isIconOnly
                                    size="sm"
                                    variant="light"
                                    onPress={() => openEditAmbulatorio(amb)}
                                    isDisabled={savingAmbulatori}
                                    aria-label="Modifica ambulatorio"
                                  >
                                    <Edit size={16} />
                                  </Button>
                                </Tooltip>
                                <Tooltip content="Elimina">
                                  <Button
                                    isIconOnly
                                    size="sm"
                                    variant="light"
                                    color="danger"
                                    onPress={() =>
                                      requestDeleteAmbulatorio({
                                        id: amb.id,
                                        nome: amb.nome,
                                      })
                                    }
                                    isDisabled={savingAmbulatori}
                                    aria-label="Elimina ambulatorio"
                                  >
                                    <Trash2 size={16} />
                                  </Button>
                                </Tooltip>
                              </div>
                            </div>
                          </CardBody>
                        </Card>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-gray-500">
                    Nessun ambulatorio configurato. Aggiungine uno qui sotto.
                  </p>
                )}
              </div>

              <Divider className="flex-shrink-0" />

              {/* Form nuovo ambulatorio — ancorato in basso */}
              <div className="flex flex-col gap-2 flex-shrink-0 mt-auto">
                <h3 className="font-medium text-gray-900 text-sm">
                  Nuovo ambulatorio
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    size="sm"
                    label="Nome dell'ambulatorio"
                    value={newAmbulatorio.nome}
                    onValueChange={(value) =>
                      setNewAmbulatorio((prev) => ({ ...prev, nome: value }))
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                  <Input
                    size="sm"
                    label="Telefono"
                    value={newAmbulatorio.telefono}
                    onValueChange={(value) =>
                      setNewAmbulatorio((prev) => ({
                        ...prev,
                        telefono: value,
                      }))
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                </div>
                <Input
                  size="sm"
                  label="Indirizzo"
                  value={newAmbulatorio.indirizzo}
                  onValueChange={(value) =>
                    setNewAmbulatorio((prev) => ({ ...prev, indirizzo: value }))
                  }
                  variant="bordered"
                  placeholder=" "
                />
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    size="sm"
                    label="Città"
                    value={newAmbulatorio.citta}
                    onValueChange={(value) =>
                      setNewAmbulatorio((prev) => ({ ...prev, citta: value }))
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                  <Input
                    size="sm"
                    label="CAP"
                    value={newAmbulatorio.cap}
                    onValueChange={(value) =>
                      setNewAmbulatorio((prev) => ({ ...prev, cap: value }))
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                  <Input
                    size="sm"
                    label="Email"
                    type="email"
                    value={newAmbulatorio.email}
                    onValueChange={(value) =>
                      setNewAmbulatorio((prev) => ({ ...prev, email: value }))
                    }
                    variant="bordered"
                    placeholder="Opzionale"
                  />
                </div>
                <Button
                  color="primary"
                  className="corioli-cta self-end"
                  onPress={addAmbulatorio}
                  isLoading={savingAmbulatori}
                  isDisabled={savingAmbulatori}
                >
                  {savingAmbulatori ? "Salvataggio..." : "Aggiungi ambulatorio"}
                </Button>
              </div>
          </SezioneImpostazioni>

          <FirmaTimbroCard
            immagine={signatureStampImage}
            onImmagineChange={setSignatureStampImage}
            firmaSulReferto={preferences.firmaSulReferto !== false}
            onFirmaSulRefertoChange={(value) =>
              handlePreferenceChange("firmaSulReferto", value)
            }
          />

          {/* Funzionalita Visite */}
          <SezioneImpostazioni
            id="impostazioni-visita"
            icon={Stethoscope}
            titolo="Visita e referto"
            descrizione="Cosa compare nella pagina della visita e nei PDF che stampi."
            corpoClassName="flex flex-col gap-4 px-6 py-5"
          >
              {/* L'impaginazione dei PDF ha una pagina sua: l'anteprima del
                  foglio accanto alle impostazioni non sta in una card. */}
              <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <Printer className="mt-0.5 h-6 w-6 shrink-0 text-brand-700" />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-gray-900">
                        Modelli di stampa
                      </p>
                      <p className="mt-1 text-sm text-default-600">
                        Come escono referto, ricetta, certificato e richiesta:
                        cinque modelli pronti a colori o in bianco e nero, o
                        uno tuo con logo, carta intestata, colori, ordine delle
                        sezioni e firma.
                      </p>
                    </div>
                  </div>
                  <Button
                    size="lg"
                    color="primary"
                    className="shrink-0"
                    startContent={<Printer size={18} />}
                    onPress={() => navigate("/modelli-stampa")}
                  >
                    Apri l&apos;editor
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border border-default-200 bg-default-50/60 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800">
                      Struttura anamnesi
                    </p>
                    <p className="text-xs text-default-500 mt-1">
                      Campo unico oppure sezioni multiple (attivabili,
                      rinominabili e riordinabili).
                    </p>
                    <div className="mt-3 flex flex-col gap-1.5">
                      {ANAMNESI_VISIT_TYPES.map((tipo) => {
                        const cfg = preferences.anamnesiConfig[tipo];
                        return (
                          <div
                            key={tipo}
                            className="flex items-center gap-2 text-xs"
                          >
                            <span className="text-gray-600 w-44 shrink-0">
                              {ANAMNESI_VISIT_TYPE_LABELS[tipo]}
                            </span>
                            <Chip
                              size="sm"
                              variant="flat"
                              color={
                                cfg.mode === "strutturata"
                                  ? "primary"
                                  : "default"
                              }
                            >
                              {cfg.mode === "strutturata"
                                ? `Multi-sezione · ${cfg.campi.length} sezioni`
                                : "Campo unico"}
                            </Chip>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="flat"
                    color="primary"
                    className="shrink-0"
                    startContent={<SettingsIcon size={16} />}
                    onPress={() => setIsAnamnesiConfigModalOpen(true)}
                  >
                    Configura
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border border-default-200 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800">
                      Gruppi di ricerca
                    </p>
                    <p className="text-xs text-default-500 mt-1">
                      Arruola i pazienti nei tuoi progetti e ritrovali insieme
                      dalla pagina Gruppi di ricerca.
                    </p>
                  </div>
                  <Switch
                    aria-label="Attiva i gruppi di ricerca"
                    className="shrink-0"
                    isSelected={Boolean(preferences.gruppiRicercaEnabled)}
                    onValueChange={(value) =>
                      handlePreferenceChange("gruppiRicercaEnabled", value)
                    }
                  />
                </div>
              </div>

              {/* Moduli opzionali della visita.
                  Decisi nella call del 18 settembre 2026: la maschera che un
                  cardiologo trova alla prima apertura e' quella scarna, e i
                  moduli che usa di rado se li accende lui uno per uno. In
                  pagina resta la sintesi, l'elenco sta nel modal come per la
                  struttura anamnesi: otto interruttori in fila allungavano le
                  impostazioni piu' di quanto valessero. */}
              <div className="rounded-lg border border-default-200 bg-default-50/60 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800">
                      Moduli della visita
                    </p>
                    <p className="text-xs text-default-500 mt-1">
                      La visita comprende sempre anamnesi, terapia in atto,
                      esame obiettivo, pressione, elettrocardiogramma,
                      laboratorio, rischio cardiovascolare e conclusioni. Gli
                      altri moduli, ecocardiogramma compreso, si accendono uno
                      per uno.
                    </p>
                    <div className="mt-3 flex flex-col gap-1.5">
                      {GRUPPI_MODULI.map(({ gruppo, titolo }) => {
                        const attivi = moduliAttiviDelGruppo(gruppo);
                        const totale = moduliDelGruppo(gruppo).length;
                        return (
                          <div
                            key={gruppo}
                            className="flex items-center gap-2 text-xs"
                          >
                            <span className="text-gray-600 w-44 shrink-0">
                              {titolo}
                            </span>
                            <Chip
                              size="sm"
                              variant="flat"
                              color={attivi > 0 ? "primary" : "default"}
                            >
                              {attivi > 0
                                ? `${attivi} di ${totale} attivi`
                                : "Nessuno attivo"}
                            </Chip>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="flat"
                    color="primary"
                    className="shrink-0"
                    startContent={<SettingsIcon size={16} />}
                    onPress={() => setIsModuliConfigModalOpen(true)}
                  >
                    Configura
                  </Button>
                </div>
              </div>

              {/* Il prontuario e' spento di default per una ragione che non e'
                  di ingombro: le schede sono contenuto clinico, e finche' non
                  sono complete e validate non devono uscire dall'app di chi non
                  le ha scritte. */}
              <div className="rounded-lg border border-default-200 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800">
                      Prontuario
                    </p>
                    <p className="text-xs text-default-500 mt-1">
                      Schede di consultazione richiamabili dalla visita:
                      pilastri e farmaci, classi di rischio, classi dello
                      scompenso, calcium score e CAD-RADS. Sono in revisione
                      clinica: restano spente finché non le attivi.
                    </p>
                  </div>
                  <Switch
                    aria-label="Rendi consultabile il prontuario"
                    className="shrink-0"
                    isSelected={Boolean(preferences.prontuarioEnabled)}
                    onValueChange={(value) =>
                      handlePreferenceChange("prontuarioEnabled", value)
                    }
                  />
                </div>
              </div>

              <div className="rounded-lg border border-default-200 p-4 space-y-3">
                <p className="text-sm font-medium text-gray-800">
                  Dati dottore nel PDF
                </p>
                <p className="text-xs text-default-500">
                  Spenti qui, non si stampano su nessun documento, qualunque
                  sia il modello di stampa.
                </p>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-default-700">Mostra telefono</p>
                  <Switch
                    aria-label="Mostra telefono nel PDF"
                    isSelected={Boolean(preferences.showDoctorPhoneInPdf)}
                    onValueChange={(value) =>
                      handlePreferenceChange("showDoctorPhoneInPdf", value)
                    }
                  />
                </div>
                <Divider />
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-default-700">Mostra email</p>
                  <Switch
                    aria-label="Mostra email nel PDF"
                    isSelected={Boolean(preferences.showDoctorEmailInPdf)}
                    onValueChange={(value) =>
                      handlePreferenceChange("showDoctorEmailInPdf", value)
                    }
                  />
                </div>
              </div>

              {/* La soglia oltre cui la calcificazione coronarica si dice
                  severa non è universale: alcuni centri usano 300, altri 400.
                  È quindi un'impostazione del centro e non una costante, e la
                  categoria mostrata dichiara sempre quale soglia ha applicato. */}
              <div className="rounded-lg border border-default-200 p-4 space-y-3">
                <p className="text-sm font-medium text-gray-800">
                  Calcium score coronarico
                </p>
                {/* Qui non si inserisce nessun punteggio, e il malinteso e'
                    costato una telefonata: il valore Agatston del paziente si
                    scrive nel modulo TC coronarica della visita, questa e'
                    solo la soglia con cui il referto lo chiama severo. */}
                <p className="text-xs text-default-500">
                  Il punteggio del singolo paziente si inserisce nel modulo
                  &laquo;TC coronarica&raquo; della visita. Qui si sceglie solo
                  la soglia con cui il referto lo definisce severo.
                </p>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-default-700">
                      Soglia di calcificazione severa
                    </p>
                    <p className="text-xs text-default-500">
                      Agatston oltre il quale il referto parla di calcificazione
                      severa. Le fasce sotto restano le stesse: 0 nessuna
                      calcificazione, 1-99 lieve, 100-299 moderata.
                    </p>
                  </div>
                  <Select
                    aria-label="Soglia di calcificazione severa"
                    size="sm"
                    className="w-36 shrink-0"
                    selectedKeys={[String(preferences.sogliaCacSevera ?? SOGLIA_CAC_PREDEFINITA)]}
                    onSelectionChange={(keys) => {
                      const v = Number(Array.from(keys)[0]);
                      if (v === 300 || v === 400) {
                        handlePreferenceChange("sogliaCacSevera", v);
                      }
                    }}
                  >
                    <SelectItem key="300">≥ 300</SelectItem>
                    <SelectItem key="400">≥ 400</SelectItem>
                  </Select>
                </div>
              </div>
          </SezioneImpostazioni>

      {/* Gestione Modelli. `guida`: la guida di primo avvio illumina testata
          e categorie dei modelli. */}
      <SezioneImpostazioni
        id="impostazioni-modelli"
        icon={FileText}
        titolo="Modelli dei referti"
        descrizione="Testi pronti da richiamare mentre scrivi, divisi per categoria."
        guida="modelli-categorie"
        corpoClassName="flex flex-col gap-6 px-6 py-5"
      >
          <SettingsSectionNotice scope="modelli" notice={notice} />
          <div className="flex flex-col gap-3 rounded-xl border border-primary-200 bg-primary-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  Come funzionano i modelli referti?
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-default-600">
                  Guida rapida su uso e creazione.
                </p>
              </div>
            </div>
            <Button
              color="primary"
              variant="solid"
              className="corioli-cta shrink-0 sm:ml-4"
              startContent={<HelpCircle size={16} />}
              onPress={() => navigate("/help?topic=modelli-referti")}
            >
              Vai alla guida
            </Button>
          </div>
          <Tabs
            data-guida="modelli-categorie"
            aria-label="Categorie dei modelli"
            selectedKey={selectedCategory}
            onSelectionChange={(key) =>
              setSelectedCategory(key as MedicalTemplate["category"])
            }
          >
            <Tab key="visita" title="Visita" />
            <Tab key="ricette" title="Ricette" />
            <Tab key="esame_complementare" title="Esami" />
            <Tab key="certificato" title="Certificati" />
          </Tabs>

          {selectedCategory === "ricette" && (
            <div className="flex items-start gap-3 rounded-xl border border-primary-200 bg-primary-50/60 p-4">
              <Pill className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <p className="text-xs leading-relaxed text-default-600">
                I modelli <strong>Ricette</strong> compaiono nel menu{" "}
                <strong>Modelli</strong> quando emetti una ricetta. Si scrivono
                in testo libero, farmaci, posologie e indicazioni insieme: la
                ricetta arriva già compilata.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-4 rounded-xl border border-default-200 bg-default-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium text-gray-800">
                Testi pronti da inserire con un clic durante visite, esami o certificati.
              </p>
              <p className="text-xs leading-relaxed text-default-500">
                <span className="font-semibold text-default-700">Nome in menu</span>{" "}
                → titolo nel menu{" "}
                <span className="text-default-500">·</span>{" "}
                <span className="font-semibold text-default-700">Contenuto</span>{" "}
                → testo inserito nel referto
              </p>
            </div>
            <Button
              color="primary"
              size="md"
              className="corioli-cta w-full shrink-0 px-6 sm:w-auto sm:min-w-[168px]"
              startContent={<Plus size={18} />}
              onPress={handleNewTemplate}
              data-guida="nuovo-modello"
            >
              Nuovo modello
            </Button>
          </div>
          <Table aria-label="Tabella dei modelli">
            <TableHeader>
              <TableColumn>Nome in menu</TableColumn>
              <TableColumn>Sezione</TableColumn>
              <TableColumn>Contenuto inserito</TableColumn>
              <TableColumn><span className="sr-only">Azioni</span></TableColumn>
            </TableHeader>
            <TableBody
              emptyContent={"Nessun modello trovato per questa categoria."}
            >
              {templates
                .filter((t) => t.category === selectedCategory)
                .map((template) => {
                  // Il nome della sezione come nella visita (prima usciva la
                  // chiave tecnica, "HolterEcg"), e perche' il modello non
                  // compare quando il medico non ha quella sezione.
                  const dove = doveCompareModello(template, {
                    moduli: preferences.moduliVisita,
                    anamnesi: preferences.anamnesiConfig,
                  });
                  return (
                  <TableRow key={template.id}>
                    <TableCell className="font-medium">
                      {template.label}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Chip size="sm" variant="flat">
                          {dove.etichetta}
                        </Chip>
                        {dove.nascosto && (
                          <span
                            className="whitespace-nowrap text-xs font-medium text-warning-700"
                            title="Nella visita questo modello non compare"
                          >
                            {dove.nascosto}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="max-w-xs truncate text-default-500">
                        {template.text}
                        {template.note && (
                          <span className="block text-xs italic text-default-500">
                            {template.note}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          aria-label="Modifica modello"
                          title="Modifica modello"
                          onPress={() => handleEditTemplate(template)}
                        >
                          <Edit size={16} />
                        </Button>
                        {/* Grigio come la matita, rosso solo al passaggio:
                            un cestino rosso su ogni riga era la cosa piu'
                            vistosa della tabella. La conferma resta. */}
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          aria-label="Elimina modello"
                          title="Elimina modello"
                          className="text-default-500 hover:text-danger"
                          onPress={() => requestDeleteTemplate(template)}
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                  );
                })}
            </TableBody>
          </Table>
      </SezioneImpostazioni>

          {/* Backup e Dati */}
          <SezioneImpostazioni
            id="impostazioni-dati"
            icon={Database}
            titolo="Dati e backup"
            descrizione="L'archivio è salvato su questo computer. Con il backup ne tieni una copia dove vuoi tu."
          >
              <dl className="grid grid-cols-3 gap-3">
                {[
                  { label: "Pazienti", valore: patientCount },
                  { label: "Visite", valore: visitCount },
                  { label: "Documenti", valore: docCount },
                ].map((d) => (
                  <div
                    key={d.label}
                    className="rounded-xl border border-default-200 bg-default-50/60 px-4 py-3"
                  >
                    <dt className="text-xs font-medium text-default-500">{d.label}</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                      {d.valore}
                    </dd>
                  </div>
                ))}
              </dl>

              <SettingsSectionNotice scope="dati" notice={notice} />
              <div className="flex flex-col gap-3">
                {/* Lo stato del backup con l'azione accanto: senza, il backup vero
                    era tre clic piu' in la' (Gestione dati, scheda Backup, Esporta). */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default-200 px-4 py-3">
                  <span className="flex items-center gap-2 text-sm text-default-600">
                    <RefreshCw className="h-4 w-4" aria-hidden />
                    Ultimo backup:
                    <span
                      className={`font-semibold ${!lastBackupDate ? "text-warning-600" : "corioli-text-brand"}`}
                    >
                      {lastBackupDate
                        ? new Date(lastBackupDate).toLocaleDateString() +
                          " " +
                          new Date(lastBackupDate).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "mai eseguito"}
                    </span>
                  </span>
                  <Button
                    color="primary"
                    className="corioli-cta"
                    startContent={!backupInCorso ? <Download className="w-4 h-4" /> : undefined}
                    isLoading={backupInCorso}
                    onPress={async () => {
                      setBackupInCorso(true);
                      try {
                        await BackupService.downloadBackup();
                        showNotice("dati", "success", "Backup salvato nella cartella dei download.");
                      } catch (error) {
                        console.error("Errore backup:", error);
                        showNotice("dati", "error", "Backup non riuscito: " + (error as Error).message, 6000);
                      } finally {
                        setBackupInCorso(false);
                      }
                    }}
                  >
                    Fai un backup ora
                  </Button>
                </div>
                <div className="w-full [&>button]:w-full">
                  <BackupManager />
                </div>
                <p className="text-center text-xs text-default-400">
                  Gestione avanzata permette importazioni, cancellazioni e reset.
                </p>
              </div>

              {/* Trasparenza: cosa resta sul computer e cosa no. Va tenuto
                  allineato a quello che l'app manda davvero (HeartbeatService,
                  SupportChatService, AbbonamentoService). */}
              <div className="rounded-xl border border-default-200">
                <p className="border-b border-default-100 px-4 py-3 text-sm font-semibold text-foreground">
                  Dove sono i tuoi dati
                </p>
                <ul className="divide-y divide-default-100">
                  <li className="flex gap-3 px-4 py-3">
                    <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">Su questo computer</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-default-500">
                        Pazienti, visite, referti, documenti, firma e impostazioni.
                        Non vengono inviati a Corioli: per averne una copia altrove
                        usa il backup.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3 px-4 py-3">
                    <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">Al server Corioli</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-default-500">
                        Il tuo profilo (nome, email, telefono, specializzazione), la
                        versione dell&apos;app, quanto tempo la usi e quanti pazienti,
                        visite e ricette fai: solo numeri, mai i contenuti. Più i
                        messaggi che mandi all&apos;assistenza. Servono per assistenza,
                        aggiornamenti{mostraAbbonamento ? ", abbonamento" : ""} e per capire
                        come migliorare Corioli.
                      </p>
                    </div>
                  </li>
                  {mostraAbbonamento ? (
                    <li className="flex gap-3 px-4 py-3">
                      <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">A Stripe</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-default-500">
                          Carta e fatturazione dell&apos;abbonamento. Corioli non vede
                          né conserva i dati della carta.
                        </p>
                      </div>
                    </li>
                  ) : null}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default-200 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <Shield className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                    Privacy e diritti
                  </p>
                  <p className="mt-0.5 text-xs text-default-500">
                    Esporta il pacchetto per il diritto di accesso. Richieste
                    privacy:{" "}
                    <a
                      href={`mailto:${PRIVACY_CONTACT_EMAIL}`}
                      className="text-primary font-medium hover:underline"
                    >
                      {PRIVACY_CONTACT_EMAIL}
                    </a>{" "}
                    &middot;{" "}
                    <a
                      href={PRIVACY_POLICY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-medium hover:underline inline-flex items-center gap-0.5"
                    >
                      Informativa <ExternalLink className="w-3 h-3" />
                    </a>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="bordered"
                  startContent={<Download className="w-3.5 h-3.5" />}
                  onPress={() => void ExportService.exportDataAccessPackage()}
                >
                  Esporta dati (JSON)
                </Button>
              </div>
          </SezioneImpostazioni>

      {/* Sezione dedicata: Qualità Dati Pazienti */}
      <SezioneImpostazioni
        id="impostazioni-doppioni"
        icon={Users}
        titolo="Pazienti doppi"
        descrizione="Trova le schede dello stesso paziente inserite più volte e uniscile, scegliendo quali dati tenere."
        corpoClassName="flex flex-col gap-4 px-6 py-5"
        extra={
          <>
            <Chip size="sm" color={duplicateGroups.length > 0 ? "warning" : "default"} variant="flat">
              Gruppi: {duplicateGroups.length}
            </Chip>
            <Chip size="sm" variant="flat">
              Record:{" "}
              {duplicateGroups.reduce(
                (acc, g) => acc + g.patients.length,
                0,
              )}
            </Chip>
            <Button
              size="sm"
              variant="bordered"
              onPress={loadDuplicateGroups}
              isLoading={loadingDuplicates && !duplicateCheckProgress}
            >
              {duplicateCheckProgress
                ? `Analisi: ${duplicateCheckProgress.current} / ${duplicateCheckProgress.total}`
                : "Controlla"}
            </Button>
            <Button
              size="sm"
              color="warning"
              onPress={mergeAllDuplicateGroups}
              isLoading={mergingAll}
              isDisabled={
                loadingDuplicates ||
                duplicateGroups.length === 0 ||
                !!processingDuplicateGroupKey
              }
            >
              {mergingAll ? "Unione in corso..." : "Unisci tutto"}
            </Button>
          </>
        }
      >
            <SettingsSectionNotice scope="duplicati" notice={notice} />
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
              <Input
                label="Ricerca nei sospetti doppioni"
                placeholder="Cerca per nome, cognome, codice fiscale, email o telefono"
                variant="bordered"
                value={duplicateSearch}
                onValueChange={setDuplicateSearch}
                startContent={<Search size={16} className="text-default-400" />}
              />
              {duplicateSearch && (
                <Button
                  variant="flat"
                  onPress={() => setDuplicateSearch("")}
                  className="md:mb-1"
                >
                  Pulisci ricerca
                </Button>
              )}
            </div>

            {loadingDuplicates ? (
              <div className="py-6 space-y-3 flex flex-col items-stretch">
                <span className="text-sm text-gray-500 text-center">
                  {duplicateCheckProgress
                    ? `Analisi doppioni: ${duplicateCheckProgress.current} / ${duplicateCheckProgress.total} pazienti`
                    : "Analisi doppioni in corso..."}
                </span>
                {duplicateCheckProgress && (
                  <Progress
                    size="md"
                    value={
                      (duplicateCheckProgress.current /
                        Math.max(1, duplicateCheckProgress.total)) *
                      100
                    }
                    color="warning"
                    className="max-w-full"
                    aria-label={`Analisi doppioni ${duplicateCheckProgress.current}/${duplicateCheckProgress.total}`}
                  />
                )}
              </div>
            ) : filteredDuplicateGroups.length === 0 ? (
              <div className="py-6 text-sm text-gray-500">
                {duplicateGroups.length === 0
                  ? "Nessun doppione sospetto trovato."
                  : "Nessun risultato per la ricerca corrente."}
              </div>
            ) : (
              <div className="space-y-4 overflow-y-auto overflow-x-hidden max-h-[28rem] md:max-h-[40rem] pr-1 md:pr-2">
                {filteredDuplicateGroups.map((group, gIdx) => (
                  <Card
                    key={group.key}
                    className="bg-warning-50 border border-warning-200"
                  >
                    <CardBody className="space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="font-medium text-warning-800">
                          Gruppo sospetto #{gIdx + 1} • {group.patients.length}{" "}
                          record
                        </p>
                        <Button
                          size="sm"
                          color="warning"
                          onPress={() =>
                            mergeDuplicateGroup(group.key, group.patients)
                          }
                          isLoading={processingDuplicateGroupKey === group.key}
                          isDisabled={group.patients.length < 2}
                        >
                          Unisci gruppo
                        </Button>
                      </div>

                      <Table aria-label={`Duplicati gruppo ${gIdx + 1}`}>
                        <TableHeader>
                          <TableColumn>PAZIENTE</TableColumn>
                          <TableColumn>CF / NASCITA</TableColumn>
                          <TableColumn>CONTATTI</TableColumn>
                          <TableColumn>AZIONI</TableColumn>
                        </TableHeader>
                        <TableBody>
                          {group.patients.map((p) => (
                            <TableRow key={p.id}>
                              <TableCell>
                                <p className="font-medium text-gray-900">
                                  {formatPatientDisplayName(p) ?? "Senza nome"}
                                </p>
                              </TableCell>
                              <TableCell>
                                <p className="text-sm text-gray-700">
                                  CF:{" "}
                                  <CodiceFiscaleValue
                                    value={p.codiceFiscale}
                                    placeholder="—"
                                    generatedFromImport={Boolean(
                                      p.codiceFiscaleGenerato,
                                    )}
                                  />
                                </p>
                                <p className="text-xs text-gray-500">
                                  Nascita: {p.dataNascita || "—"}
                                </p>
                              </TableCell>
                              <TableCell>
                                <p className="text-sm text-gray-700">
                                  Tel: {p.telefono || "—"}
                                </p>
                                <p className="text-xs text-gray-500">
                                  Email: {p.email || "—"}
                                </p>
                              </TableCell>
                              <TableCell>
                                <Button
                                  size="sm"
                                  color="danger"
                                  variant="flat"
                                  onPress={() =>
                                    requestDeleteDuplicatePatient(
                                      p.id,
                                      p.nome,
                                      p.cognome,
                                    )
                                  }
                                  isLoading={processingDuplicateId === p.id}
                                  isDisabled={
                                    processingDuplicateGroupKey === group.key
                                  }
                                >
                                  Elimina record
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
      </SezioneImpostazioni>

      {/* Info App */}
      <SezioneImpostazioni
        id="impostazioni-info"
        icon={Info}
        titolo="Informazioni"
        descrizione="La versione installata, lo stato della connessione e gli aggiornamenti."
      >
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-default-200 bg-default-50/60 px-4 py-3">
            <dt className="text-xs font-medium text-default-500">Versione</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground">
              Corioli Cardiologia {appVersion || "—"}
            </dd>
          </div>
          <div className="rounded-xl border border-default-200 bg-default-50/60 px-4 py-3">
            <dt className="text-xs font-medium text-default-500">Connessione</dt>
            <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-foreground">
              <span
                aria-hidden
                className={`h-2 w-2 rounded-full ${isOnline ? "bg-success-500" : "bg-default-400"}`}
              />
              {isOnline ? "Online" : "Offline"}
            </dd>
          </div>
          <div className="rounded-xl border border-default-200 bg-default-50/60 px-4 py-3">
            <dt className="text-xs font-medium text-default-500">Archivio</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground">Su questo computer</dd>
          </div>
        </dl>
        {typeof (window as unknown as { electronAPI?: unknown }).electronAPI !== "undefined" ? (
          <div className="flex flex-wrap items-center gap-4">
            <span
              aria-hidden
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-default-100 text-default-600"
            >
              <ArrowUpCircle size={18} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-sm font-medium text-foreground">Aggiornamenti</p>
              <p className="mt-0.5 text-xs text-default-500">
                {SU_MAC
                  ? "Quando esce una versione nuova compare un avviso in alto, con il pulsante per installarla."
                  : "Arrivano dal Microsoft Store: Libreria → Corioli Cardiologia."}
              </p>
            </div>
            {!SU_MAC && (
              <Button
                size="sm"
                variant="bordered"
                startContent={<ExternalLink size={14} />}
                onPress={() => void openCorioliMicrosoftStore()}
              >
                Apri lo Store
              </Button>
            )}
          </div>
        ) : null}
      </SezioneImpostazioni>
        </div>
      </div>

      <AppModal
        isOpen={mergeConflictOpen}
        onClose={() => {
          setMergeConflictOpen(false);
          setMergeConflictData(null);
          setMergeSelections({});
        }}
        size="2xl"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>Seleziona i dati da mantenere</ModalHeader>
          <ModalBody>
            <p className="text-sm text-default-600">
              Abbiamo trovato informazioni diverse tra i record. Scegli quale
              valore usare nel paziente finale.
            </p>

            <div className="space-y-4">
              {mergeConflictData?.conflictFields.map((field) => (
                <div
                  key={field.key}
                  className="rounded-lg border border-default-200 p-3 bg-default-50"
                >
                  <p className="text-sm font-medium mb-2">{field.label}</p>
                  <Select
                    aria-label={`Selezione ${field.label}`}
                    selectedKeys={[
                      mergeSelections[field.key] ?? field.defaultValue,
                    ]}
                    onSelectionChange={(keys) => {
                      const selected = String(Array.from(keys)[0] || "");
                      setMergeSelections((prev) => ({
                        ...prev,
                        [field.key]: selected,
                      }));
                    }}
                    variant="bordered"
                    size="sm"
                  >
                    {field.options.map((value) => (
                      <SelectItem
                        key={value}
                        value={value}
                        textValue={
                          field.key === "codiceFiscale"
                            ? `${value}${field.generatedByValue?.[value] ? " (generato da import)" : ""}`
                            : value
                        }
                      >
                        {field.key === "codiceFiscale" ? (
                          <span>
                            <span className="font-mono">{value}</span>
                            {field.generatedByValue?.[value] && (
                              <span className="text-danger font-bold ml-1">
                                *
                              </span>
                            )}
                            {field.generatedByValue?.[value]
                              ? " (generato da import)"
                              : ""}
                          </span>
                        ) : (
                          value
                        )}
                      </SelectItem>
                    ))}
                  </Select>
                </div>
              ))}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              variant="flat"
              onPress={() => {
                setMergeConflictOpen(false);
                setMergeConflictData(null);
                setMergeSelections({});
              }}
            >
              Annulla
            </Button>
            <Button color="warning" onPress={confirmMergeWithSelections}>
              Conferma merge
            </Button>
          </ModalFooter>
        </ModalContent>
      </AppModal>

      <TemplateEditorModal
        isOpen={isTemplateModalOpen}
        onClose={onTemplateModalClose}
        initialTemplate={currentTemplate}
        onSave={handleSaveTemplate}
        isSaving={isSavingTemplate}
        anamnesiConfig={preferences.anamnesiConfig}
        moduliVisita={preferences.moduliVisita}
      />

      <AppModal
        isOpen={isAnamnesiConfigModalOpen}
        onClose={() => setIsAnamnesiConfigModalOpen(false)}
        size="4xl"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span>Struttura anamnesi</span>
            <span className="text-xs font-normal text-default-500">
              Configura, per ogni tipo di visita, se usare un unico campo di
              anamnesi o suddividerla in sezioni — attivabili, riordinabili e
              rinominabili. Lascia vuoto il nome per ripristinare quello
              predefinito.
            </span>
          </ModalHeader>
          <ModalBody className="pb-2">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {ANAMNESI_VISIT_TYPES.map((tipo) => {
                const cfg = preferences.anamnesiConfig[tipo];
                const enabled = cfg.campi;
                return (
                  <div
                    key={tipo}
                    className="rounded-xl border border-default-200 bg-default-50/40 p-3 flex flex-col gap-3"
                  >
                    <p className="text-sm font-semibold text-gray-700">
                      {ANAMNESI_VISIT_TYPE_LABELS[tipo]}
                    </p>
                    <Select
                      aria-label={`Modalità anamnesi ${ANAMNESI_VISIT_TYPE_LABELS[tipo]}`}
                      size="sm"
                      variant="bordered"
                      selectedKeys={[cfg.mode]}
                      onSelectionChange={(keys) =>
                        setAnamnesiMode(
                          tipo,
                          (Array.from(keys)[0] as AnamnesiMode) ||
                            "strutturata",
                        )
                      }
                    >
                      <SelectItem key="strutturata">Multi-sezione</SelectItem>
                      <SelectItem key="singola">Campo unico</SelectItem>
                    </Select>

                    {cfg.mode === "strutturata" ? (
                      <div className="space-y-1.5">
                        {enabled.map((key, idx) => {
                          const meta = getAnamnesiCampoMeta(key);
                          if (!meta) return null;
                          return (
                            <div
                              key={key}
                              className="flex items-center gap-2 rounded-md border border-default-100 bg-white px-2 py-1.5"
                            >
                              <div className="flex flex-col">
                                <button
                                  type="button"
                                  aria-label={`Sposta su ${meta.label}`}
                                  disabled={idx === 0}
                                  onClick={() => moveAnamnesiCampo(tipo, key, -1)}
                                  className="text-default-500 hover:text-default-700 disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                  <ChevronUp size={14} />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Sposta giù ${meta.label}`}
                                  disabled={idx === enabled.length - 1}
                                  onClick={() => moveAnamnesiCampo(tipo, key, 1)}
                                  className="text-default-500 hover:text-default-700 disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                  <ChevronDown size={14} />
                                </button>
                              </div>
                              <span className="text-[11px] font-semibold text-default-500 w-7 shrink-0 tabular-nums">
                                1.{idx + 1}
                              </span>
                              <Input
                                size="sm"
                                variant="flat"
                                aria-label={`Nome sezione ${meta.label}`}
                                value={cfg.etichette?.[key] ?? ""}
                                placeholder={meta.label}
                                maxLength={MAX_ANAMNESI_ETICHETTA_LEN}
                                onValueChange={(v) =>
                                  setAnamnesiEtichetta(tipo, key, v)
                                }
                                className="flex-1"
                                classNames={{
                                  inputWrapper: "h-8 min-h-8",
                                  input: "text-sm",
                                }}
                              />
                              <button
                                type="button"
                                aria-label={`Elimina ${meta.label}`}
                                title="Elimina sezione"
                                onClick={() => removeAnamnesiSezione(tipo, key)}
                                className="text-default-500 hover:text-danger"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          );
                        })}

                        <Button
                          size="sm"
                          variant="flat"
                          color="primary"
                          startContent={<Plus size={14} />}
                          isDisabled={enabled.length >= MAX_ANAMNESI_SEZIONI}
                          onPress={() => addCustomAnamnesiSezione(tipo)}
                          className="w-full"
                        >
                          Aggiungi sezione ({enabled.length}/
                          {MAX_ANAMNESI_SEZIONI})
                        </Button>

                        {enabled.length === 0 && (
                          <p className="text-xs text-warning-600">
                            Nessuna sezione: aggiungine almeno una o passa a
                            "Campo unico".
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-default-500">
                        L&apos;anamnesi sarà un unico campo di testo libero.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              color="primary"
              onPress={() => setIsAnamnesiConfigModalOpen(false)}
            >
              Fatto
            </Button>
          </ModalFooter>
        </ModalContent>
      </AppModal>

      <AppModal
        isOpen={isModuliConfigModalOpen}
        onClose={() => setIsModuliConfigModalOpen(false)}
        size="2xl"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span>Moduli della visita</span>
            <span className="text-xs font-normal text-default-500">
              Accendi i moduli che usi: restano spenti finché non li attivi, e
              la visita ti si presenta con le sole sezioni che compili sempre.
              Un modulo già compilato resta visibile nelle visite in archivio
              anche quando è spento.
            </span>
          </ModalHeader>
          <ModalBody className="pb-2">
            <div className="flex flex-col gap-5">
              {GRUPPI_MODULI.map(({ gruppo, titolo, nota }) => (
                <div key={gruppo} className="flex flex-col gap-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-700">
                      {titolo}
                    </p>
                    {nota && (
                      <p className="text-xs text-default-500 mt-0.5">{nota}</p>
                    )}
                  </div>
                  {moduliDelGruppo(gruppo).map((modulo) => (
                    <div
                      key={modulo.chiave}
                      className="flex items-start justify-between gap-4 rounded-lg border border-default-200 bg-default-50/40 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-default-700">
                          {modulo.titolo}
                        </p>
                        <p className="text-xs text-default-500">
                          {modulo.descrizione}
                        </p>
                      </div>
                      <Switch
                        aria-label={`Attiva il modulo ${modulo.titolo}`}
                        className="shrink-0"
                        isSelected={Boolean(
                          preferences.moduliVisita?.[modulo.chiave],
                        )}
                        onValueChange={(value) =>
                          handleModuloChange(modulo.chiave, value)
                        }
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              color="primary"
              onPress={() => setIsModuliConfigModalOpen(false)}
            >
              Fatto
            </Button>
          </ModalFooter>
        </ModalContent>
      </AppModal>

      <ConfirmDangerModal
        isOpen={isDeleteTemplateOpen}
        onClose={() => {
          onDeleteTemplateClose();
          setTemplateToDelete(null);
        }}
        title="Elimina modello"
        confirmLabel="Elimina modello"
        onConfirm={() => void confirmDeleteTemplate()}
        isLoading={isDeletingTemplate}
      >
        <p className="text-sm text-default-600">
          Sei sicuro di voler eliminare <strong>{templateToDelete?.label}</strong>?
        </p>
      </ConfirmDangerModal>

      {/* Modifica ambulatorio */}
      <AppModal
        isOpen={isEditAmbulatorioOpen}
        onClose={() => {
          onEditAmbulatorioClose();
          setEditAmbulatorio(null);
        }}
        size="lg"
      >
        <ModalContent>
          <ModalHeader>Modifica ambulatorio</ModalHeader>
          <ModalBody>
            {editAmbulatorio && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    size="sm"
                    label="Nome dell'ambulatorio"
                    value={editAmbulatorio.nome}
                    onValueChange={(value) =>
                      setEditAmbulatorio((prev) =>
                        prev ? { ...prev, nome: value } : prev,
                      )
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                  <Input
                    size="sm"
                    label="Telefono"
                    value={editAmbulatorio.telefono}
                    onValueChange={(value) =>
                      setEditAmbulatorio((prev) =>
                        prev ? { ...prev, telefono: value } : prev,
                      )
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                </div>
                <Input
                  size="sm"
                  label="Indirizzo"
                  value={editAmbulatorio.indirizzo}
                  onValueChange={(value) =>
                    setEditAmbulatorio((prev) =>
                      prev ? { ...prev, indirizzo: value } : prev,
                    )
                  }
                  variant="bordered"
                  placeholder=" "
                />
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    size="sm"
                    label="Città"
                    value={editAmbulatorio.citta}
                    onValueChange={(value) =>
                      setEditAmbulatorio((prev) =>
                        prev ? { ...prev, citta: value } : prev,
                      )
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                  <Input
                    size="sm"
                    label="CAP"
                    value={editAmbulatorio.cap}
                    onValueChange={(value) =>
                      setEditAmbulatorio((prev) =>
                        prev ? { ...prev, cap: value } : prev,
                      )
                    }
                    variant="bordered"
                    placeholder=" "
                  />
                  <Input
                    size="sm"
                    label="Email"
                    type="email"
                    value={editAmbulatorio.email}
                    onValueChange={(value) =>
                      setEditAmbulatorio((prev) =>
                        prev ? { ...prev, email: value } : prev,
                      )
                    }
                    variant="bordered"
                    placeholder="Opzionale"
                  />
                </div>
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              color="danger"
              variant="light"
              onPress={() => {
                onEditAmbulatorioClose();
                setEditAmbulatorio(null);
              }}
            >
              Annulla
            </Button>
            <Button
              color="primary"
              onPress={saveEditAmbulatorio}
              isLoading={savingAmbulatori}
              isDisabled={savingAmbulatori}
            >
              Salva modifiche
            </Button>
          </ModalFooter>
        </ModalContent>
      </AppModal>

      <ConfirmDangerModal
        isOpen={isDeleteAmbulatorioOpen}
        onClose={() => {
          onDeleteAmbulatorioClose();
          setAmbulatorioToDelete(null);
        }}
        title="Elimina ambulatorio"
        confirmLabel="Elimina ambulatorio"
        onConfirm={() => void confirmDeleteAmbulatorio()}
        isLoading={savingAmbulatori}
      >
        <p className="text-sm text-default-600">
          Sei sicuro di voler eliminare <strong>{ambulatorioToDelete?.nome}</strong>?
        </p>
      </ConfirmDangerModal>

      <ConfirmDangerModal
        isOpen={isDeleteDuplicateOpen}
        onClose={() => {
          if (processingDuplicateId) return;
          onDeleteDuplicateClose();
          setDuplicatePatientToDelete(null);
        }}
        title="Elimina paziente duplicato"
        confirmLabel="Elimina paziente"
        onConfirm={() => void confirmDeleteDuplicatePatient()}
        isLoading={Boolean(processingDuplicateId)}
      >
        <p className="text-sm text-default-600">
          Sei sicuro di voler eliminare <strong>{duplicatePatientToDelete?.label}</strong>?
          Verranno eliminate anche le visite collegate.
        </p>
      </ConfirmDangerModal>

    </div>
  );
};

export default SettingsScreen;
