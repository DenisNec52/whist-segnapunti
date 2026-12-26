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
