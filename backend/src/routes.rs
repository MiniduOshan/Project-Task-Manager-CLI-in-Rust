use crate::models::{
    filter_tasks, save_tasks, task_stats, AppState, BulkActionResponse, CreateTaskRequest,
    MessageResponse, Task, TaskQuery, UpdateTaskRequest,
};
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{Html, IntoResponse, Json, Response},
};

pub fn app_state() -> AppState {
    let storage_path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tasks.json");
    AppState::new(storage_path)
}

pub async fn health_check() -> impl IntoResponse {
    Json(MessageResponse {
        message: "ok".to_string(),
    })
}

pub async fn index_html() -> Html<String> {
    let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/index.html");
    let html = std::fs::read_to_string(path)
        .unwrap_or_else(|_| include_str!("../../frontend/index.html").to_string());

    Html(html)
}

fn error_response(status: StatusCode, message: impl Into<String>) -> Response {
    (
        status,
        Json(MessageResponse {
            message: message.into(),
        }),
    )
        .into_response()
}

pub async fn list_tasks(
    State(state): State<AppState>,
    Query(query): Query<TaskQuery>,
) -> impl IntoResponse {
    let tasks = state.tasks.lock().unwrap();
    Json(filter_tasks(&tasks, &query))
}

pub async fn create_task(
    State(state): State<AppState>,
    Json(payload): Json<CreateTaskRequest>,
) -> impl IntoResponse {
    let title = payload.title.trim();

    if title.is_empty() {
        return error_response(StatusCode::BAD_REQUEST, "Task title cannot be empty");
    }

    let description = payload.description.and_then(|value| {
        let description = value.trim();

        if description.is_empty() {
            None
        } else {
            Some(description.to_string())
        }
    });

    let mut tasks = state.tasks.lock().unwrap();
    let next_id = tasks.iter().map(|task| task.id).max().unwrap_or(0) + 1;
    tasks.push(Task::new(
        next_id,
        title.to_string(),
        description,
        payload.priority,
    ));

    if let Err(error) = save_tasks(&state.storage_path, &tasks) {
        return error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Failed to save tasks: {}", error),
        );
    }

    (StatusCode::CREATED, Json(tasks.last().cloned().unwrap())).into_response()
}

pub async fn update_task(
    State(state): State<AppState>,
    Path(id): Path<u64>,
    Json(payload): Json<UpdateTaskRequest>,
) -> impl IntoResponse {
    let mut tasks = state.tasks.lock().unwrap();

    match tasks.iter_mut().find(|task| task.id == id) {
        Some(task) => {
            if let Some(title) = payload.title {
                let trimmed = title.trim();

                if trimmed.is_empty() {
                    return error_response(StatusCode::BAD_REQUEST, "Task title cannot be empty");
                }

                task.title = trimmed.to_string();
            }

            if let Some(description) = payload.description {
                let trimmed = description.trim();
                task.description = if trimmed.is_empty() {
                    None
                } else {
                    Some(trimmed.to_string())
                };
            }

            if let Some(priority) = payload.priority {
                task.priority = priority;
            }

            if let Some(completed) = payload.completed {
                task.set_completed(completed);
            } else {
                task.touch();
            }

            let updated_task = task.clone();

            if let Err(error) = save_tasks(&state.storage_path, &tasks) {
                return error_response(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    format!("Failed to save tasks: {}", error),
                );
            }

            Json(updated_task).into_response()
        }
        None => error_response(StatusCode::NOT_FOUND, "Task not found"),
    }
}

pub async fn toggle_task(State(state): State<AppState>, Path(id): Path<u64>) -> impl IntoResponse {
    let mut tasks = state.tasks.lock().unwrap();

    match tasks.iter_mut().find(|task| task.id == id) {
        Some(task) => {
            task.set_completed(!task.completed);
            let updated_task = task.clone();

            if let Err(error) = save_tasks(&state.storage_path, &tasks) {
                return error_response(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    format!("Failed to save tasks: {}", error),
                );
            }

            Json(updated_task).into_response()
        }
        None => error_response(StatusCode::NOT_FOUND, "Task not found"),
    }
}

pub async fn delete_task(State(state): State<AppState>, Path(id): Path<u64>) -> Response {
    let mut tasks = state.tasks.lock().unwrap();
    let original_len = tasks.len();
    tasks.retain(|task| task.id != id);

    if tasks.len() == original_len {
        return error_response(StatusCode::NOT_FOUND, "Task not found");
    }

    if let Err(error) = save_tasks(&state.storage_path, &tasks) {
        return error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Failed to save tasks: {}", error),
        );
    }

    StatusCode::NO_CONTENT.into_response()
}

pub async fn clear_completed_tasks(State(state): State<AppState>) -> impl IntoResponse {
    let mut tasks = state.tasks.lock().unwrap();
    let before = tasks.len();
    tasks.retain(|task| !task.completed);
    let affected = before.saturating_sub(tasks.len());

    if affected == 0 {
        return Json(BulkActionResponse {
            message: "No completed tasks to clear".to_string(),
            affected,
        })
        .into_response();
    }

    if let Err(error) = save_tasks(&state.storage_path, &tasks) {
        return error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Failed to save tasks: {}", error),
        );
    }

    Json(BulkActionResponse {
        message: format!("Cleared {} completed task(s)", affected),
        affected,
    })
    .into_response()
}

pub async fn stats(State(state): State<AppState>) -> impl IntoResponse {
    let tasks = state.tasks.lock().unwrap();
    Json(task_stats(&tasks))
}