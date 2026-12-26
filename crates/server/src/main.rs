use std::{env, time::Duration};

use tokio::net::TcpListener;
use whist_server::{app, Config};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port: u16 = match env::var("PORT") {
        Ok(port) => port.parse()?,
        Err(_) => 8080,
    };
    let mut config = Config::default();
    if let Ok(dir) = env::var("STATIC_DIR") {
        config.static_dir = dir.into();
    }

    let (router, server) = app(config);
    let listener = TcpListener::bind(("0.0.0.0", port)).await?;
    println!("whist-server in ascolto sulla porta {port}");

    let (stop, mut stopping) = tokio::sync::watch::channel(false);
    tokio::spawn(async move {
        stop_signal().await;
        server.shutdown();
        let _ = stop.send(true);
    });
    let mut graceful = stopping.clone();
    let serve = axum::serve(listener, router).with_graceful_shutdown(async move {
        let _ = graceful.wait_for(|s| *s).await;
    });
    // Una richiesta bloccata non deve impedire lo spegnimento.
    let deadline = async {
        let _ = stopping.wait_for(|s| *s).await;
        tokio::time::sleep(Duration::from_secs(8)).await;
    };
    tokio::select! {
        result = serve => result?,
        () = deadline => {}
    }
    // Il tempo di spedire i frame di chiusura agli spettatori.
    tokio::time::sleep(Duration::from_millis(300)).await;
    Ok(())
}

async fn stop_signal() {
    let ctrl_c = async {
        if tokio::signal::ctrl_c().await.is_err() {
            std::future::pending::<()>().await;
        }
    };
    #[cfg(unix)]
    let terminate = async {
        use tokio::signal::unix::{signal, SignalKind};
        match signal(SignalKind::terminate()) {
            Ok(mut s) => {
                s.recv().await;
            }
            Err(_) => std::future::pending::<()>().await,
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! {
        () = ctrl_c => {}
        () = terminate => {}
    }
}
