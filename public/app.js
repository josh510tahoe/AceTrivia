import {
  buildPromptCatalog,
  generateSlate,
  scorePromptAnswer,
  getRarestAnswers,
  getMostCommonAnswers,
  getAnswerKey
} from "/prompts.js";
import {
  subscribeAuth,
  signInWithGoogle,
  signInAsGuest,
  linkGuestToGoogle,
  signOutUser,
  fetchUserProfile,
  claimOrUpdateUsername,
  submitDailyScore,
  submitOpenPlayScore,
  fetchDailyLeaderboard,
  fetchAllTimeLeaderboard,
  fetchOpenPlayLeaderboard
} from "/leaderboard.js";

const READ_GRACE_SECONDS = 5;
const SHOT_CLOCK_SECONDS = 25;
const WARNING_SECONDS = 10;
const DANGER_SECONDS = 5;
const SERVES_PER_MATCH = 7;
const PROFILE_STORAGE_KEY = "acetrivia_profile_v2";
const MATCH_STORAGE_PREFIX = "acetrivia_match_v2:";
const SLATE_VERSION = 2;
const SOUND_STORAGE_KEY = "acetrivia_sound_v1";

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
const leaderboardBtn = document.getElementById("leaderboard-btn");
const accountBtn = document.getElementById("account-btn");
const rulesBtn = document.getElementById("rules-btn");

const soundToggleBtn = document.getElementById("sound-toggle-btn");
const mobileClockDockEl = document.getElementById("mobile-clock-dock");
const mobileClockServeEl = document.getElementById("mobile-clock-serve");
const mobileClockStateEl = document.getElementById("mobile-clock-state");
const mobileClockTimeEl = document.getElementById("mobile-clock-time");
const mobileClockBarEl = document.getElementById("mobile-clock-bar");
const inputClockStripEl = document.getElementById("input-clock-strip");
const inputClockStateEl = document.getElementById("input-clock-state");
const inputClockTimeEl = document.getElementById("input-clock-time");
const inputClockBarEl = document.getElementById("input-clock-bar");
const shotClockBannerEl = document.getElementById("shot-clock-banner");
const clockEl = document.getElementById("shot-clock");
const clockStateEl = document.getElementById("clock-state");
const clockBarEl = document.getElementById("clock-bar");
const clockTrackEl = document.querySelector(".clock-track");
const ballStageEls = Array.from(document.querySelectorAll("[data-ball-stage]"));
const statScoreEl = document.getElementById("stat-score");
const statStreakEl = document.getElementById("stat-streak");
const statBestEl = document.getElementById("stat-best");

const serveStripEl = document.getElementById("serve-strip");
const startCardEl = document.getElementById("start-card");
const startKickerEl = document.getElementById("start-kicker");
const startHeadingEl = document.getElementById("start-heading");
const startGameBtn = document.getElementById("start-game-btn");
const playCardEl = document.getElementById("play-card");
const promptTourBadgeEl = document.getElementById("prompt-tour-badge");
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
const faultFeedbackEl = document.getElementById("fault-feedback");
const missedGuessesEl = document.getElementById("missed-guesses");

const resultPanelEl = document.getElementById("result-panel");
const resultTierEl = document.getElementById("result-tier");
const resultNameEl = document.getElementById("result-name");
const resultPointsEl = document.getElementById("result-points");
const resultDetailEl = document.getElementById("result-detail");
const answerKeyEl = document.getElementById("answer-key");
const answerKeyToggleBtn = document.getElementById("answer-key-toggle");
const akCommonTagEl = document.getElementById("ak-common-tag");
const akCommonNameEl = document.getElementById("ak-common-name");
const akCommonPtsEl = document.getElementById("ak-common-pts");
const akCommonMetaEl = document.getElementById("ak-common-meta");
const akRarestTagEl = document.getElementById("ak-rarest-tag");
const akRarestNameEl = document.getElementById("ak-rarest-name");
const akRarestPtsEl = document.getElementById("ak-rarest-pts");
const akRarestMetaEl = document.getElementById("ak-rarest-meta");
const answerKeyAllEl = document.getElementById("answer-key-all");
const answerKeyAllListEl = document.getElementById("answer-key-all-list");
const nextServeBtn = document.getElementById("next-serve-btn");

const summaryCardEl = document.getElementById("summary-card");
const summaryKickerEl = document.getElementById("summary-kicker");
const summaryTotalEl = document.getElementById("summary-total");
const summaryAccuracyEl = document.getElementById("summary-accuracy");
const summaryAcesEl = document.getElementById("summary-aces");
const summaryAvgEl = document.getElementById("summary-avg");
const leaderboardPostBarEl = document.getElementById("leaderboard-post-bar");
const leaderboardPostMsgEl = document.getElementById("leaderboard-post-msg");
const leaderboardPostBtn = document.getElementById("leaderboard-post-btn");
const shareBtn = document.getElementById("share-btn");
const openLeaderboardBtn = document.getElementById("open-leaderboard-btn");
const playPracticeBtn = document.getElementById("play-practice-btn");
const openArchiveBtn = document.getElementById("open-archive-btn");
const breakdownListEl = document.getElementById("breakdown-list");
const datasetFooterEl = document.getElementById("dataset-footer");

const leaderboardModalEl = document.getElementById("leaderboard-modal");
const lbTabDailyBtn = document.getElementById("lb-tab-daily");
const lbTabAlltimeBtn = document.getElementById("lb-tab-alltime");
const lbTabOpenplayBtn = document.getElementById("lb-tab-openplay");
const lbStatusEl = document.getElementById("lb-status");
const lbTableEl = document.getElementById("lb-table");
const lbTheadRowEl = document.getElementById("lb-thead-row");
const lbTbodyEl = document.getElementById("lb-tbody");
const lbFooterCtaEl = document.getElementById("lb-footer-cta");

const homeLeaderboardCardEl = document.getElementById("home-leaderboard-card");
const homeLbExpandBtn = document.getElementById("home-lb-expand-btn");
const homeLbTabDailyBtn = document.getElementById("home-lb-tab-daily");
const homeLbTabAlltimeBtn = document.getElementById("home-lb-tab-alltime");
const homeLbTabOpenplayBtn = document.getElementById("home-lb-tab-openplay");
const homeLbStatusEl = document.getElementById("home-lb-status");
const homeLbTableEl = document.getElementById("home-lb-table");
const homeLbTheadRowEl = document.getElementById("home-lb-thead-row");
const homeLbTbodyEl = document.getElementById("home-lb-tbody");
const homeLbFooterCtaEl = document.getElementById("home-lb-footer-cta");

const authModalEl = document.getElementById("auth-modal");
const authAnonBtn = document.getElementById("auth-anon-btn");
const authGoogleBtn = document.getElementById("auth-google-btn");
const authErrorEl = document.getElementById("auth-error");

const accountModalEl = document.getElementById("account-modal");
const accountTitleEl = document.getElementById("account-title");
const usernameFormEl = document.getElementById("username-form");
const usernameInputEl = document.getElementById("username-input");
const usernameErrorEl = document.getElementById("username-error");
const usernameSuccessEl = document.getElementById("username-success");
const saveUsernameBtn = document.getElementById("save-username-btn");
const signOutBtn = document.getElementById("sign-out-btn");
const linkGoogleBoxEl = document.getElementById("link-google-box");
const linkGoogleBtn = document.getElementById("link-google-btn");

const archiveModalEl = document.getElementById("archive-modal");
const archiveListEl = document.getElementById("archive-list");
const rulesModalEl = document.getElementById("rules-modal");

// App state (separate ATP & WTA player indexes for tour-aware autocomplete)
const tourIndexes = {
  ATP: { players: [], byId: new Map(), byNorm: new Map(), lastName: new Map() },
  WTA: { players: [], byId: new Map(), byNorm: new Map(), lastName: new Map() }
};
let catalog = [];

let currentMode = "daily"; // "daily" | "archive" | "openplay"
let currentSeedKey = "";
let currentDateKey = getTodayKey();
let slate = [];
let results = []; // array of length <= 7: { promptId, playerId, playerName, points, tier, tierKey, elapsed, reason }
let activeServeIndex = 0;
let serveResolved = false;
let wrongGuessesThisServe = [];

// Shot clock & audio state
let graceRemainingMs = READ_GRACE_SECONDS * 1000;
let remainingMs = SHOT_CLOCK_SECONDS * 1000;
let timerId = null;
let lastTick = 0;
let lastGraceBeepSecond = null;
let lastBeepSecond = null;
let lastBounceSecond = null;
let audioCtx = null;
let soundEnabled = (() => {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
})();

