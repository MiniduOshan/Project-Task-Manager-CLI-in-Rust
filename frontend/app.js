const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const taskList = document.getElementById("taskList");
const emptyState = document.getElementById("emptyState");
const message = document.getElementById("message");
const totalCount = document.getElementById("totalCount");
const openCount = document.getElementById("openCount");
const doneCount = document.getElementById("doneCount");
const healthText = document.getElementById("healthText");

let tasks = [];

function setMessage(text, kind = "info") {
  message.textContent = text;
  message.style.color = kind === "error" ? "var(--danger)" : "var(--muted)";
}

function renderStats() {
  const done = tasks.filter((task) => task.completed).length;
  totalCount.textContent = tasks.length;
  openCount.textContent = tasks.length - done;
  doneCount.textContent = done;
}

function renderTasks() {
  taskList.innerHTML = "";
  emptyState.style.display = tasks.length ? "none" : "block";

  tasks.forEach((task) => {
    const item = document.createElement("article");
    item.className = "task-item";

    const toggle = document.createElement("button");
    toggle.className = `task-toggle ${task.completed ? "completed" : ""}`;
    toggle.title = task.completed ? "Mark as open" : "Mark as done";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.addEventListener("click", () => toggleTask(task.id));

    const title = document.createElement("div");
    title.className = `task-title ${task.completed ? "completed" : ""}`;
    title.textContent = task.title;

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteTask(task.id));

    actions.appendChild(remove);
    item.append(toggle, title, actions);
    taskList.appendChild(item);
  });

  renderStats();
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : null;

  if (!response.ok) {
    throw new Error(data?.message || "Request failed");
  }

  return data;
}

async function loadTasks() {
  try {
    tasks = await requestJson("/api/tasks");
    renderTasks();
    setMessage("Tasks loaded.");
  } catch (error) {
    setMessage(error.message, "error");
  }
}

async function toggleTask(id) {
  try {
    tasks = tasks.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task));
    renderTasks();
    await requestJson(`/api/tasks/${id}/toggle`, { method: "PATCH" });
    setMessage("Task updated.");
  } catch (error) {
    setMessage(error.message, "error");
    await loadTasks();
  }
}

async function deleteTask(id) {
  try {
    await requestJson(`/api/tasks/${id}`, { method: "DELETE" });
    tasks = tasks.filter((task) => task.id !== id);
    renderTasks();
    setMessage("Task deleted.");
  } catch (error) {
    setMessage(error.message, "error");
  }
}

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = taskInput.value.trim();
  if (!title) {
    setMessage("Enter a task title first.", "error");
    taskInput.focus();
    return;
  }

  try {
    const created = await requestJson("/api/tasks", {
      method: "POST",
      body: JSON.stringify({ title }),
    });

    tasks = [created, ...tasks];
    taskInput.value = "";
    renderTasks();
    setMessage("Task added.");
    taskInput.focus();
  } catch (error) {
    setMessage(error.message, "error");
  }
});

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    healthText.textContent = data.message === "ok" ? "Backend online" : "Backend responding";
  } catch {
    healthText.textContent = "Backend unavailable";
  }
}

checkHealth();
loadTasks();