const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const taskDescription = document.getElementById("taskDescription");
const taskPriority = document.getElementById("taskPriority");
const submitButton = document.getElementById("submitButton");
const cancelEditButton = document.getElementById("cancelEditButton");
const formTitle = document.getElementById("formTitle");
const taskList = document.getElementById("taskList");
const emptyState = document.getElementById("emptyState");
const toastContainer = document.getElementById("toastContainer");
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

/**
 * Modern Toast Notifications
 */
function showToast(text, kind = "success") {
  const toast = document.createElement("div");
  toast.className = `toast ${kind}`;
  
  const iconName = kind === "error" ? "alert-circle" : (kind === "success" ? "check-circle" : "info");
  toast.innerHTML = `
    <i data-lucide="${iconName}"></i>
    <span>${text}</span>
  `;
  
  toastContainer.appendChild(toast);
  lucide.createIcons({ props: { size: 18 } });
  
  setTimeout(() => {
    toast.style.transform = "translateX(120%)";
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatTimestamp(timestamp) {
  if (!timestamp) return "just now";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function buildQueryString() {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.priority !== "all") params.set("priority", filters.priority);
  const query = params.toString();
  return query ? `?${query}` : "";
}

function updateComposerState() {
  const editing = editingTaskId !== null;
  formTitle.textContent = editing ? "Edit task" : "Add task";
  submitButton.innerHTML = editing 
    ? `<i data-lucide="save"></i> Save changes` 
    : `<i data-lucide="plus"></i> Create task`;
  cancelEditButton.hidden = !editing;
  lucide.createIcons();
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
  // Animate numbers if possible, but keep it simple
  totalCount.textContent = stats.total;
  openCount.textContent = stats.open;
  doneCount.textContent = stats.completed;
  highCount.textContent = stats.high_priority;
  
  clearCompletedButton.innerHTML = `<i data-lucide="trash-2"></i> Clear completed ${stats.completed ? `(${stats.completed})` : ""}`;
  clearCompletedButton.disabled = stats.completed === 0;
  lucide.createIcons();
}

function updateEmptyState() {
  const hasFilters = filters.search || filters.status !== "all" || filters.priority !== "all";
  emptyState.style.display = tasks.length ? "none" : "block";
  emptyState.textContent = hasFilters
    ? "No tasks match the current filters."
    : "Your workspace is clear. Add a task to get started.";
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
    meta.innerHTML = `<i data-lucide="calendar" size="12"></i> ${formatTimestamp(task.created_at)}`;

    body.append(topRow, meta);

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "ghost-button small-button";
    toggleButton.innerHTML = task.completed 
      ? `<i data-lucide="rotate-ccw"></i> Open` 
      : `<i data-lucide="check"></i> Done`;
    toggleButton.addEventListener("click", () => toggleTask(task.id));

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "ghost-button small-button";
    editButton.innerHTML = `<i data-lucide="edit-3"></i> Edit`;
    editButton.addEventListener("click", () => startEditing(task));

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "danger-button small-button";
    removeButton.innerHTML = `<i data-lucide="trash"></i>`;
    removeButton.title = "Delete Task";
    removeButton.addEventListener("click", () => deleteTask(task.id));

    actions.append(toggleButton, editButton, removeButton);
    item.append(body, actions);
    taskList.appendChild(item);
  });
  
  lucide.createIcons({ props: { size: 16 } });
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
  try {
    const [loadedTasks, loadedStats] = await Promise.all([
      requestJson(`/api/tasks${buildQueryString()}`),
      requestJson("/api/stats"),
    ]);

    tasks = loadedTasks;
    stats = loadedStats;
    renderTasks();
    updateStats();
    updateFilterControls();
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function toggleTask(id) {
  try {
    await requestJson(`/api/tasks/${id}/toggle`, { method: "PATCH" });
    await loadDashboard();
    showToast("Status updated.");
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function deleteTask(id) {
  try {
    await requestJson(`/api/tasks/${id}`, { method: "DELETE" });
    if (editingTaskId === id) {
      resetEditor();
    }
    await loadDashboard();
    showToast("Task removed.", "info");
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function clearCompletedTasks() {
  if (!stats.completed) return;

  try {
    const result = await requestJson("/api/tasks/completed", { method: "DELETE" });
    await loadDashboard();
    showToast(result?.message || "Cleared closed tasks.");
  } catch (error) {
    showToast(error.message, "error");
  }
}

function startEditing(task) {
  editingTaskId = task.id;
  taskInput.value = task.title;
  taskDescription.value = task.description || "";
  taskPriority.value = task.priority;
  updateComposerState();
  taskInput.focus();
  showToast("Ready to edit.", "info");
}

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = taskInput.value.trim();
  if (!title) {
    showToast("Task title is required.", "error");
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
    showToast(isEditing ? "Task updated." : "Task created.");
    taskInput.focus();
  } catch (error) {
    showToast(error.message, "error");
  }
});

cancelEditButton.addEventListener("click", () => {
  resetEditor();
  showToast("Edit cancelled.", "info");
});

searchInput.addEventListener("input", () => {
  filters.search = searchInput.value.trim();
  updateFilterControls();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    loadDashboard();
  }, 300);
});

statusFilter.addEventListener("change", () => {
  filters.status = statusFilter.value;
  updateFilterControls();
  loadDashboard();
});

priorityFilter.addEventListener("change", () => {
  filters.priority = priorityFilter.value;
  updateFilterControls();
  loadDashboard();
});

resetFiltersButton.addEventListener("click", () => {
  resetFilters();
  updateFilterControls();
  loadDashboard().then(() => showToast("Filters reset.", "info"));
});

clearCompletedButton.addEventListener("click", clearCompletedTasks);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && editingTaskId !== null) {
    resetEditor();
    showToast("Edit cancelled.", "info");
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
    healthText.textContent = data.message === "ok" ? "System Stable" : "System High Latency";
  } catch {
    healthText.textContent = "System Offline";
  }
}

// Initialize
updateComposerState();
updateFilterControls();
checkHealth();
loadDashboard();
lucide.createIcons();