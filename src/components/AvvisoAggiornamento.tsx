import { useEffect, useState } from "react";
import { Button } from "@nextui-org/react";
import { ArrowUpCircle } from "lucide-react";
import { useUnsavedChanges } from "../contexts/UnsavedChangesContext";
import { Striscia } from "./abbonamento/BannerAbbonamento";

type Aggiornamento = { versione: string; automatico: boolean };

const API = () =>
  (
    window as unknown as {
      electronAPI?: {
        aggiornamentoCerca?: () => Promise<Aggiornamento | null>;
        aggiornamentoInstalla?: () => Promise<void>;
      };
    }
  ).electronAPI;

/**
 * Versione nuova su Mac (electron/aggiornamentiMac.js), gia' scaricata; altrove
 * non compare. Nella maschera della visita resta montato ma `nascosto`.
 */
export default function AvvisoAggiornamento({ nascosto }: { nascosto: boolean }) {
  const { guardAction } = useUnsavedChanges();
  const [pronto, setPronto] = useState<Aggiornamento | null>(null);
  const [premuto, setPremuto] = useState(false);

  useEffect(() => {
    // Senza rete non si dice niente: si riprova al prossimo avvio.
    API()?.aggiornamentoCerca?.().then(setPronto, () => {});
  }, []);

  if (!pronto || nascosto) return null;

  const installa = () => {
    setPremuto(true);
    void API()?.aggiornamentoInstalla?.();
  };

  return (
    <Striscia
      tono="info"
      icona={<ArrowUpCircle size={22} />}
      onChiudi={() => setPronto(null)}
      azioni={
        premuto && !pronto.automatico ? null : (
          <Button color="primary" onPress={() => guardAction(installa)} isLoading={premuto}>
            Aggiorna
          </Button>
        )
      }
    >
      {premuto && !pronto.automatico ? (
        <>
          <strong className="font-semibold">Si è aperta la finestra con la versione {pronto.versione}.</strong>{" "}
          Chiudi Corioli, trascina l&apos;icona su Applicazioni, scegli «Sostituisci» e riapri Corioli.
          I tuoi dati restano dove sono.
        </>
      ) : (
        <>
          <strong className="font-semibold">È pronto Corioli {pronto.versione}.</strong>{" "}
          {pronto.automatico
            ? "Si chiude, si aggiorna e si riapre da solo in pochi secondi. I tuoi dati restano dove sono."
            : "Questa volta l'ultimo passaggio va fatto a mano: premi Aggiorna e ti diciamo come."}
        </>
      )}
    </Striscia>
  );
}
