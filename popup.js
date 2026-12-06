const unconfiguredView = document.getElementById("unconfiguredView");
const configuredView = document.getElementById("configuredView");
const openSetupLink = document.getElementById("openSetupLink");
const openSettingsBtn = document.getElementById("openSettingsBtn");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const startSetupBtn = document.getElementById("startSetupBtn");

const darkThemeToggle = document.getElementById("darkThemeToggle");
const pitchSlider = document.getElementById("pitchSlider");
const pitchValue = document.getElementById("pitchValue");
const autoPolishToggle = document.getElementById("autoPolishToggle");
const showOverlayToggle = document.getElementById("showOverlayToggle");
const dimOverlayToggle = document.getElementById("dimOverlayToggle");
const resetUsageBtn = document.getElementById("resetUsageBtn");

const statusBadge = document.getElementById("statusBadge");
const chunkInfo = document.getElementById("chunkInfo");
const previewText = document.getElementById("previewText");
const errorText = document.getElementById("errorText");
const pauseResumeBtn = document.getElementById("pauseResumeBtn");
const stopBtn = document.getElementById("stopBtn");
const readSelectionBtn = document.getElementById("readSelectionBtn");
const readPageBtn = document.getElementById("readPageBtn");
const polishReadBtn = document.getElementById("polishReadBtn");

const voiceSelect = document.getElementById("voiceSelect");
const popupVoiceOrb = document.getElementById("popupVoiceOrb");
const speedSlider = document.getElementById("speedSlider");
const speedValue = document.getElementById("speedValue");

const usageMonth = document.getElementById("usageMonth");
const stdUsageText = document.getElementById("stdUsageText");
const stdUsageBar = document.getElementById("stdUsageBar");
const neuralUsageText = document.getElementById("neuralUsageText");
const neuralUsageBar = document.getElementById("neuralUsageBar");
const freeTierGuardToggle = document.getElementById("freeTierGuardToggle");
const autoSendToggle = document.getElementById("autoSendToggle");

let currentStatus = "idle";
let hasConfiguredKey = false;

function applyTheme(theme) {
  document.body.classList.toggle("theme-dark", theme === "dark");
}

function openSetupPage() {
  chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") });
}

openSetupLink.addEventListener("click", openSetupPage);
startSetupBtn.addEventListener("click", openSetupPage);

openSettingsBtn.addEventListener("click", () => {
  const isOpen = !settingsPanel.classList.contains("hidden");
  if (isOpen) {
    settingsPanel.classList.add("hidden");
    (hasConfiguredKey ? configuredView : unconfiguredView).classList.remove("hidden");
  } else {
    unconfiguredView.classList.add("hidden");
    configuredView.classList.add("hidden");
    settingsPanel.classList.remove("hidden");
  }
});

closeSettingsBtn.addEventListener("click", () => {
  settingsPanel.classList.add("hidden");
  (hasConfiguredKey ? configuredView : unconfiguredView).classList.remove("hidden");
});

darkThemeToggle.addEventListener("change", async () => {
  const theme = darkThemeToggle.checked ? "dark" : "light";
  applyTheme(theme);
  await chrome.storage.local.set({ theme });
});

pitchSlider.addEventListener("input", () => {
  const v = Number(pitchSlider.value);
  pitchValue.textContent = `${v > 0 ? "+" : ""}${v.toFixed(1)} st`;
});

pitchSlider.addEventListener("change", async () => {
  await chrome.storage.local.set({ pitch: Number(pitchSlider.value) });
});

autoPolishToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ autoPolishBeforeRead: autoPolishToggle.checked });
});

showOverlayToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ showOverlay: showOverlayToggle.checked });
});

dimOverlayToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ dimOverlayOnBrowse: dimOverlayToggle.checked });
});

resetUsageBtn.addEventListener("click", async () => {
  const fresh = { month: getCurrentMonthKey(), standardChars: 0, neuralChars: 0 };
  await chrome.storage.local.set({ usage: fresh });
  renderUsage(fresh);
  resetUsageBtn.textContent = "Cleared!";
  setTimeout(() => { resetUsageBtn.textContent = "Reset"; }, 1200);
});

