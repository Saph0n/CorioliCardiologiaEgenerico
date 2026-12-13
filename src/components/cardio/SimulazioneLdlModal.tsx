import {
  Button,
  Chip,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
} from "@nextui-org/react";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";

import { AppModal } from "../AppModal";
import {
  CATEGORIA_RISCHIO_LABELS,
  TARGET_LDL,
  type CategoriaRischioCv,
} from "../../utils/rischioCv";
import {
  RIDUZIONE_MINIMA,
  TERAPIE_LDL,
  simulaTerapieLdl,
} from "../../utils/simulazioneLdl";

const NESSUNA = "nessuna";

/**
 * Simulazione della terapia ipolipemizzante (vedi `simulazioneLdl.ts`): dall'LDL
 * della visita e dalla terapia in corso, l'LDL atteso in media con ciascuna
 * terapia delle linee guida e se arriva all'obiettivo della classe.
 *
 * Come il prontuario e' materiale da consultare mentre si scrive: la terapia in
 * corso scelta qui non si salva e niente finisce nel referto.
 */
export function SimulazioneLdlModal({
  isOpen,
  onClose,
  ldl,
  stimato,
  categoria,
}: {
  isOpen: boolean;
  onClose: () => void;
  /** LDL di oggi in mg/dL: dosato, o stimato con Friedewald. */
  ldl: number;
  stimato: boolean;
  categoria: CategoriaRischioCv;
}) {
  const [inCorso, setInCorso] = useState(NESSUNA);
  const terapiaInCorso = TERAPIE_LDL.find((t) => t.id === inCorso);
  const sim = useMemo(
    () => simulaTerapieLdl(ldl, categoria, terapiaInCorso),
    [ldl, categoria, terapiaInCorso],
  );
  const target = TARGET_LDL[categoria];
  const minima = RIDUZIONE_MINIMA[categoria];

  return (
    <AppModal isOpen={isOpen} onClose={onClose} size="3xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex-col items-start gap-0">
          <span className="text-base font-semibold">Simulazione della terapia ipolipemizzante</span>
          <span className="text-sm font-normal text-default-500">
            Riduzioni medie delle linee guida ESC/EAS. Non è un suggeritore di terapia e non
            compare nel referto.
          </span>
        </ModalHeader>
        <ModalBody className="gap-4 pb-2">
          <div className="grid grid-cols-3 gap-3">
            <Dato
              titolo="LDL di oggi"
              valore={`${Math.round(ldl)} mg/dL`}
              nota={stimato ? "Stimato con Friedewald" : "Dosato"}
            />
            <Dato
              titolo="LDL senza terapia"
              valore={`${Math.round(sim.ldlSenzaTerapia)} mg/dL`}
              nota={terapiaInCorso ? "Stimato dalla terapia in corso" : "Nessuna terapia in corso"}
            />
            <Dato
              titolo="Obiettivo"
              valore={`< ${target.mgdl} mg/dL`}
              nota={
                minima
                  ? `e almeno il ${minima}% in meno · ${CATEGORIA_RISCHIO_LABELS[categoria]}`
                  : CATEGORIA_RISCHIO_LABELS[categoria]
              }
            />
          </div>

          <Select
            label="Terapia ipolipemizzante in corso"
            labelPlacement="outside"
            variant="bordered"
            disallowEmptySelection
            selectedKeys={[inCorso]}
            onSelectionChange={(keys) => setInCorso((Array.from(keys)[0] as string) ?? NESSUNA)}
            description="Statina ad alta intensità: la dose che in media riduce l'LDL di almeno il 50%; a moderata intensità, del 30-50% (ESC/EAS 2019)."
          >
            {[{ id: NESSUNA, label: "Nessuna" }, ...TERAPIE_LDL].map((t) => (
              <SelectItem key={t.id}>{t.label}</SelectItem>
            ))}
          </Select>

          <p className="text-sm text-default-700">
            {sim.riduzioneNecessaria > 0
              ? `Per l'obiettivo serve una riduzione di almeno il ${Math.round(sim.riduzioneNecessaria)}% rispetto all'LDL senza terapia.`
              : "L'LDL senza terapia è già entro l'obiettivo."}
          </p>

          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-default-200">
                <th className="py-2 pl-2 pr-3 text-xs font-semibold text-default-500">Terapia</th>
                <th className="py-2 pr-3 text-right text-xs font-semibold text-default-500">
                  Riduzione media
                </th>
                <th className="py-2 pr-3 text-right text-xs font-semibold text-default-500">
                  LDL atteso
                </th>
                <th className="py-2 pr-2 text-xs font-semibold text-default-500">Obiettivo</th>
              </tr>
            </thead>
            <tbody>
              {sim.righe.map(({ terapia, ldlAtteso, aObiettivo }) => (
                <tr
                  key={terapia.id}
                  className={`border-b border-default-100 ${aObiettivo ? "bg-success-50/70" : ""}`}
                >
                  <td className="py-2 pl-2 pr-3 text-sm text-gray-800">
                    {terapia.label}
                    {terapia.id === inCorso && (
                      <Chip size="sm" variant="flat" className="ml-2 align-middle">
                        in corso
                      </Chip>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3 text-right text-sm tabular-nums text-default-600">
                    −{terapia.riduzione}%
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3 text-right text-sm font-semibold tabular-nums text-gray-800">
                    {ldlAtteso} mg/dL
                  </td>
                  <td className="whitespace-nowrap py-2 pr-2 text-sm">
                    {aObiettivo ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-success-700">
                        <Check size={15} />A obiettivo
                      </span>
                    ) : (
                      <span className="text-default-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="text-xs leading-snug text-default-500">
            Fonte: aggiornamento 2025 delle linee guida ESC/EAS sulle dislipidemie, Figura 2
            (terapie con beneficio cardiovascolare dimostrato). Sono medie: la risposta individuale
            varia molto, e l&apos;LDL va ricontrollato 4-6 settimane dopo l&apos;inizio o
            l&apos;intensificazione della terapia.
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            Chiudi
          </Button>
        </ModalFooter>
      </ModalContent>
    </AppModal>
  );
}

function Dato({ titolo, valore, nota }: { titolo: string; valore: string; nota: string }) {
  return (
    <div className="rounded-lg border border-default-200 px-3 py-2">
      <p className="text-xs font-semibold text-default-500">{titolo}</p>
      <p className="text-lg font-semibold tabular-nums text-gray-800">{valore}</p>
      <p className="text-xs leading-snug text-default-500">{nota}</p>
    </div>
  );
}
