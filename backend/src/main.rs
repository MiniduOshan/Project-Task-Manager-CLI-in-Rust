mod models;
mod routes;

use axum::{routing::{delete, get, patch}, Router};
use routes::{
    app_state, clear_completed_tasks, create_task, delete_task, health_check, index_html,
    list_tasks, stats, toggle_task, update_task,
};
use std::net::SocketAddr;
use tower_http::services::ServeDir;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let state = app_state();

    let frontend_assets = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/assets");

    let app = Router::new()
        .route("/api/health", get(health_check))
        .route("/api/tasks", get(list_tasks).post(create_task))
        .route("/api/stats", get(stats))
        .route("/api/tasks/completed", delete(clear_completed_tasks))
        .route("/api/tasks/{id}/toggle", patch(toggle_task))
        .route("/api/tasks/{id}", patch(update_task).delete(delete_task))
        .route("/", get(index_html))
        .nest_service("/assets", ServeDir::new(frontend_assets))
        .with_state(state);

    let addr = SocketAddr::from(([127, 0, 0, 1], 3000));
    println!("Task manager running at http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}