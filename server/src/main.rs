mod routes;
mod store;

use std::env;
use std::error::Error;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{get, put};

// Far above a real vault, but nobody can fill the disk in one request
const MAX_UPLOAD_BYTES: usize = 10 * 1024 * 1024;

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    // Localhost by default. For other devices use HTTPS through a reverse proxy,
    // or plain http on a home network
    let address = env::var("ADYTON_ADDRESS").unwrap_or("127.0.0.1:8787".to_string());
    let database_path = env::var("ADYTON_DATABASE").unwrap_or("adyton-server.db".to_string());

    let connection = store::open(&database_path)?;
    let db: routes::Db = Arc::new(Mutex::new(connection));

    let app = Router::new()
        .route("/vault", get(routes::download))
        .route("/vault/{version}", put(routes::upload))
        .layer(DefaultBodyLimit::max(MAX_UPLOAD_BYTES))
        .with_state(db);

    let listener = tokio::net::TcpListener::bind(&address).await?;
    println!("Adyton sync server listening on {address}");
    axum::serve(listener, app).await?;
    Ok(())
}
