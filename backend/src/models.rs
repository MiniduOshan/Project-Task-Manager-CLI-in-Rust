use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TaskPriority {
    Low,
    #[default]
    Medium,
    High,
}

impl TaskPriority {
    pub fn score(self) -> u8 {
        match self {
            Self::Low => 0,
            Self::Medium => 1,
            Self::High => 2,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatusFilter {
    #[default]
    All,
    Open,
    Completed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: u64,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default)]
    pub priority: TaskPriority,
    pub completed: bool,
    #[serde(default)]
    pub created_at: u64,
    #[serde(default)]
    pub updated_at: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<u64>,
}

impl Task {
    pub fn new(
        id: u64,
        title: String,
        description: Option<String>,
        priority: TaskPriority,
    ) -> Self {
        let timestamp = now_millis();

        Self {
            id,
            title,
            description,
            priority,
            completed: false,
            created_at: timestamp,
            updated_at: timestamp,
            completed_at: None,
        }
    }

    pub fn hydrate(&mut self) {
        if self.created_at == 0 {
            self.created_at = now_millis();
        }

        if self.updated_at == 0 {
            self.updated_at = self.created_at;
        }

        if self.completed {
            if self.completed_at.is_none() {
                self.completed_at = Some(self.updated_at);
            }
        } else {
            self.completed_at = None;
        }
    }

    pub fn set_completed(&mut self, completed: bool) {
        self.completed = completed;
        self.updated_at = now_millis();
        self.completed_at = if completed {
            Some(self.updated_at)
        } else {
            None
        };
    }

    pub fn touch(&mut self) {
        self.updated_at = now_millis();
    }
}

#[derive(Debug, Deserialize, Default)]
pub struct CreateTaskRequest {
    pub title: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub priority: TaskPriority,
}

#[derive(Debug, Deserialize, Default)]
pub struct UpdateTaskRequest {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub priority: Option<TaskPriority>,
    #[serde(default)]
    pub completed: Option<bool>,
}

#[derive(Debug, Deserialize, Default)]
pub struct TaskQuery {
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub status: Option<TaskStatusFilter>,
    #[serde(default)]
    pub priority: Option<TaskPriority>,
}

#[derive(Debug, Serialize)]
pub struct MessageResponse {
    pub message: String,
}

#[derive(Debug, Serialize)]
pub struct TaskStatsResponse {
    pub total: usize,
    pub open: usize,
    pub completed: usize,
    pub high_priority: usize,
}

#[derive(Debug, Serialize)]
pub struct BulkActionResponse {
    pub message: String,
    pub affected: usize,
}

#[derive(Debug, Clone)]
pub struct AppState {
    pub tasks: Arc<Mutex<Vec<Task>>>,
    pub storage_path: PathBuf,
}

impl AppState {
    pub fn new(storage_path: impl Into<PathBuf>) -> Self {
        let storage_path = storage_path.into();
        let mut tasks = load_tasks(&storage_path).unwrap_or_default();
        normalize_tasks(&mut tasks);

        Self {
            tasks: Arc::new(Mutex::new(tasks)),
            storage_path,
        }
    }
}

pub fn normalize_tasks(tasks: &mut [Task]) {
    for task in tasks {
        task.hydrate();
    }
}

pub fn sort_tasks(tasks: &mut [Task]) {
    tasks.sort_by(|left, right| match (left.completed, right.completed) {
        (false, true) => Ordering::Less,
        (true, false) => Ordering::Greater,
        _ => right
            .priority
            .score()
            .cmp(&left.priority.score())
            .then_with(|| right.updated_at.cmp(&left.updated_at))
            .then_with(|| right.created_at.cmp(&left.created_at))
            .then_with(|| right.id.cmp(&left.id)),
    });
}

pub fn filter_tasks(tasks: &[Task], query: &TaskQuery) -> Vec<Task> {
    let search = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.to_lowercase());

    let mut filtered = tasks
        .iter()
        .filter(|task| match query.status.unwrap_or_default() {
            TaskStatusFilter::All => true,
            TaskStatusFilter::Open => !task.completed,
            TaskStatusFilter::Completed => task.completed,
        })
        .filter(|task| query.priority.map(|priority| task.priority == priority).unwrap_or(true))
        .filter(|task| {
            search.as_ref().map_or(true, |value| {
                let title = task.title.to_lowercase();
                let description = task.description.as_deref().unwrap_or("").to_lowercase();

                title.contains(value) || description.contains(value)
            })
        })
        .cloned()
        .collect::<Vec<_>>();

    sort_tasks(&mut filtered);
    filtered
}

pub fn task_stats(tasks: &[Task]) -> TaskStatsResponse {
    let total = tasks.len();
    let completed = tasks.iter().filter(|task| task.completed).count();
    let open = total.saturating_sub(completed);
    let high_priority = tasks
        .iter()
        .filter(|task| task.priority == TaskPriority::High)
        .count();

    TaskStatsResponse {
        total,
        open,
        completed,
        high_priority,
    }
}

pub fn load_tasks(storage_path: &PathBuf) -> Option<Vec<Task>> {
    let data = std::fs::read_to_string(storage_path).ok()?;
    serde_json::from_str(&data).ok()
}

pub fn save_tasks(storage_path: &PathBuf, tasks: &[Task]) -> std::io::Result<()> {
    let data = serde_json::to_string_pretty(tasks).unwrap_or_else(|_| "[]".to_string());
    std::fs::write(storage_path, data)
}