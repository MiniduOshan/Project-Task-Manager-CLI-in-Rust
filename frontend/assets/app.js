const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const taskDescription = document.getElementById("taskDescription");
const taskPriority = document.getElementById("taskPriority");
const submitButton = document.getElementById("submitButton");
const cancelEditButton = document.getElementById("cancelEditButton");
const formTitle = document.getElementById("formTitle");
const taskList = document.getElementById("taskList");
const emptyState = document.getElementById("emptyState");
const message = document.getElementById("message");
const totalCount = document.getElementById("totalCount");
const openCount = document.getElementById("openCount");
const doneCount = document.getElementById("doneCount");
const highCount = document.getElementById("highCount");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");
const priorityFilter = document.getElementById("priorityFilter");
const resetFiltersButton = document.getElementById("resetFiltersButton");
const clearCompletedButton = document.getElementById("clearCompletedButton");
const healthText = document.getElementById("healthText");

const filters = {
  search: "",
  status: "all",
  priority: "all",
};

let tasks = [];
let stats = {
  total: 0,
  open: 0,
  completed: 0,
  high_priority: 0,
};
let editingTaskId = null;
let searchTimer = null;

function setMessage(text, kind = "info") {
  message.textContent = text;
  message.style.color = kind === "error" ? "var(--danger)" : "var(--muted)";
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatTimestamp(timestamp) {
  if (!timestamp) {
    return "just now";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function buildQueryString() {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set("search", filters.search);
  }

  if (filters.status !== "all") {
    params.set("status", filters.status);
  }

  if (filters.priority !== "all") {
    params.set("priority", filters.priority);
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

function updateComposerState() {
  const editing = editingTaskId !== null;
  formTitle.textContent = editing ? "Edit task" : "Add task";
  submitButton.textContent = editing ? "Save changes" : "Create task";
  cancelEditButton.hidden = !editing;
}

function resetEditor() {
  editingTaskId = null;
  taskForm.reset();
  taskPriority.value = "medium";
  updateComposerState();
}

function resetFilters() {
  filters.search = "";
  filters.status = "all";
  filters.priority = "all";
  searchInput.value = "";
  statusFilter.value = "all";
  priorityFilter.value = "all";
}

function updateFilterControls() {
  const hasFilters = filters.search || filters.status !== "all" || filters.priority !== "all";
  resetFiltersButton.disabled = !hasFilters;
}

function updateStats() {
  totalCount.textContent = stats.total;
  openCount.textContent = stats.open;
  doneCount.textContent = stats.completed;
  highCount.textContent = stats.high_priority;
  clearCompletedButton.textContent = stats.completed
    ? `Clear completed (${stats.completed})`
    : "Clear completed";
  clearCompletedButton.disabled = stats.completed === 0;
}

function updateEmptyState() {
  const hasFilters = filters.search || filters.status !== "all" || filters.priority !== "all";
  emptyState.style.display = tasks.length ? "none" : "block";
  emptyState.textContent = hasFilters
    ? "No tasks match the current filters."
    : "No tasks yet. Add the first one above.";
}

function createBadge(label, modifier) {
  const badge = document.createElement("span");
  badge.className = `badge ${modifier}`;
  badge.textContent = label;
  return badge;
}

function renderTasks() {
  taskList.innerHTML = "";
  updateEmptyState();

  tasks.forEach((task) => {
    const item = document.createElement("article");
    item.className = "task-item";

    const body = document.createElement("div");
    body.className = "task-body";

    const topRow = document.createElement("div");
    topRow.className = "task-top";

    const titleGroup = document.createElement("div");
    titleGroup.className = "task-title-group";

    const title = document.createElement("h3");
    title.className = `task-title ${task.completed ? "completed" : ""}`;
    title.textContent = task.title;

    titleGroup.appendChild(title);

    if (task.description) {
      const description = document.createElement("p");
      description.className = "task-description";
      description.textContent = task.description;
      titleGroup.appendChild(description);
    }

    const badges = document.createElement("div");
    badges.className = "task-badges";
    badges.appendChild(createBadge(capitalize(task.priority), `priority-${task.priority}`));
    badges.appendChild(createBadge(task.completed ? "Completed" : "Open", task.completed ? "status-completed" : "status-open"));

    topRow.append(titleGroup, badges);

    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.textContent = `Created ${formatTimestamp(task.created_at)} · Updated ${formatTimestamp(task.updated_at)}`;

    body.append(topRow, meta);

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "ghost-button small-button";
    toggleButton.textContent = task.completed ? "Mark open" : "Mark done";
    toggleButton.addEventListener("click", () => toggleTask(task.id));

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "ghost-button small-button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => startEditing(task));

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "danger-button small-button";
    removeButton.textContent = "Delete";
    removeButton.addEventListener("click", () => deleteTask(task.id));

    actions.append(toggleButton, editButton, removeButton);
    item.append(body, actions);
    taskList.appendChild(item);
  });
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = response.headers.get("content-type") || "";
  const data = response.status === 204
    ? null
    : contentType.includes("application/json")
      ? await response.json()
      : null;

  if (!response.ok) {
    throw new Error(data?.message || "Request failed");
  }

  return data;
}

async function loadDashboard() {
  const [loadedTasks, loadedStats] = await Promise.all([
    requestJson(`/api/tasks${buildQueryString()}`),
    requestJson("/api/stats"),
  ]);

  tasks = loadedTasks;
  stats = loadedStats;
  renderTasks();
  updateStats();
  updateFilterControls();
}

async function toggleTask(id) {
  try {
    await requestJson(`/api/tasks/${id}/toggle`, { method: "PATCH" });
    await loadDashboard();
    setMessage("Task updated.");
  } catch (error) {
    setMessage(error.message, "error");
  }
}

async function deleteTask(id) {
  if (!window.confirm("Delete this task? This action cannot be undone.")) {
    return;
  }

  try {
    await requestJson(`/api/tasks/${id}`, { method: "DELETE" });
    if (editingTaskId === id) {
      resetEditor();
    }
    await loadDashboard();
    setMessage("Task deleted.");
  } catch (error) {
    setMessage(error.message, "error");
  }
}

async function clearCompletedTasks() {
  if (!stats.completed) {
    return;
  }

  if (!window.confirm(`Clear ${stats.completed} completed task(s)?`)) {
    return;
  }

  try {
    const result = await requestJson("/api/tasks/completed", { method: "DELETE" });
    await loadDashboard();
    setMessage(result?.message || "Completed tasks cleared.");
  } catch (error) {
    setMessage(error.message, "error");
  }
}

function startEditing(task) {
  editingTaskId = task.id;
  taskInput.value = task.title;
  taskDescription.value = task.description || "";
  taskPriority.value = task.priority;
  updateComposerState();
  taskInput.focus();
  setMessage("Editing selected task.");
}

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = taskInput.value.trim();
  if (!title) {
    setMessage("Enter a task title first.", "error");
    taskInput.focus();
    return;
  }

  const payload = {
    title,
    description: taskDescription.value.trim() || null,
    priority: taskPriority.value,
  };

  try {
    const isEditing = editingTaskId !== null;

    if (isEditing) {
      await requestJson(`/api/tasks/${editingTaskId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    } else {
      await requestJson("/api/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }

    resetEditor();
    await loadDashboard();
    setMessage(isEditing ? "Task updated." : "Task added.");
    taskInput.focus();
  } catch (error) {
    setMessage(error.message, "error");
  }
});

cancelEditButton.addEventListener("click", () => {
  resetEditor();
  setMessage("Edit cancelled.");
});

searchInput.addEventListener("input", () => {
  filters.search = searchInput.value.trim();
  updateFilterControls();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    loadDashboard().catch((error) => setMessage(error.message, "error"));
  }, 180);
});

statusFilter.addEventListener("change", () => {
  filters.status = statusFilter.value;
  updateFilterControls();
  loadDashboard().catch((error) => setMessage(error.message, "error"));
});

priorityFilter.addEventListener("change", () => {
  filters.priority = priorityFilter.value;
  updateFilterControls();
  loadDashboard().catch((error) => setMessage(error.message, "error"));
});

resetFiltersButton.addEventListener("click", () => {
  resetFilters();
  updateFilterControls();
  loadDashboard()
    .then(() => setMessage("Filters reset."))
    .catch((error) => setMessage(error.message, "error"));
});

clearCompletedButton.addEventListener("click", clearCompletedTasks);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && editingTaskId !== null) {
    resetEditor();
    setMessage("Edit cancelled.");
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
});

async function checkHealth() {
  try {
    const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
    const data = await response.json();
    healthText.textContent = data.message === "ok" ? "Backend online" : "Backend responding";
  } catch {
    healthText.textContent = "Backend unavailable";
  }
}

updateComposerState();
updateFilterControls();
checkHealth();
loadDashboard().catch((error) => setMessage(error.message, "error"));