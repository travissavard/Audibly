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
const voiceOrbPlayBtn = document.getElementById("voiceOrbPlayBtn");
const voiceOrbSphere = document.getElementById("voiceOrbSphere");
const voiceOrbLighting = document.getElementById("voiceOrbLighting");
const voiceOrbBadge = document.getElementById("voiceOrbBadge");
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
    previewText.innerHTML = "Highlight text on any page, right-click, and choose <strong>Read selection</strong> or <strong>Revise and read selection</strong>.";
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

  if (voiceOrbPlayBtn && voiceOrbBadge) {
    voiceOrbPlayBtn.classList.toggle("is-playing", currentStatus === "playing");
    voiceOrbPlayBtn.classList.toggle("is-paused", currentStatus === "paused");
    voiceOrbPlayBtn.classList.toggle("is-loading", currentStatus === "loading");
    if (currentStatus === "playing") {
      voiceOrbBadge.textContent = "❚❚";
      voiceOrbPlayBtn.title = "Pause playback";
      voiceOrbPlayBtn.setAttribute("aria-label", "Pause playback");
    } else if (currentStatus === "paused") {
      voiceOrbBadge.textContent = "▶";
      voiceOrbPlayBtn.title = "Resume playback";
      voiceOrbPlayBtn.setAttribute("aria-label", "Resume playback");
    } else if (currentStatus === "loading") {
      voiceOrbBadge.textContent = "⋯";
      voiceOrbPlayBtn.title = "Stop synthesizing";
      voiceOrbPlayBtn.setAttribute("aria-label", "Stop synthesizing");
    } else {
      voiceOrbBadge.textContent = "▶";
      voiceOrbPlayBtn.title = "Tap to play voice preview";
      voiceOrbPlayBtn.setAttribute("aria-label", "Play voice preview");
    }
    syncOrbProceduralMotion();
  }
}

// --- Procedural Rotating & Breathing Bubble Motion ---
const orbMotion = {
  rafId: null,
  lastTs: 0,
  angle: 0,
  phase: 0,
  energy: 0,
  tapImpulse: 0,
  tapHoldUntil: 0,
  seed: Math.random() * Math.PI * 2
};

function triggerOrbTapRipple() {
  if (!voiceOrbPlayBtn) return;
  voiceOrbPlayBtn.classList.remove("orb-ripple");
  void voiceOrbPlayBtn.offsetWidth;
  voiceOrbPlayBtn.classList.add("orb-ripple");
}