function formatChars(num) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function renderUsage(usage) {
  const month = getCurrentMonthKey();
  usageMonth.textContent = month;

  const std = usage && usage.month === month ? usage.standardChars : 0;
  const neural = usage && usage.month === month ? usage.neuralChars : 0;

  stdUsageText.textContent = `${formatChars(std)} / 4.0M`;
  stdUsageBar.style.width = `${Math.min(100, (std / 4_000_000) * 100)}%`;

  neuralUsageText.textContent = `${formatChars(neural)} / 1.0M`;
  neuralUsageBar.style.width = `${Math.min(100, (neural / 1_000_000) * 100)}%`;
}

function renderPlaybackState(state) {
  currentStatus = state.status || "idle";

  const labels = {
    idle: "Ready",
    loading: "Synthesizing…",
    playing: "Playing",
    paused: "Paused",
    error: "Error"
  };

  statusBadge.textContent = labels[currentStatus] || "Ready";
  statusBadge.className = `badge ${currentStatus}`;

  if (state.totalChunks > 1 && (currentStatus === "playing" || currentStatus === "paused" || currentStatus === "loading")) {
    chunkInfo.textContent = `Part ${state.chunkIndex + 1} of ${state.totalChunks}`;
  } else {
    chunkInfo.textContent = "";
  }

  if (state.preview && currentStatus !== "idle") {
    previewText.textContent = `“${state.preview}”`;
  } else {
    previewText.innerHTML = "Highlight text on any page, right-click, and choose <strong>Read selected text aloud</strong>.";
  }

  if (state.error && currentStatus === "error") {
    errorText.textContent = state.error;
    errorText.classList.remove("hidden");
  } else {
    errorText.classList.add("hidden");
  }

  const isPlayingOrPaused = currentStatus === "playing" || currentStatus === "paused";
  const isActive = isPlayingOrPaused || currentStatus === "loading";

  pauseResumeBtn.disabled = !isPlayingOrPaused;
  const pauseLabel = pauseResumeBtn.querySelector("span");
  if (pauseLabel) pauseLabel.textContent = currentStatus === "paused" ? "Resume" : "Pause";
  else pauseResumeBtn.textContent = currentStatus === "paused" ? "Resume" : "Pause";
  stopBtn.disabled = !isActive;
}

pauseResumeBtn.addEventListener("click", async () => {
  if (currentStatus === "playing") {
    await chrome.runtime.sendMessage({ type: "PAUSE" });
  } else if (currentStatus === "paused") {
    await chrome.runtime.sendMessage({ type: "RESUME" });
  }
});

stopBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "STOP" });
});

