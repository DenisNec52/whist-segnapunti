use std::{path::PathBuf, time::Duration};

use futures_util::StreamExt;
use reqwest::{Client, Response, StatusCode};
use serde_json::{json, Value};
use tokio::{net::TcpListener, net::TcpStream, time::timeout};
use tokio_tungstenite::{
    connect_async,
    tungstenite::{Error, Message},
    MaybeTlsStream, WebSocketStream,
};
use whist_server::{app, Config, Server};

type Ws = WebSocketStream<MaybeTlsStream<TcpStream>>;

struct Api {
    host: String,
    http: Client,
    server: Server,
}

async fn start(config: Config) -> Api {
    let (router, server) = app(config);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let host = listener.local_addr().unwrap().to_string();
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    Api {
        host,
        http: Client::new(),
        server,
    }
}

fn game(first: &str) -> Value {
    json!({
        "players": [first, "Mihai", "Ioana"],
        "settings": { "prize": 10, "streak": 8, "onesCount": true },
        "hands": [], "phase": "bids",
        "bids": [null, null, null], "tricks": [null, null, null]
    })
}

impl Api {
    fn url(&self, path: &str) -> String {
        format!("http://{}{path}", self.host)
    }

    async fn post(&self, body: Value) -> Response {
        let request = self.http.post(self.url("/api/rooms")).json(&body);
        request.send().await.unwrap()
    }

    async fn create(&self) -> (String, String) {
        let response = self.post(json!({ "rev": 1, "game": game("Ana") })).await;
        assert_eq!(response.status(), StatusCode::CREATED);
        let body: Value = response.json().await.unwrap();
        let get = |k: &str| body[k].as_str().unwrap().to_string();
        (get("code"), get("token"))
    }

    async fn put(&self, code: &str, token: &str, rev: u64, name: &str) -> StatusCode {
        let request = self
            .http
            .put(self.url(&format!("/api/rooms/{code}")))
            .bearer_auth(token)
            .json(&json!({ "rev": rev, "game": game(name) }));
        request.send().await.unwrap().status()
    }

    async fn delete(&self, code: &str, token: &str) -> StatusCode {
        let request = self
            .http
            .delete(self.url(&format!("/api/rooms/{code}")))
            .bearer_auth(token);
        request.send().await.unwrap().status()
    }

    async fn ws(&self, code: &str) -> Result<Ws, Error> {
        let url = format!("ws://{}/api/rooms/{code}/ws", self.host);
        connect_async(url).await.map(|(ws, _)| ws)
    }
}

/// Prossimo messaggio che non sia un ping.
async fn next(ws: &mut Ws) -> Message {
    let read = async {
        loop {
            match ws.next().await.unwrap().unwrap() {
                Message::Ping(_) => {}
                message => return message,
            }
        }
    };
    timeout(Duration::from_secs(5), read).await.unwrap()
}

async fn next_json(ws: &mut Ws) -> Value {
    serde_json::from_str(next(ws).await.to_text().unwrap()).unwrap()
}

fn ws_status(result: Result<Ws, Error>) -> u16 {
    match result {
        Err(Error::Http(response)) => response.status().as_u16(),
        Err(e) => panic!("errore inatteso: {e}"),
        Ok(_) => panic!("collegamento accettato"),
    }
}

#[tokio::test]
async fn ciclo_completo() {
    let api = start(Config::default()).await;
    let (code, token) = api.create().await;
    assert_eq!(code.len(), 5);

    let mut ws = api.ws(&code.to_lowercase()).await.unwrap();
    let first = next_json(&mut ws).await;
    assert_eq!(
        first,
        json!({ "type": "state", "rev": 1, "game": game("Ana") })
    );

    assert_eq!(api.put(&code, &token, 3, "Bia").await, 204);
    assert_eq!(next_json(&mut ws).await["game"]["players"][0], "Bia");

    // Le revisioni vecchie o ripetute non arrivano a chi guarda.
    assert_eq!(api.put(&code, &token, 2, "Vecchia").await, 204);
    assert_eq!(api.put(&code, &token, 3, "Ripetuta").await, 204);
    assert_eq!(api.put(&code, &token, 4, "Dana").await, 204);
    assert_eq!(next_json(&mut ws).await["game"]["players"][0], "Dana");

    let wrong = "0".repeat(64);
    assert_eq!(api.put(&code, &wrong, 9, "Eva").await, 403);
    assert_eq!(api.put(&code, "corto", 9, "Eva").await, 403);
    assert_eq!(api.delete(&code, &wrong).await, 403);

    assert_eq!(api.delete(&code, &token).await, 204);
    assert_eq!(next_json(&mut ws).await, json!({ "type": "closed" }));
    assert!(next(&mut ws).await.is_close());
    assert_eq!(ws_status(api.ws(&code).await), 404);
    assert_eq!(api.delete(&code, &token).await, 404);
}

