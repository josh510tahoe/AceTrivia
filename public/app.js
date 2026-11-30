import {
  buildPromptCatalog,
  generateSlate,
  scorePromptAnswer,
  getRarestAnswers
} from "/prompts.js";

const SHOT_CLOCK_SECONDS = 25;
const SERVES_PER_MATCH = 7;
const PROFILE_STORAGE_KEY = "acetrivia_profile_v2";
const MATCH_STORAGE_PREFIX = "acetrivia_match_v2:";

// Utilities
function normalize(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTodayKey() {
  return formatDateKey(new Date());
}

function formatDisplayDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function getRecentDateKeys(days = 14) {
  const keys = [];
  const base = new Date();
  for (let i = 0; i < days; i++) {
    const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    keys.push(formatDateKey(dt));
  }
  return keys;
}

// DOM refs
const modeSubtitleEl = document.getElementById("mode-subtitle");
const dailyBtn = document.getElementById("daily-btn");
const archiveBtn = document.getElementById("archive-btn");
const practiceBtn = document.getElementById("practice-btn");
const rulesBtn = document.getElementById("rules-btn");

const clockEl = document.getElementById("shot-clock");
const clockStateEl = document.getElementById("clock-state");
const clockBarEl = document.getElementById("clock-bar");
const clockTrackEl = document.querySelector(".clock-track");
const statScoreEl = document.getElementById("stat-score");
const statStreakEl = document.getElementById("stat-streak");
const statBestEl = document.getElementById("stat-best");

const serveStripEl = document.getElementById("serve-strip");
const startCardEl = document.getElementById("start-card");
const startKickerEl = document.getElementById("start-kicker");
const startHeadingEl = document.getElementById("start-heading");
const startGameBtn = document.getElementById("start-game-btn");
const playCardEl = document.getElementById("play-card");
const serveCounterEl = document.getElementById("serve-counter");
const promptCategoryEl = document.getElementById("prompt-category");
const promptPoolCountEl = document.getElementById("prompt-pool-count");
const promptHeadingEl = document.getElementById("prompt-heading");
const promptHintEl = document.getElementById("prompt-hint");

const formEl = document.getElementById("guess-form");
const inputEl = document.getElementById("player-input");
const suggestionsEl = document.getElementById("suggestions-list");
const submitBtn = document.getElementById("submit-btn");
const passBtn = document.getElementById("pass-btn");
const inputHintEl = document.getElementById("input-hint");

const resultPanelEl = document.getElementById("result-panel");
const resultTierEl = document.getElementById("result-tier");
const resultNameEl = document.getElementById("result-name");
const resultPointsEl = document.getElementById("result-points");
const resultDetailEl = document.getElementById("result-detail");
const rarerPicksEl = document.getElementById("rarer-picks");
const rarerLabelEl = document.getElementById("rarer-label");
const rarerPicksListEl = document.getElementById("rarer-picks-list");
const nextServeBtn = document.getElementById("next-serve-btn");

const summaryCardEl = document.getElementById("summary-card");
const summaryKickerEl = document.getElementById("summary-kicker");
const summaryTotalEl = document.getElementById("summary-total");
const summaryAccuracyEl = document.getElementById("summary-accuracy");
const summaryAcesEl = document.getElementById("summary-aces");
const summaryAvgEl = document.getElementById("summary-avg");
const shareBtn = document.getElementById("share-btn");
const playPracticeBtn = document.getElementById("play-practice-btn");
const openArchiveBtn = document.getElementById("open-archive-btn");
const breakdownListEl = document.getElementById("breakdown-list");
const datasetFooterEl = document.getElementById("dataset-footer");

const archiveModalEl = document.getElementById("archive-modal");
const archiveListEl = document.getElementById("archive-list");
const rulesModalEl = document.getElementById("rules-modal");

// App state
let players = [];
let playerById = new Map();
let playerByNorm = new Map();
let lastNameIndex = new Map(); // unambiguous last names
let catalog = [];

let currentMode = "daily"; // "daily" | "archive" | "practice"
let currentSeedKey = "";
let currentDateKey = getTodayKey();
let slate = [];
let results = []; // array of length <= 7: { promptId, playerId, playerName, points, tier, tierKey, elapsed, reason }
let usedPlayerIds = new Set();
let activeServeIndex = 0;
let serveResolved = false;

// Shot clock state
let remainingMs = SHOT_CLOCK_SECONDS * 1000;
let timerId = null;
let lastTick = 0;

// Autocomplete state
let currentSuggestions = [];
let highlightedIndex = -1;

// Persistence
function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { bestDaily: 0, streak: 0, lastDailyCompleted: null, completedDates: {} };
    const parsed = JSON.parse(raw);
    return {
      bestDaily: Number(parsed.bestDaily) || 0,
      streak: Number(parsed.streak) || 0,
      lastDailyCompleted: parsed.lastDailyCompleted || null,
      completedDates: parsed.completedDates && typeof parsed.completedDates === "object" ? parsed.completedDates : {}
    };
  } catch {
    return { bestDaily: 0, streak: 0, lastDailyCompleted: null, completedDates: {} };
  }
}

