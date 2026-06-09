mod db;
mod error;
mod models;
mod routes;

use axum::{Router, routing::{get, post, put, delete}};
use sqlx::postgres::PgPoolOptions;
use tower_http::cors::{CorsLayer, Any};
use tower_http::trace::TraceLayer;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};
use std::net::SocketAddr;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenv::dotenv().ok();

    tracing_subscriber::registry()
        .with(tracing_subscriber::EnvFilter::new(
            std::env::var("RUST_LOG").unwrap_or_else(|_| "rumah_reminder=debug,axum=info".into()),
        ))
        .with(tracing_subscriber::fmt::layer())
        .init();

    let database_url = std::env::var("DATABASE_URL")
        .expect("DATABASE_URL harus diset di .env");

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&database_url)
        .await?;

    // Jalankan migrasi otomatis
    sqlx::migrate!("./migrations").run(&pool).await?;
    tracing::info!("Migrasi database selesai");

    let app = Router::new()
        // API Items
        .route("/api/items", get(routes::items::list_items).post(routes::items::create_item))
        .route("/api/items/:id", 
            get(routes::items::get_item)
            .put(routes::items::update_item)
            .delete(routes::items::delete_item)
        )
        .route("/api/items/:id/complete", post(routes::items::mark_complete))
        // API Notifikasi / dashboard
        .route("/api/notifications", get(routes::notifications::get_notifications))
        .route("/api/stats", get(routes::notifications::get_stats))
        // Serve frontend static files
        .nest_service("/", tower_http::services::ServeDir::new("static"))
        .layer(CorsLayer::new().allow_origin(Any).allow_methods(Any).allow_headers(Any))
        .layer(TraceLayer::new_for_http())
        .with_state(pool);

    let host = std::env::var("HOST").unwrap_or_else(|_| "0.0.0.0".into());
    let port: u16 = std::env::var("PORT")
        .unwrap_or_else(|_| "3000".into())
        .parse()
        .expect("PORT harus berupa angka");

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("Server berjalan di http://{}:{}", host, port);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