// Autocomplete state
let currentSuggestions = [];
let highlightedIndex = -1;

// Auth & Leaderboard state
let firebaseUser = null;
let userProfile = null; // { uid, username, usernameLower, bestDaily, streak, openTotalPoints, ... }
let activeLbTab = "daily"; // "daily" | "alltime" | "openplay"
let activeHomeLbTab = "daily"; // "daily" | "alltime" | "openplay"
const openPlayPostedSeeds = new Set();
let lastLeaderboardPostState = null; // { seedKey, message, isError }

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
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.slateVersion !== SLATE_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveMatchState() {
  if (currentMode === "openplay") return;
  try {
    localStorage.setItem(
      MATCH_STORAGE_PREFIX + currentSeedKey,
      JSON.stringify({
        slateVersion: SLATE_VERSION,
        dateKey: currentDateKey,
        results
      })
    );
  } catch {
    // Ignore storage quota errors.
  }
}

// Player index & tour-aware search (supports aliases like "Li Na", "Zheng Qinwen", "Ash Barty")
function getActiveTour() {
  return slate[activeServeIndex]?.tour || "ATP";
}

function getTourIndex(tour = getActiveTour()) {
  return tourIndexes[tour] || tourIndexes.ATP;
}

function indexTourPlayers(tour, list) {
  const byId = new Map();
  const byNorm = new Map();
  const lastCounts = new Map();

  for (const p of list) {
    byId.set(p.id, p);
    byNorm.set(p.k, p);
    if (Array.isArray(p.al)) {
      for (const alias of p.al) {
        byNorm.set(alias, p);
      }
    }
    const tokens = p.k.split(" ");
    const last = tokens[tokens.length - 1];
    if (last && last.length >= 3) {
      lastCounts.set(last, (lastCounts.get(last) || 0) + 1);
    }
  }

  const lastName = new Map();
  for (const p of list) {
    const tokens = p.k.split(" ");
    const last = tokens[tokens.length - 1];
    if (lastCounts.get(last) === 1) {
      lastName.set(last, p);
    }
  }

  tourIndexes[tour] = { players: list, byId, byNorm, lastName };
}

function searchPlayers(query, tour = getActiveTour()) {
  const q = normalize(query);
  if (q.length < 2) return [];

  const { players } = getTourIndex(tour);
  const exactOrStarts = [];
  const tokenStarts = [];
  const contains = [];

  for (const p of players) {
    const keys = Array.isArray(p.al) ? [p.k, ...p.al] : [p.k];
    if (keys.some((k) => k === q || k.startsWith(q))) {
      exactOrStarts.push(p);
    } else if (keys.some((k) => k.split(" ").some((tok) => tok.startsWith(q)))) {
      tokenStarts.push(p);
    } else if (keys.some((k) => k.includes(q))) {
      contains.push(p);
    }
  }

  const byProminence = (a, b) => a.rar - b.rar || a.n.localeCompare(b.n);
  exactOrStarts.sort(byProminence);
  tokenStarts.sort(byProminence);
  contains.sort(byProminence);

  return [...exactOrStarts, ...tokenStarts, ...contains].slice(0, 7);
}

function resolveTypedPlayer(raw, tour = getActiveTour()) {
  const q = normalize(raw);
  if (!q) return null;
  const idx = getTourIndex(tour);
  if (idx.byNorm.has(q)) return idx.byNorm.get(q);
  if (idx.lastName.has(q)) return idx.lastName.get(q);
  const matches = searchPlayers(raw, tour);
  if (matches.length === 1) return matches[0];
  return null;
}

// Audio (Web Audio API — synthesized tennis ball & shot-clock sounds)
let cachedNoiseBuffer = null;

function ensureAudioContext() {
  if (!soundEnabled) return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx) {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.4);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

function runAudio(fn) {
  if (!soundEnabled) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const invoke = () => {
    try {
      fn(ctx, ctx.currentTime);
    } catch {
      // Ignore Web Audio errors on restricted devices.
    }
  };

  if (ctx.state === "running") {
    invoke();
  } else if (ctx.state === "suspended") {
    ctx.resume().then(invoke).catch(() => {});
  }
}

function renderSoundButton() {
  if (!soundToggleBtn) return;
  soundToggleBtn.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
  soundToggleBtn.setAttribute("aria-pressed", String(soundEnabled));
  soundToggleBtn.classList.toggle("is-muted", !soundEnabled);
}

function scheduleTone(ctx, start, { freq, endFreq = freq, duration = 0.12, gain = 0.16, type = "sine", attack = 0.008 }) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function scheduleNoiseBurst(ctx, start, { duration = 0.04, gain = 0.2, filterType = "bandpass", freq = 1400, q = 1.6, attack = 0.003 }) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, start);
  filter.Q.setValueAtTime(q, start);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start(start);
  src.stop(start + duration + 0.015);
}

function scheduleTennisBounce(ctx, start, intensity = 1) {
  // Hollow rubber air-cavity thump on hard court
  scheduleTone(ctx, start, {
    freq: 210,
    endFreq: 96,
    duration: 0.058,
    gain: 0.25 * intensity,
    type: "sine",
    attack: 0.004
  });
  // Secondary cavity pop
  scheduleTone(ctx, start, {
    freq: 430,
    endFreq: 235,
    duration: 0.032,
    gain: 0.08 * intensity,
    type: "triangle",
    attack: 0.003
  });
  // Felt-on-acrylic court slap
  scheduleNoiseBurst(ctx, start, {
    duration: 0.028,
    gain: 0.17 * intensity,
    filterType: "bandpass",
    freq: 1120,
    q: 2.3,
    attack: 0.002
  });
}

function scheduleTennisRacketHit(ctx, start, { power = 1, pitchScale = 1 } = {}) {
  // Stringbed resonant "pock" thump
  scheduleTone(ctx, start, {
    freq: 345 * pitchScale,
    endFreq: 126 * pitchScale,
    duration: 0.074,
    gain: 0.3 * power,
    type: "triangle",
    attack: 0.003
  });
  // Taut polyester string harmonic ping
  scheduleTone(ctx, start, {
    freq: 1420 * pitchScale,
    endFreq: 1160 * pitchScale,
    duration: 0.056,
    gain: 0.07 * power,
    type: "sine",
    attack: 0.002
  });
  // Crisp ball-on-strings crack
  scheduleNoiseBurst(ctx, start, {
    duration: 0.046,
    gain: 0.28 * power,
    filterType: "bandpass",
    freq: 1550 * pitchScale,
    q: 1.45,
    attack: 0.002
  });
  // High-frequency felt snap
  scheduleNoiseBurst(ctx, start, {
    duration: 0.018,
    gain: 0.1 * power,
    filterType: "highpass",
    freq: 2400,
    q: 0.8,
    attack: 0.0015
  });
}

function playTone(opts) {
  runAudio((ctx, now) => scheduleTone(ctx, now + (opts.delay || 0), opts));
}

// Pre-serve ball bounce during the 5-second read window (5, 4, 3, 2, 1)
function playReadCountdownTick(secondsLeft) {
  runAudio((ctx, now) => {
    const intensity = secondsLeft === 1 ? 1.08 : 0.88;
    scheduleTennisBounce(ctx, now, intensity);
  });
}

// Crisp racket serve strike as the 25-second shot clock begins
function playClockStartChime() {
  runAudio((ctx, now) => {
    scheduleTennisRacketHit(ctx, now, { power: 1.02, pitchScale: 1.04 });
  });
}

// Forehand return + court bounce on a valid answer (or booming Ace strike for 90+ pts)
function playTennisReturn(isAce = false) {
  runAudio((ctx, now) => {
    if (isAce) {
      scheduleTennisRacketHit(ctx, now, { power: 1.22, pitchScale: 0.96 });
      scheduleTennisBounce(ctx, now + 0.135, 0.95);
      scheduleTone(ctx, now + 0.14, { freq: 587, duration: 0.22, gain: 0.075, type: "sine", attack: 0.01 });
      scheduleTone(ctx, now + 0.19, { freq: 880, duration: 0.26, gain: 0.085, type: "sine", attack: 0.01 });
    } else {
      scheduleTennisRacketHit(ctx, now, { power: 0.98, pitchScale: 1.02 });
      scheduleTennisBounce(ctx, now + 0.175, 0.8);
    }
  });
}