function tickOrbProceduralMotion(ts) {
  if (!popupVoiceOrb || !voiceOrbPlayBtn || !voiceOrbSphere) {
    orbMotion.rafId = null;
    return;
  }

  const dt = orbMotion.lastTs ? Math.min(0.05, (ts - orbMotion.lastTs) / 1000) : 0.016;
  orbMotion.lastTs = ts;

  const isActive = currentStatus === "playing" || currentStatus === "loading" || ts < orbMotion.tapHoldUntil;
  const targetEnergy = currentStatus === "playing" ? 1 : (currentStatus === "loading" ? 0.85 : (ts < orbMotion.tapHoldUntil ? 0.9 : 0));

  orbMotion.energy += (targetEnergy - orbMotion.energy) * Math.min(1, dt * 6.5);
  orbMotion.tapImpulse *= Math.exp(-dt * 5.2);

  // Smooth procedural 3D sphere breathing, tilt, and internal plasma rotation
  const spinSpeed = currentStatus === "loading" ? 68 : 34;
  orbMotion.angle = (orbMotion.angle + dt * spinSpeed * (orbMotion.energy + orbMotion.tapImpulse * 1.4)) % 360;
  orbMotion.phase += dt * (currentStatus === "loading" ? 4.0 : 2.4);

  const breathPrimary = Math.sin(orbMotion.phase + orbMotion.seed);
  const breathSecondary = Math.sin(orbMotion.phase * 1.61 + 1.1);
  const breathScale = 1 + (breathPrimary * 0.065 + breathSecondary * 0.022) * orbMotion.energy + Math.sin(orbMotion.tapImpulse * Math.PI) * 0.11;

  // 3D spherical tilt + circular breathing orbit
  const tiltX = Math.sin(orbMotion.phase * 0.85) * 14 * orbMotion.energy;
  const tiltY = Math.cos(orbMotion.phase * 0.85) * 14 * orbMotion.energy;
  voiceOrbSphere.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${breathScale.toFixed(4)})`;

  // Swirl the internal voice gradient across the curved sphere surface
  const panX = Math.cos(orbMotion.phase * 0.75) * 4.5 * orbMotion.energy;
  const panY = Math.sin(orbMotion.phase * 0.75) * 4.5 * orbMotion.energy;
  const innerScale = 1.42 + (breathPrimary * 0.5 + 0.5) * 0.14 * orbMotion.energy;
  popupVoiceOrb.style.transform = `translate(${panX.toFixed(2)}px, ${panY.toFixed(2)}px) rotate(${orbMotion.angle.toFixed(2)}deg) scale(${innerScale.toFixed(4)})`;

  // Shift specular glint across the 3D sphere surface in sync with the tilt
  if (voiceOrbLighting) {
    const specX = 30 - tiltY * 0.45;
    const specY = 24 + tiltX * 0.45;
    voiceOrbLighting.style.background =
      `radial-gradient(circle at ${specX.toFixed(1)}% ${specY.toFixed(1)}%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.24) 18%, rgba(255, 255, 255, 0) 46%),` +
      `radial-gradient(circle at 72% 78%, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0) 34%),` +
      `radial-gradient(circle at 36% 32%, rgba(0, 0, 0, 0) 46%, rgba(14, 9, 32, 0.45) 82%, rgba(8, 5, 20, 0.78) 100%)`;
  }

  const glowSpread = (4 + (breathPrimary * 0.5 + 0.5) * 9) * orbMotion.energy;
  const glowAlpha = (0.22 + (breathPrimary * 0.5 + 0.5) * 0.28) * orbMotion.energy;
  voiceOrbSphere.style.boxShadow = orbMotion.energy > 0.02
    ? `0 6px 16px rgba(14, 9, 32, 0.5), 0 0 ${glowSpread.toFixed(1)}px ${Math.max(1, glowSpread * 0.4).toFixed(1)}px rgba(167, 139, 250, ${glowAlpha.toFixed(3)}), inset 0 -8px 14px rgba(10, 6, 26, 0.52), inset 2px 3px 7px rgba(255, 255, 255, 0.35)`
    : "";

  if (!isActive && orbMotion.energy < 0.01 && orbMotion.tapImpulse < 0.01) {
    voiceOrbSphere.style.transform = "";
    voiceOrbSphere.style.boxShadow = "";
    popupVoiceOrb.style.transform = "";
    if (voiceOrbLighting) voiceOrbLighting.style.background = "";
    orbMotion.rafId = null;
    orbMotion.lastTs = 0;
    return;
  }

  orbMotion.rafId = window.requestAnimationFrame(tickOrbProceduralMotion);
}

function syncOrbProceduralMotion(withTapImpulse = false) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (withTapImpulse) {
    orbMotion.tapImpulse = 1;
    orbMotion.tapHoldUntil = performance.now() + 2600;
    triggerOrbTapRipple();
  }
  const shouldRun = withTapImpulse || currentStatus === "playing" || currentStatus === "loading" || orbMotion.energy > 0.01;
  if (shouldRun && !orbMotion.rafId) {
    orbMotion.lastTs = 0;
    orbMotion.rafId = window.requestAnimationFrame(tickOrbProceduralMotion);
  }
}

const ORB_DEMO_PHRASES = [
  "Welcome to Audibly! Highlight any paragraph on the web, right-click, and let your browser read it aloud naturally.",
  "On December 5th, 2026, revenue rose 14.8% to $2,450,000—beating Q3 estimates by nearly three-quarters of a million.",
  "The HTTPS API returns Base64 MP3 audio over JSON, keeping latency below 250 milliseconds across Chrome tabs.",
  "Although the thorough colonel read the draught through twice, he still wondered how to pronounce Worcestershire sauce.",
  "Wait—have you ever noticed how much easier it is to proofread an email when you actually hear it spoken back to you?",
  "Bioluminescent phytoplankton illuminate coastal tides through an enzymatic reaction involving luciferin and oxygen.",
  "\"Grab your headphones,\" she laughed. \"We have a twenty-minute walk, and this long-form essay is finally getting good.\"",
  "From Reykjavik to Kyoto and Buenos Aires, travelers rely on clear audio guides to explore unfamiliar neighborhoods.",
  "Breaking update: researchers unveiled a lightweight battery capable of charging from zero to eighty percent in under six minutes.",
  "Rain tapped softly against the windowpane as the kettle began to hum, turning a quiet afternoon into the perfect time to listen."
];
let lastOrbPhraseIndex = -1;

function pickRandomOrbDemoPhrase() {
  let idx = Math.floor(Math.random() * ORB_DEMO_PHRASES.length);
  if (idx === lastOrbPhraseIndex) {
    idx = (idx + 1) % ORB_DEMO_PHRASES.length;
  }
  lastOrbPhraseIndex = idx;
  return ORB_DEMO_PHRASES[idx];
}

if (voiceOrbPlayBtn) {
  voiceOrbPlayBtn.addEventListener("click", async () => {
    syncOrbProceduralMotion(true);
    if (currentStatus === "playing") {
      orbMotion.tapHoldUntil = 0;
      await chrome.runtime.sendMessage({ type: "PAUSE" });
      return;
    }
    if (currentStatus === "paused") {
      await chrome.runtime.sendMessage({ type: "RESUME" });
      return;
    }
    if (currentStatus === "loading") {
      orbMotion.tapHoldUntil = 0;
      await chrome.runtime.sendMessage({ type: "STOP" });
      return;
    }
    if (!voiceSelect.value) return;
    const [languageCode, voiceName] = voiceSelect.value.split("|");
    const sampleText = pickRandomOrbDemoPhrase();
    const res = await chrome.runtime.sendMessage({
      type: "SPEAK_TEXT",
      text: sampleText,
      voiceOverride: { languageCode, voiceName }
    });
    if (!res?.ok && res?.error) {
      orbMotion.tapHoldUntil = 0;
      renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
    }
  });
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