#[tokio::test]
async fn ricreazione_dopo_riavvio() {
    let api = start(Config::default()).await;
    let token = "a".repeat(64);
    assert_eq!(api.put("ABCDE", &token, 7, "Ana").await, 204);
    let mut ws = api.ws("ABCDE").await.unwrap();
    assert_eq!(next_json(&mut ws).await["rev"], 7);
    assert_eq!(api.put("ABCDE", &"b".repeat(64), 8, "Eva").await, 403);
    // Un codice malformato non può creare stanze.
    assert_eq!(api.put("ABC0E", &token, 7, "Ana").await, 404);
}

#[tokio::test]
async fn richieste_non_valide() {
    let api = start(Config::default()).await;
    let mut wrong = game("Ana");
    wrong["players"][1] = json!("ana");
    let response = api.post(json!({ "rev": 1, "game": wrong })).await;
    assert_eq!(response.status(), 422);
    let body: Value = response.json().await.unwrap();
    assert_eq!(body["error"], "Due giocatori hanno lo stesso nome.");

    assert_eq!(api.post(json!({ "rev": -1 })).await.status(), 400);
    let big = json!({ "rev": 1, "game": game(&"x".repeat(70_000)) });
    assert_eq!(api.post(big).await.status(), 413);

    let get = |path: &str| api.http.get(api.url(path)).send();
    assert_eq!(get("/api/health").await.unwrap().status(), 200);
    assert_eq!(get("/api/boh").await.unwrap().status(), 404);
    assert_eq!(get("/api/rooms/ZZZZZ/ws").await.unwrap().status(), 404);
    let (code, _) = api.create().await;
    let plain = get(&format!("/api/rooms/{code}/ws")).await.unwrap();
    assert_eq!(plain.status(), 426);
}

#[tokio::test]
async fn limiti() {
    let api = start(Config {
        max_rooms: 1,
        max_viewers: 1,
        ..Config::default()
    })
    .await;
    let (code, _) = api.create().await;
    let full = api.post(json!({ "rev": 1, "game": game("Ana") })).await;
    assert_eq!(full.status(), 503);
    let _ws = api.ws(&code).await.unwrap();
    assert_eq!(ws_status(api.ws(&code).await), 503);
}

#[tokio::test]
async fn scadenza_e_ping() {
    let api = start(Config {
        room_ttl: Duration::from_millis(400),
        ping_every: Duration::from_millis(50),
        ..Config::default()
    })
    .await;
    let (code, _) = api.create().await;
    let mut ws = api.ws(&code).await.unwrap();
    let mut pings = 0;
    let last = loop {
        let message = timeout(Duration::from_secs(5), ws.next()).await;
        match message.unwrap().unwrap().unwrap() {
            Message::Ping(_) => pings += 1,
            Message::Text(t) if t.contains("closed") => break t,
            _ => {}
        }
    };
    assert_eq!(last.as_str(), r#"{"type":"closed"}"#);
    assert!(pings >= 2, "solo {pings} ping");
}

#[tokio::test]
async fn spegnimento_non_chiude_la_stanza() {
    let api = start(Config::default()).await;
    let (code, _) = api.create().await;
    let mut ws = api.ws(&code).await.unwrap();
    next_json(&mut ws).await;
    api.server.shutdown();
    match next(&mut ws).await {
        Message::Close(Some(frame)) => assert_eq!(u16::from(frame.code), 1001),
        other => panic!("atteso un close, arrivato {other:?}"),
    }
}

#[tokio::test]
async fn statici_e_cors() {
    let dir: PathBuf = std::env::temp_dir().join(format!("whist-static-{}", std::process::id()));
    std::fs::create_dir_all(dir.join("assets")).unwrap();
    std::fs::write(dir.join("index.html"), "<h1>Whist</h1>").unwrap();
    std::fs::write(dir.join("assets/a-1.js"), "1").unwrap();
    let api = start(Config {
        static_dir: dir.clone(),
        ..Config::default()
    })
    .await;

    let get = |path: &str| api.http.get(api.url(path)).send();
    let spa = get("/guarda/ABCDE").await.unwrap();
    assert_eq!(
        (spa.status(), spa.headers()["cache-control"].as_bytes()),
        (StatusCode::OK, &b"no-cache"[..])
    );
    assert_eq!(spa.text().await.unwrap(), "<h1>Whist</h1>");
    let asset = get("/assets/a-1.js").await.unwrap();
    assert!(asset.headers()["cache-control"]
        .to_str()
        .unwrap()
        .contains("immutable"));
    assert_eq!(get("/assets/manca.js").await.unwrap().status(), 404);

    let preflight = api
        .http
        .request(reqwest::Method::OPTIONS, api.url("/api/rooms/ABCDE"))
        .header("Origin", "http://tauri.localhost")
        .header("Access-Control-Request-Method", "PUT")
        .header("Access-Control-Request-Headers", "authorization")
        .send()
        .await
        .unwrap();
    assert!(preflight.status().is_success());
    assert_eq!(preflight.headers()["access-control-allow-origin"], "*");
    std::fs::remove_dir_all(dir).unwrap();
}