// Urgent last-5-second countdown beep + subtle ball bounce pulse
function playCountdownBeep(secondsLeft) {
  const isFinalSecond = secondsLeft === 1;
  runAudio((ctx, now) => {
    scheduleTennisBounce(ctx, now, 0.55);
    scheduleTone(ctx, now, {
      freq: isFinalSecond ? 1046 : 880,
      duration: isFinalSecond ? 0.16 : 0.11,
      gain: isFinalSecond ? 0.2 : 0.15,
      type: "triangle",
      attack: 0.008
    });
  });
}

function playBuzzer() {
  playTone({ freq: 220, endFreq: 160, duration: 0.36, gain: 0.18, type: "sawtooth" });
  playTone({ freq: 185, endFreq: 135, duration: 0.36, gain: 0.12, type: "triangle" });
}

// Muffled net-cord thud on wrong guess or pass
function playFaultTick() {
  runAudio((ctx, now) => {
    scheduleTone(ctx, now, {
      freq: 168,
      endFreq: 86,
      duration: 0.075,
      gain: 0.18,
      type: "triangle",
      attack: 0.004
    });
    scheduleNoiseBurst(ctx, now, {
      duration: 0.055,
      gain: 0.16,
      filterType: "bandpass",
      freq: 480,
      q: 2.1,
      attack: 0.003
    });
    scheduleTone(ctx, now + 0.012, {
      freq: 920,
      endFreq: 760,
      duration: 0.032,
      gain: 0.035,
      type: "sine",
      attack: 0.002
    });
  });
}

// Shot clock (5s read grace → 25s shot clock)
function stopBallBounce() {
  for (const stage of ballStageEls) {
    stage.classList.remove("is-bouncing");
  }
}

function triggerBallBounce() {
  for (const stage of ballStageEls) {
    stage.classList.remove("is-bouncing");
    void stage.offsetWidth;
    stage.classList.add("is-bouncing");
  }
}

function stopClock() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  stopBallBounce();
}

function syncClockStateText(text) {
  clockStateEl.textContent = text;
  if (inputClockStateEl) inputClockStateEl.textContent = text;
  if (mobileClockStateEl) mobileClockStateEl.textContent = text;
}

function clearClockAlertClasses() {
  shotClockBannerEl.classList.remove("is-grace", "is-warning", "is-danger", "is-pulse");
  clockEl.classList.remove("is-warning", "is-danger");
  clockBarEl.classList.remove("is-grace", "is-warning", "is-danger");
  if (inputClockStripEl) {
    inputClockStripEl.classList.remove("is-grace", "is-warning", "is-danger", "is-pulse");
    inputClockBarEl.classList.remove("is-grace", "is-warning", "is-danger");
  }
  if (mobileClockDockEl) {
    mobileClockDockEl.classList.remove("is-grace", "is-warning", "is-danger", "is-pulse");
    mobileClockBarEl.classList.remove("is-grace", "is-warning", "is-danger");
  }
}

function syncMobileClockDock() {
  if (!mobileClockDockEl) return;
  if (playCardEl.hidden || serveResolved) {
    mobileClockDockEl.hidden = true;
    return;
  }

  const inlineEl = window.innerWidth <= 680 ? inputClockStripEl : shotClockBannerEl;
  if (!inlineEl) {
    mobileClockDockEl.hidden = true;
    return;
  }

  const rect = inlineEl.getBoundingClientRect();
  const vv = window.visualViewport;
  const vvTop = vv ? vv.offsetTop : 0;
  const vvBottom = vvTop + (vv ? vv.height : window.innerHeight);
  const isOutOfView = rect.height === 0 || rect.top < vvTop + 2 || rect.bottom > vvBottom;

  if (isOutOfView) {
    mobileClockDockEl.hidden = false;
    if (vv) {
      mobileClockDockEl.style.transform = `translate3d(${vv.offsetLeft}px, ${vv.offsetTop}px, 0)`;
      mobileClockDockEl.style.width = `${vv.width}px`;
    } else {
      mobileClockDockEl.style.transform = "";
      mobileClockDockEl.style.width = "";
    }
  } else {
    mobileClockDockEl.hidden = true;
  }
}

function pulseElement(el) {
  if (!el) return;
  el.classList.remove("is-pulse");
  void el.offsetWidth;
  el.classList.add("is-pulse");
}

function triggerClockPulse() {
  pulseElement(shotClockBannerEl);
  pulseElement(inputClockStripEl);
  if (mobileClockDockEl && !mobileClockDockEl.hidden) {
    pulseElement(mobileClockDockEl);
  }
}

function updateClockUI() {
  if (graceRemainingMs > 0) {
    const graceSec = Math.ceil(graceRemainingMs / 1000);
    const graceElapsedPct = Math.min(
      100,
      Math.max(0, ((READ_GRACE_SECONDS * 1000 - graceRemainingMs) / (READ_GRACE_SECONDS * 1000)) * 100)
    );
    const timeText = `${SHOT_CLOCK_SECONDS.toFixed(1)}s`;
    const widthPct = `${graceElapsedPct}%`;

    clockEl.textContent = timeText;
    clockBarEl.style.width = widthPct;
    clockTrackEl.setAttribute("aria-valuenow", SHOT_CLOCK_SECONDS.toFixed(1));

    if (inputClockTimeEl) inputClockTimeEl.textContent = timeText;
    if (inputClockBarEl) inputClockBarEl.style.width = widthPct;
    if (mobileClockTimeEl) mobileClockTimeEl.textContent = timeText;
    if (mobileClockBarEl) mobileClockBarEl.style.width = widthPct;

    if (!serveResolved) {
      syncClockStateText(`Read time · ${graceSec}s`);
    }

    shotClockBannerEl.classList.add("is-grace");
    shotClockBannerEl.classList.remove("is-warning", "is-danger", "is-pulse");
    clockEl.classList.remove("is-warning", "is-danger");
    clockBarEl.classList.add("is-grace");
    clockBarEl.classList.remove("is-warning", "is-danger");

    if (inputClockStripEl) {
      inputClockStripEl.classList.add("is-grace");
      inputClockStripEl.classList.remove("is-warning", "is-danger", "is-pulse");
      inputClockBarEl.classList.add("is-grace");
      inputClockBarEl.classList.remove("is-warning", "is-danger");
    }
    if (mobileClockDockEl) {
      mobileClockDockEl.classList.add("is-grace");
      mobileClockDockEl.classList.remove("is-warning", "is-danger", "is-pulse");
      mobileClockBarEl.classList.add("is-grace");
      mobileClockBarEl.classList.remove("is-warning", "is-danger");
    }
    syncMobileClockDock();
    return;
  }

  const seconds = Math.max(0, remainingMs / 1000);
  const pct = (seconds / SHOT_CLOCK_SECONDS) * 100;
  const timeText = `${seconds.toFixed(1)}s`;
  const widthPct = `${pct}%`;

  clockEl.textContent = timeText;
  clockBarEl.style.width = widthPct;
  clockTrackEl.setAttribute("aria-valuenow", seconds.toFixed(1));

  if (inputClockTimeEl) inputClockTimeEl.textContent = timeText;
  if (inputClockBarEl) inputClockBarEl.style.width = widthPct;
  if (mobileClockTimeEl) mobileClockTimeEl.textContent = timeText;
  if (mobileClockBarEl) mobileClockBarEl.style.width = widthPct;

  const isDanger = seconds <= DANGER_SECONDS;
  const isWarning = !isDanger && seconds <= WARNING_SECONDS;

  shotClockBannerEl.classList.remove("is-grace");
  shotClockBannerEl.classList.toggle("is-danger", isDanger);
  shotClockBannerEl.classList.toggle("is-warning", isWarning);
  clockEl.classList.toggle("is-danger", isDanger);
  clockEl.classList.toggle("is-warning", isWarning);
  clockBarEl.classList.remove("is-grace");
  clockBarEl.classList.toggle("is-danger", isDanger);
  clockBarEl.classList.toggle("is-warning", isWarning);

  if (inputClockStripEl) {
    inputClockStripEl.classList.remove("is-grace");
    inputClockStripEl.classList.toggle("is-danger", isDanger);
    inputClockStripEl.classList.toggle("is-warning", isWarning);
    inputClockBarEl.classList.remove("is-grace");
    inputClockBarEl.classList.toggle("is-danger", isDanger);
    inputClockBarEl.classList.toggle("is-warning", isWarning);
  }
  if (mobileClockDockEl) {
    mobileClockDockEl.classList.remove("is-grace");
    mobileClockDockEl.classList.toggle("is-danger", isDanger);
    mobileClockDockEl.classList.toggle("is-warning", isWarning);
    mobileClockBarEl.classList.remove("is-grace");
    mobileClockBarEl.classList.toggle("is-danger", isDanger);
    mobileClockBarEl.classList.toggle("is-warning", isWarning);
  }

  if (!serveResolved) {
    if (isDanger && seconds > 0) {
      syncClockStateText(`HURRY · ${Math.ceil(seconds)}s`);
    } else if (seconds > 0) {
      syncClockStateText("Clock running");
    }
  }
  syncMobileClockDock();
}

