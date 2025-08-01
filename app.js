// App state
const state = {
  timer: null,
  timeLeft: 25 * 60, // 25 minutes in seconds
  totalTime: 25 * 60, // Total time for current session
  isRunning: false,
  isPaused: false,
  currentSession: "work", // work, shortBreak, longBreak
  sessionCount: 0,
  currentTask: "",
  taskCompleted: false,
  distractionStart: null,
  distractionTime: 0,
  sessions: [],
  settings: {
    workDuration: 25 * 60,
    shortBreak: 5 * 60,
    longBreak: 15 * 60,
    autoStart: true,
    soundEnabled: true,
  },
  alarmAudio: null,
  alarmPlaying: false,
};

// DOM Elements
const elements = {
  timerDisplay: document.getElementById("timerDisplay"),
  timerProgress: document.getElementById("timerProgress"),
  timerCircle: document.getElementById("timerCircle"),
  timerLabel: document.getElementById("timerLabel"),
  startBtn: document.getElementById("startBtn"),
  pauseBtn: document.getElementById("pauseBtn"),
  resetBtn: document.getElementById("resetBtn"),
  customTimerSelect: document.getElementById("customTimerSelect"),
  taskInput: document.getElementById("taskInput"),
  setTaskBtn: document.getElementById("setTaskBtn"),
  currentTask: document.getElementById("currentTask"),
  taskStatus: document.getElementById("taskStatus"),
  sessionType: document.querySelector(".session-type"),
  focusScore: document.getElementById("focusScore"),
  sessionsCompleted: document.getElementById("sessionsCompleted"),
  focusStreak: document.getElementById("focusStreak"),
  productiveTime: document.getElementById("productiveTime"),
  taskHistory: document.getElementById("taskHistory"),
  notification: document.getElementById("notification"),
  notificationText: document.getElementById("notificationText"),
  notificationClose: document.getElementById("notificationClose"),
  particles: document.getElementById("particles"),
  alarmModal: document.getElementById("alarmModal"),
  alarmTitle: document.getElementById("alarmTitle"),
  alarmMessage: document.getElementById("alarmMessage"),
  dismissAlarmBtn: document.getElementById("dismissAlarmBtn"),
};

// Initialize the app
function init() {
  loadFromStorage();
  updateDisplay();
  renderStats();
  renderTaskHistory();
  setupEventListeners();
  setupChart();
  setupAudio();
}

// Load data from localStorage
function loadFromStorage() {
  const saved = localStorage.getItem("focusGuardData");
  if (saved) {
    const data = JSON.parse(saved);
    state.sessions = data.sessions || [];
    state.settings = data.settings || state.settings;
  }
}

// Save data to localStorage
function saveToStorage() {
  const data = {
    sessions: state.sessions,
    settings: state.settings,
  };
  localStorage.setItem("focusGuardData", JSON.stringify(data));
}

// Setup audio
function setupAudio() {
  try {
    state.alarmAudio = new Audio();
    state.alarmAudio.src = "audio/alarm.mp3";
  } catch (e) {
    console.log("Audio not supported in this environment");
  }
}

// Delete a session from history
function deleteSession(date) {
  state.sessions = state.sessions.filter((session) => session.date !== date);
  saveToStorage();
  renderTaskHistory();
  renderStats();
}

// Setup event listeners
function setupEventListeners() {
  elements.startBtn.addEventListener("click", startTimer);
  elements.pauseBtn.addEventListener("click", pauseTimer);

  // Add event delegation for delete buttons
  elements.taskHistory.addEventListener("click", (e) => {
    if (e.target.closest(".delete-task-btn")) {
      const date = e.target.closest(".delete-task-btn").dataset.date;
      deleteSession(date);
    }
  });
  elements.resetBtn.addEventListener("click", resetTimer);
  elements.setTaskBtn.addEventListener("click", setTask);
  elements.taskInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") setTask();
  });

  elements.customTimerSelect.addEventListener("change", () => {
    const selectedDuration = parseInt(elements.customTimerSelect.value);
    state.timeLeft = selectedDuration;
    state.totalTime = selectedDuration;
    updateDisplay();
  });

  elements.notificationClose.addEventListener("click", () => {
    elements.notification.classList.remove("show");
  });

  elements.dismissAlarmBtn.addEventListener("click", dismissAlarm);

  // Visibility API for distraction detection
  document.addEventListener("visibilitychange", handleVisibilityChange);
}

