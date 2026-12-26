//! Diffonde in tempo reale la partita di chi segna a chi ha il codice.

mod rooms;

use std::{path::PathBuf, sync::Arc, time::Duration};

use axum::{
    body::Bytes,
    extract::{
        rejection::BytesRejection,
        ws::{rejection::WebSocketUpgradeRejection, CloseFrame, Message, WebSocket},
        DefaultBodyLimit, Path, Request, State, WebSocketUpgrade,
    },
    http::{
        header::{AUTHORIZATION, CACHE_CONTROL, CONTENT_TYPE, X_CONTENT_TYPE_OPTIONS},
        HeaderMap, HeaderValue, Method, StatusCode,
    },
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post, put},
    Json, Router,
};
use serde::Deserialize;
use serde_json::json;
use tokio::{
    sync::watch,
    time::{interval, timeout, Instant},
};
use tower_http::{
    compression::CompressionLayer,
    cors::{Any, CorsLayer},
    services::{ServeDir, ServeFile},
    set_header::SetResponseHeaderLayer,
};
use whist_core::Game;

use rooms::{RoomError, Rooms};

const MAX_BODY: usize = 64 * 1024;
const SEND_TIMEOUT: Duration = Duration::from_secs(10);

pub struct Config {
    pub static_dir: PathBuf,
    pub max_rooms: usize,
    /// Spettatori per stanza.
    pub max_viewers: usize,
    /// Dopo quanto tempo senza aggiornamenti una stanza viene chiusa.
    pub room_ttl: Duration,
    pub ping_every: Duration,
}

impl Default for Config {
    fn default() -> Self {
        Config {
            static_dir: "dist".into(),
            max_rooms: 2000,
            max_viewers: 50,
            room_ttl: Duration::from_secs(24 * 60 * 60),
            ping_every: Duration::from_secs(30),
        }
    }
}

#[derive(Clone)]
struct AppState {
    rooms: Arc<Rooms>,
    ping_every: Duration,
    stopping: watch::Receiver<bool>,
}

/// Tiene in vita il server; `shutdown` congeda gli spettatori collegati.
pub struct Server {
    stop: watch::Sender<bool>,
}

impl Server {
    /// Chiude i WebSocket con 1001 ("going away"), senza dichiarare chiuse le stanze.
    pub fn shutdown(&self) {
        self.stop.send_replace(true);
    }
}

/// Va chiamata dentro un runtime Tokio: avvia anche la pulizia delle stanze scadute.
pub fn app(config: Config) -> (Router, Server) {
    let rooms = Arc::new(Rooms::new(
        config.max_rooms,
        config.max_viewers,
        config.room_ttl,
    ));
    let sweep_every =
        (config.room_ttl / 2).clamp(Duration::from_millis(10), Duration::from_secs(600));
    let weak = Arc::downgrade(&rooms);
    tokio::spawn(async move {
        let mut tick = interval(sweep_every);
        loop {
            tick.tick().await;
            let Some(rooms) = weak.upgrade() else { return };
            rooms.sweep();
        }
    });

    let (stop, stopping) = watch::channel(false);
    let state = AppState {
        rooms,
        ping_every: config.ping_every,
        stopping,
    };

    // Nessun cookie: l'accesso dipende solo dal token, quindi ogni origine va bene.
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE])
        .allow_headers([AUTHORIZATION, CONTENT_TYPE])
        .max_age(Duration::from_secs(3600));

    let api = Router::new()
        .route("/health", get(|| async { Json(json!({ "ok": true })) }))
        .route("/rooms", post(create))
        .route("/rooms/{code}", put(update).delete(close))
        .route("/rooms/{code}/ws", get(watch_room))
        .fallback(|| async { ApiError(StatusCode::NOT_FOUND, "Indirizzo inesistente.") })
        .method_not_allowed_fallback(|| async {
            ApiError(StatusCode::METHOD_NOT_ALLOWED, "Metodo non consentito.")
        })
        .layer(DefaultBodyLimit::max(MAX_BODY))
        .layer(cors)
        .with_state(state);

    let dir = &config.static_dir;
    let router = Router::new()
        .nest("/api", api)
        // Fuori dal fallback SPA: un file mancante deve dare 404, non index.html.
        .nest_service("/assets", ServeDir::new(dir.join("assets")))
        .fallback_service(ServeDir::new(dir).fallback(ServeFile::new(dir.join("index.html"))))
        .layer(middleware::from_fn(cache_headers))
        .layer(SetResponseHeaderLayer::overriding(
            X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(CompressionLayer::new());
    (router, Server { stop })
}

/// I file in /assets hanno l'hash nel nome: non cambiano mai.
async fn cache_headers(request: Request, next: Next) -> Response {
    let asset = request.uri().path().starts_with("/assets/");
    let mut response = next.run(request).await;
    let value = if asset && response.status().is_success() {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };
    response
        .headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static(value));
    response
}

struct ApiError(StatusCode, &'static str);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "error": self.1 }))).into_response()
    }
}

