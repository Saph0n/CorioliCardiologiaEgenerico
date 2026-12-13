import { execFile, spawn } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";

/**
 * Aggiornamenti su Mac (su Windows ci pensa il Microsoft Store).
 *
 * L'aggiornamento automatico di Electron vuole un certificato Apple, che l'app
 * non ha. Qui si fa a mano: si scarica il .dmg dal sito, si tiene
 * pronta l'app nuova e, quando il medico preme «Aggiorna», uno script la mette al
 * posto di quella chiusa e la riapre. Se non si puo', si apre il .dmg e l'icona
 * la trascina il medico.
 * I file sul server si caricano a mano: INSTALLAZIONE-MAC.md.
 */

// Scritto dentro le app gia' installate: se cambia, quelle non si aggiornano piu'.
const INDIRIZZO = "https://download.corioli.it/cardiologia-mac";
const esegui = promisify(execFile);

/** Versione pubblicata piu' recente di `attuale`, o null. */
export async function cercaVersioneNuova(attuale, fetchFn = fetch) {
  const res = await fetchFn(`${INDIRIZZO}/versione.txt`);
  if (!res.ok) return null;
  // Finisce in un URL e in un nome di file: solo tre numeri, nient'altro.
  const versione = (await res.text()).trim();
  if (!/^\d+\.\d+\.\d+$/.test(versione)) return null;
  return versione.localeCompare(attuale, "en", { numeric: true }) > 0 ? versione : null;
}

/** Scarica il .dmg della versione nella cartella (se non c'e' gia') e ne restituisce il percorso. */
export async function scaricaDmg(versione, arch, cartella, fetchFn = fetch) {
  const nome = `CorioliCardiologia-${versione}-${arch}.dmg`;
  const file = path.join(cartella, nome);
  if (fs.existsSync(file)) return file;
  const res = await fetchFn(`${INDIRIZZO}/${nome}`);
  if (!res.ok) throw new Error(`Download non riuscito (${res.status})`);
  // Il nome definitivo solo a file completo: uno troncato verrebbe riusato.
  await fs.promises.writeFile(`${file}.parziale`, Buffer.from(await res.arrayBuffer()));
  fs.renameSync(`${file}.parziale`, file);
  return file;
}

/** Copia l'app dal .dmg in `cartella/nuova.app` e ne controlla l'integrita'. */
async function estraiApp(dmg, cartella) {
  const volume = path.join(cartella, "volume");
  const nuova = path.join(cartella, "nuova.app");
  // Rimasto montato se l'app si e' chiusa a meta' copia.
  await esegui("/usr/bin/hdiutil", ["detach", "-force", volume]).catch(() => {});
  // `rm` e non `fs.rm`: per Electron app.asar e' una cartella, e si blocca li'.
  await esegui("/bin/rm", ["-rf", nuova]);
  fs.mkdirSync(volume, { recursive: true });
  await esegui("/usr/bin/hdiutil", ["attach", "-nobrowse", "-readonly", "-mountpoint", volume, dmg]);
  try {
    const nome = fs.readdirSync(volume).find((f) => f.endsWith(".app"));
    if (!nome) throw new Error("Nessuna app nel .dmg");
    await esegui("/usr/bin/ditto", [path.join(volume, nome), nuova]);
  } finally {
    await esegui("/usr/bin/hdiutil", ["detach", "-force", volume]).catch(() => {});
  }
  await esegui("/usr/bin/codesign", ["--verify", "--deep", "--strict", nuova]);
}

/**
 * Scarica e prepara la versione nuova, se c'e', in `radice/<versione>`.
 * `automatico` e' false quando l'app non puo' sostituirsi da sola: cartella non
 * scrivibile (anche l'app aperta dal .dmg) o tentativo precedente fallito.
 */
export async function preparaAggiornamento({ attuale, arch, app, radice, fetchFn = fetch }) {
  const versione = await cercaVersioneNuova(attuale, fetchFn);
  fs.mkdirSync(radice, { recursive: true });
  // Versioni gia' installate o superate, compresa la vecchia app messa da parte.
  const superate = fs.readdirSync(radice).filter((d) => d !== versione);
  await esegui("/bin/rm", ["-rf", ...superate.map((d) => path.join(radice, d))]).catch((e) =>
    console.error("Pulizia aggiornamenti:", e),
  );
  if (!versione) return null;

  const cartella = path.join(radice, versione);
  fs.mkdirSync(cartella, { recursive: true });
  const dmg = await scaricaDmg(versione, arch, cartella, fetchFn);
  // Scaricato mentre lo si stava ancora caricando sul server: si butta e si
  // riprova al prossimo avvio.
  await esegui("/usr/bin/hdiutil", ["verify", dmg]).catch((e) => {
    fs.rmSync(dmg, { force: true });
    throw e;
  });
  let automatico = !fs.existsSync(path.join(cartella, "fallito"));
  if (automatico) {
    try {
      fs.accessSync(path.dirname(app), fs.constants.W_OK);
      await estraiApp(dmg, cartella);
    } catch (e) {
      console.error("Aggiornamento automatico non possibile:", e);
      automatico = false;
    }
  }
  return { versione, automatico, cartella, dmg };
}

/**
 * $1 pid di Corioli, $2 app installata, $3 cartella dell'aggiornamento.
 * Aspetta che Corioli sia chiuso (al massimo 60 secondi, poi lascia stare). La
 * vecchia app si sposta e non si cancella: se la nuova non va a posto o non si
 * apre, torna lei. `fallito` fa proporre il trascinamento al prossimo avvio.
 */
export const SCRIPT_SOSTITUZIONE = `
i=0
while kill -0 "$1" 2>/dev/null; do
  i=$((i+1))
  [ "$i" -gt 120 ] && exit 1
  sleep 0.5
done
if mv "$2" "$3/vecchia.app"; then
  mv "$3/nuova.app" "$2" && open "$2" && exit 0
  [ -e "$2" ] && mv "$2" "$3/scartata.app"
  mv "$3/vecchia.app" "$2"
fi
touch "$3/fallito"
open "$2"
`;

/** Da chiamare mentre l'app si chiude: lo script le sopravvive. */
export function avviaSostituzione(pid, app, cartella) {
  spawn("/bin/sh", ["-c", SCRIPT_SOSTITUZIONE, "sh", String(pid), app, cartella], {
    detached: true,
    stdio: "ignore",
  }).unref();
}