function startClock() {
  if (timerId !== null || serveResolved) return;
  lastTick = performance.now();
  updateClockUI();

  if (graceRemainingMs > 0) {
    const initialGraceSec = Math.ceil(graceRemainingMs / 1000);
    if (initialGraceSec >= 1 && initialGraceSec <= READ_GRACE_SECONDS && initialGraceSec !== lastGraceBeepSecond) {
      lastGraceBeepSecond = initialGraceSec;
      playReadCountdownTick(initialGraceSec);
      triggerBallBounce();
    }
  } else if (remainingMs > 0) {
    const initialActiveSec = Math.ceil(remainingMs / 1000);
    if (initialActiveSec >= 1) {
      lastBounceSecond = initialActiveSec;
      triggerBallBounce();
    }
  }

  timerId = setInterval(() => {
    const now = performance.now();
    let dt = now - lastTick;
    lastTick = now;

    const wasInGrace = graceRemainingMs > 0;
    if (graceRemainingMs > 0) {
      if (dt < graceRemainingMs) {
        graceRemainingMs -= dt;
        dt = 0;
      } else {
        dt -= graceRemainingMs;
        graceRemainingMs = 0;
      }
    }

    if (graceRemainingMs <= 0 && dt > 0) {
      remainingMs = Math.max(0, remainingMs - dt);
    }

    updateClockUI();

    if (graceRemainingMs > 0) {
      const graceSec = Math.ceil(graceRemainingMs / 1000);
      if (graceSec >= 1 && graceSec <= READ_GRACE_SECONDS && graceSec !== lastGraceBeepSecond) {
        lastGraceBeepSecond = graceSec;
        playReadCountdownTick(graceSec);
        triggerBallBounce();
      }
      return;
    }

    if (wasInGrace) {
      lastGraceBeepSecond = 0;
      playClockStartChime();
    }

    if (remainingMs <= 0) {
      stopClock();
      playBuzzer();
      resolveServe(null, "Time Violation");
    } else {
      const seconds = remainingMs / 1000;
      const ceilSec = Math.ceil(seconds);
      if (ceilSec >= 1 && ceilSec !== lastBounceSecond) {
        lastBounceSecond = ceilSec;
        triggerBallBounce();
      }
      if (seconds <= DANGER_SECONDS) {
        if (ceilSec >= 1 && ceilSec <= DANGER_SECONDS && ceilSec !== lastBeepSecond) {
          lastBeepSecond = ceilSec;
          playCountdownBeep(ceilSec);
          triggerClockPulse();
        }
      }
    }
  }, 50);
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
    li.className = "suggestion-item";
    li.setAttribute("role", "option");
    li.dataset.index = String(idx);

    const nameSpan = document.createElement("span");
    nameSpan.textContent = player.n;

    const metaSpan = document.createElement("span");
    metaSpan.className = "suggestion-meta";
    const cSpan = document.createElement("span");
    cSpan.textContent = player.c;
    metaSpan.appendChild(cSpan);

    li.append(nameSpan, metaSpan);

    li.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (serveResolved) return;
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
  ensureAudioContext();
  inputEl.value = player.n;
  hideSuggestions();
  submitPlayer(player, player.n);
}

function clearFaultFeedback() {
  faultFeedbackEl.hidden = true;
  faultFeedbackEl.textContent = "";
  faultFeedbackEl.classList.remove("is-shake");
  missedGuessesEl.hidden = true;
  missedGuessesEl.innerHTML = "";
}

function showFaultFeedback(message, missedPlayerName = null) {
  faultFeedbackEl.textContent = message;
  faultFeedbackEl.hidden = false;
  faultFeedbackEl.classList.remove("is-shake");
  void faultFeedbackEl.offsetWidth;
  faultFeedbackEl.classList.add("is-shake");
  playFaultTick();

  if (missedPlayerName && !wrongGuessesThisServe.includes(missedPlayerName)) {
    wrongGuessesThisServe.push(missedPlayerName);
    missedGuessesEl.innerHTML = "";
    for (const name of wrongGuessesThisServe) {
      const chip = document.createElement("span");
      chip.className = "miss-chip";
      chip.textContent = `✕ ${name}`;
      missedGuessesEl.appendChild(chip);
    }
    missedGuessesEl.hidden = false;
  }
}