impl From<RoomError> for ApiError {
    fn from(error: RoomError) -> Self {
        match error {
            RoomError::NotFound => ApiError(StatusCode::NOT_FOUND, "Stanza inesistente."),
            RoomError::Forbidden => ApiError(StatusCode::FORBIDDEN, "Token non valido."),
            RoomError::ServerFull => ApiError(
                StatusCode::SERVICE_UNAVAILABLE,
                "Troppe partite aperte: riprova più tardi.",
            ),
            RoomError::RoomFull => ApiError(
                StatusCode::SERVICE_UNAVAILABLE,
                "Troppi spettatori in questa stanza.",
            ),
            RoomError::Random => ApiError(StatusCode::INTERNAL_SERVER_ERROR, "Errore del server."),
        }
    }
}

#[derive(Deserialize)]
struct Push {
    rev: u64,
    game: Game,
}

fn read_push(body: Result<Bytes, BytesRejection>) -> Result<Push, Response> {
    let body = body.map_err(|e| {
        let message = if e.status() == StatusCode::PAYLOAD_TOO_LARGE {
            "Richiesta troppo grande."
        } else {
            "Richiesta non leggibile."
        };
        ApiError(e.status(), message).into_response()
    })?;
    let push: Push = serde_json::from_slice(&body)
        .map_err(|_| ApiError(StatusCode::BAD_REQUEST, "Dati non validi.").into_response())?;
    push.game.validate().map_err(|message| {
        (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({ "error": message })),
        )
            .into_response()
    })?;
    Ok(push)
}

/// Il token è scelto dal server; i limiti servono solo a scartare valori assurdi.
fn bearer(headers: &HeaderMap) -> Result<&str, ApiError> {
    headers
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .filter(|t| (32..=128).contains(&t.len()))
        .ok_or(ApiError(
            StatusCode::FORBIDDEN,
            "Token mancante o non valido.",
        ))
}

async fn create(
    State(state): State<AppState>,
    body: Result<Bytes, BytesRejection>,
) -> Result<Response, Response> {
    let push = read_push(body)?;
    let (code, token) = state
        .rooms
        .create(push.rev, &push.game)
        .map_err(|e| ApiError::from(e).into_response())?;
    let body = Json(json!({ "code": code, "token": token }));
    Ok((StatusCode::CREATED, body).into_response())
}

async fn update(
    State(state): State<AppState>,
    Path(code): Path<String>,
    headers: HeaderMap,
    body: Result<Bytes, BytesRejection>,
) -> Result<StatusCode, Response> {
    let token = bearer(&headers).map_err(IntoResponse::into_response)?;
    let push = read_push(body)?;
    state
        .rooms
        .update(&code, token, push.rev, &push.game)
        .map_err(|e| ApiError::from(e).into_response())?;
    Ok(StatusCode::NO_CONTENT)
}

async fn close(
    State(state): State<AppState>,
    Path(code): Path<String>,
    headers: HeaderMap,
) -> Result<StatusCode, ApiError> {
    state.rooms.close(&code, bearer(&headers)?)?;
    Ok(StatusCode::NO_CONTENT)
}

/// La stanza si controlla prima dell'upgrade: anche una GET normale distingue il 404.
async fn watch_room(
    State(state): State<AppState>,
    Path(code): Path<String>,
    upgrade: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> Result<Response, ApiError> {
    let updates = state.rooms.watch(&code)?;
    let upgrade =
        upgrade.map_err(|_| ApiError(StatusCode::UPGRADE_REQUIRED, "Serve un WebSocket."))?;
    Ok(upgrade
        .max_message_size(4096)
        .on_upgrade(move |socket| viewer(socket, updates, state)))
}

async fn send(socket: &mut WebSocket, message: Message) -> bool {
    matches!(
        timeout(SEND_TIMEOUT, socket.send(message)).await,
        Ok(Ok(()))
    )
}

async fn viewer(mut socket: WebSocket, mut updates: watch::Receiver<Arc<str>>, state: AppState) {
    let mut stopping = state.stopping;
    let mut ping = interval(state.ping_every);
    let mut last_seen = Instant::now();
    updates.mark_changed(); // lo stato attuale parte subito

    let goodbye = loop {
        tokio::select! {
            changed = updates.changed() => {
                if changed.is_err() {
                    if !send(&mut socket, Message::text(r#"{"type":"closed"}"#)).await {
                        return;
                    }
                    break 1000;
                }
                let text = updates.borrow_and_update().to_string();
                if !send(&mut socket, Message::text(text)).await {
                    return;
                }
            }
            // Vale anche se il segnale è arrivato prima del collegamento.
            () = async { let _ = stopping.wait_for(|s| *s).await; } => break 1001,
            _ = ping.tick() => {
                if last_seen.elapsed() > state.ping_every * 5 / 2
                    || !send(&mut socket, Message::Ping(Bytes::new())).await
                {
                    return;
                }
            }
            // Sola lettura: quello che arriva serve solo a sapere che il client è vivo.
            received = socket.recv() => match received {
                Some(Ok(Message::Close(_)) | Err(_)) | None => return,
                Some(Ok(_)) => last_seen = Instant::now(),
            }
        }
    };
    let frame = CloseFrame {
        code: goodbye,
        reason: "".into(),
    };
    send(&mut socket, Message::Close(Some(frame))).await;
}