let profile = loadProfile();

function saveProfile() {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore private browsing storage errors.
  }
}

function loadMatchState(seedKey) {
  try {
    const raw = localStorage.getItem(MATCH_STORAGE_PREFIX + seedKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveMatchState() {
  if (currentMode === "practice") return;
  try {
    localStorage.setItem(
      MATCH_STORAGE_PREFIX + currentSeedKey,
      JSON.stringify({
        dateKey: currentDateKey,
        results
      })
    );
  } catch {
    // Ignore storage quota errors.
  }
}

// Player index & search
function indexPlayers(list) {
  players = list;
  playerById = new Map();
  playerByNorm = new Map();
  const lastCounts = new Map();

  for (const p of players) {
    playerById.set(p.id, p);
    playerByNorm.set(p.k, p);
    const tokens = p.k.split(" ");
    const last = tokens[tokens.length - 1];
    if (last && last.length >= 3) {
      lastCounts.set(last, (lastCounts.get(last) || 0) + 1);
    }
  }

  lastNameIndex = new Map();
  for (const p of players) {
    const tokens = p.k.split(" ");
    const last = tokens[tokens.length - 1];
    if (lastCounts.get(last) === 1) {
      lastNameIndex.set(last, p);
    }
  }
}

function searchPlayers(query) {
  const q = normalize(query);
  if (q.length < 2) return [];

  const exactOrStarts = [];
  const tokenStarts = [];
  const contains = [];

  for (const p of players) {
    if (p.k === q || p.k.startsWith(q)) {
      exactOrStarts.push(p);
    } else if (p.k.split(" ").some((tok) => tok.startsWith(q))) {
      tokenStarts.push(p);
    } else if (p.k.includes(q)) {
      contains.push(p);
    }
  }

  const byProminence = (a, b) => a.rar - b.rar || a.n.localeCompare(b.n);
  exactOrStarts.sort(byProminence);
  tokenStarts.sort(byProminence);
  contains.sort(byProminence);

  return [...exactOrStarts, ...tokenStarts, ...contains].slice(0, 7);
}

function resolveTypedPlayer(raw) {
  const q = normalize(raw);
  if (!q) return null;
  if (playerByNorm.has(q)) return playerByNorm.get(q);
  if (lastNameIndex.has(q)) return lastNameIndex.get(q);
  const matches = searchPlayers(raw);
  if (matches.length === 1) return matches[0];
  return null;
}

// Shot clock
function stopClock() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function updateClockUI() {
  const seconds = Math.max(0, remainingMs / 1000);
  const pct = (seconds / SHOT_CLOCK_SECONDS) * 100;

  clockEl.textContent = `${seconds.toFixed(1)}s`;
  clockBarEl.style.width = `${pct}%`;
  clockTrackEl.setAttribute("aria-valuenow", seconds.toFixed(1));

  const isDanger = seconds <= 6;
  const isWarning = !isDanger && seconds <= 12;
  clockEl.classList.toggle("is-danger", isDanger);
  clockEl.classList.toggle("is-warning", isWarning);
  clockBarEl.classList.toggle("is-danger", isDanger);
  clockBarEl.classList.toggle("is-warning", isWarning);
}

function startClock() {
  if (timerId !== null || serveResolved) return;
  lastTick = performance.now();
  clockStateEl.textContent = "Clock running";
  timerId = setInterval(() => {
    const now = performance.now();
    remainingMs = Math.max(0, remainingMs - (now - lastTick));
    lastTick = now;
    updateClockUI();
    if (remainingMs <= 0) {
      stopClock();
      resolveServe(null, "Time Violation");
    }
  }, 60);
}

// UI rendering
function getMatchTotal() {
  return results.reduce((sum, r) => sum + r.points, 0);
}

function renderScoreboard() {
  statScoreEl.textContent = String(getMatchTotal());
  statStreakEl.textContent = String(profile.streak);
  statBestEl.textContent = String(profile.bestDaily);
}

function renderServeStrip() {
  serveStripEl.innerHTML = "";
  for (let i = 0; i < SERVES_PER_MATCH; i++) {
    const pip = document.createElement("div");
    pip.className = "serve-pip";
    const res = results[i];

    if (res) {
      pip.classList.add(res.points === 0 ? "is-miss" : `is-${res.tierKey}`);
    } else if (i === activeServeIndex && results.length < SERVES_PER_MATCH) {
      pip.classList.add("is-current");
    }

    const num = document.createElement("span");
    num.className = "serve-pip-num";
    num.textContent = `S${i + 1}`;

    const val = document.createElement("span");
    val.className = "serve-pip-val";
    val.textContent = res ? (res.points > 0 ? `+${res.points}` : "0") : "—";

    pip.append(num, val);
    serveStripEl.appendChild(pip);
  }
}

function hideSuggestions() {
  currentSuggestions = [];
  highlightedIndex = -1;
  suggestionsEl.hidden = true;
  suggestionsEl.innerHTML = "";
  inputEl.setAttribute("aria-expanded", "false");
}

function renderSuggestions(list) {
  currentSuggestions = list;
  highlightedIndex = -1;

  if (list.length === 0) {
    hideSuggestions();
    return;
  }

  suggestionsEl.innerHTML = "";
  list.forEach((player, idx) => {
    const li = document.createElement("li");
    const isUsed = usedPlayerIds.has(player.id);
    li.className = `suggestion-item${isUsed ? " is-used" : ""}`;
    li.setAttribute("role", "option");
    li.dataset.index = String(idx);

    const nameSpan = document.createElement("span");
    nameSpan.textContent = player.n;

    const metaSpan = document.createElement("span");
    metaSpan.className = "suggestion-meta";
    const cSpan = document.createElement("span");
    cSpan.textContent = player.c;
    metaSpan.appendChild(cSpan);

    if (isUsed) {
      const usedPill = document.createElement("span");
      usedPill.className = "used-pill";
      usedPill.textContent = "Used";
      metaSpan.appendChild(usedPill);
    }

    li.append(nameSpan, metaSpan);

    li.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (isUsed || serveResolved) return;
      selectSuggestion(player);
    });

    suggestionsEl.appendChild(li);
  });

  suggestionsEl.hidden = false;
  inputEl.setAttribute("aria-expanded", "true");
}

function updateHighlightedSuggestion() {
  const items = suggestionsEl.querySelectorAll(".suggestion-item");
  items.forEach((el, idx) => {
    el.classList.toggle("is-highlighted", idx === highlightedIndex);
  });
}

function selectSuggestion(player) {
  inputEl.value = player.n;
  hideSuggestions();
  submitPlayer(player, player.n);
}

function renderStartScreen() {
  stopClock();
  serveResolved = false;
  remainingMs = SHOT_CLOCK_SECONDS * 1000;
  updateClockUI();
  clockStateEl.textContent = "Ready to serve";

  startCardEl.hidden = false;
  playCardEl.hidden = true;
  summaryCardEl.hidden = true;

  if (currentMode === "practice") {
    startKickerEl.textContent = "Practice 7-Serve Match · Unlimited";
    startHeadingEl.textContent = "Step up to the baseline.";
  } else if (currentMode === "archive") {
    startKickerEl.textContent = `Archive Match · ${formatDisplayDate(currentDateKey)}`;
    startHeadingEl.textContent = `${formatDisplayDate(currentDateKey)} Match`;
  } else {
    startKickerEl.textContent = `Daily 7-Serve Match · ${formatDisplayDate(currentDateKey)}`;
    startHeadingEl.textContent = "Step up to the baseline.";
  }

  startGameBtn.disabled = false;
  startGameBtn.textContent =
    results.length > 0
      ? `Resume Ace Trivia (Serve ${results.length + 1} of ${SERVES_PER_MATCH})`
      : "Start Ace Trivia";

  renderServeStrip();
  renderScoreboard();
}

function renderActiveServe() {
  if (results.length >= SERVES_PER_MATCH) {
    renderSummary();
    return;
  }

  startCardEl.hidden = true;
  playCardEl.hidden = false;
  summaryCardEl.hidden = true;

  const prompt = slate[activeServeIndex];
  serveResolved = false;
  stopClock();
  remainingMs = SHOT_CLOCK_SECONDS * 1000;
  updateClockUI();

  serveCounterEl.textContent = `Serve ${activeServeIndex + 1} of ${SERVES_PER_MATCH}`;
  promptCategoryEl.textContent = prompt.categoryLabel;
  promptPoolCountEl.textContent = `${prompt.validCount} valid answers`;
  promptHeadingEl.textContent = prompt.text;
  promptHintEl.textContent = prompt.hint;

  inputEl.disabled = false;
  submitBtn.disabled = false;
  passBtn.disabled = false;
  inputEl.value = "";
  inputHintEl.textContent =
    usedPlayerIds.size > 0
      ? `${usedPlayerIds.size} player${usedPlayerIds.size === 1 ? "" : "s"} already used in this match.`
      : "No duplicate players across the 7 serves.";

  hideSuggestions();
  resultPanelEl.hidden = true;
  renderServeStrip();
  renderScoreboard();
  startClock();
  inputEl.focus();
}

function badgeClassForTier(tierKey) {
  if (tierKey === "ace") return "tier-badge tier-ace";
  if (tierKey === "deep") return "tier-badge tier-deep";
  if (tierKey === "solid") return "tier-badge tier-solid";
  if (tierKey === "miss") return "tier-badge tier-miss";
  return "tier-badge";
}

function submitPlayer(player, rawInput) {
  if (serveResolved) return;
  const prompt = slate[activeServeIndex];

  if (!player) {
    resolveServe(null, "Not Found", rawInput);
    return;
  }

  if (usedPlayerIds.has(player.id)) {
    inputHintEl.textContent = `${player.n} was already used earlier in this match—pick someone else!`;
    inputEl.select();
    return;
  }

  if (prompt.validIds.has(player.id)) {
    resolveServe(player, null, rawInput);
  } else {
    resolveServe(player, "Fault", rawInput);
  }
}

function resolveServe(player, missReason, rawInput = "") {
  serveResolved = true;
  stopClock();
  hideSuggestions();

  inputEl.disabled = true;
  submitBtn.disabled = true;
  passBtn.disabled = true;

  const prompt = slate[activeServeIndex];
  const elapsed = Number((SHOT_CLOCK_SECONDS - remainingMs / 1000).toFixed(1));
  resultPanelEl.hidden = false;
  resultPanelEl.classList.remove("is-ace", "is-miss");

  let entry;

  if (player && !missReason) {
    const scored = scorePromptAnswer(prompt, player);
    usedPlayerIds.add(player.id);
    clockStateEl.textContent = `Returned in ${elapsed.toFixed(1)}s`;

    resultTierEl.className = badgeClassForTier(scored.tierKey);
    resultTierEl.textContent = scored.tier;
    resultNameEl.textContent = player.n;
    resultPointsEl.textContent = String(scored.points);
    resultDetailEl.textContent = player.b;

    if (scored.tierKey === "ace") {
      resultPanelEl.classList.add("is-ace");
    }

    entry = {
      promptId: prompt.id,
      playerId: player.id,
      playerName: player.n,
      points: scored.points,
      tier: scored.tier,
      tierKey: scored.tierKey,
      elapsed,
      reason: null
    };

    const rarest = getRarestAnswers(prompt, player.id, 3);
    rarerLabelEl.textContent = scored.points >= 95 ? "Other rarest Aces for this serve" : "Rarer high-scoring Aces for this serve";
    renderRarerChips(rarest);
  } else {
    const reason = missReason || "Fault";
    clockStateEl.textContent = reason;
    resultPanelEl.classList.add("is-miss");
    resultTierEl.className = badgeClassForTier("miss");
    resultTierEl.textContent = reason;

    if (reason === "Time Violation") {
      resultNameEl.textContent = "Shot clock expired";
      resultDetailEl.textContent = "You ran out of time on the 25-second shot clock.";
    } else if (reason === "Passed") {
      resultNameEl.textContent = "Serve passed";
      resultDetailEl.textContent = "No points on this serve—check the top Aces below.";
    } else if (player && reason === "Fault") {
      resultNameEl.textContent = `${player.n} doesn't qualify`;
      resultDetailEl.textContent = `${player.b}. Didn't meet this serve's criteria.`;
    } else {
      resultNameEl.textContent = `"${rawInput}" not in ATP database`;
      resultDetailEl.textContent = "Tip: use the autocomplete dropdown to pick from all 592 ATP players (1973–2026).";
    }

    resultPointsEl.textContent = "0";
    entry = {
      promptId: prompt.id,
      playerId: player ? player.id : null,
      playerName: player ? player.n : rawInput || reason,
      points: 0,
      tier: reason,
      tierKey: "miss",
      elapsed,
      reason
    };

    rarerLabelEl.textContent = "Top 100-pt Aces for this serve";
    renderRarerChips(getRarestAnswers(prompt, null, 3));
  }

  results[activeServeIndex] = entry;
  saveMatchState();

  const isLast = activeServeIndex >= SERVES_PER_MATCH - 1;
  nextServeBtn.textContent = isLast ? "View Match Scorecard →" : `Next Serve (${activeServeIndex + 2}/${SERVES_PER_MATCH}) →`;

  if (isLast) {
    recordMatchCompletion();
  }

  renderServeStrip();
  renderScoreboard();
  requestAnimationFrame(() => nextServeBtn.focus());
}

function renderRarerChips(list) {
  if (!list.length) {
    rarerPicksEl.hidden = true;
    return;
  }
  rarerPicksEl.hidden = false;
  rarerPicksListEl.innerHTML = "";
  for (const item of list) {
    const chip = document.createElement("span");
    chip.className = "rarer-chip";
    chip.textContent = `${item.player.n} (${item.points})`;
    rarerPicksListEl.appendChild(chip);
  }
}

function recordMatchCompletion() {
  if (currentMode === "practice") return;

  const total = getMatchTotal();
  const alreadyRecorded = Boolean(profile.completedDates[currentDateKey]);
  profile.completedDates[currentDateKey] = {
    score: total,
    correct: results.filter((r) => r.points > 0).length
  };

  if (total > profile.bestDaily) {
    profile.bestDaily = total;
  }

  const today = getTodayKey();
  if (currentDateKey === today && !alreadyRecorded) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatDateKey(yesterday);
    if (profile.lastDailyCompleted === yesterdayKey) {
      profile.streak += 1;
    } else if (profile.lastDailyCompleted !== today) {
      profile.streak = 1;
    }
    profile.lastDailyCompleted = today;
  }

  saveProfile();
}

