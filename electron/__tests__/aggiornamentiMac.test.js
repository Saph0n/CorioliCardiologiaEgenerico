import { execFileSync, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  cercaVersioneNuova,
  preparaAggiornamento,
  scaricaDmg,
  SCRIPT_SOSTITUZIONE,
} from "../aggiornamentiMac.js";

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "corioli-agg-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const sulServer = (testo) => async () => new Response(testo);

it("propone solo una versione piu' nuova di quella installata", async () => {
  expect(await cercaVersioneNuova("1.9.0", sulServer("1.10.0\n"))).toBe("1.10.0");
  expect(await cercaVersioneNuova("1.10.0", sulServer("1.10.0"))).toBeNull();
  expect(await cercaVersioneNuova("1.10.0", sulServer("1.9.0"))).toBeNull();
});

it("ignora un contenuto inatteso e il file assente", async () => {
  expect(await cercaVersioneNuova("1.0.0", sulServer("2.0.0/../x"))).toBeNull();
  expect(await cercaVersioneNuova("1.0.0", sulServer("<html>2.0.0</html>"))).toBeNull();
  expect(await cercaVersioneNuova("1.0.0", async () => new Response("", { status: 404 }))).toBeNull();
});

it("scarica il dmg del processore giusto e non lascia file se fallisce", async () => {
  await expect(
    scaricaDmg("1.6.0", "x64", dir, async () => new Response("", { status: 404 })),
  ).rejects.toThrow("404");
  expect(fs.readdirSync(dir)).toEqual([]);

  let url;
  const file = await scaricaDmg("1.6.0", "arm64", dir, async (u) => {
    url = u;
    return new Response("dmg");
  });
  expect(url).toMatch(/^https:\/\/download\.corioli\.it\/cardiologia-mac\/CorioliCardiologia-1\.6\.0-arm64\.dmg$/);
  expect(fs.readFileSync(file, "utf8")).toBe("dmg");
  expect(fs.readdirSync(dir)).toEqual([path.basename(file)]);
});

/** Lancia lo script con un finto `open`; restituisce cosa c'e' nell'app installata. */
function sostituisci({ conNuova = true, open = "exit 0" } = {}) {
  const app = path.join(dir, "Corioli Cardiologia.app");
  const cartella = path.join(dir, "1.6.0");
  const bin = path.join(dir, "bin");
  for (const d of [app, cartella, bin]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(app, "v"), "vecchia");
  if (conNuova) {
    fs.mkdirSync(path.join(cartella, "nuova.app"));
    fs.writeFileSync(path.join(cartella, "nuova.app", "v"), "nuova");
  }
  fs.writeFileSync(path.join(bin, "open"), `#!/bin/sh\n${open}\n`, { mode: 0o755 });
  const pidFinito = spawnSync(process.execPath, ["-e", ""]).pid;
  spawnSync("sh", ["-c", SCRIPT_SOSTITUZIONE, "sh", String(pidFinito), app, cartella], {
    env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH },
  });
  return {
    installata: fs.readFileSync(path.join(app, "v"), "utf8"),
    fallito: fs.existsSync(path.join(cartella, "fallito")),
  };
}

// Su Windows `sh` c'e' solo lanciando i test da Git Bash.
const senzaSh = !!spawnSync("sh", ["-c", ":"]).error;

it.skipIf(senzaSh)("mette la versione nuova al posto della vecchia", () => {
  expect(sostituisci()).toEqual({ installata: "nuova", fallito: false });
});

it.skipIf(senzaSh)("rimette la vecchia se la nuova manca", () => {
  expect(sostituisci({ conNuova: false })).toEqual({ installata: "vecchia", fallito: true });
});

it.skipIf(senzaSh)("rimette la vecchia se la nuova non si apre", () => {
  expect(sostituisci({ open: 'grep -q vecchia "$1/v"' })).toEqual({ installata: "vecchia", fallito: true });
});

// Gira solo su un Mac: `npm run dist:mac` lo lancia prima di ogni build.
it.skipIf(process.platform !== "darwin")("prepara l'app nuova da un .dmg vero", async () => {
  const sorgente = path.join(dir, "sorgente");
  const contents = path.join(sorgente, "Corioli Cardiologia.app", "Contents");
  fs.mkdirSync(path.join(contents, "MacOS"), { recursive: true });
  fs.copyFileSync("/usr/bin/true", path.join(contents, "MacOS", "prova"));
  fs.writeFileSync(
    path.join(contents, "Info.plist"),
    `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>prova</string>
<key>CFBundleIdentifier</key><string>com.corioli.prova</string>
<key>CFBundlePackageType</key><string>APPL</string></dict></plist>`,
  );
  execFileSync("codesign", ["--force", "--deep", "-s", "-", path.dirname(contents)]);
  const dmg = path.join(dir, "prova.dmg");
  execFileSync("hdiutil", ["create", "-srcfolder", sorgente, "-volname", "Prova", dmg]);

  const radice = path.join(dir, "aggiornamento");
  fs.mkdirSync(path.join(radice, "1.5.0", "vecchia.app"), { recursive: true });
  const opzioni = {
    attuale: "1.5.0",
    arch: "arm64",
    app: path.join(dir, "Corioli Cardiologia.app"),
    radice,
    fetchFn: async (url) =>
      new Response(url.endsWith("/versione.txt") ? "1.6.0" : fs.readFileSync(dmg)),
  };
  // Un .dmg caricato a meta' sul server non si propone e non resta su disco.
  const intero = fs.readFileSync(dmg);
  const aMeta = async (url) =>
    new Response(url.endsWith("/versione.txt") ? "1.6.0" : intero.subarray(0, intero.length / 2));
  await expect(preparaAggiornamento({ ...opzioni, fetchFn: aMeta })).rejects.toThrow();
  expect(fs.readdirSync(path.join(radice, "1.6.0"))).toEqual([]);

  const pronto = await preparaAggiornamento(opzioni);
  expect(pronto).toMatchObject({ versione: "1.6.0", automatico: true });
  expect(fs.existsSync(path.join(pronto.cartella, "nuova.app", "Contents", "MacOS", "prova"))).toBe(true);
  expect(fs.readdirSync(radice)).toEqual(["1.6.0"]);

  // Dopo un tentativo fallito si passa al trascinamento.
  fs.writeFileSync(path.join(pronto.cartella, "fallito"), "");
  expect(await preparaAggiornamento(opzioni)).toMatchObject({ automatico: false });
}, 60_000);
