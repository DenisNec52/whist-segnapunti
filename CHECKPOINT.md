# Whist: app Android + webapp collegata

## Architettura
- `crates/core` (whist-core): regole, stato e azioni. Unica fonte delle regole.
- `crates/wasm` (whist-wasm): core per il browser, usato sia dal web sia dalla WebView Android.
- `crates/server` (whist-server): axum, stanze in memoria, serve anche `dist/`.
- `src/`: interfaccia React, unica per web e Android.
- `src-tauri/`: guscio Android (Tauri 2), fuori dal workspace.

Il dispositivo di chi segna è la fonte di verità (funziona anche offline) e spedisce l'intera partita; il server la valida e la diffonde. Chi ha il codice guarda soltanto.

## Contratto Game (JSON, camelCase)
`{ players: string[], settings: { prize: 0|5|10, streak: 5|6|7|8, onesCount: bool }, hands: [{ bids: number[], tricks: number[] }], phase: "bids"|"tricks", bids: (number|null)[], tricks: (number|null)[] }`

Azioni: `{type:"setBid",player,value}` `{type:"setTricks",player,value}` `{type:"confirmBids"}` `{type:"confirmTricks"}` `{type:"undo"}` `{type:"editHand",index,hand}`

## Contratto WASM (stringhe JSON; errore = eccezione con messaggio in italiano)
- `new_game(players_json, settings_json) -> game_json`
- `apply(game_json, action_json) -> game_json`
- `view(game_json) -> view_json`
- `table_info(players: number) -> { sequence: number[], lowestCard: string }`

View: `{ sequence: number[], over: bool, cards: number|null, dealer: number|null, order: number[], forbidden: number|null, ready: bool, rows: {points,prize,total}[][], totals: number[], ranking: {player,total,rank}[] }`
`forbidden` = dichiarazione vietata al mazziere (null se non determinabile o in fase tricks); `ready` = la fase corrente si può confermare.

## Contratto server
- `GET /api/health` -> 200
- `POST /api/rooms` body `{rev, game}` -> 201 `{code, token}` (codice di 5 caratteri senza simboli ambigui)
- `PUT /api/rooms/{code}` `Authorization: Bearer <token>` body `{rev, game}` -> 204; rev non maggiore di quella salvata: ignorata, 204. Stanza inesistente (server riavviato): ricreata con quel token. Token errato: 403.
- `DELETE /api/rooms/{code}` con token -> 204, avvisa e scollega chi guarda
- `GET /api/rooms/{code}/ws` -> WebSocket in sola lettura: `{type:"state",rev,game}` subito e a ogni modifica, `{type:"closed"}` alla chiusura. Stanza inesistente: 404.
- Errori: `{error: string}` in italiano. CORS aperto (nessun cookie). Porta da `PORT` (default 8080), statici da `STATIC_DIR` (default `dist`).

## Stato (26/12/2026)
- Fatto e provato: core, WASM, server, web, app Android su emulatore, collegamento nei due versi.
- Repository pubblico GitHub `whist-segnapunti`; Render (piano free, workspace "My Workspace"): https://whist-segnapunti.onrender.com, pubblica a ogni push su main.
- APK in `release/` (fuori da git), compilato con `VITE_SERVER_URL` e firmato con la chiave di debug di questo PC (`~/.android/debug.keystore`).
- Frontend su Vercel: https://whist-segnapunti.vercel.app (progetto `whist-segnapunti`); APK in `public/app/`.
- Versione 1.0.3: aggiornamento automatico (`Updater.kt`, `scripts/release.mjs`, `public/app/`) e impaginazione come le altre app di Denis (`Shell.tsx`: menu laterale, barra in basso sul telefono, tema chiaro/scuro, colori del portfolio). Niente Python nel progetto.
- Versione 1.1.0: scrittura a penna (`ink.rs`, `WriteBox.tsx`, `pen.ts`); premio predefinito a 7 mani di fila, confermato da Denis ("6 più 1").