function renderSummary() {
  stopClock();
  startCardEl.hidden = true;
  playCardEl.hidden = true;
  summaryCardEl.hidden = false;

  const total = getMatchTotal();
  const hits = results.filter((r) => r.points > 0);
  const aces = results.filter((r) => r.points >= 90).length;
  const avgHit = hits.length > 0 ? Math.round(total / hits.length) : 0;

  summaryKickerEl.textContent =
    currentMode === "practice"
      ? "Practice Match Complete"
      : `Daily Match · ${formatDisplayDate(currentDateKey)}`;
  summaryTotalEl.textContent = String(total);
  summaryAccuracyEl.textContent = `${hits.length} / ${SERVES_PER_MATCH}`;
  summaryAcesEl.textContent = String(aces);
  summaryAvgEl.textContent = String(avgHit);

  clockEl.textContent = "Done";
  clockStateEl.textContent = `${hits.length}/${SERVES_PER_MATCH} returned`;
  clockBarEl.style.width = "100%";
  clockEl.classList.remove("is-warning", "is-danger");
  clockBarEl.classList.remove("is-warning", "is-danger");

  breakdownListEl.innerHTML = "";
  slate.forEach((prompt, idx) => {
    const res = results[idx];
    const topAce = getRarestAnswers(prompt, null, 1)[0];

    const li = document.createElement("li");
    li.className = "breakdown-row";

    const left = document.createElement("div");
    const qDiv = document.createElement("div");
    qDiv.className = "breakdown-prompt";
    qDiv.textContent = `${idx + 1}. ${prompt.text}`;

    const pickDiv = document.createElement("div");
    pickDiv.className = "breakdown-pick";
    const pickText = res && res.points > 0 ? `Your pick: ${res.playerName} (${res.tier})` : `Missed (${res ? res.tier : "—"})`;
    const aceText = topAce ? ` · Top Ace: ${topAce.player.n}` : "";
    pickDiv.innerHTML = `${escapeHtml(pickText)}<span class="breakdown-ace">${escapeHtml(aceText)}</span>`;

    left.append(qDiv, pickDiv);

    const scoreDiv = document.createElement("div");
    scoreDiv.className = `breakdown-score${!res || res.points === 0 ? " is-zero" : ""}`;
    scoreDiv.textContent = res ? `+${res.points}` : "0";

    li.append(left, scoreDiv);
    breakdownListEl.appendChild(li);
  });

  renderServeStrip();
  renderScoreboard();
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildShareText() {
  const total = getMatchTotal();
  const hits = results.filter((r) => r.points > 0).length;
  const aces = results.filter((r) => r.points >= 90).length;
  const grid = results
    .map((r) => {
      if (r.points >= 90) return "🟩";
      if (r.points >= 70) return "🟢";
      if (r.points >= 40) return "🟨";
      if (r.points > 0) return "⬜";
      return "🟥";
    })
    .join("");

  const label = currentMode === "practice" ? "Practice" : currentDateKey;
  const aceSuffix = aces > 0 ? ` · 🎾 ${aces} Ace${aces === 1 ? "" : "s"}` : "";
  return `AceTrivia · ${label}\nScore: ${total} / 700 (${hits}/7)${aceSuffix}\n${grid}\nhttps://acetrivia.web.app`;
}

// Match initialization
function updateNavActive() {
  dailyBtn.classList.toggle("is-active", currentMode === "daily");
  archiveBtn.classList.toggle("is-active", currentMode === "archive");
  practiceBtn.classList.toggle("is-active", currentMode === "practice");
}

function startDailyMatch(dateKey) {
  const today = getTodayKey();
  currentMode = dateKey === today ? "daily" : "archive";
  currentDateKey = dateKey;
  currentSeedKey = `daily:${dateKey}`;
  slate = generateSlate(catalog, currentSeedKey);

  const saved = loadMatchState(currentSeedKey);
  results = saved && Array.isArray(saved.results) ? saved.results.slice(0, SERVES_PER_MATCH) : [];
  usedPlayerIds = new Set(results.filter((r) => r && r.points > 0 && r.playerId).map((r) => r.playerId));
  activeServeIndex = results.length;

  modeSubtitleEl.textContent =
    dateKey === today
      ? `Daily 7-Serve Match · ${formatDisplayDate(dateKey)}`
      : `Archive Match · ${formatDisplayDate(dateKey)}`;

  updateNavActive();
  if (results.length >= SERVES_PER_MATCH) {
    renderSummary();
  } else {
    renderStartScreen();
  }
}

function startPracticeMatch() {
  currentMode = "practice";
  currentDateKey = getTodayKey();
  currentSeedKey = `practice:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  slate = generateSlate(catalog, currentSeedKey);
  results = [];
  usedPlayerIds = new Set();
  activeServeIndex = 0;

  modeSubtitleEl.textContent = "Practice 7-Serve Match · Unlimited";
  updateNavActive();
  renderStartScreen();
}

// Modals (pause active serve clock while modal is open)
function openModal(modalEl) {
  if (timerId !== null) {
    stopClock();
    clockStateEl.textContent = "Paused";
  }
  modalEl.hidden = false;
}

function closeModal(modalEl) {
  if (modalEl.hidden) return;
  modalEl.hidden = true;
  const anyOpen = !archiveModalEl.hidden || !rulesModalEl.hidden;
  if (!anyOpen && !playCardEl.hidden && !serveResolved && remainingMs > 0) {
    startClock();
    inputEl.focus();
  }
}

function renderArchiveModal() {
  const keys = getRecentDateKeys(14);
  const today = getTodayKey();
  archiveListEl.innerHTML = "";

  for (const key of keys) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "archive-item";

    const label = document.createElement("span");
    label.textContent = key === today ? `${formatDisplayDate(key)} (Today)` : formatDisplayDate(key);

    const badge = document.createElement("span");
    const completed = profile.completedDates[key];
    if (completed) {
      badge.className = "archive-badge";
      badge.textContent = `${completed.score} / 700 (${completed.correct}/7)`;
    } else {
      badge.className = "archive-badge is-pending";
      badge.textContent = "Play →";
    }

    btn.append(label, badge);
    btn.addEventListener("click", () => {
      archiveModalEl.hidden = true;
      startDailyMatch(key);
    });

    li.appendChild(btn);
    archiveListEl.appendChild(li);
  }
  openModal(archiveModalEl);
}

// Event listeners
startGameBtn.addEventListener("click", () => {
  if (slate.length === 0) return;
  renderActiveServe();
});

inputEl.addEventListener("input", () => {
  if (serveResolved) return;
  renderSuggestions(searchPlayers(inputEl.value));
});

inputEl.addEventListener("keydown", (event) => {
  if (serveResolved) return;
  if (event.key === "ArrowDown") {
    if (currentSuggestions.length > 0) {
      event.preventDefault();
      highlightedIndex = (highlightedIndex + 1) % currentSuggestions.length;
      updateHighlightedSuggestion();
    }
  } else if (event.key === "ArrowUp") {
    if (currentSuggestions.length > 0) {
      event.preventDefault();
      highlightedIndex = (highlightedIndex - 1 + currentSuggestions.length) % currentSuggestions.length;
      updateHighlightedSuggestion();
    }
  } else if (event.key === "Escape") {
    hideSuggestions();
  } else if (event.key === "Enter" && highlightedIndex >= 0 && currentSuggestions[highlightedIndex]) {
    event.preventDefault();
    const chosen = currentSuggestions[highlightedIndex];
    if (!usedPlayerIds.has(chosen.id)) {
      selectSuggestion(chosen);
    }
  }
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".autocomplete-wrap")) {
    hideSuggestions();
  }
});

formEl.addEventListener("submit", (event) => {
  event.preventDefault();
  if (serveResolved) return;

  const raw = inputEl.value.trim();
  if (!raw) {
    inputEl.focus();
    return;
  }

  if (highlightedIndex >= 0 && currentSuggestions[highlightedIndex]) {
    const chosen = currentSuggestions[highlightedIndex];
    if (!usedPlayerIds.has(chosen.id)) {
      selectSuggestion(chosen);
      return;
    }
  }

  const matched = resolveTypedPlayer(raw);
  submitPlayer(matched, raw);
});

passBtn.addEventListener("click", () => {
  if (serveResolved) return;
  resolveServe(null, "Passed");
});

nextServeBtn.addEventListener("click", () => {
  if (!serveResolved) return;
  if (activeServeIndex >= SERVES_PER_MATCH - 1) {
    renderSummary();
  } else {
    activeServeIndex += 1;
    renderActiveServe();
  }
});

shareBtn.addEventListener("click", async () => {
  const text = buildShareText();
  try {
    await navigator.clipboard.writeText(text);
    const orig = shareBtn.textContent;
    shareBtn.textContent = "Copied to Clipboard!";
    setTimeout(() => {
      shareBtn.textContent = orig;
    }, 1800);
  } catch {
    prompt("Copy your AceTrivia scorecard:", text);
  }
});

dailyBtn.addEventListener("click", () => startDailyMatch(getTodayKey()));
archiveBtn.addEventListener("click", renderArchiveModal);
openArchiveBtn.addEventListener("click", renderArchiveModal);
practiceBtn.addEventListener("click", startPracticeMatch);
playPracticeBtn.addEventListener("click", startPracticeMatch);
rulesBtn.addEventListener("click", () => openModal(rulesModalEl));

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.closeModal);
    if (target) closeModal(target);
  });
});

[archiveModalEl, rulesModalEl].forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal(modal);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeModal(archiveModalEl);
    closeModal(rulesModalEl);
  }
});

// Boot
async function boot() {
  try {
    const response = await fetch("/data/atp_game_data.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const dataset = await response.json();

    indexPlayers(dataset.players);
    catalog = buildPromptCatalog(players);

    datasetFooterEl.innerHTML =
      `<strong>AceTrivia</strong> &middot; ${dataset.meta.totalPlayers} ATP players (${dataset.meta.yearStart}&ndash;${dataset.meta.yearEnd}) ` +
      `&middot; ${dataset.meta.grandSlams} Open Era Grand Slams &middot; ${dataset.meta.masters} Masters 1000 titles.`;

    startDailyMatch(getTodayKey());
  } catch (err) {
    console.error("AceTrivia boot failed:", err);
    startHeadingEl.textContent = "Could not load ATP database.";
    startGameBtn.textContent = "Reload Page";
    startGameBtn.disabled = false;
    startGameBtn.onclick = () => location.reload();
  }
}

boot();
