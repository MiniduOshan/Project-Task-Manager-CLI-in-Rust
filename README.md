# Task Forge (Rust + Axum)

Task Forge is a full-stack task manager built with:

- Rust + Axum backend
- HTML/CSS/JavaScript frontend
- JSON file persistence (no database required)

It supports task creation, editing, priority levels, filtering, search, stats, and bulk cleanup of completed tasks.

## Features

- Create tasks with:
  - title
  - description
  - priority (`low`, `medium`, `high`)
- Update existing tasks
- Toggle completed/open status
- Delete individual tasks
- Clear all completed tasks
- Server-side filtering by:
  - search text
  - status
  - priority
- Dashboard stats:
  - total
  - open
  - completed
  - high-priority

## Project Structure

- `backend/` Rust Axum server and JSON storage (`tasks.json`)
- `frontend/` UI HTML + static assets
  - `frontend/index.html`
  - `frontend/assets/app.js`
  - `frontend/assets/styles.css`

## Requirements

- Rust toolchain (stable)
- Cargo

## Run Locally

1. Open terminal in the project root.
2. Start the backend:

```bash
cd backend
cargo run
```

3. Open in browser:

```text
http://127.0.0.1:3000
```

## Build Check

```bash
cd backend
cargo check
```

## API Overview

### Health

- `GET /api/health`

### Tasks

- `GET /api/tasks`
  - optional query params:
    - `search=<text>`
    - `status=all|open|completed`
    - `priority=low|medium|high`
- `POST /api/tasks`
- `PATCH /api/tasks/{id}`
- `PATCH /api/tasks/{id}/toggle`
- `DELETE /api/tasks/{id}`
- `DELETE /api/tasks/completed`

### Stats

- `GET /api/stats`

## Example Request Bodies

Create:

```json
{
  "title": "Ship release notes",
  "description": "Draft release summary and changelog",
  "priority": "high"
}
```

Update:

```json
{
  "title": "Ship release notes v2",
  "description": "Include migration section",
  "priority": "medium",
  "completed": false
}
```

## Persistence

Tasks are stored in:

- `backend/tasks.json`

If the file does not exist yet, it is created automatically on first write.

## Troubleshooting

- If the server does not start, run `cargo check` in `backend/`.
- If the UI looks wrong, hard refresh the browser (Ctrl+F5) to clear cached CSS/JS.
- If port `3000` is already in use, stop the existing process or change the bind port in `backend/src/main.rs`.
