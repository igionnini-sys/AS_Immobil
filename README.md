# Immobiliare

Calcolatore di investimenti immobiliari offline, convertito da Python/Streamlit a Node.js e TypeScript. Interfaccia React condivisa, Electron per Windows/Linux e Capacitor per Android.

Sono implementati i 19 parametri originali, simulazione annuale, rivalutazione, inflazione, costi, mutuo, commissioni, CAGR, TIR, ROI e ROE, italiano/inglese, salvataggio automatico della bozza, scenari con nome, backup e import/export JSON. La versione desktop è `0.2.1`, con modello `3.5.1`; l'ultima build Android è `0.2.0`.

## Procedura guidata

All'avvio una procedura guidata chiede, un passo alla volta, tipo di simulazione, immobile, affitto, costi, mutuo, durata e, per Italia e Germania, il profilo fiscale. Ogni passo controlla i dati prima di proseguire e il riepilogo permette di correggerli. Al termine si apre l'interfaccia completa con i risultati già calcolati e, se richiesto, lo scenario salvato. Il pulsante «Modalità esperto» porta subito all'interfaccia completa: conserva i dati inseriti nella procedura, oppure la bozza esistente se non è stato modificato nulla. Dall'interfaccia completa si avvia una nuova procedura o si disattiva quella all'avvio; la preferenza resta nell'archivio.

## Calcolo rata mutuo

Nella sezione «Mutuo e calcolo rata» della modalità esperto e nel passo Mutuo della procedura guidata si possono inserire importo finanziato, durata in anni e TAN per ottenere la rata mensile costante, gli interessi totali e il totale da rimborsare. «Usa nella simulazione» riporta rata, durata e debito nei parametri dell'investimento. Le spese accessorie si inseriscono nei campi dedicati.

## Italia e Germania

Tre sezioni indipendenti: **Generale**, **Italia**, **Germania**. I profili nazionali coprono privati residenti nel Paese dell'immobile e locazioni residenziali a lungo termine; bozze e scenari restano separati.

- Italia: cedolare 21%/10% con conferma dei requisiti (senza ISTAT, canone riallineato al rinnovo), IRPEF incrementale 2026, addizionali stimate, IMU catastale, registro automatico in regime ordinario, riduzioni per canone concordato, acquisto seconda casa da privato oppure imposte manuali, imposta sulla plusvalenza (26% o IRPEF) calcolata e inclusa nei risultati, con anni di possesso già trascorsi e regole Superbonus.
- Germania: Einkommensteuer 2026 e splitting, costi/interessi deducibili, AfA residua, Soli, Kirchensteuer, Grundsteuer da avviso e Grunderwerbsteuer con aliquota del Land inserita.
- Entrambe: costi e ricavi annui personalizzati, indicizzazione, costi iniziali extra e imposte di vendita manuali; dettaglio di imponibile, deduzioni e imposte annuali.

## Comprare o affittare

Area separata dall'investimento in affitto, con due sezioni, **Italia** e **Germania**, ciascuna con bozza, scenari, export e percorso nella procedura guidata propri. Confronta l'acquisto della casa in cui vivere, con o senza mutuo, con l'affitto di una casa equivalente investendo la differenza in un ETF, e mostra il patrimonio di entrambi anno per anno, l'anno di pareggio e un grafico.