function renderStartScreen() {
  stopClock();
  serveResolved = false;
  graceRemainingMs = READ_GRACE_SECONDS * 1000;
  remainingMs = SHOT_CLOCK_SECONDS * 1000;
  lastGraceBeepSecond = null;
  lastBeepSecond = null;
  lastBounceSecond = null;
  wrongGuessesThisServe = [];
  clearFaultFeedback();

  startCardEl.hidden = false;
  if (homeLeaderboardCardEl) homeLeaderboardCardEl.hidden = false;
  playCardEl.hidden = true;
  summaryCardEl.hidden = true;
  updateClockUI();
  syncClockStateText("Ready to serve");

  if (currentMode === "openplay") {
    startKickerEl.textContent = "Open Play · Cumulative Leaderboard";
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
  renderHomeLeaderboard(activeHomeLbTab);
}

function renderActiveServe() {
  if (results.length >= SERVES_PER_MATCH) {
    renderSummary();
    return;
  }

  startCardEl.hidden = true;
  if (homeLeaderboardCardEl) homeLeaderboardCardEl.hidden = true;
  playCardEl.hidden = false;
  summaryCardEl.hidden = true;

  const prompt = slate[activeServeIndex];
  serveResolved = false;
  stopClock();
  graceRemainingMs = READ_GRACE_SECONDS * 1000;
  remainingMs = SHOT_CLOCK_SECONDS * 1000;
  lastGraceBeepSecond = null;
  lastBeepSecond = null;
  lastBounceSecond = null;
  wrongGuessesThisServe = [];
  clearFaultFeedback();

  const tour = prompt.tour || "ATP";
  if (promptTourBadgeEl) {
    promptTourBadgeEl.textContent = tour;
    promptTourBadgeEl.className = `tour-badge ${tour === "WTA" ? "is-wta" : "is-atp"}`;
  }
  serveCounterEl.textContent = `Serve ${activeServeIndex + 1} of ${SERVES_PER_MATCH}`;
  if (mobileClockServeEl) {
    mobileClockServeEl.textContent = `S${activeServeIndex + 1}/${SERVES_PER_MATCH} · ${tour}`;
  }
  promptCategoryEl.textContent = prompt.categoryLabel;
  promptPoolCountEl.textContent = `${prompt.validCount} valid answers`;
  promptHeadingEl.textContent = prompt.text;
  promptHintEl.textContent = prompt.hint;

  updateClockUI();

  inputEl.disabled = false;
  submitBtn.disabled = false;
  passBtn.disabled = false;
  inputEl.value = "";
  inputEl.placeholder =
    tour === "WTA" ? "Type a WTA player (1968–2026)..." : "Type an ATP player (1973–2026)...";
  inputHintEl.textContent = "Keep guessing until you hit a valid answer. You can reuse players across serves.";

  hideSuggestions();
  resultPanelEl.hidden = true;
  renderServeStrip();
  renderScoreboard();
  startClock();
  inputEl.focus();
  requestAnimationFrame(syncMobileClockDock);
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
  ensureAudioContext();
  const prompt = slate[activeServeIndex];
  const tour = prompt.tour || "ATP";

  if (!player) {
    const count = getTourIndex(tour).players.length;
    showFaultFeedback(
      `"${rawInput}" isn't in the ${count}-player ${tour} database—pick a name from the dropdown and keep trying.`
    );
    inputEl.select();
    inputEl.focus();
    return;
  }

  if (prompt.validIds.has(player.id)) {
    resolveServe(player, null, rawInput);
  } else {
    showFaultFeedback(`Fault: ${player.n} doesn't match this serve—keep trying!`, player.n);
    inputEl.value = "";
    hideSuggestions();
    inputEl.focus();
  }
}

function resolveServe(player, missReason, rawInput = "") {
  serveResolved = true;
  stopClock();
  hideSuggestions();
  faultFeedbackEl.hidden = true;
  shotClockBannerEl.classList.remove("is-pulse");
  if (inputClockStripEl) inputClockStripEl.classList.remove("is-pulse");
  syncMobileClockDock();

  inputEl.disabled = true;
  submitBtn.disabled = true;
  passBtn.disabled = true;

  const prompt = slate[activeServeIndex];
  const answeredInReadWindow = graceRemainingMs > 0;
  const elapsed = answeredInReadWindow
    ? 0
    : Number((SHOT_CLOCK_SECONDS - remainingMs / 1000).toFixed(1));
  resultPanelEl.hidden = false;
  resultPanelEl.classList.remove("is-ace", "is-miss");

  let entry;

  if (player && !missReason) {
    const scored = scorePromptAnswer(prompt, player);
    playTennisReturn(scored.tierKey === "ace");
    clearClockAlertClasses();
    syncClockStateText(
      answeredInReadWindow
        ? "Returned during read time!"
        : `Returned in ${elapsed.toFixed(1)}s`
    );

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

    renderAnswerKey(prompt, player.id);
  } else {
    const reason = missReason || "Fault";
    if (reason === "Passed") {
      playFaultTick();
    }
    syncClockStateText(reason);
    resultPanelEl.classList.add("is-miss");
    resultTierEl.className = badgeClassForTier("miss");
    resultTierEl.textContent = reason;

    if (reason === "Time Violation") {
      resultNameEl.textContent = "Shot clock expired";
      resultDetailEl.textContent = "You ran out of time on the 25-second shot clock.";
    } else if (reason === "Passed") {
      resultNameEl.textContent = "Serve passed";
      resultDetailEl.textContent = "No points on this serve—check the Answer Key below.";
    } else if (player && reason === "Fault") {
      resultNameEl.textContent = `${player.n} doesn't qualify`;
      resultDetailEl.textContent = `${player.b}. Didn't meet this serve's criteria.`;
    } else {
      const tour = prompt.tour || "ATP";
      const count = getTourIndex(tour).players.length;
      resultNameEl.textContent = `"${rawInput}" not in ${tour} database`;
      resultDetailEl.textContent = `Tip: use the autocomplete dropdown to pick from all ${count} ${tour} players.`;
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

    renderAnswerKey(prompt, null);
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

function renderAnswerKey(prompt, userPlayerId = null) {
  if (!answerKeyEl || !prompt || !prompt.validPlayers || prompt.validPlayers.length === 0) {
    if (answerKeyEl) answerKeyEl.hidden = true;
    return;
  }

  const isRankScored = prompt.scoringMode === "rank";
  if (akCommonTagEl) {
    akCommonTagEl.textContent = isRankScored ? "Highest Ranked" : "Most Common";
  }
  if (akRarestTagEl) {
    akRarestTagEl.textContent = isRankScored ? "Deepest Ranked" : "Rarest (Ace)";
  }

  const mostCommon = getMostCommonAnswers(prompt, 1)[0];
  const rarest = getRarestAnswers(prompt, null, 1)[0];

  if (mostCommon) {
    akCommonNameEl.textContent = mostCommon.player.n;
    akCommonPtsEl.textContent = `${mostCommon.points} pts`;
    akCommonMetaEl.textContent = mostCommon.player.b;
  }

  if (rarest) {
    akRarestNameEl.textContent = rarest.player.n;
    akRarestPtsEl.textContent = `${rarest.points} pts`;
    akRarestMetaEl.textContent = rarest.player.b;
  }

  answerKeyAllEl.hidden = true;
  answerKeyAllListEl.innerHTML = "";
  let populated = false;

  const totalCount = prompt.validCount || prompt.validPlayers.length;
  answerKeyToggleBtn.textContent = `Show all ${totalCount} answers ▾`;
  answerKeyToggleBtn.setAttribute("aria-expanded", "false");
  answerKeyToggleBtn.onclick = () => {
    const opening = answerKeyAllEl.hidden;
    if (opening && !populated) {
      const fullKey = getAnswerKey(prompt);
      const frag = document.createDocumentFragment();
      for (const item of fullKey) {
        const chip = document.createElement("span");
        const isUserPick = userPlayerId && item.player.id === userPlayerId;
        chip.className = `ak-chip${isUserPick ? " is-user-pick" : item.points >= 90 ? " is-ace" : ""}`;
        chip.title = item.player.b;
        const nameSpan = document.createElement("span");
        nameSpan.textContent = item.player.n;
        const ptsSpan = document.createElement("span");
        ptsSpan.className = "ak-chip-pts";
        ptsSpan.textContent = `${item.points}`;
        chip.append(nameSpan, ptsSpan);
        frag.appendChild(chip);
      }
      answerKeyAllListEl.appendChild(frag);
      populated = true;
    }
    answerKeyAllEl.hidden = !opening;
    answerKeyToggleBtn.setAttribute("aria-expanded", String(opening));
    answerKeyToggleBtn.textContent = opening
      ? "Hide all answers ▴"
      : `Show all ${totalCount} answers ▾`;
  };

  answerKeyEl.hidden = false;
}

function recordMatchCompletion() {
  if (currentMode === "openplay") {
    tryPostCurrentMatchToLeaderboard();
    return;
  }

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
  tryPostCurrentMatchToLeaderboard();
}

function updateLeaderboardPostBar(customMsg = null, isError = false) {
  if (results.length < SERVES_PER_MATCH) {
    leaderboardPostBarEl.hidden = true;
    return;
  }

  if (customMsg !== null) {
    lastLeaderboardPostState = { seedKey: currentSeedKey, message: customMsg, isError };
  }

  const activeState =
    lastLeaderboardPostState && lastLeaderboardPostState.seedKey === currentSeedKey
      ? lastLeaderboardPostState
      : null;

  const targetTab = currentMode === "openplay" ? "openplay" : "daily";
  const boardName = currentMode === "openplay" ? "Open Play leaderboard" : "Daily leaderboard";

  leaderboardPostBarEl.hidden = false;
  if (!firebaseUser) {
    leaderboardPostMsgEl.textContent =
      (activeState && activeState.message) ||
      `Pick a handle (anonymously or with Google) to post this score to the ${boardName}.`;
    leaderboardPostBtn.textContent = "Join & Post";
    leaderboardPostBtn.onclick = handleSignInClick;
  } else if (!userProfile || !userProfile.username) {
    leaderboardPostMsgEl.textContent =
      (activeState && activeState.message) || `Choose a leaderboard handle to post to the ${boardName}.`;
    leaderboardPostBtn.textContent = "Set Handle";
    leaderboardPostBtn.onclick = () => openAccountModal(true);
  } else if (activeState && activeState.isError) {
    leaderboardPostMsgEl.textContent = activeState.message;
    leaderboardPostBtn.textContent = "Retry Post";
    leaderboardPostBtn.onclick = () => tryPostCurrentMatchToLeaderboard();
  } else {
    leaderboardPostMsgEl.textContent =
      (activeState && activeState.message) ||
      (currentMode === "openplay"
        ? `Signed in as @${userProfile.username} · Open Play points synced.`
        : `Signed in as @${userProfile.username} · Daily score synced to leaderboard.`);
    leaderboardPostBtn.textContent = currentMode === "openplay" ? "View Open Play" : "View Board";
    leaderboardPostBtn.onclick = () => openLeaderboardModal(targetTab);
  }
}

async function tryPostCurrentMatchToLeaderboard() {
  if (results.length < SERVES_PER_MATCH) return;
  if (!firebaseUser || !userProfile || !userProfile.username) {
    updateLeaderboardPostBar();
    return;
  }

  if (currentMode === "openplay") {
    if (openPlayPostedSeeds.has(currentSeedKey)) return;
    openPlayPostedSeeds.add(currentSeedKey);
    try {
      const score = getMatchTotal();
      const aces = results.filter((r) => r.points >= 90).length;
      const res = await submitOpenPlayScore({
        uid: firebaseUser.uid,
        username: userProfile.username,
        score,
        aces
      });
      if (res.submitted) {
        userProfile.openTotalPoints = res.openTotalPoints;
        userProfile.openBestScore = res.openBestScore;
        userProfile.openGamesPlayed = res.openGamesPlayed;
        updateLeaderboardPostBar(
          `Added +${score} pts to @${userProfile.username}'s Open Play total (${res.openTotalPoints.toLocaleString()} pts)!`,
          false
        );
        if (homeLeaderboardCardEl && !homeLeaderboardCardEl.hidden) {
          renderHomeLeaderboard(activeHomeLbTab);
        }
      } else {
        openPlayPostedSeeds.delete(currentSeedKey);
        updateLeaderboardPostBar("Set your @handle first to post Open Play scores.", true);
      }
    } catch (err) {
      openPlayPostedSeeds.delete(currentSeedKey);
      console.warn("Open Play submit skipped:", err);
      if (err && err.code === "permission-denied") {
        updateLeaderboardPostBar(
          "Publish updated firestore.rules in Firebase Console to enable Open Play leaderboard.",
          true
        );
      } else {
        updateLeaderboardPostBar("Could not post Open Play score right now.", true);
      }
    }
    return;
  }

  try {
    const res = await submitDailyScore({
      uid: firebaseUser.uid,
      username: userProfile.username,
      dateKey: currentDateKey,
      score: getMatchTotal(),
      correct: results.filter((r) => r.points > 0).length,
      aces: results.filter((r) => r.points >= 90).length,
      localProfile: profile
    });

    if (res.submitted) {
      updateLeaderboardPostBar(
        `Posted ${getMatchTotal()} pts to ${formatDisplayDate(currentDateKey)} Leaderboard as @${userProfile.username}!`,
        false
      );
      if (homeLeaderboardCardEl && !homeLeaderboardCardEl.hidden) {
        renderHomeLeaderboard(activeHomeLbTab);
      }
    } else if (res.reason === "already_submitted") {
      updateLeaderboardPostBar(
        `Score on ${formatDisplayDate(currentDateKey)} Leaderboard as @${userProfile.username} (${res.entry.score} pts).`,
        false
      );
    }
  } catch (err) {
    console.warn("Leaderboard submit skipped:", err);
    if (err && err.code === "permission-denied") {
      updateLeaderboardPostBar("Publish firestore.rules in Firebase Console to enable live leaderboard posting.", true);
    } else {
      updateLeaderboardPostBar("Could not post score right now—try refreshing later.", true);
    }
  }
}

function renderSummary() {
  stopClock();
  startCardEl.hidden = true;
  playCardEl.hidden = true;
  summaryCardEl.hidden = false;
  if (homeLeaderboardCardEl) {
    homeLeaderboardCardEl.hidden = false;
    renderHomeLeaderboard(currentMode === "openplay" ? "openplay" : activeHomeLbTab);
  }

  const total = getMatchTotal();
  const hits = results.filter((r) => r.points > 0);
  const aces = results.filter((r) => r.points >= 90).length;
  const avgHit = hits.length > 0 ? Math.round(total / hits.length) : 0;

  summaryKickerEl.textContent =
    currentMode === "openplay"
      ? "Open Play Match Complete"
      : `Daily Match · ${formatDisplayDate(currentDateKey)}`;
  playPracticeBtn.textContent = currentMode === "openplay" ? "Play Another Open Play" : "Open Play";
  summaryTotalEl.textContent = String(total);
  summaryAccuracyEl.textContent = `${hits.length} / ${SERVES_PER_MATCH}`;
  summaryAcesEl.textContent = String(aces);
  summaryAvgEl.textContent = String(avgHit);

  clockEl.textContent = "Done";
  syncClockStateText(`${hits.length}/${SERVES_PER_MATCH} returned`);
  clockBarEl.style.width = "100%";
  clearClockAlertClasses();
  syncMobileClockDock();

  breakdownListEl.innerHTML = "";
  slate.forEach((prompt, idx) => {
    const res = results[idx];
    const topAce = getRarestAnswers(prompt, null, 1)[0];

    const li = document.createElement("li");
    li.className = "breakdown-row";

    const left = document.createElement("div");
    const qDiv = document.createElement("div");
    qDiv.className = "breakdown-prompt";
    const tour = prompt.tour || "ATP";
    const tourClass = tour === "WTA" ? "is-wta" : "is-atp";
    qDiv.innerHTML = `<span class="tour-badge tour-badge-sm ${tourClass}">${tour}</span>${idx + 1}. ${escapeHtml(prompt.text)}`;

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
  updateLeaderboardPostBar();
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

  const label = currentMode === "openplay" ? "Open Play" : currentDateKey;
  const aceSuffix = aces > 0 ? ` · 🎾 ${aces} Ace${aces === 1 ? "" : "s"}` : "";
  return `AceTrivia · ${label}\nScore: ${total} / 700 (${hits}/7)${aceSuffix}\n${grid}\nhttps://acetrivia.web.app`;
}

// Auth & Account UI
function renderAccountButton() {
  if (!firebaseUser) {
    accountBtn.textContent = "Sign In";
    accountBtn.classList.remove("is-signed-in");
    accountBtn.title = "Join leaderboard (Anonymous or Google)";
  } else if (userProfile && userProfile.username) {
    accountBtn.textContent = `@${userProfile.username}`;
    accountBtn.classList.add("is-signed-in");
    accountBtn.title = firebaseUser.isAnonymous
      ? "Manage your anonymous AceTrivia handle"
      : "Manage your AceTrivia handle";
  } else {
    accountBtn.textContent = "Set Handle";
    accountBtn.classList.add("is-signed-in");
    accountBtn.title = "Choose your public leaderboard username";
  }
}

function handleSignInClick() {
  authErrorEl.hidden = true;
  leaderboardModalEl.hidden = true;
  openModal(authModalEl);
}

function openAccountModal(isFirstTime = false) {
  usernameErrorEl.hidden = true;
  usernameSuccessEl.hidden = true;
  accountTitleEl.textContent = isFirstTime ? "Choose Your AceTrivia Handle" : "Your AceTrivia Handle";
  usernameInputEl.value = userProfile?.username || "";
  linkGoogleBoxEl.hidden = !(firebaseUser && firebaseUser.isAnonymous);
  openModal(accountModalEl);
  requestAnimationFrame(() => usernameInputEl.focus());
}

// Leaderboard UI (shared by full modal & home page live standings card)
const lbRenderSeq = { modal: 0, home: 0 };

function renderLeaderboardFooterInto(containerEl) {
  if (!containerEl) return;
  containerEl.innerHTML = "";
  const msg = document.createElement("span");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-ghost";

  if (!firebaseUser) {
    msg.textContent = "Join anonymously or with Google to pick a @handle and post scores.";
    btn.textContent = "Join Leaderboard";
    btn.addEventListener("click", handleSignInClick);
  } else if (!userProfile || !userProfile.username) {
    msg.textContent = "Connected—set your public username to post scores.";
    btn.textContent = "Set Handle";
    btn.addEventListener("click", () => {
      leaderboardModalEl.hidden = true;
      openAccountModal(true);
    });
  } else {
    msg.textContent = firebaseUser.isAnonymous
      ? `Playing anonymously as @${userProfile.username}`
      : `Signed in as @${userProfile.username}`;
    btn.textContent = "Manage Handle";
    btn.addEventListener("click", () => {
      leaderboardModalEl.hidden = true;
      openAccountModal(false);
    });
  }

  containerEl.append(msg, btn);
}

async function renderLeaderboardSurface({
  surfaceKey,
  tab,
  tabBtns,
  statusEl,
  tableEl,
  theadRowEl,
  tbodyEl,
  footerEl,
  maxRows = 25
}) {
  const seq = ++lbRenderSeq[surfaceKey];
  tabBtns.daily.classList.toggle("is-active", tab === "daily");
  tabBtns.daily.setAttribute("aria-selected", String(tab === "daily"));
  tabBtns.alltime.classList.toggle("is-active", tab === "alltime");
  tabBtns.alltime.setAttribute("aria-selected", String(tab === "alltime"));
  tabBtns.openplay.classList.toggle("is-active", tab === "openplay");
  tabBtns.openplay.setAttribute("aria-selected", String(tab === "openplay"));

  tableEl.hidden = true;
  statusEl.hidden = false;
  statusEl.textContent = "Loading standings...";
  renderLeaderboardFooterInto(footerEl);

  try {
    let rows = [];
    if (tab === "daily") {
      rows = await fetchDailyLeaderboard(currentDateKey, maxRows);
    } else if (tab === "alltime") {
      rows = await fetchAllTimeLeaderboard(maxRows);
    } else {
      rows = await fetchOpenPlayLeaderboard(maxRows);
    }

    if (seq !== lbRenderSeq[surfaceKey]) return;

    if (rows.length === 0) {
      if (tab === "daily") {
        statusEl.textContent = `No scores posted yet for ${formatDisplayDate(currentDateKey)}. Finish today's 7 serves and claim #1!`;
      } else if (tab === "alltime") {
        statusEl.textContent = "No all-time Daily scores posted yet. Finish a daily match and join the board!";
      } else {
        statusEl.textContent = "No Open Play totals yet. Play an Open Play match to take #1!";
      }
      return;
    }

    statusEl.hidden = true;
    tableEl.hidden = false;
    if (tab === "daily") {
      theadRowEl.innerHTML = `<th>#</th><th>Player</th><th class="num">Score</th><th class="num">Hits</th><th class="num">Aces</th>`;
    } else if (tab === "alltime") {
      theadRowEl.innerHTML = `<th>#</th><th>Player</th><th class="num">Total Pts</th><th class="num">Best</th><th class="num">Matches</th>`;
    } else {
      theadRowEl.innerHTML = `<th>#</th><th>Player</th><th class="num">Total Pts</th><th class="num">Best</th><th class="num">Matches</th>`;
    }

    tbodyEl.innerHTML = "";
    rows.forEach((row, idx) => {
      const rank = idx + 1;
      const tr = document.createElement("tr");
      if (firebaseUser && row.uid === firebaseUser.uid) {
        tr.className = "lb-row-me";
      }

      const rankClass = rank <= 3 ? `lb-rank-pill lb-rank-${rank}` : "lb-rank-pill";
      if (tab === "daily") {
        tr.innerHTML =
          `<td><span class="${rankClass}">${rank}</span></td>` +
          `<td class="lb-handle">@${escapeHtml(row.username || "player")}</td>` +
          `<td class="num"><strong>${row.score}</strong></td>` +
          `<td class="num">${row.correct}/7</td>` +
          `<td class="num">${row.aces ?? 0}</td>`;
      } else if (tab === "alltime") {
        tr.innerHTML =
          `<td><span class="${rankClass}">${rank}</span></td>` +
          `<td class="lb-handle">@${escapeHtml(row.username || "player")}</td>` +
          `<td class="num"><strong>${Number(row.totalPoints || 0).toLocaleString()}</strong></td>` +
          `<td class="num">${row.bestDaily ?? 0}</td>` +
          `<td class="num">${row.gamesPlayed ?? 0}</td>`;
      } else {
        tr.innerHTML =
          `<td><span class="${rankClass}">${rank}</span></td>` +
          `<td class="lb-handle">@${escapeHtml(row.username || "player")}</td>` +
          `<td class="num"><strong>${Number(row.openTotalPoints || 0).toLocaleString()}</strong></td>` +
          `<td class="num">${row.openBestScore ?? 0}</td>` +
          `<td class="num">${row.openGamesPlayed ?? 0}</td>`;
      }
      tbodyEl.appendChild(tr);
    });
  } catch (err) {
    if (seq !== lbRenderSeq[surfaceKey]) return;
    console.warn("Leaderboard fetch failed:", err);
    statusEl.textContent =
      err && err.code === "permission-denied"
        ? "Leaderboard rules aren't published yet. Paste firestore.rules in Firebase Console → Firestore Database → Rules → Publish."
        : "Could not load leaderboard right now. Please try again in a moment.";
  }
}

async function openLeaderboardModal(tab = "daily") {
  activeLbTab = tab;
  lbTabDailyBtn.textContent = `Daily · ${formatDisplayDate(currentDateKey)}`;
  openModal(leaderboardModalEl);
  await renderLeaderboardTab(tab);
}

async function renderLeaderboardTab(tab) {
  activeLbTab = tab;
  await renderLeaderboardSurface({
    surfaceKey: "modal",
    tab,
    tabBtns: { daily: lbTabDailyBtn, alltime: lbTabAlltimeBtn, openplay: lbTabOpenplayBtn },
    statusEl: lbStatusEl,
    tableEl: lbTableEl,
    theadRowEl: lbTheadRowEl,
    tbodyEl: lbTbodyEl,
    footerEl: lbFooterCtaEl,
    maxRows: 25
  });
}

async function renderHomeLeaderboard(tab = activeHomeLbTab) {
  if (!homeLeaderboardCardEl) return;
  activeHomeLbTab = tab;
  homeLbTabDailyBtn.textContent = `Daily · ${formatDisplayDate(currentDateKey)}`;
  await renderLeaderboardSurface({
    surfaceKey: "home",
    tab,
    tabBtns: { daily: homeLbTabDailyBtn, alltime: homeLbTabAlltimeBtn, openplay: homeLbTabOpenplayBtn },
    statusEl: homeLbStatusEl,
    tableEl: homeLbTableEl,
    theadRowEl: homeLbTheadRowEl,
    tbodyEl: homeLbTbodyEl,
    footerEl: homeLbFooterCtaEl,
    maxRows: 10
  });
}

// Match initialization
function updateNavActive() {
  dailyBtn.classList.toggle("is-active", currentMode === "daily");
  archiveBtn.classList.toggle("is-active", currentMode === "archive");
  practiceBtn.classList.toggle("is-active", currentMode === "openplay");
}

function startDailyMatch(dateKey) {
  const today = getTodayKey();
  currentMode = dateKey === today ? "daily" : "archive";
  currentDateKey = dateKey;
  currentSeedKey = `daily:${dateKey}`;
  activeHomeLbTab = "daily";
  slate = generateSlate(catalog, currentSeedKey);

  const saved = loadMatchState(currentSeedKey);
  results = saved && Array.isArray(saved.results) ? saved.results.slice(0, SERVES_PER_MATCH) : [];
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

function startOpenPlayMatch() {
  currentMode = "openplay";
  currentDateKey = getTodayKey();
  currentSeedKey = `openplay:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  activeHomeLbTab = "openplay";
  slate = generateSlate(catalog, currentSeedKey);
  results = [];
  activeServeIndex = 0;

  modeSubtitleEl.textContent = "Open Play · Cumulative Leaderboard";
  updateNavActive();
  renderStartScreen();
}

// Modals (pause active serve clock while any modal is open)
const ALL_MODALS = [archiveModalEl, rulesModalEl, leaderboardModalEl, authModalEl, accountModalEl];

function openModal(modalEl) {
  if (timerId !== null) {
    stopClock();
    syncClockStateText("Paused");
  }
  modalEl.hidden = false;
}

function closeModal(modalEl) {
  if (modalEl.hidden) return;
  modalEl.hidden = true;
  const anyOpen = ALL_MODALS.some((m) => !m.hidden);
  if (!anyOpen && !playCardEl.hidden && !serveResolved && (graceRemainingMs > 0 || remainingMs > 0)) {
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
window.addEventListener("scroll", syncMobileClockDock, { passive: true });
window.addEventListener("resize", syncMobileClockDock, { passive: true });
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncMobileClockDock);
  window.visualViewport.addEventListener("scroll", syncMobileClockDock);
}

startGameBtn.addEventListener("click", () => {
  if (slate.length === 0) return;
  ensureAudioContext();
  renderActiveServe();
});

inputEl.addEventListener("focus", () => {
  requestAnimationFrame(syncMobileClockDock);
  setTimeout(syncMobileClockDock, 260);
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
    selectSuggestion(currentSuggestions[highlightedIndex]);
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
  ensureAudioContext();

  const raw = inputEl.value.trim();
  if (!raw) {
    inputEl.focus();
    return;
  }

  if (highlightedIndex >= 0 && currentSuggestions[highlightedIndex]) {
    selectSuggestion(currentSuggestions[highlightedIndex]);
    return;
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
  ensureAudioContext();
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

usernameFormEl.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!firebaseUser) return;

  usernameErrorEl.hidden = true;
  usernameSuccessEl.hidden = true;
  saveUsernameBtn.disabled = true;
  saveUsernameBtn.textContent = "Saving...";

  try {
    userProfile = await claimOrUpdateUsername(
      firebaseUser.uid,
      usernameInputEl.value,
      profile,
      getTodayKey()
    );
    renderAccountButton();
    usernameSuccessEl.textContent = `Saved! You'll appear on the leaderboard as @${userProfile.username}.`;
    usernameSuccessEl.hidden = false;
    await tryPostCurrentMatchToLeaderboard();
    if (homeLeaderboardCardEl && !homeLeaderboardCardEl.hidden) {
      renderHomeLeaderboard(activeHomeLbTab);
    }
    setTimeout(() => closeModal(accountModalEl), 750);
  } catch (err) {
    usernameErrorEl.textContent =
      err && err.code === "permission-denied"
        ? "Publish firestore.rules in Firebase Console → Firestore Database → Rules first."
        : err.message || "Could not save username. Try another handle.";
    usernameErrorEl.hidden = false;
  } finally {
    saveUsernameBtn.disabled = false;
    saveUsernameBtn.textContent = "Save Handle";
  }
});

signOutBtn.addEventListener("click", async () => {
  await signOutUser();
  closeModal(accountModalEl);
});

authAnonBtn.addEventListener("click", async () => {
  authErrorEl.hidden = true;
  authAnonBtn.disabled = true;
  authGoogleBtn.disabled = true;
  try {
    await signInAsGuest();
    authModalEl.hidden = true;
  } catch (err) {
    console.warn("Anonymous sign-in error:", err);
    authErrorEl.textContent =
      err && (err.code === "auth/operation-not-allowed" || err.code === "auth/admin-restricted-operation")
        ? "Anonymous sign-in isn't enabled yet in Firebase Console (Security → Authentication → Sign-in method → Anonymous → Enable)."
        : `Could not start anonymous session: ${err.message || err.code}`;
    authErrorEl.hidden = false;
  } finally {
    authAnonBtn.disabled = false;
    authGoogleBtn.disabled = false;
  }
});

authGoogleBtn.addEventListener("click", async () => {
  authErrorEl.hidden = true;
  authAnonBtn.disabled = true;
  authGoogleBtn.disabled = true;
  try {
    await signInWithGoogle();
    authModalEl.hidden = true;
  } catch (err) {
    console.warn("Google sign-in error:", err);
    if (err && err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") {
      authErrorEl.textContent =
        err.code === "auth/operation-not-allowed"
          ? "Google Sign-In isn't enabled yet in Firebase Console (Security → Authentication → Sign-in method → Google → Enable)."
          : `Could not sign in with Google: ${err.message || err.code}`;
      authErrorEl.hidden = false;
    }
  } finally {
    authAnonBtn.disabled = false;
    authGoogleBtn.disabled = false;
  }
});

linkGoogleBtn.addEventListener("click", async () => {
  usernameErrorEl.hidden = true;
  usernameSuccessEl.hidden = true;
  linkGoogleBtn.disabled = true;
  try {
    await linkGuestToGoogle();
    linkGoogleBoxEl.hidden = true;
    renderAccountButton();
    usernameSuccessEl.textContent = "Google account linked! Your @handle and stats now sync across devices.";
    usernameSuccessEl.hidden = false;
  } catch (err) {
    console.warn("Link Google error:", err);
    if (err && err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") {
      usernameErrorEl.textContent =
        err.code === "auth/credential-already-in-use"
          ? "That Google account already has an AceTrivia profile. Sign out first and sign in with Google directly."
          : `Could not link Google account: ${err.message || err.code}`;
      usernameErrorEl.hidden = false;
    }
  } finally {
    linkGoogleBtn.disabled = false;
  }
});

dailyBtn.addEventListener("click", () => startDailyMatch(getTodayKey()));
archiveBtn.addEventListener("click", renderArchiveModal);
openArchiveBtn.addEventListener("click", renderArchiveModal);
practiceBtn.addEventListener("click", startOpenPlayMatch);
playPracticeBtn.addEventListener("click", startOpenPlayMatch);
leaderboardBtn.addEventListener("click", () =>
  openLeaderboardModal(currentMode === "openplay" ? "openplay" : "daily")
);
openLeaderboardBtn.addEventListener("click", () =>
  openLeaderboardModal(currentMode === "openplay" ? "openplay" : "daily")
);
lbTabDailyBtn.addEventListener("click", () => renderLeaderboardTab("daily"));
lbTabAlltimeBtn.addEventListener("click", () => renderLeaderboardTab("alltime"));
lbTabOpenplayBtn.addEventListener("click", () => renderLeaderboardTab("openplay"));
homeLbTabDailyBtn.addEventListener("click", () => renderHomeLeaderboard("daily"));
homeLbTabAlltimeBtn.addEventListener("click", () => renderHomeLeaderboard("alltime"));
homeLbTabOpenplayBtn.addEventListener("click", () => renderHomeLeaderboard("openplay"));
homeLbExpandBtn.addEventListener("click", () => openLeaderboardModal(activeHomeLbTab));
accountBtn.addEventListener("click", () => {
  if (!firebaseUser) {
    handleSignInClick();
  } else {
    openAccountModal(!userProfile || !userProfile.username);
  }
});
rulesBtn.addEventListener("click", () => openModal(rulesModalEl));
soundToggleBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, soundEnabled ? "on" : "off");
  } catch {
    // Ignore storage errors.
  }
  renderSoundButton();
  if (soundEnabled) {
    ensureAudioContext();
    playTennisReturn(false);
  }
});

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.closeModal);
    if (target) closeModal(target);
  });
});