// Handle page visibility changes
function handleVisibilityChange() {
  if (document.hidden) {
    // User switched away from the tab
    if (state.isRunning && state.currentSession === "work") {
      state.distractionStart = Date.now();
    }
  } else {
    // User returned to the tab
    if (state.distractionStart) {
      const awayTime = Math.floor((Date.now() - state.distractionStart) / 1000);
      state.distractionTime += awayTime;

      // Show notification
      showNotification(
        `Welcome back! You were away for ${Math.floor(awayTime / 60)}:${String(
          awayTime % 60
        ).padStart(2, "0")} minutes.`
      );

      state.distractionStart = null;
    }
  }
}

// Timer functions
function startTimer() {
  if (!state.isRunning) {
    state.isRunning = true;
    state.isPaused = false;
    elements.startBtn.innerHTML = '<i class="fas fa-play"></i> Resume';

    state.timer = setInterval(() => {
      if (state.timeLeft > 0) {
        state.timeLeft--;
        updateDisplay();
      } else {
        completeSession();
      }
    }, 1000);
  }
}

function pauseTimer() {
  if (state.isRunning && !state.isPaused) {
    clearInterval(state.timer);
    state.isPaused = true;
    elements.startBtn.innerHTML = '<i class="fas fa-play"></i> Resume';
  }
}

function resetTimer() {
  clearInterval(state.timer);
  state.isRunning = false;
  state.isPaused = false;
  state.distractionStart = null;

  // Reset to appropriate time based on session type
  if (state.currentSession === "work") {
    state.timeLeft = state.settings.workDuration;
  } else if (state.currentSession === "shortBreak") {
    state.timeLeft = state.settings.shortBreak;
  } else {
    state.timeLeft = state.settings.longBreak;
  }

  state.totalTime = state.timeLeft;
  state.distractionTime = 0;
  updateDisplay();
  elements.startBtn.innerHTML = '<i class="fas fa-play"></i> Start';

  // Stop alarm if playing
  if (state.alarmPlaying) {
    stopAlarm();
  }
}

function completeSession() {
  clearInterval(state.timer);
  state.isRunning = false;
  state.isPaused = false;

  // Calculate focus score
  const focusScore = calculateFocusScore();

  // Create session record
  const session = {
    date: new Date().toISOString().split("T")[0],
    task: state.currentTask,
    duration: state.totalTime,
    distractionTime: state.distractionTime,
    focusScore: focusScore,
    completed: state.taskCompleted,
    sessionType: state.currentSession,
  };

  state.sessions.push(session);
  saveToStorage();

  // Show celebration particles
  showParticles();

  // Update stats
  renderStats();
  renderTaskHistory();

  // Show alarm modal
  showAlarm();

  // Play alarm sound
  playAlarm();
}

function showAlarm() {
  if (state.currentSession === "work") {
    elements.alarmTitle.textContent = "Work Session Complete!";
    elements.alarmMessage.textContent = "Great job! Time to take a break.";
  } else {
    elements.alarmTitle.textContent = "Break Time Over!";
    elements.alarmMessage.textContent = "Ready to get back to work?";
  }

  elements.alarmModal.classList.add("show");
}

function playAlarm() {
  if (state.alarmAudio) {
    state.alarmAudio.loop = true;
    state.alarmAudio.play().catch((e) => console.log("Audio play failed:", e));
    state.alarmPlaying = true;
  }
}

function stopAlarm() {
  if (state.alarmAudio && state.alarmPlaying) {
    state.alarmAudio.pause();
    state.alarmAudio.currentTime = 0;
    state.alarmPlaying = false;
  }
}

function dismissAlarm() {
  elements.alarmModal.classList.remove("show");
  stopAlarm();

  // Move to next session
  moveToNextSession();
}

function moveToNextSession() {
  if (state.currentSession === "work") {
    state.sessionCount++;
    if (state.sessionCount % 4 === 0) {
      // Long break after 4 work sessions
      state.currentSession = "longBreak";
      state.timeLeft = state.settings.longBreak;
      state.totalTime = state.settings.longBreak;
    } else {
      // Short break
      state.currentSession = "shortBreak";
      state.timeLeft = state.settings.shortBreak;
      state.totalTime = state.settings.shortBreak;
    }
  } else {
    // Return to work session
    state.currentSession = "work";
    state.timeLeft = state.settings.workDuration;
    state.totalTime = state.settings.workDuration;
  }

  // Reset session-specific values
  state.distractionTime = 0;
  state.distractionStart = null;
  state.taskCompleted = false;

  // Update UI
  updateDisplay();
  updateSessionType();

  // Start the next session if auto-start is enabled
  if (state.settings.autoStart) {
    startTimer();
  } else {
    elements.startBtn.innerHTML = '<i class="fas fa-play"></i> Start Next';
  }
}