readSelectionBtn.addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "READ_ACTIVE_TAB", selectionOnly: true });
  if (!res?.ok && res?.error) {
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

readPageBtn.addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "READ_ACTIVE_TAB", selectionOnly: false });
  if (!res?.ok && res?.error) {
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

polishReadBtn.addEventListener("click", async () => {
  polishReadBtn.disabled = true;
  const labelSpan = polishReadBtn.querySelector("span");
  if (labelSpan) labelSpan.textContent = "Polishing with Gemini…";
  try {
    const res = await chrome.runtime.sendMessage({ type: "POLISH_AND_READ_TAB" });
    if (!res?.ok && res?.error) {
      renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
    }
  } finally {
    polishReadBtn.disabled = false;
    if (labelSpan) labelSpan.textContent = "Polish with Gemini & Read Selection";
  }
});

function populatePopupVoices(voiceList, selectedVal) {
  if (!window.AudiblyVoices) return;
  const std = voiceList.filter((v) => v.tier === "standard");
  const neural = voiceList.filter((v) => v.tier === "neural");

  voiceSelect.innerHTML = "";
  const addGroup = (label, items) => {
    const grp = document.createElement("optgroup");
    grp.label = label;
    for (const v of items) {
      const opt = document.createElement("option");
      opt.value = `${v.languageCode}|${v.name}`;
      opt.textContent = window.AudiblyVoices.formatRealVoiceLabel(v);
      opt.dataset.gender = v.gender || "";
      grp.appendChild(opt);
    }
    voiceSelect.appendChild(grp);
  };

  addGroup("Standard — 4M free chars/month", std);
  addGroup("WaveNet, Neural2 & Chirp 3: HD — Free tier", neural);

  if ([...voiceSelect.options].some((o) => o.value === selectedVal)) {
    voiceSelect.value = selectedVal;
  }
}

function syncPopupVoiceOrb() {
  if (!popupVoiceOrb || !voiceSelect.value) return;
  const [, voiceName] = voiceSelect.value.split("|");
  const gender = voiceSelect.options[voiceSelect.selectedIndex]?.dataset?.gender || "";
  if (voiceName) {
    popupVoiceOrb.src = window.AudiblyVoices
      ? window.AudiblyVoices.getVoiceOrbDataUrl(voiceName, gender)
      : `icons/voices/${voiceName}.svg`;
  }
}

voiceSelect.addEventListener("change", async () => {
  const [languageCode, voiceName] = voiceSelect.value.split("|");
  syncPopupVoiceOrb();
  await chrome.storage.local.set({ languageCode, voiceName });
});

speedSlider.addEventListener("input", () => {
  speedValue.textContent = `${Number(speedSlider.value).toFixed(2)}×`;
});

speedSlider.addEventListener("change", async () => {
  await chrome.storage.local.set({ speakingRate: Number(speedSlider.value) });
});

freeTierGuardToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ freeTierGuard: freeTierGuardToggle.checked });
});

autoSendToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ autoSendContextMenu: autoSendToggle.checked });
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "PLAYBACK_STATE" && msg.state) {
    renderPlaybackState(msg.state);
    chrome.storage.local.get("usage").then(({ usage }) => renderUsage(usage));
  }
});

async function init() {
  const data = await chrome.storage.local.get([
    "apiKey",
    "languageCode",
    "voiceName",
    "speakingRate",
    "pitch",
    "usage",
    "freeTierGuard",
    "autoSendContextMenu",
    "autoPolishBeforeRead",
    "showOverlay",
    "dimOverlayOnBrowse",
    "theme",
    "cachedFreeVoices"
  ]);

  const theme = data.theme || "light";
  applyTheme(theme);
  darkThemeToggle.checked = theme === "dark";

  const pitch = Number(data.pitch) || 0;
  pitchSlider.value = String(pitch);
  pitchValue.textContent = `${pitch > 0 ? "+" : ""}${pitch.toFixed(1)} st`;
  autoPolishToggle.checked = Boolean(data.autoPolishBeforeRead);
  showOverlayToggle.checked = data.showOverlay !== false;
  dimOverlayToggle.checked = data.dimOverlayOnBrowse !== false;

  hasConfiguredKey = Boolean(data.apiKey);
  if (!hasConfiguredKey) {
    unconfiguredView.classList.remove("hidden");
    configuredView.classList.add("hidden");
    return;
  }

  unconfiguredView.classList.add("hidden");
  configuredView.classList.remove("hidden");

  const lang = data.languageCode || "en-US";
  const voice = data.voiceName || "en-US-Standard-C";
  const val = `${lang}|${voice}`;
  if (window.AudiblyVoices) {
    const list = Array.isArray(data.cachedFreeVoices) && data.cachedFreeVoices.length > 0
      ? data.cachedFreeVoices
      : window.AudiblyVoices.BUILTIN_FREE_VOICES;
    populatePopupVoices(list, val);
  } else if ([...voiceSelect.options].some((o) => o.value === val)) {
    voiceSelect.value = val;
  }
  syncPopupVoiceOrb();

  const rate = Number(data.speakingRate) || 1.0;
  speedSlider.value = String(rate);
  speedValue.textContent = `${rate.toFixed(2)}×`;

  freeTierGuardToggle.checked = data.freeTierGuard !== false;
  autoSendToggle.checked = data.autoSendContextMenu !== false;

  renderUsage(data.usage);

  const res = await chrome.runtime.sendMessage({ type: "GET_STATE" });
  if (res?.state) {
    renderPlaybackState(res.state);
  }
}

init();