- Italia: imposte d'acquisto 2026 (prima casa, prezzo-valore, IVA), detrazione degli interessi e dei lavori entro l'IRPEF dovuta e con la percentuale dell'anno di pagamento, IMU, cedolare del locatore, detrazione dell'inquilino, ETF con bollo e 26%.
- Germania: Grunderwerbsteuer del Land, notaio e Grundbuch, quota acquirente dell'agenzia, riduzione §35c per lavori energetici, Nebenkosten pagate anche dall'inquilino, Bestellerprinzip, ETF con Vorabpauschale, Teilfreistellung e Sparerpauschbetrag. Il modello deriva dal foglio `Comprare_vs_Affittare.xlsx`, con alcune correzioni descritte in [docs/FISCALITA.md](docs/FISCALITA.md#comprare-o-affittare).

Le aliquote generiche su canoni/valore immobiliare vengono sostituite dal profilo nazionale, senza doppia tassazione. Le regole 2026 restano costanti nella proiezione. In Italia l'imposta di vendita è calcolata automaticamente nei nuovi scenari, oppure inserita a mano; in Germania è mostrata una stima e vale l'importo manuale, dove zero significa nessuna imposta aggiunta. Le stime non includono tutte le variabili di una dichiarazione fiscale; leggere [fonti, formule e limiti](docs/FISCALITA.md).

## Avvio

Prerequisito: Node.js 24 LTS (>=24.15.0) oppure 26 LTS e npm. I pacchetti installabili finali non richiedono Node.js o Python sul dispositivo dell'utente.

Per avviare l'app desktop dalla cartella del progetto:

- **Windows:** aprire `avvia.bat` con un doppio clic.
- **Linux:** eseguire `chmod +x avvia.sh` una volta, poi `./avvia.sh` da terminale.

Gli script usano la propria cartella come directory di lavoro, installano le dipendenze al primo avvio se `node_modules` è assente, compilano il progetto e aprono l'app desktop. Il primo avvio richiede una connessione per scaricare le dipendenze.

Su Windows la finestra viene mostrata quando l'interfaccia è pronta e usa il rendering software, per migliorare la compatibilità con i driver video. Se il caricamento non riesce, viene visualizzato un messaggio con la possibilità di riprovare.

```sh
npm ci
npm run dev
```

Aprire `http://127.0.0.1:5173`. L'anteprima usa IndexedDB per salvare i dati; il pacchetto desktop usa file locali e Android l'area privata dell'app.

Per avviare direttamente il desktop:

```sh
npm run desktop:dev
```

## Verifiche e build

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run desktop:smoke
npm run desktop:dist
```

Su Windows eseguire i test da un percorso con la lettera di unità maiuscola (`D:\...`): se la cartella corrente è `d:\...`, come può accadere nel terminale di VS Code, vitest carica due copie di sé stesso e fallisce con «Vitest failed to find the runner».

`npm test` include confronti con 15 scenari Python, prove analitiche del TIR, validazione, persistenza, recupero da backup e flussi dell'interfaccia. `npm run test:ui` esegue solo i test UI. Lo smoke desktop verifica il caricamento reale del renderer e una scrittura tramite IPC in una directory temporanea, senza usare l'archivio personale.

`desktop:dist` produce un installer NSIS su Windows e un AppImage su Linux nella cartella `release/`. Eseguire la build su ciascun sistema; non si presume che una compilazione Windows verifichi Linux. `desktop:pack` produce la cartella eseguibile senza installer. L'installer Windows di prova non ha una firma di produzione.

## Android

Il progetto nativo si trova in `apps/mobile/android`. Richiede JDK 21, Android SDK Platform 36, Build Tools 36 e un WebView aggiornato; la versione minima dichiarata è Android 7 / API 24, il bundle web richiede almeno WebView Chromium 100. La prova effettuata usa Android 16 / API 36 e WebView 133, non certifica tutte le versioni precedenti.

Configurare `JAVA_HOME` e `ANDROID_HOME` per il proprio toolchain, oppure aprire il progetto in Android Studio compatibile con Capacitor 8.

```sh
npm run android:debug
```

Il comando compila la UI, sincronizza gli asset e genera `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`. Per generare l'AAB, ancora da firmare per la distribuzione:

```sh
npm run android:bundle
```

Per aprire Android Studio: `npm run open --workspace @immobil/mobile`. Java e SDK portabili eventualmente presenti in `.tools/java` e `.tools/sdk` sono riconosciuti dallo script senza cambiare le impostazioni globali; non vengono distribuiti né inclusi in Git.

## Dati e trasferimento

- La bozza valida viene salvata automaticamente dopo una pausa nella modifica. I campi non validi non sostituiscono l'ultima bozza valida.
- «Salva scenario» crea uno scenario con nome, oppure aggiorna quello aperto. «Nuovo scenario» inizia una nuova simulazione.
- Desktop: `data/archive.json` e `data/backup.json` nella directory `userData` di Electron (tipicamente `%APPDATA%/Immobiliare` su Windows o `~/.config/Immobiliare` su Linux).
- Android: `files/immobiliare/archive.json` e relativo backup nell'area privata dell'app. La disinstallazione può cancellarli.
- Browser: database IndexedDB `immobiliare-v1`, separato dai dati desktop/Android.
- Esportare JSON per creare un backup trasferibile. Importare aggiunge nuove copie degli scenari; una bozza differente viene aggiunta come «Bozza importata». Non sovrascrive gli scenari esistenti.
- Formato `schemaVersion: 2`, massimo 5 MiB e 1000 scenari. Migrazione automatica degli archivi versione 1. I nuovi archivi richiedono la nuova app; non alternare la vecchia versione sullo stesso archivio. Versioni future, valori non validi e duplicati interni sono rifiutati.

## Stato della conversione

Consultare [progressi](docs/migrazione/PROGRESSI.md), [stato strutturato](docs/migrazione/stato.json) e [verifiche](docs/migrazione/VERIFICHE.md) per distinguere ciò che è implementato, compilato e provato sulle singole piattaforme. La pipeline manuale `.github/workflows/build.yml` prepara build Windows/Linux/Android una volta inserito il progetto in un repository GitHub; non è stata eseguita in questa sessione.

Il motore ricostruisce il piano di ammortamento a rata costante quando sono indicati rata, durata e debito iniziale. Il ROE con mutuo è una stima. Le differenze numeriche rispetto a Python sono descritte nelle verifiche. L'app è una simulazione educativa e non costituisce consulenza finanziaria.

## Riferimento Python

La vecchia versione Python/Streamlit (`REIT.py` e `calcoli.py`) è stata disabilitata perché conteneva calcoli superati e non più manutenuti. I sorgenti storici originali restano archiviati esclusivamente come riferimento in `docs/migrazione/legacy-v1.zip`. La baseline originale non è stata rigenerata durante il porting.
