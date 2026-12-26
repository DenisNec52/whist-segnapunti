# Whist segnapunti

Segnapunti per il whist romeno (3-6 giocatori): app Android e webapp con la stessa interfaccia, collegate da un server Rust.

## Comandi
- `npm run wasm` rigenera le regole per il browser dopo una modifica a `crates/core`
- `npm run build` poi `npm run server`: webapp e stanze su http://localhost:8080
- `npm run dev` interfaccia in sviluppo (con il server acceso)
- `npm test` test di regole e server
- `npm run android` APK release non firmato, in `src-tauri/gen/android/app/build/outputs/apk/`

Servono Rust, `wasm-bindgen-cli` e, per Android, `JAVA_HOME`, `ANDROID_HOME`, `NDK_HOME`.

## Firma dell'APK
    apksigner sign --ks <chiave> --out whist.apk app-universal-release-unsigned.apk

Gli aggiornamenti si installano solo se firmati con la stessa chiave.

## Pubblicazione
A ogni push su `main`:
- Vercel pubblica il frontend (`vercel.json`, con l'indirizzo del server già impostato);
- Render pubblica il server delle stanze (`Dockerfile`), che serve anche una copia della webapp.

Per l'APK si compila con `VITE_SERVER_URL` (server) e `VITE_WEB_URL` (sito usato nei link condivisi).
Le stanze stanno in memoria: dopo un riavvio le ricrea il telefono di chi segna.

## Aggiornamento automatico dell'app Android
    npm run release            # versione successiva, oppure: npm run release -- 1.2.0
    git add -A && git commit -m "Versione ..." && git push

Lo script compila, firma e mette `whist.apk` e `version.json` in `public/app/`. Le app installate (dalla 1.0.3) controllano all'apertura, scaricano in Wi-Fi, verificano l'impronta SHA-256 e si aggiornano: in silenzio quando sono in background senza partite aperte (Android 12 o superiore), altrimenti con il pulsante "Aggiorna".

La chiave di firma (`~/.android/debug.keystore`, o `WHIST_KEYSTORE`) va conservata: con un'altra chiave Android rifiuta gli aggiornamenti.

## Scrittura a penna
`crates/core/src/ink.rs` riconosce le cifre con una piccola rete (`ink.bin`, 13 KB) che gira sul dispositivo. Dati: Alpaydin e Alimoglu, "Pen-Based Recognition of Handwritten Digits", UCI, CC BY 4.0. Per riaddestrarla e misurarla: `crates/core/examples/train_ink.rs`.