ALL_MODALS.forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal(modal);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    ALL_MODALS.forEach(closeModal);
  }
});

// Boot
function initAuthListener() {
  subscribeAuth(async (user) => {
    firebaseUser = user;
    userProfile = null;

    if (user) {
      authModalEl.hidden = true;
      try {
        userProfile = await fetchUserProfile(user.uid);
        if (userProfile) {
          if (userProfile.bestDaily > profile.bestDaily) {
            profile.bestDaily = userProfile.bestDaily;
            saveProfile();
          }
          if (userProfile.streak > profile.streak) {
            profile.streak = userProfile.streak;
            saveProfile();
          }
          renderScoreboard();
          await tryPostCurrentMatchToLeaderboard();
        } else {
          // Brand-new sign-in (anonymous or Google): prompt to choose a public @handle.
          openAccountModal(true);
        }
      } catch (err) {
        console.warn("Could not fetch user profile:", err);
      }
    }

    renderAccountButton();
    updateLeaderboardPostBar();
    if (!leaderboardModalEl.hidden) {
      renderLeaderboardTab(activeLbTab);
    }
    if (homeLeaderboardCardEl && !homeLeaderboardCardEl.hidden) {
      renderHomeLeaderboard(activeHomeLbTab);
    }
  });
}

async function boot() {
  renderSoundButton();
  initAuthListener();

  try {
    const [atpRes, wtaRes] = await Promise.all([
      fetch("/data/atp_game_data.json"),
      fetch("/data/wta_game_data.json")
    ]);
    if (!atpRes.ok) throw new Error(`ATP HTTP ${atpRes.status}`);
    if (!wtaRes.ok) throw new Error(`WTA HTTP ${wtaRes.status}`);

    const [atpDataset, wtaDataset] = await Promise.all([atpRes.json(), wtaRes.json()]);

    indexTourPlayers("ATP", atpDataset.players);
    indexTourPlayers("WTA", wtaDataset.players);
    catalog = buildPromptCatalog(atpDataset.players, wtaDataset.players);

    datasetFooterEl.innerHTML =
      `<strong>AceTrivia</strong> &middot; ${atpDataset.meta.totalPlayers} ATP (${atpDataset.meta.yearStart}&ndash;${atpDataset.meta.yearEnd}) ` +
      `&amp; ${wtaDataset.meta.totalPlayers} WTA (${wtaDataset.meta.yearStart}&ndash;${wtaDataset.meta.yearEnd}) players ` +
      `&middot; ${atpDataset.meta.grandSlams + wtaDataset.meta.grandSlams} Open Era Grand Slams ` +
      `&middot; ${atpDataset.meta.masters} Masters 1000 &amp; ${wtaDataset.meta.masters} WTA 1000 / Tier I titles.`;

    startDailyMatch(getTodayKey());
  } catch (err) {
    console.error("AceTrivia boot failed:", err);
    startHeadingEl.textContent = "Could not load tennis databases.";
    startGameBtn.textContent = "Reload Page";
    startGameBtn.disabled = false;
    startGameBtn.onclick = () => location.reload();
  }
}

boot();