function setTask() {
  const task = elements.taskInput.value.trim();
  if (task) {
    state.currentTask = task;
    elements.currentTask.textContent = task;
    elements.taskStatus.innerHTML = '<i class="fas fa-circle"></i> In progress';
    elements.taskStatus.className = "task-status";
    elements.taskInput.value = "";

    // If timer isn't running, allow setting task without starting
    if (!state.isRunning) {
      elements.startBtn.innerHTML =
        '<i class="fas fa-play"></i> Start Focus Session';
    }
  }
}

// Calculate focus score
function calculateFocusScore() {
  if (state.totalTime <= 0) return 100;
  const focusedTime = state.totalTime - state.distractionTime;
  return Math.max(0, Math.round((focusedTime / state.totalTime) * 100));
}

// Update display elements
function updateDisplay() {
  // Update timer display
  const minutes = Math.floor(state.timeLeft / 60);
  const seconds = state.timeLeft % 60;
  elements.timerDisplay.textContent = `${minutes}:${
    seconds < 10 ? "0" : ""
  }${seconds}`;

  // Update progress circle
  const progress = 1 - state.timeLeft / state.totalTime;
  const progressPercent = progress * 100;

  if (state.currentSession === "work") {
    elements.timerProgress.style.clipPath = `polygon(50% 50%, 50% 0%, ${progressPercent}% 0%, ${progressPercent}% 100%, 0% 100%, 0% 0%)`;
  } else {
    elements.timerProgress.style.clipPath = `polygon(50% 50%, 50% 0%, ${progressPercent}% 0%, ${progressPercent}% 100%, 0% 100%, 0% 0%)`;
  }

  // Update active state for visual feedback
  if (state.isRunning) {
    elements.timerCircle.classList.add(
      "active-" + (state.currentSession === "work" ? "work" : "break")
    );
  } else {
    elements.timerCircle.classList.remove("active-work", "active-break");
  }
}

function updateSessionType() {
  if (state.currentSession === "work") {
    elements.sessionType.textContent = "Work Session";
    elements.sessionType.className = "session-type work-session";
    elements.timerLabel.textContent = "Work Session";
    elements.timerProgress.className = "timer-progress work-progress";
  } else {
    elements.sessionType.textContent =
      state.currentSession === "shortBreak" ? "Short Break" : "Long Break";
    elements.sessionType.className = "session-type break-session";
    elements.timerLabel.textContent =
      state.currentSession === "shortBreak" ? "Short Break" : "Long Break";
    elements.timerProgress.className = "timer-progress break-progress";
  }
}

// Stats rendering
function renderStats() {
  // Calculate today's stats
  const today = new Date().toISOString().split("T")[0];
  const todaySessions = state.sessions.filter((s) => s.date === today);

  // Focus score (average of today's sessions)
  const avgFocusScore =
    todaySessions.length > 0
      ? Math.round(
          todaySessions.reduce((sum, s) => sum + s.focusScore, 0) /
            todaySessions.length
        )
      : 0;

  // Sessions completed
  const sessionsCompleted = todaySessions.length;

  // Focus streak (simplified - consecutive days with sessions)
  const streak = calculateFocusStreak();

  // Productive time
  const productiveSeconds = todaySessions.reduce(
    (sum, s) => sum + (s.duration - s.distractionTime),
    0
  );
  const hours = Math.floor(productiveSeconds / 3600);
  const minutes = Math.floor((productiveSeconds % 3600) / 60);
  const productiveTime =
    hours > 0
      ? `${hours}:${minutes < 10 ? "0" : ""}${minutes}`
      : `${minutes} min`;

  // Update UI
  elements.focusScore.textContent = `${avgFocusScore}%`;
  elements.sessionsCompleted.textContent = sessionsCompleted;
  elements.focusStreak.textContent = streak;
  elements.productiveTime.textContent = productiveTime;

  // Update chart
  updateChart();
}

