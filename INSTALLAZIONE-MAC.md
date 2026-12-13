# Corioli Cardiologia su Mac

Serve **macOS 12 (Monterey)** o superiore.

## Pubblicare una versione nuova

1. Alza `version` in `package.json` (sempre tre numeri, es. `1.6.0`).
2. Sul Mac, nella cartella del progetto (con il file `.env`):

   ```bash
   npm install
   npm run dist:mac
   ```

3. In `dist-electron` trovi i tre file da caricare in `cardiologia-mac` sul server:
   - `CorioliCardiologia-1.6.0-arm64.dmg` (Mac con chip Apple)
   - `CorioliCardiologia-1.6.0-x64.dmg` (Mac Intel)
   - `versione.txt`, **per ultimo**: è quello che fa partire l'aggiornamento

   Non cambiare i nomi. I `.dmg` delle versioni vecchie si possono cancellare.
4. Controlla che `https://download.corioli.it/cardiologia-mac/versione.txt` mostri il numero nuovo.

Se esce una versione con un errore, se ne pubblica una corretta con un numero più alto.

## Preparare il server (una volta sola)

1. Su IONOS, nel DNS di `corioli.it`: record **A**, nome `download`, valore lo stesso
   indirizzo IP del record di `app`.
2. In Plesk, **Siti web e domini → Aggiungi sottodominio**: `download`, dominio `corioli.it`.
3. Attiva il certificato SSL gratuito (Let's Encrypt) per `download.corioli.it`.
4. In **File**, nella cartella del sottodominio, crea la cartella `cardiologia-mac`.

L'indirizzo è scritto dentro le app installate: se cambia, quelle non si aggiornano più.
Chi può scrivere in quella cartella può mandare un'app ai medici: tieni al sicuro
l'accesso a Plesk.

## Installare la prima volta

1. Manda al medico il link del `.dmg` giusto, per esempio
   `https://download.corioli.it/cardiologia-mac/CorioliCardiologia-1.6.0-arm64.dmg`.
2. Il medico lo apre e trascina l'app in **Applicazioni**.
3. La apre da lì. L'app non è firmata con un certificato Apple, quindi macOS la blocca:
   **Impostazioni di Sistema → Privacy e sicurezza → Apri comunque**.

Le versioni fino alla 1.5.0 non sanno aggiornarsi: vanno sostituite così una volta.
I dati stanno in `~/Library/Application Support/CorioliCardiologia`, non nell'app:
sostituirla non li tocca.

## Come si aggiorna il medico

All'avvio l'app legge `versione.txt`. Se il numero è più alto del suo scarica la versione
nuova e mostra un avviso in alto: il medico preme **Aggiorna**, Corioli si chiude, si
sostituisce e si riapre da solo.

Se macOS non lo permette, torna la versione di prima e l'avviso apre il `.dmg`: il
medico chiude Corioli, trascina l'icona su **Applicazioni** e sceglie **Sostituisci**.