function calculateFocusStreak() {
  if (state.sessions.length === 0) return 0;

  // Get unique dates
  const dates = [...new Set(state.sessions.map((s) => s.date))].sort();

  // Count consecutive days
  let streak = 1;
  for (let i = dates.length - 1; i > 0; i--) {
    const currentDate = new Date(dates[i]);
    const prevDate = new Date(dates[i - 1]);
    prevDate.setDate(prevDate.getDate() + 1);

    if (currentDate.getTime() === prevDate.getTime()) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

// Task history rendering
function renderTaskHistory() {
  elements.taskHistory.innerHTML = "";

  // Show last 5 sessions
  const recentSessions = state.sessions.slice(-5).reverse();

  if (recentSessions.length === 0) {
    elements.taskHistory.innerHTML =
      '<div class="history-item">No sessions yet</div>';
    return;
  }

  recentSessions.forEach((session) => {
    const item = document.createElement("div");
    item.className = "history-item";

    const date = new Date(session.date);
    const formattedDate = date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });

    const sessionType =
      session.sessionType === "work"
        ? "Work"
        : session.sessionType === "shortBreak"
        ? "Short Break"
        : "Long Break";

    item.innerHTML = `
                    <div>
                        <div>${session.task || "No task"}</div>
                        <div style="font-size: 0.9rem; opacity: 0.7;">${formattedDate} • ${sessionType}</div>
                    </div>
                    <div style="text-align: right; display: flex; align-items: center; gap: 1rem;">
                        <div>
                            <div>${session.focusScore}% focus</div>
                            <div style="font-size: 0.9rem; opacity: 0.7;">${formatDuration(
                              session.duration
                            )}</div>
                        </div>
                        <button class="delete-task-btn" data-date="${
                          session.date
                        }">
                            <i class="fas fa-trash-alt"></i>
                        </button>
                    </div>
                `;

    elements.taskHistory.appendChild(item);
  });
}

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  return `${mins} min`;
}

// Chart setup and update
let focusChart;

function setupChart() {
  const ctx = document.getElementById("focusChart").getContext("2d");

  focusChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: [],
      datasets: [
        {
          label: "Focus Score",
          data: [],
          borderColor: "#4ecdc4",
          backgroundColor: "rgba(78, 205, 196, 0.1)",
          borderWidth: 3,
          pointRadius: 4,
          pointBackgroundColor: "#4ecdc4",
          fill: true,
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          grid: {
            color: "rgba(255, 255, 255, 0.1)",
          },
          ticks: {
            color: "rgba(255, 255, 255, 0.7)",
          },
        },
        x: {
          grid: {
            color: "rgba(255, 255, 255, 0.05)",
          },
          ticks: {
            color: "rgba(255, 255, 255, 0.7)",
          },
        },
      },
    },
  });

  updateChart();
}

function updateChart() {
  if (!focusChart) return;

  // Group sessions by hour and calculate average focus score
  const hourlyData = {};

  // Process all sessions
  state.sessions.forEach((session) => {
    const date = new Date(session.date);
    const hour = date.getHours();

    if (!hourlyData[hour]) {
      hourlyData[hour] = { totalScore: 0, count: 0 };
    }

    hourlyData[hour].totalScore += session.focusScore;
    hourlyData[hour].count++;
  });

  // Prepare chart data
  const labels = [];
  const data = [];

  // Fill in all hours (8AM to 8PM)
  for (let i = 8; i <= 20; i++) {
    labels.push(`${i}:00`);
    if (hourlyData[i]) {
      const avg = Math.round(hourlyData[i].totalScore / hourlyData[i].count);
      data.push(avg);
    } else {
      data.push(0);
    }
  }

  // Update chart
  focusChart.data.labels = labels;
  focusChart.data.datasets[0].data = data;
  focusChart.update();
}

// Notification system
function showNotification(message) {
  elements.notificationText.textContent = message;
  elements.notification.classList.add("show");
}

// Particle effect
function showParticles() {
  // Clear existing particles
  elements.particles.innerHTML = "";

  // Create new particles
  for (let i = 0; i < 50; i++) {
    const particle = document.createElement("div");
    particle.className = "particle";

    // Random position
    const posX = Math.random() * window.innerWidth;
    const posY = Math.random() * window.innerHeight;

    // Random movement
    const tx = (Math.random() - 0.5) * 200;
    const ty = (Math.random() - 0.5) * 200;

    // Random color
    const colors = ["#ff6b6b", "#4ecdc4", "#95e1d3", "#ffd166"];
    const color = colors[Math.floor(Math.random() * colors.length)];

    particle.style.left = `${posX}px`;
    particle.style.top = `${posY}px`;
    particle.style.background = color;
    particle.style.setProperty("--tx", `${tx}px`);
    particle.style.setProperty("--ty", `${ty}px`);

    elements.particles.appendChild(particle);

    // Remove particle after animation
    setTimeout(() => {
      particle.remove();
    }, 1500);
  }
}

// Initialize the app when the page loads
window.addEventListener("DOMContentLoaded", init);
